/* archive · the size engine. Runs in a worker (or on the page where workers can't): one decode, then a small grid thumb,
   a mid-size screen image, and the average colour (the card's colour while its thumb loads). The original is kept as it came by the page.
   Everything stays on this device. */
(function (G) {
  'use strict';
  var GRID = 420, SCREEN = 1800;
  function cv(w, h) { if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h); var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function blob(c, q) { return c.convertToBlob ? c.convertToBlob({ type: 'image/jpeg', quality: q }) : new Promise(function (ok) { c.toBlob(ok, 'image/jpeg', q); }); }
  function fit(bm, edge) { var s = Math.min(1, edge / Math.max(bm.width, bm.height)), w = Math.max(1, Math.round(bm.width * s)), h = Math.max(1, Math.round(bm.height * s)), c = cv(w, h), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(bm, 0, 0, w, h); return c; }
  G.sizeImage = function (file) {
    return createImageBitmap(file, { imageOrientation: 'from-image' }).then(function (bm) {
      var W = bm.width, H = bm.height, t = fit(bm, GRID), s = fit(bm, SCREEN), a = cv(1, 1), g = a.getContext('2d'); g.drawImage(bm, 0, 0, 1, 1);
      var d = g.getImageData(0, 0, 1, 1).data, avg = '#' + [d[0], d[1], d[2]].map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
      if (bm.close) bm.close();
      return Promise.all([blob(t, .8), blob(s, .86)]).then(function (b) { return { w: W, h: H, tw: t.width, th: t.height, avg: avg, thumb: b[0], screen: b[1] }; });
    });
  };
})(typeof self !== 'undefined' ? self : window);
