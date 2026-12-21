"""智算云创 AI Agent 算力接入工具（模拟环境，Python 3.9+）。"""
import argparse
import getpass
import json
import os
from pathlib import Path
import re
import secrets
import sys
from urllib.error import HTTPError
from urllib.request import HTTPRedirectHandler, Request, build_opener
import warnings

ENDPOINT = "https://zjyccloud.com/account-api/"


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def infer_task(project):
    """Only inspect known root-level manifests and filenames, never import project code."""
    if not project.is_dir():
        raise ValueError("项目目录不存在")
    hints = []
    for filename in ("requirements.txt", "pyproject.toml", "environment.yml"):
        path = project / filename
        if not path.is_symlink() and path.is_file():
            with path.open("rb") as stream:
                hints.append(stream.read(65536).decode("utf-8", errors="ignore").lower())
    for task, files, dependencies in (
        ("finetune", ("finetune.py", "lora.py"), ("peft", "llamafactory", "unsloth")),
        ("image", ("workflow.json", "comfyui"), ("comfyui", "diffusers")),
        ("train", ("train.py", "trainer.py"), ("lightning", "deepspeed")),
    ):
        if any((project / f).exists() for f in files) or any(d in hint for d in dependencies for hint in hints):
            return task
    return "inference"


def key():
    value = os.environ.get("AIYC_AGENT_KEY")
    if not value:
        if not sys.stdin.isatty():
            raise ValueError("请通过安全的本地环境变量 AIYC_AGENT_KEY 提供密钥")
        with warnings.catch_warnings():
            warnings.simplefilter("error", getpass.GetPassWarning)
            try:
                value = getpass.getpass("AIYC Agent Key: ")
            except (EOFError, getpass.GetPassWarning):
                raise ValueError("无法安全读取密钥") from None
    if not re.fullmatch(r"aiyc_sim_[A-Za-z0-9_-]{43}", value):
        raise ValueError("密钥格式无效")
    return value


def call(endpoint, action, payload=None):
    req = Request(endpoint + action, headers={"Accept": "application/json"})
    if payload is not None:
        req.data = json.dumps(payload).encode()
        req.add_header("Content-Type", "application/json")
    if action != "recommend":
        req.add_unredirected_header("Authorization", "Bearer " + key())
    try:
        with build_opener(NoRedirect()).open(req, timeout=20) as response:
            return json.load(response)
    except HTTPError as error:
        with error:
            try:
                message = json.load(error).get("error", "请求失败")
            except (ValueError, AttributeError):
                message = "请求失败"
        raise ValueError(f"HTTP {error.code} {message}") from None


def run(args):
    if args.endpoint != ENDPOINT and not re.fullmatch(r"http://(?:localhost|127\.0\.0\.1):[0-9]{1,5}/account-api/", args.endpoint):
        raise ValueError("只支持智算云创官网或本机测试接口")
    if args.command == "list":
        return call(args.endpoint, "deployments")
    if not re.fullmatch(r"[0-9]{1,7}(?:\.[0-9]{1,2})?", args.budget):
        raise ValueError("预算应为每小时人民币金额，最多两位小数")
    yuan, _, cents = args.budget.partition(".")
    task = args.task or (infer_task(args.project) if args.project else "inference")
    payload = dict(task=task, vram=args.vram, count=args.count, budget=int(yuan)*100+int(cents.ljust(2, "0")))
    if not 1 <= payload["budget"] <= 1000000 or not 1 <= args.vram <= 1024:
        raise ValueError("单卡显存须为 1–1024 GB，预算须为 0.01–10000 元/小时")
    if args.command == "recommend":
        plans = call(args.endpoint, "recommend", payload)
        return {**plans, "input": payload, "requestId": secrets.token_hex(16)}
    if not re.fullmatch("[0-9a-f]{32}", args.request_id):
        raise ValueError("请使用推荐结果中的 32 位 requestId，重试时请保持不变")
    payload.update(node=args.node, requestId=args.request_id, confirm=args.confirm)
    return call(args.endpoint, "deploy", payload)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--endpoint", default=ENDPOINT, help="官网或本机测试地址")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("list", help="查看当前 Key 创建的模拟部署")
    for command, help_text in (("recommend", "只读选卡，返回单价和预算单位为分/小时"), ("deploy", "确认创建并模拟部署")):
        sub = commands.add_parser(command, help=help_text, allow_abbrev=False)
        task = sub.add_mutually_exclusive_group()
        task.add_argument("--task", choices=("train", "inference", "image", "finetune"))
        task.add_argument("--project", type=Path, help="仅本地推断任务，未识别按推理处理")
        sub.add_argument("--vram", type=int, default=24, help="单卡最低显存 GB，默认 24")
        sub.add_argument("--count", type=int, choices=(1, 2, 4), default=1)
        sub.add_argument("--budget", default="10.00", help="每小时总预算（元），默认 10")
        if command == "deploy":
            sub.add_argument("--node", required=True, type=int)
            sub.add_argument("--request-id", required=True)
            sub.add_argument("--confirm", required=True, action="store_true", help="用户已确认模拟部署")
    try:
        result = run(parser.parse_args(argv))
    except (ValueError, OSError) as exc:
        print(json.dumps({"error": str(exc)}, ensure_ascii=False), file=sys.stderr)
        return 1
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
