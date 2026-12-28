self.addEventListener("push", event => {
  const data = event.data?.json() || {};
  event.waitUntil(self.registration.showNotification(data.title || "Delivery update", {
    body:data.body, tag:data.tag || "assignment", renotify:true,
    requireInteraction:true, vibrate:[250,100,250,100,250]
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil((async () => {
    const tabs = await clients.matchAll({type:"window",includeUncontrolled:true});
    if (!tabs.length) return clients.openWindow("/");
    tabs[0].postMessage("assignment");
    return tabs[0].focus();
  })());
});
