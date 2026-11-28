import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { FingerName, MetalId, ModelSpec, Product, RingSpec } from "@/lib/types";
import { buildJewel, type Jewel } from "../jewellery/builders";
import { contactShadowMaterial, occluderMaterial, type Quality } from "../jewellery/materials";
import { WRIST_OFFSET_MM, type AnchorFrame, type Anchors } from "../tracking/solvers";
import BANGLE_CAL from "./bangle-calibration.json";

export interface Adjust {
  scale: number; // multiplier
  x: number; // mm, screen-space offset (what a drag gesture produces)
  y: number;
  slide: number; // mm along the anchor axis (up the forearm / finger)
  rotation: number; // degrees about the anchor axis
}

export const DEFAULT_ADJUST: Adjust = { scale: 1, x: 0, y: 0, slide: 0, rotation: 0 };

export interface WornItem {
  key: string;
  product: Product;
  metal: MetalId;
  size: string | null;
  finger?: FingerName;
  adjust: Adjust;
}

/** A partial update to a worn item; `adjust` may itself be partial. */
export type ItemPatch = Omit<Partial<WornItem>, "adjust"> & { adjust?: Partial<Adjust> };

export interface LightReading {
  luminance: number; // 0..1
  backlit: boolean;
  warmth: number; // >1 warm, <1 cool
}

interface Live {
  item: WornItem;
  sig: string;
  jewels: Jewel[]; // earrings: [imageLeft, imageRight]
}

interface Pendulum {
  theta: number;
  omega: number;
}

const GRAVITY_MM = 9810;

/**
 * Three.js compositor for the try-on stage. Draws the camera frame (or photo) as the scene
 * background, depth-only occluders for skin, and PBR jewellery placed on tracked anchors.
 */
export class TryOnRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(0, 1, 1, 0, -1e5, 1e5);
  W = 1;
  H = 1;
  private bg: THREE.Texture | null = null;
  private jewelRoot = new THREE.Group();
  private occRoot = new THREE.Group();
  private live = new Map<string, Live>();
  private anchors: Anchors | null = null;
  private anchorsAt = 0;
  private occ: { wrist: THREE.Mesh; fingers: Record<FingerName, THREE.Mesh>; neck: THREE.Mesh };
  private debugPts: THREE.Points;
  private key = new THREE.DirectionalLight(0xffffff, 1.4);
  private shadowMat = contactShadowMaterial(0.42);
  private pend = new WeakMap<THREE.Object3D, Pendulum>();
  private prevPos = new Map<string, { p: THREE.Vector3; v: THREE.Vector3 }>();
  private lastFrame = performance.now();
  private sampler = document.createElement("canvas");
  private frameNo = 0;
  /** Seconds to hold the last pose when tracking drops for a moment. */
  holdSeconds = 0.35;
  split: { at: number; beforeOnStageRight: boolean } | null = null;
  showDebug = false;
  onLight?: (l: LightReading) => void;

  constructor(canvas: HTMLCanvasElement, public quality: Quality) {
    // stencil: true — limb occluders write a stencil mask that clips contact shadows to skin.
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, stencil: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(1); // canvas is sized to the source frame; CSS does the fitting
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.transmissionResolutionScale = quality === "high" ? 1 : 0.5;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
    pmrem.dispose();
    this.scene.environmentIntensity = 1;
    this.key.position.set(-0.4, 1, 0.8);
    this.scene.add(this.key, new THREE.HemisphereLight(0xffffff, 0x8a7a6a, 0.35));

    this.occRoot.renderOrder = -1;
    const cyl = () => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 40, 1, false).rotateX(Math.PI / 2), occluderMaterial);
      m.renderOrder = -1;
      m.visible = false;
      this.occRoot.add(m);
      return m;
    };
    this.occ = {
      wrist: cyl(),
      fingers: { index: cyl(), middle: cyl(), ring: cyl(), pinky: cyl() },
      neck: (() => {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 40), occluderMaterial);
        m.renderOrder = -1;
        m.visible = false;
        this.occRoot.add(m);
        return m;
      })(),
    };
    this.debugPts = new THREE.Points(
      new THREE.BufferGeometry(),
      new THREE.PointsMaterial({ color: 0xf5d68a, size: 7, sizeAttenuation: false, depthTest: false, transparent: true, opacity: 0.85 }),
    );
    this.debugPts.renderOrder = 10;
    this.scene.add(this.occRoot, this.jewelRoot, this.debugPts);
    this.sampler.width = this.sampler.height = 24;
  }

  setSource(el: HTMLVideoElement | HTMLCanvasElement | HTMLImageElement, w: number, h: number) {
    this.bg?.dispose();
    this.bg = el instanceof HTMLVideoElement ? new THREE.VideoTexture(el) : new THREE.Texture(el);
    this.bg.colorSpace = THREE.SRGBColorSpace;
    this.bg.needsUpdate = true;
    this.scene.background = this.bg;
    this.setSize(w, h);
  }

  setSize(w: number, h: number) {
    this.W = w;
    this.H = h;
    this.renderer.setSize(w, h, false);
    Object.assign(this.camera, { left: 0, right: w, top: h, bottom: 0 });
    this.camera.updateProjectionMatrix();
  }

  /** Diff-update worn items: rebuild geometry only when product/metal/size/finger change. */
  setItems(items: WornItem[]) {
    const keep = new Set(items.map((i) => i.key));
    for (const [k, l] of this.live) {
      if (!keep.has(k)) {
        l.jewels.forEach((j) => {
          this.jewelRoot.remove(j.root);
          j.dispose();
        });
        this.live.delete(k);
      }
    }
    for (const item of items) {
      const sig = `${item.product.id}|${item.metal}|${item.size}|${item.finger}|${this.quality}`;
      const cur = this.live.get(item.key);
      if (cur && cur.sig === sig) {
        cur.item = item;
        continue;
      }
      cur?.jewels.forEach((j) => {
        this.jewelRoot.remove(j.root);
        j.dispose();
      });
      const spec = item.product.try_on.model.spec as ModelSpec;
      const n = spec.type === "earring" ? 2 : 1;
      const jewels = Array.from({ length: n }, () => buildJewel(spec, { metal: item.metal, quality: this.quality, size: item.size, lod: "far" }));
      jewels.forEach((j) => {
        j.root.visible = false;
        j.root.traverse((o) => (o.renderOrder = 2));
        if ((spec.type === "bangle" || spec.type === "ring") && j.innerRadiusMm && j.thicknessMm) {
          // Contact shadow hugging the band; clipped to the limb's stencil so it lands only on skin.
          const t = j.thicknessMm;
          const shadow = new THREE.Mesh(
            new THREE.TorusGeometry(j.innerRadiusMm + t * 0.4, t * (spec.type === "ring" ? 1.0 : 1.15), 24, 128),
            this.shadowMat,
          );
          shadow.renderOrder = 1;
          j.root.add(shadow);
        }
        this.jewelRoot.add(j.root);
      });
      this.live.set(item.key, { item, sig, jewels });
    }
  }

  setAnchors(a: Anchors | null, nowMs: number) {
    if (a) {
      this.anchors = a;
      this.anchorsAt = nowMs;
    }
    const pts = a?.points ?? [];
    const arr = new Float32Array(pts.length * 3);
    pts.forEach((p, i) => arr.set([p.x, p.y, 5e4], i * 3));
    this.debugPts.geometry.setAttribute("position", new THREE.BufferAttribute(arr, 3));
  }

  clearAnchors() {
    this.anchors = null;
    this.prevPos.clear();
  }

  /** Current anchors are fresh enough to draw? */
  get tracking() {
    return !!this.anchors && (performance.now() - this.anchorsAt) / 1000 < this.holdSeconds;
  }

  /** Last scale used, so UI gestures can convert screen pixels into millimetres. */
  pxPerMm = 1;

  private place(obj: THREE.Object3D, f: AnchorFrame, adj: Adjust, extraZmm = 0, mirrorX = false) {
    const s = f.pxPerMm * adj.scale;
    this.pxPerMm = f.pxPerMm;
    const along = new THREE.Vector3(0, 0, adj.slide + extraZmm).multiplyScalar(f.pxPerMm).applyQuaternion(f.quaternion);
    obj.position.copy(f.position).add(along).add(new THREE.Vector3(adj.x, adj.y, 0).multiplyScalar(f.pxPerMm));
    // Re-centre on the limb's measured centre (the landmark anchor is often off to one side).
    if (f.centerOffset) obj.position.add(f.centerOffset);
    obj.quaternion.copy(f.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), THREE.MathUtils.degToRad(adj.rotation)));
    obj.scale.set(mirrorX ? -s : s, s, s);
  }

  /** Simple damped pendulum driven by the anchor's screen-space acceleration. */
  private swing(id: string, j: Jewel, f: AnchorFrame, dt: number, rollRad: number, mirrored = false) {
    if (!j.pivots.length || !j.pendulumMm) return;
    const prev = this.prevPos.get(id);
    const v = prev ? f.position.clone().sub(prev.p).divideScalar(Math.max(dt, 1e-3)) : new THREE.Vector3();
    const a = prev ? v.clone().sub(prev.v).divideScalar(Math.max(dt, 1e-3)) : new THREE.Vector3();
    this.prevPos.set(id, { p: f.position.clone(), v });
    const aMm = THREE.MathUtils.clamp(a.x / f.pxPerMm, -20000, 20000);
    const sign = mirrored ? -1 : 1; // a mirrored object rotates the other way on screen
    for (const pv of j.pivots) {
      const st = this.pend.get(pv) ?? { theta: 0, omega: 0 };
      const steps = 4;
      for (let i = 0; i < steps; i++) {
        const h = dt / steps;
        const acc = -(GRAVITY_MM / j.pendulumMm) * Math.sin(st.theta) - 4.2 * st.omega - (aMm / j.pendulumMm) * Math.cos(st.theta);
        st.omega += acc * h;
        st.theta = THREE.MathUtils.clamp(st.theta + st.omega * h, -0.7, 0.7);
      }
      this.pend.set(pv, st);
      pv.rotation.z = sign * (st.theta - rollRad); // hang with gravity, not with head/body roll
    }
  }

  private layout(dt: number) {
    const a = this.tracking ? this.anchors : null;
    Object.values(this.occ.fingers).forEach((m) => (m.visible = false));
    this.occ.wrist.visible = false;
    this.occ.neck.visible = false;

    let bangleStack = 0;
    const bangleCount = [...this.live.values()].filter((l) => (l.item.product.try_on.model.spec as ModelSpec).type === "bangle").length;
    for (const [key, l] of this.live) {
      const { item, jewels } = l;
      const spec = item.product.try_on.model.spec as ModelSpec;
      const adj = item.adjust;
      const hide = () => jewels.forEach((j) => (j.root.visible = false));
      if (!a) {
        hide();
        continue;
      }
      if (spec.type === "bangle" && a.wrist) {
        const j = jewels[0];
        const f = a.wrist;
        const inner = j.innerRadiusMm ?? 30;
        const tube = j.thicknessMm ?? 5;
        // Fit from real-world references (references/bangles → bangle-calibration.json): a worn
        // bangle's outer silhouette is `outerToWrist` × the wrist's apparent width. Size variants
        // scale around the 2.6″ (60.3 mm) median, so a 2.8″ still renders looser than a 2.4″.
        // Size and position use W, the landmark-predicted wrist width (same unit the calibration
        // bench measures in). The skin-scan width only shapes the occluder below, so the hidden
        // back of the bangle follows this person's actual arm outline.
        const W = 54 * f.pxPerMm;
        const half = (f.widthPx ?? W) / 2 / f.pxPerMm;
        const variant = (inner * 2) / 60.3;
        // A lone bangle is worn closer to the wrist bone; a stack sits looser, pushed against the hand.
        const cal = bangleCount > 1 ? BANGLE_CAL.stack : BANGLE_CAL.single;
        // Target from landmarks (W) and, when available, from the skin-measured wrist converted with
        // the calibrated visible→W factor. Take the larger: landmark W shrinks when the hand tilts
        // away from the camera (foreshortening), and a bangle must never render smaller than the wrist.
        // Prefer the ratio read directly against visible wrists for this style; fall back to converting W.
        const visibleRatio = ("outerToVisible" in cal && cal.outerToVisible) || cal.outerToWrist / BANGLE_CAL.visibleToW;
        const fromMeasured = f.widthPx ? f.widthPx * visibleRatio : 0;
        const targetOuterPx = Math.max(cal.outerToWrist * W, fromMeasured) * variant;
        const fit = THREE.MathUtils.clamp(targetOuterPx / 2 / ((inner + tube) * f.pxPerMm), 0.55, 1.6);
        // Rest position along the forearm, measured from the wrist crease in units of W.
        const alongMm = (cal.centerAlongWrist * W) / f.pxPerMm - WRIST_OFFSET_MM;
        this.place(j.root, f, { ...adj, scale: adj.scale * fit }, bangleStack + alongMm);
        // Gravity: a loose bangle rests on the upper side of the forearm with the gap underneath,
        // instead of floating centred like a hoop. Shift it "down" (perpendicular to the arm).
        const axis = new THREE.Vector3(0, 0, 1).applyQuaternion(f.quaternion);
        const down = new THREE.Vector3(0, -1, 0).addScaledVector(axis, axis.y);
        const sag = Math.max(0, inner * fit * adj.scale - half * 0.92) * f.pxPerMm;
        if (down.lengthSq() > 1e-4) j.root.position.addScaledVector(down.normalize(), sag * Math.min(1, down.length() * 1.2));
        // Real stacks sit touching, each bangle resting against the next.
        bangleStack += ((j.widthMm ?? 5) + 0.3) * fit;
        j.root.visible = true;
        const o = this.occ.wrist;
        this.place(o, f, { ...adj, slide: 0, rotation: 0, scale: 1 }, 55);
        o.scale.set(half * 0.97 * f.pxPerMm, half * 0.74 * f.pxPerMm, 150 * f.pxPerMm);
        o.visible = true;
      } else if (spec.type === "ring" && a.fingers) {
        const finger = item.finger ?? (spec as RingSpec).finger;
        const f = a.fingers[finger];
        const j = jewels[0];
        const inner = j.innerRadiusMm ?? 8.5;
        // Fit snugly to the measured finger width when available.
        const fit = f.widthPx ? THREE.MathUtils.clamp((f.widthPx / 2 / f.pxPerMm) * 1.04 / inner, 0.6, 1.5) : 1;
        this.place(j.root, f, { ...adj, scale: adj.scale * fit });
        j.root.visible = true;
        const o = this.occ.fingers[finger];
        this.place(o, f, { ...adj, rotation: 0, scale: 1 });
        const r = inner * fit * adj.scale * 0.95 * f.pxPerMm;
        o.scale.set(r, r * 0.86, 60 * f.pxPerMm);
        o.visible = true;
      } else if (spec.type === "earring" && a.earLeftImage && a.earRightImage) {
        const frames = [a.earLeftImage, a.earRightImage];
        jewels.forEach((j, i) => {
          const f = frames[i];
          // Mirror the image-left piece so asymmetric details (hoop tilt) face outward on both sides.
          const side = i === 0 ? -1 : 1;
          this.place(j.root, f, { ...adj, x: adj.x * side }, 0, i === 0);
          j.root.visible = f.visible > 0.45;
          this.swing(`${key}:${i}`, j, f, dt, f.roll ?? 0, i === 0);
        });
      } else if (spec.type === "necklace" && a.neck) {
        const j = jewels[0];
        this.place(j.root, a.neck, adj);
        j.root.visible = true;
        const xAxis = new THREE.Vector3(1, 0, 0).applyQuaternion(a.neck.quaternion);
        this.swing(key, j, a.neck, dt, Math.atan2(xAxis.y, xAxis.x));
        const o = this.occ.neck;
        o.position
          .copy(a.neck.position)
          .add(new THREE.Vector3(0, 95, -42).multiplyScalar(a.neck.pxPerMm).applyQuaternion(a.neck.quaternion))
          .add(new THREE.Vector3(adj.x, adj.y, 0).multiplyScalar(a.neck.pxPerMm));
        o.quaternion.copy(a.neck.quaternion);
        o.scale.set(50 * a.neck.pxPerMm * adj.scale, 230 * a.neck.pxPerMm, 46 * a.neck.pxPerMm * adj.scale);
        o.visible = true;
      } else {
        hide();
      }
    }
  }

  private sampleLight() {
    const src = this.bg?.image as CanvasImageSource | undefined;
    if (!src) return;
    const ctx = this.sampler.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    try {
      ctx.drawImage(src, 0, 0, 24, 24);
    } catch {
      return;
    }
    const d = ctx.getImageData(0, 0, 24, 24).data;
    let r = 0, g = 0, b = 0, centre = 0, edge = 0, nc = 0, ne = 0;
    for (let y = 0; y < 24; y++)
      for (let x = 0; x < 24; x++) {
        const i = (y * 24 + x) * 4;
        const L = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
        r += d[i];
        g += d[i + 1];
        b += d[i + 2];
        if (x > 6 && x < 18 && y > 5 && y < 19) {
          centre += L;
          nc++;
        } else {
          edge += L;
          ne++;
        }
      }
    const n = 24 * 24;
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / n / 255;
    const warmth = (r + 1) / (b + 1);
    const reading = { luminance: lum, backlit: edge / ne > 0.18 && centre / nc < (edge / ne) * 0.6, warmth };
    // Match the jewellery's exposure and tint to the room so metal doesn't glow in a dim scene.
    // Narrow range: a bright white wall must not push exposure up and bleach gold toward silver.
    const target = THREE.MathUtils.clamp(0.86 + lum * 0.3, 0.88, 1.12);
    this.renderer.toneMappingExposure += (target - this.renderer.toneMappingExposure) * 0.3;
    const tint = new THREE.Color(r / n / 255, g / n / 255, b / n / 255);
    const max = Math.max(tint.r, tint.g, tint.b, 1e-3);
    this.key.color.setRGB(0.55 + (0.45 * tint.r) / max, 0.55 + (0.45 * tint.g) / max, 0.55 + (0.45 * tint.b) / max);
    this.onLight?.(reading);
  }

  frame() {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this.layout(dt);
    this.debugPts.visible = this.showDebug && this.tracking;
    if (this.frameNo++ % 20 === 0) this.sampleLight();
    this.draw();
  }

  private draw() {
    const r = this.renderer;
    if (!this.split) {
      r.setScissorTest(false);
      r.render(this.scene, this.camera);
      return;
    }
    const cut = Math.round(this.split.at * this.W);
    const [bx, bw, ax, aw] = this.split.beforeOnStageRight ? [cut, this.W - cut, 0, cut] : [0, cut, cut, this.W - cut];
    r.setScissorTest(true);
    r.setScissor(ax, 0, aw, this.H);
    r.setViewport(0, 0, this.W, this.H);
    r.render(this.scene, this.camera);
    const vis = this.jewelRoot.visible;
    this.jewelRoot.visible = false;
    this.debugPts.visible = false;
    r.setScissor(bx, 0, bw, this.H);
    r.render(this.scene, this.camera);
    this.jewelRoot.visible = vis;
    r.setScissorTest(false);
  }

  /** Renders the current frame and returns a JPEG. Mirrors to match what the user sees. */
  async capture(mirror: boolean, caption: string): Promise<Blob> {
    const split = this.split;
    this.split = null;
    const dbg = this.debugPts.visible;
    this.debugPts.visible = false;
    this.draw();
    const out = document.createElement("canvas");
    out.width = this.W;
    out.height = this.H;
    const ctx = out.getContext("2d")!;
    if (mirror) {
      ctx.translate(this.W, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(this.renderer.domElement, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const pad = Math.round(this.W * 0.025);
    const fs = Math.max(12, Math.round(this.W * 0.016));
    ctx.font = `500 ${fs}px ui-sans-serif, system-ui, sans-serif`;
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    const tw = ctx.measureText(caption).width;
    ctx.fillRect(pad - fs * 0.6, this.H - pad - fs * 1.5, tw + fs * 1.2, fs * 2);
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.fillText(caption, pad, this.H - pad - fs * 0.15);
    this.split = split;
    this.debugPts.visible = dbg;
    return new Promise((res, rej) => out.toBlob((b) => (b ? res(b) : rej(new Error("capture failed"))), "image/jpeg", 0.92));
  }

  dispose() {
    this.setItems([]);
    this.bg?.dispose();
    this.scene.environment?.dispose();
    this.occRoot.children.forEach((m) => (m as THREE.Mesh).geometry.dispose());
    this.debugPts.geometry.dispose();
    this.renderer.dispose();
  }
}
