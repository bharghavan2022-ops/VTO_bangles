"use client";

import { ErrorState } from "@/components/States";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import type { Capability } from "@/lib/types";

const STATUS: Record<Capability["status"], { label: string; cls: string }> = {
  functional: { label: "Fully functional", cls: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  simulated: { label: "Simulated / approximate", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  "awaiting-assets": { label: "Awaiting real assets", cls: "bg-sky-50 text-sky-800 border-sky-200" },
  "needs-research": { label: "Needs more model work", cls: "bg-stone-100 text-stone-700 border-stone-200" },
};

const TRACKING = [
  ["Bangles & bracelets", "Hand Landmarker · 21 points", "The wrist landmark, plus a forearm axis extrapolated from the wrist→middle-knuckle line. The back of the hand comes from the knuckle fan and handedness. A hidden forearm cylinder masks the back half of the bangle."],
  ["Rings", "Hand Landmarker · 21 points", "Placed between the base knuckle (MCP) and middle joint (PIP) of the chosen finger, and aligned to that bone. A hidden finger cylinder masks the back of the band."],
  ["Earrings", "Face Landmarker · 478 points", "There are no ear landmarks, so earlobes are estimated from the jaw/ear contour. The far earring hides as you turn your head. Drops swing with simulated gravity."],
  ["Necklaces", "Pose Landmarker · 33 points", "The neck base is inferred from the shoulders and mouth. The chain follows the shoulder line and body roll, and a hidden neck cylinder masks the back."],
];

export function AboutClient() {
  const caps = useApi(() => api.capabilities(), []);
  return (
    <div className="mx-auto max-w-5xl px-5 py-12 md:px-8">
      <p className="eyebrow">Transparency</p>
      <h1 className="display mt-3 text-5xl md:text-6xl">What&rsquo;s real in this demo</h1>
      <p className="mt-5 max-w-2xl leading-relaxed text-muted">
        The try-on runs real computer vision in your browser and renders real 3D geometry. Some things it can&rsquo;t
        know, such as your actual wrist size, so we approximate them and say so here.
      </p>

      <section className="mt-12">
        <h2 className="display text-3xl">Capability matrix</h2>
        {caps.error && <ErrorState message={caps.error} retry={caps.retry} />}
        <div className="mt-6 divide-y divide-line border-y border-line">
          {(caps.data ?? []).map((c) => (
            <div key={c.feature} className="grid gap-2 py-5 md:grid-cols-[220px_180px_1fr] md:gap-6">
              <p className="font-semibold">{c.feature}</p>
              <p>
                <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[0.68rem] font-semibold ${STATUS[c.status].cls}`}>{STATUS[c.status].label}</span>
              </p>
              <p className="text-sm leading-relaxed text-muted">{c.detail}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-14">
        <h2 className="display text-3xl">Tracking by category</h2>
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          {TRACKING.map(([t, m, d]) => (
            <div key={t} className="bg-ivory p-6">
              <p className="display text-2xl">{t}</p>
              <p className="eyebrow mt-1">{m}</p>
              <p className="mt-3 text-sm leading-relaxed text-muted">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-14 grid gap-6 md:grid-cols-2">
        <div>
          <h2 className="display text-3xl">Privacy</h2>
          <ul className="mt-4 space-y-2 text-sm leading-relaxed text-muted">
            <li>We ask for the camera only when you tap <em>Use my camera</em>.</li>
            <li>Video frames go to on-device models (WebAssembly/WebGL) and are never sent to a server.</li>
            <li>Exiting the studio stops the camera immediately.</li>
            <li>Photos you upload stay in the browser tab.</li>
            <li>We upload a captured image only if you tick the consent box and create a share link. It&rsquo;s re-encoded without metadata, expires after 7 days, and you can delete it any time.</li>
          </ul>
        </div>
        <div>
          <h2 className="display text-3xl">Best results</h2>
          <ul className="mt-4 space-y-2 text-sm leading-relaxed text-muted">
            <li>Use soft, even light from the front. Avoid a bright window behind you.</li>
            <li>For bangles and rings, show one hand at a time, back of the hand toward the camera.</li>
            <li>For earrings, tuck your hair back and keep your ears in view.</li>
            <li>For necklaces, step back so your neckline and both shoulders are visible.</li>
          </ul>
        </div>
      </section>
    </div>
  );
}
