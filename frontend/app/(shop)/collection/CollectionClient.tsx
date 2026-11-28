"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Search } from "@/components/icons";
import { ProductCard } from "@/components/ProductCard";
import { DemoNotice, ErrorState, GridSkeleton } from "@/components/States";
import { api, type ProductQuery } from "@/lib/api";
import { CATEGORY_LABEL, METAL_SHORT, METAL_SWATCH } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import type { Category, MetalId } from "@/lib/types";

const CATS: (Category | "")[] = ["", "bangles", "earrings", "necklaces", "rings"];
const METALS: MetalId[] = ["yellow-gold", "rose-gold", "white-gold", "platinum", "silver"];
const COLLECTIONS = ["Essentials", "Constellation", "Heritage"];

export function CollectionClient() {
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const q: ProductQuery = {
    category: sp.get("category") ?? "",
    metal: sp.get("metal") ?? "",
    collection: sp.get("collection") ?? "",
    q: sp.get("q") ?? "",
    sort: (sp.get("sort") as ProductQuery["sort"]) ?? "featured",
  };
  const [text, setText] = useState(q.q ?? "");

  const set = (patch: Partial<ProductQuery>) => {
    const next = new URLSearchParams(sp.toString());
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, String(v)) : next.delete(k)));
    router.replace(`${path}?${next}`, { scroll: false });
  };

  // Debounced search-as-you-type.
  useEffect(() => {
    const t = setTimeout(() => {
      if ((q.q ?? "") !== text.trim()) set({ q: text.trim() });
    }, 280);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const res = useApi(() => api.products(q), [q.category, q.metal, q.collection, q.q, q.sort]);
  const title = q.category ? CATEGORY_LABEL[q.category as Category] : "The Collection";

  return (
    <div className="mx-auto max-w-7xl px-5 pb-10 pt-10 md:px-8 md:pt-14">
      <p className="eyebrow">Maison Lumière</p>
      <h1 className="display mt-3 text-5xl md:text-6xl">{title}</h1>

      <div className="sticky top-16 z-30 -mx-5 mt-8 border-b border-line bg-paper/90 px-5 py-4 backdrop-blur md:-mx-8 md:px-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1" role="tablist" aria-label="Category">
            {CATS.map((c) => (
              <button key={c || "all"} role="tab" aria-selected={q.category === c} data-on={q.category === c} className="chip focus-ring" onClick={() => set({ category: c })}>
                {c ? CATEGORY_LABEL[c] : "All"}
              </button>
            ))}
          </div>
          <label className="relative flex items-center lg:w-72">
            <Search size={16} className="pointer-events-none absolute left-3.5 text-muted" />
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Search diamond, hoops, rose gold…"
              aria-label="Search the collection"
              className="h-10 w-full rounded-full border border-line bg-transparent pl-10 pr-4 text-sm outline-none placeholder:text-muted/70 focus:border-ink"
            />
          </label>
        </div>
        <div className="no-scrollbar mt-3 flex items-center gap-2 overflow-x-auto">
          {METALS.map((m) => (
            <button key={m} data-on={q.metal === m} className="chip h-8 shrink-0 focus-ring" onClick={() => set({ metal: q.metal === m ? "" : m })} aria-pressed={q.metal === m}>
              <span className="h-3 w-3 rounded-full" style={{ background: METAL_SWATCH[m] }} />
              {METAL_SHORT[m]}
            </button>
          ))}
          <span className="mx-1 h-5 w-px shrink-0 bg-line" />
          {COLLECTIONS.map((c) => (
            <button key={c} data-on={q.collection === c} className="chip h-8 shrink-0 focus-ring" onClick={() => set({ collection: q.collection === c ? "" : c })} aria-pressed={q.collection === c}>
              {c}
            </button>
          ))}
          <select
            value={q.sort}
            onChange={(e) => set({ sort: e.target.value as ProductQuery["sort"] })}
            aria-label="Sort"
            className="chip ml-auto h-8 shrink-0 cursor-pointer bg-transparent pr-3 outline-none"
          >
            <option value="featured">Featured</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
            <option value="name">Name</option>
          </select>
        </div>
      </div>

      <div className="mt-10">
        {res.error ? (
          <ErrorState message={res.error} retry={res.retry} />
        ) : res.loading && !res.data ? (
          <GridSkeleton />
        ) : res.data && res.data.total === 0 ? (
          <div className="py-24 text-center">
            <p className="display text-3xl">Nothing matches yet</p>
            <p className="mt-2 text-sm text-muted">Try fewer filters or a different search.</p>
            <button className="btn btn-line mt-6" onClick={() => { setText(""); router.replace(path); }}>
              Clear filters
            </button>
          </div>
        ) : (
          <>
            <p className="mb-6 text-xs text-muted">{res.data?.total} pieces</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-12 md:grid-cols-3 md:gap-x-6 lg:grid-cols-4">
              {res.data?.items.map((p, i) => <ProductCard key={p.id} product={p} index={i} />)}
            </div>
          </>
        )}
      </div>
      <DemoNotice className="mt-14" />
    </div>
  );
}
