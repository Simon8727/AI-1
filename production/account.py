"""Same-origin account API behind the local website's trusted nginx proxy."""
import hashlib
import hmac
import json
import os
import re
import secrets
import smtplib
import sqlite3
import ssl
import threading
import time
from collections import deque
from contextlib import closing
from datetime import datetime, timezone
from email.message import EmailMessage
from http.cookies import SimpleCookie, CookieError
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

DATABASE = os.environ.get("ACCOUNT_DB", "/var/lib/zjyc-account/users.sqlite3")
ORIGIN = "https://zjyccloud.com"
COOKIE = "__Host-zjyc_session"
LIFETIME = 7 * 86400
PREFIX = "/account-api/"
LEGACY_USERNAME = re.compile(r"[A-Za-z0-9_]{4,32}")
MAILBOX = re.compile(r"[a-z0-9_%+-]+(?:\.[a-z0-9_%+-]+)*")
DOMAIN_LABEL = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?")
TOKEN = re.compile(r"[A-Za-z0-9_-]{43}")
KDF_SLOTS = threading.BoundedSemaphore(2)
THROTTLE_LOCK = threading.Lock()
attempts = {}
MAIL_SLOTS = threading.BoundedSemaphore(4)
CODE_LOCK = threading.Lock()
CODE_KEY = secrets.token_bytes(32)
codes = {}
PURPOSES = {"register": "注册账号", "reset": "重置密码", "verify": "验证已有账号邮箱"}


def login_name(data, action):
    value = data.get("email", data.get("username"))
    name = value.strip() if isinstance(value, str) else ""
    if action == "login" and LEGACY_USERNAME.fullmatch(name):
        return name
    local, _, domain = name.lower().partition("@")
    if (not name.isascii() or len(name) > 254 or len(local) > 64
            or not MAILBOX.fullmatch(local) or "." not in domain
            or not all(DOMAIN_LABEL.fullmatch(part) for part in domain.split("."))):
        raise Failure(400, "请输入有效的邮箱地址")
    return name.lower()


def initialize():
    with closing(sqlite3.connect(DATABASE)) as db:
        db.executescript("""
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                username TEXT NOT NULL UNIQUE COLLATE NOCASE,
                salt BLOB NOT NULL, verifier BLOB NOT NULL,
                channel TEXT NOT NULL, created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS sessions (
                digest BLOB PRIMARY KEY,
                user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                expires INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS by_user ON sessions(user_id);
            CREATE INDEX IF NOT EXISTS by_expiry ON sessions(expires);
            CREATE TABLE IF NOT EXISTS verified_email (
                user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                address TEXT NOT NULL COLLATE NOCASE
            );
        """)


class Failure(Exception):
    def __init__(self, status, message):
        self.status, self.message = status, message


def throttle(key, maximum):
    now = time.monotonic()
    with THROTTLE_LOCK:
        if len(attempts) >= 8192:
            for k in list(attempts):
                if attempts[k][-1] <= now - 600:
                    del attempts[k]
            if key not in attempts and len(attempts) >= 8192:
                raise Failure(429, "请稍后重试")
        recent = attempts.setdefault(key, deque())
        while recent and recent[0] <= now - 600:
            recent.popleft()
        if len(recent) >= maximum:
            raise Failure(429, "操作过于频繁，请稍后重试")
        recent.append(now)


def send_mail(address, purpose, code):
    msg = EmailMessage()
    msg["From"] = os.environ["SMTP_FROM"]
    msg["To"] = address
    msg["Subject"] = f"智算云创 · {PURPOSES[purpose]}验证码"
    msg.set_content(f"你正在智算云创平台{PURPOSES[purpose]}。验证码为 {code}，5 分钟内有效。"
                    "请勿向他人透露验证码。如非本人操作，请忽略此邮件。")
    with smtplib.SMTP_SSL(os.environ["SMTP_HOST"], int(os.getenv("SMTP_PORT", "465")),
                          timeout=8, context=ssl.create_default_context()) as smtp:
        smtp.login(os.environ["SMTP_USER"], os.environ["SMTP_PASSWORD"])
        smtp.send_message(msg)


def verified(db, user):
    return bool(user and db.execute("SELECT 1 FROM verified_email WHERE user_id=? AND address=?",
                                    (user["id"], user["username"])).fetchone())


def remember_email(db, user):
    db.execute("INSERT OR REPLACE INTO verified_email VALUES (?,?)", (user["id"], user["username"]))


def queue_mail(key, entry, code):
    if not MAIL_SLOTS.acquire(blocking=False):
        raise Failure(503, "发送繁忙，请稍后重试")

    def deliver():
        try:
            send_mail(*key, code)
        except Exception as exc:
            with CODE_LOCK:
                if codes.get(key) is entry:
                    del codes[key]
            print("SMTP delivery failed:", type(exc).__name__, flush=True)
            if key[1] != "reset":
                raise Failure(503, "验证码发送失败，请稍后重试") from None
        finally:
            MAIL_SLOTS.release()

    if key[1] != "reset":
        return deliver()
    # Keep the reset response independent of the recipient's registration status.
    try:
        threading.Thread(target=deliver, daemon=True).start()
    except RuntimeError:
        MAIL_SLOTS.release()
        raise


def issue_code(db, data, sid):
    purpose = data.get("purpose")
    if not isinstance(purpose, str) or purpose not in PURPOSES:
        raise Failure(400, "请选择验证码用途")
    address = login_name(data, purpose)
    if not all(os.getenv(k) for k in ("SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD", "SMTP_FROM")):
        raise Failure(503, "邮件服务尚未配置")
    user = db.execute("SELECT * FROM users WHERE username=?", (address,)).fetchone()
    if purpose == "verify" and (not user or not db.execute(
            "SELECT 1 FROM sessions WHERE user_id=? AND digest=? AND expires>?",
            (user["id"], sid, time.time())).fetchone()):
        raise Failure(401, "请先登录当前账号")
    key = (address, purpose)
    throttle(("email", address), 6)
    throttle(("all-mail",), 100)
    code = f"{secrets.randbelow(1000000):06d}"
    # A single service process owns the short-lived challenges. Restart invalidates them.
    with CODE_LOCK:
        now = time.monotonic()
        for old in list(codes):
            if codes[old]["until"] <= now:
                del codes[old]
        if key in codes and codes[key]["until"] > now + 240:
            raise Failure(429, "请在 60 秒后重新获取验证码")
        entry = {"until": now + 300, "tries": 5, "credential": user["verifier"] if user else None,
                 "mac": hmac.digest(CODE_KEY, code.encode(), "sha256")}
        codes[key] = entry
    # The HTTP result and cooldown do not reveal whether an address can reset a password.
    if purpose == "reset" and not verified(db, user):
        return
    if purpose == "register" and user:
        raise Failure(409, "该邮箱已注册，请直接登录或找回密码")
    queue_mail(key, entry, code)


def consume_code(address, purpose, code, credential=None):
    key = (address, purpose)
    with CODE_LOCK:
        entry = codes.get(key)
        if entry and entry["until"] > time.monotonic() and entry["tries"]:
            entry["tries"] -= 1
            if (entry["credential"] == credential and isinstance(code, str)
                    and re.fullmatch(r"[0-9]{6}", code)
                    and hmac.compare_digest(entry["mac"], hmac.digest(CODE_KEY, code.encode(), "sha256"))):
                entry["tries"] = 0
                return
    raise Failure(400, "验证码错误或已失效，请重新获取")


def derive(password, salt):
    if not KDF_SLOTS.acquire(blocking=False):
        raise Failure(503, "系统繁忙，请稍后重试")
    try:
        return hashlib.scrypt(password.encode(), salt=salt, n=32768, r=8, p=3,
                              maxmem=64 * 1024 * 1024, dklen=32)
    finally:
        KDF_SLOTS.release()


def password_field(data, key):
    value = data.get(key)
    if not isinstance(value, str) or not 10 <= len(value) <= 128 or not value.strip():
        raise Failure(400, "密码应为 10 至 128 个字符")
    value.encode()
    return value


def digest(token):
    return hashlib.sha256(token.encode("ascii")).digest()


def session_digest(headers):
    jar = SimpleCookie()
    try:
        jar.load(headers.get("Cookie", ""))
    except CookieError:
        return None
    if COOKIE in jar and TOKEN.fullmatch(jar[COOKIE].value):
        return digest(jar[COOKIE].value)
    return None


def authenticate(db, action, data, sid):
    if action == "code":
        issue_code(db, data, sid)
        return None, None
    if action == "logout":
        db.execute("DELETE FROM sessions WHERE digest=?", (sid,))
        return None, ""

    if action in ("me", "password", "verify"):
        if action == "verify":
            db.execute("BEGIN IMMEDIATE")
        user = db.execute("""SELECT users.* FROM users JOIN sessions ON users.id=sessions.user_id
                             WHERE digest=? AND expires>?""", (sid, time.time())).fetchone()
        if action == "me":
            return user, None
        if not user:
            raise Failure(401, "登录已失效，请重新登录")
        if action == "verify":
            consume_code(user["username"].lower(), action, data.get("code"), user["verifier"])
            remember_email(db, user)
            return user, None
        old = password_field(data, "oldPassword")
        new = password_field(data, "newPassword")
        if not hmac.compare_digest(derive(old, user["salt"]), user["verifier"]):
            raise Failure(403, "当前密码不正确")
        if old == new:
            raise Failure(400, "新密码不能与当前密码相同")
        salt = secrets.token_bytes(16)
        verifier = derive(new, salt)
        # Recheck both session and credential after the expensive password hash.
        changed = db.execute("""UPDATE users SET salt=?,verifier=? WHERE id=? AND verifier=?
                              AND EXISTS (SELECT 1 FROM sessions WHERE digest=? AND user_id=? AND expires>?)""",
                             (salt, verifier, user["id"], user["verifier"], sid, user["id"], time.time()))
        if not changed.rowcount:
            raise Failure(401, "登录已失效，请重新登录")
        db.execute("DELETE FROM sessions WHERE user_id=?", (user["id"],))
    else:
        name = login_name(data, action)
        password = password_field(data, "password")
        if action == "reset":
            user = db.execute("SELECT * FROM users WHERE username=?", (name,)).fetchone()
            if not verified(db, user):
                raise Failure(400, "验证码错误或已失效，请重新获取")
            consume_code(name, action, data.get("code"), user["verifier"])
            salt = secrets.token_bytes(16)
            changed = db.execute("UPDATE users SET salt=?,verifier=? WHERE id=? AND verifier=?",
                                 (salt, derive(password, salt), user["id"], user["verifier"]))
            if not changed.rowcount:
                raise Failure(400, "密码已变更，请重新获取验证码")
            db.execute("DELETE FROM sessions WHERE user_id=?", (user["id"],))
            return None, None
        if action == "register":
            consume_code(name, action, data.get("code"))
            salt = secrets.token_bytes(16)
            created = datetime.now(timezone.utc).isoformat(timespec="seconds")
            added = db.execute("""INSERT INTO users(id,username,salt,verifier,channel,created_at)
                                  VALUES (?,?,?,?,'zjyccloud',?) ON CONFLICT(username) DO NOTHING""",
                               (secrets.token_hex(16), name, salt, derive(password, salt), created))
            if not added.rowcount:
                raise Failure(409, "该邮箱已注册，请直接登录")
            user = db.execute("SELECT * FROM users WHERE username=?", (name,)).fetchone()
            remember_email(db, user)
        elif action == "login":
            throttle(("login", name.lower()), 15)
            user = db.execute("SELECT * FROM users WHERE username=?", (name,)).fetchone()
            test = derive(password, user["salt"] if user else bytes(16))
            if not user or not hmac.compare_digest(test, user["verifier"]):
                raise Failure(401, "账号或密码错误")
            db.execute("BEGIN IMMEDIATE")
            if not db.execute("SELECT 1 FROM users WHERE id=? AND verifier=?",
                              (user["id"], user["verifier"])).fetchone():
                raise Failure(401, "密码已更新，请重新登录")
        else:
            raise Failure(404, "接口不存在")

    token = secrets.token_urlsafe(32)
    now = int(time.time())
    db.execute("DELETE FROM sessions WHERE expires<=?", (now,))
    db.execute("DELETE FROM sessions WHERE digest=?", (sid,))
    db.execute("""DELETE FROM sessions WHERE digest IN
               (SELECT digest FROM sessions WHERE user_id=? ORDER BY expires DESC,rowid DESC LIMIT -1 OFFSET 9)""",
               (user["id"],))
    db.execute("INSERT INTO sessions VALUES(?,?,?)", (digest(token), user["id"], now + LIFETIME))
    return user, token


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass  # nginx records requests; never log payloads or session tokens here.

    def reply(self, status, body, token=None):
        content = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "private, no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        if token is not None:
            self.send_header("Set-Cookie", f"{COOKIE}={token}; Path=/; Max-Age={LIFETIME if token else 0}; "
                              "HttpOnly; Secure; SameSite=Lax")
        self.end_headers()
        self.wfile.write(content)

    def read_json(self):
        if self.headers.get("Origin") != ORIGIN:
            raise Failure(403, "请求来源无效")
        if self.headers.get_content_type() != "application/json":
            raise Failure(415, "请使用 JSON")
        size = int(self.headers.get("Content-Length", "0"))
        if not 0 <= size <= 4096 or "Transfer-Encoding" in self.headers:
            raise Failure(413, "请求体过大")
        payload = json.loads(self.rfile.read(size).decode()) if size else {}
        if not isinstance(payload, dict):
            raise Failure(400, "请求格式错误")
        return payload

    def dispatch(self):
        action = self.path.partition("?")[0].removeprefix(PREFIX)
        if not self.path.startswith(PREFIX) or action not in (
                "me", "health", "register", "login", "password", "logout", "code", "verify", "reset"):
            raise Failure(404, "接口不存在")
        if (self.command == "GET") != (action in ("me", "health")):
            raise Failure(405, "请求方式错误")
        data = {}
        if self.command == "POST":
            data = self.read_json()
            ip = self.headers.get("X-Real-IP", self.client_address[0])
            throttle((action + "-ip", ip), 10 if action in ("register", "code", "reset") else 40)
        with closing(sqlite3.connect(DATABASE, timeout=5)) as db, db:
            db.row_factory = sqlite3.Row
            if action == "health":
                db.execute("SELECT id FROM users LIMIT 1")
                return {"ok": True}, None
            user, token = authenticate(db, action, data, session_digest(self.headers))
            email_verified = verified(db, user)
        return {"user": None if not user else {
            "id": user["id"], "username": user["username"], "channel": user["channel"],
            "createdAt": user["created_at"], "emailVerified": email_verified}}, token

    def do_GET(self):
        try:
            response, token = self.dispatch()
        except Failure as exc:
            self.reply(exc.status, {"error": exc.message})
        except (ValueError, RecursionError):
            self.reply(400, {"error": "请求格式错误"})
        except Exception as exc:
            print("Account service failure:", type(exc).__name__, flush=True)
            self.reply(503, {"error": "服务暂时不可用"})
        else:
            self.reply(200, response, token)

    do_POST = do_GET


if __name__ == "__main__":
    os.umask(0o077)
    initialize()
    ThreadingHTTPServer(("127.0.0.1", 18741), Handler).serve_forever()
