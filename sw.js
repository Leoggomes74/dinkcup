// DinkCup service worker: game alerts and messages only. It caches nothing, so
// pages always load fresh from the site.
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener("push", function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : "" }; }
  var opts = { body: String(d.body || ""), icon: "/icon-192.png", badge: "/icon-192.png", data: { url: d.url || "/" } };
  if (d.tag) { opts.tag = String(d.tag); opts.renotify = true; }
  e.waitUntil(self.registration.showNotification(String(d.title || "DinkCup"), opts));
});

// Tapping an alert opens the tournament (only ever a page of this site).
self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  var url = "/";
  try {
    var u = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin);
    if (u.origin === self.location.origin) url = u.href;
  } catch (x) {}
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.url.indexOf(self.location.origin) === 0 && "focus" in c) {
        return (c.navigate ? c.navigate(url) : Promise.resolve(c)).then(function (w) { return (w || c).focus(); });
      }
    }
    return self.clients.openWindow(url);
  }));
});
