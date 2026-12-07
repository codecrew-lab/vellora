/* VELLORA Analytics Outbox — durable offline-first delivery.
   Stores only privacy-minimised analytics events in IndexedDB until the server acknowledges them. */
(function () {
  "use strict";
  const DB = "vellora-analytics-outbox", STORE = "events", FALLBACK = "vellora.analytics.outbox.v1", MAX = 3000;
  let dbPromise, flushing = null;
  const uuid = () => (crypto && crypto.randomUUID) ? crypto.randomUUID() :
    "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); });
  function db() {
    if (!("indexedDB" in window)) return Promise.reject(new Error("IndexedDB unavailable"));
    if (!dbPromise) dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => { const d = req.result; if (!d.objectStoreNames.contains(STORE)) { const s = d.createObjectStore(STORE, { keyPath: "id" }); s.createIndex("createdAt", "createdAt"); } };
      req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }
  async function all() {
    try { const d = await db(); return await new Promise((ok, no) => { const r = d.transaction(STORE, "readonly").objectStore(STORE).getAll(); r.onsuccess = () => ok(r.result || []); r.onerror = () => no(r.error); }); }
    catch (_) { try { return JSON.parse(localStorage.getItem(FALLBACK) || "[]"); } catch (_) { return []; } }
  }
  async function put(item) {
    try { const d = await db(); await new Promise((ok, no) => { const tx = d.transaction(STORE, "readwrite"); tx.objectStore(STORE).put(item); tx.oncomplete = ok; tx.onerror = () => no(tx.error); }); }
    catch (_) { const rows = await all(); const i = rows.findIndex(x => x.id === item.id); if (i < 0) rows.push(item); else rows[i] = item; localStorage.setItem(FALLBACK, JSON.stringify(rows)); }
  }
  async function remove(id) {
    try { const d = await db(); await new Promise((ok, no) => { const tx = d.transaction(STORE, "readwrite"); tx.objectStore(STORE).delete(id); tx.oncomplete = ok; tx.onerror = () => no(tx.error); }); }
    catch (_) { const rows = (await all()).filter(x => x.id !== id); try { localStorage.setItem(FALLBACK, JSON.stringify(rows)); } catch (_) {} }
  }
  async function prune() {
    const rows = (await all()).sort((a, b) => a.createdAt - b.createdAt);
    if (rows.length <= MAX) return;
    const excess = rows.length - MAX, victims = rows.filter(x => x.payload && x.payload.event_type === "page_view").slice(0, excess);
    const rest = rows.filter(x => !victims.includes(x)).slice(0, Math.max(0, excess - victims.length));
    for (const x of [...victims, ...rest]) await remove(x.id);
  }
  function allowed() {
    let choice = null;
    try { choice = localStorage.getItem("vellora.analytics.consent"); } catch (_) {}
    const optedOut = navigator.globalPrivacyControl === true || navigator.doNotTrack === "1" || window.doNotTrack === "1";
    return choice === "granted" || (choice !== "denied" && !optedOut);
  }
  async function removeIfUnchanged(item) {
    try {
      const d = await db();
      await new Promise((ok, no) => {
        const tx = d.transaction(STORE, "readwrite"), store = tx.objectStore(STORE), req = store.get(item.id);
        req.onsuccess = () => { const current = req.result; if (current && current.updatedAt === item.updatedAt) store.delete(item.id); };
        tx.oncomplete = ok; tx.onerror = () => no(tx.error);
      });
    } catch (_) {
      const rows = await all(), current = rows.find(x => x.id === item.id);
      if (current && current.updatedAt === item.updatedAt) {
        try { localStorage.setItem(FALLBACK, JSON.stringify(rows.filter(x => x.id !== item.id))); } catch (_) {}
      }
    }
  }
  async function retryIfUnchanged(item, status) {
    const update = current => {
      current.attempts = (current.attempts || 0) + 1;
      if (status != null) current.lastStatus = status;
      current.nextAttemptAt = Date.now() + Math.min(status === 429 || status >= 500 ? 86400000 : 3600000, 2000 * Math.pow(2, Math.min(current.attempts, 15)));
      current.updatedAt = Date.now();
    };
    try {
      const d = await db();
      await new Promise((ok, no) => {
        const tx = d.transaction(STORE, "readwrite"), store = tx.objectStore(STORE), req = store.get(item.id);
        req.onsuccess = () => { const current = req.result; if (current && current.updatedAt === item.updatedAt) { update(current); store.put(current); } };
        tx.oncomplete = ok; tx.onerror = () => no(tx.error);
      });
    } catch (_) {
      const rows = await all(), current = rows.find(x => x.id === item.id);
      if (current && current.updatedAt === item.updatedAt) { update(current); try { localStorage.setItem(FALLBACK, JSON.stringify(rows)); } catch (_) {} }
    }
  }
  async function enqueue(payload, endpoint, key) {
    if (!allowed() || !payload || !endpoint || !key) return null;
    const body = Object.assign({}, payload);
    body.client_event_id = body.client_event_id || uuid();
    body.occurred_at = body.occurred_at || new Date().toISOString();
    const existing = (await all()).find(x => x.id === body.client_event_id);
    await put({ id: body.client_event_id, payload: body, endpoint: String(endpoint), key: String(key), createdAt: existing ? existing.createdAt : Date.now(), updatedAt: Date.now(), attempts: existing ? existing.attempts || 0 : 0, nextAttemptAt: 0 });
    await prune();
    registerBackgroundSync();
    if (navigator.onLine) flush();
    return body.client_event_id;
  }
  function registerBackgroundSync() {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.ready.then(reg => reg.sync && reg.sync.register("vellora-analytics-sync")).catch(() => {});
  }
  async function flush() {
    if (!navigator.onLine) return { sent: 0, pending: (await all()).length };
    if (flushing) return flushing;
    flushing = (async () => {
      let sent = 0;
      const rows = (await all()).sort((a, b) => a.createdAt - b.createdAt);
      for (const item of rows) {
        if (!navigator.onLine || sent >= 40) break;
        if (item.nextAttemptAt > Date.now()) continue;
        try {
          const response = await fetch(item.endpoint, { method: "POST", headers: { "Content-Type": "application/json", apikey: item.key }, body: JSON.stringify(item.payload), credentials: "omit", referrerPolicy: "no-referrer", keepalive: true });
          let body = {}; try { body = await response.json(); } catch (_) {}
          if (response.ok && body.accepted !== false) { await removeIfUnchanged(item); sent++; continue; }
          await retryIfUnchanged(item, response.status);
          if (response.status === 429 || response.status >= 500) break;
        } catch (_) {
          await retryIfUnchanged(item, null); break;
        }
      }
      return { sent, pending: (await all()).length };
    })().finally(() => { flushing = null; });
    return flushing;
  }
  async function clear() {
    try { const d = await db(); await new Promise((ok, no) => { const tx = d.transaction(STORE, "readwrite"); tx.objectStore(STORE).clear(); tx.oncomplete = ok; tx.onerror = () => no(tx.error); }); } catch (_) {}
    try { localStorage.removeItem(FALLBACK); } catch (_) {}
  }
  window.VelloraAnalyticsQueue = { enqueue, flush, clear, pendingCount: async () => (await all()).length };\n  if (!allowed()) clear();
  addEventListener("online", () => { setTimeout(flush, 500); registerBackgroundSync(); });
  addEventListener("pageshow", () => { if (navigator.onLine) flush(); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && navigator.onLine) flush(); });
  setInterval(() => { if (navigator.onLine) flush(); }, 60000);
})();
