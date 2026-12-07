/* archive · works with no network; receives photos from the phone's share sheet (where the system supports it) into the same local intake queue. Nothing is sent anywhere. */
importScripts('archive-intake.js');
var V = 'archive-shell-0.2';
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== V; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); })); });
self.addEventListener('fetch', function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method === 'POST' && /\/share-target$/.test(u.pathname)) {
    e.respondWith((async function () {
      var n = 0; try { var fd = await r.formData(), fs = fd.getAll('photos'); for (var i = 0; i < fs.length; i++) { if (fs[i] && fs[i].size) { await self.__archiveIntakeAdd(fs[i], { source: 'share sheet', capturedAt: fs[i].lastModified || Date.now(), role: 'shared' }); n++; } } } catch (x) {}
      try { var bc = new BroadcastChannel('archive-intake'); bc.postMessage({ v: 1, type: 'ping' }); bc.close(); } catch (x) {}
      return Response.redirect(new URL('./?shared=' + n, self.registration.scope).href, 303);
    })());
    return;
  }
  if (r.method !== 'GET' || u.origin !== self.location.origin) return;
  e.respondWith(caches.open(V).then(function (c) { return c.match(r, { ignoreSearch: true }).then(function (hit) {
    var net = fetch(r).then(function (res) { if (res && res.ok) c.put(r, res.clone()); return res; }).catch(function () { return hit; });
    return hit || net;
  }); }));
});
