"""Tiny SQLite persistence layer for favourites and consented shared looks."""
from __future__ import annotations

import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

DATA_DIR = Path(os.environ.get("VTO_DATA_DIR", Path(__file__).resolve().parent.parent / "data"))
LOOKS_DIR = DATA_DIR / "looks"
DB_PATH = DATA_DIR / "vto.sqlite3"

SCHEMA = """
CREATE TABLE IF NOT EXISTS favourites (
    client_id  TEXT NOT NULL,
    product_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (client_id, product_id)
);
CREATE TABLE IF NOT EXISTS looks (
    id           TEXT PRIMARY KEY,
    delete_token TEXT NOT NULL,
    product_ids  TEXT NOT NULL,
    created_at   TEXT NOT NULL,
    expires_at   TEXT NOT NULL
);
"""


def init() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    LOOKS_DIR.mkdir(parents=True, exist_ok=True)
    with connect() as c:
        c.executescript(SCHEMA)


@contextmanager
def connect() -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()
