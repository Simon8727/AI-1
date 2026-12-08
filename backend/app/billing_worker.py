from __future__ import annotations

import asyncio
import json
import logging
from datetime import datetime

from sqlalchemy.orm import Session

from . import database
from .config import settings
from .drivers import get_compute_driver
from .drivers.base import ComputeDriver
from .models import GpuInstance, GpuNode, Wallet, WalletTransaction, now_str
from .security import order_no, push_notification, record_audit, uid

logger = logging.getLogger("aiyc.billing")

NOGPU_HOURLY_RATE = 0.10


def run_billing_tick(db: Session, driver: ComputeDriver | None = None, elapsed_minutes: float = 1.0) -> dict[str, int]:
    """Execute one minute-level billing tick for all running/no-gpu pay-as-you-go instances.

    - Hourly running instances: deduct (unit_price * gpu_count + disk_hour_price) * elapsed_minutes / 60
    - No-GPU instances: deduct ¥0.10/h * elapsed_minutes / 60
    - Balance <= 0: auto-stop instance via driver, restore GPU node stock, emit notification & audit.
    """
    drv = driver or get_compute_driver()
    billed = 0
    stopped = 0
    low_balance_warned = 0

    active = db.query(GpuInstance).filter(GpuInstance.status.in_(["运行中", "无卡模式"])).all()
    for inst in active:
        if inst.billing_mode != "hourly" and inst.status != "无卡模式":
            continue

        wallet = db.query(Wallet).filter(Wallet.user_id == inst.user_id).first()
        if not wallet:
            continue

        if inst.status == "无卡模式":
            hourly_rate = NOGPU_HOURLY_RATE
        else:
            hourly_rate = float(inst.unit_price) * inst.gpu_count + float(inst.disk_hour_price or 0.0)

        charge = round(hourly_rate * (elapsed_minutes / 60.0), 4)
        if charge <= 0:
            continue

        if wallet.balance < charge:
            # Insufficient balance -> auto stop to prevent negative runaway debt
            stop_res = drv.stop(inst)
            was_running = inst.status == "运行中"
            inst.status = stop_res.get("status", "已关机")
            inst.no_gpu_mode = False
            inst.metrics_json = json.dumps(stop_res.get("metrics", {}), ensure_ascii=False)
            inst.last_billed_at = now_str()

            if was_running:
                node = db.query(GpuNode).filter(GpuNode.id == inst.product_id).first()
                if node:
                    node.stock = min(node.total_cards, node.stock + inst.gpu_count)
                    if node.stock > 0:
                        node.rent_status = "可租"

            push_notification(
                db,
                inst.user_id,
                "余额不足 · 实例已自动关机",
                f"按量实例 {inst.name} 因账户可用余额不足已自动关机并停止 GPU 计费，数据盘（/root/data）已完整保留，充值后可随时重新开机。",
                "到期",
            )
            record_audit(db, "按量计费Worker", "计费风控", f"欠费自动关机 {inst.name}", inst.id)
            stopped += 1
            continue

        wallet.balance = round(wallet.balance - charge, 4)
        wallet.total_spent = round(wallet.total_spent + charge, 4)
        wallet.updated_at = now_str()
        inst.spent_amount = round(inst.spent_amount + charge, 4)
        inst.last_billed_at = now_str()

        # Record ledger entry when charge >= 0.01 (or minute-level rollup)
        if charge >= 0.01:
            db.add(WalletTransaction(
                id=uid("wt"),
                user_id=inst.user_id,
                type="消费",
                title=f"按量计费扣费 · {inst.name}（{elapsed_minutes:g} 分钟）",
                amount=-round(charge, 2),
                balance_after=round(wallet.balance, 2),
                ref_no=order_no("BIL"),
                channel="按量自动扣费",
                created_at=now_str(),
            ))

        if wallet.balance < 5.0 and (wallet.balance + charge) >= 5.0:
            push_notification(
                db,
                inst.user_id,
                "账户余额不足 ¥5 预警",
                f"当前可用余额 ¥{wallet.balance:.2f}，低于按量计费安全阈值，请尽快充值以免运行中实例被自动关机。",
                "到期",
            )
            low_balance_warned += 1

        billed += 1

    db.commit()
    return {"billed": billed, "auto_stopped": stopped, "warned": low_balance_warned}


async def billing_worker_loop(stop_event: asyncio.Event) -> None:
    interval = max(10, settings.billing_interval_seconds)
    logger.info("Billing worker started (interval=%ss)", interval)
    while not stop_event.is_set():
        try:
            await asyncio.wait_for(stop_event.wait(), timeout=interval)
            break
        except asyncio.TimeoutError:
            pass
        db = database.SessionLocal()
        try:
            res = run_billing_tick(db, elapsed_minutes=interval / 60.0)
            if res["billed"] or res["auto_stopped"]:
                logger.info("Billing tick: %s", res)
        except Exception as exc:
            logger.exception("Billing tick failed: %s", exc)
        finally:
            db.close()
