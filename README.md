# Maison Lumière: Virtual Jewellery Try-On

A working virtual try-on for bangles, rings, earrings and necklaces. It uses on-device computer vision
(MediaPipe) and real-time 3D rendering (Three.js), and comes with a catalogue backend (FastAPI).

> **Demo content.** The brand, products, prices and imagery are fictional. Product images are live renders of
> procedural 3D models, not photographs.

## Run it

You need two terminals. Node isn't on this machine's PATH, so a verified portable Node LTS lives in `.tools/node`.

```powershell
# 1) API: http://localhost:8000 (interactive docs at /docs)
.\backend\run.ps1
```

```powershell
# 2) Web: http://localhost:3000
$env:PATH = "$PWD\.tools\node;$env:PATH"; cd frontend; npm run dev
```

Open http://localhost:3000, pick a piece, then choose **Try it on**.

**Phones:** camera access needs HTTPS or `localhost`. To test on a phone, serve the frontend over HTTPS (for example
`npx next dev --experimental-https`) and open `https://<your-PC-IP>:3000`. The API URL defaults to the same host on port 8000.
You can override it with `NEXT_PUBLIC_API_URL`.

## Supabase

The API stores the catalogue, favourites and consented shared looks in Supabase Postgres
(project `nypwpaeopuquzwuszooh`). It connects server-side only. Every table has Row Level Security on
with no policies, so the browser's publishable key can't read or write anything.

```powershell
Copy-Item backend\.env.example backend\.env   # then fill in SUPABASE_DB_URL
backend\.venv\Scripts\python backend\supabase\seed.py   # applies schema.sql + seeds 12 products (idempotent)
```

If `SUPABASE_DB_URL` isn't set, the API falls back to a local SQLite file, which is what the tests always use.

## What's where

```
backend/                 FastAPI + SQLite
  app/catalog.py         12 demo products (3 per category), millimetre model specs per product
  app/routers/           products (filter/search/sort/compare/related), favourites, looks, capabilities
  tests/                 pytest suite (8 tests)
frontend/                Next.js 16 · React 19 · TypeScript · Tailwind 4 · Motion · three · MediaPipe Tasks
  features/camera/       getUserMedia lifecycle, switching, permission states
  features/tracking/     lazy landmarker loading, One-Euro smoothing, anchor solvers (hand/face/pose)
  features/jewellery/    procedural geometry (bangle/ring/earring/necklace), PBR metals, gem cuts, gem env
  features/render/       TryOnRenderer (occluders, lighting adaptation, before/after, capture), studio renders
  features/tryon/        Studio UI: privacy gate, rail, adjust panel, capture/share sheet, session controller
  app/(shop)/            home, collection, product, compare, favourites, about, shared look
  app/try-on/            full-screen studio (client-only)
docs/FEASIBILITY.md      Phase 1–3 analysis: per-category tracking/rendering decisions
```

## Status: what's real

| Area | Status |
|---|---|
| Live camera, front/rear switching, permission and error states, camera stop on exit | **Functional** |
| Landmark detection: Hand (21 pts), Face (478 pts), Pose (33 pts), on-device, GPU with CPU fallback | **Functional** |
| 3D jewellery that follows the wrist, finger, earlobes and neck, with One-Euro smoothing | **Functional** |
| Occlusion of the back of bangles/rings/necklaces (depth-only proxy cylinders) | **Functional (approximate)** |
| Product switching without restarting the camera; layering up to 3 bangles plus a ring | **Functional** |
| Scale / slide / rotate / move (sliders, drag, pinch, wheel), before/after split, capture, save, Web Share | **Functional** |
| Photo upload mode with automatic landmarks and a manual-placement fallback | **Functional** |
| Consented share links (re-encoded, metadata stripped, 7-day expiry, deletable) | **Functional** |
| Physical size / fit | **Simulated**: scale comes from average body proportions, not measurement |
| Earlobe position | **Simulated**: estimated from the jaw contour (no ear landmarks exist) |
| Lighting match | **Simulated**: global exposure/tint from the camera; no cast shadows on skin |
| Product photography, CAD-accurate GLB models | **Awaiting real assets**: the `model.kind: "gltf"` path is in the schema |
| Hair / hand-over-ear occlusion, neck segmentation | **Needs more model work** |

The same matrix is served from `GET /api/capabilities` and shown at `/about`.

## Testing done so far

- Backend: `pytest` passes 8/8 (catalogue, filters, compare, favourites, consented looks, image validation).
- Frontend: `tsc` and `eslint` are clean.
- In-browser (desktop and 375 px mobile): catalogue, filters, product 3D viewer, compare/favourites, studio gate, photo mode across
  all four categories (hand/face/pose models download and run), drag, metal/size switching, capture, and the share-link
  round trip. Those runs used synthetic images, so they exercised the **manual-placement fallback**.
- **Not yet verified:** live webcam tracking accuracy on real hands, faces and necklines, Android/iPhone cameras, lighting
  conditions, skin tones, wrist sizes, or head angles. These need a person in front of a camera. Use the
  "Show tracking points and performance" toggle in the studio's adjust panel to see landmarks, FPS and inference time. If a ring
  stone shows on the palm side, use "Show on the other side of the hand".
