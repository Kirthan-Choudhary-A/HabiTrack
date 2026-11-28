import { describe, expect, it } from "vitest";
import type { Todo } from "../../src/db/schema";
import { todosForToday } from "../../src/lib/rollover";

const todo = (id: string, date: string, o: Partial<Todo> = {}): Todo => ({
  id, title: id, date, done: false, updated_at: "", deleted_at: null, ...o,
});

describe("todosForToday", () => {
  it("shows today's items and earlier unfinished ones, oldest first", () => {
    const todos = [
      todo("doneFri", "2026-11-27", { done: true }),
      todo("openFri", "2026-11-27"),
      todo("deletedFri", "2026-11-27", { deleted_at: "x" }),
      todo("openSat", "2026-11-28"),
      todo("doneSat", "2026-11-28", { done: true }),
      todo("openSun", "2026-11-29"),
    ];
    const r = todosForToday(todos, "2026-11-28");
    expect(r.map((x) => x.todo.id)).toEqual(["openFri", "openSat", "doneSat"]);
    expect(r.map((x) => x.fromDate)).toEqual(["2026-11-27", null, null]);
  });
});
