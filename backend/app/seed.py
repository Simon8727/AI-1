from __future__ import annotations

import json
from sqlalchemy.orm import Session

from .models import (
    ApiKey,
    AuditLog,
    GpuImage,
    GpuInstance,
    GpuNode,
    Invoice,
    Notification,
    Order,
    PaymentTransaction,
    User,
    Voucher,
    Wallet,
    WalletTransaction,
)
from .security import hash_password, hash_pat


def _j(v) -> str:
    return json.dumps(v, ensure_ascii=False)


def seed_database(db: Session) -> None:
    """Idempotent initial seed matching assets/data.js 1:1."""
    if db.query(User).count() > 0:
        return

    # 1. Users
    users = [
        User(id="u_1001", username="demo", realname="张启明", phone="138****6621", email="demo@aiyunchuang.example", password_hash=hash_password("demo123456"), status=1, role="个人开发者", tenant_id=None, created_at="2026-08-12 09:24", last_login="2026-12-06 16:40"),
        User(id="u_1002", username="admin", realname="平台管理员", phone="139****0088", email="admin@aiyunchuang.example", password_hash=hash_password("admin123456"), status=1, role="超级管理员", tenant_id=None, created_at="2026-07-01 10:00", last_login="2026-12-06 16:12"),
        User(id="u_1003", username="liwei", realname="李薇", phone="137****4412", email="liwei@huazhu.example", password_hash=hash_password("liwei123456"), status=1, role="企业管理员", tenant_id="t_2001", created_at="2026-08-20 14:32", last_login="2026-12-05 16:20"),
    ]
    db.add_all(users)

    # 2. Wallets
    db.add_all([
        Wallet(user_id="u_1001", balance=2500.00, frozen=0.0, total_recharged=3600.00, total_spent=1100.00, updated_at="2026-12-06 16:30"),
        Wallet(user_id="u_1002", balance=99800.00, frozen=0.0, total_recharged=100000.00, total_spent=200.00, updated_at="2026-12-06 10:00"),
        Wallet(user_id="u_1003", balance=12000.00, frozen=0.0, total_recharged=12000.00, total_spent=0.0, updated_at="2026-12-05 16:20"),
    ])

    # 3. GPU Nodes
    db.add_all([
        GpuNode(id="g_4090_hz", node_id="hz-a1-node08", region="华东一区 · 杭州", region_code="hz", name="NVIDIA RTX 4090", series="RTX 4090", vram="24GB", vram_gb=24, gpu_count=1, max_gpus=8, cpu="16 vCPU", cpu_cores=16, memory="64GB", ram_gb=64, storage="50GB NVMe", disk_sys=30, disk_data_max=2000, bandwidth="25Gbps", interconnect="PCIe 4.0 ×16", cuda_max="12.4", price_hour=2.18, price_day=44.0, price_week=278.0, price_month=1080, stock=6, total_cards=8, rent_status="可租", status=1, tag="高性价比 / 绘图推理", hot=True),
        GpuNode(id="g_4090_bj", node_id="bj-b2-node14", region="华北二区 · 北京", region_code="bj", name="NVIDIA RTX 4090D", series="RTX 4090", vram="24GB", vram_gb=24, gpu_count=1, max_gpus=4, cpu="14 vCPU", cpu_cores=14, memory="48GB", ram_gb=48, storage="50GB NVMe", disk_sys=30, disk_data_max=1500, bandwidth="20Gbps", interconnect="PCIe 4.0 ×16", cuda_max="12.4", price_hour=1.98, price_day=39.8, price_week=252.0, price_month=960, stock=4, total_cards=8, rent_status="可租", status=1, tag="入门首选 / 调试", hot=False),
        GpuNode(id="g_l40s_sz", node_id="sz-c1-node05", region="华南一区 · 深圳", region_code="sz", name="NVIDIA L40S 48GB", series="L40S", vram="48GB", vram_gb=48, gpu_count=1, max_gpus=8, cpu="16 vCPU", cpu_cores=16, memory="64GB", ram_gb=64, storage="100GB NVMe", disk_sys=30, disk_data_max=2000, bandwidth="25Gbps", interconnect="PCIe 4.0 ×16", cuda_max="12.4", price_hour=4.80, price_day=96.0, price_week=598.0, price_month=2380, stock=8, total_cards=8, rent_status="可租", status=1, tag="中大型推理 / 渲染", hot=True),
        GpuNode(id="g_pro6000_hz", node_id="hz-a2-node03", region="华东一区 · 杭州", region_code="hz", name="NVIDIA RTX PRO 6000", series="RTX PRO 6000", vram="96GB", vram_gb=96, gpu_count=1, max_gpus=4, cpu="20 vCPU", cpu_cores=20, memory="96GB", ram_gb=96, storage="100GB NVMe", disk_sys=30, disk_data_max=2000, bandwidth="50Gbps", interconnect="PCIe 5.0 ×16", cuda_max="12.8", price_hour=8.60, price_day=175.0, price_week=1090.0, price_month=4180, stock=4, total_cards=4, rent_status="可租", status=1, tag="单卡超大显存 / 70B 推理", hot=True),
        GpuNode(id="g_a100_bj", node_id="bj-b1-node02", region="华北二区 · 北京", region_code="bj", name="NVIDIA A100 80GB SXM", series="A100", vram="80GB", vram_gb=80, gpu_count=1, max_gpus=8, cpu="20 vCPU", cpu_cores=20, memory="112GB", ram_gb=112, storage="100GB NVMe", disk_sys=30, disk_data_max=2000, bandwidth="100Gbps RDMA", interconnect="NVLink 600GB/s", cuda_max="12.4", price_hour=10.80, price_day=218.0, price_week=1360.0, price_month=5280, stock=5, total_cards=8, rent_status="可租", status=1, tag="微调训练 / NVLink", hot=False),
        GpuNode(id="g_h100_qy", node_id="qy-d1-node01", region="西北枢纽 · 庆阳", region_code="qy", name="NVIDIA H100 80GB SXM", series="H100", vram="80GB", vram_gb=80, gpu_count=1, max_gpus=8, cpu="24 vCPU", cpu_cores=24, memory="128GB", ram_gb=128, storage="200GB NVMe", disk_sys=30, disk_data_max=2000, bandwidth="400Gbps IB", interconnect="NVLink 900GB/s", cuda_max="12.6", price_hour=16.80, price_day=338.0, price_week=2120.0, price_month=8280, stock=4, total_cards=8, rent_status="可租", status=1, tag="FP8 旗舰训练 / IB 集群", hot=False),
        GpuNode(id="g_h200_qy", node_id="qy-d2-node04", region="西北枢纽 · 庆阳", region_code="qy", name="NVIDIA H200 141GB SXM", series="H200", vram="141GB", vram_gb=141, gpu_count=1, max_gpus=8, cpu="28 vCPU", cpu_cores=28, memory="192GB", ram_gb=192, storage="200GB NVMe", disk_sys=30, disk_data_max=2000, bandwidth="400Gbps IB", interconnect="NVLink 900GB/s", cuda_max="12.8", price_hour=22.50, price_day=458.0, price_week=2880.0, price_month=11200, stock=0, total_cards=8, rent_status="需预约", status=1, tag="HBM3e 141G / 超大模型", hot=False),
    ])

    # 4. GPU Images
    db.add_all([
        GpuImage(id="IMGODFT2026112600000000000000019", img_type="01", category="基础镜像", name="PyTorch 2.4.1 / CUDA 12.4 / Python 3.11", os="Ubuntu 22.04 LTS", framework="PyTorch 2.4.1", cuda="12.4", python="3.11", size_gb=14.2, min_vram=16, ports_json=_j(["8888 (JupyterLab)", "6006 (TensorBoard)"]), desc="官方标准深度学习镜像，预装 PyTorch 2.4.1、CUDA 12.4、cuDNN 9、JupyterLab、Miniconda 与国内加速源。", tags_json=_j(["官方推荐", "PyTorch", "CUDA 12.4"]), official=True, docker_uri="harbor.aiyunchuang.internal/official/pytorch:2.4.1-cu124", created_at="2026-11-26"),
        GpuImage(id="IMGODFT2026112000000000000000012", img_type="01", category="基础镜像", name="PyTorch 2.3.1 / CUDA 12.1 / Python 3.10", os="Ubuntu 22.04 LTS", framework="PyTorch 2.3.1", cuda="12.1", python="3.10", size_gb=13.6, min_vram=12, ports_json=_j(["8888 (JupyterLab)", "6006 (TensorBoard)"]), desc="兼容最广泛的经典 PyTorch 环境，适合 Stable Diffusion、Diffusers 及绝大多数开源仓库直接运行。", tags_json=_j(["高兼容", "PyTorch", "CUDA 12.1"]), official=True, docker_uri="harbor.aiyunchuang.internal/official/pytorch:2.3.1-cu121", created_at="2026-11-20"),
        GpuImage(id="IMGODFT2026111800000000000000008", img_type="01", category="基础镜像", name="vLLM 0.6.4 + SGLang / CUDA 12.4", os="Ubuntu 22.04 LTS", framework="vLLM 0.6.4", cuda="12.4", python="3.11", size_gb=16.8, min_vram=24, ports_json=_j(["8000 (OpenAI API)", "8888 (JupyterLab)"]), desc="面向高吞吐大模型在线推理优化，内置 FlashAttention-2、PagedAttention 与 OpenAI 兼容网关。", tags_json=_j(["推理加速", "vLLM", "CUDA 12.4"]), official=True, docker_uri="harbor.aiyunchuang.internal/official/vllm:0.6.4-cu124", created_at="2026-11-18"),
        GpuImage(id="IMGODFT2026111000000000000000005", img_type="01", category="基础镜像", name="TensorFlow 2.17 / CUDA 12.3 / Python 3.11", os="Ubuntu 22.04 LTS", framework="TensorFlow 2.17", cuda="12.3", python="3.11", size_gb=11.4, min_vram=12, ports_json=_j(["8888 (JupyterLab)", "6006 (TensorBoard)"]), desc="内置 TensorFlow 2.17、Keras 3、JAX GPU 支持与常用科学计算库。", tags_json=_j(["TensorFlow", "CUDA 12.3"]), official=True, docker_uri="harbor.aiyunchuang.internal/official/tensorflow:2.17-cu123", created_at="2026-11-10"),
        GpuImage(id="IMGODFT2026110200000000000000001", img_type="01", category="基础镜像", name="Ubuntu 22.04 Base / CUDA 12.4 Clean", os="Ubuntu 22.04 LTS", framework="Base CUDA", cuda="12.4", python="3.11", size_gb=6.8, min_vram=8, ports_json=_j(["22 (SSH)", "8888 (JupyterLab)"]), desc="极简纯净 CUDA 12.4 + cuDNN 运行时环境，适合自定义 Docker 构建或完全自主配置依赖的团队。", tags_json=_j(["纯净系统", "CUDA 12.4"]), official=True, docker_uri="harbor.aiyunchuang.internal/official/ubuntu22-cuda:12.4", created_at="2026-11-02"),
        GpuImage(id="IMGAPP2026120100000000000000101", img_type="02", category="应用镜像", name="DeepSeek-R1-Distill + vLLM + Open-WebUI", os="Ubuntu 22.04 LTS", framework="vLLM + Open-WebUI", cuda="12.4", python="3.11", size_gb=28.5, min_vram=24, ports_json=_j(["3000 (Open-WebUI)", "8000 (API)", "8888 (JupyterLab)"]), desc="开机即用 DeepSeek-R1 推理服务与可视化对话界面，内置模型权重高速内网拉取脚本，支持 OpenAI API 协议。", tags_json=_j(["热门", "DeepSeek", "一键部署"]), official=False, author="智算官方应用市场", docker_uri="harbor.aiyunchuang.internal/apps/deepseek-r1-vllm:latest", created_at="2026-12-01"),
        GpuImage(id="IMGAPP2026112900000000000000102", img_type="02", category="应用镜像", name="ComfyUI 完整版 + FLUX.1-dev + 常用节点", os="Ubuntu 22.04 LTS", framework="ComfyUI", cuda="12.4", python="3.11", size_gb=34.0, min_vram=24, ports_json=_j(["8188 (ComfyUI)", "8888 (JupyterLab)"]), desc="预装 ComfyUI Manager、FLUX.1-dev、ControlNet、IPAdapter 与短剧分镜工作流模板，开机直连 8188 端口出图。", tags_json=_j(["AI绘图", "ComfyUI", "FLUX"]), official=False, author="AI视觉社区", docker_uri="harbor.aiyunchuang.internal/apps/comfyui-flux:latest", created_at="2026-11-29"),
        GpuImage(id="IMGAPP2026112500000000000000103", img_type="02", category="应用镜像", name="LLaMA-Factory 0.9.2 大模型可视化微调套件", os="Ubuntu 22.04 LTS", framework="LLaMA-Factory", cuda="12.4", python="3.11", size_gb=19.4, min_vram=24, ports_json=_j(["7860 (WebUI)", "6006 (TensorBoard)", "8888 (JupyterLab)"]), desc="内置 DeepSpeed、LoRA/QLoRA、DPO 与 WebUI，支持 Qwen2.5 / Llama3 / GLM-4 零代码微调与导出。", tags_json=_j(["大模型微调", "LoRA", "DeepSpeed"]), official=False, author="开源微调社区", docker_uri="harbor.aiyunchuang.internal/apps/llama-factory:0.9.2", created_at="2026-11-25"),
        GpuImage(id="IMGAPP2026112100000000000000104", img_type="02", category="应用镜像", name="Qwen2.5 + Ollama + Dify 私有智能体底座", os="Ubuntu 22.04 LTS", framework="Ollama", cuda="12.4", python="3.11", size_gb=22.1, min_vram=24, ports_json=_j(["11434 (Ollama)", "8080 (WebUI)"]), desc="一键拉起本地 Ollama 模型推理与知识库检索环境，开箱对接智能体应用。", tags_json=_j(["智能体", "Ollama", "Qwen2.5"]), official=False, author="智算官方应用市场", docker_uri="harbor.aiyunchuang.internal/apps/qwen-ollama-dify:latest", created_at="2026-11-21"),
        GpuImage(id="IMGCUST202612020000000000000901", img_type="03", category="我的镜像", name="我的微调快照 · Qwen2.5-14B-LoRA-v1", os="Ubuntu 22.04 LTS", framework="PyTorch 2.4.1", cuda="12.4", python="3.11", size_gb=21.8, min_vram=24, ports_json=_j(["8888 (JupyterLab)", "7860 (Gradio)"]), desc="由实例 ins-20261128-9f1a 保存的私有环境镜像，包含自定义数据集预处理脚本与 LoRA 依赖。", tags_json=_j(["私有镜像", "LoRA", "自定义"]), official=False, owner_id="u_1001", source_instance="ins-20261128-9f1a", docker_uri="harbor.aiyunchuang.internal/users/u_1001/qwen25-lora:v1", created_at="2026-12-02 19:22"),
    ])

    # 5. Demo GPU Instances
    db.add_all([
        GpuInstance(
            id="ins-20261206-4090a", user_id="u_1001", name="rtx4090-comfyui-dev",
            product_id="g_4090_hz", gpu_name="NVIDIA RTX 4090", vram_gb=24, gpu_count=1,
            cpu_cores=16, ram_gb=64, disk_sys=30, disk_data=100, shared_mount=True,
            region="华东一区 · 杭州", node_id="hz-a1-node08",
            image_id="IMGAPP2026112900000000000000102", image_name="ComfyUI 完整版 + FLUX.1-dev + 常用节点", image_type="02", cuda="12.4",
            billing_mode="hourly", billing_label="按量计费", duration_qty=1, unit_price=2.18, disk_hour_price=0.04,
            spent_amount=14.82, auto_shutdown="6 小时后自动关机", auto_renew=False,
            status="运行中", no_gpu_mode=False,
            ssh_host="connect.hz1.aiyunchuang.gpu", ssh_port=38421, ssh_user="root", ssh_pwd="Ayc#9k2M8xPq",
            jupyter_url="https://ins-4090a.jupyter.aiyunchuang.gpu/?token=a8f29c10e7b4",
            ports_json=_j([
                {"port": 8888, "name": "JupyterLab", "url": "https://ins-4090a-8888.app.aiyunchuang.gpu"},
                {"port": 8188, "name": "ComfyUI WebUI", "url": "https://ins-4090a-8188.app.aiyunchuang.gpu"},
                {"port": 6006, "name": "TensorBoard", "url": "https://ins-4090a-6006.app.aiyunchuang.gpu"},
            ]),
            metrics_json=_j({"gpu_util": 68, "vram_used": 16.4, "temp": 62, "power": 285, "cpu_util": 34, "ram_used": 24.8, "disk_used": 42.6}),
            k8s_pod_name="pod-ins-20261206-4090a", k8s_pvc_name="pvc-ins-20261206-4090a",
            created_at="2026-12-06 10:15:20", expire_at="按量随用随停", last_billed_at="2026-12-08 12:00:00",
        ),
        GpuInstance(
            id="ins-20261119-6000m", user_id="u_1001", name="pro6000-llm-infer",
            product_id="g_pro6000_hz", gpu_name="NVIDIA RTX PRO 6000", vram_gb=96, gpu_count=1,
            cpu_cores=20, ram_gb=96, disk_sys=30, disk_data=300, shared_mount=True,
            region="华东一区 · 杭州", node_id="hz-a2-node03",
            image_id="IMGODFT2026112600000000000000019", image_name="PyTorch 2.4.1 / CUDA 12.4 / Python 3.11", image_type="01", cuda="12.4",
            billing_mode="monthly", billing_label="包月", duration_qty=1, unit_price=4180, disk_hour_price=0,
            spent_amount=4180.00, auto_shutdown="包期不自动关机", auto_renew=True,
            status="已关机", no_gpu_mode=False,
            ssh_host="connect.hz2.aiyunchuang.gpu", ssh_port=41092, ssh_user="root", ssh_pwd="P6k!4vN7wRz2",
            jupyter_url="https://ins-6000m.jupyter.aiyunchuang.gpu/?token=d4c18e92f01a",
            ports_json=_j([
                {"port": 8888, "name": "JupyterLab", "url": "https://ins-6000m-8888.app.aiyunchuang.gpu"},
                {"port": 8000, "name": "vLLM OpenAI API", "url": "https://ins-6000m-8000.app.aiyunchuang.gpu"},
            ]),
            metrics_json=_j({"gpu_util": 0, "vram_used": 0, "temp": 31, "power": 22, "cpu_util": 0, "ram_used": 0, "disk_used": 118.4}),
            k8s_pod_name="pod-ins-20261119-6000m", k8s_pvc_name="pvc-ins-20261119-6000m",
            created_at="2026-11-19 10:31:10", expire_at="2026-12-19 10:31", last_billed_at="2026-12-08 12:00:00",
        ),
    ])

    # 6. Vouchers, Wallet Transactions, Orders, Invoices, Payments, API Keys
    db.add_all([
        Voucher(id="vc_01", user_id="u_1001", name="新用户算力满减券", amount=50, min_spend=100, scope="全计费方式通用", expire_at="2027-01-31", status="可用"),
        Voucher(id="vc_02", user_id="u_1001", name="包周/包月专属立减券", amount=150, min_spend=500, scope="仅限包周/包月", expire_at="2027-02-28", status="可用"),
        Voucher(id="vc_03", user_id="u_1001", name="首充赠送算力体验金", amount=20, min_spend=20, scope="按量/包日可用", expire_at="2026-12-31", status="已使用"),
    ])
    db.add_all([
        WalletTransaction(id="wt_01", user_id="u_1001", type="充值", title="微信支付在线充值", amount=2000.00, balance_after=2500.00, ref_no="RCH20261205142001", channel="微信支付", created_at="2026-12-05 14:20:11"),
        WalletTransaction(id="wt_02", user_id="u_1001", type="消费", title="创建实例 · RTX PRO 6000 × 1（包月）", amount=-4180.00, balance_after=500.00, ref_no="AYC202611190001", channel="余额扣款", created_at="2026-11-19 10:31:05"),
        WalletTransaction(id="wt_03", user_id="u_1001", type="充值", title="支付宝在线充值", amount=4680.00, balance_after=4680.00, ref_no="RCH20261119101500", channel="支付宝", created_at="2026-11-19 10:15:42"),
    ])
    db.add_all([
        Order(id="o_1001", order_no="AYC202611190001", user_id="u_1001", user_name="张启明", item="NVIDIA RTX PRO 6000 × 1 · 包月（1个月） · PyTorch 2.4.1", category="AI算力", billing_mode="包月", total_amount=4180.00, status="进行中", payment_status="已支付", source="自助控制台", created_at="2026-11-19 10:31:05"),
        Order(id="o_1002", order_no="AYC202612060002", user_id="u_1001", user_name="张启明", item="NVIDIA RTX 4090 × 1 · 按量计费 · ComfyUI 完整版", category="AI算力", billing_mode="按量计费", total_amount=2.22, status="进行中", payment_status="已支付", source="自助控制台", created_at="2026-12-06 10:15:20"),
    ])
    db.add(Invoice(id="inv_01", user_id="u_1001", title="个人 / 张启明", type="增值税电子普通发票", amount=2000.00, status="已开具", created_at="2026-12-05 15:02"))
    db.add(PaymentTransaction(id="p_1001", order_no="RCH20261205142001", user_id="u_1001", channel="微信支付", amount=2000.00, status="成功", idempotency_key="idem_20261205142001", external_trade_no="WX20261205142001", created_at="2026-12-05 14:20:00", paid_at="2026-12-05 14:20:11"))

    # Demo CLI PAT token (plain token for testing: aiyc_pat_live_demo000000000000000000009a2f)
    demo_pat = "aiyc_pat_live_demo000000000000000000009a2f"
    db.add(ApiKey(
        id="pat_01",
        user_id="u_1001",
        name="本地开发机 CLI 令牌",
        prefix="aiyc_pat_live_••••••••9a2f",
        token_hash=hash_pat(demo_pat),
        scopes="gpu:read gpu:write image:read image:write wallet:read billing:write",
        created_at="2026-12-05 18:10:00",
        last_used="2026-12-06 16:32",
        status="有效",
    ))

    db.add(Notification(
        id="msg_01",
        user_id="u_1001",
        type="系统",
        title="阶段 2 统一后端服务已就绪",
        body="当前控制台已接入 FastAPI + SQLite/PostgreSQL 真实业务后端，支持按量计费 Worker、支付回调验签与路线 2 K8s 算力调度驱动。",
        time="2026-12-08 12:00:00",
        read=False,
    ))
    db.add(AuditLog(
        id="al_01",
        time="2026-12-08 12:00:00",
        actor="系统初始化",
        module="系统底座",
        action="完成阶段 2 数据库建表与演示数据初始化",
        target="aiyc.db",
        ip="127.0.0.1",
        result="成功",
    ))
    db.commit()
