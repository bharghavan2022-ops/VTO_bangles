"""Stage 1: fetch reference photos from Wikimedia Commons (polite, resumable).

    backend\\.venv\\Scripts\\python references\\jobs\\fetch_references.py bangles

Reads references/<set>/candidates.json, downloads each file at <=1600 px into
references/<set>/images/, and writes references/<set>/manifest.json with source,
licence and attribution for every image. Already-downloaded files are skipped.
Respects Wikimedia rate limits (descriptive User-Agent, delay, back-off on 429).
"""
from __future__ import annotations

import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

API = "https://commons.wikimedia.org/w/api.php"
UA = "VTO-reference-collector/1.0 (local research; jewellery try-on calibration)"
WIDTH = 1280  # must be one of Wikimedia's standard thumbnail sizes (https://w.wiki/GHai)
DELAY_S = 5.0


def get(url: str, attempts: int = 5) -> bytes:
    for i in range(attempts):
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (429, 503) and i < attempts - 1:
                retry_after = e.headers.get("Retry-After")
                wait = float(retry_after) if retry_after and retry_after.isdigit() else DELAY_S * (2 ** (i + 1))
                print(f"  rate-limited ({e.code}); retrying in {wait:.0f}s")
                time.sleep(wait)
                continue
            raise
    raise RuntimeError("unreachable")


def slug(title: str) -> str:
    stem = re.sub(r"^File:", "", title).rsplit(".", 1)[0]
    return re.sub(r"[^a-z0-9]+", "-", stem.lower()).strip("-")[:60]


def strip_html(s: str | None) -> str:
    return re.sub(r"<[^>]+>", "", s or "").strip()


def main(set_name: str) -> None:
    sys.stdout.reconfigure(line_buffering=True)  # progress shows live when run in the background
    root = Path(__file__).resolve().parent.parent / set_name
    images = root / "images"
    images.mkdir(parents=True, exist_ok=True)
    titles = json.loads((root / "candidates.json").read_text(encoding="utf-8"))["titles"]
    manifest_path = root / "manifest.json"
    manifest = {m["id"]: m for m in json.loads(manifest_path.read_text(encoding="utf-8"))} if manifest_path.exists() else {}

    for title in titles:
        rid = slug(title)
        out = images / f"{rid}.jpg"
        if out.exists() and rid in manifest:
            print(f"skip  {rid}")
            continue
        q = urllib.parse.urlencode({
            "action": "query", "format": "json", "prop": "imageinfo", "titles": title,
            "iiprop": "url|extmetadata|size", "iiurlwidth": WIDTH,
        })
        page = next(iter(json.loads(get(f"{API}?{q}"))["query"]["pages"].values()))
        if "imageinfo" not in page:
            print(f"miss  {title}")
            continue
        ii = page["imageinfo"][0]
        meta = ii.get("extmetadata", {})
        out.write_bytes(get(ii.get("thumburl") or ii["url"]))
        manifest[rid] = {
            "id": rid,
            "file": f"images/{rid}.jpg",
            "title": title,
            "source": ii["descriptionurl"],
            "license": meta.get("LicenseShortName", {}).get("value", ""),
            "license_url": meta.get("LicenseUrl", {}).get("value", ""),
            "author": strip_html(meta.get("Artist", {}).get("value")),
            "original_size": [ii.get("width"), ii.get("height")],
        }
        print(f"ok    {rid}  ({manifest[rid]['license']})")
        manifest_path.write_text(json.dumps(list(manifest.values()), indent=2, ensure_ascii=False), encoding="utf-8")
        time.sleep(DELAY_S)

    manifest_path.write_text(json.dumps(list(manifest.values()), indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\n{len(manifest)} references in {manifest_path}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "bangles")
