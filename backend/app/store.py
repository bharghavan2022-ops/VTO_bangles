"""Persistence backends: Supabase Postgres (direct connection) or local SQLite.

Supabase is used when SUPABASE_DB_URL is set in backend/.env. The connection lives only on the
server, and the browser never talks to the database. All tables have RLS enabled with no
policies, so the publishable key can't read them either. Without SUPABASE_DB_URL (and in tests)
the API falls back to a local SQLite file.
"""
from __future__ import annotations

import json
import os
import ssl
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Protocol
from urllib.parse import unquote, urlparse

from . import db

SCHEMA_SQL = Path(__file__).resolve().parent.parent / "supabase" / "schema.sql"


def load_env(path: Path = Path(__file__).resolve().parent.parent / ".env") -> None:
    """Minimal .env loader (KEY=VALUE lines); real environment variables win."""
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


class Store(Protocol):
    name: str

    def list_favourites(self, cid: str) -> list[str]: ...
    def add_favourite(self, cid: str, pid: str) -> None: ...
    def remove_favourite(self, cid: str, pid: str) -> None: ...
    def create_look(self, look_id: str, token: str, product_ids: list[str], created: str, expires: str, jpeg: bytes) -> None: ...
    def get_look(self, look_id: str) -> dict[str, Any] | None: ...
    def get_look_image(self, look_id: str) -> bytes | None: ...
    def delete_look(self, look_id: str) -> None: ...
    def purge_expired(self) -> int: ...
    def load_products(self) -> list[dict[str, Any]] | None: ...


class SQLiteStore:
    name = "sqlite"

    def __init__(self) -> None:
        db.init()

    def list_favourites(self, cid: str) -> list[str]:
        with db.connect() as c:
            rows = c.execute("SELECT product_id FROM favourites WHERE client_id=? ORDER BY created_at", (cid,)).fetchall()
        return [r["product_id"] for r in rows]

    def add_favourite(self, cid: str, pid: str) -> None:
        with db.connect() as c:
            c.execute("INSERT OR IGNORE INTO favourites(client_id, product_id) VALUES (?, ?)", (cid, pid))

    def remove_favourite(self, cid: str, pid: str) -> None:
        with db.connect() as c:
            c.execute("DELETE FROM favourites WHERE client_id=? AND product_id=?", (cid, pid))

    def create_look(self, look_id, token, product_ids, created, expires, jpeg) -> None:
        (db.LOOKS_DIR / f"{look_id}.jpg").write_bytes(jpeg)
        with db.connect() as c:
            c.execute("INSERT INTO looks(id, delete_token, product_ids, created_at, expires_at) VALUES (?,?,?,?,?)",
                      (look_id, token, ",".join(product_ids), created, expires))

    def get_look(self, look_id: str):
        with db.connect() as c:
            row = c.execute("SELECT * FROM looks WHERE id=?", (look_id,)).fetchone()
        if not row:
            return None
        return {**dict(row), "product_ids": [i for i in row["product_ids"].split(",") if i]}

    def get_look_image(self, look_id: str):
        p = db.LOOKS_DIR / f"{look_id}.jpg"
        return p.read_bytes() if p.exists() else None

    def delete_look(self, look_id: str) -> None:
        (db.LOOKS_DIR / f"{look_id}.jpg").unlink(missing_ok=True)
        with db.connect() as c:
            c.execute("DELETE FROM looks WHERE id=?", (look_id,))

    def purge_expired(self) -> int:
        now = _now()
        with db.connect() as c:
            ids = [r["id"] for r in c.execute("SELECT id FROM looks WHERE expires_at < ?", (now,)).fetchall()]
        for i in ids:
            self.delete_look(i)
        return len(ids)

    def load_products(self):
        return None  # the in-code catalogue is the source of truth locally


class PostgresStore:
    """Supabase Postgres over a single TLS connection, serialised with a lock and auto-reconnected."""

    name = "supabase"

    def __init__(self, dsn: str) -> None:
        u = urlparse(dsn)
        ca = os.environ.get("SUPABASE_DB_CA")  # path to Supabase's root CA (Dashboard → Database → SSL)
        if ca:
            ctx = ssl.create_default_context(cafile=ca)  # verify-full
        else:
            # Equivalent to libpq sslmode=require (Supabase's default): encrypted, CA not verified,
            # because Supabase certificates chain to Supabase's own root CA.
            ctx = ssl.create_default_context()
            ctx.check_hostname = False
            ctx.verify_mode = ssl.CERT_NONE
        self._kw = dict(user=unquote(u.username or "postgres"), password=unquote(u.password or ""),
                        host=u.hostname, port=u.port or 5432, database=(u.path or "/postgres").lstrip("/") or "postgres",
                        ssl_context=ctx, timeout=20)
        self._conn = None
        self._lock = threading.Lock()

    def _run(self, sql: str, **params: Any) -> list[list[Any]]:
        import pg8000.native

        with self._lock:
            for attempt in (1, 2):
                try:
                    if self._conn is None:
                        self._conn = pg8000.native.Connection(**self._kw)
                    return self._conn.run(sql, **params) or []
                except (pg8000.native.InterfaceError, OSError):
                    self._conn = None  # dropped connection: reconnect once
                    if attempt == 2:
                        raise
        return []

    def apply_schema(self) -> None:
        sql = SCHEMA_SQL.read_text(encoding="utf-8")
        for stmt in (s.strip() for s in sql.split(";")):
            body = "\n".join(line for line in stmt.splitlines() if not line.strip().startswith("--")).strip()
            if body:
                self._run(body)

    # favourites
    def list_favourites(self, cid: str) -> list[str]:
        rows = self._run("select product_id from favourites where client_id = cast(:c as uuid) order by created_at", c=cid)
        return [r[0] for r in rows]

    def add_favourite(self, cid: str, pid: str) -> None:
        self._run("insert into favourites(client_id, product_id) values (cast(:c as uuid), :p) on conflict do nothing", c=cid, p=pid)

    def remove_favourite(self, cid: str, pid: str) -> None:
        self._run("delete from favourites where client_id = cast(:c as uuid) and product_id = :p", c=cid, p=pid)

    # looks
    def create_look(self, look_id, token, product_ids, created, expires, jpeg) -> None:
        self._run("insert into looks(id, delete_token, product_ids, created_at, expires_at) "
                  "values (:i, :t, cast(:p as text[]), cast(:c as timestamptz), cast(:e as timestamptz))",
                  i=look_id, t=token, p=product_ids, c=created, e=expires)
        self._run("insert into look_images(look_id, jpeg) values (:i, :j)", i=look_id, j=jpeg)

    def get_look(self, look_id: str):
        rows = self._run("select id, delete_token, product_ids, created_at, expires_at from looks where id = :i", i=look_id)
        if not rows:
            return None
        i, t, p, c, e = rows[0]
        return {"id": i, "delete_token": t, "product_ids": list(p or []), "created_at": c.isoformat(), "expires_at": e.isoformat()}

    def get_look_image(self, look_id: str):
        rows = self._run("select jpeg from look_images where look_id = :i", i=look_id)
        return bytes(rows[0][0]) if rows else None

    def delete_look(self, look_id: str) -> None:
        self._run("delete from looks where id = :i", i=look_id)  # cascades to look_images

    def purge_expired(self) -> int:
        return len(self._run("delete from looks where expires_at < now() returning id"))

    # catalogue
    def load_products(self):
        rows = self._run("select data from products order by sort_order")
        return [r[0] if isinstance(r[0], dict) else json.loads(r[0]) for r in rows] or None

    def upsert_products(self, rows: list[dict[str, Any]]) -> None:
        for r in rows:
            self._run("insert into products(id, category, price, featured, sort_order, data, updated_at) "
                      "values (:id, :category, :price, :featured, :sort_order, cast(:data as jsonb), now()) "
                      "on conflict (id) do update set category = excluded.category, price = excluded.price, "
                      "featured = excluded.featured, sort_order = excluded.sort_order, data = excluded.data, updated_at = now()",
                      **{**r, "data": json.dumps(r["data"])})


_store: Store | None = None


def get_store() -> Store:
    global _store
    if _store is None:
        load_env()
        dsn = os.environ.get("SUPABASE_DB_URL")
        _store = PostgresStore(dsn) if dsn and os.environ.get("VTO_STORE") != "sqlite" else SQLiteStore()
    return _store


def reset_store() -> None:
    global _store
    _store = None
