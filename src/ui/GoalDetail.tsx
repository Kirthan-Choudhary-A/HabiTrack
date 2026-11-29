import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db/local";
import { archiveGoal, extendGoal, restartGoal, setCheckin, setNote, softDelete, updateGoal } from "../db/repo";
import { addDays, type ISODate } from "../lib/dates";
import { dayNumber, goalPercent, isCompleted, missedDates, streak, tickedCount } from "../lib/progress";

export function GoalDetail({ today }: { today: ISODate }) {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const goal = useLiveQuery(async () => { const g = await db.goals.get(id); return g && !g.deleted_at ? g : null; }, [id]); // undefined = loading, null = not found or deleted
  const checkinsQ = useLiveQuery(() => db.checkins.where("goal_id").equals(id).toArray(), [id]);
  const categories = useLiveQuery(() => db.categories.toArray(), [], []).filter((c) => !c.deleted_at);
  const [target, setTarget] = useState("");
  const [error, setError] = useState("");

  if (goal === undefined || !checkinsQ) return <div className="screen" />; // still loading
  if (goal === null) return <div className="screen"><p className="hint">Goal not found. <Link to="/goals">Back to goals</Link></p></div>;
  const checkins = checkinsQ;

  const done = new Set(checkins.filter((c) => c.done).map((c) => c.date));
  const completed = isCompleted(goal, today);
  const editable = goal.status === "active";
  const pct = goalPercent(goal, checkins);
  const todayNote = checkins.find((c) => c.date === today)?.note ?? "";
  const earlierNotes = checkins.filter((c) => c.date !== today && c.note?.trim()).sort((a, b) => b.date.localeCompare(a.date));

  async function extend() {
    try {
      await extendGoal(db, id, Number(target));
      setError("");
      setTarget("");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="screen">
      <h1 className="title">{goal.name}</h1>
      {editable && (
        <>
          <input
            key={goal.id + goal.name} className="input" aria-label="Name" defaultValue={goal.name}
            onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== goal.name) updateGoal(db, id, { name: v }); }}
          />
          <select className="input" aria-label="Category" value={goal.category_id} onChange={(e) => updateGoal(db, id, { category_id: e.target.value })}>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </>
      )}
      <div className="big">{pct}%</div>
      <p className="hint">
        Day {dayNumber(goal, today)} of {goal.target_days} · {tickedCount(goal, checkins)} ticked ·{" "}
        {missedDates(goal, checkins, today).length} missed · 🔥 {streak(goal, checkins, today)}
        {goal.status === "archived" && " · archived"}{completed && " · completed"}
      </p>

      <div className="grid">
        {Array.from({ length: goal.target_days }, (_, i) => {
          const date = addDays(goal.start_date, i);
          const state = done.has(date) ? "done" : date === today ? "today" : date < today ? "missed" : "";
          const tappable = editable && date <= today;
          return (
            <button
              key={date}
              className={`cell ${state}${tappable ? " tappable" : ""}`}
              disabled={!tappable}
              aria-label={tappable ? `Day ${i + 1} ${date}` : undefined}
              onClick={() => setCheckin(db, id, date, !done.has(date))}
            />
          );
        })}
      </div>
      <p className="hint">green = ticked · red = missed · yellow = today. Tap a past or today cell to change it.</p>

      <h3 className="sub">Notes</h3>
      <textarea
        className="input note-area" aria-label="Note for today" placeholder="Write something important for today…"
        defaultValue={todayNote} key={todayNote}
        onBlur={(e) => e.target.value !== todayNote && setNote(db, id, today, e.target.value)}
      />
      {earlierNotes.map((c) => (
        <div key={c.date}>
          <div className="hint">{c.date}</div>
          <textarea
            className="input note-area" aria-label={`Note for ${c.date}`} defaultValue={c.note} key={c.note}
            onBlur={(e) => e.target.value !== c.note && setNote(db, id, c.date, e.target.value)}
          />
        </div>
      ))}

      <div className="card">
        <label htmlFor="rem">Reminder</label>
        <input
          id="rem" className="input" style={{ width: "auto", marginTop: 0 }} type="time"
          value={goal.reminder_time ?? ""}
          onChange={(e) => updateGoal(db, id, { reminder_time: e.target.value || null })}
        />
      </div>
      <div className="card">Started <span className="pill">{goal.start_date}</span></div>

      {editable && (
        <>
          <div className="form-row">
            <label htmlFor="tgt" className="hint">New target (days)</label>
            <input id="tgt" className="input" type="number" min={goal.target_days + 1} value={target} onChange={(e) => setTarget(e.target.value)} />
          </div>
          <button className="btn alt" onClick={extend}>Extend</button>
          {error && <p className="error">{error}</p>}
        </>
      )}
      {editable && completed && (
        <button className="btn" onClick={async () => { const r = await restartGoal(db, id, today); navigate(`/goals/${r.id}`); }}>
          Restart
        </button>
      )}
      {editable && (
        <button className="btn alt" onClick={async () => { await archiveGoal(db, id); navigate("/goals"); }}>Archive</button>
      )}
      <button
        className="btn danger" aria-label="Delete goal"
        onClick={async () => {
          if (!window.confirm(`Delete "${goal.name}"? It disappears from every screen.`)) return;
          await softDelete(db, "goals", id);
          navigate("/goals");
        }}
      >
        Delete goal
      </button>
    </div>
  );
}
