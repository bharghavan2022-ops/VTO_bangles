"use client";

import { ProductImage } from "@/components/ProductImage";
import { Plus } from "@/components/icons";
import { CATEGORY_LABEL } from "@/lib/format";
import type { Category, Product } from "@/lib/types";

const CATS: Category[] = ["bangles", "rings", "earrings", "necklaces"];

export function ProductRail({
  products,
  category,
  onCategory,
  wornIds,
  activeId,
  onSelect,
  onLayer,
  canLayer,
}: {
  products: Product[];
  category: Category;
  onCategory: (c: Category) => void;
  wornIds: string[];
  activeId: string | null;
  onSelect: (p: Product) => void;
  onLayer: (p: Product) => void;
  canLayer: (p: Product) => boolean;
}) {
  const list = products.filter((p) => p.category === category);
  return (
    <div className="w-full">
      {/* w-fit + mx-auto: only the strip itself takes pointer events (it must, to scroll on touch). */}
      <div className="no-scrollbar pointer-events-auto mx-auto flex w-fit max-w-full gap-1.5 overflow-x-auto px-4 pb-3" role="tablist" aria-label="Category">
        {CATS.map((c) => (
          <button
            key={c}
            role="tab"
            aria-selected={category === c}
            onClick={() => onCategory(c)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-[0.66rem] font-semibold uppercase tracking-[0.16em] transition-colors ${category === c ? "bg-white text-ink" : "text-white/70 hover:text-white"}`}
          >
            {CATEGORY_LABEL[c].split(" ")[0]}
          </button>
        ))}
      </div>
      <div className="no-scrollbar pointer-events-auto mx-auto flex w-fit max-w-full snap-x gap-3 overflow-x-auto px-4 pb-1 pt-2" aria-label="Pieces">
        {list.map((p) => {
          const worn = wornIds.includes(p.id);
          const active = activeId === p.id;
          return (
            <div key={p.id} className="relative shrink-0 snap-center">
              <button
                onClick={() => onSelect(p)}
                aria-pressed={worn}
                aria-label={`Try ${p.name}`}
                className={`block w-[84px] overflow-hidden rounded-xl text-left transition-all duration-300 ${active ? "ring-2 ring-white" : worn ? "ring-1 ring-white/60" : "opacity-80 hover:opacity-100"}`}
              >
                <ProductImage product={p} px={200} className="aspect-square" />
                <span className="block truncate bg-black/40 px-2 py-1.5 text-[0.62rem] text-white/90">{p.name.split(" ")[0]}</span>
              </button>
              {canLayer(p) && !worn && (
                <button
                  onClick={() => onLayer(p)}
                  aria-label={`Layer ${p.name} with your current look`}
                  title="Layer with current look"
                  className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-white text-ink shadow"
                >
                  <Plus size={14} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
