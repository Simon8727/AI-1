"""Best-effort security mail for the single-process account service."""
from collections import deque
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
import os
import re
import smtplib
import sqlite3
import ssl
import threading
import time


_lock = threading.Lock()
_slots = threading.BoundedSemaphore(3)
_failures = {}
_sent = deque()
_reasons = {
    "admin": "超级管理员账号已登录",
    "elevated": "超级管理员已完成双重验证，获得 30 分钟后台访问权限",
    "changed": "管理员会话的 IP 地址或浏览器标识发生变化，后台权限已撤销，请重新验证",
    "network": "账号从新的 IP 地址登录",
    "device": "账号使用新的浏览器或设备登录",
    "both": "账号从新的 IP 地址和浏览器或设备登录",
    "failed": "账号在 10 分钟内连续登录失败至少 5 次",
}


def _enabled():
    host = os.getenv("SMTP_HOST", "").lower()
    return (os.getenv("LOGIN_ALERTS_ENABLED", "1") == "1"
            and host not in ("", "demo", "localhost.invalid", "smtp.example.com")
            and all(os.getenv(k) for k in ("SMTP_FROM", "SMTP_USER", "SMTP_PASSWORD")))


def _recipient(db, user):
    row = db.execute("""SELECT v.address FROM verified_email v JOIN users u ON u.id=v.user_id
                        WHERE u.id=? AND u.username=v.address AND v.address=?""",
                     (user["id"], user["username"])).fetchone()
    if row and re.fullmatch(r"[A-Za-z0-9_.%+-]+@[A-Za-z0-9.-]+", row[0]):
        return row[0]


def _browser(agent):
    # UA is only a hint. Ignore routine version increments and never echo its contents.
    return re.sub(r"\d+(?:[._]\d+)*", "#", agent.lower())


def success(db, user, admin):
    """Called immediately after inserting the successful login, in the same transaction."""
    if not user or not _enabled():
        return None
    with _lock:
        _failures.pop(user["id"], None)
    try:
        address = _recipient(db, user)
        if not address:
            return None
        rows = db.execute("""SELECT action,ip,agent FROM login_events WHERE user_id=?
                             ORDER BY id DESC LIMIT 31""", (user["id"],)).fetchall()
    except sqlite3.Error:
        print("Login alert lookup failed", flush=True)
        return None
    if not rows or rows[0][0] in ("register", "sms-bind"):
        return None
    if admin:
        return address, "admin"
    if len(rows) < 2:
        return None
    _, ip, agent = rows[0]
    new_ip = all(ip != row[1] for row in rows[1:])
    new_device = all(_browser(agent) != _browser(row[2]) for row in rows[1:])
    if new_ip or new_device:
        return address, "both" if new_ip and new_device else "network" if new_ip else "device"


def failed(db, user):
    """Count credential failures without storing the failed input or unknown accounts."""
    if not user or not _enabled():
        return
    uid = user["id"]
    now = time.monotonic()
    with _lock:
        if len(_failures) >= 8192 and uid not in _failures:
            for stale in [key for key, times in _failures.items() if times[-1] <= now - 600]:
                del _failures[stale]
            if len(_failures) >= 8192:
                return
        events = _failures.setdefault(uid, deque(maxlen=5))
        events.append(now)
        if len(events) < 5 or events[0] <= now - 600:
            return
    try:
        address = _recipient(db, user)
    except sqlite3.Error:
        print("Login alert lookup failed", flush=True)
        return
    if address:
        enqueue((address, "failed"))


def _send(address, reason, stamp):
    msg = EmailMessage()
    msg["From"] = os.environ["SMTP_FROM"]
    msg["To"] = address
    msg["Subject"] = "智算云创 · 账号安全提醒"
    msg.set_content(f"{stamp}（北京时间），{_reasons[reason]}。\n"
                    "如非本人操作，请自行打开智算云创官网，检查登录记录并修改密码。"
                    "请勿向任何人提供密码或验证码。")
    with smtplib.SMTP_SSL(os.environ["SMTP_HOST"], int(os.getenv("SMTP_PORT", "465")),
                          timeout=8, context=ssl.create_default_context()) as smtp:
        smtp.login(os.environ["SMTP_USER"], os.environ["SMTP_PASSWORD"])
        smtp.send_message(msg)


def enqueue(alert):
    """Call after commit. Cap mail independently from verification code delivery."""
    if not alert or not _enabled():
        return
    address, reason = alert
    now = time.monotonic()
    # Separate cooldowns so a burst of failed attempts cannot suppress a successful login notice.
    privileged = reason in ("admin", "elevated", "changed")
    key = (address, reason if privileged or reason == "failed" else "login")
    with _lock:
        while _sent and _sent[0][0] <= now - 3600:
            _sent.popleft()
        if any(k == key and then > now - 900 for then, k in _sent):
            return
        if len(_sent) >= (64 if privileged else 60) or not _slots.acquire(False):
            print("Login alert capacity reached", flush=True)
            return
        _sent.append((now, key))

    def deliver():
        try:
            stamp = datetime.now(timezone(timedelta(hours=8))).strftime("%Y-%m-%d %H:%M:%S")
            _send(address, reason, stamp)
        except Exception as exc:
            print("Login alert delivery failed:", type(exc).__name__, flush=True)
        finally:
            _slots.release()

    try:
        threading.Thread(target=deliver, daemon=True).start()
    except RuntimeError:
        _slots.release()
        print("Login alert worker unavailable", flush=True)
