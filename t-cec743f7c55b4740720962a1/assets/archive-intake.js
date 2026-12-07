/* archive-intake.js · send a capture straight into the archive. Local only: no server, no network.
   Include on any page served from this same origin, then:   sendToArchive(blob, { source, capturedAt, role, tags, title, series, medium })
   It writes to a small versioned IndexedDB ('archive-intake', store 'queue') and pings a BroadcastChannel ('archive-intake').
   The archive picks it up when it opens and live, sizes it, names it from these fields and deletes it from the queue.
   Video: pass an MP4 or WebM blob; meta.poster (an image Blob, optional: the archive makes one itself if absent) and meta.duration (seconds).
   meta.category groups items in the archive, e.g. 'Blender Captures'. All fields are optional. role: 'layer' | 'combined' | anything you like. Returns a promise: { ok: true, id }. */
(function (G) {
  'use strict';
  var DB = 'archive-intake', VER = 1, ST = 'queue';
  function open() { return new Promise(function (ok, no) { var r = indexedDB.open(DB, VER); r.onupgradeneeded = function () { if (!r.result.objectStoreNames.contains(ST)) r.result.createObjectStore(ST, { autoIncrement: true }); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); }; }); }
  function add(blob, meta) {
    meta = meta || {};
    var m2 = { source: String(meta.source || (G.location ? G.location.hostname + G.location.pathname : 'app')), capturedAt: meta.capturedAt || Date.now(), role: meta.role || '',
      tags: Array.isArray(meta.tags) ? meta.tags.map(String) : (meta.tags ? String(meta.tags).split(',').map(function (x) { return x.trim(); }).filter(Boolean) : []),
      title: meta.title || '', series: meta.series || '', medium: meta.medium || '', name: meta.name || '', category: meta.category || '', duration: +meta.duration || 0 };
    ['look', 'capture', 'dial', 'frames', 'layering', 'onebit', 'layer', 'weight'].forEach(function (k) { if (meta[k] !== undefined) m2[k] = meta[k]; });   /* photo blender: mode and capture grouping recorded with each capture */
    // bytes + type, not a Blob: WebKit (iPhone) can refuse to store a Blob in IndexedDB; an ArrayBuffer always works. Older records with a blob are still read.
    return Promise.all([blob.arrayBuffer(), meta.poster && meta.poster.arrayBuffer ? meta.poster.arrayBuffer() : null]).then(function (r) {
      var rec = { v: 2, sent: Date.now(), ab: r[0], type: blob.type || '', meta: m2 }; if (r[1]) { rec.pab = r[1]; rec.ptype = meta.poster.type || 'image/jpeg'; }
      return rec; }).then(function (rec) { return put(rec); });
  }
  function put(rec) {
    return open().then(function (db) { return new Promise(function (ok, no) { var t = db.transaction(ST, 'readwrite'), q = t.objectStore(ST).add(rec); t.oncomplete = function () { db.close(); ok(q.result); }; t.onerror = t.onabort = function () { no(t.error); }; }); });
  }
  G.__archiveIntakeAdd = add;
  G.__archiveIntakeDB = { name: DB, version: VER, store: ST, open: open };
  if (G.document) {
    G.sendToArchive = function (blob, meta) {
      return add(blob, meta).then(function (id) { try { var bc = new BroadcastChannel('archive-intake'); bc.postMessage({ v: 1, type: 'ping', id: id }); bc.close(); } catch (e) {} return { ok: true, id: id }; });
    };
  }
})(typeof self !== 'undefined' ? self : window);
