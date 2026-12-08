from __future__ import annotations

import json
from datetime import datetime
from typing import Any

from sqlalchemy import Boolean, Float, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from .database import Base


def now_str() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def _jloads(raw: str | None, default: Any) -> Any:
    if not raw:
        return default
    try:
        return json.loads(raw)
    except Exception:
        return default


def _jdumps(val: Any) -> str:
    return json.dumps(val, ensure_ascii=False)


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    username: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    realname: Mapped[str] = mapped_column(String(128), nullable=False)
    phone: Mapped[str] = mapped_column(String(64), default="")
    email: Mapped[str] = mapped_column(String(128), default="")
    password_hash: Mapped[str] = mapped_column(String(256), nullable=False)
    status: Mapped[int] = mapped_column(Integer, default=1)
    role: Mapped[str] = mapped_column(String(64), default="个人开发者")
    tenant_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[str] = mapped_column(String(32), default=now_str)
    last_login: Mapped[str] = mapped_column(String(32), default=now_str)

    @property
    def is_admin(self) -> bool:
        return self.role in ("超级管理员", "运营管理员") or self.username == "admin"

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "username": self.username,
            "realname": self.realname,
            "phone": self.phone,
            "email": self.email,
            "status": self.status,
            "role": self.role,
            "is_admin": self.is_admin,
            "tenant_id": self.tenant_id,
            "created_at": self.created_at,
            "last_login": self.last_login,
        }


class Wallet(Base):
    __tablename__ = "wallets"

    user_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    balance: Mapped[float] = mapped_column(Float, default=0.0)
    frozen: Mapped[float] = mapped_column(Float, default=0.0)
    total_recharged: Mapped[float] = mapped_column(Float, default=0.0)
    total_spent: Mapped[float] = mapped_column(Float, default=0.0)
    updated_at: Mapped[str] = mapped_column(String(32), default=now_str)

    def to_dict(self) -> dict[str, Any]:
        return {
            "user_id": self.user_id,
            "balance": round(self.balance, 2),
            "frozen": round(self.frozen, 2),
            "total_recharged": round(self.total_recharged, 2),
            "total_spent": round(self.total_spent, 2),
            "updated_at": self.updated_at,
        }


class WalletTransaction(Base):
    __tablename__ = "wallet_transactions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    type: Mapped[str] = mapped_column(String(32), nullable=False)
    title: Mapped[str] = mapped_column(String(256), nullable=False)
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    balance_after: Mapped[float] = mapped_column(Float, nullable=False)
    ref_no: Mapped[str] = mapped_column(String(64), index=True, default="")
    channel: Mapped[str] = mapped_column(String(64), default="")
    created_at: Mapped[str] = mapped_column(String(32), default=now_str)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "type": self.type,
            "title": self.title,
            "amount": round(self.amount, 2),
            "balance_after": round(self.balance_after, 2),
            "ref_no": self.ref_no,
            "channel": self.channel,
            "created_at": self.created_at,
        }


class Voucher(Base):
    __tablename__ = "vouchers"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    min_spend: Mapped[float] = mapped_column(Float, default=0.0)
    scope: Mapped[str] = mapped_column(String(64), default="全计费方式通用")
    expire_at: Mapped[str] = mapped_column(String(32), default="2027-03-31")
    status: Mapped[str] = mapped_column(String(32), default="可用")

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "name": self.name,
            "amount": round(self.amount, 2),
            "min_spend": round(self.min_spend, 2),
            "scope": self.scope,
            "expire_at": self.expire_at,
            "status": self.status,
        }


class Invoice(Base):
    __tablename__ = "invoices"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    type: Mapped[str] = mapped_column(String(64), default="增值税电子普通发票")
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="已开具")
    created_at: Mapped[str] = mapped_column(String(32), default=now_str)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "title": self.title,
            "type": self.type,
            "amount": round(self.amount, 2),
            "status": self.status,
            "created_at": self.created_at,
        }


class Order(Base):
    __tablename__ = "orders"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    order_no: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    user_name: Mapped[str] = mapped_column(String(128), default="")
    tenant_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    item: Mapped[str] = mapped_column(String(256), nullable=False)
    category: Mapped[str] = mapped_column(String(64), default="AI算力")
    billing_mode: Mapped[str] = mapped_column(String(32), default="按量计费")
    total_amount: Mapped[float] = mapped_column(Float, default=0.0)
    status: Mapped[str] = mapped_column(String(32), default="进行中")
    payment_status: Mapped[str] = mapped_column(String(32), default="已支付")
    source: Mapped[str] = mapped_column(String(64), default="自助控制台")
    created_at: Mapped[str] = mapped_column(String(32), default=now_str)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "order_no": self.order_no,
            "user_id": self.user_id,
            "user_name": self.user_name,
            "tenant_id": self.tenant_id,
            "item": self.item,
            "category": self.category,
            "billing_mode": self.billing_mode,
            "total_amount": round(self.total_amount, 2),
            "status": self.status,
            "payment_status": self.payment_status,
            "source": self.source,
            "created_at": self.created_at,
        }


class PaymentTransaction(Base):
    __tablename__ = "payment_transactions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    order_no: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    user_id: Mapped[str] = mapped_column(String(64), index=True, default="")
    channel: Mapped[str] = mapped_column(String(64), nullable=False)
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="待支付")
    idempotency_key: Mapped[str] = mapped_column(String(128), unique=True, index=True, nullable=False)
    external_trade_no: Mapped[str] = mapped_column(String(128), default="")
    created_at: Mapped[str] = mapped_column(String(32), default=now_str)
    paid_at: Mapped[str | None] = mapped_column(String(32), nullable=True)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "order_no": self.order_no,
            "user_id": self.user_id,
            "channel": self.channel,
            "amount": round(self.amount, 2),
            "status": self.status,
            "idempotency_key": self.idempotency_key,
            "external_trade_no": self.external_trade_no,
            "created_at": self.created_at,
            "paid_at": self.paid_at,
        }


class GpuNode(Base):
    __tablename__ = "gpu_nodes"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    node_id: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    region: Mapped[str] = mapped_column(String(64), nullable=False)
    region_code: Mapped[str] = mapped_column(String(16), default="hz")
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    series: Mapped[str] = mapped_column(String(64), nullable=False)
    vram: Mapped[str] = mapped_column(String(32), default="24GB")
    vram_gb: Mapped[int] = mapped_column(Integer, default=24)
    gpu_count: Mapped[int] = mapped_column(Integer, default=1)
    max_gpus: Mapped[int] = mapped_column(Integer, default=8)
    cpu: Mapped[str] = mapped_column(String(32), default="16 vCPU")
    cpu_cores: Mapped[int] = mapped_column(Integer, default=16)
    memory: Mapped[str] = mapped_column(String(32), default="64GB")
    ram_gb: Mapped[int] = mapped_column(Integer, default=64)
    storage: Mapped[str] = mapped_column(String(64), default="50GB NVMe")
    disk_sys: Mapped[int] = mapped_column(Integer, default=30)
    disk_data_max: Mapped[int] = mapped_column(Integer, default=2000)
    bandwidth: Mapped[str] = mapped_column(String(64), default="25Gbps")
    interconnect: Mapped[str] = mapped_column(String(64), default="PCIe 4.0 ×16")
    cuda_max: Mapped[str] = mapped_column(String(16), default="12.4")
    price_hour: Mapped[float] = mapped_column(Float, nullable=False)
    price_day: Mapped[float] = mapped_column(Float, nullable=False)
    price_week: Mapped[float] = mapped_column(Float, nullable=False)
    price_month: Mapped[float] = mapped_column(Float, nullable=False)
    stock: Mapped[int] = mapped_column(Integer, default=0)
    total_cards: Mapped[int] = mapped_column(Integer, default=8)
    rent_status: Mapped[str] = mapped_column(String(32), default="可租")
    status: Mapped[int] = mapped_column(Integer, default=1)
    tag: Mapped[str] = mapped_column(String(128), default="")
    hot: Mapped[bool] = mapped_column(Boolean, default=False)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "node_id": self.node_id,
            "region": self.region,
            "region_code": self.region_code,
            "name": self.name,
            "series": self.series,
            "vram": self.vram,
            "vram_gb": self.vram_gb,
            "gpu_count": self.gpu_count,
            "max_gpus": self.max_gpus,
            "cpu": self.cpu,
            "cpu_cores": self.cpu_cores,
            "memory": self.memory,
            "ram_gb": self.ram_gb,
            "storage": self.storage,
            "disk_sys": self.disk_sys,
            "disk_data_max": self.disk_data_max,
            "bandwidth": self.bandwidth,
            "interconnect": self.interconnect,
            "cuda_max": self.cuda_max,
            "price_hour": round(self.price_hour, 2),
            "price_day": round(self.price_day, 2),
            "price_week": round(self.price_week, 2),
            "price_month": round(self.price_month, 2),
            "stock": self.stock,
            "total_cards": self.total_cards,
            "rent_status": self.rent_status,
            "status": self.status,
            "tag": self.tag,
            "hot": self.hot,
        }


class GpuImage(Base):
    __tablename__ = "gpu_images"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    img_type: Mapped[str] = mapped_column(String(8), index=True, nullable=False)  # 01 | 02 | 03
    category: Mapped[str] = mapped_column(String(32), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    os: Mapped[str] = mapped_column(String(64), default="Ubuntu 22.04 LTS")
    framework: Mapped[str] = mapped_column(String(64), default="PyTorch")
    cuda: Mapped[str] = mapped_column(String(16), default="12.4")
    python: Mapped[str] = mapped_column(String(16), default="3.11")
    size_gb: Mapped[float] = mapped_column(Float, default=14.0)
    min_vram: Mapped[int] = mapped_column(Integer, default=16)
    ports_json: Mapped[str] = mapped_column(Text, default='["8888 (JupyterLab)"]')
    desc: Mapped[str] = mapped_column(Text, default="")
    tags_json: Mapped[str] = mapped_column(Text, default="[]")
    official: Mapped[bool] = mapped_column(Boolean, default=True)
    author: Mapped[str] = mapped_column(String(64), default="")
    owner_id: Mapped[str | None] = mapped_column(String(64), index=True, nullable=True)
    source_instance: Mapped[str | None] = mapped_column(String(64), nullable=True)
    docker_uri: Mapped[str] = mapped_column(String(256), default="")
    created_at: Mapped[str] = mapped_column(String(32), default=now_str)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "imgType": self.img_type,
            "category": self.category,
            "name": self.name,
            "os": self.os,
            "framework": self.framework,
            "cuda": self.cuda,
            "python": self.python,
            "size_gb": self.size_gb,
            "min_vram": self.min_vram,
            "ports": _jloads(self.ports_json, []),
            "desc": self.desc,
            "tags": _jloads(self.tags_json, []),
            "official": self.official,
            "author": self.author,
            "owner_id": self.owner_id,
            "source_instance": self.source_instance,
            "docker_uri": self.docker_uri,
            "created_at": self.created_at,
        }


class GpuInstance(Base):
    __tablename__ = "gpu_instances"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    product_id: Mapped[str] = mapped_column(String(64), nullable=False)
    gpu_name: Mapped[str] = mapped_column(String(128), nullable=False)
    vram_gb: Mapped[int] = mapped_column(Integer, default=24)
    gpu_count: Mapped[int] = mapped_column(Integer, default=1)
    cpu_cores: Mapped[int] = mapped_column(Integer, default=16)
    ram_gb: Mapped[int] = mapped_column(Integer, default=64)
    disk_sys: Mapped[int] = mapped_column(Integer, default=30)
    disk_data: Mapped[int] = mapped_column(Integer, default=100)
    shared_mount: Mapped[bool] = mapped_column(Boolean, default=True)
    region: Mapped[str] = mapped_column(String(64), default="")
    node_id: Mapped[str] = mapped_column(String(64), default="")
    image_id: Mapped[str] = mapped_column(String(64), default="")
    image_name: Mapped[str] = mapped_column(String(200), default="")
    image_type: Mapped[str] = mapped_column(String(8), default="01")
    cuda: Mapped[str] = mapped_column(String(16), default="12.4")
    billing_mode: Mapped[str] = mapped_column(String(16), default="hourly")
    billing_label: Mapped[str] = mapped_column(String(32), default="按量计费")
    duration_qty: Mapped[int] = mapped_column(Integer, default=1)
    unit_price: Mapped[float] = mapped_column(Float, default=0.0)
    disk_hour_price: Mapped[float] = mapped_column(Float, default=0.0)
    spent_amount: Mapped[float] = mapped_column(Float, default=0.0)
    auto_shutdown: Mapped[str] = mapped_column(String(64), default="6 小时后自动关机")
    auto_renew: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(32), default="运行中")
    no_gpu_mode: Mapped[bool] = mapped_column(Boolean, default=False)
    ssh_host: Mapped[str] = mapped_column(String(128), default="")
    ssh_port: Mapped[int] = mapped_column(Integer, default=30022)
    ssh_user: Mapped[str] = mapped_column(String(32), default="root")
    ssh_pwd: Mapped[str] = mapped_column(String(64), default="")
    jupyter_url: Mapped[str] = mapped_column(String(256), default="")
    ports_json: Mapped[str] = mapped_column(Text, default="[]")
    metrics_json: Mapped[str] = mapped_column(Text, default="{}")
    k8s_pod_name: Mapped[str] = mapped_column(String(128), default="")
    k8s_pvc_name: Mapped[str] = mapped_column(String(128), default="")
    created_at: Mapped[str] = mapped_column(String(32), default=now_str)
    expire_at: Mapped[str] = mapped_column(String(64), default="按量随用随停")
    last_billed_at: Mapped[str] = mapped_column(String(32), default=now_str)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "name": self.name,
            "product_id": self.product_id,
            "gpu_name": self.gpu_name,
            "vram_gb": self.vram_gb,
            "gpu_count": self.gpu_count,
            "cpu_cores": self.cpu_cores,
            "ram_gb": self.ram_gb,
            "disk_sys": self.disk_sys,
            "disk_data": self.disk_data,
            "shared_mount": self.shared_mount,
            "region": self.region,
            "node_id": self.node_id,
            "image_id": self.image_id,
            "image_name": self.image_name,
            "image_type": self.image_type,
            "cuda": self.cuda,
            "billing_mode": self.billing_mode,
            "billing_label": self.billing_label,
            "duration_qty": self.duration_qty,
            "unit_price": round(self.unit_price, 2),
            "disk_hour_price": round(self.disk_hour_price, 4),
            "spent_amount": round(self.spent_amount, 2),
            "auto_shutdown": self.auto_shutdown,
            "auto_renew": self.auto_renew,
            "status": self.status,
            "no_gpu_mode": self.no_gpu_mode,
            "ssh_host": self.ssh_host,
            "ssh_port": self.ssh_port,
            "ssh_user": self.ssh_user,
            "ssh_pwd": self.ssh_pwd,
            "jupyter_url": self.jupyter_url,
            "ports": _jloads(self.ports_json, []),
            "metrics": _jloads(self.metrics_json, {}),
            "k8s_pod_name": self.k8s_pod_name,
            "k8s_pvc_name": self.k8s_pvc_name,
            "created_at": self.created_at,
            "expire_at": self.expire_at,
        }


class ApiKey(Base):
    __tablename__ = "api_keys"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    prefix: Mapped[str] = mapped_column(String(64), nullable=False)
    token_hash: Mapped[str] = mapped_column(String(128), unique=True, index=True, nullable=False)
    scopes: Mapped[str] = mapped_column(String(256), default="gpu:read gpu:write image:write wallet:read")
    created_at: Mapped[str] = mapped_column(String(32), default=now_str)
    last_used: Mapped[str] = mapped_column(String(32), default="尚未使用")
    status: Mapped[str] = mapped_column(String(32), default="有效")

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "name": self.name,
            "prefix": self.prefix,
            "scopes": self.scopes,
            "created_at": self.created_at,
            "last_used": self.last_used,
            "status": self.status,
        }


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    time: Mapped[str] = mapped_column(String(32), default=now_str)
    actor: Mapped[str] = mapped_column(String(128), default="系统")
    module: Mapped[str] = mapped_column(String(64), default="")
    action: Mapped[str] = mapped_column(String(256), default="")
    target: Mapped[str] = mapped_column(String(128), default="")
    ip: Mapped[str] = mapped_column(String(64), default="127.0.0.1")
    result: Mapped[str] = mapped_column(String(32), default="成功")

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "time": self.time,
            "actor": self.actor,
            "module": self.module,
            "action": self.action,
            "target": self.target,
            "ip": self.ip,
            "result": self.result,
        }


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    type: Mapped[str] = mapped_column(String(32), default="系统")
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    body: Mapped[str] = mapped_column(Text, default="")
    time: Mapped[str] = mapped_column(String(32), default=now_str)
    read: Mapped[bool] = mapped_column(Boolean, default=False)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "type": self.type,
            "title": self.title,
            "body": self.body,
            "time": self.time,
            "read": self.read,
        }


class IdempotencyRecord(Base):
    __tablename__ = "idempotency_records"

    key: Mapped[str] = mapped_column(String(128), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    endpoint: Mapped[str] = mapped_column(String(128), nullable=False)
    response_json: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[str] = mapped_column(String(32), default=now_str)
