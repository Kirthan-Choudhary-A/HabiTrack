import { useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../sync/supabase";

export function AuthGate({ children }: { children: (session: Session | null) => ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!supabase) return <>{children(null)}</>; // local-only mode
  if (session === undefined) return <p className="screen">Loading…</p>;
  if (session) return <>{children(session)}</>;

  return (
    <form
      className="screen signin"
      onSubmit={async (e) => {
        e.preventDefault();
        const { error } = await supabase!.auth.signInWithPassword({ email, password });
        setError(error ? error.message : "");
      }}
    >
      <h1 className="title">HabiTrack</h1>
      <input className="input" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <input className="input" type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      {error && <p className="error">{error}</p>}
      <button className="btn" type="submit">Sign in</button>
    </form>
  );
}
