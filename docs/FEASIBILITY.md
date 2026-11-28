# Maison Lumière VTO: Feasibility & Architecture (Phases 1–3)

> Demo brand. All products, prices and imagery here are **demonstration content**.

## 1. Category-by-category feasibility

| Category | Tracking source | Landmarks used | Scale reference | Orientation | Occlusion | Verdict |
|---|---|---|---|---|---|---|
| Bangles / bracelets | MediaPipe **Hand Landmarker** (21 pts, VIDEO mode) | 0 (wrist), 5/9/17 (MCPs) | Index–pinky MCP breadth ≈ 68 mm (population avg.) | Forearm axis = 9→0 extended; palm normal = (5−0)×(17−0) | Depth-only **wrist cylinder occluder** hides the back half of the bangle | **Feasible.** True 3D torus around a proxy forearm. No forearm landmarks exist, so the axis is extrapolated from the hand. |
| Rings | Hand Landmarker | MCP/PIP of chosen finger (5–6, 9–10, 13–14, 17–18) | Same hand px/mm | Finger axis = MCP→PIP | Depth-only **finger cylinder occluder** | **Feasible.** Good at front/back views; edge-on views lose accuracy. Palm vs. back-of-hand uses handedness (manual flip available). |
| Earrings | MediaPipe **Face Landmarker** (478 pts + head-pose matrix) | Jaw/ear contour 93/132 (right), 323/361 (left), 234/454 width | Face width 234↔454 ≈ 140 mm | Yaw/roll from transformation matrix; drops hang with gravity + spring swing | Far ear hidden when yaw > ~22° | **Feasible with limits.** Face Landmarker has no ear landmarks: lobes are **estimated** from the face contour. Hair occlusion isn't modelled. |
| Necklaces | MediaPipe **Pose Landmarker** (33 pts) | 11/12 shoulders, 9/10 mouth, 0 nose | Shoulder span ≈ 360 mm | Roll from shoulder line; yaw from shoulder depth delta | Chain drawn as a front arc only (the back of the neck is never drawn) | **Feasible.** The neck base and chin are inferred. A segmentation-based neck occluder is future work. |

### Rendering technique decision

* **No real product GLB/photo assets were supplied.** Flat PNG overlays can't rotate with a wrist, and they'd look pasted on, which the brief rules out.
* **Decision:** jewellery is generated as **procedural 3D geometry** in Three.js, built from real millimetre specs (inner diameter, band width, stone size) and rendered with PBR metals (gold / rose gold / white gold / silver / platinum) and refractive faceted gems (IOR 2.42 diamond with dispersion, coloured stones with attenuation). The lighting comes from an image-based environment, and its intensity and tint are adapted to the camera's measured brightness.
* **GLB path:** the asset schema already accepts `model.kind = "gltf"` with a URL. Real photogrammetry or CAD exports drop in without code changes to tracking.
* The camera is orthographic in video-pixel space, which matches MediaPipe's weak-perspective landmark output. Depth comes from landmark `z`.

## 2. Honesty matrix (also served at `GET /api/capabilities`)

* **Fully functional:** live camera, front/rear switching, real landmark detection (hand/face/pose), 3D placement that follows movement, product switching without restarting the camera, layered bangles, scale/position/rotation adjustment, before/after, capture, download, Web Share, photo upload mode, catalogue/search/filter/compare/favourites.
* **Simulated / approximate:** physical size (it's derived from population-average body proportions, **not** a fit measurement), earlobe position (estimated, since there's no ear landmark), forearm axis, neck geometry, lighting match (global, not per-pixel).
* **Awaiting real product assets:** product photography, CAD-accurate GLB models, real SKUs and prices.
* **Needs more model work:** hair/hand-over-ear occlusion, neck segmentation occluder, a metric size recommendation (needs a reference object or depth camera), shadows cast onto skin.

## 3. User journey

Catalogue → (filter / search / favourite / compare) → Product detail (3D studio view, variants) → **Try It On** → Studio:
1. Privacy sheet explains why the camera is needed, that processing is on-device, and that nothing is uploaded. The user chooses **Use camera** or **Upload photo**.
2. Permission is requested only after that click. A denial shows guidance and offers the photo mode.
3. Live view: the tracking status pill, lighting hints, a product rail (switching keeps the stream alive), and an adjust sheet.
4. Capture → preview sheet → Download / Share (Web Share API) / **optional** "Create share link" (explicit consent → backend). The image is re-encoded with metadata stripped and expires after 7 days.
5. Exit stops every media track.

## 4. Architecture

```
backend/ (FastAPI)
  app/catalog.py        demo catalogue (12 products, 3 per category)
  app/routers/*.py      products, categories, compare, favourites, looks, capabilities
  app/db.py             SQLite (favourites, looks)
frontend/ (Next.js + TS + Tailwind + Framer Motion + three + @mediapipe/tasks-vision)
  lib/api.ts, lib/types.ts
  features/camera/      getUserMedia lifecycle, switching, permissions
  features/tracking/    landmarker loading, One-Euro smoothing, anchor solvers per category
  features/jewellery/   materials, gem cutter, builders: bangle / ring / earring / necklace
  features/render/      TryOnRenderer (scene, occluders, lighting adaptation, capture)
  features/tryon/       Studio UI: rail, controls, status, capture sheet, photo mode
  components/           catalogue, product cards, 3D product viewer, header
```
