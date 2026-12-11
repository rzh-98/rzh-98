(function () {
  "use strict";

  var dictionaries = window.I18N || { zh: {}, runtime: {} };
  var currentLang = document.documentElement.dataset.lang === "zh" ? "zh" : "en";
  var langListeners = [];
  var originalHtml = new Map();
  var originalAttrs = new Map();

  function runtime() {
    var table = dictionaries.runtime || {};
    return table[currentLang] || table.en || {};
  }

  function onLangChange(listener) {
    langListeners.push(listener);
  }

  function translatePage() {
    var zh = dictionaries.zh || {};
    var useZh = currentLang === "zh";
    document.querySelectorAll("[data-i18n]").forEach(function (node) {
      if (!originalHtml.has(node)) originalHtml.set(node, node.innerHTML);
      var key = node.getAttribute("data-i18n");
      node.innerHTML = useZh && zh[key] != null ? zh[key] : originalHtml.get(node);
    });
    document.querySelectorAll("[data-i18n-attr]").forEach(function (node) {
      if (!originalAttrs.has(node)) originalAttrs.set(node, {});
      var saved = originalAttrs.get(node);
      node.getAttribute("data-i18n-attr").split(";").forEach(function (pair) {
        var parts = pair.split(":");
        var attr = parts[0].trim();
        var key = (parts[1] || "").trim();
        if (!attr || !key) return;
        if (!(attr in saved)) saved[attr] = node.getAttribute(attr);
        node.setAttribute(attr, useZh && zh[key] != null ? zh[key] : saved[attr]);
      });
    });
    var description = document.querySelector('meta[name="description"]');
    if (description) {
      if (!description.dataset.en) description.dataset.en = description.content;
      description.content = useZh && zh["meta.description"] ? zh["meta.description"] : description.dataset.en;
    }
    if (!document.documentElement.dataset.titleEn) document.documentElement.dataset.titleEn = document.title;
    document.title = useZh && zh["meta.title"] ? zh["meta.title"] : document.documentElement.dataset.titleEn;
  }

  function setLang(lang, persist) {
    currentLang = lang === "zh" ? "zh" : "en";
    var root = document.documentElement;
    root.dataset.lang = currentLang;
    root.lang = currentLang === "zh" ? "zh-CN" : "en";
    translatePage();
    document.querySelectorAll("[data-set-lang]").forEach(function (button) {
      button.setAttribute("aria-pressed", String(button.getAttribute("data-set-lang") === currentLang));
    });
    langListeners.forEach(function (listener) { listener(currentLang); });
    root.classList.add("i18n-ready");
    if (!persist) return;
    try {
      localStorage.setItem("lang", currentLang);
      var url = new URL(location.href);
      url.searchParams.set("lang", currentLang);
      history.replaceState(null, "", url);
    } catch (error) {}
  }

  function initLanguage() {
    document.querySelectorAll("[data-set-lang]").forEach(function (button) {
      button.addEventListener("click", function () {
        setLang(button.getAttribute("data-set-lang"), true);
      });
    });
    setLang(currentLang, false);
  }

  var AGE_COLORS = ["#ffffff", "#ffdc00", "#ff851b", "#f93c31", "#e53aa3", "#a356d6", "#1e93ff", "#88d8f1", "#4fcc30"];
  var GLYPHS = {
    Z: ["111", "001", "010", "100", "111"],
    I: ["111", "010", "010", "010", "111"],
    H: ["101", "101", "111", "101", "101"],
    A: ["010", "101", "111", "101", "101"],
    O: ["111", "101", "101", "101", "111"],
    R: ["110", "101", "110", "101", "101"],
    E: ["111", "100", "110", "100", "111"],
    N: ["1001", "1101", "1011", "1001", "1001"],
    " ": ["00", "00", "00", "00", "00"]
  };
  var TITLE = "ZIHAO REN";
  var HOLD_STEPS = 28;
  var STEP_MS = 90;

  function initWorld() {
    var canvas = document.getElementById("pixel-world");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var stepLabel = document.querySelector("[data-hud-step]");
    var aliveLabel = document.querySelector("[data-hud-alive]");
    var toggleButton = document.querySelector('[data-world="toggle"]');
    var resetButton = document.querySelector('[data-world="reset"]');
    var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    var cols = 0;
    var rows = 0;
    var cellPx = 10;
    var ages = new Uint16Array(0);
    var next = new Uint16Array(0);
    var step = 0;
    var hold = 0;
    var running = !reducedMotion;
    var visible = true;
    var lastTick = 0;
    var drawing = false;

    function index(x, y) {
      return ((y + rows) % rows) * cols + ((x + cols) % cols);
    }

    function textWidth(scale) {
      var width = 0;
      for (var i = 0; i < TITLE.length; i++) width += (GLYPHS[TITLE[i]][0].length + 1) * scale;
      return width - scale;
    }

    function seedTitle() {
      ages.fill(0);
      var scale = 1;
      while (textWidth(scale + 1) <= cols * 0.8 && 5 * (scale + 1) <= rows * 0.6) scale++;
      var x0 = Math.floor((cols - textWidth(scale)) / 2);
      var y0 = Math.floor((rows - 5 * scale) / 2);
      for (var i = 0; i < TITLE.length; i++) {
        var glyph = GLYPHS[TITLE[i]];
        for (var gy = 0; gy < 5; gy++) {
          for (var gx = 0; gx < glyph[gy].length; gx++) {
            if (glyph[gy][gx] !== "1") continue;
            for (var sy = 0; sy < scale; sy++) {
              for (var sx = 0; sx < scale; sx++) {
                ages[index(x0 + gx * scale + sx, y0 + gy * scale + sy)] = 1;
              }
            }
          }
        }
        x0 += (glyph[0].length + 1) * scale;
      }
      step = 0;
      hold = HOLD_STEPS;
    }

    function dropGlider() {
      var x = Math.floor(Math.random() * cols);
      var y = Math.floor(Math.random() * rows);
      var flipX = Math.random() < 0.5 ? 1 : -1;
      var flipY = Math.random() < 0.5 ? 1 : -1;
      [[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]].forEach(function (p) {
        ages[index(x + p[0] * flipX, y + p[1] * flipY)] = 1;
      });
    }

    function evolve() {
      var alive = 0;
      for (var y = 0; y < rows; y++) {
        for (var x = 0; x < cols; x++) {
          var n = 0;
          for (var dy = -1; dy <= 1; dy++) {
            for (var dx = -1; dx <= 1; dx++) {
              if ((dx || dy) && ages[index(x + dx, y + dy)]) n++;
            }
          }
          var i = y * cols + x;
          var age = ages[i];
          var lives = age ? n === 2 || n === 3 : n === 3;
          next[i] = lives ? Math.min(age + 1, 999) : 0;
          if (lives) alive++;
        }
      }
      var swap = ages;
      ages = next;
      next = swap;
      step++;
      if (alive < cols * rows * 0.04 && step % 6 === 0) dropGlider();
    }

    function draw() {
      var dpr = canvas.width / (cols * cellPx);
      var size = cellPx * dpr;
      var gap = Math.max(1, Math.round(dpr));
      var alive = 0;
      ctx.fillStyle = "#111111";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#1c1c1c";
      for (var y = 0; y < rows; y++) {
        for (var x = 0; x < cols; x++) {
          if (!ages[y * cols + x]) ctx.fillRect(x * size, y * size, size - gap, size - gap);
        }
      }
      for (var j = 0; j < rows; j++) {
        for (var k = 0; k < cols; k++) {
          var age = ages[j * cols + k];
          if (!age) continue;
          alive++;
          var colorIndex = hold > 0 ? 0 : Math.min(AGE_COLORS.length - 1, Math.floor(Math.log2(age)));
          ctx.fillStyle = AGE_COLORS[colorIndex];
          ctx.fillRect(k * size, j * size, size - gap, size - gap);
        }
      }
      if (stepLabel) stepLabel.textContent = String(step);
      if (aliveLabel) aliveLabel.textContent = String(alive);
    }

    function resize() {
      var rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      cellPx = rect.width > 800 ? 10 : 8;
      var nextCols = Math.max(20, Math.floor(rect.width / cellPx));
      var nextRows = Math.max(12, Math.floor(rect.height / cellPx));
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(nextCols * cellPx * dpr);
      canvas.height = Math.round(nextRows * cellPx * dpr);
      if (nextCols !== cols || nextRows !== rows) {
        cols = nextCols;
        rows = nextRows;
        ages = new Uint16Array(cols * rows);
        next = new Uint16Array(cols * rows);
        seedTitle();
      }
      draw();
    }

    function loop(time) {
      requestAnimationFrame(loop);
      if (!running || !visible || time - lastTick < STEP_MS) return;
      lastTick = time;
      if (hold > 0) {
        hold--;
      } else {
        evolve();
      }
      draw();
    }

    function paint(event) {
      var rect = canvas.getBoundingClientRect();
      var x = Math.floor(((event.clientX - rect.left) / rect.width) * cols);
      var y = Math.floor(((event.clientY - rect.top) / rect.height) * rows);
      [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (p) {
        if (Math.random() < 0.8) ages[index(x + p[0], y + p[1])] = 1;
      });
      hold = 0;
      draw();
    }

    function setRunning(value) {
      running = value;
      if (toggleButton) toggleButton.textContent = running ? runtime().pause : runtime().play;
    }

    canvas.addEventListener("pointerdown", function (event) {
      drawing = true;
      canvas.setPointerCapture(event.pointerId);
      paint(event);
    });
    canvas.addEventListener("pointermove", function (event) {
      if (drawing) paint(event);
    });
    canvas.addEventListener("pointerup", function () {
      drawing = false;
    });
    canvas.addEventListener("pointercancel", function () {
      drawing = false;
    });

    if (toggleButton) {
      toggleButton.addEventListener("click", function () {
        setRunning(!running);
      });
    }
    if (resetButton) {
      resetButton.addEventListener("click", function () {
        seedTitle();
        draw();
      });
    }

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
      }, { threshold: 0.1 }).observe(canvas);
    }

    if ("ResizeObserver" in window) {
      new ResizeObserver(resize).observe(canvas);
    } else {
      window.addEventListener("resize", resize);
    }

    setRunning(running);
    onLangChange(function () { setRunning(running); });
    resize();
    requestAnimationFrame(loop);
  }

  function initCitation() {
    document.querySelectorAll("[data-citation-copy]").forEach(function (button) {
      button.textContent = runtime().copy;
      onLangChange(function () { button.textContent = runtime().copy; });
      button.addEventListener("click", function () {
        var code = button.closest(".citation-block").querySelector("code");
        if (!navigator.clipboard) return;
        navigator.clipboard.writeText(code.textContent).then(function () {
          button.textContent = runtime().copied;
          setTimeout(function () { button.textContent = runtime().copy; }, 1600);
        });
      });
    });
  }

  function initSectionRail() {
    var links = Array.from(document.querySelectorAll(".section-rail a"));
    if (!links.length || !("IntersectionObserver" in window)) return;
    var byId = {};
    links.forEach(function (link) {
      byId[link.getAttribute("href").slice(1)] = link;
    });
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        links.forEach(function (link) { link.classList.remove("is-current"); });
        var link = byId[entry.target.id];
        if (link) link.classList.add("is-current");
      });
    }, { rootMargin: "-20% 0px -70% 0px" });
    Object.keys(byId).forEach(function (id) {
      var heading = document.getElementById(id);
      if (heading) observer.observe(heading);
    });
  }

  function initDates() {
    var year = String(new Date().getFullYear());
    document.querySelectorAll("[data-year]").forEach(function (node) { node.textContent = year; });
    var today = document.querySelector("[data-today]");
    if (!today) return;
    function render() {
      today.textContent = new Date().toLocaleDateString(runtime().dateLocale, { month: "short", day: "numeric", year: "numeric" });
    }
    render();
    onLangChange(render);
  }

  document.addEventListener("DOMContentLoaded", function () {
    initLanguage();
    initDates();
    initWorld();
    initCitation();
    initSectionRail();
  });
})();
