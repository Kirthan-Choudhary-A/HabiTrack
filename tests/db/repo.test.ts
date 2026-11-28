import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { HabitDb } from "../../src/db/local";
import {
  addCategory, addGoal, addTodo, archiveGoal, extendGoal, renameCategory, restartGoal, setCheckin, setTodoDone, softDelete, updateGoal,
} from "../../src/db/repo";

let db: HabitDb;
beforeEach(() => { db = new HabitDb(crypto.randomUUID()); });

const newGoal = async () => {
  const c = await addCategory(db, "Health");
  return addGoal(db, { category_id: c.id, name: "Gym", start_date: "2026-11-26", target_days: 60 });
};

describe("repo", () => {
  it("stamps id and updated_at on new rows", async () => {
    const g = await newGoal();
    expect(g.id).toBeTruthy();
    expect(g.updated_at).toMatch(/^\d{4}-\d\d-\d\dT/);
    expect(g.status).toBe("active");
    expect(g.reminder_time).toBeNull();
  });
  it("orders categories by creation", async () => {
    const a = await addCategory(db, "A");
    const b = await addCategory(db, "B");
    expect(b.sort).toBeGreaterThan(a.sort);
  });
  it("upserts a check-in instead of duplicating it", async () => {
    const g = await newGoal();
    await setCheckin(db, g.id, "2026-11-26", true);
    await setCheckin(db, g.id, "2026-11-26", false);
    expect(await db.checkins.count()).toBe(1);
    expect((await db.checkins.toArray())[0].done).toBe(false);
  });
  it("soft-deletes: row stays with deleted_at set and updated_at bumped", async () => {
    const g = await newGoal();
    await softDelete(db, "goals", g.id);
    const after = (await db.goals.get(g.id))!;
    expect(after.deleted_at).not.toBeNull();
    expect(after.updated_at >= g.updated_at).toBe(true);
  });
  it("rejects extending to a value not above the current target", async () => {
    const g = await newGoal();
    await expect(extendGoal(db, g.id, 60)).rejects.toThrow();
    await expect(extendGoal(db, g.id, 10)).rejects.toThrow();
  });
  it("extends to a larger target", async () => {
    const g = await newGoal();
    await extendGoal(db, g.id, 90);
    expect((await db.goals.get(g.id))!.target_days).toBe(90);
  });
  it("archives a goal", async () => {
    const g = await newGoal();
    await archiveGoal(db, g.id);
    expect((await db.goals.get(g.id))!.status).toBe("archived");
  });
  it("restarts into a new goal and keeps the old one", async () => {
    const g = await newGoal();
    const r = await restartGoal(db, g.id, "2026-12-01");
    expect(r.id).not.toBe(g.id);
    expect(r.run_of).toBe(g.id);
    expect(r.start_date).toBe("2026-12-01");
    expect(r.name).toBe("Gym");
    expect(r.target_days).toBe(60);
    expect(await db.goals.count()).toBe(2);
  });
  it("adds and completes a to-do", async () => {
    const t = await addTodo(db, "Email sir", "2026-11-28");
    await setTodoDone(db, t.id, true);
    expect((await db.todos.get(t.id))!.done).toBe(true);
  });
  it("updates a goal's name and reminder and bumps updated_at", async () => {
    const g = await newGoal();
    await new Promise((r) => setTimeout(r, 5));
    await updateGoal(db, g.id, { name: "Gym 2", reminder_time: "21:00" });
    const after = (await db.goals.get(g.id))!;
    expect(after).toMatchObject({ name: "Gym 2", reminder_time: "21:00" });
    expect(after.updated_at > g.updated_at).toBe(true);
  });
  it("renames a category", async () => {
    const c = await addCategory(db, "Helth");
    await renameCategory(db, c.id, "Health");
    expect((await db.categories.get(c.id))!.name).toBe("Health");
  });
  it("gives concurrently added categories and goals distinct, increasing sort values", async () => {
    const [a, b, c] = await Promise.all([addCategory(db, "A"), addCategory(db, "B"), addCategory(db, "C")]);
    expect(new Set([a.sort, b.sort, c.sort]).size).toBe(3);
    const gs = await Promise.all(
      ["x", "y", "z"].map((n) => addGoal(db, { category_id: a.id, name: n, start_date: "2026-11-28", target_days: 5 })),
    );
    expect(new Set(gs.map((g) => g.sort)).size).toBe(3);
  });
});
