/* widgets.js: the small interactive figures in the deck.
     Neuron   one neuron in the lecture's notation, a = f(wp + b), with sliders
     Relu     the ReLU and the triangle CROWN replaces it with, for pre-activation bounds [l, u]
     Fog      the disturbance family x(s) = x_clear + s (x_cond - x_clear) as a slider
   Every control has a text label and an aria-live line that changes once per input.

   Copyright 2026 AD Assurance Lab. Licensed under the Apache License, Version 2.0. */
(function (root) {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  function el(name, attrs, parent, text) {
    const e = document.createElementNS(NS, name);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function slider(host, id, label, min, max, step, value) {
    const wrap = document.createElement("label");
    wrap.className = "w-slider";
    wrap.innerHTML = `<span>${label}</span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}"><output for="${id}"></output>`;
    host.appendChild(wrap);
    return wrap.querySelector("input");
  }
  function liveLine(host) {
    const p = document.createElement("p");
    p.className = "sr-only"; p.setAttribute("aria-live", "polite");
    host.appendChild(p);
    return p;
  }
  const fmt = (v, d = 2) => (Math.abs(v) < 1e-9 ? 0 : v).toFixed(d);

  /* ---------------------------------------------------------------- neuron */
  const TRANSFER = {
    hardlim: { name: "hard limit", f: n => (n > 0 ? 1 : 0), lo: -0.2, hi: 1.2 },
    logsig: { name: "log-sigmoid", f: n => 1 / (1 + Math.exp(-n)), lo: -0.2, hi: 1.2 },
    poslin: { name: "ReLU (positive linear)", f: n => Math.max(0, n), lo: -0.5, hi: 6 }
  };
  function Neuron(host, opts) {
    opts = Object.assign({ p: 2, w: 3, b: -1.5, f: "hardlim" }, opts);
    host.classList.add("w-neuron", "interactive");
    const svg = el("svg", { viewBox: "0 0 1060 300", role: "img" }, host);
    const title = el("title", {}, svg);
    // the block diagram, drawn like the lecture
    const g = el("g", { class: "w-diagram" }, svg);
    el("circle", { cx: 70, cy: 110, r: 9, fill: "#1F1A17" }, g);
    el("text", { x: 40, y: 117, class: "w-math" }, g, "p");
    el("line", { x1: 79, y1: 110, x2: 240, y2: 110, class: "w-wire", "marker-end": "url(#w-arrow)" }, g);
    el("text", { x: 150, y: 96, class: "w-math" }, g, "w");
    el("rect", { x: 245, y: 75, width: 70, height: 70, class: "w-box" }, g);
    el("text", { x: 280, y: 124, "text-anchor": "middle", class: "w-sym" }, g, "Σ");
    el("line", { x1: 280, y1: 205, x2: 280, y2: 150, class: "w-wire", "marker-end": "url(#w-arrow)" }, g);
    el("circle", { cx: 280, cy: 210, r: 8, fill: "#1F1A17" }, g);
    el("text", { x: 294, y: 186, class: "w-math" }, g, "b");
    el("text", { x: 280, y: 245, "text-anchor": "middle", class: "w-small" }, g, "1");
    el("line", { x1: 315, y1: 110, x2: 445, y2: 110, class: "w-wire", "marker-end": "url(#w-arrow)" }, g);
    el("text", { x: 375, y: 96, class: "w-math" }, g, "n");
    el("rect", { x: 450, y: 75, width: 70, height: 70, class: "w-box" }, g);
    el("text", { x: 485, y: 122, "text-anchor": "middle", class: "w-math" }, g, "f");
    el("line", { x1: 520, y1: 110, x2: 630, y2: 110, class: "w-wire", "marker-end": "url(#w-arrow)" }, g);
    el("text", { x: 570, y: 96, class: "w-math" }, g, "a");
    const defs = el("defs", {}, svg);
    const mk = el("marker", { id: "w-arrow", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto" }, defs);
    el("path", { d: "M0,0 L10,5 L0,10 z", fill: "#1F1A17" }, mk);
    const vals = el("text", { x: 40, y: 285, class: "w-readout" }, svg);
    // the transfer function plot with the operating point
    const P = { x: 700, y: 20, w: 330, h: 230 };
    const plot = el("g", {}, svg);
    function drawPlot(fkey, n) {
      plot.innerHTML = "";
      const T = TRANSFER[fkey], nmin = -6, nmax = 6;
      const X = v => P.x + (v - nmin) / (nmax - nmin) * P.w, Y = v => P.y + P.h - (v - T.lo) / (T.hi - T.lo) * P.h;
      el("line", { x1: X(nmin), x2: X(nmax), y1: Y(0), y2: Y(0), class: "w-axis" }, plot);
      el("line", { x1: X(0), x2: X(0), y1: P.y, y2: P.y + P.h, class: "w-axis" }, plot);
      const pts = [];
      for (let i = 0; i <= 240; i++) { const v = nmin + i / 240 * (nmax - nmin); pts.push(`${X(v)},${Y(Math.min(T.hi, T.f(v)))}`); }
      el("polyline", { points: pts.join(" "), class: "w-curve" }, plot);
      const nc = Math.max(nmin, Math.min(nmax, n));
      el("circle", { cx: X(nc), cy: Y(Math.min(T.hi, T.f(nc))), r: 9, class: "w-dot" }, plot);
      el("text", { x: X(nmax), y: Y(0) + 26, "text-anchor": "end", class: "w-small" }, plot, "n");
      el("text", { x: X(0) + 8, y: P.y + 16, class: "w-small" }, plot, "a = f(n)");
      el("text", { x: P.x + P.w / 2, y: P.y + P.h + 28, "text-anchor": "middle", class: "w-small" }, plot, T.name);
    }
    const ctl = document.createElement("div");
    ctl.className = "w-controls";
    host.appendChild(ctl);
    const ip = slider(ctl, host.id + "-p", "input p", -3, 3, 0.1, opts.p);
    const iw = slider(ctl, host.id + "-w", "weight w", -4, 4, 0.1, opts.w);
    const ib = slider(ctl, host.id + "-b", "bias b", -4, 4, 0.1, opts.b);
    const sel = document.createElement("label");
    sel.className = "w-slider";
    sel.innerHTML = `<span>transfer f</span><select>${Object.entries(TRANSFER).map(([k, T]) => `<option value="${k}">${T.name}</option>`).join("")}</select>`;
    ctl.appendChild(sel);
    const isel = sel.querySelector("select");
    isel.value = opts.f;
    const live = liveLine(host);
    function update() {
      const p = +ip.value, w = +iw.value, b = +ib.value, T = TRANSFER[isel.value];
      const n = w * p + b, a = T.f(n);
      [ip, iw, ib].forEach(i => (i.nextElementSibling.textContent = fmt(+i.value, 1)));
      vals.textContent = `n = wp + b = (${fmt(w, 1)})(${fmt(p, 1)}) + (${fmt(b, 1)}) = ${fmt(n)}      a = f(n) = ${fmt(a, 3)}`;
      drawPlot(isel.value, n);
      title.textContent = `One neuron: n = wp + b = ${fmt(n)}, a = ${T.name}(n) = ${fmt(a, 3)}.`;
      live.textContent = title.textContent;
    }
    [ip, iw, ib, isel].forEach(i => i.addEventListener("input", update));
    update();
  }

  /* ---------------------------------------------------------------- relu */
  function Relu(host, opts) {
    opts = Object.assign({ l: -2, u: 3 }, opts);
    host.classList.add("w-relu", "interactive");
    const svg = el("svg", { viewBox: "0 0 620 420", role: "img" }, host);
    const title = el("title", {}, svg);
    // clip the drawing to the plot so a wide [l, u] never spills past the figure
    const cp = el("clipPath", { id: host.id + "-clip" }, el("defs", {}, svg));
    el("rect", { x: 0, y: 30, width: 620, height: 355 }, cp);
    const g = el("g", {}, svg);
    const ctl = document.createElement("div");
    ctl.className = "w-controls";
    host.appendChild(ctl);
    const il = slider(ctl, host.id + "-l", "lower bound l", -4, 0.5, 0.1, opts.l);
    const iu = slider(ctl, host.id + "-u", "upper bound u", -0.5, 4, 0.1, opts.u);
    const live = liveLine(host);
    const eq = document.createElement("p");
    eq.className = "w-eq";
    host.appendChild(eq);
    function update() {
      let l = +il.value, u = +iu.value;
      if (u < l + 0.2) { u = l + 0.2; iu.value = u; }
      [il, iu].forEach(i => (i.nextElementSibling.textContent = fmt(+i.value, 1)));
      const R = Crown.relax(l, u);
      const X = v => 60 + (v + 4.5) / 9 * 520, Y = v => 380 - (v + 2.4) / 6.8 * 340;
      g.innerHTML = "";
      const plot = el("g", { "clip-path": `url(#${host.id}-clip)` }, g);
      el("line", { x1: X(-4.5), x2: X(4.5), y1: Y(0), y2: Y(0), class: "w-axis" }, plot);
      el("line", { x1: X(0), x2: X(0), y1: Y(-2.4), y2: Y(4.4), class: "w-axis" }, plot);
      [l, u].forEach(v => el("line", { x1: X(v), x2: X(v), y1: Y(4.4), y2: Y(-2.4), stroke: "#B9B0A9", "stroke-width": 1.5, "stroke-dasharray": "5 5" }, plot));
      if (R.state === "unstable") {
        const up = n => R.su * n + R.tu, lo = n => R.sl * n;
        el("polygon", { points: [[l, up(l)], [u, up(u)], [u, lo(u)], [l, lo(l)]].map(([n, a]) => `${X(n)},${Y(a)}`).join(" "), class: "w-tri" }, plot);
        el("line", { x1: X(l), y1: Y(up(l)), x2: X(u), y2: Y(up(u)), class: "w-upper" }, plot);
        el("line", { x1: X(l), y1: Y(lo(l)), x2: X(u), y2: Y(lo(u)), class: "w-lower" }, plot);
        el("text", { x: X(u) + 8, y: Y(up(u)) - 6, class: "w-small", style: "fill:#B3261E;font-weight:700" }, g, "upper line");
        el("text", { x: X(l) - 8, y: Y(lo(l)) + 6, "text-anchor": "end", class: "w-small", style: "fill:#2E7D4F;font-weight:700" }, g, "lower line");
        el("text", { x: X(l / 2 + u / 2), y: Y((up(l / 2 + u / 2) + lo(l / 2 + u / 2)) / 2) + 6, "text-anchor": "middle", class: "w-small", style: "fill:#8A6D00;font-weight:700" }, plot, "slack");
      }
      el("polyline", { points: `${X(-4.5)},${Y(0)} ${X(0)},${Y(0)} ${X(4.4)},${Y(4.4)}`, class: "w-curve" }, plot);
      el("text", { x: X(l), y: Y(-2.4) + 30, "text-anchor": "middle", class: "w-small" }, g, "l");
      el("text", { x: X(u), y: Y(-2.4) + 30, "text-anchor": "middle", class: "w-small" }, g, "u");
      el("text", { x: X(4.4), y: Y(0) - 10, "text-anchor": "end", class: "w-small" }, g, "n");
      el("text", { x: X(0) + 8, y: Y(4.4) + 4, class: "w-small" }, g, "ReLU(n)");
      let msg;
      if (R.state === "on") msg = "Always on (l ≥ 0): the ReLU is exactly a = n. Nothing is lost.";
      else if (R.state === "off") msg = "Always off (u ≤ 0): the ReLU is exactly a = 0. Nothing is lost.";
      else msg = `Unstable: a ≤ ${fmt(R.su)}(n + ${fmt(-l, 1)}) above, a ≥ ${R.sl ? "n" : "0"} below. Every value of the ReLU on [l, u] is inside the shaded triangle.`;
      eq.textContent = msg;
      title.textContent = `ReLU on [${fmt(l, 1)}, ${fmt(u, 1)}]. ${msg}`;
      live.textContent = msg;
    }
    [il, iu].forEach(i => i.addEventListener("input", update));
    update();
  }

  /* ---------------------------------------------------------------- fog */
  function Fog(host, opts) {
    opts = Object.assign({ clear: "data/paper-frames/t04_clear.png", conds: { fog: "data/paper-frames/t04_fog.png" }, s: 0 }, opts);
    host.classList.add("w-fog", "interactive");
    const names = Object.keys(opts.conds);
    host.innerHTML =
      `<div class="w-stack pixels"><img class="w-clear" alt="" src="${opts.clear}"><img class="w-cond" alt="" src="${opts.conds[names[0]]}"></div>`;
    const stack = host.querySelector(".w-stack"), cond = host.querySelector(".w-cond");
    stack.setAttribute("role", "img");
    const ctl = document.createElement("div");
    ctl.className = "w-controls";
    host.appendChild(ctl);
    const is = slider(ctl, host.id + "-s", "strength s", 0, 1, 0.01, opts.s);
    let which = names[0];
    if (names.length > 1) {
      const pick = document.createElement("label");
      pick.className = "w-slider";
      pick.innerHTML = `<span>condition</span><select>${names.map(n => `<option>${n}</option>`).join("")}</select>`;
      ctl.appendChild(pick);
      pick.querySelector("select").addEventListener("input", e => { which = e.target.value; cond.src = opts.conds[which]; update(); });
    }
    const eq = document.createElement("p");
    eq.className = "w-eq";
    host.appendChild(eq);
    const live = liveLine(host);
    // Opacity compositing is exactly (1 - s) x_clear + s x_cond on the pixel values, the paper's family.
    function update() {
      const s = +is.value;
      cond.style.opacity = s;
      is.nextElementSibling.textContent = fmt(s);
      eq.textContent = `s = ${fmt(s)}: ${Math.round(100 * (1 - s))}% clear, ${Math.round(100 * s)}% ${which}. Shown at the network's 84 × 28 pixels.`;
      const words = `Camera image at ${which} strength s = ${fmt(s)}: ${Math.round(100 * (1 - s))}% clear and ${Math.round(100 * s)}% ${which}.`;
      stack.setAttribute("aria-label", words);
      live.textContent = words;
      if (opts.onChange) opts.onChange(s, which);
    }
    is.addEventListener("input", update);
    // Play: sweep s from 0 to 1 in about 4 s (started by a button only; stops under 5 s).
    let raf = null;
    function play() {
      if (raf) { cancelAnimationFrame(raf); raf = null; return; }
      const t0 = performance.now(), T = opts.playMs || 4000;
      const step = t => { const s = Math.min(1, (t - t0) / T); is.value = s; update(); raf = s < 1 ? requestAnimationFrame(step) : null; };
      raf = requestAnimationFrame(step);
    }
    if (opts.playButton !== false) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "btn play"; b.textContent = "Play";
      b.addEventListener("click", play);
      ctl.prepend(b);
    }
    update();
    return { set(s) { is.value = s; update(); }, value() { return +is.value; }, play };
  }

  root.Widgets = { Neuron, Relu, Fog };
})(window);
