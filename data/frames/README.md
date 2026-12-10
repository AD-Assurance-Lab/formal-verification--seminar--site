# Frames for the disturbance slider

Written by `tools/export_crown_viz.py`. Every file is one frame from the published highway
captures (Hugging Face dataset `AD-Assurance-Lab/steering-verification-captures`,
`highway/lap_<direction>_<condition>.npz`, sha256 checked against
`scripts/fetch_captures.py` in the code repository). The frame is the one the paper's
certifier reads: zero lateral offset, zero yaw, from `nominal()` in
`scripts/verify/certify_sustained_bound.py`.

| prefix | road, direction | pose index | capture frame | used in |
|---|---|---|---|---|
| `poseA_` | Town04, eastbound | 115 | 920 | `crown_1d.json` first pose, all of `crown_2d.json` |
| `poseB_` | Town04, westbound | 141 | 1128 | `crown_1d.json` second pose |

Pose index = the verified pose number (every 8th control step). Capture frame = 8 x pose index.

Each pose has four conditions: `clear`, `fog`, `night`, `low_sun`. The captures store
low sun under the name `shadows`.

| file | what it is |
|---|---|
| `*_84x28.npy` | float32 array, shape (3, 28, 84), RGB, 0 to 1. **Exactly what the network reads.** |
| `*_84x28.png` | the same image rounded to 8 bits (largest error 1/510 = 0.00196). Use for display only. |
| `*_672x224_nearest.png` | the 84x28 PNG enlarged 8 times by nearest neighbour. No new detail, only bigger pixels. |

**There is no higher resolution.** The captures keep only the network's 84x28 input. The
640x480 camera renders were never saved. To get them, re-render the two poses in CARLA 0.9.16
with `scripts/capture/capture_offset_yaw.py`. That was not done here.

## The slider blend is the verifier's input

The verifier builds `x(s) = x_clear + s (x_fog - x_clear)` from the two 84x28 float arrays.
Blending the two `.npy` arrays gives the same image to 6.0e-8 at all 401 values of s,
which is float32 rounding. The blends stay between 0.025 and 0.609, so the verifier's
clamp to [0, 1] never acts.

The paper says crop and downsample are linear, so blending two 640x480 renders and then
shrinking them gives the same image as shrinking each one and then blending. Checked on
random 640x480 images with the code's `_project`:

- float path, which the captures were made with: agreement to 1.8e-7
- uint8 path, which the car uses while driving: differs by up to 4.1e-3 (about 1/255),
  because the resize rounds to 8 bits

A slider that blends the 8-bit PNGs in the browser is off by up to 0.002 per pixel from
the verified image. You cannot see that. For exact pixel values use the `.npy` files.

`_provenance.json` holds these checks as numbers.
