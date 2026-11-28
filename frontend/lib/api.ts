import type { CategoryInfo, Capability, CompareResult, LookCreated, LookInfo, Product, ProductPage } from "./types";

/** API base: explicit env var, else same host as the page on port 8000 (works for phones on the LAN). */
export function apiBase(): string {
  if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, "");
  if (typeof window !== "undefined") return `${window.location.protocol}//${window.location.hostname}:8000`;
  return "http://localhost:8000";
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${apiBase()}${path}`, init);
  } catch {
    throw new ApiError(0, "Can't reach the catalogue service. Is the backend running on port 8000?");
  }
  if (!res.ok) {
    let detail = res.statusText;
    try {
      detail = (await res.json()).detail ?? detail;
    } catch {}
    throw new ApiError(res.status, typeof detail === "string" ? detail : JSON.stringify(detail));
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export interface ProductQuery {
  category?: string;
  metal?: string;
  collection?: string;
  tag?: string;
  q?: string;
  sort?: "featured" | "price_asc" | "price_desc" | "name";
  min_price?: number;
  max_price?: number;
}

export const api = {
  categories: () => req<CategoryInfo[]>("/api/categories"),
  capabilities: () => req<Capability[]>("/api/capabilities"),
  products: (q: ProductQuery = {}) => {
    const p = new URLSearchParams();
    Object.entries(q).forEach(([k, v]) => v !== undefined && v !== "" && p.set(k, String(v)));
    return req<ProductPage>(`/api/products?${p}`);
  },
  product: (id: string) => req<Product>(`/api/products/${encodeURIComponent(id)}`),
  related: (id: string) => req<Product[]>(`/api/products/${encodeURIComponent(id)}/related`),
  compare: (ids: string[]) => req<CompareResult>(`/api/products/compare?ids=${ids.map(encodeURIComponent).join(",")}`),
  favourites: (cid: string) => req<{ product_ids: string[] }>("/api/favourites", { headers: { "X-Client-Id": cid } }),
  setFavourite: (cid: string, id: string, on: boolean) =>
    req<{ product_ids: string[] }>(`/api/favourites/${encodeURIComponent(id)}`, {
      method: on ? "PUT" : "DELETE",
      headers: { "X-Client-Id": cid },
    }),
  createLook: (image: Blob, productIds: string[]) => {
    const fd = new FormData();
    fd.set("image", image, "look.jpg");
    fd.set("consent", "true");
    fd.set("product_ids", productIds.join(","));
    return req<LookCreated>("/api/looks", { method: "POST", body: fd });
  },
  look: (id: string) => req<LookInfo>(`/api/looks/${encodeURIComponent(id)}`),
  deleteLook: (id: string, token: string) =>
    req<void>(`/api/looks/${encodeURIComponent(id)}?token=${encodeURIComponent(token)}`, { method: "DELETE" }),
};
