import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { HabitDb } from "../../src/db/local";
import {
  addCategory, addGoal, addTodo, archiveGoal, deleteCategoryAndGoals, extendGoal, moveItem, renameCategory, restartGoal, setCheckin, setDayNote, setNote, setTodoDone, softDelete, updateGoal,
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
  it("rejects a non-integer extend target", async () => {
    const g = await newGoal();
    await expect(extendGoal(db, g.id, 60.5)).rejects.toThrow();
    expect((await db.goals.get(g.id))!.target_days).toBe(60);
  });
  it("rejects a goal whose length is not a whole number of days", async () => {
    const c = await addCategory(db, "X");
    const bad = (n: number) => addGoal(db, { category_id: c.id, name: "n", start_date: "2026-11-28", target_days: n });
    await expect(bad(30.5)).rejects.toThrow();
    await expect(bad(0)).rejects.toThrow();
  });
  it("completing a carried-over to-do moves it to today so it stays visible", async () => {
    const t = await addTodo(db, "Call bank", "2026-11-27");
    await setTodoDone(db, t.id, true, "2026-11-28");
    expect((await db.todos.get(t.id))!.date).toBe("2026-11-28");
    const keep = await addTodo(db, "Done today", "2026-11-28");
    await setTodoDone(db, keep.id, true, "2026-11-28");
    expect((await db.todos.get(keep.id))!.date).toBe("2026-11-28");
  });
  it("reorders categories up and down, ignoring moves past the ends", async () => {
    const [a, b, c] = [await addCategory(db, "A"), await addCategory(db, "B"), await addCategory(db, "C")];
    const order = async () => (await db.categories.toArray()).sort((x, y) => x.sort - y.sort).map((x) => x.name);
    await moveItem(db, "categories", c.id, "up");
    expect(await order()).toEqual(["A", "C", "B"]);
    await moveItem(db, "categories", a.id, "up");
    await moveItem(db, "categories", b.id, "down");
    expect(await order()).toEqual(["A", "C", "B"]);
    await moveItem(db, "categories", a.id, "down");
    expect(await order()).toEqual(["C", "A", "B"]);
  });
  it("reorders goals only within their own category", async () => {
    const c1 = await addCategory(db, "One");
    const c2 = await addCategory(db, "Two");
    const mk = (cat: string, name: string) => addGoal(db, { category_id: cat, name, start_date: "2026-11-28", target_days: 5 });
    const g1 = await mk(c1.id, "g1");
    const g2 = await mk(c1.id, "g2");
    await mk(c2.id, "g3");
    await moveItem(db, "goals", g2.id, "up");
    const names = (await db.goals.where("category_id").equals(c1.id).toArray()).sort((x, y) => x.sort - y.sort).map((g) => g.name);
    expect(names).toEqual(["g2", "g1"]);
    expect((await db.goals.get(g1.id))!.updated_at >= g1.updated_at).toBe(true);
  });
  it("keeps a note when the goal is ticked or unticked, and the tick when the note changes", async () => {
    const g = await newGoal();
    await setNote(db, g.id, "2026-11-26", "Review heaps");
    expect((await db.checkins.get([g.id, "2026-11-26"]))).toMatchObject({ done: false, note: "Review heaps" });
    await setCheckin(db, g.id, "2026-11-26", true);
    expect((await db.checkins.get([g.id, "2026-11-26"]))).toMatchObject({ done: true, note: "Review heaps" });
    await setNote(db, g.id, "2026-11-26", "Review heaps + tries");
    expect((await db.checkins.get([g.id, "2026-11-26"]))).toMatchObject({ done: true, note: "Review heaps + tries" });
    await setCheckin(db, g.id, "2026-11-26", false);
    expect((await db.checkins.get([g.id, "2026-11-26"]))!.note).toBe("Review heaps + tries");
  });
  it("writes a note for a whole day, replacing the previous text for that date only", async () => {
    await setDayNote(db, "2026-11-28", "Call mom");
    await setDayNote(db, "2026-11-29", "Pack bag");
    await setDayNote(db, "2026-11-28", "Call mom + bank");
    expect(await db.daynotes.count()).toBe(2);
    expect((await db.daynotes.get("2026-11-28"))!.note).toBe("Call mom + bank");
    expect((await db.daynotes.get("2026-11-29"))!.note).toBe("Pack bag");
  });
  it("deletes a category together with its goals, leaving other categories alone", async () => {
    const a = await addCategory(db, "Health");
    const b = await addCategory(db, "Studies");
    const mk = (cat: string, name: string) => addGoal(db, { category_id: cat, name, start_date: "2026-11-28", target_days: 5 });
    const g1 = await mk(a.id, "Gym");
    const g2 = await mk(a.id, "Water");
    const g3 = await mk(b.id, "DSA");
    await deleteCategoryAndGoals(db, a.id);
    expect((await db.categories.get(a.id))!.deleted_at).not.toBeNull();
    expect((await db.goals.get(g1.id))!.deleted_at).not.toBeNull();
    expect((await db.goals.get(g2.id))!.deleted_at).not.toBeNull();
    expect((await db.goals.get(g3.id))!.deleted_at).toBeNull();
    expect((await db.categories.get(b.id))!.deleted_at).toBeNull();
  });
});
