from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import ApiKey, User, Voucher, Wallet, now_str
from ..security import (
    ApiError,
    AuthContext,
    create_access_token,
    generate_pat,
    get_current_auth,
    hash_password,
    hash_pat,
    mask_pat,
    ok_response,
    push_notification,
    record_audit,
    uid,
    verify_password,
)

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1)
    password: str = Field(..., min_length=1)


class RegisterRequest(BaseModel):
    username: str = Field(..., min_length=2, max_length=64)
    realname: str = Field(..., min_length=1, max_length=128)
    password: str = Field(..., min_length=6, max_length=128)
    phone: str = ""
    email: str = ""


class CreateTokenRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=128)
    scopes: str = "gpu:read gpu:write image:write wallet:read"


@router.post("/login")
def login(body: LoginRequest, request: Request, db: Session = Depends(get_db)):
    req_id = getattr(request.state, "request_id", None)
    user = db.query(User).filter(User.username == body.username.strip()).first()
    if not user or not verify_password(body.password, user.password_hash):
        raise ApiError(401, "INVALID_CREDENTIALS", "用户名或密码错误")
    if user.status != 1:
        raise ApiError(403, "ACCOUNT_DISABLED", "该账户已被停用")

    user.last_login = now_str()
    record_audit(db, user.realname, "认证中心", "用户登录", user.username, request.client.host if request.client else "127.0.0.1")
    db.commit()

    token = create_access_token(user)
    return ok_response({"access_token": token, "token_type": "bearer", "user": user.to_dict()}, req_id)


@router.post("/register")
def register(body: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    req_id = getattr(request.state, "request_id", None)
    uname = body.username.strip()
    if db.query(User).filter(User.username == uname).first():
        raise ApiError(409, "USERNAME_EXISTS", "该用户名已被注册")

    user = User(
        id=uid("u"),
        username=uname,
        realname=body.realname.strip(),
        phone=body.phone.strip(),
        email=body.email.strip(),
        password_hash=hash_password(body.password),
        status=1,
        role="个人开发者",
        created_at=now_str(),
        last_login=now_str(),
    )
    db.add(user)
    db.add(Wallet(user_id=user.id, balance=50.0, frozen=0.0, total_recharged=50.0, total_spent=0.0, updated_at=now_str()))
    db.add(Voucher(id=uid("vc"), user_id=user.id, name="新用户注册算力体验券", amount=50, min_spend=100, scope="全计费方式通用", expire_at="2027-06-30", status="可用"))
    push_notification(db, user.id, "欢迎加入智算云创AICloud", "注册成功！已赠送 ¥50 体验金与 ¥50 新手满减券，可立即选配 GPU 实例。", "系统")
    record_audit(db, user.realname, "认证中心", "新用户注册", user.username)
    db.commit()

    token = create_access_token(user)
    return ok_response({"access_token": token, "token_type": "bearer", "user": user.to_dict()}, req_id)


@router.get("/me")
def me(auth: AuthContext = Depends(get_current_auth)):
    return ok_response({"user": auth.user.to_dict(), "auth_type": auth.auth_type, "scopes": sorted(auth.scopes)}, auth.request_id)


@router.get("/tokens")
def list_tokens(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(ApiKey).filter(ApiKey.user_id == auth.user.id).order_by(ApiKey.created_at.desc()).all()
    return ok_response([r.to_dict() for r in rows], auth.request_id)


@router.post("/tokens")
def create_token(body: CreateTokenRequest, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    plain = generate_pat()
    rec = ApiKey(
        id=uid("pat"),
        user_id=auth.user.id,
        name=body.name.strip(),
        prefix=mask_pat(plain),
        token_hash=hash_pat(plain),
        scopes=body.scopes.strip() or "gpu:read gpu:write image:write wallet:read",
        created_at=now_str(),
        last_used="尚未使用",
        status="有效",
    )
    db.add(rec)
    record_audit(db, auth.user.realname, "开发者令牌", f"创建 CLI API Key {rec.name}", rec.id)
    db.commit()
    return ok_response({"token": rec.to_dict(), "plain_token": plain}, auth.request_id)


@router.delete("/tokens/{token_id}")
def revoke_token(token_id: str, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rec = db.query(ApiKey).filter(ApiKey.id == token_id, ApiKey.user_id == auth.user.id).first()
    if not rec:
        raise ApiError(404, "TOKEN_NOT_FOUND", "API Key 不存在")
    rec.status = "已吊销"
    record_audit(db, auth.user.realname, "开发者令牌", f"吊销 CLI API Key {rec.name}", rec.id)
    db.commit()
    return ok_response(rec.to_dict(), auth.request_id)
