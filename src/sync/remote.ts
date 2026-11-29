import type { SupabaseClient } from "@supabase/supabase-js";
import type { Remote, Snapshot } from "./sync";

const PAGE = 1000; // Supabase returns at most 1000 rows per request
const TABLES = ["categories", "goals", "checkins", "todos", "daynotes"] as const;
// Paging needs a stable order, or a row updated between two page requests can be skipped.
const ORDER = { categories: ["id"], goals: ["id"], checkins: ["goal_id", "date"], todos: ["id"], daynotes: ["date"] } as const;
const KEY = { categories: "id", goals: "id", checkins: "goal_id", todos: "id", daynotes: "date" } as const; // a column that is never null
const CONFLICT = { categories: "id", goals: "id", checkins: "goal_id,date", todos: "id", daynotes: "date" } as const;

export function createSupabaseRemote(client: SupabaseClient): Remote {
  async function fetchAll(table: (typeof TABLES)[number]) {
    const rows: any[] = [];
    for (let from = 0; ; from += PAGE) {
      let q = client.from(table).select("*");
      for (const col of ORDER[table]) q = q.order(col);
      const { data, error } = await q.range(from, from + PAGE - 1);
      if (error) throw error;
      rows.push(...data);
      if (data.length < PAGE) break;
    }
    // user_id is filled by the column default and RLS; the app's types don't carry it.
    return rows.map(({ user_id: _u, ...rest }) => rest);
  }
  return {
    async pull() {
      const [categories, goals, checkins, todos, daynotes] = await Promise.all(TABLES.map(fetchAll));
      return { categories, goals, checkins, todos, daynotes } as Snapshot;
    },
    /** Deletes every row of the five data tables (not the push subscriptions, so notifications keep working). */
    async clear() {
      for (const t of TABLES) {
        const { error } = await client.from(t).delete().not(KEY[t], "is", null);
        if (error) throw error;
      }
    },
    async push(s) {
      for (const t of TABLES) {
        if (!s[t].length) continue;
        // Check-ins from before notes existed have no note; send "" so the not-null column accepts them.
        const rows = t === "checkins" ? s.checkins.map((c) => ({ ...c, note: c.note ?? "" })) : (s[t] as any[]);
        const { error } = await client.from(t).upsert(rows, { onConflict: CONFLICT[t] });
        if (error) throw error;
      }
    },
  };
}
