/* ii camera · the room's look: night (the default), red mode, and 1-bit.
   Reuses the existing night tokens, red mode (the dot) and the 1-bit styles (css/ii-bit.css).
   Only the chrome changes. Captures stay untouched, in true colour. */
(function (G) {
  'use strict';
  var GJ = G.GJ, html = document.documentElement, KEY = 'ii-camera-tune';
  var LOOKS = ['night', 'red', 'bit'], LABELS = { night: 'night', red: 'red', bit: '1-bit' };
  var BIT = { ink: '#111111', dim: '#333333', meta: '#555552', hair: 'rgba(17,17,17,.55)', ground: '#f3f3ee', panel: '#c8c8c4', glass: 'rgba(243,243,238,.96)', glow: 'transparent', lead: '#111111', scan: 'transparent' };
  function readTune() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function writeTune(o) { var s = readTune(); Object.assign(s, o); try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  function current() { var t = readTune().roomLook; return LOOKS.indexOf(t) >= 0 ? t : 'night'; }
  function bitVars(on) {
    var st = html.style, k;
    for (k in BIT) { if (on) st.setProperty('--e80-' + k, BIT[k]); else st.removeProperty('--e80-' + k); }
  }
  var applying = false;
  function apply(look, quiet) {
    look = LOOKS.indexOf(look) >= 0 ? look : 'night';
    applying = true;
    writeTune({ roomLook: look });
    if (GJ.store) {
      var s = GJ.store.get();
      if (look === 'red') { if (!s.red || s.dayMode) GJ.store.set({ red: true, dayMode: false }); }
      else { if (s.red || s.dayMode) GJ.store.set({ red: false, dayMode: false }); }
    }
    html.classList.toggle('e80', look === 'bit');
    html.classList.toggle('e80-bit', look === 'bit');
    html.classList.remove('e80-term', 'e80-neon');
    bitVars(look === 'bit');
    paint();
    applying = false;
    if (!quiet && GJ.mark && GJ.mark.say) GJ.mark.say(LABELS[look], 1400);
    return look;
  }
  function paint() {
    var look = current();
    [].forEach.call(document.querySelectorAll('[data-look]'), function (b) {
      var on = b.getAttribute('data-look') === look;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    [].forEach.call(document.querySelectorAll('#ss-by [data-b], #iicam [data-b]'), function (b) {
      var v = b.dataset.b, on = (v === 'bit' || v === 'night' || v === 'red') && v === look;
      if (v === 'night' || v === 'red' || v === 'bit') { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    });
  }
  if (GJ.store && GJ.store.on) GJ.store.on(function () {
    if (applying) return;
    var s = GJ.store.get(), look = current();
    if (s.red && look !== 'red') apply('red', true);
    else if (!s.red && look === 'red') apply('night', true);
  });
  G.addEventListener('load', function () { apply(current(), true); });
  GJ.camLook = { get: current, set: function (l) { return apply(l); }, apply: apply, label: function (l) { return LABELS[l] || l; }, looks: LOOKS.slice(), paint: paint };
})(window);
