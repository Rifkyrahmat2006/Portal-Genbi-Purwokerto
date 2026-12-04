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


self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    // Isi tidak terbaca: tetap tampilkan notifikasi umum
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Portal GenBI", {
      body: data.body || "",
      icon: "/icons/pwa-192.png",
      badge: "/icons/favicon-32.png",
      tag: data.tag,
      data: { url: data.url || "/notifikasi" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // Hanya alamat di dalam portal yang dibuka
  const target = new URL(event.notification.data?.url || "/notifikasi", self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (windows) => {
      const open = windows[0];
      if (open) {
        await open.focus();
        return open.navigate(target.href).catch(() => self.clients.openWindow(target.href));
      }
      return self.clients.openWindow(target.href);
    })
  );
});
