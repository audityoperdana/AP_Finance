// Service worker hanya untuk notifikasi pengingat. Tidak menyimpan halaman atau data apa pun.
self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : {};
  event.waitUntil(
    self.registration.showNotification(data.title || "Keuangan Keluarga", {
      body: data.body, tag: data.tag, icon: "/icon-192.png", badge: "/icon-192.png", data: { url: data.url || "/langganan" },
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data.url, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window" }).then((tabs) => {
      const open = tabs.find((t) => "navigate" in t);
      return open ? open.navigate(url).then((t) => (t || open).focus()) : self.clients.openWindow(url);
    }),
  );
});
