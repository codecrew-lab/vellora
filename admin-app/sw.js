/* Retired: the VELLORA Admin app now lives at /vellora/admin.html with its own
   worker (/vellora/admin-sw.js). This version clears the old cached copy,
   removes itself and sends open windows to the current Admin Hub. */
"use strict";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter(k => k.startsWith("vellora-admin-shell-")).map(k => caches.delete(k)));
  await self.registration.unregister();
  const wins = await self.clients.matchAll({ type: "window" });
  wins.forEach(w => w.navigate("/vellora/admin.html").catch(() => {}));
})()));
