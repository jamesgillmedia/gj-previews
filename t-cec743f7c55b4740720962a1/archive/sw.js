/* ii archive · the app's own files, kept so it opens with no network. Same-origin only; nothing is sent anywhere.
   Build 0.2: pages, scripts and styles come from the network first (so a fix reaches the phone on the next open), the cache is only the fallback;
   skipWaiting + clients.claim make a new worker take over at once; old caches are deleted. Also receives photos from the share sheet. */
var V = 'ii-archive-0.2-b1';
self.addEventListener('install', function (e) { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== V; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); })); });
function intakeAdd(blob, meta) {   // bytes + type, not a Blob (WebKit can refuse to store a Blob in IndexedDB)
  return blob.arrayBuffer().then(function (ab) { return new Promise(function (ok) { try { var r = indexedDB.open('archive-intake', 1); r.onupgradeneeded = function () { if (!r.result.objectStoreNames.contains('queue')) r.result.createObjectStore('queue', { autoIncrement: true }); };
    r.onsuccess = function () { var db = r.result, t = db.transaction('queue', 'readwrite'); t.objectStore('queue').add({ v: 2, sent: Date.now(), ab: ab, type: blob.type || '', meta: meta }); t.oncomplete = function () { db.close(); ok(1); }; t.onerror = t.onabort = function () { ok(0); }; }; r.onerror = function () { ok(0); }; } catch (e) { ok(0); } }); });
}
self.addEventListener('fetch', function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method === 'POST' && u.origin === self.location.origin && /share-target$/.test(u.pathname)) {
    e.respondWith(r.formData().then(function (fd) { var fs = fd.getAll('photos').filter(function (f) { return f && f.size; }); return Promise.all(fs.map(function (f) { return intakeAdd(f, { source: 'share sheet', role: 'shared', capturedAt: f.lastModified || Date.now(), title: String(f.name || '').replace(/\.[^.]+$/, ''), tags: [], category: '' }); })).then(function (n) { return Response.redirect('./?shared=' + n.length, 303); }); }).catch(function () { return Response.redirect('./', 303); }));
    return;
  }
  if (r.method !== 'GET' || u.origin !== self.location.origin) return;
  e.respondWith(fetch(r).then(function (res) { if (res && res.ok && res.type === 'basic') { var cp = res.clone(); caches.open(V).then(function (c) { c.put(r, cp); }); } return res; }).catch(function () { return caches.match(r).then(function (hit) { return hit || (r.mode === 'navigate' ? caches.match('./') : undefined) || Response.error(); }); }));
});
