from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any

from ..models import GpuImage, GpuInstance, GpuNode


class ComputeDriver(ABC):
    name: str = "base"

    @abstractmethod
    def provision(self, inst: GpuInstance, node: GpuNode, image: GpuImage) -> dict[str, Any]:
        """Provision Pod + PVC + Ingress + SSH mapping for a new instance."""

    @abstractmethod
    def start(self, inst: GpuInstance, node: GpuNode, no_gpu: bool = False) -> dict[str, Any]:
        """Start container with GPU or in CPU-only (no-gpu) mode."""

    @abstractmethod
    def stop(self, inst: GpuInstance) -> dict[str, Any]:
        """Stop container, release GPU cards, preserve data disk PVC."""

    @abstractmethod
    def restart(self, inst: GpuInstance) -> dict[str, Any]:
        """Restart container."""

    @abstractmethod
    def change_image(self, inst: GpuInstance, image: GpuImage) -> dict[str, Any]:
        """Rebuild container with a new image while keeping /root/data."""

    @abstractmethod
    def save_image(self, inst: GpuInstance, image_name: str, owner_username: str) -> str:
        """Snapshot container rootfs and push to Harbor, returning docker URI."""

    @abstractmethod
    def expand_disk(self, inst: GpuInstance, new_disk_gb: int) -> dict[str, Any]:
        """Expand NVMe PVC online."""

    @abstractmethod
    def add_port(self, inst: GpuInstance, port: int, service_name: str) -> dict[str, Any]:
        """Expose an additional HTTP/WS port via Ingress."""

    @abstractmethod
    def release(self, inst: GpuInstance) -> dict[str, Any]:
        """Destroy Pod, Ingress, and local NVMe PVC (shared disk preserved)."""

    @abstractmethod
    def get_metrics(self, inst: GpuInstance) -> dict[str, Any]:
        """Return live GPU/VRAM/temp/power/CPU/RAM/disk metrics."""

    @abstractmethod
    def exec_command(self, inst: GpuInstance, command: str) -> str:
        """Execute a shell command in the instance container (for WebSocket Terminal)."""
