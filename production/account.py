"""Same-origin account API behind the local website's trusted nginx proxy."""
import hashlib
from urllib.parse import urlencode
from urllib.request import urlopen
import sms_provider
import login_alerts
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
from admin_backend import admin_request

ADMIN_EMAIL_HASH = "e994ded6114d2528d4494afbe87c2736680356f1bdd978625c19db5cdb6543ff"
OPERATOR_EMAIL_HASH = "261af9021ff0b1778d978c6564b6cffb9c9d9f638409023dc8304931ed7123fa"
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
PURPOSES = {"admin-access": "验证管理后台访问权限", "register": "注册账号", "reset": "重置密码", "verify": "验证已有账号邮箱", "login": "登录账号"}
LOGIN_EVENTS = ("register", "login", "sms-login", "email-login", "wechat-login", "sms-bind")
WORKSPACE_READS = {"settings", "login-history"}
WORKSPACE_ACTIONS = WORKSPACE_READS | {"save-settings", "admin", "admin-action"}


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
        tables = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        upgrades = (("rental_profiles", ".before-workspace"), ("user_settings", ".before-settings"),
                    ("admin_roles", ".before-admin"), ("partner_members", ".before-partner"))
        suffix = next((suffix for table, suffix in upgrades if table not in tables), None)
        if "users" in tables and suffix:
            with closing(sqlite3.connect(DATABASE + suffix)) as backup:
                db.backup(backup)
                if backup.execute("PRAGMA integrity_check").fetchone() != ("ok",):
                    raise RuntimeError("Database backup check failed")
        db.executescript("""
            BEGIN IMMEDIATE;
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                username TEXT NOT NULL UNIQUE COLLATE NOCASE,
                salt BLOB NOT NULL, verifier BLOB NOT NULL,
                channel TEXT NOT NULL, created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS login_identities (
                provider TEXT NOT NULL, subject TEXT NOT NULL,
                user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                PRIMARY KEY(provider, subject), UNIQUE(user_id, provider)
            );
            CREATE TABLE IF NOT EXISTS phone_passwords (
                user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE
            );
            CREATE TABLE IF NOT EXISTS partner_members (
                user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                invite_code TEXT NOT NULL UNIQUE,
                channel_code TEXT NOT NULL UNIQUE,
                inviter_id TEXT REFERENCES users(id) ON DELETE SET NULL,
                clicks INTEGER NOT NULL DEFAULT 0, last_click TEXT,
                CHECK (inviter_id IS NULL OR inviter_id <> user_id)
            );
            CREATE INDEX IF NOT EXISTS partner_inviter ON partner_members(inviter_id);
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
            CREATE TABLE IF NOT EXISTS rental_profiles (
                user_id TEXT PRIMARY KEY REFERENCES users(id),
                nickname TEXT NOT NULL DEFAULT '',
                upstream_user_id TEXT UNIQUE,
                pending TEXT NOT NULL DEFAULT '[]',
                imported INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS user_settings (
                user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                company TEXT NOT NULL, role TEXT NOT NULL, mock_email TEXT NOT NULL,
                usage INTEGER NOT NULL, recharge INTEGER NOT NULL, warning INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS admin_roles (
                user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE
            );
            CREATE TABLE IF NOT EXISTS banned_users (
                user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE
            );
            CREATE TABLE IF NOT EXISTS login_events (
                id INTEGER PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
                action TEXT NOT NULL, ip TEXT NOT NULL, agent TEXT NOT NULL, created_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS login_user_time ON login_events(user_id,id);
            CREATE TABLE IF NOT EXISTS admin_audit (
                id INTEGER PRIMARY KEY, actor_id TEXT NOT NULL REFERENCES users(id),
                target_id TEXT NOT NULL REFERENCES users(id), action TEXT NOT NULL,
                reason TEXT NOT NULL, ip TEXT NOT NULL, created_at TEXT NOT NULL
            );
            COMMIT;
        """)

        with db:
            db.execute("BEGIN IMMEDIATE")
            owner = next((uid for uid, address in db.execute("""
                    SELECT u.id,u.username FROM users u JOIN verified_email v
                    ON u.id=v.user_id AND u.username=v.address""") if owner_address(address)), None)
            for uid, address in db.execute("""SELECT r.user_id, v.address FROM admin_roles r
                    LEFT JOIN users u ON u.id=r.user_id
                    LEFT JOIN verified_email v ON v.user_id=u.id AND v.address=u.username""").fetchall():
                if not address or not admin_kind(address):
                    db.execute("DELETE FROM admin_roles WHERE user_id=?", (uid,))
            if owner:
                grant_admin(db, owner)
            if __name__ == "__main__":
                print("Administrator binding:", "verified" if owner else "pending verification", flush=True)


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


def owner_address(address):
    return hashlib.sha256(address.lower().encode()).hexdigest() == ADMIN_EMAIL_HASH


def admin_kind(address):
    if owner_address(address):
        return "owner"
    if hashlib.sha256(address.lower().encode()).hexdigest() == OPERATOR_EMAIL_HASH:
        return "operator"
    return None


def grant_admin(db, uid, sid=None):
    # Never extend new privileges to pre-existing browser sessions.
    if db.execute("INSERT OR IGNORE INTO admin_roles VALUES (?)", (uid,)).rowcount:
        db.execute("DELETE FROM sessions WHERE user_id=? AND digest IS NOT ?", (uid, sid))


def is_admin(db, user):
    return bool(user and admin_kind(user["username"]) and verified(db, user)
                and db.execute("SELECT 1 FROM admin_roles WHERE user_id=?", (user["id"],)).fetchone())


def remember_email(db, user, sid=None):
    db.execute("INSERT OR REPLACE INTO verified_email VALUES (?,?)", (user["id"], user["username"]))
    if admin_kind(user["username"]):
        grant_admin(db, user["id"], sid)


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


# Elevation is bound to one live session, expires on restart and cannot outlive logout.
admin_access = {}
password_setup = {}


def elevated(sid, context, user):
    with CODE_LOCK:
        entry = admin_access.get(sid)
        if not entry or entry[0] <= time.monotonic():
            admin_access.pop(sid, None)
            return False
        if entry[1] == context:
            return True
        del admin_access[sid]
    login_alerts.enqueue((user["username"], "changed"))
    return False


def verify_admin(db, sid, data, context):
    user = binding_user(db, sid)
    if not is_admin(db, user):
        raise Failure(403, "仅管理员可访问")
    try:
        consume_code(user["username"], "admin-access", data.get("code"), (sid, context))
    except Failure:
        login_alerts.failed(db, user)
        raise
    with CODE_LOCK:
        now = time.monotonic()
        for key in list(admin_access):
            if admin_access[key][0] <= now:
                del admin_access[key]
        admin_access[sid] = (now + 1800, context)
    return user


def issue_code(db, data, sid, context):
    purpose = data.get("purpose")
    if not isinstance(purpose, str) or purpose not in PURPOSES:
        raise Failure(400, "请选择验证码用途")
    if purpose == "admin-access":
        current = binding_user(db, sid)
        if not is_admin(db, current):
            raise Failure(403, "仅管理员可访问")
        address = current["username"]
        throttle(("admin-password", address), 8)
        if not hmac.compare_digest(derive(password_field(data, "password"), current["salt"]), current["verifier"]):
            login_alerts.failed(db, current)
            raise Failure(401, "管理员密码错误")
    else:
        address = login_name(data, "email-login" if purpose == "login" else purpose)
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
    credential = (sid, context) if purpose == "admin-access" else (user["verifier"] if user else None)
    entry, code = challenge(key, credential)
    if purpose in ("reset", "login") and not verified(db, user):
        return
    if purpose == "register" and user:
        raise Failure(409, "该邮箱已注册，请直接登录或找回密码")
    queue_mail(key, entry, code)


def challenge(key, credential):
    code = f"{secrets.randbelow(1000000):06d}"
    # A single service process owns the short-lived challenges. Restart invalidates them.
    with CODE_LOCK:
        now = time.monotonic()
        for old in list(codes):
            if codes[old]["until"] <= now:
                del codes[old]
        if key in codes and codes[key]["until"] > now + 240:
            raise Failure(429, "请在 60 秒后重新获取验证码")
        entry = {"until": now + 300, "tries": 5, "credential": credential,
                 "mac": hmac.digest(CODE_KEY, code.encode(), "sha256")}
        codes[key] = entry
    return entry, code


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


WX_COOKIE = "__Host-zjyc_wx"
wx_states = {}


def login_method(user):
    if user["username"].startswith("微信用户·"):
        return "wechat"
    return "sms" if "****" in user["username"] else "email"


def binding_user(db, sid):
    user, _ = authenticate(db, "me", {}, sid)
    if not user:
        raise Failure(401, "请先登录原账号")
    return user


def mobile(data):
    value = data.get("phone")
    if not isinstance(value, str) or not re.fullmatch(r"1[3-9][0-9]{9}", value):
        raise Failure(400, "请输入有效的中国大陆手机号")
    return value


def phone_user(db, phone):
    return db.execute("""SELECT users.* FROM users JOIN login_identities ON users.id=user_id
                         WHERE provider='sms' AND subject=?""", (phone,)).fetchone()


def needs_password(db, user):
    # Legacy SMS-only accounts have random placeholder verifiers. Never infer this from a hash.
    return bool(user and login_method(user) == "sms" and not db.execute(
        "SELECT 1 FROM phone_passwords WHERE user_id=?", (user["id"],)).fetchone())


def issue_sms(db, data, sid):
    if not sms_provider.ready():
        raise Failure(503, "短信登录尚未开通")
    phone = mobile(data)
    purpose = "bind" if data.get("bind") is True else data.get("purpose", "login")
    if purpose == "bind":
        binding_user(db, sid)
    elif purpose not in ("login", "reset", "register"):
        raise Failure(400, "请选择验证码用途")
    throttle(("sms", phone), 5)
    throttle(("sms-total",), 80)
    user = phone_user(db, phone)
    key = (phone, "sms-" + purpose)
    entry, code = challenge(key, sid if purpose == "bind" else (user["verifier"] if user else None))
    if purpose in ("login", "reset") and not user:
        return
    if purpose == "register" and user:
        raise Failure(409, "该手机号已注册，请直接登录或找回密码")
    try:
        sms_provider.send(phone, code)
    except Exception:
        with CODE_LOCK:
            if codes.get(key) is entry:
                del codes[key]
        raise Failure(503, "短信发送失败，请稍后再试") from None


def wechat_ready():
    return bool(os.getenv("WECHAT_APP_ID") and os.getenv("WECHAT_APP_SECRET"))


def start_wechat(db, data, sid):
    if not wechat_ready():
        raise Failure(503, "微信登录尚未开通")
    binding = data.get("bind") is True
    if binding:
        binding_user(db, sid)
    state = "zjyc" + secrets.token_hex(24)
    cookie = secrets.token_urlsafe(32)
    with CODE_LOCK:
        now = time.monotonic()
        for key in list(wx_states):
            if wx_states[key][0] <= now:
                del wx_states[key]
        if len(wx_states) >= 4096:
            raise Failure(429, "请稍后重试")
        wx_states[state] = (now + 300, digest(cookie), sid if binding else None)
    query = urlencode(dict(appid=os.environ["WECHAT_APP_ID"], redirect_uri=ORIGIN + "/",
                           response_type="code", scope="snsapi_login", state=state))
    return {"url": "https://open.weixin.qq.com/connect/qrconnect?" + query + "#wechat_redirect"}, cookie


def check_state(data, headers, sid):
    jar = SimpleCookie()
    try:
        jar.load(headers.get("Cookie", ""))
    except CookieError:
        raise Failure(400, "微信登录已失效，请重新扫码") from None
    cookie = jar[WX_COOKIE].value if WX_COOKIE in jar else ""
    state = data.get("state")
    with CODE_LOCK:
        record = wx_states.get(state) if isinstance(state, str) else None
        if (not record or record[0] <= time.monotonic() or not TOKEN.fullmatch(cookie)
                or not hmac.compare_digest(record[1], digest(cookie))
                or (record[2] and record[2] != sid)):
            raise Failure(400, "微信登录已失效，请重新扫码")
        del wx_states[state]
    data["bind"] = bool(record[2])


def wechat_subject(code):
    if not isinstance(code, str) or not re.fullmatch(r"[a-zA-Z0-9_-]{1,256}", code):
        raise Failure(400, "请重新扫码授权")
    appid = os.environ["WECHAT_APP_ID"]
    query = urlencode(dict(appid=appid, secret=os.environ["WECHAT_APP_SECRET"],
                           code=code, grant_type="authorization_code"))
    try:
        with urlopen("https://api.weixin.qq.com/sns/oauth2/access_token?" + query, timeout=6) as response:
            result = json.loads(response.read(16384))
    except Exception:
        raise Failure(503, "微信服务暂时不可用") from None
    if not isinstance(result, dict) or result.get("errcode") or not result.get("openid") or not result.get("access_token"):
        raise Failure(400, "微信授权失败，请重新扫码")
    return appid + ":" + result["openid"]


def external_login(db, action, data, sid):
    if action == "wechat-login":
        if not wechat_ready():
            raise Failure(503, "微信登录尚未开通")
        provider, subject = "wechat", wechat_subject(data.get("code"))
        binding = data["bind"]
        label = "微信用户"
    else:
        if not sms_provider.ready():
            raise Failure(503, "短信登录尚未开通")
        provider, subject = "sms", mobile(data)
        binding = action == "sms-bind"
        if binding:
            binding_user(db, sid)
    db.execute("BEGIN IMMEDIATE")
    existing = db.execute("""SELECT users.* FROM users JOIN login_identities ON users.id=user_id
                             WHERE provider=? AND subject=?""", (provider, subject)).fetchone()
    if provider == "sms":
        if not binding and not existing:
            raise Failure(400, "验证码错误或已失效，未注册请先注册")
        consume_code(subject, action, data.get("code"), sid if binding else existing["verifier"])
    if binding:
        user = binding_user(db, sid)
        if existing or db.execute("SELECT 1 FROM login_identities WHERE user_id=? AND provider=?",
                                  (user["id"], provider)).fetchone():
            raise Failure(409, "该登录方式已绑定，请使用原账号登录")
        uid = user["id"]
    elif existing:
        return existing
    else:
        uid = secrets.token_hex(16)
        db.execute("INSERT INTO users(id,username,salt,verifier,channel,created_at) VALUES(?,?,?,?,'zjyccloud',?)",
                   (uid, label + "·" + uid[:10], secrets.token_bytes(16), secrets.token_bytes(32),
                    datetime.now(timezone.utc).isoformat(timespec="seconds")))
    db.execute("INSERT INTO login_identities VALUES(?,?,?)", (provider, subject, uid))
    return db.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()


def ensure_partner(db, uid, inviter=None):
    db.execute("""INSERT INTO partner_members(user_id,invite_code,channel_code,inviter_id)
                  VALUES(?,?,?,?) ON CONFLICT(user_id) DO NOTHING""",
               (uid, "ZJ"+secrets.token_hex(6).upper(), "BX"+secrets.token_hex(8).upper(), inviter))


def partner_action(db, action, data, sid):
    db.execute("BEGIN IMMEDIATE")
    user, _ = authenticate(db, "me", {}, sid)
    if not user:
        raise Failure(401, "请先登录智算云创")
    uid = user["id"]
    if action == "partner-click":
        changed = db.execute("""UPDATE partner_members SET clicks=clicks+1,last_click=?
                                WHERE user_id=? AND channel_code=?""",
                             (datetime.now(timezone.utc).isoformat(timespec="seconds"),
                              uid, str(data.get("channelCode", ""))))
        if not changed.rowcount:
            raise Failure(409, "账号已变更，请刷新页面")
        return user, {}
    row = db.execute("SELECT * FROM partner_members WHERE user_id=?", (uid,)).fetchone()
    if not row:
        ensure_partner(db, uid)
        row = db.execute("SELECT * FROM partner_members WHERE user_id=?", (uid,)).fetchone()
    count = db.execute("SELECT count(*) FROM partner_members WHERE inviter_id=?", (uid,)).fetchone()[0]
    return user, {"partner": {"inviteCode": row["invite_code"], "channelCode": row["channel_code"],
                             "invited": count, "referred": bool(row["inviter_id"])}}


def authenticate(db, action, data, sid, context=None):
    if action == "code":
        issue_code(db, data, sid, context)
        return None, None
    if action == "logout":
        db.execute("DELETE FROM sessions WHERE digest=?", (sid,))
        with CODE_LOCK:
            admin_access.pop(sid, None)
            password_setup.pop(sid, None)
        return None, ""

    if action in ("sms-login", "sms-bind", "wechat-login"):
        user = external_login(db, action, data, sid)
    elif action == "email-login":
        address = login_name(data, action)
        db.execute("BEGIN IMMEDIATE")
        user = db.execute("SELECT * FROM users WHERE username=?", (address,)).fetchone()
        if not verified(db, user):
            raise Failure(400, "验证码错误或已失效，未注册请先注册")
        consume_code(address, "login", data.get("code"), user["verifier"])
    elif action in ("me", "password", "set-password", "verify"):
        if action == "verify":
            db.execute("BEGIN IMMEDIATE")
        user = db.execute("""SELECT users.* FROM users JOIN sessions ON users.id=sessions.user_id
                             WHERE digest=? AND expires>? AND NOT EXISTS
                             (SELECT 1 FROM banned_users WHERE user_id=users.id)""", (sid, time.time())).fetchone()
        if action == "me":
            return user, None
        if not user:
            raise Failure(401, "登录已失效，请重新登录")
        if action == "verify":
            consume_code(user["username"].lower(), action, data.get("code"), user["verifier"])
            remember_email(db, user, sid)
            return user, None
        if action == "set-password":
            with CODE_LOCK:
                recent = password_setup.get(sid, 0) > time.monotonic()
            if not recent or not needs_password(db, user):
                raise Failure(403, "请重新使用短信验证码登录后设置密码")
            new = password_field(data, "password")
        else:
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
        if action == "set-password":
            db.execute("INSERT INTO phone_passwords VALUES (?)", (user["id"],))
            with CODE_LOCK:
                password_setup.pop(sid, None)
        db.execute("DELETE FROM sessions WHERE user_id=?", (user["id"],))
    else:
        if "phone" in data and ("email" in data or "username" in data):
            raise Failure(400, "请只选择一种登录方式")
        phone = mobile(data) if "phone" in data else None
        name = phone or login_name(data, action)
        if action == "login" and re.fullmatch(r"1[3-9][0-9]{9}", name):
            phone = name
        password = password_field(data, "password")
        if action == "reset":
            user = phone_user(db, phone) if phone else db.execute(
                "SELECT * FROM users WHERE username=?", (name,)).fetchone()
            if not user or (not phone and not verified(db, user)):
                raise Failure(400, "验证码错误或已失效，请重新获取")
            consume_code(name, "sms-reset" if phone else action, data.get("code"), user["verifier"])
            salt = secrets.token_bytes(16)
            changed = db.execute("UPDATE users SET salt=?,verifier=? WHERE id=? AND verifier=?",
                                 (salt, derive(password, salt), user["id"], user["verifier"]))
            if not changed.rowcount:
                raise Failure(400, "密码已变更，请重新获取验证码")
            if needs_password(db, user):
                db.execute("INSERT INTO phone_passwords VALUES (?)", (user["id"],))
            db.execute("DELETE FROM sessions WHERE user_id=?", (user["id"],))
            return None, None
        if action == "register":
            referral = data.get("inviteCode", "")
            inviter = None
            if referral:
                if not isinstance(referral, str) or len(referral) > 32:
                    raise Failure(400, "邀请码格式错误")
                owner = db.execute("""SELECT user_id FROM partner_members
                                      WHERE invite_code=? AND user_id NOT IN (SELECT user_id FROM banned_users)""",
                                   (referral.strip().upper(),)).fetchone()
                if not owner:
                    raise Failure(400, "邀请码无效，请核对或清空后注册")
                inviter = owner[0]
            consume_code(name, "sms-register" if phone else action, data.get("code"))
            salt = secrets.token_bytes(16)
            uid = secrets.token_hex(16)
            if phone:
                name = phone[:3] + "****" + phone[-4:] + "·" + uid[:10]
            created = datetime.now(timezone.utc).isoformat(timespec="seconds")
            added = db.execute("""INSERT INTO users(id,username,salt,verifier,channel,created_at)
                                  VALUES (?,?,?,?,'zjyccloud',?) ON CONFLICT(username) DO NOTHING""",
                               (uid, name, salt, derive(password, salt), created))
            if not added.rowcount:
                raise Failure(409, "该邮箱已注册，请直接登录")
            user = db.execute("SELECT * FROM users WHERE username=?", (name,)).fetchone()
            if phone:
                if phone_user(db, phone):
                    raise Failure(409, "该手机号已绑定，请直接登录")
                db.execute("INSERT INTO login_identities VALUES ('sms',?,?)", (phone, uid))
                db.execute("INSERT INTO phone_passwords VALUES (?)", (uid,))
            else:
                remember_email(db, user)
            ensure_partner(db, user["id"], inviter)
        elif action == "login":
            throttle(("login", name.lower()), 15)
            user = phone_user(db, phone) if phone else None
            if not user:
                user = db.execute("SELECT * FROM users WHERE username=?", (name,)).fetchone()
            test = derive(password, user["salt"] if user else bytes(16))
            if not user or not hmac.compare_digest(test, user["verifier"]):
                login_alerts.failed(db, user)
                raise Failure(401, "账号或密码错误")
            db.execute("BEGIN IMMEDIATE")
            if not db.execute("SELECT 1 FROM users WHERE id=? AND verifier=?",
                              (user["id"], user["verifier"])).fetchone():
                raise Failure(401, "密码已更新，请重新登录")
        else:
            raise Failure(404, "接口不存在")

    if db.execute("SELECT 1 FROM banned_users WHERE user_id=?", (user["id"],)).fetchone():
        raise Failure(403, "账号已停用，请联系管理员")
    token = secrets.token_urlsafe(32)
    now = int(time.time())
    db.execute("DELETE FROM sessions WHERE expires<=?", (now,))
    db.execute("DELETE FROM sessions WHERE digest=?", (sid,))
    db.execute("""DELETE FROM sessions WHERE digest IN
               (SELECT digest FROM sessions WHERE user_id=? ORDER BY expires DESC,rowid DESC LIMIT -1 OFFSET 9)""",
               (user["id"],))
    db.execute("INSERT INTO sessions VALUES(?,?,?)", (digest(token), user["id"], now + LIFETIME))
    if action == "sms-login" and needs_password(db, user):
        with CODE_LOCK:
            current = time.monotonic()
            for key in list(password_setup):
                if password_setup[key] <= current:
                    del password_setup[key]
            password_setup[digest(token)] = current + 300
    return user, token


def checked_name(value, limit):
    if not isinstance(value, str) or not 1 <= len(value.strip()) <= limit:
        raise Failure(400, f"名称长度须为 1 至 {limit} 个字符")
    name = value.strip()
    name.encode()
    if any(ord(c) < 32 for c in name):
        raise Failure(400, "名称含有无效字符")
    return name


def settings(db, uid):
    row = db.execute("""SELECT company,role,mock_email AS email,usage,recharge,warning
                        FROM user_settings WHERE user_id=?""", (uid,)).fetchone()
    if not row:
        return dict(company="", role="", email="", usage=True, recharge=True, warning=True)
    return dict(row, usage=bool(row["usage"]), recharge=bool(row["recharge"]), warning=bool(row["warning"]))


def save_settings(db, uid, data):
    current = settings(db, uid)
    if "nickname" not in data and not current.keys() & data.keys():
        raise Failure(400, "请提供要更新的设置")
    if "nickname" in data:
        db.execute("""INSERT INTO rental_profiles(user_id,nickname) VALUES (?,?)
                      ON CONFLICT(user_id) DO UPDATE SET nickname=excluded.nickname""",
                   (uid, checked_name(data["nickname"], 24)))
    data = {**current, **data}
    if any(not isinstance(data.get(k), str) for k in ("company", "role", "email")):
        raise Failure(400, "资料格式错误，选填项可留空")
    if any(type(data.get(k)) is not bool for k in ("usage", "recharge", "warning")):
        raise Failure(400, "请选择有效的通知设置")
    company = checked_name(data["company"], 40) if data["company"].strip() else ""
    role = checked_name(data["role"], 24) if data["role"].strip() else ""
    # Simulated binding never changes the login, verified address or mail recipient.
    email = login_name(data, "settings") if data["email"].strip() else ""
    db.execute("""INSERT INTO user_settings(user_id,company,role,mock_email,usage,recharge,warning)
                  VALUES (?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET
                  company=excluded.company,role=excluded.role,mock_email=excluded.mock_email,
                  usage=excluded.usage,recharge=excluded.recharge,warning=excluded.warning""",
               (uid, company, role, email, data["usage"], data["recharge"], data["warning"]))


def workspace(db, action, data, sid, ip, context):
    db.execute("BEGIN" if action in WORKSPACE_READS or action == "admin" else "BEGIN IMMEDIATE")
    user, _ = authenticate(db, "me", {}, sid)
    if not user:
        raise Failure(401, "登录已失效，请重新登录")
    uid = user["id"]
    if action not in WORKSPACE_READS and data.get("userId") != uid:
        raise Failure(403, "账号已切换，请刷新页面")
    if action in ("admin", "admin-action"):
        if not is_admin(db, user):
            raise Failure(403, "仅管理员可访问")
        if not elevated(sid, context, user):
            raise Failure(403, "请重新进入管理后台完成双重验证")
        return user, admin_request(db, user, action, data, ip, Failure, admin_kind)
    if action == "login-history":
        events = db.execute("""SELECT action,ip,agent,created_at FROM login_events
                               WHERE user_id=? ORDER BY id DESC LIMIT 30""", (uid,))
        return user, {"events": [dict(row) for row in events]}
    if action in ("settings", "save-settings"):
        if action == "save-settings":
            save_settings(db, uid, data)
        result = {"settings": settings(db, uid)}
        profile = db.execute("SELECT nickname FROM rental_profiles WHERE user_id=?", (uid,)).fetchone()
        result["profile"] = {"nickname": profile[0] if profile else ""}
        return user, result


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
        if getattr(self, "wx_cookie", None):
            self.send_header("Set-Cookie", f"{WX_COOKIE}={self.wx_cookie}; Path=/; Max-Age=300; HttpOnly; Secure; SameSite=Lax")
            self.wx_cookie = None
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
        alert = None
        action = self.path.partition("?")[0].removeprefix(PREFIX)
        if not self.path.startswith(PREFIX) or action not in WORKSPACE_ACTIONS.union({
                "admin-verify", "providers", "sms-code", "sms-login", "sms-bind", "wechat-start", "wechat-login",
                "set-password", "email-login",
                "me", "health", "register", "login", "password", "logout", "code", "verify", "reset",
                "partner", "partner-click"}):
            raise Failure(404, "接口不存在")
        if (self.command == "GET") != (action in WORKSPACE_READS or action in ("me", "health", "providers")):
            raise Failure(405, "请求方式错误")
        data = {}
        # nginx overwrites this header and the service only listens on loopback.
        ip = self.headers.get("X-Real-IP", self.client_address[0])[:64]
        context = (ip, self.headers.get("User-Agent", "")[:256])
        if self.command == "POST":
            data = self.read_json()
            limit = 600 if action == "admin" else 10 if action in ("register", "code", "reset", "sms-code") else 40
            throttle((action + "-ip", ip), limit)
        with closing(sqlite3.connect(DATABASE, timeout=5)) as db, db:
            db.row_factory = sqlite3.Row
            if action == "health":
                db.execute("SELECT id FROM users LIMIT 1")
                return {"ok": True}, None
            extra = {}
            token = None
            sid = session_digest(self.headers)
            if action == "providers":
                current, _ = authenticate(db, "me", {}, sid)
                bound = {r[0] for r in db.execute("SELECT provider FROM login_identities WHERE user_id=?",
                                                 (current["id"],))} if current else set()
                return {"sms": sms_provider.ready(), "wechat": wechat_ready(),
                        "bound": {k: k in bound for k in ("sms", "wechat")}}, None
            if action == "sms-code":
                issue_sms(db, data, sid)
                return {"ok": True}, None
            if action == "wechat-start":
                result, self.wx_cookie = start_wechat(db, data, sid)
                return result, None
            if action == "wechat-login":
                check_state(data, self.headers, sid)
            if action == "admin-verify":
                user = verify_admin(db, sid, data, context)
                alert = (user["username"], "elevated")
            elif action in ("partner", "partner-click"):
                user, extra = partner_action(db, action, data, sid)
            elif action in WORKSPACE_ACTIONS:
                user, extra = workspace(db, action, data, sid, ip, context)
            else:
                user, token = authenticate(db, action, data, sid, context)
                if action in LOGIN_EVENTS:
                    db.execute("""INSERT INTO login_events(user_id,action,ip,agent,created_at)
                                  VALUES(?,?,?,?,?)""", (user["id"], action, ip, self.headers.get("User-Agent", "")[:256],
                                                         datetime.now(timezone.utc).isoformat(timespec="seconds")))
            email_verified = verified(db, user)
            admin = is_admin(db, user)
            setup = needs_password(db, user)
            if action in LOGIN_EVENTS:
                alert = login_alerts.success(db, user, admin)
        if alert:
            login_alerts.enqueue(alert)
        return {**extra, "user": None if not user else {
            "id": user["id"], "username": user["username"], "channel": user["channel"],
            "needsPassword": setup,
            "loginMethod": login_method(user), "createdAt": user["created_at"], "emailVerified": email_verified, "isAdmin": admin, **({"adminRole": admin_kind(user["username"]), "adminVerified": not token and elevated(sid, context, user)} if admin else {})}}, token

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
