"use client";

import { useSyncExternalStore } from "react";
import { api } from "./api";

/** Minimal localStorage-backed store usable with useSyncExternalStore (SSR-safe). */
function createListStore(key: string, max = Infinity) {
  const listeners = new Set<() => void>();
  let cache: string[] | null = null;
  const EMPTY: string[] = [];

  const read = (): string[] => {
    if (cache) return cache;
    try {
      cache = JSON.parse(localStorage.getItem(key) ?? "[]");
    } catch {
      cache = [];
    }
    return cache!;
  };
  const write = (next: string[]) => {
    cache = next.slice(-max);
    localStorage.setItem(key, JSON.stringify(cache));
    listeners.forEach((l) => l());
  };
  return {
    subscribe(l: () => void) {
      listeners.add(l);
      const onStorage = (e: StorageEvent) => {
        if (e.key === key) {
          cache = null;
          l();
        }
      };
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(l);
        window.removeEventListener("storage", onStorage);
      };
    },
    get: read,
    server: () => EMPTY,
    set: write,
    toggle(id: string) {
      const cur = read();
      const on = !cur.includes(id);
      write(on ? [...cur, id] : cur.filter((x) => x !== id));
      return on;
    },
  };
}

export const favouritesStore = createListStore("ml.favourites");
export const compareStore = createListStore("ml.compare", 4);

export function clientId(): string {
  let id = localStorage.getItem("ml.clientId");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("ml.clientId", id);
  }
  return id;
}

let synced = false;
/** Pull server favourites once per session; local state stays authoritative if the API is down. */
export async function syncFavourites() {
  if (synced) return;
  synced = true;
  try {
    const remote = (await api.favourites(clientId())).product_ids;
    const merged = [...new Set([...favouritesStore.get(), ...remote])];
    favouritesStore.set(merged);
    await Promise.all(merged.filter((id) => !remote.includes(id)).map((id) => api.setFavourite(clientId(), id, true)));
  } catch {
    /* offline: keep local favourites */
  }
}

export function useFavourites() {
  const ids = useSyncExternalStore(favouritesStore.subscribe, favouritesStore.get, favouritesStore.server);
  const toggle = (id: string) => {
    const on = favouritesStore.toggle(id);
    api.setFavourite(clientId(), id, on).catch(() => {});
  };
  return { ids, has: (id: string) => ids.includes(id), toggle };
}

export function useCompare() {
  const ids = useSyncExternalStore(compareStore.subscribe, compareStore.get, compareStore.server);
  return {
    ids,
    has: (id: string) => ids.includes(id),
    toggle: (id: string) => compareStore.toggle(id),
    clear: () => compareStore.set([]),
  };
}
