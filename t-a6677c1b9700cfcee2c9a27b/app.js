/* archive · shell 0.1. Everything here runs and stays on this device: photos and names in this browser's own storage (IndexedDB),
   sizes made by a worker, nothing uploaded, no account, no server. The Reduce Motion setting is deliberately not read: it moves the same with it on. */
(function (G) {
  'use strict';
  var $ = function (id) { return document.getElementById(id); }, html = document.documentElement;
  function now() { return performance.now(); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function esc(t) { return String(t == null ? '' : t); }

  /* ---------- storage ---------- */
  var DBP = null;
  function db() { return DBP || (DBP = new Promise(function (ok) { try { var r = indexedDB.open('archive-shell', 1); r.onupgradeneeded = function () { r.result.createObjectStore('items', { keyPath: 'id' }); r.result.createObjectStore('blobs'); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { ok(null); }; } catch (e) { ok(null); } })); }
  function tx(store, mode, fn) { return db().then(function (d) { if (!d) return undefined; return new Promise(function (ok) { try { var t = d.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = function () { ok(q && q.result); }; t.onerror = t.onabort = function () { ok(undefined); }; } catch (e) { ok(undefined); } }); }); }
  var K = {
    items: function () { return tx('items', 'readonly', function (s) { return s.getAll(); }).then(function (a) { return a || []; }); },
    putItem: function (it) { var c = {}; for (var k in it) if (k[0] !== '_') c[k] = it[k]; return tx('items', 'readwrite', function (s) { return s.put(c); }); },
    delItem: function (id) { return db().then(function (d) { if (!d) return; return new Promise(function (ok) { var t = d.transaction(['items', 'blobs'], 'readwrite'); t.objectStore('items').delete(id); ['t', 's', 'o'].forEach(function (x) { t.objectStore('blobs').delete(id + ':' + x); }); t.oncomplete = t.onerror = t.onabort = function () { ok(); }; }); }); },
    putBlobs: function (id, o) { return db().then(function (d) { if (!d) return; return new Promise(function (ok) { var t = d.transaction('blobs', 'readwrite'), s = t.objectStore('blobs'); Object.keys(o).forEach(function (k) { if (o[k]) s.put(o[k], id + ':' + k); }); t.oncomplete = t.onerror = t.onabort = function () { ok(); }; }); }); },
    blob: function (id, k) { return tx('blobs', 'readonly', function (s) { return s.get(id + ':' + k); }); },
    clear: function () { return db().then(function (d) { if (!d) return; return new Promise(function (ok) { var t = d.transaction(['items', 'blobs'], 'readwrite'); t.objectStore('items').clear(); t.objectStore('blobs').clear(); t.oncomplete = t.onerror = t.onabort = function () { ok(); }; }); }); }
  };
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}

  var S = { artist: 'GillJames', red: true, bit: false, glow: .6 };
  try { var s0 = JSON.parse(localStorage.getItem('archive-settings') || 'null'); if (s0) { S.artist = s0.artist || S.artist; S.red = s0.red !== false; S.bit = !!s0.bit; if (typeof s0.glow === 'number') S.glow = clamp(s0.glow, 0, 1); } } catch (e) {}
  function saveS() { try { localStorage.setItem('archive-settings', JSON.stringify(S)); } catch (e) {} html.classList.toggle('red', S.red || S.bit); html.classList.toggle('bit', S.bit); html.style.setProperty('--glow', S.glow); }
  saveS();

  var items = [], byId = {}, cards = {}, thumbs = {}, thumbOrder = [], query = '';

  /* ---------- the naming engine: ArtistTitleSeriesDateMedium_## ---------- */
  function slug(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^A-Za-z0-9]+/).filter(Boolean).map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join(''); }   // keeps the casing you typed after each word's first letter
  function ext(it) { var m = /\.([A-Za-z0-9]+)$/.exec(it.file && it.file.name || ''); if (!m && it.kind === 'video') return /mp4/.test(it.file.type) ? '.mp4' : /quicktime/.test(it.file.type) ? '.mov' : '.webm'; return m ? '.' + m[1].toLowerCase().replace('jpeg', 'jpg') : (/png/.test(it.file && it.file.type) ? '.png' : /heic|heif/.test(it.file && it.file.type) ? '.heic' : '.jpg'); }
  function extras(it) { return [it.sequence ? 'Seq' + slug(it.sequence) : '', it.shot ? 'Shot' + slug(it.shot) : '', it.timecode ? 'TC' + slug(it.timecode) : ''].filter(Boolean); }
  function baseOf(it) { var p = [slug(S.artist), slug(it.title), slug(it.series), (it.date || '').slice(0, 7), slug(it.medium)].filter(Boolean); if (!it.title && !it.series && !it.medium) p.splice(slug(S.artist) ? 1 : 0, 0, 'Untitled'); return p.concat(extras(it)).join('_'); }
  function nextSeq(base, exceptId) { var m = 0; items.forEach(function (x) { if (x.id !== exceptId && x.base === base && x.seq > m) m = x.seq; }); return m + 1; }
  function compose(it) {
    var b = baseOf(it); if (it.base !== b || !it.seq) { it.base = b; it.seq = nextSeq(b, it.id); }
    if (it.nameOv) { it.filename = slug(S.artist) + '_' + slug(it.nameOv) + '_' + pad2(it.seq) + ext(it); it.name = it.nameOv; }
    else { it.filename = b + '_' + pad2(it.seq) + ext(it); it.name = [it.title || 'Untitled', it.series, it.sequence ? 'seq ' + it.sequence : '', it.shot ? 'shot ' + it.shot : '', it.timecode ? it.timecode : '', (it.date || '').slice(0, 7), it.medium, pad2(it.seq)].filter(Boolean).join(' · '); }
    if (it.fileBase && !it.nameOv) it.filename = it.fileBase + ext(it);
    return it;
  }

  /* ---------- reading the date from a photo (EXIF, JPEG), else the file's date ---------- */
  function exifDate(file) {
    return file.slice(0, 262144).arrayBuffer().then(function (ab) {
      var v = new DataView(ab); if (v.getUint16(0) !== 0xFFD8) return null; var p = 2;
      while (p < v.byteLength - 4) { var mk = v.getUint16(p), len = v.getUint16(p + 2); if (mk === 0xFFE1 && v.getUint32(p + 4) === 0x45786966) { return readExif(v, p + 10); } if ((mk & 0xFF00) !== 0xFF00) break; p += 2 + len; }
      return null;
    }).catch(function () { return null; });
  }
  function readExif(v, t) {
    var le = v.getUint16(t) === 0x4949, g16 = function (o) { return v.getUint16(o, le); }, g32 = function (o) { return v.getUint32(o, le); };
    function str(o, n) { var s = ''; for (var i = 0; i < n - 1; i++) s += String.fromCharCode(v.getUint8(o + i)); return s; }
    function ifd(off, want) { var n = g16(t + off), found = {}; for (var i = 0; i < n; i++) { var e = t + off + 2 + i * 12, tag = g16(e); if (want.indexOf(tag) >= 0) { found[tag] = tag === 0x8769 ? g32(e + 8) : (g32(e + 4) > 4 ? str(t + g32(e + 8), g32(e + 4)) : null); } } return found; }
    var a = ifd(g32(t + 4), [0x8769, 0x0132]), d = null;
    if (a[0x8769]) { var b = ifd(a[0x8769], [0x9003, 0x9004]); d = b[0x9003] || b[0x9004]; }
    d = d || a[0x0132]; var m = d && /^(\d{4}):(\d\d):(\d\d)/.exec(d); return m ? m[1] + '-' + m[2] + '-' + m[3] : null;
  }
  function dayOf(ms) { var d = new Date(ms || Date.now()); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }

  /* ---------- the size engine: workers make the grid thumb and the screen image; the original is kept as it came ---------- */
  var workers = [], wq = [], wid = 0, wpend = {}, noWorker = false;
  function mkWorkers() { if (workers.length || noWorker) return; try { var n = clamp((navigator.hardwareConcurrency || 2) - 1, 1, 3); for (var i = 0; i < n; i++) { var w = new Worker('worker.js'); w.busy = false; w.onmessage = function (e) { var r = e.data, f = wpend[r.id]; delete wpend[r.id]; this.busy = false; if (f) f(r); pump(); }; w.onerror = function () { noWorker = true; }; workers.push(w); } } catch (e) { noWorker = true; workers = []; } }
  function pump() { for (var i = 0; i < workers.length && wq.length; i++) if (!workers[i].busy) { var j = wq.shift(), w = workers[i]; w.busy = true; wpend[j.id] = j.f; w.postMessage({ id: j.id, file: j.file }); } }
  function size(file) {
    mkWorkers();
    if (noWorker || !workers.length) return G.sizeImage(file).then(function (r) { r.ok = true; return r; }, function (e) { return { ok: false, err: String(e) }; });
    return new Promise(function (ok) { var id = ++wid; wq.push({ id: id, file: file, f: ok }); pump(); });
  }


  /* ---------- clips: a video blob comes in like a picture — its poster goes through the size engine, the clip itself is kept as it came ---------- */
  function isVideo(f) { return /^video\//.test(f.type || '') || /\.(mp4|webm|mov|m4v)$/i.test(f.name || ''); }
  function grabPoster(file, at) {   // a still from the clip itself, made on this device
    return new Promise(function (ok) {
      var v = document.createElement('video'), u = URL.createObjectURL(file), done = false; v.muted = true; v.playsInline = true; v.preload = 'auto';
      function fin(b, d, w, h) { if (done) return; done = true; URL.revokeObjectURL(u); v.removeAttribute('src'); try { v.load(); } catch (e) {} ok({ blob: b, dur: d, w: w, h: h }); }
      var to = setTimeout(function () { fin(null, 0); }, 8000);
      v.onloadeddata = function () { try { v.currentTime = Math.min(at || .15, (isFinite(v.duration) ? v.duration : 1) / 2); } catch (e) {} };
      v.onseeked = function () { clearTimeout(to); try { var c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); c.toBlob(function (b) { fin(b, isFinite(v.duration) ? v.duration : 0, v.videoWidth, v.videoHeight); }, 'image/jpeg', .9); } catch (e) { fin(null, 0); } };
      v.onerror = function () { clearTimeout(to); fin(null, 0); }; v.src = u;
    });
  }
  function posterFor(m) {
    var it = m.it, p = m.poster ? Promise.resolve({ blob: m.poster, dur: 0 }) : grabPoster(m.file);
    return p.then(function (r) { if (r && !it.duration && r.dur) it.duration = r.dur; if (r && r.blob) return new File([r.blob], 'poster.jpg', { type: 'image/jpeg' }); if (m.poster === undefined) return null; return null; }).then(function (pf) { if (pf) return pf; return m.poster ? null : null; });
  }
  function clock(sec) { sec = Math.round(sec || 0); return Math.floor(sec / 60) + ':' + pad2(sec % 60); }


  /* ---------- 1-bit red: monochrome red, ordered-dithered, made on this device. Off by default, remembered. ---------- */
  var BAY = [0,32,8,40,2,34,10,42,48,16,56,24,50,18,58,26,12,44,4,36,14,46,6,38,60,28,52,20,62,30,54,22,3,35,11,43,1,33,9,41,51,19,59,27,49,17,57,25,15,47,7,39,13,45,5,37,63,31,55,23,61,29,53,21];
  function ditherData(g, x0, y0, w, h) {
    var im = g.getImageData(x0, y0, w, h), p = im.data;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) { var i = (y * w + x) * 4, l = .299 * p[i] + .587 * p[i + 1] + .114 * p[i + 2]; l = clamp((l - 128) * 1.18 + 128, 0, 255); var on = l > (BAY[((y + y0) & 7) * 8 + ((x + x0) & 7)] + .5) * 4; p[i] = on ? 255 : 0; p[i + 1] = on ? 68 : 0; p[i + 2] = on ? 87 : 0; p[i + 3] = 255; }
    g.putImageData(im, x0, y0);
  }
  var dUrls = {};
  function ditherURL(blob, w, square) {
    return decodeBlob(blob).then(function (bm) {
      var bw = bm.width, bh = bm.height, c = document.createElement('canvas'), W = w, Hh = square ? w : Math.max(1, Math.round(w * bh / bw)); c.width = W; c.height = Hh; var g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, W, Hh); g.imageSmoothingQuality = 'high';
      if (square) { var sc = Math.max(W / bw, Hh / bh), dw = bw * sc, dh = bh * sc; g.drawImage(bm, (W - dw) / 2, (Hh - dh) / 2, dw, dh); } else g.drawImage(bm, 0, 0, W, Hh);
      if (bm.close) bm.close(); ditherData(g, 0, 0, W, Hh);
      return new Promise(function (ok) { c.toBlob(function (b) { ok(URL.createObjectURL(b)); }, 'image/png'); });
    });
  }
  function decodeBlob(b) { return createImageBitmap(b); }
  function cardPx(c) { var w = c.querySelector('.im').clientWidth || 104; return clamp(Math.round(w * Math.min(3, G.devicePixelRatio || 1)), 96, 420); }
  function refreshThumbs() { Object.keys(dUrls).forEach(function (k) { URL.revokeObjectURL(dUrls[k]); }); dUrls = {}; Object.keys(cards).forEach(function (id) { var c = cards[id], im = c.querySelector('img'); im.removeAttribute('src'); im.classList.remove('in'); if (c._vis) thumbFor(byId[id], c); }); }

  /* ---------- the field of cards ---------- */
  var field = $('field'), io = null;
  function haystack(it) { return [it.name, it.filename, it.file && it.file.name, it.sequence, it.shot, it.timecode, it.credits, it.category, it.kind === 'video' ? 'clip video' : '', it.title, it.series, it.medium, (it.tags || []).join(' '), it.source, it.role, it.date].join(' ').toLowerCase(); }
  function matches(it) { if (catSel && it.category !== catSel) return false; if (!query) return true; var h = it._h || (it._h = haystack(it)); return query.split(/\s+/).every(function (w) { return h.indexOf(w) >= 0; }); }
  function sortItems() { items.sort(function (a, b) { return b.added - a.added || (a.ord || 0) - (b.ord || 0); }); }
  function card(it) {
    var c = cards[it.id]; if (c) return c;
    c = document.createElement('button'); c.className = 'card' + (it.done ? '' : ' pend'); c.type = 'button'; c.dataset.id = it.id; c.setAttribute('aria-label', it.name || 'photo');
    c.innerHTML = '<span class="im"><img alt="" decoding="async"></span><span class="nm"></span><span class="ht" hidden>♥</span><span class="vb" hidden></span>';
    c.querySelector('.im').style.background = it.avg || '#120709'; paint(c, it); cards[it.id] = c; if (io) io.observe(c); if (vio && it.kind === 'video') vio.observe(c); return c;
  }
  function paint(c, it) { var vb = c.querySelector('.vb'); vb.hidden = it.kind !== 'video'; if (it.kind === 'video') { vb.textContent = '▸ ' + (it.duration ? clock(it.duration) : 'clip'); c.dataset.kind = 'video'; } c.querySelector('.nm').textContent = it.name || ''; c.querySelector('.ht').hidden = !it.heart; c.classList.toggle('pend', !it.done); c.setAttribute('aria-label', it.name || 'photo'); }
  function cats() { var c = {}; items.forEach(function (x) { if (x.category) c[x.category] = 1; }); return Object.keys(c).sort(); }
  var catSel = '';
  function renderCats() { var l = cats(), el = $('cats'); el.hidden = !l.length; if (catSel && l.indexOf(catSel) < 0) catSel = ''; el.textContent = ''; if (!l.length) return; ['all'].concat(l).forEach(function (n) { var b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.dataset.c = n === 'all' ? '' : n; if ((n === 'all' && !catSel) || n === catSel) b.className = 'on'; el.appendChild(b); }); }
  function render() {
    sortItems(); renderCats(); var frag = document.createDocumentFragment(), n = 0;
    items.forEach(function (it) { var c = card(it); if (matches(it)) { frag.appendChild(c); n++; } });
    field.textContent = ''; field.appendChild(frag); html.classList.toggle('empty', !items.length); $('nores').style.display = items.length && !n ? 'block' : 'none';
    var cnt = $('m-sub'); if (cnt) cnt.textContent = items.length ? items.length + (items.length === 1 ? ' photo' : ' photos') + ' · kept on this device' : 'empty · nothing on this device yet';
  }
  function thumbFor(it, c) {
    var img = c.querySelector('img'); if (img.src || !it.done || it.prev === false) { if (it.prev === false && !c.dataset.np) { c.dataset.np = 1; c.querySelector('.im').style.cssText += ';display:flex;align-items:center;justify-content:center;font-size:8px;color:rgba(255,68,87,.5)'; c.querySelector('.im').textContent = 'no preview here'; } return; }
    if (S.bit) { var wd = cardPx(c), key = it.id + '|' + wd; if (dUrls[key]) { img.onload = function () { img.classList.add('in'); }; img.src = dUrls[key]; return; } K.blob(it.id, 't').then(function (b) { if (!b) return; return ditherURL(b, wd, true).then(function (u) { dUrls[key] = u; img.onload = function () { img.classList.add('in'); }; img.src = u; }); }); return; }
    if (thumbs[it.id]) { img.src = thumbs[it.id]; return; }
    K.blob(it.id, 't').then(function (b) { if (!b) return; var u = URL.createObjectURL(b); thumbs[it.id] = u; thumbOrder.push(it.id); img.onload = function () { img.classList.add('in'); }; img.src = u; prune(); });
  }
  function prune() { if (thumbOrder.length < 500) return; var keep = []; thumbOrder.forEach(function (id) { var c = cards[id]; if (c && c._vis) keep.push(id); else { URL.revokeObjectURL(thumbs[id]); delete thumbs[id]; if (c) { var im = c.querySelector('img'); im.removeAttribute('src'); im.classList.remove('in'); } } }); thumbOrder = keep; }
  if ('IntersectionObserver' in G) io = new IntersectionObserver(function (es) { es.forEach(function (e) { var c = e.target; c._vis = e.isIntersecting; if (e.isIntersecting) { var it = byId[c.dataset.id]; if (it) thumbFor(it, c); } }); }, { rootMargin: '600px 0px' });


  /* clips play in the grid: a quiet muted loop on the cards in view (at most three at once), nothing else moves */
  var playing = [], vio = null;
  function gridPlay(c, on) {
    var it = byId[c.dataset.id]; if (!it || it.kind !== 'video' || !it.done) return; var im = c.querySelector('.im'), v = c._v;
    if (on) { if (v || playing.length >= 3) return; K.blob(it.id, 'o').then(function (b) { if (!b || c._v || !c._pv) return; var u = URL.createObjectURL(b); v = document.createElement('video'); v.muted = true; v.loop = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .4s'; v.src = u; c._v = v; c._vu = u; playing.push(c); im.style.position = 'relative'; im.appendChild(v); v.play().then(function () { v.style.opacity = 1; }, function () {}); }); }
    else if (v) { try { v.pause(); } catch (e) {} v.remove(); URL.revokeObjectURL(c._vu); c._v = null; playing = playing.filter(function (x) { return x !== c; }); }
  }
  if ('IntersectionObserver' in G) vio = new IntersectionObserver(function (es) { es.forEach(function (e) { var c = e.target; c._pv = e.isIntersecting; gridPlay(c, e.isIntersecting); }); }, { threshold: [.7] });

  /* ---------- the room: dust at three depths, a slow drift, the eyepiece edge only while you move, the tilt ---------- */
  var dust = $('dust'), dg = dust.getContext('2d'), DW = 0, DH = 0, dots = [], eye = $('eye'), edge = 0, lastMove = 0, lastAct = now(), tilt = { x: 0, y: 0 }, raw = null, base = null, sy0 = G.scrollY || 0, t0 = now(), asked = false;
  for (var i = 0; i < 110; i++) dots.push({ x: Math.random(), y: Math.random(), z: [.25, .55, 1][i % 3], r: [.7, 1, 1.4][i % 3], a: .18 + Math.random() * .4 });
  function sizeDust() { var d = Math.min(2, G.devicePixelRatio || 1); DW = G.innerWidth; DH = G.innerHeight; dust.width = DW * d; dust.height = DH * d; dg.setTransform(d, 0, 0, d, 0, 0); }
  G.addEventListener('resize', sizeDust); sizeDust();
  function moved() { lastMove = now(); act(); }
  function act() { lastAct = now(); if (html.classList.contains('idle')) html.classList.remove('idle'); }
  ['scroll'].forEach(function (t) { G.addEventListener(t, moved, { passive: true }); });
  ['touchmove', 'wheel'].forEach(function (t) { document.addEventListener(t, moved, { passive: true }); });
  document.addEventListener('pointermove', function (e) { if (e.buttons || e.pointerType === 'touch') moved(); }, { passive: true });
  ['touchstart', 'pointerdown', 'keydown'].forEach(function (t) { document.addEventListener(t, act, { passive: true }); });
  function onOri(e) { if (e.beta == null || e.gamma == null) return; var ang = (screen.orientation && screen.orientation.angle) || 0, b = e.beta, g = e.gamma; if (ang === 90) { var t = b; b = -g; g = t; } else if (ang === 270 || ang === -90) { var t2 = b; b = g; g = -t2; } raw = { b: b, g: g }; if (!base) base = { b: b, g: g }; }
  function listen() { G.addEventListener('deviceorientation', onOri); }
  if (!(G.DeviceOrientationEvent && typeof G.DeviceOrientationEvent.requestPermission === 'function')) listen();
  document.addEventListener('pointerup', function first() { if (asked) return; asked = true; if (G.DeviceOrientationEvent && typeof G.DeviceOrientationEvent.requestPermission === 'function') G.DeviceOrientationEvent.requestPermission().then(function (r) { if (r === 'granted') listen(); }).catch(function () {}); }, { once: true, capture: true });
  var lastT = now();
  function loop() {
    var n = now(), dt = Math.min(.1, (n - lastT) / 1000); lastT = n; var t = (n - t0) / 1000;
    if (raw) { var k = 1 - Math.exp(-dt / 5); var pb = base.b, pg = base.g; base.b += (raw.b - base.b) * k; base.g += (raw.g - base.g) * k; tilt.x = clamp((raw.g - base.g) / 28, -.9, .9); tilt.y = clamp((raw.b - base.b) / 34, -.4, .4); if (Math.abs(raw.g - pg) + Math.abs(raw.b - pb) > .35) lastMove = n; }
    var dx = Math.sin(t * .17) * 3.2 + tilt.x * 9, dy = Math.cos(t * .13) * 2.6 + tilt.y * 7;
    field.style.transform = 'translate3d(' + dx.toFixed(2) + 'px,' + dy.toFixed(2) + 'px,0)';
    var moving = n - lastMove < 260; edge += ((moving ? 1 : 0) - edge) * (moving ? .3 : .045); eye.style.opacity = (edge < .01 ? 0 : edge * .92).toFixed(3);
    if (n - lastAct > 3200 && !html.classList.contains('idle') && !anyOpen()) html.classList.add('idle');
    if (!document.hidden) {
      dg.clearRect(0, 0, DW, DH); var sc = (G.scrollY || 0) - sy0;
      for (var i = 0; i < dots.length; i++) { var d = dots[i], x = d.x * DW + dx * d.z * 2.2 + Math.sin(t * .05 * d.z + i) * 6 * d.z, y = ((d.y * DH - sc * d.z * .35 + dy * d.z * 2.2) % DH + DH) % DH; if (S.bit) { dg.globalAlpha = 1; dg.shadowBlur = 0; dg.fillStyle = '#FF4457'; dg.fillRect(Math.round(x), Math.round(y), d.r > 1 ? 2 : 1, d.r > 1 ? 2 : 1); } else { dg.globalAlpha = d.a; dg.fillStyle = S.red ? '#FF4457' : '#e8e4dc'; dg.shadowColor = '#FF4457'; dg.shadowBlur = S.red ? 7 * S.glow * d.z : 0; dg.beginPath(); dg.arc(x, y, d.r, 0, 6.2832); dg.fill(); } }
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  /* ---------- progress, toast ---------- */
  var progT = 0;
  function prog(text, f) { clearTimeout(progT); var p = $('prog'); p.classList.add('on'); p.firstChild.textContent = text; p.querySelector('i').style.transform = 'scaleX(' + clamp(f || 0, 0, 1) + ')'; }
  function progEnd(text) { if (text) $('prog').firstChild.textContent = text; progT = setTimeout(function () { $('prog').classList.remove('on'); }, text ? 2600 : 0); }
  var toastT = 0; function toast(t, ms) { var e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { e.classList.remove('on'); }, ms || 2200); }

  /* ---------- ingest: reserve names in order, size in the workers, keep the original as it came ---------- */
  var busy = false, queue = [];
  function ingest(entries, label) {
    return new Promise(function (done) { queue.push({ entries: entries, done: done }); if (!busy) runQueue(); });
  }
  function runQueue() {
    var job = queue.shift(); if (!job) { busy = false; return; } busy = true;
    var E = job.entries, added = Date.now(), made = [], total = E.length, fin = 0, bad = 0;
    E.forEach(function (e, k) {
      var it = { id: 'a' + added.toString(36) + Math.random().toString(36).slice(2, 6) + k, added: added, ord: k, done: false, file: { name: e.file.name || 'photo', type: e.file.type || '', size: e.file.size || 0 }, title: e.title || '', series: e.series || '', date: e.date || dayOf(e.file.lastModified), medium: e.medium || '', tags: e.tags || [], source: e.source || 'picked', capturedAt: e.capturedAt || e.file.lastModified || added, role: e.role || '', nameOv: e.nameOv || '', fileBase: e.fileBase || '', sequence: e.sequence || '', shot: e.shot || '', timecode: e.timecode || '', credits: e.credits || '', kind: e.kind || 'image', duration: e.duration || 0, category: e.category || '', heart: 0 };
      compose(it); items.push(it); byId[it.id] = it; made.push({ it: it, file: e.file, poster: e.poster, e: e });
    });
    render(); prog('saving on this device · 0 of ' + total, 0);
    var idx = 0, active = 0, lim = Math.max(2, workers.length || 2);
    function next() {
      while (active < lim && idx < made.length) { (function (m) { idx++; active++;
        (m.it.kind === 'video' ? posterFor(m).then(function (pf) { return pf ? size(pf) : { ok: false }; }) : size(m.file)).then(function (r) {
          if (r.ok) { Object.assign(m.it, { w: r.w, h: r.h, tw: r.tw, th: r.th, avg: r.avg, prev: true }); return K.putBlobs(m.it.id, { t: r.thumb, s: r.screen, o: m.file }); }
          m.it.prev = false; return K.putBlobs(m.it.id, { o: m.file });   // can't be decoded here (e.g. HEIC outside Safari): the original is still kept
        }).then(function () { m.it.done = true; return K.putItem(m.it); }).catch(function () { bad++; }).then(function () {
          fin++; active--; var c = cards[m.it.id]; if (c) { paint(c, m.it); if (m.it.avg) c.querySelector('.im').style.background = m.it.avg; if (c._vis) thumbFor(m.it, c); if (c._pv) gridPlay(c, true); }
          prog('saving on this device · ' + fin + ' of ' + total, fin / total);
          if (fin === total) { progEnd(total - bad + ' saved · kept on this device'); job.done(total - bad); runQueue(); } else next();
        }); })(made[idx]); }
    }
    next();
  }

  /* ---------- the intake sheet: title, series, date, medium, tags — all optional, batch with per-photo override ---------- */
  var pend = null;
  function openSheet(id) { var s = $(id); s.classList.add('on'); act(); }
  function closeSheet(id) { $(id).classList.remove('on'); }
  function anyOpen() { return !!document.querySelector('.sheet.on') || $('view').classList.contains('on'); }
  function previewName() {
    if (!pend || !pend.rows.length) return; var r = pend.rows[0], t = $('f-title').value, o = r.title.value.trim();
    var tmp = { id: '_', title: o || t.trim(), series: $('f-series').value.trim(), date: r.date.value.trim() || $('f-date').value.trim(), medium: $('f-medium').value.trim(), file: r.file, seq: 0 }; var b = baseOf(tmp), n = nextSeq(b); tmp.base = b; tmp.seq = n; $('in-pre').textContent = baseOf(tmp) + '_' + pad2(n) + ext(tmp);
  }
  function startIntake(files) {
    files = [].slice.call(files).filter(function (f) { return /^(image|video)\//.test(f.type) || /\.(jpe?g|png|webp|gif|avif|heic|heif|mp4|webm|mov|m4v)$/i.test(f.name); });
    if (!files.length) { toast('no pictures in that choice'); return; }
    pend = { files: files, rows: [], touched: {} }; $('f-title').value = $('f-series').value = $('f-medium').value = $('f-tags').value = ''; $('f-date').value = '';
    $('in-sub').textContent = files.length + (files.length === 1 ? ' photo' : ' photos') + ' · every field is optional';
    var list = $('in-list'); list.textContent = ''; $('in-sum').textContent = 'each photo · ' + files.length;
    Promise.all(files.map(function (f) { return (/jpe?g/i.test(f.type) || /\.jpe?g$/i.test(f.name)) ? exifDate(f) : Promise.resolve(null); })).then(function (ds) {
      files.forEach(function (f, k) {
        var d = (ds[k] || dayOf(f.lastModified)).slice(0, 7), row = document.createElement('div'); row.className = 'row';
        row.innerHTML = '<span class="f"></span><input class="rt" placeholder="title" autocomplete="off"><input class="rd" placeholder="YYYY-MM" autocomplete="off">';
        row.querySelector('.f').textContent = f.name; var rt = row.querySelector('.rt'), rd = row.querySelector('.rd'); rd.value = d; rd.dataset.own = d;
        rt.addEventListener('input', previewName); rd.addEventListener('input', function () { rd.dataset.touched = 1; previewName(); }); list.appendChild(row); pend.rows.push({ file: f, title: rt, date: rd, ex: ds[k] });
      });
      $('f-date').value = pend.rows[0].date.value; $('f-title').placeholder = ''; previewName(); openSheet('intake');
    });
  }
  $('f-date').addEventListener('input', function () { if (!pend) return; pend.rows.forEach(function (r) { if (!r.date.dataset.touched) r.date.value = $('f-date').value; }); previewName(); });
  ['f-title', 'f-series', 'f-medium'].forEach(function (id) { $(id).addEventListener('input', previewName); });
  $('in-cancel').onclick = function () { pend = null; closeSheet('intake'); };
  $('in-go').onclick = function () {
    if (!pend) return; var P = pend; pend = null; closeSheet('intake');
    var tags = $('f-tags').value.split(',').map(function (x) { return x.trim(); }).filter(Boolean), bt = $('f-title').value.trim(), bs = $('f-series').value.trim(), bm = $('f-medium').value.trim();
    ingest(P.rows.map(function (r) { return { file: r.file, kind: isVideo(r.file) ? 'video' : 'image', title: r.title.value.trim() || bt, series: bs, date: r.date.value.trim() || $('f-date').value.trim(), medium: bm || (isVideo(r.file) ? 'Clip' : ''), tags: tags.slice(), source: 'picked', capturedAt: r.file.lastModified }; }));
  };
  $('add').onclick = function () { $('file').click(); };
  $('file').onchange = function () { var fs = $('file').files; var a = [].slice.call(fs); $('file').value = ''; startIntake(a); };
  ['dragover', 'dragenter'].forEach(function (t) { document.addEventListener(t, function (e) { if (e.dataTransfer && [].indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) { e.preventDefault(); html.classList.add('drop'); } }); });
  ['dragleave', 'drop'].forEach(function (t) { document.addEventListener(t, function () { html.classList.remove('drop'); }); });
  

  document.addEventListener('drop', function (e) {
    if (!e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault();
    var ens = [].slice.call(e.dataTransfer.items || []).map(function (i) { return i.webkitGetAsEntry && i.webkitGetAsEntry(); }).filter(Boolean), fs = [].slice.call(e.dataTransfer.files);
    var bulk = ens.some(function (x) { return x.isDirectory; }) || fs.some(function (f) { return /\.(zip|json)$/i.test(f.name); });
    if (!bulk) { startIntake(fs); return; }
    if (ens.length) { var out = []; prog('looking in what you dropped…', 0); Promise.all(ens.map(function (x) { return walkEntry(x, '', out); })).then(function () { bulkImport(out); }); } else bulkImport(fromInput(fs));
  });

  /* ---------- the viewer: pinch, pan, double tap; deep zoom reads the original on demand ---------- */
  var view = $('view'), stage = $('stage'), vimg = $('vimg'), deep = $('deep'), cur = null, vurl = null, T = { s: 1, x: 0, y: 0 }, FW = 0, FH = 0, VW = 0, VH = 0, big = null, bigId = null, deepT = 0, quietT = 0, ptrs = {}, g0 = null, lastTap = { t: 0, x: 0, y: 0 };
  function visible() { return items.filter(matches).filter(function (x) { return x.done; }); }
  function apply() { vimg.style.transform = 'translate3d(' + T.x.toFixed(1) + 'px,' + T.y.toFixed(1) + 'px,0) scale(' + T.s.toFixed(4) + ')'; }
  function bounds() { var w = FW * T.s, h = FH * T.s; T.x = w <= VW ? (VW - w) / 2 : clamp(T.x, VW - w, 0); T.y = h <= VH ? (VH - h) / 2 : clamp(T.y, VH - h, 0); }
  function layoutV() { VW = stage.clientWidth; VH = stage.clientHeight; if (!cur) return; var a = cur.w / cur.h, fw = VW, fh = VW / a; if (fh > VH) { fh = VH; fw = VH * a; } FW = fw; FH = fh; vimg.style.width = FW + 'px'; vimg.style.height = FH + 'px'; }
  function resetT() { T.s = 1; T.x = (VW - FW) / 2; T.y = (VH - FH) / 2; apply(); deep.style.opacity = 0; }
  function showItem(it) {
    cur = it; var vv = $('vvid'); $('vtint').hidden = true; vv.pause(); vv.hidden = true; vv.removeAttribute('src'); if (vurl && vv._u) { URL.revokeObjectURL(vv._u); vv._u = null; } $('vname').textContent = it.name; $('vfile').textContent = it.filename; $('vh').textContent = it.heart ? '♥' : '♡';
    var meta = [it.kind === 'video' ? 'clip' + (it.duration ? ' · ' + clock(it.duration) : '') : '', it.category, it.date && it.date.slice(0, 10), it.source && it.source !== 'picked' ? 'from ' + it.source : '', it.role, it.sequence ? 'seq ' + it.sequence : '', it.shot ? 'shot ' + it.shot : '', it.timecode, it.credits ? 'credits: ' + it.credits : '', it.w ? it.w + '×' + it.h : '', (it.tags || []).join(' · ')].filter(Boolean).join(' · '); $('vmeta').textContent = meta;
    var l = visible(), p = l.indexOf(it); $('vpos').textContent = l.length > 1 ? (p + 1) + ' / ' + l.length : '';
    if (big && bigId !== it.id) { try { big.close(); } catch (e) {} big = null; bigId = null; }
    deep.style.opacity = 0; if (vurl) { URL.revokeObjectURL(vurl); vurl = null; }
    vimg.removeAttribute('src'); layoutV(); resetT();
    if (it.kind === 'video') { K.blob(it.id, 'o').then(function (b) { if (cur !== it || !b) return; vv._u = URL.createObjectURL(b); vv.style.width = FW + 'px'; vv.style.height = FH + 'px'; vv.style.left = ((VW - FW) / 2) + 'px'; vv.style.top = ((VH - FH) / 2) + 'px'; vv.controls = !S.bit; vv.hidden = false; vv.src = vv._u; vv.play().catch(function () {}); }); if (it.prev !== false) K.blob(it.id, 's').then(function (b) { if (cur !== it || !b) return; vurl = URL.createObjectURL(b); vimg.src = vurl; }); $('vtint').hidden = !S.bit; if (S.bit) { var tt = $('vtint').style; tt.left = vv.style.left || ((VW - FW) / 2) + 'px'; tt.top = ((VH - FH) / 2) + 'px'; tt.width = FW + 'px'; tt.height = FH + 'px'; } return; }
    if (it.prev === false) { toast('this browser can\'t show that format · the original is kept', 3200); return; }
    K.blob(it.id, 's').then(function (b) { if (cur !== it || !b) return; if (S.bit) return ditherURL(b, Math.round(FW * Math.min(3, G.devicePixelRatio || 1)), false).then(function (u) { if (cur !== it) { URL.revokeObjectURL(u); return; } vurl = u; vimg.src = u; }); vurl = URL.createObjectURL(b); vimg.src = vurl; });
  }
  function openView(it) { view.classList.add('on'); html.style.overflow = 'hidden'; view.classList.remove('quiet'); showItem(it); quietSoon(); }
  function closeView() { var vv = $('vvid'); vv.pause(); vv.hidden = true; vv.removeAttribute('src'); view.classList.remove('on'); html.style.overflow = ''; cur = null; if (big) { try { big.close(); } catch (e) {} big = null; } vimg.removeAttribute('src'); if (vurl) { URL.revokeObjectURL(vurl); vurl = null; } deep.style.opacity = 0; closeSheet('edit'); }
  function step(d) { var l = visible(); if (l.length < 2 || !cur) return; var p = l.indexOf(cur); showItem(l[(p + d + l.length) % l.length]); quietSoon(); }
  function quietSoon() { view.classList.remove('quiet'); clearTimeout(quietT); quietT = setTimeout(function () { if (!$('edit').classList.contains('on')) view.classList.add('quiet'); }, 2800); }
  function scheduleDeep() { clearTimeout(deepT); deepT = setTimeout(deepDraw, 170); }
  function deepDraw() {
    if (!cur || cur.kind === 'video' || T.s < 1.35 || cur.prev === false) { deep.style.opacity = 0; return; } var it = cur;
    var go = function () {
      if (cur !== it || !big) return; var d = Math.min(3, G.devicePixelRatio || 1), cw = Math.round(VW * d), ch = Math.round(VH * d); if (deep.width !== cw || deep.height !== ch) { deep.width = cw; deep.height = ch; }
      var dw = FW * T.s, dh = FH * T.s, x0 = Math.max(0, T.x), y0 = Math.max(0, T.y), x1 = Math.min(VW, T.x + dw), y1 = Math.min(VH, T.y + dh), kx = big.width / dw, ky = big.height / dh, g = deep.getContext('2d');
      g.clearRect(0, 0, cw, ch); g.imageSmoothingQuality = 'high'; g.drawImage(big, (x0 - T.x) * kx, (y0 - T.y) * ky, (x1 - x0) * kx, (y1 - y0) * ky, x0 * d, y0 * d, (x1 - x0) * d, (y1 - y0) * d); if (S.bit) ditherData(g, Math.round(x0 * d), Math.round(y0 * d), Math.max(1, Math.round((x1 - x0) * d)), Math.max(1, Math.round((y1 - y0) * d))); deep.style.opacity = 1;
    };
    if (big && bigId === it.id) { go(); return; }
    K.blob(it.id, 'o').then(function (b) { if (!b) return; var o = { imageOrientation: 'from-image' }; if (Math.max(it.w, it.h) > 8192) { if (it.w >= it.h) o.resizeWidth = 8192; else o.resizeHeight = 8192; } return createImageBitmap(b, o); }).then(function (bm) { if (!bm) return; if (cur !== it) { bm.close(); return; } big = bm; bigId = it.id; go(); }, function () { toast('full resolution can\'t be read here', 2600); });
  }
  function zoomAt(px, py, s2) { s2 = clamp(s2, 1, Math.max(4, cur ? Math.min(14, cur.w / Math.max(1, FW) * 1.2) : 4)); var k = s2 / T.s; T.x = px - (px - T.x) * k; T.y = py - (py - T.y) * k; T.s = s2; bounds(); apply(); scheduleDeep(); }
  stage.addEventListener('pointerdown', function (e) { stage.setPointerCapture(e.pointerId); ptrs[e.pointerId] = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: now() }; deep.style.opacity = 0; clearTimeout(deepT); var ids = Object.keys(ptrs); if (ids.length === 2) { var a = ptrs[ids[0]], b = ptrs[ids[1]]; g0 = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, s: T.s, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, tx: T.x, ty: T.y, pinch: true }; } else g0 = { px: e.clientX, py: e.clientY, tx: T.x, ty: T.y }; quietSoon(); });
  stage.addEventListener('pointermove', function (e) {
    var p = ptrs[e.pointerId]; if (!p) return; p.x = e.clientX; p.y = e.clientY; var ids = Object.keys(ptrs);
    if (ids.length === 2 && g0 && g0.pinch) { var a = ptrs[ids[0]], b = ptrs[ids[1]], d = Math.hypot(a.x - b.x, a.y - b.y) || 1, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, s2 = clamp(g0.s * d / g0.d, 1, 14), px = (g0.mx - g0.tx) / g0.s, py = (g0.my - g0.ty) / g0.s; T.s = s2; T.x = mx - px * s2; T.y = my - py * s2; bounds(); apply(); }
    else if (ids.length === 1 && g0 && T.s > 1.02) { T.x = g0.tx + (e.clientX - g0.px); T.y = g0.ty + (e.clientY - g0.py); bounds(); apply(); }
  });
  function up(e) {
    var p = ptrs[e.pointerId]; if (!p) return; var dx = e.clientX - p.x0, dy = e.clientY - p.y0, dt = now() - p.t; delete ptrs[e.pointerId]; var n = Object.keys(ptrs).length;
    if (n === 1) { var q = ptrs[Object.keys(ptrs)[0]]; g0 = { px: q.x, py: q.y, tx: T.x, ty: T.y }; }
    if (n === 0) {
      var wasPinch = g0 && g0.pinch; g0 = null;
      if (!wasPinch && e.type === 'pointerup') {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8 && dt < 400) {
          if (now() - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) { lastTap.t = 0; if (T.s > 1.2) { T.s = 1; resetT(); } else zoomAt(e.clientX, e.clientY, 2.6); }
          else { lastTap = { t: now(), x: e.clientX, y: e.clientY }; setTimeout(function () { if (lastTap.t && now() - lastTap.t >= 300) { lastTap.t = 0; view.classList.toggle('quiet'); if (!view.classList.contains('quiet')) quietSoon(); } }, 330); }
        } else if (T.s <= 1.02) { if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.3) step(dx < 0 ? 1 : -1); else if (dy > 90 && Math.abs(dy) > Math.abs(dx)) closeView(); }
      }
      scheduleDeep();
    }
  }
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('wheel', function (e) { if (!cur) return; e.preventDefault(); zoomAt(e.clientX, e.clientY, T.s * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0025))); deep.style.opacity = 0; scheduleDeep(); }, { passive: false });
  G.addEventListener('resize', function () { if (cur) { layoutV(); resetT(); } });
  document.addEventListener('keydown', function (e) { if (!cur || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return; if (e.key === 'Escape') closeView(); else if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); });
  $('vvid').addEventListener('click', function () { if (S.bit) { var v = $('vvid'); if (v.paused) v.play().catch(function () {}); else v.pause(); } });
  $('vx').onclick = closeView; $('vh').onclick = function () { if (!cur) return; cur.heart = cur.heart ? 0 : 1; $('vh').textContent = cur.heart ? '♥' : '♡'; paint(cards[cur.id], cur); K.putItem(cur); quietSoon(); };
  field.addEventListener('click', function (e) { var c = e.target.closest('.card'); if (!c) return; var it = byId[c.dataset.id]; if (it && it.done) openView(it); });

  /* ---------- edit (name stays editable), menu ---------- */
  var E = { name: $('e-name'), title: $('e-title'), series: $('e-series'), date: $('e-date'), medium: $('e-medium'), tags: $('e-tags'), sequence: $('e-seq'), shot: $('e-shot'), timecode: $('e-tc'), credits: $('e-cred') };
  $('vedit').onclick = function () { if (!cur) return; E.name.value = cur.name; E.title.value = cur.title; E.series.value = cur.series; E.date.value = cur.date; E.medium.value = cur.medium; E.tags.value = (cur.tags || []).join(', '); E.sequence.value = cur.sequence || ''; E.shot.value = cur.shot || ''; E.timecode.value = cur.timecode || ''; E.credits.value = cur.credits || ''; $('e-file').textContent = cur.filename; $('e-rm').textContent = 'remove'; $('e-rm').dataset.sure = ''; openSheet('edit'); clearTimeout(quietT); };
  $('e-go').onclick = function () {
    if (!cur) return; var it = cur, nameChanged = E.name.value.trim() !== it.name;
    it.title = E.title.value.trim(); it.series = E.series.value.trim(); it.date = E.date.value.trim(); it.medium = E.medium.value.trim(); it.sequence = E.sequence.value.trim(); it.shot = E.shot.value.trim(); it.timecode = E.timecode.value.trim(); it.credits = E.credits.value.trim(); it.tags = E.tags.value.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
    it.fileBase = ''; if (nameChanged) it.nameOv = E.name.value.trim();
    it.base = ''; it._h = null; compose(it); K.putItem(it); paint(cards[it.id], it); closeSheet('edit'); showItem(it); quietSoon();
  };
  $('e-rm').onclick = function () { var b = $('e-rm'); if (!cur) return; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'tap again'; setTimeout(function () { b.dataset.sure = ''; b.textContent = 'remove'; }, 3500); return; } var it = cur; closeSheet('edit'); closeView(); items = items.filter(function (x) { return x !== it; }); delete byId[it.id]; var c = cards[it.id]; if (c) { if (io) io.unobserve(c); c.remove(); delete cards[it.id]; } if (thumbs[it.id]) { URL.revokeObjectURL(thumbs[it.id]); delete thumbs[it.id]; } K.delItem(it.id); render(); };
  $('menu').onclick = function () { $('m-artist').value = S.artist; $('m-glow').value = S.glow; $('m-bit').textContent = S.bit ? '1-bit red · on' : '1-bit red · off'; $('m-red').textContent = S.red ? 'red mode · on' : 'red mode · off'; render(); openSheet('menus'); };
  $('m-done').onclick = function () { S.artist = $('m-artist').value.trim() || 'GillJames'; saveS(); closeSheet('menus'); };
  $('m-glow').addEventListener('input', function () { S.glow = clamp(+$('m-glow').value, 0, 1); saveS(); });
  $('m-bit').onclick = function () { S.bit = !S.bit; saveS(); $('m-bit').textContent = S.bit ? '1-bit red · on' : '1-bit red · off'; refreshThumbs(); if (cur) showItem(cur); };
  $('m-red').onclick = function () { S.red = !S.red; saveS(); $('m-red').textContent = S.red ? 'red mode · on' : 'red mode · off'; };
  $('m-clear').onclick = function () { var b = $('m-clear'); if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'tap again'; setTimeout(function () { b.dataset.sure = ''; b.textContent = 'remove everything'; }, 3500); return; } b.dataset.sure = ''; b.textContent = 'remove everything'; clearAll().then(function () { closeSheet('menus'); toast('removed from this device · your originals elsewhere were never touched', 3200); }); };
  $('m-export').onclick = function () { exportBundle(); closeSheet('menus'); };
  $('cats').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; catSel = b.dataset.c; render(); });
  var qT = 0; $('q').addEventListener('input', function () { clearTimeout(qT); qT = setTimeout(function () { query = $('q').value.trim().toLowerCase(); render(); }, 120); });
  document.addEventListener('click', function (e) { var open = document.querySelector('.sheet.on'); if (open && !open.contains(e.target) && !e.target.closest('#menu,#vedit,#add,#cap')) { if (open.id === 'intake') return; closeSheet(open.id); } });
  function clearAll() { Object.keys(thumbs).forEach(function (k) { URL.revokeObjectURL(thumbs[k]); }); thumbs = {}; thumbOrder = []; items = []; byId = {}; cards = {}; return K.clear().then(function () { render(); }); }

  /* ---------- export: a plain zip another tool can read (originals as they came + index.json), made here ---------- */
  var CT = null; function ctab() { if (CT) return CT; CT = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CT[n] = c >>> 0; } return CT; }
  function crc(u8) { var t = ctab(), c = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) c = t[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) {
    var enc = new TextEncoder(), parts = [], cen = [], off = 0;
    files.forEach(function (f) { var nm = enc.encode(f.name), cr = crc(f.data), h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint32(14, cr, true); h.setUint32(18, f.data.length, true); h.setUint32(22, f.data.length, true); h.setUint16(26, nm.length, true); parts.push(h.buffer, nm, f.data);
      var c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint32(16, cr, true); c.setUint32(20, f.data.length, true); c.setUint32(24, f.data.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true); cen.push(c.buffer, nm); off += 30 + nm.length + f.data.length; });
    var cs = cen.reduce(function (n, b) { return n + (b.byteLength || b.length); }, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(cen, [e.buffer]), { type: 'application/zip' });
  }
  function exportBundle() {
    var list = items.filter(function (x) { return x.done; }); if (!list.length) { toast('nothing to export yet'); return; } prog('making the bundle on this device…', 0); var files = [], i = 0;
    var man = { format: 'archive-bundle', version: 1, made: dayOf(), items: list.map(function (it) { return { name: it.name, file: 'originals/' + it.filename, title: it.title, series: it.series, date: it.date, medium: it.medium, tags: it.tags, sequence: it.sequence, shot: it.shot, timecode: it.timecode, credits: it.credits, source: it.source, role: it.role, capturedAt: it.capturedAt, w: it.w, h: it.h, heart: !!it.heart }; }) };
    list.reduce(function (p, it) { return p.then(function () { return K.blob(it.id, 'o'); }).then(function (b) { return b && b.arrayBuffer(); }).then(function (ab) { if (ab) files.push({ name: 'originals/' + it.filename, data: new Uint8Array(ab) }); i++; if (i % 6 === 0) prog('making the bundle · ' + i + ' of ' + list.length, i / list.length); return new Promise(function (ok) { setTimeout(ok, 0); }); }); }, Promise.resolve()).then(function () {
      files.unshift({ name: 'index.json', data: new TextEncoder().encode(JSON.stringify(man, null, 1)) }); var a = document.createElement('a'); a.href = URL.createObjectURL(zip(files)); a.download = 'archive-bundle.zip'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000); progEnd('bundle saved · ' + list.length + ' photos');
    });
  }


  /* ---------- bulk import: a folder, or a zip, of images plus an optional manifest.json — every file goes through the naming and size engines ---------- */
  var JUNK = /(^|\/)(__MACOSX|\.DS_Store|\._|\.)/;
  var IMGRE = /\.(jpe?g|png|webp|gif|avif|heic|heif|mp4|webm|mov|m4v)$/i;
  function u8str(u8) { return new TextDecoder().decode(u8); }
  function unzip(blob) {   // reads a .zip on this device: stored or deflated entries (the browser's own inflate)
    return blob.slice(Math.max(0, blob.size - 66000)).arrayBuffer().then(function (ab) {
      var v = new DataView(ab), e = -1; for (var i = v.byteLength - 22; i >= 0; i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; } if (e < 0) throw new Error('not a zip');
      var n = v.getUint16(e + 10, true), cs = v.getUint32(e + 12, true), co = v.getUint32(e + 16, true);
      return blob.slice(co, co + cs).arrayBuffer().then(function (cb) {
        var c = new DataView(cb), p = 0, ents = [];
        for (var k = 0; k < n && p + 46 <= cb.byteLength; k++) { if (c.getUint32(p, true) !== 0x02014b50) break; var m = c.getUint16(p + 10, true), csz = c.getUint32(p + 20, true), nl = c.getUint16(p + 28, true), el = c.getUint16(p + 30, true), cl = c.getUint16(p + 32, true), lh = c.getUint32(p + 42, true), nm = u8str(new Uint8Array(cb, p + 46, nl)); ents.push({ name: nm, m: m, csz: csz, lh: lh }); p += 46 + nl + el + cl; }
        var out = []; return ents.reduce(function (pr, en) {
          return pr.then(function () {
            if (/\/$/.test(en.name) || JUNK.test(en.name)) return; if (!IMGRE.test(en.name) && !/\.json$/i.test(en.name)) return;
            return blob.slice(en.lh, en.lh + 30).arrayBuffer().then(function (hb) { var h = new DataView(hb), st = en.lh + 30 + h.getUint16(26, true) + h.getUint16(28, true), part = blob.slice(st, st + en.csz), base = en.name.split('/').pop(), ty = /\.json$/i.test(base) ? 'application/json' : /\.png$/i.test(base) ? 'image/png' : 'image/jpeg';
              var done = function (b) { out.push({ file: new File([b], base, { type: ty, lastModified: Date.now() }), rel: en.name }); };
              if (en.m === 0) done(part); else if (en.m === 8 && G.DecompressionStream) return new Response(part.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob().then(done); });
          });
        }, Promise.resolve()).then(function () { return out; });
      });
    });
  }
  function pick(o, keys) { for (var i = 0; i < keys.length; i++) { var v = o[keys[i]]; if (v != null && v !== '') return v; } return ''; }
  function tagList(v) { return Array.isArray(v) ? v.map(String) : v ? String(v).split(',').map(function (x) { return x.trim(); }).filter(Boolean) : []; }
  function credStr(v) { if (!v) return ''; if (typeof v === 'string') return v; if (Array.isArray(v)) return v.map(credStr).join(' · '); return Object.keys(v).map(function (k) { return k + ' ' + credStr(v[k]); }).join(' · '); }
  function parseManifest(txt) {
    var j = JSON.parse(txt), list = Array.isArray(j) ? j : (j.items || j.entries || j.stills || j.images || j.files || []), def = Array.isArray(j) ? {} : j;
    if (!Array.isArray(list) && typeof list === 'object') list = Object.keys(list).map(function (k) { var o = list[k]; o.file = o.file || k; return o; });
    return { def: def, list: list };
  }
  function bulkImport(raw) {   // raw: [{ file, rel }]
    var files = raw.filter(function (x) { return !JUNK.test('/' + (x.rel || x.file.name)); });
    var zips = files.filter(function (x) { return /\.zip$/i.test(x.file.name); }), rest = files.filter(function (x) { return !/\.zip$/i.test(x.file.name); });
    prog('opening on this device…', 0);
    return zips.reduce(function (p, z) { return p.then(function () { return unzip(z.file).then(function (o) { rest = rest.concat(o); }, function () { toast('could not open ' + z.file.name); }); }); }, Promise.resolve()).then(function () {
      var mf = rest.filter(function (x) { return /\.json$/i.test(x.file.name); }), imgs = rest.filter(function (x) { return IMGRE.test(x.file.name) || /^image\//.test(x.file.type); });
      if (!imgs.length) { progEnd('no pictures found'); return 0; }
      var pm = mf.filter(function (x) { return /manifest/i.test(x.file.name); })[0] || mf[0];
      return (pm ? pm.file.text().then(function (t) { try { return parseManifest(t); } catch (e) { toast('manifest.json could not be read · importing the pictures'); return null; } }) : Promise.resolve(null)).then(function (M) {
        var byBase = {}, byRel = {}; imgs.forEach(function (x) { byBase[x.file.name.toLowerCase()] = x; byRel[String(x.rel || x.file.name).toLowerCase()] = x; });
        var used = {}, entries = [], noMatch = 0;
        function mk(x, m, d) { m = m || {}; d = d || {}; var vid = isVideo(x.file); function f(keys) { var v = pick(m, keys); return v !== '' ? v : pick(d, keys); }
          return { file: x.file, kind: vid ? 'video' : 'image', title: String(f(['title', 'Title'])), series: String(f(['series', 'Series'])), sequence: String(f(['sequence', 'Sequence', 'seq'])), shot: String(f(['shot', 'Shot'])), timecode: String(f(['timecode', 'Timecode', 'tc'])), date: String(f(['date', 'Date', 'taken', 'shot_date'])).slice(0, 10), medium: String(f(['medium', 'Medium'])), credits: credStr(f(['credits', 'Credits', 'credit'])), tags: tagList(pick(m, ['tags', 'Tags'])).concat(tagList(pick(d, ['tags', 'Tags']))).concat(m.hero === true || /^(true|yes|1)$/i.test(String(m.hero)) ? ['hero'] : []), source: 'bulk import', capturedAt: x.file.lastModified, fileBase: /^[\w.\- ]+$/.test(String(pick(m, ['filename']))) ? String(pick(m, ['filename'])).replace(/\.(jpe?g|png|webp|heic|heif|gif|mp4|mov|webm)$/i, '') : '' }; }
        if (M) M.list.forEach(function (m) { var key = String(pick(m, ['file', 'filename', 'file_name', 'path', 'image', 'img', 'name'])), x = byRel[key.toLowerCase()] || byBase[key.split('/').pop().toLowerCase()]; if (!x) { noMatch++; return; } used[x.file.name + '|' + x.rel] = 1; entries.push(mk(x, m, M.def)); });
        var unmatched = imgs.filter(function (x) { return !used[x.file.name + '|' + x.rel]; });
        if (M) unmatched.forEach(function (x) { entries.push(mk(x, null, M.def)); });
        if (!M) { startIntake(imgs.map(function (x) { return x.file; })); progEnd(); return 0; }   // no manifest: the same naming sheet as any batch
        entries.sort(function (a, b) { return a.file.name < b.file.name ? -1 : 1; });
        return exifFill(entries).then(function () { return ingest(entries); }).then(function (n) { toast(n + ' imported' + (noMatch ? ' · ' + noMatch + ' manifest rows had no picture' : '') + (M && unmatched.length ? ' · ' + unmatched.length + ' pictures had no manifest row' : ''), 4200); return n; });
      });
    });
  }
  function exifFill(entries) { return Promise.all(entries.map(function (e) { if (e.date || !(/jpe?g/i.test(e.file.type) || /\.jpe?g$/i.test(e.file.name))) return null; return exifDate(e.file).then(function (d) { if (d) e.date = d; }); })); }
  function walkEntry(en, path, out) { return new Promise(function (ok) { if (en.isFile) en.file(function (f) { out.push({ file: f, rel: path + en.name }); ok(); }, function () { ok(); }); else if (en.isDirectory) { var rd = en.createReader(), all = []; (function more() { rd.readEntries(function (es) { if (!es.length) Promise.all(all.map(function (e2) { return walkEntry(e2, path + en.name + '/', out); })).then(ok); else { all = all.concat([].slice.call(es)); more(); } }, function () { ok(); }); })(); } else ok(); }); }
  function walkHandle(dir, path, out) { return (async function () { for await (var e of dir.values()) { if (e.name[0] === '.') continue; if (e.kind === 'file') { try { out.push({ file: await e.getFile(), rel: path + dir.name + '/' + e.name }); } catch (x) {} } else await walkHandle(e, path + dir.name + '/', out); } })(); }
  function fromInput(fs) { return [].slice.call(fs).map(function (f) { return { file: f, rel: f.webkitRelativePath || f.name }; }); }
  var inDir = document.createElement('input'); inDir.type = 'file'; inDir.multiple = true; inDir.hidden = true; inDir.setAttribute('webkitdirectory', ''); document.body.appendChild(inDir);
  var inZip = document.createElement('input'); inZip.type = 'file'; inZip.multiple = true; inZip.accept = '.zip,.json,application/zip,application/json,image/*,.heic,.heif'; inZip.hidden = true; document.body.appendChild(inZip);
  inDir.onchange = function () { var l = fromInput(inDir.files); inDir.value = ''; bulkImport(l); };
  inZip.onchange = function () { var l = fromInput(inZip.files); inZip.value = ''; bulkImport(l); };
  $('m-folder').onclick = function () { closeSheet('menus'); if (G.showDirectoryPicker) { G.showDirectoryPicker({ mode: 'read' }).then(function (h) { var out = []; prog('looking in the folder…', 0); return walkHandle(h, '', out).then(function () { return bulkImport(out); }); }).catch(function () { progEnd(); }); } else inDir.click(); };
  $('m-zip').onclick = function () { closeSheet('menus'); inZip.click(); };

  /* ---------- the intake: other apps on this origin send captures here; they are sized, named from what they pass, and labelled on arrival ---------- */
  var draining = false, again = false;
  function drain() {
    if (draining) { again = true; return Promise.resolve(0); } if (!G.__archiveIntakeDB) return Promise.resolve(0); draining = true;
    return G.__archiveIntakeDB.open().then(function (d) {
      return new Promise(function (ok) { var t = d.transaction('queue', 'readonly'), s = t.objectStore('queue'), keys = s.getAllKeys(), vals = s.getAll(); t.oncomplete = function () { ok({ d: d, keys: keys.result || [], vals: vals.result || [] }); }; t.onerror = t.onabort = function () { ok({ d: d, keys: [], vals: [] }); }; });
    }).then(function (r) {
      if (!r.vals.length) { r.d.close(); return 0; }
      var entries = r.vals.map(function (v) {
        var m = v.meta || {}, f = v.blob; if (!f.name) { try { f = new File([v.blob], (slug(m.source) || 'capture') + '.' + ((v.blob.type || '').split(';')[0].split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace('quicktime', 'mov'), { type: v.blob.type, lastModified: m.capturedAt || v.sent }); } catch (e) {} }
        var vid = isVideo(f) || isVideo(v.blob), tags = (m.tags || []).slice(); if (m.source) tags.push('from:' + m.source); if (m.role) tags.push(m.role); if (vid) tags.push('clip'); if (m.category) tags.push(m.category); tags = tags.filter(function (x, i) { return tags.indexOf(x) === i; });
        return { file: f, title: m.title || (m.source ? String(m.source).replace(/^https?:\/\//, '').split(/[\/?#]/).filter(Boolean).slice(-1)[0] || 'Capture' : 'Capture'), series: m.series || m.role || '', date: dayOf(m.capturedAt || v.sent), medium: m.medium || (vid ? 'Clip' : 'Capture'), kind: vid ? 'video' : 'image', duration: +m.duration || 0, poster: m.poster || undefined, category: m.category || '', tags: tags, source: m.source || 'app', capturedAt: m.capturedAt || v.sent, role: m.role || '', nameOv: m.name || '' };
      });
      return ingest(entries).then(function (n) { return new Promise(function (ok) { var t = r.d.transaction('queue', 'readwrite'), s = t.objectStore('queue'); r.keys.forEach(function (k) { s.delete(k); }); t.oncomplete = t.onerror = t.onabort = function () { r.d.close(); ok(n); }; }); });
    }).then(function (n) { draining = false; if (n) toast(n + (n === 1 ? ' capture' : ' captures') + ' arrived · labelled', 2800); if (again) { again = false; return drain().then(function (m) { return n + m; }); } return n; }, function () { draining = false; again = false; return 0; });
  }
  try { var bc = new BroadcastChannel('archive-intake'); bc.onmessage = function () { drain(); }; } catch (e) {}
  document.addEventListener('visibilitychange', function () { if (!document.hidden) drain(); });


  /* ---------- Capture: the amber disc saves the current view into this archive's own intake, named automatically ---------- */
  function captureView() {
    var d = Math.min(2, G.devicePixelRatio || 1), c = document.createElement('canvas'), g, role, title;
    function done() { c.toBlob(function (b) { if (!b) return; var meta = { source: 'archive', role: role, title: title, series: 'Captures', medium: 'Screen capture', category: 'Archive Captures', tags: ['capture', role], capturedAt: Date.now() };
      (G.sendToArchive ? G.sendToArchive(b, meta) : Promise.reject()).then(function () { toast('captured', 1800); return drain(); }, function () { toast('could not capture here'); }); }, 'image/png'); }
    if (cur && view.classList.contains('on')) {
      role = 'detail'; title = cur.title ? cur.title : 'Detail'; c.width = Math.round(VW * d); c.height = Math.round(VH * d); g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high';
      var vv = $('vvid');
      if (cur.kind === 'video' && !vv.hidden && vv.videoWidth) g.drawImage(vv, ((VW - FW) / 2) * d, ((VH - FH) / 2) * d, FW * d, FH * d);
      else if (+deep.style.opacity === 1) g.drawImage(deep, 0, 0, c.width, c.height);
      else if (vimg.naturalWidth) g.drawImage(vimg, T.x * d, T.y * d, FW * T.s * d, FH * T.s * d);
      done(); return;
    }
    role = 'grid'; title = query ? 'Search ' + query : 'View'; c.width = Math.round(G.innerWidth * d); c.height = Math.round(G.innerHeight * d); g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high';
    [].forEach.call(field.children, function (cd) { var r = cd.querySelector('.im').getBoundingClientRect(), im = cd.querySelector('img'); if (r.bottom < 0 || r.top > G.innerHeight || !im.naturalWidth) return; var sc = Math.max(r.width / im.naturalWidth, r.height / im.naturalHeight), dw = im.naturalWidth * sc, dh = im.naturalHeight * sc; g.save(); g.beginPath(); g.rect(r.left * d, r.top * d, r.width * d, r.height * d); g.clip(); g.drawImage(im, (r.left + (r.width - dw) / 2) * d, (r.top + (r.height - dh) / 2) * d, dw * d, dh * d); g.restore(); });
    done();
  }
  var capEl = $('cap'); capEl.addEventListener('pointerdown', function () { capEl.classList.add('down'); }); ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) { capEl.addEventListener(t, function () { capEl.classList.remove('down'); }); });
  capEl.addEventListener('click', function (e) { e.stopPropagation(); captureView(); });

  /* ---------- start ---------- */
  K.items().then(function (rows) {
    items = rows.map(function (r) { r.done = true; if (!r.name) compose(r); return r; }); items.forEach(function (it) { byId[it.id] = it; });
    render(); return drain();
  });
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(function () {});
  G.archiveApp = { capture: captureView, settings: S, setBit: function (v) { S.bit = !!v; saveS(); refreshThumbs(); if (cur) showItem(cur); }, setGlow: function (v) { S.glow = clamp(v, 0, 1); saveS(); }, items: function () { return items; }, ingest: ingest, startIntake: startIntake, bulkImport: bulkImport, unzip: unzip, drain: drain, clear: clearAll, state: function () { return { n: items.length, done: items.filter(function (x) { return x.done; }).length, busy: busy, edge: edge, idle: html.classList.contains('idle') }; }, open: function (i) { var l = visible(); openView(l[i || 0]); }, view: function () { return { s: T.s, x: T.x, y: T.y, FW: FW, FH: FH, deep: +deep.style.opacity }; }, slug: slug, exportBundle: exportBundle };
})(window);
