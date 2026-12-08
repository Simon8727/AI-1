from __future__ import annotations

from fastapi import APIRouter, Depends, Header, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Invoice, Order, Voucher, Wallet, WalletTransaction, now_str
from ..payment import create_recharge_intent, settle_payment_webhook
from ..security import (
    ApiError,
    AuthContext,
    get_current_auth,
    ok_response,
    push_notification,
    record_audit,
    require_scope,
    uid,
)

router = APIRouter(tags=["wallet-and-payment"])


class RechargeRequest(BaseModel):
    amount: float = Field(..., ge=10)
    channel: str = "微信支付"
    auto_settle_sandbox: bool = True


class InvoiceRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    type: str = "增值税电子普通发票"
    amount: float = Field(..., gt=0)


class PaymentWebhookPayload(BaseModel):
    order_no: str
    amount: float
    external_trade_no: str
    timestamp: int
    signature: str


@router.get("/api/v1/wallet")
def get_wallet(auth: AuthContext = Depends(require_scope("wallet:read")), db: Session = Depends(get_db)):
    w = db.query(Wallet).filter(Wallet.user_id == auth.user.id).first()
    if not w:
        w = Wallet(user_id=auth.user.id, balance=0.0, frozen=0.0, total_recharged=0.0, total_spent=0.0, updated_at=now_str())
        db.add(w)
        db.commit()
    return ok_response(w.to_dict(), auth.request_id)


@router.get("/api/v1/wallet/transactions")
def list_transactions(auth: AuthContext = Depends(require_scope("wallet:read")), db: Session = Depends(get_db)):
    rows = db.query(WalletTransaction).filter(WalletTransaction.user_id == auth.user.id).order_by(WalletTransaction.created_at.desc()).all()
    return ok_response([r.to_dict() for r in rows], auth.request_id)


@router.post("/api/v1/wallet/recharge")
def recharge(
    body: RechargeRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    res = create_recharge_intent(
        db=db,
        user_id=auth.user.id,
        amount=body.amount,
        channel=body.channel,
        idempotency_key=idempotency_key,
        auto_settle_sandbox=body.auto_settle_sandbox,
    )
    return ok_response(res, auth.request_id)


@router.post("/api/v1/webhooks/pay/{channel}")
def pay_webhook(channel: str, body: PaymentWebhookPayload, request: Request, db: Session = Depends(get_db)):
    req_id = getattr(request.state, "request_id", None)
    res = settle_payment_webhook(
        db=db,
        channel=channel,
        order_no_val=body.order_no,
        amount=body.amount,
        external_trade_no=body.external_trade_no,
        timestamp=body.timestamp,
        signature=body.signature,
    )
    return ok_response(res, req_id)


@router.get("/api/v1/wallet/vouchers")
def list_vouchers(auth: AuthContext = Depends(require_scope("wallet:read")), db: Session = Depends(get_db)):
    rows = db.query(Voucher).filter(Voucher.user_id == auth.user.id).all()
    return ok_response([r.to_dict() for r in rows], auth.request_id)


@router.post("/api/v1/wallet/vouchers/claim")
def claim_dev_voucher(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    exists = db.query(Voucher).filter(Voucher.user_id == auth.user.id, Voucher.name == "开发者算力补贴券").first()
    if exists:
        raise ApiError(409, "VOUCHER_ALREADY_CLAIMED", "您已领取过该开发者补贴券")
    v = Voucher(
        id=uid("vc"),
        user_id=auth.user.id,
        name="开发者算力补贴券",
        amount=100,
        min_spend=200,
        scope="全计费方式通用",
        expire_at="2027-03-31",
        status="可用",
    )
    db.add(v)
    push_notification(db, auth.user.id, "代金券到账", "开发者算力补贴券（¥100，满 ¥200 可用）已发放至您的账户。", "系统")
    db.commit()
    return ok_response(v.to_dict(), auth.request_id)


@router.get("/api/v1/wallet/invoices")
def list_invoices(auth: AuthContext = Depends(require_scope("wallet:read")), db: Session = Depends(get_db)):
    rows = db.query(Invoice).filter(Invoice.user_id == auth.user.id).order_by(Invoice.created_at.desc()).all()
    return ok_response([r.to_dict() for r in rows], auth.request_id)


@router.post("/api/v1/wallet/invoices")
def apply_invoice(body: InvoiceRequest, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    inv = Invoice(
        id=uid("inv"),
        user_id=auth.user.id,
        title=body.title.strip(),
        type=body.type,
        amount=round(body.amount, 2),
        status="已开具",
        created_at=now_str(),
    )
    db.add(inv)
    record_audit(db, auth.user.realname, "费用钱包", "申请开具电子发票", f"{inv.title} ¥{inv.amount:.2f}")
    db.commit()
    return ok_response(inv.to_dict(), auth.request_id)


@router.get("/api/v1/orders")
def list_orders(auth: AuthContext = Depends(require_scope("wallet:read")), db: Session = Depends(get_db)):
    rows = db.query(Order).filter(Order.user_id == auth.user.id).order_by(Order.created_at.desc()).all()
    return ok_response([r.to_dict() for r in rows], auth.request_id)
