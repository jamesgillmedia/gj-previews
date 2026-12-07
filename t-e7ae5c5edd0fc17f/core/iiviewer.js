/* ii viewer · the public hook · PUBLIC PREVIEW STUB (80s mode, 23 Nov 2026). Home icons and dock icons talk to the ii
   viewer through two calls: present(iconId, el) when an icon should live, rest(iconId, el) when it should sit quiet.
   The real viewer (the Moon-dial engine) is private and is not here. This stub only starts and stops each icon's own
   small motion (drawn into the icon, in core/eighties-icons.css): present() replays its one-shot and keeps its quiet
   loop going; rest() stops it. No camera, no projection, no orbit, no depth. Motion runs whatever Reduce Motion says:
   ii ignores that flag. */
(function (G) {
  'use strict';
  if (G.iiViewer) return;
  var live = {};
  G.iiViewer = {
    stub: true, label: 'ii viewer · public preview stub',
    present: function (iconId, el) {
      if (!el) return false;
      el.classList.remove('live'); void el.getBoundingClientRect(); el.classList.add('live');   // the one-shot plays again, once
      live[iconId] = (live[iconId] || 0) + 1; return true;
    },
    rest: function (iconId, el) { if (el) el.classList.remove('live'); if (live[iconId]) live[iconId]--; return true; },
    presented: function () { return Object.keys(live).filter(function (k) { return live[k] > 0; }); }
  };
})(window);
