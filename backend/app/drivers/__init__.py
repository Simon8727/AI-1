from __future__ import annotations

from ..config import settings
from .base import ComputeDriver
from .k8s_driver import K8sDriver
from .sim_driver import LocalSimDriver

_driver_instance: ComputeDriver | None = None


def get_compute_driver(mode: str | None = None) -> ComputeDriver:
    global _driver_instance
    target = (mode or settings.compute_driver or "sim").lower()
    if mode is None and _driver_instance is not None:
        return _driver_instance
    drv: ComputeDriver = K8sDriver() if target == "k8s" else LocalSimDriver()
    if mode is None:
        _driver_instance = drv
    return drv
