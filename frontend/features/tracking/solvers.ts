import * as THREE from "three";
import type { FaceLandmarkerResult, HandLandmarkerResult, NormalizedLandmark, PoseLandmarkerResult } from "@mediapipe/tasks-vision";
import type { FingerName, TrackerKind } from "@/lib/types";
import { OneEuro } from "./oneEuro";

/**
 * Converts raw landmarks into jewellery anchor frames.
 *
 * Coordinate space ("stage space"): pixels of the source frame, origin bottom-left, +Y up,
 * +Z toward the viewer. Landmark z (relative depth, in units of image width) is scaled by W.
 * The renderer uses an orthographic camera over the same space, which matches MediaPipe's
 * weak-perspective landmark model.
 */
export interface AnchorFrame {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  /** Pixels per millimetre at this anchor (from average adult body proportions). */
  pxPerMm: number;
  /** 0..1, used for fades (e.g. the far earlobe when the head turns). */
  visible: number;
  /** Head roll (earrings); gravity-driven pieces counter-rotate by this. */
  roll?: number;
  /** Measured apparent limb width at this anchor, in stage px (wrist / finger), when available. */
  widthPx?: number;
  /** Measured centre of the limb relative to `position`, in stage px (applied to re-centre pieces). */
  centerOffset?: THREE.Vector3;
}

export interface Anchors {
  kind: TrackerKind;
  wrist?: AnchorFrame;
  fingers?: Record<FingerName, AnchorFrame>;
  earLeftImage?: AnchorFrame; // the ear on the image's left side
  earRightImage?: AnchorFrame;
  neck?: AnchorFrame;
  confidence: number;
  handedness?: "Left" | "Right";
  /** Model-estimated metric measurements (approximate, not a fit measurement). */
  metrics: Record<string, number>;
  /** Raw stage-space landmarks for the debug overlay. */
  points: THREE.Vector3[];
}

// Population-average reference dimensions (mm) used to convert pixels to millimetres.
export const REF_MM = {
  handBreadth: 68, // index-MCP ↔ pinky-MCP
  handLength: 94, // wrist ↔ middle-MCP
  faceWidth: 145, // landmark 234 ↔ 454
  shoulderSpan: 360, // pose 11 ↔ 12
};

export const WRIST_OFFSET_MM = 9;

const FINGERS: Record<FingerName, [number, number]> = { index: [5, 6], middle: [9, 10], ring: [13, 14], pinky: [17, 18] };
const FACE_IDX = [1, 152, 234, 93, 132, 454, 323, 361] as const;
const POSE_IDX = [0, 9, 10, 11, 12] as const;

const tmpM = new THREE.Matrix4();

function frameFromAxes(origin: THREE.Vector3, yHint: THREE.Vector3, zAxis: THREE.Vector3) {
  const z = zAxis.clone().normalize();
  const y = yHint.clone().addScaledVector(z, -yHint.dot(z));
  if (y.lengthSq() < 1e-6) y.set(0, 1, 0).addScaledVector(z, -z.y);
  y.normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  tmpM.makeBasis(x, y, z);
  return { position: origin.clone(), quaternion: new THREE.Quaternion().setFromRotationMatrix(tmpM) };
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Per-landmark One Euro smoothing (x/y responsive, z more strongly damped). */
class PointSmoother {
  private f = new Map<number, [OneEuro, OneEuro, OneEuro]>();
  constructor(private xyCut = 1.6, private xyBeta = 0.015, private zCut = 0.7, private zBeta = 0.004) {}
  apply(i: number, p: THREE.Vector3, t: number) {
    let f = this.f.get(i);
    if (!f) {
      f = [new OneEuro(this.xyCut, this.xyBeta), new OneEuro(this.xyCut, this.xyBeta), new OneEuro(this.zCut, this.zBeta)];
      this.f.set(i, f);
    }
    return p.set(f[0].filter(p.x, t), f[1].filter(p.y, t), f[2].filter(p.z, t));
  }
  reset() {
    this.f.clear();
  }
}

export class AnchorSolver {
  private smooth = new PointSmoother();
  private scaleF = new OneEuro(0.6, 0.0);
  /** Swap if the model's handedness is wrong for the current setup (manual override in the UI). */
  flipHandedness = false;

  reset() {
    this.smooth.reset();
    this.scaleF.reset();
  }

  private toStage(lm: NormalizedLandmark[], W: number, H: number, idx: readonly number[] | null, t: number | null) {
    const out: THREE.Vector3[] = [];
    const list = idx ?? lm.map((_, i) => i);
    for (const i of list) {
      const l = lm[i];
      const p = new THREE.Vector3(l.x * W, (1 - l.y) * H, -l.z * W);
      out[i] = t === null ? p : this.smooth.apply(i, p, t);
    }
    return out;
  }

  private scale(v: number, t: number | null) {
    return t === null ? v : this.scaleF.filter(v, t);
  }

  /** `t` = seconds for video (smoothed), or null for a single still image (no smoothing). */
  hand(res: HandLandmarkerResult, W: number, H: number, t: number | null): Anchors | null {
    if (!res.landmarks?.length) return null;
    const p = this.toStage(res.landmarks[0], W, H, null, t);
    const cat = res.handedness?.[0]?.[0];
    const label = (cat?.categoryName === "Left" ? "Left" : "Right") as "Left" | "Right";
    const isRight = (label === "Right") !== this.flipHandedness;

    const w = p[0], i5 = p[5], m9 = p[9], p17 = p[17];
    const pxPerMm = this.scale(Math.max(i5.distanceTo(p17) / REF_MM.handBreadth, w.distanceTo(m9) / REF_MM.handLength), t);
    const forearm = new THREE.Vector3().subVectors(w, m9).normalize();
    // Palm normal from the MCP fan; the back of the hand is opposite for right hands (y-up, z-toward-viewer).
    const n = new THREE.Vector3().subVectors(i5, w).cross(new THREE.Vector3().subVectors(p17, w)).normalize();
    const dorsal = isRight ? n.clone().negate() : n;

    // Landmark 0 sits on the wrist crease; a bangle rests just past the wrist bone.
    const wristOrigin = w.clone().addScaledVector(forearm, WRIST_OFFSET_MM * pxPerMm);
    const wrist = { ...frameFromAxes(wristOrigin, dorsal, forearm), pxPerMm, visible: 1 };

    const fingers = {} as Record<FingerName, AnchorFrame>;
    for (const [name, [mcp, pip]] of Object.entries(FINGERS) as [FingerName, [number, number]][]) {
      const dir = new THREE.Vector3().subVectors(p[pip], p[mcp]);
      const origin = p[mcp].clone().lerp(p[pip], 0.42);
      fingers[name] = { ...frameFromAxes(origin, dorsal, dir), pxPerMm, visible: 1 };
    }

    const metrics: Record<string, number> = {};
    const wl = res.worldLandmarks?.[0];
    if (wl) {
      const d = (a: number, b: number) => Math.hypot(wl[a].x - wl[b].x, wl[a].y - wl[b].y, wl[a].z - wl[b].z) * 1000;
      metrics.handBreadthMm = d(5, 17);
      metrics.wristWidthMm = d(5, 17) * 0.82; // anthropometric ratio, approximate
    }
    return { kind: "hand", wrist, fingers, confidence: cat?.score ?? 0.5, handedness: isRight ? "Right" : "Left", metrics, points: p.filter(Boolean) };
  }

  face(res: FaceLandmarkerResult, W: number, H: number, t: number | null): Anchors | null {
    if (!res.faceLandmarks?.length) return null;
    const p = this.toStage(res.faceLandmarks[0], W, H, FACE_IDX, t);
    // A = image-left contour, B = image-right contour (independent of mirroring conventions).
    const [cA, m1A, m2A, cB, m1B, m2B] = p[234].x <= p[454].x ? [234, 93, 132, 454, 323, 361] : [454, 323, 361, 234, 93, 132];
    const fw = p[cA].distanceTo(p[cB]);
    const pxPerMm = this.scale(fw / REF_MM.faceWidth, t);
    const across = new THREE.Vector3().subVectors(p[cB], p[cA]).normalize();
    const roll = Math.atan2(across.y, across.x);
    const centre = p[cA].clone().lerp(p[cB], 0.5);

    const dA = Math.hypot(p[1].x - p[cA].x, p[1].y - p[cA].y);
    const dB = Math.hypot(p[1].x - p[cB].x, p[1].y - p[cB].y);
    const rA = dA / (dA + dB); // 0.5 when frontal; small when turned toward the image-left side
    const yaw = (rA - 0.5) * Math.PI * 0.9;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, roll, "YXZ"));

    // The face model has no ear landmarks. The earlobe lies one more step down the cheek contour
    // past 132/361 (extrapolating the 93→132 line), just outside it. Calibrated against a real
    // pierced-ear photo, where it landed within ~2 mm of the actual piercing.
    const lobe = (c: number, m1: number, m2: number) => {
      const base = p[m1].clone().lerp(p[m2], 1.95);
      const out = new THREE.Vector3().subVectors(p[c], centre).setZ(0).normalize();
      return base.addScaledVector(out, 0.03 * fw).setZ(p[c].z - 0.04 * fw);
    };
    const earLeftImage: AnchorFrame = { position: lobe(cA, m1A, m2A), quaternion: q.clone(), pxPerMm, visible: smoothstep(0.17, 0.31, rA), roll };
    const earRightImage: AnchorFrame = { position: lobe(cB, m1B, m2B), quaternion: q.clone(), pxPerMm, visible: smoothstep(0.17, 0.31, 1 - rA), roll };
    return {
      kind: "face",
      earLeftImage,
      earRightImage,
      confidence: 0.9,
      metrics: { yawDeg: THREE.MathUtils.radToDeg(yaw), rollDeg: THREE.MathUtils.radToDeg(roll) },
      points: [cA, m1A, m2A, cB, m1B, m2B, 1, 152].map((i) => p[i]),
    };
  }

  pose(res: PoseLandmarkerResult, W: number, H: number, t: number | null): Anchors | null {
    const lm = res.landmarks?.[0];
    if (!lm) return null;
    const vis = Math.min(lm[11].visibility ?? 1, lm[12].visibility ?? 1);
    if (vis < 0.35) return null;
    const p = this.toStage(lm, W, H, POSE_IDX, t);
    const L = p[11], R = p[12];
    const x = new THREE.Vector3().subVectors(L, R);
    // Pose depth is noisy: cap the implied body yaw at ±40°.
    const flat = Math.hypot(x.x, x.y);
    x.z = THREE.MathUtils.clamp(x.z, -flat * 0.84, flat * 0.84);
    const span = x.length();
    x.normalize();
    const pxPerMm = this.scale(span / REF_MM.shoulderSpan, t);
    const mid = L.clone().lerp(R, 0.5);
    const mouth = p[9].clone().lerp(p[10], 0.5);
    const up = new THREE.Vector3().subVectors(mouth, mid).normalize();
    const y = up.clone().addScaledVector(x, -up.dot(x)).normalize();
    const z = new THREE.Vector3().crossVectors(x, y);
    // Neck base sits slightly above the line joining MediaPipe's shoulder points.
    const origin = mid.clone().addScaledVector(y, 0.075 * span);
    tmpM.makeBasis(x, y, z);
    const neck: AnchorFrame = { position: origin, quaternion: new THREE.Quaternion().setFromRotationMatrix(tmpM), pxPerMm, visible: 1 };
    return {
      kind: "pose",
      neck,
      confidence: vis,
      metrics: { bodyYawDeg: THREE.MathUtils.radToDeg(Math.atan2(x.z, x.x)) },
      points: [L, R, mouth, origin],
    };
  }
}
