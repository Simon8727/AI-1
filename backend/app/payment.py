from __future__ import annotations

import hashlib
import hmac
import time
from typing import Any

from sqlalchemy.orm import Session

from .config import settings
from .models import PaymentTransaction, Voucher, Wallet, WalletTransaction, now_str
from .security import ApiError, order_no, push_notification, record_audit, uid


def sign_webhook_payload(
    channel: str,
    order_no_val: str,
    amount: float,
    external_trade_no: str,
    timestamp: int,
    secret: str | None = None,
) -> str:
    """Compute canonical HMAC-SHA256 signature for payment webhook verification."""
    key = (secret or settings.pay_webhook_secret).encode("utf-8")
    canonical = f"{channel}|{order_no_val}|{amount:.2f}|{external_trade_no}|{timestamp}".encode("utf-8")
    return hmac.new(key, canonical, hashlib.sha256).hexdigest()


def verify_webhook_signature(
    channel: str,
    order_no_val: str,
    amount: float,
    external_trade_no: str,
    timestamp: int,
    signature: str,
    max_skew_seconds: int = 300,
) -> bool:
    if abs(int(time.time()) - int(timestamp)) > max_skew_seconds:
        return False
    expected = sign_webhook_payload(channel, order_no_val, amount, external_trade_no, timestamp)
    return hmac.compare_digest(expected, signature or "")


def create_recharge_intent(
    db: Session,
    user_id: str,
    amount: float,
    channel: str,
    idempotency_key: str | None = None,
    auto_settle_sandbox: bool = True,
) -> dict[str, Any]:
    amt = round(float(amount), 2)
    if amt < 10.0:
        raise ApiError(400, "INVALID_AMOUNT", "单次充值金额不能低于 ¥10")

    ref = order_no("RCH")
    idem = idempotency_key or f"idem_{ref[-10:]}"
    existing = db.query(PaymentTransaction).filter(PaymentTransaction.idempotency_key == idem).first()
    if existing:
        wallet = db.query(Wallet).filter(Wallet.user_id == existing.user_id).first()
        return {
            "order_no": existing.order_no,
            "channel": existing.channel,
            "amount": existing.amount,
            "status": existing.status,
            "idempotent_replay": True,
            "balance": round(wallet.balance, 2) if wallet else 0.0,
            "bonus": 0,
        }

    pay = PaymentTransaction(
        id=uid("p"),
        order_no=ref,
        user_id=user_id,
        channel=channel,
        amount=amt,
        status="待支付",
        idempotency_key=idem,
        created_at=now_str(),
    )
    db.add(pay)
    db.commit()

    # In sandbox mode with instant checkout, sign and settle through the exact same webhook pipeline!
    if settings.pay_mode == "sandbox" and auto_settle_sandbox:
        ts = int(time.time())
        ext_no = f"SBX{ref[3:]}"
        sig = sign_webhook_payload(channel, ref, amt, ext_no, ts)
        settled = settle_payment_webhook(db, channel, ref, amt, ext_no, ts, sig)
        return settled

    return {
        "order_no": ref,
        "channel": channel,
        "amount": amt,
        "status": "待支付",
        "pay_mode": settings.pay_mode,
        "qr_url": f"https://pay.aiyunchuang.cn/checkout/{ref}",
        "webhook_hint": f"POST /api/v1/webhooks/pay/{channel}",
    }


def settle_payment_webhook(
    db: Session,
    channel: str,
    order_no_val: str,
    amount: float,
    external_trade_no: str,
    timestamp: int,
    signature: str,
) -> dict[str, Any]:
    if not verify_webhook_signature(channel, order_no_val, amount, external_trade_no, timestamp, signature):
        record_audit(db, "支付网关", "Webhook验签", f"签名校验失败 ({channel})", order_no_val, result="已拦截")
        db.commit()
        raise ApiError(401, "INVALID_SIGNATURE", "支付回调签名无效或时间戳已过期")

    pay = db.query(PaymentTransaction).filter(PaymentTransaction.order_no == order_no_val).first()
    if not pay:
        raise ApiError(404, "PAYMENT_NOT_FOUND", f"未找到支付单号 {order_no_val}")

    wallet = db.query(Wallet).filter(Wallet.user_id == pay.user_id).first()
    if not wallet:
        wallet = Wallet(user_id=pay.user_id, balance=0.0, frozen=0.0, total_recharged=0.0, total_spent=0.0, updated_at=now_str())
        db.add(wallet)

    # Idempotency guard: never double-credit an already settled payment!
    if pay.status == "成功":
        return {
            "order_no": pay.order_no,
            "ref_no": pay.order_no,
            "channel": pay.channel,
            "amount": pay.amount,
            "status": "成功",
            "idempotent_replay": True,
            "balance": round(wallet.balance, 2),
            "bonus": 0,
        }

    if abs(round(float(amount), 2) - round(pay.amount, 2)) > 0.001:
        raise ApiError(400, "AMOUNT_MISMATCH", "回调金额与原充值订单金额不一致")

    pay.status = "成功"
    pay.external_trade_no = external_trade_no
    pay.paid_at = now_str()

    wallet.balance = round(wallet.balance + pay.amount, 2)
    wallet.total_recharged = round(wallet.total_recharged + pay.amount, 2)
    wallet.updated_at = now_str()

    db.add(WalletTransaction(
        id=uid("wt"),
        user_id=pay.user_id,
        type="充值",
        title=f"{pay.channel}在线充值",
        amount=pay.amount,
        balance_after=wallet.balance,
        ref_no=pay.order_no,
        channel=pay.channel,
        created_at=now_str(),
    ))

    bonus = 0
    if pay.amount >= 500:
        bonus = 50 if pay.amount >= 1000 else 20
        db.add(Voucher(
            id=uid("vc"),
            user_id=pay.user_id,
            name="满充赠送算力代金券",
            amount=bonus,
            min_spend=bonus * 2,
            scope="全计费方式通用",
            expire_at="2027-03-31",
            status="可用",
        ))

    push_notification(
        db,
        pay.user_id,
        "充值成功到账",
        f"通过{pay.channel}成功充值 ¥{pay.amount:.2f}，当前可用余额 ¥{wallet.balance:.2f}。",
        "订单",
    )
    record_audit(db, pay.user_id, "费用钱包", f"在线充值 ¥{pay.amount:.2f} ({pay.channel})", pay.order_no)
    db.commit()

    return {
        "order_no": pay.order_no,
        "ref_no": pay.order_no,
        "channel": pay.channel,
        "amount": pay.amount,
        "status": "成功",
        "idempotent_replay": False,
        "balance": round(wallet.balance, 2),
        "bonus": bonus,
    }
