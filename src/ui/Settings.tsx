import { useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { subscribeToPush } from "../push/subscribe";
import { supabase } from "../sync/supabase";
import type { SyncStatus } from "../sync/useSync";

export function Settings({ session, sync, status }: { session: Session | null; sync: () => void; status: SyncStatus }) {
  const [push, setPush] = useState("");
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
    </div>
  );
}
