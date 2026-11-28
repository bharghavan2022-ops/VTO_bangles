import io
import uuid

import pytest
from fastapi.testclient import TestClient
from PIL import Image


@pytest.fixture()
def client(tmp_path, monkeypatch):
    from app import db

    monkeypatch.setattr(db, "DATA_DIR", tmp_path)
    monkeypatch.setattr(db, "LOOKS_DIR", tmp_path / "looks")
    monkeypatch.setattr(db, "DB_PATH", tmp_path / "t.sqlite3")
    monkeypatch.setenv("VTO_STORE", "sqlite")  # never touch the real Supabase project from tests
    from app import store
    from app.main import create_app

    store.reset_store()

    with TestClient(create_app()) as c:
        yield c


def test_catalogue_has_two_plus_products_per_category(client):
    cats = client.get("/api/categories").json()
    assert {c["id"] for c in cats} == {"bangles", "earrings", "necklaces", "rings"}
    assert all(c["count"] >= 2 for c in cats)


def test_filters_search_sort(client):
    r = client.get("/api/products", params={"category": "rings", "sort": "price_asc"}).json()
    prices = [p["price"] for p in r["items"]]
    assert r["total"] == 3 and prices == sorted(prices)
    assert client.get("/api/products", params={"q": "sapphire"}).json()["items"][0]["id"] == "er-rosee"
    assert all(any(v["metal"] == "platinum" for v in p["variants"])
               for p in client.get("/api/products", params={"metal": "platinum"}).json()["items"])
    assert client.get("/api/products", params={"max_price": 2000}).json()["total"] == 1


def test_product_detail_and_tryon_block(client):
    p = client.get("/api/products/bg-celeste").json()
    assert p["try_on"]["tracker"] == "hand" and p["try_on"]["anchor"] == "wrist"
    assert p["try_on"]["model"]["spec"]["innerDiameterMm"] > 50
    assert p["demo"] is True
    assert client.get("/api/products/nope").status_code == 404


def test_compare(client):
    r = client.get("/api/products/compare", params={"ids": "rg-halo,rg-promesse"}).json()
    assert len(r["products"]) == 2 and all(len(row["values"]) == 2 for row in r["rows"])
    assert client.get("/api/products/compare", params={"ids": "rg-halo"}).status_code == 422


def test_favourites_roundtrip(client):
    h = {"X-Client-Id": str(uuid.uuid4())}
    assert client.put("/api/favourites/rg-halo", headers=h).json()["product_ids"] == ["rg-halo"]
    client.put("/api/favourites/nk-etoile", headers=h)
    assert client.delete("/api/favourites/rg-halo", headers=h).json()["product_ids"] == ["nk-etoile"]
    assert client.get("/api/favourites", headers={"X-Client-Id": "bad"}).status_code == 400


def _png() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 48), (200, 150, 120)).save(buf, "PNG")
    return buf.getvalue()


def test_looks_require_consent_and_can_be_deleted(client):
    files = {"image": ("look.png", _png(), "image/png")}
    assert client.post("/api/looks", files=files, data={"consent": "false"}).status_code == 400
    r = client.post("/api/looks", files=files, data={"consent": "true", "product_ids": "rg-halo,evil"})
    assert r.status_code == 201
    look = r.json()
    info = client.get(f"/api/looks/{look['id']}").json()
    assert info["product_ids"] == ["rg-halo"]
    img = client.get(f"/api/looks/{look['id']}/image")
    assert img.headers["content-type"] == "image/jpeg"
    assert client.delete(f"/api/looks/{look['id']}", params={"token": "wrong"}).status_code == 403
    assert client.delete(f"/api/looks/{look['id']}", params={"token": look["delete_token"]}).status_code == 204
    assert client.get(f"/api/looks/{look['id']}").status_code == 404


def test_looks_reject_non_images(client):
    files = {"image": ("x.png", b"not an image", "image/png")}
    assert client.post("/api/looks", files=files, data={"consent": "true"}).status_code == 415


def test_capabilities_are_honest(client):
    caps = client.get("/api/capabilities").json()
    statuses = {c["status"] for c in caps}
    assert {"functional", "simulated", "awaiting-assets"} <= statuses
