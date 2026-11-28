"""Anonymous favourites keyed by a client-generated UUID (no account, no PII)."""
from __future__ import annotations

import uuid

from fastapi import APIRouter, Header, HTTPException

from ..catalog import PRODUCT_INDEX
from ..schemas import FavouriteList
from ..store import get_store

router = APIRouter(prefix="/api/favourites", tags=["favourites"])


def _client(x_client_id: str | None) -> str:
    try:
        return str(uuid.UUID(x_client_id or ""))
    except ValueError:
        raise HTTPException(400, "X-Client-Id header must be a UUID") from None


def _list(cid: str) -> FavouriteList:
    return FavouriteList(client_id=cid, product_ids=get_store().list_favourites(cid))


@router.get("", response_model=FavouriteList)
def list_favourites(x_client_id: str | None = Header(None)) -> FavouriteList:
    return _list(_client(x_client_id))


@router.put("/{product_id}", response_model=FavouriteList)
def add_favourite(product_id: str, x_client_id: str | None = Header(None)) -> FavouriteList:
    cid = _client(x_client_id)
    if product_id not in PRODUCT_INDEX:
        raise HTTPException(404, "Product not found")
    get_store().add_favourite(cid, product_id)
    return _list(cid)


@router.delete("/{product_id}", response_model=FavouriteList)
def remove_favourite(product_id: str, x_client_id: str | None = Header(None)) -> FavouriteList:
    cid = _client(x_client_id)
    get_store().remove_favourite(cid, product_id)
    return _list(cid)
