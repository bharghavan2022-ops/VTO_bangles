"""Stage 2b: render each usable reference with a labelled pixel grid, for precise readings.

    backend\\.venv\\Scripts\\python references\\jobs\\review_grid.py bangles

Writes references/<set>/review/<id>.jpg (git-ignored). Grid lines every 50 px of the stored image,
labelled every 100 px, so a reviewer can read wrist width, bangle width and the distance from the
wrist crease in pixels (annotations.json "px" readings) for photos where the hand tracker can't run.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


def main(set_name: str) -> None:
    root = Path(__file__).resolve().parent.parent / set_name
    ann_path = root / "annotations.json"
    ids = None
    if ann_path.exists():
        ids = {a["id"] for a in json.loads(ann_path.read_text(encoding="utf-8"))["references"] if a.get("status") == "usable"}
    out_dir = root / "review"
    out_dir.mkdir(exist_ok=True)
    try:
        font = ImageFont.truetype("arial.ttf", 16)
    except OSError:
        font = ImageFont.load_default()
    for m in json.loads((root / "manifest.json").read_text(encoding="utf-8")):
        if ids is not None and m["id"] not in ids:
            continue
        im = Image.open(root / m["file"]).convert("RGB")
        d = ImageDraw.Draw(im, "RGBA")
        for x in range(0, im.width, 50):
            d.line([(x, 0), (x, im.height)], fill=(0, 255, 255, 110 if x % 100 == 0 else 50), width=1)
            if x % 100 == 0:
                d.text((x + 2, 2), str(x), fill=(0, 255, 255, 255), font=font, stroke_width=2, stroke_fill="black")
        for y in range(0, im.height, 50):
            d.line([(0, y), (im.width, y)], fill=(255, 0, 255, 110 if y % 100 == 0 else 50), width=1)
            if y % 100 == 0:
                d.text((2, y + 2), str(y), fill=(255, 0, 255, 255), font=font, stroke_width=2, stroke_fill="black")
        im.save(out_dir / f"{m['id']}.jpg", quality=88)
        print(f"grid  {m['id']}  {im.width}x{im.height}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "bangles")
