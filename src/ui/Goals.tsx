import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db/local";
import { addCategory, addGoal, deleteCategoryAndGoals, moveItem, renameCategory, softDelete } from "../db/repo";
import type { Goal } from "../db/schema";
import type { ISODate } from "../lib/dates";
import { goalPercent, groupPercent, isCompleted } from "../lib/progress";
import { accent } from "./accent";

export function Goals({ today }: { today: ISODate }) {
  const categoriesQ = useLiveQuery(() => db.categories.toArray(), []);
  const goalsQ = useLiveQuery(() => db.goals.toArray(), []);
  const checkinsQ = useLiveQuery(() => db.checkins.toArray(), []);
  const [catName, setCatName] = useState("");
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [view, setView] = useState("all"); // "all" or a category id: which category's goals are listed
  const [params] = useSearchParams();
  const fromLink = params.get("start");
  const [start, setStart] = useState(fromLink && /^\d{4}-\d\d-\d\d$/.test(fromLink) ? fromLink : today);
  const [days, setDays] = useState("30");
  const [error, setError] = useState("");
  if (!categoriesQ || !goalsQ || !checkinsQ) return <div className="screen"><h1 className="title">Goals</h1></div>; // still loading
  const categories = categoriesQ.filter((c) => !c.deleted_at).sort((a, b) => a.sort - b.sort);
  const goals = goalsQ.filter((g) => !g.deleted_at);
  const checkins = checkinsQ;

  const activeView = view === "all" || categories.some((c) => c.id === view) ? view : "all"; // the viewed category may have been deleted
  const shown = activeView === "all" ? categories : categories.filter((c) => c.id === activeView);
  const shownIds = new Set(shown.map((c) => c.id));
  const chosen = categoryId || (activeView !== "all" ? activeView : "") || categories[0]?.id || "";

  const removeGoal = (g: Goal) => {
    if (window.confirm(`Delete "${g.name}"? It disappears from every screen.`)) softDelete(db, "goals", g.id);
  };
  const row = (g: Goal, movable = false) => (
    <div className="goal goal-top" key={g.id}>
      {movable && (
        <>
          <button className="btn inline alt" aria-label={`Move ${g.name} up`} onClick={() => moveItem(db, "goals", g.id, "up")}>▲</button>
          <button className="btn inline alt" aria-label={`Move ${g.name} down`} onClick={() => moveItem(db, "goals", g.id, "down")}>▼</button>
        </>
      )}
      <Link className="name" to={`/goals/${g.id}`}>{g.name}</Link>
      <span className="pill">{goalPercent(g, checkins.filter((c) => c.goal_id === g.id))}%</span>
      <Link className="btn inline alt" to={`/goals/${g.id}`}>Edit</Link>
      <button className="btn inline danger" aria-label={`Delete ${g.name}`} onClick={() => removeGoal(g)}>Delete</button>
    </div>
  );
  const inShown = (g: Goal) => shownIds.has(g.category_id);
  const current = goals.filter((g) => g.status === "active" && !isCompleted(g, today) && inShown(g));
  const completed = goals.filter((g) => g.status === "active" && isCompleted(g, today) && inShown(g));
  const archived = goals.filter((g) => g.status === "archived" && inShown(g));

  return (
    <div className="screen">
      <h1 className="title">Goals</h1>

      <form
        className="form-row" style={{ marginBottom: 16 }}
        onSubmit={async (e) => { e.preventDefault(); if (catName.trim()) { await addCategory(db, catName.trim()); setCatName(""); } }}
      >
        <input className="input" placeholder="New category" value={catName} onChange={(e) => setCatName(e.target.value)} />
        <button className="btn inline" type="submit">Add</button>
      </form>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim() || !chosen || Number(days) < 1) return;
          try {
            await addGoal(db, { category_id: chosen, name: name.trim(), start_date: start, target_days: Number(days) });
            setName("");
            setError("");
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      >
        <input className="input" placeholder="New goal" value={name} onChange={(e) => setName(e.target.value)} />
        <select className="input" aria-label="Category" value={chosen} disabled={categories.length === 0} onChange={(e) => setCategoryId(e.target.value)}>
          {categories.length === 0
            ? <option value="">Create a category first</option>
            : categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <div className="form-row" style={{ marginTop: 8 }}>
          <label className="field">Starts<input className="input" type="date" aria-label="Start date" value={start} onChange={(e) => setStart(e.target.value)} /></label>
          <label className="field narrow">Days<input className="input" type="number" min={1} aria-label="Days" value={days} onChange={(e) => setDays(e.target.value)} /></label>
        </div>
        {error && <p className="error">{error}</p>}
        <button className="btn" type="submit" disabled={!chosen}>Add goal</button>
      </form>

      {categories.length > 0 && (
        <div className="tabs" role="group" aria-label="Category views">
          <button className={`btn inline tab${activeView === "all" ? " on" : ""}`} aria-pressed={activeView === "all"} onClick={() => { setView("all"); setCategoryId(""); }}>All</button>
          {categories.map((c) => (
            <button key={c.id} className={`btn inline tab${activeView === c.id ? " on" : ""}`} aria-pressed={activeView === c.id} onClick={() => { setView(c.id); setCategoryId(""); }}>{c.name}</button>
          ))}
        </div>
      )}

      {shown.map((c) => {
        const all = goals.filter((g) => g.category_id === c.id);
        const mine = current.filter((g) => g.category_id === c.id).sort((a, b) => a.sort - b.sort);
        const index = categories.indexOf(c);
        return (
          <div key={c.id} style={accent(index)}>
            <div className="cat" style={{ cursor: "default" }}>
              <span>{c.name} · {groupPercent(all, checkins)}%</span>
              <span>
                <button className="btn inline alt" aria-label={`Move ${c.name} up`} onClick={() => moveItem(db, "categories", c.id, "up")}>▲</button>
                <button className="btn inline alt" aria-label={`Move ${c.name} down`} onClick={() => moveItem(db, "categories", c.id, "down")}>▼</button>
                <button className="btn inline alt" onClick={() => { const n = window.prompt("Rename category", c.name); if (n?.trim()) renameCategory(db, c.id, n.trim()); }}>Rename</button>
                <button
                  className="btn inline danger" aria-label={`Delete category ${c.name}`}
                  onClick={() => {
                    const msg = all.length ? `Delete "${c.name}" and its ${all.length} goal${all.length === 1 ? "" : "s"}?` : `Delete the empty category "${c.name}"?`;
                    if (window.confirm(msg)) deleteCategoryAndGoals(db, c.id);
                  }}
                >
                  Delete
                </button>
              </span>
            </div>
            {mine.length ? mine.map((g) => row(g, true)) : <p className="hint">No running goals.</p>}
          </div>
        );
      })}

      {completed.length > 0 && <><div className="cat" style={{ cursor: "default" }}>Completed</div>{completed.map((g) => row(g))}</>}
      {archived.length > 0 && <><div className="cat" style={{ cursor: "default" }}>Archived</div>{archived.map((g) => row(g))}</>}
    </div>
  );
}
