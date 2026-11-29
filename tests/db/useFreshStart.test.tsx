import "fake-indexeddb/auto";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/db/local";
import { addCategory, addTodo } from "../../src/db/repo";
import { useFreshStart } from "../../src/db/useFreshStart";

const ID = "test-1";
const KEY = `habitrack:fresh-start:${ID}`;
const counts = async () => [await db.categories.count(), await db.todos.count()];

beforeEach(async () => {
  localStorage.clear();
  await Promise.all([db.categories.clear(), db.goals.clear(), db.checkins.clear(), db.todos.clear(), db.daynotes.clear()]);
  await addCategory(db, "Health");
  await addTodo(db, "hack", "2026-11-29");
});

describe("useFreshStart (one-time clean slate)", () => {
  it("wipes the cloud copy and this device once, remembers it, and only then says ready", async () => {
    const remote = { clear: vi.fn(async () => {}) };
    const { result } = renderHook(() => useFreshStart(remote, ID));
    expect(result.current).toBe(false); // sync must wait: nothing may be pushed before the wipe
    await waitFor(() => expect(result.current).toBe(true));
    expect(remote.clear).toHaveBeenCalledOnce();
    expect(await counts()).toEqual([0, 0]);
    expect(localStorage.getItem(KEY)).toBe("done");
  });

  it("does nothing the second time: your new data is left alone", async () => {
    localStorage.setItem(KEY, "done");
    const remote = { clear: vi.fn(async () => {}) };
    const { result } = renderHook(() => useFreshStart(remote, ID));
    expect(result.current).toBe(true); // immediately ready
    await new Promise((r) => setTimeout(r, 50));
    expect(remote.clear).not.toHaveBeenCalled();
    expect(await counts()).toEqual([1, 1]);
  });

  it("works with no cloud (local-only): wipes this device once", async () => {
    const { result } = renderHook(() => useFreshStart(null, ID));
    await waitFor(() => expect(result.current).toBe(true));
    expect(await counts()).toEqual([0, 0]);
  });

  it("if the cloud cannot be cleared (offline) it keeps everything, stays not-ready so nothing syncs, and tries again next time", async () => {
    const remote = { clear: vi.fn(async () => { throw new Error("offline"); }) };
    const { result } = renderHook(() => useFreshStart(remote, ID));
    await waitFor(() => expect(remote.clear).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 50));
    expect(result.current).toBe(false);
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(await counts()).toEqual([1, 1]);
  });
});
