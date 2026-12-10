# Data for the CROWN slides

Every number here is either the published network run on the published captures or a
CROWN bound on that same network. None were typed by hand.

- Network: `S_clear_84x28_v2`, the Town04 clear-trained student (input 84x28, conv 8-16-16,
  FC 32, 5,152 ReLU).
- Checkpoint: `formal-verification--steering--code/checkpoints/S_clear_84x28_v2.pth`
  (sha256 `aeb9f891...`).
- Code: commit `82c6286` of that repository.
- Paper: arXiv 2609.10951.

## Units

Steering is the network's output: a fraction of the largest front-wheel angle. 1.0 is
1.2217 rad, which is 69.998 degrees; the paper rounds this to 70 degrees. To get degrees,
multiply by `meta.to_degrees`.

The tolerance comes from the 2.19 ft lane budget (paper Eq. 7), using the repository's
`config.CLOSED_LOOP_TOLERANCE`:

- δ_tol = 0.0120113 in network units
- that is 0.8408 degrees of front-wheel angle
- the paper prints 0.0120

## Files

| file | contents |
|---|---|
| `crown_1d.json` | Fog family, `x(s) = x_clear + s (x_fog - x_clear)`, at two poses. For each pose: Δ(s) at 401 values of s, and the full bisection tree of s-intervals (depth 0 to 6, 127 nodes). Each node holds the CROWN lower and upper lines in s, the interval [lb, ub], a status, whether it is one of the paper's 16 pieces (`paper16`, depth 4), and whether branch-and-bound visits it (`adaptive`, `adaptive_leaf`). Field meanings are in `meta.node_fields`. |
| `crown_2d.json` | At pose A, `x = x_clear + s_f (x_fog - x_clear) + s_n (x_night - x_clear)` on [0,1]². Holds Δ on a 41x41 grid and the full quadtree (depth 0 to 4, 341 boxes). Each box holds its CROWN lower and upper planes `[c_f, c_n, c0]`, [lb, ub] and a status. |
| `crown_layers.json` | Pose A, fog family, four s-intervals ([0,1], [0.5,1], [0.75,1], [0.6875,0.75]): per layer (conv1-3 and FC pre-activations, output Δ) the CROWN and IBP on / off / unstable counts and width statistics, a fixed neuron sample with bounds and true ranges, and 0/1/2 unstable maps of the conv layers. See below. |
| `frames/` | The images at both poses. See `frames/README.md`. |

Δ(s) means `steer(x(s)) - steer(x_clear)`: the same network at the same pose.

### The two poses

**Pose A, eastbound pose 115 (capture frame 920, 1,881 m along the lap): provable only after splitting.**

- Sampled peak of |Δ| is 0.984 x tol, at s = 0.70.
- One CROWN bound over all of [0, 1] gives [-1.82, +3.46] x tol, so it does not prove the property.
- 8 equal pieces do not prove it. The paper's 16 pieces do, with the worst piece at 0.9986 x tol.
- Branch-and-bound that splits only unproved pieces needs 15 CROWN calls and stops at 8 leaves, all proved.
- How it was picked: 7 poses meet the rule "whole interval fails, 16 pieces prove, 8 do not". This one has the largest sampled peak.

**Pose B, westbound pose 141 (capture frame 1128, 2,267 m along the lap): truly violated.**

- |Δ| goes above δ_tol from s = 0.505 to s = 1, peaking at 6.11 x tol at s = 0.96.
- CROWN proves [0, 0.5] safe.
- CROWN proves every piece above s = 0.515625 is outside tolerance at every s.
- One piece is left: [0.5, 0.515625]. It contains the crossing, so no bound can decide it.
- How it was picked: 15 poses are violated on 30% to 70% of the s range. This one has the most depth-6 pieces that CROWN decides either way.

### Status values

| status | meaning |
|---|---|
| `proved` | the CROWN interval is inside ±δ_tol |
| `proved_outside` | the CROWN interval is entirely beyond δ_tol, so the property fails at every s in the piece |
| `sampled_violation` | CROWN decides neither way, but a sampled point is beyond δ_tol |
| `undecided` | none of the above |

### Rounding

- Δ values: 7 significant digits.
- Bounds, lines and planes: 5 significant digits, rounded **outward**. Lower values are rounded down and upper values up. Each line's intercept is also moved by however much rounding its slope could shift it anywhere on the piece.
- The written numbers are therefore still bounds.

## Soundness check (in each file's `checks`)

Every sample was compared with every node that contains it, in float64:

- 1-D: 401 samples, all 127 nodes, both poses
- 2-D: the 41x41 grid, all 341 boxes

| check | result |
|---|---|
| samples outside [lb, ub] or the lines/planes | 0 |
| largest overshoot at full precision | 3.5e-16 (float64 round-off) |
| largest overshoot in the numbers as written | 0 |
| network-on-the-blend vs the wrapped verifier input | ≤ 2.6e-16 |
| lines vs interval | each interval equals its lines' min and max to 3e-17 |
| paper's 16 pieces: this export vs the code repository's own `Bounder`, as the published certifier calls it | ≤ 2.4e-7 |

The exported trees are computed in float64. The pose scan and cross-check below are in
float32, as the paper's were. In float32 the bound is the same to 1e-7, but samples land
up to 7e-8 outside lines that are exact. With PyTorch's default TF32 convolutions, the gap
grows to 3e-4. The script therefore turns TF32 off.

## Cross-check against the paper

| quantity | this run | published | match |
|---|---|---|---|
| Lap mean of Δ_p(1), westbound S_clear fog (pure forward pass, no bound) | 0.0049121 = 0.4090 x tol | `witness_full.json` 0.0049135; paper `witness_town04.dat` 0.409 | yes |
| Lap mean of Δ_p(1), eastbound | 0.0022206 | 0.0022228 | yes |
| Westbound S_clear fog sustained bound (paper method: 16 pieces, every 8th pose, 179 poses) | [-0.238, +0.658] x tol | `bounds_town04.dat` [-0.248, +0.640] | verdict matches; bounds 0.010 and 0.018 x tol apart |
| Eastbound, same | [-0.322, +0.488] x tol | [-0.321, +0.472] | verdict matches; upper bound 0.016 x tol apart |

The certificate verdicts agree: CERTIFIED. The bounds do not reproduce to the digit.

- The code repository's own `Bounder` loop, run today on this machine with the same captures, gives [-0.2377, +0.6581] x tol. That matches this export, not the committed certificate.
- So the published numbers came from an earlier library or code state.
- `REPRODUCING.md` in the code repository records this kind of drift on the highway: up to 0.218 x tol on a re-run.

## How it was produced

```bash
# environment: the code repository's pins
# (scripts/bootstrap_env.sh: torch 2.13.0+cu130, numpy 1.26.4,
#  auto_LiRPA at commit 5a098e8, opencv 4.13.0.92), with the code repository's src/ on the path
# captures: hf download AD-Assurance-Lab/steering-verification-captures --repo-type dataset \
#             --include 'highway/*' --local-dir CAPS
python tools/export_crown_viz.py \
    --code-repo ~/ad-assurance--workspace/formal-verification--steering--code \
    --captures CAPS/highway --out data
```

- Runtime: 51 s on the RTX 5090, wall clock.
- What runs: all 357 fog poses scanned (both directions, 127 CROWN boxes each), then the two exported poses, the 2-D quadtree and the frames.
- Pass `--pose-a` or `--pose-b` (for example `--pose-a eastbound:115`) to export other poses.
- Re-runs change only the final digits of intercepts that are about 1e-14 (zero within float round-off).

## Limits

- The 2-D box [0,1]² includes points that are not blends of real images: near s_f = s_n = 1 a few pixels leave [0, 1], at 26 of the 1,681 grid points. There the clamp to [0, 1] (the paper's) is active and CROWN bounds it.
- The 2-D root bound is [-2.04, +1.86] in network units. That is about 170 times the tolerance, so the coarse boxes are very loose.
- At depth 4 there are 256 boxes:
  - 94 proved
  - 98 proved outside
  - 51 with a sampled violation
  - 13 undecided

## Per-layer bounds (`crown_layers.json`)

The set of images x(s), s in an interval, pushed through the network one layer at a time.
Pose A (eastbound pose 115), fog, the four intervals at depths 0, 1, 2 and 4.

- Each layer: CROWN and IBP counts of neurons stably on (l ≥ 0), stably off (u ≤ 0) and
  unstable (l < 0 < u), and the median and 90th percentile of u − l.
- `layers[k].sample`: fixed neurons per hidden layer (48; all 32 for FC), the same for every
  interval. The selection rule is in `meta.sample_rule`. Per interval, each has its CROWN and
  IBP [l, u] and the true min and max over 201 evenly spaced s.
- Conv layers: `map` is one channel as a 0/1/2 grid (off / unstable / on). `status` holds
  every neuron in the same code.
- CROWN bounds every neuron by its own backward pass. auto_LiRPA's default skips neurons
  IBP already calls stable. Both give the same split and the same output bound
  (`checks.dense_vs_default`).

Training left many channels with near-zero weights:

| layer | near-zero channels or units |
|---|---|
| conv1 | 4 of 8 |
| conv2 | 9 of 16 |
| conv3 | 13 of 16 |
| FC | 12 of 32 |

Those neurons are constant, so the all-neuron median width is close to 0. Use the
`active_channels` statistics for the slide.

Soundness: every true value of every neuron lies inside its CROWN and IBP interval on all
four intervals. The worst overshoot is 2.7e-15 (float64 round-off). As written, the outward
rounding leaves no overshoot.

```bash
CUDA_VISIBLE_DEVICES="" python tools/export_crown_layers.py \
    --code-repo ~/ad-assurance--workspace/formal-verification--steering--code \
    --captures CAPS/highway --out data
python3 tools/make_classic.py
```

- Same environment as above. It runs on the CPU in float64 in about 3 s.
- It imports the model, captures and family from `tools/export_crown_viz.py`.
