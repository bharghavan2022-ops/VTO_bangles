"""Stage 5: turn reviewed fit readings into calibration constants for the renderer.

    backend\\.venv\\Scripts\\python references\\jobs\\compute_calibration.py bangles

Inputs (references/<set>/annotations.json, one entry per reference):
  status     usable | qualitative | design | rejected
  fit        single | stack     (single bangles are worn closer; stacks looser, against the hand)
  readings   first entry = the bangle nearest the hand, either
             bench:  span [left, right], center_along, tube   in W (landmark-predicted wrist width)
             grid:   px {wrist, bangle_outer, center_from_crease?, tube?}   in visible-wrist pixels
  _visible_to_W  factor converting visible-wrist units to W (skin-measured / landmark-predicted width
                 on bare wrists), so grid readings can join the bench readings

Outputs:
  frontend/features/render/bangle-calibration.json   per-style constants the renderer imports
  references/<set>/REPORT.md                          per-reference table + summary statistics
"""
from __future__ import annotations

import json
import statistics as st
import sys
from datetime import date
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
DEFAULTS = {"single": {"outerToWrist": 1.3, "centerAlongWrist": 0.17}, "stack": {"outerToWrist": 1.45, "centerAlongWrist": 0.06}}


def q(xs: list[float], p: float) -> float:
    xs = sorted(xs)
    k = (len(xs) - 1) * p
    lo, hi = int(k), min(int(k) + 1, len(xs) - 1)
    return xs[lo] + (xs[hi] - xs[lo]) * (k - lo)


def summarise(vals: list[float], fallback: float) -> dict:
    if not vals:
        return {"median": fallback, "iqr": None, "n": 0}
    return {"median": round(st.median(vals), 3), "iqr": [round(q(vals, 0.25), 3), round(q(vals, 0.75), 3)] if len(vals) > 1 else None, "n": len(vals)}


def main(set_name: str) -> None:
    root = REPO / "references" / set_name
    ann = json.loads((root / "annotations.json").read_text(encoding="utf-8"))
    k = float(ann.get("_visible_to_W", {}).get("value", 0.9))
    bench_path = root / "bench_results.json"
    bench = {b["id"]: b for b in json.loads(bench_path.read_text(encoding="utf-8"))} if bench_path.exists() else {}
    manifest = {m["id"]: m for m in json.loads((root / "manifest.json").read_text(encoding="utf-8"))}

    # "visible": grid readings kept in visible-wrist units (unconverted). The renderer uses this ratio
    # directly when it sizes from the skin-measured wrist, avoiding the generic visible→W factor.
    data = {s: {"outer": [], "along": [], "tube": [], "visible": []} for s in ("single", "stack")}
    rows = []
    for a in ann["references"]:
        r = (a.get("readings") or [None])[0]
        style = a.get("fit", "single")
        if a.get("status") != "usable" or not r:
            rows.append((a["id"], a.get("status"), "", a.get("reason") or "no reading", None, None, None))
            continue
        if "px" in r:
            p = r["px"]
            o = p["bangle_outer"] / p["wrist"] * k
            al = p["center_from_crease"] / p["wrist"] * k if p.get("center_from_crease") is not None else None
            tb = p["tube"] / p["wrist"] * k if p.get("tube") else None
            method = "grid→W"
        elif bench.get(a["id"], {}).get("detected"):
            o, al, tb = r["span"][1] - r["span"][0], r.get("center_along"), r.get("tube")
            method = "bench"
        else:
            rows.append((a["id"], "usable", style, "no hand detected and no grid reading", None, None, None))
            continue
        d = data[style]
        if method == "grid→W":
            d["visible"].append(o / k)
        d["outer"].append(o)
        if al is not None:
            d["along"].append(al)
        if tb:
            d["tube"].append(tb)
        rows.append((a["id"], f"measured ({method})", style, a.get("view", ""), o, al, tb))

    cal: dict = {
        "source": f"references/{set_name}",
        "generated": date.today().isoformat(),
        "unit": "W = landmark-predicted wrist width (54 mm × px/mm at the wrist anchor)",
        "visibleToW": k,
    }
    for style, d in data.items():
        o, al, tb = summarise(d["outer"], DEFAULTS[style]["outerToWrist"]), summarise(d["along"], DEFAULTS[style]["centerAlongWrist"]), summarise(d["tube"], 0)
        cal[style] = {
            "outerToWrist": o["median"], "outerIQR": o["iqr"], "n": o["n"],
            "centerAlongWrist": al["median"], "alongIQR": al["iqr"], "nAlong": al["n"],
            "tubeToWrist": tb["median"] or None,
            "outerToVisible": round(st.median(d["visible"]), 3) if d["visible"] else None,
            "nVisible": len(d["visible"]),
        }
    out = REPO / "frontend" / "features" / "render" / "bangle-calibration.json"
    out.write_text(json.dumps(cal, indent=2) + "\n", encoding="utf-8")

    fmt = lambda v: f"{v:.2f}" if isinstance(v, (int, float)) else "—"
    iqr = lambda v: f"{v[0]}–{v[1]}" if v else "n/a"
    lines = [
        f"# Bangle fit calibration report: {set_name}",
        "",
        f"Generated {cal['generated']}. Lengths are in **W**, the wrist width predicted from the hand's landmarks",
        "(knuckle breadth and hand length). The renderer sizes bangles in the same unit, and bangles covering the",
        f"wrist can't corrupt it. Grid readings (no detectable hand) are converted with visible→W = {k}.",
        "",
        "| Style | Outer width / W | IQR | n | Outer / visible wrist | n | Centre along forearm / W | IQR | n |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    for style in ("single", "stack"):
        c = cal[style]
        lines.append(f"| {style} | **{c['outerToWrist']}** | {iqr(c['outerIQR'])} | {c['n']} | {c['outerToVisible'] or '—'} | {c['nVisible']} | **{c['centerAlongWrist']}** | {iqr(c['alongIQR'])} | {c['nAlong']} |")
    lines += [
        "",
        "Styles with n = 0 use the built-in default for that value.",
        "",
        "## Per reference",
        "",
        "| Reference | Status | Style | View / reason | Outer / W | Centre / W | Tube / W | Licence |",
        "|---|---|---|---|---|---|---|---|",
    ]
    for rid, status, style, note, o, al, tb in rows:
        m = manifest.get(rid, {})
        lines.append(f"| [{rid}]({m.get('source', '')}) | {status} | {style} | {note} | {fmt(o)} | {fmt(al)} | {fmt(tb)} | {m.get('license', '')} |")
    (root / "REPORT.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(json.dumps(cal, indent=2))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "bangles")
