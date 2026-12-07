/* VELLORA offline-first analytics queue.
   Events are committed to IndexedDB before any network attempt. Server acknowledgements
   are required before a queued event is removed. */
(function () {
  'use strict';
  if (window.VELLORA_ANALYTICS_QUEUE) return;
  var DB_NAME = 'vellora-analytics-offline-v1', STORE = 'events', FALLBACK = 'vellora.analytics.offline.v1';
  var dbPromise = null, flushing = null, MAX_EVENTS = 3000;
  function config() { var c = window.VELLORA_CONFIG || {}, i = c.analyticsIngest || {}; return /^https:\/\//.test(String(i.url || '')) && i.key ? i : null; }
  function allowed() {
    var choice = null;
    try { choice = localStorage.getItem('vellora.analytics.consent'); } catch (_) {}
    var optedOut = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1' || window.doNotTrack === '1';
    return choice === 'granted' || (choice !== 'denied' && !optedOut);
  }
  function openDb() {
    if (!('indexedDB' in window)) return Promise.reject(new Error('IndexedDB unavailable'));
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      var request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = function () {
        var db = request.result;
        if (!db.objectStoreNames.contains(STORE)) {
          var store = db.createObjectStore(STORE, { keyPath: 'id' });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { dbPromise = null; reject(request.error || new Error('Could not open analytics queue')); };
      request.onblocked = function () { dbPromise = null; reject(new Error('Analytics queue is blocked by another tab')); };
    });
    return dbPromise;
  }
  function transaction(mode, work) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE, mode), store = tx.objectStore(STORE), result;
        try { result = work(store); } catch (e) { reject(e); return; }
        tx.oncomplete = function () { resolve(result); };
        tx.onerror = tx.onabort = function () { reject(tx.error || new Error('Analytics queue transaction failed')); };
      });
    });
  }
  function fallbackRead() { try { return JSON.parse(localStorage.getItem(FALLBACK) || '[]'); } catch (_) { return []; } }
  function fallbackWrite(rows) { try { localStorage.setItem(FALLBACK, JSON.stringify(rows.slice(-MAX_EVENTS))); return true; } catch (_) { return false; } }
  function all() {
    return transaction('readonly', function (store) {
      var req = store.getAll();
      req.onsuccess = function () {};
      return req;
    }).then(function (req) { return req.result || []; }).catch(function () { return fallbackRead(); });
  }
  function put(record) {
    return transaction('readwrite', function (store) { store.put(record); }).catch(function () {
      var rows = fallbackRead(), at = rows.findIndex(function (x) { return x.id === record.id; });
      if (at >= 0) rows[at] = record; else rows.push(record);
      if (!fallbackWrite(rows)) throw new Error('No persistent storage available for analytics');
    });
  }
  function removeIfUnchanged(id, updatedAt) {
    return transaction('readwrite', function (store) {
      var req = store.get(id);
      req.onsuccess = function () {
        var current = req.result;
        if (current && current.updatedAt === updatedAt) store.delete(id);
      };
    }).catch(function () {
      var rows = fallbackRead().filter(function (x) { return !(x.id === id && x.updatedAt === updatedAt); });
      fallbackWrite(rows);
    });
  }
  function retry(record) {
    return transaction('readwrite', function (store) {
      var req = store.get(record.id);
      req.onsuccess = function () {
        var current = req.result;
        if (!current || current.updatedAt !== record.updatedAt) return;
        current.attempts = (current.attempts || 0) + 1;
        var delay = Math.min(60 * 60 * 1000, 2000 * Math.pow(2, Math.min(current.attempts, 10)));
        current.nextAttemptAt = Date.now() + delay;
        current.updatedAt = Date.now();
        store.put(current);
      };
    }).catch(function () {
      var rows = fallbackRead(), current = rows.find(function (x) { return x.id === record.id; });
      if (!current || current.updatedAt !== record.updatedAt) return;
      current.attempts = (current.attempts || 0) + 1;
      current.nextAttemptAt = Date.now() + Math.min(60 * 60 * 1000, 2000 * Math.pow(2, Math.min(current.attempts, 10)));
      current.updatedAt = Date.now();
      fallbackWrite(rows);
    });
  }
  function enqueue(payload) {
    if (!allowed() || !payload || !payload.client_event_id || !config()) return Promise.resolve(false);
    var id = String(payload.client_event_id), now = Date.now();
    return all().then(function (rows) {
      var existing = rows.find(function (x) { return x.id === id; });
      if (!existing && rows.length >= MAX_EVENTS) throw new Error('Analytics offline queue is full; existing events were preserved.');
      return put({
        id: id, payload: payload, createdAt: existing ? existing.createdAt : now,
        attempts: existing ? existing.attempts || 0 : 0,
        nextAttemptAt: 0, updatedAt: now
      });
    }).then(function () { flush(); return true; }).catch(function (e) {
      console.warn('VELLORA analytics could not persist an event:', e);
      return false;
    });
  }
  function flush(force) {
    if (flushing) return flushing;
    var cfg = config();
    if (!allowed() || !cfg || navigator.onLine === false) return Promise.resolve(false);
    flushing = all().then(function (rows) {
      rows.sort(function (a, b) { return a.createdAt - b.createdAt; });
      return rows.slice(0, 100).reduce(function (chain, record) {
        return chain.then(function () {
          if (!force && (record.nextAttemptAt || 0) > Date.now()) return;
          return fetch(cfg.url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', apikey: cfg.key },
            body: JSON.stringify(record.payload),
            credentials: 'omit', referrerPolicy: 'no-referrer'
          }).then(function (response) {
            return response.json().catch(function () { return {}; }).then(function (body) {
              if (response.ok && body && body.accepted === true) return removeIfUnchanged(record.id, record.updatedAt);
              return retry(record);
            });
          }).catch(function () { return retry(record); });
        });
      }, Promise.resolve());
    }).catch(function (e) { console.warn('VELLORA analytics sync failed:', e); return false; })
      .finally(function () { flushing = null; });
    return flushing;
  }
  function clear() {
    return transaction('readwrite', function (store) { store.clear(); }).catch(function () {
      try { localStorage.removeItem(FALLBACK); } catch (_) {}
    });
  }
  window.VELLORA_ANALYTICS_QUEUE = { enqueue: enqueue, flush: flush, clear: clear };
  if (!allowed()) clear();
  window.addEventListener('online', function () { flush(true); });
  window.addEventListener('pageshow', function () { flush(true); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') flush(); });
  window.setInterval(function () { if (navigator.onLine !== false) flush(); }, 30000);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', flush, { once: true }); else flush();
})();