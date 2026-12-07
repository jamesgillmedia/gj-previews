/* ii · three small things every ii app carries, kept inside Tune and never on the main surface.
     1-bit red ... a switch: the whole view as monochrome safelight red, ordered-dithered to two tones (red on near-black).
                   The picture is the app's own canvas, re-drawn in 1-bit every frame; the words go pure red. Off by default.
     glow ........ 0 – 1, remembered: how strongly red mode's light glows. 0.5 is the app as it was.
     capture ..... saves the current view as a PNG into the ii Archive intake (IndexedDB "ii-archive-intake", the store the
                   Archive reads when it shares this app's origin; otherwise it is this app's own local library). Named
                   automatically. Nothing is uploaded. window.iiArchive.sendToArchive(blob, name, meta) is the shared call.
   Images are never touched: red mode and 1-bit recolour only the chrome and the app's own drawn air/sky; any photo, artwork or
   clip keeps its true original colour (no tint, no dither, no overlay).
   ii tech: everything here runs on this phone. Reduce Motion is never read. */
(function (G) {
  'use strict';
  var de = document.documentElement;
  /* ---------- the intake ---------- */
  var dbp = null;
  function db() { return dbp || (dbp = new Promise(function (ok) { try { var r = indexedDB.open('ii-archive-intake', 1); r.onupgradeneeded = function () { r.result.createObjectStore('k'); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { ok(null); }; } catch (e) { ok(null); } })); }
  function put(k, v) { return db().then(function (d) { if (!d) return false; return new Promise(function (ok) { try { var t = d.transaction('k', 'readwrite'); t.objectStore('k').put(v, k); t.oncomplete = function () { ok(true); }; t.onerror = function () { ok(false); }; } catch (e) { ok(false); } }); }); }
  function count() { return db().then(function (d) { if (!d) return 0; return new Promise(function (ok) { try { var q = d.transaction('k').objectStore('k').count(); q.onsuccess = function () { ok(q.result); }; q.onerror = function () { ok(0); }; } catch (e) { ok(0); } }); }); }
  G.iiArchive = G.iiArchive || {
    sendToArchive: function (blob, name, meta) { return put(name, { name: name, type: blob.type || 'image/png', blob: blob, at: Date.now(), meta: meta || {} }); },
    count: count, dbName: 'ii-archive-intake'
  };

  G.iiBits = { init: function (o) {
    var app = o.app, KEY = 'ii.' + app + '.';
    function get(k, d) { try { var v = localStorage.getItem(KEY + k); return v == null ? d : v; } catch (e) { return d; } }
    function set(k, v) { try { localStorage.setItem(KEY + k, String(v)); } catch (e) {} }
    var onebit = get('onebit', '0') === '1', glow = +get('glow', '.5'); if (!(glow >= 0 && glow <= 1)) glow = .5;

    /* ---------- 1-bit red: an overlay canvas over the app's own canvas ---------- */
    var ov = document.createElement('canvas'); ov.id = 'ii-1bit'; ov.setAttribute('aria-hidden', 'true');
    ov.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;image-rendering:pixelated;display:none;z-index:' + (o.z || 1);
    var src = o.source(); if (src && src.parentNode) src.parentNode.insertBefore(ov, src.nextSibling); else document.body.appendChild(ov);
    var sm = document.createElement('canvas'), sg = sm.getContext('2d', { willReadFrequently: true }), og = ov.getContext('2d');
    var BAYER = (function () { var m = [], x, y, v, b, i; for (y = 0; y < 8; y++) for (x = 0; x < 8; x++) { v = 0; for (b = 0; b < 3; b++) { i = 4 >> b; v = v * 4 + ((x & i ? 1 : 0) ^ (y & i ? 1 : 0)) * 2 + (y & i ? 1 : 0); } m.push((v + .5) / 64); } return m; })();
    var RED = [255, 68, 87], INK = [6, 3, 4], PX = 2;   // one 1-bit dot per 2 css px: fine, and still visibly dithered
    function frame() {
      if (!onebit) return;
      var s = o.source(); if (s && s.width) {
        var w = Math.max(1, Math.round(innerWidth / PX)), h = Math.max(1, Math.round(innerHeight / PX));
        if (sm.width !== w || sm.height !== h) { sm.width = w; sm.height = h; ov.width = w; ov.height = h; }
        sg.imageSmoothingEnabled = true; sg.fillStyle = '#000'; sg.fillRect(0, 0, w, h); sg.drawImage(s, 0, 0, w, h);
        var im = sg.getImageData(0, 0, w, h), d = im.data, gain = .5 + 1.4 * glow, x, y, i, L;
        for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
          i = (y * w + x) * 4; L = (.5 * Math.max(d[i], d[i + 1], d[i + 2]) + .5 * (.2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2])) / 255; L = Math.pow(L, o.curve || 1.25) * gain * (o.density || 1);   // red light counts: a red sky still reads; shadows stay black
          var on = L > BAYER[(y & 7) * 8 + (x & 7)], c = on ? RED : INK; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
        }
        og.putImageData(im, 0, 0);
      }
      requestAnimationFrame(frame);
    }
    function paint1() {
      de.classList.toggle('onebit', onebit); ov.style.display = onebit ? 'block' : 'none';
      var s = o.source(); if (s) s.style.opacity = onebit ? '0' : '';
      if (onebit) requestAnimationFrame(frame);
      if (b1) { b1.setAttribute('aria-pressed', onebit ? 'true' : 'false'); b1.textContent = onebit ? 'on' : 'off'; }
    }
    function paintGlow() { de.style.setProperty('--ii-glow', glow.toFixed(2)); if (o.onGlow) o.onGlow(glow); if (gv) gv.textContent = Math.round(glow * 100); }

    /* ---------- capture ---------- */
    function stamp() { var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()); }
    function capture() {
      var s = onebit ? ov : o.source(); if (!s) return Promise.resolve(null);
      var dpr = Math.min(3, G.devicePixelRatio || 1), W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr);
      var c = document.createElement('canvas'); c.width = W; c.height = H; var g = c.getContext('2d');
      g.fillStyle = getComputedStyle(document.body).backgroundColor || '#060304'; g.fillRect(0, 0, W, H);
      g.imageSmoothingEnabled = !onebit; g.drawImage(s, 0, 0, W, H);
      var red = de.classList.contains('red') || onebit, ink = red ? '#FF4457' : '#e8e4dc', cap = o.caption ? o.caption() : {};
      g.textAlign = 'center'; g.fillStyle = ink;
      if (cap.title) { g.font = '400 ' + Math.round(28 * dpr) + 'px "Julius Sans One", Poppins, sans-serif'; g.fillText(String(cap.title).toUpperCase().split('').join(String.fromCharCode(8202)), W / 2, H * .42); }
      if (cap.line) { g.globalAlpha = .7; g.font = '300 ' + Math.round(14 * dpr) + 'px Poppins, sans-serif'; g.fillText(cap.line, W / 2, H * .42 + 30 * dpr); g.globalAlpha = 1; }
      var name = app + '-' + stamp() + (cap.tag ? '-' + String(cap.tag).replace(/[^a-z0-9]+/gi, '-').toLowerCase() : '') + (onebit ? '-1bit' : '') + '.png';
      return new Promise(function (ok) { c.toBlob(function (blob) {
        if (!blob) return ok(null);
        G.iiArchive.sendToArchive(blob, name, { app: app, onebit: onebit, red: red, w: W, h: H }).then(function (done) { ok(done ? name : null); });
      }, 'image/png'); });
    }

    /* ---------- the Tune rows ---------- */
    var mount = o.mount(), b1 = null, gv = null;
    var wrap = document.createElement('div'); wrap.className = 'ii-bits';
    wrap.innerHTML = '<h3 class="jul">' + (o.heading || 'look') + '</h3>' +
      '<div class="row ii-row"><span>1-bit red</span><button type="button" class="ii-sw" data-ii="onebit" aria-pressed="false">off</button></div>' +
      '<div class="row ii-row ii-glow"><span>red glow</span><input type="range" min="0" max="1" step="0.01" data-ii="glow" aria-label="red mode glow"><em></em></div>' +
      '<div class="row ii-row"><span>capture this view</span><button type="button" class="ii-cap" data-ii="cap" aria-label="capture this view to the archive"><i></i></button></div>' +
      '<p class="ii-said" aria-live="polite"></p>';
    mount.insertBefore(wrap, o.before ? o.before() : null);
    b1 = wrap.querySelector('[data-ii="onebit"]'); gv = wrap.querySelector('.ii-glow em');
    var gr = wrap.querySelector('[data-ii="glow"]'); gr.value = glow;
    var said = wrap.querySelector('.ii-said'), saidT = 0;
    function say(t) { said.textContent = t; said.classList.add('on'); clearTimeout(saidT); saidT = setTimeout(function () { said.classList.remove('on'); }, 3200); }
    ['pointerdown', 'click', 'input'].forEach(function (t) { wrap.addEventListener(t, function (e) { e.stopPropagation(); }); });
    b1.addEventListener('click', function () { onebit = !onebit; set('onebit', onebit ? '1' : '0'); paint1(); });
    gr.addEventListener('input', function () { glow = +gr.value; set('glow', glow); paintGlow(); });
    wrap.querySelector('[data-ii="cap"]').addEventListener('click', function () {
      var btn = this; btn.classList.add('press');
      capture().then(function (name) { setTimeout(function () { btn.classList.remove('press'); }, 500); say(name ? 'saved to the archive · ' + name : 'could not save here'); });
    });
    var st = document.createElement('style');
    st.textContent = '.ii-bits h3{margin:14px 0 4px}.ii-row{display:grid!important;grid-template-columns:1fr auto!important;align-items:center;gap:10px;min-height:44px}' +
      '.ii-row.ii-glow{grid-template-columns:76px 1fr 36px!important}.ii-row em{font-style:normal;font-size:11px;opacity:.7;text-align:right}' +
      '.ii-sw{width:auto!important;min-width:72px;padding:0 16px;min-height:36px;border-radius:18px;border:1px solid currentColor;opacity:.75;background:none;color:inherit;font:300 12px Poppins,sans-serif;transition:opacity .9s cubic-bezier(.33,0,.2,1)}.ii-sw[aria-pressed="true"]{opacity:1}' +
      '.ii-cap{width:44px;height:44px;display:grid;place-items:center;background:none;border:0;padding:0}' +
      '.ii-cap i{width:30px;height:30px;border-radius:50%;background:radial-gradient(circle at 42% 38%,#ffd9a0,#ecb666 55%,#b9822e);box-shadow:0 0 12px rgba(236,182,102,.35);opacity:.45;transition:opacity .9s cubic-bezier(.33,0,.2,1),transform .9s cubic-bezier(.33,0,.2,1)}' +
      '.ii-cap:active i,.ii-cap.press i{opacity:1;transform:scale(.94)}' +
      '.ii-said{margin:2px 0 0;font:300 11px/1.4 Poppins,sans-serif;opacity:0;transition:opacity 1.2s cubic-bezier(.33,0,.2,1);word-break:break-all}.ii-said.on{opacity:.75}' +
      '.ii-bits input[type=range]{width:100%;accent-color:#FF4457}' +
      /* 1-bit red: the words go pure red, no glows, no soft fills */
      'html.onebit body *:not(img):not(video):not(picture):not(#disc):not(#disc *):not(.ii-cap):not(.ii-cap *){color:#FF4457!important;text-shadow:none!important;box-shadow:none!important;border-color:#FF4457!important}' +
      /* Gill's rule: red mode (and 1-bit) NEVER touches images: photos, artwork and clips keep their true colour */
      'html.red img,html.red video,html.red picture,html.red picture *,html.onebit img,html.onebit video,html.onebit picture,html.onebit picture *{filter:none!important;mix-blend-mode:normal!important;opacity:1}' +
      'html.onebit svg *{fill:currentColor}html.onebit body{background:#060304!important}' + (o.css || '');
    document.head.appendChild(st);
    paint1(); paintGlow();
    return { capture: capture, onebit: function () { return onebit; }, glow: function () { return glow; } };
  } };
})(window);
