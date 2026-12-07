/* ii red · host for Scope, the existing full-screen film player.
   Every video (a recorded clip, a clip from the Archive) plays here, not in a new player.
   The scrub rail floats over the picture and rests after a short idle; a touch brings it back. */
(function (G) {
  'use strict';
  var GJ = G.GJ, html = document.documentElement, host, stage, frame, chrome, api, on = false, list = [], at = 0, urls = [];

  function mount() {
    if (host) return;
    host = document.createElement('div');
    host.id = 'icscope';
    host.hidden = true;
    host.setAttribute('role', 'dialog');
    host.setAttribute('aria-modal', 'true');
    host.setAttribute('aria-label', 'player');
    host.innerHTML = '<div class="ics-stage"><div class="ics-frame" aria-label="the picture"></div></div>' +
      '<div class="ics-chrome"></div>' +
      '<button type="button" class="ics-back" aria-label="back">‹</button>';
    document.body.appendChild(host);
    stage = host.querySelector('.ics-stage');
    frame = host.querySelector('.ics-frame');
    chrome = host.querySelector('.ics-chrome');
    host.querySelector('.ics-back').addEventListener('click', function (e) { e.preventDefault(); close(); });
    if (!G.GJScope || !G.GJScope.create) return;
    api = G.GJScope.create({
      frame: frame,
      stage: stage,
      chrome: chrome,
      full: host,
      onTap: function () { if (api) api.toggle(); },
      onFull: function () {}
    });
  }

  function filmOf(c) {
    var dur = +c.dur || 0, poster = c.poster || '', title = c.title || 'clip';
    return {
      key: c.id || title,
      meta: title,
      dur: dur,
      fps: 30,
      ar: c.ar || (3 / 4),
      poster: poster,
      parts: [{ src: c.src, t: 0, d: dur }],
      shots: [{ t: 0, th: poster, title: title }]
    };
  }

  function asParts(clips) {
    if (!clips || !clips.length) return null;
    if (clips.length === 1) return filmOf(clips[0]);
    var parts = [], shots = [], t = 0, i, c, d;
    for (i = 0; i < clips.length; i++) {
      c = clips[i]; d = +c.dur || 0;
      parts.push({ src: c.src, t: t, d: d });
      shots.push({ t: t, th: c.poster || '', title: c.title || ('clip ' + (i + 1)) });
      t += d || 0;
    }
    return { key: 'session', meta: clips[0].title || 'session', dur: t, fps: 30, ar: clips[0].ar || (3 / 4), poster: clips[0].poster || '', parts: parts, shots: shots };
  }

  function play(clips, i) {
    mount();
    if (!api) return false;
    list = clips || [];
    at = Math.max(0, Math.min(list.length - 1, i || 0));
    if (!list.length) return false;
    var f = asParts(list);
    if (!f) return false;
    on = true;
    host.hidden = false;
    html.classList.add('icscope-on');
    api.load(f);
    if (at > 0 && list.length > 1) {
      var t = 0, k;
      for (k = 0; k < at; k++) t += (+list[k].dur || 0);
      api.seek(t + 0.05);
    }
    api.play();
    try { if (!api.isFull()) api.toggleFull(); } catch (e) {}
    return true;
  }

  function close() {
    if (!on) return;
    on = false;
    if (api) try { api.stop(); } catch (e) {}
    host.hidden = true;
    html.classList.remove('icscope-on');
    host.classList.remove('sfull', 'calm');
  }

  if (GJ.app && GJ.app.closeAny) {
    var c0 = GJ.app.closeAny;
    GJ.app.closeAny = function () {
      if (on) { close(); return true; }
      return c0.apply(this, arguments);
    };
  }

  GJ.camScope = { play: play, close: close, isOn: function () { return on; }, api: function () { return api; } };
})(window);
