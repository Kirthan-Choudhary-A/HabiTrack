import { useState } from "react";
import { Link } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db/local";
import { addCategory, addGoal, renameCategory, softDelete } from "../db/repo";
import type { Goal } from "../db/schema";
import type { ISODate } from "../lib/dates";
import { goalPercent, isCompleted } from "../lib/progress";
import { accent } from "./Today";

export function Goals({ today }: { today: ISODate }) {
  const categories = useLiveQuery(() => db.categories.toArray(), [], []).filter((c) => !c.deleted_at).sort((a, b) => a.sort - b.sort);
  const goals = useLiveQuery(() => db.goals.toArray(), [], []).filter((g) => !g.deleted_at);
  const checkins = useLiveQuery(() => db.checkins.toArray(), [], []);
  const [catName, setCatName] = useState("");
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [start, setStart] = useState(today);
  const [days, setDays] = useState("30");
  const [reminder, setReminder] = useState("");

  const row = (g: Goal) => (
    <div className="goal goal-top" key={g.id}>
      <Link className="name" to={`/goals/${g.id}`}>{g.name}</Link>
      <span className="pill">{goalPercent(g, checkins.filter((c) => c.goal_id === g.id))}%</span>
    </div>
  );
  const current = goals.filter((g) => g.status === "active" && !isCompleted(g, today));
  const completed = goals.filter((g) => g.status === "active" && isCompleted(g, today));
  const archived = goals.filter((g) => g.status === "archived");
  const chosen = categoryId || categories[0]?.id || "";

  return (
    <div className="screen">
      <h1 className="title">Goals</h1>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim() || !chosen || Number(days) < 1) return;
          await addGoal(db, { category_id: chosen, name: name.trim(), start_date: start, target_days: Number(days), reminder_time: reminder || null });
          setName("");
        }}
      >
        {categories.length === 0 && <p className="hint">Create a category first (e.g. Health), then add goals to it.</p>}
        <input className="input" placeholder="New goal" value={name} onChange={(e) => setName(e.target.value)} />
        <select className="input" aria-label="Category" value={chosen} onChange={(e) => setCategoryId(e.target.value)}>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <input className="input" type="date" aria-label="Start date" value={start} onChange={(e) => setStart(e.target.value)} />
        <div className="form-row" style={{ marginTop: 8 }}>
          <input className="input" style={{ flex: "0 0 84px" }} type="number" min={1} placeholder="Days" aria-label="Days" value={days} onChange={(e) => setDays(e.target.value)} />
          <input className="input" type="time" aria-label="Reminder" value={reminder} onChange={(e) => setReminder(e.target.value)} />
        </div>
        <button className="btn" type="submit">Add goal</button>
      </form>

      <form
        className="form-row" style={{ marginTop: 16 }}
        onSubmit={async (e) => { e.preventDefault(); if (catName.trim()) { await addCategory(db, catName.trim()); setCatName(""); } }}
      >
        <input className="input" placeholder="New category" value={catName} onChange={(e) => setCatName(e.target.value)} />
        <button className="btn inline" type="submit">Add</button>
      </form>

      {categories.map((c, i) => {
        const mine = current.filter((g) => g.category_id === c.id);
        const hasGoals = goals.some((g) => g.category_id === c.id);
        return (
          <div key={c.id} style={accent(i)}>
            <div className="cat" style={{ cursor: "default" }}>
              <span>{c.name}</span>
              <span>
                <button className="btn inline alt" onClick={() => { const n = window.prompt("Rename category", c.name); if (n?.trim()) renameCategory(db, c.id, n.trim()); }}>Rename</button>
                <button className="btn inline alt" disabled={hasGoals} title={hasGoals ? "Archive or remove its goals first" : ""} onClick={() => softDelete(db, "categories", c.id)}>Delete</button>
              </span>
            </div>
            {mine.length ? mine.map(row) : <p className="hint">No running goals.</p>}
          </div>
        );
      })}

      {completed.length > 0 && <><div className="cat" style={{ cursor: "default" }}>Completed</div>{completed.map(row)}</>}
      {archived.length > 0 && <><div className="cat" style={{ cursor: "default" }}>Archived</div>{archived.map(row)}</>}
    </div>
  );
}
