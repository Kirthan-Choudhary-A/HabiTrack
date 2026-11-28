import { useState } from "react";
import { db } from "../db/local";
import { addTodo, setCheckin, setTodoDone } from "../db/repo";
import { weekdayShort, type ISODate } from "../lib/dates";
import { accent } from "./accent";
import { useTodayData } from "./useTodayData";

/** The compact view shown in the floating window: today's goals and to-dos, nothing else. */
export function Mini({ today }: { today: ISODate }) {
  const d = useTodayData(today);
  const [title, setTitle] = useState("");
  if (!d) return <div className="mini" />;

  return (
    <div className="mini">
      <header className="mini-head">
        <strong>Today</strong>
        <span className="pill">{d.doneCount} / {d.activeCount}</span>
        <span className="pill hot">{d.overall}%</span>
      </header>

      {d.groups.length === 0 && <p className="hint">No goals running today.</p>}
      {d.groups.map(({ category, index, rows }) => (
        <section key={category.id} style={accent(index)}>
          <div className="mini-cat">{category.name}</div>
          {rows.map((r) => (
            <div className="mini-row" key={r.goal.id}>
              <button
                className={`box${r.done ? " on" : ""}`}
                aria-label={`Tick ${r.goal.name}`}
                aria-pressed={r.done}
                onClick={() => setCheckin(db, r.goal.id, today, !r.done)}
              />
              <span className="name">{r.goal.name}</span>
              <span className="st">{r.day}/{r.goal.target_days} · {r.pct}% · 🔥{r.streak}</span>
            </div>
          ))}
        </section>
      ))}

      <section style={accent(3)}>
        <div className="mini-cat">To-do {d.todosDone}/{d.todos.length}</div>
        {d.todos.map(({ todo, fromDate }) => (
          <div className="mini-row" key={todo.id}>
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
  );
}
