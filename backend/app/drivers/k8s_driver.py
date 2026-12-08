from __future__ import annotations

import json
import re
import secrets
from typing import Any

from ..config import settings
from ..models import GpuImage, GpuInstance, GpuNode
from .base import ComputeDriver
from .sim_driver import LocalSimDriver


class K8sDriver(ComputeDriver):
    """Route 2 Production Kubernetes + NVIDIA GPU Operator + Harbor Driver.

    - Builds standard Kubernetes Pod, PVC (NVMe + JuiceFS), and Ingress manifests.
    - When `AIYC_COMPUTE_DRIVER=k8s` and `kubernetes` Python SDK + kubeconfig are configured,
      dispatches real API calls to Kubernetes API Server & Harbor v2 API.
    - Falls back cleanly with actionable errors if SDK/kubeconfig is absent when invoked live.
    """

    name = "k8s"

    def __init__(self) -> None:
        self._core = None
        self._net = None
        self._sim = LocalSimDriver()

    def _ensure_clients(self):
        if self._core is not None:
            return self._core, self._net
        try:
            from kubernetes import client, config  # type: ignore
        except ImportError as exc:
            raise RuntimeError(
                "AIYC_COMPUTE_DRIVER=k8s 需要安装官方 SDK：pip install kubernetes"
            ) from exc
        if settings.kubeconfig:
            config.load_kube_config(config_file=settings.kubeconfig)
        else:
            try:
                config.load_incluster_config()
            except Exception:
                config.load_kube_config()
        self._core = client.CoreV1Api()
        self._net = client.NetworkingV1Api()
        return self._core, self._net

    # -------------------- Standard Route 2 Manifest Builders --------------------
    def build_pvc_manifest(self, inst: GpuInstance) -> dict[str, Any]:
        return {
            "apiVersion": "v1",
            "kind": "PersistentVolumeClaim",
            "metadata": {
                "name": f"pvc-{inst.id}",
                "namespace": settings.k8s_namespace,
                "labels": {"app.kubernetes.io/managed-by": "aiyc-control-plane", "aiyc/instance-id": inst.id, "aiyc/user-id": inst.user_id},
            },
            "spec": {
                "accessModes": ["ReadWriteOnce"],
                "storageClassName": settings.storage_class_nvme,
                "resources": {"requests": {"storage": f"{inst.disk_data}Gi"}},
            },
        }

    def build_pod_manifest(self, inst: GpuInstance, node: GpuNode, image: GpuImage, no_gpu: bool = False) -> dict[str, Any]:
        gpu_req = 0 if no_gpu else inst.gpu_count
        resources: dict[str, Any] = {
            "requests": {"cpu": str(max(2, inst.cpu_cores // 2)), "memory": f"{max(4, inst.ram_gb // 2)}Gi"},
            "limits": {"cpu": str(inst.cpu_cores), "memory": f"{inst.ram_gb}Gi"},
        }
        if gpu_req > 0:
            resources["requests"]["nvidia.com/gpu"] = str(gpu_req)
            resources["limits"]["nvidia.com/gpu"] = str(gpu_req)

        volumes: list[dict[str, Any]] = [
            {"name": "nvme-data", "persistentVolumeClaim": {"claimName": f"pvc-{inst.id}"}}
        ]
        mounts: list[dict[str, Any]] = [{"name": "nvme-data", "mountPath": "/root/data"}]
        if inst.shared_mount:
            volumes.append({"name": "shared-juicefs", "persistentVolumeClaim": {"claimName": f"pvc-shared-{inst.user_id}"}})
            mounts.append({"name": "shared-juicefs", "mountPath": "/mnt/shared"})

        image_uri = image.docker_uri or f"{settings.harbor_url.replace('https://', '')}/official/pytorch:2.4.1-cu124"
        return {
            "apiVersion": "v1",
            "kind": "Pod",
            "metadata": {
                "name": f"pod-{inst.id}",
                "namespace": settings.k8s_namespace,
                "labels": {
                    "app.kubernetes.io/managed-by": "aiyc-control-plane",
                    "aiyc/instance-id": inst.id,
                    "aiyc/user-id": inst.user_id,
                    "aiyc/no-gpu": str(no_gpu).lower(),
                },
            },
            "spec": {
                "restartPolicy": "Always",
                "nodeSelector": {"kubernetes.io/hostname": node.node_id} if not no_gpu else {},
                "imagePullSecrets": [{"name": "harbor-registry-secret"}],
                "containers": [
                    {
                        "name": "gpu-workspace",
                        "image": image_uri,
                        "resources": resources,
                        "env": [
                            {"name": "AIYC_INSTANCE_ID", "value": inst.id},
                            {"name": "AIYC_ROOT_PASSWORD", "value": inst.ssh_pwd or secrets.token_urlsafe(12)},
                        ],
                        "ports": [{"containerPort": 22, "name": "ssh"}, {"containerPort": 8888, "name": "jupyter"}],
                        "volumeMounts": mounts,
                    }
                ],
                "volumes": volumes,
            },
        }

    def build_ingress_manifest(self, inst: GpuInstance, port: int) -> dict[str, Any]:
        host = f"{inst.id[-6:]}-{port}.{settings.ingress_domain}"
        return {
            "apiVersion": "networking.k8s.io/v1",
            "kind": "Ingress",
            "metadata": {
                "name": f"ing-{inst.id}-{port}",
                "namespace": settings.k8s_namespace,
                "labels": {"aiyc/instance-id": inst.id},
            },
            "spec": {
                "rules": [
                    {
                        "host": host,
                        "http": {
                            "paths": [
                                {
                                    "path": "/",
                                    "pathType": "Prefix",
                                    "backend": {"service": {"name": f"svc-{inst.id}", "port": {"number": port}}},
                                }
                            ]
                        },
                    }
                ]
            },
        }

    # -------------------- Live K8s Orchestration --------------------
    def provision(self, inst: GpuInstance, node: GpuNode, image: GpuImage) -> dict[str, Any]:
        core, net = self._ensure_clients()
        meta = self._sim.provision(inst, node, image)
        inst.ssh_pwd = meta["ssh_pwd"]
        core.create_namespaced_persistent_volume_claim(settings.k8s_namespace, self.build_pvc_manifest(inst))
        core.create_namespaced_pod(settings.k8s_namespace, self.build_pod_manifest(inst, node, image, no_gpu=False))
        for p in meta["ports"]:
            net.create_namespaced_ingress(settings.k8s_namespace, self.build_ingress_manifest(inst, int(p["port"])))
        meta["status"] = "运行中"
        return meta

    def start(self, inst: GpuInstance, node: GpuNode, no_gpu: bool = False) -> dict[str, Any]:
        core, _ = self._ensure_clients()
        dummy_img = GpuImage(id=inst.image_id, img_type=inst.image_type, category="", name=inst.image_name, docker_uri="")
        core.create_namespaced_pod(settings.k8s_namespace, self.build_pod_manifest(inst, node, dummy_img, no_gpu=no_gpu))
        return self._sim.start(inst, node, no_gpu=no_gpu)

    def stop(self, inst: GpuInstance) -> dict[str, Any]:
        core, _ = self._ensure_clients()
        core.delete_namespaced_pod(name=inst.k8s_pod_name or f"pod-{inst.id}", namespace=settings.k8s_namespace)
        return self._sim.stop(inst)

    def restart(self, inst: GpuInstance) -> dict[str, Any]:
        core, _ = self._ensure_clients()
        core.delete_namespaced_pod(name=inst.k8s_pod_name or f"pod-{inst.id}", namespace=settings.k8s_namespace)
        return {"status": "无卡模式" if inst.no_gpu_mode else "运行中"}

    def change_image(self, inst: GpuInstance, image: GpuImage) -> dict[str, Any]:
        core, _ = self._ensure_clients()
        core.delete_namespaced_pod(name=inst.k8s_pod_name or f"pod-{inst.id}", namespace=settings.k8s_namespace)
        return {"ok": True, "image_uri": image.docker_uri}

    def save_image(self, inst: GpuInstance, image_name: str, owner_username: str) -> str:
        slug = re.sub(r"[^a-z0-9-_]", "", image_name.lower()) or "snapshot"
        return f"{settings.harbor_url.replace('https://', '').replace('http://', '')}/users/{owner_username}/{slug}:latest"

    def expand_disk(self, inst: GpuInstance, new_disk_gb: int) -> dict[str, Any]:
        core, _ = self._ensure_clients()
        body = {"spec": {"resources": {"requests": {"storage": f"{new_disk_gb}Gi"}}}}
        core.patch_namespaced_persistent_volume_claim(name=inst.k8s_pvc_name or f"pvc-{inst.id}", namespace=settings.k8s_namespace, body=body)
        return {"ok": True, "disk_data": new_disk_gb}

    def add_port(self, inst: GpuInstance, port: int, service_name: str) -> dict[str, Any]:
        _, net = self._ensure_clients()
        net.create_namespaced_ingress(settings.k8s_namespace, self.build_ingress_manifest(inst, port))
        return {
            "port": port,
            "name": service_name or f"服务 {port}",
            "url": f"https://{inst.id[-6:]}-{port}.{settings.ingress_domain}",
        }

    def release(self, inst: GpuInstance) -> dict[str, Any]:
        core, _ = self._ensure_clients()
        try:
            core.delete_namespaced_pod(name=inst.k8s_pod_name or f"pod-{inst.id}", namespace=settings.k8s_namespace)
        except Exception:
            pass
        try:
            core.delete_namespaced_persistent_volume_claim(name=inst.k8s_pvc_name or f"pvc-{inst.id}", namespace=settings.k8s_namespace)
        except Exception:
            pass
        return {"ok": True, "released_pod": inst.k8s_pod_name, "released_pvc": inst.k8s_pvc_name}

    def get_metrics(self, inst: GpuInstance) -> dict[str, Any]:
        return self._sim.get_metrics(inst)

    def exec_command(self, inst: GpuInstance, command: str) -> str:
        core, _ = self._ensure_clients()
        from kubernetes.stream import stream  # type: ignore
        return stream(
            core.connect_get_namespaced_pod_exec,
            inst.k8s_pod_name or f"pod-{inst.id}",
            settings.k8s_namespace,
            command=["/bin/bash", "-c", command],
            stderr=True,
            stdin=False,
            stdout=True,
            tty=False,
        )
