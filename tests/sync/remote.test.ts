import { describe, expect, it } from "vitest";
import { createSupabaseRemote } from "../../src/sync/remote";

// Minimal stand-in for the supabase-js query builder: records order() calls and serves pages.
function fakeClient(rowsByTable: Record<string, any[]>) {
  const orders: Record<string, string[]> = {};
  const client = {
    from(table: string) {
      orders[table] = [];
      const q: any = {
        select: () => q,
        order: (col: string) => {
          orders[table].push(col);
          return q;
        },
        range: (a: number, b: number) => Promise.resolve({ data: (rowsByTable[table] ?? []).slice(a, b + 1), error: null }),
      };
      return q;
    },
  };
  return { client: client as any, orders };
}

describe("supabase remote pull", () => {
  it("orders every table deterministically and reads all pages", async () => {
    const checkins = Array.from({ length: 1500 }, (_, i) => ({ user_id: "u", goal_id: "g", date: `d${i}`, done: true, updated_at: "t" }));
    const { client, orders } = fakeClient({ checkins });
    const snap = await createSupabaseRemote(client).pull();
    expect(snap.checkins).toHaveLength(1500);
    expect((snap.checkins[0] as any).user_id).toBeUndefined();
    expect(orders.checkins).toEqual(["goal_id", "date"]);
    expect(orders.goals).toEqual(["id"]);
    expect(orders.categories).toEqual(["id"]);
    expect(orders.todos).toEqual(["id"]);
    expect(orders.daynotes).toEqual(["date"]);
  });

  it("uploads check-ins that predate notes with an empty note, so the not-null column accepts them", async () => {
    const upserts: { table: string; rows: any[] }[] = [];
    const client: any = { from: (table: string) => ({ upsert: async (rows: any[]) => { upserts.push({ table, rows }); return { error: null }; } }) };
    await createSupabaseRemote(client).push({
      categories: [], goals: [], todos: [], daynotes: [],
      checkins: [{ goal_id: "g", date: "2026-11-28", done: true, updated_at: "t" }, { goal_id: "g", date: "2026-11-27", done: true, note: "hi", updated_at: "t" }],
    });
    expect(upserts).toHaveLength(1);
    expect(upserts[0].rows.map((r) => r.note)).toEqual(["", "hi"]);
  });

  it("clear() deletes every row of the five data tables in the cloud, and leaves push_subscriptions alone", async () => {
    const calls: { table: string; col: string; op: string; val: unknown }[] = [];
    const client: any = {
      from: (table: string) => ({ delete: () => ({ not: async (col: string, op: string, val: unknown) => { calls.push({ table, col, op, val }); return { error: null }; } }) }),
    };
    await createSupabaseRemote(client).clear!();
    expect(calls.map((c) => c.table).sort()).toEqual(["categories", "checkins", "daynotes", "goals", "todos"]);
    expect(calls.every((c) => c.op === "is" && c.val === null)).toBe(true); // "key is not null" = every row
    expect(calls.map((c) => c.table)).not.toContain("push_subscriptions");
  });
});
