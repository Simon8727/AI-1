from __future__ import annotations

import calendar
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

from .models import GpuNode, Voucher

DISK_RATES: dict[str, float] = {
    "hourly": 0.0008,
    "daily": 0.018,
    "weekly": 0.11,
    "monthly": 0.45,
}

BILLING_LABELS: dict[str, str] = {
    "hourly": "按量计费",
    "daily": "包日",
    "weekly": "包周",
    "monthly": "包月",
}

BILLING_UNITS: dict[str, str] = {
    "hourly": "时",
    "daily": "天",
    "weekly": "周",
    "monthly": "个月",
}


def billing_label(mode: str) -> str:
    return BILLING_LABELS.get(mode, "按量计费")


def billing_unit(mode: str) -> str:
    return BILLING_UNITS.get(mode, "时")


def unit_gpu_price(node: GpuNode, billing: str) -> float:
    if billing == "daily":
        return float(node.price_day or round(node.price_hour * 24 * 0.84, 1))
    if billing == "weekly":
        return float(node.price_week or round(node.price_hour * 24 * 7 * 0.75, 1))
    if billing == "monthly":
        return float(node.price_month or round(node.price_hour * 24 * 30 * 0.65, 0))
    return float(node.price_hour)


def origin_gpu_price(node: GpuNode, billing: str) -> float:
    if billing == "daily":
        return round(node.price_hour * 24, 1)
    if billing == "weekly":
        return round(node.price_hour * 24 * 7, 1)
    if billing == "monthly":
        return round(node.price_hour * 24 * 30, 0)
    return 0.0


def calc_expire_at(billing: str, qty: int) -> str:
    if billing == "hourly":
        return "按量随用随停"
    now = datetime.now()
    if billing == "daily":
        dt = now + timedelta(days=qty)
    elif billing == "weekly":
        dt = now + timedelta(days=qty * 7)
    else:
        total_months = now.month - 1 + qty
        year = now.year + total_months // 12
        month = total_months % 12 + 1
        last_day = calendar.monthrange(year, month)[1]
        dt = now.replace(year=year, month=month, day=min(now.day, last_day))
    return dt.strftime("%Y-%m-%d %H:%M")


@dataclass
class QuoteResult:
    qty: int
    gpu_unit: float
    gpu_sub: float
    disk_sub: float
    extra_disk: int
    subtotal: float
    saved_by_package: float
    voucher_discount: float
    applied_voucher: Voucher | None
    payable: float
    upfront: float
    min_balance_required: float

    def to_dict(self) -> dict[str, Any]:
        return {
            "qty": self.qty,
            "gpu_unit": self.gpu_unit,
            "gpu_sub": self.gpu_sub,
            "disk_sub": self.disk_sub,
            "extra_disk": self.extra_disk,
            "subtotal": self.subtotal,
            "saved_by_package": self.saved_by_package,
            "voucher_discount": self.voucher_discount,
            "applied_voucher_id": self.applied_voucher.id if self.applied_voucher else None,
            "payable": self.payable,
            "upfront": self.upfront,
            "min_balance_required": self.min_balance_required,
        }


def quote_instance(
    node: GpuNode,
    billing_mode: str,
    gpu_count: int,
    duration: int,
    disk_data_gb: int,
    voucher: Voucher | None = None,
) -> QuoteResult:
    billing = billing_mode if billing_mode in BILLING_LABELS else "hourly"
    gpus = max(1, int(gpu_count))
    qty = 1 if billing == "hourly" else max(1, int(duration))
    disk_gb = max(50, int(disk_data_gb))

    gpu_unit = unit_gpu_price(node, billing)
    gpu_sub = round(gpu_unit * gpus * qty, 2)
    origin_sub = gpu_sub if billing == "hourly" else round(origin_gpu_price(node, billing) * gpus * qty, 2)
    extra_disk = max(0, disk_gb - 50)
    disk_sub = round(extra_disk * DISK_RATES[billing] * qty, 2)
    subtotal = round(gpu_sub + disk_sub, 2)
    saved = max(0.0, round(origin_sub - gpu_sub, 2))

    voucher_discount = 0.0
    applied: Voucher | None = None
    if voucher and voucher.status == "可用":
        scope_ok = (billing in ("weekly", "monthly")) if ("包周/包月" in voucher.scope) else True
        if scope_ok and subtotal >= voucher.min_spend:
            voucher_discount = round(min(voucher.amount, subtotal), 2)
            applied = voucher

    payable = max(0.0, round(subtotal - voucher_discount, 2))
    min_balance = max(5.0, round(payable * 2, 2)) if billing == "hourly" else payable
    return QuoteResult(
        qty=qty,
        gpu_unit=gpu_unit,
        gpu_sub=gpu_sub,
        disk_sub=disk_sub,
        extra_disk=extra_disk,
        subtotal=subtotal,
        saved_by_package=saved,
        voucher_discount=voucher_discount,
        applied_voucher=applied,
        payable=payable,
        upfront=payable,
        min_balance_required=min_balance,
    )
