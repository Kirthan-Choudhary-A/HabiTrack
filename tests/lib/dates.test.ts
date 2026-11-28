import { describe, expect, it } from "vitest";
import { addDays, daysBetween, localDate } from "../../src/lib/dates";

describe("dates", () => {
  it("adds days across month and year ends", () => {
    expect(addDays("2026-11-28", 3)).toBe("2026-12-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("counts days between two dates", () => {
    expect(daysBetween("2026-11-09", "2026-11-28")).toBe(19);
  });
  it("formats the local date, not UTC", () => {
    expect(localDate(new Date(2026, 10, 28, 23, 59))).toBe("2026-11-28");
  });
});
