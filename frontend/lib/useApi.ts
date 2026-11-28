"use client";

import { useCallback, useEffect, useState } from "react";

/** Fetch-on-deps hook. `loading` is derived (result key ≠ current key), so effects never set state synchronously. */
export function useApi<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [n, setN] = useState(0);
  const key = JSON.stringify([...deps, n]);
  const [res, setRes] = useState<{ key: string; data: T | null; error: string | null } | null>(null);

  useEffect(() => {
    let alive = true;
    fn().then(
      (data) => alive && setRes({ key, data, error: null }),
      (e: Error) => alive && setRes({ key, data: null, error: e.message }),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const retry = useCallback(() => setN((x) => x + 1), []);
  const fresh = res?.key === key;
  return {
    // Keep showing previous data while a new request is in flight (no flash of empty content).
    data: res?.data ?? null,
    error: fresh ? res.error : null,
    loading: !fresh,
    retry,
  };
}
