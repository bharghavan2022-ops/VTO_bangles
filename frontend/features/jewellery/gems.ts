import * as THREE from "three";

/**
 * Procedural gem cuts, normalised to 1 unit across the girdle.
 * Local frame: table faces +Y, girdle in the XZ plane, culet at −Y.
 */
export type Cut = "brilliant" | "oval" | "pear" | "emerald" | "cabochon";

const V = (x: number, y: number) => new THREE.Vector2(x, y);

// Round brilliant proportions: 57% table, 16% crown, 43% pavilion.
const BRILLIANT = [V(0, 0.162), V(0.285, 0.162), V(0.42, 0.075), V(0.5, 0.012), V(0.5, -0.012), V(0.27, -0.2), V(0, -0.43)];
// Step (emerald) cut: stepped crown and pavilion.
const STEP = [V(0, 0.12), V(0.34, 0.12), V(0.44, 0.065), V(0.5, 0.01), V(0.5, -0.015), V(0.4, -0.12), V(0.22, -0.26), V(0, -0.34)];

const geoCache = new Map<Cut, THREE.BufferGeometry>();

export function gemGeometry(cut: Cut): THREE.BufferGeometry {
  const hit = geoCache.get(cut);
  if (hit) return hit;
  let g: THREE.BufferGeometry;
  switch (cut) {
    case "brilliant":
      g = new THREE.LatheGeometry(BRILLIANT, 16);
      break;
    case "oval":
      g = new THREE.LatheGeometry(BRILLIANT, 16).scale(0.74, 1, 1);
      break;
    case "pear": {
      g = new THREE.LatheGeometry(BRILLIANT, 16);
      // Taper the +Z half into a point; the long axis is Z (later mapped to "up" by the caller).
      const p = g.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const z = p.getZ(i);
        const t = Math.max(0, z / 0.5);
        p.setX(i, x * (1 - 0.62 * t * t) * 0.68);
        p.setZ(i, z * 0.95 + 0.12 * t * t);
      }
      g.translate(0, 0, -0.06);
      break;
    }
    case "emerald":
      g = new THREE.LatheGeometry(STEP, 4).rotateY(Math.PI / 4).scale(0.72 * Math.SQRT2, 1, Math.SQRT2);
      break;
    case "cabochon":
      g = new THREE.SphereGeometry(0.5, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.7, 1);
      break;
  }
  g.computeVertexNormals();
  g.computeBoundingSphere();
  geoCache.set(cut, g);
  return g;
}

/** A small prong: a capsule-ish wire between two points. */
export function prong(a: THREE.Vector3, b: THREE.Vector3, radius: number, mat: THREE.Material): THREE.Mesh {
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const ctrl = mid.clone().add(new THREE.Vector3(a.x, 0, a.z).normalize().multiplyScalar(radius * 1.5));
  const curve = new THREE.QuadraticBezierCurve3(a, ctrl, b);
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, radius, 6, false), mat);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.15, 8, 6), mat);
  tip.position.copy(b);
  m.add(tip);
  return m;
}
