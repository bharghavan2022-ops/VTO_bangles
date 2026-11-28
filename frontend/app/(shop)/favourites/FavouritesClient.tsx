"use client";

import Link from "next/link";
import { ProductCard } from "@/components/ProductCard";
import { ErrorState, GridSkeleton } from "@/components/States";
import { api } from "@/lib/api";
import { useFavourites } from "@/lib/stores";
import { useApi } from "@/lib/useApi";

export function FavouritesClient() {
  const fav = useFavourites();
  const all = useApi(() => api.products(), []);
  const items = (all.data?.items ?? []).filter((p) => fav.has(p.id));

  return (
    <div className="mx-auto max-w-7xl px-5 py-12 md:px-8">
      <p className="eyebrow">Saved for later</p>
      <h1 className="display mt-3 text-5xl">Favourites</h1>
      <div className="mt-10">
        {all.error ? (
          <ErrorState message={all.error} retry={all.retry} />
        ) : all.loading ? (
          <GridSkeleton n={4} />
        ) : items.length === 0 ? (
          <div className="py-20 text-center">
            <p className="display text-3xl">Nothing saved yet</p>
            <p className="mt-2 text-sm text-muted">Tap the heart on any piece to keep it here.</p>
            <Link href="/collection" className="btn btn-dark mt-6">Discover pieces</Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-12 md:grid-cols-3 md:gap-x-6 lg:grid-cols-4">
            {items.map((p, i) => <ProductCard key={p.id} product={p} index={i} />)}
          </div>
        )}
      </div>
    </div>
  );
}
