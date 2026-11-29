import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useToday } from "../../src/lib/useToday";

afterEach(() => vi.useRealTimers());

describe("useToday (the app's idea of 'today')", () => {
  it("rolls over to the next date by itself shortly after midnight", () => {
    vi.useFakeTimers({ now: new Date(2026, 10, 28, 23, 59, 30) });
    const { result } = renderHook(() => useToday());
    expect(result.current).toBe("2026-11-28");
    act(() => { vi.advanceTimersByTime(60_000); }); // the once-a-minute check
    expect(result.current).toBe("2026-11-29");
  });

  it("updates immediately when the app comes back to the foreground after the computer slept past midnight", () => {
    vi.useFakeTimers({ now: new Date(2026, 10, 28, 23, 0, 0) });
    const { result } = renderHook(() => useToday());
    expect(result.current).toBe("2026-11-28");
    vi.setSystemTime(new Date(2026, 10, 29, 7, 30, 0)); // slept all night; no timer has fired yet
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(result.current).toBe("2026-11-29");
  });

  it("stops checking when the screen closes", () => {
    vi.useFakeTimers({ now: new Date(2026, 10, 28, 12, 0, 0) });
    const clear = vi.spyOn(window, "clearInterval");
    const { unmount } = renderHook(() => useToday());
    unmount();
    expect(clear).toHaveBeenCalled();
  });
});
