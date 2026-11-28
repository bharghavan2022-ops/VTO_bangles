"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { useState } from "react";
import { METAL_SHORT, METAL_SWATCH, metalsOf, money } from "@/lib/format";
import { useCompare, useFavourites } from "@/lib/stores";
import type { MetalId, Product } from "@/lib/types";
import { Camera, Compare, Heart } from "./icons";
import { ProductImage } from "./ProductImage";

export function ProductCard({ product, index = 0 }: { product: Product; index?: number }) {
  const fav = useFavourites();
  const cmp = useCompare();
  const metals = metalsOf(product);
  const [metal, setMetal] = useState<MetalId>(metals[0]);
  const isFav = fav.has(product.id);
  const inCmp = cmp.has(product.id);

  return (
    <motion.article
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.7, delay: (index % 4) * 0.06, ease: [0.22, 1, 0.36, 1] }}
      className="group relative"
    >
      <div className="relative overflow-hidden">
        <Link href={`/product/${product.id}?metal=${metal}`} className="block focus-ring">
          <ProductImage product={product} metal={metal} className="aspect-[4/5] transition-transform duration-700 ease-[var(--ease-lux)] group-hover:scale-[1.015]" />
        </Link>
        <Link
          href={`/try-on?product=${product.id}&metal=${metal}`}
          className="btn btn-dark absolute bottom-4 left-1/2 h-10 -translate-x-1/2 translate-y-2 px-5 opacity-0 shadow-lg transition-all duration-500 group-hover:translate-y-0 group-hover:opacity-100 focus:opacity-100 max-md:hidden"
        >
          <Camera size={16} /> Try it on
        </Link>
      </div>
      <div className="absolute right-3 top-3 flex flex-col gap-2">
        <button
          onClick={() => fav.toggle(product.id)}
          aria-pressed={isFav}
          aria-label={isFav ? "Remove from favourites" : "Add to favourites"}
          className={`grid h-9 w-9 place-items-center rounded-full bg-paper/80 backdrop-blur focus-ring transition-colors ${isFav ? "text-gold" : "text-ink/70 hover:text-ink"}`}
        >
          <Heart size={17} filled={isFav} />
        </button>
        <button
          onClick={() => cmp.toggle(product.id)}
          aria-pressed={inCmp}
          aria-label={inCmp ? "Remove from compare" : "Add to compare"}
          className={`grid h-9 w-9 place-items-center rounded-full backdrop-blur focus-ring transition-colors ${inCmp ? "bg-ink text-paper" : "bg-paper/80 text-ink/70 hover:text-ink"}`}
        >
          <Compare size={16} />
        </button>
      </div>
      <div className="pt-4">
        <p className="eyebrow">{product.collection}</p>
        <div className="mt-1.5 flex items-start justify-between gap-3">
          <Link href={`/product/${product.id}?metal=${metal}`} className="display text-[1.35rem] leading-tight hover:text-gold">
            {product.name}
          </Link>
          <p className="shrink-0 pt-1 text-sm">{money(product.price)}</p>
        </div>
        <div className="mt-3 flex items-center justify-between">
          <div className="flex gap-1.5" role="radiogroup" aria-label="Metal">
            {metals.map((m) => (
              <button
                key={m}
                role="radio"
                aria-checked={metal === m}
                title={METAL_SHORT[m]}
                aria-label={METAL_SHORT[m]}
                onClick={() => setMetal(m)}
                className={`h-4 w-4 rounded-full ring-offset-2 ring-offset-paper transition focus-ring ${metal === m ? "ring-1 ring-ink" : ""}`}
                style={{ background: METAL_SWATCH[m] }}
              />
            ))}
          </div>
          <Link href={`/try-on?product=${product.id}&metal=${metal}`} className="flex items-center gap-1.5 text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-ink/80 hover:text-gold md:hidden">
            <Camera size={15} /> Try on
          </Link>
        </div>
      </div>
    </motion.article>
  );
}
