import * as THREE from "three";
import type { GemId, MetalId } from "@/lib/types";
import { gemEnvironment } from "./gemEnv";

export type Quality = "high" | "low";

/** Measured specular reflectance (F0, linear RGB) of polished jewellery metals. */
const METAL_F0: Record<MetalId, [number, number, number]> = {
  "yellow-gold": [1.0, 0.766, 0.336],
  "rose-gold": [0.96, 0.64, 0.54],
  "white-gold": [0.86, 0.85, 0.82], // rhodium plated
  platinum: [0.672, 0.637, 0.585],
  silver: [0.972, 0.96, 0.915],
};

const METAL_ROUGHNESS: Record<MetalId, number> = {
  "yellow-gold": 0.13,
  "rose-gold": 0.13,
  "white-gold": 0.1,
  platinum: 0.12,
  silver: 0.11,
};

interface GemOptics {
  color: number;
  attenuation: number;
  distanceMm: number;
  ior: number;
  dispersion: number;
}

const GEMS: Record<GemId, GemOptics> = {
  diamond: { color: 0xffffff, attenuation: 0xffffff, distanceMm: 1e4, ior: 2.42, dispersion: 4.5 },
  emerald: { color: 0x2fbf71, attenuation: 0x0a7a3e, distanceMm: 3.5, ior: 1.57, dispersion: 0.4 },
  ruby: { color: 0xff2a4f, attenuation: 0xa10a2a, distanceMm: 3, ior: 1.77, dispersion: 0.6 },
  sapphire: { color: 0x3d6dff, attenuation: 0x0e2a9a, distanceMm: 3, ior: 1.77, dispersion: 0.6 },
};

const cache = new Map<string, THREE.Material>();

export function metalMaterial(metal: MetalId, finish: "polished" | "textured" = "polished"): THREE.MeshPhysicalMaterial {
  const key = `metal:${metal}:${finish}`;
  let m = cache.get(key) as THREE.MeshPhysicalMaterial | undefined;
  if (!m) {
    const [r, g, b] = METAL_F0[metal];
    m = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace),
      metalness: 1,
      roughness: METAL_ROUGHNESS[metal] + (finish === "textured" ? 0.12 : 0),
      clearcoat: finish === "polished" ? 0.35 : 0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.55,
    });
    cache.set(key, m);
  }
  return m;
}

/**
 * Faceted gem material. "high" uses physical transmission with IOR and dispersion (refracts the
 * live camera image). "low" is a cheaper, non-refractive look for low-power devices.
 */
export function gemMaterial(gem: GemId, quality: Quality, cabochon = false): THREE.MeshPhysicalMaterial {
  const key = `gem:${gem}:${quality}:${cabochon}`;
  let m = cache.get(key) as THREE.MeshPhysicalMaterial | undefined;
  if (m) return m;
  const o = GEMS[gem];
  const diamond = gem === "diamond";
  // Faceted, mirror-like base: flat-shaded facets each catch a different softbox, giving
  // the black/white "scintillation" of a cut stone even when it's only a few pixels wide.
  m = new THREE.MeshPhysicalMaterial({
    color: diamond ? 0xf4f7ff : o.color,
    metalness: diamond ? 0.92 : 0.35,
    roughness: cabochon ? 0.12 : 0.02,
    envMap: gemEnvironment(),
    envMapIntensity: diamond ? 2.9 : 1.8,
    clearcoat: 1,
    clearcoatRoughness: 0,
    iridescence: diamond ? 0.55 : 0.1, // thin-film "fire"
    iridescenceIOR: 2.0,
    iridescenceThicknessRange: [200, 600],
    flatShading: !cabochon,
  });
  if (quality === "high") {
    // Partial physical refraction (with dispersion) lets the real scene glow through the stone.
    Object.assign(m, {
      transmission: diamond ? 0.35 : 0.6,
      thickness: 1.5,
      ior: o.ior,
      dispersion: o.dispersion,
      attenuationColor: new THREE.Color(o.attenuation),
      attenuationDistance: o.distanceMm,
    });
  }
  cache.set(key, m);
  return m;
}

/**
 * Depth-only material: writes depth but no colour, hiding jewellery that passes "behind" skin.
 * It also marks the limb's silhouette in the stencil buffer so contact shadows land only on skin.
 */
export const occluderMaterial = new THREE.MeshBasicMaterial({
  colorWrite: false,
  depthWrite: true,
  stencilWrite: true,
  stencilRef: 1,
  stencilFunc: THREE.AlwaysStencilFunc,
  stencilZPass: THREE.ReplaceStencilOp,
});

/**
 * Soft contact shadow / ambient occlusion where metal meets skin. Drawn as a fat torus around the
 * band, darkest where it faces the camera and fading to nothing at its edges, clipped to the
 * limb's stencil mask so it never darkens the background.
 */
export function contactShadowMaterial(strength: number) {
  return new THREE.ShaderMaterial({
    uniforms: { strength: { value: strength } },
    vertexShader: /* glsl */ `
      varying float vFacing;
      void main() {
        vec3 n = normalize(normalMatrix * normal);
        vFacing = n.z;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float strength;
      varying float vFacing;
      void main() {
        // Steep falloff: dark right under the band, gone within a couple of millimetres.
        float a = strength * pow(clamp(vFacing, 0.0, 1.0), 7.0);
        gl_FragColor = vec4(0.06, 0.04, 0.03, a);
      }`,
    transparent: true,
    depthWrite: false,
    stencilWrite: true,
    stencilRef: 1,
    stencilFunc: THREE.EqualStencilFunc,
    stencilFail: THREE.KeepStencilOp,
    stencilZFail: THREE.KeepStencilOp,
    stencilZPass: THREE.KeepStencilOp,
  });
}

export function disposeMaterialCache() {
  cache.forEach((m) => m.dispose());
  cache.clear();
}
