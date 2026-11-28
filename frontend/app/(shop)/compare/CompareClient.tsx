"use client";

import Link from "next/link";
import { Camera, Close } from "@/components/icons";
import { ProductImage } from "@/components/ProductImage";
import { ErrorState } from "@/components/States";
import { api } from "@/lib/api";
import { useCompare } from "@/lib/stores";
import { useApi } from "@/lib/useApi";

export function CompareClient() {
  const cmp = useCompare();
  const ready = cmp.ids.length >= 2;
  const res = useApi(() => (ready ? api.compare(cmp.ids) : Promise.resolve(null)), [cmp.ids.join(",")]);

  return (
    <div className="mx-auto max-w-7xl px-5 py-12 md:px-8">
      <p className="eyebrow">Side by side</p>
      <h1 className="display mt-3 text-5xl">Compare</h1>
      {!ready ? (
        <div className="py-20 text-center">
          <p className="display text-3xl">Choose two to four pieces</p>
          <p className="mt-2 text-sm text-muted">Tap the compare icon on any piece. You have {cmp.ids.length} selected.</p>
          <Link href="/collection" className="btn btn-dark mt-6">Browse the collection</Link>
        </div>
      ) : res.error ? (
        <ErrorState message={res.error} retry={res.retry} />
      ) : !res.data ? (
        <div className="shimmer mt-10 h-96" />
      ) : (
        <div className="no-scrollbar -mx-5 mt-10 overflow-x-auto px-5">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead>
              <tr>
                <th className="w-36" />
                {res.data.products.map((p) => (
                  <th key={p.id} className="px-3 pb-6 text-left align-top font-normal">
                    <div className="relative">
                      <ProductImage product={p} px={420} className="aspect-square" />
                      <button onClick={() => cmp.toggle(p.id)} aria-label={`Remove ${p.name}`} className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-paper/85">
                        <Close size={15} />
                      </button>
                    </div>
                    <Link href={`/product/${p.id}`} className="display mt-3 block text-xl hover:text-gold">{p.name}</Link>
                    <Link href={`/try-on?product=${p.id}`} className="mt-2 inline-flex items-center gap-1.5 text-[0.68rem] font-semibold uppercase tracking-[0.16em] hover:text-gold">
                      <Camera size={14} /> Try on
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {res.data.rows.map((r) => (
                <tr key={r.attribute} className="border-t border-line">
                  <th className="eyebrow py-4 pr-3 text-left align-top">{r.attribute}</th>
                  {r.values.map((v, i) => (
                    <td key={i} className="px-3 py-4 align-top leading-relaxed">{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <button onClick={cmp.clear} className="btn btn-line mt-8">Clear comparison</button>
        </div>
      )}
    </div>
  );
}
