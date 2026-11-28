"use client";

import { Close } from "@/components/icons";
import { METAL_SHORT, METAL_SWATCH, metalsOf, money, pickVariant, sizeLabel, sizesOf } from "@/lib/format";
import type { FingerName, MetalId, RingSpec } from "@/lib/types";
import type { Adjust, ItemPatch, WornItem } from "../render/TryOnRenderer";
import type { SessionStatus } from "./session";

const FINGERS: FingerName[] = ["index", "middle", "ring", "pinky"];

function Slider({ label, value, min, max, step, unit, onChange }: { label: string; value: number; min: number; max: number; step: number; unit: string; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="flex justify-between text-[0.68rem] uppercase tracking-[0.16em] text-white/60">
        {label}
        <span className="tabular-nums text-white/85 normal-case tracking-normal">
          {unit === "×" ? `${value.toFixed(2)}×` : `${value > 0 ? "+" : ""}${value.toFixed(0)} ${unit}`}
        </span>
      </span>
      <input type="range" className="lux mt-3" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} />
    </label>
  );
}

export function AdjustPanel({
  item,
  onChange,
  onClose,
  onReset,
  status,
  flipHand,
  onFlipHand,
  quality,
  onQuality,
  debug,
  onDebug,
}: {
  item: WornItem;
  onChange: (patch: ItemPatch) => void;
  onClose: () => void;
  onReset: () => void;
  status: SessionStatus;
  flipHand: boolean;
  onFlipHand: (v: boolean) => void;
  quality: "high" | "low";
  onQuality: (q: "high" | "low") => void;
  debug: boolean;
  onDebug: (v: boolean) => void;
}) {
  const p = item.product;
  const a = item.adjust;
  const sizes = sizesOf(p);
  const spec = p.try_on.model.spec;
  const axial = spec.type === "bangle" || spec.type === "ring";
  const v = pickVariant(p, item.metal, item.size);
  const set = (k: keyof Adjust) => (val: number) => onChange({ adjust: { [k]: val } });

  return (
    <div className="glass flex max-h-[62vh] flex-col overflow-hidden rounded-t-3xl text-white md:max-h-[calc(100vh-7rem)] md:rounded-3xl">
      <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
        <div>
          <p className="display text-xl leading-tight">{p.name}</p>
          <p className="mt-0.5 text-xs text-white/60">{money(v.price)} · {v.label}</p>
        </div>
        <button onClick={onClose} aria-label="Close adjustments" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/20">
          <Close size={16} />
        </button>
      </div>
      <div className="space-y-6 overflow-y-auto px-5 py-5">
        <div>
          <p className="mb-2.5 text-[0.68rem] uppercase tracking-[0.16em] text-white/60">Metal</p>
          <div className="flex gap-2.5">
            {metalsOf(p).map((m: MetalId) => (
              <button key={m} onClick={() => onChange({ metal: m })} aria-label={METAL_SHORT[m]} title={METAL_SHORT[m]}
                className={`h-8 w-8 rounded-full ring-offset-2 ring-offset-black/60 ${item.metal === m ? "ring-2 ring-white" : ""}`} style={{ background: METAL_SWATCH[m] }} />
            ))}
          </div>
        </div>
        {sizes.length > 0 && (
          <div>
            <p className="mb-2.5 text-[0.68rem] uppercase tracking-[0.16em] text-white/60">Size (changes the rendered diameter)</p>
            <div className="flex flex-wrap gap-2">
              {sizes.map((s) => (
                <button key={s} onClick={() => onChange({ size: s })} className={`rounded-full border px-3 py-1 text-xs ${item.size === s ? "border-white bg-white text-ink" : "border-white/25 text-white/80"}`}>
                  {sizeLabel(s)}
                </button>
              ))}
            </div>
          </div>
        )}
        {spec.type === "ring" && (
          <div>
            <p className="mb-2.5 text-[0.68rem] uppercase tracking-[0.16em] text-white/60">Finger</p>
            <div className="grid grid-cols-4 gap-2">
              {FINGERS.map((f) => (
                <button key={f} onClick={() => onChange({ finger: f })} className={`rounded-full border py-1.5 text-xs capitalize ${(item.finger ?? (spec as RingSpec).finger) === f ? "border-white bg-white text-ink" : "border-white/25 text-white/80"}`}>
                  {f}
                </button>
              ))}
            </div>
          </div>
        )}
        <Slider label="Scale" value={a.scale} min={0.7} max={1.4} step={0.01} unit="×" onChange={set("scale")} />
        {axial && <Slider label={spec.type === "ring" ? "Along finger" : "Along forearm"} value={a.slide} min={-15} max={40} step={1} unit="mm" onChange={set("slide")} />}
        <Slider label="Rotate" value={a.rotation} min={-60} max={60} step={1} unit="°" onChange={set("rotation")} />
        <div className="grid grid-cols-2 gap-4">
          <Slider label="Horizontal" value={a.x} min={-30} max={30} step={1} unit="mm" onChange={set("x")} />
          <Slider label="Vertical" value={a.y} min={-30} max={30} step={1} unit="mm" onChange={set("y")} />
        </div>
        <p className="text-[0.7rem] text-white/50">Tip: drag on the image to move the piece. Pinch or scroll to scale it.</p>
        <button onClick={onReset} className="btn btn-glass h-10 w-full">Reset placement</button>

        <div className="space-y-3 border-t border-white/10 pt-5 text-xs">
          {p.try_on.tracker === "hand" && (
            <label className="flex items-center justify-between gap-3">
              <span className="text-white/75">Show on the other side of the hand<br /><span className="text-white/45">Use this if the stone appears on your palm</span></span>
              <input type="checkbox" checked={flipHand} onChange={(e) => onFlipHand(e.target.checked)} className="h-4 w-4 accent-white" />
            </label>
          )}
          <label className="flex items-center justify-between gap-3">
            <span className="text-white/75">High-quality refractive gems<br /><span className="text-white/45">Turn this off on slower phones</span></span>
            <input type="checkbox" checked={quality === "high"} onChange={(e) => onQuality(e.target.checked ? "high" : "low")} className="h-4 w-4 accent-white" />
          </label>
          <label className="flex items-center justify-between gap-3">
            <span className="text-white/75">Show tracking points and performance</span>
            <input type="checkbox" checked={debug} onChange={(e) => onDebug(e.target.checked)} className="h-4 w-4 accent-white" />
          </label>
          {status.metrics.handBreadthMm && (
            <p className="rounded-xl bg-white/5 p-3 leading-relaxed text-white/60">
              Model-estimated hand breadth ≈ {status.metrics.handBreadthMm.toFixed(0)} mm and wrist width ≈ {status.metrics.wristWidthMm.toFixed(0)} mm.
              These are rough estimates, not a fit measurement.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
