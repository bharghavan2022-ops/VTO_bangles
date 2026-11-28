import * as THREE from "three";
import type { FaceLandmarkerResult, HandLandmarkerResult, PoseLandmarkerResult } from "@mediapipe/tasks-vision";
import type { FingerName, TrackerKind } from "@/lib/types";
import { type Quality } from "../jewellery/materials";
import { TryOnRenderer, type LightReading, type WornItem } from "../render/TryOnRenderer";
import { closeAllLandmarkers, getLandmarker, type Landmarker } from "../tracking/landmarkers";
import { measureWidth, type Probe } from "../tracking/measure";
import { OneEuro } from "../tracking/oneEuro";
import { AnchorSolver, type AnchorFrame, type Anchors } from "../tracking/solvers";

export type Phase = "idle" | "loading-model" | "searching" | "tracking" | "manual" | "error";

export interface SessionStatus {
  phase: Phase;
  message: string;
  fps: number;
  inferenceMs: number;
  confidence: number;
  light: LightReading | null;
  metrics: Record<string, number>;
  handedness?: "Left" | "Right";
  delegate?: string;
}

const SEARCH_HINT: Record<TrackerKind, string> = {
  hand: "Raise one hand into view. Show the back of your hand, fingers relaxed.",
  face: "Face the camera with your ears visible. Tuck your hair back if you can.",
  pose: "Step back until your neck and both shoulders are in frame.",
};

/** Detects landmarks on each new camera frame and drives the renderer. Framework-agnostic. */
export class TryOnSession {
  readonly renderer: TryOnRenderer;
  readonly solver = new AnchorSolver();
  private kind: TrackerKind | null = null;
  private lm: Landmarker | null = null;
  private delegate = "";
  private token = 0;
  private raf = 0;
  private mode: "live" | "photo" = "live";
  private video: HTMLVideoElement | null = null;
  private still: HTMLCanvasElement | null = null;
  private lastVideoTime = -1;
  private lastAnchors: Anchors | null = null;
  private fpsCount = 0;
  private fpsAt = performance.now();
  private status: SessionStatus = { phase: "idle", message: "", fps: 0, inferenceMs: 0, confidence: 0, light: null, metrics: {} };
  private statusAt = 0;
  private running = false;

  constructor(canvas: HTMLCanvasElement, quality: Quality, private onStatus: (s: SessionStatus) => void) {
    this.renderer = new TryOnRenderer(canvas, quality);
    this.renderer.onLight = (l) => (this.status.light = l);
  }

  setItems(items: WornItem[]) {
    this.renderer.setItems(items);
  }

  async setTracker(kind: TrackerKind) {
    if (kind === this.kind && this.lm) return;
    const my = ++this.token;
    this.kind = kind;
    this.lm = null;
    this.solver.reset();
    this.renderer.clearAnchors();
    this.push({ phase: "loading-model", message: "Loading the on-device tracking model…" }, true);
    try {
      const entry = await getLandmarker(kind, this.mode === "live" ? "VIDEO" : "IMAGE");
      if (my !== this.token) return;
      this.lm = entry.lm;
      this.delegate = entry.delegate;
      this.lastVideoTime = -1;
      if (this.mode === "photo") this.detectStill();
      else this.push({ phase: "searching", message: SEARCH_HINT[kind] }, true);
    } catch (e) {
      if (my !== this.token) return;
      console.error(e);
      this.push({ phase: "error", message: "Couldn't load the tracking model. Check your connection and try again." }, true);
    }
  }

  useVideo(video: HTMLVideoElement) {
    this.mode = "live";
    this.video = video;
    this.still = null;
    this.renderer.holdSeconds = 0.35;
    this.renderer.setSource(video, video.videoWidth, video.videoHeight);
    this.renderer.clearAnchors();
    this.start();
    if (this.kind) {
      // The landmarker may be in IMAGE mode from a previous photo; switch it back to VIDEO.
      const kind = this.kind;
      this.kind = null;
      void this.setTracker(kind);
    }
  }

  async useImage(canvas: HTMLCanvasElement) {
    this.mode = "photo";
    this.video = null;
    this.still = canvas;
    this.renderer.holdSeconds = Infinity;
    this.renderer.setSource(canvas, canvas.width, canvas.height);
    this.start();
    if (this.kind) {
      const kind = this.kind;
      this.kind = null;
      await this.setTracker(kind);
    }
  }

  /** Re-run detection on the still photo (e.g. after switching category). */
  detectStill() {
    if (!this.still || !this.lm || !this.kind) return;
    const t0 = performance.now();
    let a: Anchors | null = null;
    try {
      a = this.solve(this.lm.detect(this.still), null);
      this.resetWidths();
      if (a) this.measureLimbs(a, this.still, null);
    } catch (e) {
      console.error(e);
    }
    const ms = performance.now() - t0;
    if (a) {
      this.renderer.setAnchors(a, performance.now());
      this.lastAnchors = a;
      this.push({ phase: "tracking", message: "Landmarks found. Drag to fine-tune.", inferenceMs: ms, confidence: a.confidence, metrics: a.metrics, handedness: a.handedness }, true);
    } else {
      const m = manualAnchors(this.kind, this.still.width, this.still.height);
      this.renderer.setAnchors(m, performance.now());
      this.lastAnchors = m;
      this.push({ phase: "manual", message: "No landmarks found in this photo. We've placed the piece by hand. Drag and scale to position it.", inferenceMs: ms, confidence: 0 }, true);
    }
  }

  // ── Limb width measurement (fits bangles/rings to the actual wrist/finger) ──
  private probeCanvas = document.createElement("canvas");
  private probeCtx = this.probeCanvas.getContext("2d", { willReadFrequently: true });
  private widthFilters = new Map<string, OneEuro>();
  private widths: Record<string, number> = {};
  private measureTick = 0;

  private measureLimbs(a: Anchors, src: CanvasImageSource, t: number | null) {
    if (a.kind !== "hand" || !a.wrist || !a.fingers || !this.probeCtx) return;
    if (t === null || this.measureTick++ % 3 === 0) {
      const W = this.renderer.W, H = this.renderer.H;
      const k = Math.min(1, 640 / Math.max(W, H));
      const pc = this.probeCanvas;
      pc.width = Math.round(W * k);
      pc.height = Math.round(H * k);
      this.probeCtx.drawImage(src, 0, 0, pc.width, pc.height);
      const probe: Probe = { data: this.probeCtx.getImageData(0, 0, pc.width, pc.height).data, w: pc.width, h: pc.height, k, stageH: H };
      const run = (key: string, f: AnchorFrame, halfMm: number, lo: number, hi: number) => {
        const across = new THREE.Vector3(1, 0, 0).applyQuaternion(f.quaternion);
        const len = Math.hypot(across.x, across.y);
        if (len < 0.5) return; // limb is pointing at the camera: no reliable cross-section
        const expected = 2 * halfMm * f.pxPerMm;
        const raw = measureWidth(probe, f.position.x, f.position.y, across.x / len, across.y / len, expected / 2);
        if (raw === null) return;
        // Keep the measurement within a plausible band around the landmark-based estimate so a
        // merged neighbouring finger or a shadow edge can't produce an absurd fit.
        const wpx = THREE.MathUtils.clamp(raw.width, expected * lo, expected * hi);
        const off = THREE.MathUtils.clamp(raw.offset, -wpx * 0.3, wpx * 0.3);
        const smooth = (k2: string, v: number) => {
          let flt = this.widthFilters.get(k2);
          if (!flt) this.widthFilters.set(k2, (flt = new OneEuro(0.5, 0.002)));
          return t === null ? v : flt.filter(v, t);
        };
        this.widths[key] = smooth(key, wpx);
        this.offsets[key] = smooth(`${key}:offset`, off);
      };
      run("wrist", a.wrist, 27, 0.75, 1.2);
      for (const [name, f] of Object.entries(a.fingers)) run(name, f, 9, 0.85, 1.2);
    }
    const apply = (key: string, f: AnchorFrame) => {
      f.widthPx = this.widths[key];
      const off = this.offsets[key];
      if (off) {
        const across = new THREE.Vector3(1, 0, 0).applyQuaternion(f.quaternion).setZ(0);
        f.centerOffset = across.normalize().multiplyScalar(off);
      }
    };
    apply("wrist", a.wrist);
    for (const [name, f] of Object.entries(a.fingers)) apply(name, f);
    if (process.env.NODE_ENV !== "production") {
      (window as unknown as { __vto?: unknown }).__vto = {
        widths: { ...this.widths },
        offsets: { ...this.offsets },
        expected: { wrist: 54 * a.wrist.pxPerMm, finger: 18 * a.wrist.pxPerMm },
      };
    }
  }

  private offsets: Record<string, number> = {};

  private resetWidths() {
    this.widths = {};
    this.offsets = {};
    this.widthFilters.clear();
  }

  private solve(res: unknown, t: number | null): Anchors | null {
    const W = this.renderer.W, H = this.renderer.H;
    if (this.kind === "hand") return this.solver.hand(res as HandLandmarkerResult, W, H, t);
    if (this.kind === "face") return this.solver.face(res as FaceLandmarkerResult, W, H, t);
    if (this.kind === "pose") return this.solver.pose(res as PoseLandmarkerResult, W, H, t);
    return null;
  }

  private start() {
    if (this.running) return;
    this.running = true;
    const tick = () => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(tick);
      this.step();
    };
    this.raf = requestAnimationFrame(tick);
  }

  private step() {
    const v = this.video;
    const now = performance.now();
    if (this.mode === "live" && v && this.lm && this.kind && v.readyState >= 2 && v.currentTime !== this.lastVideoTime && !document.hidden) {
      this.lastVideoTime = v.currentTime;
      if (v.videoWidth !== this.renderer.W || v.videoHeight !== this.renderer.H) this.renderer.setSize(v.videoWidth, v.videoHeight);
      const t0 = performance.now();
      let a: Anchors | null = null;
      try {
        a = this.solve((this.lm as { detectForVideo(v: HTMLVideoElement, t: number): unknown }).detectForVideo(v, now), now / 1000);
      } catch (e) {
        console.warn(e);
      }
      const ms = performance.now() - t0;
      this.status.inferenceMs = this.status.inferenceMs * 0.85 + ms * 0.15;
      if (a) this.measureLimbs(a, v, now / 1000);
      this.renderer.setAnchors(a, now);
      if (a) this.lastAnchors = a;
      else if (!this.renderer.tracking) {
        this.solver.reset();
        this.resetWidths();
      }
      this.fpsCount++;
    }
    this.renderer.frame();

    if (now - this.fpsAt > 1000) {
      this.status.fps = (this.fpsCount * 1000) / (now - this.fpsAt);
      this.fpsCount = 0;
      this.fpsAt = now;
    }
    if (this.mode === "live" && this.lm && this.kind && now - this.statusAt > 250) {
      const tracking = this.renderer.tracking;
      const a = this.lastAnchors;
      const light = this.status.light;
      let message = tracking ? "Tracking. Move naturally." : SEARCH_HINT[this.kind];
      if (tracking && a && a.confidence < 0.6) message = "Hold steady. Tracking confidence is low.";
      if (light && light.luminance < 0.16) message = "It's quite dark. Face a window or a lamp for steadier tracking.";
      else if (light?.backlit) message = "There's strong light behind you. Turn toward the light source.";
      this.push({ phase: tracking ? "tracking" : "searching", message, confidence: tracking ? a?.confidence ?? 0 : 0, metrics: a?.metrics ?? {}, handedness: a?.handedness });
    }
  }

  private push(patch: Partial<SessionStatus>, force = false) {
    this.status = { ...this.status, ...patch, delegate: this.delegate };
    const now = performance.now();
    if (force || now - this.statusAt > 250) {
      this.statusAt = now;
      this.onStatus({ ...this.status });
    }
  }

  /** `at` is the split position as a fraction of the stage width (already mirror-corrected). */
  setSplit(at: number | null, mirrored: boolean) {
    this.renderer.split = at === null ? null : { at, beforeOnStageRight: mirrored };
  }

  capture(mirror: boolean, caption: string) {
    return this.renderer.capture(mirror, caption);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  dispose() {
    this.stop();
    this.token++;
    this.renderer.dispose();
  }

  static releaseModels() {
    closeAllLandmarkers();
  }
}

/** Fallback frames for photos where no landmarks are detected: centred, user-adjustable. */
function manualAnchors(kind: TrackerKind, W: number, H: number): Anchors {
  const frame = (x: number, y: number, pxPerMm: number, yHint: THREE.Vector3, zAxis: THREE.Vector3): AnchorFrame => {
    const z = zAxis.clone().normalize();
    const yy = yHint.clone().addScaledVector(z, -yHint.dot(z)).normalize();
    const xx = new THREE.Vector3().crossVectors(yy, z);
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xx, yy, z));
    return { position: new THREE.Vector3(x * W, (1 - y) * H, 0), quaternion: q, pxPerMm, visible: 1, roll: 0 };
  };
  const toward = new THREE.Vector3(0, 0, 1);
  if (kind === "hand") {
    const k = Math.min(W, H) / 170;
    const fingers = Object.fromEntries(
      (["index", "middle", "ring", "pinky"] as FingerName[]).map((f, i) => [f, frame(0.4 + i * 0.07, 0.42, k, toward, new THREE.Vector3(0, 1, 0.15))]),
    ) as Record<FingerName, AnchorFrame>;
    // Centre of the open stage area (the controls occupy the bottom third of the screen).
    return { kind, wrist: frame(0.5, 0.5, k, toward, new THREE.Vector3(0, -1, 0.35)), fingers, confidence: 0, metrics: {}, points: [] };
  }
  if (kind === "face") {
    const k = Math.min(W, H) / 420;
    return { kind, earLeftImage: frame(0.36, 0.55, k, new THREE.Vector3(0, 1, 0), toward), earRightImage: frame(0.64, 0.55, k, new THREE.Vector3(0, 1, 0), toward), confidence: 0, metrics: {}, points: [] };
  }
  const k = W / 620;
  return { kind, neck: frame(0.5, 0.42, k, new THREE.Vector3(0, 1, 0), toward), confidence: 0, metrics: {}, points: [] };
}
