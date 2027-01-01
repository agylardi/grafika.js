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
| [Changelog](CHANGELOG.md) | What changed |
| [Contributing](CONTRIBUTING.md) | How to work on the library |

## Browser support

Tested automatically in Chromium with WebGL2 and WebGPU, and by hand in Chrome on Windows (AMD Radeon R7) and Android (Adreno 506, WebGL2). Firefox and Safari support WebGL2 and are expected to work, but have not been verified yet. Open `benchmark.html` in your browser to check it and measure its speed; reports are very welcome as issues.

## License

[MIT](LICENSE) © Agyl Ardi Rahmadi. The font in `examples/` is Crimson Text (SIL Open Font License), and the panorama is "Venice Sunset" by Greg Zaal, Poly Haven (CC0).
