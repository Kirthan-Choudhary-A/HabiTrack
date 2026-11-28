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
  });
});
