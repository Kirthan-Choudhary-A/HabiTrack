import { supabase } from "../sync/supabase";

export function urlBase64ToUint8Array(b64: string): Uint8Array {
  const padded = (b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export type PushResult = "enabled" | "denied" | "unsupported" | "not-configured";

/** Asks for notification permission, subscribes this device to Web Push and stores the subscription. */
export async function subscribeToPush(): Promise<PushResult> {
  const vapid = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;
  if (!supabase || !vapid) return "not-configured";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  if ((await Notification.requestPermission()) !== "granted") return "denied";

  const reg = await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(vapid) as BufferSource }));
  const json = sub.toJSON();
  const { error } = await supabase.from("push_subscriptions").upsert(
    {
      endpoint: json.endpoint,
      p256dh: json.keys?.p256dh,
      auth: json.keys?.auth,
      device_label: navigator.userAgent.slice(0, 80),
      time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    },
    { onConflict: "endpoint" },
  );
  if (error) throw error;
  return "enabled";
}
