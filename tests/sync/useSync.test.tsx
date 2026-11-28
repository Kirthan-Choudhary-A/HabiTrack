import "fake-indexeddb/auto";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CHANGE_CHANNEL, db } from "../../src/db/local";
import { setCheckin } from "../../src/db/repo";
import type { Remote, Snapshot } from "../../src/sync/sync";
import { useSync } from "../../src/sync/useSync";

const empty = (): Snapshot => ({ categories: [], goals: [], checkins: [], todos: [], daynotes: [] });
beforeEach(async () => {
  await Promise.all([db.categories.clear(), db.goals.clear(), db.checkins.clear(), db.todos.clear(), db.daynotes.clear()]);
});

describe("useSync", () => {
  it("uploads an edit made while a sync is in flight", async () => {
    let releaseFirstPush!: () => void;
    const pushes: Snapshot[] = [];
    const remote: Remote = {
      pull: async () => empty(),
      push: (s) => {
        pushes.push(s);
        return pushes.length === 1 ? new Promise<void>((r) => { releaseFirstPush = r; }) : Promise.resolve();
      },
    };
    renderHook(() => useSync(remote));
    await waitFor(() => expect(pushes).toHaveLength(1)); // the first sync is now stuck in push
    await setCheckin(db, "g", "2026-11-28", true); // the user ticks during the sync
    releaseFirstPush();
    await waitFor(() => expect(pushes.length).toBeGreaterThan(1), { timeout: 4000 });
    expect(pushes[pushes.length - 1].checkins).toHaveLength(1);
  });

  it("does not loop when the only writes are the sync's own", async () => {
    const remote: Remote = {
      pull: vi.fn(async () => ({
        ...empty(),
        categories: [{ id: "c", name: "C", sort: 0, updated_at: "2026-11-28T10:00:00.000Z", deleted_at: null }],
      })),
      push: vi.fn(async () => {}),
    };
    renderHook(() => useSync(remote));
    await waitFor(() => expect(remote.push).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 2600)); // longer than the 2 s debounce
    expect(remote.push).toHaveBeenCalledTimes(1);
  });

  it("syncs when another window (the mini view) announces a write", async () => {
    const pushes: Snapshot[] = [];
    const remote: Remote = { pull: async () => empty(), push: async (s) => { pushes.push(s); } };
    renderHook(() => useSync(remote));
    await waitFor(() => expect(pushes).toHaveLength(1));
    const other = new BroadcastChannel(CHANGE_CHANNEL); // what the mini window's database hooks do
    other.postMessage("write");
    await waitFor(() => expect(pushes.length).toBeGreaterThan(1), { timeout: 5000 });
    other.close();
  });
});
