"""Apply supabase/schema.sql and seed/refresh the catalogue from app/catalog.py (idempotent).

    backend\\.venv\\Scripts\\python backend\\supabase\\seed.py
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.catalog import PRODUCTS  # noqa: E402
from app.store import PostgresStore, get_store  # noqa: E402

store = get_store()
if not isinstance(store, PostgresStore):
    sys.exit("SUPABASE_DB_URL is not set in backend/.env")

store.apply_schema()
rows = [
    {"id": p.id, "category": p.category, "price": p.price, "featured": p.featured, "sort_order": i,
     "data": p.model_dump(mode="json")}
    for i, p in enumerate(PRODUCTS)
]
store.upsert_products(rows)
tables = store._run("select table_name from information_schema.tables where table_schema='public' order by 1")
rls = store._run("select relname, relrowsecurity from pg_class where relnamespace='public'::regnamespace and relkind='r' order by 1")
print("tables:", [t[0] for t in tables])
print("RLS:", {r[0]: r[1] for r in rls})
print("products in DB:", store._run("select count(*) from products")[0][0])
