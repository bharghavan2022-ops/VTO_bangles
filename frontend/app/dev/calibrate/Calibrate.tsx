"use client";

import { useEffect, useState } from "react";
import * as THREE from "three";
import type { HandLandmarkerResult } from "@mediapipe/tasks-vision";
import { getLandmarker } from "@/features/tracking/landmarkers";
import { measureWidth } from "@/features/tracking/measure";
import { AnchorSolver } from "@/features/tracking/solvers";

/**
 * Fit-calibration bench (dev only).
 *
 * For each reference photo in /references/bangles (copied by references/jobs/prepare_bench.py)
 * it runs the studio's own hand tracker and wrist-width measurement, then draws two rulers in
 * units of the measured wrist width:
 *   - cyan "across" ruler through the wrist anchor (tick every 0.1 W)
 *   - magenta "along" ruler up the forearm from landmark 0 (tick every 0.1 W)
 * A reviewer reads the real bangle's outer span and centre off these rulers and records them in
 * references/bangles/annotations.json. Results are exposed on window.__bench for the job script.
 */
interface BenchRow {
  id: string;
  W: number;
  H: number;
  detected: boolean;
  handedness?: string;
  wristPx?: number;
  measuredPx?: number | null;
  expectedPx?: number;
  pxPerMm?: number;
  anchor?: [number, number];
  across?: [number, number];
  along?: [number, number];
  landmark0?: [number, number];
}

export default function Calibrate() {
  const [ids, setIds] = useState<string[]>([]);
  const [rows, setRows] = useState<BenchRow[]>([]);
  const [images, setImages] = useState<Record<string, string>>({});

  useEffect(() => {
    fetch("/references/bangles/bench.json").then((r) => r.json()).then((j: { ids: string[] }) => setIds(j.ids));
  }, []);

  useEffect(() => {
    if (!ids.length) return;
    let alive = true;
    (async () => {
      const { lm } = await getLandmarker("hand", "IMAGE");
      const solver = new AnchorSolver();
      const out: BenchRow[] = [];
      const urls: Record<string, string> = {};
      for (const id of ids) {
        const img = new Image();
        img.src = `/references/bangles/${id}.jpg`;
        await img.decode();
        const W = img.naturalWidth, H = img.naturalHeight;
        const c = document.createElement("canvas");
        c.width = W;
        c.height = H;
        const ctx = c.getContext("2d", { willReadFrequently: true })!;
        ctx.drawImage(img, 0, 0);
        const res = lm.detect(c) as HandLandmarkerResult;
        const a = solver.hand(res, W, H, null);
        const row: BenchRow = { id, W, H, detected: !!a };
        if (a?.wrist) {
          const f = a.wrist;
          const across = new THREE.Vector3(1, 0, 0).applyQuaternion(f.quaternion);
          const along = new THREE.Vector3(0, 0, 1).applyQuaternion(f.quaternion);
          const al = Math.hypot(across.x, across.y) || 1;
          const gl = Math.hypot(along.x, along.y) || 1;
          const probe = { data: ctx.getImageData(0, 0, W, H).data, w: W, h: H, k: 1, stageH: H };
          const expected = 54 * f.pxPerMm;
          const measured = measureWidth(probe, f.position.x, f.position.y, across.x / al, across.y / al, expected / 2)?.width ?? null;
          // Rulers use the landmark-predicted wrist width W (from hand breadth/length): unlike a
          // skin scan, bangles covering the wrist can't corrupt it, and the renderer sizes with it.
          const wrist = expected;
          const l0 = res.landmarks[0][0];
          Object.assign(row, {
            handedness: a.handedness,
            wristPx: wrist,
            measuredPx: measured,
            expectedPx: expected,
            pxPerMm: f.pxPerMm,
            anchor: [f.position.x, H - f.position.y],
            across: [across.x / al, -across.y / al],
            along: [along.x / gl, -along.y / gl],
            landmark0: [l0.x * W, l0.y * H],
          });
          drawRulers(ctx, row);
        }
        urls[id] = c.toDataURL("image/jpeg", 0.85);
        out.push(row);
        if (!alive) return;
        setRows([...out]);
        setImages({ ...urls });
      }
      (window as unknown as { __bench?: BenchRow[] }).__bench = out;
    })();
    return () => {
      alive = false;
    };
  }, [ids]);

  return (
    <div className="min-h-screen bg-neutral-950 p-6 text-neutral-100">
      <h1 className="text-xl font-semibold">Bangle fit calibration bench</h1>
      <p className="mt-1 text-sm text-neutral-400">
        Cyan ruler: across the wrist at the anchor. Magenta ruler: along the forearm from landmark 0. Ticks every 0.1 × W, the
        landmark-predicted wrist width (long tick every 0.5).
      </p>
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        {rows.map((r) => (
          <figure key={r.id} id={`ref-${r.id}`} className="rounded-lg bg-neutral-900 p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {images[r.id] && <img src={images[r.id]} alt={r.id} className="w-full" />}
            <figcaption className="mt-2 font-mono text-xs text-neutral-400">
              {r.id} · {r.detected ? `${r.handedness} hand · wrist ${r.wristPx?.toFixed(0)}px (measured ${r.measuredPx?.toFixed(0) ?? "—"}, expected ${r.expectedPx?.toFixed(0)})` : "no hand detected"}
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}

function drawRulers(ctx: CanvasRenderingContext2D, r: BenchRow) {
  const [ax, ay] = r.anchor!;
  const [cx, cy] = r.across!;
  const [gx, gy] = r.along!;
  const [l0x, l0y] = r.landmark0!;
  const w = r.wristPx!;
  const lw = Math.max(2, r.W / 500);
  const ruler = (ox: number, oy: number, dx: number, dy: number, from: number, to: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(ox + dx * from * w, oy + dy * from * w);
    ctx.lineTo(ox + dx * to * w, oy + dy * to * w);
    ctx.stroke();
    ctx.font = `${Math.round(lw * 7)}px monospace`;
    for (let t = Math.ceil(from * 10) / 10; t <= to + 1e-6; t += 0.1) {
      const major = Math.abs(t * 2 - Math.round(t * 2)) < 1e-6;
      const len = (major ? 6 : 3) * lw;
      const px = ox + dx * t * w, py = oy + dy * t * w;
      ctx.beginPath();
      ctx.moveTo(px - dy * len, py + dx * len);
      ctx.lineTo(px + dy * len, py - dx * len);
      ctx.stroke();
      if (major) ctx.fillText(t.toFixed(1), px + dy * len * 1.6, py - dx * len * 1.6);
    }
  };
  ruler(ax, ay, cx, cy, -0.9, 0.9, "#22d3ee");
  ruler(l0x, l0y, gx, gy, -0.3, 1.2, "#e879f9");
  ctx.fillStyle = "#facc15";
  ctx.beginPath();
  ctx.arc(l0x, l0y, lw * 3, 0, Math.PI * 2);
  ctx.fill();
}
