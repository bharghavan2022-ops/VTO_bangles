"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import type { SessionStatus } from "./session";

const DOT: Record<SessionStatus["phase"], string> = {
  idle: "bg-white/40",
  "loading-model": "bg-white/70 animate-pulse",
  searching: "bg-amber-300 animate-pulse",
  tracking: "bg-emerald-400",
  manual: "bg-sky-300",
  error: "bg-red-400",
};
const LABEL: Record<SessionStatus["phase"], string> = {
  idle: "Ready",
  "loading-model": "Loading model",
  searching: "Searching",
  tracking: "Tracking",
  manual: "Manual placement",
  error: "Error",
};

export function StatusPill({ s, showStats }: { s: SessionStatus; showStats: boolean }) {
  return (
    <div className="glass flex items-center gap-2 rounded-full px-3.5 py-2 text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-white" role="status" aria-live="polite">
      <span className={`h-2 w-2 rounded-full ${DOT[s.phase]}`} />
      {LABEL[s.phase]}
      {s.phase === "tracking" && s.confidence > 0 && <span className="font-normal text-white/60">{Math.round(s.confidence * 100)}%</span>}
      {showStats && s.fps > 0 && (
        <span className="font-normal normal-case tracking-normal text-white/60">
          · {s.fps.toFixed(0)} fps · {s.inferenceMs.toFixed(0)} ms{s.delegate ? ` · ${s.delegate}` : ""}
        </span>
      )}
    </div>
  );
}

/** Status hint that fades after a few seconds so it never sits on top of the jewellery. */
export function Hint({ text }: { text: string }) {
  const [hidden, setHidden] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setHidden(text), 4500);
    return () => clearTimeout(t);
  }, [text]);
  return (
    <AnimatePresence mode="wait">
      {text && hidden !== text && (
        <motion.p
          key={text}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.35 }}
          className="glass mx-auto max-w-sm rounded-2xl px-4 py-2.5 text-center text-[0.8rem] leading-snug text-white/90"
        >
          {text}
        </motion.p>
      )}
    </AnimatePresence>
  );
}
