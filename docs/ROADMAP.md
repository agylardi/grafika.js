# Roadmap

Each major version starts only when its conditions are met. There are no dates. API names in this file are proposals.

| Version | Theme | Condition for moving on |
|---|---|---|
| **1.0** | Dependable: frozen API, npm package, tested browsers | Passes in Chromium and Firefox with WebGL2 and WebGPU; speed measured on real GPUs |
| **1.x** | The missing essentials | Everything below is in, and agents succeed in fewer attempts than with 1.0 |
| **2.x** | A new engine on WebGPU | Every research technique matches a reference image and runs on ordinary GPUs |
| **3.0** | Based on graphics research | |

## 1.0: done before the final release

- [x] Verify Firefox on Windows with WebGL2
- [x] Fix the black WebGPU pictures in Firefox on Windows with AMD
- [x] Measure speed on real GPUs with `benchmark.html`
- Safari stays unverified until someone with an Apple device runs `benchmark.html`
- [x] Agent benchmark: 30 tasks, counting attempts until success, compared with p5.js and three.js ([results](../agent-benchmark/RESULTS.md))

Known: with a software renderer, WebGPU can show a faint line of one pixel at the dark edge of a sphere. It does not appear on a Radeon R7 in Chrome 159 or Firefox 162; `benchmark.html` counts it as `brightEdge`.

For a later 1.x: harder agent tasks, repeated runs, and smaller models, because the first 30 tasks were too easy to tell the libraries apart.

## 1.1: print and color

- [ ] Tiled rendering, so print size is not limited by the GPU: `render a.js --size A1 --dpi 300`
- [ ] OKLCH colors and palettes: `fill('oklch(0.7 0.15 40)')`, `palette('sunset', 5)`
- [ ] More noise: `noise(x, y, { type: 'worley', octaves: 4 })`
- [ ] `shearX()`, conic gradients, and multi-touch
- [ ] For agents: a machine-readable `fix` in every error

## 1.2: shapes and motion

- [ ] Combine, subtract, and offset shapes; SVG import
- [ ] Even point distributions and stippling
- [ ] Named layers, easing, and seamless loops
- [ ] For agents: reports per layer, and `diff a.js b.js`

## 1.3: 3D looks

- [ ] Ambient occlusion, depth of field, and post-process antialiasing
- [ ] Clearcoat, sheen, iridescence, and glass that refracts other objects
- [ ] `instances(mesh, data)`
- [ ] For agents: `explain --at x,y`

## 1.4: large scenes

- [ ] Draco, Meshopt, and KTX2
- [ ] GLB and STL export; boolean operations on solids
- [ ] Culling, level of detail, and skinning on the GPU

## 2.x: a new engine

- [ ] WebGPU automatically when available, WebGL2 as the fallback
- [ ] `compute()` and `particles()` for millions of points
- [ ] Separate modules and official plugins; the 2D core below 60 KB gzipped
- [ ] An MCP server and WebMCP support
- [ ] Area lights, `renderFinal()` with path tracing, and WebXR

## 3.0: research

| Feature | Based on |
|---|---|
| `light2D()`: 2D pictures with bouncing light | [Holographic Radiance Cascades](https://arxiv.org/abs/2505.02041) |
| `mix(a, b, 'pigment')`: colors that mix like paint | [Practical Pigment Mixing for Digital Painting](https://dcgi.fel.cvut.cz/?p=60821) |
| `explore()`: search parameters from your ratings | [ParamExplorer](https://arxiv.org/abs/2512.16529) |
| `fitCurves(img)`: a photo as vector strokes | [Bézier Splatting](https://arxiv.org/abs/2503.16424) |
| `loadSplat(url)`: scanned places as material | KHR_gaussian_splatting, once it is ratified |

## Not planned for the core

Physics and game engines (as plugins), a visual editor, CMYK conversion, and WebGL1.
