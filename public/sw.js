// Só cuida dos avisos. Não guarda telas nem dados no aparelho.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data?.json() || {}; } catch {}
  event.waitUntil(self.registration.showNotification(data.title || "NexaWi", {
    body: data.body || "",
    tag: data.tag,
    renotify: Boolean(data.tag),
    icon: "/app/icon-192.png",
    badge: "/app/badge-96.png",
    data: { url: data.url || "/dashboard-admin/leads" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin);
  if (url.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const open = windows.find((client) => new URL(client.url).pathname.startsWith("/dashboard-admin"));
    if (open) {
      await open.focus();
      try { await open.navigate(url.href); return; } catch {}
    }
    await self.clients.openWindow(url.href);
  })());
});
