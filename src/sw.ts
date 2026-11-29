// Service worker (excluded from tsc: it needs the webworker lib, which clashes with DOM).
import { clientsClaim } from "workbox-core";
import { createHandlerBoundToURL, precacheAndRoute } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";

declare const self: any;

self.skipWaiting();
clientsClaim();
precacheAndRoute(self.__WB_MANIFEST);
// Any in-app URL (/goals/123, /progress) opens the cached shell, so deep links work offline.
registerRoute(new NavigationRoute(createHandlerBoundToURL("/index.html")));

self.addEventListener("push", (e: any) => {
  const d = e.data?.json() ?? {};
  e.waitUntil(
    self.registration.showNotification(d.title ?? "HabiTrack", {
      body: d.body, icon: "/icon-192.png", data: { url: d.url ?? "/" },
    }),
  );
});

self.addEventListener("notificationclick", (e: any) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: "window" }).then((wins: any[]) =>
      wins[0] ? wins[0].focus() : self.clients.openWindow(e.notification.data.url),
    ),
  );
});
