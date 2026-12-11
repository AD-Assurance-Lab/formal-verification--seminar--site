/* reach3d.js: the reachable tube of the controls slide, in 3D with three.js.
   Time runs left to right; each cross-section is the set of states at that time. A small square of
   initial states is pushed through a linear system that turns and stretches it, so every cross-section
   is the exact image of the square (a parallelogram) and the tube is the exact reachable set.
   Sampled trajectories are threads inside the tube; the tube is what reachability computes.
   Illustrative dynamics, no data: the figure teaches the idea, as the 2D sketch it replaces on screen.

   Usage:  <script src="kit/vendor/three/three.classic.js"></script>
           <script src="kit/vendor/three/OrbitControls.classic.js"></script>
           <script src="viz/reach3d.js"></script>
           const r = Reach3d.mount(host, { setFragment: elShowingTheSquare, fragment: elGrowingTheTube });
   mount returns null when three.js or WebGL is missing; the caller keeps the 2D figure then.
   Motion: the threads draw in once per visit (2.5 s, instant under reduced motion); the view only turns
   from its button or by dragging. A plain script, not a module, so the deck opens by double-click.

   Copyright 2026 AD Assurance Lab. Licensed under the Apache License, Version 2.0. */
(function (root) {
  "use strict";
  const COL = { gold: "#F1C500", goldDark: "#C9A400", goldLight: "#FCEFB4", brown: "#532E1F", ink: "#1F1A17", muted: "#6B625C" };
  const still = () => /print-pdf/.test(location.search) || matchMedia("(prefers-reduced-motion: reduce)").matches;

  // state z(t) = c(t) + R(w t) diag(e^{a t}, e^{b t}) z0, for z0 in the square [-h, h]^2 and t in [0, 1]
  const DYN = { w: 1.5, a: 1.75, b: 0.95, h: 0.11 };
  function stateAt(t, z0) {
    const s1 = z0[0] * Math.exp(DYN.a * t), s2 = z0[1] * Math.exp(DYN.b * t), c = Math.cos(DYN.w * t), s = Math.sin(DYN.w * t);
    return [0.38 * Math.sin(2.2 * t) - 0.05 + c * s1 - s * s2, 0.28 * (1 - Math.cos(1.8 * t)) - 0.1 + s * s1 + c * s2];
  }
  const X = t => -1.45 + 2.9 * t;                          // time to world x
  const SAMPLES = [[-0.085, 0.07], [0.065, 0.095], [0.005, -0.015], [-0.05, -0.095], [0.1, -0.06]];

  function mount(host, opts) {
    opts = opts || {};
    const THREE = root.THREE;
    if (!THREE || !THREE.OrbitControls) return null;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    } catch (e) { return null; }
    if (!renderer.getContext()) return null;

    host.classList.add("reach3d");
    host.innerHTML = `<div class="reach3d-view" role="img" aria-label="Three-dimensional reachable tube. Time runs left to right; the other two axes are the two states, the car's lane offset x1 and heading x2. On the first click a small gold square of initial states appears at the left; on the next, the whole square is pushed forward in time and sweeps out a translucent tube: the set of all states reachable from the square."></div>
      <div class="w-controls reach3d-bar"><button type="button" class="btn" aria-pressed="false">Turn the view</button><span class="muted">or drag it</span></div>
      <p class="sr-only" aria-live="polite"></p>`;
    const view = host.querySelector(".reach3d-view"), btn = host.querySelector("button"), live = host.querySelector("[aria-live]");
    view.appendChild(renderer.domElement);
    renderer.setPixelRatio(Math.min(2.5, (root.devicePixelRatio || 1) * 1.5));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 2, 0.05, 50);
    const HOME = new THREE.Vector3(-0.75, 1.15, 4.35);
    camera.position.copy(HOME);
    const controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.target.set(0.12, -0.06, 0);
    controls.enableZoom = false; controls.enablePan = false; controls.enableDamping = false;
    controls.minPolarAngle = 0.25; controls.maxPolarAngle = 1.75;
    controls.update();

    scene.add(new THREE.HemisphereLight("#FFFFFF", "#CBBFB4", 1.7));
    const sun = new THREE.DirectionalLight("#FFFFFF", 1.6); sun.position.set(-1.5, 3, 2.5); scene.add(sun);
    const rim = new THREE.DirectionalLight("#FFF3D0", 0.7); rim.position.set(2, -1, -2); scene.add(rim);

    const FLOOR = -0.72;
    // floor grid for depth
    const grid = new THREE.GridHelper(3.6, 18, "#D9D2CC", "#ECE7E2");
    grid.position.set(0.05, FLOOR, 0); scene.add(grid);

    // ----- the tube: rings of the square's image, joined into one mesh
    const NT = 140, PER = 14, ring = [];                 // PER points per edge of the square
    const h = DYN.h;
    const corners = [[-h, -h], [h, -h], [h, h], [-h, h]];
    for (let e = 0; e < 4; e++) for (let i = 0; i < PER; i++) {
      const [x0, y0] = corners[e], [x1, y1] = corners[(e + 1) % 4], k = i / PER;
      ring.push([x0 + (x1 - x0) * k, y0 + (y1 - y0) * k]);
    }
    const M = ring.length, pos = [], idx = [];
    for (let j = 0; j <= NT; j++) {
      const t = j / NT;
      ring.forEach(z0 => { const z = stateAt(t, z0); pos.push(X(t), z[0], z[1]); });
    }
    for (let j = 0; j < NT; j++) for (let i = 0; i < M; i++) {
      const a = j * M + i, b = j * M + (i + 1) % M, c = (j + 1) * M + (i + 1) % M, d = (j + 1) * M + i;
      idx.push(a, b, c, a, c, d);
    }
    const tubeGeo = new THREE.BufferGeometry();
    tubeGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    tubeGeo.setIndex(idx); tubeGeo.computeVertexNormals();
    const tubeMat = new THREE.MeshStandardMaterial({ color: COL.gold, emissive: "#6B5200", emissiveIntensity: 0.12, roughness: 0.55,
      transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
    const tube = new THREE.Mesh(tubeGeo, tubeMat);
    tube.renderOrder = 2;
    scene.add(tube);
    // its shadow on the floor
    const shadowMat = new THREE.MeshBasicMaterial({ color: COL.ink, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    const shadow = new THREE.Mesh(tubeGeo, shadowMat);
    shadow.scale.set(1, 0.0001, 1); shadow.position.y = FLOOR + 0.002; scene.add(shadow);
    // the paths of the square's four corners: the tube's edges
    const edgeMat = new THREE.LineBasicMaterial({ color: COL.goldDark, transparent: true, opacity: 0 });
    const edgeGeos = [];
    corners.forEach(z0 => {
      const pts = [];
      for (let j = 0; j <= NT; j++) { const tt = j / NT, z = stateAt(tt, z0); pts.push(new THREE.Vector3(X(tt), z[0], z[1])); }
      const eg = new THREE.BufferGeometry().setFromPoints(pts); edgeGeos.push(eg);
      scene.add(new THREE.Line(eg, edgeMat));
    });
    // cross-sections at a few times: the set at that moment
    const sliceMat = new THREE.LineBasicMaterial({ color: COL.goldDark, transparent: true, opacity: 0 });
    const slices = [0.25, 0.5, 0.75, 1].map(t => {
      const pts = corners.map(z0 => { const z = stateAt(t, z0); return new THREE.Vector3(X(t), z[0], z[1]); });
      const l = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), sliceMat);
      scene.add(l); return l;
    });

    // ----- the initial set: a gold tile at t = 0
    const tile = new THREE.Mesh(new THREE.BoxGeometry(0.02, 2 * h, 2 * h),
      new THREE.MeshStandardMaterial({ color: COL.gold, roughness: 0.5 }));
    const z00 = stateAt(0, [0, 0]);
    tile.position.set(X(0) - 0.012, z00[0], z00[1]); scene.add(tile);
    const tileEdge = new THREE.LineSegments(new THREE.EdgesGeometry(tile.geometry), new THREE.LineBasicMaterial({ color: COL.brown }));
    tileEdge.position.copy(tile.position); scene.add(tileEdge);

    // ----- sampled trajectories: threads that draw in
    const RAD = 8, SEG = 220;
    const threadMat = new THREE.MeshStandardMaterial({ color: COL.brown, roughness: 0.45 });
    const showThreads = !!opts.threads;
    const threads = SAMPLES.map(z0 => {
      const pts = [];
      for (let i = 0; i <= 60; i++) { const t = i / 60, z = stateAt(t, z0); pts.push(new THREE.Vector3(X(t), z[0], z[1])); }
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), SEG, 0.014, RAD, false);
      const m = new THREE.Mesh(g, threadMat); m.renderOrder = 1; m.visible = showThreads; scene.add(m);
      const start = new THREE.Mesh(new THREE.SphereGeometry(0.024, 16, 12), threadMat);
      start.position.copy(pts[0]); start.visible = showThreads; scene.add(start);
      return m;
    });
    const drawThreads = k => threads.forEach((m, i) => {
      const ki = Math.max(0, Math.min(1, k * 1.35 - i * 0.08));
      m.geometry.setDrawRange(0, Math.round(ki * SEG) * RAD * 6);
    });

    // ----- time axis with an arrowhead
    const axMat = new THREE.LineBasicMaterial({ color: COL.muted });
    const y0 = FLOOR, zA = 0.62;
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(X(0), y0, zA), new THREE.Vector3(X(1) + 0.15, y0, zA)]), axMat));
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.11, 16), new THREE.MeshBasicMaterial({ color: COL.muted }));
    cone.rotation.z = -Math.PI / 2; cone.position.set(X(1) + 0.2, y0, zA); scene.add(cone);
    // ----- the two state axes, so the threads read as states changing over time
    const xO = X(0) - 0.12, yTop = 0.85, zEnd = -0.85;
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(xO, y0, zA), new THREE.Vector3(xO, yTop, zA)]), axMat));
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(xO, y0, zA), new THREE.Vector3(xO, y0, zEnd)]), axMat));
    const coneY = cone.clone(); coneY.rotation.set(0, 0, 0); coneY.position.set(xO, yTop + 0.05, zA); scene.add(coneY);
    const coneZ = cone.clone(); coneZ.rotation.set(-Math.PI / 2, 0, 0); coneZ.position.set(xO, y0, zEnd - 0.05); scene.add(coneZ);

    // ----- HTML labels pinned to 3D points
    const labels = [];
    function label(text, at, cls) {
      const s = document.createElement("span");
      s.className = "reach3d-lab " + (cls || ""); s.textContent = text; s.setAttribute("aria-hidden", "true");
      view.appendChild(s); labels.push({ s, at }); return s;
    }
    const setLab = label("initial set", new THREE.Vector3(X(0) - 0.1, z00[0], z00[1]), "start");
    const tubeLab = label("reachable tube", (() => { const z = stateAt(0.8, [h, h]); return new THREE.Vector3(X(0.78), z[0] + 0.44, z[1]); })(), "gold");
    label("t: time", new THREE.Vector3(X(1) + 0.3, y0, zA), "end");
    label("x₁: lane offset", new THREE.Vector3(xO + 0.06, yTop + 0.05, zA), "end");
    label("x₂: heading", new THREE.Vector3(xO + 0.05, y0 - 0.1, zEnd - 0.2), "end");
    if (showThreads) label("simulated runs", (() => { const z = stateAt(0.3, SAMPLES[3]); return new THREE.Vector3(X(0.3), z[0] - 0.26, z[1]); })(), "brown");

    let W = 0, H = 0;
    function size() {
      const w = view.clientWidth, hh = view.clientHeight;
      if (!w || !hh || (w === W && hh === H)) return;
      W = w; H = hh; renderer.setSize(w, hh, false); camera.aspect = w / hh; camera.updateProjectionMatrix();
    }
    const v = new THREE.Vector3();
    function render() {
      size();
      if (!W) return;
      renderer.render(scene, camera);
      labels.forEach(({ s, at }) => {
        v.copy(at).project(camera);
        s.style.left = ((v.x + 1) / 2 * W).toFixed(1) + "px";
        s.style.top = ((1 - v.y) / 2 * H).toFixed(1) + "px";
      });
    }
    controls.addEventListener("change", render);

    // ----- the tube's appearance follows the slide's fragment
    let tubeK = 0, tubeRaf = 0;
    // k in [0, 1]: how far in time the square has been pushed; the tube is drawn up to t = k
    const sliceT = [0.25, 0.5, 0.75, 1];
    function setTube(k) {
      tubeK = k;
      const on = k > 0 ? 1 : 0, j = Math.round(k * NT);
      tubeGeo.setDrawRange(0, j * M * 6);
      edgeGeos.forEach(g => g.setDrawRange(0, j + 1));
      slices.forEach((l, i) => (l.visible = k >= sliceT[i] - 1e-6));
      tubeMat.opacity = 0.3 * on; shadowMat.opacity = 0.05 * on; sliceMat.opacity = 0.95 * on; edgeMat.opacity = 0.85 * on;
      tubeLab.style.opacity = Math.max(0, (k - 0.7) / 0.3);
      render();
    }
    // the initial square and its label follow their own fragment
    const setFrag = opts.setFragment;
    function setSet() {
      const on = !setFrag || setFrag.classList.contains("visible");
      tile.visible = tileEdge.visible = on; setLab.style.opacity = on ? 1 : 0;
      render();
    }
    if (setFrag) new MutationObserver(setSet).observe(setFrag, { attributes: true, attributeFilter: ["class"] });
    function showTube(on) {
      cancelAnimationFrame(tubeRaf);
      const from = tubeK, to = on ? 1 : 0;
      if (still()) { setTube(to); return; }
      if (!on) { setTube(0); return; }                  // stepping back: gone at once
      const t0 = performance.now();                     // pushing forward: the square sweeps out the tube in 2.5 s
      const step = t => { const k = Math.min(1, (t - t0) / 2500); setTube(from + (to - from) * (1 - Math.pow(1 - k, 2))); if (k < 1) tubeRaf = requestAnimationFrame(step); };
      tubeRaf = requestAnimationFrame(step);
    }
    const frag = opts.fragment;
    const fragOn = () => !frag || frag.classList.contains("visible");
    if (frag) new MutationObserver(() => showTube(fragOn())).observe(frag, { attributes: true, attributeFilter: ["class"] });

    // ----- motion: threads draw in once per visit; the view turns only from the button
    let drawRaf = 0, spinRaf = 0;
    function play() {
      cancelAnimationFrame(drawRaf);
      if (still()) { drawThreads(1); render(); return; }
      const t0 = performance.now(), T = 2500;
      drawThreads(0); render();
      const step = t => { const k = Math.min(1, (t - t0) / T); drawThreads(1 - Math.pow(1 - k, 2)); render(); if (k < 1) drawRaf = requestAnimationFrame(step); };
      drawRaf = requestAnimationFrame(step);
    }
    function stopSpin(words) {
      cancelAnimationFrame(spinRaf); spinRaf = 0;
      btn.setAttribute("aria-pressed", "false"); btn.textContent = "Turn the view";
      if (words) live.textContent = words;
    }
    btn.addEventListener("click", () => {
      if (spinRaf) { stopSpin("Stopped turning."); return; }
      btn.setAttribute("aria-pressed", "true"); btn.textContent = "Stop turning";
      live.textContent = "Turning the view once around the tube.";
      const off = camera.position.clone().sub(controls.target), t0 = performance.now(), T = still() ? 0 : 8000;
      const step = t => {
        const k = T ? Math.min(1, (t - t0) / T) : 1, a = 2 * Math.PI * (k < 1 ? 0.5 - 0.5 * Math.cos(Math.PI * k) : 1);
        const p = off.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
        camera.position.copy(controls.target).add(p); camera.lookAt(controls.target); render();
        if (k < 1) spinRaf = requestAnimationFrame(step); else stopSpin("Back at the start.");
      };
      spinRaf = requestAnimationFrame(step);
    });
    renderer.domElement.addEventListener("pointerdown", () => { if (spinRaf) stopSpin(); });

    drawThreads(1); setTube(fragOn() ? 1 : 0); setSet();
    addEventListener("resize", render);
    return {
      // call when the slide is shown: fit the canvas, draw the threads in, match the fragment
      show() { W = 0; size(); setSet(); setTube(fragOn() ? 1 : 0); if (showThreads) play(); else render(); },
      hide() { cancelAnimationFrame(drawRaf); stopSpin(); drawThreads(1); },
      render
    };
  }

  root.Reach3d = { mount };
})(window);
