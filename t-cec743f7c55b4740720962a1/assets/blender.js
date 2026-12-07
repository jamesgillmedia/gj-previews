/* photo blender · ii — built from /workspace/photo-blender/BRIEF.md on the ISO engine's visual language.
   Local only (ii tech): photos are picked from this phone, blended here, and saved into the ii Archive intake on this origin.
   Reduce Motion is never read: motion runs the same whatever the phone setting. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var root = document.documentElement;
  var KEY = 'ii.blender.';
  function get(k, d) { try { var v = localStorage.getItem(KEY + k); return v == null ? d : v; } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem(KEY + k, String(v)); } catch (e) {} }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* ================= state ================= */
  var S = {
    sources: [],               // {img, url, name, w, h}
    dial: 0,                   // 0..1 along the ring of sources
    frames: +get('frames', 2) || 2,
    layering: get('layering', 'plain'),
    motion: +get('motion', 0) || 0,
    mode: 'still',
    glow: clamp(+get('glow', .5), 0, 1),
    drift: 0, driftPhase: 0,
    ratio: 4 / 5
  };
  var COMP = { plain: 'source-over', burn: 'multiply', light: 'soft-light', deep: 'color-burn', overlay: 'overlay', screen: 'screen' };
  var LNAME = { plain: 'plain', burn: 'soft burn', light: 'soft light', deep: 'deep burn', overlay: 'overlay', screen: 'screen' };

  /* ================= looks ================= */
  function look() { return { b: root.getAttribute('data-base') || 'night', r: root.getAttribute('data-red') || '0', o: root.getAttribute('data-1br') || '0' }; }
  function saveLook() { var l = look(); try { localStorage.setItem(KEY + 'look', JSON.stringify(l)); } catch (e) {} }
  function setLook(part, v) {
    root.setAttribute(part, v); saveLook(); paintTune();
    var m = $('meta[name="theme-color"]'); if (m) m.setAttribute('content', getComputedStyle(root).getPropertyValue('--paper').trim());
    flecksPaint(); requestRender();
  }
  root.style.setProperty('--glow', S.glow);

  /* ================= paper flecks (paper only) ================= */
  var flecks = $('#flecks');
  function flecksPaint() {
    var dpr = Math.min(2, devicePixelRatio || 1), w = innerWidth, h = innerHeight;
    flecks.width = Math.round(w * dpr); flecks.height = Math.round(h * dpr); flecks.style.width = w + 'px'; flecks.style.height = h + 'px';
    var g = flecks.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    var l = look(), col = (l.r === '1' || l.o === '1') ? '208,80,80' : '208,152,154';
    var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (var i = 0; i < Math.round(w * h / 2600); i++) { var x = rnd() * w, y = rnd() * h, r = .4 + rnd() * 1.1; g.fillStyle = 'rgba(' + col + ',' + (.18 + rnd() * .35).toFixed(2) + ')'; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill(); }
  }

  /* ================= blend engine ================= */
  var cv = $('#blend'), cx = cv.getContext('2d');
  var oneCv = document.createElement('canvas'), oneCx = oneCv.getContext('2d', { willReadFrequently: true });
  var BAYER = (function () { var m = [], x, y, v, b, i; for (y = 0; y < 8; y++) for (x = 0; x < 8; x++) { v = 0; for (b = 0; b < 3; b++) { i = 4 >> b; v = v * 4 + ((x & i ? 1 : 0) ^ (y & i ? 1 : 0)) * 2 + (y & i ? 1 : 0); } m.push((v + .5) / 64); } return m; })();

  function mod(a, m) { return ((a % m) + m) % m; }
  function blendPos() { var n = S.sources.length; if (!n) return 0; return mod(S.dial + S.drift, 1) * n; }

  /* weights of each source at ring position p, kernel half-width = frames/2 (frames = 2 -> only the two neighbours) */
  function weights(p) {
    var n = S.sources.length, half = Math.max(1, S.frames / 2), w = [], sum = 0, k, d;
    for (k = 0; k < n; k++) { d = Math.abs(k - p); d = Math.min(d, n - d); w.push(Math.max(0, 1 - d / half)); sum += w[k]; }
    if (sum <= 0) { w[Math.round(p) % n] = 1; sum = 1; }
    return w.map(function (x) { return x / sum; });
  }

  function drawCover(g, im, W, H) {
    var iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height; if (!iw || !ih) return;
    var sc = Math.max(W / iw, H / ih), dw = iw * sc, dh = ih * sc;
    g.drawImage(im, (W - dw) / 2, (H - dh) / 2, dw, dh);
  }

  /* Render the live blend (and optionally its separate layers) into a canvas of W x H.
     opts: { onebit: bool, glow, layers: bool } -> returns [layerCanvases] when layers */
  function renderTo(target, W, H, opts) {
    opts = opts || {};
    var g = target.getContext('2d');
    if (target.width !== W || target.height !== H) { target.width = W; target.height = H; }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    var l = look(), paper = getComputedStyle(root).getPropertyValue('--paper').trim() || '#1D1D1F';
    g.fillStyle = paper; g.fillRect(0, 0, W, H);
    var n = S.sources.length; if (!n) return [];
    var p = blendPos(), w = weights(p), comp = COMP[S.layering] || 'source-over';
    // draw order: weakest first, so the strongest source is the base
    var order = w.map(function (x, k) { return k; }).filter(function (k) { return w[k] > .002; }).sort(function (a, b) { return w[a] - w[b]; });
    var layerOut = [], drawn = 0, acc = 0;
    order.forEach(function (k) {
      var wk = w[k];
      g.save();
      if (drawn === 0) { g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
      else if (comp === 'source-over') { g.globalAlpha = wk / (acc + wk); g.globalCompositeOperation = 'source-over'; }
      else { g.globalAlpha = clamp(wk / Math.max(wk, w[order[order.length - 1]]), 0, 1); g.globalCompositeOperation = comp; }
      drawCover(g, S.sources[k].img, W, H);
      g.restore();
      acc += wk; drawn++;
    });
    if (opts.layers) {
      order.slice().reverse().forEach(function (k) {
        var lc = document.createElement('canvas'); lc.width = W; lc.height = H; var lg = lc.getContext('2d');
        lg.fillStyle = paper; lg.fillRect(0, 0, W, H); drawCover(lg, S.sources[k].img, W, H);
        layerOut.push({ k: k, canvas: lc, weight: w[k] });
      });
    }
    if (opts.onebit) dither1bit(target, W, H, opts.glow == null ? S.glow : opts.glow);
    return layerOut;
  }

  /* 1-bit red: ordered dither to two tones (red on near-black), same method as the ii apps' ii-bits */
  function dither1bit(target, W, H, glow) {
    var PX = Math.max(1, Math.round(W / 220));   // dot size scales with output so it reads the same at any size
    var sw = Math.max(1, Math.round(W / PX)), sh = Math.max(1, Math.round(H / PX));
    if (oneCv.width !== sw || oneCv.height !== sh) { oneCv.width = sw; oneCv.height = sh; }
    oneCx.imageSmoothingEnabled = true; oneCx.fillStyle = '#000'; oneCx.fillRect(0, 0, sw, sh); oneCx.drawImage(target, 0, 0, sw, sh);
    var im = oneCx.getImageData(0, 0, sw, sh), d = im.data, gain = .5 + 1.4 * glow, x, y, i, L;
    var RED = [216, 69, 58], INK = [6, 3, 4];
    for (y = 0; y < sh; y++) for (x = 0; x < sw; x++) {
      i = (y * sw + x) * 4; L = (.5 * Math.max(d[i], d[i + 1], d[i + 2]) + .5 * (.2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2])) / 255; L = Math.pow(L, 1.25) * gain;
      var on = L > BAYER[(y & 7) * 8 + (x & 7)], c = on ? RED : INK; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    }
    oneCx.putImageData(im, 0, 0);
    var g = target.getContext('2d'); g.save(); g.imageSmoothingEnabled = false; g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    g.drawImage(oneCv, 0, 0, sw, sh, 0, 0, W, H); g.restore();
  }

  var dirty = true, lastT = 0;
  function requestRender() { dirty = true; }
  function loop(t) {
    var dt = lastT ? Math.min(.1, (t - lastT) / 1000) : 0; lastT = t;
    if (S.motion > 0 && S.sources.length > 1) {
      // slow drift of the blend, always running (Reduce Motion is never read)
      S.driftPhase += dt * (0.15 + 0.6 * S.motion / 100);
      S.drift = Math.sin(S.driftPhase * 2 * Math.PI / 6) * (S.motion / 100) * (1 / Math.max(1, S.sources.length)) * 1.2;
      dirty = true;
    } else if (S.drift !== 0) { S.drift = 0; dirty = true; }
    if (recorder.active) dirty = true;
    if (dirty) { dirty = false; paintLive(); if (recorder.active) recorder.frame(t); }
    requestAnimationFrame(loop);
  }
  function liveSize() {
    var r = cv.getBoundingClientRect(), dpr = Math.min(3, devicePixelRatio || 1);
    return { w: Math.max(2, Math.round(r.width * dpr)), h: Math.max(2, Math.round(r.height * dpr)) };
  }
  function paintLive() {
    var s = liveSize();
    renderTo(cv, s.w, s.h, { onebit: look().o === '1' });
    dialPaint();
  }

  /* ================= sources (local pick) ================= */
  var filein = $('#filein');
  function pick() { filein.value = ''; filein.click(); }
  $('#pickbtn').addEventListener('click', pick);
  $('#addbtn').addEventListener('click', pick);
  filein.addEventListener('change', function () { addFiles(Array.prototype.slice.call(filein.files || [])); });

  function loadImage(file) {
    return new Promise(function (ok) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () { ok({ img: im, url: url, name: file.name || 'photo', w: im.naturalWidth, h: im.naturalHeight }); };
      im.onerror = function () { URL.revokeObjectURL(url); ok(null); };
      im.src = url;
    });
  }
  function addFiles(files) {
    files = files.filter(function (f) { return /^image\//.test(f.type) || /\.(heic|heif|jpe?g|png|webp|gif)$/i.test(f.name || ''); });
    var room = 6 - S.sources.length;
    var extra = files.length > room;
    files = files.slice(0, Math.max(0, room));
    if (!files.length) { if (extra) say('6 photos is the most'); return Promise.resolve(); }
    return Promise.all(files.map(loadImage)).then(function (list) {
      list.forEach(function (s) { if (s) S.sources.push(s); });
      if (S.sources.length === 1) S.ratio = clamp(S.sources[0].w / S.sources[0].h, 0.5, 1.5);
      layoutStage();
      paintSources(); updatePick(); ticksBuild(); requestRender();
      if (extra) say('6 photos is the most');
      else if (S.sources.length < 3) say('pick ' + (3 - S.sources.length) + ' more for a full blend');
    });
  }
  function layoutStage() { cv.style.aspectRatio = String(S.ratio); }
  function removeSource(i) {
    var s = S.sources.splice(i, 1)[0]; if (s) URL.revokeObjectURL(s.url);
    paintSources(); updatePick(); ticksBuild(); requestRender();
  }
  function paintSources() {
    var strip = $('#strip'); strip.innerHTML = '';
    S.sources.forEach(function (s, i) {
      var d = document.createElement('div'); d.className = 'src';
      var im = document.createElement('img'); im.src = s.url; im.alt = 'source ' + (i + 1); d.appendChild(im);
      var n = document.createElement('span'); n.className = 'n'; n.textContent = String(i + 1); d.appendChild(n);
      var x = document.createElement('button'); x.type = 'button'; x.className = 'x'; x.setAttribute('aria-label', 'Remove source ' + (i + 1)); x.textContent = '×';
      x.addEventListener('click', function (e) { e.stopPropagation(); removeSource(i); }); d.appendChild(x);
      strip.appendChild(d);
    });
    $('#sources').classList.toggle('empty', S.sources.length === 0);
    $('#addbtn').hidden = S.sources.length >= 6;
    $('#controls').classList.toggle('dim', S.sources.length === 0);
  }
  function updatePick() { $('#pick').classList.toggle('gone', S.sources.length > 0); cv.classList.toggle('on', S.sources.length > 0); }

  /* ================= blend dial ================= */
  var dial = $('#dial'), needle = $('#needle'), ticks = $('#ticks');
  function ticksBuild() {
    var n = S.sources.length; ticks.innerHTML = '';
    for (var k = 0; k < Math.max(n, 0); k++) {
      var a = (k / n) * 2 * Math.PI - Math.PI / 2;
      var l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      l.setAttribute('class', 'tk src'); l.setAttribute('x1', 50 + Math.cos(a) * 40); l.setAttribute('y1', 50 + Math.sin(a) * 40); l.setAttribute('x2', 50 + Math.cos(a) * 46); l.setAttribute('y2', 50 + Math.sin(a) * 46);
      ticks.appendChild(l);
    }
    for (var j = 0; j < 60; j++) {
      if (n && j % Math.max(1, Math.round(60 / n)) === 0) continue;
      var b = (j / 60) * 2 * Math.PI - Math.PI / 2;
      var t = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      t.setAttribute('class', 'tk'); t.setAttribute('x1', 50 + Math.cos(b) * 43); t.setAttribute('y1', 50 + Math.sin(b) * 43); t.setAttribute('x2', 50 + Math.cos(b) * 46); t.setAttribute('y2', 50 + Math.sin(b) * 46);
      ticks.appendChild(t);
    }
  }
  function dialPaint() {
    var a = mod(S.dial + S.drift, 1) * 360;
    needle.setAttribute('transform', 'rotate(' + a.toFixed(2) + ' 50 50)');
    dial.setAttribute('aria-valuenow', String(Math.round(mod(S.dial + S.drift, 1) * 100)));
  }
  (function () {
    var active = false, lastA = 0, moved = 0;
    function ang(e) { var r = dial.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)); }
    dial.addEventListener('pointerdown', function (e) { active = true; moved = 0; lastA = ang(e); try { dial.setPointerCapture(e.pointerId); } catch (x) {} e.preventDefault(); });
    dial.addEventListener('pointermove', function (e) {
      if (!active) return;
      var a = ang(e), d = a - lastA; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
      lastA = a; moved += Math.abs(d);
      S.dial = mod(S.dial + d / (2 * Math.PI), 1); requestRender();
    });
    function end() { active = false; }
    dial.addEventListener('pointerup', end); dial.addEventListener('pointercancel', end);
    dial.addEventListener('keydown', function (e) {
      var n = Math.max(1, S.sources.length), step = 1 / (n * 10);
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { S.dial = mod(S.dial + step, 1); requestRender(); e.preventDefault(); }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { S.dial = mod(S.dial - step, 1); requestRender(); e.preventDefault(); }
    });
  })();

  /* ================= segmented controls ================= */
  function seg(id, attr, getV, setV) {
    var el = $(id);
    $$('button', el).forEach(function (b) { b.addEventListener('click', function () { setV(b.dataset.v); paintSeg(); }); });
    el._get = getV; el._attr = attr;
  }
  function paintSeg() {
    ['#frames', '#layering', '#modes', '#t-base', '#t-red', '#t-1br', '#t-res', '#t-fps', '#t-br'].forEach(function (id) {
      var el = $(id); if (!el || !el._get) return;
      var v = String(el._get());
      $$('button', el).forEach(function (b) { b.setAttribute(el._attr, b.dataset.v === v ? 'true' : 'false'); });
    });
  }
  seg('#frames', 'aria-checked', function () { return S.frames; }, function (v) { S.frames = +v; set('frames', v); requestRender(); });
  seg('#layering', 'aria-checked', function () { return S.layering; }, function (v) { S.layering = v; set('layering', v); requestRender(); });
  seg('#modes', 'aria-checked', function () { return S.mode; }, function (v) { if (recorder.active) return; S.mode = v; paintDisc(); });
  seg('#t-base', 'aria-pressed', function () { return look().b; }, function (v) { setLook('data-base', v); });
  seg('#t-red', 'aria-pressed', function () { return look().r; }, function (v) { setLook('data-red', v); });
  seg('#t-1br', 'aria-pressed', function () { return look().o; }, function (v) { setLook('data-1br', v); });
  var clipCfg = { res: +get('res', 1080) || 1080, fps: +get('fps', 30) || 30, br: +get('br', 8) || 8 };
  seg('#t-res', 'aria-pressed', function () { return clipCfg.res; }, function (v) { clipCfg.res = +v; set('res', v); });
  seg('#t-fps', 'aria-pressed', function () { return clipCfg.fps; }, function (v) { clipCfg.fps = +v; set('fps', v); });
  seg('#t-br', 'aria-pressed', function () { return clipCfg.br; }, function (v) { clipCfg.br = +v; set('br', v); });

  var motion = $('#motion'); motion.value = S.motion;
  motion.addEventListener('input', function () { S.motion = +motion.value; set('motion', S.motion); });

  var glow = $('#t-glow'); glow.value = Math.round(S.glow * 100); $('#glowv').textContent = glow.value;
  glow.addEventListener('input', function () { S.glow = +glow.value / 100; set('glow', S.glow); $('#glowv').textContent = glow.value; root.style.setProperty('--glow', S.glow); requestRender(); });

  /* ================= tune drawer ================= */
  var tune = $('#tune'), scrim = $('#scrim'), tunebtn = $('#tunebtn');
  function openTune(on) { tune.classList.toggle('open', on); tune.setAttribute('aria-hidden', on ? 'false' : 'true'); scrim.hidden = !on; tunebtn.setAttribute('aria-expanded', on ? 'true' : 'false'); }
  tunebtn.addEventListener('click', function () { openTune(!tune.classList.contains('open')); });
  $('#tuneclose').addEventListener('click', function () { openTune(false); });
  scrim.addEventListener('click', function () { openTune(false); });
  function paintTune() { paintSeg(); }

  /* ================= messages ================= */
  var saidEl = $('#said'), saidT = 0;
  function say(t, ms) { saidEl.textContent = t; saidEl.classList.add('on'); clearTimeout(saidT); saidT = setTimeout(function () { saidEl.classList.remove('on'); }, ms || 2600); }

  /* ================= archive intake ================= */
  function ym() { var d = new Date(), m = d.getMonth() + 1; return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m; }
  function lookTag() { var l = look(); return (l.o === '1' ? '1-bit red' : l.b === '1bit' ? '1-bit' : 'night') + (l.r === '1' && l.o !== '1' ? ' · red' : ''); }
  function send(blob, meta) {
    meta = meta || {};
    meta.source = 'photo blender'; meta.category = 'Blender Captures'; meta.series = 'Blender';
    meta.look = lookTag();
    meta.tags = (meta.tags || []).concat(['blender', meta.look]);
    if (typeof window.sendToArchive !== 'function') return Promise.resolve({ ok: false });
    return window.sendToArchive(blob, meta).catch(function () { return { ok: false }; });
  }
  function toBlob(c, type) { return new Promise(function (ok) { try { c.toBlob(function (b) { ok(b); }, type || 'image/png'); } catch (e) { ok(null); } }); }

  /* output size: high res from the sources, capped at 2560 on the long side */
  function outSize() {
    var long = 0; S.sources.forEach(function (s) { long = Math.max(long, s.w, s.h); });
    long = clamp(long || 1600, 1200, 2560);
    var r = S.ratio; // w/h
    return r <= 1 ? { w: Math.round(long * r), h: long } : { w: long, h: Math.round(long / r) };
  }

  /* one capture = the combined blend + its separate layers (role 'layer'), sharing a capture id */
  var capSeq = +get('seq', 0) || 0;
  function captureAt(dialValue, label) {
    var savedDial = S.dial, savedDrift = S.drift;
    if (dialValue != null) { S.dial = dialValue; S.drift = 0; }
    var o = outSize(), c = document.createElement('canvas');
    var onebit = look().o === '1';
    var layers = renderTo(c, o.w, o.h, { onebit: onebit, layers: true });
    S.dial = savedDial; S.drift = savedDrift;
    capSeq++; set('seq', capSeq);
    var cid = 'c' + capSeq, title = 'Blend ' + ('0' + capSeq).slice(-2);
    var base = { title: title, medium: 'Capture', capturedAt: Date.now(), capture: cid, dial: +(dialValue != null ? dialValue : savedDial).toFixed(4), frames: S.frames, layering: S.layering, onebit: onebit };
    return toBlob(c).then(function (b) {
      return send(b, Object.assign({}, base, { role: 'combined' }));
    }).then(function () {
      return layers.reduce(function (p, L) {
        return p.then(function () { return toBlob(L.canvas).then(function (lb) { return send(lb, Object.assign({}, base, { role: 'layer', title: title + ' layer ' + (L.k + 1), layer: L.k + 1, weight: +L.weight.toFixed(3) })); }); });
      }, Promise.resolve());
    }).then(function () { return { id: cid, layers: layers.length, canvas: c }; });
  }

  /* hold the amber disc: TWO captures (the dial position, and one step on along the ring) */
  function holdCapture() {
    if (!S.sources.length) { say('pick photos first'); return Promise.resolve(); }
    var n = S.sources.length, step = n > 1 ? 1 / n : 0;
    var d0 = mod(S.dial + S.drift, 1);
    return captureAt(d0).then(function () { return captureAt(mod(d0 + step, 1)); }).then(function () { say('two captures saved to iiarchive · blender captures'); pulse(); });
  }

  /* capture view (Tune): the current view as a PNG */
  function captureView() {
    if (!S.sources.length) { say('pick photos first'); return; }
    var o = outSize(), c = document.createElement('canvas');
    renderTo(c, o.w, o.h, { onebit: look().o === '1' });
    toBlob(c).then(function (b) { return send(b, { role: 'view', title: 'Blend view', medium: 'Capture' }); }).then(function (r) { say(r && r.ok ? 'view saved to iiarchive' : 'could not save here'); });
  }
  $('#t-cap').addEventListener('click', captureView);

  /* ================= amber disc ================= */
  var disc = $('#disc'), prog = $('#prog'), HOLD = 520;
  var holdT = 0, holdStart = 0, holdRAF = 0, held = false, discDown = false;
  function setProg(f) { prog.style.strokeDashoffset = String(289 * (1 - clamp(f, 0, 1))); }
  function pulse() { disc.classList.add('press'); setTimeout(function () { disc.classList.remove('press'); }, 420); }
  function paintDisc() {
    disc.setAttribute('aria-label', S.mode === 'clip' ? (recorder.active ? 'Stop recording' : 'Record a clip of the live blend') : 'Hold to capture two images');
    disc.classList.toggle('recording', recorder.active);
  }
  function holdTick() { if (!discDown) return; var f = (performance.now() - holdStart) / HOLD; setProg(f); if (f < 1) holdRAF = requestAnimationFrame(holdTick); }
  disc.addEventListener('pointerdown', function (e) {
    e.preventDefault(); discDown = true; held = false; disc.classList.add('down');
    if (S.mode === 'still') { holdStart = performance.now(); holdRAF = requestAnimationFrame(holdTick); holdT = setTimeout(function () { held = true; setProg(0); holdCapture(); }, HOLD); }
  });
  function discUp(e) {
    if (!discDown) return; discDown = false; disc.classList.remove('down');
    clearTimeout(holdT); cancelAnimationFrame(holdRAF); setProg(0);
    if (S.mode === 'clip') { recorder.active ? recorder.stop() : recorder.start(); }
    else if (!held && e && e.type === 'pointerup') { say('hold the disc to capture two'); }
  }
  disc.addEventListener('pointerup', discUp); disc.addEventListener('pointercancel', discUp); disc.addEventListener('pointerleave', function (e) { if (discDown) discUp(e); });
  disc.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  /* ================= clip mode ================= */
  var recorder = {
    active: false, kind: '', mr: null, chunks: [], enc: null, samples: [], avcC: null, startT: 0, lastFrame: -1, W: 0, H: 0, cv: null, timer: 0, poster: null,
    start: function () {
      var self = this; if (!S.sources.length) { say('pick photos first'); return; }
      var r = S.ratio, long = clipCfg.res === 720 ? 1280 : 1920;
      var W = r <= 1 ? Math.round(long * r) : long, H = r <= 1 ? long : Math.round(long / r);
      W -= W % 2; H -= H % 2; self.W = W; self.H = H;
      self.cv = document.createElement('canvas'); self.cv.width = W; self.cv.height = H;
      self.startT = performance.now(); self.lastFrame = -1; self.poster = null;
      var fps = clipCfg.fps, bitrate = clipCfg.br * 1e6;
      var canMR = typeof MediaRecorder !== 'undefined' && self.cv.captureStream;
      var mp4MR = canMR && ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4'].filter(function (t) { try { return MediaRecorder.isTypeSupported(t); } catch (e) { return false; } })[0];
      if (mp4MR) {
        self.kind = 'mr'; self.chunks = [];
        try {
          self.mr = new MediaRecorder(self.cv.captureStream(fps), { mimeType: mp4MR, videoBitsPerSecond: bitrate });
          self.mr.ondataavailable = function (e) { if (e.data && e.data.size) self.chunks.push(e.data); };
          self.mr.start(250);
        } catch (e) { mp4MR = null; }
      }
      if (!mp4MR && typeof VideoEncoder !== 'undefined') {
        self.kind = 'wc'; self.samples = []; self.avcC = null;
        self.enc = new VideoEncoder({
          output: function (chunk, meta) {
            var buf = new Uint8Array(chunk.byteLength); chunk.copyTo(buf);
            if (meta && meta.decoderConfig && meta.decoderConfig.description && !self.avcC) { var dd = meta.decoderConfig.description; self.avcC = new Uint8Array(dd.buffer ? dd.buffer.slice(dd.byteOffset, dd.byteOffset + dd.byteLength) : dd.slice(0)); }
            self.samples.push({ data: buf, key: chunk.type === 'key', ts: chunk.timestamp, dur: chunk.duration || Math.round(1e6 / fps) });
          },
          error: function (e) { console.error('encoder', e); }
        });
        self.enc.configure({ codec: 'avc1.42001f', width: W, height: H, bitrate: bitrate, framerate: fps, avc: { format: 'avc' } });
      } else if (!mp4MR) {
        var webm = canMR && ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].filter(function (t) { try { return MediaRecorder.isTypeSupported(t); } catch (e) { return false; } })[0];
        if (webm) { self.kind = 'mr'; self.chunks = []; self.mr = new MediaRecorder(self.cv.captureStream(fps), { mimeType: webm, videoBitsPerSecond: bitrate }); self.mr.ondataavailable = function (e) { if (e.data && e.data.size) self.chunks.push(e.data); }; self.mr.start(250); }
        else { say('clip recording is not available here'); return; }
      }
      self.active = true; paintDisc(); $('#rec').hidden = false; self.clock();
    },
    clock: function () {
      var self = this; if (!self.active) return;
      var s = Math.floor((performance.now() - self.startT) / 1000); $('#rectime').textContent = Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
      self.timer = setTimeout(function () { self.clock(); }, 250);
    },
    frame: function (t) {
      var self = this, fps = clipCfg.fps, idx = Math.floor((t - self.startT) / (1000 / fps));
      if (idx <= self.lastFrame) return; self.lastFrame = idx;
      renderTo(self.cv, self.W, self.H, { onebit: look().o === '1' });
      if (!self.poster) { var pc = document.createElement('canvas'); pc.width = self.W; pc.height = self.H; pc.getContext('2d').drawImage(self.cv, 0, 0); self.poster = pc; }
      if (self.kind === 'wc' && self.enc && self.enc.state === 'configured') {
        try { var f = new VideoFrame(self.cv, { timestamp: Math.round((t - self.startT) * 1000), duration: Math.round(1e6 / fps) }); self.enc.encode(f, { keyFrame: idx % (fps * 2) === 0 }); f.close(); } catch (e) {}
      }
    },
    stop: function () {
      var self = this; if (!self.active) return; self.active = false; clearTimeout(self.timer); $('#rec').hidden = true; paintDisc();
      var dur = (performance.now() - self.startT) / 1000;
      say('saving clip…', 6000);
      var done = function (blob) {
        if (!blob || !blob.size) { say('clip could not be saved'); return; }
        var pPoster = self.poster ? toBlob(self.poster, 'image/jpeg') : Promise.resolve(null);
        pPoster.then(function (pb) { return send(blob, { role: 'clip', title: 'Blend clip', medium: 'clip', duration: +dur.toFixed(2), poster: pb, frames: S.frames, layering: S.layering }); })
          .then(function (r) { say(r && r.ok ? 'clip saved to iiarchive · ' + blob.type.replace('video/', '') : 'clip could not be saved'); });
      };
      if (self.kind === 'mr' && self.mr) {
        self.mr.onstop = function () { done(new Blob(self.chunks, { type: (self.mr.mimeType || 'video/mp4').split(';')[0] })); };
        try { self.mr.stop(); } catch (e) { done(null); }
      } else if (self.kind === 'wc' && self.enc) {
        self.enc.flush().then(function () {
          self.samples.sort(function (a, b) { return a.ts - b.ts; });
          var ts = 1e6, prev = null;
          var samples = self.samples.map(function (s, i, arr) { var next = arr[i + 1]; return { data: s.data, key: s.key, dur: next ? Math.max(1, next.ts - s.ts) : (s.dur || Math.round(ts / clipCfg.fps)) }; });
          try { done(window.mp4mux(samples, self.avcC || new Uint8Array(0), self.W, self.H, ts)); } catch (e) { console.error(e); done(null); }
          try { self.enc.close(); } catch (e) {}
        });
      }
    }
  };

  /* ================= boot ================= */
  function onResize() { flecksPaint(); requestRender(); }
  addEventListener('resize', onResize); addEventListener('orientationchange', onResize);
  ticksBuild(); paintSources(); updatePick(); paintSeg(); paintDisc(); flecksPaint();
  requestAnimationFrame(loop);

  /* test hooks (QA only; no UI) */
  window.__blender = { S: S, addFiles: addFiles, renderTo: renderTo, holdCapture: holdCapture, recorder: recorder, captureView: captureView, weights: weights, blendPos: blendPos, look: look };
})();
