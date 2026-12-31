// src/components/menu/useMenuData.js
//
// The menu's one read: the account's universe (as the server summarises it)
// and the worlds the Warden has kept. Every good load also sweeps away any
// per-universe browser records left by a universe that is no longer this one.
import { useCallback, useEffect, useRef, useState } from "react";
import { getCurrentUniverse } from "../../api/universeApi";
import { sweepForeignRecords } from "./universeRecords.js";

/**
 * owner: the signed-in account, so the sweep leaves another account's
 * universe on this device alone. fixture: { summary, fallen } stands in for
 * the server (the dev UI sheet).
 */
export function useMenuData({ owner = null, fixture = null } = {}) {
  const [data, setData] = useState({ loading: true, error: null, summary: null, fallen: [] });
  const live = useRef(true);

  const reload = useCallback(async () => {
    if (fixture) return;
    // A reload keeps showing what it had; only the first load shows "loading".
    setData((d) => ({ ...d, loading: !d.loaded, error: null }));
    try {
      const { universe, fallen } = await getCurrentUniverse();
      if (!live.current) return;
      sweepForeignRecords(universe?.id ?? null, undefined, { owner });
      setData({ loading: false, loaded: true, error: null, summary: universe || null, fallen: fallen || [] });
    } catch (err) {
      if (!live.current) return;
      setData((d) => ({ ...d, loading: false, error: err || new Error("load failed") }));
    }
  }, [fixture, owner]);

  useEffect(() => {
    live.current = true;
    reload();
    return () => { live.current = false; };
  }, [reload]);

  if (fixture) return { loading: false, error: null, summary: fixture.summary ?? null, fallen: fixture.fallen || [], reload };
  return { loading: data.loading, error: data.error, summary: data.summary, fallen: data.fallen, reload };
}
