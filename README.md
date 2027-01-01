# grafika.js

[![CI](https://github.com/agylardi/grafika.js/actions/workflows/ci.yml/badge.svg)](https://github.com/agylardi/grafika.js/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A creative coding library for 2D and 3D on WebGL2 and WebGPU. As easy as p5.js, with materials, shadows, HDR lighting, and models in the spirit of three.js, in a single file without dependencies.

![A twisted gold ring, a glass ball, and colored spheres lit by one HDR photo](docs/images/sunset.jpg)

```html
<script src="grafika.js"></script>
<script>
Grafika.sketch({
  setup() { this.createCanvas(800, 600, '3d'); this.environment('studio'); this.toneMapping('aces'); },
  draw() {
    this.background('#14141c');
    this.orbitControl();
    this.noStroke(); this.fill('#ffcf7a');
    this.material({ metalness: 1, roughness: 0.2 });
    this.torusKnot(120, 34);
  }
});
</script>
```

## What it does

- **2D:** shapes, curves, holes, gradients, blend modes, clipping, filters, text, and letters as shapes, batched into very few draw calls.
- **3D:** realistic materials, 13 kinds of texture maps, shadows, HDR panoramas, glTF/GLB models with animation, custom shaders, and picking.
- **Print and export:** large canvases, PNG with dpi, true vector SVG, and frame-exact video.
- **Two backends, one picture:** WebGL2 by default, WebGPU with one option. Shaders are written once, in GLSL.
- **Made for people and AI agents:** every mistake is reported with a code, a hint, and a line number, and a command line tool checks sketches without a browser.

## Install

```bash
npm install grafika.js
```

Or copy `grafika.js` next to your page and use the `<script>` tag above. To see the demos, clone the repository and open `demo.html`.

## Check a sketch without a browser

After `npm install grafika.js`, in the same folder:

```bash
npx grafika-agent check sketch.js                       # errors, warnings, what is on the canvas
npx grafika-agent render sketch.js --out work.png       # needs Playwright
npx grafika-agent batch sketch.js --seeds 1..8 --vary palette=sunset,sea
```

```text
"code": "E_UNKNOWN_API",
"message": "this.rectMode is not a function",
"hint": "There is no rectMode(). A centered rect: rect(x - w/2, y - h/2, w, h).",
"at": "sketch.js:4:10"
```

## Documentation

| | |
|---|---|
| [Guide](docs/GUIDE.md) | Everything, with examples |
| [AGENTS.md](AGENTS.md) | Workflow, pitfalls, and diagnostic codes for AI agents |
| [Examples](examples) | Nine complete sketches |
| [Roadmap](docs/ROADMAP.md) | What comes next, up to 3.0 |
| [Changelog](CHANGELOG.md) | What changed, and which AI model wrote it |
| [Releasing](RELEASING.md) | The fixed procedure for every release |
| [Contributing](CONTRIBUTING.md) | How to work on the library |

## How this library is made and tested

grafika.js is **entirely vibe-coded**. Agyl Ardi Rahmadi directs the project, decides what to build, and tries it on real devices; all of the code, tests, and documentation are written by Claude, Anthropic's AI, with models from Claude Opus 5.5 on. The [changelog](CHANGELOG.md) names the model per version.

Every release has to pass the same [release procedure](RELEASING.md):

| Test | What it checks |
|---|---|
| Unit and command line tests | More than 270 checks of the API, error messages, file formats, and the isolation of untrusted sketches |
| Pixel tests, WebGL2 and WebGPU | 2D against the browser's own Canvas2D, 3D against calculated values, and both backends against each other |
| Fuzzing | Wrong arguments for every method, and damaged images, models, fonts, and shaders |
| Documentation, demos, and package | Every example in the guide runs, the demo page opens over HTTP, and the npm package installs in an empty project |
| Security review | The changes since the last release, against a written checklist |

These tests were written by the same AI that wrote the code, and there has been **no independent security audit**. Security has been considered throughout (see [SECURITY.md](SECURITY.md)), but no amount of testing proves that bugs or vulnerabilities are absent. As the [MIT license](LICENSE) says, the software comes as is, without warranty of any kind: **you use it at your own risk**.

## Browser support

Tested automatically in Chromium with WebGL2 and WebGPU, and by hand in Chrome on Windows (AMD Radeon R7) and Android (Adreno 506, WebGL2). In Firefox 162 on the same Windows laptop, WebGL2 passes every picture check. WebGPU does not: every picture came back black there, and the cause is still being investigated. grafika.js uses WebGL2 unless you ask for `backend: 'webgpu'`, so sketches work in Firefox without any change. Safari has not been verified: it supports WebGL2 and is expected to work, but no Apple device was available. Open `benchmark.html` in your browser to check it and measure its speed; reports are very welcome as issues.

## License

[MIT](LICENSE) © Agyl Ardi Rahmadi. The font in `examples/` is Crimson Text (SIL Open Font License), and the panorama is "Venice Sunset" by Greg Zaal, Poly Haven (CC0).
