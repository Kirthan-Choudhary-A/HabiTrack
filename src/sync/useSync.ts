import { useCallback, useEffect, useRef, useState } from "react";
import { db } from "../db/local";
import { syncNow, type Remote } from "./sync";

export type SyncStatus = "idle" | "syncing" | "error";

/** Syncs on open, on reconnect, when the app returns to the foreground, and 2 s after local writes. */
export function useSync(remote: Remote | null) {
  const [status, setStatus] = useState<SyncStatus>("idle");
  const syncing = useRef(false);

  const run = useCallback(async () => {
    if (!remote || syncing.current) return;
    syncing.current = true;
    setStatus("syncing");
    try {
      await syncNow(db, remote);
      setStatus("idle");
    } catch (e) {
      console.warn("sync failed", e);
      setStatus("error");
    } finally {
      syncing.current = false;
    }
  }, [remote]);

  useEffect(() => {
    if (!remote) return;
    let timer: number | undefined;
    const schedule = () => {
      if (syncing.current) return; // ignore the writes a sync makes itself
      window.clearTimeout(timer);
      timer = window.setTimeout(run, 2000);
    };
    const onVisible = () => document.visibilityState === "visible" && run();
    const tables = [db.categories, db.goals, db.checkins, db.todos];
    tables.forEach((t) => {
      t.hook("creating").subscribe(schedule);
      t.hook("updating").subscribe(schedule);
    });
    window.addEventListener("online", run);
    document.addEventListener("visibilitychange", onVisible);
    run();
    return () => {
      window.clearTimeout(timer);
      tables.forEach((t) => {
        t.hook("creating").unsubscribe(schedule);
        t.hook("updating").unsubscribe(schedule);
      });
      window.removeEventListener("online", run);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [remote, run]);

  return { status, syncNow: run };
}
