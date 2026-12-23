/* ==========================================================================
   Mie Ayam Bojoloro POS - Offline Service Worker (sw.js)
   Cache-First untuk aset statis, Bypass untuk endpoint /api/* LAN Sync
   ========================================================================== */

const CACHE_NAME = "bojoloro-pos-v2.6.0";
const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./kasir.html",
  "./admin.html",
  "./dapur.html",
  "./poster_qr.html",
  "./css/styles.css",
  "./js/storage.js",
  "./js/qrcode.js",
  "./js/xlsx-export.js",
  "./js/kasir.js",
  "./js/admin.js",
  "./js/dapur.js",
  "./manifest.json",
  "./images/icon.svg",
  "./images/logo-bojoloro.png",
  "./images/ceker_pedas.jpg",
  "./images/es_jeruk_peras.jpg",
  "./images/es_teh_jumbo.jpg",
  "./images/mie_ayam_komplit.jpg",
  "./images/mie_yamin_manis.jpg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const reqUrl = new URL(event.request.url);

  // Never intercept LAN sync API or SSE stream
  if (reqUrl.pathname.startsWith("/api/")) return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) {
        fetch(event.request)
          .then((res) => {
            if (res && res.status === 200 && res.type === "basic") {
              caches.open(CACHE_NAME).then((c) => c.put(event.request, res));
            }
          })
          .catch(() => {});
        return cached;
      }

      return fetch(event.request)
        .then((res) => {
          if (res && res.status === 200 && res.type === "basic") {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
          }
          return res;
        })
        .catch(() => {
          if (event.request.headers.get("accept")?.includes("text/html")) {
            return caches.match("./index.html");
          }
        });
    })
  );
});
