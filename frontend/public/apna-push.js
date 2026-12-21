const destination = value => /^\/track\/[a-f0-9]{24}$/i.test(value) || value === "/menu" ? value : "/inbox";
self.addEventListener("push", (event) => {
  let payload;
  try { payload = event.data?.json(); } catch { return; }
  if (!payload?.title) return;
  const url = destination(payload.url);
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
  const path = destination(event.notification.data?.url);
  event.waitUntil((async () => {
    const url = new URL(path, self.location.origin).href;
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const existing = windows.find((client) => client.url === url);
    if (existing) return existing.focus();
    return self.clients.openWindow(url);
  })());
});
