import type { SupabaseClient } from "@supabase/supabase-js";
import type { Remote, Snapshot } from "./sync";

const PAGE = 1000; // Supabase returns at most 1000 rows per request
const TABLES = ["categories", "goals", "checkins", "todos"] as const;
// Paging needs a stable order, or a row updated between two page requests can be skipped.
const ORDER = { categories: ["id"], goals: ["id"], checkins: ["goal_id", "date"], todos: ["id"] } as const;
const CONFLICT = { categories: "id", goals: "id", checkins: "goal_id,date", todos: "id" } as const;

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
      const [categories, goals, checkins, todos] = await Promise.all(TABLES.map(fetchAll));
      return { categories, goals, checkins, todos } as Snapshot;
    },
    async push(s) {
      for (const t of TABLES) {
        if (!s[t].length) continue;
        const { error } = await client.from(t).upsert(s[t] as any[], { onConflict: CONFLICT[t] });
        if (error) throw error;
      }
    },
  };
}
