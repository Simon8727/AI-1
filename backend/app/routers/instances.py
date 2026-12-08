from __future__ import annotations

import json
import re
import secrets
from datetime import datetime

from fastapi import APIRouter, Depends, Header, Query, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .. import database
from ..database import get_db
from ..drivers import get_compute_driver
from ..models import (
    GpuImage,
    GpuInstance,
    GpuNode,
    IdempotencyRecord,
    Order,
    PaymentTransaction,
    Voucher,
    Wallet,
    WalletTransaction,
    now_str,
)
from ..pricing import (
    DISK_RATES,
    billing_label,
    billing_unit,
    calc_expire_at,
    quote_instance,
    unit_gpu_price,
)
from ..security import (
    ApiError,
    AuthContext,
    authenticate_bearer,
    ok_response,
    order_no,
    push_notification,
    record_audit,
    require_scope,
    uid,
)

router = APIRouter(prefix="/api/v1/instances", tags=["instances"])


class CreateInstanceRequest(BaseModel):
    product_id: str
    gpu_count: int = Field(default=1, ge=1, le=8)
    billing_mode: str = "hourly"
    duration: int = Field(default=1, ge=1, le=15)
    image_id: str
    disk_data_gb: int = Field(default=100, ge=50, le=2000)
    shared_mount: bool = True
    name: str = ""
    auto_shutdown: str = "6 小时后自动关机"
    auto_renew: bool = False
    voucher_id: str | None = None


class ChangeImageRequest(BaseModel):
    image_id: str


class SaveImageRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    tags: str = "私有镜像"
    desc: str = ""


class ExpandDiskRequest(BaseModel):
    add_gb: int = Field(..., ge=50, le=2000)


class RenewRequest(BaseModel):
    billing_mode: str = "monthly"
    duration: int = Field(default=1, ge=1, le=15)


class AddPortRequest(BaseModel):
    port: int = Field(..., ge=1, le=65535)
    name: str = ""


def _get_owned_instance(db: Session, inst_id: str, user_id: str) -> GpuInstance:
    ins = db.query(GpuInstance).filter(GpuInstance.id == inst_id, GpuInstance.user_id == user_id).first()
    if not ins:
        raise ApiError(404, "INSTANCE_NOT_FOUND", "容器实例不存在或无访问权限")
    return ins


def _get_or_create_wallet(db: Session, user_id: str) -> Wallet:
    w = db.query(Wallet).filter(Wallet.user_id == user_id).first()
    if not w:
        w = Wallet(user_id=user_id, balance=0.0, frozen=0.0, total_recharged=0.0, total_spent=0.0, updated_at=now_str())
        db.add(w)
        db.flush()
    return w


@router.get("")
def list_instances(
    status: str | None = Query(default=None),
    search: str | None = Query(default=None),
    auth: AuthContext = Depends(require_scope("gpu:read")),
    db: Session = Depends(get_db),
):
    rows = db.query(GpuInstance).filter(GpuInstance.user_id == auth.user.id).order_by(GpuInstance.created_at.desc()).all()
    q = (search or "").strip().lower()
    out = []
    for x in rows:
        if status == "运行中" and x.status not in ("运行中", "启动中", "重启中"):
            continue
        if status == "无卡模式" and x.status != "无卡模式":
            continue
        if status == "已关机" and x.status != "已关机":
            continue
        if q:
            hay = f"{x.name} {x.id} {x.gpu_name} {x.image_name} {x.region}".lower()
            if q not in hay:
                continue
        out.append(x.to_dict())
    return ok_response(out, auth.request_id)


@router.post("")
def create_instance(
    body: CreateInstanceRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    auth: AuthContext = Depends(require_scope("gpu:write")),
    db: Session = Depends(get_db),
):
    if idempotency_key:
        prev = db.query(IdempotencyRecord).filter(
            IdempotencyRecord.key == idempotency_key,
            IdempotencyRecord.user_id == auth.user.id,
        ).first()
        if prev:
            return ok_response(json.loads(prev.response_json), auth.request_id, message="idempotent_replay")

    node = db.query(GpuNode).filter((GpuNode.id == body.product_id) | (GpuNode.node_id == body.product_id)).first()
    if not node:
        raise ApiError(404, "NODE_NOT_FOUND", "算力节点不存在")
    if node.stock < body.gpu_count:
        raise ApiError(409, "INSUFFICIENT_GPU_STOCK", "当前节点可用卡数不足，请更换节点或卡数")

    image = db.query(GpuImage).filter(GpuImage.id == body.image_id).first()
    if not image:
        raise ApiError(404, "IMAGE_NOT_FOUND", "所选镜像不存在")

    voucher = None
    if body.voucher_id:
        voucher = db.query(Voucher).filter(Voucher.id == body.voucher_id, Voucher.user_id == auth.user.id).first()

    q = quote_instance(node, body.billing_mode, body.gpu_count, body.duration, body.disk_data_gb, voucher)
    wallet = _get_or_create_wallet(db, auth.user.id)
    if wallet.balance < q.min_balance_required:
        raise ApiError(
            402,
            "INSUFFICIENT_BALANCE",
            f"账户可用余额不足（需 ≥ ¥{q.min_balance_required:.2f}）",
            {"required": q.min_balance_required, "current_balance": round(wallet.balance, 2)},
        )

    # Atomic deduction & stock lock
    wallet.balance = round(wallet.balance - q.upfront, 2)
    wallet.total_spent = round(wallet.total_spent + q.upfront, 2)
    wallet.updated_at = now_str()
    if q.applied_voucher:
        q.applied_voucher.status = "已使用"

    node.stock = max(0, node.stock - body.gpu_count)
    if node.stock == 0:
        node.rent_status = "需预约"

    inst_id = f"ins-{datetime.now().strftime('%Y%m%d')}-{secrets.token_hex(2)}"
    auto_name = f"{re.sub(r'\\s+', '', node.series.lower())}-{re.sub(r'[^a-z0-9]', '', image.framework.lower())[:8]}-{inst_id[-3:]}"
    final_name = body.name.strip() or auto_name
    b_label = billing_label(body.billing_mode)
    b_unit = billing_unit(body.billing_mode)

    inst = GpuInstance(
        id=inst_id,
        user_id=auth.user.id,
        name=final_name,
        product_id=node.id,
        gpu_name=node.name,
        vram_gb=node.vram_gb,
        gpu_count=body.gpu_count,
        cpu_cores=node.cpu_cores * body.gpu_count,
        ram_gb=node.ram_gb * body.gpu_count,
        disk_sys=30,
        disk_data=max(50, body.disk_data_gb),
        shared_mount=body.shared_mount,
        region=node.region,
        node_id=node.node_id,
        image_id=image.id,
        image_name=image.name,
        image_type=image.img_type,
        cuda=image.cuda or "12.4",
        billing_mode=body.billing_mode,
        billing_label=b_label,
        duration_qty=q.qty,
        unit_price=q.gpu_unit,
        disk_hour_price=round(q.extra_disk * DISK_RATES["hourly"], 4),
        spent_amount=q.upfront,
        auto_shutdown=body.auto_shutdown if body.billing_mode == "hourly" else "包期不自动关机",
        auto_renew=body.auto_renew if body.billing_mode != "hourly" else False,
        status="启动中",
        no_gpu_mode=False,
        created_at=now_str(),
        expire_at=calc_expire_at(body.billing_mode, q.qty),
        last_billed_at=now_str(),
    )

    drv = get_compute_driver()
    prov = drv.provision(inst, node, image)
    inst.status = prov["status"]
    inst.ssh_host = prov["ssh_host"]
    inst.ssh_port = prov["ssh_port"]
    inst.ssh_user = prov["ssh_user"]
    inst.ssh_pwd = prov["ssh_pwd"]
    inst.jupyter_url = prov["jupyter_url"]
    inst.ports_json = json.dumps(prov["ports"], ensure_ascii=False)
    inst.metrics_json = json.dumps(prov["metrics"], ensure_ascii=False)
    inst.k8s_pod_name = prov["k8s_pod_name"]
    inst.k8s_pvc_name = prov["k8s_pvc_name"]
    db.add(inst)

    ord_no = order_no("AYC")
    db.add(Order(
        id=uid("o"),
        order_no=ord_no,
        user_id=auth.user.id,
        user_name=auth.user.realname,
        tenant_id=auth.user.tenant_id,
        item=f"{node.name} × {body.gpu_count} · {b_label}" + (f"（{q.qty}{b_unit}）" if body.billing_mode != "hourly" else "") + f" · {image.name}",
        category="AI算力",
        billing_mode=b_label,
        total_amount=q.upfront,
        status="进行中",
        payment_status="已支付",
        source="API/CLI" if auth.auth_type == "pat" else "自助控制台",
        created_at=now_str(),
    ))
    db.add(WalletTransaction(
        id=uid("wt"),
        user_id=auth.user.id,
        type="消费",
        title=f"创建实例 · {final_name}（{b_label}" + (f"，券减¥{q.voucher_discount}" if q.voucher_discount else "") + "）",
        amount=-q.upfront,
        balance_after=wallet.balance,
        ref_no=ord_no,
        channel="余额扣款",
        created_at=now_str(),
    ))
    db.add(PaymentTransaction(
        id=uid("p"),
        order_no=ord_no,
        user_id=auth.user.id,
        channel="账户余额",
        amount=q.upfront,
        status="成功",
        idempotency_key=f"idem_{ord_no[-10:]}",
        created_at=now_str(),
        paid_at=now_str(),
    ))
    push_notification(
        db,
        auth.user.id,
        "GPU 实例创建成功",
        f"实例 {final_name}（{node.name} × {body.gpu_count}，{b_label}）已扣款 ¥{q.upfront:.2f}，已开机就绪。",
        "服务",
    )
    record_audit(db, auth.user.realname, "容器实例", f"创建并开机 {final_name}", inst_id)

    payload = inst.to_dict()
    if idempotency_key:
        db.add(IdempotencyRecord(key=idempotency_key, user_id=auth.user.id, endpoint="POST /api/v1/instances", response_json=json.dumps(payload, ensure_ascii=False)))

    db.commit()
    return ok_response(payload, auth.request_id)


@router.post("/{inst_id}/stop")
def stop_instance(inst_id: str, auth: AuthContext = Depends(require_scope("gpu:write")), db: Session = Depends(get_db)):
    ins = _get_owned_instance(db, inst_id, auth.user.id)
    if ins.status == "运行中":
        node = db.query(GpuNode).filter(GpuNode.id == ins.product_id).first()
        if node:
            node.stock = min(node.total_cards, node.stock + ins.gpu_count)
            node.rent_status = "可租"
    res = get_compute_driver().stop(ins)
    ins.status = res["status"]
    ins.no_gpu_mode = False
    ins.metrics_json = json.dumps(res["metrics"], ensure_ascii=False)
    record_audit(db, auth.user.realname, "容器实例", "关机实例", ins.id)
    db.commit()
    return ok_response(ins.to_dict(), auth.request_id)


@router.post("/{inst_id}/start")
def start_instance(inst_id: str, auth: AuthContext = Depends(require_scope("gpu:write")), db: Session = Depends(get_db)):
    ins = _get_owned_instance(db, inst_id, auth.user.id)
    wallet = _get_or_create_wallet(db, auth.user.id)
    if ins.billing_mode == "hourly" and wallet.balance < 5.0:
        raise ApiError(402, "INSUFFICIENT_BALANCE", "账户余额不足 ¥5，请先充值后再开机")
    node = db.query(GpuNode).filter(GpuNode.id == ins.product_id).first()
    if node and node.stock < ins.gpu_count:
        raise ApiError(409, "INSUFFICIENT_GPU_STOCK", "当前宿主机余卡不足，可使用「无卡模式开机」导出数据或稍后重试")
    if node:
        node.stock = max(0, node.stock - ins.gpu_count)
        if node.stock == 0:
            node.rent_status = "需预约"
    res = get_compute_driver().start(ins, node, no_gpu=False)
    ins.status = res["status"]
    ins.no_gpu_mode = False
    ins.metrics_json = json.dumps(res["metrics"], ensure_ascii=False)
    record_audit(db, auth.user.realname, "容器实例", "开机实例", ins.id)
    db.commit()
    return ok_response(ins.to_dict(), auth.request_id)


@router.post("/{inst_id}/start-nogpu")
def start_instance_nogpu(inst_id: str, auth: AuthContext = Depends(require_scope("gpu:write")), db: Session = Depends(get_db)):
    ins = _get_owned_instance(db, inst_id, auth.user.id)
    node = db.query(GpuNode).filter(GpuNode.id == ins.product_id).first()
    res = get_compute_driver().start(ins, node, no_gpu=True)
    ins.status = res["status"]
    ins.no_gpu_mode = True
    ins.metrics_json = json.dumps(res["metrics"], ensure_ascii=False)
    record_audit(db, auth.user.realname, "容器实例", "无卡模式开机", ins.id)
    db.commit()
    return ok_response(ins.to_dict(), auth.request_id)


@router.post("/{inst_id}/restart")
def restart_instance(inst_id: str, auth: AuthContext = Depends(require_scope("gpu:write")), db: Session = Depends(get_db)):
    ins = _get_owned_instance(db, inst_id, auth.user.id)
    res = get_compute_driver().restart(ins)
    ins.status = res["status"]
    record_audit(db, auth.user.realname, "容器实例", "重启实例", ins.id)
    db.commit()
    return ok_response(ins.to_dict(), auth.request_id)


@router.post("/{inst_id}/change-image")
def change_instance_image(
    inst_id: str,
    body: ChangeImageRequest,
    auth: AuthContext = Depends(require_scope("gpu:write")),
    db: Session = Depends(get_db),
):
    ins = _get_owned_instance(db, inst_id, auth.user.id)
    img = db.query(GpuImage).filter(GpuImage.id == body.image_id).first()
    if not img:
        raise ApiError(404, "IMAGE_NOT_FOUND", "目标镜像不存在")
    get_compute_driver().change_image(ins, img)
    ins.image_id = img.id
    ins.image_name = img.name
    ins.image_type = img.img_type
    ins.cuda = img.cuda or "12.4"
    record_audit(db, auth.user.realname, "容器实例", f"更换镜像为 {img.name}", ins.id)
    push_notification(db, auth.user.id, "镜像更换完成", f"实例 {ins.name} 已切换至镜像「{img.name}」，数据盘文件已保留。", "服务")
    db.commit()
    return ok_response({"instance": ins.to_dict(), "image": img.to_dict()}, auth.request_id)


@router.post("/{inst_id}/save-image")
def save_instance_image(
    inst_id: str,
    body: SaveImageRequest,
    auth: AuthContext = Depends(require_scope("image:write")),
    db: Session = Depends(get_db),
):
    ins = _get_owned_instance(db, inst_id, auth.user.id)
    docker_uri = get_compute_driver().save_image(ins, body.name.strip(), auth.user.username)
    new_id = f"IMGCUST{order_no('')[0:14]}{secrets.randbelow(900)+100}"
    tags = [t.strip() for t in re.split(r"[,，]", body.tags or "私有镜像") if t.strip()]
    ports_raw = [f"{p['port']} ({p['name']})" for p in json.loads(ins.ports_json or "[]")]
    item = GpuImage(
        id=new_id,
        img_type="03",
        category="我的镜像",
        name=body.name.strip(),
        os="Ubuntu 22.04 LTS",
        framework="Custom Snapshot",
        cuda=ins.cuda or "12.4",
        python="3.11",
        size_gb=18.4,
        min_vram=ins.vram_gb or 24,
        ports_json=json.dumps(ports_raw, ensure_ascii=False),
        desc=body.desc.strip() or f"从实例 {ins.name} 打包保存的私有镜像。",
        tags_json=json.dumps(tags, ensure_ascii=False),
        official=False,
        owner_id=auth.user.id,
        source_instance=ins.id,
        docker_uri=docker_uri,
        created_at=now_str(),
    )
    db.add(item)
    push_notification(db, auth.user.id, "私有镜像保存成功", f"已将实例 {ins.name} 打包为「{item.name}」。", "服务")
    record_audit(db, auth.user.realname, "镜像中心", f"从实例保存镜像 {item.name}", new_id)
    db.commit()
    return ok_response(item.to_dict(), auth.request_id)


@router.post("/{inst_id}/expand-disk")
def expand_instance_disk(
    inst_id: str,
    body: ExpandDiskRequest,
    auth: AuthContext = Depends(require_scope("gpu:write")),
    db: Session = Depends(get_db),
):
    ins = _get_owned_instance(db, inst_id, auth.user.id)
    fee = round(body.add_gb * 0.45, 2)
    wallet = _get_or_create_wallet(db, auth.user.id)
    if wallet.balance < fee:
        raise ApiError(402, "INSUFFICIENT_BALANCE", f"余额不足，需要 ¥{fee:.2f}")
    get_compute_driver().expand_disk(ins, ins.disk_data + body.add_gb)
    wallet.balance = round(wallet.balance - fee, 2)
    wallet.total_spent = round(wallet.total_spent + fee, 2)
    wallet.updated_at = now_str()
    ins.disk_data += body.add_gb
    ins.spent_amount = round(ins.spent_amount + fee, 2)
    db.add(WalletTransaction(
        id=uid("wt"),
        user_id=auth.user.id,
        type="消费",
        title=f"数据盘扩容 +{body.add_gb}GB · {ins.name}",
        amount=-fee,
        balance_after=wallet.balance,
        ref_no=order_no("AYC"),
        channel="余额扣款",
        created_at=now_str(),
    ))
    record_audit(db, auth.user.realname, "容器实例", f"扩容数据盘 +{body.add_gb}GB", ins.id)
    db.commit()
    return ok_response({"disk_data": ins.disk_data, "fee": fee, "balance": wallet.balance}, auth.request_id)


@router.post("/{inst_id}/renew")
def renew_instance(
    inst_id: str,
    body: RenewRequest,
    auth: AuthContext = Depends(require_scope("gpu:write")),
    db: Session = Depends(get_db),
):
    ins = _get_owned_instance(db, inst_id, auth.user.id)
    node = db.query(GpuNode).filter(GpuNode.id == ins.product_id).first()
    if not node:
        raise ApiError(404, "NODE_NOT_FOUND", "关联算力节点不存在")
    unit = unit_gpu_price(node, body.billing_mode)
    total = round(unit * ins.gpu_count * body.duration, 2)
    wallet = _get_or_create_wallet(db, auth.user.id)
    if wallet.balance < total:
        raise ApiError(402, "INSUFFICIENT_BALANCE", f"余额不足（需 ¥{total:.2f}），请先充值")

    b_label = billing_label(body.billing_mode)
    b_unit = billing_unit(body.billing_mode)
    wallet.balance = round(wallet.balance - total, 2)
    wallet.total_spent = round(wallet.total_spent + total, 2)
    wallet.updated_at = now_str()
    ins.billing_mode = body.billing_mode
    ins.billing_label = b_label
    ins.unit_price = unit
    ins.expire_at = calc_expire_at(body.billing_mode, body.duration)
    ins.spent_amount = round(ins.spent_amount + total, 2)

    ref = order_no("AYC")
    db.add(Order(
        id=uid("o"),
        order_no=ref,
        user_id=auth.user.id,
        user_name=auth.user.realname,
        item=f"{ins.name} · {b_label}续费 ({body.duration}{b_unit})",
        category="AI算力",
        billing_mode=b_label,
        total_amount=total,
        status="已完成",
        payment_status="已支付",
        source="自助控制台",
        created_at=now_str(),
    ))
    db.add(WalletTransaction(
        id=uid("wt"),
        user_id=auth.user.id,
        type="消费",
        title=f"实例{b_label}续费 · {ins.name}",
        amount=-total,
        balance_after=wallet.balance,
        ref_no=ref,
        channel="余额扣款",
        created_at=now_str(),
    ))
    record_audit(db, auth.user.realname, "容器实例", f"{b_label}续费 ¥{total:.2f}", ins.id)
    db.commit()
    return ok_response({"billing_label": b_label, "expire_at": ins.expire_at, "total": total, "instance": ins.to_dict()}, auth.request_id)


@router.post("/{inst_id}/ports")
def add_instance_port(
    inst_id: str,
    body: AddPortRequest,
    auth: AuthContext = Depends(require_scope("gpu:write")),
    db: Session = Depends(get_db),
):
    ins = _get_owned_instance(db, inst_id, auth.user.id)
    ports = json.loads(ins.ports_json or "[]")
    if any(int(p.get("port", 0)) == body.port for p in ports):
        raise ApiError(409, "PORT_EXISTS", "该端口已配置映射")
    entry = get_compute_driver().add_port(ins, body.port, body.name.strip())
    ports.append(entry)
    ins.ports_json = json.dumps(ports, ensure_ascii=False)
    record_audit(db, auth.user.realname, "容器实例", f"暴露端口 {body.port}", ins.id)
    db.commit()
    return ok_response(entry, auth.request_id)


@router.delete("/{inst_id}")
def release_instance(inst_id: str, auth: AuthContext = Depends(require_scope("gpu:write")), db: Session = Depends(get_db)):
    ins = _get_owned_instance(db, inst_id, auth.user.id)
    refund = round(ins.unit_price * ins.gpu_count * 0.25, 2) if ins.billing_mode != "hourly" else 0.0
    if ins.status in ("运行中", "启动中"):
        node = db.query(GpuNode).filter(GpuNode.id == ins.product_id).first()
        if node:
            node.stock = min(node.total_cards, node.stock + ins.gpu_count)
            node.rent_status = "可租"
    get_compute_driver().release(ins)
    name = ins.name
    db.delete(ins)
    if refund > 0:
        wallet = _get_or_create_wallet(db, auth.user.id)
        wallet.balance = round(wallet.balance + refund, 2)
        wallet.updated_at = now_str()
        db.add(WalletTransaction(
            id=uid("wt"),
            user_id=auth.user.id,
            type="退款",
            title=f"释放包期实例按比例退费 · {name}",
            amount=refund,
            balance_after=wallet.balance,
            ref_no=order_no("REF"),
            channel="原路退回余额",
            created_at=now_str(),
        ))
    push_notification(db, auth.user.id, "实例已释放", f"实例 {name} 已释放销毁。", "服务")
    record_audit(db, auth.user.realname, "容器实例", "释放实例", inst_id)
    db.commit()
    return ok_response({"id": inst_id, "name": name, "refund": refund}, auth.request_id)


@router.get("/{inst_id}/connect")
def get_connect_info(inst_id: str, auth: AuthContext = Depends(require_scope("gpu:read")), db: Session = Depends(get_db)):
    ins = _get_owned_instance(db, inst_id, auth.user.id)
    return ok_response({
        "instance_id": ins.id,
        "ssh_host": ins.ssh_host,
        "ssh_port": ins.ssh_port,
        "ssh_user": ins.ssh_user,
        "ssh_pwd": ins.ssh_pwd,
        "ssh_cmd": f"ssh -p {ins.ssh_port} {ins.ssh_user}@{ins.ssh_host}",
        "jupyter_url": ins.jupyter_url,
        "ports": json.loads(ins.ports_json or "[]"),
    }, auth.request_id)


@router.get("/{inst_id}/metrics")
def get_instance_metrics(inst_id: str, auth: AuthContext = Depends(require_scope("gpu:read")), db: Session = Depends(get_db)):
    ins = _get_owned_instance(db, inst_id, auth.user.id)
    metrics = get_compute_driver().get_metrics(ins)
    ins.metrics_json = json.dumps(metrics, ensure_ascii=False)
    db.commit()
    return ok_response(metrics, auth.request_id)


@router.websocket("/{inst_id}/terminal")
async def terminal_ws(websocket: WebSocket, inst_id: str, token: str = Query(default="")):
    db = database.SessionLocal()
    try:
        auth = authenticate_bearer(token, db)
        ins = _get_owned_instance(db, inst_id, auth.user.id)
    except ApiError as err:
        await websocket.close(code=4401, reason=err.message)
        db.close()
        return

    await websocket.accept()
    drv = get_compute_driver()
    banner = (
        f"Welcome to 智算云创AICloud GPU Container [{drv.name.upper()} Backend WS] ({ins.image_name})\n"
        f"Instance: {ins.id} | Region: {ins.region} | Mode: {ins.status}\n"
        f"root@{ins.name}:~# nvidia-smi\n{drv.exec_command(ins, 'nvidia-smi')}\n"
    )
    await websocket.send_json({"type": "output", "data": banner})

    try:
        while True:
            raw = await websocket.receive_text()
            try:
                msg = json.loads(raw)
                cmd = str(msg.get("cmd", "")).strip()
            except Exception:
                cmd = raw.strip()
            if cmd == "clear":
                await websocket.send_json({"type": "clear"})
                continue
            out = drv.exec_command(ins, cmd)
            await websocket.send_json({"type": "output", "data": f"\nroot@{ins.name}:~# {cmd}\n{out}\n"})
    except WebSocketDisconnect:
        pass
    finally:
        db.close()
