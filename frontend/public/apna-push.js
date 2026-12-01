self.addEventListener("push", (event) => {
  let payload;
  try { payload = event.data?.json(); } catch { return; }
  if (!payload?.title) return;
  const url = payload.url === "/menu" ? "/menu" : "/inbox";
  event.waitUntil(self.registration.showNotification(payload.title, {
    body: payload.body,
    icon: "/apna-brand-192.png",
    badge: "/apna-brand-192.png",
    tag: payload.tag,
    data: { url }
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = event.notification.data?.url === "/menu" ? "/menu" : "/inbox";
  event.waitUntil((async () => {
    const url = new URL(path, self.location.origin).href;
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const existing = windows.find((client) => client.url === url);
    if (existing) return existing.focus();
    return self.clients.openWindow(url);
  })());
});
