/* ii archive · the simple shell on top of the ii Archive (shell 0.2). The Archive itself is ii's own and is not restyled here.
   This file adds: the one Add (photos, videos, a zip from Files), a quiet optional naming step, zip + manifest.json import, clips cut into frames,
   intake from other apps on this origin (sendToArchive), the capture disc, and the glow slider in Tune. All on this device: no server, no upload, no AI. */
(function (G) {
  'use strict';
  var GJ = G.GJ, L = GJ && GJ.iiLib; if (!L) return;
  var $ = function (id) { return document.getElementById(id); }, html = document.documentElement;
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
  function u8str(u8) { try { return new TextDecoder('utf-8').decode(u8); } catch (e) { var t = ''; for (var i = 0; i < u8.length; i++) t += String.fromCharCode(u8[i]); return t; } }
  function pick(o, keys) { for (var i = 0; i < keys.length; i++) { var v = o[keys[i]]; if (v != null && v !== '') return v; } return ''; }
  function tagList(v) { return Array.isArray(v) ? v.map(String) : v ? String(v).split(',').map(function (x) { return x.trim(); }).filter(Boolean) : []; }
  function credStr(v) { if (!v) return ''; if (typeof v === 'string') return v; if (Array.isArray(v)) return v.map(credStr).join(' · '); return Object.keys(v).map(function (k) { return k + ' ' + credStr(v[k]); }).join(' · '); }
  function parseManifest(txt) {
    var j = JSON.parse(txt), list = Array.isArray(j) ? j : (j.items || j.entries || j.stills || j.images || j.files || []), def = Array.isArray(j) ? {} : j;
    if (!Array.isArray(list) && typeof list === 'object') list = Object.keys(list).map(function (k) { var o = list[k]; o.file = o.file || k; return o; });
    return { def: def, list: list };
  }
  function slug(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^A-Za-z0-9]+/).filter(Boolean).map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join(''); }   // keeps the casing you typed after each word's first letter
  function extras(it) { return [it.sequence ? 'Seq' + slug(it.sequence) : '', it.shot ? 'Shot' + slug(it.shot) : '', it.timecode ? 'TC' + slug(it.timecode) : ''].filter(Boolean); }

  var G_ = G, JUNK = /(^|\/)(__MACOSX|\.DS_Store|\._|\.)/, IMGRE = /\.(jpe?g|png|webp|gif|avif|heic|heif|mp4|webm|mov|m4v)$/i;
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  var say = L.say;

  /* ---------- settings (this folder's own storage) ---------- */
  var S = { artist: 'GillJames', glow: .6 };
  try { var s0 = JSON.parse(localStorage.getItem('ii-archive-shell') || 'null'); if (s0) { if (s0.artist) S.artist = s0.artist; if (typeof s0.glow === 'number') S.glow = clamp(s0.glow, 0, 1); } } catch (e) {}
  function saveS() { try { localStorage.setItem('ii-archive-shell', JSON.stringify(S)); } catch (e) {} html.style.setProperty('--iia-glow', S.glow); }
  saveS();

  /* ---------- the naming engine: GillJames_Title_Series_YYYY-MM_Medium_## (your casing kept; never invented) ---------- */
  function baseOf(o) { var p = [slug(S.artist), slug(o.title), slug(o.series), (o.date || '').slice(0, 7), slug(o.medium)].filter(Boolean); if (!o.title && !o.series && !o.medium) p.splice(slug(S.artist) ? 1 : 0, 0, 'Untitled'); return p.concat(extras(o)).join('_'); }
  var seqUsed = null;
  function seqInit() { seqUsed = {}; L.items().forEach(function (p) { if (p.x && p.x.base) seqUsed[p.x.base] = Math.max(seqUsed[p.x.base] || 0, p.x.seq || 0); }); }
  function nextSeq(b) { if (!seqUsed) seqInit(); return seqUsed[b] = (seqUsed[b] || 0) + 1; }
  function extOf(f, vid) { var m = /\.([A-Za-z0-9]+)$/.exec(f.name || ''); if (vid) return '.jpg'; return m ? '.' + m[1].toLowerCase().replace('jpeg', 'jpg') : '.jpg'; }
  function named(e, o) {   // e: entry {file,...}; o: fields -> sets e.name, e.fn, e.extra
    var b = baseOf(o), n = nextSeq(b), nm = [o.title || 'Untitled', o.series, o.sequence ? 'seq ' + o.sequence : '', o.shot ? 'shot ' + o.shot : '', o.timecode || '', (o.date || '').slice(0, 7), o.medium, pad2(n)].filter(Boolean).join(' · ');
    e.name = nm; e.fn = (o.fileBase ? o.fileBase : b + '_' + pad2(n)) + (o.ext || extOf(e.file));
    e.extra = { base: b, seq: n, title: o.title || '', series: o.series || '', medium: o.medium || '', date: o.date || '', sequence: o.sequence || '', shot: o.shot || '', timecode: o.timecode || '', credits: o.credits || '', tags: o.tags || [], source: o.source || '', category: o.category || '', kind: o.kind || 'image' };
    return e;
  }

  /* ---------- clips become films: frames sampled from the clip, on this device ---------- */
  function clipFrames(file, n) {
    return new Promise(function (ok) {
      var v = document.createElement('video'), u = URL.createObjectURL(file), out = [], k = 0, T = [], dead = false; v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none'; document.body.appendChild(v); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
      function fin() { if (dead) return; dead = true; clearTimeout(guard); try { v.pause(); v.remove(); } catch (e) {} URL.revokeObjectURL(u); try { v.removeAttribute('src'); v.load(); } catch (e) {} ok({ frames: out, dur: isFinite(v.duration) ? v.duration : 0 }); }
      var guard = setTimeout(fin, 25000);
      function seek() { if (k >= T.length) return fin(); try { v.currentTime = T[k]; } catch (e) { fin(); } }
      v.onloadeddata = function () { try { var pp = v.play(); if (pp && pp.then) pp.then(function () { try { v.pause(); } catch (e) {} }, function () {}); } catch (e) {}   /* photo blender clips: WebKit draws black frames until the video has played once */
        var d = isFinite(v.duration) && v.duration > 0 ? v.duration : 1, c = Math.max(1, Math.min(n || 12, Math.round(d * 2))); for (var i = 0; i < c; i++) T.push(Math.min(d - .05, (i + .5) / c * d)); seek(); };
      v.onseeked = function () { try { var c = document.createElement('canvas'), s = Math.min(1, 1600 / Math.max(v.videoWidth, v.videoHeight)); c.width = Math.round(v.videoWidth * s); c.height = Math.round(v.videoHeight * s); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); c.toBlob(function (b) { if (b) out.push(b); k++; seek(); }, 'image/jpeg', .86); } catch (e) { k++; seek(); } };
      v.onerror = function () { fin(); }; v.src = u;
    });
  }

  /* ---------- turn what was picked into entries (zips opened, manifest read, clips cut into frames) ---------- */
  function classify(list) {
    list = list.filter(function (x) { return x.file && !JUNK.test('/' + (x.rel || x.file.name)); });
    var zips = list.filter(function (x) { return /\.zip$/i.test(x.file.name) || /zip/.test(x.file.type || ''); }), rest = list.filter(function (x) { return zips.indexOf(x) < 0; });
    return zips.reduce(function (p, z) { return p.then(function () { return unzip(z.file).then(function (o) { if (!o.length && !G.DecompressionStream) say('this zip needs a newer iOS · or add the photos themselves', 4000); rest = rest.concat(o); }, function () { say('could not open ' + z.file.name, 3000); }); }); }, Promise.resolve()).then(function () { return rest; });
  }
  function entriesFrom(rest, fields) {   // -> { entries, manifest:boolean }
    var mf = rest.filter(function (x) { return /\.json$/i.test(x.file.name); }), media = rest.filter(function (x) { return IMGRE.test(x.file.name) || /^(image|video)\//.test(x.file.type || ''); }), pm = mf.filter(function (x) { return /manifest/i.test(x.file.name); })[0] || mf[0];
    return (pm ? pm.file.text().then(function (t) { try { return parseManifest(t); } catch (e) { say('manifest.json could not be read · adding the pictures', 3000); return null; } }) : Promise.resolve(null)).then(function (M) {
      var byBase = {}, byRel = {}; media.forEach(function (x) { byBase[x.file.name.toLowerCase()] = x; byRel[String(x.rel || x.file.name).toLowerCase()] = x; });
      var used = {}, ents = [];
      function mk(x, m, d) {
        m = m || {}; d = d || {}; function f(keys) { var v = pick(m, keys); return v !== '' ? v : pick(d, keys); }
        var vid = isVideo(x.file), fb = String(pick(m, ['filename'])), o = { title: String(f(['title', 'Title'])), series: String(f(['series', 'Series'])), sequence: String(f(['sequence', 'Sequence', 'seq'])), shot: String(f(['shot', 'Shot'])), timecode: String(f(['timecode', 'Timecode', 'tc'])), date: String(f(['date', 'Date', 'taken', 'shot_date'])).slice(0, 10), medium: String(f(['medium', 'Medium'])), credits: credStr(f(['credits', 'Credits', 'credit'])), tags: tagList(pick(m, ['tags', 'Tags'])).concat(tagList(pick(d, ['tags', 'Tags']))).concat(m.hero === true || /^(true|yes|1)$/i.test(String(m.hero)) ? ['hero'] : []), source: 'bulk import', kind: vid ? 'video' : 'image', fileBase: /^[\w.\- ]+$/.test(fb) ? fb.replace(/\.(jpe?g|png|webp|heic|heif|gif|mp4|mov|webm)$/i, '') : '' };
        var e = { file: x.file, rel: x.rel || x.file.name, o: o, vid: vid }; if (!o.series && x.rel && x.rel.indexOf('/') > 0) o.series = x.rel.split('/').slice(-2)[0]; return e;
      }
      if (M) M.list.forEach(function (m) { var key = String(pick(m, ['file', 'filename', 'file_name', 'path', 'image', 'img', 'name'])), x = byRel[key.toLowerCase()] || byBase[key.split('/').pop().toLowerCase()]; if (!x) return; used[x.file.name + '|' + x.rel] = 1; ents.push(mk(x, m, M.def)); });
      media.forEach(function (x) { if (used[x.file.name + '|' + x.rel]) return; var e = mk(x, {}, M ? M.def : {}); if (!M && fields) { ['title', 'series', 'date', 'medium'].forEach(function (k) { if (fields[k]) e.o[k] = fields[k]; }); if (fields.tags) e.o.tags = fields.tags; e.o.source = 'picked'; } ents.push(e); });
      ents.sort(function (a, b) { return a.file.name < b.file.name ? -1 : 1; });
      return { ents: ents, manifest: !!M };
    });
  }
  function exifFill(ents) { return Promise.all(ents.map(function (e) { if (e.o.date || e.vid || !(/jpe?g/i.test(e.file.type) || /\.jpe?g$/i.test(e.file.name))) return null; return exifDate(e.file).then(function (d) { if (d) e.o.date = d; }); })); }
  function toItems(ents) {   // -> library items (clips cut into frames)
    var out = [], seqClip = 0;
    return ents.reduce(function (p, e) {
      return p.then(function () {
        if (!e.o.date) e.o.date = dayOf(e.file.lastModified);
        if (!e.vid) { var it = { file: e.file, rel: e.rel, grp: e.o.series || e.o.category || undefined, t: e.o.date && /^\d{4}-\d\d-\d\d/.test(e.o.date) ? Date.parse(e.o.date + 'T00:00:00') + (e.file.lastModified || 0) % 86400000 : undefined }; named(it, e.o); out.push(it); return; }
        L.progress('reading the clip on this device · ' + e.file.name, 0);
        return clipFrames(e.file, 12).then(function (r) {
          var title = e.o.title || String(e.file.name).replace(/\.[^.]+$/, ''), base = Date.parse((e.o.date || dayOf()) + 'T12:00:00') || Date.now(), grp = e.o.series || e.o.category || title;
          r.frames.forEach(function (b, i) { var o = Object.assign({}, e.o, { title: title + ' · frame ' + pad2(i + 1), series: e.o.series || '', medium: e.o.medium || 'Clip', kind: 'video' }), f = new File([b], 'frame-' + pad2(i + 1) + '.jpg', { type: 'image/jpeg', lastModified: base + i * 1000 }), it = { file: f, rel: grp + '/' + e.file.name + '/frame-' + pad2(i + 1), grp: grp, t: base + i * 1000, fp: 'clip|' + e.file.name + '|' + e.file.size + '|' + (e.file.lastModified || 0) + '|' + i }; named(it, Object.assign(o, { fileBase: '' })); out.push(it); });
          if (!r.frames.length) say('could not read ' + e.file.name + ' here', 3000);
        });
      });
    }, Promise.resolve()).then(function () { return out; });
  }
  function addEntries(ents) {
    return exifFill(ents).then(function () { return toItems(ents); }).then(function (items) { if (!items.length) { say('no pictures found there', 2400); return 0; } return L.ingest(items); });
  }

  /* ---------- the one Add: tapped directly, then (loose picks only) a quiet, optional naming sheet ---------- */
  var sheet = document.createElement('div'); sheet.id = 'iia-name'; sheet.className = 'hit';
  sheet.innerHTML = '<div class="nm-card"><b class="jul">name them</b><p class="nm-line" id="nm-count"></p>' +
    '<label>title<input id="nm-title" autocomplete="off" autocapitalize="words"></label><label>series<input id="nm-series" autocomplete="off" autocapitalize="words"></label>' +
    '<label>date<input id="nm-date" placeholder="yyyy-mm-dd · from the photo if blank" autocomplete="off" inputmode="numeric"></label><label>medium<input id="nm-medium" placeholder="film still, photograph…" autocomplete="off"></label>' +
    '<label>tags<input id="nm-tags" placeholder="comma separated" autocomplete="off"></label><p class="nm-line" id="nm-ex"></p>' +
    '<button type="button" class="nm-go" id="nm-go">add</button><button type="button" class="nm-skip" id="nm-skip">add without names</button></div>';
  document.body.appendChild(sheet);
  var pending = null;
  function openSheet(rest) { pending = rest; var n = rest.filter(function (x) { return /\.(jpe?g|png|webp|gif|avif|heic|heif|mp4|webm|mov|m4v)$/i.test(x.file.name) || /^(image|video)\//.test(x.file.type || ''); }).length; $('nm-count').textContent = n + (n === 1 ? ' file' : ' files') + ' · all optional · kept on this device'; ['nm-title', 'nm-series', 'nm-date', 'nm-medium', 'nm-tags'].forEach(function (i) { $(i).value = ''; }); preview(); sheet.classList.add('on'); }
  function fieldsNow() { return { title: $('nm-title').value.trim(), series: $('nm-series').value.trim(), date: $('nm-date').value.trim(), medium: $('nm-medium').value.trim(), tags: tagList($('nm-tags').value) }; }
  function preview() { var f = fieldsNow(); $('nm-ex').textContent = baseOf({ title: f.title, series: f.series, date: f.date || dayOf(), medium: f.medium }) + '_01'; }
  ['nm-title', 'nm-series', 'nm-date', 'nm-medium'].forEach(function (i) { $(i).addEventListener('input', preview); });
  function closeSheet() { sheet.classList.remove('on'); }
  function submit(withNames) {
    var rest = pending; pending = null; closeSheet(); if (!rest) return;
    entriesFrom(rest, withNames ? fieldsNow() : null).then(function (r) { return addEntries(r.ents); });
  }
  $('nm-go').onclick = function () { submit(true); }; $('nm-skip').onclick = function () { submit(false); };
  ['pointerdown', 'touchstart', 'touchmove'].forEach(function (t) { sheet.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });

  function add(list, how) {
    if (!list || !list.length) return;
    L.progress('opening what you chose…', 0);
    classify(list).then(function (rest) {
      if (!rest.length) { L.progressEnd('nothing readable there'); return; }
      var hasMf = rest.some(function (x) { return /\.json$/i.test(x.file.name); }), folder = how === 'folder' || rest.some(function (x) { return x.rel && x.rel.indexOf('/') > 0; }), fromZip = list.length !== rest.length || list.some(function (x) { return /\.zip$/i.test(x.file.name); });
      if (hasMf || folder || fromZip) return entriesFrom(rest, null).then(function (r) { return addEntries(r.ents); });
      L.progressEnd(''); openSheet(rest);
    });
  }

  /* ---------- intake from other apps on this origin: sendToArchive(blob, meta) lands here, named on arrival ---------- */
  var draining = false, again = false;
  function intakeDB() { return new Promise(function (ok) { try { var r = indexedDB.open('archive-intake', 1); r.onupgradeneeded = function () { if (!r.result.objectStoreNames.contains('queue')) r.result.createObjectStore('queue', { autoIncrement: true }); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { ok(null); }; } catch (e) { ok(null); } }); }
  function drain() {
    if (draining) { again = true; return Promise.resolve(); } draining = true;
    return intakeDB().then(function (db) {
      if (!db) return; return new Promise(function (ok) { var recs = [], t = db.transaction('queue', 'readonly'), c = t.objectStore('queue').openCursor(); c.onsuccess = function () { var cu = c.result; if (cu) { recs.push({ key: cu.key, v: cu.value }); cu.continue(); } }; t.oncomplete = function () { ok(recs); }; t.onerror = t.onabort = function () { ok([]); }; }).then(function (recs) {
        if (!recs.length) { db.close(); return; }
        var ents = recs.map(function (r) { var m = r.v.meta || {}, b = r.v.blob || new Blob([r.v.ab || new ArrayBuffer(0)], { type: r.v.type || '' }), vid = /^video\//.test(b.type || '') || m.duration > 0, ext = vid ? (/mp4/.test(b.type) ? '.mp4' : /quicktime/.test(b.type) ? '.mov' : '.webm') : (/png/.test(b.type) ? '.png' : '.jpg'), srcName = m.source ? String(m.source).replace(/^https?:\/\//, '').split(/[\/?#]/).filter(Boolean).slice(-1)[0] || 'Capture' : 'Capture';
          var tags = (m.tags || []).concat(['from:' + srcName]).concat(m.role ? [m.role] : []).concat(vid ? ['clip'] : []);
          return { file: new File([b], 'capture-' + r.key + ext, { type: b.type || '', lastModified: m.capturedAt || r.v.sent }), rel: 'capture-' + r.key + ext, vid: vid, o: { title: m.title || srcName, series: m.series || m.role || '', medium: m.medium || (vid ? 'Clip' : 'Capture'), date: dayOf(m.capturedAt || r.v.sent), tags: tags.filter(function (x, i, a) { return a.indexOf(x) === i; }), source: srcName, category: m.category || '', kind: vid ? 'video' : 'image' }, key: r.key }; });
        ents.forEach(function (e) { if (e.o.category) e.o.series = e.o.series; });
        return exifFill(ents).then(function () { return toItems(ents.map(function (e) { var x = e; x.o.series = e.o.category || e.o.series; return x; })); }).then(function (items) {
          items.forEach(function (it) { it.fp = it.fp || ('intake|' + it.rel + '|' + Date.now() + Math.random()); });
          return L.ingest(items);
        }).then(function (n) { if (!n) return; return new Promise(function (ok) { var t = db.transaction('queue', 'readwrite'), s = t.objectStore('queue'); recs.forEach(function (r) { s.delete(r.key); }); t.oncomplete = t.onerror = t.onabort = function () { ok(); }; }); });
      }).then(function () { try { db.close(); } catch (e) {} });
    }).catch(function () {}).then(function () { draining = false; if (again) { again = false; setTimeout(drain, 400); } });
  }
  try { var bc = new BroadcastChannel('archive-intake'); bc.onmessage = function () { if (L.state().busy) setTimeout(drain, 1200); else drain(); }; } catch (e) {}
  document.addEventListener('visibilitychange', function () { if (!document.hidden) drain(); });

  /* ---------- the capture disc: saves what you are looking at into this archive, named on arrival ---------- */
  var cap = document.createElement('button'); cap.id = 'iia-cap'; cap.type = 'button'; cap.setAttribute('aria-label', 'capture this view'); document.body.appendChild(cap);
  ['pointerdown', 'touchstart'].forEach(function (t) { cap.addEventListener(t, function (e) { e.stopPropagation(); cap.classList.add('down'); }, { passive: true }); });
  ['pointerup', 'pointercancel', 'pointerleave', 'touchend', 'touchcancel'].forEach(function (t) { cap.addEventListener(t, function () { cap.classList.remove('down'); }, { passive: true }); });
  cap.addEventListener('click', function (e) {
    e.stopPropagation();
    L.capture().then(function (c) {
      if (!c) { say('nothing to capture yet', 1800); return; }
      return createImageBitmap(c.blob).then(function (bm) { var cv = document.createElement('canvas'); cv.width = bm.width; cv.height = bm.height; cv.getContext('2d').drawImage(bm, 0, 0); if (bm.close) bm.close(); return new Promise(function (ok) { cv.toBlob(ok, 'image/png'); }); }).then(function (png) {
        if (!png) return; var now = Date.now(), f = new File([png], 'capture-' + now + '.png', { type: 'image/png', lastModified: now });
        return addEntries([{ file: f, rel: 'capture-' + now + '.png', vid: false, o: { title: c.open ? 'Detail' : 'View', series: 'Captures', medium: 'Screen capture', date: dayOf(now), tags: ['capture', c.open ? 'detail' : 'view', 'from:' + String(c.name).slice(0, 60)], source: 'archive', category: 'Archive Captures', kind: 'image' } }]).then(function () { say('captured', 1600); });
      });
    });
  });
  function capVis() { var empty = html.classList.contains('iia-empty'); cap.classList.toggle('off', empty || !L.state().photos); }
  setInterval(capVis, 600);

  /* ---------- Tune → Library: the glow slider (red mode), beside the Add rows ---------- */
  function glowRow() {
    var tune = $('tune'); if (!tune || tune.querySelector('[data-iia-glow]')) return !!(tune && tune.querySelector('[data-iia-glow]'));
    var anchor = tune.querySelector('[data-iia="n"]'); if (!anchor) return false;
    var d = document.createElement('div'); d.className = 'row'; d.dataset.iiaGlow = '1'; d.innerHTML = 'Glow · red mode<input type="range" min="0" max="1" step="0.01" aria-label="glow, red mode" id="iia-glow">';
    tune.insertBefore(d, anchor); var r = d.querySelector('input'); r.value = S.glow; r.addEventListener('input', function () { S.glow = clamp(+r.value, 0, 1); saveS(); });
    ['pointerdown', 'touchstart', 'touchmove'].forEach(function (t) { r.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });
    return true;
  }
  var gt = 0; (function wait() { if (!glowRow() && gt++ < 80) setTimeout(wait, 250); })();


  /* ---------- standalone: the archive is the app. If the Archive room is closed (the Mark tapped from the grid), the ii sky behind it has one star and
     a two-tap hint, which reads as stuck. So the room opens again by itself, a moment later. ---------- */
  var nullSince = 0, born = Date.now();
  setInterval(function () {
    try {
      var app = GJ.app; if (!app || app.room) { nullSince = 0; return; }
      if (Date.now() - born < 2500 || html.classList.contains('iia-drop')) return;
      var tools = ['picks', 'decide', 'aplayer', 'markup', 'about'].some(function (t) { return GJ[t] && GJ[t].isOpen && GJ[t].isOpen(); });
      if (tools || (app.tuneOpen && app.tuneOpen())) { nullSince = 0; return; }
      if (!nullSince) { nullSince = Date.now(); return; }
      if (Date.now() - nullSince > 700) { nullSince = 0; app.enter('archive', { noHistory: true }); }
    } catch (e) {}
  }, 300);

  GJ.iiShell = { add: add, drain: drain, settings: S, clipFrames: clipFrames, classify: classify, entriesFrom: entriesFrom, addEntries: addEntries, glow: function (v) { S.glow = clamp(v, 0, 1); saveS(); } };
  setTimeout(drain, 1200);
  if (/[?&]shared=/.test(location.search)) setTimeout(drain, 600);
})(window);
