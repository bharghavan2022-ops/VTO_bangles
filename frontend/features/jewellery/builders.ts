import * as THREE from "three";
import type { BangleSpec, EarringSpec, MetalId, ModelSpec, NecklaceSpec, RingSpec } from "@/lib/types";
import { gemGeometry, prong, type Cut } from "./gems";
import { gemMaterial, metalMaterial, type Quality } from "./materials";

/**
 * Procedural jewellery in MILLIMETRES.
 *
 * Local frames (the tracking layer maps them onto the body):
 *  - bangle / ring: band in the XY plane, axis = +Z (along the forearm / finger), +Y = back of the hand.
 *  - earring: origin = piercing point, +Y up, +Z toward the viewer, hangs along −Y.
 *  - necklace: origin = neck base (suprasternal notch), +X = image right, +Y up, +Z out of the chest.
 */
export interface Jewel {
  root: THREE.Group;
  /** Pivots that swing with simulated gravity (earring drops, pendants). */
  pivots: THREE.Object3D[];
  /** Pendulum length of the pivots in mm. */
  pendulumMm: number;
  /** Inner radius for rings/bangles: used to size occluders. */
  innerRadiusMm?: number;
  /** Width along the axis: used to stack bangles. */
  widthMm?: number;
  /** Radial metal thickness: used for contact shadows. */
  thicknessMm?: number;
  dispose(): void;
}

export interface BuildOptions {
  metal: MetalId;
  quality: Quality;
  size?: string | null;
  /** "near" = product close-ups (individual chain links); "far" = on-body try-on, where links are
   * sub-pixel and alias into noise, so fine chains render as a continuous polished wire. */
  lod?: "near" | "far";
}

const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

/** Places a gem whose table (+Y) faces `normal`, centred at `pos`, `sizeMm` across. */
function placeGem(cut: Cut, mat: THREE.Material, sizeMm: number, pos: THREE.Vector3, normal: THREE.Vector3) {
  const m = new THREE.Mesh(gemGeometry(cut), mat);
  m.scale.setScalar(sizeMm);
  m.position.copy(pos);
  m.quaternion.setFromUnitVectors(Y, normal.clone().normalize());
  return m;
}

/** Rounded-rectangle cross-section revolved into a band (comfort-fit profile). */
function bandGeometry(innerR: number, thickness: number, width: number, segments = 160) {
  const pts: THREE.Vector2[] = [];
  const r = Math.min(thickness, width) * 0.45;
  const corners: [number, number, number][] = [
    [innerR + thickness - r, width / 2 - r, 0],
    [innerR + r * 0.6, width / 2 - r, Math.PI / 2],
    [innerR + r * 0.6, -width / 2 + r, Math.PI],
    [innerR + thickness - r, -width / 2 + r, (3 * Math.PI) / 2],
  ];
  for (const [cx, cy, a0] of corners) {
    for (let i = 0; i <= 6; i++) {
      const a = a0 + (i / 6) * (Math.PI / 2);
      const rr = a0 === Math.PI / 2 || a0 === Math.PI ? r * 0.6 : r;
      pts.push(new THREE.Vector2(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr));
    }
  }
  pts.push(pts[0].clone());
  // Lathe revolves around Y; rotate so the band axis becomes Z.
  return new THREE.LatheGeometry(pts, segments).rotateX(Math.PI / 2);
}

function finalize(root: THREE.Group, extra: Partial<Jewel> = {}): Jewel {
  return {
    root,
    pivots: [],
    pendulumMm: 0,
    ...extra,
    dispose() {
      // Materials and gem geometries are shared/cached, so dispose only per-instance geometry.
      root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh && !mesh.geometry.userData.shared) mesh.geometry.dispose();
      });
    },
  };
}

// ── Bangles ──────────────────────────────────────────────────────────────
const BANGLE_SIZE_MM: Record<string, number> = { "2-4": 57.2, "2-6": 60.3, "2-8": 63.5 };

class TwistCurve extends THREE.Curve<THREE.Vector3> {
  constructor(private R: number, private amp: number, private twists: number, private phase: number,
              private start: number, private arc: number, private zAmp: number) {
    super();
  }
  getPoint(u: number, out = new THREE.Vector3()) {
    const th = this.start + u * this.arc;
    const ph = this.twists * th + this.phase;
    const radial = this.R + this.amp * Math.cos(ph);
    return out.set(radial * Math.cos(th), radial * Math.sin(th), this.zAmp * Math.sin(ph));
  }
}

function buildBangle(s: BangleSpec, o: BuildOptions): Jewel {
  const root = new THREE.Group();
  const metal = metalMaterial(o.metal, s.profile === "twisted" ? "textured" : "polished");
  const ri = (o.size && BANGLE_SIZE_MM[o.size] ? BANGLE_SIZE_MM[o.size] : s.innerDiameterMm) / 2;
  const t = s.thicknessMm;
  const open = THREE.MathUtils.degToRad(s.openingDeg ?? 0);
  // The gap (if any) sits on the palm side (−Y); the decorated arc faces the back of the hand (+Y).
  const start = -Math.PI / 2 + open / 2;
  const arc = Math.PI * 2 - open;

  if (s.profile === "round") {
    root.add(new THREE.Mesh(new THREE.TorusGeometry(ri + t / 2, t / 2, 40, 220), metal));
  } else if (s.profile === "flat") {
    root.add(new THREE.Mesh(bandGeometry(ri, t, s.widthMm, 220), metal));
  } else {
    const R = ri + t / 2;
    for (let k = 0; k < 3; k++) {
      const curve = new TwistCurve(R, t * 0.26, 34, (k * Math.PI * 2) / 3, start, arc, t * 0.26);
      root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 900, t * 0.24, 10, false), metal));
    }
    for (const th of [start, start + arc]) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(t * 0.62, 24, 16), metal);
      cap.position.set(R * Math.cos(th), R * Math.sin(th), 0);
      root.add(cap);
    }
  }

  const st = s.stones;
  if (st) {
    const mat = gemMaterial(st.gem, o.quality, st.placement === "terminals");
    if (st.placement === "terminals") {
      const R = ri + t / 2;
      for (const th of [start, start + arc]) {
        const dir = new THREE.Vector3(Math.cos(th), Math.sin(th), 0);
        const tangentOut = new THREE.Vector3(-Math.sin(th), Math.cos(th), 0).multiplyScalar(th === start ? -1 : 1);
        const n = dir.clone().add(tangentOut).normalize();
        root.add(placeGem("cabochon", mat, st.sizeMm, dir.multiplyScalar(R).addScaledVector(n, t * 0.45), n));
      }
    } else {
      const span = THREE.MathUtils.degToRad(st.arcDeg ?? 120);
      const rOut = ri + t;
      for (let i = 0; i < st.count; i++) {
        const th = Math.PI / 2 + (st.count === 1 ? 0 : (i / (st.count - 1) - 0.5) * span);
        const n = new THREE.Vector3(Math.cos(th), Math.sin(th), 0);
        root.add(placeGem("brilliant", mat, st.sizeMm, n.clone().multiplyScalar(rOut + st.sizeMm * 0.02), n));
      }
    }
  }
  return finalize(root, { innerRadiusMm: ri, widthMm: Math.max(s.widthMm, t), thicknessMm: t });
}

// ── Rings ────────────────────────────────────────────────────────────────
/** US ring size → inner diameter (mm). */
export const ringDiameterMm = (size?: string | null) => {
  const n = size ? parseFloat(size.replace("US-", "")) : 6.5;
  return 11.63 + 0.8128 * (Number.isFinite(n) ? n : 6.5);
};

function buildRing(s: RingSpec, o: BuildOptions): Jewel {
  const root = new THREE.Group();
  const metal = metalMaterial(o.metal);
  const ri = ringDiameterMm(o.size) / 2;
  const t = s.bandThicknessMm;
  const top = ri + t;
  const centre = gemMaterial(s.gem, o.quality);
  const accent = gemMaterial(s.accentGem ?? "diamond", o.quality);

  if (s.setting === "eternity") {
    root.add(new THREE.Mesh(bandGeometry(ri, t * 0.75, s.bandWidthMm), metal));
    const n = Math.floor((2 * Math.PI * top) / (s.stoneMm * 1.12));
    for (let i = 0; i < n; i++) {
      const th = (i / n) * Math.PI * 2 + Math.PI / 2;
      const dir = new THREE.Vector3(Math.cos(th), Math.sin(th), 0);
      root.add(placeGem("brilliant", accent, s.stoneMm, dir.clone().multiplyScalar(ri + t * 0.75 + s.stoneMm * 0.1), dir));
    }
    return finalize(root, { innerRadiusMm: ri, widthMm: s.bandWidthMm, thicknessMm: t });
  }

  // Knife-edge or comfort band, slightly tapered under the head.
  root.add(new THREE.Mesh(bandGeometry(ri, t, s.bandWidthMm), metal));

  if (s.setting === "solitaire") {
    const gemY = top + 1.4 + s.stoneMm * 0.43;
    root.add(placeGem("brilliant", centre, s.stoneMm, new THREE.Vector3(0, gemY, 0), Y));
    const rg = s.stoneMm * 0.5;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
      const base = new THREE.Vector3(Math.cos(a) * s.bandWidthMm * 0.45, top - 0.4, Math.sin(a) * s.bandWidthMm * 0.45);
      const tip = new THREE.Vector3(Math.cos(a) * rg * 0.98, gemY + s.stoneMm * 0.1, Math.sin(a) * rg * 0.98);
      root.add(prong(base, tip, 0.38, metal));
    }
    // Gallery rail under the stone.
    const rail = new THREE.Mesh(new THREE.TorusGeometry(rg * 0.62, 0.35, 8, 40), metal);
    rail.rotation.x = Math.PI / 2;
    rail.position.y = gemY - s.stoneMm * 0.28;
    root.add(rail);
  } else {
    // Halo: oval centre stone framed by a ring of accent stones.
    const gemY = top + 0.9 + s.stoneMm * 0.36;
    root.add(placeGem("oval", centre, s.stoneMm, new THREE.Vector3(0, gemY, 0), Y));
    const ax = s.stoneMm * 0.66;
    const az = s.stoneMm * 0.52;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 8, 64), metal);
    rim.rotation.x = Math.PI / 2;
    rim.scale.set(ax, az, ax);
    rim.position.y = gemY - 0.6;
    root.add(rim);
    const n = 18;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const p = new THREE.Vector3(Math.cos(a) * ax, gemY - 0.35, Math.sin(a) * az);
      root.add(placeGem("brilliant", accent, s.stoneMm * 0.16, p, new THREE.Vector3(Math.cos(a) * 0.25, 1, Math.sin(a) * 0.25)));
    }
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(ax * 0.5, s.bandWidthMm * 0.45, gemY - top, 24, 1, false), metal);
    basket.position.y = (gemY + top) / 2 - 0.5;
    basket.scale.z = az / ax;
    root.add(basket);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const base = new THREE.Vector3(Math.cos(a) * s.stoneMm * 0.3, gemY - 1.2, Math.sin(a) * s.stoneMm * 0.24);
      const tip = new THREE.Vector3(Math.cos(a) * s.stoneMm * 0.36, gemY + s.stoneMm * 0.08, Math.sin(a) * s.stoneMm * 0.27);
      root.add(prong(base, tip, 0.32, metal));
    }
  }
  return finalize(root, { innerRadiusMm: ri, widthMm: s.bandWidthMm, thicknessMm: t });
}

// ── Earrings ─────────────────────────────────────────────────────────────
function buildEarring(s: EarringSpec, o: BuildOptions): Jewel {
  const root = new THREE.Group();
  const metal = metalMaterial(o.metal);
  const pivot = new THREE.Group();
  root.add(pivot);

  if (s.style === "stud") {
    const size = s.stoneMm ?? 5;
    const gem = gemMaterial(s.gem ?? "diamond", o.quality);
    pivot.add(placeGem("brilliant", gem, size, new THREE.Vector3(0, 0, size * 0.2), Z));
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const base = new THREE.Vector3(Math.cos(a) * size * 0.22, Math.sin(a) * size * 0.22, -size * 0.25);
      const tip = new THREE.Vector3(Math.cos(a) * size * 0.49, Math.sin(a) * size * 0.49, size * 0.3);
      const pr = prong(new THREE.Vector3(base.x, base.z, base.y), new THREE.Vector3(tip.x, tip.z, tip.y), 0.3, metal);
      pr.rotation.x = Math.PI / 2;
      pivot.add(pr);
    }
    return finalize(root, { pivots: [], pendulumMm: 0 });
  }

  if (s.style === "hoop") {
    const D = s.diameterMm ?? 25;
    const tube = (s.tubeMm ?? 3) / 2;
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(D / 2 - tube, tube, 28, 160), metal);
    hoop.position.y = -(D / 2 - tube) + 1;
    // Hoops sit roughly perpendicular to the face; turn them so they read as an ellipse from the front.
    hoop.rotation.y = THREE.MathUtils.degToRad(58);
    pivot.add(hoop);
    return finalize(root, { pivots: [pivot], pendulumMm: D * 0.5 });
  }

  // Drop: pavé bail + pear-cut stone, tip up.
  const drop = s.dropMm ?? 30;
  const size = s.stoneMm ?? 8;
  const accent = gemMaterial(s.accentGem ?? "diamond", o.quality);
  const main = gemMaterial(s.gem ?? "sapphire", o.quality);
  const bailLen = drop - size * 1.15;
  const n = Math.max(2, Math.round(bailLen / 2.4));
  for (let i = 0; i < n; i++) {
    const y = -1 - (i / (n - 1)) * (bailLen - 2);
    pivot.add(placeGem("brilliant", accent, 2.1, new THREE.Vector3(0, y, 0.6), Z));
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.8, 1.4, 12), metal);
    cup.rotation.x = Math.PI / 2;
    cup.position.set(0, y, -0.2);
    pivot.add(cup);
  }
  const hook = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.35, 8, 24, Math.PI * 1.3), metal);
  hook.rotation.set(0, Math.PI / 2, Math.PI / 2);
  hook.position.y = 0.6;
  pivot.add(hook);
  const pear = new THREE.Mesh(gemGeometry("pear"), main);
  pear.scale.setScalar(size * 1.15);
  // Map table (+Y) → viewer (+Z) and the pear tip (+Z) → up (+Y).
  pear.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 1).normalize(), Math.PI);
  pear.position.set(0, -bailLen - size * 0.45, 0.4);
  pivot.add(pear);
  for (const a of [-0.9, 0.9, Math.PI]) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), metal);
    p.position.set(Math.sin(a) * size * 0.36, -bailLen - size * 0.45 + Math.cos(a) * size * 0.5, size * 0.12);
    pivot.add(p);
  }
  return finalize(root, { pivots: [pivot], pendulumMm: drop * 0.6 });
}

// ── Necklaces ────────────────────────────────────────────────────────────
const DROP_MM = { choker: 16, princess: 92, matinee: 185 } as const;

/**
 * A necklace is a closed loop around the neck: high at the nape, dropping to `d` mm below the
 * suprasternal notch at the front, resting on the chest (which slopes toward the camera).
 * φ = 0 is the front; the back part is generated too but hidden by the neck occluder.
 */
export function necklaceCurve(length: NecklaceSpec["length"]) {
  const d = DROP_MM[length];
  const a = 58 + Math.min(d, 140) * 0.1; // half-width around the neck base / over the trapezius
  const b = 50; // half-depth of the neck base
  const k = length === "choker" ? 1 : length === "princess" ? 1.7 : 2.4; // longer = deeper U
  const nape = 38; // height of the back of the loop above the notch
  const pts: THREE.Vector3[] = [];
  const N = 72;
  for (let i = 0; i <= N; i++) {
    const phi = -Math.PI * 0.94 + (i / N) * Math.PI * 1.88;
    const c = (1 + Math.cos(phi)) / 2; // 1 at the front, 0 at the back
    const front = Math.pow(c, k);
    pts.push(
      new THREE.Vector3(
        a * Math.sin(phi),
        nape * (1 - c) - d * front,
        b * Math.cos(phi) - 8 + d * 0.16 * front, // drapes outward over the chest
      ),
    );
  }
  return new THREE.CatmullRomCurve3(pts, false, "centripetal");
}

/** Rope chain: three strands twisted helically around the necklace curve. */
function ropeMesh(curve: THREE.Curve<THREE.Vector3>, wireMm: number, metal: THREE.Material) {
  const group = new THREE.Group();
  const L = curve.getLength();
  const samples = Math.ceil(L / 0.35);
  const frames = curve.computeFrenetFrames(samples, false);
  const pitch = wireMm * 3.2; // mm per full twist
  const radius = wireMm * 0.32;
  for (let k = 0; k < 3; k++) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= samples; i++) {
      const u = i / samples;
      const ph = ((u * L) / pitch) * Math.PI * 2 + (k * Math.PI * 2) / 3;
      pts.push(
        curve.getPointAt(u)
          .addScaledVector(frames.normals[i], Math.cos(ph) * radius)
          .addScaledVector(frames.binormals[i], Math.sin(ph) * radius),
      );
    }
    const strand = new THREE.CatmullRomCurve3(pts);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(strand, samples, wireMm * 0.3, 6, false), metal));
  }
  return group;
}

function chainMesh(curve: THREE.Curve<THREE.Vector3>, wireMm: number, style: "cable" | "rope", metal: THREE.Material) {
  if (style === "rope") return ropeMesh(curve, wireMm, metal);
  const r = wireMm * 1.35;
  const tube = wireMm * 0.3;
  const link = new THREE.TorusGeometry(r, tube, 6, 14).scale(1.5, 1, 1);
  const spacing = r * 1.5 * 2 * 0.74;
  const count = Math.floor(curve.getLength() / spacing);
  const mesh = new THREE.InstancedMesh(link, metal, count);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const twist = new THREE.Quaternion();
  const basis = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const u = (i + 0.5) / count;
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u).normalize();
    const n = new THREE.Vector3(0, 0, 1).addScaledVector(t, -t.z).normalize();
    const b = new THREE.Vector3().crossVectors(t, n);
    basis.makeBasis(t, b, n);
    q.setFromRotationMatrix(basis);
    twist.setFromAxisAngle(new THREE.Vector3(1, 0, 0), (i % 2) * (Math.PI / 2));
    q.multiply(twist);
    m.compose(p, q, new THREE.Vector3(1, 1, 1));
    mesh.setMatrixAt(i, m);
  }
  return mesh;
}

function buildNecklace(s: NecklaceSpec, o: BuildOptions): Jewel {
  const root = new THREE.Group();
  const metal = metalMaterial(o.metal);
  const curve = necklaceCurve(s.length);
  const pivots: THREE.Object3D[] = [];
  const d = DROP_MM[s.length];

  if (s.chain === "tennis") {
    const size = s.stoneMm ?? 3;
    const L = curve.getLength();
    const count = Math.floor(L / (size * 1.08));
    const gems = new THREE.InstancedMesh(gemGeometry("brilliant"), gemMaterial(s.gem ?? "diamond", o.quality), count);
    const cups = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.56, 0.42, 0.55, 12), metal, count);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (let i = 0; i < count; i++) {
      const u = (i + 0.5) / count;
      const grad = 0.78 + 0.22 * (1 - Math.abs(2 * u - 1));
      const p = curve.getPointAt(u);
      const t = curve.getTangentAt(u);
      const n = new THREE.Vector3(0, 0.15, 1).addScaledVector(t, -t.z).normalize();
      q.setFromUnitVectors(Y, n);
      m.compose(p, q, new THREE.Vector3().setScalar(size * grad));
      gems.setMatrixAt(i, m);
      m.compose(p.clone().addScaledVector(n, -size * 0.32 * grad), q, new THREE.Vector3().setScalar(size * grad));
      cups.setMatrixAt(i, m);
    }
    root.add(gems, cups);
  } else if (o.lod === "far" && s.chain === "cable") {
    const wire = s.chainMm ?? 1.2;
    root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 400, wire * 0.55, 8, false), metal));
  } else {
    root.add(chainMesh(curve, s.chainMm ?? 1.2, s.chain, metal));
  }

  if (s.pendant) {
    const pv = new THREE.Group();
    const bottom = curve.getPointAt(0.5);
    pv.position.copy(bottom);
    const bail = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.45, 8, 24), metal);
    bail.rotation.y = Math.PI / 2;
    bail.position.y = -1.2;
    pv.add(bail);
    const size = s.pendant.stoneMm;
    const gem = gemMaterial(s.pendant.gem, o.quality);
    if (s.pendant.style === "solitaire") {
      const c = new THREE.Vector3(0, -3 - size * 0.5, 1);
      pv.add(placeGem("brilliant", gem, size, c, Z));
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), metal);
        p.position.set(c.x + Math.cos(a) * size * 0.48, c.y + Math.sin(a) * size * 0.48, c.z + size * 0.14);
        pv.add(p);
      }
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.3, size * 0.12, size * 0.4, 16), metal);
      cup.rotation.x = Math.PI / 2;
      cup.position.set(c.x, c.y, c.z - size * 0.3);
      pv.add(cup);
    } else {
      const c = new THREE.Vector3(0, -3.2 - size * 0.62, 1.2);
      const g = placeGem("emerald", gem, size, c, Z);
      g.rotateY(Math.PI / 2); // long axis vertical
      pv.add(g);
      const frame = new THREE.Mesh(gemGeometry("emerald"), metal);
      frame.scale.set(size * 1.1, size * 0.5, size * 1.1);
      frame.position.set(c.x, c.y, c.z - size * 0.12);
      frame.quaternion.copy(g.quaternion);
      pv.add(frame);
    }
    root.add(pv);
    pivots.push(pv);
  }
  return finalize(root, { pivots, pendulumMm: Math.max(20, d * 0.5) });
}

export function buildJewel(spec: ModelSpec, o: BuildOptions): Jewel {
  switch (spec.type) {
    case "bangle":
      return buildBangle(spec, o);
    case "ring":
      return buildRing(spec, o);
    case "earring":
      return buildEarring(spec, o);
    case "necklace":
      return buildNecklace(spec, o);
  }
}

// Mark cached gem geometries so dispose() never frees them.
for (const c of ["brilliant", "oval", "pear", "emerald", "cabochon"] as Cut[]) gemGeometry(c).userData.shared = true;
