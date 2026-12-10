/* bnb3d.js: CROWN branch and bound over two disturbance strengths, drawn in 3D with three.js.
   The output of a network Δ(s_f, s_n) is a surface over the unit square. Each leaf box of a
   quadtree carries CROWN's upper and lower planes (linear bounds valid over that box only).
   A box is proven when both planes stay inside the band ±δ_tol; splitting a box tightens them.

   Usage:  <script src="kit/vendor/three/three.classic.js"></script>
           <script src="kit/vendor/three/OrbitControls.classic.js"></script>
           <script src="viz/crown.js"></script> <script src="viz/bnb3d.js"></script>
           Bnb3d.mountBnb3d(document.getElementById("here"), { data: optionalCrown2dJson });
   A plain script, not a module, so the deck also works when opened by double-click (file://).
   A learning guide for this file is in viz/THREEJS-NOTES.md.

   Copyright 2026 AD Assurance Lab. Licensed under the Apache License, Version 2.0. */
(function () {
const THREE = window.THREE;
const OrbitControls = THREE.OrbitControls;

// ---------------------------------------------------------------- colors and sizes
const COLORS = {
  proven: "#1B7F3B",       // green: both planes inside the band, proven for every point in the box
  violated: "#7A1A12",     // dark red, solid: both planes outside the band, the whole box fails
  counter: "#C0392B",      // red, striped: a sampled point in the box breaks the band
  undecided: "#8A8580",    // gray, dotted: not decided yet, split it
  surface: "#D9B44A",      // gold-ish network output
  surfaceOut: "#532E1F",   // brown where the output leaves the band
  band: "#3B6EA8",
  ink: "#1F1A17",
};
const LABEL = { proven: "proven safe", violated: "proven unsafe", counter: "counterexample found", undecided: "undecided" };
const TOY = { seed: 22, delta: 0.57, sizes: [2, 16, 16, 1] };
const MAX_DEPTH = 5;
const GRID_N = 41;

// ---------------------------------------------------------------- sources of bounds
/** Toy network computed live with crown.js. */
function toySource() {
  const C = window.Crown;
  const net = C.centerAt(C.randomNet(TOY.sizes, TOY.seed), [0, 0]);
  const grid = [];
  for (let i = 0; i < GRID_N; i++) {
    const row = [];
    for (let j = 0; j < GRID_N; j++) row.push(C.forward(net, [i / (GRID_N - 1), j / (GRID_N - 1)])[0]);
    grid.push(row);                                     // grid[i][j] = Δ(s_f = i/40, s_n = j/40)
  }
  return {
    label: `Toy network, random weights (seed ${TOY.seed}), computed live in your browser`,
    delta: TOY.delta, grid,
    f: (sf, sn) => C.forward(net, [sf, sn])[0],
    bound(box) {
      const r = C.crown(net, [box[0], box[1]], [box[2], box[3]]);
      return { lA: r.lower.A, ld: r.lower.d, uA: r.upper.A, ud: r.upper.d, lb: r.lb, ub: r.ub };
    },
  };
}

/** Real data exported by tools/export_crown_viz.py (data/crown_2d.json). The adapter accepts a few
    key spellings and returns null when the shape is not recognized, so the caller can fall back. */
function dataSource(d) {
  try {
    if (!d || typeof d !== "object") return null;
    const meta = d.meta || {};
    const delta = +(meta.delta_tol ?? meta.deltaTol ?? d.delta_tol);
    let grid = d.grid?.values ?? d.grid?.delta ?? d.grid ?? d.samples;
    if (Array.isArray(grid) && !Array.isArray(grid[0]) && grid.length === GRID_N * GRID_N) {
      grid = Array.from({ length: GRID_N }, (_, i) => grid.slice(i * GRID_N, (i + 1) * GRID_N));
    }
    if (!(delta > 0) || !Array.isArray(grid) || grid.length !== GRID_N || grid[0].length !== GRID_N) return null;
    const nodes = d.nodes ?? d.tree ?? d.quadtree;
    const list = [];
    (function walk(n) {
      if (!n) return;
      if (Array.isArray(n)) { n.forEach(walk); return; }
      list.push(n);
      if (n.children) walk(n.children);
    })(nodes);
    const key = b => b.map(v => (+v).toFixed(6)).join(",");
    const byBox = new Map();
    for (const n of list) {
      const box = n.box ?? (n.sf && n.sn ? [n.sf[0], n.sn[0], n.sf[1], n.sn[1]] : n.lo && n.hi ? [n.lo[0], n.lo[1], n.hi[0], n.hi[1]] : null);
      const lo = n.lower ?? n.lower_plane ?? n.l, up = n.upper ?? n.upper_plane ?? n.u;
      if (!box || !lo || !up) continue;
      const plane = p => Array.isArray(p) ? { A: [p[0], p[1]], d: p[2] } : { A: [p.a_f ?? p.af ?? p.a_sf, p.a_n ?? p.an ?? p.a_sn], d: p.c ?? p.d ?? p.b };
      const L = plane(lo), U = plane(up);
      byBox.set(key(box), { lA: L.A, ld: L.d, uA: U.A, ud: U.d, lb: n.lb ?? n.bounds?.[0], ub: n.ub ?? n.bounds?.[1] });
    }
    if (!byBox.has(key([0, 0, 1, 1]))) return null;
    return {
      label: `${meta.road ?? ""} ${meta.model ?? "steering network"}, pose ${d.pose?.pose_index ?? meta.pose ?? meta.pose_index ?? "?"} (${d.pose?.direction ?? ""}), fog and night: CROWN bounds from auto_LiRPA`.trim(),
      delta, grid, f: null,
      bound: box => byBox.get(key(box)) ?? null,      // null: the export stopped above this depth
    };
  } catch (e) {
    console.warn("crown_2d.json not usable, falling back to the toy network:", e);
    return null;
  }
}

// ---------------------------------------------------------------- branch and bound state
function classify(src, box, b) {
  if (b.lb >= -src.delta && b.ub <= src.delta) return "proven";
  if (b.lb > src.delta || b.ub < -src.delta) return "violated";
  // falsification: look at the sampled grid points inside the box (and its center for the toy)
  const n = GRID_N - 1;
  for (let i = Math.ceil(box[0] * n - 1e-9); i <= Math.floor(box[2] * n + 1e-9); i++)
    for (let j = Math.ceil(box[1] * n - 1e-9); j <= Math.floor(box[3] * n + 1e-9); j++)
      if (Math.abs(src.grid[i][j]) > src.delta) return "counter";
  if (src.f && Math.abs(src.f((box[0] + box[2]) / 2, (box[1] + box[3]) / 2)) > src.delta) return "counter";
  return "undecided";
}

// ---------------------------------------------------------------- small three.js helpers
function patternTexture(kind) {
  // Status is never carried by color alone: green is solid, unsafe is solid dark, counterexample is
  // striped, undecided is dotted. These textures go on the floor map of the quadtree.
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d");
  g.fillStyle = COLORS[kind]; g.fillRect(0, 0, 64, 64);
  if (kind === "counter") {
    g.strokeStyle = "rgba(255,255,255,0.75)"; g.lineWidth = 7;
    for (let k = -64; k < 128; k += 18) { g.beginPath(); g.moveTo(k, 64); g.lineTo(k + 64, 0); g.stroke(); }
  } else if (kind === "undecided") {
    g.fillStyle = "rgba(255,255,255,0.8)";
    for (let x = 8; x < 64; x += 16) for (let y = 8; y < 64; y += 16) { g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function textSprite(text, px, color) {
  const c = document.createElement("canvas"), g = c.getContext("2d");
  const font = `600 ${px}px "Source Sans 3", Arial, sans-serif`;
  g.font = font; const w = Math.ceil(g.measureText(text).width) + 16;
  c.width = w; c.height = px + 16;
  g.font = font; g.fillStyle = color || COLORS.ink; g.textBaseline = "middle"; g.fillText(text, 8, c.height / 2);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  s.scale.set(w / 220, c.height / 220, 1);
  return s;
}

/** A flat 4-vertex quad from four corner points: this is all a bounding plane over a box is. */
function quad(p00, p10, p11, p01, material) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([...p00, ...p10, ...p11, ...p01], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals();
  return new THREE.Mesh(g, material);
}

// ---------------------------------------------------------------- the widget
function mountBnb3d(container, opts = {}) {
  let src = opts.data ? dataSource(opts.data) : null;
  const fellBack = !!opts.data && !src;
  if (!src) src = toySource();

  // ----- DOM: toolbar, counters, legend, canvas holder, live region
  container.classList.add("bnb3d");
  container.innerHTML = `
    <div class="bnb3d-view interactive" role="img"></div>
    <div class="bnb3d-bar">
      <button type="button" class="btn play" data-act="play">Play</button>
      <button type="button" class="btn" data-act="split">Split open boxes</button>
      <button type="button" class="btn" data-act="reset">Reset</button>
      <button type="button" class="btn" data-act="spin" aria-pressed="false">Auto-rotate</button>
      <span class="bnb3d-count" aria-hidden="true"></span>
    </div>
    <p class="bnb3d-legend">
      <span><i style="background:${COLORS.proven}"></i>proven safe</span>
      <span><i style="background:${COLORS.violated}"></i>proven unsafe</span>
      <span><i class="stripes" style="background:${COLORS.counter}"></i>counterexample (striped)</span>
      <span><i class="dots" style="background:${COLORS.undecided}"></i>undecided (dotted)</span>
      <span><i style="background:${COLORS.band};opacity:.35"></i>tolerance band ±δ</span>
    </p>
    <p class="bnb3d-note"></p>
    <p class="sr-only" aria-live="polite"></p>`;
  const $ = s => container.querySelector(s);
  const view = $(".bnb3d-view"), live = $("[aria-live]"), count = $(".bnb3d-count");
  $(".bnb3d-note").textContent = (fellBack ? "The exported data could not be read, so this shows the toy network. " : "") + (opts.note ?? (src.label + `. δ = ${(+src.delta).toPrecision(3)}. Drag to turn the view.`));
  $(".bnb3d-note").title = src.label;
  view.setAttribute("aria-label", "Three-dimensional plot of the network output over fog and night strength, with CROWN bounding planes for each box of the split.");

  // ----- scene, camera, renderer
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#FFFFFF");
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
  camera.position.set(...(opts.camera || [3.9, 2.7, 4.5]));
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.localClippingEnabled = true;          // loose bounds are clipped to the view box, see CLIP
  const CLIP = [new THREE.Plane(new THREE.Vector3(0, -1, 0), 1.35), new THREE.Plane(new THREE.Vector3(0, 1, 0), 1.08)];
  view.appendChild(renderer.domElement);
  const controls = new OrbitControls(camera, renderer.domElement);
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  controls.enableDamping = !reduce;
  controls.autoRotateSpeed = 1.2;
  controls.target.set(...(opts.target || [0.1, -0.35, 0.1]));

  scene.add(new THREE.HemisphereLight("#FFFFFF", "#B9AFA6", 1.6));
  const sun = new THREE.DirectionalLight("#FFFFFF", 1.4); sun.position.set(2, 4, 3); scene.add(sun);

  // ----- world coordinates: s_f in [0,1] -> x in [-1,1], s_n -> z in [-1,1], Δ -> y
  let vmax = src.delta * 1.25;
  src.grid.forEach(r => r.forEach(v => { vmax = Math.max(vmax, Math.abs(v)); }));
  const H = 0.85 / vmax;                                // height scale
  const X = sf => sf * 2 - 1, Z = sn => 1 - sn * 2, Y = v => v * H;
  const FLOOR = -0.85 - 0.25;

  // ----- static layer: surface, band planes, axes, labels
  const statics = new THREE.Group(); scene.add(statics);
  {
    const n = GRID_N, pos = [], col = [], idx = [];
    const cIn = new THREE.Color(COLORS.surface), cOut = new THREE.Color(COLORS.surfaceOut);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = src.grid[i][j];
      pos.push(X(i / (n - 1)), Y(v), Z(j / (n - 1)));
      const c = Math.abs(v) > src.delta ? cOut : cIn; col.push(c.r, c.g, c.b);
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < n - 1; j++) {
      const a = i * n + j, b = (i + 1) * n + j, c = (i + 1) * n + j + 1, d = i * n + j + 1;
      idx.push(a, b, c, a, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const surf = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.75 }));
    statics.add(surf);
    statics.add(new THREE.LineSegments(new THREE.WireframeGeometry(g), new THREE.LineBasicMaterial({ color: "#6B5A3A", transparent: true, opacity: 0.12 })));

    for (const s of [1, -1]) {                         // the band ±δ
      const band = quad([-1, Y(s * src.delta), 1], [1, Y(s * src.delta), 1], [1, Y(s * src.delta), -1], [-1, Y(s * src.delta), -1],
        new THREE.MeshBasicMaterial({ color: COLORS.band, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }));
      statics.add(band);
      const edge = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(
        [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, z]) => new THREE.Vector3(x, Y(s * src.delta), z))),
        new THREE.LineBasicMaterial({ color: COLORS.band, transparent: true, opacity: 0.6 }));
      statics.add(edge);
    }
    const ax = new THREE.LineBasicMaterial({ color: COLORS.ink });
    const line = pts => statics.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map(p => new THREE.Vector3(...p))), ax));
    line([[-1, FLOOR, 1], [1.15, FLOOR, 1]]);             // s_f axis
    line([[-1, FLOOR, 1], [-1, FLOOR, -1.15]]);           // s_n axis
    line([[-1, FLOOR, 1], [-1, 1.0, 1]]);                 // Δ axis
    const put = (sp, x, y, z) => { sp.position.set(x, y, z); statics.add(sp); };
    put(textSprite("fog strength", 30), 0.15, FLOOR - 0.12, 1.45);
    put(textSprite("night strength", 30), -1.6, FLOOR - 0.3, 0.1);
    put(textSprite("steering change Δ", 30), -1.25, 1.12, 1);
    put(textSprite("0", 26), -1, FLOOR - 0.1, 1.12); put(textSprite("1", 26), 1, FLOOR - 0.1, 1.12);
    put(textSprite("1", 26), -1.12, FLOOR - 0.1, -1);
    put(textSprite("+δ", 28, COLORS.band), 1.12, Y(src.delta), -1); put(textSprite("−δ", 28, COLORS.band), 1.12, Y(-src.delta), -1);
  }

  // ----- dynamic layer: the quadtree boxes, rebuilt after every split
  const tex = { proven: patternTexture("proven"), violated: patternTexture("violated"), counter: patternTexture("counter"), undecided: patternTexture("undecided") };
  const dyn = new THREE.Group(); scene.add(dyn);
  let leaves = [], calls = 0, depth = 0;

  function boundBox(box) {
    const b = src.bound(box);
    if (!b) return null;
    calls++;
    return { box, b, status: classify(src, box, b) };
  }

  function clearDyn() {
    // three.js does not free GPU memory on its own: dispose geometries and materials we made.
    dyn.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    dyn.clear();
  }

  function draw() {
    clearDyn();
    const mats = {};
    const planeMat = s => mats[s] ??= new THREE.MeshStandardMaterial({ color: COLORS[s], transparent: true,
      opacity: s === "proven" ? 0.35 : 0.3, side: THREE.DoubleSide, depthWrite: false, roughness: 0.9, clippingPlanes: CLIP });
    for (const L of leaves) {
      const [x0, y0, x1, y1] = L.box, { lA, ld, uA, ud } = L.b;
      const at = (A, d, sf, sn) => [X(sf), Y(A[0] * sf + A[1] * sn + d), Z(sn)];
      for (const [A, d] of [[uA, ud], [lA, ld]]) {
        // a CROWN bound over a box is a plane: evaluate it at the four corners and draw the quad
        dyn.add(quad(at(A, d, x0, y0), at(A, d, x1, y0), at(A, d, x1, y1), at(A, d, x0, y1), planeMat(L.status)));
      }
      const floorMat = new THREE.MeshBasicMaterial({ map: tex[L.status], side: THREE.DoubleSide });
      const tile = quad([X(x0), FLOOR, Z(y0)], [X(x1), FLOOR, Z(y0)], [X(x1), FLOOR, Z(y1)], [X(x0), FLOOR, Z(y1)], floorMat);
      const r = 6 * (x1 - x0);                            // repeat the pattern so it is the same size on every tile
      tile.geometry.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, r, 0, r, r, 0, r], 2));
      dyn.add(tile);
      dyn.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(
        [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([a, b]) => new THREE.Vector3(X(a), FLOOR + 0.002, Z(b)))),
        new THREE.LineBasicMaterial({ color: "#FFFFFF" })));
    }
    const area = s => leaves.filter(L => L.status === s).reduce((t, L) => t + (L.box[2] - L.box[0]) * (L.box[3] - L.box[1]), 0);
    const pct = v => Math.round(100 * v) + "%";
    count.textContent = `${leaves.length} box${leaves.length === 1 ? "" : "es"} · ${calls} CROWN call${calls === 1 ? "" : "s"} · proven safe ${pct(area("proven"))} · holds a counterexample ${pct(area("counter"))} · proven unsafe ${pct(area("violated"))}`;
    const open = leaves.some(L => L.status === "undecided" || L.status === "counter");
    $('[data-act="split"]').disabled = !open || depth >= MAX_DEPTH;
    return { area, pct };
  }

  function reset() {
    leaves = []; calls = 0; depth = 0;
    const r = boundBox([0, 0, 1, 1]);
    if (r) leaves.push(r);
    const { area, pct } = draw();
    live.textContent = `Reset. One box, the whole square: ${LABEL[r.status]}. Proven safe ${pct(area("proven"))}.`;
  }

  function split() {
    const next = []; let stopped = false;
    for (const L of leaves) {
      if (L.status !== "undecided" && L.status !== "counter") { next.push(L); continue; }
      const [x0, y0, x1, y1] = L.box, xm = (x0 + x1) / 2, ym = (y0 + y1) / 2;
      const kids = [[x0, y0, xm, ym], [xm, y0, x1, ym], [x0, ym, xm, y1], [xm, ym, x1, y1]].map(boundBox);
      if (kids.some(k => !k)) { next.push(L); stopped = true; continue; }   // data export did not go deeper
      next.push(...kids);
    }
    leaves = next; depth++;
    const { area, pct } = draw();
    live.textContent = `Split to ${leaves.length} boxes. Proven safe ${pct(area("proven"))}, holding a counterexample ${pct(area("counter"))}, proven unsafe ${pct(area("violated"))}.` + (stopped ? " The exported data ends here." : "");
  }

  // Play: one split every 1.2 s from a single box, stopping at four levels (under 5 s of motion)
  let timer = null;
  const stop = () => { if (timer) { clearInterval(timer); timer = null; } };
  function play() {
    if (timer) { stop(); return; }
    reset();
    timer = setInterval(() => {
      const open = leaves.some(L => L.status === "undecided" || L.status === "counter");
      if (!open || depth >= Math.min(4, MAX_DEPTH)) { stop(); return; }
      split();
    }, opts.playMs || 1200);
  }

  container.addEventListener("click", e => {
    const act = e.target.closest("button")?.dataset.act;
    if (act) e.stopPropagation();
    if (act === "play") play();
    else if (act === "split") { stop(); split(); }
    else if (act === "reset") { stop(); reset(); }
    else if (act === "spin") {
      controls.autoRotate = !controls.autoRotate;     // only ever started by the viewer
      e.target.setAttribute("aria-pressed", String(controls.autoRotate));
      live.textContent = controls.autoRotate ? "Auto-rotate on." : "Auto-rotate off.";
    }
  });

  // ----- size and render loop
  function resize() {
    const w = view.clientWidth || 640, h = view.clientHeight || 400;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize); ro.observe(view); resize();
  // the render loop runs only while the view is active, so it never costs frames on other slides
  let raf = 0;
  const loop = () => { raf = requestAnimationFrame(loop); controls.update(); renderer.render(scene, camera); };
  function setActive(on) {
    if (on && !raf) loop();
    else if (!on && raf) { cancelAnimationFrame(raf); raf = 0; stop(); controls.autoRotate = false; $('[data-act="spin"]').setAttribute("aria-pressed", "false"); }
  }
  setActive(true);

  reset();
  return {
    split, reset, play, setActive,
    dispose() { setActive(false); ro.disconnect(); clearDyn(); controls.dispose(); renderer.dispose(); },
  };
}

// minimal styles so the widget works inside the deck and standalone
const css = `
.bnb3d { display: flex; flex-direction: column; gap: .3em; height: 100%; }
.bnb3d-bar { display: flex; gap: .5em; align-items: center; flex-wrap: wrap; font-size: .62em; }
.bnb3d-bar .btn[aria-pressed="true"] { background: #F1C500; color: #532E1F; }
.bnb3d-bar .btn:disabled { opacity: .45; cursor: default; }
.bnb3d-count { color: #5E5650; }
.bnb3d-view { flex: 1; min-height: 260px; position: relative; overflow: hidden; }
.bnb3d-view canvas { width: 100%; height: 100%; display: block; }
.bnb3d-legend { display: flex; flex-wrap: wrap; gap: .3em 1em; font-size: .6em; margin: 0; color: #1F1A17; }
.bnb3d-legend i { display: inline-block; width: 1.1em; height: .8em; margin-right: .35em; vertical-align: -.05em; border-radius: 2px; }
.bnb3d-legend i.stripes { background-image: repeating-linear-gradient(135deg, transparent 0 3px, rgba(255,255,255,.8) 3px 5px) !important; }
.bnb3d-legend i.dots { background-image: radial-gradient(rgba(255,255,255,.9) 1.3px, transparent 1.6px) !important; background-size: 5px 5px; }
.bnb3d-note { font-size: .55em; color: #5E5650; margin: 0; }`;
if (!document.getElementById("bnb3d-css")) {
  const s = document.createElement("style"); s.id = "bnb3d-css"; s.textContent = css; document.head.appendChild(s);
}
window.Bnb3d = { mountBnb3d };
})();
