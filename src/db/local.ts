import Dexie, { type Table } from "dexie";
import type { Category, Checkin, DayNote, Goal, Todo } from "./schema";

export class HabitDb extends Dexie {
  categories!: Table<Category, string>;
  goals!: Table<Goal, string>;
  checkins!: Table<Checkin, [string, string]>;
  todos!: Table<Todo, string>;
  daynotes!: Table<DayNote, string>;

  constructor(name = "habit-tracker") {
    super(name);
    this.version(1).stores({
      categories: "id",
      goals: "id, category_id",
      checkins: "[goal_id+date], goal_id",
      todos: "id, date",
    });
    this.version(2).stores({ daynotes: "date" });
  }
}

export const db = new HabitDb();

/** Writes made in one window (e.g. the mini view) are announced so the main window can sync them. */
export const CHANGE_CHANNEL = "habits-writes";
export const CONTEXT_ID = crypto.randomUUID();
if (typeof BroadcastChannel !== "undefined") {
  const channel = new BroadcastChannel(CHANGE_CHANNEL);
  const announce = () => channel.postMessage(CONTEXT_ID);
  for (const t of [db.categories, db.goals, db.checkins, db.todos, db.daynotes]) {
    t.hook("creating", () => { announce(); });
    t.hook("updating", () => { announce(); });
  }
}
