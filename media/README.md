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
