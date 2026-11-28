import type { Table } from "dexie";
import type { HabitDb } from "./local";
import type { Category, Goal, Todo } from "./schema";
import type { ISODate } from "../lib/dates";

const now = () => new Date().toISOString();
const nextSort = async (t: Table<{ sort: number }, string>) => (await t.toArray()).reduce((m, r) => Math.max(m, r.sort), -1) + 1;

export async function addCategory(db: HabitDb, name: string): Promise<Category> {
  // One transaction per add: concurrent adds queue up instead of reading the same max.
  return db.transaction("rw", db.categories, async () => {
    const c: Category = { id: crypto.randomUUID(), name, sort: await nextSort(db.categories), updated_at: now(), deleted_at: null };
    await db.categories.add(c);
    return c;
  });
}

export async function addGoal(
  db: HabitDb,
  input: { category_id: string; name: string; start_date: ISODate; target_days: number; reminder_time?: string | null },
): Promise<Goal> {
  return db.transaction("rw", db.goals, async () => {
    const g: Goal = {
      id: crypto.randomUUID(), category_id: input.category_id, name: input.name, start_date: input.start_date,
      target_days: input.target_days, reminder_time: input.reminder_time ?? null, status: "active", run_of: null,
      sort: await nextSort(db.goals), updated_at: now(), deleted_at: null,
    };
    await db.goals.add(g);
    return g;
  });
}

export async function setCheckin(db: HabitDb, goal_id: string, date: ISODate, done: boolean): Promise<void> {
  await db.checkins.put({ goal_id, date, done, updated_at: now() });
}

export async function addTodo(db: HabitDb, title: string, date: ISODate): Promise<Todo> {
  const t: Todo = { id: crypto.randomUUID(), title, date, done: false, updated_at: now(), deleted_at: null };
  await db.todos.add(t);
  return t;
}

export async function setTodoDone(db: HabitDb, id: string, done: boolean): Promise<void> {
  await db.todos.update(id, { done, updated_at: now() });
}

export async function softDelete(db: HabitDb, table: "categories" | "goals" | "todos", id: string): Promise<void> {
  const stamp = now();
  await db[table].update(id, { deleted_at: stamp, updated_at: stamp });
}

export async function extendGoal(db: HabitDb, id: string, newTarget: number): Promise<void> {
  const g = await db.goals.get(id);
  if (!g) throw new Error("goal not found");
  if (newTarget <= g.target_days) throw new Error(`target must be above ${g.target_days}`);
  await db.goals.update(id, { target_days: newTarget, updated_at: now() });
}

export async function archiveGoal(db: HabitDb, id: string): Promise<void> {
  await db.goals.update(id, { status: "archived", updated_at: now() });
}

export async function restartGoal(db: HabitDb, id: string, today: ISODate): Promise<Goal> {
  const g = await db.goals.get(id);
  if (!g) throw new Error("goal not found");
  const r = await addGoal(db, {
    category_id: g.category_id, name: g.name, start_date: today, target_days: g.target_days, reminder_time: g.reminder_time,
  });
  await db.goals.update(r.id, { run_of: id });
  return { ...r, run_of: id };
}

export async function updateGoal(
  db: HabitDb,
  id: string,
  patch: Partial<Pick<Goal, "name" | "reminder_time" | "category_id">>,
): Promise<void> {
  await db.goals.update(id, { ...patch, updated_at: now() });
}

export async function renameCategory(db: HabitDb, id: string, name: string): Promise<void> {
  await db.categories.update(id, { name, updated_at: now() });
}
