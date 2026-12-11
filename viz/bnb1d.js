/* bnb1d.js: branch and bound on one disturbance strength s, drawn as SVG.

   Each piece [lo, hi] of the s axis carries CROWN's two lines, a lower and an upper bound on the
   steering change Δ(s) that hold for every s in the piece, and the interval [lb, ub] they give.
     green        proven: lb >= -δ and ub <= δ, so no s in the piece can break the tolerance
     dark red     proven unsafe: the whole bound is outside the band (lb > δ or ub < -δ)
     red, striped counterexample: a sampled s in the piece has |Δ(s)| > δ, but part may be safe
     gray, dotted undecided: the bound crosses the tolerance and no sample does
   Clicking a piece that is not yet decided splits it in two. That is the whole algorithm.

   Sources: a toy network bounded live by crown.js, or the real steering network bounded offline
   by auto_LiRPA (data/crown_1d.json, a bisection tree to a fixed depth).

   Copyright 2026 AD Assurance Lab. Licensed under the Apache License, Version 2.0. */
(function (root) {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const COLORS = { proven: "#2E7D4F", unsafe: "#7A1610", broken: "#B3261E", undecided: "#8A817C" };
  const FILL = { proven: "rgba(46,125,79,.22)", unsafe: "rgba(122,22,16,.35)", broken: "rgba(179,38,30,.16)", undecided: "rgba(138,129,124,.22)" };
  const DASH = { proven: "", unsafe: "", broken: "", undecided: "8 5" };   // shape cue as well as color
  // Same encoding as the 3D view: counterexample is striped, undecided is dotted (and dashed).
  const PATTERN = { broken: "url(#bnb1d-stripes)", undecided: "url(#bnb1d-dots)" };
  const WORD = { proven: "proven safe", unsafe: "proven unsafe", broken: "holds a counterexample", undecided: "undecided" };

  function el(name, attrs, parent) {
    const e = document.createElementNS(NS, name);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  /* ---------- sources: each gives samples, δ, and bound(lo, hi) ---------- */

  function toySource(opts) {
    const net = Crown.centerAt(Crown.randomNet([1, 24, 24, 1], opts.seed || 11, 1.5), [0]);
    const samples = [];
    for (let i = 0; i <= 400; i++) { const s = i / 400; samples.push([s, Crown.forward(net, [s])[0]]); }
    const peak = Math.max(...samples.map(p => Math.abs(p[1])));
    return {
      label: "toy network (1 input, two hidden layers of 24 ReLU), bounded live in your browser",
      units: "", delta: (opts.deltaFrac || 0.8) * peak, samples, maxDepth: 12,
      bound(lo, hi) {
        const r = Crown.crown(net, [lo], [hi]);
        return { lower: [r.lower.A[0], r.lower.d], upper: [r.upper.A[0], r.upper.d], lb: r.lb, ub: r.ub };
      }
    };
  }

  /* data/crown_1d.json from tools/export_crown_viz.py. Expected per pose: meta.delta_tol,
     samples [[s, Δ], ...] or [{s, delta}], tree nodes with lo, hi and the CROWN lines.
     Field names are read defensively so small schema changes do not break the slide. */
  function dataSource(pose, top) {
    const pick = (o, ...keys) => { for (const k of keys) if (o && o[k] !== undefined) return o[k]; };
    const meta = Object.assign({}, top && top.meta, pose.meta);
    // samples: either [[s, Δ], ...] / [{s, delta}] or {s_start, s_stop, n, delta: [...]}
    let samples;
    const S = pose.samples;
    if (S && !Array.isArray(S) && Array.isArray(S.delta)) {
      const n = S.delta.length;
      samples = S.delta.map((v, i) => [S.s_start + (S.s_stop - S.s_start) * i / (n - 1), +v]);
    } else samples = (S || []).map(p => Array.isArray(p) ? p : [pick(p, "s"), pick(p, "delta", "Delta", "d")]);
    const nodes = new Map();
    (function walk(n) {
      if (!n) return;
      if (Array.isArray(n)) { n.forEach(walk); return; }
      nodes.set(key(+pick(n, "lo"), +pick(n, "hi")), n);
      (n.children || []).forEach(walk);
    })(pose.tree || pose.root || pose.nodes);
    const P = pose.pose || {};
    return {
      label: `${((meta.model || "").split(":")[1] || "steering network").split(",")[0].trim().replace(/student$/, "network").replace("Town04", "highway").replace("Town06", "arterial")}, ${P.direction || ""} place ${P.pose_index ?? meta.pose ?? "?"}, ${meta.condition || "fog"}, bounded with CROWN`,
      units: meta.output_units || "", delta: +pick(meta, "delta_tol", "delta", "dtol"), samples,
      toDegrees: +pick(meta, "to_degrees", "deg_per_unit") || null,
      maxDepth: Math.max(...[...nodes.values()].map(n => +pick(n, "depth") || 0)),
      bound(lo, hi) {
        const n = nodes.get(key(lo, hi));
        if (!n) return null;
        const line = v => Array.isArray(v) ? v.map(Number) : [+pick(v, "a", "slope"), +pick(v, "b", "intercept")];
        const lower = pick(n, "l", "lower_line", "lower") || [pick(n, "a_l"), pick(n, "b_l")];
        const upper = pick(n, "u", "upper_line", "upper") || [pick(n, "a_u"), pick(n, "b_u")];
        return { lower: line(lower), upper: line(upper), lb: +pick(n, "lb"), ub: +pick(n, "ub") };
      }
    };
  }
  function key(lo, hi) { return lo.toFixed(6) + ":" + hi.toFixed(6); }

  /* ---------- the widget ---------- */

  function mount(host, opts) {
    opts = opts || {};
    let src = opts.source || toySource(opts);
    const W = 1060, H = opts.height || 400, M = { l: 78, r: 18, t: 14, b: 46 };
    host.classList.add("bnb1d", "interactive");
    host.innerHTML = "";

    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", class: "bnb1d-plot" }, host);
    const title = el("title", {}, svg);
    const defs = el("defs", {}, svg);
    const pst = el("pattern", { id: "bnb1d-stripes", patternUnits: "userSpaceOnUse", width: 14, height: 14, patternTransform: "rotate(45)" }, defs);
    el("rect", { width: 14, height: 14, fill: FILL.broken }, pst);
    el("rect", { width: 4, height: 14, fill: COLORS.broken, opacity: .45 }, pst);
    const pdo = el("pattern", { id: "bnb1d-dots", patternUnits: "userSpaceOnUse", width: 12, height: 12 }, defs);
    el("rect", { width: 12, height: 12, fill: FILL.undecided }, pdo);
    el("circle", { cx: 6, cy: 6, r: 2.2, fill: COLORS.undecided }, pdo);
    const bar = document.createElement("div");
    bar.className = "bnb1d-bar";
    bar.innerHTML =
      '<button type="button" class="btn play" data-act="play">Play</button>' +
      '<button type="button" class="btn" data-act="split">Split open pieces</button>' +
      '<button type="button" class="btn" data-act="paper">Paper: 16 equal pieces</button>' +
      '<button type="button" class="btn" data-act="reset">Reset to one piece</button>' +
      '<span class="bnb1d-stats" aria-hidden="true"></span>';
    host.appendChild(bar);
    const live = document.createElement("p");
    live.className = "sr-only"; live.setAttribute("aria-live", "polite");
    host.appendChild(live);
    const note = document.createElement("p");
    note.className = "bnb1d-note muted";
    host.appendChild(note);

    let leaves, calls;
    function reset() { calls = 0; leaves = [piece(0, 1, 0)]; draw("Reset to one piece covering every strength."); }
    function piece(lo, hi, depth) {
      const b = src.bound(lo, hi);
      if (!b) return null;
      calls++;
      const inside = src.samples.filter(p => p[0] >= lo - 1e-9 && p[0] <= hi + 1e-9);
      const broken = inside.some(p => Math.abs(p[1]) > src.delta);
      const proven = b.lb >= -src.delta && b.ub <= src.delta;
      const unsafe = b.lb > src.delta || b.ub < -src.delta;
      return { lo, hi, depth, b, status: proven ? "proven" : unsafe ? "unsafe" : broken ? "broken" : "undecided" };
    }
    function split(p) {
      if (p.status === "proven" || p.status === "unsafe" || p.depth >= src.maxDepth) return [p];
      const mid = (p.lo + p.hi) / 2;
      const a = piece(p.lo, mid, p.depth + 1), b = piece(mid, p.hi, p.depth + 1);
      return a && b ? [a, b] : [p];
    }
    function splitAll() {
      const before = leaves.length;
      leaves = leaves.flatMap(split);
      draw(leaves.length === before ? "Nothing left to split at this depth." : `Split into ${leaves.length} pieces.`);
      return leaves.length !== before;
    }
    // Play: split every open piece once a second until nothing changes (started by a button only).
    let timer = null;
    function play() {
      if (timer) { clearInterval(timer); timer = null; return; }
      reset();
      timer = setInterval(() => { if (!splitAll()) { clearInterval(timer); timer = null; } }, opts.playMs || 1100);
    }
    function paper() {
      calls = 0; leaves = [];
      for (let i = 0; i < 16; i++) leaves.push(piece(i / 16, (i + 1) / 16, 4));
      leaves = leaves.filter(Boolean);
      draw("Sixteen equal pieces, the split used in the paper.");
    }

    function draw(msg) {
      svg.querySelectorAll(":scope > g").forEach(g => g.remove());
      const ys = [src.delta * 2.4];
      leaves.forEach(p => ys.push(Math.abs(p.b.lb), Math.abs(p.b.ub)));
      src.samples.forEach(p => ys.push(Math.abs(p[1])));
      const yMax = Math.min(Math.max(...ys) * 1.08, opts.yClip || Infinity);
      const X = s => M.l + s * (W - M.l - M.r);
      const Y = v => M.t + (1 - (v + yMax) / (2 * yMax)) * (H - M.t - M.b);
      const clipY = v => Y(Math.max(-yMax, Math.min(yMax, v)));
      const g = el("g", {}, svg);

      // tolerance band
      el("rect", { x: X(0), y: Y(src.delta), width: X(1) - X(0), height: Y(-src.delta) - Y(src.delta), fill: "#FCEFB4" }, g);
      [src.delta, -src.delta].forEach(v => el("line", { x1: X(0), x2: X(1), y1: Y(v), y2: Y(v), stroke: "#C9A400", "stroke-width": 2 }, g));
      el("text", { x: X(0) - 8, y: Y(src.delta) + 6, "text-anchor": "end", class: "bnb1d-tick" }, g).textContent = "+tol";
      el("text", { x: X(0) - 8, y: Y(-src.delta) + 6, "text-anchor": "end", class: "bnb1d-tick" }, g).textContent = "−tol";

      // pieces: the region between CROWN's two lines, the interval box, a click target
      leaves.forEach(p => {
        const [al, bl] = p.b.lower, [au, bu] = p.b.upper;
        const pts = [[p.lo, al * p.lo + bl], [p.hi, al * p.hi + bl], [p.hi, au * p.hi + bu], [p.lo, au * p.lo + bu]]
          .map(([s, v]) => `${X(s)},${clipY(v)}`).join(" ");
        const gp = el("g", { class: "bnb1d-piece", tabindex: 0, role: "button",
          "aria-label": `Piece from s = ${p.lo.toFixed(3)} to ${p.hi.toFixed(3)}, ${WORD[p.status]}. Press Enter to split.` }, g);
        el("rect", { x: X(p.lo), y: M.t, width: X(p.hi) - X(p.lo), height: H - M.t - M.b, fill: "transparent" }, gp);
        el("polygon", { points: pts, fill: PATTERN[p.status] || FILL[p.status], stroke: COLORS[p.status], "stroke-width": 2, "stroke-dasharray": DASH[p.status] }, gp);
        el("rect", { x: X(p.lo), y: clipY(p.b.ub), width: X(p.hi) - X(p.lo), height: Math.max(1, clipY(p.b.lb) - clipY(p.b.ub)),
          fill: "none", stroke: COLORS[p.status], "stroke-width": 1, "stroke-dasharray": "3 3", opacity: .8 }, gp);
        el("line", { x1: X(p.lo), x2: X(p.lo), y1: M.t, y2: H - M.b, stroke: "#C9C2BD", "stroke-width": 1 }, gp);
        const go = () => { const i = leaves.indexOf(p); const r = split(p); leaves.splice(i, 1, ...r);
          draw(r.length > 1 ? `Split the piece at s = ${((p.lo + p.hi) / 2).toFixed(3)}.` : (p.status === "proven" || p.status === "unsafe") ? `That piece is already ${WORD[p.status]}.` : "Deepest split reached for this piece."); };
        gp.addEventListener("click", e => { e.stopPropagation(); go(); });
        gp.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); go(); } });
      });

      // the true output, sampled
      el("polyline", { points: src.samples.map(([s, v]) => `${X(s)},${clipY(v)}`).join(" "), fill: "none",
        stroke: "#1F1A17", "stroke-width": 3, "pointer-events": "none" }, g);

      // axes
      el("line", { x1: X(0), x2: X(1), y1: Y(0), y2: Y(0), stroke: "#5E5650", "stroke-width": 1, "pointer-events": "none" }, g);
      el("line", { x1: X(0), x2: X(0), y1: M.t, y2: H - M.b, stroke: "#5E5650", "stroke-width": 1.5 }, g);
      el("line", { x1: X(0), x2: X(1), y1: H - M.b, y2: H - M.b, stroke: "#5E5650", "stroke-width": 1.5 }, g);
      [0, .25, .5, .75, 1].forEach(s => el("text", { x: X(s), y: H - M.b + 24, "text-anchor": "middle", class: "bnb1d-tick" }, g).textContent = s);
      el("text", { x: X(.5), y: H - 4, "text-anchor": "middle", class: "bnb1d-lab" }, g).textContent = "disturbance strength s (0 = clear, 1 = full condition)";
      el("text", { x: 18, y: Y(0), transform: `rotate(-90 18 ${Y(0)})`, "text-anchor": "middle", class: "bnb1d-lab" }, g).textContent = "steering change Δ(s)";

      const len = st => leaves.filter(p => p.status === st).reduce((a, p) => a + p.hi - p.lo, 0);
      const pct = st => (100 * len(st)).toFixed(0) + "%";
      const stats = `${leaves.length} piece${leaves.length > 1 ? "s" : ""} · ${calls} CROWN call${calls === 1 ? "" : "s"} · safe ${pct("proven")} · unsafe ${pct("unsafe")} · counterexample ${pct("broken")} · undecided ${pct("undecided")}`;
      bar.querySelector(".bnb1d-stats").textContent = stats;
      title.textContent = `Branch and bound on the disturbance strength. ${stats}.`;
      if (msg) live.textContent = msg + " " + stats + ".";
    }

    bar.addEventListener("click", e => {
      const act = e.target.closest("button")?.dataset.act;
      if (act === "play") play(); else if (act === "split") splitAll(); else if (act === "paper") paper(); else if (act === "reset") { if (timer) { clearInterval(timer); timer = null; } reset(); }
      e.stopPropagation();
    });
    note.textContent = "Source: " + src.label + ".";

    // optional real data: one source per pose plus the toy, chosen from a labeled select
    const toy = src;
    if (opts.data || opts.dataUrl) {
      (opts.data ? Promise.resolve(opts.data) : fetch(opts.dataUrl).then(r => r.ok ? r.json() : Promise.reject(r.status))).then(d => {
        const poses = d.poses || (Array.isArray(d) ? d : [d]);
        const sources = poses.map(p => dataSource(p, d)).filter(s => s.samples.length && isFinite(s.delta) && s.bound(0, 1));
        if (!sources.length) throw new Error("unexpected shape");
        const names = poses.map(p => ({ provable_after_splitting: "real network, a place that proves after splitting",
          violated: "real network, a place where fog truly breaks it" }[p.role] || "real network, place " + (p.pose?.pose_index ?? "")));
        const pickBox = document.createElement("label");
        pickBox.className = "w-slider";
        pickBox.innerHTML = `<span>network</span><select>${sources.map((s, i) => `<option value="${i}">${names[i]}</option>`).join("")}<option value="toy">toy network, bounded live</option></select>`;
        if (opts.picker !== false) bar.insertBefore(pickBox, bar.querySelector(".bnb1d-stats"));
        const sel = pickBox.querySelector("select");
        sel.value = String(Math.min(opts.poseIndex || 0, sources.length - 1));
        const use = () => { src = sel.value === "toy" ? toy : sources[+sel.value]; note.textContent = "Source: " + src.label + "."; reset(); };
        sel.addEventListener("input", use);
        sel.addEventListener("click", e => e.stopPropagation());
        use();
        if (opts.onReady) opts.onReady();
      }).catch(() => { note.textContent = "Source: " + src.label + ". (Real network data not loaded; showing the toy.)"; if (opts.onReady) opts.onReady(); });
    }
    reset();
    return { reset, splitAll, paper, play };
  }

  root.Bnb1d = { mount, toySource, dataSource };
})(window);
