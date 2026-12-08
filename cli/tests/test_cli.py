from __future__ import annotations

import json
import sys
from pathlib import Path

import httpx
import pytest
from click.testing import CliRunner

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "backend"))
sys.path.insert(0, str(ROOT / "cli"))

from app import database
from app.main import app as fastapi_app
from app.seed import seed_database
from aiyc_cli import client as cli_client_mod
from aiyc_cli.main import cli


@pytest.fixture()
def isolated_env(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "cli_test.db"
    cfg_file = tmp_path / "config.json"
    database.configure_database(f"sqlite:///{db_file.as_posix()}")
    database.init_db()
    db = database.SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()

    monkeypatch.setenv("AIYC_CONFIG_PATH", str(cfg_file))
    monkeypatch.delenv("AIYC_ENDPOINT", raising=False)
    monkeypatch.delenv("AIYC_TOKEN", raising=False)

    # Route CLI httpx calls directly to FastAPI app in-process via ASGITransport
    orig_init = cli_client_mod.AiycHttpClient.__init__

    def _patched_init(self, cfg=None, transport=None):
        orig_init(self, cfg=cfg, transport=transport or httpx.WSGITransport(app=None))  # placeholder

    # Use TestClient adapter via httpx.MockTransport forwarding into FastAPI TestClient
    from fastapi.testclient import TestClient

    tc = TestClient(fastapi_app)

    def _handler(request: httpx.Request) -> httpx.Response:
        rel_url = request.url.raw_path.decode("utf-8")
        r = tc.request(
            request.method,
            rel_url,
            headers=dict(request.headers),
            content=request.content,
        )
        return httpx.Response(r.status_code, headers=dict(r.headers), content=r.content)

    mock_transport = httpx.MockTransport(_handler)

    def _patched_client_init(self, cfg=None, transport=None):
        orig_init(self, cfg=cfg, transport=mock_transport)

    monkeypatch.setattr(cli_client_mod.AiycHttpClient, "__init__", _patched_client_init)
    with tc:
        yield CliRunner(), cfg_file


def test_cli_full_pat_and_instance_workflow(isolated_env):
    runner, cfg_file = isolated_env
    demo_pat = "aiyc_pat_live_demo000000000000000000009a2f"

    # 1. Login with PAT -> writes config.json
    r_login = runner.invoke(cli, ["login", "--endpoint", "http://testserver/api/v1", "--token", demo_pat, "--output", "json"])
    assert r_login.exit_code == 0, r_login.output
    login_data = json.loads(r_login.output)
    assert login_data["authenticated"] is True
    assert login_data["auth_type"] == "pat"
    assert cfg_file.exists()

    # 2. whoami & gpu list --output json
    r_me = runner.invoke(cli, ["whoami", "--output", "json"])
    assert r_me.exit_code == 0, r_me.output
    assert json.loads(r_me.output)["user"]["username"] == "demo"

    r_gpu = runner.invoke(cli, ["gpu", "list", "--billing", "hourly", "--only-available", "--output", "json"])
    assert r_gpu.exit_code == 0, r_gpu.output
    nodes = json.loads(r_gpu.output)
    assert len(nodes) >= 5
    assert all(n["stock"] >= 1 for n in nodes)

    # 3. Create instance using exact flags copied from Web Console
    r_create = runner.invoke(
        cli,
        [
            "instance", "create",
            "--node", "hz-a1-node08",
            "--gpu-count", "1",
            "--billing", "hourly",
            "--image", "IMGODFT2026112600000000000000019",
            "--disk", "100",
            "--mount-shared",
            "--name", "cli-test-job",
            "--output", "json",
        ],
    )
    assert r_create.exit_code == 0, r_create.output
    inst = json.loads(r_create.output)
    inst_id = inst["id"]
    assert inst["name"] == "cli-test-job"
    assert inst["status"] == "运行中"

    # 4. SSH dry-run, stop, start --no-gpu, release
    r_ssh = runner.invoke(cli, ["instance", "ssh", inst_id, "--dry-run"])
    assert r_ssh.exit_code == 0, r_ssh.output
    assert "ssh -p " in r_ssh.output

    r_stop = runner.invoke(cli, ["instance", "stop", inst_id, "--output", "json"])
    assert r_stop.exit_code == 0
    assert json.loads(r_stop.output)["status"] == "已关机"

    r_nogpu = runner.invoke(cli, ["instance", "start", inst_id, "--no-gpu", "--output", "json"])
    assert r_nogpu.exit_code == 0
    assert json.loads(r_nogpu.output)["status"] == "无卡模式"

    r_rel = runner.invoke(cli, ["instance", "release", inst_id, "--yes", "--output", "json"])
    assert r_rel.exit_code == 0
    assert json.loads(r_rel.output)["id"] == inst_id

    # 5. Wallet balance & token create/revoke
    r_bal = runner.invoke(cli, ["wallet", "balance", "--output", "json"])
    assert r_bal.exit_code == 0
    assert json.loads(r_bal.output)["balance"] > 0

    r_tk = runner.invoke(cli, ["token", "create", "--name", "cli-sub-key", "--output", "json"])
    assert r_tk.exit_code == 0
    tk_id = json.loads(r_tk.output)["token"]["id"]

    r_rev = runner.invoke(cli, ["token", "revoke", tk_id, "--output", "json"])
    assert r_rev.exit_code == 0
    assert json.loads(r_rev.output)["status"] == "已吊销"
