"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { MetalId, ModelSpec, Product } from "@/lib/types";
import { frameObject, makeStudio, poseForDisplay } from "@/features/render/studio";

/** Interactive 360° studio view of the product's 3D model. Drag to rotate, pinch/scroll to zoom. */
export function ProductViewer({ product, metal, size }: { product: Product; metal: MetalId; size: string | null }) {
  const host = useRef<HTMLDivElement>(null);
  const ctx = useRef<{ renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; controls: OrbitControls } | null>(null);
  const [ready, setReady] = useState(false);
  const [hint, setHint] = useState(true);

  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    el.appendChild(renderer.domElement);
    // Absolutely positioned so the canvas's intrinsic size never stretches the layout.
    renderer.domElement.className = "absolute inset-0 h-full w-full touch-none";
    const { scene, camera } = makeStudio(renderer);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 1.2;
    controls.addEventListener("start", () => {
      controls.autoRotate = false;
      setHint(false);
    });
    ctx.current = { renderer, scene, camera, controls };
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = el;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      controls.update();
      renderer.render(scene, camera);
    };
    loop();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      el.removeChild(renderer.domElement);
      ctx.current = null;
    };
  }, []);

  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    const { group, jewels } = poseForDisplay(product.try_on.model.spec as ModelSpec, metal, size);
    c.scene.add(group);
    const r = frameObject(c.camera, group, product.category === "necklaces" ? 1.0 : 1.2);
    c.controls.minDistance = r * 1.4;
    c.controls.maxDistance = r * 6;
    c.controls.target.set(0, 0, 0);
    setReady(true);
    return () => {
      c.scene.remove(group);
      jewels.forEach((j) => j.dispose());
    };
  }, [product, metal, size]);

  return (
    <div className="relative h-full w-full bg-ivory">
      <div ref={host} className="absolute inset-0" aria-label={`Interactive 3D view of ${product.name}`} role="img" />
      {!ready && <div className="shimmer absolute inset-0" />}
      <div className={`pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-paper/80 px-4 py-2 text-[0.68rem] uppercase tracking-[0.18em] text-muted backdrop-blur transition-opacity duration-700 ${hint ? "opacity-100" : "opacity-0"}`}>
        Drag to rotate · Scroll to zoom
      </div>
    </div>
  );
}
