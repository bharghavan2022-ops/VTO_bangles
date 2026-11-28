from __future__ import annotations

import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .catalog import PRODUCT_INDEX, PRODUCTS
from .routers import favourites, looks, meta, products
from .schemas import Product
from .store import get_store

log = logging.getLogger("vto")


@asynccontextmanager
async def lifespan(_: FastAPI):
    store = get_store()
    log.warning("VTO storage backend: %s", store.name)
    # With Supabase configured, the catalogue in the database is the source of truth.
    remote = store.load_products()
    if remote:
        PRODUCTS[:] = [Product.model_validate(d) for d in remote]
        PRODUCT_INDEX.clear()
        PRODUCT_INDEX.update({p.id: p for p in PRODUCTS})
        log.warning("Loaded %d products from %s", len(PRODUCTS), store.name)
    store.purge_expired()
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title="Maison Lumière Virtual Try-On API",
        version="1.0.0",
        description="Catalogue, favourites and consented look-sharing for the jewellery try-on demo. "
                    "Camera frames are never sent to this API.",
        lifespan=lifespan,
    )
    origins = os.environ.get("VTO_CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[o.strip() for o in origins if o.strip()],
        allow_origin_regex=r"https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?",
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=["Content-Type", "X-Client-Id"],
    )
    for r in (meta.router, products.router, favourites.router, looks.router):
        app.include_router(r)
    return app


app = create_app()
