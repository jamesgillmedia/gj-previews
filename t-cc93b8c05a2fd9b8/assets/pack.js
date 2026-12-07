/* pack.js · 1-bit red, glow, capture, two-finger text edit. All local. */
(function (G) {
  'use strict';
  var PATH = (G.location && G.location.pathname) || '';
  var K_RED = 'ii-pack-red:' + PATH;
  var K_GLOW = 'ii-pack-glow:' + PATH;
  var K_EDIT = 'ii-pack-edits:' + PATH;
  var html = document.documentElement;
  var RED_PAPER = '#0B0A09';
  var RED_INK = (G.PACK_RED || '#C41212');

  function get(k, fb) { try { var v = localStorage.getItem(k); return v == null ? fb : v; } catch (e) { return fb; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function isRed() { return html.getAttribute('data-red') === '1'; }
  function glowVal() { var v = parseFloat(get(K_GLOW, '0.35')); return isNaN(v) ? 0.35 : Math.max(0, Math.min(1, v)); }

  function applyRed(on, save) {
    if (on) {
      html.setAttribute('data-red', '1');
      html.style.background = RED_PAPER;
      html.style.color = RED_INK;
    } else {
      html.removeAttribute('data-red');
      html.style.background = '';
      html.style.color = '';
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', on ? RED_PAPER : (G.PACK_PAPER || '#8E8E8C'));
    var sw = document.getElementById('redToggle');
    if (sw) { sw.setAttribute('aria-checked', on ? 'true' : 'false'); sw.textContent = on ? 'On' : 'Off'; }
    if (save !== false) set(K_RED, on ? '1' : '0');
  }

  function applyGlow(v, save) {
    v = Math.max(0, Math.min(1, +v || 0));
    html.style.setProperty('--glow', String(v));
    var sl = document.getElementById('glow');
    if (sl && sl.value !== String(v)) sl.value = String(v);
    if (save !== false) set(K_GLOW, String(v));
  }

  /* ---------- look drawer ---------- */
  function setupLook() {
    var open = document.getElementById('lookOpen');
    var panel = document.getElementById('look');
    var sw = document.getElementById('redToggle');
    var sl = document.getElementById('glow');
    var reset = document.getElementById('resetEdits');
    if (sl) sl.value = String(glowVal());
    applyGlow(glowVal(), false);
    applyRed(isRed() || get(K_RED) === '1', false);
    if (open && panel) {
      open.addEventListener('click', function (e) {
        e.stopPropagation();
        var on = panel.hasAttribute('hidden');
        if (on) panel.removeAttribute('hidden'); else panel.setAttribute('hidden', '');
        open.setAttribute('aria-expanded', on ? 'true' : 'false');
      });
      document.addEventListener('click', function (e) {
        if (panel.hasAttribute('hidden')) return;
        if (panel.contains(e.target) || (open && open.contains(e.target))) return;
        panel.setAttribute('hidden', '');
        open.setAttribute('aria-expanded', 'false');
      });
    }
    if (sw) sw.addEventListener('click', function (e) { e.stopPropagation(); applyRed(!isRed(), true); });
    if (sl) sl.addEventListener('input', function () { applyGlow(sl.value, true); });
    if (reset) reset.addEventListener('click', function (e) { e.stopPropagation(); resetEdits(); });
  }

  /* ---------- two-finger / two-pointer text edit ---------- */
  var editing = null, snapshot = '';
  var SKIP = '#look,#lookOpen,#cap,#editbar,button,input,textarea,select,audio,.player,.pb,.imbox,a.dl,a.btn,a.pdf-link,#pb';
  var TEXT_SEL = 'p,h1,h2,h3,h4,li,dt,dd,figcaption,blockquote,small,.lede,.cap,.sub,.sync,.lyr,.note,.draft-flag,.caption,.date,.where,.name,.k,.metal h3,.letter p,.steps li';

  function textTarget(el) {
    if (!el || !el.closest) return null;
    if (el.closest(SKIP) || el.closest('#editbar') || el.closest('#look')) return null;
    if (el.id === 'tm') return null;
    var t = el.closest(TEXT_SEL);
    if (!t) return null;
    if (t.closest(SKIP)) return null;
    return t;
  }

  function assignIds() {
    var n = 0;
    [].forEach.call(document.querySelectorAll(TEXT_SEL), function (el) {
      if (el.closest && (el.closest('#look') || el.closest('#editbar') || el.closest('#lookOpen') || el.id === 'lookOpen')) return;
      if (!el.getAttribute('data-edit')) { el.setAttribute('data-edit', 'e' + (n++)); }
      if (!el.hasAttribute('data-orig')) el.setAttribute('data-orig', el.textContent);
    });
  }

  function loadEdits() {
    var map = {};
    try { map = JSON.parse(get(K_EDIT, '{}') || '{}') || {}; } catch (e) { map = {}; }
    [].forEach.call(document.querySelectorAll('[data-edit]'), function (el) {
      var id = el.getAttribute('data-edit');
      if (map[id] != null) el.textContent = map[id];
    });
  }

  function saveMap(map) { set(K_EDIT, JSON.stringify(map || {})); }
  function readMap() { try { return JSON.parse(get(K_EDIT, '{}') || '{}') || {}; } catch (e) { return {}; } }

  function exitEdit(revert) {
    if (!editing) return;
    var el = editing;
    if (revert) el.textContent = snapshot;
    el.removeAttribute('contenteditable');
    el.classList.remove('is-editing');
    el.removeEventListener('paste', onPaste);
    el.removeEventListener('keydown', onEditKey);
    editing = null;
    var bar = document.getElementById('editbar');
    if (bar) bar.setAttribute('hidden', '');
  }

  function onPaste(e) {
    e.preventDefault();
    var text = (e.clipboardData || G.clipboardData).getData('text/plain') || '';
    if (G.document.queryCommandSupported && document.queryCommandSupported('insertText')) {
      document.execCommand('insertText', false, text);
    } else {
      var sel = G.getSelection();
      if (!sel || !sel.rangeCount) return;
      sel.deleteFromDocument();
      sel.getRangeAt(0).insertNode(document.createTextNode(text));
      sel.collapseToEnd();
    }
  }

  function onEditKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); exitEdit(true); }
    else if ((e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); commitEdit(); }
  }

  function enterEdit(el) {
    if (!el) return;
    if (editing === el) return;
    if (editing) exitEdit(true);
    snapshot = el.textContent;
    editing = el;
    el.setAttribute('contenteditable', 'plaintext-only');
    if (el.contentEditable !== 'plaintext-only') el.setAttribute('contenteditable', 'true');
    el.classList.add('is-editing');
    el.addEventListener('paste', onPaste);
    el.addEventListener('keydown', onEditKey);
    var bar = document.getElementById('editbar');
    if (bar) bar.removeAttribute('hidden');
    try { el.focus(); } catch (e) {}
  }

  function commitEdit() {
    if (!editing) return;
    var el = editing;
    var map = readMap();
    map[el.getAttribute('data-edit')] = el.textContent;
    saveMap(map);
    exitEdit(false);
  }

  function resetEdits() {
    if (editing) exitEdit(true);
    del(K_EDIT);
    [].forEach.call(document.querySelectorAll('[data-edit]'), function (el) {
      var orig = el.getAttribute('data-orig');
      if (orig != null) el.textContent = orig;
    });
  }

  function setupEdit() {
    assignIds();
    loadEdits();
    var save = document.getElementById('editSave');
    var cancel = document.getElementById('editCancel');
    if (save) save.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); commitEdit(); });
    if (cancel) cancel.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); exitEdit(true); });

    var pending = null, pointers = {};

    document.addEventListener('touchstart', function (e) {
      if (e.touches.length === 2) {
        var t = textTarget(e.target) || textTarget(document.elementFromPoint(e.touches[0].clientX, e.touches[0].clientY));
        var a = e.touches[0], b = e.touches[1];
        pending = { el: t, dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2, pinched: false, moved: false, t0: Date.now() };
      } else if (e.touches.length > 2) pending = null;
    }, { passive: true });

    document.addEventListener('touchmove', function (e) {
      if (!pending || e.touches.length !== 2) return;
      var a = e.touches[0], b = e.touches[1];
      var dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      var cx = (a.clientX + b.clientX) / 2, cy = (a.clientY + b.clientY) / 2;
      if (Math.abs(dist - pending.dist) > 24) pending.pinched = true;
      if (Math.hypot(cx - pending.x, cy - pending.y) > 22) pending.moved = true;
    }, { passive: true });

    document.addEventListener('touchend', function (e) {
      if (!pending) return;
      if (e.touches.length > 0) return;
      var p = pending; pending = null;
      if (!p.el || p.pinched || p.moved) return;
      if (Date.now() - p.t0 > 700) return;
      enterEdit(p.el);
    }, { passive: true });

    document.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'touch') return;
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY, el: textTarget(e.target) };
      var ids = Object.keys(pointers);
      if (ids.length === 2) {
        var a = pointers[ids[0]], b = pointers[ids[1]];
        pending = { el: a.el || b.el, dist: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, pinched: false, moved: false, t0: Date.now() };
      }
    });
    document.addEventListener('pointerup', function (e) {
      var ids = Object.keys(pointers);
      if (pending && ids.length >= 2 && e.pointerType !== 'touch') {
        var p = pending;
        if (p.el && !p.pinched && !p.moved && Date.now() - p.t0 < 700) enterEdit(p.el);
        pending = null;
      }
      delete pointers[e.pointerId];
    });
    document.addEventListener('pointercancel', function (e) { delete pointers[e.pointerId]; pending = null; });

    /* Trackpads often expose a two-finger tap as contextmenu. */
    document.addEventListener('contextmenu', function (e) {
      var t = textTarget(e.target);
      if (!t || editing === t) return;
      if (e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      enterEdit(t);
    });
  }

  /* ---------- capture ---------- */
  function toast(msg) {
    var t = document.getElementById('packToast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('on'); }, 2000);
  }

  function downloadBlob(blob, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }

  function fileName() {
    var mode = isRed() ? '1-bit-red' : 'normal';
    var d = new Date();
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    var stamp = d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes());
    var slug = (document.title || 'capture').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
    return slug + '-' + mode + '-' + stamp + '.png';
  }

  function hideChrome(hide) {
    ['cap', 'look', 'lookOpen', 'editbar', 'packToast'].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      if (hide) { el.setAttribute('data-was-hide', el.style.visibility || ''); el.style.visibility = 'hidden'; }
      else { el.style.visibility = el.getAttribute('data-was-hide') || ''; el.removeAttribute('data-was-hide'); }
    });
    [].forEach.call(document.querySelectorAll('.pack-tray'), function (el) {
      if (hide) { el.setAttribute('data-was-hide', el.style.visibility || ''); el.style.visibility = 'hidden'; }
      else { el.style.visibility = el.getAttribute('data-was-hide') || ''; el.removeAttribute('data-was-hide'); }
    });
  }

  function captureView() {
    var cap = document.getElementById('cap');
    if (cap) cap.classList.add('down');
    hideChrome(true);
    var w = G.innerWidth, h = G.innerHeight;
    var opts = {
      backgroundColor: isRed() ? RED_PAPER : (G.PACK_PAPER || '#8E8E8C'),
      x: G.scrollX || 0,
      y: G.scrollY || 0,
      width: w,
      height: h,
      windowWidth: document.documentElement.clientWidth,
      windowHeight: Math.max(document.documentElement.scrollHeight, h),
      useCORS: true,
      scale: Math.min(2, G.devicePixelRatio || 1),
      ignoreElements: function (el) {
        return el && (el.id === 'cap' || el.id === 'look' || el.id === 'lookOpen' || el.id === 'editbar' || el.id === 'packToast' || (el.classList && el.classList.contains('pack-tray')));
      }
    };
    var done = function (blob) {
      hideChrome(false);
      if (cap) cap.classList.remove('down');
      if (!blob) { toast('Could not capture'); return; }
      var titleEl = document.querySelector('h1');
      var title = (titleEl ? titleEl.childNodes[0] && titleEl.childNodes[0].textContent : '') || document.title;
      title = String(title).replace(/\s+/g, ' ').trim();
      var meta = {
        title: title,
        series: 'Captures',
        source: (G.location && G.location.href) || '',
        mode: isRed() ? '1-bit red' : 'normal',
        capturedAt: Date.now(),
        medium: 'Screen capture',
        category: 'Captures',
        tags: ['capture', isRed() ? '1-bit red' : 'normal'],
        role: 'view'
      };
      var name = fileName();
      var send = G.sendToArchive ? G.sendToArchive(blob, meta) : Promise.reject(new Error('no intake'));
      send.then(function () { toast('Saved to archive'); }, function () { downloadBlob(blob, name); toast('Downloaded'); });
    };
    if (!G.html2canvas) { hideChrome(false); if (cap) cap.classList.remove('down'); toast('Capture is not ready'); return; }
    G.html2canvas(document.body, opts).then(function (c) {
      c.toBlob(function (b) { done(b); }, 'image/png');
    }).catch(function () { hideChrome(false); if (cap) cap.classList.remove('down'); toast('Could not capture'); });
  }

  function setupCapture() {
    var cap = document.getElementById('cap');
    if (!cap) return;
    cap.addEventListener('pointerdown', function () { cap.classList.add('down'); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) {
      cap.addEventListener(t, function () { cap.classList.remove('down'); });
    });
    cap.addEventListener('click', function (e) { e.stopPropagation(); captureView(); });
  }

  document.documentElement.classList.remove('nojs');
  setupLook();
  setupEdit();
  setupCapture();
})(window);
