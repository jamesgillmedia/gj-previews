/* ii archive · the library (shell 0.1).
   The Archive room is the existing ii Archive, untouched: this file only gives it a library. Photos are chosen or dropped (a folder, files,
   or a folder handle the browser lets you keep), indexed on THIS device — a display copy (long edge 2048, metadata stripped), the small sheets
   the Archive draws from, and light / colour / shape measured from the pixels — and kept in this browser's own storage (IndexedDB).
   No account, no server, no upload, no AI ("ii tech": measuring pixels on the device). Originals are never touched or copied out.
   GJ.iiLib */
(function (G) {
  'use strict';
  var GJ = G.GJ; if (!GJ) return;
  var $ = function (id) { return document.getElementById(id); };
  var C1 = { cols: 12, cw: 120, ch: 90 }, C2 = { cols: 6, cw: 560, ch: 420 }, CHUNK = 48, DISP = 2048, GREY = .16;
  var VL = ['deep shadow', 'low light', 'midtones', 'bright', 'high key'], VC = ['red', 'orange', 'amber', 'green', 'teal', 'blue', 'violet', 'mono'], VM = ['landscape', 'portrait', 'square'];
  var IMG = /\.(jpe?g|png|webp|gif|avif|heic|heif|bmp)$/i;
  function say(t, ms) { try { GJ.mark.say(t, ms || 2400); } catch (e) {} }
  function tick() { return new Promise(function (ok) { setTimeout(ok, 0); }); }

  /* ---------- storage: this browser's IndexedDB, its own database (nothing shared, nothing leaves) ---------- */
  var dbp = null;
  function db() { return dbp || (dbp = new Promise(function (ok) { try { var r = indexedDB.open('ii-archive-lib', 1); r.onupgradeneeded = function () { r.result.createObjectStore('k'); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { ok(null); }; } catch (e) { ok(null); } })); }
  /* WebKit (iPhone Safari, the home-screen app, and WebKit engines generally) can refuse to store a Blob or File in IndexedDB ("Error preparing Blob/File data");
     an ArrayBuffer always works. So pictures are kept as bytes + type and made back into a Blob on read. A refused write is reported, never swallowed. */
  function run(mode, fn) {
    return db().then(function (d) {
      if (!d) return undefined;
      return new Promise(function (ok) {
        try {
          var t = d.transaction('k', mode), q = fn(t.objectStore('k'));
          if (mode === 'readwrite') { t.oncomplete = function () { ok(q.result === undefined ? true : q.result); }; t.onerror = t.onabort = function () { K.err = (t.error && (t.error.name + ' ' + t.error.message)) || 'storage refused'; ok(undefined); }; }
          else { q.onsuccess = function () { ok(q.result); }; q.onerror = function () { ok(undefined); }; }
        } catch (e) { K.err = String(e); ok(undefined); }
      });
    });
  }
  var K = {
    err: '',
    put: function (k, v) { if (v && typeof Blob !== 'undefined' && v instanceof Blob) return v.arrayBuffer().then(function (ab) { return run('readwrite', function (s) { return s.put({ __blob: 1, t: v.type, b: ab }, k); }); }); return run('readwrite', function (s) { return s.put(v, k); }); },
    get: function (k) { return run('readonly', function (s) { return s.get(k); }).then(function (r) { return r && r.__blob ? new Blob([r.b], { type: r.t }) : r; }); },
    del: function (k) { return run('readwrite', function (s) { return s.delete(k); }); },
    keys: function () { return run('readonly', function (s) { return s.getAllKeys(); }).then(function (a) { return (a || []).map(String); }); }
  };
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}

  var IDX = { v: 1, num: 0, photos: [] }, dirHandle = null, busy = false, A = null, urls = {}, films = [], ready = false, sampleMode = false;
  function saveIdx() { return K.put('index', IDX); }

  /* ---------- reading a picture: measure it, make the display copy ---------- */
  function hueName(h) { return h < 15 || h >= 345 ? 'red' : h < 40 ? 'orange' : h < 70 ? 'amber' : h < 160 ? 'green' : h < 200 ? 'teal' : h < 265 ? 'blue' : 'violet'; }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function toBlob(c, q) { return new Promise(function (ok) { c.toBlob(function (b) { ok(b); }, 'image/jpeg', q); }); }
  function measure(src, sw, sh) {   // the same measure as ii's own Beyond: mean luma, saturation (chroma ÷ brightness), hue — from a 20 × 12 look
    var c = canvas(20, 12), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'medium'; g.drawImage(src, 0, 0, sw, sh, 0, 0, 20, 12);
    var d = g.getImageData(0, 0, 20, 12).data, L = 0, cs = 0, vs = 0, sx = 0, sy = 0, n = d.length / 4;
    for (var i = 0; i < d.length; i += 4) {
      var r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), ch = mx - mn, h = 0;
      L += .2126 * r + .7152 * gg + .0722 * b; cs += ch; vs += mx;
      if (ch > 0) { h = mx === r ? ((gg - b) / ch) % 6 : mx === gg ? (b - r) / ch + 2 : (r - gg) / ch + 4; h *= Math.PI / 3; }
      sx += ch * Math.cos(h); sy += ch * Math.sin(h);
    }
    return { L: L / n, S: cs / Math.max(1e-6, vs), H: (Math.atan2(sy, sx) * 180 / Math.PI + 360) % 360 };
  }
  function decode(blob) {
    if (G.createImageBitmap) return createImageBitmap(blob, { imageOrientation: 'from-image' }).catch(function () { return viaImg(blob); });
    return viaImg(blob);
  }
  function viaImg(blob) { return new Promise(function (ok, no) { var im = new Image(), u = URL.createObjectURL(blob); im.onload = function () { URL.revokeObjectURL(u); im.close = function () {}; ok(im); }; im.onerror = function () { URL.revokeObjectURL(u); no(new Error('unreadable')); }; im.src = u; }); }
  function sizeOf(bm) { return [bm.width || bm.naturalWidth, bm.height || bm.naturalHeight]; }

  function groupOf(rel, t) {
    var p = String(rel || '').split('/').filter(Boolean);
    if (p.length > 1) return p[p.length - 2];
    var d = new Date(t || Date.now()); return d.toLocaleDateString('en-CA', { month: 'short', year: 'numeric' }).toLowerCase();
  }

  /* ---------- the progress line (a quiet line that fades when there is nothing to say) ---------- */
  var prog = document.createElement('div'); prog.id = 'iia-prog'; prog.className = 'hit'; prog.innerHTML = '<i></i><span></span>'; document.body.appendChild(prog);
  var progT = 0;
  function progress(text, frac) { clearTimeout(progT); prog.classList.add('on'); prog.querySelector('span').textContent = text; prog.querySelector('i').style.transform = 'scaleX(' + (frac == null ? 0 : Math.max(0, Math.min(1, frac))) + ')'; }
  function progressEnd(text) { if (text) prog.querySelector('span').textContent = text; progT = setTimeout(function () { prog.classList.remove('on'); }, text ? 2600 : 0); }

  /* ---------- ingest: choose / drop / scan → index ---------- */
  function ingest(list) {   // list: [{ file, rel }]
    if (busy) { say('still indexing · one moment', 1800); return Promise.resolve(0); }
    var known = {}; IDX.photos.forEach(function (p) { known[p.fp] = 1; });
    var items = list.filter(function (x) { return x.file && (IMG.test(x.file.name || '') || /^image\//.test(x.file.type || '')) && !/\/\./.test('/' + x.rel); });
    var fresh = items.filter(function (x) { return !known[x.fp || (x.fp = fpOf(x))]; }), done = 0, bad = 0, total = fresh.length;
    if (!total) { say(items.length ? 'nothing new · ' + items.length + ' already here' : 'no pictures found there', 2400); return Promise.resolve(0); }
    busy = true; progress('indexing on this device · 0 of ' + total, 0);
    return fresh.reduce(function (p, x) {
      return p.then(function () {
        return decode(x.file).then(function (bm) {
          var wh = sizeOf(bm), w = wh[0], h = wh[1], s = Math.min(1, DISP / Math.max(w, h)), c = canvas(Math.round(w * s), Math.round(h * s)), g = c.getContext('2d');
          g.imageSmoothingQuality = 'high'; g.drawImage(bm, 0, 0, c.width, c.height);
          var m = measure(bm, w, h);
          return toBlob(c, .86).then(function (blob) {
            var n = ++IDX.num, t = x.t || x.file.lastModified || Date.now(), nm = x.name || (x.file.name || 'photo').replace(/\.[^.]+$/, '');
            IDX.photos.push({ n: n, name: nm, grp: x.grp || groupOf(x.rel, t), t: t, w: w, h: h, L: +m.L.toFixed(4), S: +m.S.toFixed(4), H: +m.H.toFixed(1), fp: x.fp, sample: x.sample ? 1 : 0, fn: x.fn || '', x: x.extra || undefined });
            if (bm.close) bm.close(); c.width = c.height = 1;
            return K.put('d:' + n, blob).then(function (r) { if (!r) { IDX.photos = IDX.photos.filter(function (q) { return q.n !== n; }); throw new Error('storage refused'); } });
          });
        }).catch(function () { bad++; }).then(function () { done++; if (done % 4 === 0 || done === total) progress('indexing on this device · ' + done + ' of ' + total, done / total); if (done % 24 === 0) return saveIdx().then(tick); return tick(); });
      });
    }, Promise.resolve()).then(function () { return saveIdx(); }).then(function () { progress('making the archive · ' + total + ' photos', 1); return rebuild(); }).then(function () {
      busy = false; progressEnd(total - bad + ' photos added' + (bad ? ' · ' + bad + ' could not be kept here' : '') + ' · kept on this device'); return total - bad;
    }, function (e) { busy = false; progressEnd('stopped · ' + (e && e.message || 'error')); return 0; });
  }
  function fpOf(x) { return (x.rel || x.file.name) + '|' + x.file.size + '|' + (x.file.lastModified || 0); }
  function fromInput(files) { var out = []; for (var i = 0; i < files.length; i++) { var f = files[i]; out.push({ file: f, rel: f.webkitRelativePath || f.name }); } return out; }
  function walkEntry(en, path, out) {   // a dropped folder (webkitGetAsEntry)
    return new Promise(function (ok) {
      if (en.isFile) en.file(function (f) { out.push({ file: f, rel: path + en.name }); ok(); }, function () { ok(); });
      else if (en.isDirectory) {
        var rd = en.createReader(), all = [];
        (function more() { rd.readEntries(function (es) { if (!es.length) { Promise.all(all.map(function (e2) { return walkEntry(e2, path + en.name + '/', out); })).then(ok); } else { all = all.concat([].slice.call(es)); more(); } }, function () { ok(); }); })();
      } else ok();
    });
  }
  function walkHandle(dir, path, out) {   // a folder handle (File System Access, where the browser has it)
    return (async function () {
      for await (var e of dir.values()) {
        if (e.name[0] === '.') continue;
        if (e.kind === 'file') { if (IMG.test(e.name)) { try { out.push({ file: await e.getFile(), rel: path + dir.name + '/' + e.name }); } catch (x) {} } }
        else await walkHandle(e, path + dir.name + '/', out);
      }
    })();
  }
  function pickFolder() {
    if (G.showDirectoryPicker) {
      return G.showDirectoryPicker({ id: 'ii-archive', mode: 'read' }).then(function (h) { dirHandle = h; K.put('dir', h); var out = []; progress('looking in the folder…', 0); return walkHandle(h, '', out).then(function () { return ingest(out); }); }).catch(function (e) { if (e && e.name === 'AbortError') return 0; throw e; });
    }
    $('iia-dir').click(); return Promise.resolve(0);
  }
  function rescan() {   // auto-detect: look again in the folder you chose, add what is new
    if (!dirHandle) return Promise.resolve(0);
    return Promise.resolve(dirHandle.queryPermission ? dirHandle.queryPermission({ mode: 'read' }) : 'granted').then(function (p) {
      var go = function () { var out = []; progress('checking your folder for new photos…', 0); return walkHandle(dirHandle, '', out).then(function () { return ingest(out); }); };
      if (p === 'granted') return go();
      if (!rescan.gesture) return 0; rescan.gesture = false;
      return dirHandle.requestPermission({ mode: 'read' }).then(function (q) { return q === 'granted' ? go() : 0; });
    });
  }
  function loadSample() {
    var names = ['01-stay-gold-hero', '02-celebraciones-hero', '04-legends-hero', '05-drift-hero', '06-back-to-the-start-hero', '07-sun-kissed-hero', '08-eat-well-hero', '09-summer-is-here-hero', '10-canoe-hero', '11-sleepwalker-hero', '12-phantoms-hero', '13-golden-moment-hero', '14-stay-gold-track', '16-canoe-red', '17-sleepwalker-dock', '18-legends-book', '19-golden-moment-gym'];
    progress('loading the sample · public work', 0);
    return Promise.all(names.map(function (n) { return fetch('samples/' + n + '.jpg').then(function (r) { return r.blob(); }).then(function (b) { var f = new File([b], n.replace(/^\d+-/, '') + '.jpg', { type: 'image/jpeg', lastModified: 1760000000000 + names.indexOf(n) * 86400000 }); return { file: f, rel: 'sample · public work/' + f.name, grp: 'sample · public work', sample: true }; }); })).then(ingest);
  }

  /* ---------- the sheets the Archive draws from: made on the device, kept, never uploaded ---------- */
  function layout() {   // films: one per folder (or month), in chunks of 48, newest first inside by time
    var by = {}, order = [];
    IDX.photos.forEach(function (p) { if (!by[p.grp]) { by[p.grp] = []; order.push(p.grp); } by[p.grp].push(p); });
    order.sort(function (a, b) { return by[b].reduce(function (m, p) { return Math.max(m, p.t); }, 0) - by[a].reduce(function (m, p) { return Math.max(m, p.t); }, 0); });
    var out = [];
    order.forEach(function (g) {
      var ps = by[g].slice().sort(function (a, b) { return a.t - b.t || (a.name < b.name ? -1 : 1); }), k = Math.ceil(ps.length / CHUNK);
      for (var i = 0; i < k; i++) { var fr = ps.slice(i * CHUNK, (i + 1) * CHUNK); out.push({ grp: g, title: g + (k > 1 ? ' · ' + (i + 1) + '/' + k : ''), photos: fr, sig: hash(fr.map(function (p) { return p.n; }).join(',') + '|' + C2.cw + 'x' + C2.ch) }); }
    });
    return out;
  }
  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
  function contain(g, bm, x, y, cw, ch) {
    var wh = sizeOf(bm), w = wh[0], h = wh[1], s = Math.min(cw / w, ch / h), dw = w * s, dh = h * s; g.drawImage(bm, 0, 0, w, h, x + (cw - dw) / 2, y + (ch - dh) / 2, dw, dh);
  }
  function makeSheets(fl) {
    var n = fl.photos.length, r1 = Math.ceil(n / C1.cols), r2 = Math.ceil(n / C2.cols), c1 = canvas(C1.cols * C1.cw, r1 * C1.ch), c2 = canvas(C2.cols * C2.cw, r2 * C2.ch), g1 = c1.getContext('2d'), g2 = c2.getContext('2d');
    g1.fillStyle = g2.fillStyle = '#080405'; g1.fillRect(0, 0, c1.width, c1.height); g2.fillRect(0, 0, c2.width, c2.height); g1.imageSmoothingQuality = g2.imageSmoothingQuality = 'high';
    return fl.photos.reduce(function (p, ph, j) {
      return p.then(function () { return K.get('d:' + ph.n); }).then(function (b) { if (!b) return; return decode(b).then(function (bm) { contain(g2, bm, (j % C2.cols) * C2.cw, Math.floor(j / C2.cols) * C2.ch, C2.cw, C2.ch); contain(g1, bm, (j % C1.cols) * C1.cw, Math.floor(j / C1.cols) * C1.ch, C1.cw, C1.ch); if (bm.close) bm.close(); }, function () {}); }).then(tick);
    }, Promise.resolve()).then(function () { return Promise.all([toBlob(c1, .84), toBlob(c2, .86)]); }).then(function (bl) { c1.width = c2.width = 1; return bl; });
  }
  function sheetsFor(fl) {
    return Promise.all([K.get('s:' + fl.sig + ':1'), K.get('s:' + fl.sig + ':2')]).then(function (c) {
      if (c[0] && c[1]) return c;
      return makeSheets(fl).then(function (bl) { return Promise.all([K.put('s:' + fl.sig + ':1', bl[0]), K.put('s:' + fl.sig + ':2', bl[1])]).then(function () { return bl; }); });
    });
  }
  function b64(u8) { var s = ''; for (var i = 0; i < u8.length; i += 4096) s += String.fromCharCode.apply(null, u8.subarray(i, i + 4096)); return btoa(s); }
  function beyondOf(fs) {   // ii's own Beyond measures, from the library: light = rank by luma · colour = rank on one warm-to-grey scale · hue
    var rows = []; fs.forEach(function (fl) { fl.photos.forEach(function (p) { rows.push(p); }); }); var n = rows.length; if (n < 2) return null;
    function ranks(order) { var o = new Uint8Array(n); order.forEach(function (i, k) { o[i] = Math.round(k / (n - 1) * 255); }); return o; }
    var idx = rows.map(function (_, i) { return i; }), light = ranks(idx.slice().sort(function (a, b) { return rows[a].L - rows[b].L; }));
    var col = idx.filter(function (i) { return rows[i].S >= GREY; }), gr = idx.filter(function (i) { return rows[i].S < GREY; });
    col.sort(function (a, b) { return (rows[a].H + 15) % 360 - (rows[b].H + 15) % 360; }); gr.sort(function (a, b) { return rows[b].S - rows[a].S; });
    var colour = ranks(col.concat(gr)), hue = new Uint8Array(n); rows.forEach(function (p, i) { hue[i] = p.S < GREY ? 255 : Math.floor(p.H / 2) % 180; });
    return { n: n, grey0: Math.round(col.length / (n - 1) * 255), light: b64(light), colour: b64(colour), hue: b64(hue) };
  }
  function dataFor(fs) {
    function letter(arr, v) { return String.fromCharCode(97 + Math.max(0, arr.indexOf(v))); }
    return { note: 'ii archive · library', count: IDX.num, vocab: { light: VL, colour: VC, motion: VM }, films: fs.map(function (fl) {
      return { slug: fl.sig, title: fl.title, meta: fl.photos.length + (fl.photos.length === 1 ? ' photo' : ' photos'), w: C2.cw, h: C2.ch, a1: { cols: C1.cols, cw: C1.cw, ch: C1.ch }, a2: { cols: C2.cols, cw: C2.cw, ch: C2.ch }, sid: fl.sig,
        frames: fl.photos.map(function (p) { var r = p.w / p.h; return [p.n, p.name, letter(VL, p.L < .12 ? VL[0] : p.L < .3 ? VL[1] : p.L < .6 ? VL[2] : p.L < .82 ? VL[3] : VL[4]), letter(VC, p.S < GREY ? 'mono' : hueName(p.H)), letter(VM, r > 1.12 ? 'landscape' : r < .89 ? 'portrait' : 'square')]; }) };
    }) };
  }
  function placeholderSheet() { var c = canvas(120, 90), g = c.getContext('2d'); g.fillStyle = '#0a0506'; g.fillRect(0, 0, 120, 90); g.fillStyle = 'rgba(255,68,87,.55)'; for (var y = 10; y < 90; y += 10) for (var x = 10; x < 120; x += 10) g.fillRect(x, y, 1, 1); g.font = '8px monospace'; g.textAlign = 'center'; g.fillText('placeholder', 60, 48); return c.toDataURL('image/png'); }
  var PH = null;


  /* ---------- sharp when you look closely: the open frame and the players draw from the display copy, not the small sheet ---------- */
  var BM = {}, bmOrder = [], wrapped = false;
  function bitmapOf(num) {
    if (BM[num] && BM[num].then === undefined) return BM[num];
    if (!BM[num]) {
      BM[num] = K.get('d:' + num).then(function (b) { return b ? decode(b) : null; }).then(function (bm) { BM[num] = bm || undefined; if (bm) { bmOrder.push(num); while (bmOrder.length > 8) { var o = bmOrder.shift(); if (o !== num && BM[o] && BM[o].close) BM[o].close(); delete BM[o]; } } return bm; });
    }
    return null;
  }
  function drawSharp(bm, c, W, Hh) { c.width = W; c.height = Hh; var g = c.getContext('2d'); g.clearRect(0, 0, W, Hh); g.imageSmoothingQuality = 'high'; contain(g, bm, 0, 0, W, Hh); }
  function sharpen() {
    if (!A || !A.state) return; var o = A.state().open; if (o == null) return; var lb = A.label(o), p = lb && IDX.photos.filter(function (x) { return x.n === lb.id; })[0]; if (!p) return;
    var big = $('ar-big'); if (!big) return;
    var go = function (bm) { if (!bm || A.state().open !== o) return; drawSharp(bm, big, 1080, 810); };
    var bm = bitmapOf(p.n); if (bm) go(bm); else if (BM[p.n]) BM[p.n].then(go);
  }
  function wrapDraw() {
    if (wrapped || !A) return; wrapped = true;
    var d0 = A.drawFrame;
    A.drawFrame = function (i, c, w) {
      var tier = d0.apply(A, arguments); if (!(w >= 600)) return tier;
      var lb = A.label(i), bm = lb && bitmapOf(lb.id); if (!bm) return tier === 2 ? 1 : tier;   // the sheet's picture shows first; the caller asks again and gets the sharp one
      drawSharp(bm, c, w, Math.round(w * C2.ch / C2.cw)); return 2;
    };
    var cap = $('ar-cap'); if (cap) new MutationObserver(function () { sharpen(); }).observe(cap, { childList: true, characterData: true, subtree: true });
  }
  function ensureArchive() { var p = GJ.lazy && GJ.lazy.room ? GJ.lazy.room('archive') : Promise.resolve(); return Promise.resolve(p).then(function () { A = GJ.archive; return A; }); }
  function rebuild() {
    return ensureArchive().then(function () {
      films = layout();
      if (!films.length) return showEmpty();
      return Promise.all(films.map(sheetsFor)).then(function (sh) {
        Object.keys(urls).forEach(function (k) { urls[k].forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} }); }); urls = {};
        films.forEach(function (fl, k) { urls[fl.sig] = [URL.createObjectURL(sh[k][0]), URL.createObjectURL(sh[k][1])]; });
        wrapDraw(); BM = {}; bmOrder = []; hideEmpty(); sampleMode = IDX.photos.every(function (p) { return p.sample; });
        A.feed(dataFor(films), { sheetSrc: function (fl, tier) { var u = urls[fl.slug]; return u ? u[tier === 2 ? 1 : 0] : ''; }, clipFor: null, rkey: 'ii-archive-review', aspect: 3 / 4, beyond: beyondOf(films), axes: ['light', 'colour', 'shape'] });
        if (GJ.aplayer && GJ.aplayer.use) GJ.aplayer.use(A, 'archive');
        var g = document.querySelector('#ar-ctl [data-g="2"]'); if (g) g.textContent = 'shape';
        return K.keys().then(function (ks) { var live = {}; films.forEach(function (fl) { live['s:' + fl.sig + ':1'] = live['s:' + fl.sig + ':2'] = 1; }); ks.forEach(function (k) { if (/^s:/.test(k) && !live[k]) K.del(k); }); });
      });
    });
  }
  function showEmpty() {
    PH = PH || placeholderSheet(); sampleMode = false;
    A.feed({ note: 'placeholder', count: 1, vocab: { light: ['placeholder'], colour: ['placeholder'], motion: ['placeholder'] }, films: [{ slug: 'placeholder', title: 'empty archive', meta: 'placeholder', w: 120, h: 90, a1: { cols: 1, cw: 120, ch: 90 }, a2: { cols: 1, cw: 120, ch: 90 }, frames: [[1, 'placeholder', 'a', 'a', 'a']] }] }, { sheetSrc: function () { return PH; }, rkey: 'ii-archive-review', aspect: 3 / 4, beyond: null, axes: ['light', 'colour', 'shape'], words: { meta: function () { return 'empty · placeholder only'; } } });
    var g = document.querySelector('#ar-ctl [data-g="2"]'); if (g) g.textContent = 'shape';
    empty.classList.add('on'); document.documentElement.classList.add('iia-empty');
  }
  function hideEmpty() { empty.classList.remove('on'); document.documentElement.classList.remove('iia-empty'); }

  /* ---------- the empty shell: one obvious next step ---------- */
  var empty = document.createElement('div'); empty.id = 'iia-empty'; empty.className = 'hit';
  var TOUCH = /iPhone|iPad|iPod|Android/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform || ''));
  empty.innerHTML = '<div class="ie-card"><b class="jul">your archive</b><p class="ie-line">empty · kept on this device only</p>' +
    '<button type="button" class="ie-add" data-a="files">add</button>' +
    '<p class="ie-hint">' + (TOUCH ? 'photos, videos, or a zip from Files' : 'photos, videos or a zip · or drop a folder anywhere') + '</p>' +
    (TOUCH ? '' : '<button type="button" class="ie-sub" data-a="folder">add a whole folder</button>') +
    '<p class="ie-note">no account · no upload · nothing leaves this ' + (TOUCH ? 'phone' : 'device') + '</p></div>';
  document.body.appendChild(empty);
  var inFiles = document.createElement('input'); inFiles.type = 'file'; inFiles.multiple = true; inFiles.accept = 'image/*,video/*,.zip,application/zip,application/x-zip-compressed'; inFiles.id = 'iia-files'; inFiles.className = 'iia-in';
  var inDir = document.createElement('input'); inDir.type = 'file'; inDir.multiple = true; inDir.id = 'iia-dir'; inDir.className = 'iia-in'; inDir.setAttribute('webkitdirectory', ''); inDir.setAttribute('directory', '');
  document.body.appendChild(inFiles); document.body.appendChild(inDir);
  inFiles.onchange = function () { var l = fromInput(inFiles.files); inFiles.value = ''; (GJ.iiShell ? GJ.iiShell.add(l, 'files') : ingest(l)); };
  inDir.onchange = function () { var l = fromInput(inDir.files); inDir.value = ''; (GJ.iiShell ? GJ.iiShell.add(l, 'folder') : ingest(l)); };
  function act(a) { if (a === 'folder') return pickFolder(); if (a === 'files') { inFiles.click(); return; } if (a === 'sample') return loadSample(); }
  empty.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { e.stopPropagation(); act(b.dataset.a); } });
  ['pointerdown', 'touchstart', 'touchmove'].forEach(function (t) { empty.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });

  /* drop a folder or files anywhere */
  ['dragover', 'dragenter'].forEach(function (t) { document.addEventListener(t, function (e) { if (e.dataTransfer && [].indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) { e.preventDefault(); document.documentElement.classList.add('iia-drop'); } }); });
  ['dragleave', 'drop'].forEach(function (t) { document.addEventListener(t, function () { document.documentElement.classList.remove('iia-drop'); }); });
  document.addEventListener('drop', function (e) {
    if (!e.dataTransfer || !e.dataTransfer.items) return; e.preventDefault();
    var its = [].slice.call(e.dataTransfer.items), ens = its.map(function (i) { return i.webkitGetAsEntry && i.webkitGetAsEntry(); }).filter(Boolean), out = [];
    if (!ens.length) { var dl = fromInput(e.dataTransfer.files); (GJ.iiShell ? GJ.iiShell.add(dl, 'drop') : ingest(dl)); return; }
    progress('looking in what you dropped…', 0);
    Promise.all(ens.map(function (en) { return walkEntry(en, '', out); })).then(function () { (GJ.iiShell ? GJ.iiShell.add(out, 'folder') : ingest(out)); });
  });

  /* ---------- Tune → Library ---------- */
  function tuneRows() {
    var tune = $('tune'); if (!tune || tune.querySelector('[data-iia]')) return;
    var h = document.createElement('h3'); h.className = 'jul'; h.textContent = 'Library'; h.dataset.iia = '1';
    var rows = [['Add photos, videos or a zip', 'files', 'choose'], ['Add a whole folder', 'folder', 'choose'], ['Look again in my folder (auto-detect)', 'rescan', 'look'], ['Gallery · present', 'present', 'start'], ['Export a bundle (for a site or plug-in)', 'export', 'save'], ['Remove the library from this device', 'clear', 'remove']];
    tune.insertBefore(h, tune.firstChild);
    var at = h.nextSibling;
    rows.forEach(function (r) { var d = document.createElement('div'); d.className = 'row'; d.dataset.iia = r[1]; d.innerHTML = r[0] + '<button data-iia-a="' + r[1] + '"><b>' + r[2] + '</b></button>'; tune.insertBefore(d, at); });
    var n = document.createElement('div'); n.className = 'note'; n.dataset.iia = 'n'; n.id = 'iia-count'; tune.insertBefore(n, at);
    tune.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button[data-iia-a]'); if (!b) return; var a = b.dataset.iiaA;
      if (a === 'folder' || a === 'files') { if (GJ.app.tune) GJ.app.tune(false); act(a); }
      else if (a === 'rescan') { rescan.gesture = true; if (!dirHandle) say('no folder kept yet · add a folder first', 2400); else { if (GJ.app.tune) GJ.app.tune(false); rescan(); } }
      else if (a === 'present') { if (GJ.app.tune) GJ.app.tune(false); present(); }
      else if (a === 'export') { exportBundle(); }
      else if (a === 'clear') { if (b.dataset.sure) { clearAll(); b.dataset.sure = ''; b.firstChild.textContent = 'remove'; } else { b.dataset.sure = '1'; b.firstChild.textContent = 'tap again'; setTimeout(function () { b.dataset.sure = ''; b.firstChild.textContent = 'remove'; }, 4000); } }
    });
    function count() { n.textContent = IDX.photos.length ? IDX.photos.length + ' photos · ' + films.length + ' films · kept in this browser · originals never touched' : 'empty · nothing on this device yet'; }
    var o = new MutationObserver(count); o.observe(tune, { attributes: true, attributeFilter: ['class'] }); count(); tuneRows.count = count;
  }
  function captureSource() {   // what the capture disc saves: the open frame, else the focused frame (the display copy, true colour)
    return ensureArchive().then(function () {
      var st = A && A.state && A.state(); if (!st || !IDX.photos.length) return null; var i = st.open != null ? st.open : st.focus, lb = A.label(i), p = lb && IDX.photos.filter(function (x) { return x.n === lb.id; })[0]; if (!p) return null;
      return K.get('d:' + p.n).then(function (b) { return b ? { blob: b, name: p.name, open: st.open != null } : null; });
    });
  }
  function present() {
    if (!IDX.photos.length) { say('add photos first', 1800); return; }
    ensureArchive().then(function () { return GJ.lazy.load('aplayer'); }).then(function () { var N = A.state().n, all = []; for (var i = 0; i < N; i++) all.push(i); GJ.aplayer.use(A, 'archive'); GJ.aplayer.play(all, 'archive', A.state().focus || 0, true); });
  }
  function clearAll() {
    K.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== 'dir'; }).map(function (k) { return K.del(k); })); }).then(function () { IDX = { v: 1, num: 0, photos: [] }; return K.del('dir'); }).then(function () { dirHandle = null; films = []; return rebuild(); }).then(function () { say('library removed from this device · your originals were never touched', 3200); });
  }

  /* ---------- export a bundle: a plain folder-in-a-zip another tool can read, made here, handed over by you ---------- */
  var T = null; function crcTable() { if (T) return T; T = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; } return T; }
  function crc(u8) { var t = crcTable(), c = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) c = t[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) {   // stored, no compression: the pictures are JPEG already
    var enc = new TextEncoder(), parts = [], cen = [], off = 0;
    files.forEach(function (f) {
      var nm = enc.encode(f.name), cr = crc(f.data), h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint32(14, cr, true); h.setUint32(18, f.data.length, true); h.setUint32(22, f.data.length, true); h.setUint16(26, nm.length, true);
      parts.push(h.buffer, nm, f.data);
      var c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint32(16, cr, true); c.setUint32(20, f.data.length, true); c.setUint32(24, f.data.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
      cen.push(c.buffer, nm); off += 30 + nm.length + f.data.length;
    });
    var cs = cen.reduce(function (n, b) { return n + (b.byteLength || b.length); }, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(cen, [e.buffer]), { type: 'application/zip' });
  }
  function exportBundle() {
    if (!IDX.photos.length) { say('nothing to export yet', 1800); return; }
    progress('making the bundle on this device…', 0); var files = [], n = IDX.photos.length, i = 0;
    var manifest = { format: 'ii-archive-bundle', version: 1, made: new Date().toISOString().slice(0, 10), note: 'made on the owner\'s device; pictures are display copies (long edge 2048, metadata stripped); light/colour/shape measured from pixels', films: films.map(function (fl) { return { title: fl.title, photos: fl.photos.map(function (p) { return { id: p.n, name: p.name, file: 'img/' + p.n + '.jpg', filename: p.fn || undefined, extra: p.x || undefined, w: p.w, h: p.h, luma: p.L, sat: p.S, hue: p.H, taken: new Date(p.t).toISOString().slice(0, 10) }; }) }; }) };
    IDX.photos.reduce(function (p, ph) { return p.then(function () { return K.get('d:' + ph.n); }).then(function (b) { return b && b.arrayBuffer(); }).then(function (ab) { if (ab) files.push({ name: 'img/' + ph.n + '.jpg', data: new Uint8Array(ab) }); i++; if (i % 8 === 0) progress('making the bundle · ' + i + ' of ' + n, i / n); return tick(); }); }, Promise.resolve()).then(function () {
      files.unshift({ name: 'index.json', data: new TextEncoder().encode(JSON.stringify(manifest, null, 1)) });
      var blob = zip(files), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'ii-archive-bundle.zip'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      progressEnd('bundle saved · ' + n + ' photos');
    });
  }

  /* ---------- start: load the library from this device, then look again in the kept folder ---------- */
  function start() {
    K.get('index').then(function (x) { if (x && x.photos) IDX = x; return K.get('dir'); }).then(function (h) { dirHandle = h || null; return rebuild(); }).then(function () {
      ready = true; tuneRows();
      if (dirHandle && dirHandle.queryPermission) dirHandle.queryPermission({ mode: 'read' }).then(function (p) { if (p === 'granted') rescan(); });
    });
    document.addEventListener('visibilitychange', function () { if (!document.hidden && dirHandle && dirHandle.queryPermission && !busy) dirHandle.queryPermission({ mode: 'read' }).then(function (p) { if (p === 'granted') rescan(); }); });
  }
  GJ.iiLib = { say: say, progress: progress, progressEnd: progressEnd, rebuildNow: function () { return rebuild(); }, capture: captureSource, items: function () { return IDX.photos; }, ingest: ingest, fromInput: fromInput, loadSample: loadSample, present: present, rescan: rescan, state: function () { return { ready: ready, busy: busy, photos: IDX.photos.length, films: films.length, sample: sampleMode, kept: !!dirHandle }; }, clear: clearAll, exportBundle: exportBundle, index: function () { return IDX; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})(window);
