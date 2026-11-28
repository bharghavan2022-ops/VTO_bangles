"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, Close, Flip, Sliders, Split, Upload } from "@/components/icons";
import { ProductImage } from "@/components/ProductImage";
import { api } from "@/lib/api";
import { metalsOf, sizesOf } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import type { Category, MetalId, Product, RingSpec } from "@/lib/types";
import { useCamera } from "../camera/useCamera";
import type { Quality } from "../jewellery/materials";
import { DEFAULT_ADJUST, type Adjust, type ItemPatch, type WornItem } from "../render/TryOnRenderer";
import { AdjustPanel } from "./AdjustPanel";
import { CaptureSheet } from "./CaptureSheet";
import { PrivacyGate } from "./PrivacyGate";
import { ProductRail } from "./ProductRail";
import { TryOnSession, type SessionStatus } from "./session";
import { Hint, StatusPill } from "./StatusPill";

type Mode = "gate" | "live" | "photo";

const INITIAL_STATUS: SessionStatus = { phase: "idle", message: "", fps: 0, inferenceMs: 0, confidence: 0, light: null, metrics: {} };
const MAX_PHOTO_SIDE = 1600;

function defaultQuality(): Quality {
  const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  return mobile || (navigator.hardwareConcurrency ?? 8) <= 4 ? "low" : "high";
}

function newItem(p: Product, metal?: MetalId | null, size?: string | null, key?: string): WornItem {
  const metals = metalsOf(p);
  const sizes = sizesOf(p);
  return {
    key: key ?? `${p.id}:${Math.random().toString(36).slice(2, 8)}`,
    product: p,
    metal: metal && metals.includes(metal) ? metal : metals[0],
    size: size && sizes.includes(size) ? size : sizes[Math.floor((sizes.length - 1) / 2)] ?? null,
    finger: p.try_on.model.spec.type === "ring" ? (p.try_on.model.spec as RingSpec).finger : undefined,
    adjust: { ...DEFAULT_ADJUST, scale: p.try_on.defaults.scale },
  };
}

/** Maps screen coordinates on the stage to the canvas's source-pixel space (honours object-fit + mirroring). */
function stageMapping(canvas: HTMLCanvasElement, W: number, H: number) {
  const r = canvas.getBoundingClientRect();
  const cover = getComputedStyle(canvas).objectFit === "cover";
  const s = cover ? Math.max(r.width / W, r.height / H) : Math.min(r.width / W, r.height / H);
  return { rect: r, scale: s, ox: (r.width - W * s) / 2, oy: (r.height - H * s) / 2 };
}

export default function Studio() {
  const sp = useSearchParams();
  const router = useRouter();
  const all = useApi(() => api.products(), []);
  const products = useMemo(() => all.data?.items ?? [], [all.data]);

  const { videoRef, state: camState, facing, canSwitch, dims, start: camStart, stop: camStop, switchCamera } = useCamera();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const sessionRef = useRef<TryOnSession | null>(null);
  const photoRef = useRef<HTMLCanvasElement | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<Mode>("gate");
  const [itemsState, setItems] = useState<WornItem[] | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [categoryState, setCategory] = useState<Category | null>(null);
  const [status, setStatus] = useState<SessionStatus>(INITIAL_STATUS);
  const [quality, setQuality] = useState<Quality>(defaultQuality);
  const [debug, setDebug] = useState(false);
  const [flipHand, setFlipHand] = useState(false);
  const [panel, setPanel] = useState(false);
  const [split, setSplit] = useState<number | null>(null);
  const [shot, setShot] = useState<Blob | null>(null);
  const [flash, setFlash] = useState(0);
  const [photoError, setPhotoError] = useState<string | null>(null);

  // Height of the control dock (buttons + rail). Photos, and the camera on wide screens, are fitted
  // into the space above it so the wrist or neck never ends up hidden underneath the controls.
  const dockRef = useRef<HTMLDivElement>(null);
  const [dockH, setDockH] = useState(0);
  const [wide, setWide] = useState(() => window.matchMedia("(min-width: 768px)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const onMq = () => setWide(mq.matches);
    mq.addEventListener("change", onMq);
    const el = dockRef.current;
    const ro = el ? new ResizeObserver(() => setDockH(el.offsetHeight)) : null;
    if (el && ro) ro.observe(el);
    return () => {
      mq.removeEventListener("change", onMq);
      ro?.disconnect();
    };
  }, [mode]);

  // The initial look comes from the URL until the user changes it.
  const seed = useMemo(() => {
    if (!products.length) return [];
    const p = products.find((x) => x.id === sp.get("product")) ?? products.find((x) => x.featured) ?? products[0];
    return [newItem(p, sp.get("metal") as MetalId | null, sp.get("size"), `${p.id}:seed`)];
  }, [products, sp]);
  const items = itemsState ?? seed;
  const category = categoryState ?? items[0]?.product.category ?? "bangles";

  const mirrored = mode === "live" && facing === "user";
  const tracker = items[0]?.product.try_on.tracker;
  const active = items.find((i) => i.key === activeKey) ?? items[0];

  // Latest values for effects that re-create the session (synced before those effects run).
  const latest = useRef({ items, mode, debug, flipHand });
  useEffect(() => {
    latest.current = { items, mode, debug, flipHand };
  });

  // ── Session lifecycle (re-created when render quality changes) ─────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const s = new TryOnSession(canvas, quality, setStatus);
    sessionRef.current = s;
    const l = latest.current;
    s.renderer.showDebug = l.debug;
    s.solver.flipHandedness = l.flipHand;
    s.setItems(l.items);
    if (l.items[0]) void s.setTracker(l.items[0].product.try_on.tracker);
    const v = videoRef.current;
    if (l.mode === "live" && v && v.videoWidth) s.useVideo(v);
    else if (l.mode === "photo" && photoRef.current) void s.useImage(photoRef.current);
    return () => {
      s.dispose();
      if (sessionRef.current === s) sessionRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quality]);

  useEffect(() => () => TryOnSession.releaseModels(), []);

  useEffect(() => {
    const s = sessionRef.current;
    if (!s) return;
    s.setItems(items);
    if (tracker) void s.setTracker(tracker);
  }, [items, tracker]);

  useEffect(() => {
    if (sessionRef.current) sessionRef.current.renderer.showDebug = debug;
  }, [debug]);
  useEffect(() => {
    if (sessionRef.current) sessionRef.current.solver.flipHandedness = flipHand;
  }, [flipHand]);

  // Attach the live camera whenever a stream (re)starts, e.g. after switching cameras.
  useEffect(() => {
    const v = videoRef.current;
    if (camState === "live" && dims && v && sessionRef.current) {
      sessionRef.current.useVideo(v);
      setMode("live");
    }
  }, [camState, dims, facing, videoRef]);

  // Before/after split: convert the on-screen divider into a stage-space fraction.
  useEffect(() => {
    const s = sessionRef.current;
    const c = canvasRef.current;
    if (!s || !c) return;
    if (split === null) return s.setSplit(null, mirrored);
    const { rect, scale, ox } = stageMapping(c, s.renderer.W, s.renderer.H);
    let x = (split * rect.width - ox) / scale;
    if (mirrored) x = s.renderer.W - x;
    s.setSplit(Math.min(1, Math.max(0, x / s.renderer.W)), mirrored);
  }, [split, mirrored]);

  // Esc closes sheets.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (shot) setShot(null);
      else if (panel) setPanel(false);
      else if (split !== null) setSplit(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shot, panel, split]);

  // ── Actions ─────────────────────────────────────────────────────────────
  const startCamera = () => {
    setPhotoError(null);
    void camStart(facing);
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) return setPhotoError("Please choose an image file.");
    try {
      const bmp = await createImageBitmap(f);
      const k = Math.min(1, MAX_PHOTO_SIDE / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas");
      c.width = Math.round(bmp.width * k);
      c.height = Math.round(bmp.height * k);
      c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
      bmp.close();
      photoRef.current = c;
      camStop(); // a photo replaces the live feed, so release the camera
      setMode("photo");
      setSplit(null);
      await sessionRef.current?.useImage(c);
    } catch {
      setPhotoError("That image couldn't be read. Try a JPEG or PNG.");
    }
  };

  const select = (p: Product) => {
    const worn = items.find((i) => i.product.id === p.id);
    if (worn) return setActiveKey(worn.key);
    const it = newItem(p, active?.metal);
    // Swapping to another piece of the same kind keeps the user's fine-tuned placement.
    if (active && active.product.category === p.category) it.adjust = { ...active.adjust };
    if (!active || p.try_on.tracker !== tracker || items.length === 1) {
      setItems([it]);
      setActiveKey(it.key);
    } else {
      setItems(items.map((i) => (i.key === active.key ? it : i)));
      setActiveKey(it.key);
    }
  };

  const canLayer = (p: Product) => {
    if (!items.length || p.try_on.tracker !== tracker) return false;
    const bangles = items.filter((i) => i.product.category === "bangles").length;
    const rings = items.filter((i) => i.product.category === "rings").length;
    if (p.category === "bangles") return bangles < 3 && (bangles > 0 || rings > 0);
    if (p.category === "rings") return rings === 0;
    return false;
  };
  const layer = (p: Product) => {
    const it = newItem(p, active?.metal);
    setItems([...items, it]);
    setActiveKey(it.key);
  };
  const remove = (key: string) => {
    const next = items.filter((i) => i.key !== key);
    setItems(next);
    if (activeKey === key) setActiveKey(next[0]?.key ?? null);
  };

  const patchActive = useCallback(
    (patch: ItemPatch) => {
      setItems((prev) => {
        const cur = prev ?? seed;
        const target = activeKey ?? cur[0]?.key;
        return cur.map((i) => (i.key === target ? { ...i, ...patch, adjust: { ...i.adjust, ...(patch.adjust ?? {}) } } : i));
      });
    },
    [activeKey, seed],
  );

  const capture = async () => {
    const s = sessionRef.current;
    if (!s) return;
    setFlash((n) => n + 1);
    const blob = await s.capture(mirrored, "Maison Lumière · virtual try-on (simulated preview)");
    setShot(blob);
  };

  const exit = () => {
    camStop();
    const id = items[0]?.product.id;
    router.push(id ? `/product/${id}` : "/collection");
  };

  // ── Direct manipulation: drag to move, pinch / wheel to scale ───────────
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ adjust: Adjust; dist: number; x: number; y: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if (!active || split !== null) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    const dist = pts.length > 1 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0;
    gesture.current = { adjust: { ...active.adjust }, dist, x: e.clientX, y: e.clientY };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const g = gesture.current;
    const s = sessionRef.current;
    const c = canvasRef.current;
    if (!g || !s || !c || !pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    if (pts.length > 1 && g.dist > 0) {
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      patchActive({ adjust: { scale: Math.min(1.4, Math.max(0.7, g.adjust.scale * (d / g.dist))) } });
      return;
    }
    const { scale } = stageMapping(c, s.renderer.W, s.renderer.H);
    const mmPerScreenPx = 1 / (scale * s.renderer.pxPerMm);
    const dx = (e.clientX - g.x) * mmPerScreenPx * (mirrored ? -1 : 1);
    const dy = -(e.clientY - g.y) * mmPerScreenPx;
    patchActive({ adjust: { x: Math.max(-60, Math.min(60, g.adjust.x + dx)), y: Math.max(-60, Math.min(60, g.adjust.y + dy)) } });
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    gesture.current = null;
  };
  const onWheel = (e: React.WheelEvent) => {
    if (!active) return;
    patchActive({ adjust: { scale: Math.min(1.4, Math.max(0.7, active.adjust.scale * Math.exp(-e.deltaY * 0.0012))) } });
  };

  // ── Render ──────────────────────────────────────────────────────────────
  const firstProduct = items[0]?.product;
  const hint = mode === "photo" ? status.message : mode === "live" ? status.message : "";

  return (
    <div className="fixed inset-0 overflow-hidden bg-noir text-white" style={{ height: "100dvh" }}>
      <video ref={videoRef} playsInline muted className="pointer-events-none absolute h-px w-px opacity-0" aria-hidden />
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />

      {/* Stage */}
      <div
        ref={stageRef}
        className={`absolute inset-x-0 top-0 transition-opacity duration-700 ${mode === "gate" ? "opacity-0" : "opacity-100"}`}
        style={{ bottom: mode === "photo" || wide ? dockH : 0 }}
      >
        <canvas
          key={quality}
          ref={canvasRef}
          className={`h-full w-full ${mode === "photo" ? "object-contain" : "object-cover md:object-contain"}`}
          style={{ transform: mirrored ? "scaleX(-1)" : undefined }}
          aria-label="Virtual try-on view"
        />
        <div
          className={`absolute inset-0 touch-none ${active ? "cursor-grab active:cursor-grabbing" : ""}`}
          aria-label="Drag to move the piece, pinch or scroll to resize"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={onWheel}
        />
        {split !== null && <SplitHandle value={split} onChange={setSplit} />}
        <AnimatePresence>
          {flash > 0 && (
            <motion.div key={flash} className="pointer-events-none absolute inset-0 bg-white" initial={{ opacity: 0.85 }} animate={{ opacity: 0 }} transition={{ duration: 0.5 }} />
          )}
        </AnimatePresence>
      </div>

      {/* Gate */}
      <AnimatePresence>
        {mode === "gate" && (
          <motion.div className="absolute inset-0 flex items-center justify-center overflow-y-auto py-10" exit={{ opacity: 0, pointerEvents: "none" }} transition={{ duration: 0.4 }}>
            {firstProduct && (
              <div className="pointer-events-none absolute inset-0 grid place-items-center">
                <div className="aspect-square h-[85vmin] opacity-20 mix-blend-luminosity [mask-image:radial-gradient(closest-side,black_35%,transparent_100%)]">
                  <ProductImage product={firstProduct} metal={items[0]?.metal} px={900} className="h-full w-full" />
                </div>
              </div>
            )}
            <div className="flex w-full flex-col items-center">
              <PrivacyGate productName={firstProduct?.name} camState={camState} busy={camState === "requesting"} onCamera={startCamera} onPhoto={() => fileRef.current?.click()} />
              {photoError && <p className="mt-4 text-sm text-red-300">{photoError}</p>}
              {all.error && <p className="mt-4 max-w-sm px-6 text-center text-sm text-red-300">{all.error}</p>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top bar: the bar itself is click-through so the stage underneath stays draggable */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] md:p-5 [&_button]:pointer-events-auto [&_[role=status]]:pointer-events-auto">
        <button onClick={exit} className="glass grid h-11 w-11 place-items-center rounded-full" aria-label="Exit try-on and stop camera">
          <Close size={20} />
        </button>
        {mode !== "gate" && <StatusPill s={status} showStats={debug} />}
        <div className="flex gap-2">
          {mode === "live" && canSwitch && (
            <button onClick={() => void switchCamera()} className="glass grid h-11 w-11 place-items-center rounded-full" aria-label="Switch camera">
              <Flip size={19} />
            </button>
          )}
          {mode !== "gate" && (
            <button
              onClick={() => (mode === "live" ? fileRef.current?.click() : startCamera())}
              className="glass grid h-11 w-11 place-items-center rounded-full"
              aria-label={mode === "live" ? "Use a photo instead" : "Use the camera"}
              title={mode === "live" ? "Use a photo instead" : "Use the camera"}
            >
              {mode === "live" ? <Upload size={19} /> : <Camera size={19} />}
            </button>
          )}
        </div>
      </div>

      {mode === "photo" && (
        <div className="pointer-events-none absolute inset-x-0 top-[4.5rem] z-10 flex justify-center px-4 md:top-20">
          <p className="glass rounded-full px-4 py-1.5 text-center text-[0.68rem] text-white/80">
            Photo mode · simulated placement from detected landmarks, not a fit measurement
          </p>
        </div>
      )}

      {/* Bottom controls */}
      {mode !== "gate" && (
        // Click-through overlay: only the controls themselves catch the pointer, so the piece
        // can be dragged anywhere on the stage, including behind the hint and rail rows.
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 pb-[max(0.75rem,env(safe-area-inset-bottom))] [&_button]:pointer-events-auto [&_select]:pointer-events-auto">
          <div className="mb-3 px-4">
            <Hint text={hint} />
          </div>

          {items.length > 1 && (
            <div className="no-scrollbar mb-3 flex justify-center gap-2 overflow-x-auto px-4">
              {items.map((i) => (
                <span key={i.key} className={`glass pointer-events-auto flex shrink-0 items-center gap-1 rounded-full py-1 pl-3 pr-1 text-[0.7rem] ${i.key === active?.key ? "!bg-white !text-ink" : ""}`}>
                  <button onClick={() => setActiveKey(i.key)}>{i.product.name.split(" ")[0]}</button>
                  <button onClick={() => remove(i.key)} aria-label={`Remove ${i.product.name}`} className="grid h-5 w-5 place-items-center rounded-full hover:bg-black/10">
                    <Close size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div ref={dockRef}>
          <div className="mb-4 flex items-center justify-center gap-6">
            <button onClick={() => setPanel((v) => !v)} className={`glass grid h-12 w-12 place-items-center rounded-full ${panel ? "!bg-white !text-ink" : ""}`} aria-label="Adjust placement" aria-pressed={panel}>
              <Sliders size={20} />
            </button>
            <button onClick={() => void capture()} className="grid h-[4.5rem] w-[4.5rem] place-items-center rounded-full border-2 border-white/90 transition active:scale-95" aria-label="Capture photo">
              <span className="h-14 w-14 rounded-full bg-white" />
            </button>
            <button onClick={() => setSplit((v) => (v === null ? 0.5 : null))} className={`glass grid h-12 w-12 place-items-center rounded-full ${split !== null ? "!bg-white !text-ink" : ""}`} aria-label="Before and after comparison" aria-pressed={split !== null}>
              <Split size={20} />
            </button>
          </div>

          <div className="bg-gradient-to-t from-black/70 to-transparent pt-3">
            <ProductRail
              products={products}
              category={category}
              onCategory={setCategory}
              wornIds={items.map((i) => i.product.id)}
              activeId={active?.product.id ?? null}
              onSelect={select}
              onLayer={layer}
              canLayer={canLayer}
            />
          </div>
          </div>
        </div>
      )}

      {/* Adjust panel: bottom sheet on mobile, side panel on desktop */}
      <AnimatePresence>
        {panel && active && mode !== "gate" && (
          <motion.div
            className="absolute inset-x-0 bottom-0 z-30 md:inset-x-auto md:bottom-auto md:right-5 md:top-20 md:w-[360px]"
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          >
            <AdjustPanel
              item={active}
              onChange={patchActive}
              onClose={() => setPanel(false)}
              onReset={() => patchActive({ adjust: { ...DEFAULT_ADJUST } })}
              status={status}
              flipHand={flipHand}
              onFlipHand={setFlipHand}
              quality={quality}
              onQuality={setQuality}
              debug={debug}
              onDebug={setDebug}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {shot && <CaptureSheet blob={shot} productIds={items.map((i) => i.product.id)} productNames={items.map((i) => i.product.name).join(", ")} onClose={() => setShot(null)} />}
      </AnimatePresence>
    </div>
  );
}

function SplitHandle({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const move = (e: React.PointerEvent) => {
    if (!(e.buttons & 1)) return;
    const r = ref.current!.getBoundingClientRect();
    onChange(Math.min(0.98, Math.max(0.02, (e.clientX - r.left) / r.width)));
  };
  return (
    <div ref={ref} className="absolute inset-0 touch-none" onPointerDown={(e) => { (e.target as Element).setPointerCapture(e.pointerId); move(e); }} onPointerMove={move}>
      <div className="pointer-events-none absolute inset-y-0 w-px bg-white/90 shadow-[0_0_12px_rgba(0,0,0,0.5)]" style={{ left: `${value * 100}%` }}>
        <div className="absolute left-1/2 top-1/2 grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-ink shadow-lg">
          <Split size={18} />
        </div>
      </div>
      <span className="glass pointer-events-none absolute left-4 top-1/3 rounded-full px-3 py-1 text-[0.62rem] uppercase tracking-[0.18em]">Before</span>
      <span className="glass pointer-events-none absolute right-4 top-1/3 rounded-full px-3 py-1 text-[0.62rem] uppercase tracking-[0.18em]">After</span>
    </div>
  );
}
