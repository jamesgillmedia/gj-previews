/* good weather · store build. Reduce Motion is bypassed entirely: the app moves the same with it on. */
(function (G) {
  'use strict';
  var GJ = G.GJ; if (!GJ) return;
  GJ.reduced = function () { return false; };
  try { if (GJ.store && GJ.store.get().reduce && GJ.store.get().reduce !== 'off') GJ.store.set({ reduce: 'off' }); } catch (e) {}
})(window);

/* ii · 1-bit red, glow and capture: inside Tune only (the shared ii-bits module) */
(function (G) {
  'use strict';
  function go() {
    var GJ = G.GJ, tune = document.getElementById('tune'); if (!G.iiBits || !tune || tune.querySelector('.ii-bits')) return;
    G.__gwBits = G.iiBits.init({ app: 'good-weather', heading: 'look', z: 1,
      source: function () { return document.getElementById('sky'); },
      mount: function () { return tune; }, before: function () { return tune.querySelector('.tn-foot'); }, density: .34, curve: 1.6,
      caption: function () { var t = ''; try { t = GJ.goodWeather.glanceText(); } catch (e) {} return { title: 'good weather', line: t, tag: (GJ.goodWeather && GJ.goodWeather.level && GJ.goodWeather.level()) || '' }; },
      css: 'html.onebit #gh-sun{filter:grayscale(1) contrast(3) brightness(.8) sepia(1) saturate(9) hue-rotate(-48deg)!important}' +
           'html.onebit #tune{background:rgba(6,3,4,.94)!important}' +
           '.ii-bits input[type=range]{-webkit-appearance:none;appearance:none;height:28px;background:transparent}.ii-bits input[type=range]::-webkit-slider-runnable-track{height:2px;border-radius:1px;background:rgba(var(--acc-rgb,255,68,87),.3)}.ii-bits input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:20px;height:20px;margin-top:-9px;border-radius:50%;background:var(--acc,#FF4457);border:0}' +
           'html.red:not(.onebit) #sky{filter:brightness(var(--gw-glow-b, 1))}',
      onGlow: function (v) { document.documentElement.style.setProperty('--gw-glow-b', (v <= .5 ? .55 + .9 * v : 1 + .5 * (v - .5)).toFixed(3)); }
    });
  }
  if (document.readyState === 'complete') setTimeout(go, 0); else G.addEventListener('load', function () { setTimeout(go, 0); });
})(window);
