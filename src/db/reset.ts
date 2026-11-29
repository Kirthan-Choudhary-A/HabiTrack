import type { HabitDb } from "./local";
import type { Remote } from "../sync/sync";

/**
 * Wipes everything: the cloud copy first (if there is one), then this device. If the cloud clear fails nothing is
 * touched locally, so a half-reset can never push stale data back up.
 */
export async function resetAllData(db: HabitDb, remote: Pick<Remote, "clear"> | null): Promise<void> {
  await remote?.clear?.();
  await db.transaction("rw", [db.categories, db.goals, db.checkins, db.todos, db.daynotes], async () => {
    await Promise.all([db.categories.clear(), db.goals.clear(), db.checkins.clear(), db.todos.clear(), db.daynotes.clear()]);
  });
}
