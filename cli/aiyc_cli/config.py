from __future__ import annotations

import json
import os
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

DEFAULT_ENDPOINT = "http://127.0.0.1:8000/api/v1"


def config_path() -> Path:
    override = os.getenv("AIYC_CONFIG_PATH")
    if override:
        return Path(override)
    return Path.home() / ".aiyc" / "config.json"


@dataclass
class AiycConfig:
    endpoint: str = DEFAULT_ENDPOINT
    token: str = ""
    default_region: str = ""
    output: str = "table"

    def normalized_endpoint(self) -> str:
        ep = (self.endpoint or DEFAULT_ENDPOINT).strip().rstrip("/")
        if not ep.endswith("/api/v1"):
            ep = ep + "/api/v1"
        return ep


def load_config() -> AiycConfig:
    p = config_path()
    data: dict[str, Any] = {}
    if p.exists():
        try:
            data = json.loads(p.read_text(encoding="utf-8"))
        except Exception:
            data = {}
    return AiycConfig(
        endpoint=os.getenv("AIYC_ENDPOINT") or data.get("endpoint") or DEFAULT_ENDPOINT,
        token=os.getenv("AIYC_TOKEN") or data.get("token") or "",
        default_region=data.get("default_region") or "",
        output=data.get("output") or "table",
    )


def save_config(cfg: AiycConfig) -> Path:
    p = config_path()
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(asdict(cfg), ensure_ascii=False, indent=2), encoding="utf-8")
    try:
        os.chmod(p, 0o600)
    except Exception:
        pass
    return p
