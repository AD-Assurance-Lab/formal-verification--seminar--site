# Simulator media

Rendered on 2026-11-14 in CARLA 0.9.16 (server and client), map Town04, on a fresh headless
server launched by the lab's launcher (`python3 -m carla_determinism launch`, so
`-quality-level=Epic -notexturestreaming -RenderOffScreen`). Each server passed the code
repository's photometry gate (`scripts/simulator/check_render_photometry.py`: Town04 clear
0.241812 against the reference 0.241813). The server was restarted before every run.

Code: `formal-verification--steering--code` at its frozen state, imported read-only. Nothing in
it was changed. The scripts that made these files, and their run records, are in `provenance/`.
`model3_topdown.png` was already here and is not part of this set.

## Poses

The two poses of the disturbance slider (`data/frames/README.md`), taken from the published
captures (`highway/lap_<direction>_clear.npz`):

| pose | route | capture frame | pose index | x, y (m) | heading (deg) |
|---|---|---|---|---|---|
| A | Town04 eastbound | 920 | 115 | -8.806, 55.208 | 89.71 |
| B | Town04 westbound | 1128 | 141 | 379.899, -2.275 | 125.11 |

Zero lateral offset and zero heading error, as in the certifier's `nominal()` frames. The car
is settled under gravity along the route as `scripts/capture/capture_offset_yaw.py` does, then
frozen.

**Pose check.** The same scene rendered through the policy's own 640x480 camera and projected
to 84x28 exactly as the captures were (`_project`) matches the published network inputs in
`data/frames/*_84x28.npy` to a mean of 0.0018 to 0.0042 per pixel (worst single pixel
0.042), which is the renderer's frame-to-frame noise. These are the poses the paper certifies.

## Conditions

The study's presets (`carla_env.weather_params`), built from the clear baseline: cloudiness 80,
sun altitude 90, everything else 0.

| file label | preset | change from clear | policy camera exposure |
|---|---|---|---|
| clear | clear | none | shutter 1/800 s, ISO 100, f/2.8, gamma 2.2 |
| fog | fog | fog density 70, fog distance 10, falloff 0.2 | same as clear |
| night | night | sun altitude -25; low beam and position lights on | shutter 1/200 s |
| low_sun | shadows (stored name) | sun altitude 15 | same as clear |

The sky renders black in clear and low sun. That is the study's fixed manual exposure on an
overcast preset, not a fault; the network's crop never sees the sky.

## 1. Network camera, full resolution

`network-camera_pose{A,B}_{clear,fog,night,low_sun}.jpg`, 1920x1440.

The policy's camera is 640x480, 90 deg horizontal field of view, mounted at x 1.6 m, y 0,
z 1.2 m in the vehicle frame, manual exposure per condition. These renders use that camera
unchanged except for resolution: **1920x1440, three times native, keeping the native 4:3
aspect**. 1920x1080 at the same field of view would cut off the bottom of the crop the
network reads (rows 720 to 1350 of 1440), so 16:9 was not used.

`network-camera_poseA_clear_crop-box.jpg` adds a 4 px gold (#F1C500) outline drawn inside
the crop the network reads: rows 240 to 450 of 480 at full width, which is pixels x 0 to 1919,
y 720 to 1349 here. That strip is shrunk to 84x28 (`student_preprocess`, area resampling).

## 2. Chase camera

`chase_poseA_{clear,fog,night,low_sun}.jpg`, 1920x1080, 80 deg field of view. Attached to the
car 7.5 m behind and 3.0 m above its origin, pitched down 11 deg. Same exposure as the policy
camera for each condition.

## 2b. Title background

`title_sunset.jpg`, 1920x1080, 70 deg field of view: the same car on the night clip's road
(Town04 westbound, the mixed-trained trace's pose at step 50), at sunset (sun 3 deg up,
cloudiness 10, low beams), seen from 9 m behind, 3.2 m to the left and 1.5 m up, so the left
of the frame stays free for the title. Made by `provenance/render_title.py --variants sunset`;
every setting is in `provenance/title_render.json`. Not a study condition: decoration only.

`wmu-logo-white.png` (title slide): the university's white wordmark, copied from the EcoCAR
all-hands deck's assets (`eic--all-hands--main/assets/wmu-logo-white.png`).

## 3. Closed-loop clips, night, westbound

| file | policy | checkpoint |
|---|---|---|
| `clip_night_clear-trained_westbound.mp4` | clear-trained | `S_clear_84x28_v2` |
| `clip_night_mixed-trained_westbound.mp4` | mixed-trained | `S_mixed_84x28_w3_v2_dagger_r00` (what `final_student` resolves) |
| `clip_night_side-by-side_westbound.mp4` | both, clear-trained left | the two above, each 960x540 |

Each 20.0 s, 400 frames at 20 fps, real time, H.264 (yuv420p, CRF 24, CRF 23 for the side by
side, with light `hqdn3d` denoising of render grain), no audio. 1920x1080, 9.7 MB and 9.4 MB; side by side
1968x540, 7.1 MB, 60 fps: the two 960-wide halves with a 48-px gap in the slide background color #FBFAF8 between them (re-encoded from the 1920-wide hstack, libx264 CRF 20; the poster got the same gap). Posters are the frame at 5.0 s (`*_poster.jpg`).

The side by side (and its poster) is a replay, not the original recording. The recording shook:
`drive_clip.py` aimed the chase camera along the route tangent at the nearest route point and rode it
on the car's body height, so heading and position changed in steps and the picture jumped every few
frames. `provenance/replay_clip.py` re-renders each run from its recorded poses (`*_trace.csv`, every
0.2 s): the car (Tesla Model 3, physics off, lights on) follows a cubic spline through the recorded
x, y and yaw, at 60 fps; the chase camera follows the mixed-trained run's path as a smooth reference
line, 9 m behind, with 0.7 of the car's sideways offset, smoothed over 0.5 s. Same map, night
weather, chase exposure and timing; rendered at 1920x1080 per run on CARLA 0.9.16 (RTX 5090),
scaled to 960x540 each, `hqdn3d`, CRF 20, 60 fps, 1,189 frames. Run records:
`provenance/clip_night_*-trained_replay.json`. Scenery jitter (frame-to-frame change of the sideways
shift of the upper image) fell from 5.3 px to 0.18 px. The wheels do not turn (physics off).
Each frame is ticked twice and only the second image kept (`--settle 2`, since 2026-12-10). With one
tick, CARLA sometimes drew the car one frame behind the camera: in a test with the camera locked to the
car, 12 of 120 frames had the car pop 0.15 m back for one frame (4 px at 960 wide); with two ticks, none
(largest frame-to-frame move 0.12 px).
`provenance/smooth_chase_yaw.py` was an earlier, partial fix and is no longer used.

The car is driven by the repository's own lap driver, `drive_once` from
`scripts/drive/closed_loop_ledger.py`, called unmodified, from the westbound spawn: warm-up
to 20 mph under pure pursuit, then the network steers. The clips start at the first
network-controlled step and cover 100 control steps.

**Frame rate.** The study controls at 5 Hz (0.2 s steps, 16 physics substeps of 0.0125 s).
For smooth video the world ran at 0.05 s ticks with 4 substeps of the same 0.0125 s, and each
0.2 s control step was four ticks with the command held. The network reads the last tick's
image and the speed controller runs once per 0.2 s, so the physics the policy meets is the
same. The traces confirm it, against the paper's three night laps in
`results/highway/ledger/traces.csv`:

| | worst lateral error, first 100 steps | paper's laps, same steps | first over the 0.668 m budget |
|---|---|---|---|
| clear-trained | 7.26 m, 74% of steps over budget | 7.82, 8.58, 8.42 m | step 19 (3.8 s) |
| mixed-trained | 0.067 m, never over budget | 0.069, 0.070, 0.068 m | never |

Step by step the clear-trained trace stays within the spread between the paper's own laps
(for example -3.23 m against -3.21 m at step 25). Full traces are in `provenance/`.

**Chase camera in the clips.** It is not attached to the car. It follows the lane: placed
9.0 m behind the car along the route and 3.6 m above it, looking along the road, pitched down
12 deg, 85 deg field of view, shifted sideways by 70% of the car's offset from the lane
centre. The car therefore moves across the lanes on screen instead of the road swinging
around it. **Its exposure is 1/100 s, twice the policy camera's night exposure**, so the road
beyond the headlights is visible. The network still saw its own 1/200 s camera.

## 3b. Closed-loop clips, fog, Town06 arterial

Rendered on 2026-12-11 in CARLA 0.9.16 (`/home/za/carla-work/carla0916`, RTX 5090), map Town06, the
arterial lap. Code: a fresh public clone of `formal-verification--steering--code` at `82c6286`
(the ledger was driven at `152e143`), imported read-only, `STUDY_MAP=Town06`.

| file | policy | checkpoint | architecture (config.py, Town06 registry) |
|---|---|---|---|
| `clip_fog_clear-trained_t06.mp4` | clear-trained | `S_clear_t06lap_168x56_w2_s0` | 168x56 input, conv (16, 32, 32), FC 64 |
| `clip_fog_mixed-trained_t06.mp4` | mixed-trained | `S_mixed_t06lap_168x56_w4_s3` | 168x56 input, conv (32, 64, 64), FC 128 |

Each 12.0 s, 720 frames at 60 fps, real time, 1080x1080, H.264 (libx264 CRF 20, yuv420p,
+faststart, light `hqdn3d` denoising of render grain), no audio, about 2.2 MB each. Posters
(`*_poster.jpg`) are the frame at 1.0 s, before the drift. The clips show **window B**, where the
clear-trained car leaves the road; an earlier version showed window A, its first lane departure
(below).

**Drive.** `provenance/drive_clip_t06.py` (the Town06 copy of `drive_clip.py`) runs
`drive_once` from `scripts/drive/closed_loop_ledger.py` unmodified, with the ledger's own
set-up from that file's `main()`: `env.enable_sync_mode` (0.2 s steps, 16 substeps of 0.0125 s),
spawn at the lap's first route point, the fog preset and its camera exposure, six ticks and the
rendered-condition check, then one fog lap. No sub-ticks and no chase camera in the drive: the
video is a replay, so the drive is exactly the ledger's configuration. Each drive ran on a fresh
server started by the lab launcher (`python -m carla_determinism launch`, v1.4.0, the version
`pyproject.toml` pins, installed from the lab's GitHub tag; `provenance/srv_t06.sh`), command
line `-carla-rpc-port=4180 -quality-level=Epic -notexturestreaming -RenderOffScreen -nosound`,
and passed the photometry gate (Town06 clear 0.257105 against the reference 0.257106). The
determinism preflight ran in full; nothing was dropped. One lap per policy; both windows come
from the same two laps.

**Fog preset** (`env.weather_params("fog")`, recorded in each run.json, the same as the ledger's
`results/arterial/ledger_pass2/fog__*__closed_loop.json`): cloudiness 80, sun altitude 90,
fog density 70, fog distance 10, fog falloff 0.2, everything else 0. Policy camera exposure
1/800 s, ISO 100, f/2.8, gamma 2.2. Headlights off (sun above the horizon).

**The laps against the ledger's three fog laps** (`results/arterial/ledger_pass2/traces.csv`):

| | this lap | ledger laps |
|---|---|---|
| clear-trained, first step over the 0.668 m budget | 37 | 31, 31, 34 |
| clear-trained, worst lateral error, steps 13 to 93 | 3.69 m | 3.69, 3.70, 3.69 m |
| clear-trained, whole lap | departed at step 971 (8.94 m) | departed at step 971 (21.3, 19.5, 22.6 m) |
| mixed-trained, worst lateral error, steps 13 to 93 | 0.17 m | 0.28, 0.23, 0.18 m |
| mixed-trained, whole lap | passed, 0.35 m | 0.33, 0.33, 1.00 m |

The ledger driver ends a lap once |CTE| has stayed over 6 m for 15 steps, so every clear-trained
lap, here and in the ledger, ends at the same place.

### Window B (the clips)

`provenance/window_t06.py --after-step 905 --end-at-trace-end --dur 12 --port 4180`,
`provenance/clip_fog_t06_windowB.json`. About 1,700 m along the lap, 70 m after the second
intersection bridge, the carriageway splits; a cushion of yellow water-filled crash barrels sits
at the nose of the split. The window ends at the clear-trained trace's last step (971) and starts
12 s earlier, at step 911 (182.2 s after the network takes over, 1,636 m along the lap). The
mixed-trained clip starts when its car reaches the same point (182.096 s). No bridge (pure
pursuit) step falls in the window.

| clear-trained clip, from its trace | step | clip time |
|---|---|---|
| begins to drift (leaves the lane centre to the left for good) | 936 | 5.0 s |
| over the 0.668 m budget: the body reaches the lane line | 943 | 6.4 s |
| centre past the lane line, in the next driving lane | 947 | 7.2 s |
| centre on no lane of the map: off the road, into the area between the branches | 954 | 8.6 s |
| impact: speed 20.0 to 7.1 mph in one 0.2 s step | 960 | 9.8 s |
| stopped (under 1 mph) | 962 | 10.2 s |
| largest offset from lane centre, 8.94 m (stopped, at the clip's end) | 971 | 12.0 s |

**What it hits.** At the impact step the car's bounding box overlaps the bounding box of the
first barrel of the crash cushion (`SM_SecWaterDrums_14_SM_0`, CARLA label GuardRail, 0.42 m
radius) by 0.29 m, 2.5 m ahead of the car's centre and 0.9 m to its right: its front-right corner.
It then sits against the barrels, still under throttle, creeping at about 0.1 mph, to the end of
the lap. The rendered frames show the same: the car stops with its front-right corner on the first
yellow barrel. The drive records no collision event (the ledger driver has no collision sensor);
this is read from the trace's speed and the map's object positions.

The mixed-trained car's largest offset in its clip is 0.26 m (step 964, 10.7 s), never over
budget; it takes the route's branch, passing the barrels on its left.

**Replay** for window B: as window A (below) with three changes, all in
`provenance/replay_clip_t06.py`:
- **Monotone path interpolation** (`--interp pchip`). A cubic spline through the 0.2 s poses
  overshoots at the impact and shows the stopped car rolling back by up to 1.6 cm a frame
  (about 0.9 m/s); the monotone interpolation does not (largest motion after the stop 0.08 m/s,
  against the trace's 0.05 m/s creep).
- **The camera pans toward the car** (`--pan 0.6`). It still sits in the original lane, 9 m
  behind along the mixed-trained path, but turns 60% of the way toward the car. Looking straight
  along the lane, the clear-trained car, 9 m to the side at the end, leaves the frame before the
  impact (even with the camera 14 m back); with the pan its nearest edge stays 128 px inside.
  The mixed-trained car stays near the lane centre, so its camera hardly turns.
- **Smoothing with real data at the ends** (`--pad-s 1.5`): the camera path is computed over
  1.5 s of trace either side of the window, then cut. Clamped at the ends, as in window A and
  the night clips, the camera starts 7.2 m behind the car and ends 10.8 m behind; padded, the
  mixed-trained camera stays at 9.0 m. (The clear-trained trace ends with the window; the car is
  stopped there, so nothing is lost.)

**Smoothness.** Camera-locked replay (`--lock-test`, `check_lock_t06.py`), frames 480 to 600
(8.0 to 10.0 s, through the impact), two ticks per frame: largest frame-to-frame move of the car
0.77 px (clear-trained) and 0.58 px (mixed-trained), none over 1 px. With one tick, the same test
on window A caught the car jumping in 4 of 120 frames (up to 6.8 px).

### Window A (first lane departure; no longer in the deck)

`provenance/window_t06.py --lead-s 3 --dur 16`, `provenance/clip_fog_t06_windowA.json`, records
`provenance/clip_fog_*-trained_t06_windowA_clip.json`. 16 s from step 13 (2.6 s after the network
takes over, 31.8 m along the lap). The encodes and posters are kept outside the repository, in
`/home/za/carla-work/clip_fog_t06/windowA_clips/`.

| clear-trained clip, from its trace | clip time |
|---|---|
| begins to drift (step 28) | 3.0 s |
| over the 0.668 m budget: the body reaches the lane line (step 37) | 4.8 s |
| car centre past the lane line, 1.75 m (step 43) | 6.0 s |
| largest offset from lane centre, 3.69 m (step 91) | 15.6 s |

The mixed-trained car's largest offset in its clip is 0.17 m (step 32, 3.8 s). The clear-trained
car ends up driving centred in the next lane to the left, which runs the same direction (map lane
ids -5 and -4 of the same road), and stays there to the end of the clip.

Window A replay: the car (Tesla Model 3, physics off) follows a cubic spline through the
recorded x, y and yaw, at 60 fps; weather and exposure are read from the run.json. Chase camera
(both windows): 9 m behind, 3.6 m up, pitched down 12 deg, 70 deg field of view (square frame),
on a smooth reference line (the mixed-trained path in the same window), smoothed over 0.5 s,
**following 0 of the car's sideways offset** (the night clips follow 0.7): the camera holds the
lane the car should be in, so the clear-trained car is seen leaving it. Each frame is ticked twice
and the second image kept (`--settle 2`). Camera-locked test, frames 240 to 360: largest move
0.81 px (clear-trained) and 0.57 px (mixed-trained) with two ticks; 4 jumps of up to 6.8 px with
one. The wheels do not turn (physics off), in both windows.

Per-clip records: `provenance/clip_fog_*-trained_t06_window{A,B}_clip.json` (window, settle
ticks, checkpoint, code commit, weather, server command line, checks), `*_run.json`,
`*_trace.csv` (shared by both windows). `provenance/make_deliverables_t06.py B` copies the
window B encodes and posters into `media/` and writes those records.

## 4. Top-down

`topdown_poseA_clear.jpg`, 1920x1080, clear. Camera 160 m above the car at pose A, looking
straight down, 70 deg field of view (224 m of ground across the frame), with the direction of
travel pointing up. `topdown_poseA_clear_route.jpg` draws the eastbound route for 200 m
either side of pose A in gold and rings the car. The road crossing the frame is another part of
the same lap: Town04's route is a figure eight that passes under itself here.

## Regenerate

`provenance/srv.sh start`, then `render_stills.py OUTDIR`, `finish_stills.py OUTDIR MEDIA`,
and for each clip `drive_clip.py --student S_clear_84x28_v2 --condition night --direction
westbound --steps 100 --subticks 4 --chase-shutter 100 --out DIR` (restart the server before
each), then `srv.sh stop`. `env.sh` holds the paths used on 2026-11-14 (port 4170). Renders
are not bit-identical between servers.

## Cartoons

`eggspress_fog.svg` and `eggspress_pond.svg` are hand-drawn SVG cartoons of the Eggspress, the
self-driving egg truck of the group activity (`group_activity.tex`). They are not simulator renders.
