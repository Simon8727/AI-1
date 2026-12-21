from __future__ import annotations

import shutil
import subprocess
import uuid
from typing import Any

import click

from . import __version__
from .client import AiycHttpClient, CliApiError, emit_output
from .config import DEFAULT_ENDPOINT, AiycConfig, config_path, load_config, save_config


def _client(ctx: click.Context) -> AiycHttpClient:
    return ctx.obj["client"]


def _default_output(ctx: click.Context, override: str | None) -> str:
    return (override or ctx.obj["cfg"].output or "table").lower()


@click.group(help="智算云创AICloud 官方命令行工具 (aiyc CLI) · 与 Web 控制台共享 /api/v1/* 契约")
@click.option("--endpoint", envvar="AIYC_ENDPOINT", default=None, help="覆盖 API 基址（默认读 ~/.aiyc/config.json）")
@click.option("--token", envvar="AIYC_TOKEN", default=None, help="覆盖 Bearer Token / PAT")
@click.version_option(__version__, prog_name="aiyc")
@click.pass_context
def cli(ctx: click.Context, endpoint: str | None, token: str | None) -> None:
    if ctx.invoked_subcommand == "agent":
        if token or endpoint:
            raise click.UsageError("Agent 使用独立凭据 AIYC_AGENT_KEY，请移除全局 endpoint 和 token 设置")
        return
    cfg = load_config()
    if endpoint:
        cfg.endpoint = endpoint
    if token:
        cfg.token = token
    ctx.ensure_object(dict)
    ctx.obj["cfg"] = cfg
    ctx.obj["client"] = AiycHttpClient(cfg)


@cli.command("agent", add_help_option=False, context_settings={"ignore_unknown_options": True})
@click.argument("args", nargs=-1, type=click.UNPROCESSED)
def cmd_agent(args: tuple[str, ...]) -> None:
    """官网 Agent 模拟选卡和部署，使用 aiyc agent --help 查看帮助。"""
    from .agent import main
    raise SystemExit(main(args))


# ==================== 1. 认证与身份 (login / whoami / health) ====================

@cli.command("login", help="使用 PAT Token 或账号密码登录并写入 ~/.aiyc/config.json")
@click.option("--endpoint", default=None, help=f"API 基址（默认 {DEFAULT_ENDPOINT}）")
@click.option("--token", default=None, help="个人访问令牌 PAT (aiyc_pat_live_...)")
@click.option("--username", "-u", default=None, help="用户名（与 --password 搭配登录签发 JWT）")
@click.option("--password", "-p", default=None, help="密码")
@click.option("--output", type=click.Choice(["table", "json"]), default="table", help="输出格式")
def cmd_login(endpoint: str | None, token: str | None, username: str | None, password: str | None, output: str) -> None:
    cur = load_config()
    ep = endpoint or cur.endpoint or DEFAULT_ENDPOINT
    cfg = AiycConfig(endpoint=ep, token=token or "", default_region=cur.default_region, output=cur.output)

    if not token:
        if not username:
            username = click.prompt("用户名")
        if not password:
            password = click.prompt("密码", hide_input=True)
        tmp_client = AiycHttpClient(cfg)
        res = tmp_client.request("POST", "/auth/login", json_body={"username": username, "password": password})
        cfg.token = res["data"]["access_token"]
        user = res["data"]["user"]
        auth_type = "jwt"
        scopes = ["*"]
    else:
        tmp_client = AiycHttpClient(cfg)
        me_res = tmp_client.request("GET", "/auth/me")
        user = me_res["data"]["user"]
        auth_type = me_res["data"]["auth_type"]
        scopes = me_res["data"]["scopes"]

    saved_to = save_config(cfg)
    result = {
        "authenticated": True,
        "endpoint": cfg.normalized_endpoint(),
        "config_path": str(saved_to),
        "auth_type": auth_type,
        "username": user["username"],
        "realname": user["realname"],
        "role": user["role"],
        "scopes": scopes,
    }
    emit_output(
        result,
        output,
        ["字段", "值"],
        [
            ["状态", "登录成功"],
            ["用户", f"{user['realname']} ({user['username']})"],
            ["角色", user["role"]],
            ["认证方式", auth_type.upper()],
            ["API 基址", cfg.normalized_endpoint()],
            ["配置文件", str(saved_to)],
        ],
    )


@cli.command("whoami", help="查看当前已认证用户、认证方式与 Scope")
@click.option("--output", "-o", type=click.Choice(["table", "json"]), default=None, help="输出格式")
@click.pass_context
def cmd_whoami(ctx: click.Context, output: str | None) -> None:
    res = _client(ctx).request("GET", "/auth/me")
    d = res["data"]
    u = d["user"]
    emit_output(
        d,
        _default_output(ctx, output),
        ["ID", "用户名", "姓名", "角色", "认证方式", "Scopes"],
        [[u["id"], u["username"], u["realname"], u["role"], d["auth_type"], " ".join(d["scopes"])]],
    )


@cli.command("health", help="检查后端 API 与底层算力驱动运行状态")
@click.option("--output", "-o", type=click.Choice(["table", "json"]), default=None, help="输出格式")
@click.pass_context
def cmd_health(ctx: click.Context, output: str | None) -> None:
    res = _client(ctx).request("GET", "/health")
    d = res["data"]
    emit_output(
        d,
        _default_output(ctx, output),
        ["状态", "版本", "算力驱动", "支付模式", "数据库", "节点数", "实例数"],
        [[d["status"], d["version"], d["compute_driver"], d["pay_mode"], d["database"], d["nodes_count"], d["instances_count"]]],
    )


# ==================== 2. GPU 算力节点 (gpu list) ====================

@cli.group("gpu", help="查询 GPU 算力节点、余卡与四档报价")
def gpu_group() -> None:
    pass


@gpu_group.command("list", help="列出可用 GPU 算力节点与实时余卡")
@click.option("--region", default=None, help="按可用区过滤")
@click.option("--series", default=None, help="按 GPU 系列过滤（如 RTX 4090 / H100）")
@click.option("--billing", type=click.Choice(["hourly", "daily", "weekly", "monthly"]), default="hourly", help="计费档位")
@click.option("--only-available", is_flag=True, default=False, help="仅显示有余卡可租节点")
@click.option("--gpu-count", type=int, default=1, help="所需卡数")
@click.option("--sort", "sort_by", type=click.Choice(["price_asc", "vram_desc", "stock_desc"]), default="price_asc", help="排序方式")
@click.option("--output", "-o", type=click.Choice(["table", "json"]), default=None, help="输出格式")
@click.pass_context
def cmd_gpu_list(
    ctx: click.Context,
    region: str | None,
    series: str | None,
    billing: str,
    only_available: bool,
    gpu_count: int,
    sort_by: str,
    output: str | None,
) -> None:
    res = _client(ctx).request(
        "GET",
        "/gpu/nodes",
        params={
            "region": region,
            "series": series,
            "only_available": str(only_available).lower(),
            "gpu_count": gpu_count,
            "billing": billing,
            "sort_by": sort_by,
        },
    )
    nodes: list[dict[str, Any]] = res["data"]
    price_key = {"hourly": "price_hour", "daily": "price_day", "weekly": "price_week", "monthly": "price_month"}[billing]
    unit = {"hourly": "/时", "daily": "/天", "weekly": "/周", "monthly": "/月"}[billing]
    rows = [
        [
            n["node_id"],
            n["name"],
            n["region"],
            n["vram"],
            f"{n['stock']}/{n['total_cards']}",
            f"¥{n[price_key]}{unit}",
            n["rent_status"],
        ]
        for n in nodes
    ]
    emit_output(nodes, _default_output(ctx, output), ["节点 ID", "GPU 型号", "区域", "显存", "余卡", f"单卡价({billing})", "状态"], rows)


# ==================== 3. 镜像中心 (image list / import / delete) ====================

@cli.group("image", help="浏览与管理基础镜像、应用镜像及私有快照")
def image_group() -> None:
    pass


@image_group.command("list", help="列出镜像目录（01 基础 / 02 应用 / 03 我的镜像）")
@click.option("--type", "img_type", type=click.Choice(["01", "02", "03"]), default=None, help="镜像分类")
@click.option("--search", "-s", default=None, help="按名称/CUDA/框架搜索")
@click.option("--output", "-o", type=click.Choice(["table", "json"]), default=None, help="输出格式")
@click.pass_context
def cmd_image_list(ctx: click.Context, img_type: str | None, search: str | None, output: str | None) -> None:
    res = _client(ctx).request("GET", "/images", params={"type": img_type, "search": search})
    imgs: list[dict[str, Any]] = res["data"]
    rows = [[im["id"], im["imgType"], im["name"], f"CUDA {im['cuda']}", f"{im['size_gb']}GB", f"≥{im['min_vram']}G"] for im in imgs]
    emit_output(imgs, _default_output(ctx, output), ["镜像 ID", "分类", "名称", "CUDA", "大小", "最小显存"], rows)


@image_group.command("import", help="从 Docker / Harbor 仓库导入自定义私有镜像")
@click.option("--name", required=True, help="镜像名称")
@click.option("--uri", "docker_uri", required=True, help="Docker 镜像地址")
@click.option("--cuda", default="12.4", help="CUDA 版本")
@click.option("--min-vram", type=int, default=24, help="建议最小显存 (GB)")
@click.option("--ports", default="8888 (JupyterLab)", help="暴露端口（逗号分隔）")
@click.option("--desc", default="", help="镜像说明")
@click.option("--output", "-o", type=click.Choice(["table", "json"]), default=None, help="输出格式")
@click.pass_context
def cmd_image_import(
    ctx: click.Context,
    name: str,
    docker_uri: str,
    cuda: str,
    min_vram: int,
    ports: str,
    desc: str,
    output: str | None,
) -> None:
    res = _client(ctx).request(
        "POST",
        "/images/import",
        json_body={"name": name, "docker_uri": docker_uri, "cuda": cuda, "min_vram": min_vram, "ports": ports, "desc": desc},
    )
    im = res["data"]
    emit_output(im, _default_output(ctx, output), ["镜像 ID", "名称", "CUDA", "Docker URI"], [[im["id"], im["name"], im["cuda"], im["docker_uri"]]])


@image_group.command("delete", help="删除自定义私有镜像")
@click.argument("image_id")
@click.option("--yes", "-y", is_flag=True, default=False, help="跳过确认")
@click.option("--output", "-o", type=click.Choice(["table", "json"]), default=None, help="输出格式")
@click.pass_context
def cmd_image_delete(ctx: click.Context, image_id: str, yes: bool, output: str | None) -> None:
    if not yes:
        click.confirm(f"确认删除私有镜像 {image_id}？", abort=True)
    res = _client(ctx).request("DELETE", f"/images/{image_id}")
    emit_output(res["data"], _default_output(ctx, output), ["已删除镜像 ID"], [[res["data"]["deleted"]]])


# ==================== 4. 容器实例全生命周期 (instance ...) ====================

@cli.group("instance", help="创建、启停、连接、扩容、续费与释放 GPU 容器实例")
def instance_group() -> None:
    pass


@instance_group.command("list", help="列出当前账户下的所有 GPU 容器实例")
@click.option("--status", default=None, help="状态过滤：运行中 / 无卡模式 / 已关机")
@click.option("--search", "-s", default=None, help="关键词搜索")
@click.option("--output", "-o", type=click.Choice(["table", "json"]), default=None, help="输出格式")
@click.pass_context
def cmd_inst_list(ctx: click.Context, status: str | None, search: str | None, output: str | None) -> None:
    status_map = {"running": "运行中", "nogpu": "无卡模式", "stopped": "已关机"}
    mapped = status_map.get((status or "").lower(), status)
    res = _client(ctx).request("GET", "/instances", params={"status": mapped, "search": search})
    insts: list[dict[str, Any]] = res["data"]
    rows = [
        [
            x["id"],
            x["name"],
            x["status"],
            f"{x['gpu_name']} × {x['gpu_count']}",
            x["billing_label"],
            f"{x['disk_data']}GB",
            x["region"],
        ]
        for x in insts
    ]
    emit_output(insts, _default_output(ctx, output), ["实例 ID", "名称", "状态", "GPU 规格", "计费", "数据盘", "区域"], rows)


@instance_group.command("create", help="创建并立即开机 GPU 实例（与 Web 算力市场 1:1 参数对齐）")
@click.option("--node", "product_id", required=True, help="算力节点 node_id 或 product_id（如 hz-a1-node08 或 g_4090_hz）")
@click.option("--gpu-count", type=int, default=1, help="GPU 卡数 (1/2/4/8)")
@click.option("--billing", type=click.Choice(["hourly", "daily", "weekly", "monthly"]), default="hourly", help="计费方式")
@click.option("--duration", type=int, default=1, help="包期时长数量")
@click.option("--image", "image_id", required=True, help="镜像 ID")
@click.option("--disk", "disk_data_gb", type=int, default=100, help="数据盘容量 GB (50~2000)")
@click.option("--mount-shared/--no-mount-shared", default=True, help="是否挂载 /mnt/shared 共享云盘")
@click.option("--name", default="", help="实例名称（留空自动生成）")
@click.option("--voucher", "voucher_id", default=None, help="代金券 ID")
@click.option("--output", "-o", type=click.Choice(["table", "json"]), default=None, help="输出格式")
@click.pass_context
def cmd_inst_create(
    ctx: click.Context,
    product_id: str,
    gpu_count: int,
    billing: str,
    duration: int,
    image_id: str,
    disk_data_gb: int,
    mount_shared: bool,
    name: str,
    voucher_id: str | None,
    output: str | None,
) -> None:
    idem = f"cli_ins_{uuid.uuid4().hex[:12]}"
    res = _client(ctx).request(
        "POST",
        "/instances",
        json_body={
            "product_id": product_id,
            "gpu_count": gpu_count,
            "billing_mode": billing,
            "duration": duration,
            "image_id": image_id,
            "disk_data_gb": disk_data_gb,
            "shared_mount": mount_shared,
            "name": name,
            "voucher_id": voucher_id,
        },
        extra_headers={"Idempotency-Key": idem},
    )
    ins = res["data"]
    ssh_cmd = f"ssh -p {ins['ssh_port']} {ins['ssh_user']}@{ins['ssh_host']}"
    emit_output(
        ins,
        _default_output(ctx, output),
        ["实例 ID", "名称", "状态", "GPU 规格", "计费", "SSH 命令"],
        [[ins["id"], ins["name"], ins["status"], f"{ins['gpu_name']} × {ins['gpu_count']}", ins["billing_label"], ssh_cmd]],
    )


@instance_group.command("start", help="开机实例（加 --no-gpu 进入无卡模式）")
@click.argument("instance_id")
@click.option("--no-gpu", is_flag=True, default=False, help="以无卡 CPU 模式开机（¥0.10/时）")
@click.option("--output", "-o", type=click.Choice(["table", "json"]), default=None, help="输出格式")
@click.pass_context
def cmd_inst_start(ctx: click.Context, instance_id: str, no_gpu: bool, output: str | None) -> None:
    ep = f"/instances/{instance_id}/start-nogpu" if no_gpu else f"/instances/{instance_id}/start"
    res = _client(ctx).request("POST", ep)
    ins = res["data"]
    emit_output(ins, _default_output(ctx, output), ["实例 ID", "名称", "状态"], [[ins["id"], ins["name"], ins["status"]]])


@instance_group.command("stop", help="关机实例（停止 GPU 计费，保留数据盘）")
@click.argument("instance_id")
@click.option("--output", "-o", type=click.Choice(["table", "json"]), default=None, help="输出格式")
@click.pass_context
def cmd_inst_stop(ctx: click.Context, instance_id: str, output: str | None) -> None:
    res = _client(ctx).request("POST", f"/instances/{instance_id}/stop")
    ins = res["data"]
    emit_output(ins, _default_output(ctx, output), ["实例 ID", "名称", "状态"], [[ins["id"], ins["name"], ins["status"]]])


@instance_group.command("restart", help="重启容器实例")
@click.argument("instance_id")
@click.option("--output", "-o", type=click.Choice(["table", "json"]), default=None, help="输出格式")
@click.pass_context
def cmd_inst_restart(ctx: click.Context, instance_id: str, output: str | None) -> None:
    res = _client(ctx).request("POST", f"/instances/{instance_id}/restart")
    ins = res["data"]
    emit_output(ins, _default_output(ctx, output), ["实例 ID", "名称", "状态"], [[ins["id"], ins["name"], ins["status"]]])


@instance_group.command("connect", help="获取实例 SSH、JupyterLab 与公网端口连接信息")
@click.argument("instance_id")
@click.option("--output", "-o", type=click.Choice(["table", "json"]), default=None, help="输出格式")
@click.pass_context
def cmd_inst_connect(ctx: click.Context, instance_id: str, output: str | None) -> None:
    res = _client(ctx).request("GET", f"/instances/{instance_id}/connect")
    d = res["data"]
    emit_output(
        d,
        _default_output(ctx, output),
        ["项", "连接信息"],
        [
            ["SSH 命令", d["ssh_cmd"]],
            ["Root 密码", d["ssh_pwd"]],
            ["JupyterLab", d["jupyter_url"]],
            ["公网端口", ", ".join(f"{p['port']}({p['name']}): {p['url']}" for p in d.get("ports", []))],
        ],
    )


@instance_group.command("ssh", help="获取连接凭证并直接拉起本机 ssh 进入容器")
@click.argument("instance_id")
@click.option("--dry-run", is_flag=True, default=False, help="仅打印 SSH 命令与密码，不实际执行 ssh 进程")
@click.pass_context
def cmd_inst_ssh(ctx: click.Context, instance_id: str, dry_run: bool) -> None:
    res = _client(ctx).request("GET", f"/instances/{instance_id}/connect")
    d = res["data"]
    cmd = ["ssh", "-p", str(d["ssh_port"]), f"{d['ssh_user']}@{d['ssh_host']}"]
    click.echo(f"SSH 命令: {' '.join(cmd)}")
    click.echo(f"Root 密码: {d['ssh_pwd']}")
    if dry_run:
        return
    if not shutil.which("ssh"):
        raise CliApiError("本机未找到 ssh 可执行程序，请手动复制上方命令连接", code="SSH_NOT_FOUND")
    subprocess.run(cmd, check=False)


@instance_group.command("exec", help="通过后端 WebSocket 终端远程执行命令并返回输出")
@click.argument("instance_id")
@click.argument("command")
@click.option("--output", "-o", type=click.Choice(["table", "json"]), default=None, help="输出格式")
@click.pass_context
def cmd_inst_exec(ctx: click.Context, instance_id: str, command: str, output: str | None) -> None:
    out = _client(ctx).exec_ws(instance_id, command)
    if _default_output(ctx, output) == "json":
        emit_output({"instance_id": instance_id, "command": command, "output": out}, "json")
    else:
        click.echo(out)


@instance_group.command("metrics", help="查看实例实时 GPU / 显存 / 温度 / 功耗监控指标")
@click.argument("instance_id")
@click.option("--output", "-o", type=click.Choice(["table", "json"]), default=None, help="输出格式")
@click.pass_context
def cmd_inst_metrics(ctx: click.Context, instance_id: str, output: str | None) -> None:
    res = _client(ctx).request("GET", f"/instances/{instance_id}/metrics")
    m = res["data"]
    emit_output(
        m,
        _default_output(ctx, output),
        ["GPU 利用率", "显存使用", "温度", "功耗", "CPU 利用率", "内存使用", "数据盘使用"],
        [[f"{m.get('gpu_util', 0)}%", f"{m.get('vram_used', 0)}GB", f"{m.get('temp', 0)}°C", f"{m.get('power', 0)}W", f"{m.get('cpu_util', 0)}%", f"{m.get('ram_used', 0)}GB", f"{m.get('disk_used', 0)}GB"]],
    )


@instance_group.group("ports", help="管理实例公网 HTTP/WebSocket 端口映射")
def inst_ports_group() -> None:
    pass


@inst_ports_group.command("add", help="为实例新增暴露端口")
@click.argument("instance_id")
@click.option("--port", type=int, required=True, help="容器端口号 (1~65535)")
@click.option("--name", default="", help="服务备注名")
@click.option("--output", "-o", type=click.Choice(["table", "json"]), default=None, help="输出格式")
@click.pass_context
def cmd_inst_ports_add(ctx: click.Context, instance_id: str, port: int, name: str, output: str | None) -> None:
    res = _client(ctx).request("POST", f"/instances/{instance_id}/ports", json_body={"port": port, "name": name})
    p = res["data"]
    emit_output(p, _default_output(ctx, output), ["端口", "服务名称", "公网预览地址"], [[p["port"], p["name"], p["url"]]])


@instance_group.command("save-image", help="将实例系统盘环境打包保存为私有镜像")
@click.argument("instance_id")
@click.option("--name", required=True, help="私有镜像名称")
@click.option("--tags", default="私有镜像", help="标签（逗号分隔）")
@click.option("--desc", default="", help="备注说明")
@click.option("--output", "-o", type=click.Choice(["table", "json"]), default=None, help="输出格式")
@click.pass_context
def cmd_inst_save_image(ctx: click.Context, instance_id: str, name: str, tags: str, desc: str, output: str | None) -> None:
    res = _client(ctx).request("POST", f"/instances/{instance_id}/save-image", json_body={"name": name, "tags": tags, "desc": desc})
    im = res["data"]
    emit_output(im, _default_output(ctx, output), ["新镜像 ID", "名称", "Harbor URI"], [[im["id"], im["name"], im["docker_uri"]]])


@instance_group.command("expand-disk", help="在线扩容实例 NVMe 数据盘")
@click.argument("instance_id")
@click.option("--add-gb", type=int, required=True, help="增加容量 (GB)")
@click.option("--output", "-o", type=click.Choice(["table", "json"]), default=None, help="输出格式")
@click.pass_context
def cmd_inst_expand_disk(ctx: click.Context, instance_id: str, add_gb: int, output: str | None) -> None:
    res = _client(ctx).request("POST", f"/instances/{instance_id}/expand-disk", json_body={"add_gb": add_gb})
    d = res["data"]
    emit_output(d, _default_output(ctx, output), ["扩容后数据盘", "本次扣费", "剩余余额"], [[f"{d['disk_data']}GB", f"¥{d['fee']}", f"¥{d['balance']}"]])


@instance_group.command("renew", help="按量转包期或包期续费")
@click.argument("instance_id")
@click.option("--billing", type=click.Choice(["daily", "weekly", "monthly"]), required=True, help="目标套餐")
@click.option("--duration", type=int, default=1, help="购买周期数")
@click.option("--output", "-o", type=click.Choice(["table", "json"]), default=None, help="输出格式")
@click.pass_context
def cmd_inst_renew(ctx: click.Context, instance_id: str, billing: str, duration: int, output: str | None) -> None:
    res = _client(ctx).request("POST", f"/instances/{instance_id}/renew", json_body={"billing_mode": billing, "duration": duration})
    d = res["data"]
    emit_output(d, _default_output(ctx, output), ["套餐", "到期时间", "支付金额"], [[d["billing_label"], d["expire_at"], f"¥{d['total']}"]])


@instance_group.command("release", help="彻底释放销毁实例")
@click.argument("instance_id")
@click.option("--yes", "-y", is_flag=True, default=False, help="跳过二次确认")
@click.option("--output", "-o", type=click.Choice(["table", "json"]), default=None, help="输出格式")
@click.pass_context
def cmd_inst_release(ctx: click.Context, instance_id: str, yes: bool, output: str | None) -> None:
    if not yes:
        click.confirm(f"释放实例 {instance_id} 将永久删除本地数据盘，确认继续？", abort=True)
    res = _client(ctx).request("DELETE", f"/instances/{instance_id}")
    d = res["data"]
    emit_output(d, _default_output(ctx, output), ["已释放实例 ID", "名称", "退还余额"], [[d["id"], d["name"], f"¥{d['refund']}"]])


# ==================== 5. 钱包与账单 (wallet ...) ====================

@cli.group("wallet", help="查询余额、交易流水与在线充值")
def wallet_group() -> None:
    pass


@wallet_group.command("balance", help="查看当前账户余额与累计消费")
@click.option("--output", "-o", type=click.Choice(["table", "json"]), default=None, help="输出格式")
@click.pass_context
def cmd_wallet_balance(ctx: click.Context, output: str | None) -> None:
    res = _client(ctx).request("GET", "/wallet")
    w = res["data"]
    emit_output(
        w,
        _default_output(ctx, output),
        ["可用余额", "冻结金额", "累计充值", "累计消费", "更新时间"],
        [[f"¥{w['balance']:.2f}", f"¥{w['frozen']:.2f}", f"¥{w['total_recharged']:.2f}", f"¥{w['total_spent']:.2f}", w["updated_at"]]],
    )


@wallet_group.command("transactions", help="查看账户收支流水")
@click.option("--limit", type=int, default=20, help="最多显示条数")
@click.option("--output", "-o", type=click.Choice(["table", "json"]), default=None, help="输出格式")
@click.pass_context
def cmd_wallet_txs(ctx: click.Context, limit: int, output: str | None) -> None:
    res = _client(ctx).request("GET", "/wallet/transactions")
    txs = res["data"][: max(1, limit)]
    rows = [[t["created_at"], t["type"], t["title"], f"{'+' if t['amount'] >= 0 else ''}¥{t['amount']:.2f}", f"¥{t['balance_after']:.2f}"] for t in txs]
    emit_output(txs, _default_output(ctx, output), ["时间", "类型", "说明", "变动金额", "交易后余额"], rows)


@wallet_group.command("recharge", help="发起钱包在线充值（沙箱模式下自动入账）")
@click.option("--amount", type=float, required=True, help="充值金额（最低 ¥10）")
@click.option("--channel", type=click.Choice(["微信支付", "支付宝", "对公转账"]), default="微信支付", help="支付渠道")
@click.option("--output", "-o", type=click.Choice(["table", "json"]), default=None, help="输出格式")
@click.pass_context
def cmd_wallet_recharge(ctx: click.Context, amount: float, channel: str, output: str | None) -> None:
    idem = f"cli_rch_{uuid.uuid4().hex[:12]}"
    res = _client(ctx).request(
        "POST",
        "/wallet/recharge",
        json_body={"amount": amount, "channel": channel, "auto_settle_sandbox": True},
        extra_headers={"Idempotency-Key": idem},
    )
    d = res["data"]
    emit_output(d, _default_output(ctx, output), ["单号", "渠道", "金额", "状态", "最新余额", "满充赠券"], [[d["order_no"], d["channel"], f"¥{d['amount']}", d["status"], f"¥{d['balance']}", f"¥{d.get('bonus', 0)}"]])


# ==================== 6. PAT 令牌管理 (token ...) ====================

@cli.group("token", help="管理个人访问令牌 (PAT)")
def token_group() -> None:
    pass


@token_group.command("list", help="列出当前账户所有 PAT 令牌")
@click.option("--output", "-o", type=click.Choice(["table", "json"]), default=None, help="输出格式")
@click.pass_context
def cmd_token_list(ctx: click.Context, output: str | None) -> None:
    res = _client(ctx).request("GET", "/auth/tokens")
    rows = [[k["id"], k["name"], k["prefix"], k["status"], k["scopes"], k["last_used"]] for k in res["data"]]
    emit_output(res["data"], _default_output(ctx, output), ["ID", "名称", "前缀", "状态", "Scopes", "最近使用"], rows)


@token_group.command("create", help="生成新的 PAT 令牌（明文仅显示一次）")
@click.option("--name", required=True, help="令牌备注名")
@click.option("--scopes", default="gpu:read gpu:write image:read image:write wallet:read", help="空格分隔的权限 Scope")
@click.option("--output", "-o", type=click.Choice(["table", "json"]), default=None, help="输出格式")
@click.pass_context
def cmd_token_create(ctx: click.Context, name: str, scopes: str, output: str | None) -> None:
    res = _client(ctx).request("POST", "/auth/tokens", json_body={"name": name, "scopes": scopes})
    d = res["data"]
    emit_output(d, _default_output(ctx, output), ["ID", "名称", "完整密钥（仅此一次显示）"], [[d["token"]["id"], d["token"]["name"], d["plain_token"]]])


@token_group.command("revoke", help="立即吊销指定 PAT 令牌")
@click.argument("token_id")
@click.option("--output", "-o", type=click.Choice(["table", "json"]), default=None, help="输出格式")
@click.pass_context
def cmd_token_revoke(ctx: click.Context, token_id: str, output: str | None) -> None:
    res = _client(ctx).request("DELETE", f"/auth/tokens/{token_id}")
    k = res["data"]
    emit_output(k, _default_output(ctx, output), ["ID", "名称", "状态"], [[k["id"], k["name"], k["status"]]])


if __name__ == "__main__":
    cli()
