import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { HabitDb } from "../../src/db/local";
import type { Category, Checkin, Goal } from "../../src/db/schema";
import { syncNow, type Remote, type Snapshot } from "../../src/sync/sync";

const empty = (): Snapshot => ({ categories: [], goals: [], checkins: [], todos: [], daynotes: [] });
const T1 = "2026-11-28T10:00:00.000Z", T2 = "2026-11-28T11:00:00.000Z";
const cat = (id: string, o: Partial<Category> = {}): Category => ({ id, name: id, sort: 0, updated_at: T1, deleted_at: null, ...o });
const goal = (id: string, o: Partial<Goal> = {}): Goal => ({
  id, category_id: "c", name: id, start_date: "2026-11-01", target_days: 30, reminder_time: null,
  status: "active", run_of: null, sort: 0, updated_at: T1, deleted_at: null, ...o,
});
const checkin = (o: Partial<Checkin> = {}): Checkin => ({ goal_id: "g", date: "2026-11-02", done: true, updated_at: T1, ...o });

function fakeRemote(initial: Partial<Snapshot> = {}) {
  const store: Snapshot = { ...empty(), ...initial };
  const pushes: Snapshot[] = [];
  let failPull = false;
  const upsert = <T>(rows: T[], incoming: T[], key: (r: T) => string) => {
    for (const r of incoming) { const i = rows.findIndex((x) => key(x) === key(r)); if (i >= 0) rows[i] = r; else rows.push(r); }
  };
  const remote: Remote = {
    pull: async () => { if (failPull) throw new Error("offline"); return structuredClone(store); },
    push: async (s) => {
      pushes.push(structuredClone(s));
      upsert(store.categories, s.categories, (r) => r.id);
      upsert(store.goals, s.goals, (r) => r.id);
      upsert(store.checkins, s.checkins, (r) => r.goal_id + r.date);
      upsert(store.todos, s.todos, (r) => r.id);
      upsert(store.daynotes, s.daynotes, (r) => r.date);
    },
  };
  return { remote, store, pushes, setOffline: (v: boolean) => { failPull = v; } };
}

let db: HabitDb;
beforeEach(() => { db = new HabitDb(crypto.randomUUID()); });

describe("syncNow", () => {
  it("pushes rows that exist only locally", async () => {
    await db.categories.put(cat("a"));
    await db.checkins.put(checkin());
    const f = fakeRemote();
    await syncNow(db, f.remote);
    expect(f.store.categories.map((c) => c.id)).toEqual(["a"]);
    expect(f.store.checkins).toHaveLength(1);
  });
  it("pulls rows that exist only remotely", async () => {
    const f = fakeRemote({ goals: [goal("g1")] });
    await syncNow(db, f.remote);
    expect((await db.goals.toArray()).map((g) => g.id)).toEqual(["g1"]);
  });
  it("keeps the later copy of the same row on both sides", async () => {
    await db.goals.put(goal("newLocal", { name: "local", updated_at: T2 }));
    await db.goals.put(goal("newRemote", { name: "old", updated_at: T1 }));
    const f = fakeRemote({ goals: [goal("newLocal", { name: "old" }), goal("newRemote", { name: "remote", updated_at: T2 })] });
    await syncNow(db, f.remote);
    expect(f.store.goals.find((g) => g.id === "newLocal")!.name).toBe("local");
    expect((await db.goals.get("newRemote"))!.name).toBe("remote");
  });
  it("a newer remote soft-delete beats an older local edit", async () => {
    await db.goals.put(goal("g1", { name: "edited", updated_at: T1 }));
    const f = fakeRemote({ goals: [goal("g1", { deleted_at: T2, updated_at: T2 })] });
    await syncNow(db, f.remote);
    expect((await db.goals.get("g1"))!.deleted_at).toBe(T2);
  });
  it("a newer local soft-delete is not resurrected by an older remote copy", async () => {
    await db.goals.put(goal("g1", { deleted_at: T2, updated_at: T2 }));
    const f = fakeRemote({ goals: [goal("g1", { name: "stale", updated_at: T1 })] });
    await syncNow(db, f.remote);
    expect(f.store.goals[0].deleted_at).toBe(T2);
    expect((await db.goals.get("g1"))!.deleted_at).toBe(T2);
  });
  it("a second sync with nothing changed pushes nothing", async () => {
    await db.categories.put(cat("a"));
    const f = fakeRemote();
    await syncNow(db, f.remote);
    await syncNow(db, f.remote);
    const last = f.pushes[f.pushes.length - 1];
    expect(last.categories.length + last.goals.length + last.checkins.length + last.todos.length).toBe(0);
  });
  it("leaves local data untouched when the remote is unreachable", async () => {
    await db.categories.put(cat("a"));
    const f = fakeRemote();
    f.setOffline(true);
    await expect(syncNow(db, f.remote)).rejects.toThrow("offline");
    expect(await db.categories.count()).toBe(1);
  });
  it("syncs day notes by date, and the later edit wins", async () => {
    await db.daynotes.put({ date: "2026-11-28", note: "mine", updated_at: T2 });
    await db.daynotes.put({ date: "2026-11-27", note: "old local", updated_at: T1 });
    const f = fakeRemote({ daynotes: [{ date: "2026-11-28", note: "theirs", updated_at: T1 }, { date: "2026-11-27", note: "newer remote", updated_at: T2 }, { date: "2026-11-26", note: "only remote", updated_at: T1 }] });
    await syncNow(db, f.remote);
    expect(f.store.daynotes.find((n) => n.date === "2026-11-28")!.note).toBe("mine");
    expect((await db.daynotes.get("2026-11-27"))!.note).toBe("newer remote");
    expect((await db.daynotes.get("2026-11-26"))!.note).toBe("only remote");
  });
});
