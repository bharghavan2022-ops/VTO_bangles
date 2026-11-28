from __future__ import annotations

from collections import Counter
from typing import Literal

from fastapi import APIRouter, HTTPException, Query

from ..catalog import CATEGORIES, METALS, PRODUCT_INDEX, PRODUCTS
from ..schemas import CategoryInfo, CompareResult, CompareRow, Product, ProductPage

router = APIRouter(prefix="/api", tags=["catalogue"])

Sort = Literal["featured", "price_asc", "price_desc", "name"]


def _matches(p: Product, q: str) -> bool:
    hay = " ".join([p.name, p.description, p.collection, p.material, p.colour, p.category, *p.tags]).lower()
    return all(tok in hay for tok in q.lower().split())


def _facets(items: list[Product]) -> dict[str, dict[str, int]]:
    metals: Counter[str] = Counter()
    for p in items:
        for m in {v.metal for v in p.variants}:
            metals[METALS[m]["label"]] += 1
    return {
        "category": dict(Counter(p.category for p in items)),
        "collection": dict(Counter(p.collection for p in items)),
        "metal": dict(metals),
        "tag": dict(Counter(t for p in items for t in p.tags)),
    }


@router.get("/categories", response_model=list[CategoryInfo])
def categories() -> list[CategoryInfo]:
    counts = Counter(p.category for p in PRODUCTS)
    return [CategoryInfo(**c, count=counts[c["id"]]) for c in CATEGORIES]


@router.get("/materials")
def materials() -> list[dict[str, str]]:
    return [{"id": k, **v} for k, v in METALS.items()]


@router.get("/products", response_model=ProductPage)
def list_products(
    category: str | None = None,
    metal: str | None = Query(None, description="Metal id, e.g. rose-gold"),
    collection: str | None = None,
    tag: str | None = None,
    q: str | None = Query(None, max_length=80),
    min_price: float | None = Query(None, ge=0),
    max_price: float | None = Query(None, ge=0),
    sort: Sort = "featured",
) -> ProductPage:
    items = list(PRODUCTS)
    if category:
        items = [p for p in items if p.category == category]
    if metal:
        items = [p for p in items if any(v.metal == metal for v in p.variants)]
    if collection:
        items = [p for p in items if p.collection.lower() == collection.lower()]
    if tag:
        items = [p for p in items if tag in p.tags]
    if q:
        items = [p for p in items if _matches(p, q)]
    if min_price is not None:
        items = [p for p in items if p.price >= min_price]
    if max_price is not None:
        items = [p for p in items if p.price <= max_price]

    key = {
        "featured": lambda p: (not p.featured, PRODUCTS.index(p)),
        "price_asc": lambda p: p.price,
        "price_desc": lambda p: -p.price,
        "name": lambda p: p.name,
    }[sort]
    items.sort(key=key)
    return ProductPage(items=items, total=len(items), facets=_facets(items))


@router.get("/products/compare", response_model=CompareResult)
def compare(ids: str = Query(..., description="Comma-separated product ids (2–4)")) -> CompareResult:
    wanted = [i.strip() for i in ids.split(",") if i.strip()]
    if not 2 <= len(wanted) <= 4:
        raise HTTPException(422, "Compare between 2 and 4 products.")
    missing = [i for i in wanted if i not in PRODUCT_INDEX]
    if missing:
        raise HTTPException(404, f"Unknown product(s): {', '.join(missing)}")
    prods = [PRODUCT_INDEX[i] for i in wanted]

    def metals(p: Product) -> str:
        return ", ".join(dict.fromkeys(METALS[v.metal]["label"] for v in p.variants))

    def sizes(p: Product) -> str:
        s = [v.size for v in p.variants if v.size]
        return ", ".join(dict.fromkeys(s)) or "One size"

    rows = [
        CompareRow(attribute="Category", values=[p.category.title() for p in prods]),
        CompareRow(attribute="Collection", values=[p.collection for p in prods]),
        CompareRow(attribute="From", values=[f"${p.price:,.0f}" for p in prods]),
        CompareRow(attribute="Material", values=[p.material for p in prods]),
        CompareRow(attribute="Metals", values=[metals(p) for p in prods]),
        CompareRow(attribute="Sizes", values=[sizes(p) for p in prods]),
        CompareRow(attribute="Key details", values=[" · ".join(p.details[:2]) for p in prods]),
        CompareRow(attribute="Try-on tracking", values=[p.try_on.tracker.title() + " → " + p.try_on.anchor
                                                        for p in prods]),
    ]
    return CompareResult(products=prods, rows=rows)


@router.get("/products/{product_id}", response_model=Product)
def get_product(product_id: str) -> Product:
    p = PRODUCT_INDEX.get(product_id)
    if not p:
        raise HTTPException(404, "Product not found")
    return p


@router.get("/products/{product_id}/related", response_model=list[Product])
def related(product_id: str, limit: int = Query(4, ge=1, le=8)) -> list[Product]:
    p = get_product(product_id)
    same = [o for o in PRODUCTS if o.id != p.id and o.category == p.category]
    other = [o for o in PRODUCTS if o.id != p.id and o.category != p.category and o.collection == p.collection]
    return (same + other)[:limit]
