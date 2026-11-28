"use client";

import dynamic from "next/dynamic";

// WebGL, camera and MediaPipe are browser-only: never prerender the studio.
const Studio = dynamic(() => import("@/features/tryon/Studio"), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 grid place-items-center bg-noir">
      <p className="eyebrow !text-white/60">Preparing the studio…</p>
    </div>
  ),
});

export function StudioLoader() {
  return <Studio />;
}
