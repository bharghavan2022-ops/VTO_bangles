"""Stage 2: build a numbered contact sheet of all fetched references for review.

    backend\\.venv\\Scripts\\python references\\jobs\\contact_sheet.py bangles

Writes references/<set>/contact_sheet.jpg. The reviewer then marks each id as "usable" or
"rejected" (with a reason) in references/<set>/annotations.json.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

CELL = 360
COLS = 4


def main(set_name: str) -> None:
    root = Path(__file__).resolve().parent.parent / set_name
    manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8"))
    rows = (len(manifest) + COLS - 1) // COLS
    sheet = Image.new("RGB", (COLS * CELL, rows * (CELL + 28)), "white")
    draw = ImageDraw.Draw(sheet)
    try:
        font = ImageFont.truetype("arial.ttf", 15)
    except OSError:
        font = ImageFont.load_default()
    for i, m in enumerate(manifest):
        im = Image.open(root / m["file"]).convert("RGB")
        im.thumbnail((CELL - 8, CELL - 8))
        x, y = (i % COLS) * CELL, (i // COLS) * (CELL + 28)
        sheet.paste(im, (x + (CELL - im.width) // 2, y + (CELL - im.height) // 2))
        draw.text((x + 6, y + CELL + 4), f"{i:02d} {m['id'][:40]}", fill="black", font=font)
    out = root / "contact_sheet.jpg"
    sheet.save(out, quality=85)
    print(f"{len(manifest)} references -> {out}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "bangles")
