from __future__ import annotations

import hashlib
import hmac
import secrets
import string
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any

import jwt
from fastapi import Depends, Header, Request
from sqlalchemy.orm import Session

from .config import settings
from .database import get_db
from .models import ApiKey, AuditLog, Notification, User, now_str

PAT_PREFIX = "aiyc_pat_live_"


class ApiError(Exception):
    def __init__(self, status_code: int, code: str, message: str, data: Any = None):
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.data = data


def ok_response(data: Any = None, request_id: str | None = None, message: str = "ok") -> dict[str, Any]:
    return {
        "code": "SUCCESS",
        "message": message,
        "request_id": request_id or f"req_{uuid.uuid4().hex[:12]}",
        "data": data,
    }


def uid(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:10]}"


def order_no(prefix: str = "AYC") -> str:
    stamp = datetime.now().strftime("%Y%m%d%H%M%S")
    return f"{prefix}{stamp}{secrets.randbelow(900) + 100}"


def hash_password(raw: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", raw.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return f"pbkdf2_sha256${salt}${dk.hex()}"


def verify_password(raw: str, stored: str) -> bool:
    if not stored:
        return False
    if stored.startswith("pbkdf2_sha256$"):
        parts = stored.split("$")
        if len(parts) != 3:
            return False
        _, salt, expected = parts
        dk = hashlib.pbkdf2_hmac("sha256", raw.encode("utf-8"), salt.encode("utf-8"), 120_000)
        return hmac.compare_digest(dk.hex(), expected)
    return hmac.compare_digest(raw, stored)


def create_access_token(user: User) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user.id,
        "username": user.username,
        "role": user.role,
        "is_admin": user.is_admin,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=settings.jwt_expire_hours)).timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")


def decode_access_token(token: str) -> dict[str, Any]:
    try:
        return jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
    except jwt.PyJWTError as exc:
        raise ApiError(401, "UNAUTHORIZED", f"无效或过期的认证令牌: {exc}") from exc


def generate_pat() -> str:
    alphabet = string.ascii_lowercase + string.digits
    body = "".join(secrets.choice(alphabet) for _ in range(28))
    return f"{PAT_PREFIX}{body}"


def hash_pat(plain_token: str) -> str:
    return hashlib.sha256(plain_token.encode("utf-8")).hexdigest()


def mask_pat(plain_token: str) -> str:
    return f"{plain_token[:14]}••••••••{plain_token[-4:]}"


@dataclass
class AuthContext:
    user: User
    auth_type: str  # "jwt" | "pat"
    scopes: set[str]
    request_id: str


def authenticate_bearer(token: str, db: Session, request_id: str = "") -> AuthContext:
    if not token:
        raise ApiError(401, "UNAUTHORIZED", "缺少认证凭证，请先登录或提供 Bearer Token")

    if token.startswith(PAT_PREFIX):
        hashed = hash_pat(token)
        key_rec = db.query(ApiKey).filter(ApiKey.token_hash == hashed).first()
        if not key_rec or key_rec.status != "有效":
            raise ApiError(401, "INVALID_API_KEY", "API Key 无效或已被吊销")
        user = db.query(User).filter(User.id == key_rec.user_id).first()
        if not user or user.status != 1:
            raise ApiError(403, "ACCOUNT_DISABLED", "账户已被停用或不存在")
        key_rec.last_used = now_str()
        db.commit()
        scopes = set(s for s in (key_rec.scopes or "").split() if s)
        return AuthContext(user=user, auth_type="pat", scopes=scopes, request_id=request_id)

    payload = decode_access_token(token)
    user = db.query(User).filter(User.id == payload.get("sub")).first()
    if not user or user.status != 1:
        raise ApiError(401, "UNAUTHORIZED", "用户不存在或已停用")
    return AuthContext(user=user, auth_type="jwt", scopes={"*"}, request_id=request_id)


def get_current_auth(
    request: Request,
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> AuthContext:
    req_id = getattr(request.state, "request_id", f"req_{uuid.uuid4().hex[:10]}")
    if not authorization or not authorization.lower().startswith("bearer "):
        raise ApiError(401, "UNAUTHORIZED", "请先登录（缺少 Authorization: Bearer 令牌）")
    token = authorization.split(" ", 1)[1].strip()
    return authenticate_bearer(token, db, req_id)


def get_optional_auth(
    request: Request,
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> AuthContext | None:
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    req_id = getattr(request.state, "request_id", f"req_{uuid.uuid4().hex[:10]}")
    token = authorization.split(" ", 1)[1].strip()
    try:
        return authenticate_bearer(token, db, req_id)
    except ApiError:
        return None


def require_scope(scope: str):
    def _dep(auth: AuthContext = Depends(get_current_auth)) -> AuthContext:
        if "*" in auth.scopes or scope in auth.scopes:
            return auth
        raise ApiError(403, "INSUFFICIENT_SCOPE", f"当前 API Key 缺少所需权限 Scope: {scope}")
    return _dep


def require_admin(auth: AuthContext = Depends(get_current_auth)) -> AuthContext:
    if not auth.user.is_admin:
        raise ApiError(403, "FORBIDDEN", "该接口仅限管理员账户访问")
    return auth


def record_audit(db: Session, actor: str, module: str, action: str, target: str, ip: str = "127.0.0.1", result: str = "成功") -> None:
    db.add(AuditLog(
        id=uid("al"),
        time=now_str(),
        actor=actor,
        module=module,
        action=action,
        target=target,
        ip=ip,
        result=result,
    ))


def push_notification(db: Session, user_id: str, title: str, body: str, ntype: str = "服务") -> None:
    db.add(Notification(
        id=uid("msg"),
        user_id=user_id,
        type=ntype,
        title=title,
        body=body,
        time=now_str(),
        read=False,
    ))
