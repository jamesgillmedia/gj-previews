/* Minimal MP4 muxer for one H.264 (avc1) video track, fed by WebCodecs VideoEncoder chunks in 'avc' format.
   Local only. Used when MediaRecorder cannot write MP4. */
(function (G) {
  'use strict';
  function u32(n) { return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]; }
  function u16(n) { return [(n >>> 8) & 255, n & 255]; }
  function str(s) { var a = []; for (var i = 0; i < s.length; i++) a.push(s.charCodeAt(i)); return a; }
  function cat(arrs) { var len = 0, i; for (i = 0; i < arrs.length; i++) len += arrs[i].length; var out = new Uint8Array(len), o = 0; for (i = 0; i < arrs.length; i++) { out.set(arrs[i], o); o += arrs[i].length; } return out; }
  function box(type) { var parts = Array.prototype.slice.call(arguments, 1).map(function (p) { return p instanceof Uint8Array ? p : new Uint8Array(p); }); var body = cat(parts); return cat([new Uint8Array(u32(body.length + 8)), new Uint8Array(str(type)), body]); }
  var UNITY = [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0x40, 0, 0, 0, 0, 0, 0, 0];

  G.mp4mux = function (samples, avcC, W, H, timescale) {
    timescale = timescale || 90000;
    var ftyp = box('ftyp', str('isom'), u32(0x200), str('isom'), str('iso2'), str('avc1'), str('mp41'));
    var mdatBody = cat(samples.map(function (s) { return s.data; }));
    var mdat = box('mdat', mdatBody);
    var dur = 0; samples.forEach(function (s) { dur += s.dur; });
    var mvhd = box('mvhd', [0, 0, 0, 0], u32(0), u32(0), u32(timescale), u32(dur), u32(0x00010000), u16(0x0100), u16(0), u32(0), u32(0), UNITY, new Array(24).fill(0), u32(2));
    var tkhd = box('tkhd', [0, 0, 0, 7], u32(0), u32(0), u32(1), u32(0), u32(dur), u32(0), u32(0), u16(0), u16(0), u16(0), u16(0), UNITY, u32(W * 65536), u32(H * 65536));
    var mdhd = box('mdhd', [0, 0, 0, 0], u32(0), u32(0), u32(timescale), u32(dur), u16(0x55c4), u16(0));
    var hdlr = box('hdlr', [0, 0, 0, 0], u32(0), str('vide'), u32(0), u32(0), u32(0), str('VideoHandler\0'));
    var vmhd = box('vmhd', [0, 0, 0, 1], u16(0), u16(0), u16(0), u16(0));
    var dinf = box('dinf', box('dref', [0, 0, 0, 0], u32(1), box('url ', [0, 0, 0, 1])));
    var avc1 = box('avc1', new Array(6).fill(0), u16(1), u16(0), u16(0), u32(0), u32(0), u32(0), u16(W), u16(H), u32(0x00480000), u32(0x00480000), u32(0), u16(1), new Array(32).fill(0), u16(0x0018), u16(0xffff), box('avcC', avcC));
    var stsd = box('stsd', [0, 0, 0, 0], u32(1), avc1);
    // stts: group equal durations
    var sttsE = []; samples.forEach(function (s) { var l = sttsE[sttsE.length - 1]; if (l && l[1] === s.dur) l[0]++; else sttsE.push([1, s.dur]); });
    var stts = box('stts', [0, 0, 0, 0], u32(sttsE.length), cat(sttsE.map(function (e) { return new Uint8Array(u32(e[0]).concat(u32(e[1]))); })));
    var syncs = []; samples.forEach(function (s, i) { if (s.key) syncs.push(i + 1); });
    var stss = box('stss', [0, 0, 0, 0], u32(syncs.length), cat(syncs.map(function (n) { return new Uint8Array(u32(n)); })));
    var stsc = box('stsc', [0, 0, 0, 0], u32(1), u32(1), u32(samples.length), u32(1));
    var stsz = box('stsz', [0, 0, 0, 0], u32(0), u32(samples.length), cat(samples.map(function (s) { return new Uint8Array(u32(s.data.length)); })));
    var stcoPos = 0;
    function moovWith(offset) {
      var stco = box('stco', [0, 0, 0, 0], u32(1), u32(offset));
      var stbl = box('stbl', stsd, stts, stss, stsc, stsz, stco);
      var minf = box('minf', vmhd, dinf, stbl);
      var mdia = box('mdia', mdhd, hdlr, minf);
      var trak = box('trak', tkhd, mdia);
      return box('moov', mvhd, trak);
    }
    var moov = moovWith(0);
    var offset = ftyp.length + moov.length + 8;
    moov = moovWith(offset);
    return new Blob([ftyp, moov, mdat], { type: 'video/mp4' });
  };
})(window);
