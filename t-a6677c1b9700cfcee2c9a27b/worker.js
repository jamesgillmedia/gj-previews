importScripts('size.js');
self.onmessage = function (e) { var id = e.data.id; sizeImage(e.data.file).then(function (r) { r.id = id; r.ok = true; self.postMessage(r); }, function (err) { self.postMessage({ id: id, ok: false, err: String(err && err.message || err) }); }); };
