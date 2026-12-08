from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_DIR.parent

load_dotenv(BACKEND_DIR / ".env")


@dataclass(frozen=True)
class Settings:
    host: str
    port: int
    database_url: str
    jwt_secret: str
    jwt_expire_hours: int
    pay_webhook_secret: str
    compute_driver: str
    kubeconfig: str
    k8s_namespace: str
    storage_class_nvme: str
    storage_class_shared: str
    ingress_domain: str
    ssh_gateway_host: str
    harbor_url: str
    harbor_user: str
    harbor_password: str
    pay_mode: str
    billing_interval_seconds: int


def load_settings() -> Settings:
    default_db = f"sqlite:///{(BACKEND_DIR / 'data' / 'aiyc.db').as_posix()}"
    return Settings(
        host=os.getenv("AIYC_HOST", "127.0.0.1"),
        port=int(os.getenv("AIYC_PORT", "8000")),
        database_url=os.getenv("AIYC_DATABASE_URL", default_db),
        jwt_secret=os.getenv("AIYC_JWT_SECRET", "aiyc-dev-jwt-secret-change-in-production"),
        jwt_expire_hours=int(os.getenv("AIYC_JWT_EXPIRE_HOURS", "24")),
        pay_webhook_secret=os.getenv("AIYC_PAY_WEBHOOK_SECRET", "aiyc-dev-pay-webhook-secret"),
        compute_driver=os.getenv("AIYC_COMPUTE_DRIVER", "sim").strip().lower(),
        kubeconfig=os.getenv("AIYC_KUBECONFIG", "").strip(),
        k8s_namespace=os.getenv("AIYC_KUBE_NAMESPACE", os.getenv("AIYC_K8S_NAMESPACE", "aiyc-gpu")),
        storage_class_nvme=os.getenv("AIYC_STORAGE_CLASS_NVME", "local-nvme"),
        storage_class_shared=os.getenv("AIYC_STORAGE_CLASS_SHARED", "juicefs-sc"),
        ingress_domain=os.getenv("AIYC_INGRESS_DOMAIN", "app.aiyunchuang.gpu"),
        ssh_gateway_host=os.getenv("AIYC_SSH_GATEWAY_HOST", "connect.hz1.aiyunchuang.gpu"),
        harbor_url=os.getenv("AIYC_HARBOR_URL", "https://harbor.aiyunchuang.internal").rstrip("/"),
        harbor_user=os.getenv("AIYC_HARBOR_USER", "robot$aiyc"),
        harbor_password=os.getenv("AIYC_HARBOR_PASSWORD", ""),
        pay_mode=os.getenv("AIYC_PAY_MODE", "sandbox").strip().lower(),
        billing_interval_seconds=int(os.getenv("AIYC_BILLING_INTERVAL_SECONDS", "60")),
    )


settings = load_settings()
