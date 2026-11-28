import * as THREE from "three";

/**
 * High-contrast "softbox" environment for gemstones. Real diamonds read as diamonds because of
 * total internal reflection: hard black/white facet contrast. Real-time transmission can't do TIR,
 * so gems reflect this dark studio with bright light panels instead. The renderer PMREM-filters
 * it automatically.
 */
let env: THREE.CubeTexture | null = null;

export function gemEnvironment(): THREE.CubeTexture | null {
  if (typeof document === "undefined") return null;
  if (env) return env;
  const S = 256;
  // Panel layouts per cube face: [x, y, w, h, brightness]
  // Generous softboxes on a mid-grey studio: enough dark for facet contrast, enough light that
  // a stone reads as a bright diamond, not black onyx.
  const layouts: [number, number, number, number, number][][] = [
    [[0.05, 0.1, 0.45, 0.7, 1], [0.6, 0.25, 0.3, 0.5, 0.9]],
    [[0.45, 0.05, 0.45, 0.6, 1], [0.05, 0.6, 0.6, 0.2, 0.85]],
    [[0.1, 0.1, 0.8, 0.8, 1]], // top: big overhead softbox
    [[0.3, 0.35, 0.4, 0.3, 0.5]], // bottom: dimmer bounce
    [[0.1, 0.15, 0.35, 0.6, 1], [0.55, 0.15, 0.35, 0.35, 0.95], [0.55, 0.6, 0.35, 0.25, 0.8]],
    [[0.2, 0.05, 0.6, 0.35, 0.95], [0.05, 0.5, 0.25, 0.4, 0.85], [0.6, 0.55, 0.3, 0.35, 0.8]],
  ];
  const faces = layouts.map((panels) => {
    const c = document.createElement("canvas");
    c.width = c.height = S;
    const g = c.getContext("2d")!;
    const grd = g.createLinearGradient(0, 0, 0, S);
    grd.addColorStop(0, "#4a4846");
    grd.addColorStop(1, "#191817");
    g.fillStyle = grd;
    g.fillRect(0, 0, S, S);
    for (const [x, y, w, h, b] of panels) {
      const v = Math.round(255 * b);
      g.fillStyle = `rgb(${v},${v},${Math.round(v * 0.97)})`;
      g.shadowColor = "white";
      g.shadowBlur = 18;
      g.fillRect(x * S, y * S, w * S, h * S);
    }
    return c;
  });
  env = new THREE.CubeTexture(faces);
  env.colorSpace = THREE.SRGBColorSpace;
  env.needsUpdate = true;
  return env;
}
