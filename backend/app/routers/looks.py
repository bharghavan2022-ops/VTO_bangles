"""Shareable "looks": captured try-on images the user explicitly chose to upload.

Privacy rules enforced here:
* Upload only with `consent=true` (the client sends it after an explicit tick-box).
* The image is decoded and re-encoded, which strips EXIF/GPS and any other metadata.
* Every look expires after LOOK_TTL_DAYS and can be deleted early with its delete token.
* Raw camera frames never reach this endpoint. The capture is a single composed still.
"""
from __future__ import annotations

import io
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, File, Form, HTTPException, Request, Response, UploadFile
from PIL import Image, UnidentifiedImageError

from ..catalog import PRODUCT_INDEX
from ..schemas import LookCreated, LookInfo
from ..store import get_store

router = APIRouter(prefix="/api/looks", tags=["looks"])

MAX_BYTES = 8 * 1024 * 1024
MAX_SIDE = 2048
LOOK_TTL_DAYS = 7


def _now() -> datetime:
    return datetime.now(timezone.utc)


def purge_expired() -> int:
    return get_store().purge_expired()


def _get(look_id: str) -> dict:
    row = get_store().get_look(look_id)
    if not row or datetime.fromisoformat(str(row["expires_at"])) < _now():
        raise HTTPException(404, "Look not found or expired")
    return row


@router.post("", response_model=LookCreated, status_code=201)
async def create_look(
    request: Request,
    image: UploadFile = File(...),
    consent: str = Form(...),
    product_ids: str = Form(""),
) -> LookCreated:
    if consent.lower() != "true":
        raise HTTPException(400, "Explicit consent is required to upload a look.")
    raw = await image.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        raise HTTPException(413, "Image too large (max 8 MB).")
    try:
        img = Image.open(io.BytesIO(raw))
        img.load()
    except (UnidentifiedImageError, OSError):
        raise HTTPException(415, "Unsupported or corrupt image.") from None
    if img.format not in {"PNG", "JPEG", "WEBP"}:
        raise HTTPException(415, "Only PNG, JPEG or WebP images are accepted.")

    ids = [i for i in (s.strip() for s in product_ids.split(",")) if i in PRODUCT_INDEX][:10]
    img = img.convert("RGB")
    img.thumbnail((MAX_SIDE, MAX_SIDE))
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=90, optimize=True)  # metadata is not carried over

    store = get_store()
    store.purge_expired()
    look_id = secrets.token_urlsafe(9)
    token = secrets.token_urlsafe(18)
    created = _now()
    expires = created + timedelta(days=LOOK_TTL_DAYS)
    store.create_look(look_id, token, ids, created.isoformat(), expires.isoformat(), buf.getvalue())

    base = str(request.base_url).rstrip("/")
    return LookCreated(id=look_id, url=f"/look/{look_id}", image_url=f"{base}/api/looks/{look_id}/image",
                       delete_token=token, expires_at=expires.isoformat())


@router.get("/{look_id}", response_model=LookInfo)
def get_look(look_id: str, request: Request) -> LookInfo:
    row = _get(look_id)
    base = str(request.base_url).rstrip("/")
    return LookInfo(id=row["id"], image_url=f"{base}/api/looks/{row['id']}/image", product_ids=list(row["product_ids"]),
                    created_at=str(row["created_at"]), expires_at=str(row["expires_at"]))


@router.get("/{look_id}/image")
def get_look_image(look_id: str) -> Response:
    _get(look_id)
    data = get_store().get_look_image(look_id)
    if data is None:
        raise HTTPException(404, "Look image missing")
    return Response(data, media_type="image/jpeg", headers={"Cache-Control": "private, max-age=3600"})


@router.delete("/{look_id}", status_code=204)
def delete_look(look_id: str, token: str) -> None:
    row = _get(look_id)
    if not secrets.compare_digest(row["delete_token"], token):
        raise HTTPException(403, "Invalid delete token")
    get_store().delete_look(look_id)
