/* tools-02 · the ii icon tuner (the ii constellation in 3D): WITHHELD from this pack (in-house viewer engine).
   PREVIEW STUB with the same public calls so Tune and the map still load. Opening it shows a labelled stub note. */
(function (G) {
  'use strict';
  var GJ = G.GJ, on = false, el = document.createElement('div');
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'ii icon (preview stub)');
  el.style.cssText = 'position:fixed;z-index:80;inset:30% 12px auto 12px;padding:16px;background:rgba(8,8,10,.92);border:1px solid rgba(232,228,220,.2);color:#e8e4dc;font:13px/1.6 Poppins,sans-serif;text-align:center;display:none';
  el.innerHTML = 'ii icon · preview stub<br><small>The 3D tuner is kept in-house. Tap to close.</small>';
  el.addEventListener('click', function () { close(); }); document.body.appendChild(el);
  function open() { on = true; el.style.display = 'block'; } function close() { on = false; el.style.display = 'none'; }
  function noop() {}
  GJ.iitune = { stub: true, open: open, close: close, isOpen: function () { return on; }, save: noop, share: noop, zip: function () { return null; }, load: noop, clear: noop, light: noop, view: noop,
    env: noop, set: noop, pick: noop, ring: function () { return null; }, render: function () { return null; }, last: null, state: function () { return { on: on, stub: true }; } };
})(window);
