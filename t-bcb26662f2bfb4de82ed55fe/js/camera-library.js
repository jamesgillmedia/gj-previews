/* ii camera · sessions and the library.
   Sessions are kept on this phone only: the index in localStorage, the originals and their small thumbnails in IndexedDB (GJ.keep).
   The library is the Archive itself (the archival archive): sessions are fed in as films, captures as frames. Nav, layout, feel and
   players are the Archive's own — nothing is restyled. The sheets it draws from are made here, on the device. Nothing is uploaded, ever.
   The originals are never touched: rename, delete and export work on the index and on copies. GJ.camStore · GJ.camUI · GJ.camLib */
(function (G) {
  'use strict';
  var GJ = G.GJ, html = document.documentElement, store = GJ.store;
  function hap(k) { try { GJ.haptic[k](); } catch (e) {} }
  function say(t, ms) { if (GJ.mark && GJ.mark.say) GJ.mark.say(t, ms || 1800); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var IDX = 'ii-camera-sessions', S = { v: 1, num: 0, sessions: [] };
  try { var s0 = JSON.parse(localStorage.getItem(IDX) || 'null'); if (s0 && s0.sessions) S = s0; } catch (e) {}
  function save() { try { localStorage.setItem(IDX, JSON.stringify(S)); } catch (e) {} }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function when(t) { var d = new Date(t); return d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' }).toLowerCase() + ' · ' + d.toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' }).toLowerCase(); }
  function clock(sec) { sec = Math.round(sec || 0); return Math.floor(sec / 60) + ':' + pad(sec % 60); }
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}

  /* ---------- the store ---------- */
  var urls = {}, clipUrls = {};
  var CS = G.GJ.camStore = {
    all: function () { return S.sessions; },
    gap: function () { var t = {}; try { t = JSON.parse(localStorage.getItem('ii-camera-tune') || '{}'); } catch (e) {} return (t.gapMin || 30) * 60000; },
    current: function (make) {   // the session you are shooting in: a new one after a quiet gap (Tune → Archive), named by its time until you rename it
      var c = S.sessions[0];
      if (c && Date.now() - c.end < CS.gap()) return c;
      if (!make) return null;
      c = { id: 's' + Date.now(), name: 'session · ' + when(Date.now()), at: Date.now(), end: Date.now(), items: [] };
      S.sessions.unshift(c); save(); return c;
    },
    add: function (it, blob, thumb) {   // saved the moment it is taken
      var c = CS.current(true); it.num = ++S.num; it.id = 'c' + Date.now() + '-' + it.num; it.name = it.name || (it.kind === 'video' ? 'clip ' : 'still ') + pad(c.items.length + 1);
      c.items.push(it); c.end = Date.now(); save();
      if (GJ.keep) { GJ.keep.put('iicam:b:' + it.id, blob); if (thumb) GJ.keep.put('iicam:t:' + it.id, thumb); }
      urls[it.id + 't'] = thumb ? URL.createObjectURL(thumb) : ''; stale = true; return it;
    },
    item: function (id) { for (var i = 0; i < S.sessions.length; i++) { var it = S.sessions[i].items.filter(function (x) { return x.id === id; })[0]; if (it) return it; } return null; },
    sessionOf: function (id) { return S.sessions.filter(function (s) { return s.items.some(function (x) { return x.id === id; }); })[0] || null; },
    last: function () { var s = S.sessions.filter(function (x) { return x.items.length; })[0]; return s ? s.items[s.items.length - 1] : null; },
    count: function () { return S.sessions.reduce(function (n, s) { return n + s.items.length; }, 0); },
    blob: function (id) { return GJ.keep ? GJ.keep.get('iicam:b:' + id) : Promise.resolve(null); },
    thumbBlob: function (id) { return GJ.keep ? GJ.keep.get('iicam:t:' + id) : Promise.resolve(null); },
    thumbUrl: function (id) { if (urls[id + 't']) return Promise.resolve(urls[id + 't']); return CS.thumbBlob(id).then(function (b) { return b ? (urls[id + 't'] = URL.createObjectURL(b)) : ''; }); },
    rename: function (id, name, isSession) { name = String(name || '').trim().slice(0, 60); if (!name) return false; var o = isSession ? S.sessions.filter(function (s) { return s.id === id; })[0] : CS.item(id); if (!o) return false; o.name = name; save(); stale = true; return true; },
    remove: function (id, isSession) {   // an index entry and its own files, nothing else
      var list = isSession ? S.sessions.filter(function (s) { return s.id === id; }) : [CS.sessionOf(id)];
      if (!list[0]) return;
      if (isSession) { list[0].items.forEach(function (it) { drop(it.id); }); S.sessions = S.sessions.filter(function (s) { return s.id !== id; }); }
      else { var s = list[0]; drop(id); s.items = s.items.filter(function (x) { return x.id !== id; }); if (!s.items.length) S.sessions = S.sessions.filter(function (q) { return q !== s; }); }
      save(); stale = true;
    },
    changed: function () { stale = true; }
  };
  function drop(id) { if (GJ.keep) { GJ.keep.del('iicam:b:' + id); GJ.keep.del('iicam:t:' + id); } try { URL.revokeObjectURL(urls[id + 't']); URL.revokeObjectURL(urls[id + 'b']); URL.revokeObjectURL(clipUrls[id]); } catch (e) {} delete urls[id + 't']; delete urls[id + 'b']; delete clipUrls[id]; }
  var stale = true;

  /* ---------- small sheets: a text prompt, a confirm, a plain list ---------- */
  var ui = document.createElement('div'); ui.id = 'iimodal'; ui.hidden = true; document.body.appendChild(ui);
  function close(v) { ui.hidden = true; ui.innerHTML = ''; var f = ui._done; ui._done = null; if (f) f(v); }
  ui.addEventListener('click', function (e) { if (e.target === ui) close(null); });
  GJ.camUI = {
    prompt: function (title, value, hint) { return new Promise(function (ok) {
      ui.innerHTML = '<div class="mo-card"><b class="jul">' + esc(title) + '</b><input type="text" maxlength="60" value="' + esc(value) + '" aria-label="' + esc(title) + '" autocomplete="off" autocapitalize="off" spellcheck="false">' + (hint ? '<p>' + esc(hint) + '</p>' : '') + '<div class="mo-acts"><button data-r="x">cancel</button><button data-r="ok" class="on">save</button></div></div>';
      ui.hidden = false; ui._done = ok; var inp = ui.querySelector('input'); setTimeout(function () { inp.focus(); inp.select(); }, 60);
      ui.querySelector('[data-r="ok"]').onclick = function () { close(inp.value); }; ui.querySelector('[data-r="x"]').onclick = function () { close(null); };
      inp.onkeydown = function (e) { if (e.key === 'Enter') close(inp.value); if (e.key === 'Escape') close(null); }; }); },
    confirm: function (title, text, yes) { return new Promise(function (ok) {
      ui.innerHTML = '<div class="mo-card"><b class="jul">' + esc(title) + '</b><p>' + esc(text) + '</p><div class="mo-acts"><button data-r="x">cancel</button><button data-r="ok" class="danger">' + esc(yes || 'delete') + '</button></div></div>';
      ui.hidden = false; ui._done = ok; ui.querySelector('[data-r="ok"]').onclick = function () { close(true); }; ui.querySelector('[data-r="x"]').onclick = function () { close(false); }; }); },
    choose: function (title, rows) { return new Promise(function (ok) {
      ui.innerHTML = '<div class="mo-card"><b class="jul">' + esc(title) + '</b><div class="mo-list">' + rows.map(function (r, i) { return '<button data-i="' + i + '">' + esc(r) + '</button>'; }).join('') + '</div><div class="mo-acts"><button data-r="x">cancel</button></div></div>';
      ui.hidden = false; ui._done = ok; ui.querySelector('.mo-list').onclick = function (e) { var b = e.target.closest('button'); if (b) close(+b.dataset.i); }; ui.querySelector('[data-r="x"]').onclick = function () { close(null); }; }); },
    close: function () { close(null); }
  };

  /* ---------- export: the share sheet where the phone has one, else a download ---------- */
  function fileName(it, mark, mime) { var ext = /mp4/.test(mime) ? 'mp4' : /webm/.test(mime) ? 'webm' : /png/.test(mime) ? 'png' : 'jpg'; return String(it.name).replace(/[^\w\- ·]+/g, '').replace(/\s+/g, '-').toLowerCase() + (mark ? '-mark' : '') + '.' + ext; }
  function watermark(blob) {   // the Mark at the corner of the exported copy only (Tune → Archive); the kept original never changes
    return new Promise(function (ok) {
      var im = new Image(), u = URL.createObjectURL(blob);
      im.onload = function () {
        var cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight; var g = cv.getContext('2d'); g.drawImage(im, 0, 0); URL.revokeObjectURL(u);
        var px = Math.round(cv.width * .045), fnt = '700 ' + px + 'px Syl, "Noto Sans Canadian Aboriginal", sans-serif';
        function done() { cv.toBlob(function (b) { ok(b || blob); }, 'image/jpeg', .95); }
        (document.fonts && document.fonts.load ? document.fonts.load(fnt, 'ᑕᐣᓯ') : Promise.resolve()).then(function () { g.font = fnt; g.textAlign = 'right'; g.textBaseline = 'alphabetic'; g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = px * .3; g.fillStyle = 'rgba(232,228,220,.72)'; g.fillText('ᑕᐣᓯ', cv.width - px * .8, cv.height - px * .8); g.shadowBlur = 0; done(); }, done);
      };
      im.onerror = function () { ok(blob); }; im.src = u;
    });
  }
  function deliver(files) {
    try { if (navigator.canShare && navigator.canShare({ files: files }) && navigator.share) return navigator.share({ files: files, title: 'ii' }).then(function () { return 'shared'; }, function (e) { return e && e.name === 'AbortError' ? 'cancelled' : download(files); }); } catch (e) {}
    return Promise.resolve(download(files));
  }
  function download(files) { files.forEach(function (f, i) { setTimeout(function () { var a = document.createElement('a'), u = URL.createObjectURL(f); a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); URL.revokeObjectURL(u); }, 4000); }, i * 350); }); return 'downloaded'; }
  function fileFor(it, mark) {
    return CS.blob(it.id).then(function (b) {
      if (!b) return null; var m = mark && it.kind === 'photo' && store.get().camMark !== false;
      return (m ? watermark(b) : Promise.resolve(b)).then(function (o) { return new File([o], fileName(it, m, o.type || it.mime || ''), { type: o.type || it.mime || 'application/octet-stream' }); });
    });
  }
  CS.exportItem = function (id, mark) { var it = CS.item(id); if (!it) return Promise.resolve('gone'); return fileFor(it, mark).then(function (f) { if (!f) { say('that capture is no longer on this phone', 2000); return 'gone'; } return deliver([f]); }).then(function (r) { if (r !== 'cancelled') say(r === 'shared' ? 'shared' : 'saved to your downloads', 1600); return r; }); };
  CS.exportSession = function (sid) { var s = S.sessions.filter(function (x) { return x.id === sid; })[0]; if (!s) return Promise.resolve('gone'); return Promise.all(s.items.map(function (it) { return fileFor(it, false); })).then(function (fs) { fs = fs.filter(Boolean); return fs.length ? deliver(fs) : 'gone'; }).then(function (r) { if (r !== 'cancelled') say(r === 'shared' ? 'shared' : 'saved to your downloads', 1600); return r; }); };

  /* ---------- the viewer: the original, full size ---------- */
  var vw = document.createElement('div'); vw.id = 'iicamview'; vw.hidden = true; vw.innerHTML = '<div class="cv-media"></div><button type="button" class="cv-x" aria-label="close">done</button><p class="cv-cap"></p>'; document.body.appendChild(vw);
  function closeView() { vw.hidden = true; vw.querySelector('.cv-media').innerHTML = ''; }
  vw.querySelector('.cv-x').onclick = closeView;
  function openView(id) {
    var it = CS.item(id); if (!it) return; CS.blob(id).then(function (b) { if (!b) { say('that capture is no longer on this phone', 2000); return; }
      var u = urls[id + 'b'] || (urls[id + 'b'] = URL.createObjectURL(b)), m = vw.querySelector('.cv-media');
      if (it.kind === 'video' && GJ.camScope && GJ.camScope.play) {
        return CS.thumbUrl(it.id).then(function (poster) {
          GJ.camScope.play([{ id: it.id, src: u, poster: poster || '', title: it.name, dur: it.dur || 0, ar: (it.w && it.h) ? (it.w / it.h) : (3 / 4) }], 0);
          hap('commit');
        });
      }
      m.innerHTML = '<img src="' + u + '" alt="' + esc(it.name) + '">';
      vw.querySelector('.cv-cap').textContent = it.name + ' · ' + when(it.at) + ' · ' + it.w + '×' + it.h + (it.dur ? ' · ' + clock(it.dur) : '') + ' · ' + (it.set || '35') + ' · ' + it.zoom.toFixed(1) + '×' + (it.ev ? ' · ' + (it.ev > 0 ? '+' : '') + it.ev.toFixed(1) + ' ev' : '');
      vw.hidden = false; hap('commit'); });
  }


  /* ---------- the library: the Archive itself, fed with sessions as films ---------- */
  var num2id = {}, fromCam = false, camMode = false, hooked = false, building = null;
  function thumbImg(id) { return CS.thumbBlob(id).then(function (b) { return new Promise(function (ok) { if (!b) return ok(null); var im = new Image(), u = URL.createObjectURL(b); im.onload = function () { URL.revokeObjectURL(u); ok(im); }; im.onerror = function () { ok(null); }; im.src = u; }); }); }
  var CW1 = 90, CH1 = 120, CW2 = 270, CH2 = 360, COLS1 = 8, COLS2 = 6;
  function sheetFor(s) {
    return Promise.all(s.items.map(function (it) { return thumbImg(it.id); })).then(function (ims) {
      function mk(cw, ch, cols) { var rows = Math.max(1, Math.ceil(ims.length / cols)), cv = document.createElement('canvas'); cv.width = cw * cols; cv.height = ch * rows; var g = cv.getContext('2d'); g.fillStyle = '#080405'; g.fillRect(0, 0, cv.width, cv.height); g.imageSmoothingQuality = 'high';
        ims.forEach(function (im, k) { if (im) g.drawImage(im, (k % cols) * cw, Math.floor(k / cols) * ch, cw, ch); }); return new Promise(function (ok) { cv.toBlob(function (b) { ok(URL.createObjectURL(b)); }, 'image/jpeg', .84); }); }
      return Promise.all([mk(CW1, CH1, COLS1), mk(CW2, CH2, COLS2)]);
    });
  }
  var sheetUrls = {};
  function clipFor(i, fr) {
    var id = num2id[fr && fr.id], it = id && CS.item(id);
    if (!it || it.kind !== 'video') return null;
    if (clipUrls[id]) return clipUrls[id];
    return CS.blob(id).then(function (b) { if (!b) return null; return (clipUrls[id] = URL.createObjectURL(b)); });
  }
  function ensurePlayers() {
    var p = (GJ.lazy && GJ.lazy.room) ? GJ.lazy.room('archive') : Promise.resolve();
    return Promise.resolve(p).then(function () { return GJ.lazy && GJ.lazy.load ? GJ.lazy.load('aplayer') : Promise.resolve(); });
  }
  function data() {
    var ss = S.sessions.filter(function (s) { return s.items.length; }), sets = [], films = [], zl = ['35', '2×', '3×', '4×+'], n = 0; num2id = {};
    ss.forEach(function (s) { s.items.forEach(function (it) { if (sets.indexOf(it.set || '35') < 0) sets.push(it.set || '35'); }); });
    function L(i) { return String.fromCharCode(97 + Math.min(i, 25)); }
    ss.forEach(function (s) { var fr = s.items.map(function (it) { num2id[it.num] = it.id; n++; var z = it.zoom < 1.6 ? 0 : it.zoom < 2.6 ? 1 : it.zoom < 3.6 ? 2 : 3;
      return [it.num, it.name, L(it.kind === 'video' ? 1 : 0), L(sets.indexOf(it.set || '35')), L(z)]; });
      films.push({ slug: s.id, title: s.name, meta: when(s.at) + ' · ' + s.items.length + (s.items.length === 1 ? ' capture' : ' captures'), w: CW2, h: CH2, a1: { cols: COLS1, cw: CW1, ch: CH1 }, a2: { cols: COLS2, cw: CW2, ch: CH2 }, frames: fr, sid: s.id }); });
    return { note: 'ii red · sessions', count: Math.max(S.num, n), vocab: { light: ['photo', 'video'], colour: sets.slice(0, 26), motion: zl }, films: films };
  }
  function hookArchive() {
    if (hooked || !GJ.rooms || !GJ.rooms.archive) return;
    hooked = true;
    var R = GJ.rooms.archive, leave0 = R.leave, enter0 = R.enter;
    R.leave = function () {
      leave0();
      if (GJ.aplayer && GJ.aplayer.isOn && GJ.aplayer.isOn()) GJ.aplayer.close();
      if (GJ.camScope && GJ.camScope.isOn && GJ.camScope.isOn()) GJ.camScope.close();
      if (fromCam) { fromCam = false; setTimeout(function () { if (GJ.camera && !GJ.app.room) GJ.camera.open(); }, 60); }
    };
    R.enter = function () {
      if (!fromCam && camMode) restorePublic();
      enter0();
    };
  }
  function restorePublic() {
    if (!camMode || !GJ.archive || !GJ.archive.feed || !G.GJ_INDEX) { camMode = false; return; }
    camMode = false;
    GJ.archive.feed(G.GJ_INDEX, { beyond: G.GJ_BEYOND || null, rkey: 'gj-review', aspect: 9 / 16, sheetSrc: null, clipFor: null, words: null, axes: ['light', 'colour', 'motion'] });
  }
  function feedSessions() {
    var ss = S.sessions.filter(function (s) { return s.items.length; });
    if (!ss.length || !GJ.archive || !GJ.archive.feed) return Promise.resolve(null);
    return Promise.all(ss.map(sheetFor)).then(function (sh) {
      Object.keys(sheetUrls).forEach(function (k) { sheetUrls[k].forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} }); }); sheetUrls = {};
      ss.forEach(function (s, k) { sheetUrls[s.id] = sh[k]; });
      camMode = true;
      GJ.archive.feed(data(), {
        sheetSrc: function (fl, tier) { var u = sheetUrls[fl.slug]; return u ? u[tier === 2 ? 1 : 0] : ''; },
        clipFor: clipFor,
        rkey: 'ii-camera-review',
        aspect: 4 / 3,
        beyond: null,
        words: { meta: function (d, n) { return d.films.length + ' films · ' + n.toLocaleString('en-US') + ' frames · pinch to come close'; } }
      });
      if (GJ.aplayer && GJ.aplayer.use) GJ.aplayer.use(GJ.archive, 'archive');
      return GJ.archive;
    });
  }
  function clipsIn(film) {
    if (!film || !GJ.archive) return Promise.resolve([]);
    var A = GJ.archive, out = [], i, fr, id, it, p;
    for (i = 0; i < film.length; i++) {
      fr = A.label(film[i]); id = fr && num2id[fr.id]; it = id && CS.item(id);
      if (it && it.kind === 'video') out.push({ it: it, i: film[i] });
    }
    return Promise.all(out.map(function (row) {
      return Promise.resolve(clipFor(row.i, A.label(row.i))).then(function (src) {
        if (!src) return null;
        var it = row.it;
        return CS.thumbUrl(it.id).then(function (poster) {
          return { id: it.id, src: src, poster: poster || '', title: it.name, dur: it.dur || 0, ar: (it.w && it.h) ? (it.w / it.h) : (3 / 4), frame: row.i };
        });
      });
    })).then(function (xs) { return xs.filter(Boolean); });
  }
  function playSet(at, present) {
    return ensurePlayers().then(function () {
      hookArchive();
      var A = GJ.archive; if (!A) return false;
      var i = at == null ? A.state().focus : at, film = A.filmOfFrame(i), title = A.state().title || '';
      return clipsIn(film).then(function (clips) {
        var start = 0, k, want;
        if (clips.length) {
          want = num2id[A.label(i) && A.label(i).id];
          for (k = 0; k < clips.length; k++) if (clips[k].id === want || clips[k].frame === i) { start = k; break; }
          if (GJ.camScope && GJ.camScope.play) { GJ.camScope.play(clips, start); return true; }
        }
        if (!GJ.aplayer) return false;
        GJ.aplayer.use(A, 'archive');
        GJ.aplayer.play(film, title, Math.max(0, film.indexOf(i)), present);
        return true;
      });
    });
  }
  function open(opts) {
    if (!CS.count()) { say('nothing here yet · take a photo or hold to film', 2200); return; }
    fromCam = !!(opts && opts.fromCam);
    if (building) return building;
    building = ensurePlayers().then(function () {
      hookArchive();
      return feedSessions();
    }).then(function (A) {
      building = null; stale = false; if (!A) return;
      if (GJ.app.room !== 'archive') GJ.app.enter('archive');
      else { var R = GJ.rooms.archive; if (R && R.enter) R.enter(); }
      if (opts && opts.focusLast) {
        var last = CS.last(); if (last && A) { var st = A.state(); for (var i = 0; i < st.n; i++) if (num2id[A.label(i).id] === last.id) { A.focus(i); break; } }
      }
    }, function () { building = null; });
    return building;
  }
  function sessionsSheet() {
    var rows = S.sessions.filter(function (s) { return s.items.length; });
    ui.innerHTML = '<div class="mo-card mo-wide"><b class="jul">sessions</b><div class="mo-ses">' + rows.map(function (s) { return '<div class="mo-row" data-s="' + s.id + '"><button class="mo-go" data-r="go"><i>' + esc(s.name) + '</i><span>' + esc(when(s.at)) + ' · ' + s.items.length + '</span></button><button data-r="rn" aria-label="rename">rename</button><button data-r="ex" aria-label="export">export</button><button data-r="rm" class="danger" aria-label="delete">delete</button></div>'; }).join('') + '</div><div class="mo-acts"><button data-r="x" class="on">done</button></div></div>';
    ui.hidden = false; ui._done = null;
    ui.onclick = function (e) {
      if (e.target === ui) { close(null); return; } var b = e.target.closest('button'); if (!b) return; var row = b.closest('.mo-row'), sid = row && row.dataset.s, r = b.dataset.r;
      if (r === 'x') close(null);
      if (r === 'go') { close(null); var k = rows.findIndex(function (s) { return s.id === sid; }), fi = 0; for (var q = 0; q < k; q++) fi += rows[q].items.length; if (GJ.archive) { if (GJ.archive.isOpen() != null) GJ.archive.close(); GJ.archive.focus(fi); } }
      if (r === 'rn') { var s = S.sessions.filter(function (x) { return x.id === sid; })[0]; GJ.camUI.prompt('rename session', s.name).then(function (v) { if (v != null && CS.rename(sid, v, true)) { hap('commit'); if (camMode) feedSessions(); } sessionsSheet(); }); }
      if (r === 'ex') { CS.exportSession(sid); }
      if (r === 'rm') { var s2 = S.sessions.filter(function (x) { return x.id === sid; })[0]; GJ.camUI.confirm('delete this session?', '"' + s2.name + '" and its ' + s2.items.length + (s2.items.length === 1 ? ' capture' : ' captures') + ' will be removed from this phone. This can’t be undone.').then(function (y) { if (y) { CS.remove(sid, true); hap('commit'); if (camMode) feedSessions(); } if (CS.count()) sessionsSheet(); }); }
    };
  }
  function exportChoice(it) {
    if (it.kind === 'video' || store.get().camMark === false) { CS.exportItem(it.id, false); return; }
    GJ.camUI.choose('export', ['the original, untouched', 'with the Mark (water mark)']).then(function (i) { if (i != null) CS.exportItem(it.id, i === 1); });
  }
  function noteLine(it) { var s = CS.sessionOf(it.id); return 'capture · ' + it.name + ' · ' + when(it.at) + ' · ' + (s ? s.name : '') + ' · ' + (it.set || '35') + ' · 35 mm ' + it.zoom.toFixed(1) + '×'; }
  function noteSheet(it) {
    var latest = GJ.notes && GJ.notes.latest && GJ.notes.latest(); if (!GJ.notes) return;
    GJ.camUI.choose('add to Notes', ['a new note'].concat(latest && latest.title !== 'empty' ? ['add to the latest note · ' + latest.title] : [])).then(function (i) { if (i == null) return; if (i === 0) GJ.notes.add(noteLine(it)); else GJ.notes.attach(noteLine(it)); hap('commit'); say('added to Notes', 1600); });
  }
  GJ.camLib = { open: open, stale: function () { stale = true; }, view: openView, play: playSet, sessions: sessionsSheet, exportChoice: exportChoice, note: noteSheet, state: function () { return GJ.archive && camMode ? GJ.archive.state() : null; }, api: function () { return camMode ? GJ.archive : null; } };
  if (GJ.app && GJ.app.closeAny) { var c0 = GJ.app.closeAny; GJ.app.closeAny = function () { if (!ui.hidden) { close(null); return true; } if (GJ.camScope && GJ.camScope.isOn && GJ.camScope.isOn()) { GJ.camScope.close(); return true; } if (GJ.aplayer && GJ.aplayer.isOn && GJ.aplayer.isOn()) { GJ.aplayer.close(); return true; } if (!vw.hidden) { closeView(); return true; } return c0.apply(this, arguments); }; }

})(window);
