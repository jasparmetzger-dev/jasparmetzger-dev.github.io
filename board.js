/*
 * The Galton board in the hero. Every ball makes ROWS fair left/right choices,
 * so the bins fill up as a binomial distribution, and the line shows the
 * expected counts. Nothing is faked: each ball really flips its own coins.
 */
(function () {
  "use strict";
  var canvas = document.getElementById("board");
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext("2d");
  var stats = document.getElementById("board-stats");
  var button = document.getElementById("board-drop");
  var still = matchMedia("(prefers-reduced-motion: reduce)");

  var ROWS = 12, BINS = ROWS + 1, STEP = 0.11; // seconds per row
  var START = 120, BATCH = 100, MAX_QUEUE = 1000;

  // Probability of each bin: C(12, k) / 2^12
  var P = [];
  for (var k = 0, c = 1; k < BINS; k++) { P.push(c / Math.pow(2, ROWS)); c = c * (ROWS - k) / (k + 1); }
  var PEAK = P[ROWS / 2];

  var counts = P.map(function () { return 0; });
  var landed = 0, sum = 0, queue = 0, wait = 0, balls = [];
  var W = 0, H = 0, colors = {}, visible = true, frame = 0, last = 0;

  function newBall() {
    var path = [0];
    for (var i = 0; i < ROWS; i++) path.push(path[i] + (Math.random() < 0.5 ? 0 : 1));
    return { path: path, t: 0 };
  }
  function land(ball) {
    var bin = ball.path[ROWS];
    counts[bin]++; landed++; sum += bin;
  }

  function resize() {
    var r = canvas.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * d); canvas.height = Math.round(H * d);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    draw();
  }
  function readColors() {
    var s = getComputedStyle(document.documentElement);
    ["ball", "bar", "peg", "curve"].forEach(function (n) {
      colors[n] = s.getPropertyValue("--" + n).trim();
    });
    draw();
  }

  function block(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.fill();
  }

  function draw() {
    if (!W) return;
    ctx.clearRect(0, 0, W, H);
    var cell = W / BINS, pegTop = 14, pegH = H * 0.5, row = pegH / ROWS;
    var barMax = H - pegTop - pegH - 14, i, j;

    ctx.fillStyle = colors.peg;
    for (i = 0; i < ROWS; i++) for (j = 0; j <= i; j++) {
      ctx.beginPath();
      ctx.arc(W / 2 + (j - i / 2) * cell, pegTop + (i + 0.5) * row, Math.max(1.5, cell * 0.04), 0, 7);
      ctx.fill();
    }

    // Pegs light up when a ball hits them and fade until it reaches the next row.
    ctx.fillStyle = colors.ball;
    balls.forEach(function (b) {
      var s = Math.floor(b.t);
      if (s >= ROWS) return;
      ctx.globalAlpha = 0.45 * (1 - (b.t - s));
      ctx.beginPath();
      ctx.arc(W / 2 + (b.path[s] - s / 2) * cell, pegTop + (s + 0.5) * row, Math.max(5, cell * 0.17), 0, 7);
      ctx.fill();
    });
    ctx.globalAlpha = 1;

    // Bars and curve share one scale: the expected peak sits at 78% height,
    // or lower if a bin overshoots so far that it would not fit.
    var n = Math.max(landed, 60), scale = Math.min(barMax * 0.78 / (n * PEAK), barMax / Math.max.apply(null, counts));
    for (i = 0; i < BINS; i++) {
      var h = Math.min(barMax, counts[i] * scale);
      if (h < 1) continue;
      ctx.fillStyle = colors.bar;
      block(i * cell + cell * 0.07, H - h, cell * 0.86, h, 10);
    }

    ctx.strokeStyle = colors.curve; ctx.lineWidth = 2; ctx.lineJoin = "round";
    ctx.beginPath();
    var pts = P.map(function (p, b) { return [(b + 0.5) * cell, H - 1 - p * n * scale]; });
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (i = 1; i < BINS; i++) { // Catmull-Rom spline through the bin centres
      var a = pts[Math.max(0, i - 2)], b0 = pts[i - 1], b1 = pts[i], z = pts[Math.min(BINS - 1, i + 1)];
      ctx.bezierCurveTo(
        b0[0] + (b1[0] - a[0]) / 6, b0[1] + (b1[1] - a[1]) / 6,
        b1[0] - (z[0] - b0[0]) / 6, b1[1] - (z[1] - b0[1]) / 6, b1[0], b1[1]);
    }
    ctx.stroke();

    ctx.fillStyle = colors.ball;
    balls.forEach(function (b) {
      var s = Math.min(ROWS - 1, Math.floor(b.t)), f = Math.min(1, b.t - s);
      var from = b.path[s] - s / 2, to = b.path[s + 1] - (s + 1) / 2;
      var hop = Math.sin(f * Math.PI) * row * 0.25;
      var y = pegTop + (s + f * f) * row - hop + Math.max(0, b.t - ROWS) * row * 2;
      ctx.beginPath();
      ctx.arc(W / 2 + (from + (to - from) * f) * cell, y, Math.max(3, cell * 0.09), 0, 7);
      ctx.fill();
    });
  }

  function label() {
    if (!stats) return;
    var de = document.documentElement.lang === "de";
    var mean = landed ? (sum / landed).toFixed(2) : "–";
    if (de) mean = mean.replace(".", ",");
    stats.textContent = de
      ? landed + " Kugeln, Mittelwert " + mean + " (erwartet: 6)"
      : landed + " balls, mean " + mean + " (expected: 6)";
  }

  function tick(now) {
    frame = 0;
    var dt = Math.min(0.25, (now - last) / 1000 || 0);
    last = now; wait -= dt;
    while (queue && wait <= 0) { balls.push(newBall()); queue--; wait += queue > 150 ? 0.012 : 0.04; }
    if (wait < 0) wait = 0;
    balls = balls.filter(function (b) {
      b.t += dt / STEP;
      if (b.t < ROWS + 1) return true;
      land(b); return false;
    });
    draw(); label(); run();
  }
  function run() {
    if (!frame && visible && (queue || balls.length)) frame = requestAnimationFrame(tick);
  }
  function drop(n) {
    if (still.matches) {
      while (n--) land(newBall());
      draw(); label(); return;
    }
    queue = Math.min(MAX_QUEUE, queue + n);
    last = performance.now();
    run();
  }

  button.addEventListener("click", function () { drop(BATCH); });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (e) {
      visible = e[e.length - 1].isIntersecting; last = performance.now(); run();
    }).observe(canvas);
  }
  new MutationObserver(function () { readColors(); label(); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "lang"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", readColors);
  window.addEventListener("resize", resize);

  readColors(); resize(); label(); drop(START);
})();
