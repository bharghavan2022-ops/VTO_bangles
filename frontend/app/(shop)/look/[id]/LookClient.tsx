"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ProductCard } from "@/components/ProductCard";
import { ErrorState } from "@/components/States";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";

export function LookClient() {
  const { id } = useParams<{ id: string }>();
  const look = useApi(() => api.look(id), [id]);
  const all = useApi(() => api.products(), []);
  const products = (all.data?.items ?? []).filter((p) => look.data?.product_ids.includes(p.id));

  if (look.error) return <ErrorState message="This look has expired or was deleted." />;
  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 md:grid-cols-[1.2fr_1fr] md:px-8">
      <div>
        {look.data ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={look.data.image_url} alt="Virtual try-on look" className="w-full bg-ivory" />
        ) : (
          <div className="shimmer aspect-[4/3]" />
        )}
        <p className="mt-3 text-xs text-muted">
          Virtual try-on preview: a simulated rendering, not a photo of the actual piece.
          {look.data && ` Expires ${new Date(look.data.expires_at).toLocaleDateString()}.`}
        </p>
      </div>
      <div>
        <p className="eyebrow">A shared look</p>
        <h1 className="display mt-3 text-5xl">Worn virtually</h1>
        <div className="mt-8 grid grid-cols-2 gap-4">
          {products.map((p, i) => <ProductCard key={p.id} product={p} index={i} />)}
        </div>
        <Link href="/collection" className="btn btn-dark mt-8">Try your own</Link>
      </div>
    </div>
  );
}
