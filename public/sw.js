// Service Worker minimal untuk mendukung instalasi PWA Portal GenBI Purwokerto.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", () => {
  // Pass-through default agar data autentikasi & data selalu segar.
});

