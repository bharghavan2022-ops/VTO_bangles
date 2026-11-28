"""Pydantic schemas shared by the API.

The try-on block is deliberately renderer-agnostic: `model.kind` is either
"procedural" (geometry generated client-side from millimetre specs) or "gltf"
(a real product model loaded from `model.url`).
"""
from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

Category = Literal["bangles", "earrings", "necklaces", "rings"]
Anchor = Literal["wrist", "finger", "earlobe", "neck"]
Fidelity = Literal["procedural-3d", "gltf-3d", "2d-overlay"]


class Variant(BaseModel):
    id: str
    label: str
    metal: str
    colour: str
    size: str | None = None
    price: float
    sku: str
    in_stock: bool = True


class TryOnModel(BaseModel):
    kind: Literal["procedural", "gltf"] = "procedural"
    url: str | None = None
    spec: dict[str, Any] = Field(default_factory=dict)


class TryOnDefaults(BaseModel):
    scale: float = 1.0
    offset_x: float = 0.0  # millimetres, in the anchor's local frame
    offset_y: float = 0.0
    rotation: float = 0.0  # degrees around the anchor axis


class TryOn(BaseModel):
    anchor: Anchor
    tracker: Literal["hand", "face", "pose"]
    fidelity: Fidelity
    model: TryOnModel
    defaults: TryOnDefaults = Field(default_factory=TryOnDefaults)
    layerable: bool = False
    notes: str | None = None


class Product(BaseModel):
    id: str
    name: str
    category: Category
    collection: str
    material: str
    colour: str
    price: float
    currency: str = "USD"
    description: str
    details: list[str]
    tags: list[str] = Field(default_factory=list)
    featured: bool = False
    variants: list[Variant]
    try_on: TryOn
    demo: bool = True


class ProductPage(BaseModel):
    items: list[Product]
    total: int
    facets: dict[str, dict[str, int]]


class CategoryInfo(BaseModel):
    id: Category
    name: str
    tagline: str
    tracking_target: str
    tracker: str
    count: int


class CompareRow(BaseModel):
    attribute: str
    values: list[str]


class CompareResult(BaseModel):
    products: list[Product]
    rows: list[CompareRow]


class FavouriteList(BaseModel):
    client_id: str
    product_ids: list[str]


class LookCreated(BaseModel):
    id: str
    url: str
    image_url: str
    delete_token: str
    expires_at: str


class LookInfo(BaseModel):
    id: str
    image_url: str
    product_ids: list[str]
    created_at: str
    expires_at: str


class Capability(BaseModel):
    feature: str
    status: Literal["functional", "simulated", "awaiting-assets", "needs-research"]
    detail: str
