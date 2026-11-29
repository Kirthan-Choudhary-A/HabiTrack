import { useCallback, useEffect, useRef, useState } from "react";
import { CHANGE_CHANNEL, CONTEXT_ID, db } from "../db/local";
import { isSyncWriting, syncNow, type Remote } from "./sync";

export type SyncStatus = "idle" | "syncing" | "error";

/** Syncs on open, on reconnect, when the app returns to the foreground, and 2 s after local writes. */
export function useSync(remote: Remote | null) {
  const [status, setStatus] = useState<SyncStatus>("idle");
  const syncing = useRef(false);
  const dirty = useRef(false); // the user edited something while a sync was running

  const run = useCallback(async function go() {
    if (!remote || syncing.current) return;
    syncing.current = true;
    dirty.current = false;
    setStatus("syncing");
    try {
      await syncNow(db, remote);
      setStatus("idle");
    } catch (e) {
      console.warn("sync failed", e);
      setStatus("error");
    } finally {
      syncing.current = false;
      if (dirty.current) window.setTimeout(go, 0);
    }
  }, [remote]);

  useEffect(() => {
    if (!remote) return;
    let timer: number | undefined;
    const schedule = () => {
      if (isSyncWriting()) return; // the sync's own writes are not edits
      if (syncing.current) {
        dirty.current = true; // upload it as soon as the running sync ends
        return;
      }
      window.clearTimeout(timer);
      timer = window.setTimeout(run, 2000);
    };
    const onVisible = () => document.visibilityState === "visible" && run();
    const tables = [db.categories, db.goals, db.checkins, db.todos, db.daynotes];
    tables.forEach((t) => {
      t.hook("creating").subscribe(schedule);
      t.hook("updating").subscribe(schedule);
    });
    const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(CHANGE_CHANNEL) : null;
    if (channel) channel.onmessage = (e) => { if (e.data !== CONTEXT_ID) schedule(); }; // another window wrote
    window.addEventListener("online", run);
    document.addEventListener("visibilitychange", onVisible);
    queueMicrotask(run); // start the first sync after this effect, not inside it
    return () => {
      window.clearTimeout(timer);
      tables.forEach((t) => {
        t.hook("creating").unsubscribe(schedule);
        t.hook("updating").unsubscribe(schedule);
      });
      channel?.close();
      window.removeEventListener("online", run);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [remote, run]);

  return { status, syncNow: run };
}
