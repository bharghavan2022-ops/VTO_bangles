"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { syncFavourites, useCompare, useFavourites } from "@/lib/stores";
import { Compare, Heart } from "./icons";

const NAV = [
  { href: "/collection?category=bangles", label: "Bangles" },
  { href: "/collection?category=earrings", label: "Earrings" },
  { href: "/collection?category=necklaces", label: "Necklaces" },
  { href: "/collection?category=rings", label: "Rings" },
];

export function Header() {
  const fav = useFavourites();
  const cmp = useCompare();
  const path = usePathname();
  useEffect(() => {
    void syncFavourites();
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-paper/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 md:px-8">
        <Link href="/" className="display text-[1.55rem] tracking-tight focus-ring">
          Maison <em className="font-light">Lumière</em>
        </Link>
        <nav className="hidden items-center gap-8 md:flex" aria-label="Categories">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="eyebrow !text-ink/80 hover:!text-ink transition-colors">
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-1">
          <Link
            href="/compare"
            aria-label={`Compare (${cmp.ids.length})`}
            className={`relative grid h-10 w-10 place-items-center rounded-full hover:bg-ivory focus-ring ${path === "/compare" ? "bg-ivory" : ""}`}
          >
            <Compare size={19} />
            {cmp.ids.length > 0 && <Badge n={cmp.ids.length} />}
          </Link>
          <Link
            href="/favourites"
            aria-label={`Favourites (${fav.ids.length})`}
            className={`relative grid h-10 w-10 place-items-center rounded-full hover:bg-ivory focus-ring ${path === "/favourites" ? "bg-ivory" : ""}`}
          >
            <Heart size={19} />
            {fav.ids.length > 0 && <Badge n={fav.ids.length} />}
          </Link>
        </div>
      </div>
      <nav className="no-scrollbar flex gap-6 overflow-x-auto px-5 pb-3 md:hidden" aria-label="Categories">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className="eyebrow shrink-0 !text-ink/80">
            {n.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}

const Badge = ({ n }: { n: number }) => (
  <span className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-gold px-1 text-[0.6rem] font-semibold text-white">
    {n}
  </span>
);

export function Footer() {
  return (
    <footer className="mt-24 border-t border-line">
      <div className="mx-auto grid max-w-7xl gap-8 px-5 py-12 md:grid-cols-3 md:px-8">
        <div>
          <p className="display text-2xl">
            Maison <em>Lumière</em>
          </p>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted">
            A virtual try-on demonstration. The brand, products, prices and renders are demo content.
          </p>
        </div>
        <div className="text-sm leading-relaxed text-muted">
          <p className="eyebrow mb-3">Privacy</p>
          Camera frames are processed on your device and never leave it. We upload a captured image only if you
          choose to create a share link.
        </div>
        <div className="flex flex-col gap-2 text-sm">
          <p className="eyebrow mb-1">Explore</p>
          <Link href="/collection" className="hover:text-gold">Full collection</Link>
          <Link href="/about" className="hover:text-gold">How the try-on works</Link>
          <Link href="/try-on?product=bg-aurelia" className="hover:text-gold">Open the studio</Link>
        </div>
      </div>
    </footer>
  );
}
