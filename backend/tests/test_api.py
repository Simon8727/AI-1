from __future__ import annotations

import sys
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app import database
from app.billing_worker import run_billing_tick
from app.drivers.k8s_driver import K8sDriver
from app.main import app
from app.models import GpuImage, GpuInstance, GpuNode, Wallet
from app.payment import sign_webhook_payload
from app.seed import seed_database


@pytest.fixture()
def client(tmp_path: Path):
    db_file = tmp_path / "test_aiyc.db"
    database.configure_database(f"sqlite:///{db_file.as_posix()}")
    database.init_db()
    db = database.SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()

    with TestClient(app) as c:
        yield c


def _login(client: TestClient, username: str, password: str) -> str:
    r = client.post("/api/v1/auth/login", json={"username": username, "password": password})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["code"] == "SUCCESS"
    assert "X-Request-ID" in r.headers
    return body["data"]["access_token"]


def test_health_and_auth_and_role_isolation(client: TestClient):
    h = client.get("/api/v1/health")
    assert h.status_code == 200
    assert h.json()["data"]["compute_driver"] == "sim"

    # Bad password -> 401
    bad = client.post("/api/v1/auth/login", json={"username": "demo", "password": "wrong"})
    assert bad.status_code == 401

    demo_tok = _login(client, "demo", "demo123456")
    admin_tok = _login(client, "admin", "admin123456")

    # Role isolation: demo cannot access admin endpoints
    r_forbid = client.get("/api/v1/admin/overview", headers={"Authorization": f"Bearer {demo_tok}"})
    assert r_forbid.status_code == 403

    r_patch_forbid = client.patch(
        "/api/v1/admin/gpu/nodes/g_4090_hz",
        json={"price_hour": 2.5},
        headers={"Authorization": f"Bearer {demo_tok}"},
    )
    assert r_patch_forbid.status_code == 403

    # Admin can access overview and patch pricing
    r_ok = client.get("/api/v1/admin/overview", headers={"Authorization": f"Bearer {admin_tok}"})
    assert r_ok.status_code == 200
    assert r_ok.json()["data"]["nodes_total"] == 7

    r_patch = client.patch(
        "/api/v1/admin/gpu/nodes/g_4090_hz",
        json={"price_hour": 2.35, "rent_status": "需预约"},
        headers={"Authorization": f"Bearer {admin_tok}"},
    )
    assert r_patch.status_code == 200
    assert r_patch.json()["data"]["price_hour"] == 2.35
    assert r_patch.json()["data"]["rent_status"] == "需预约"


def test_pat_lifecycle_and_scopes(client: TestClient):
    tok = _login(client, "demo", "demo123456")
    hdr = {"Authorization": f"Bearer {tok}"}

    # Create read-only PAT
    cr = client.post("/api/v1/auth/tokens", json={"name": "readonly-ci", "scopes": "gpu:read wallet:read"}, headers=hdr)
    assert cr.status_code == 200
    pat_id = cr.json()["data"]["token"]["id"]
    plain = cr.json()["data"]["plain_token"]
    assert plain.startswith("aiyc_pat_live_")

    pat_hdr = {"Authorization": f"Bearer {plain}"}
    # Read allowed
    assert client.get("/api/v1/instances", headers=pat_hdr).status_code == 200
    assert client.get("/api/v1/wallet", headers=pat_hdr).status_code == 200

    # Write blocked by scope (missing gpu:write)
    r_write = client.post(
        "/api/v1/instances",
        json={"product_id": "g_4090_hz", "gpu_count": 1, "billing_mode": "hourly", "duration": 1, "image_id": "IMGODFT2026112600000000000000019"},
        headers=pat_hdr,
    )
    assert r_write.status_code == 403
    assert r_write.json()["code"] == "INSUFFICIENT_SCOPE"

    # Revoke PAT -> immediately rejected with 401
    rev = client.delete(f"/api/v1/auth/tokens/{pat_id}", headers=hdr)
    assert rev.status_code == 200
    assert client.get("/api/v1/instances", headers=pat_hdr).status_code == 401


def test_payment_webhook_hmac_and_idempotency(client: TestClient):
    tok = _login(client, "demo", "demo123456")
    hdr = {"Authorization": f"Bearer {tok}"}

    w0 = client.get("/api/v1/wallet", headers=hdr).json()["data"]["balance"]

    # Create unpaid recharge intent (auto_settle_sandbox=False)
    intent = client.post(
        "/api/v1/wallet/recharge",
        json={"amount": 600, "channel": "微信支付", "auto_settle_sandbox": False},
        headers=hdr,
    )
    assert intent.status_code == 200
    ord_no = intent.json()["data"]["order_no"]
    assert intent.json()["data"]["status"] == "待支付"

    ts = int(time.time())
    ext_no = "WX_LIVE_998877"

    # Tampered signature rejected
    bad_wh = client.post(
        "/api/v1/webhooks/pay/微信支付",
        json={"order_no": ord_no, "amount": 600, "external_trade_no": ext_no, "timestamp": ts, "signature": "deadbeef"},
    )
    assert bad_wh.status_code == 401

    # Valid signature settles balance + awards ¥20 bonus voucher (>= ¥500)
    sig = sign_webhook_payload("微信支付", ord_no, 600, ext_no, ts)
    ok_wh = client.post(
        "/api/v1/webhooks/pay/微信支付",
        json={"order_no": ord_no, "amount": 600, "external_trade_no": ext_no, "timestamp": ts, "signature": sig},
    )
    assert ok_wh.status_code == 200
    assert ok_wh.json()["data"]["balance"] == round(w0 + 600, 2)
    assert ok_wh.json()["data"]["bonus"] == 20

    # Replay same webhook -> idempotent, NO double-credit!
    replay = client.post(
        "/api/v1/webhooks/pay/微信支付",
        json={"order_no": ord_no, "amount": 600, "external_trade_no": ext_no, "timestamp": ts, "signature": sig},
    )
    assert replay.status_code == 200
    assert replay.json()["data"]["idempotent_replay"] is True
    assert client.get("/api/v1/wallet", headers=hdr).json()["data"]["balance"] == round(w0 + 600, 2)


def test_instance_full_lifecycle_and_websocket_terminal(client: TestClient):
    tok = _login(client, "demo", "demo123456")
    hdr = {"Authorization": f"Bearer {tok}"}

    # Create instance with Idempotency-Key
    spec = {
        "product_id": "g_4090_hz",
        "gpu_count": 1,
        "billing_mode": "hourly",
        "duration": 1,
        "image_id": "IMGODFT2026112600000000000000019",
        "disk_data_gb": 100,
        "shared_mount": True,
        "name": "pytest-gpu-01",
    }
    cr1 = client.post("/api/v1/instances", json=spec, headers={**hdr, "Idempotency-Key": "idem-create-001"})
    assert cr1.status_code == 200, cr1.text
    inst_id = cr1.json()["data"]["id"]
    assert cr1.json()["data"]["status"] == "运行中"

    # Replaying with same Idempotency-Key returns same instance ID without creating a duplicate
    cr2 = client.post("/api/v1/instances", json=spec, headers={**hdr, "Idempotency-Key": "idem-create-001"})
    assert cr2.status_code == 200
    assert cr2.json()["data"]["id"] == inst_id

    # WebSocket live terminal
    with client.websocket_connect(f"/api/v1/instances/{inst_id}/terminal?token={tok}") as ws:
        banner = ws.receive_json()
        assert "NVIDIA-SMI" in banner["data"]
        ws.send_json({"cmd": "df -h"})
        df_out = ws.receive_json()
        assert "/root/data" in df_out["data"]

    # Port mapping, disk expansion, save image, stop, start-nogpu, renew, release
    assert client.post(f"/api/v1/instances/{inst_id}/ports", json={"port": 7860, "name": "Gradio"}, headers=hdr).status_code == 200
    exp = client.post(f"/api/v1/instances/{inst_id}/expand-disk", json={"add_gb": 100}, headers=hdr)
    assert exp.status_code == 200
    assert exp.json()["data"]["disk_data"] == 200

    snap = client.post(f"/api/v1/instances/{inst_id}/save-image", json={"name": "pytest-snap", "tags": "测试"}, headers=hdr)
    assert snap.status_code == 200
    assert "harbor." in snap.json()["data"]["docker_uri"]

    assert client.post(f"/api/v1/instances/{inst_id}/stop", headers=hdr).json()["data"]["status"] == "已关机"
    assert client.post(f"/api/v1/instances/{inst_id}/start-nogpu", headers=hdr).json()["data"]["status"] == "无卡模式"
    assert client.post(f"/api/v1/instances/{inst_id}/renew", json={"billing_mode": "daily", "duration": 1}, headers=hdr).json()["data"]["billing_label"] == "包日"

    rel = client.delete(f"/api/v1/instances/{inst_id}", headers=hdr)
    assert rel.status_code == 200
    assert rel.json()["data"]["refund"] > 0


def test_billing_worker_deduction_and_auto_stop(client: TestClient):
    db = database.SessionLocal()
    try:
        wallet = db.query(Wallet).filter(Wallet.user_id == "u_1001").first()
        wallet.balance = 1.00  # Low balance for testing
        db.commit()

        # 10-minute tick on running hourly RTX 4090 (¥2.22/h -> ¥0.37)
        res1 = run_billing_tick(db, elapsed_minutes=10.0)
        assert res1["billed"] >= 1
        assert res1["auto_stopped"] == 0
        db.refresh(wallet)
        assert wallet.balance < 1.00

        # 60-minute tick exceeds remaining ~¥0.63 -> auto-stops instance & restores node stock
        node = db.query(GpuNode).filter(GpuNode.id == "g_4090_hz").first()
        stock_before = node.stock
        res2 = run_billing_tick(db, elapsed_minutes=60.0)
        assert res2["auto_stopped"] >= 1
        db.refresh(node)
        assert node.stock == stock_before + 1
    finally:
        db.close()


def test_k8s_driver_route2_manifest_generation():
    drv = K8sDriver()
    node = GpuNode(id="g_4090_hz", node_id="hz-a1-node08", region="华东一区 · 杭州", name="NVIDIA RTX 4090", series="RTX 4090", price_hour=2.18, price_day=44, price_week=278, price_month=1080)
    img = GpuImage(id="IMG01", img_type="01", category="基础镜像", name="PyTorch", docker_uri="harbor.aiyunchuang.internal/official/pytorch:2.4.1-cu124")
    inst = GpuInstance(id="ins-k8s-01", user_id="u_1001", name="train-01", product_id="g_4090_hz", gpu_name="NVIDIA RTX 4090", gpu_count=2, cpu_cores=32, ram_gb=128, disk_data=200, shared_mount=True)

    pvc = drv.build_pvc_manifest(inst)
    assert pvc["spec"]["resources"]["requests"]["storage"] == "200Gi"

    pod_gpu = drv.build_pod_manifest(inst, node, img, no_gpu=False)
    res_limits = pod_gpu["spec"]["containers"][0]["resources"]["limits"]
    assert res_limits["nvidia.com/gpu"] == "2"
    assert pod_gpu["spec"]["nodeSelector"]["kubernetes.io/hostname"] == "hz-a1-node08"
    assert len(pod_gpu["spec"]["volumes"]) == 2  # NVMe + JuiceFS shared

    pod_nogpu = drv.build_pod_manifest(inst, node, img, no_gpu=True)
    assert "nvidia.com/gpu" not in pod_nogpu["spec"]["containers"][0]["resources"]["limits"]

    ing = drv.build_ingress_manifest(inst, 8888)
    assert ing["spec"]["rules"][0]["http"]["paths"][0]["backend"]["service"]["port"]["number"] == 8888
