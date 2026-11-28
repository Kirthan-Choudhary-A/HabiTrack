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
