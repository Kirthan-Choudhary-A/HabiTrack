import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const upsert = vi.fn();
let supabaseValue: unknown;
vi.mock("../../src/sync/supabase", () => ({ get supabase() { return supabaseValue; } }));

import { subscribeToPush } from "../../src/push/subscribe";

const VAPID = "AQID"; // any valid url-safe base64
const sub = { toJSON: () => ({ endpoint: "https://push.example/abc", keys: { p256dh: "pk", auth: "ak" } }) };
const subscribe = vi.fn();
const getSubscription = vi.fn();

function setBrowser({ permission = "granted", push = true }: { permission?: string; push?: boolean } = {}) {
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { ready: Promise.resolve({ pushManager: { getSubscription, subscribe } }) } });
  if (push) (window as any).PushManager = class {}; else delete (window as any).PushManager;
  (window as any).Notification = { requestPermission: vi.fn(async () => permission) };
}

beforeEach(() => {
  supabaseValue = { from: vi.fn(() => ({ upsert })) };
  upsert.mockResolvedValue({ error: null });
  getSubscription.mockResolvedValue(null);
  subscribe.mockResolvedValue(sub);
  vi.stubEnv("VITE_VAPID_PUBLIC_KEY", VAPID);
  setBrowser();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("subscribeToPush", () => {
  it("reports not-configured with no Supabase or no notification key", async () => {
    supabaseValue = null;
    expect(await subscribeToPush()).toBe("not-configured");
    supabaseValue = { from: vi.fn(() => ({ upsert })) };
    vi.stubEnv("VITE_VAPID_PUBLIC_KEY", "");
    expect(await subscribeToPush()).toBe("not-configured");
  });

  it("reports unsupported when the browser has no push support", async () => {
    setBrowser({ push: false });
    expect(await subscribeToPush()).toBe("unsupported");
  });

  it("reports denied when you press Block, and registers nothing", async () => {
    setBrowser({ permission: "denied" });
    expect(await subscribeToPush()).toBe("denied");
    expect(subscribe).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });

  it("subscribes this device and stores it with its time zone, replacing the same device's old record", async () => {
    expect(await subscribeToPush()).toBe("enabled");
    expect(subscribe).toHaveBeenCalledWith(expect.objectContaining({ userVisibleOnly: true }));
    const [row, opts] = upsert.mock.calls[0];
    expect(row).toMatchObject({ endpoint: "https://push.example/abc", p256dh: "pk", auth: "ak", time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    expect(opts).toEqual({ onConflict: "endpoint" });
  });

  it("reuses an existing browser subscription instead of making a second one", async () => {
    getSubscription.mockResolvedValue(sub);
    await subscribeToPush();
    expect(subscribe).not.toHaveBeenCalled();
    expect(upsert).toHaveBeenCalledOnce();
  });

  it("throws when the cloud refuses the record, so Settings can show the error", async () => {
    upsert.mockResolvedValue({ error: new Error("permission denied") });
    await expect(subscribeToPush()).rejects.toThrow("permission denied");
  });
});
