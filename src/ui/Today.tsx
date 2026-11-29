import { useState } from "react";
import { Link } from "react-router-dom";
import { db } from "../db/local";
import { addTodo, setCheckin, setDayNote, setNote, setTodoDone } from "../db/repo";
import { addDays, weekdayShort, type ISODate } from "../lib/dates";
import { accent } from "./accent";
import { toggleMini } from "./miniWindow";
import { useTodayData } from "./useTodayData";

export function Today({ today }: { today: ISODate }) {
  const [view, setView] = useState<ISODate | null>(null); // null = follow the real today (rolls over at midnight)
  const date = view ?? today; // the day being looked at or planned
  const future = date > today;
  const past = date < today; // a finished day: view only
  const d = useTodayData(date, today);
  const goTo = (day: ISODate) => setView(day === today ? null : day);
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

  const label = date === today ? "Today" : date === addDays(today, 1) ? "Tomorrow" : date === addDays(today, -1) ? "Yesterday" : weekdayShort(date);
  const heading = (
    <h1 className="title">
      {label} <small>{new Date(`${date}T12:00:00`).toLocaleDateString("en", { weekday: "short", day: "numeric", month: "short" })}</small>
    </h1>
  );
  const dateBar = (
    <div className="datebar">
      <button className="btn inline alt" aria-label="Previous day" onClick={() => goTo(addDays(date, -1))}>◀</button>
      <input className="input" type="date" aria-label="Date" value={date} onChange={(e) => e.target.value && goTo(e.target.value)} />
      <button className="btn inline alt" aria-label="Next day" onClick={() => goTo(addDays(date, 1))}>▶</button>
      {date !== today && <button className="btn inline" aria-label="Back to today" onClick={() => setView(null)}>Today</button>}
    </div>
  );
  if (!d) return <div className="screen">{heading}{dateBar}</div>; // data not loaded yet: show nothing rather than an empty state

  const toggle = (id: string) =>
    setCollapsed((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  return (
    <div className="screen">
      {heading}
      {dateBar}
      <span className="pill">{future ? `${d.activeCount} goals planned` : `${d.doneCount} / ${d.activeCount} done`}</span>{" "}
      <span className="pill hot">overall {d.overall}%</span>{" "}
      {past && <span className="pill">view only</span>}{" "}
      <button
        className="btn inline alt desktop-only"
        onClick={async () => setMiniNote((await toggleMini()) === "blocked" ? "Allow pop-ups for this site to open the mini view." : "")}
      >
        Mini view
      </button>
      {miniNote && <p className="hint">{miniNote}</p>}
      {future && <p className="hint">Planning ahead: add to-dos and notes now. Ticking opens on the day.</p>}

      <div className={`today-cols${d.groups.length === 0 ? " single" : ""}`}>
        {d.groups.length > 0 && (
          <section>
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
                          disabled={future || past}
                          onClick={() => setCheckin(db, r.goal.id, date, !r.done)}
                        />
                        <Link className="name" to={`/goals/${r.goal.id}`}>{r.goal.name}</Link>
                        {!past && (
                          <button className="btn inline alt note-btn" aria-label={`Note ${r.goal.name}`} aria-expanded={openNotes.has(r.goal.id)} onClick={() => flipNote(r.goal.id)}>📝 Note</button>
                        )}
                        <span className="pill">🔥 {r.streak}</span>
                      </div>
                      <div className="meta">
                        Day {r.day} of {r.goal.target_days} · {r.pct}%
                      </div>
                      <div className="bar"><i style={{ width: `${r.pct}%` }} /></div>
                      {!past && openNotes.has(r.goal.id) ? (
                        <textarea
                          className="input note-area" aria-label={`Note for ${r.goal.name}`} placeholder="Write something important for today…"
                          defaultValue={r.note} key={r.note}
                          onBlur={(e) => e.target.value !== r.note && setNote(db, r.goal.id, date, e.target.value)}
                        />
                      ) : (
                        r.note && <div className="note" onClick={past ? undefined : () => flipNote(r.goal.id)}>{r.note}</div>
                      )}
                    </div>
                  ))}
              </div>
            ))}
          </section>
        )}

        <section>
          <div className="cat" style={accent(3)}>
            <span>To-do {date === today ? "today" : label.toLowerCase()}</span>
            <span>{d.todosDone}/{d.todos.length}</span>
          </div>
          {d.todos.map(({ todo, fromDate }) => (
            <div className="goal todo" key={todo.id}>
              <button
                className={`box${todo.done ? " on" : ""}`}
                aria-label={`Done ${todo.title}`}
                aria-pressed={todo.done}
                disabled={future || past}
                onClick={() => setTodoDone(db, todo.id, !todo.done, date)}
              />
              <span className="name">{todo.title}{fromDate && <span className="tag">from {weekdayShort(fromDate)}</span>}</span>
            </div>
          ))}
          {!past && (
          <form
            className="form-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (!title.trim()) return;
              addTodo(db, title.trim(), date);
              setTitle("");
            }}
          >
            <input className="input" placeholder="Add a to-do" value={title} onChange={(e) => setTitle(e.target.value)} />
          </form>
          )}
        </section>
      </div>

      {(!past || d.dayNote) && (
        <section className="daynote" style={accent(1)}>
          <div className="cat" style={{ cursor: "default" }}><span>Notes · {label}</span></div>
          <textarea
            className="input note-area" aria-label="Note for the day" placeholder="Anything important for this day…"
            defaultValue={d.dayNote} key={`${date}|${d.dayNote}`} readOnly={past}
            onBlur={(e) => !past && e.target.value !== d.dayNote && setDayNote(db, date, e.target.value)}
          />
        </section>
      )}
    </div>
  );
}
