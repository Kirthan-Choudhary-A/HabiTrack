import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/db/local";
import { resetAllData } from "../../src/db/reset";
import { addCategory, addGoal, addTodo, setCheckin, setDayNote } from "../../src/db/repo";

async function seed() {
  const c = await addCategory(db, "Health");
  const g = await addGoal(db, { category_id: c.id, name: "Gym", start_date: "2026-11-28", target_days: 30 });
  await setCheckin(db, g.id, "2026-11-28", true);
  await addTodo(db, "hack", "2026-11-28");
  await setDayNote(db, "2026-11-28", "note");
}
const counts = async () => [await db.categories.count(), await db.goals.count(), await db.checkins.count(), await db.todos.count(), await db.daynotes.count()];

beforeEach(async () => {
  await Promise.all([db.categories.clear(), db.goals.clear(), db.checkins.clear(), db.todos.clear(), db.daynotes.clear()]);
});

describe("resetAllData", () => {
  it("empties every table on this device and clears the cloud copy first", async () => {
    await seed();
    expect(await counts()).toEqual([1, 1, 1, 1, 1]);
    const order: string[] = [];
    const remote = { clear: vi.fn(async () => { order.push("cloud"); order.push(`local still has ${await db.goals.count()} goal(s)`); }) };
    await resetAllData(db, remote);
    expect(remote.clear).toHaveBeenCalledOnce();
    expect(order).toEqual(["cloud", "local still has 1 goal(s)"]); // cloud first, so nothing can be pushed back
    expect(await counts()).toEqual([0, 0, 0, 0, 0]);
  });

  it("keeps everything on this device if the cloud clear fails", async () => {
    await seed();
    const remote = { clear: async () => { throw new Error("offline"); } };
    await expect(resetAllData(db, remote)).rejects.toThrow("offline");
    expect(await counts()).toEqual([1, 1, 1, 1, 1]);
  });

  it("works with no cloud at all (local-only)", async () => {
    await seed();
    await resetAllData(db, null);
    expect(await counts()).toEqual([0, 0, 0, 0, 0]);
  });
});
