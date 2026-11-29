import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db/local";
import type { Category, Goal, Todo } from "../db/schema";
import type { ISODate } from "../lib/dates";
import { activeOn, dayNumber, goalPercent, groupPercent, streak } from "../lib/progress";
import { todosForToday } from "../lib/rollover";

export interface GoalRow { goal: Goal; done: boolean; note: string; pct: number; streak: number; day: number }
export interface TodayData {
  activeCount: number;
  doneCount: number;
  overall: number;
  groups: { category: Category; index: number; rows: GoalRow[] }[];
  todos: { todo: Todo; fromDate: ISODate | null }[];
  todosDone: number;
  dayNote: string;
}

/** Everything the Today and Mini screens show. null until the local database has answered (so nothing flashes empty). */
export function useTodayData(today: ISODate, realToday?: ISODate): TodayData | null {
  const categories = useLiveQuery(() => db.categories.toArray(), []);
  const goals = useLiveQuery(() => db.goals.toArray(), []);
  const checkins = useLiveQuery(() => db.checkins.toArray(), []);
  const todos = useLiveQuery(() => db.todos.toArray(), []);
  const daynotes = useLiveQuery(() => db.daynotes.toArray(), []);
  if (!categories || !goals || !checkins || !todos || !daynotes) return null;

  const active = goals.filter((g) => activeOn(g, today)).sort((a, b) => a.sort - b.sort);
  const rows = new Map<string, GoalRow>(
    active.map((g) => {
      const mine = checkins.filter((c) => c.goal_id === g.id);
      return [g.id, {
        goal: g,
        done: mine.some((c) => c.date === today && c.done),
        note: mine.find((c) => c.date === today)?.note ?? "",
        pct: goalPercent(g, mine),
        streak: streak(g, mine, today),
        day: dayNumber(g, today),
      }];
    }),
  );
  const groups = categories
    .filter((c) => !c.deleted_at)
    .sort((a, b) => a.sort - b.sort)
    .map((category, index) => ({ category, index, rows: active.filter((g) => g.category_id === category.id).map((g) => rows.get(g.id)!) }))
    .filter((g) => g.rows.length);
  // A finished day shows exactly what was on it; carry-over only applies to today and later.
  const list = realToday && today < realToday
    ? todos.filter((t) => !t.deleted_at && t.date === today).map((todo) => ({ todo, fromDate: null }))
    : todosForToday(todos, today);

  return {
    activeCount: active.length,
    doneCount: [...rows.values()].filter((r) => r.done).length,
    overall: groupPercent(goals, checkins),
    groups,
    todos: list,
    todosDone: list.filter((x) => x.todo.done).length,
    dayNote: daynotes.find((n) => n.date === today)?.note ?? "",
  };
}
