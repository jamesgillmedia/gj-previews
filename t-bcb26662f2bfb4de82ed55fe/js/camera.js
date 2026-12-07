/* ii camera · ii red, the 35 mm one.
   Opens on the 35 wide (1.5× / 35 MM) and stays there unless the lens is changed.
   Familiar, photograph-forward: a full-bleed viewfinder, a plain shutter in a ring, a zoom row, a format chip.
   Tap the shutter for a photo. Hold it to film, from the same frame — no punch-in. While you hold, a small red lock button floats to the left of the shutter; slide onto it or tap it to lock, then tap the shutter to stop.
   Video framing: full sensor (open gate, the default, the same FOV as a still) or widescreen (16:9 guides inside that same FOV).
   Hold on the picture to lock exposure and focus. The last frame opens the Archive. Looks (night, red, 1-bit) live in More. Captures stay in true colour. GJ.camera */
(function (G) {
  'use strict';
  var GJ = G.GJ, store = GJ.store, app = GJ.app, html = document.documentElement, tuneEl = document.getElementById('tune');
  function hap(k) { if (TUNE && TUNE.haptics === false) return; try { GJ.haptic[k](); } catch (e) {} }
  function say(t, ms) { if (GJ.mark && GJ.mark.say) GJ.mark.say(t, ms || 1800); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function clock(sec) { sec = Math.floor(sec); return Math.floor(sec / 60) + ':' + pad(sec % 60); }
  var CS = GJ.camStore;

  var DEF = { holdMs: 320, lockDist: 72, lockFollow: .9, tapStops: true, stillWhileLocked: true, dip: .55, dipMs: 140, haptics: true,
    autoPush: 30, lensHoldMs: 450, evRange: 3, evPer100: 1.2, digitalEV: true, tapFocus: true, lensShow: true,
    zoomMax: 5, zoomEaseMs: 260, pinch: true, zoomStep: .1,
    setSwipe: 64, setWrap: true, setAnimMs: 280, setToast: true,
    c: 1, s: 1, w: 0, v: 0, lookLive: true,
    speed: 1, ease: 'fold', gridOn: false, thirdsOp: .22, focusRing: true, handle: true, sesPill: false,
    vidMbps: 12, vidAudio: true, vidMaxMin: 10, photoQ: .95,
    gapMin: 30, autoName: true, roomLook: 'night', hist: false, level: false, nightSec: 3 };
  var TUNE = {}; (function () { var s = {}; try { s = JSON.parse(localStorage.getItem('ii-camera-tune') || '{}') || {}; } catch (e) {} Object.keys(DEF).forEach(function (k) { TUNE[k] = s[k] != null && typeof s[k] === typeof DEF[k] ? s[k] : DEF[k]; }); })();
  function saveTune() { try { localStorage.setItem('ii-camera-tune', JSON.stringify(TUNE)); } catch (e) {} }
  var EASES = { fold: 'cubic-bezier(.22,.7,.2,1)', cubic: 'cubic-bezier(.65,0,.35,1)', smooth: 'cubic-bezier(.45,0,.2,1)', push: 'cubic-bezier(.16,1,.3,1)' };
  function ms(v) { return Math.round(v / (TUNE.speed || 1)); }
  function applyMotion() { var st = document.documentElement.style; st.setProperty('--ic-ease', EASES[TUNE.ease] || EASES.fold); st.setProperty('--ic-t', ms(260) + 'ms'); st.setProperty('--ic-dip', TUNE.dip); st.setProperty('--ic-dipms', TUNE.dipMs + 'ms'); }

  var SETS = [{ name: '35', c: 1, s: 1, w: 0, v: 0 }], setIdx = 0;
  (function () { try { var s = JSON.parse(localStorage.getItem('ii-camera-sets') || 'null'); if (s && s.list && s.list.length) { SETS = s.list; setIdx = clamp(s.at || 0, 0, SETS.length - 1); } } catch (e) {} })();
  function saveSets() { try { localStorage.setItem('ii-camera-sets', JSON.stringify({ list: SETS, at: setIdx })); } catch (e) {} }

  var LOCK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 11V8a4 4 0 0 1 8 0v3"/><rect x="6" y="11" width="12" height="10" rx="2"/></svg>';
  var FLASH_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M13 2L4 14h7l-1 8 10-14h-7l0-8z" fill="currentColor" stroke="none"/></svg>';
  var MORE_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="6" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="18" cy="12" r="1.6" fill="currentColor"/></svg>';
  var FLIP_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8a8 8 0 0 1 14-3"/><path d="M20 16a8 8 0 0 1-14 3"/><path d="M16 3h4v4M8 21H4v-4"/></svg>';

  var el = document.createElement('div'); el.id = 'iicam'; el.hidden = true; el.setAttribute('role', 'application'); el.setAttribute('aria-label', 'ii red');
  el.innerHTML =
    '<div class="ic-top">' +
      '<button type="button" class="ic-fmt" aria-label="format and video frame">JPEG · FULL</button>' +
      '<p class="ic-rec" hidden><i></i><b>0:00</b></p>' +
      '<div class="ic-tools">' +
        '<button type="button" class="ic-night" aria-label="night mode"><span class="ic-jmoon" aria-hidden="true"></span><b class="ic-nsec">3</b></button>' +
        '<button type="button" class="ic-flash" aria-label="flash"><i>' + FLASH_SVG + '</i></button>' +
        '<button type="button" class="ic-more" aria-label="more"><i>' + MORE_SVG + '</i></button>' +
      '</div></div>' +
    '<p class="ic-locklab" hidden>AE / AF LOCK</p>' +
    '<p class="ic-evread" hidden>0.0</p>' +
    '<div class="ic-frame"><canvas class="ic-view" width="1080" height="1440" aria-label="the viewfinder, 35 mm"></canvas><div class="ic-tint"></div><div class="ic-vig"></div>' +
      '<div class="ic-wideg top" aria-hidden="true"><b></b></div><div class="ic-wideg bot" aria-hidden="true"><b></b></div>' +
      '<div class="ic-grid" hidden><i></i><i></i><i></i><i></i></div>' +
      '<i class="ic-focus" hidden></i><div class="ic-sun" hidden><i></i><b><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.2 5.2l1.7 1.7M17.1 17.1l1.7 1.7M5.2 18.8l1.7-1.7M17.1 6.9l1.7-1.7"/></svg></b></div>' +
      '<canvas class="ic-hist" width="176" height="96" hidden></canvas>' +
      '<div class="ic-level" hidden><i></i></div>' +
      '<p class="ic-toast" hidden></p><p class="ic-exlab" hidden></p></div>' +
    '<div class="ic-dock">' +
      '<div class="ic-zooms" aria-label="lens">' +
        '<button type="button" data-i="0">.5</button>' +
        '<button type="button" data-i="2" class="on">1.5×</button>' +
        '<button type="button" data-i="3">2</button>' +
        '<button type="button" data-i="5">5</button></div>' +
      '<div class="ic-dial" hidden></div>' +
      '<div class="ic-row">' +
        '<button type="button" class="ic-thumb" hidden aria-label="the library"><img alt=""></button>' +
        '<div class="ic-shutwrap">' +
          '<button type="button" class="ic-shutter" aria-label="shutter: tap for a photo, hold to film"><i></i></button>' +
          '<button type="button" class="ic-lockrec" hidden aria-label="lock recording">' + LOCK_SVG + '</button>' +
        '</div>' +
        '<button type="button" class="ic-flip" aria-label="flip the camera">' + FLIP_SVG + '</button>' +
      '</div></div>' +
    '<div class="ic-moreSheet" hidden></div>' +
    '<div class="ct" hidden></div>';
  document.body.appendChild(el);
  var Q = function (s) { return el.querySelector(s); }, view = Q('.ic-view'), g = view.getContext('2d', { willReadFrequently: true });
  var video = document.createElement('video'); video.playsInline = true; video.muted = true; video.setAttribute('playsinline', ''); video.autoplay = true; video.style.cssText = 'position:absolute;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none';
  el.appendChild(video);
  var stream = null, track = null, caps = {}, example = null, on = false, raf = 0, last = 0;
  var ZT = 1, ZC = 1, EV = 0, EVC = 0, lens = 'free', LK = { c: 1, s: 1, w: 0, v: 0 }, LC = { c: 1, s: 1, w: 0, v: 0 };
  var GLASS = [
    { x: 0.5, mm: 13, uw: true, row: true },
    { x: 1, mm: 24, row: false },
    { x: 1.5, mm: 35, row: true },
    { x: 2, mm: 48, row: true },
    { x: 3, mm: 72, row: false },
    { x: 5, mm: 120, row: true }
  ];
  var LENS_I = 2; // always opens on 1.5× / 35 MM
  var FD = 0.5, facing = 'environment', vidFrame = 'full', nightOn = true, flashOn = false, haveUW = false;
  var showHist = !!TUNE.hist, showLevel = !!TUNE.level, moreOpen = false;
  var wideCv = null, recStreamCv = null;
  var STATE_KEY = 'ii-camera-state';

  function glass() { return GLASS[LENS_I] || GLASS[2]; }
  function lensMm() { var L = glass(); return (L.uw && !haveUW) ? 24 : L.mm; }
  function cropK() { return (lensMm() / 24) * ZC; }

  function start() {
    var lab = Q('.ic-exlab');
    function fallback(why) { stream = null; track = null; var S_ = (G.GJ_SAMPLES || [])[2] || (G.GJ_SAMPLES || [])[0]; if (S_) { example = new Image(); example.src = S_.file; } lab.hidden = false; lab.textContent = 'example frame · ' + why; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { fallback('the camera isn’t available here'); return; }
    var cons = { video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false };
    if (glass().uw && facing === 'environment') {
      try { cons.video = Object.assign({ facingMode: { ideal: facing } }, cons.video, { width: { ideal: 1920 } }); } catch (e) {}
    }
    navigator.mediaDevices.getUserMedia(cons).then(function (s) {
      stream = s; track = s.getVideoTracks()[0]; caps = track.getCapabilities ? (track.getCapabilities() || {}) : {};
      video.srcObject = s; example = null; lab.hidden = true; var p = video.play(); if (p && p.catch) p.catch(function () {});
      applyFlash(); applyNight();
    }).catch(function () { fallback('the camera isn’t available here'); });
  }
  function stop() { if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; track = null; video.srcObject = null; }
  function srcDims() { if (example && example.naturalWidth) return [example.naturalWidth, example.naturalHeight, example]; if (video.videoWidth) return [video.videoWidth, video.videoHeight, video]; return null; }
  function crop() {
    var d = srcDims(); if (!d) return null;
    var vw = d[0], vh = d[1], k = cropK(), tw, th;
    if (vw / vh > 3 / 4) { th = vh; tw = vh * 3 / 4; } else { tw = vw; th = vw * 4 / 3; }
    tw /= k; th /= k;
    return { x: (vw - tw) / 2, y: (vh - th) / 2, w: tw, h: th, src: d[2] };
  }
  function gain(ctx, w, h, gn) {
    if (!gn || Math.abs(gn - 1) < .02) return;
    if (gn < 1) { ctx.fillStyle = 'rgba(0,0,0,' + (1 - gn) + ')'; ctx.fillRect(0, 0, w, h); return; }
    try { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,255,255,' + Math.min(.85, (gn - 1) * .5) + ')'; ctx.fillRect(0, 0, w, h); ctx.globalCompositeOperation = 'source-over'; } catch (e) {}
  }
  function hwEV() { return !!(caps && caps.exposureCompensation && track); }
  function evGain() { return TUNE.digitalEV && !hwEV() ? Math.pow(2, EVC) : 1; }
  function frame(t) {
    var c = crop(); if (!c) return;
    g.drawImage(c.src, c.x, c.y, c.w, c.h, 0, 0, view.width, view.height);
    gain(g, view.width, view.height, evGain());
    paintLook();
    if (showHist) drawHist();
    if (rec && vidFrame === 'wide' && wideCv) {
      var w = view.width, h = Math.round(w * 9 / 16), y = (view.height - h) / 2;
      if (wideCv.width !== w) { wideCv.width = w; wideCv.height = h; }
      wideCv.getContext('2d').drawImage(view, 0, y, w, h, 0, 0, w, h);
    }
  }
  function loop(t) { if (!on) return; if (t - last > 12) { last = t; EVC += (EV - EVC) * .25; ZC += ((ZT) - ZC) * .28; ['c', 's', 'w', 'v'].forEach(function (q) { LC[q] += (LK[q] - LC[q]) * .2; }); frame(t); if (rec) paintRec(); } raf = requestAnimationFrame(loop); }
  function paintLook() {
    if (!TUNE.lookLive) { Q('.ic-tint').style.background = 'none'; return; }
    // looks preview only; the original is never touched
  }

  function setZoom(v) { ZT = clamp(Math.round(v / .01) * .01, 1, TUNE.zoomMax); persist(); }
  function setEV(v) { EV = clamp(Math.round(v * 20) / 20, -TUNE.evRange, TUNE.evRange); if (hwEV()) { try { track.applyConstraints({ advanced: [{ exposureCompensation: clamp(EV, caps.exposureCompensation.min, caps.exposureCompensation.max) }] }).catch(function () {}); } catch (e) {} } paintEv(); persist(); }
  function hw(modes) { if (!track) return; try { track.applyConstraints({ advanced: [modes] }).catch(function () {}); } catch (e) {} }
  function hwFocus(v) { FD = clamp(v, 0, 1); if (caps && caps.focusMode) { try { hw({ focusMode: 'manual', focusDistance: FD }); } catch (e) {} } persist(); }
  function setLens(s, quiet) {
    if (s === lens) { paintLock(); return; }
    lens = s;
    paintLock();
    persist();
  }
  function setGlass(i, quiet) {
    i = clamp(i | 0, 0, GLASS.length - 1);
    LENS_I = i;
    ZT = 1; ZC = 1;
    paintZooms();
    if (!quiet) { toast(labelGlass(GLASS[i])); hap('commit'); }
    persist();
  }
  function labelGlass(L) { var mm = (L.uw && !haveUW) ? 24 : L.mm; return L.x + '× · ' + mm + ' MM'; }
  function paintZooms() {
    [].forEach.call(Q('.ic-zooms').querySelectorAll('button'), function (b) {
      b.classList.toggle('on', +b.dataset.i === LENS_I);
    });
    paintDial();
  }
  function paintDial() {
    var d = Q('.ic-dial'), h = '', i, L, ang, span = 72, mm, lab;
    for (i = 0; i < GLASS.length; i++) {
      L = GLASS[i]; ang = (i - (GLASS.length - 1) / 2) * (span / (GLASS.length - 1));
      mm = (L.uw && !haveUW) ? 24 : L.mm;
      lab = L.x < 1 ? String(L.x) : (L.x === 1.5 ? '1.5×' : String(L.x));
      h += '<b class="' + (i === LENS_I ? 'on' : '') + '" style="transform:rotate(' + ang.toFixed(2) + 'deg)">' + lab + '<i>' + mm + ' MM</i></b>';
    }
    d.innerHTML = h;
    el.classList.toggle('dialing', !d.hidden);
  }
  function paintLock() {
    var onL = lens === 'lock';
    el.classList.toggle('ae-lock', onL);
    Q('.ic-locklab').hidden = !onL;
    if (!onL && Q('.ic-focus').hidden) Q('.ic-sun').hidden = true;
    if (onL && Q('.ic-sun').hidden) {
      var r = Q('.ic-frame').getBoundingClientRect();
      placeFocus(r.left + r.width * 0.5, r.top + r.height * 0.42);
    }
    paintEv();
  }
  function paintEv() {
    var r = Q('.ic-evread');
    r.hidden = !(lens === 'lock' || Math.abs(EV) > .04);
    r.textContent = (EV > 0 ? '+' : '') + EV.toFixed(1);
    if (lens === 'lock') {
      var wrap = Q('.ic-sun'), knob = Q('.ic-sun b'), t = (EV + TUNE.evRange) / (2 * TUNE.evRange);
      wrap.classList.toggle('rail', Math.abs(EV) > .04);
      knob.style.top = (Math.abs(EV) > .04) ? ((1 - t) * 100) + '%' : '50%';
    }
  }
  function paintFmt() {
    var b = Q('.ic-fmt');
    b.textContent = vidFrame === 'wide' ? 'JPEG  WIDE' : 'JPEG';
  }
  function paintNight() {
    Q('.ic-night').classList.toggle('on', nightOn);
    Q('.ic-nsec').textContent = String(TUNE.nightSec || 3);
  }
  function paintFlash() { Q('.ic-flash').classList.toggle('off', !flashOn); }
  function paintFrame() {
    Q('.ic-grid').hidden = !TUNE.gridOn;
    el.classList.toggle('wide', vidFrame === 'wide');
    Q('.ic-hist').hidden = !showHist;
    Q('.ic-level').hidden = !showLevel;
    var frac = 1 - ((9 / 16) / (4 / 3));
    Q('.ic-wideg.top').style.height = Q('.ic-wideg.bot').style.height = ((frac / 2) * 100).toFixed(3) + '%';
    paintFmt(); paintNight(); paintFlash(); paintLock(); paintZooms();
  }
  function persist() {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({
        ev: EV, zoom: ZT, focus: FD, lock: lens === 'lock', look: curLook(), setIdx: setIdx,
        vidFrame: vidFrame, facing: facing, night: nightOn, flash: flashOn, hist: showHist, level: showLevel, grid: TUNE.gridOn
      }));
    } catch (e) {}
  }
  function restore() {
    try {
      var st = JSON.parse(localStorage.getItem(STATE_KEY) || 'null'); if (!st) return;
      if (st.ev != null) EV = +st.ev; if (st.zoom != null) ZT = +st.zoom; if (st.focus != null) FD = +st.focus;
      if (st.vidFrame === 'wide' || st.vidFrame === 'full') vidFrame = st.vidFrame;
      if (st.facing === 'user' || st.facing === 'environment') facing = st.facing;
      if (st.night != null) nightOn = !!st.night; if (st.flash != null) flashOn = !!st.flash;
      if (st.hist != null) showHist = !!st.hist; if (st.level != null) showLevel = !!st.level;
      if (st.grid != null) TUNE.gridOn = !!st.grid;
      if (st.lock) setLens('lock', true);
      if (st.look && LK) { ['c', 's', 'w', 'v'].forEach(function (q) { if (st.look[q] != null) LK[q] = st.look[q]; }); }
    } catch (e) {}
  }
  function applyFlash() { if (!track || !caps.torch) return; try { track.applyConstraints({ advanced: [{ torch: !!flashOn }] }).catch(function () {}); } catch (e) {} }
  function applyNight() {
    if (!track) return;
    try {
      if (nightOn && caps.exposureTime) {
        var sec = (TUNE.nightSec || 3) * 1000;
        var max = caps.exposureTime.max || sec;
        hw({ exposureMode: 'manual', exposureTime: Math.min(sec, max) });
      } else if (caps.exposureMode) hw({ exposureMode: 'continuous' });
    } catch (e) {}
  }

  var toastT = 0;
  function toast(t) { if (!TUNE.setToast) return; var p = Q('.ic-toast'); p.textContent = t; p.hidden = false; p.classList.remove('out'); void p.offsetWidth; p.classList.add('in'); clearTimeout(toastT); toastT = setTimeout(function () { p.classList.remove('in'); p.classList.add('out'); setTimeout(function () { p.hidden = true; }, ms(300)); }, 1100); }
  function curLook() { return { c: +LK.c, s: +LK.s, w: +LK.w, v: +LK.v }; }
  function dip() { el.classList.add('dip'); setTimeout(function () { el.classList.remove('dip'); }, TUNE.dipMs); }
  function thumbFrom(srcCanvas) {
    return new Promise(function (ok) { var cv = document.createElement('canvas'); cv.width = 270; cv.height = 360; var x = cv.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(srcCanvas, 0, 0, 270, 360);
      cv.toBlob(function (b) { ok(b); }, 'image/jpeg', .82); });
  }
  function meta(kind) { var s = SETS[setIdx] || {}; return { kind: kind, lens: String(lensMm()), zoom: +cropK().toFixed(2), ev: +EV.toFixed(2), ae: lens, set: s.name || '35', look: curLook(), example: !!example, at: Date.now(), frame: vidFrame }; }
  function shoot() {
    var c = crop(); if (!c) return; var w = Math.max(2, Math.round(c.w)), h = Math.max(2, Math.round(c.h)), mx = 4032; if (w > mx) { h = Math.round(h * mx / w); w = mx; }
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h; var x = cv.getContext('2d'); x.drawImage(c.src, c.x, c.y, c.w, c.h, 0, 0, w, h); gain(x, w, h, evGain());
    var m = meta('photo'); m.w = w; m.h = h; m.mime = 'image/jpeg'; dip(); hap('commit');
    Promise.all([new Promise(function (ok) { cv.toBlob(ok, 'image/jpeg', TUNE.photoQ); }), thumbFrom(cv)]).then(function (r) { var it = CS.add(m, r[0], r[1]); afterSave(it); });
  }
  var rec = null, audioTrack = null;
  function pickMime() { var L = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']; for (var i = 0; i < L.length; i++) { try { if (G.MediaRecorder && MediaRecorder.isTypeSupported(L[i])) return L[i]; } catch (e) {} } return ''; }
  function getAudio() {
    if (!TUNE.vidAudio || audioTrack || !navigator.mediaDevices) return Promise.resolve(audioTrack);
    return navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) { audioTrack = s.getAudioTracks()[0]; return audioTrack; }, function () { return null; });
  }
  function recCanvas() {
    if (vidFrame !== 'wide') return view;
    if (!wideCv) wideCv = document.createElement('canvas');
    var w = view.width, h = Math.round(w * 9 / 16);
    if (wideCv.width !== w) { wideCv.width = w; wideCv.height = h; }
    wideCv.getContext('2d').drawImage(view, 0, (view.height - h) / 2, w, h, 0, 0, w, h);
    return wideCv;
  }
  function startRec(mode) {
    if (rec || !G.MediaRecorder || !view.captureStream) { if (!G.MediaRecorder || !view.captureStream) say('this browser can’t film here', 2200); return false; }
    var src = recCanvas(), mime = pickMime(), cs;
    try { cs = src.captureStream(30); } catch (e) { say('this browser can’t film here', 2200); return false; }
    rec = { mode: mode, t0: performance.now(), chunks: [], mime: mime, meta: meta('video'), first: null, stopped: false, src: src };
    thumbFrom(view, '').then(function (b) { if (rec) rec.first = b; });
    getAudio().then(function (a) { if (a && rec && !rec.stopped) { try { cs.addTrack(a); } catch (e) {} } rec && startMR(cs); }); return true;
  }
  function startMR(cs) {
    if (!rec || rec.mr) return; var o = { videoBitsPerSecond: TUNE.vidMbps * 1e6 }; if (rec.mime) o.mimeType = rec.mime;
    try { rec.mr = new MediaRecorder(cs, o); } catch (e) { try { rec.mr = new MediaRecorder(cs); } catch (e2) { rec = null; say('this browser can’t film here', 2200); paintRecUI(); return; } }
    rec.mr.ondataavailable = function (e) { if (e.data && e.data.size) rec.chunks.push(e.data); }; rec.mr.start(500); paintRecUI();
  }
  function stopRec() {
    if (!rec || rec.stopped) return; var r = rec; r.stopped = true; r.dur = (performance.now() - r.t0) / 1000;
    var fin = function () { var blob = new Blob(r.chunks, { type: r.mr && r.mr.mimeType || r.mime || 'video/mp4' }); rec = null; paintRecUI();
      if (!blob.size || r.dur < .4) { return; }
      var m = r.meta; m.w = r.src ? r.src.width : view.width; m.h = r.src ? r.src.height : view.height; m.dur = +r.dur.toFixed(1); m.mime = blob.type;
      var tp = r.first ? Promise.resolve(r.first) : thumbFrom(view); tp.then(function (t) { return relabel(t, clock(r.dur)); }).then(function (t) { afterSave(CS.add(m, blob, t)); }); };
    if (r.mr && r.mr.state !== 'inactive') { r.mr.onstop = fin; try { r.mr.stop(); } catch (e) { fin(); } } else fin();
    hap('commit');
  }
  function relabel(blob, label) { return new Promise(function (ok) { var im = new Image(), u = URL.createObjectURL(blob); im.onload = function () { URL.revokeObjectURL(u); var cv = document.createElement('canvas'); cv.width = 270; cv.height = 360; var x = cv.getContext('2d'); x.drawImage(im, 0, 0, 270, 360); x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(0, 316, 270, 44); x.fillStyle = '#e8e4dc'; x.font = '600 22px sans-serif'; x.textBaseline = 'middle'; x.fillText('▶  ' + label, 14, 338); cv.toBlob(function (b) { ok(b || blob); }, 'image/jpeg', .82); }; im.onerror = function () { ok(blob); }; im.src = u; }); }
  function paintRec() { var b = Q('.ic-rec b'); if (b && rec) { b.textContent = clock((performance.now() - rec.t0) / 1000); if ((performance.now() - rec.t0) / 1000 > TUNE.vidMaxMin * 60) stopRec(); } }
  function paintRecUI() {
    var r = Q('.ic-rec'); r.hidden = !rec;
    el.classList.toggle('recording', !!rec);
    el.classList.toggle('locked', !!rec && rec.mode === 'locked');
    var lockb = Q('.ic-lockrec');
    lockb.hidden = !rec;
    lockb.classList.toggle('on', !!(rec && rec.mode === 'locked'));
  }
  function afterSave(it) { paintThumb(); if (GJ.camLib) GJ.camLib.stale(); }
  function paintThumb() { var t = Q('.ic-thumb'), it = CS.last(); t.hidden = !it; if (it) CS.thumbUrl(it.id).then(function (u) { t.querySelector('img').src = u; t.dataset.kind = it.kind; }); }

  function hitLock(x, y) {
    var b = Q('.ic-lockrec'); if (b.hidden) return false;
    var r = b.getBoundingClientRect();
    return x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 8 && y <= r.bottom + 8;
  }
  function lockRec() { if (rec && rec.mode !== 'locked') { rec.mode = 'locked'; paintRecUI(); hap('commit'); } }

  var sh = Q('.ic-shutter'), gs = null;
  sh.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  sh.addEventListener('pointerdown', function (e) {
    if (e.button && e.button !== 0) return;
    sh.classList.add('down'); sh.setPointerCapture(e.pointerId);
    gs = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: performance.now(), rec: false, locked: false, stopTap: !!(rec && rec.mode === 'locked') };
  });
  sh.addEventListener('pointermove', function (e) {
    if (!gs || e.pointerId !== gs.id) return;
    if (gs.rec && !gs.locked && hitLock(e.clientX, e.clientY)) { gs.locked = true; lockRec(); }
  });
  function shUp(e) {
    if (!gs || e.pointerId !== gs.id) return;
    sh.classList.remove('down');
    var q = gs; gs = null;
    try { sh.releasePointerCapture(e.pointerId); } catch (ex) {}
    if (q.stopTap) { stopRec(); return; }
    if (q.rec) {
      if (hitLock(e.clientX, e.clientY)) lockRec();
      if (!q.locked && !(rec && rec.mode === 'locked')) stopRec();
      return;
    }
    if (performance.now() - q.t0 < TUNE.holdMs) shoot();
  }
  sh.addEventListener('pointerup', shUp); sh.addEventListener('pointercancel', shUp);
  setInterval(function () {
    if (!gs || gs.rec || gs.stopTap || rec) return;
    if (performance.now() - gs.t0 >= TUNE.holdMs) { gs.rec = true; startRec('hold'); Q('.ic-lockrec').hidden = false; hap('tick'); }
  }, 40);

  Q('.ic-lockrec').addEventListener('pointerdown', function (e) { e.preventDefault(); e.stopPropagation(); lockRec(); });

  /* zoom row + hold for the curved dial */
  var zooms = Q('.ic-zooms'), zgs = null;
  zooms.addEventListener('pointerdown', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    zgs = { id: e.pointerId, i0: +b.dataset.i, x0: e.clientX, t0: performance.now(), held: false };
    zooms.setPointerCapture(e.pointerId);
  });
  zooms.addEventListener('pointermove', function (e) {
    if (!zgs || e.pointerId !== zgs.id) return;
    if (!zgs.held && (performance.now() - zgs.t0 > 280 || Math.abs(e.clientX - zgs.x0) > 16)) { zgs.held = true; Q('.ic-dial').hidden = false; el.classList.add('dialing'); }
    if (zgs.held) {
      var dx = e.clientX - zgs.x0, step = Math.round(dx / 42);
      setGlass(clamp(zgs.i0 + step, 0, GLASS.length - 1), true);
    }
  });
  function zUp(e) {
    if (!zgs || e.pointerId !== zgs.id) return;
    var q = zgs; zgs = null;
    if (!q.held) { var b = e.target.closest && e.target.closest('button'); setGlass(b && b.dataset.i != null ? +b.dataset.i : q.i0); }
    setTimeout(function () { if (!zgs) { Q('.ic-dial').hidden = true; el.classList.remove('dialing'); } }, 700);
  }
  zooms.addEventListener('pointerup', zUp); zooms.addEventListener('pointercancel', zUp);

  /* viewfinder: tap focus, hold AE/AF, sun EV, pinch, swipe looks, swipe up Tune */
  var fr = Q('.ic-frame'), P = {}, fs = null, pinch0 = null, sunG = null;
  fr.addEventListener('pointerdown', function (e) {
    if (e.target.closest('.ic-sun')) return;
    P[e.pointerId] = { x: e.clientX, y: e.clientY };
    if (Object.keys(P).length === 2) {
      var a = Object.values(P); pinch0 = { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), z: ZT, i: LENS_I };
    }
    fs = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: performance.now(), moved: false, done: false };
  });
  fr.addEventListener('pointermove', function (e) {
    if (P[e.pointerId]) { P[e.pointerId] = { x: e.clientX, y: e.clientY }; }
    if (pinch0 && Object.keys(P).length >= 2 && TUNE.pinch) {
      var a = Object.values(P), d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
      setZoom(pinch0.z * (d / Math.max(8, pinch0.d)));
      return;
    }
    if (!fs || e.pointerId !== fs.id) return;
    var dx = e.clientX - fs.x0, dy = e.clientY - fs.y0;
    if (Math.abs(dx) + Math.abs(dy) > 12) fs.moved = true;
    if (fs.done) return;
    if (lens === 'lock' && Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { setEV(EV - dy * TUNE.evPer100 / 100); fs.y0 = e.clientY; }
    else if (dy < -56 && Math.abs(dy) > Math.abs(dx) * 1.3) { fs.done = true; openTune(); }
    else if (fs.moved && Math.abs(dx) > TUNE.setSwipe && Math.abs(dx) > Math.abs(dy) * 1.2) { fs.done = true; applySet(setIdx + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1); }
  });
  function fUp(e) {
    var was = fs; delete P[e.pointerId]; if (Object.keys(P).length < 2) pinch0 = null;
    if (!Object.keys(P).length) {
      fs = null;
      if (was && !was.moved && !was.done) {
        var hold = performance.now() - was.t0;
        if (hold >= 450) { setLens(lens === 'lock' ? 'free' : 'lock'); hap('commit'); focusAt(e.clientX, e.clientY, true); }
        else if (hold < 400 && TUNE.tapFocus) focusAt(e.clientX, e.clientY, false);
      }
    }
  }
  fr.addEventListener('pointerup', fUp); fr.addEventListener('pointercancel', function (e) { delete P[e.pointerId]; fs = null; pinch0 = null; });
  function placeFocus(x, y) {
    var r = fr.getBoundingClientRect(), f = Q('.ic-focus'), sun = Q('.ic-sun');
    var lx = x - r.left, ly = y - r.top;
    f.hidden = false; f.style.left = lx + 'px'; f.style.top = ly + 'px';
    sun.hidden = false; sun.classList.add('on');
    sun.style.left = (lx + 44) + 'px'; sun.style.top = ly + 'px';
  }
  function focusAt(x, y, keep) {
    var r = fr.getBoundingClientRect(), f = Q('.ic-focus'), sun = Q('.ic-sun');
    if (TUNE.focusRing) {
      placeFocus(x, y);
      f.classList.remove('go'); void f.offsetWidth;
      if (!keep) {
        f.classList.add('go');
        clearTimeout(f._t);
        f._t = setTimeout(function () { if (lens !== 'lock') { f.hidden = true; sun.hidden = true; } }, 1100);
      }
    }
    try { if (track && caps.pointsOfInterest !== undefined) track.applyConstraints({ advanced: [{ pointsOfInterest: [{ x: (x - r.left) / r.width, y: (y - r.top) / r.height }] }] }).catch(function () {}); } catch (e) {}
    hap('tick');
  }
  Q('.ic-sun').addEventListener('pointerdown', function (e) { e.stopPropagation(); sunG = { y: e.clientY, ev: EV }; Q('.ic-sun').setPointerCapture(e.pointerId); });
  Q('.ic-sun').addEventListener('pointermove', function (e) { if (!sunG) return; setEV(sunG.ev - (e.clientY - sunG.y) * TUNE.evPer100 / 100); });
  Q('.ic-sun').addEventListener('pointerup', function () { sunG = null; });

  Q('.ic-thumb').addEventListener('click', function () { openLib(); });
  function openLib() { if (!CS.count()) { say('nothing here yet · take a photo or hold to film', 2200); return; } if (rec) return; suspend(); GJ.camLib.open({ fromCam: true, focusLast: true }); }

  Q('.ic-flip').addEventListener('click', function () {
    facing = facing === 'environment' ? 'user' : 'environment'; persist(); stop(); start(); hap('tick');
  });
  Q('.ic-night').addEventListener('click', function () { nightOn = !nightOn; paintNight(); applyNight(); persist(); hap('tick'); });
  Q('.ic-flash').addEventListener('click', function () { flashOn = !flashOn; paintFlash(); applyFlash(); persist(); hap('tick'); });
  Q('.ic-fmt').addEventListener('click', function () { setVidFrame(vidFrame === 'full' ? 'wide' : 'full'); hap('tick'); });
  function setVidFrame(v) { vidFrame = v === 'wide' ? 'wide' : 'full'; paintFrame(); persist(); toast(vidFrame === 'wide' ? 'widescreen · 16:9 guides, same FOV' : 'full sensor · open gate'); }

  function applySet(i, dir, quiet) {
    if (!SETS.length) return;
    if (TUNE.setWrap) { i = ((i % SETS.length) + SETS.length) % SETS.length; } else i = clamp(i, 0, SETS.length - 1);
    if (i === setIdx && !quiet) return;
    setIdx = i; var s = SETS[i]; if (s) { LK.c = s.c; LK.s = s.s; LK.w = s.w; LK.v = s.v; }
    saveSets(); if (!quiet) toast(s && s.name || '');
  }

  /* More */
  var more = Q('.ic-moreSheet');
  function renderMore() {
    var look = (GJ.camLook && GJ.camLook.get && GJ.camLook.get()) || 'night';
    more.innerHTML = '<h3>More</h3>' +
      '<div class="row"><span>the room</span><div class="seg">' +
        '<button type="button" class="opt' + (look === 'night' ? ' on' : '') + '" data-k="look" data-v="night">night</button>' +
        '<button type="button" class="opt' + (look === 'red' ? ' on' : '') + '" data-k="look" data-v="red">red</button>' +
        '<button type="button" class="opt' + (look === 'bit' ? ' on' : '') + '" data-k="look" data-v="bit">1-bit</button></div></div>' +
      '<div class="row"><span>video frame</span><div class="seg">' +
        '<button type="button" class="opt' + (vidFrame === 'full' ? ' on' : '') + '" data-k="frame" data-v="full">full sensor</button>' +
        '<button type="button" class="opt' + (vidFrame === 'wide' ? ' on' : '') + '" data-k="frame" data-v="wide">widescreen</button></div></div>' +
      '<div class="row"><span>grid</span><button type="button" class="opt' + (TUNE.gridOn ? ' on' : '') + '" data-k="grid">' + (TUNE.gridOn ? 'on' : 'off') + '</button></div>' +
      '<div class="row"><span>histogram</span><button type="button" class="opt' + (showHist ? ' on' : '') + '" data-k="hist">' + (showHist ? 'on' : 'off') + '</button></div>' +
      '<div class="row"><span>level</span><button type="button" class="opt' + (showLevel ? ' on' : '') + '" data-k="level">' + (showLevel ? 'on' : 'off') + '</button></div>' +
      '<div class="row"><span>still format</span><button type="button" class="opt on" disabled>JPEG</button></div>' +
      '<button type="button" class="done">done</button>';
  }
  function openMore() { if (moreOpen || rec) return; moreOpen = true; renderMore(); more.hidden = false; }
  function closeMore() { moreOpen = false; more.hidden = true; }
  Q('.ic-more').addEventListener('click', function () { if (moreOpen) closeMore(); else openMore(); });
  more.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('done')) { closeMore(); return; }
    var k = b.dataset.k;
    if (k === 'look' && GJ.camLook && GJ.camLook.set) GJ.camLook.set(b.dataset.v);
    if (k === 'frame') setVidFrame(b.dataset.v);
    if (k === 'grid') { TUNE.gridOn = !TUNE.gridOn; saveTune(); }
    if (k === 'hist') { showHist = !showHist; TUNE.hist = showHist; saveTune(); persist(); }
    if (k === 'level') { showLevel = !showLevel; TUNE.level = showLevel; saveTune(); persist(); }
    paintFrame(); renderMore(); hap('tick');
  });

  function drawHist() {
    var cv = Q('.ic-hist'), x = cv.getContext('2d'), w = cv.width, h = cv.height, data, i, bins = new Array(32), p, l;
    try { data = g.getImageData(0, 0, view.width, view.height).data; } catch (e) { return; }
    for (i = 0; i < 32; i++) bins[i] = 0;
    for (i = 0; i < data.length; i += 32) { l = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]; bins[Math.min(31, l >> 3)]++; }
    var mx = 1; for (i = 0; i < 32; i++) if (bins[i] > mx) mx = bins[i];
    x.clearRect(0, 0, w, h); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(243,243,238,.75)';
    for (i = 0; i < 32; i++) { var bh = (bins[i] / mx) * (h - 4); x.fillRect(i * (w / 32) + 1, h - bh, w / 32 - 2, bh); }
  }
  if (G.DeviceOrientationEvent) {
    G.addEventListener('deviceorientation', function (e) {
      if (!showLevel || !on) return;
      var ang = e.gamma || 0;
      Q('.ic-level').style.transform = 'rotate(' + clamp(ang, -30, 30) + 'deg)';
    });
  }

  /* Tune (deep numbers, swipe up) */
  var tuneOpen = false, ct = Q('.ct');
  var R_ = function (k, label, min, max, step, unit, note) { return { t: 'range', k: k, label: label, min: min, max: max, step: step, unit: unit || '', note: note }; };
  var T_ = function (k, label, note) { return { t: 'toggle', k: k, label: label, note: note }; };
  var GROUPS = [
    { id: 'shutter', name: 'shutter', sub: function () { return 'hold ' + TUNE.holdMs + ' ms'; }, rows: [R_('holdMs', 'hold to film after', 150, 900, 10, ' ms'), T_('tapStops', 'tap stops a locked recording'), R_('dip', 'dim on capture (never a white flash)', 0, .9, .05), T_('haptics', 'haptics (where the phone allows)')] },
    { id: 'lens', name: 'lens · 35', sub: function () { return lensMm() + ' mm' + (lensMm() === 35 ? ' · the wide' : '') + (lens === 'lock' ? ' · AE/AF locked' : ''); }, rows: [R_('lensHoldMs', 'hold on the picture to lock after', 250, 1000, 10, ' ms'), R_('evRange', 'exposure range, ±', 1, 5, .5, ' ev'), T_('digitalEV', 'digital exposure when the phone has no control'), T_('tapFocus', 'tap to focus'), T_('focusRing', 'show the focus square')] },
    { id: 'frame', name: 'frame', sub: function () { return '3:4 · 35 mm' + (TUNE.gridOn ? ' · thirds' : ''); }, rows: [T_('gridOn', 'thirds'), T_('hist', 'histogram'), T_('level', 'level')] }
  ];
  function fmtv(r, v) { return r.unit === ' ev' || r.unit === '×' ? (+v).toFixed(2) + (r.unit || '') : (Math.round(v) + (r.unit || '')); }
  function renderTune() {
    var g, r, h = '<div class="ct-top"><b>TUNE · CAMERA</b><button type="button" class="ct-done">done</button></div>';
    for (g = 0; g < GROUPS.length; g++) {
      h += '<div class="ct-g"><h4>' + GROUPS[g].name + '</h4><p>' + GROUPS[g].sub() + '</p>';
      GROUPS[g].rows.forEach(function (row) {
        if (row.t === 'toggle') h += '<label class="ct-t">' + row.label + '<input type="checkbox" data-k="' + row.k + '"' + (TUNE[row.k] ? ' checked' : '') + '></label>';
        else h += '<label class="ct-r">' + row.label + '<input type="range" data-k="' + row.k + '" min="' + row.min + '" max="' + row.max + '" step="' + row.step + '" value="' + TUNE[row.k] + '"><output>' + fmtv(row, TUNE[row.k]) + '</output></label>';
      });
      h += '</div>';
    }
    ct.innerHTML = h;
  }
  function openTune() { if (tuneOpen || rec) return; tuneOpen = true; renderTune(); ct.hidden = false; el.classList.add('tuning'); hap('tick'); }
  function closeTune() { if (!tuneOpen) return; tuneOpen = false; el.classList.remove('tuning'); setTimeout(function () { if (!tuneOpen) ct.hidden = true; }, ms(300)); }
  ct.addEventListener('input', function (e) { var i = e.target; if (i.type === 'range') { TUNE[i.dataset.k] = +i.value; var o = i.parentNode.querySelector('output'); var row = null; GROUPS.forEach(function (g) { g.rows.forEach(function (r) { if (r.k === i.dataset.k) row = r; }); }); if (o && row) o.textContent = fmtv(row, +i.value); saveTune(); applyMotion(); paintFrame(); } });
  ct.addEventListener('change', function (e) { var i = e.target; if (i.type === 'checkbox') { TUNE[i.dataset.k] = i.checked; if (i.dataset.k === 'hist') showHist = i.checked; if (i.dataset.k === 'level') showLevel = i.checked; saveTune(); paintFrame(); } });
  ct.addEventListener('click', function (e) { if (e.target.closest('.ct-done')) closeTune(); });

  function suspend() { on = false; cancelAnimationFrame(raf); stop(); closeMore(); el.hidden = true; html.classList.remove('camming'); persist(); }
  function open() {
    if (on) { return; }
    on = true; el.hidden = false; html.classList.add('camming');
    applyMotion(); restore();
    LENS_I = 2; ZT = 1; ZC = 1; // always opens on the 35 wide
    paintFrame(); paintThumb();
    start(); last = 0; raf = requestAnimationFrame(loop);
  }
  function close() { if (!on) return; if (rec) stopRec(); closeTune(); closeMore(); suspend(); }
  document.addEventListener('visibilitychange', function () { if (document.hidden && rec) stopRec(); });
  if (GJ.app && GJ.app.closeAny) {
    var c0 = GJ.app.closeAny;
    GJ.app.closeAny = function () { if (moreOpen) { closeMore(); return true; } if (tuneOpen) { closeTune(); return true; } if (on) { close(); return true; } return c0.apply(this, arguments); };
  }

  if (tuneEl) tuneEl.addEventListener('click', function (e) { var x = e.target.closest('button[data-t]'); if (!x) return; if (x.dataset.t === 'camera') { if (app.tune) app.tune(false); open(); } if (x.dataset.t === 'cammark') store.set({ camMark: store.get().camMark === false }); });
  GJ.camera = { open: open, close: close, isOpen: function () { return on; }, shoot: shoot, tune: openTune,
    state: function () { return { on: on, lens: lens, lensMm: lensMm(), zoom: cropK(), ev: EV, focus: FD, set: SETS[setIdx] && SETS[setIdx].name, recording: rec ? rec.mode : null, tune: TUNE, live: !example, look: GJ.camLook && GJ.camLook.get && GJ.camLook.get(), vidFrame: vidFrame, facing: facing }; },
    setLens: setLens, setZoom: setZoom, setGlass: setGlass, setVidFrame: setVidFrame, stopRec: stopRec, view: function () { return view; } };
  if (GJ.iione && GJ.iione.place) GJ.iione.place({ id: 'camera', name: 'ii red', sub: '35 mm · a viewfinder, a shutter', cl: 'make', open: open });
})(window);
