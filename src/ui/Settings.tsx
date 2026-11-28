import type { Session } from "@supabase/supabase-js";
import { supabase } from "../sync/supabase";
import type { SyncStatus } from "../sync/useSync";

export function Settings({ session, sync, status }: { session: Session | null; sync: () => void; status: SyncStatus }) {
  return (
    <div className="screen">
      <h1 className="title">Settings</h1>
      <div className="card">Account <span className="pill">{session?.user.email ?? "local only"}</span></div>
      <div className="card">Time zone <span className="pill">{Intl.DateTimeFormat().resolvedOptions().timeZone}</span></div>
      {supabase && (
        <>
          <button className="btn" onClick={sync}>Sync now ({status})</button>
          <button className="btn alt" onClick={() => supabase!.auth.signOut()}>Sign out</button>
        </>
      )}
    </div>
  );
}
