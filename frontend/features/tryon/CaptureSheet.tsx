"use client";

import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { Check, Close, Download, Share } from "@/components/icons";
import { api } from "@/lib/api";
import type { LookCreated } from "@/lib/types";

export function CaptureSheet({ blob, productIds, productNames, onClose }: { blob: Blob; productIds: string[]; productNames: string; onClose: () => void }) {
  const [url] = useState(() => URL.createObjectURL(blob));
  const [consent, setConsent] = useState(false);
  const [link, setLink] = useState<LookCreated | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [name] = useState(() => `maison-lumiere-look-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.jpg`);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);

  const file = () => new File([blob], name, { type: "image/jpeg" });
  const canShareFile = typeof navigator !== "undefined" && !!navigator.canShare?.({ files: [file()] });

  const download = () => {
    const a = document.createElement("a");
    a.href = url;
    a.download = file().name;
    a.click();
  };
  const share = async () => {
    try {
      await navigator.share({ files: [file()], title: "My virtual try-on", text: `Trying on ${productNames}` });
    } catch {
      /* user cancelled */
    }
  };
  const createLink = async () => {
    setBusy(true);
    setMsg(null);
    try {
      setLink(await api.createLook(blob, productIds));
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const shareUrl = link ? `${window.location.origin}${link.url}` : "";
  const copy = async () => {
    await navigator.clipboard.writeText(shareUrl);
    setMsg("Link copied");
  };
  const remove = async () => {
    if (!link) return;
    await api.deleteLook(link.id, link.delete_token);
    setLink(null);
    setMsg("The shared image was deleted from our server.");
  };

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm md:items-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Your captured look"
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-paper p-5 text-ink md:rounded-3xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <p className="display text-2xl">Your look</p>
          <button onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full hover:bg-ivory">
            <Close size={18} />
          </button>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={`Captured try-on of ${productNames}`} className="w-full rounded-xl bg-ivory" />
        <p className="mt-2 text-[0.7rem] text-muted">This simulated preview is saved only on this device unless you create a share link.</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button onClick={download} className="btn btn-dark"><Download size={17} /> Save</button>
          <button onClick={share} disabled={!canShareFile} className="btn btn-line disabled:opacity-40" title={canShareFile ? "" : "Sharing files isn't supported in this browser"}>
            <Share size={17} /> Share
          </button>
        </div>

        <div className="mt-5 rounded-2xl bg-ivory p-4">
          <p className="eyebrow !text-ink">Create a share link (optional)</p>
          {!link ? (
            <>
              <label className="mt-3 flex items-start gap-3 text-xs leading-relaxed text-muted">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--color-ink)]" />
                I agree to upload this one image to Maison Lumière to create a link. It&rsquo;s stored without metadata,
                expires after 7 days, and I can delete it at any time. No video is uploaded.
              </label>
              <button onClick={createLink} disabled={!consent || busy} className="btn btn-line mt-3 h-10 w-full disabled:opacity-40">
                {busy ? "Uploading…" : "Create link"}
              </button>
            </>
          ) : (
            <div className="mt-3 space-y-2 text-xs">
              <p className="flex items-center gap-2 text-ink"><Check size={16} /> Link ready. It expires {new Date(link.expires_at).toLocaleDateString()}.</p>
              <div className="flex gap-2">
                <input readOnly value={shareUrl} className="h-9 flex-1 rounded-full border border-line bg-paper px-3 text-[0.7rem]" onFocus={(e) => e.target.select()} />
                <button onClick={copy} className="btn btn-dark h-9 px-4">Copy</button>
              </div>
              <button onClick={remove} className="text-muted underline underline-offset-2 hover:text-ink">Delete the uploaded image now</button>
            </div>
          )}
          {msg && <p className="mt-2 text-xs text-muted">{msg}</p>}
        </div>
      </motion.div>
    </motion.div>
  );
}
