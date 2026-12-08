from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from ..billing_worker import run_billing_tick
from ..config import settings
from ..database import get_db
from ..drivers import get_compute_driver
from ..models import (
    ApiKey,
    AuditLog,
    GpuImage,
    GpuInstance,
    GpuNode,
    Invoice,
    Notification,
    Order,
    PaymentTransaction,
    User,
    Voucher,
    Wallet,
    WalletTransaction,
)
from ..security import AuthContext, get_optional_auth, ok_response, require_admin

router = APIRouter(tags=["system-and-admin"])


@router.get("/api/v1/health")
def health(request: Request, db: Session = Depends(get_db)):
    req_id = getattr(request.state, "request_id", None)
    return ok_response({
        "status": "ok",
        "version": "2.0.0-phase2",
        "compute_driver": get_compute_driver().name,
        "pay_mode": settings.pay_mode,
        "database": "sqlite" if settings.database_url.startswith("sqlite") else "postgresql",
        "nodes_count": db.query(GpuNode).count(),
        "instances_count": db.query(GpuInstance).count(),
    }, req_id)


@router.get("/api/v1/bootstrap")
def bootstrap_state(
    request: Request,
    auth: AuthContext | None = Depends(get_optional_auth),
    db: Session = Depends(get_db),
):
    """Hydrate frontend Store.state cleanly from real SQLite/PostgreSQL backend in 1 call."""
    req_id = getattr(request.state, "request_id", None)
    nodes = [n.to_dict() for n in db.query(GpuNode).all()]
    uid_cur = auth.user.id if auth else None
    all_images = db.query(GpuImage).order_by(GpuImage.created_at.desc()).all()
    images = [
        im.to_dict()
        for im in all_images
        if im.img_type != "03" or (uid_cur and im.owner_id == uid_cur)
    ]

    data = {
        "driver": get_compute_driver().name,
        "pay_mode": settings.pay_mode,
        "user": auth.user.to_dict() if auth else None,
        "gpuProducts": nodes,
        "gpuImages": images,
    }
    if auth:
        u = auth.user
        w = db.query(Wallet).filter(Wallet.user_id == u.id).first()
        data.update({
            "wallet": w.to_dict() if w else {"user_id": u.id, "balance": 0.0, "frozen": 0.0, "total_recharged": 0.0, "total_spent": 0.0},
            "gpuInstances": [x.to_dict() for x in db.query(GpuInstance).filter(GpuInstance.user_id == u.id).order_by(GpuInstance.created_at.desc()).all()],
            "vouchers": [x.to_dict() for x in db.query(Voucher).filter(Voucher.user_id == u.id).all()],
            "walletTransactions": [x.to_dict() for x in db.query(WalletTransaction).filter(WalletTransaction.user_id == u.id).order_by(WalletTransaction.created_at.desc()).all()],
            "orders": [x.to_dict() for x in db.query(Order).filter(Order.user_id == u.id).order_by(Order.created_at.desc()).all()],
            "invoices": [x.to_dict() for x in db.query(Invoice).filter(Invoice.user_id == u.id).order_by(Invoice.created_at.desc()).all()],
            "apiKeys": [x.to_dict() for x in db.query(ApiKey).filter(ApiKey.user_id == u.id).order_by(ApiKey.created_at.desc()).all()],
            "messages": [x.to_dict() for x in db.query(Notification).filter(Notification.user_id == u.id).order_by(Notification.time.desc()).all()],
            "paymentTransactions": [x.to_dict() for x in db.query(PaymentTransaction).filter(PaymentTransaction.user_id == u.id).order_by(PaymentTransaction.created_at.desc()).all()],
        })
        if u.is_admin:
            data["admin"] = {
                "users": [x.to_dict() for x in db.query(User).all()],
                "allOrders": [x.to_dict() for x in db.query(Order).order_by(Order.created_at.desc()).all()],
                "auditLogs": [x.to_dict() for x in db.query(AuditLog).order_by(AuditLog.time.desc()).limit(100).all()],
            }
    return ok_response(data, req_id)


@router.get("/api/v1/admin/overview")
def admin_overview(auth: AuthContext = Depends(require_admin), db: Session = Depends(get_db)):
    nodes = db.query(GpuNode).all()
    return ok_response({
        "users_total": db.query(User).count(),
        "nodes_total": len(nodes),
        "cards_total": sum(n.total_cards for n in nodes),
        "cards_free": sum(n.stock for n in nodes),
        "instances_running": db.query(GpuInstance).filter(GpuInstance.status == "运行中").count(),
        "images_total": db.query(GpuImage).count(),
        "orders_total": db.query(Order).count(),
        "compute_driver": get_compute_driver().name,
    }, auth.request_id)


@router.get("/api/v1/admin/audit-logs")
def admin_audit_logs(auth: AuthContext = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.query(AuditLog).order_by(AuditLog.time.desc()).limit(100).all()
    return ok_response([r.to_dict() for r in rows], auth.request_id)


@router.post("/api/v1/admin/billing/tick")
def admin_trigger_billing_tick(
    minutes: float = 1.0,
    auth: AuthContext = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin-only manual trigger for minute-level pay-as-you-go billing tick (great for testing & ops)."""
    res = run_billing_tick(db, elapsed_minutes=max(0.1, min(minutes, 1440.0)))
    return ok_response(res, auth.request_id)
