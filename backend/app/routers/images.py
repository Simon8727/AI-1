from __future__ import annotations

import json
import re
import secrets

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import GpuImage, now_str
from ..security import (
    ApiError,
    AuthContext,
    get_optional_auth,
    ok_response,
    order_no,
    record_audit,
    require_scope,
)

router = APIRouter(prefix="/api/v1/images", tags=["images"])


class ImportImageRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    docker_uri: str = Field(..., min_length=3, max_length=256)
    cuda: str = "12.4"
    min_vram: int = 24
    ports: str = "8888 (JupyterLab)"
    desc: str = ""


class UpdateImageRequest(BaseModel):
    name: str | None = None
    desc: str | None = None


@router.get("")
def list_images(
    request: Request,
    img_type: str | None = Query(default=None, alias="type"),
    search: str | None = Query(default=None),
    auth: AuthContext | None = Depends(get_optional_auth),
    db: Session = Depends(get_db),
):
    req_id = getattr(request.state, "request_id", None)
    rows = db.query(GpuImage).order_by(GpuImage.created_at.desc()).all()
    q = (search or "").strip().lower()
    uid_cur = auth.user.id if auth else None
    out = []
    for im in rows:
        if img_type and im.img_type != img_type:
            continue
        if im.img_type == "03" and im.owner_id and uid_cur and im.owner_id != uid_cur:
            continue
        if im.img_type == "03" and not uid_cur:
            continue
        d = im.to_dict()
        if q:
            hay = " ".join([d["name"], d["id"], d["framework"], d["cuda"], d["desc"], " ".join(d["tags"])]).lower()
            if q not in hay:
                continue
        out.append(d)
    return ok_response(out, req_id)


@router.post("/import")
def import_docker_image(
    body: ImportImageRequest,
    auth: AuthContext = Depends(require_scope("image:write")),
    db: Session = Depends(get_db),
):
    new_id = f"IMGCUST{order_no('')[0:14]}{secrets.randbelow(900)+100}"
    ports = [x.strip() for x in re.split(r"[,，]", body.ports or "8888 (JupyterLab)") if x.strip()]
    item = GpuImage(
        id=new_id,
        img_type="03",
        category="我的镜像",
        name=body.name.strip(),
        os="Ubuntu 22.04 LTS",
        framework="Docker Custom",
        cuda=body.cuda or "12.4",
        python="3.11",
        size_gb=18.6,
        min_vram=max(8, int(body.min_vram)),
        ports_json=json.dumps(ports, ensure_ascii=False),
        desc=body.desc.strip() or "通过 Harbor / Docker 仓库导入的自定义算力镜像。",
        tags_json=json.dumps(["Docker 导入", "私有镜像"], ensure_ascii=False),
        official=False,
        owner_id=auth.user.id,
        docker_uri=body.docker_uri.strip(),
        created_at=now_str(),
    )
    db.add(item)
    record_audit(db, auth.user.realname, "镜像中心", f"导入 Docker 镜像 {item.name}", new_id)
    db.commit()
    return ok_response(item.to_dict(), auth.request_id)


@router.patch("/{image_id}")
def update_custom_image(
    image_id: str,
    body: UpdateImageRequest,
    auth: AuthContext = Depends(require_scope("image:write")),
    db: Session = Depends(get_db),
):
    im = db.query(GpuImage).filter(GpuImage.id == image_id, GpuImage.owner_id == auth.user.id).first()
    if not im:
        raise ApiError(404, "IMAGE_NOT_FOUND", "私有镜像不存在或无权修改")
    if body.name and body.name.strip():
        im.name = body.name.strip()
    if body.desc is not None:
        im.desc = body.desc.strip()
    db.commit()
    return ok_response(im.to_dict(), auth.request_id)


@router.delete("/{image_id}")
def delete_custom_image(
    image_id: str,
    auth: AuthContext = Depends(require_scope("image:write")),
    db: Session = Depends(get_db),
):
    im = db.query(GpuImage).filter(GpuImage.id == image_id, GpuImage.owner_id == auth.user.id).first()
    if not im:
        raise ApiError(404, "IMAGE_NOT_FOUND", "私有镜像不存在或无权删除")
    db.delete(im)
    record_audit(db, auth.user.realname, "镜像中心", f"删除私有镜像 {im.name}", image_id)
    db.commit()
    return ok_response({"deleted": image_id}, auth.request_id)
