/* flow.js: the fog set flowing through the network, layer by layer.
   Every neuron of the verified network is one small square, colored by what CROWN can say about
   its pre-activation over the chosen interval of fog strength s:
     light   stably off (u <= 0): the ReLU is exactly 0
     brown   stably on (l >= 0): the ReLU is exactly the identity
     gold    unstable (l < 0 < u): the ReLU must be relaxed; this is where looseness comes from
   Channels that training left with near-zero weights are drawn faint. Narrowing the interval
   drains the gold, which is why branch and bound works. Data: data/crown_layers.js.
   Copyright 2026 AD Assurance Lab. Licensed under the Apache License, Version 2.0. */
(function () {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const FILL = { 0: "#E4DFDA", 1: "#F1C500", 2: "#532E1F" };
  function el(name, attrs, parent, text) {
    const e = document.createElementNS(NS, name);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  const fmt = v => (Math.abs(v) >= 100 ? String(Math.round(v)) : v.toFixed(2));
  const sgn = v => (v < 0 ? "−" : "+") + fmt(Math.abs(v));               // −1149 to +1399, never "-1,149"

  function mount(host, d) {
    if (!d || !d.intervals) return;
    host.innerHTML = "";
    const W = 1180, H = 470;
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img" }, host);
    const title = el("title", {}, svg);
    const L = d.layers, tol = d.meta.delta_tol;

    // geometry: conv maps tiled in two columns, FC as a column, then the output panel
    const cols = [
      { li: 0, x: 10, cell: 3, gap: 8 },
      { li: 1, x: 300, cell: 5, gap: 6 },
      { li: 2, x: 520, cell: 9, gap: 5 },
    ];
    const cells = [];                                   // per layer: array of rects in (c, y, x) order
    const counts = [];
    cols.forEach(({ li, x, cell, gap }) => {
      const [C, R, K] = L[li].shape, dead = new Set(L[li].near_zero_channels || []);
      const mw = K * cell, mh = R * cell, rects = [];
      const g = el("g", {}, svg);
      let bottom = 0;
      for (let c = 0; c < C; c++) {
        const ox = x + (c % 2) * (mw + gap), oy = 40 + Math.floor(c / 2) * (mh + gap);
        const gc = el("g", { opacity: dead.has(c) ? 0.22 : 1 }, g);
        bottom = Math.max(bottom, oy + mh);
        for (let r = 0; r < R; r++) for (let k = 0; k < K; k++)
          rects.push(el("rect", { x: ox + k * cell, y: oy + r * cell, width: cell - (cell > 4 ? 1 : 0), height: cell - (cell > 4 ? 1 : 0), class: "fl-cell" }, gc));
      }
      cells[li] = rects;
      el("text", { x, y: 26, class: "lab" }, svg, `${L[li].name.replace("conv", "conv ")} · ${L[li].neurons.toLocaleString()}`);
      counts[li] = el("text", { x, y: bottom + 26, class: "cnt" }, svg);       // count sits right under its grid
    });
    // fully connected: 32 units in a column, values from the per-neuron sample (all 32 are sampled)
    const fcx = 720, fcRects = [], deadFc = new Set(L[3].near_zero_channels || []);
    for (let i = 0; i < L[3].shape[0]; i++)
      fcRects.push(el("rect", { x: fcx + (i % 2) * 18, y: 40 + Math.floor(i / 2) * 18, width: 15, height: 15, rx: 2, class: "fl-cell", opacity: deadFc.has(i) ? 0.22 : 1 }, svg));
    el("text", { x: fcx, y: 26, class: "lab" }, svg, "FC · 32");
    counts[3] = el("text", { x: fcx, y: 40 + Math.ceil(L[3].shape[0] / 2) * 18 + 22, class: "cnt" }, svg);

    // output panel: tolerance band, the CROWN interval, the true range
    const ox = 830, ow = 330, oy0 = 60, oh = 290;
    el("text", { x: ox, y: 26, class: "lab" }, svg, "steering change Δ");
    const out = el("g", {}, svg);
    const outText = el("text", { x: ox, y: H - 50 }, svg), ibpText = el("text", { x: ox, y: H - 20 }, svg);

    // legend
    const lg = el("g", { transform: `translate(10, ${H - 58})` }, svg);
    [["stably off", 0], ["stably on", 2], ["unstable: relaxed", 1]].forEach(([t, k], i) => {
      el("rect", { x: i * 175, y: 0, width: 14, height: 14, fill: FILL[k] }, lg);
      el("text", { x: i * 175 + 20, y: 12 }, lg, t);
    });

    // interval picker
    const bar = document.createElement("div");
    bar.className = "w-controls";
    const names = d.intervals.map(iv => `s ∈ [${iv.lo}, ${iv.hi}]`);
    bar.innerHTML = '<button type="button" class="btn play">Play</button>' +
      names.map((n, i) => `<button type="button" class="btn fl-pick" data-i="${i}" aria-pressed="false">${n}</button>`).join("");
    host.appendChild(bar);
    const live = document.createElement("p");
    live.className = "sr-only"; live.setAttribute("aria-live", "polite");
    host.appendChild(live);

    function show(i) {
      const iv = d.intervals[i];
      bar.querySelectorAll(".fl-pick").forEach(b => { const on = +b.dataset.i === i; b.setAttribute("aria-pressed", on); });
      [0, 1, 2].forEach(li => {
        const st = iv.layers[li].status;
        cells[li].forEach((r, j) => r.setAttribute("fill", FILL[st[j]]));
        const c = iv.layers[li].crown;
        counts[li].textContent = `${c.unstable} unstable`;
      });
      const s = iv.layers[3].sample;
      let fcU = 0;
      fcRects.forEach((r, j) => { const l = s.crown_l[j], u = s.crown_u[j]; const k = l >= 0 ? 2 : u <= 0 ? 0 : 1; if (k === 1) fcU++; r.setAttribute("fill", FILL[k]); });
      counts[3].textContent = `${iv.layers[3].crown.unstable} unstable`;

      // output: y axis in multiples of the tolerance, fixed range [-2, +4] so the shrink is visible
      out.innerHTML = "";
      const o = iv.layers[4], cr = o.crown.interval_over_tol, tr = o.true.range_over_tol;
      const Y = v => oy0 + oh - (Math.max(-2, Math.min(4, v)) + 2) / 6 * oh;
      el("rect", { x: ox, y: Y(1), width: ow, height: Y(-1) - Y(1), fill: "#FCEFB4" }, out);
      [1, -1].forEach(v => el("line", { x1: ox, x2: ox + ow, y1: Y(v), y2: Y(v), stroke: "#C9A400", "stroke-width": 2 }, out));
      el("text", { x: ox + ow, y: Y(1) - 6, "text-anchor": "end" }, out, "+tolerance");
      el("text", { x: ox + ow, y: Y(-1) + 22, "text-anchor": "end" }, out, "−tolerance");
      el("line", { x1: ox, x2: ox + ow, y1: Y(0), y2: Y(0), stroke: "#6B625C" }, out);
      const proved = cr[0] >= -1 && cr[1] <= 1;
      el("rect", { x: ox + 60, y: Y(cr[1]), width: 90, height: Math.max(3, Y(cr[0]) - Y(cr[1])), rx: 4,
        fill: proved ? "rgba(46,125,79,.85)" : "rgba(138,129,124,.75)", class: "fl-bar" }, out);
      el("rect", { x: ox + 190, y: Y(tr[1]), width: 90, height: Math.max(3, Y(tr[0]) - Y(tr[1])), rx: 4, fill: "#1F1A17", class: "fl-bar" }, out);
      el("text", { x: ox + 105, y: oy0 + oh + 26, "text-anchor": "middle" }, out, "CROWN");
      el("text", { x: ox + 235, y: oy0 + oh + 26, "text-anchor": "middle" }, out, "true");
      if (cr[1] > 4) el("text", { x: ox + 105, y: oy0 - 8, "text-anchor": "middle" }, out, "↑ off chart");
      outText.textContent = `CROWN: ${sgn(cr[0])} to ${sgn(cr[1])} × tol${proved ? "  ✓ proved" : ""}`;
      const ib = o.ibp.interval_over_tol;
      ibpText.textContent = `interval arithmetic: ${sgn(ib[0])} to ${sgn(ib[1])} × tol`;
      const words = `Fog strength between ${iv.lo} and ${iv.hi}: unstable neurons ${iv.layers.slice(0, 4).map(x => x.crown.unstable).join(", ")} in conv 1, conv 2, conv 3 and FC; CROWN bounds the steering change to ${fmt(cr[0])} to ${fmt(cr[1])} times the tolerance${proved ? ", which proves it" : ""}.`;
      title.textContent = words; live.textContent = words;
    }

    let timer = null, cur = 0;
    bar.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return;
      e.stopPropagation();
      if (b.classList.contains("play")) {
        if (timer) { clearInterval(timer); timer = null; return; }
        cur = 0; show(0);
        timer = setInterval(() => { cur++; if (cur >= d.intervals.length) { clearInterval(timer); timer = null; return; } show(cur); }, 1200);
      } else { if (timer) { clearInterval(timer); timer = null; } cur = +b.dataset.i; show(cur); }
    });
    show(0);
    return { show };
  }

  const css = `.fl-cell { transition: fill .6s ease; } .fl-bar { transition: all .6s ease; }
  .flow svg text { font: 18px "Source Sans 3", sans-serif; fill: #6B625C; } .flow svg text.lab { fill: #1F1A17; font-weight: 600; } .flow svg text.cnt { fill: #1F1A17; font-weight: 600; }
  .flow .btn { font-size: 1em; } @media (prefers-reduced-motion: reduce) { .fl-cell, .fl-bar { transition: none; } }`;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  window.Flow = { mount };
})();
