"use client";

import { motion } from "motion/react";
import type { CameraState } from "../camera/useCamera";
import { Camera, Shield, Upload } from "@/components/icons";

const COPY: Partial<Record<CameraState, { title: string; body: string }>> = {
  denied: {
    title: "Camera access is blocked",
    body: "To use live try-on, allow camera access for this site in your browser's address bar or settings, then try again. Or upload a photo instead.",
  },
  unavailable: { title: "No camera found", body: "We couldn't find a usable camera on this device. You can still try pieces on a photo." },
  insecure: {
    title: "Camera needs a secure connection",
    body: "Browsers only allow camera access on HTTPS or localhost. Open this site over HTTPS, or upload a photo instead.",
  },
  error: { title: "The camera couldn't start", body: "Another app may be using it. Close other camera apps and try again, or upload a photo." },
};

export function PrivacyGate({
  productName,
  camState,
  onCamera,
  onPhoto,
  busy,
}: {
  productName?: string;
  camState: CameraState;
  onCamera: () => void;
  onPhoto: () => void;
  busy: boolean;
}) {
  const problem = COPY[camState];
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      className="relative z-10 mx-auto flex w-full max-w-md flex-col px-6 text-paper"
    >
      <p className="eyebrow !text-gold-soft">Virtual try-on</p>
      <h1 className="display mt-3 text-[2.6rem] leading-[1.05]">{problem ? problem.title : <>Wear the {productName ?? "piece"}<br /><em className="font-light">before it&rsquo;s yours.</em></>}</h1>
      {problem ? (
        <p className="mt-4 text-sm leading-relaxed text-paper/75">{problem.body}</p>
      ) : (
        <ul className="mt-6 space-y-3 text-sm leading-relaxed text-paper/75">
          <li className="flex gap-3"><Shield size={18} className="mt-0.5 shrink-0 text-gold-soft" />We use your camera to find your wrist, fingers, ears or shoulders so the piece can follow you.</li>
          <li className="flex gap-3"><Shield size={18} className="mt-0.5 shrink-0 text-gold-soft" />Everything is processed on this device. Video is never recorded or uploaded.</li>
          <li className="flex gap-3"><Shield size={18} className="mt-0.5 shrink-0 text-gold-soft" />Leave the studio at any time to switch the camera off.</li>
        </ul>
      )}
      <div className="mt-8 flex flex-col gap-3">
        {camState !== "unavailable" && camState !== "insecure" && (
          <button onClick={onCamera} disabled={busy} className="btn bg-paper text-ink hover:bg-ivory disabled:opacity-60">
            <Camera size={18} /> {busy ? "Waiting for permission…" : camState === "denied" ? "Try the camera again" : "Use my camera"}
          </button>
        )}
        <button onClick={onPhoto} className="btn btn-glass">
          <Upload size={18} /> Upload a photo instead
        </button>
      </div>
      <p className="mt-6 text-[0.7rem] leading-relaxed text-paper/50">
        The 3D piece is a simulation. Its size is estimated from average proportions and isn&rsquo;t a fit measurement.
      </p>
    </motion.div>
  );
}
