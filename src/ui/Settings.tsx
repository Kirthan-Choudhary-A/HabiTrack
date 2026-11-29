import { useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { db } from "../db/local";
import { resetAllData } from "../db/reset";
import { subscribeToPush } from "../push/subscribe";
import { supabase } from "../sync/supabase";
import type { Remote } from "../sync/sync";
import type { SyncStatus } from "../sync/useSync";

export function Settings({ session, sync, status, remote }: { session: Session | null; sync: () => void; status: SyncStatus; remote: Remote | null }) {
  const [push, setPush] = useState("");
  const [resetMsg, setResetMsg] = useState("");

  async function reset() {
    if (!window.confirm("Delete ALL goals, ticks, to-dos and notes from this device and from the cloud? This cannot be undone.")) return;
    try {
      await resetAllData(db, remote);
      setResetMsg("Everything was cleared. You are starting fresh.");
    } catch (e) {
      setResetMsg(`Could not clear the cloud copy (${(e as Error).message}). Nothing was changed on this device.`);
    }
  }

  return (
    <div className="screen">
      <h1 className="title">Settings</h1>
      <div className="card">Account <span className="pill">{session?.user.email ?? "local only"}</span></div>
      <div className="card">Time zone <span className="pill">{Intl.DateTimeFormat().resolvedOptions().timeZone}</span></div>
      {supabase && (
        <>
          <button className="btn" onClick={sync}>Sync now ({status})</button>
          <button className="btn" onClick={async () => setPush(await subscribeToPush().catch((e) => `error: ${e.message}`))}>Enable notifications</button>
          {push && <p className="hint">Notifications: {push}</p>}
          <button className="btn alt" onClick={() => supabase!.auth.signOut()}>Sign out</button>
        </>
      )}
      <button className="btn danger" onClick={reset}>Reset all data</button>
      {resetMsg && <p className="hint">{resetMsg}</p>}
    </div>
  );
}
