/* VELLORA Admin app shell. Scope: /vellora/admin (the Admin Hub only).
   Keeps the Admin Hub's own page and files available so the installed app
   opens instantly. It never touches sign-in, the admin API or any data:
   only same-origin GET requests for the hub's files are handled, always
   network-first, so the newest version wins whenever there is a connection. */
"use strict";
const CACHE = "vellora-admin-app-v4";
const BASE = "/vellora/";
const SHELL = ["admin.html", "admin.css", "admin.js", "admin-studio.css", "admin-studio.js", "cover-themes.css", "vellora-covers.css", "vellora-motion.css", "vellora-2.css", "book-quality.css", "admin-app/manifest.webmanifest", "icons/vellora-mark-64.png", "icons/vellora-mark-128.png", "icons/vellora-192.png", "icons/vellora-64.png"].map(p => BASE + p);
self.addEventListener("install", e => e.waitUntil((async () => { const c = await caches.open(CACHE); await Promise.allSettled(SHELL.map(u => c.add(u))); await self.skipWaiting(); })()));
self.addEventListener("activate", e => e.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter(k => (k.startsWith("vellora-admin-app-") && k !== CACHE) || k.startsWith("vellora-admin-shell-")).map(k => caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener("fetch", e => {
  const q = e.request;
  if (q.method !== "GET") return;
  const u = new URL(q.url);
  if (u.origin !== self.location.origin || !u.pathname.startsWith(BASE)) return;
  const path = u.pathname.slice(BASE.length);
  const isPage = q.mode === "navigate";
  const isShell = isPage || /\.(css|js|png|svg|webmanifest)$/.test(path);
  if (!isShell) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const r = await fetch(q);
      if (r && r.ok) c.put(isPage ? BASE + "admin.html" : q, r.clone());
      return r;
    } catch (_) {
      return (await c.match(isPage ? BASE + "admin.html" : q, { ignoreSearch: true })) || Response.error();
    }
  })());
});
