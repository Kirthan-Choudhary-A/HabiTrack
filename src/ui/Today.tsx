import { useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db/local";
import { addTodo, setCheckin, setTodoDone } from "../db/repo";
import type { ISODate } from "../lib/dates";
import { activeOn, dayNumber, goalPercent, groupPercent, streak } from "../lib/progress";
import { todosForToday } from "../lib/rollover";

export const accent = (i: number): CSSProperties => ({ ["--accent" as string]: `var(--c${i % 4})` });
const weekday = (d: ISODate) => new Date(`${d}T12:00:00`).toLocaleDateString("en", { weekday: "short" });

export function Today({ today }: { today: ISODate }) {
  const categories = useLiveQuery(() => db.categories.toArray(), [], []);
  const goals = useLiveQuery(() => db.goals.toArray(), [], []);
  const checkins = useLiveQuery(() => db.checkins.toArray(), [], []);
  const todos = useLiveQuery(() => db.todos.toArray(), [], []);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [title, setTitle] = useState("");

  const active = goals.filter((g) => activeOn(g, today)).sort((a, b) => a.sort - b.sort);
  const isDone = (goalId: string) => checkins.some((c) => c.goal_id === goalId && c.date === today && c.done);
  const doneCount = active.filter((g) => isDone(g.id)).length;
  const groups = categories
    .filter((c) => !c.deleted_at)
    .sort((a, b) => a.sort - b.sort)
    .map((c, i) => ({ c, i, goals: active.filter((g) => g.category_id === c.id) }))
    .filter((x) => x.goals.length);
  const list = todosForToday(todos, today);
  const todosDone = list.filter((x) => x.todo.done).length;

  const toggle = (id: string) =>
    setCollapsed((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  return (
    <div className="screen">
      <h1 className="title">
        Today <small>{new Date(`${today}T12:00:00`).toLocaleDateString("en", { weekday: "short", day: "numeric", month: "short" })}</small>
      </h1>
      <span className="pill">{doneCount} / {active.length} done</span>{" "}
      <span className="pill hot">overall {groupPercent(goals, checkins)}%</span>

      <div className="today-cols">
        <section>
          {groups.length === 0 && <p className="hint">No goals running today. Add one under Goals.</p>}
          {groups.map(({ c, i, goals: gs }) => (
            <div key={c.id} style={accent(i)}>
              <button className="cat" onClick={() => toggle(c.id)}>
                <span>{collapsed.has(c.id) ? "▶" : "▼"} {c.name}</span>
                <span>{gs.filter((g) => isDone(g.id)).length}/{gs.length}</span>
              </button>
              {!collapsed.has(c.id) &&
                gs.map((g) => {
                  const mine = checkins.filter((x) => x.goal_id === g.id);
                  const pct = goalPercent(g, mine);
                  const done = isDone(g.id);
                  return (
                    <div className="goal" key={g.id}>
                      <div className="goal-top">
                        <button
                          className={`box${done ? " on" : ""}`}
                          aria-label={`Tick ${g.name}`}
                          aria-pressed={done}
                          onClick={() => setCheckin(db, g.id, today, !done)}
                        />
                        <Link className="name" to={`/goals/${g.id}`}>{g.name}</Link>
                        <span className="pill">🔥 {streak(g, mine, today)}</span>
                      </div>
                      <div className="meta">
                        Day {dayNumber(g, today)} of {g.target_days} · {pct}%{g.reminder_time && ` · 🔔 ${g.reminder_time}`}
                      </div>
                      <div className="bar"><i style={{ width: `${pct}%` }} /></div>
                    </div>
                  );
                })}
            </div>
          ))}
        </section>

        <section>
          <div className="cat" style={accent(3)}>
            <span>To-do today</span>
            <span>{todosDone}/{list.length}</span>
          </div>
          {list.map(({ todo, fromDate }) => (
            <div className="goal todo" key={todo.id}>
              <button
                className={`box${todo.done ? " on" : ""}`}
                aria-label={`Done ${todo.title}`}
                aria-pressed={todo.done}
                onClick={() => setTodoDone(db, todo.id, !todo.done, today)}
              />
              <span>{todo.title}{fromDate && <span className="tag">from {weekday(fromDate)}</span>}</span>
            </div>
          ))}
          <form
            className="form-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (!title.trim()) return;
              addTodo(db, title.trim(), today);
              setTitle("");
            }}
          >
            <input className="input" placeholder="Add a to-do" value={title} onChange={(e) => setTitle(e.target.value)} />
          </form>
        </section>
      </div>
    </div>
  );
}
