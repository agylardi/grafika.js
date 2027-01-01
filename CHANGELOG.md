# Changelog

This project follows [semantic versioning](https://semver.org). From 1.0 on, a sketch written for 1.x keeps giving the same picture in every later 1.x release.

All versions are written by Claude, Anthropic's AI, directed by Agyl Ardi Rahmadi. *Model* names the one that wrote a version. Up to 0.11.0 the exact model was not recorded per version; those were written with Claude Opus 5.5 or newer.

## 1.0.0 (2027-01-02)

*Model: Claude Opus 5.6*

The first stable release. From here on, a sketch written for 1.x keeps its picture in every later 1.x release.

- New: an [agent benchmark](agent-benchmark/README.md) with 30 tasks, graded from the rendered picture, for grafika.js, p5.js, and three.js. In the first run, one Claude Sonnet agent per library solved all 30 tasks: grafika.js 29 at the first attempt, p5.js and three.js 30.
- Fixed: with `ortho()`, smooth objects had a bright or wrongly colored rim, because the view direction was calculated as for a perspective camera. Looking at the pictures of the agent benchmark revealed it.
- The documentation says where the default camera stands, what `ortho()` shows, how wide a blur is, and how text is centered: the points that confused the agent.
- `benchmark.html` also checks `ortho()`.

**Security.** Reviewed: the changes since rc.6. The agent benchmark runs code of agents in Chromium without network, and only serves the library, its own assets, and the sketch; paths are checked. It is not part of the npm package. No vulnerability found.

## 1.0.0-rc.6 (2027-01-02)

*Model: Claude Opus 5.6*

- WebGPU with antialiasing stayed black in Firefox on Windows with an AMD Radeon. Direct3D 12 requires that a texture is cleared before an antialiased picture is resolved into it, and grafika.js did not do that. It now clears the texture once when it is created. Confirmed on the affected laptop (Firefox 162, Radeon R7): all 24 picture checks are correct. In older versions, use `{ antialias: false }` or WebGL2.
- A test checks that every antialiasing target is cleared before its first use, in 2D, 3D, filters, and after resizing.

**Security.** Reviewed: the changes since rc.5, which are one extra clear in the WebGPU backend, a test, and the documentation. No new input or output. No vulnerability found.

## 1.0.0-rc.5 (2027-01-02)

*Model: Claude Opus 5.6*

- First results from Firefox (162, Windows, Radeon R7). WebGL2: all 12 picture checks are correct. WebGPU: every picture is black, for a reason not yet known. The default backend is WebGL2, so only sketches that ask for `backend: 'webgpu'` are affected.
- `benchmark.html` finds the first WebGPU step that fails when a picture is wrong, and shows both backends side by side.
- `benchmark.html` can measure WebGPU in browsers that report finished GPU work only about every 100 ms, as Firefox does; the WebGPU speeds it showed there before were wrong. Such results are marked `coarse`: in a simulation they came out up to about 30% too high.

**Security.** Reviewed: the changes since rc.4, which are only in the benchmark page and the documentation. The page still sends nothing anywhere. No vulnerability found.

## 1.0.0-rc.4 (2027-01-02)

*Model: Claude Opus 5.6*

- A fixed release procedure: [RELEASING.md](RELEASING.md), `npm run release:check`, and a workflow that creates the GitHub release.
- `test/fuzz.mjs`: wrong arguments for every method and damaged files for every parser, also in CI.
- Fixed: a GLB file with broken JSON stopped with a raw `SyntaxError`. It is now an `E_MESH` error with a hint.

**Security.** Reviewed: the changes since rc.3, which are GLB error handling, the fuzz test, and the release workflow. No vulnerability found. The workflow may only write releases, and the tag name is never pasted into a script.

## 1.0.0-rc.3

*Model: Claude Opus 5.6*

- WebGL2 3D shaders no longer use `flat` varyings. On Windows, Direct3D emulates them with a geometry shader for every triangle, which made detailed meshes slow. Measured on a Radeon R7: 620 metal spheres with shadows at 30 fps instead of 210, the same as WebGPU.
- Visual tests no longer depend on how a processor antialiases edges, and catch smaller mistakes.

## 1.0.0-rc.2

*Model: Claude Opus 5.6*

Based on the first benchmark of a real GPU (AMD Radeon R7, Chrome on Windows), where all 24 picture checks were correct.

- Filled circles and ellipses use about half the CPU time.
- WebGL2 shadow maps are read with an explicit level. This is expected to help on Windows, where Direct3D may otherwise compute the shadows of lights that do not exist.
- Fixed the HDR demo on a web server: it looked for its panorama in the wrong folder. A new test opens the demo page over HTTP.
- `benchmark.html` separates CPU from GPU time and shows what 3D scenes spend their time on.

## 1.0.0-rc.1

*Model: Claude Opus 5.6*

No new drawing features: this release makes the library ready to depend on.

- All error messages, hints, documentation, and examples are in English.
- Published as an npm package with an ES module, a minified build, and the `grafika-agent` command.
- `save('work.png', { dpi: 300 })` and `grafika-agent render --dpi 300` write the print resolution into PNG and JPEG files.
- `grafika-agent --no-antialias` for canvases that need less GPU memory.
- `benchmark.html` checks a browser and measures its speed.

**Changed**

- The built-in environments `siang`, `senja`, and `malam` are now `day`, `sunset`, and `night`. The old names still work and give a `W_RENAMED` warning.
- The examples have English file names and params.

**Fixed**

- A canvas too large for the device said "WebGL2 is not available". It now reports `E_CANVAS_SIZE` with the limit of the device and what to try. A browser that really has no WebGL2 reports `E_NO_WEBGL`.
- Overwriting `this.width` or `this.height` in a sketch silently broke the drawing. It is now reported as `E_SHADOWED`.

## 0.12.0

*Model: Claude Opus 5.6*

HDR panoramas: `loadHDR()` for `.hdr` and `.exr`, `Grafika.parseHDR()`, and GGX-filtered reflections. Fixed a thin line at the poles of every environment.

## 0.11.0

Texture mapping on par with the three.js basics: `textureMaps()`, `textureMapping()`, `textureTransform()`, `textureWrap()`, `textureFilter()`, per-face textures, cube maps, refraction, and `toImage()`. GLB files now respect their wrap modes, filters, second UV set, and UV rotation, so some models look different, and correct.

## 0.10.0

3D on WebGPU, GLSL to WGSL translation, and shader checks without a GPU.

## 0.9.0

GLB animation, skins, and morph targets; `createShader()`; `loadFont()` and `textPoints()`; gradients on text; `saveVideo()`; `loadPixels()`.

## 0.8.0

3D: `material()`, `environment()`, `hemisphereLight()`, `fog()`, `toneMapping()`, automatic instancing, GLB/glTF, `extrude()`, `lathe()`, `tube()`, `line3D()`, `text3D()`, `sprite()`, `pick()`. 2D: `clip()`, `filter()`, SVG export.

## 0.7.0

`shadows()`, `spotLight()`, `textureRepeat()`, `normalMap()`, `createMesh()`, `loadModel()`, `strokeDash()`, and text boxes. Isolation of sketches in the command line tool.

## 0.6.0

Correct fills for every polygon, curves, holes, gradients, blend modes, and antialiasing on WebGPU.

## 0.5.0

`Grafika.run()`, diagnostics with codes and hints, declared `params`, and the command line tool.

## 0.1.0 - 0.4.1

The first versions: 2D and 3D on WebGL2, `text()`, 2D on WebGPU, persistent canvas, and `createGraphics()`.
