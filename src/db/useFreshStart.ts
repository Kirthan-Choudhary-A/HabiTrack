import { useEffect, useState } from "react";
import { db } from "./local";
import { resetAllData } from "./reset";
import type { Remote } from "../sync/sync";

/** Change this id to wipe everything once more on every device. Remove the whole mechanism when it is no longer wanted. */
export const FRESH_START_ID = "2026-11-29";

const flag = (id: string) => `habitrack:fresh-start:${id}`;
const done = (id: string) => { try { return localStorage.getItem(flag(id)) === "done"; } catch { return false; } };

/**
 * One-time clean slate: the first time this runs on a device it clears the cloud copy and then this device, remembers
 * that it did, and never runs again. Returns false until finished, so sync can be held back (nothing may be pushed
 * before the wipe). If the cloud can't be reached, nothing is touched and it tries again next time.
 */
export function useFreshStart(remote: Pick<Remote, "clear"> | null, id: string = FRESH_START_ID): boolean {
  const [ready, setReady] = useState(() => done(id));
  useEffect(() => {
    if (ready) return;
    let cancelled = false;
    resetAllData(db, remote)
      .then(() => {
        try { localStorage.setItem(flag(id), "done"); } catch { /* private mode: it just runs again next time */ }
        if (!cancelled) setReady(true);
      })
      .catch((e) => console.warn("fresh start postponed", e));
    return () => { cancelled = true; };
  }, [ready, remote, id]);
  return ready;
}
