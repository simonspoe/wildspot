/* ==========================================================================
   WildSpot — Offline-Ready Service Worker (App Shell Caching)
   ========================================================================== */

const CACHE_NAME = "wildspot-shell-v122";
const APP_SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./data.js",
  "./geo-ecology.js",
  "./ai-id.js",
  "./supabase-cloud.js",
  "./friends-social.js",
  "./soundscape.js",
  "./records.js",
  "./health-benefits.js",
  "./tutorial.js",
  "./app.js",
  "./manifest.webmanifest?v=cobra2",
  "./icons/icon-192.png?v=cobra2",
  "./icons/icon-512.png?v=cobra2",
  "./icons/icon-512-maskable.png?v=cobra2",
  "./icons/apple-touch-icon.png?v=cobra2"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => {})
  );
  // Wait cleanly until the user taps "Update Now" (or reopens) so we never interrupt mid-form!
});

self.addEventListener("message", (event) => {
  if (!event?.data) return;
  if (event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  } else if (event.data.type === "GET_VERSION" && event.ports?.[0]) {
    event.ports[0].postMessage({ version: CACHE_NAME });
  }
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  // Only cache same-origin app shell files; let external APIs/tiles go directly to network
  if (url.origin !== self.location.origin) return;

  // Network-first (bypassing stale HTTP browser cache) so updates show immediately when online
  event.respondWith(
    fetch(req, { cache: "no-store" })
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match("./index.html")))
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      if (clients.length) {
        return clients[0].focus();
      }
      return self.clients.openWindow("./");
    })
  );
});
