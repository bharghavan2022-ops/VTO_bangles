"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { Arrow, Camera, Shield, Upload } from "@/components/icons";
import { ProductCard } from "@/components/ProductCard";
import { ProductImage } from "@/components/ProductImage";
import { DemoNotice, ErrorState, GridSkeleton } from "@/components/States";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import type { Product } from "@/lib/types";

const ease = [0.22, 1, 0.36, 1] as const;

export function HomeClient() {
  const products = useApi(() => api.products({ sort: "featured" }), []);
  const cats = useApi(() => api.categories(), []);
  const items = products.data?.items ?? [];
  const hero = items.find((p) => p.id === "bg-celeste") ?? items[0];
  const byCat = (c: string) => items.find((p) => p.category === c && p.featured) ?? items.find((p) => p.category === c);

  return (
    <>
      {/* Hero */}
      <section className="mx-auto grid max-w-7xl items-center gap-10 px-5 pb-16 pt-10 md:grid-cols-[1.05fr_1fr] md:gap-16 md:px-8 md:pt-16">
        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease }}>
          <p className="eyebrow">The virtual atelier</p>
          <h1 className="display mt-5 text-[3.1rem] md:text-[5.2rem]">
            Wear it <em className="font-light text-gold">first.</em>
            <br />
            Decide after.
          </h1>
          <p className="mt-6 max-w-md text-[0.95rem] leading-relaxed text-muted">
            Raise your hand, turn your head, move freely. Each bangle, earring, necklace and ring is rendered in 3D
            and stays with you as you move, right in your browser.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link href={`/try-on?product=${hero?.id ?? "bg-celeste"}`} className="btn btn-dark">
              <Camera size={17} /> Try it on live
            </Link>
            <Link href="/collection" className="btn btn-line">
              Explore the collection
            </Link>
          </div>
          <p className="mt-6 flex items-center gap-2 text-xs text-muted">
            <Shield size={15} /> Your camera stays on your device. Nothing is recorded or uploaded.
          </p>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.2, ease, delay: 0.1 }}
          className="relative"
        >
          {hero ? (
            <ProductImage product={hero} px={900} className="aspect-[4/5] w-full" />
          ) : (
            <div className="shimmer aspect-[4/5] w-full" />
          )}
          {hero && (
            <Link
              href={`/product/${hero.id}`}
              className="absolute bottom-5 left-5 right-5 flex items-center justify-between bg-paper/90 px-5 py-4 backdrop-blur md:left-auto md:w-80"
            >
              <span>
                <span className="eyebrow block">{hero.collection}</span>
                <span className="display text-xl">{hero.name}</span>
              </span>
              <Arrow size={18} />
            </Link>
          )}
        </motion.div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-7xl px-5 py-12 md:px-8">
        <div className="mb-8 flex items-end justify-between">
          <h2 className="display text-4xl md:text-5xl">Four ways to try</h2>
          <Link href="/collection" className="eyebrow hidden !text-ink hover:!text-gold md:block">
            View all
          </Link>
        </div>
        {cats.error && <ErrorState message={cats.error} retry={cats.retry} />}
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4 md:gap-6">
          {(cats.data ?? []).map((c, i) => {
            const p = byCat(c.id);
            return (
              <motion.div key={c.id} initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.7, delay: i * 0.07, ease }}>
                <Link href={`/collection?category=${c.id}`} className="group block">
                  {p ? <ProductImage product={p} className="aspect-square" /> : <div className="shimmer aspect-square" />}
                  <p className="display mt-4 text-2xl group-hover:text-gold">{c.name}</p>
                  <p className="mt-1 text-xs text-muted">
                    Tracks {c.tracking_target.toLowerCase()} · {c.count} pieces
                  </p>
                </Link>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* How it works */}
      <section className="mt-12 bg-noir text-paper">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 py-20 md:grid-cols-[1fr_1.4fr] md:px-8">
          <div>
            <p className="eyebrow !text-gold-soft">How it works</p>
            <h2 className="display mt-4 text-4xl md:text-5xl">
              Tracked to you,
              <br />
              <em className="font-light">rendered in light.</em>
            </h2>
          </div>
          <ol className="grid gap-8 sm:grid-cols-3">
            {[
              ["01", "Choose a piece", "Pick any piece from the collection and tap Try it on. You can switch pieces at any time without restarting."],
              ["02", "Allow the camera, or upload a photo", "On-device models find your wrist, fingers, ears or shoulders. Nothing leaves your device."],
              ["03", "Move, adjust, capture", "The 3D piece follows you. Fine-tune its fit, compare before and after, then save your look."],
            ].map(([n, t, d]) => (
              <li key={n}>
                <p className="display text-3xl text-gold-soft">{n}</p>
                <p className="mt-3 font-semibold">{t}</p>
                <p className="mt-2 text-sm leading-relaxed text-paper/65">{d}</p>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-3 md:col-span-2">
            <Link href="/try-on?product=rg-promesse" className="btn bg-paper text-ink hover:bg-ivory">
              <Camera size={17} /> Start live try-on
            </Link>
            <Link href="/try-on?product=er-rosee&mode=photo" className="btn btn-glass">
              <Upload size={17} /> Use a photo instead
            </Link>
            <Link href="/about" className="btn btn-glass">
              What&rsquo;s real in this demo
            </Link>
          </div>
        </div>
      </section>

      {/* Featured */}
      <section className="mx-auto max-w-7xl px-5 py-20 md:px-8">
        <div className="mb-10 flex items-end justify-between">
          <div>
            <p className="eyebrow">Selected pieces</p>
            <h2 className="display mt-3 text-4xl md:text-5xl">The edit</h2>
          </div>
          <Link href="/collection" className="eyebrow !text-ink hover:!text-gold">
            Shop all
          </Link>
        </div>
        {products.error ? (
          <ErrorState message={products.error} retry={products.retry} />
        ) : products.loading ? (
          <GridSkeleton n={4} />
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-12 md:grid-cols-3 md:gap-x-6 lg:grid-cols-4">
            {items.filter((p: Product) => p.featured).map((p, i) => (
              <ProductCard key={p.id} product={p} index={i} />
            ))}
          </div>
        )}
        <DemoNotice className="mt-10" />
      </section>
    </>
  );
}
