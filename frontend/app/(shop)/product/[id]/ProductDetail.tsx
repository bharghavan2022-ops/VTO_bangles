"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Camera, Compare, Heart, Upload } from "@/components/icons";
import { ProductCard } from "@/components/ProductCard";
import { ProductViewer } from "@/components/ProductViewer";
import { DemoNotice, ErrorState } from "@/components/States";
import { api } from "@/lib/api";
import { CATEGORY_LABEL, METAL_SHORT, METAL_SWATCH, metalsOf, money, pickVariant, sizeLabel, sizesOf } from "@/lib/format";
import { useCompare, useFavourites } from "@/lib/stores";
import { useApi } from "@/lib/useApi";
import type { MetalId, Product } from "@/lib/types";

export function ProductDetail() {
  const { id } = useParams<{ id: string }>();
  const res = useApi(() => api.product(id), [id]);
  if (res.error) return <ErrorState message={res.error} retry={res.retry} />;
  if (!res.data) return <div className="mx-auto grid max-w-7xl gap-10 px-5 py-10 md:grid-cols-2 md:px-8"><div className="shimmer aspect-square" /><div className="shimmer h-64" /></div>;
  return <Detail key={res.data.id} p={res.data} />;
}

function Detail({ p }: { p: Product }) {
  const sp = useSearchParams();
  const metals = metalsOf(p);
  const sizes = sizesOf(p);
  const [metal, setMetal] = useState<MetalId>((metals.includes(sp.get("metal") as MetalId) ? sp.get("metal") : metals[0]) as MetalId);
  const [size, setSize] = useState<string | null>(sizes[1] ?? sizes[0] ?? null);
  const v = pickVariant(p, metal, size);
  const fav = useFavourites();
  const cmp = useCompare();
  const related = useApi(() => api.related(p.id), [p.id]);
  const tryHref = `/try-on?product=${p.id}&metal=${metal}${size ? `&size=${size}` : ""}`;

  return (
    <>
      <div className="mx-auto grid max-w-7xl gap-8 px-0 pb-10 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] md:gap-14 md:px-8 md:pt-10">
        <div className="relative aspect-square overflow-hidden md:sticky md:top-24 md:aspect-[5/5.4]">
          <ProductViewer product={p} metal={metal} size={size} />
        </div>
        <div className="px-5 md:px-0 md:pt-6">
          <nav className="eyebrow" aria-label="Breadcrumb">
            <Link href="/collection" className="hover:text-ink">Collection</Link> /{" "}
            <Link href={`/collection?category=${p.category}`} className="hover:text-ink">{CATEGORY_LABEL[p.category]}</Link>
          </nav>
          <h1 className="display mt-4 text-[2.6rem] md:text-[3.4rem]">{p.name}</h1>
          <p className="mt-2 text-lg">{money(v.price)}</p>
          <p className="mt-6 max-w-md text-[0.95rem] leading-relaxed text-muted">{p.description}</p>

          <div className="mt-8">
            <p className="eyebrow mb-3">Metal: <span className="!text-ink">{METAL_SHORT[metal]}</span></p>
            <div className="flex gap-3" role="radiogroup" aria-label="Metal">
              {metals.map((m) => (
                <button
                  key={m}
                  role="radio"
                  aria-checked={metal === m}
                  aria-label={METAL_SHORT[m]}
                  onClick={() => setMetal(m)}
                  className={`h-9 w-9 rounded-full ring-offset-[3px] ring-offset-paper transition focus-ring ${metal === m ? "ring-1 ring-ink" : "hover:ring-1 hover:ring-line"}`}
                  style={{ background: METAL_SWATCH[m] }}
                />
              ))}
            </div>
          </div>

          {sizes.length > 0 && (
            <div className="mt-7">
              <p className="eyebrow mb-3">Size</p>
              <div className="flex flex-wrap gap-2">
                {sizes.map((s) => {
                  const vv = pickVariant(p, metal, s);
                  return (
                    <button key={s} data-on={size === s} disabled={!vv.in_stock} onClick={() => setSize(s)} className="chip focus-ring disabled:opacity-40 disabled:line-through">
                      {sizeLabel(s)}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-muted">The try-on renders the selected size. It shows how the piece looks, not whether it fits.</p>
            </div>
          )}

          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Link href={tryHref} className="btn btn-dark flex-1">
              <Camera size={17} /> Try it on
            </Link>
            <Link href={`${tryHref}&mode=photo`} className="btn btn-line flex-1">
              <Upload size={17} /> Try with a photo
            </Link>
          </div>
          <div className="mt-3 flex gap-2">
            <button onClick={() => fav.toggle(p.id)} aria-pressed={fav.has(p.id)} className={`chip flex-1 justify-center focus-ring ${fav.has(p.id) ? "!border-gold !text-gold" : ""}`}>
              <Heart size={15} filled={fav.has(p.id)} /> {fav.has(p.id) ? "Saved" : "Save"}
            </button>
            <button onClick={() => cmp.toggle(p.id)} aria-pressed={cmp.has(p.id)} data-on={cmp.has(p.id)} className="chip flex-1 justify-center focus-ring">
              <Compare size={15} /> {cmp.has(p.id) ? "In compare" : "Compare"}
            </button>
          </div>

          <dl className="mt-10 divide-y divide-line border-y border-line text-sm">
            {[
              ["Reference", v.sku],
              ["Material", p.material],
              ["Collection", p.collection],
              ["Availability", v.in_stock ? "In stock (demo)" : "Made to order (demo)"],
            ].map(([k, val]) => (
              <div key={k} className="flex justify-between py-3">
                <dt className="text-muted">{k}</dt>
                <dd>{val}</dd>
              </div>
            ))}
          </dl>
          <ul className="mt-6 space-y-2 text-sm leading-relaxed">
            {p.details.map((d) => (
              <li key={d} className="flex gap-3"><span className="mt-2 h-px w-3 shrink-0 bg-gold" />{d}</li>
            ))}
          </ul>
          <div className="mt-8 rounded-sm bg-ivory p-4 text-xs leading-relaxed text-muted">
            <p className="eyebrow mb-1.5 !text-ink">Virtual try-on</p>
            Tracks your {p.try_on.anchor === "earlobe" ? "ears and face" : p.try_on.anchor === "neck" ? "neck and shoulders" : p.try_on.anchor === "finger" ? "fingers" : "wrist and hand"} with an
            on-device {p.try_on.tracker} landmark model and renders a procedural 3D model of this piece. {p.try_on.notes ?? ""}
          </div>
          <DemoNotice className="mt-4" />
        </div>
      </div>

      {related.data && related.data.length > 0 && (
        <section className="mx-auto max-w-7xl px-5 py-16 md:px-8">
          <h2 className="display mb-8 text-4xl">You may also try</h2>
          <div className="grid grid-cols-2 gap-x-4 gap-y-12 md:grid-cols-4 md:gap-x-6">
            {related.data.map((r, i) => <ProductCard key={r.id} product={r} index={i} />)}
          </div>
        </section>
      )}
    </>
  );
}
