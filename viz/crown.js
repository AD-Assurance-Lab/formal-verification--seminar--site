/* crown.js: a small, readable CROWN (Zhang et al. 2018) for fully connected ReLU networks.
   Used by the live slides on toy networks; the real steering network is bounded offline with
   auto_LiRPA (tools/export_crown_viz.py) and its results are loaded from data/*.json.

   Notation follows the lecture (Hagan): layer m computes n^m = W^m a^{m-1} + b^m and
   a^m = f^m(n^m), with a^0 = p (the input) and f = ReLU on hidden layers, linear on the last.

   Copyright 2026 AD Assurance Lab. Licensed under the Apache License, Version 2.0. */
(function (root) {
  "use strict";

  // ---------- a tiny seeded random generator so the toy networks are the same every time ----------
  function rng(seed) {
    let s = seed >>> 0;
    return function () {               // mulberry32
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(r) { return Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r()); }

  /** Random ReLU network with the given layer sizes, e.g. [1, 16, 16, 1]. */
  function randomNet(sizes, seed, scale) {
    const r = rng(seed), layers = [];
    for (let m = 1; m < sizes.length; m++) {
      const nin = sizes[m - 1], nout = sizes[m], g = (scale || 1.6) / Math.sqrt(nin);
      const W = [], b = [];
      for (let i = 0; i < nout; i++) {
        W.push(Array.from({ length: nin }, () => g * gauss(r)));
        b.push(0.6 * gauss(r));
      }
      layers.push({ W, b });
    }
    return { layers };
  }

  // ---------- plain forward pass ----------
  function forward(net, p) {
    let a = p.slice();
    net.layers.forEach((L, m) => {
      const n = L.W.map((row, i) => row.reduce((s, w, j) => s + w * a[j], L.b[i]));
      a = m < net.layers.length - 1 ? n.map(v => Math.max(0, v)) : n;
    });
    return a;
  }

  // ---------- ReLU relaxation for one neuron with pre-activation bounds [l, u] ----------
  // Returns lines a <= su*n + tu (upper) and a >= sl*n (lower), the CROWN choice:
  //   always on (l >= 0): a = n.    always off (u <= 0): a = 0.
  //   unstable: upper is the chord through (l,0) and (u,u); lower slope 1 if u > -l, else 0.
  function relax(l, u) {
    if (l >= 0) return { su: 1, tu: 0, sl: 1, state: "on" };
    if (u <= 0) return { su: 0, tu: 0, sl: 0, state: "off" };
    const su = u / (u - l);
    return { su, tu: -su * l, sl: u > -l ? 1 : 0, state: "unstable" };
  }

  /* Backward bound of a linear function c . n^k of layer k's pre-activation over the input box.
     Walks from layer k back to the input, replacing each ReLU by its relaxation (upper lines
     where the running coefficient is positive, lower lines where it is negative, for an upper
     bound; the reverse for a lower bound). Returns the bound as a linear function of the input,
     A . p + d, and its value over the box. This is CROWN's "back-substitution". */
  function backward(net, bounds, k, c, lo, hi, upper) {
    let lam = c.slice();                               // coefficients on n^k
    let d = 0;
    for (let m = k; m >= 0; m--) {
      const L = net.layers[m];
      // n^m = W^m a^{m-1} + b^m: move from n^m to a^{m-1}
      d += lam.reduce((s, v, i) => s + v * L.b[i], 0);
      const nin = L.W[0].length;
      const mu = new Array(nin).fill(0);
      for (let i = 0; i < lam.length; i++) for (let j = 0; j < nin; j++) mu[j] += lam[i] * L.W[i][j];
      if (m === 0) {                                   // a^0 is the input p: done
        let val = d;
        for (let j = 0; j < nin; j++) val += upper ? Math.max(mu[j] * lo[j], mu[j] * hi[j]) : Math.min(mu[j] * lo[j], mu[j] * hi[j]);
        return { A: mu, d, value: val };
      }
      // a^{m-1} = ReLU(n^{m-1}): replace by a line in n^{m-1}
      const B = bounds[m - 1];
      lam = mu.map((v, j) => {
        const R = relax(B.l[j], B.u[j]);
        const useUpper = upper ? v >= 0 : v < 0;
        if (useUpper) { d += v * R.tu; return v * R.su; }
        return v * R.sl;
      });
    }
  }

  /** Full CROWN: pre-activation bounds for every hidden layer, then the output's linear bounds. */
  function crown(net, lo, hi) {
    const bounds = [];
    const K = net.layers.length;
    for (let k = 0; k < K - 1; k++) {
      const nk = net.layers[k].b.length, l = [], u = [];
      for (let i = 0; i < nk; i++) {
        const c = new Array(nk).fill(0); c[i] = 1;
        l.push(backward(net, bounds, k, c, lo, hi, false).value);
        u.push(backward(net, bounds, k, c, lo, hi, true).value);
      }
      bounds.push({ l, u });
    }
    const c = [1];                                     // single output
    const U = backward(net, bounds, K - 1, c, lo, hi, true);
    const Lw = backward(net, bounds, K - 1, c, lo, hi, false);
    let unstable = 0;
    bounds.forEach(B => B.l.forEach((l, i) => { if (l < 0 && B.u[i] > 0) unstable++; }));
    return { lower: Lw, upper: U, lb: Lw.value, ub: U.value, bounds, unstable };
  }

  /** Interval bound propagation (IBP), for comparison: push boxes through each layer. */
  function ibp(net, lo, hi) {
    let l = lo.slice(), u = hi.slice();
    net.layers.forEach((L, m) => {
      const nl = [], nu = [];
      L.W.forEach((row, i) => {
        let a = L.b[i], b = L.b[i];
        row.forEach((w, j) => { a += w >= 0 ? w * l[j] : w * u[j]; b += w >= 0 ? w * u[j] : w * l[j]; });
        nl.push(a); nu.push(b);
      });
      if (m < net.layers.length - 1) { l = nl.map(v => Math.max(0, v)); u = nu.map(v => Math.max(0, v)); }
      else { l = nl; u = nu; }
    });
    return { lb: l[0], ub: u[0] };
  }

  /** Output shift so the toy net reads like the paper's deviation: Δ(s) = f(s) - f(0). */
  function centerAt(net, p0) {
    const f0 = forward(net, p0)[0];
    const last = net.layers[net.layers.length - 1];
    last.b = last.b.map(v => v - f0);
    return net;
  }

  root.Crown = { rng, randomNet, forward, relax, backward, crown, ibp, centerAt };
})(typeof window !== "undefined" ? window : globalThis);
