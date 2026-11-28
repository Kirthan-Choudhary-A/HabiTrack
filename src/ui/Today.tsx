import { useState } from "react";
import { Link } from "react-router-dom";
import { db } from "../db/local";
import { addTodo, setCheckin, setNote, setTodoDone } from "../db/repo";
import { weekdayShort, type ISODate } from "../lib/dates";
import { accent } from "./accent";
import { toggleMini } from "./miniWindow";
import { useTodayData } from "./useTodayData";

export function Today({ today }: { today: ISODate }) {
  const d = useTodayData(today);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [title, setTitle] = useState("");
  const [miniNote, setMiniNote] = useState("");
  const [openNotes, setOpenNotes] = useState<Set<string>>(new Set());
  const flipNote = (id: string) =>
    setOpenNotes((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  const heading = (
    <h1 className="title">
      Today <small>{new Date(`${today}T12:00:00`).toLocaleDateString("en", { weekday: "short", day: "numeric", month: "short" })}</small>
    </h1>
  );
  if (!d) return <div className="screen">{heading}</div>; // data not loaded yet: show nothing rather than an empty state

  const toggle = (id: string) =>
    setCollapsed((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  return (
    <div className="screen">
      {heading}
      <span className="pill">{d.doneCount} / {d.activeCount} done</span>{" "}
      <span className="pill hot">overall {d.overall}%</span>{" "}
      <button
        className="btn inline alt desktop-only"
        onClick={async () => setMiniNote((await toggleMini()) === "blocked" ? "Allow pop-ups for this site to open the mini view." : "")}
      >
        Mini view
      </button>
      {miniNote && <p className="hint">{miniNote}</p>}

      <div className="today-cols">
        <section>
          {d.groups.length === 0 && <p className="hint">No goals running today. Add one under Goals.</p>}
          {d.groups.map(({ category, index, rows }) => (
            <div key={category.id} style={accent(index)}>
              <button className="cat" onClick={() => toggle(category.id)}>
                <span>{collapsed.has(category.id) ? "▶" : "▼"} {category.name}</span>
                <span>{rows.filter((r) => r.done).length}/{rows.length}</span>
              </button>
              {!collapsed.has(category.id) &&
                rows.map((r) => (
                  <div className="goal" key={r.goal.id}>
                    <div className="goal-top">
                      <button
                        className={`box${r.done ? " on" : ""}`}
                        aria-label={`Tick ${r.goal.name}`}
                        aria-pressed={r.done}
                        onClick={() => setCheckin(db, r.goal.id, today, !r.done)}
                      />
                      <Link className="name" to={`/goals/${r.goal.id}`}>{r.goal.name}</Link>
                      <button className="btn inline alt note-btn" aria-label={`Note ${r.goal.name}`} aria-expanded={openNotes.has(r.goal.id)} onClick={() => flipNote(r.goal.id)}>📝</button>
                      <span className="pill">🔥 {r.streak}</span>
                    </div>
                    <div className="meta">
                      Day {r.day} of {r.goal.target_days} · {r.pct}%{r.goal.reminder_time && ` · 🔔 ${r.goal.reminder_time}`}
                    </div>
                    <div className="bar"><i style={{ width: `${r.pct}%` }} /></div>
                    {openNotes.has(r.goal.id) ? (
                      <textarea
                        className="input note-area" aria-label={`Note for ${r.goal.name}`} placeholder="Write something important for today…"
                        defaultValue={r.note} key={r.note}
                        onBlur={(e) => e.target.value !== r.note && setNote(db, r.goal.id, today, e.target.value)}
                      />
                    ) : (
                      r.note && <div className="note" onClick={() => flipNote(r.goal.id)}>{r.note}</div>
                    )}
                  </div>
                ))}
            </div>
          ))}
        </section>

        <section>
          <div className="cat" style={accent(3)}>
            <span>To-do today</span>
            <span>{d.todosDone}/{d.todos.length}</span>
          </div>
          {d.todos.map(({ todo, fromDate }) => (
            <div className="goal todo" key={todo.id}>
              <button
                className={`box${todo.done ? " on" : ""}`}
                aria-label={`Done ${todo.title}`}
                aria-pressed={todo.done}
                onClick={() => setTodoDone(db, todo.id, !todo.done, today)}
              />
              <span className="name">{todo.title}{fromDate && <span className="tag">from {weekdayShort(fromDate)}</span>}</span>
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
