import type { Table } from "dexie";
import type { HabitDb } from "../db/local";
import type { Category, Checkin, DayNote, Goal, Todo } from "../db/schema";

export interface Snapshot { categories: Category[]; goals: Goal[]; checkins: Checkin[]; todos: Todo[]; daynotes: DayNote[] }
export interface Remote { pull(): Promise<Snapshot>; push(s: Snapshot): Promise<void>; clear?(): Promise<void> }

type Row = { updated_at: string };

let writing = false;
/** True while sync is writing pulled rows locally, so the hook can tell them from the user's own edits. */
export const isSyncWriting = () => writing;

/** Last write wins per row. A soft-deleted row is just a row, so a newer delete wins like any edit. */
async function merge<T extends Row>(local: Table<T, any>, remoteRows: T[], key: (r: T) => string) {
  const mine = new Map((await local.toArray()).map((r) => [key(r), r]));
  const theirs = new Map(remoteRows.map((r) => [key(r), r]));
  const toPush: T[] = [];
  const toStore: T[] = [];
  for (const k of new Set([...mine.keys(), ...theirs.keys()])) {
    const l = mine.get(k), r = theirs.get(k);
    if (!r) toPush.push(l!);
    else if (!l || r.updated_at > l.updated_at) toStore.push(r);
    else if (l.updated_at > r.updated_at) toPush.push(l);
  }
  if (toStore.length) {
    writing = true;
    try {
      await local.bulkPut(toStore);
    } finally {
      writing = false;
    }
  }
  return toPush;
}

// ponytail: pulls everything each sync (personal data is tiny); add an updated_at cursor if a pull gets slow.
export async function syncNow(db: HabitDb, remote: Remote): Promise<void> {
  const r = await remote.pull();
  const push: Snapshot = {
    categories: await merge(db.categories, r.categories, (x) => x.id),
    goals: await merge(db.goals, r.goals, (x) => x.id),
    checkins: await merge(db.checkins, r.checkins, (x) => x.goal_id + "|" + x.date),
    todos: await merge(db.todos, r.todos, (x) => x.id),
    daynotes: await merge(db.daynotes, r.daynotes, (x) => x.date),
  };
  await remote.push(push);
}
