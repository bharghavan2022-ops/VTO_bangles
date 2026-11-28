/**
 * Measures the apparent width of a limb (wrist, finger) in the image by scanning outward from
 * its centre along a perpendicular line until the colour stops looking like the sampled skin.
 *
 * This is what makes a bangle fit *this* wrist instead of an "average" one. It works in YCbCr,
 * weighting chroma over luma, so shading across a rounded wrist doesn't read as an edge.
 */
export interface Probe {
  data: Uint8ClampedArray;
  w: number;
  h: number;
  /** image pixels per stage pixel */
  k: number;
  /** stage height (stage space is y-up, image space is y-down) */
  stageH: number;
}

function ycc(d: Uint8ClampedArray, i: number): [number, number, number] {
  const r = d[i], g = d[i + 1], b = d[i + 2];
  return [0.299 * r + 0.587 * g + 0.114 * b, 128 - 0.168736 * r - 0.331264 * g + 0.5 * b, 128 + 0.5 * r - 0.418688 * g - 0.081312 * b];
}

function sample(p: Probe, sx: number, sy: number): [number, number, number] | null {
  const x = Math.round(sx * p.k);
  const y = Math.round((p.stageH - sy) * p.k);
  if (x < 1 || y < 1 || x >= p.w - 1 || y >= p.h - 1) return null;
  // 3×3 box average to suppress noise and skin texture.
  let a = 0, b = 0, c = 0;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const [Y, Cb, Cr] = ycc(p.data, ((y + dy) * p.w + (x + dx)) * 4);
      a += Y; b += Cb; c += Cr;
    }
  return [a / 9, b / 9, c / 9];
}

/**
 * @param cx,cy  limb centre in stage px (y-up)
 * @param dx,dy  unit vector across the limb in stage space
 * @param expectedHalf  expected half-width in stage px (from landmark scale)
 * @returns measured full width in stage px plus `offset`, how far the limb's true centre lies from
 *          (cx, cy) along (dx, dy); or null if the edges weren't found reliably
 */
export function measureWidth(p: Probe, cx: number, cy: number, dx: number, dy: number, expectedHalf: number): { width: number; offset: number } | null {
  // Reference skin colour: centre plus two points a third of the way out.
  const refs = [0, -0.33, 0.33].map((t) => sample(p, cx + dx * t * expectedHalf, cy + dy * t * expectedHalf)).filter(Boolean) as [number, number, number][];
  if (refs.length < 2) return null;
  const ref = [0, 1, 2].map((i) => refs.reduce((s, r) => s + r[i], 0) / refs.length);
  const spread = Math.max(...refs.map((r) => Math.abs(r[1] - ref[1]) + Math.abs(r[2] - ref[2])));
  const thr = Math.max(14, spread * 2.5);
  const step = Math.max(1, expectedHalf / 60);
  const maxT = expectedHalf * 1.9;
  const minT = expectedHalf * 0.45;

  const edge = (side: number): number | null => {
    let run = 0;
    for (let t = minT; t <= maxT; t += step) {
      const s = sample(p, cx + dx * t * side, cy + dy * t * side);
      if (!s) return null; // ran off the image
      // Mostly chroma: the darker rolled-off sides of a finger/wrist are still skin.
      const d = Math.abs(s[1] - ref[1]) + Math.abs(s[2] - ref[2]) + 0.15 * Math.abs(s[0] - ref[0]);
      run = d > thr ? run + 1 : 0;
      if (run >= 3) return t - 2 * step;
    }
    return null;
  };
  const a = edge(1);
  const b = edge(-1);
  if (a === null || b === null) return null;
  // Reject wildly asymmetric hits (an edge found on background clutter rather than skin).
  if (Math.max(a, b) > Math.min(a, b) * 2.2) return null;
  // Asymmetry is real information: the landmark anchor is off the limb's centre by (a − b) / 2.
  return { width: a + b, offset: (a - b) / 2 };
}
