"""Stage 3: publish the usable references to the dev calibration bench.

    backend\\.venv\\Scripts\\python references\\jobs\\prepare_bench.py bangles

Copies every reference marked "usable" in annotations.json to
frontend/public/references/<set>/ (git-ignored) and writes bench.json listing them.
Then open http://localhost:3000/dev/calibrate to run tracking + wrist measurement on them.
"""
from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]


def main(set_name: str) -> None:
    root = REPO / "references" / set_name
    ann = json.loads((root / "annotations.json").read_text(encoding="utf-8"))
    usable = [a["id"] for a in ann["references"] if a.get("status") == "usable"]
    dest = REPO / "frontend" / "public" / "references" / set_name
    if dest.exists():
        shutil.rmtree(dest)
    dest.mkdir(parents=True)
    for rid in usable:
        shutil.copy2(root / "images" / f"{rid}.jpg", dest / f"{rid}.jpg")
    (dest / "bench.json").write_text(json.dumps({"ids": usable}, indent=2), encoding="utf-8")
    print(f"{len(usable)} usable references published to {dest}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "bangles")
