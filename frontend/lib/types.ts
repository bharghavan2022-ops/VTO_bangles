// Mirrors backend/app/schemas.py
export type Category = "bangles" | "earrings" | "necklaces" | "rings";
export type Anchor = "wrist" | "finger" | "earlobe" | "neck";
export type TrackerKind = "hand" | "face" | "pose";

export interface Variant {
  id: string;
  label: string;
  metal: MetalId;
  colour: string;
  size: string | null;
  price: number;
  sku: string;
  in_stock: boolean;
}

export type MetalId = "yellow-gold" | "rose-gold" | "white-gold" | "platinum" | "silver";
export type GemId = "diamond" | "emerald" | "ruby" | "sapphire";

export interface TryOnSpec {
  anchor: Anchor;
  tracker: TrackerKind;
  fidelity: "procedural-3d" | "gltf-3d" | "2d-overlay";
  model: { kind: "procedural" | "gltf"; url: string | null; spec: ModelSpec };
  defaults: { scale: number; offset_x: number; offset_y: number; rotation: number };
  layerable: boolean;
  notes: string | null;
}

export interface Product {
  id: string;
  name: string;
  category: Category;
  collection: string;
  material: string;
  colour: string;
  price: number;
  currency: string;
  description: string;
  details: string[];
  tags: string[];
  featured: boolean;
  variants: Variant[];
  try_on: TryOnSpec;
  demo: boolean;
}

export interface ProductPage {
  items: Product[];
  total: number;
  facets: Record<string, Record<string, number>>;
}

export interface CategoryInfo {
  id: Category;
  name: string;
  tagline: string;
  tracking_target: string;
  tracker: string;
  count: number;
}

export interface CompareResult {
  products: Product[];
  rows: { attribute: string; values: string[] }[];
}

export interface Capability {
  feature: string;
  status: "functional" | "simulated" | "awaiting-assets" | "needs-research";
  detail: string;
}

export interface LookCreated {
  id: string;
  url: string;
  image_url: string;
  delete_token: string;
  expires_at: string;
}

export interface LookInfo {
  id: string;
  image_url: string;
  product_ids: string[];
  created_at: string;
  expires_at: string;
}

// ── Procedural model specs (millimetres) ─────────────────────────────────
export interface StoneSpec {
  count: number;
  sizeMm: number;
  gem: GemId;
  arcDeg?: number;
  placement?: "arc" | "terminals";
}

export interface BangleSpec {
  type: "bangle";
  profile: "round" | "flat" | "twisted";
  innerDiameterMm: number;
  thicknessMm: number;
  widthMm: number;
  openingDeg?: number;
  stones?: StoneSpec;
}

export interface RingSpec {
  type: "ring";
  setting: "solitaire" | "halo" | "eternity";
  bandWidthMm: number;
  bandThicknessMm: number;
  stoneMm: number;
  gem: GemId;
  accentGem?: GemId;
  finger: FingerName;
}

export interface EarringSpec {
  type: "earring";
  style: "stud" | "hoop" | "drop";
  stoneMm?: number;
  gem?: GemId;
  accentGem?: GemId;
  diameterMm?: number;
  tubeMm?: number;
  dropMm?: number;
}

export interface NecklaceSpec {
  type: "necklace";
  length: "choker" | "princess" | "matinee";
  chain: "cable" | "tennis" | "rope";
  chainMm?: number;
  stoneMm?: number;
  gem?: GemId;
  pendant: { style: "solitaire" | "drop"; gem: GemId; stoneMm: number } | null;
}

export type ModelSpec = BangleSpec | RingSpec | EarringSpec | NecklaceSpec;
export type FingerName = "index" | "middle" | "ring" | "pinky";
