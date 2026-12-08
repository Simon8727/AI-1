from __future__ import annotations

import json
import random
import re
import secrets
from typing import Any

from ..config import settings
from ..models import GpuImage, GpuInstance, GpuNode
from .base import ComputeDriver


def _random_pwd() -> str:
    chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$"
    return "Ayc" + "".join(secrets.choice(chars) for _ in range(9))


class LocalSimDriver(ComputeDriver):
    """Zero-dependency local simulation driver aligned 1:1 with Route 2 K8s behavior."""

    name = "sim"

    def provision(self, inst: GpuInstance, node: GpuNode, image: GpuImage) -> dict[str, Any]:
        ssh_port = 30000 + secrets.randbelow(25000)
        region_code = node.region_code or "hz"
        raw_ports = json.loads(image.ports_json or '["8888 (JupyterLab)"]')
        ports: list[dict[str, Any]] = []
        for pt in raw_ports:
            m = re.match(r"^(\d+)", str(pt).strip())
            num = int(m.group(1)) if m else 8888
            label = re.sub(r"^\d+\s*\(?|\)?$", "", str(pt)).strip() or f"端口 {num}"
            ports.append({
                "port": num,
                "name": label,
                "url": f"https://{inst.id[-6:]}-{num}.{settings.ingress_domain}",
            })
        metrics = {
            "gpu_util": random.randint(18, 42),
            "vram_used": round(random.uniform(2.4, 6.8), 1),
            "temp": random.randint(44, 58),
            "power": random.randint(115, 220),
            "cpu_util": random.randint(14, 30),
            "ram_used": round(random.uniform(7.5, 16.0), 1),
            "disk_used": round(float(image.size_gb) * 0.6, 1),
        }
        return {
            "status": "运行中",
            "ssh_host": f"connect.{region_code}1.aiyunchuang.gpu",
            "ssh_port": ssh_port,
            "ssh_user": "root",
            "ssh_pwd": _random_pwd(),
            "jupyter_url": f"https://{inst.id[-6:]}.jupyter.aiyunchuang.gpu/?token={secrets.token_hex(6)}",
            "ports": ports,
            "metrics": metrics,
            "k8s_pod_name": f"pod-{inst.id}",
            "k8s_pvc_name": f"pvc-{inst.id}",
        }

    def start(self, inst: GpuInstance, node: GpuNode, no_gpu: bool = False) -> dict[str, Any]:
        if no_gpu:
            return {
                "status": "无卡模式",
                "no_gpu_mode": True,
                "metrics": {
                    "gpu_util": 0, "vram_used": 0, "temp": 34, "power": 25,
                    "cpu_util": 12, "ram_used": 4.2,
                    "disk_used": json.loads(inst.metrics_json or "{}").get("disk_used", 24.0),
                },
            }
        return {
            "status": "运行中",
            "no_gpu_mode": False,
            "metrics": {
                "gpu_util": random.randint(24, 55),
                "vram_used": round(random.uniform(4.2, 11.8), 1),
                "temp": random.randint(48, 64),
                "power": random.randint(140, 260),
                "cpu_util": random.randint(18, 36),
                "ram_used": round(random.uniform(10.0, 22.0), 1),
                "disk_used": json.loads(inst.metrics_json or "{}").get("disk_used", 28.0),
            },
        }

    def stop(self, inst: GpuInstance) -> dict[str, Any]:
        prev = json.loads(inst.metrics_json or "{}")
        return {
            "status": "已关机",
            "no_gpu_mode": False,
            "metrics": {
                "gpu_util": 0, "vram_used": 0, "temp": 30, "power": 18,
                "cpu_util": 0, "ram_used": 0, "disk_used": prev.get("disk_used", 28.0),
            },
        }

    def restart(self, inst: GpuInstance) -> dict[str, Any]:
        return {"status": "无卡模式" if inst.no_gpu_mode else "运行中"}

    def change_image(self, inst: GpuInstance, image: GpuImage) -> dict[str, Any]:
        return {"ok": True, "image_uri": image.docker_uri}

    def save_image(self, inst: GpuInstance, image_name: str, owner_username: str) -> str:
        slug = re.sub(r"[^a-z0-9-_]", "", image_name.lower()) or "snapshot"
        return f"{settings.harbor_url.replace('https://', '').replace('http://', '')}/users/{owner_username}/{slug}:latest"

    def expand_disk(self, inst: GpuInstance, new_disk_gb: int) -> dict[str, Any]:
        return {"ok": True, "disk_data": new_disk_gb}

    def add_port(self, inst: GpuInstance, port: int, service_name: str) -> dict[str, Any]:
        return {
            "port": port,
            "name": service_name or f"服务 {port}",
            "url": f"https://{inst.id[-6:]}-{port}.{settings.ingress_domain}",
        }

    def release(self, inst: GpuInstance) -> dict[str, Any]:
        return {"ok": True, "released_pod": inst.k8s_pod_name, "released_pvc": inst.k8s_pvc_name}

    def get_metrics(self, inst: GpuInstance) -> dict[str, Any]:
        m = json.loads(inst.metrics_json or "{}")
        if inst.status == "运行中":
            m["gpu_util"] = max(5, min(98, int(m.get("gpu_util", 35)) + random.randint(-4, 5)))
            m["temp"] = max(40, min(82, int(m.get("temp", 56)) + random.randint(-2, 2)))
            m["power"] = max(90, min(430, int(m.get("power", 210)) + random.randint(-12, 12)))
        return m

    def exec_command(self, inst: GpuInstance, command: str) -> str:
        cmd = (command or "").strip()
        if not cmd:
            return ""
        m = json.loads(inst.metrics_json or "{}")
        if cmd == "help":
            return (
                "支持命令（WebSocket 实时后端终端）：\n"
                "  nvidia-smi       查看 GPU 显卡、显存、温度与 CUDA 版本\n"
                "  ls / ls -la      查看工作目录\n"
                "  df -h            查看系统盘、数据盘与共享云盘容量\n"
                "  free -h          查看 CPU 内存占用\n"
                "  python --version 查看 Python 版本\n"
                "  pip list         查看预装 AI 框架包\n"
                "  uptime           查看实例运行时长与负载\n"
                "  whoami / pwd     查看用户与路径\n"
                "  clear            清屏"
            )
        if cmd == "nvidia-smi":
            if inst.status == "无卡模式":
                return "NVIDIA-SMI has failed: 当前实例运行在「无卡模式（0 GPU）」，如需使用 GPU 请关机后点击普通开机。"
            rows = []
            for i in range(inst.gpu_count):
                vram_mib = int(float(m.get("vram_used", 4.5)) * 1024 / max(1, inst.gpu_count))
                total_mib = inst.vram_gb * 1024
                rows.append(
                    f"|   {i}  {inst.gpu_name[:22].ljust(22)} On | 00000000:0{i+1}:00.0 Off |                  Off |\n"
                    f"| 38%   {m.get('temp', 54)}C    P2   {m.get('power', 195)}W / 450W |  {vram_mib:5d}MiB / {total_mib:5d}MiB |     {m.get('gpu_util', 32):2d}%      Default |"
                )
            return (
                "+---------------------------------------------------------------------------------------+\n"
                f"| NVIDIA-SMI 560.35.03    Driver Version: 560.35.03    CUDA Version: {inst.cuda:<16}  |\n"
                "|-----------------------------------------+----------------------+----------------------+\n"
                + "\n".join(rows)
                + "\n+---------------------------------------------------------------------------------------+"
            )
        if cmd in ("ls", "ls -la"):
            return (
                "total 40\n"
                "drwxr-xr-x 1 root root 4096 Dec 08 12:00 .\n"
                "drwxr-xr-x 1 root root 4096 Dec 08 10:15 data\n"
                "drwxr-xr-x 1 root root 4096 Dec 08 10:15 shared\n"
                "-rw-r--r-- 1 root root 18420 Dec 08 10:16 quickstart_gpu_check.ipynb\n"
                "-rw-r--r-- 1 root root 12104 Dec 08 11:02 train_lora_demo.py"
            )
        if cmd == "pwd":
            return "/root"
        if cmd == "whoami":
            return inst.ssh_user or "root"
        if cmd == "df -h":
            used = int(round(float(m.get("disk_used", 28))))
            avail = max(1, inst.disk_data - used)
            pct = int(round(used / max(1, inst.disk_data) * 100))
            return (
                "Filesystem      Size  Used Avail Use% Mounted on\n"
                "overlay          30G   11G   19G  37% /\n"
                f"/dev/nvme0n1   {inst.disk_data:4d}G  {used:4d}G  {avail:4d}G  {pct:2d}% /root/data\n"
                "juicefs-shared  100G   14G   86G  14% /mnt/shared"
            )
        if cmd == "free -h":
            used = int(round(float(m.get("ram_used", 12))))
            free = max(2, inst.ram_gb - used)
            return (
                "               total        used        free      shared  buff/cache   available\n"
                f"Mem:          {inst.ram_gb:4d}Gi       {used:4d}Gi       {free:4d}Gi       120Mi       4.2Gi       {free+2:4d}Gi"
            )
        if cmd in ("python --version", "python3 --version"):
            return "Python 3.11.10 (main, Conda AI-Env)"
        if cmd == "pip list":
            return (
                "Package            Version\n"
                "------------------ ---------\n"
                "torch              2.4.1+cu124\n"
                "transformers       4.46.3\n"
                "accelerate         1.1.1\n"
                "vllm               0.6.4\n"
                "jupyterlab         4.2.5\n"
                "flash-attn         2.6.3"
            )
        if cmd == "uptime":
            return " 12:30:18 up 2:15,  1 user,  load average: 1.38, 1.21, 1.09"
        return f"bash: [backend-sim] executed `{cmd}` (输入 help 查看支持的内置诊断命令)"
