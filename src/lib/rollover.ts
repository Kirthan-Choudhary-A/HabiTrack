import type { Todo } from "../db/schema";
import type { ISODate } from "./dates";

/** Today's to-dos plus earlier unfinished ones (oldest first, tagged with the date they came from). */
export function todosForToday(todos: Todo[], today: ISODate): { todo: Todo; fromDate: ISODate | null }[] {
  const live = todos.filter((t) => !t.deleted_at);
  const carried = live
    .filter((t) => t.date < today && !t.done)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((todo) => ({ todo, fromDate: todo.date }));
  const current = live.filter((t) => t.date === today).map((todo) => ({ todo, fromDate: null }));
  return [...carried, ...current];
}
