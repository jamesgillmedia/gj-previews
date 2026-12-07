(function () {
  "use strict";
  var root = document.documentElement;
  var redBox = document.getElementById("red");
  var glow = document.getElementById("glow");
  var cap = document.getElementById("capture");
  var KEY_RED = "drift-sheets-red";
  var KEY_GLOW = "drift-sheets-glow";

  function isRed() { return root.getAttribute("data-look") === "red"; }

  function applySrc() {
    var red = isRed();
    document.querySelectorAll("a.cell").forEach(function (a) {
      var stem = a.getAttribute("data-stem");
      var frame = a.querySelector("img.frame");
      if (frame) {
        frame.src = red ? "thumbs/" + stem + "-red.png" : "thumbs/" + stem + ".jpg";
      }
      a.href = red ? "full/" + stem + "-red.png" : "full/" + stem + ".jpg";
    });
  }

  function setRed(on) {
    if (on) root.setAttribute("data-look", "red");
    else root.removeAttribute("data-look");
    redBox.checked = !!on;
    try { localStorage.setItem(KEY_RED, on ? "1" : "0"); } catch (e) {}
    applySrc();
  root.classList.add("is-ready");
  }

  function setGlow(v) {
    v = Math.max(0, Math.min(1, parseFloat(v) || 0));
    root.style.setProperty("--glow", String(v));
    if (glow) glow.value = String(v);
    try { localStorage.setItem(KEY_GLOW, String(v)); } catch (e) {}
  }

  redBox.checked = isRed();
  try {
    var g = localStorage.getItem(KEY_GLOW);
    if (g !== null) setGlow(g);
    else setGlow(0.35);
  } catch (e) { setGlow(0.35); }
  applySrc();

  redBox.addEventListener("change", function () { setRed(redBox.checked); });
  glow.addEventListener("input", function () { setGlow(glow.value); });

  function downloadBlob(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  function currentViewPng() {
    var cells = Array.prototype.slice.call(document.querySelectorAll("a.cell"));
    var red = isRed();
    var glowV = red ? (parseFloat(getComputedStyle(root).getPropertyValue("--glow")) || 0) : 0;
    var paper = red ? [6, 3, 4] : [12, 12, 12];
    var ink = red ? [255, 68, 87] : [200, 196, 188];
    var col = window.innerWidth >= 1100 ? 4 : window.innerWidth >= 700 ? 3 : 2;
    var cellW = 640, cellH = 360, gap = 16, labH = 36, whyH = 44;
    var pad = 28;
    /* measure rows: heroes first, then remaining sections from the DOM */
    var sections = Array.prototype.slice.call(document.querySelectorAll("main section"));
    var rows = [];
    sections.forEach(function (sec) {
      var title = (sec.querySelector("h2") && sec.querySelector("h2").textContent) || "";
      var list = Array.prototype.slice.call(sec.querySelectorAll("a.cell"));
      var isHero = sec.classList.contains("heroes");
      rows.push({ title: title, items: list, hero: isHero });
    });
    var width = pad * 2 + col * cellW + (col - 1) * gap;
    var height = pad + 70;
    rows.forEach(function (r) {
      height += 36;
      var n = r.items.length, nr = Math.ceil(n / col);
      var h = cellH + labH + (r.hero ? whyH : 0);
      height += nr * h + (nr - 1) * gap + 28;
    });
    var c = document.createElement("canvas");
    c.width = width; c.height = height;
    var ctx = c.getContext("2d");
    ctx.fillStyle = "rgb(" + paper.join(",") + ")";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "rgb(" + ink.join(",") + ")";
    ctx.font = "600 28px -apple-system,Helvetica,Arial,sans-serif";
    ctx.fillText("BMW Drift", pad, pad + 28);
    ctx.font = "20px -apple-system,Helvetica,Arial,sans-serif";
    ctx.globalAlpha = 0.75;
    ctx.fillText("Cinematography Gill James  ·  dir. Ryan Bergmann", pad, pad + 56);
    ctx.globalAlpha = 1;
    var y = pad + 80;

    function drawCell(a, x, y, withWhy) {
      return new Promise(function (ok) {
        var stem = a.getAttribute("data-stem");
        var src = red ? ("thumbs/" + stem + "-red.png") : ("thumbs/" + stem + ".jpg");
        var img = new Image();
        img.onload = function () {
          if (red && glowV > 0) {
            ctx.save();
            ctx.globalAlpha = glowV;
            ctx.filter = "blur(10px)";
            ctx.drawImage(img, x, y, cellW, cellH);
            ctx.restore();
            ctx.filter = "none";
            ctx.globalAlpha = 1;
          }
          ctx.drawImage(img, x, y, cellW, cellH);
          ctx.fillStyle = "rgb(" + ink.join(",") + ")";
          ctx.globalAlpha = 0.8;
          ctx.font = "22px -apple-system,Helvetica,Arial,sans-serif";
          var lab = (a.querySelector(".lab") && a.querySelector(".lab").textContent) || "";
          ctx.fillText(lab, x, y + cellH + 24);
          ctx.globalAlpha = 1;
          if (withWhy) {
            var why = (a.querySelector(".why") && a.querySelector(".why").textContent) || "";
            ctx.font = "20px -apple-system,Helvetica,Arial,sans-serif";
            ctx.fillText(why, x, y + cellH + 46);
          }
          ok();
        };
        img.onerror = function () { ok(); };
        img.src = src;
      });
    }

    var chain = Promise.resolve();
    rows.forEach(function (r) {
      chain = chain.then(function () {
        ctx.fillStyle = "rgb(" + ink.join(",") + ")";
        ctx.globalAlpha = 0.7;
        ctx.font = "600 22px -apple-system,Helvetica,Arial,sans-serif";
        ctx.fillText(r.title.toUpperCase(), pad, y + 18);
        ctx.globalAlpha = 1;
        y += 32;
        var rowH = cellH + labH + (r.hero ? whyH : 0) + gap;
        var p = Promise.resolve();
        r.items.forEach(function (a, idx) {
          var cidx = idx % col;
          var ridx = Math.floor(idx / col);
          var x = pad + cidx * (cellW + gap);
          var yy = y + ridx * rowH;
          p = p.then(function () { return drawCell(a, x, yy, r.hero); });
        });
        return p.then(function () {
          y += Math.ceil(r.items.length / col) * rowH + 12;
        });
      });
    });
    return chain.then(function () {
      return new Promise(function (ok) { c.toBlob(function (b) { ok(b); }, "image/png"); });
    });
  }

  cap.addEventListener("pointerdown", function () { cap.classList.add("is-down"); });
  cap.addEventListener("pointerup", function () { cap.classList.remove("is-down"); });
  cap.addEventListener("pointerleave", function () { cap.classList.remove("is-down"); });
  cap.addEventListener("click", function () {
    cap.classList.add("is-down");
    currentViewPng().then(function (blob) {
      if (!blob) throw new Error("no blob");
      var name = "GillJames_BMW-Drift-still_BMW-Drift_2018-07_contact-sheet.png";
      var meta = {
        title: "BMW Drift contact sheet",
        series: "BMW Drift",
        medium: "contact sheet",
        tags: ["BMW Drift", "contact sheet", isRed() ? "1-bit red" : "colour"],
        source: location.href,
        capturedAt: Date.now()
      };
      var sent = (typeof sendToArchive === "function")
        ? sendToArchive(blob, meta)
        : Promise.reject(new Error("no intake"));
      return sent.catch(function () { downloadBlob(blob, name); return { ok: false }; });
    }).then(function () {
      setTimeout(function () { cap.classList.remove("is-down"); }, 180);
    }).catch(function () { cap.classList.remove("is-down"); });
  });
})();
