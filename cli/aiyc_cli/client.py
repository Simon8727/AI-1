from __future__ import annotations

import asyncio
import json
import sys
import unicodedata
from typing import Any

import click
import httpx
import websockets

from .config import AiycConfig, load_config


class CliApiError(click.ClickException):
    def __init__(self, message: str, code: str = "ERROR", status_code: int = 1, data: Any = None):
        super().__init__(message)
        self.code = code
        self.status_code = status_code
        self.data = data

    def show(self, file=None) -> None:
        stream = file or sys.stderr
        click.echo(f"[{self.code}] {self.message}", file=stream)


class AiycHttpClient:
    def __init__(self, cfg: AiycConfig | None = None, transport: httpx.BaseTransport | None = None):
        self.cfg = cfg or load_config()
        self.base_url = self.cfg.normalized_endpoint()
        self._transport = transport

    def _headers(self, extra: dict[str, str] | None = None) -> dict[str, str]:
        headers = {"Content-Type": "application/json", "User-Agent": "aiyc-cli/0.1.0"}
        if self.cfg.token:
            headers["Authorization"] = f"Bearer {self.cfg.token}"
        if extra:
            headers.update(extra)
        return headers

    def request(
        self,
        method: str,
        path: str,
        *,
        params: dict[str, Any] | None = None,
        json_body: dict[str, Any] | None = None,
        extra_headers: dict[str, str] | None = None,
        timeout: float = 20.0,
    ) -> dict[str, Any]:
        url = f"{self.base_url}{path}"
        clean_params = {k: v for k, v in (params or {}).items() if v is not None and v != ""}
        try:
            with httpx.Client(timeout=timeout, transport=self._transport) as client:
                resp = client.request(
                    method,
                    url,
                    params=clean_params or None,
                    json=json_body,
                    headers=self._headers(extra_headers),
                )
        except httpx.HTTPError as exc:
            raise CliApiError(f"无法连接后端服务 {self.base_url}: {exc}", code="CONNECTION_ERROR") from exc

        try:
            payload = resp.json()
        except Exception as exc:
            raise CliApiError(f"后端返回非 JSON 响应 (HTTP {resp.status_code})", code="INVALID_RESPONSE") from exc

        if resp.status_code >= 400 or payload.get("code") != "SUCCESS":
            raise CliApiError(
                payload.get("message") or f"请求失败 (HTTP {resp.status_code})",
                code=payload.get("code") or f"HTTP_{resp.status_code}",
                status_code=resp.status_code,
                data=payload.get("data"),
            )
        return payload

    def exec_ws(self, inst_id: str, command: str) -> str:
        ws_base = self.base_url.replace("https://", "wss://", 1).replace("http://", "ws://", 1)
        ws_url = f"{ws_base}/instances/{inst_id}/terminal?token={self.cfg.token}"

        async def _run() -> str:
            async with websockets.connect(ws_url, open_timeout=10) as ws:
                # Consume initial welcome/nvidia-smi banner
                await ws.recv()
                await ws.send(json.dumps({"cmd": command}))
                raw = await ws.recv()
                msg = json.loads(raw)
                return str(msg.get("data", "")).strip()

        try:
            return asyncio.run(_run())
        except Exception as exc:
            raise CliApiError(f"WebSocket 执行失败: {exc}", code="WS_ERROR") from exc


def _display_width(text: str) -> int:
    w = 0
    for ch in text:
        w += 2 if unicodedata.east_asian_width(ch) in ("W", "F") else 1
    return w


def _pad(text: str, width: int) -> str:
    return text + " " * max(0, width - _display_width(text))


def render_table(headers: list[str], rows: list[list[Any]]) -> str:
    str_rows = [[str(c if c is not None else "—") for c in r] for r in rows]
    widths = [_display_width(h) for h in headers]
    for r in str_rows:
        for i, cell in enumerate(r):
            widths[i] = max(widths[i], _display_width(cell))
    sep = "  "
    lines = [
        sep.join(_pad(h, widths[i]) for i, h in enumerate(headers)),
        sep.join("-" * w for w in widths),
    ]
    for r in str_rows:
        lines.append(sep.join(_pad(r[i], widths[i]) for i in range(len(headers))))
    return "\n".join(lines)


def emit_output(data: Any, output_fmt: str, headers: list[str] | None = None, rows: list[list[Any]] | None = None) -> None:
    if (output_fmt or "table").lower() == "json":
        click.echo(json.dumps(data, ensure_ascii=False, indent=2))
        return
    if headers is not None and rows is not None:
        if not rows:
            click.echo("(无记录)")
            return
        click.echo(render_table(headers, rows))
        return
    click.echo(json.dumps(data, ensure_ascii=False, indent=2))
