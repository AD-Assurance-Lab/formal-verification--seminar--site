# Learning three.js from `bnb3d.js`

A guide to the 3D branch-and-bound slide, written so you can change it yourself. Open
`viz/bnb3d.html` in a browser served from the repo root (`python3 -m http.server` in the repo,
then http://localhost:8000/viz/bnb3d.html). Opening the file directly with `file://` blocks
ES modules in Chrome.

Line numbers below are in `viz/bnb3d.js` as of 2026-11-14.

## The five objects every three.js page has

| Object | What it is | In this file |
|---|---|---|
| Scene | the container of everything drawn | `new THREE.Scene()` (line 181) |
| Camera | where you look from | `PerspectiveCamera(34, aspect, near, far)` (183): 34 is the vertical field of view in degrees |
| Renderer | draws the scene into a `<canvas>` with WebGL | `WebGLRenderer` (185) |
| Mesh | one drawable thing: geometry + material | the surface (224), every bound plane, every floor tile |
| Render loop | redraws every frame | `loop()` (338) |

The pattern is always: make a scene, add meshes and lights, point a camera, and call
`renderer.render(scene, camera)` every frame.

## Geometry, material, mesh

- **Geometry** is shape only: a list of vertex positions and which three vertices form each triangle.
- **Material** is appearance: color, transparency, whether it reacts to light.
- **Mesh** = geometry + material, placed in the scene.

The same geometry can be drawn with different materials and the same material reused by many
meshes. In `draw()` one material per status is shared by all boxes of that status.

Materials used here:
- `MeshStandardMaterial`: reacts to lights (the surface and the bound planes, so they shade as they tilt).
- `MeshBasicMaterial`: ignores lights, flat color (the ±δ band and the floor tiles).
- `LineBasicMaterial`: for lines (axes, tile edges).

## The surface is a BufferGeometry you build by hand (lines 209-226)

The network output was sampled on a 41 × 41 grid. Each grid point becomes one vertex
`(x, y, z) = (fog, Δ, night)`. Note that three.js uses **y as up**, so the output Δ goes in y.
Then every grid cell becomes two triangles (`idx.push(a, b, c, a, c, d)`).
`computeVertexNormals()` works out which way each bit of surface faces, which the lights need.
Per-vertex colors (`vertexColors: true`) paint the parts outside the band brown.

`BufferGeometry` takes flat arrays: `[x0, y0, z0, x1, y1, z1, ...]`. This is the "monotonous
for humans, easy for AI" part from the podcast. Nobody types those arrays by hand, a loop does.

## A CROWN plane is just four vertices (`quad`, line 141)

CROWN gives, for a box `[s_f0, s_f1] × [s_n0, s_n1]`, a lower bound `A·s + d` and an upper bound
of the same form. Both are planes. To draw one, evaluate it at the box's four corners and make
a two-triangle mesh from those four points. That is the whole trick: `at(A, d, sf, sn)` in
`draw()` maps a corner to 3D, and `quad(...)` builds the mesh.

## Lights (lines 196-197)

- `HemisphereLight(sky, ground, intensity)`: soft light from above and below, so nothing is black.
- `DirectionalLight`: like the sun, from one direction; this gives the tilted planes their shading.

Without lights, `MeshStandardMaterial` objects render black. That is the most common first bug.

## OrbitControls (line 190)

`new OrbitControls(camera, renderer.domElement)` makes drag rotate, scroll zoom and right-drag
pan. `controls.target` is the point it orbits around. `enableDamping` adds the glide after
you let go, and it needs `controls.update()` in the render loop. `autoRotate` spins the camera.
It is off until someone presses the button.

## The render loop (line 338)

`requestAnimationFrame(loop)` asks the browser to call `loop` before the next screen refresh,
about 60 times per second. Each call updates the controls and redraws. Nothing in the scene
moves on its own; the loop just redraws whatever the camera now sees.

## Cleaning up on Reset (`clearDyn`, line 263)

Removing a mesh from the scene does not free its GPU memory. `geometry.dispose()` and
`material.dispose()` do. Each split rebuilds all the boxes, so `clearDyn()` disposes the old
ones first. Skip that and a few hundred clicks will slow the page down.

## Things to try (change one line, reload)

1. **The toy network** (line 27): change `seed` or `delta`. A larger `delta` proves more area
   on the first split; a new seed gives a different surface. The `sizes` array is the layer
   widths; `[2, 32, 32, 1]` gives a wigglier surface and looser bounds.
2. **The camera** (line 184): `camera.position.set(x, y, z)`. Try `(0, 5, 0.01)` to look
   straight down at the quadtree map.
3. **Height scale** (line 202): `const H = 0.85 / vmax;` makes the surface taller or flatter.
4. **Plane transparency** (line 273): `opacity` of the bound planes. Raise it to see the planes
   as solid sheets, lower it to see the surface through them.

## Useful URLs while practicing

- `viz/bnb3d.html?toy`: always the toy network, even when real data exists.
- `viz/bnb3d.html?split=3`: open already split three times (handy for screenshots).
- three.js docs: https://threejs.org/docs/ (this deck pins version 0.160.0 in `kit/vendor/three/`).
