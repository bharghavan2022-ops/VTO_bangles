import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { MetalId, ModelSpec, Product } from "@/lib/types";
import { buildJewel, type Jewel } from "../jewellery/builders";

export const STUDIO_BG = 0xf1ece4;

/** "Product photography" pose for each category, used by thumbnails and the 3D viewer. */
export function poseForDisplay(spec: ModelSpec, metal: MetalId, size?: string | null): { group: THREE.Group; jewels: Jewel[] } {
  const group = new THREE.Group();
  const jewels: Jewel[] = [];
  const make = () => {
    const j = buildJewel(spec, { metal, quality: "high", size });
    jewels.push(j);
    return j.root;
  };
  switch (spec.type) {
    case "bangle": {
      const r = make();
      // Tilt toward the camera so the decorated (+Y) arc faces the viewer.
      r.rotation.set(1.1, 0, 0.0);
      group.add(r);
      break;
    }
    case "ring": {
      const r = make();
      // Classic "hero" angle: head tilted toward the camera, band receding.
      r.rotation.set(0.62, 0.5, 0);
      group.add(r);
      break;
    }
    case "earring": {
      const a = make();
      const b = make();
      a.position.x = -9;
      b.position.x = 9;
      a.scale.x = -1;
      group.add(a, b);
      break;
    }
    case "necklace": {
      const r = make();
      r.rotation.x = -0.25;
      group.add(r);
      break;
    }
  }
  return { group, jewels };
}

export function makeStudio(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(STUDIO_BG);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.02).texture;
  pmrem.dispose();
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(-2, 3, 4);
  const rim = new THREE.DirectionalLight(0xfff2dd, 1.2);
  rim.position.set(3, 1, -2);
  scene.add(key, rim, new THREE.HemisphereLight(0xffffff, 0xd9cbb8, 0.5));
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 5000);
  return { scene, camera };
}

export function frameObject(camera: THREE.PerspectiveCamera, obj: THREE.Object3D, margin = 1.18) {
  const box = new THREE.Box3().setFromObject(obj);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  obj.position.sub(sphere.center);
  const dist = (sphere.radius * margin) / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.set(0, sphere.radius * 0.15, dist);
  camera.lookAt(0, 0, 0);
  camera.near = dist / 50;
  camera.far = dist * 10;
  camera.updateProjectionMatrix();
  return sphere.radius;
}

// ── Shared thumbnail renderer: one WebGL context for the whole catalogue ──
let shared: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera } | null = null;
const cache = new Map<string, Promise<string>>();
let queue: Promise<unknown> = Promise.resolve();

export function productThumbnail(p: Product, metal: MetalId, px = 560): Promise<string> {
  const key = `${p.id}:${metal}:${px}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const job = queue.then(
    () =>
      new Promise<string>((resolve) => {
        const run = () => {
          if (!shared) {
            const canvas = document.createElement("canvas");
            const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
            renderer.outputColorSpace = THREE.SRGBColorSpace;
            renderer.toneMapping = THREE.NeutralToneMapping;
            renderer.toneMappingExposure = 1.05;
            shared = { renderer, ...makeStudio(renderer) };
          }
          const { renderer, scene, camera } = shared;
          renderer.setSize(px, px, false);
          camera.aspect = 1;
          const { group, jewels } = poseForDisplay(p.try_on.model.spec as ModelSpec, metal);
          scene.add(group);
          frameObject(camera, group, p.category === "necklaces" ? 1.05 : 1.25);
          renderer.render(scene, camera);
          const url = renderer.domElement.toDataURL("image/webp", 0.9);
          scene.remove(group);
          jewels.forEach((j) => j.dispose());
          resolve(url);
        };
        // Yield to the main thread between renders so scrolling stays smooth.
        if ("requestIdleCallback" in window) requestIdleCallback(run, { timeout: 400 });
        else setTimeout(run, 16);
      }),
  );
  queue = job;
  cache.set(key, job);
  return job;
}
