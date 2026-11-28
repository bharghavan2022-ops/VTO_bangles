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
  const layouts: [number, number, number, number, number][][] = [
    [[0.1, 0.15, 0.35, 0.6, 1], [0.62, 0.3, 0.12, 0.45, 0.8]],
    [[0.55, 0.1, 0.3, 0.5, 1], [0.12, 0.62, 0.5, 0.1, 0.7]],
    [[0.2, 0.2, 0.6, 0.6, 1]], // top: big overhead softbox
    [[0.4, 0.45, 0.2, 0.1, 0.25]], // bottom: mostly dark
    [[0.15, 0.25, 0.25, 0.5, 1], [0.58, 0.2, 0.25, 0.25, 0.9], [0.6, 0.6, 0.2, 0.15, 0.6]],
    [[0.3, 0.1, 0.4, 0.25, 0.9], [0.05, 0.55, 0.15, 0.35, 0.7]],
  ];
  const faces = layouts.map((panels) => {
    const c = document.createElement("canvas");
    c.width = c.height = S;
    const g = c.getContext("2d")!;
    const grd = g.createLinearGradient(0, 0, 0, S);
    grd.addColorStop(0, "#1b1a19");
    grd.addColorStop(1, "#050505");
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
