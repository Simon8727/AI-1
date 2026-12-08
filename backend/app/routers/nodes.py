from __future__ import annotations

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import GpuNode
from ..pricing import unit_gpu_price
from ..security import ApiError, AuthContext, ok_response, record_audit, require_admin

router = APIRouter(tags=["gpu-nodes"])


class AdminNodePatch(BaseModel):
    price_hour: float | None = None
    price_day: float | None = None
    price_week: float | None = None
    price_month: float | None = None
    stock: int | None = None
    rent_status: str | None = None


@router.get("/api/v1/gpu/nodes")
def list_nodes(
    request: Request,
    region: str | None = Query(default=None),
    series: str | None = Query(default=None),
    only_available: bool = Query(default=False),
    gpu_count: int = Query(default=1, ge=1, le=8),
    billing: str = Query(default="hourly"),
    sort_by: str = Query(default="price_asc"),
    db: Session = Depends(get_db),
):
    req_id = getattr(request.state, "request_id", None)
    nodes = db.query(GpuNode).filter(GpuNode.status == 1).all()
    filtered = []
    for n in nodes:
        if region and region != "全部区域" and n.region != region:
            continue
        if series and series != "全部机型" and n.series != series:
            continue
        if only_available and n.stock < gpu_count:
            continue
        filtered.append(n)

    if sort_by == "vram_desc":
        filtered.sort(key=lambda x: -x.vram_gb)
    elif sort_by == "stock_desc":
        filtered.sort(key=lambda x: -x.stock)
    else:
        filtered.sort(key=lambda x: unit_gpu_price(x, billing))

    return ok_response([n.to_dict() for n in filtered], req_id)


@router.get("/api/v1/gpu/nodes/{node_pk}")
def get_node(node_pk: str, request: Request, db: Session = Depends(get_db)):
    req_id = getattr(request.state, "request_id", None)
    node = db.query(GpuNode).filter((GpuNode.id == node_pk) | (GpuNode.node_id == node_pk)).first()
    if not node:
        raise ApiError(404, "NODE_NOT_FOUND", "算力节点不存在")
    return ok_response(node.to_dict(), req_id)


@router.patch("/api/v1/admin/gpu/nodes/{node_pk}")
def admin_update_node(
    node_pk: str,
    body: AdminNodePatch,
    auth: AuthContext = Depends(require_admin),
    db: Session = Depends(get_db),
):
    node = db.query(GpuNode).filter((GpuNode.id == node_pk) | (GpuNode.node_id == node_pk)).first()
    if not node:
        raise ApiError(404, "NODE_NOT_FOUND", "算力节点不存在")

    if body.price_hour is not None and body.price_hour > 0:
        node.price_hour = round(body.price_hour, 2)
    if body.price_day is not None and body.price_day > 0:
        node.price_day = round(body.price_day, 2)
    if body.price_week is not None and body.price_week > 0:
        node.price_week = round(body.price_week, 2)
    if body.price_month is not None and body.price_month > 0:
        node.price_month = round(body.price_month, 2)
    if body.stock is not None:
        node.stock = max(0, min(node.total_cards, int(body.stock)))
    if body.rent_status:
        node.rent_status = body.rent_status

    record_audit(db, auth.user.realname, "算力产品管理", f"更新算力节点 {node.name}", node.id)
    db.commit()
    return ok_response(node.to_dict(), auth.request_id)
