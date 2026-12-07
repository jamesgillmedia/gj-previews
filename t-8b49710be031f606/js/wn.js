/* white noise · ii tech. Everything here is made on this phone from random numbers: no recordings, no network, no uploads.
   Sound: the weather bed of the white-noise atmosphere (rain, drops, cloud, haze and the focus bed) with the three noises
   (A white · B pink · C brown) and a slow breath, as endless loops whose seams fold into themselves.
   Air: the same atmosphere's layers (the warm bed, mist, haze rising, fog banks, cloud, fine rain, dust, snow).
   Nothing is harsh: every gain, filter and layer moves on a slow eased ramp. Reduce Motion is never read. */
(function () {
  'use strict';
  var de = document.documentElement, $ = function (id) { return document.getElementById(id); };
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function appr(cur, to, dt, tau) { var k = 1 - Math.exp(-Math.max(1, dt) / Math.max(40, tau)); return cur + (to - cur) * k; }

  /* ---------- the weathers ---------- */
  var W = [
    { id: 'rain',  name: 'rain',  line: 'rain on the roof',          snd: { trim: 0.8, rain: .9, drop: .55, cloud: .35, haze: .25, focus: .3, bed: .15, col: 'b' }, air: { mist: .45, rain: .8, fog: .1, dust: .15, cloud: .6, snow: 0, warm: .35 } },
    { id: 'fog',   name: 'fog',   line: 'the world slows its breath', snd: { trim: 0.8, rain: 0, drop: 0, cloud: .55, haze: .6, focus: .35, bed: .25, col: 'c' },  air: { mist: .7, rain: 0, fog: .85, dust: .1, cloud: .3, snow: 0, warm: .3 } },
    { id: 'snow',  name: 'snow',  line: 'hush, falling soft',         snd: { trim: 2.0, rain: 0, drop: 0, cloud: .2, haze: .45, focus: .5, bed: .3, col: 'a' },   air: { mist: .4, rain: 0, fog: .25, dust: .1, cloud: .35, snow: .85, warm: .15 } },
    { id: 'sea',   name: 'sea',   line: 'the sea, breathing',         snd: { trim: 1, rain: 0, drop: 0, cloud: .3, haze: .3, focus: .2, bed: .55, col: 'c', swell: .8 }, air: { mist: .5, rain: 0, fog: .3, dust: .2, cloud: .2, snow: 0, warm: .5 } },
    { id: 'wind',  name: 'wind',  line: 'wind through the cedars',    snd: { trim: 1, rain: 0, drop: 0, cloud: .45, haze: .35, focus: .15, bed: .45, col: 'c', gust: .8 }, air: { mist: .35, rain: 0, fog: .15, dust: .55, cloud: .5, snow: 0, warm: .4 } },
    { id: 'clear', name: 'clear', line: 'a clear night, the starfield', snd: { trim: 2.2, rain: 0, drop: 0, cloud: .15, haze: .4, focus: .45, bed: .2, col: 'b' }, air: { mist: .25, rain: 0, fog: 0, dust: .45, cloud: 0, snow: 0, warm: .7 } },
    { id: 'a',     name: 'A white', line: 'white noise',              snd: { trim: 1.5, rain: 0, drop: 0, cloud: 0, haze: 0, focus: 0, bed: .6, col: 'a' },      air: { mist: .3, rain: 0, fog: 0, dust: .2, cloud: 0, snow: 0, warm: .3 } },
    { id: 'b',     name: 'B pink',  line: 'pink noise',               snd: { trim: 1.2, rain: 0, drop: 0, cloud: 0, haze: 0, focus: 0, bed: .6, col: 'b' },      air: { mist: .35, rain: 0, fog: 0, dust: .2, cloud: 0, snow: 0, warm: .45 } },
    { id: 'c',     name: 'C brown', line: 'brown noise',              snd: { trim: 1, rain: 0, drop: 0, cloud: 0, haze: 0, focus: 0, bed: .6, col: 'c' },      air: { mist: .4, rain: 0, fog: 0, dust: .2, cloud: 0, snow: 0, warm: .6 } }
  ];
  var DEF = { vol: .6, warm: .35, breath: .45, dim: 0 };

  /* ---------- saved state: the weather, the shared dials, and each weather's own air ---------- */
  var KEY = 'ii.wn.v1', S = { w: 0, vol: DEF.vol, warm: DEF.warm, breath: DEF.breath, dim: DEF.dim, per: {} };
  try { var sv = JSON.parse(localStorage.getItem(KEY) || 'null'); if (sv) for (var k in sv) S[k] = sv[k]; } catch (e) {}
  S.w = clamp(S.w | 0, 0, W.length - 1);
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function cur() { return W[S.w]; }
  function per() { var id = cur().id; return S.per[id] || (S.per[id] = {}); }
  function airV(k) { var p = per(); return p[k] != null ? p[k] : cur().air[k]; }
  function colV() { var p = per(); return p.col || cur().snd.col; }

  /* ---------- sound ---------- */
  var LOOP = 24;   // seconds. Every slow movement completes whole cycles in this, so a rendered loop has no seam
  var AC = null, G = null, playing = false;
  function ctx() {
    if (!AC) { var C = window.AudioContext || window.webkitAudioContext; if (!C) return null; AC = new C({ latencyHint: 'playback' }); }
    if (AC.state !== 'running') { try { var p = AC.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
    return AC;
  }
  function seam(d, n) { for (var i = 0; i < n; i++) { var u = i / n, a = Math.sin(u * Math.PI / 2), b = Math.cos(u * Math.PI / 2); d[i] = d[i] * a + d[d.length - n + i] * b; } }
  function buf(c, kind, secs) {
    var sr = c.sampleRate, n = Math.round(secs * sr), fold = Math.round(sr * .12), L = n - fold, out = c.createBuffer(2, L, sr), ch, i, w;
    for (ch = 0; ch < 2; ch++) {
      var d = new Float32Array(n), b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
      for (i = 0; i < n; i++) {
        w = Math.random() * 2 - 1;
        if (kind === 'pink') { b0 = .99886 * b0 + w * .0555179; b1 = .99332 * b1 + w * .0750759; b2 = .969 * b2 + w * .153852; b3 = .8665 * b3 + w * .3104856; b4 = .55 * b4 + w * .5329522; b5 = -.7616 * b5 - w * .016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * .5362) * .11; b6 = w * .115926; }
        else if (kind === 'brown') { last = (last + .02 * w) / 1.02; d[i] = last * 3.2; }
        else d[i] = w * .5;
      }
      if (kind === 'drop') { for (i = 0; i < n; i++) d[i] = 0; for (var q = 0; q < Math.round(secs * 8); q++) { var at = Math.floor(Math.random() * (n - 600)) + 60, len = 260 + Math.floor(Math.random() * 300); for (var j = 0; j < len; j++) { var env = Math.sin(Math.PI * j / len); d[at + j] += (Math.random() * 2 - 1) * env * env * (.12 + Math.random() * .2); } } }
      seam(d, fold); out.getChannelData(ch).set(d.subarray(0, L));
    }
    return out;
  }
  /* one graph, used live and for the lock-screen loop: sources → their filters → gains → warmth → master */
  function graph(c, dest, cache) {
    var B = cache || {};
    function src(kind, secs) { var key = kind + secs; if (!B[key]) B[key] = buf(c, kind, secs); var s = c.createBufferSource(); s.buffer = B[key]; s.loop = true; return s; }
    function chain(kind, secs, hp, lp) { var s = src(kind, secs), h = c.createBiquadFilter(), l = c.createBiquadFilter(), g = c.createGain(); h.type = 'highpass'; h.frequency.value = hp; l.type = 'lowpass'; l.frequency.value = lp; g.gain.value = 0; s.connect(h); h.connect(l); l.connect(g); return { s: s, h: h, l: l, g: g }; }
    var warm = c.createBiquadFilter(); warm.type = 'lowpass'; warm.frequency.value = 9000; warm.Q.value = .4;
    var master = c.createGain(); master.gain.value = 0; warm.connect(master); master.connect(dest);
    var g = { c: c, warm: warm, master: master, B: B,
      rain: chain('white', 6.1, 80, 3200), drop: chain('drop', 9.7, 900, 6400), cloud: chain('pink', 7.3, 50, 260), haze: chain('pink', 8.9, 60, 900), focus: chain('white', 5.3, 110, 1500),
      beds: { a: chain('white', 6.7, 30, 14000), b: chain('pink', 9.1, 30, 9000), c: chain('brown', 7.9, 20, 1200) } };
    // a second loop under each bed, of another length, so the pair only lines up again after a long while
    ['a', 'b', 'c'].forEach(function (k) { var x = chain(k === 'a' ? 'white' : k === 'b' ? 'pink' : 'brown', k === 'a' ? 10.3 : k === 'b' ? 5.9 : 11.1, k === 'c' ? 20 : 30, k === 'a' ? 14000 : k === 'b' ? 9000 : 1200); x.g.connect(g.beds[k].g); g.beds[k].twin = x; });
    // breath and swell: slow gain movements in whole cycles of the loop
    var breath = c.createGain(); breath.gain.value = 1;
    var lfo = c.createOscillator(); lfo.frequency.value = 2 / LOOP; var lg = c.createGain(); lg.gain.value = 0; lfo.connect(lg); lg.connect(breath.gain);
    var swellO = c.createOscillator(); swellO.frequency.value = 3 / LOOP; var sg = c.createGain(); sg.gain.value = 0; swellO.connect(sg);
    var gustO = c.createOscillator(); gustO.frequency.value = 1 / LOOP; var gg = c.createGain(); gg.gain.value = 0; gustO.connect(gg);
    var swellG = c.createGain(); swellG.gain.value = 1; sg.connect(swellG.gain); gg.connect(swellG.gain);
    breath.connect(swellG); swellG.connect(warm);
    [g.rain, g.drop, g.cloud, g.haze, g.focus, g.beds.a, g.beds.b, g.beds.c].forEach(function (x) { x.g.connect(breath); });
    g.lg = lg; g.sg = sg; g.gg = gg;
    var all = [g.rain, g.drop, g.cloud, g.haze, g.focus, g.beds.a, g.beds.a.twin, g.beds.b, g.beds.b.twin, g.beds.c, g.beds.c.twin];
    g.start = function (t) { all.forEach(function (x) { x.s.start(t); }); lfo.start(t); swellO.start(t); gustO.start(t); };
    g.stop = function () { all.forEach(function (x) { try { x.s.stop(); } catch (e) {} }); try { lfo.stop(); swellO.stop(); gustO.stop(); } catch (e) {} };
    return g;
  }
  function mixFor() {
    var w = cur(), s = w.snd, col = colV(), rainAir = airV('rain'), fogAir = airV('fog');
    var rainK = s.rain > 0 ? clamp(rainAir / Math.max(.05, w.air.rain), 0, 1.6) : 0;
    return { rain: s.rain * rainK, drop: s.drop * rainK, cloud: s.cloud * (.7 + .5 * fogAir), haze: s.haze * (.7 + .5 * fogAir), focus: s.focus,
      a: col === 'a' ? s.bed : 0, b: col === 'b' ? s.bed : 0, c: col === 'c' ? s.bed : 0, swell: s.swell || 0, gust: s.gust || 0,
      vol: S.vol * (s.trim || 1), warm: S.warm, breath: S.breath };
  }
  function setT(p, v, t, tau) { try { p.cancelScheduledValues(t); p.setTargetAtTime(Math.max(0, v), t, tau); } catch (e) { p.value = v; } }
  function setNow(p, v) { p.value = Math.max(0, v); }
  function apply(g, m, on, tau, instant) {
    var c = g.c, t = c.currentTime, f = instant ? function (p, v) { setNow(p, v); } : function (p, v, k) { setT(p, v, t, (k || 1) * tau); };
    f(g.rain.g.gain, m.rain * .5); f(g.drop.g.gain, m.drop * .3); f(g.cloud.g.gain, m.cloud * .9); f(g.haze.g.gain, m.haze * .35); f(g.focus.g.gain, m.focus * .22);
    f(g.beds.a.g.gain, m.a * .34); f(g.beds.b.g.gain, m.b * .5); f(g.beds.c.g.gain, m.c * .55);
    f(g.lg.gain, .3 * m.breath); f(g.sg.gain, .42 * m.swell); f(g.gg.gain, .38 * m.gust);
    f(g.warm.frequency, 9000 - m.warm * 8000, 1.3);
    f(g.master.gain, on ? m.vol * (instant ? 1 : fadeK) : 0, on ? 1.4 : 1.1);
  }
  var fadeK = 1;
  function soundOn() {
    var c = ctx(); if (!c) return;
    if (!G) { G = graph(c, c.destination); G.start(c.currentTime + .05); }
    apply(G, mixFor(), playing, 1.8);
  }
  function refresh(tau) { if (G) apply(G, mixFor(), playing, tau || 1.8); scheduleRender(); }

  /* ---------- lock screen: the same graph rendered once as a seamless loop, played by the system's own player when the
     app goes to the background (where a web audio context is paused). It replaces itself only when the sound changes. */
  var el = new Audio(); el.loop = true; el.preload = 'auto'; el.setAttribute('playsinline', ''); el.setAttribute('webkit-playsinline', '');
  var loopURL = null, loopKey = '', renderT = 0, rendering = false, bg = false;
  function mixKey() { var m = mixFor(); return JSON.stringify([m.rain, m.drop, m.cloud, m.haze, m.focus, m.a, m.b, m.c, m.swell, m.gust, m.vol, m.warm, m.breath].map(function (x) { return Math.round(x * 100); })); }
  function scheduleRender() { clearTimeout(renderT); if (!playing) return; renderT = setTimeout(render, 2500); }
  function render() {
    var key = mixKey(); if (key === loopKey || rendering) return;
    var O = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!O) return;
    rendering = true;
    var sr = 44100, oc = new O(2, sr * (LOOP + 1), sr), g = graph(oc, oc.destination), m = mixFor();
    apply(g, m, true, 1, true); g.start(0);
    var done = function (b) {
      rendering = false;
      var L = sr * LOOP, fold = Math.round(sr * .5), ch = [b.getChannelData(0), b.getChannelData(1)];
      ch.forEach(function (d) { for (var i = 0; i < fold; i++) { var u = i / fold; d[i] = d[i] * Math.sin(u * Math.PI / 2) + d[L + i] * Math.cos(u * Math.PI / 2); } });
      var blob = wav(ch, L, sr); if (loopURL) URL.revokeObjectURL(loopURL); loopURL = URL.createObjectURL(blob); loopKey = key;
      if (!bg) el.src = loopURL;
    };
    var p = oc.startRendering(); if (p && p.then) p.then(done, function () { rendering = false; }); else oc.oncomplete = function (e) { done(e.renderedBuffer); };
  }
  function wav(ch, L, sr) {
    var n = L * 2, bufA = new ArrayBuffer(44 + n * 2), v = new DataView(bufA), o = 0;
    function s(t) { for (var i = 0; i < t.length; i++) v.setUint8(o++, t.charCodeAt(i)); } function u32(x) { v.setUint32(o, x, true); o += 4; } function u16(x) { v.setUint16(o, x, true); o += 2; }
    s('RIFF'); u32(36 + n * 2); s('WAVE'); s('fmt '); u32(16); u16(1); u16(2); u32(sr); u32(sr * 4); u16(4); u16(16); s('data'); u32(n * 2);
    for (var i = 0; i < L; i++) for (var c = 0; c < 2; c++) { var x = clamp(ch[c][i], -1, 1); v.setInt16(o, x < 0 ? x * 32768 : x * 32767, true); o += 2; }
    return new Blob([bufA], { type: 'audio/wav' });
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && playing && loopURL) { bg = true; if (el.src !== loopURL) el.src = loopURL; var p = el.play(); if (p && p.catch) p.catch(function () {}); }
    else if (!document.hidden && bg) { bg = false; ctx(); refresh(1.2); setTimeout(function () { el.pause(); }, 900); }
  });
  function mediaMeta() {
    if (!('mediaSession' in navigator)) return;
    try { navigator.mediaSession.metadata = new MediaMetadata({ title: cur().name, artist: 'white noise', album: 'ii' });
      navigator.mediaSession.setActionHandler('play', function () { setPlaying(true); });
      navigator.mediaSession.setActionHandler('pause', function () { setPlaying(false); }); } catch (e) {}
  }

  /* ---------- play, rest, the weathers ---------- */
  var primed = false, SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
  function prime() { if (primed) return; primed = true; try { el.src = SILENT; var p = el.play(); if (p && p.then) p.then(function () { el.pause(); if (loopURL) el.src = loopURL; }, function () {}); } catch (e) {} }
  function setPlaying(on) {
    if (on) prime();
    playing = !!on; de.classList.toggle('playing', playing);
    if (playing) { fadeK = 1; soundOn(); scheduleRender(); mediaMeta(); } else { if (G) apply(G, mixFor(), false, 1.8); el.pause(); stopTimer(true); }
    $('play').setAttribute('aria-pressed', playing ? 'true' : 'false');
    paintHint();
  }
  function paintHint() { $('hint').textContent = playing ? 'tap to rest' : (AC ? 'tap to listen' : 'tap to begin'); }
  var swapT = 0;
  function go(i) {
    i = (i + W.length) % W.length; if (i === S.w) return;
    de.classList.add('swap'); clearTimeout(swapT);
    S.w = i; save(); refresh(2.6); mediaMeta(); paintDots(); paintTune();
    swapT = setTimeout(function () { paintName(); de.classList.remove('swap'); }, 700);
  }
  function paintName() { $('name').textContent = cur().name; $('line').textContent = cur().line; }
  function paintDots() { [].forEach.call($('dots').children, function (b, i) { b.setAttribute('aria-current', i === S.w ? 'true' : 'false'); }); }
  $('dots').innerHTML = W.map(function (w, i) { return '<button type="button" aria-label="' + w.name + '"><i></i></button>'; }).join('');
  $('dots').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; go([].indexOf.call(this.children, b)); });
  $('prev').addEventListener('click', function () { go(S.w - 1); });
  $('next').addEventListener('click', function () { go(S.w + 1); });
  $('play').addEventListener('click', function () { if (swiped) { swiped = false; return; } setPlaying(!playing); });
  // a horizontal swipe anywhere on the sky changes the weather
  var sw = null, swiped = false;
  document.addEventListener('pointerdown', function (e) { if (e.target.closest('#tune,#foot,#top')) return; sw = { x: e.clientX, y: e.clientY, t: Date.now() }; }, { passive: true });
  document.addEventListener('pointerup', function (e) { if (!sw) return; var dx = e.clientX - sw.x, dy = e.clientY - sw.y; if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.4 && Date.now() - sw.t < 900) { swiped = true; go(S.w + (dx < 0 ? 1 : -1)); setTimeout(function () { swiped = false; }, 400); } sw = null; }, { passive: true });

  /* ---------- red mode ---------- */
  function paintRed() { var r = de.classList.contains('red'); $('disc').setAttribute('aria-pressed', r ? 'true' : 'false'); var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', r ? '#060304' : '#04070b'); }
  $('disc').addEventListener('click', function () { var r = !de.classList.contains('red'); de.classList.toggle('red', r); try { localStorage.setItem('ii.wn.red', r ? '1' : '0'); } catch (e) {} paintRed(); });
  paintRed();

  /* ---------- the timer: off · 15 · 30 · 60 · 90 minutes, then a slow fade over a minute and a half ---------- */
  var TM = [0, 15, 30, 60, 90], tIdx = 0, endAt = 0, tickT = 0;
  function paintTimer() {
    var b = $('timer'); b.classList.toggle('on', !!endAt);
    if (!endAt) { b.textContent = 'timer · off'; return; }
    var left = Math.max(0, endAt - Date.now()), m = Math.ceil(left / 60000); b.textContent = 'timer · ' + m + ' min';
  }
  function stopTimer(quiet) { endAt = 0; tIdx = 0; clearInterval(tickT); fadeK = 1; if (!quiet) refresh(1.6); paintTimer(); }
  $('timer').addEventListener('click', function () {
    tIdx = (tIdx + 1) % TM.length; clearInterval(tickT);
    if (!TM[tIdx]) { stopTimer(); return; }
    endAt = Date.now() + TM[tIdx] * 60000; fadeK = 1; if (!playing) setPlaying(true);
    tickT = setInterval(function () {
      var left = endAt - Date.now();
      if (left < 90000 && left > 0) { fadeK = clamp(left / 90000, 0, 1); fadeK *= fadeK; if (G) setT(G.master.gain, S.vol * fadeK, AC.currentTime, 1.5); }
      if (left <= 0) { stopTimer(true); setPlaying(false); }
      paintTimer();
    }, 1000);
    paintTimer();
  });
  paintTimer();

  /* ---------- tune ---------- */
  var tune = $('tune'), tb = $('tunebtn');
  function openTune(on) {
    tb.setAttribute('aria-expanded', on ? 'true' : 'false'); de.classList.toggle('tuning', !!on);
    if (on) { tune.hidden = false; requestAnimationFrame(function () { requestAnimationFrame(function () { tune.classList.add('in'); }); }); paintTune(); }
    else { tune.classList.remove('in'); setTimeout(function () { if (tb.getAttribute('aria-expanded') !== 'true') tune.hidden = true; }, 900); }
  }
  tb.addEventListener('click', function (e) { e.stopPropagation(); openTune(tb.getAttribute('aria-expanded') !== 'true'); });
  document.addEventListener('pointerdown', function (e) { if (tb.getAttribute('aria-expanded') === 'true' && !e.target.closest('#tune,#tunebtn')) openTune(false); });
  var SHARED = { vol: 1, warm: 1, breath: 1, dim: 1 };
  function getK(k) { return SHARED[k] ? S[k] : airV(k); }
  function fmt(k, v) { return Math.round(v * 100) + ''; }
  function paintTune() {
    [].forEach.call(tune.querySelectorAll('input[data-k]'), function (r) { var v = getK(r.dataset.k); r.value = v; r.nextElementSibling.textContent = fmt(r.dataset.k, v); });
    [].forEach.call(tune.querySelectorAll('.segs[data-k="col"] button'), function (b) { b.setAttribute('aria-pressed', b.dataset.v === colV() ? 'true' : 'false'); });
  }
  tune.addEventListener('input', function (e) {
    var r = e.target; if (!r.dataset || !r.dataset.k) return; var k = r.dataset.k, v = +r.value;
    if (SHARED[k]) S[k] = v; else per()[k] = v;
    r.nextElementSibling.textContent = fmt(k, v); save(); refresh(.9);
  });
  tune.addEventListener('click', function (e) {
    var b = e.target.closest('.segs button'); if (b) { per().col = b.dataset.v; save(); paintTune(); refresh(1.8); return; }
    if (e.target.closest('#reset')) { delete S.per[cur().id]; save(); paintTune(); refresh(2.2); }
  });

  /* ---------- chrome fades away when idle ---------- */
  var idleT = 0;
  function wake() { de.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(function () { if (playing && tb.getAttribute('aria-expanded') !== 'true') de.classList.add('idle'); }, 7000); }
  ['pointerdown', 'pointermove', 'keydown'].forEach(function (t) { document.addEventListener(t, wake, { passive: true }); });
  wake();

  /* ---------- the air ---------- */
  var cv = $('air'), g = cv.getContext('2d', { alpha: false }), Wd = 0, Ht = 0, dpr = 1;
  function rnd(i) { var x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  var DUST = [], CLOUD = [], RAIN = [], FOG = [], SNOW = [], MOTE = [], i;
  for (i = 0; i < 26; i++) DUST.push({ x: rnd(i + 3), y: rnd(i + 9), s: .15 + rnd(i + 4) * .55, r: 1 + rnd(i + 5) * 2.2, p: rnd(i + 6) * 6.28 });
  for (i = 0; i < 4; i++) CLOUD.push({ x: rnd(i + 60), y: .06 + rnd(i + 61) * .36, w: .3 + rnd(i + 62) * .24, p: rnd(i + 64) * 6.28 });
  for (i = 0; i < 90; i++) RAIN.push({ x: rnd(i + 80), y: rnd(i + 81), z: .4 + rnd(i + 82) * .8 });
  for (i = 0; i < 16; i++) FOG.push({ x: rnd(i + 120), y: .55 + (i / 16) * .45, z: .7 + rnd(i + 121) * 1.3, r: .16 + rnd(i + 122) * .3, p: rnd(i + 123) * 6.28 });
  for (i = 0; i < 70; i++) SNOW.push({ x: rnd(i + 160), y: rnd(i + 161), z: .3 + rnd(i + 162) * .9, p: rnd(i + 163) * 6.28 });
  for (i = 0; i < 6; i++) MOTE.push({ x: rnd(i + 40), y: rnd(i + 41), r: 18 + rnd(i + 42) * 34, p: rnd(i + 43) * 6.28 });
  var sprite = null, spriteCol = '';
  function blob(x, y, R, a, col) {
    if (a < .004 || R < 2) return;
    if (!sprite || spriteCol !== col) { spriteCol = col; sprite = document.createElement('canvas'); sprite.width = sprite.height = 64; var sg = sprite.getContext('2d'), gr = sg.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(' + col + ',1)'); gr.addColorStop(.5, 'rgba(' + col + ',.42)'); gr.addColorStop(1, 'rgba(' + col + ',0)'); sg.fillStyle = gr; sg.fillRect(0, 0, 64, 64); }
    g.globalAlpha = a > 1 ? 1 : a; g.drawImage(sprite, x - R, y - R, R * 2, R * 2);
  }
  function size() { Wd = innerWidth; Ht = innerHeight; dpr = Math.min(2, window.devicePixelRatio || 1) * .5; var w = Math.round(Wd * dpr), h = Math.round(Ht * dpr); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } }
  addEventListener('resize', size); size();
  var SM = {}, lastT = 0, live = 0;
  function sm(k, to, dt, tau) { if (SM[k] == null) SM[k] = to; SM[k] = appr(SM[k], to, dt, tau); return SM[k]; }
  function frame(t) {
    var dt = lastT ? Math.min(64, t - lastT) : 16; lastT = t; size();
    var red = de.classList.contains('red'), play = playing ? 1 : 0;
    live = sm('live', play, dt, play ? 2600 : 3400);
    var k = .55 + .45 * live;   // the air settles a little when the sound rests, never off
    var warm = sm('warm', airV('warm'), dt, 2200), mist = sm('mist', airV('mist'), dt, 1800) * k, rain = sm('rain', airV('rain'), dt, 1800) * k, fog = sm('fog', airV('fog'), dt, 1800) * k,
      dust = sm('dust', airV('dust'), dt, 1800) * k, cloud = sm('cloud', airV('cloud'), dt, 2000) * k, snow = sm('snow', airV('snow'), dt, 2000) * k, dim = sm('dim', S.dim, dt, 1200);
    var bgc = red ? [6, 3, 4] : [4, 7, 11];
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1; g.fillStyle = 'rgb(' + bgc.join(',') + ')'; g.fillRect(0, 0, Wd, Ht);
    var bedC = red ? '255,68,87' : (function () { var w = clamp(warm, 0, 1); return Math.round(150 + 80 * w) + ',' + Math.round(110 + 60 * w) + ',' + Math.round(70 - 10 * w); })();
    var ink = red ? '255,68,87' : '214,224,236', M = Math.max(Wd, Ht), ph = t * .000085;
    // the warm bed: a slow field low in the sky, a nearer veil in front
    var bo = red ? .3 * 2 * (window.__iiGlow == null ? .5 : window.__iiGlow) : .55;
    blob(Wd * .5, Ht * .62, M * .95, .16 * bo, bedC);
    blob(Wd * .48 + Math.sin(ph) * Wd * .1, Ht * .82, M * .72, .32 * bo, bedC);
    blob(Wd * (.36 + .22 * (.5 + .5 * Math.sin(ph))), Ht * .9, M * .5, .2 * bo, bedC);
    blob(Wd * .78, Ht * .42, M * .42, .08 * bo, bedC);
    // mist drifting
    for (i = 0; i < 5; i++) { var mx = ((rnd(i + 200) + t * .0000045 * (i % 2 ? 1 : -1) * (.6 + rnd(i + 201))) % 1 + 1) % 1 * Wd * 1.4 - Wd * .2, my = Ht * (.2 + rnd(i + 202) * .7) + Math.sin(t * .00021 + i) * Ht * .03; blob(mx, my, M * (.35 + rnd(i + 203) * .3), .045 * mist, ink); }
    // haze rising from below
    for (i = 0; i < 2; i++) blob(Wd * (.4 + i * .22), Ht * (.62 + i * .16) - Ht * .06 * Math.sin(t * .00008 + i), M * (.36 - i * .06), .06 * mist, bedC);
    // clouds
    for (i = 0; i < 3; i++) { var c = CLOUD[i], cx = ((c.x + t * .000008 * (.4 + c.w)) % 1) * Wd * 1.3 - Wd * .15, cy = c.y * Ht * .55 + Math.sin(t * .00005 + c.p) * 8; blob(cx, cy, c.w * Wd * .6, .07 * cloud, red ? ink : '228,220,206'); }
    // fog banks, near and far
    var nf = Math.round(4 + 12 * fog);
    for (i = 0; i < nf && fog > .01; i++) { var f = FOG[i]; f.x += .00005 * dt * (.45 + 1 / f.z) * .4; if (f.x > 1.3) f.x = -.3; var sc = 1.15 / f.z, fy = f.y * Ht + Math.sin(t * .00022 + f.p) * Ht * .018; blob(f.x * Wd, fy, f.r * M * .55 * sc, .085 * fog * (.5 + .5 * Math.min(1.35, sc)), ink); }
    // dust motes rising
    g.fillStyle = 'rgb(' + ink + ')';
    for (i = 0; i < DUST.length; i++) { var q = DUST[i], dy = ((q.y - t * .000012 * (.35 + q.s) + 1) % 1); g.globalAlpha = Math.min(.22, dust * .09 * (.35 + q.s) * (.8 + .2 * Math.sin(t * .0007 + q.p))); g.beginPath(); g.arc(q.x * Wd + Math.sin(t * .0002 + q.p) * 6, dy * Ht, q.r, 0, 6.283); g.fill(); }
    // soft bokeh
    for (i = 0; i < MOTE.length; i++) { var mo = MOTE[i]; blob(((mo.x + t * .000004 * (.3 + dust)) % 1) * Wd, ((mo.y + Math.sin(t * .00008 + mo.p) * .02 + 1) % 1) * Ht, mo.r, .05 * dust + .02, bedC); }
    // snow, falling slow
    if (snow > .01) { for (i = 0; i < SNOW.length * clamp(snow, 0, 1); i++) { var s = SNOW[i], sx = (s.x + Math.sin(t * .0004 * s.z + s.p) * .015 + 1) % 1, sy = (s.y + t * .000035 * s.z) % 1; g.globalAlpha = Math.min(.5, .18 + .3 * s.z) * snow; g.beginPath(); g.arc(sx * Wd, sy * Ht, .8 + 1.6 * s.z, 0, 6.283); g.fill(); } }
    // fine rain
    var nr = Math.round(clamp(rain, 0, 1.2) * 70);
    if (nr > 0) { g.globalAlpha = Math.min(.6, .22 + rain * .35); g.strokeStyle = 'rgba(' + (red ? ink : '226,220,210') + ',' + Math.min(.55, .2 + rain * .35) + ')'; g.lineWidth = 1; g.beginPath();
      for (i = 0; i < nr; i++) { var d = RAIN[i], x = (d.x + .06 + 2) % 1, y = (d.y + t * .00018 * .9 * d.z) % 1, L = 8 + d.z * 10; g.moveTo(x * Wd, y * Ht); g.lineTo(x * Wd + .07 * L, y * Ht + L); } g.stroke(); }
    // the horizon glow
    blob(Wd * .5, Ht * 1.02, M * .5, .22 * bo * (.7 + .3 * live), bedC);
    g.globalAlpha = 1; var tg = g.createLinearGradient(0, 0, 0, Ht * .6); tg.addColorStop(0, 'rgba(' + bgc.join(',') + ',.82)'); tg.addColorStop(1, 'rgba(' + bgc.join(',') + ',0)'); g.fillStyle = tg; g.fillRect(0, 0, Wd, Ht * .6);
    $('veil').style.opacity = dim.toFixed(3);
    requestAnimationFrame(frame);
  }
  paintName(); paintDots(); paintHint();
  requestAnimationFrame(frame);
  // a first touch anywhere may open the sound context quietly (no sound until play)
  document.addEventListener('pointerdown', function first() { document.removeEventListener('pointerdown', first, true); }, true);
  if (window.iiBits) window.__wnBits = window.iiBits.init({ app: 'white-noise', heading: 'look', z: 0,
    source: function () { return $('air'); }, mount: function () { return $('tune'); }, before: function () { return document.querySelector('#tune .note'); },
    caption: function () { var w = cur(); return { title: w.name, line: w.line, tag: w.id }; },
    onGlow: function (v) { window.__iiGlow = v; },
    css: 'html.onebit{--ink:#FF4457;--meta:#FF4457;--acc:#FF4457;--acc-rgb:255,68,87}html.onebit #dots button i{background:#FF4457!important}html.onebit #tune{background:rgba(6,3,4,.92)!important}' });
  window.__wn = { go: go, play: setPlaying, state: function () { return { w: cur().id, playing: playing, ctx: AC && AC.state, loop: loopURL }; }, tune: openTune };
})();
