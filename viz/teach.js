/* teach.js: figures that teach the method one step at a time.
     Walkback   CROWN's walk back on a toy network with three ReLUs, one ReLU per step, set adjustable
     Separable  the whole-road criterion: one strength per place, the average against the tolerance
     Drift      where the 0.84° tolerance comes from: a steady steering error held for 1.85 s
   Every control has a text label; aria-live lines change once per action; motion starts only from a
   button, stops within 5 s and is skipped under reduced motion. Each figure is complete at rest,
   so it prints.

   Copyright 2026 AD Assurance Lab. Licensed under the Apache License, Version 2.0. */
(function (root) {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const COL = { brown: "#532E1F", gold: "#F1C500", goldDark: "#C9A400", goldLight: "#FCEFB4", ink: "#1F1A17", muted: "#6B625C",
                proven: "#2E7D4F", broken: "#B3261E", range: "#F1EDE9", rule: "#D9D2CC" };
  const PRINT = /print-pdf/.test(location.search);
  const still = () => PRINT || matchMedia("(prefers-reduced-motion: reduce)").matches;

  function el(name, attrs, parent, text) {
    const e = document.createElementNS(NS, name);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function slider(host, id, label, min, max, step, value, aria) {
    const wrap = document.createElement("label");
    wrap.className = "w-slider";
    wrap.innerHTML = `<span>${label}</span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}"><output for="${id}"></output>`;
    host.appendChild(wrap);
    const i = wrap.querySelector("input");
    if (aria) i.setAttribute("aria-label", aria);
    return i;
  }
  function button(host, text, onClick) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "btn"; b.textContent = text;
    b.addEventListener("click", onClick);
    host.appendChild(b);
    return b;
  }
  function liveLine(host) {
    const p = document.createElement("p");
    p.className = "sr-only"; p.setAttribute("aria-live", "polite");
    host.appendChild(p);
    return p;
  }
  function para(host, cls) { const p = document.createElement("p"); p.className = cls; host.appendChild(p); return p; }
  const fmt = (v, d = 2) => (Math.abs(v) < 0.5 * Math.pow(10, -d) ? 0 : v).toFixed(d).replace("-", "−");
  const num = v => String(v).replace("-", "−");
  const signed = (v, d = 1) => (v < 0 ? "−" : "+") + Math.abs(v).toFixed(d);
  // Run frame(k) for k from 0 to 1 over ms milliseconds, then done(). Instant when motion is off.
  function tween(ms, frame, done, linear) {
    if (still()) { frame(1); if (done) done(); return () => {}; }
    let raf = 0;
    const t0 = performance.now();
    const step = t => {
      const k = Math.min(1, (t - t0) / ms);
      frame(linear ? k : 1 - Math.pow(1 - k, 3));
      if (k < 1) raf = requestAnimationFrame(step); else if (done) done();
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }

  /* ---------------------------------------------------------------- walk back */
  // Δ(s) = 0.8 ReLU(3s − 0.6) − 1.2 ReLU(2.5s − 1.5) + 0.5 ReLU(−2s + 0.8) − 0.4, so Δ(0) = 0.
  // Bounded with crown.js exactly as the live slides bound every toy network.
  function Walkback(host, opts) {
    opts = Object.assign({ lo: 0, hi: 1, stage: 0 }, opts);
    const W = [3, 2.5, -2], B = [-0.6, -1.5, 0.8], Cw = [0.8, -1.2, 0.5], D0 = -0.4;
    const net = { layers: [{ W: W.map(w => [w]), b: B.slice() }, { W: [Cw.slice()], b: [D0] }] };
    const f = s => Crown.forward(net, [s])[0];
    host.classList.add("w-walk", "interactive");
    const svg = el("svg", { viewBox: "0 0 1200 345", role: "img" }, host);
    const title = el("title", {}, svg);
    const g = el("g", {}, svg);
    const ctl = document.createElement("div");
    ctl.className = "w-controls";
    host.appendChild(ctl);
    button(ctl, "Walk back", play);
    const ilo = slider(ctl, host.id + "-lo", "set: s from", 0, 0.9, 0.05, opts.lo);
    const ihi = slider(ctl, host.id + "-hi", "to", 0.1, 1, 0.05, opts.hi, "set: s to");
    const cap = para(host, "w-eq w-cap sr-only");
    const chips = document.createElement("div");
    chips.className = "w-chips";
    chips.setAttribute("aria-hidden", "true");
    host.appendChild(chips);
    const live = liveLine(host);
    let stage = PRINT ? 4 : opts.stage, stop = () => {}, timer = 0;

    // layout: input s, three ReLU panels, output Δ on the left; Δ over s on the right
    const PAN = { x: 235, w: 210, h: 98, ys: [8, 123, 238] }, IN = { x: 52, y: 172 }, OUT = { x: 575, y: 172 };
    const PL = { x0: 690, x1: 1180, y0: 14, y1: 300, lo: -1.9, hi: 2.1 };
    const PX = s => PL.x0 + s * (PL.x1 - PL.x0), PY = v => PL.y0 + (PL.hi - v) / (PL.hi - PL.lo) * (PL.y1 - PL.y0);

    function ranges(lo, hi) { return W.map((w, j) => { const a = w * lo + B[j], b = w * hi + B[j]; return [Math.min(a, b), Math.max(a, b)]; }); }

    function render() {
      const lo = +ilo.value, hi = +ihi.value, R = ranges(lo, hi), r = Crown.crown(net, [lo], [hi]);
      [ilo, ihi].forEach(i => (i.nextElementSibling.textContent = fmt(+i.value)));
      g.innerHTML = "";
      // wires
      PAN.ys.forEach((y, j) => {
        const ym = y + PAN.h / 2;
        el("line", { x1: IN.x + 26, y1: IN.y, x2: PAN.x, y2: ym, class: "w-wire" }, g);
        el("line", { x1: PAN.x + PAN.w, y1: ym, x2: OUT.x - 26, y2: OUT.y, class: "w-wire" }, g);
        el("text", { x: PAN.x + PAN.w + 14, y: ym + (j === 1 ? -10 : j === 0 ? 2 : 24), class: "w-lab-ink" }, g, `× ${signed(Cw[j])}`);
      });
      el("circle", { cx: IN.x, cy: IN.y, r: 26, class: "w-node" }, g);
      el("text", { x: IN.x, y: IN.y + 10, "text-anchor": "middle", class: "w-math" }, g, "s");
      el("circle", { cx: OUT.x, cy: OUT.y, r: 26, class: "w-node" }, g);
      el("text", { x: OUT.x, y: OUT.y + 10, "text-anchor": "middle", class: "w-math" }, g, "Δ");
      el("text", { x: IN.x, y: IN.y + 52, "text-anchor": "middle", class: "w-lab" }, g, "input");
      el("text", { x: OUT.x, y: OUT.y + 52, "text-anchor": "middle", class: "w-lab" }, g, "output");
      // the three ReLU panels
      PAN.ys.forEach((y, j) => {
        const [l, u] = R[j], Rx = Crown.relax(l, u), done = stage > j, now = stage === j + 1 && stage < 4;
        el("rect", { x: PAN.x, y, width: PAN.w, height: PAN.h, rx: 8, class: "w-panel" + (now ? " now" : "") }, g);
        const nx0 = -2, nx1 = 2.6, ay0 = -0.9, ay1 = 2.6;
        const X = n => PAN.x + 8 + (n - nx0) / (nx1 - nx0) * (PAN.w - 16), Y = a => y + 6 + (ay1 - a) / (ay1 - ay0) * (PAN.h - 12);
        el("rect", { x: X(l), y: y + 4, width: Math.max(2, X(u) - X(l)), height: PAN.h - 8, class: "w-range" }, g);
        el("line", { x1: X(nx0), x2: X(nx1), y1: Y(0), y2: Y(0), class: "w-axis" }, g);
        if (done && Rx.state === "unstable") {
          const up = n => Rx.su * n + Rx.tu, dn = n => Rx.sl * n, upperRole = Cw[j] >= 0;
          el("polygon", { points: [[l, up(l)], [u, up(u)], [u, dn(u)], [l, dn(l)]].map(([n, a]) => `${X(n)},${Y(a)}`).join(" "), class: "w-tri" }, g);
          el("line", { x1: X(l), y1: Y(up(l)), x2: X(u), y2: Y(up(u)), class: upperRole ? "w-upper" : "w-lower" }, g);
          el("line", { x1: X(l), y1: Y(dn(l)), x2: X(u), y2: Y(dn(u)), class: upperRole ? "w-lower" : "w-upper" }, g);
        }
        el("polyline", { points: `${X(nx0)},${Y(0)} ${X(0)},${Y(0)} ${X(nx1)},${Y(nx1)}`, class: "w-curve thin" }, g);
        el("text", { x: PAN.x + 10, y: y + 24, class: "w-lab" }, g, `ReLU(${num(W[j])}s ${B[j] < 0 ? "−" : "+"} ${num(Math.abs(B[j]))})`);
        if (done && Rx.state !== "unstable") el("text", { x: PAN.x + 10, y: y + 48, class: "w-lab", style: `fill:${COL.proven}` }, g, "exact");
      });
      // Δ over s: the set, the true curve, and (last step) the two lines
      el("line", { x1: PL.x0, x2: PL.x1, y1: PY(0), y2: PY(0), class: "w-axis" }, g);
      el("line", { x1: PL.x0, x2: PL.x0, y1: PL.y0, y2: PL.y1, class: "w-axis" }, g);
      el("rect", { x: PX(lo), y: PL.y1 - 4, width: PX(hi) - PX(lo), height: 8, rx: 4, fill: COL.gold }, g);
      [0, 0.5, 1].forEach(s => el("text", { x: PX(s), y: PL.y1 + 28, "text-anchor": "middle", class: "w-lab" }, g, String(s)));
      el("text", { x: PX(0.25), y: PL.y1 + 28, "text-anchor": "middle", class: "w-lab" }, g, "s");
      el("text", { x: PX((lo + hi) / 2), y: PL.y1 - 12, "text-anchor": "middle", class: "w-lab", style: `fill:${COL.goldDark}` }, g, "the set");
      el("text", { x: PL.x0 - 12, y: PY(0) + 6, "text-anchor": "end", class: "w-lab" }, g, "0");
      el("text", { x: PL.x0 + 10, y: PL.y0 + 18, class: "w-lab" }, g, "Δ(s)");
      const K = Math.min(stage, 3);
      // ReLUs not yet accounted for count as their whole range [max(0, l), max(0, u)]: a flat band.
      let aU = 0, dU = D0, aL = 0, dL = D0;
      for (let j = K; j < 3; j++) {
        const c = Cw[j], hiV = Math.max(0, R[j][1]), loV = Math.max(0, R[j][0]);
        dU += c >= 0 ? c * hiV : c * loV; dL += c >= 0 ? c * loV : c * hiV;
      }
      for (let j = 0; j < K; j++) {
        const Rx = Crown.relax(R[j][0], R[j][1]), c = Cw[j];
        const upA = Rx.su * W[j], upD = Rx.su * B[j] + Rx.tu, loA = Rx.sl * W[j], loD = Rx.sl * B[j];
        if (c >= 0) { aU += c * upA; dU += c * upD; aL += c * loA; dL += c * loD; }
        else { aU += c * loA; dU += c * loD; aL += c * upA; dL += c * upD; }
      }
      const pts = (fn, a, b) => { const o = []; for (let i = 0; i <= 160; i++) { const s = a + (b - a) * i / 160; o.push(`${PX(s)},${PY(fn(s))}`); } return o.join(" "); };
      el("polyline", { points: pts(f, 0, 1), class: "w-truth faint" }, g);
      el("polyline", { points: pts(f, lo, hi), class: "w-truth" }, g);
      {
        const U = s => aU * s + dU, L = s => aL * s + dL;
        const cp = el("clipPath", { id: host.id + "-clip" }, g);
        el("rect", { x: PL.x0, y: PL.y0, width: PL.x1 - PL.x0, height: PL.y1 - PL.y0 }, cp);
        const pg = el("g", { "clip-path": `url(#${host.id}-clip)` }, g);
        el("polygon", { points: `${PX(lo)},${PY(U(lo))} ${PX(hi)},${PY(U(hi))} ${PX(hi)},${PY(L(hi))} ${PX(lo)},${PY(L(lo))}`, fill: "rgba(138,129,124,.2)" }, pg);
        el("line", { x1: PX(lo), y1: PY(U(lo)), x2: PX(hi), y2: PY(U(hi)), class: "w-upper" }, pg);
        el("line", { x1: PX(lo), y1: PY(L(lo)), x2: PX(hi), y2: PY(L(hi)), class: "w-lower" }, pg);
        const m = (lo + hi) / 2;
        el("text", { x: PX(m), y: Math.max(PL.y0 + 44, PY(U(m)) - 12), "text-anchor": "middle", class: "w-lab", style: `fill:${COL.broken}` }, g, "upper line");
        el("text", { x: PX(m), y: Math.min(PL.y1 - 44, PY(L(m)) + 26), "text-anchor": "middle", class: "w-lab", style: `fill:${COL.proven}` }, g, "lower line");
      }
      // words
      let msg;
      const ln = (a, d) => Math.abs(a) < 5e-3 ? fmt(d) : Math.abs(d) < 5e-3 ? `${fmt(a)}s` : `${fmt(a)}s ${d < 0 ? "−" : "+"} ${fmt(Math.abs(d))}`;
      const ub = Math.max(aU * lo + dU, aU * hi + dU), lb = Math.min(aL * lo + dL, aL * hi + dL);
      msg = `${K} of 3 ReLUs replaced by their lines. Upper line ${ln(aU, dU)}, lower line ${ln(aL, dL)}. Bound over the set: ${fmt(lb)} to ${fmt(ub)}.`;
      chips.innerHTML = `<span class="wc-k"><b>${K} of 3</b> ReLUs replaced by their lines</span>` +
        `<span class="wc-up">Upper line<b>Δ ≤ ${ln(aU, dU)}</b></span><span class="wc-lo">Lower line<b>Δ ≥ ${ln(aL, dL)}</b></span>` +
        `<span class="wc-bd">Bound over the set<b>${fmt(lb)} to ${fmt(ub)}</b></span>`;
      cap.textContent = msg;
      title.textContent = `A toy network, s to three ReLUs to Δ, over the set s from ${fmt(lo)} to ${fmt(hi)}. ${msg}`;
      return msg;
    }
    function play() {
      stop(); clearTimeout(timer);
      if (still()) { stage = 4; live.textContent = render(); return; }
      stage = 0; render();
      const next = () => { stage++; const m = render(); if (stage < 4) timer = setTimeout(next, 1000); else live.textContent = m; };
      timer = setTimeout(next, 700);
    }
    function onSet(e) {
      if (+ihi.value < +ilo.value + 0.1) { if (e.target === ilo) ihi.value = Math.min(1, +ilo.value + 0.1); else ilo.value = Math.max(0, +ihi.value - 0.1); }
      live.textContent = render();
    }
    [ilo, ihi].forEach(i => i.addEventListener("input", onSet));
    render();
    return { play, stage(k) { stage = k; render(); } };
  }

  /* ---------------------------------------------------------------- separable */
  // Four places with made-up steering-change curves, in multiples of the tolerance. Each starts at
  // 0 (clear) and is piecewise linear in s, like a ReLU network's output along a line.
  const PLACES = [
    [[0, 0], [0.3, 1.3], [0.55, 0.5], [1, 0.2]],
    [[0, 0], [0.5, -0.1], [0.9, 1.4], [1, 1.2]],
    [[0, 0], [0.4, -0.5], [0.7, 1.2], [1, 0.6]],
    [[0, 0], [0.5, 1.1], [1, 0.9]]
  ];
  function Separable(host, opts) {
    opts = Object.assign({ curves: PLACES }, opts);
    const K = opts.curves, P = K.length;
    const val = (k, s) => { const c = K[k]; for (let i = 1; i < c.length; i++) if (s <= c[i][0]) { const [a, va] = c[i - 1], [b, vb] = c[i]; return va + (vb - va) * (s - a) / (b - a); } return c[c.length - 1][1]; };
    const avg = S => S.reduce((t, s, k) => t + val(k, s), 0) / P;
    host.classList.add("w-sep", "interactive");
    const grid = document.createElement("div");
    grid.className = "w-sep-grid";
    host.appendChild(grid);
    const lo = -1.2, hi = 1.6;
    const cells = K.map((_, k) => {
      const cell = document.createElement("div");
      cell.className = "w-sep-cell";
      grid.appendChild(cell);
      const svg = el("svg", { viewBox: "0 0 200 290", role: "img" }, cell);
      const input = slider(cell, `${host.id}-s${k}`, `s<sub>${k + 1}</sub>`, 0, 1, 0.01, 0, `fog strength at image ${k + 1}`);
      return { svg, input };
    });
    const mcell = document.createElement("div");
    mcell.className = "w-sep-cell";
    grid.appendChild(mcell);
    const meter = el("svg", { viewBox: "0 0 170 290", role: "img" }, mcell);
    const mlab = para(mcell, "w-sep-mlab");
    const ctl = document.createElement("div");
    ctl.className = "w-controls";
    host.appendChild(ctl);
    button(ctl, "One strength everywhere (a drive)", tied);
    button(ctl, "Each image its own worst", untied);
    button(ctl, "Reset", () => go(K.map(() => 0), "Every image clear: the average change is 0."));
    const cap = para(host, "w-eq w-cap");
    const live = liveLine(host);
    let stop = () => {};
    const X = s => 40 + s * 152, Y = v => 10 + (hi - v) / (hi - lo) * 225;
    function render(S) {
      cells.forEach(({ svg, input }, k) => {
        input.value = S[k];
        input.nextElementSibling.textContent = fmt(S[k]);
        svg.innerHTML = "";
        el("rect", { x: X(0), y: Y(hi), width: X(1) - X(0), height: Y(lo) - Y(hi), fill: "#fff", stroke: COL.rule }, svg);
        el("line", { x1: X(0), x2: X(1), y1: Y(0), y2: Y(0), class: "w-axis" }, svg);
        el("polyline", { points: K[k].map(([s, v]) => `${X(s)},${Y(v)}`).join(" "), class: "w-curve thin" }, svg);
        el("line", { x1: X(S[k]), x2: X(S[k]), y1: Y(0), y2: Y(val(k, S[k])), stroke: COL.brown, "stroke-width": 2, "stroke-dasharray": "4 4" }, svg);
        el("circle", { cx: X(S[k]), cy: Y(val(k, S[k])), r: 8, class: "w-dot" }, svg);
        el("text", { x: X(1) - 6, y: Y(lo) - 8, "text-anchor": "end", class: "w-lab-ink" }, svg, fmt(val(k, S[k]), 1));
        el("text", { x: X(0), y: Y(lo) + 20, "text-anchor": "middle", class: "w-lab" }, svg, "0");
        el("text", { x: X(1), y: Y(lo) + 20, "text-anchor": "middle", class: "w-lab" }, svg, "1");
        el("text", { x: (X(0) + X(1)) / 2, y: Y(lo) + 44, "text-anchor": "middle", class: "w-lab-ink" }, svg, `image ${k + 1}: fog s${k + 1}`);
        el("text", { x: 30, y: Y(0) + 6, "text-anchor": "end", class: "w-lab" }, svg, "0");
        el("text", { x: 12, y: (Y(hi) + Y(lo)) / 2, "text-anchor": "middle", class: "w-lab-ink", transform: `rotate(-90 12 ${(Y(hi) + Y(lo)) / 2})` }, svg, "steering Δ");
        el("title", {}, svg, `Image ${k + 1}: strength ${fmt(S[k])}, steering change ${fmt(val(k, S[k]))} times the tolerance.`);
      });
      const a = avg(S), ok = Math.abs(a) <= 1;
      meter.innerHTML = "";
      el("rect", { x: 66, y: Y(1), width: 96, height: Y(-1) - Y(1), fill: COL.goldLight }, meter);
      [1, -1].forEach(t => el("line", { x1: 66, x2: 162, y1: Y(t), y2: Y(t), stroke: COL.goldDark, "stroke-width": 2 }, meter));
      el("text", { x: 60, y: Y(1) + 6, "text-anchor": "end", class: "w-lab" }, meter, "+0.84°");
      el("text", { x: 60, y: Y(-1) + 6, "text-anchor": "end", class: "w-lab" }, meter, "−0.84°");
      el("line", { x1: 66, x2: 162, y1: Y(0), y2: Y(0), class: "w-axis" }, meter);
      el("rect", { x: 94, y: Math.min(Y(0), Y(a)), width: 40, height: Math.max(2, Math.abs(Y(a) - Y(0))), fill: ok ? COL.proven : COL.broken }, meter);
      el("title", {}, meter, `Average over the images: ${fmt(a)} times the tolerance, ${ok ? "inside" : "outside"}.`);
      mlab.innerHTML = `average <b class="${ok ? "ok" : "over"}">${fmt(a)} × tol</b>`;
      return a;
    }
    function go(target, words) {
      stop();
      const from = cells.map(c => +c.input.value);
      stop = tween(900, k => render(from.map((s, i) => s + (target[i] - s) * k)), () => { render(target); cap.textContent = words; live.textContent = words; });
    }
    const grid101 = Array.from({ length: 101 }, (_, i) => i / 100);
    function tied() {
      let best = 0, bs = 0;
      grid101.forEach(s => { const a = avg(K.map(() => s)); if (Math.abs(a) > Math.abs(best)) { best = a; bs = s; } });
      go(K.map(() => bs), `One strength for the whole road, the way a drive applies it. The worst is s = ${fmt(bs)}: ${fmt(best)} × tol, ${Math.abs(best) <= 1 ? "inside. The drive passes." : "outside."}`);
    }
    function untied() {
      const arg = (k, sign) => grid101.reduce((b, s) => (sign * val(k, s) > sign * val(k, b) ? s : b), 0);
      const up = K.map((_, k) => arg(k, 1)), dn = K.map((_, k) => arg(k, -1));
      const S = Math.abs(avg(up)) >= Math.abs(avg(dn)) ? up : dn, a = avg(S);
      go(S, `Each image at its own worst: ${P} one-dimensional searches give ${fmt(a)} × tol, ${Math.abs(a) <= 1 ? "inside." : "outside. A drive cannot apply this; the bound covers it."}`);
    }
    cells.forEach(({ input }) => input.addEventListener("input", () => {
      stop();
      const a = render(cells.map(c => +c.input.value));
      cap.textContent = `The average of the ${P} changes is ${fmt(a)} × tol, ${Math.abs(a) <= 1 ? "inside" : "outside"} the tolerance.`;
      live.textContent = cap.textContent;
    }));
    render(K.map(() => 0));
    cap.textContent = "Made-up curves for four of the images. Move each image's fog dial, or try the buttons.";
    return { tied, untied };
  }

  /* ---------------------------------------------------------------- drift */
  // Paper Eq. 9: a steady steering error Δδ held t seconds moves the car y = v² t² Δδ / (2L) sideways
  // (kinematic bicycle model, linearized). v = 8.9408 m/s (20 mph), L = 3.005 m (Tesla Model 3),
  // T = 1.85 s, margin (3.5 m lane − 2.164 m car) / 2 = 0.668 m. These give δ_tol = 0.841°.
  function Drift(host, opts) {
    opts = Object.assign({ v: 8.9408, L: 3.005, T: 1.85, lane: 3.5, car: 2.164, slow: 2, img: "media/model3_topdown.png" }, opts);
    const margin = (opts.lane - opts.car) / 2;
    const tolDeg = 2 * opts.L * margin / (opts.v * opts.v * opts.T * opts.T) * 180 / Math.PI;   // 0.841°
    const yOf = (t, deg) => opts.v * opts.v * t * t * (deg * Math.PI / 180) / (2 * opts.L);
    host.classList.add("w-drift", "interactive");
    const svg = el("svg", { viewBox: "0 -34 640 268", role: "img" }, host);
    const title = el("title", {}, svg);
    const ppm = 190 / opts.lane, top = 20, bot = 210, carH = opts.car * ppm, carW = 188, x0 = 12, x1 = 640 - carW - 12;
    const defs = el("defs", {}, svg);
    const pat = el("pattern", { id: host.id + "-hatch", patternUnits: "userSpaceOnUse", width: 16, height: 16, patternTransform: "rotate(45)" }, defs);
    el("rect", { width: 5, height: 16, fill: "rgba(241,197,0,.55)" }, pat);
    el("rect", { x: 0, y: top, width: 640, height: bot - top, fill: "#6E6A66" }, svg);
    el("line", { x1: 0, y1: top, x2: 640, y2: top, stroke: "#fff", "stroke-width": 5 }, svg);
    el("line", { x1: 0, y1: bot, x2: 640, y2: bot, stroke: "#fff", "stroke-width": 5, "stroke-dasharray": "30 20" }, svg);
    const mpx = margin * ppm, cy0 = top + mpx;
    el("rect", { x: 0, y: top, width: 640, height: mpx, fill: `url(#${host.id}-hatch)` }, svg);
    el("rect", { x: 0, y: bot - mpx, width: 640, height: mpx, fill: `url(#${host.id}-hatch)` }, svg);
    el("line", { x1: 0, y1: cy0, x2: 640, y2: cy0, stroke: COL.gold, "stroke-width": 3 }, svg);
    el("line", { x1: 0, y1: bot - mpx, x2: 640, y2: bot - mpx, stroke: COL.gold, "stroke-width": 3 }, svg);
    el("text", { x: 8, y: bot - 12, class: "w-lab", style: "fill:#fff" }, svg, `margin ${fmt(margin, 3)} m (2.19 ft) each side`);
    el("text", { x: 632, y: bot - 12, "text-anchor": "end", class: "w-lab", style: "fill:#fff" }, svg, `lane ${opts.lane} m`);
    const trace = el("polyline", { fill: "none", "stroke-width": 4, stroke: "#fff" }, svg);
    const over = el("polyline", { fill: "none", "stroke-width": 5, stroke: COL.broken }, svg);
    const car = el("image", { href: opts.img, width: carW, height: carH, preserveAspectRatio: "none" }, svg);
    const clock = el("text", { x: 4, y: -10, class: "w-lab-ink" }, svg);
    const ctl = document.createElement("div");
    ctl.className = "w-controls";
    host.appendChild(ctl);
    button(ctl, "Play (half speed)", play);
    const ideg = slider(ctl, host.id + "-deg", "steering error", 0, 1.4, 0.0001, opts.deg || tolDeg);
    const cap = para(host, "w-eq w-cap");
    const live = liveLine(host);
    let stop = () => {};
    function draw(t) {
      const deg = +ideg.value, T = opts.T, px = t => x0 + (x1 - x0) * t / T, py = t => cy0 - yOf(t, deg) * ppm;
      ideg.nextElementSibling.textContent = fmt(deg) + "°";
      const tc = Math.min(t, crossAt(deg)), path = (a, b) => { const o = []; for (let i = 0; i <= 40; i++) { const ti = a + (b - a) * i / 40; o.push(`${px(ti) + carW / 2},${py(ti)}`); } return o.join(" "); };
      trace.setAttribute("points", path(0, tc));
      over.setAttribute("points", t > tc ? path(tc, t) : "");
      car.setAttribute("x", px(t)); car.setAttribute("y", py(t));
      clock.textContent = `t = ${fmt(t)} s   ·   ${fmt(yOf(t, deg), 3)} m off center`;
    }
    // time at which the drift uses up the margin (a hair of slack so 0.84° reads as exactly the margin)
    function crossAt(deg) { return deg > 0 ? Math.sqrt(2 * opts.L * (margin + 5e-4) / (opts.v * opts.v * deg * Math.PI / 180)) : Infinity; }
    function words() {
      const deg = +ideg.value, y = yOf(opts.T, deg), tc = crossAt(deg);
      return `${fmt(deg)}° held ${opts.T} s: ${fmt(y, 3)} m sideways, ` +
        (tc < opts.T ? `out of the margin after ${fmt(tc)} s.` : Math.abs(y - margin) < 0.005 ? "the whole margin." : "inside the margin.");
    }
    function settle() { draw(opts.T); cap.textContent = words(); title.textContent = "Top view of the lane: " + words(); }
    function play() { stop(); stop = tween(opts.T * opts.slow * 1000, k => draw(k * opts.T), () => { settle(); live.textContent = cap.textContent; }, true); }
    ideg.addEventListener("input", () => { stop(); settle(); live.textContent = cap.textContent; });
    settle();
    return { play };
  }

  /* ---------------------------------------------------------------- one layer */
  // Six made-up activations through one layer: n = W a + b, then a = max(0, n). Plays each time its
  // slide is shown (1.6 s, then still); at rest the whole layer is drawn.
  function Layer(host, opts) {
    opts = Object.assign({ a: [0.9, 0, 1.3, 0.4, 0, 1.0], n: [1.2, -0.8, 0.5, -1.1, 0.7, -0.4] }, opts);
    host.classList.add("w-layer");
    const svg = el("svg", { viewBox: "0 0 1200 190", role: "img", "aria-label": "One layer on six numbers: the linear map turns the layer's input into n, three entries negative; the ReLU sets those three to zero and keeps the rest." }, host);
    const g = el("g", {}, svg);
    const Z = 96, K = 52, BW = 30, GAP = 16, GX = [40, 455, 870];
    const bars = (x0, vals, cls, ghost) => vals.forEach((v, i) => {
      const x = x0 + i * (BW + GAP);
      if (ghost && ghost[i] < 0) el("rect", { x, y: Z, width: BW, height: -ghost[i] * K, fill: "none", stroke: COL.broken, "stroke-width": 2, "stroke-dasharray": "4 4" }, g);
      el("rect", { x, y: v >= 0 ? Z - v * K : Z, width: BW, height: Math.max(1.5, Math.abs(v) * K), fill: v >= 0 ? COL.brown : COL.broken }, g);
    });
    function draw(k) {
      g.innerHTML = "";
      GX.forEach(x => el("line", { x1: x - 8, x2: x + 6 * (BW + GAP) - GAP + 8, y1: Z, y2: Z, class: "w-axis" }, g));
      [[GX[0], "layer input a"], [GX[1], "n = Wa + b"], [GX[2], "a = max(0, n)"]].forEach(([x, t]) => el("text", { x: x + 130, y: 182, "text-anchor": "middle", class: "w-lab-ink" }, g, t));
      [[GX[0] + 292, "linear map"], [GX[1] + 292, "ReLU"]].forEach(([x, t]) => {
        el("line", { x1: x, x2: x + 100, y1: Z, y2: Z, class: "w-wire", "marker-end": `url(#${host.id}-arr)` }, g);
        el("text", { x: x + 50, y: Z - 14, "text-anchor": "middle", class: "w-lab" }, g, t);
      });
      bars(GX[0], opts.a);
      const k1 = Math.min(1, k * 2), k2 = Math.max(0, k * 2 - 1);
      bars(GX[1], opts.n.map(v => v * k1));
      if (k2 > 0) bars(GX[2], opts.n.map(v => (v >= 0 ? v : v * (1 - k2))), null, k2 >= 1 ? opts.n : null);
    }
    const mk = el("marker", { id: host.id + "-arr", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto" }, el("defs", {}, svg));
    el("path", { d: "M0,0 L10,5 L0,10 z", fill: COL.ink }, mk);
    let stop = () => {};
    function play() { stop(); stop = tween(1600, draw, () => draw(1), true); }
    draw(1);
    return { play };
  }

  /* ---------------------------------------------------------------- trace */
  // The real network's steering change Δ(s), drawn up to the dial's current s, in multiples of the
  // tolerance: the curve the rest of the talk bounds. Samples come from data/crown_1d.js.
  function Trace(host, opts) {
    const S = opts.samples, tol = opts.tol, n = S.delta.length, lo = -1.3, hi = 1.4;
    host.classList.add("w-trace");
    const svg = el("svg", { viewBox: "0 0 460 330", role: "img" }, host);
    const title = el("title", {}, svg);
    const X = s => 74 + s * 366, Y = v => 16 + (hi - v / tol) / (hi - lo) * 260;
    el("rect", { x: X(0), y: Y(tol), width: X(1) - X(0), height: Y(-tol) - Y(tol), fill: COL.goldLight }, svg);
    [tol, -tol].forEach(v => el("line", { x1: X(0), x2: X(1), y1: Y(v), y2: Y(v), stroke: COL.goldDark, "stroke-width": 2 }, svg));
    el("line", { x1: X(0), x2: X(1), y1: Y(0), y2: Y(0), class: "w-axis" }, svg);
    el("line", { x1: X(0), x2: X(0), y1: Y(hi * tol), y2: Y(lo * tol), class: "w-axis" }, svg);
    [["+tol", tol], ["0", 0], ["−tol", -tol]].forEach(([t, v]) => el("text", { x: X(0) - 8, y: Y(v) + 6, "text-anchor": "end", class: "w-lab" }, svg, t));
    [0, 0.5, 1].forEach(v => el("text", { x: X(v), y: Y(lo * tol) + 24, "text-anchor": "middle", class: "w-lab" }, svg, String(v)));
    const xl = el("text", { x: X(0.5), y: 326, "text-anchor": "middle", class: "w-lab" }, svg, opts.xlabel || "fog strength s");
    el("text", { x: 16, y: Y(0), transform: `rotate(-90 16 ${Y(0)})`, "text-anchor": "middle", class: "w-lab" }, svg, "steering change");
    const line = el("polyline", { class: "w-truth" }, svg);
    const dot = el("circle", { r: 8, class: "w-dot" }, svg);
    const note = el("text", { x: X(1), y: Y(hi * tol) + 18, "text-anchor": "end", class: "w-lab" }, svg);
    const at = s => S.s_start + s * (S.s_stop - S.s_start);
    // update(s, show, delta, xlabel): delta (optional) is another condition's curve on the same s grid
    return function update(s, show, delta, xlabel) {
      const D = delta || S.delta;
      if (xlabel) xl.textContent = xlabel;
      svg.style.opacity = show ? 1 : 0.25;
      note.textContent = show ? "" : "curve shown for fog";
      const k = Math.round(s * (n - 1)), pts = [];
      for (let i = 0; i <= k; i++) pts.push(`${X(at(i / (n - 1)))},${Y(D[i])}`);
      line.setAttribute("points", pts.join(" "));
      dot.setAttribute("cx", X(at(k / (n - 1)))); dot.setAttribute("cy", Y(D[k]));
      title.textContent = `The network's steering change from s = 0 to ${fmt(s)}: now ${fmt(D[k] / tol)} times the tolerance.`;
    };
  }

  root.Teach = { Walkback, Separable, Drift, Layer, Trace };
})(window);
