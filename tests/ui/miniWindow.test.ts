import { afterEach, describe, expect, it, vi } from "vitest";
import { toggleMini } from "../../src/ui/miniWindow";

afterEach(() => {
  delete (window as any).documentPictureInPicture;
  vi.restoreAllMocks();
});

describe("toggleMini", () => {
  it("opens a floating window with the /mini page inside, and closes it on the next call", async () => {
    const doc = document.implementation.createHTMLDocument("pip");
    const dpip: any = { window: null, requestWindow: vi.fn() };
    const win = { document: doc, close: vi.fn(() => { dpip.window = null; }) };
    dpip.requestWindow.mockImplementation(async () => { dpip.window = win; return win; });
    (window as any).documentPictureInPicture = dpip;

    expect(await toggleMini()).toBe("opened");
    expect(dpip.requestWindow).toHaveBeenCalledWith({ width: 340, height: 560 });
    const frame = doc.querySelector("iframe")!;
    expect(frame.getAttribute("src")).toBe(`${location.origin}/mini`);

    expect(await toggleMini()).toBe("closed");
    expect(win.close).toHaveBeenCalledOnce();
  });

  it("falls back to a small popup window when floating windows are unsupported, and closes it again", async () => {
    const popup = { closed: false, close: vi.fn(() => { popup.closed = true; }) };
    const open = vi.spyOn(window, "open").mockReturnValue(popup as any);
    expect(await toggleMini()).toBe("opened");
    expect(open.mock.calls[0][0]).toBe("/mini");
    expect(String(open.mock.calls[0][2])).toContain("width=340");
    expect(await toggleMini()).toBe("closed");
    expect(popup.close).toHaveBeenCalledOnce();
  });

  it("falls back to the popup when the floating window is refused", async () => {
    (window as any).documentPictureInPicture = { window: null, requestWindow: vi.fn().mockRejectedValue(new Error("no gesture")) };
    const popup = { closed: false, close: vi.fn() };
    vi.spyOn(window, "open").mockReturnValue(popup as any);
    expect(await toggleMini()).toBe("opened");
    expect(await toggleMini()).toBe("closed"); // leave module state clean for the next test
  });

  it("reports blocked when the browser stops the popup", async () => {
    vi.spyOn(window, "open").mockReturnValue(null);
    expect(await toggleMini()).toBe("blocked");
  });
});
