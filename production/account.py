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
from pathlib import Path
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
WORKSPACE_ACTIONS = {"workspace", "profile", "create", "power", "restart", "release", "import",
                     "save-image", "delete-image", "expand", "billing", "recharge",
                     "dashboard", "messages", "read-message", "badge", "settings", "save-settings",
                     "keys", "issue-key", "revoke-key", "login-history", "admin", "admin-action"}
WORKSPACE_READS = {"workspace", "billing", "dashboard", "messages", "badge", "settings", "keys", "login-history"}
# Stable indices match the original browser simulation's GPU and image catalogues.
HOURLY_CENTS = (218, 198, 480, 860, 1080, 1800)
CAPACITY = (6, 4, 8, 4, 5, 2)
IMAGE_IDS = range(8)  # Append only. Stored instances use the index in account.js.
INSTANCE_LIMIT = 100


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
        upgrades = (("rental_profiles", ".before-workspace"), ("instance_boots", ".before-boots"),
                    ("personal_images", ".before-images"), ("billing_orders", ".before-billing"),
                    ("message_reads", ".before-messages"), ("user_settings", ".before-settings"),
                    ("agent_keys", ".before-agent"), ("mcp_instances", ".before-mcp"),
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
            CREATE TABLE IF NOT EXISTS simulated_instances (
                id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
                request_id TEXT NOT NULL, channel TEXT NOT NULL, upstream_instance_id TEXT UNIQUE,
                name TEXT NOT NULL, node INTEGER NOT NULL, image INTEGER NOT NULL,
                disk INTEGER NOT NULL, gpu_count INTEGER NOT NULL,
                running INTEGER NOT NULL, created_at TEXT NOT NULL, released_at TEXT,
                UNIQUE(user_id, request_id)
            );
            CREATE INDEX IF NOT EXISTS active_gpus ON simulated_instances(node, gpu_count)
                WHERE running=1 AND released_at IS NULL;
            CREATE TABLE IF NOT EXISTS instance_boots (
                instance_id TEXT PRIMARY KEY REFERENCES simulated_instances(id),
                started_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS personal_images (
                id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
                source_id TEXT NOT NULL REFERENCES simulated_instances(id),
                name TEXT NOT NULL COLLATE NOCASE, description TEXT NOT NULL,
                created_at TEXT NOT NULL, deleted_at TEXT
            );
            CREATE UNIQUE INDEX IF NOT EXISTS personal_image_names
                ON personal_images(user_id,name) WHERE deleted_at IS NULL;
            CREATE TABLE IF NOT EXISTS instance_images (
                instance_id TEXT PRIMARY KEY REFERENCES simulated_instances(id),
                image_id TEXT NOT NULL REFERENCES personal_images(id)
            );
            CREATE TABLE IF NOT EXISTS expanded_disks (
                instance_id TEXT PRIMARY KEY REFERENCES simulated_instances(id),
                disk INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS billing_orders (
                id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
                instance_id TEXT REFERENCES simulated_instances(id),
                hourly INTEGER NOT NULL, credit INTEGER NOT NULL,
                created_at TEXT NOT NULL, ended_at TEXT, request_id TEXT,
                UNIQUE(user_id,request_id)
            );
            CREATE UNIQUE INDEX IF NOT EXISTS open_usage ON billing_orders(instance_id)
                WHERE ended_at IS NULL;
            CREATE TABLE IF NOT EXISTS message_reads (
                user_id TEXT NOT NULL REFERENCES users(id), message_id TEXT NOT NULL,
                PRIMARY KEY(user_id, message_id)
            );
            CREATE TABLE IF NOT EXISTS user_settings (
                user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                company TEXT NOT NULL, role TEXT NOT NULL, mock_email TEXT NOT NULL,
                usage INTEGER NOT NULL, recharge INTEGER NOT NULL, warning INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS agent_keys (
                id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
                digest BLOB NOT NULL UNIQUE, prefix TEXT NOT NULL, name TEXT NOT NULL,
                scope TEXT NOT NULL, hourly_limit INTEGER NOT NULL, created_at TEXT NOT NULL,
                revoked INTEGER NOT NULL DEFAULT 0
            );
            CREATE INDEX IF NOT EXISTS agent_keys_owner ON agent_keys(user_id,revoked);
            CREATE TABLE IF NOT EXISTS agent_deployments (
                instance_id TEXT PRIMARY KEY REFERENCES simulated_instances(id),
                key_id TEXT REFERENCES agent_keys(id), parameters TEXT NOT NULL,
                environment TEXT NOT NULL, hourly INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS mcp_instances (
                instance_id TEXT PRIMARY KEY REFERENCES agent_deployments(instance_id),
                ready INTEGER NOT NULL DEFAULT 0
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

        # Start existing rentals at rollout, never backdate charges to the original boot.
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
            now = datetime.now(timezone.utc).isoformat()
            for iid, uid, node, count in db.execute("""
                    SELECT id,user_id,node,gpu_count FROM simulated_instances i
                    WHERE running=1 AND released_at IS NULL AND NOT EXISTS
                    (SELECT 1 FROM billing_orders WHERE instance_id=i.id AND ended_at IS NULL)"""):
                start_usage(db, uid, iid, node, count, now)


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


def available_cards(db):
    available = list(CAPACITY)
    for node, used in db.execute("""SELECT node,SUM(gpu_count) FROM simulated_instances
                                   WHERE running=1 AND released_at IS NULL GROUP BY node"""):
        available[node] -= used
    return available


def checked_name(value, limit):
    if not isinstance(value, str) or not 1 <= len(value.strip()) <= limit:
        raise Failure(400, f"名称长度须为 1 至 {limit} 个字符")
    name = value.strip()
    name.encode()
    if any(ord(c) < 32 for c in name):
        raise Failure(400, "名称含有无效字符")
    return name


def spec(data):
    if not isinstance(data, dict):
        raise Failure(400, "实例格式错误")
    fields = {"node": range(len(CAPACITY)), "image": IMAGE_IDS,
              "disk": (50, 100, 200, 500), "count": (1, 2, 4, 8)}
    for key, options in fields.items():
        if type(data.get(key)) is not int or data[key] not in options:
            raise Failure(400, "请选择有效的实例配置")
    return {**{k: data[k] for k in fields}, "name": checked_name(data.get("name"), 48)}


def add_instance(db, user, item, request_id, available, migrating=False):
    node, count = item["node"], item["count"]
    running = item.get("on", True)
    if running and available[node] < count:
        if not migrating:
            raise Failure(409, "该节点空闲卡数不足，请刷新库存后重新选择")
        running = False
    if running:
        available[node] -= count
    iid = secrets.token_hex(16)
    created = datetime.now(timezone.utc).isoformat()
    db.execute("""INSERT INTO simulated_instances
        (id,user_id,request_id,channel,name,node,image,disk,gpu_count,running,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
        (iid, user["id"], request_id, user["channel"], item["name"], node,
         item["image"], item["disk"], count, running, created))
    if running:
        start_usage(db, user["id"], iid, node, count, created)
    if running and not migrating:
        db.execute("INSERT INTO instance_boots VALUES (?,?)", (iid, created))
    if item.get("personalImageId"):
        db.execute("INSERT INTO instance_images VALUES (?,?)", (iid, item["personalImageId"]))
    return iid


def migrate_instances(db, user, data, available, active):
    uid = user["id"]
    profile = db.execute("SELECT * FROM rental_profiles WHERE user_id=?", (uid,)).fetchone()
    if profile["imported"]:
        return
    batch = data.get("instances")
    offset, final = data.get("offset", 0), data.get("final", True)
    if (not isinstance(batch, list) or not 1 <= len(batch) <= 10 or type(final) is not bool
            or type(offset) is not int or offset < 0):
        raise Failure(400, "迁移批次无效")
    pending = json.loads(profile["pending"])
    items = []
    for row in batch:
        item = spec(row)
        if type(row.get("on")) is not bool:
            raise Failure(400, "实例状态无效")
        items.append({**item, "on": row["on"]})
    if offset != len(pending):
        if pending[offset:offset+len(items)] == items:
            return
        raise Failure(409, "请在原浏览器继续迁移")
    pending.extend(items)
    if len(pending) + active > INSTANCE_LIMIT or (not final and len(pending) >= INSTANCE_LIMIT):
        raise Failure(409, "迁移后实例将超过 100 个，请先整理实例")
    if not final:
        db.execute("UPDATE rental_profiles SET pending=? WHERE user_id=?", (json.dumps(pending), uid))
        return
    # Reserve in the original order so the most recent running instances take priority.
    for i, item in enumerate(pending):
        add_instance(db, user, item, f"legacy:{i}", available, migrating=True)
    db.execute("UPDATE rental_profiles SET pending='[]', imported=1 WHERE user_id=?", (uid,))


def image_or_storage(db, action, uid, data):
    key = data.get("id")
    if not isinstance(key, str):
        raise Failure(400, "编号无效")
    now = datetime.now(timezone.utc).isoformat()
    if action == "delete-image":
        result = db.execute("""UPDATE personal_images SET deleted_at=?
                               WHERE id=? AND user_id=? AND deleted_at IS NULL""", (now, key, uid))
        if not result.rowcount:
            raise Failure(404, "镜像不存在或已删除")
        return
    instance = db.execute("""SELECT i.running,COALESCE(d.disk,i.disk) AS disk FROM simulated_instances i
                             LEFT JOIN expanded_disks d ON d.instance_id=i.id
                             WHERE i.id=? AND i.user_id=? AND i.released_at IS NULL""", (key, uid)).fetchone()
    if not instance:
        raise Failure(404, "实例不存在或已释放")
    if action == "expand":
        disk = data.get("disk")
        if type(disk) is not int or disk not in range(50, 501, 10):
            raise Failure(400, "数据盘容量须为 50 至 500 GB，按 10 GB 递增")
        if disk < instance["disk"]:
            raise Failure(409, "目标容量低于当前容量，请刷新后重试")
        # Leave the original request immutable for idempotent create retries.
        if disk > instance["disk"]:
            db.execute("INSERT OR REPLACE INTO expanded_disks VALUES (?,?)", (key, disk))
        return
    if instance["running"]:
        raise Failure(409, "请先关机再保存镜像")
    name = checked_name(data.get("name"), 32)
    description = data.get("description", "")
    if not isinstance(description, str) or len(description.strip()) > 120:
        raise Failure(400, "镜像描述最多 120 个字符")
    count = db.execute("SELECT COUNT(*) FROM personal_images WHERE user_id=? AND deleted_at IS NULL",
                       (uid,)).fetchone()[0]
    if count >= 50:
        raise Failure(409, "最多保留 50 个个人镜像")
    result = db.execute("""INSERT INTO personal_images(id,user_id,source_id,name,description,created_at)
                           VALUES (?,?,?,?,?,?) ON CONFLICT DO NOTHING""",
                        (secrets.token_hex(16), uid, key, name, description.strip(), now))
    if not result.rowcount:
        raise Failure(409, "已存在同名镜像，请更换名称")


def start_usage(db, uid, iid, node, count, now):
    db.execute("""INSERT INTO billing_orders(id,user_id,instance_id,hourly,credit,created_at)
                  VALUES (?,?,?,?,0,?)""", (secrets.token_hex(12), uid, iid, HOURLY_CENTS[node] * count, now))


def recharge(db, uid, data):
    amount, key = data.get("amount"), data.get("requestId")
    if type(amount) is not int or not 100 <= amount <= 1000000:
        raise Failure(400, "模拟充值金额须为 1 至 10000 元")
    if not isinstance(key, str) or not re.fullmatch("[a-f0-9]{32}", key):
        raise Failure(400, "充值请求编号无效")
    prior = db.execute("SELECT credit FROM billing_orders WHERE user_id=? AND request_id=?", (uid, key)).fetchone()
    if prior:
        if prior[0] != amount:
            raise Failure(409, "该请求编号已用于其他充值金额")
        return
    now = datetime.now(timezone.utc).isoformat()
    db.execute("""INSERT INTO billing_orders(id,user_id,hourly,credit,created_at,ended_at,request_id)
                  VALUES (?,?,0,?,?,?,?)""", (secrets.token_hex(12), uid, amount, now, now, key))


def billing(db, uid):
    now = datetime.now(timezone.utc)
    orders = []
    credited = spent = hourly = 0
    rows = db.execute("""SELECT o.id,o.instance_id AS instanceId,o.hourly,o.credit,o.created_at AS createdAt,
                                o.ended_at AS endedAt,i.name,i.node,i.gpu_count AS count
                         FROM billing_orders o LEFT JOIN simulated_instances i
                         ON i.id=o.instance_id AND i.user_id=o.user_id
                         WHERE o.user_id=? ORDER BY o.rowid DESC""", (uid,))
    for row in rows:
        item = dict(row)
        credit = item.pop("credit")
        if credit:
            item.update(type="recharge", amount=credit)
            credited += credit
        else:
            end = datetime.fromisoformat(item["endedAt"]) if item["endedAt"] else now
            seconds = max(0, int((end - datetime.fromisoformat(item["createdAt"])).total_seconds()))
            amount = (seconds * item["hourly"] + 1800) // 3600
            item.update(type="usage", seconds=seconds, amount=amount)
            spent += amount
            if not item["endedAt"]:
                hourly += item["hourly"]
        orders.append(item)
    return {"orders": orders, "credited": credited, "spent": spent, "balance": credited - spent,
            "hourly": hourly, "asOf": now.isoformat()}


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


def inbox(db, user, action, data):
    uid = user["id"]
    bill = billing(db, uid)
    orders = bill.pop("orders")
    current = sum(o["amount"] for o in orders if not o["endedAt"])
    warning = None
    if bill["hourly"] and bill["balance"] < bill["hourly"]:
        warning = "empty" if bill["balance"] <= 0 else "low"
    messages = []
    for order in orders:
        # Start and settlement have independent receipts, even for a restart.
        key = order["id"]
        if order["type"] == "recharge":
            messages.append(dict(id="credit-" + key, kind="recharge", at=order["createdAt"],
                                 amount=order["amount"]))
        else:
            instance = dict(kind="usage", name=order["name"], instanceId=order["instanceId"])
            messages.append(dict(instance, id="start-" + key, at=order["createdAt"], hourly=order["hourly"]))
            if order["endedAt"]:
                messages.append(dict(instance, id="end-" + key, at=order["endedAt"], amount=order["amount"]))
    messages.sort(key=lambda item: item["at"], reverse=True)
    if warning:
        # A new run, recharge or severity change makes the active alert unread again.
        messages.insert(0, dict(id=warning + "-" + orders[0]["id"], kind="warning", level=warning))
    preferences = settings(db, uid)
    messages = [m for m in messages if preferences[m["kind"]]]
    messages.append(dict(id="simulation-v1", kind="system"))
    if action == "read-message":
        key = data.get("id")
        selected = [m for m in messages if key == "all" or key == m["id"]]
        if not selected:
            raise Failure(404, "消息不存在或已失效")
        db.executemany("INSERT OR IGNORE INTO message_reads VALUES (?,?)",
                       ((uid, m["id"]) for m in selected))
    seen = {row[0] for row in db.execute("SELECT message_id FROM message_reads WHERE user_id=?", (uid,))}
    for m in messages:
        m["read"] = m["id"] in seen
    unread = sum(not m["read"] for m in messages)
    if action == "badge":
        return {"unread": unread}
    bill.update(current=current, unread=unread, warning=warning)
    return {"summary": bill, "messages": messages[:3] if action == "dashboard" else messages}


GPU_CATALOG = (("RTX 4090", 24, "杭州"), ("RTX 4090D", 24, "北京"), ("L40S", 48, "深圳"),
               ("RTX PRO 6000", 96, "杭州"), ("A100 SXM", 80, "北京"), ("H100 SXM", 80, "深圳"))
TASK_IMAGES = {
    "train": (4, "PyTorch 2.6.0 · Python 3.12 · CUDA 12.6"),
    "inference": (0, "PyTorch 2.4.1 · Python 3.11 · CUDA 12.4"),
    "image": (1, "ComfyUI FLUX.1 · Python 3.11 · CUDA 12.4"),
    "finetune": (7, "LLaMA-Factory 0.9.3 · Python 3.12 · CUDA 12.6"),
}


def recommend(data, available):
    task = data.get("task")
    if not isinstance(task, str) or task not in TASK_IMAGES:
        raise Failure(400, "请选择训练、推理、图像生成或微调")
    for field, options in (("vram", range(1, 1025)), ("budget", range(1, 1000001)), ("count", (1, 2, 4))):
        if type(data.get(field)) is not int or data[field] not in options:
            raise Failure(400, "请检查显存、预算和卡数")
    image, environment = TASK_IMAGES[task]
    count = data["count"]
    plans = []
    for node, (gpu, vram, region) in enumerate(GPU_CATALOG):
        hourly = HOURLY_CENTS[node] * count
        if vram < data["vram"] or available[node] < count or hourly > data["budget"]:
            continue
        plans.append(dict(node=node, gpu=gpu, vram=vram, region=region, count=count, hourly=hourly,
                          available=available[node], image=image, environment=environment,
                          reason=f"单卡显存余量 {vram - data['vram']} GB，{count} 卡总价在预算内"))
    return sorted(plans, key=lambda plan: plan["hourly"])


def deployments(db, uid, key_id=None, iid=None):
    rows = db.execute("""SELECT i.id,i.name,i.node,i.gpu_count,i.running,d.environment,d.hourly,
                                i.released_at,m.ready
                         FROM agent_deployments d JOIN simulated_instances i ON i.id=d.instance_id
                         LEFT JOIN mcp_instances m ON m.instance_id=i.id
                         WHERE i.user_id=? AND (? IS NULL OR d.key_id=?)
                           AND ((? IS NULL AND i.released_at IS NULL) OR i.id=?)
                         ORDER BY i.rowid DESC""", (uid, key_id, key_id, iid, iid))
    result = []
    for ident, name, node, count, running, env, hourly, released, setup in rows:
        gpu = GPU_CATALOG[node][0]
        steps = [f"模拟分配 {gpu} × {count}", "模拟挂载 100 GB 数据盘"]
        if setup is None or setup:
            steps.extend([f"模拟加载 {env}", "模拟环境自检通过"])
        elif not released:
            steps.append("等待模拟部署环境")
        if not running:
            steps.append("实例已释放" if released else "实例已关机")
        result.append(dict(id=ident, name=name, gpu=gpu, environment=env, hourly=hourly, on=bool(running),
                           ready=not released and setup != 0, released=bool(released),
                           managed=setup is not None, steps=steps))
    return result


def manage_keys(db, uid, action, data):
    result = {}
    if action == "issue-key":
        name = checked_name(data.get("name"), 32)
        scope, limit = data.get("scope"), data.get("limit")
        if scope not in ("read", "deploy") or type(limit) is not int or not (1 if scope == "deploy" else 0) <= limit <= 1000000:
            raise Failure(400, "请选择有效权限及每小时额度")
        if db.execute("SELECT COUNT(*) FROM agent_keys WHERE user_id=? AND revoked=0", (uid,)).fetchone()[0] >= 20:
            raise Failure(409, "最多保留 20 个有效密钥")
        secret = "aiyc_sim_" + secrets.token_urlsafe(32)
        db.execute("""INSERT INTO agent_keys(id,user_id,digest,prefix,name,scope,hourly_limit,created_at)
                      VALUES (?,?,?,?,?,?,?,?)""", (secrets.token_hex(16), uid, digest(secret), secret[:16],
                                                     name, scope, limit, datetime.now(timezone.utc).isoformat()))
        result["secret"] = secret
    elif action == "revoke-key":
        ident = data.get("id")
        if not isinstance(ident, str) or not db.execute(
                "UPDATE agent_keys SET revoked=1 WHERE id=? AND user_id=?", (ident, uid)).rowcount:
            raise Failure(404, "密钥不存在")
    keys = db.execute("""SELECT id,name,prefix,scope,hourly_limit AS 'limit',created_at AS createdAt,revoked
                         FROM agent_keys WHERE user_id=? ORDER BY rowid DESC""", (uid,))
    profile = db.execute("SELECT nickname FROM rental_profiles WHERE user_id=?", (uid,)).fetchone()
    result.update(keys=[dict(k, revoked=bool(k["revoked"])) for k in keys],
                  profile={"nickname": profile[0] if profile else ""}, deployments=deployments(db, uid))
    return result


def change_power(db, uid, instance, action, data):
    iid = instance["id"]
    now = datetime.now(timezone.utc).isoformat()
    if action == "release":
        running = False
        db.execute("UPDATE simulated_instances SET running=0,released_at=? WHERE id=? AND user_id=?",
                   (now, iid, uid))
    elif action == "restart":
        if not instance["running"]:
            raise Failure(409, "已关机的实例无法重启，请先开机")
        running = True
    else:
        running = data.get("on")
        if type(running) is not bool:
            raise Failure(400, "请选择开机或关机")
        if running and not instance["running"] and available_cards(db)[instance["node"]] < instance["gpu_count"]:
            raise Failure(409, "该节点空闲卡数不足，请稍后再试")
        db.execute("UPDATE simulated_instances SET running=? WHERE id=? AND user_id=?", (running, iid, uid))
    if not running or action == "restart":
        db.execute("UPDATE billing_orders SET ended_at=? WHERE instance_id=? AND ended_at IS NULL", (now, iid))
    if not running:
        db.execute("DELETE FROM instance_boots WHERE instance_id=?", (iid,))
    elif action == "restart" or not instance["running"]:
        start_usage(db, uid, iid, instance["node"], instance["gpu_count"], now)
        db.execute("INSERT OR REPLACE INTO instance_boots VALUES (?,?)", (iid, now))


def agent_key(db, authorization):
    match = re.fullmatch(r"Bearer (aiyc_sim_[A-Za-z0-9_-]{43})", authorization or "")
    user = match and db.execute("""SELECT u.id,u.channel,k.id AS key_id,k.scope,k.hourly_limit
                                   FROM agent_keys k JOIN users u ON k.user_id=u.id
                                   WHERE k.digest=? AND k.revoked=0 AND NOT EXISTS
                                   (SELECT 1 FROM banned_users WHERE user_id=u.id)""", (digest(match[1]),)).fetchone()
    if not user:
        raise Failure(401, "密钥无效或已撤销")
    return user


def agent_lifecycle(db, uid, key_id, action, iid):
    if not isinstance(iid, str) or not re.fullmatch("[0-9a-f]{32}", iid):
        raise Failure(400, "实例编号无效")
    # A deployment key can only mutate instances it created through MCP.
    instance = db.execute("""SELECT i.* FROM simulated_instances i
                             JOIN agent_deployments d ON d.instance_id=i.id
                             JOIN mcp_instances m ON m.instance_id=i.id
                             WHERE i.id=? AND i.user_id=? AND d.key_id=?""", (iid, uid, key_id)).fetchone()
    if not instance:
        raise Failure(404, "未找到此密钥创建的 MCP 实例")
    if action == "agent-setup":
        if instance["released_at"] or not instance["running"]:
            raise Failure(409, "只有运行中的实例可以部署环境")
        db.execute("UPDATE mcp_instances SET ready=1 WHERE instance_id=?", (iid,))
    elif action == "agent-stop" and instance["running"]:
        change_power(db, uid, instance, "power", {"on": False})
    elif action == "agent-release" and not instance["released_at"]:
        if instance["running"]:
            raise Failure(409, "请先关机再释放实例")
        change_power(db, uid, instance, "release", {})
    return {"deployment": deployments(db, uid, key_id, iid)[0]}


def agent_action(db, action, data, authorization, sid):
    # A single transaction protects revocation, rate caps, inventory and request replay.
    db.execute("BEGIN" if action in ("recommend", "deployments") else "BEGIN IMMEDIATE")
    if action == "recommend":
        return {"plans": recommend(data, available_cards(db))}
    key_id = None
    if authorization is not None or action != "deploy":
        user = agent_key(db, authorization)
        key_id = user["key_id"]
        if action == "deployments":
            return {"deployments": deployments(db, user["id"], key_id)}
        if user["scope"] != "deploy":
            raise Failure(403, "只读密钥不能部署实例")
    else:
        user, _ = authenticate(db, "me", {}, sid)
        if not user:
            raise Failure(401, "请登录或提供密钥")
        if data.get("userId") != user["id"]:
            raise Failure(403, "账号已切换，请刷新页面")
    uid = user["id"]
    if data.get("confirm") is not True:
        raise Failure(403, "请先确认本次模拟操作")
    if action in ("agent-setup", "agent-stop", "agent-release"):
        return agent_lifecycle(db, uid, key_id, action, data.get("id"))
    if action not in ("agent-create", "deploy"):
        raise Failure(404, "不支持该操作")
    rid, node = data.get("requestId"), data.get("node")
    if not isinstance(rid, str) or not re.fullmatch("[0-9a-f]{32}", rid) or type(node) is not int or node not in range(len(CAPACITY)):
        raise Failure(400, "部署请求编号或节点无效")
    available = available_cards(db)
    plans = recommend(data, available)
    params = json.dumps([data[k] for k in ("task", "vram", "budget", "count", "node")])
    if action == "agent-create":
        params = "mcp:" + params
    request_id = "agent:" + rid
    prior = db.execute("""SELECT i.id,d.key_id,d.parameters FROM simulated_instances i
                          JOIN agent_deployments d ON i.id=d.instance_id
                          WHERE i.user_id=? AND i.request_id=?""", (uid, request_id)).fetchone()
    if prior:
        if prior["key_id"] != key_id or prior["parameters"] != params:
            raise Failure(409, "该请求编号已用于其他部署")
        iid = prior["id"]
    else:
        plan = next((p for p in plans if p["node"] == node), None)
        if not plan:
            raise Failure(409, "节点不满足预算、显存或库存要求，请重新推荐")
        if key_id:
            used = db.execute("""SELECT COALESCE(SUM(d.hourly),0) FROM agent_deployments d
                                 JOIN simulated_instances i ON i.id=d.instance_id
                                 WHERE d.key_id=? AND i.running=1 AND i.released_at IS NULL""", (key_id,)).fetchone()[0]
            if used + plan["hourly"] > user["hourly_limit"]:
                raise Failure(403, "已超出密钥的运行实例合计小时额度")
        if db.execute("SELECT COUNT(*) FROM simulated_instances WHERE user_id=? AND released_at IS NULL",
                      (uid,)).fetchone()[0] >= INSTANCE_LIMIT:
            raise Failure(409, "最多保留 100 个模拟实例")
        item = dict(node=node, image=plan["image"], count=plan["count"], disk=100,
                    name=f"agent-{data['task']}-{rid[:6]}")
        iid = add_instance(db, user, item, request_id, available)
        db.execute("INSERT INTO agent_deployments VALUES (?,?,?,?,?)",
                   (iid, key_id, params, plan["environment"], plan["hourly"]))
        if action == "agent-create":
            db.execute("INSERT INTO mcp_instances(instance_id) VALUES (?)", (iid,))
    return {"deployment": deployments(db, uid, key_id, iid)[0]}


def workspace(db, action, data, sid, ip, context):
    # Serialize inventory checks with writes, including simultaneous power-on requests.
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
        return user, admin_request(db, user, action, data, ip, Failure, GPU_CATALOG, CAPACITY, admin_kind)
    if action == "login-history":
        events = db.execute("""SELECT action,ip,agent,created_at FROM login_events
                               WHERE user_id=? ORDER BY id DESC LIMIT 30""", (uid,))
        return user, {"events": [dict(row) for row in events]}
    if action in ("keys", "issue-key", "revoke-key"):
        return user, manage_keys(db, uid, action, data)
    if action == "badge":
        return user, inbox(db, user, action, data)
    if action in ("billing", "recharge", "messages", "read-message", "settings", "save-settings"):
        if action in ("settings", "save-settings"):
            if action == "save-settings":
                save_settings(db, uid, data)
            result = {"settings": settings(db, uid)}
        elif action in ("billing", "recharge"):
            if action == "recharge":
                recharge(db, uid, data)
            result = billing(db, uid)
        else:
            result = inbox(db, user, action, data)
        profile = db.execute("SELECT nickname FROM rental_profiles WHERE user_id=?", (uid,)).fetchone()
        result["profile"] = {"nickname": profile[0] if profile else ""}
        return user, result
    if action in ("profile", "import"):
        db.execute("INSERT OR IGNORE INTO rental_profiles(user_id) VALUES (?)", (uid,))
    if action in ("save-image", "delete-image", "expand"):
        image_or_storage(db, action, uid, data)
    elif action == "profile":
        db.execute("UPDATE rental_profiles SET nickname=? WHERE user_id=?",
                   (checked_name(data.get("nickname"), 24), uid))
    elif action in ("create", "import"):
        active = db.execute("SELECT COUNT(*) FROM simulated_instances WHERE user_id=? AND released_at IS NULL",
                            (uid,)).fetchone()[0]
        if action == "import":
            migrate_instances(db, user, data, available_cards(db), active)
        else:
            item = spec(data)
            image_id = data.get("personalImageId")
            if image_id is not None and (not isinstance(image_id, str) or not re.fullmatch("[0-9a-f]{32}", image_id)):
                raise Failure(400, "个人镜像编号无效")
            item["personalImageId"] = image_id
            request_id = data.get("requestId")
            if not isinstance(request_id, str) or not re.fullmatch(r"[a-zA-Z0-9_-]{16,64}", request_id):
                raise Failure(400, "创建请求编号无效")
            prior = db.execute("""SELECT name,node,image,disk,gpu_count AS count,image_id AS personalImageId
                                  FROM simulated_instances i LEFT JOIN instance_images ON instance_id=i.id
                                  WHERE user_id=? AND request_id=?""", (uid, request_id)).fetchone()
            if prior and dict(prior) != item:
                raise Failure(409, "该请求编号已用于其他配置")
            if not prior:
                if image_id:
                    source = db.execute("""SELECT i.image FROM personal_images p JOIN simulated_instances i
                                           ON i.id=p.source_id AND i.user_id=p.user_id
                                           WHERE p.id=? AND p.user_id=? AND p.deleted_at IS NULL""",
                                        (image_id, uid)).fetchone()
                    if not source:
                        raise Failure(404, "镜像不存在或已删除")
                    if source["image"] != item["image"]:
                        raise Failure(400, "运行环境与个人镜像不匹配")
                if active >= INSTANCE_LIMIT:
                    raise Failure(409, "最多保留 100 个模拟实例")
                add_instance(db, user, item, request_id, available_cards(db))
    elif action in ("power", "restart", "release"):
        iid = data.get("id")
        if not isinstance(iid, str):
            raise Failure(400, "实例编号无效")
        instance = db.execute("""SELECT * FROM simulated_instances
                                 WHERE id=? AND user_id=? AND released_at IS NULL""", (iid, uid)).fetchone()
        if not instance:
            raise Failure(404, "实例不存在或已释放")
        change_power(db, uid, instance, action, data)

    profile = db.execute("SELECT * FROM rental_profiles WHERE user_id=?", (uid,)).fetchone()
    personal = db.execute("""SELECT p.id,p.name,p.description,i.image,p.source_id AS sourceId,
                                    i.name AS sourceName,p.created_at AS createdAt
                             FROM personal_images p JOIN simulated_instances i
                             ON i.id=p.source_id AND i.user_id=p.user_id
                             WHERE p.user_id=? AND p.deleted_at IS NULL ORDER BY p.rowid DESC""", (uid,))
    rows = db.execute("""SELECT i.id,i.name,i.node,i.image,COALESCE(d.disk,i.disk) AS disk,
                                i.gpu_count AS count,i.running,i.created_at AS createdAt,
                                p.id AS personalImageId,p.name AS personalImageName,mc.ready AS mcpReady,
                                CASE WHEN running THEN started_at END AS startedAt
                         FROM simulated_instances AS i LEFT JOIN instance_boots b ON b.instance_id=i.id
                         LEFT JOIN expanded_disks d ON d.instance_id=i.id
                         LEFT JOIN mcp_instances mc ON mc.instance_id=i.id
                         LEFT JOIN instance_images m ON m.instance_id=i.id
                         LEFT JOIN personal_images p ON p.id=m.image_id AND p.user_id=i.user_id
                         WHERE i.user_id=? AND released_at IS NULL
                         ORDER BY CASE WHEN request_id LIKE 'legacy:%' THEN i.rowid ELSE -i.rowid END""", (uid,))
    instances = []
    for row in rows:
        entry = dict(row)
        entry["on"] = bool(entry.pop("running"))
        if entry["mcpReady"] is None:
            del entry["mcpReady"]
        else:
            entry["mcpReady"] = bool(entry["mcpReady"])
        instances.append(entry)
    overview = inbox(db, user, action, data) if action == "dashboard" else {}
    return user, {**overview, "profile": {"nickname": profile["nickname"] if profile else ""},
                  "imported": bool(profile and profile["imported"]),
                  "importOffset": len(json.loads(profile["pending"])) if profile else 0,
                  "instances": instances, "personalImages": [dict(row) for row in personal],
                  "available": available_cards(db)}



# SSH publishes a single backend file. bundle_account.py embeds these two public files.
AGENT_ASSETS = {}


def agent_assets():
    if AGENT_ASSETS:
        return AGENT_ASSETS
    here = Path(__file__).resolve().parent
    return {"agent.md": (here / "agent.md").read_bytes(),
            "aiyc.py": (here.parent / "cli/aiyc_cli/agent.py").read_bytes()}


# Stateless MCP Streamable HTTP, JSON responses only. No browser-session fallback.
MCP_VERSIONS = ("2025-11-25", "2025-06-18", "2025-03-26")
MCP_SPEC = {
    "task": {"type": "string", "enum": list(TASK_IMAGES)},
    "vram": {"type": "integer", "minimum": 1, "maximum": 1024, "description": "单卡最低显存 GB"},
    "count": {"type": "integer", "enum": [1, 2, 4]},
    "budget": {"type": "integer", "minimum": 1, "maximum": 1000000, "description": "总预算，单位为分/小时，500 表示每小时 5 元"},
}
MCP_CONFIRM = {"type": "boolean", "const": True, "description": "仅在用户明确同意本次操作后设为 true"}
MCP_REF = {"id": {"type": "string", "pattern": "^[0-9a-f]{32}$"}, "confirm": MCP_CONFIRM}
MCP_TOOLS = {
    "recommend_gpu": ("recommend", "按任务、单卡显存、卡数和预算查询共享模拟库存。价格为分/小时，免密钥。", MCP_SPEC),
    "create_instance": ("agent-create", "确认配置和价格后创建并开机，立即模拟计费。重试沿用同一 requestId，之后调用 deploy_environment。",
                        {**MCP_SPEC, "node": {"type": "integer", "minimum": 0, "maximum": len(CAPACITY)-1},
                         "requestId": {**MCP_REF["id"], "description": "推荐结果中的 requestId"}, "confirm": MCP_CONFIRM}),
    "deploy_environment": ("agent-setup", "确认后为运行中的 MCP 实例模拟加载预设镜像并自检，不执行项目代码。", MCP_REF),
    "list_instances": ("deployments", "列出当前密钥的未释放实例。仅 managed=true 的实例可由 MCP 管理。", {}),
    "stop_instance": ("agent-stop", "经用户确认后关机，停止模拟计费并归还 GPU，保留数据盘。", MCP_REF),
    "release_instance": ("agent-release", "仅在用户明确确认释放目标 ID 后使用。永久移除已关机模拟实例和模拟数据盘。", MCP_REF),
}


def mcp_call(params, authorization):
    name = params.get("name")
    args = params.get("arguments", {})
    if not isinstance(name, str) or name not in MCP_TOOLS:
        raise Failure(400, "未知工具")
    action, _, fields = MCP_TOOLS[name]
    if not isinstance(args, dict) or args.keys() != fields.keys():
        raise Failure(400, "请按工具参数表提供完整参数，不要传入密码或密钥")
    with closing(sqlite3.connect(DATABASE, timeout=5)) as db, db:
        db.row_factory = sqlite3.Row
        result = agent_action(db, action, args, authorization, None)
    if action == "recommend":
        result["requestId"] = secrets.token_hex(16)
    return {"content": [{"type": "text", "text": json.dumps(result, ensure_ascii=False)}],
            "structuredContent": result, "isError": False}


def mcp_rpc(message, authorization):
    method, params, rid = message.get("method"), message.get("params", {}), message.get("id")
    reply = {"jsonrpc": "2.0", "id": rid if type(rid) in (int, str) else None}
    if message.get("jsonrpc") != "2.0" or not isinstance(method, str) or type(rid) not in (str, int):
        if ("id" not in message and message.get("jsonrpc") == "2.0" and
                isinstance(method, str) and method.startswith("notifications/")):
            return None
        return dict(reply, error=dict(code=-32600, message="Invalid Request"))
    if not isinstance(params, dict):
        return dict(reply, error=dict(code=-32602, message="Invalid params"))
    if method == "initialize":
        version = params.get("protocolVersion")
        result = {"protocolVersion": version if version in MCP_VERSIONS else MCP_VERSIONS[0],
                  "capabilities": {"tools": {"listChanged": False}},
                  "serverInfo": {"name": "aiyc-compute", "version": "1.0.0"},
                  "instructions": "仅模拟。金额为分/小时。操作前请确认目标和费用，释放前须单独确认。不要向工具传递密钥或项目文件。"}
    elif method == "ping":
        result = {}
    elif method == "tools/list":
        tools = []
        for name, (action, description, fields) in MCP_TOOLS.items():
            tools.append(dict(name=name, description=description,
                              inputSchema=dict(type="object", properties=fields, required=list(fields),
                                               additionalProperties=False),
                              annotations=dict(readOnlyHint=action in ("recommend", "deployments"),
                                               destructiveHint=action in ("agent-stop", "agent-release"),
                                               idempotentHint=True, openWorldHint=False)))
        result = {"tools": tools}
    elif method == "tools/call":
        try:
            result = mcp_call(params, authorization)
        except Failure as exc:
            result = {"isError": True, "content": [{"type": "text", "text": exc.message}]}
    else:
        return dict(reply, error=dict(code=-32601, message="Method not found"))
    return dict(reply, result=result)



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

    def read_json(self, require_origin=True):
        if require_origin and self.headers.get("Origin") != ORIGIN:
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
                "recommend", "deploy", "deployments", "partner", "partner-click"}):
            raise Failure(404, "接口不存在")
        if (self.command == "GET") != (action in WORKSPACE_READS or action in ("me", "health", "deployments", "providers")):
            raise Failure(405, "请求方式错误")
        data = {}
        authorization = self.headers.get("Authorization")
        # nginx overwrites this header and the service only listens on loopback.
        ip = self.headers.get("X-Real-IP", self.client_address[0])[:64]
        context = (ip, self.headers.get("User-Agent", "")[:256])
        if self.command == "POST":
            data = self.read_json(action != "recommend" and not (action == "deploy" and authorization is not None))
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
            if action in ("recommend", "deploy", "deployments"):
                return agent_action(db, action, data, authorization, sid), None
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

    def handle_mcp(self):
        if self.headers.get("Origin") not in (None, ORIGIN):
            raise Failure(403, "请求来源无效")
        if self.command != "POST":
            self.send_response(405)
            self.send_header("Allow", "POST")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        if self.headers.get("MCP-Protocol-Version", "2025-03-26") not in MCP_VERSIONS:
            raise Failure(400, "不支持的 MCP 版本")
        throttle(("mcp-ip", self.headers.get("X-Real-IP", self.client_address[0])), 240)
        try:
            message = self.read_json(require_origin=False)
        except (ValueError, RecursionError):
            return self.reply(400, {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}})
        result = mcp_rpc(message, self.headers.get("Authorization"))
        if result is not None:
            return self.reply(200, result)
        self.send_response(202)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        path = self.path.partition("?")[0]
        if self.command == "GET" and path in (PREFIX + "agent.md", PREFIX + "aiyc.py"):
            name = path[len(PREFIX):]
            content = agent_assets()[name]
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Cache-Control", "no-cache")
            if name == "aiyc.py":
                self.send_header("Content-Disposition", 'attachment; filename="aiyc.py"')
            self.send_header("Content-Length", str(len(content)))
            self.end_headers()
            self.wfile.write(content)
            return
        try:
            if path == PREFIX + "mcp":
                return self.handle_mcp()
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
