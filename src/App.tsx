import { useMemo } from "react";
import { NavLink, Route, Routes } from "react-router-dom";
import type { Session } from "@supabase/supabase-js";
import { AuthGate } from "./ui/AuthGate";
import { GoalDetail } from "./ui/GoalDetail";
import { Goals } from "./ui/Goals";
import { Progress } from "./ui/Progress";
import { Settings } from "./ui/Settings";
import { Mini } from "./ui/Mini";
import { Today } from "./ui/Today";
import { createSupabaseRemote } from "./sync/remote";
import { supabase } from "./sync/supabase";
import { useSync } from "./sync/useSync";
import { useToday } from "./lib/useToday";
import { useFreshStart } from "./db/useFreshStart";

function Shell({ session }: { session: Session | null }) {
  const today = useToday();
  const signedIn = !!session;
  const remote = useMemo(() => (supabase && signedIn ? createSupabaseRemote(supabase) : null), [signedIn]);
  const freshStartDone = useFreshStart(remote); // one-time clean slate; sync waits until it has finished
  const { status, syncNow } = useSync(freshStartDone ? remote : null);
  return (
    <div className="layout">
      <nav className="nav">
        <NavLink to="/" end>Today</NavLink>
        <NavLink to="/goals">Goals</NavLink>
        <NavLink to="/progress">Progress</NavLink>
        <NavLink to="/settings">Settings</NavLink>
      </nav>
      <main className="main">
        <Routes>
          <Route path="/" element={<Today today={today} />} />
          <Route path="/goals" element={<Goals today={today} />} />
          <Route path="/goals/:id" element={<GoalDetail today={today} />} />
          <Route path="/progress" element={<Progress today={today} />} />
          <Route path="/settings" element={<Settings session={session} sync={syncNow} status={status} remote={remote} />} />
        </Routes>
      </main>
    </div>
  );
}

function MiniPage() {
  return <Mini today={useToday()} />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/mini" element={<MiniPage />} />
      <Route path="*" element={<AuthGate>{(session) => <Shell session={session} />}</AuthGate>} />
    </Routes>
  );
}
