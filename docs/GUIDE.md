# grafika.js guide

A creative coding library for 2D and 3D. Both modes run on **WebGL2** (default) and **WebGPU**. The API is as easy as p5.js, while every drawing goes through the GPU in as few draw calls as possible.

**Contents:** [Install](#1-install) · [First sketch](#2-first-sketch) · [Color](#3-color) · [2D shapes](#4-2d-shapes) · [Transforms](#5-transforms) · [3D](#6-3d) · [Text](#7-text) · [Images](#8-images-in-2d) · [Persistent canvas and layers](#9-persistent-canvas-and-layers) · [Math](#10-math) · [Input](#11-input-and-events) · [Loop, export, and print](#12-loop-export-and-print) · [WebGPU](#13-webgpu) · [Performance](#14-performance) · [Automation and AI agents](#15-automation-and-ai-agents)

The complete, always current list of methods comes from the code itself: `npx grafika-agent api`, or `Grafika.api()` in the console.

## 1. Install

One file, no dependencies:

```html
<script src="grafika.js"></script>
```

With npm:

```bash
npm install grafika.js
```

```text
import Grafika from 'grafika.js';          // ES module
const Grafika = require('grafika.js');     // CommonJS
```

## 2. First sketch

A sketch is an object with `setup()` and `draw()`. Everything is called through `this`:

```html
<script src="grafika.js"></script>
<script>
Grafika.sketch({
  setup() {
    this.createCanvas(600, 400);
  },
  draw() {
    this.background('#101018');
    this.fill('#ff5522');
    this.noStroke();
    this.circle(this.mouseX, this.mouseY, 60);
  }
});
</script>
```

Prefer p5.js style without `this`? Use global mode:

```js
Grafika.sketch({
  setup() { createCanvas(600, 400); },
  draw() {
    background(20);
    fill(255, 200, 0);
    circle(mouseX, mouseY, 60);
  }
}, { global: true });
```

`setup` and `draw` cannot be arrow functions, because `this` would not be the sketch. If you like arrow functions, use the argument: `draw: (g) => g.circle(10, 10, 5)`.

Options, the second argument of `Grafika.sketch(def, opts)`:

| Option | Value | Meaning |
|---|---|---|
| `global` | boolean | Expose every function as a global |
| `backend` | `'auto'`, `'webgl'`, `'webgpu'` | Rendering backend (default WebGL2) |
| `canvas` | `<canvas>` | Use an existing canvas |
| `parent` | selector or element | Where to put the canvas (default `<body>`) |
| `pixelDensity` | number | Starting density (default `devicePixelRatio`, at most 2) |
| `antialias` | boolean | 4x antialiasing (default on) |
| `params` | object | Values for the params the sketch declares ([section 15](#15-automation-and-ai-agents)) |
| `svg` | boolean | Record shapes for `saveSVG()` |
| `strict` | boolean | Stop at the first `E_*` error |

In the shorter examples below, functions are written without `this.` as in global mode.

## 3. Color

Every color function accepts the same formats, with values 0-255:

```js
fill(200);                  // gray
fill(200, 128);             // gray + alpha
fill(255, 80, 40);          // r, g, b
fill(255, 80, 40, 180);     // r, g, b, a
fill('#ff5028');            // hex, also '#f52' and '#ff5028cc'
fill('#f52', 120);          // hex + alpha
fill('tomato');             // CSS color names
fill('hsl(210, 80%, 50%)'); // hsl()/rgb(), instead of colorMode(HSB)
```

`color(...)` returns `[r, g, b, a]`, and `lerpColor(c1, c2, t)` interpolates two colors.

### Gradients and blend modes

```js
fill(linearGradient(0, 0, 0, height, ['#2b2d5b', 'tomato', 'gold']));
rect(0, 0, width, height);
fill(linearGradient(0, 0, 200, 0, [[0, 'navy'], [0.2, 'gold'], [1, 'tomato']]));  // positions 0..1
rect(0, 0, 200, 50);
stroke(radialGradient(100, 100, 80, ['#ffffff', '#ffffff00']));                   // works for lines too
circle(100, 100, 120);
blendMode(ADD);   // BLEND (normal) | ADD | MULTIPLY | SCREEN | ERASE
circle(140, 100, 80);
blendMode(BLEND);
```

Gradient coordinates follow the transform that is active when the shape is drawn. Gradients work for shapes, lines, and text, not for 3D primitives. `MULTIPLY` needs an opaque background; `ERASE` is only useful inside a `createGraphics()` buffer.

## 4. 2D shapes

```text
point(x, y)
line(x1, y1, x2, y2)
rect(x, y, w, h)          rect(x, y, w, h, 12)            rounded corners; four values = one per corner
square(x, y, s)
circle(x, y, d)           ellipse(x, y, w, h)             DIAMETER, from the center
triangle(x1, y1, x2, y2, x3, y3)
quad(x1, y1, ..., x4, y4)
arc(x, y, w, h, start, stop, mode)                        radians, clockwise; mode: PIE | CHORD | OPEN
bezier(x1, y1, x2, y2, x3, y3, x4, y4)
polygon(x, y, radius, sides)                              RADIUS
```

Style: `fill()`, `noFill()`, `stroke()`, `noStroke()`, `strokeWeight(w)`, `strokeCap(ROUND | SQUARE | PROJECT)`, `strokeJoin(MITER | BEVEL | ROUND)`, and `strokeDash(dash, gap)`. A black 1 px stroke is on by default, as in p5.js. Style persists between frames.

Strokes are built without overlapping triangles, so semi-transparent lines have no dark spots at the joins. Curves are subdivided by their size on screen, so they stay smooth at print size.

### Free shapes, curves, and holes

```js
beginShape();
vertex(20, 100);
bezierVertex(20, 0, 180, 0, 180, 100);   // cubic curve from the last point
quadraticVertex(100, 200, 20, 100);      // quadratic curve
beginContour();                          // a hole, in any winding
vertex(80, 60); vertex(120, 60); vertex(100, 90);
endContour();
endShape('close');                       // 'close' also closes the outline
```

Concave shapes, holes, and self-intersecting shapes (nonzero rule, as in Canvas2D) all fill correctly. `curveVertex(x, y)` makes a smooth curve through its points; it needs at least four, and the first and last are only controls, so repeat both.

### Clip and filter

```js
push();
clip(() => circle(100, 100, 150));     // what follows only shows inside the circle
fill('tomato');
rect(0, 0, 200, 160);
pop();                                 // the clip ends with pop()
filter('blur', 6);                     // process everything drawn so far; an edge fades over about 2.5 x 6 pixels
```

Filters: `blur`, `bloom`, `gray`, `invert`, `threshold`, `posterize`, `brightness`, `contrast`, `saturate`, `grain`, `vignette`, `pixelate`, or your own [shader](#custom-shaders). To process a single layer, call it on a `createGraphics()` buffer.

## 5. Transforms

```js
push();                    // save transform + style
translate(100, 100);
rotate(PI / 6);            // radians
scale(1.5);
rect(-20, -20, 40, 40);
pop();                     // restore
```

A typical generative grid:

```js
Grafika.sketch({
  setup() { this.createCanvas(600, 800); this.noLoop(); },
  draw() {
    this.background('#0e0e12');
    const cols = 12, rows = 16, cw = this.width / cols, ch = this.height / rows;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      this.push();
      this.translate(i * cw + cw / 2, j * ch + ch / 2);
      this.rotate(this.noise(i * 0.3, j * 0.3) * this.TWO_PI);
      this.stroke('#e8e3d5');
      this.strokeWeight(3);
      this.line(-cw / 2, 0, cw / 2, 0);
      this.pop();
    }
  }
});
```

## 6. 3D

Pass `'3d'` as the third argument of `createCanvas`. The origin is in the **center** of the canvas, Y points **up**, and units are pixels at `z = 0` with the default camera (see [Camera](#camera)).

```js
Grafika.sketch({
  setup() {
    this.createCanvas(800, 600, '3d');
  },
  draw() {
    this.background('#14141c');
    this.orbitControl();                       // drag = rotate, scroll = zoom

    this.ambientLight(60);
    this.directionalLight(255, 240, 220, -0.5, -1, -0.6);
    this.pointLight('#44aaff', 300, 200, 300);

    this.noStroke();
    this.fill('#ff6633');
    this.rotateY(this.frameCount * 0.01);
    this.box(150);

    this.push();
    this.translate(250, 0, 0);
    this.fill('#ffd24d');
    this.shininess(64);
    this.sphere(80);
    this.pop();
  }
});
```

**Primitives:** `box(w, h, d)`, `sphere(r, detail)`, `plane(w, h)`, `torus(r, tube)`, `cylinder(r, h)`, `cone(r, h)`, `ellipsoid(rx, ry, rz)`, `capsule(r, h)`, `disc(r, inner)`, `polyhedron(4 | 8 | 12 | 20, r)`, `torusKnot(r, tube, p, q)`.

Thousands of objects with the same geometry and material merge into one draw call automatically. There is no manual instancing.

### Lights and shadows

Lights reset every frame, so call them in `draw()`:

```text
ambientLight(color)
directionalLight(r, g, b, dx, dy, dz)      or directionalLight('#hex', dx, dy, dz)      max 4
pointLight(r, g, b, x, y, z)                                                            max 8 point + spot
spotLight(r, g, b, x, y, z, dx, dy, dz, angle, softness)      angle = half the opening, in radians
hemisphereLight(sky, ground)
lights()                                   a quick preset
```

```js
directionalLight(255, 240, 220, -0.7, -1.1, -0.5);
shadows({ softness: 2, strength: 0.8 });     // all options are optional
castShadow(false);                           // the next objects cast no shadow
box(80);
```

Everything casts shadows except `plane()` and `disc()`, which are usually floors; `castShadow(true)` changes that. The shadow map is fitted to the objects that cast shadows, so a huge floor does not reduce sharpness. Up to three spot lights cast shadows too. For one point light, add `shadows({ point: true })`.

### Camera

`camera(ex, ey, ez, cx, cy, cz)` sets the eye and the target, `perspective(fov)` and `ortho()` the projection.

The default camera has a field of view of 60 degrees and stands at `(0, 0, height / 2 / tan(30°))`, which is about `0.866 * height` (346 for a canvas 400 high). From there, one unit at `z = 0` is exactly one pixel. Closer objects look larger, and moving the camera away makes everything smaller: at twice the distance, half the size. `ortho()` without arguments shows exactly the canvas size, `-width / 2` to `width / 2` and `-height / 2` to `height / 2`, so one unit is one pixel at every depth.

`orbitControl()` starts from the `camera()` you set in `setup()`.

### Materials and atmosphere

```js
toneMapping('aces');                              // linear light + a film look
environment('studio');                            // studio | day | sunset | night, a 2:1 image, or loadHDR()
fill('#ffd27a'); material({ roughness: 0.2, metalness: 1 }); sphere(80);
material(null);                                   // back to the default material
hemisphereLight('#bcd7ff', '#4a3b2a');
fog('#8d93a0', 400, 1500);
filter('bloom', 0.5);                             // post-processing, at the end of draw()
```

Without `environment()` or `hemisphereLight()`, metal looks dark because there is nothing to reflect. For the same colors as the three.js default, use `toneMapping('linear')`. `material({ refraction: 1, ior: 1.5 })` gives glass; it refracts the environment, not other objects.

`material()`, `environment()`, `fog()`, and `toneMapping()` persist, so calling them once in `setup()` is enough.

### HDR panoramas

An ordinary image stops at white. An HDR panorama stores the real brightness, such as a sun thousands of times brighter than the sky, so reflections and light directions look far more convincing.

```js
Grafika.sketch({
  async setup() {
    this.createCanvas(900, 560, '3d');
    this.sky = await this.loadHDR('venice_sunset_512.hdr');   // .hdr or .exr
  },
  draw() {
    this.toneMapping('aces', 0.9);                 // required for HDR; the second number is camera exposure
    this.environment(this.sky, { rotation: 1 });   // background, reflections, and ambient light at once
    this.noStroke(); this.fill('#ffcf7a');
    this.material({ metalness: 1, roughness: 0.15 });
    this.sphere(120);
  }
});
```

- **Files:** Radiance `.hdr`, and scanline OpenEXR `.exr` that is uncompressed or uses RLE, ZIPS, ZIP, or PIZ. PXR24, B44, DWA, and tiled EXR are rejected with a hint. Free CC0 panoramas: polyhaven.com.
- **Size:** 1K is enough for reflections, 2K-4K when the background is visible. `loadHDR(url, { size: 4096 })` raises the default limit of 2048. A 2K panorama uses about 22 MB of GPU memory, 4K about 90 MB.
- `{ background: false }` uses only its light.
- Panoramas do not cast shadows. Add a `directionalLight()` + `shadows()` in the direction of the sun.
- The middle of the image is in front of the default camera (-z). For the same direction as three.js, use `{ rotation: Math.PI / 2 }`.
- Pages opened through `file://` cannot fetch files. Use a local server, or `loadHDR(URL.createObjectURL(file))` with `<input type="file">`.

### Textures

```js
Grafika.sketch({
  async setup() {   // async setup is awaited before the first draw()
    this.createCanvas(800, 600, '3d');
    this.photo = await this.loadImage('photo.jpg');
  },
  draw() {
    this.background(10);
    this.lights();
    this.fill(255);                 // textures are multiplied by fill()
    this.texture(this.photo);
    this.textureRepeat(8);
    this.sphere(150);
    this.noTexture();
  }
});
```

Material maps use the same names as three.js:

```text
textureMaps({
  roughnessMap: scratches, metalnessMap: rust,
  aoMap: { image: crevices, channel: 1 },                        // uses uvs2
  alphaMap: { image: net, repeat: [4, 2] }, alphaTest: 0.5,      // cuts holes, in the shadow too
  displacementMap: heights, displacementScale: 20                // needs detail: plane(400, 400, 128)
});
sphere(80, 128);
textureMaps(null);

texture(cloth); textureMapping('box', { size: 60 }); mesh(statue);          // triplanar, no UVs needed
textureTransform({ repeat: [2, 1], offset: [0.1, 0], rotation: PI / 4, center: 0.5 });
textureWrap('mirror', 'clamp'); textureFilter('nearest');
texture([right, left, top, bottom, front, back]); box(100);                 // one image per face
texture([side, top, bottom]); cylinder(40, 90);
environment([px, nx, py, ny, pz, nz]);                                      // cube map
```

| Map | Channel | Content |
|---|---|---|
| `map` / `texture()` | RGBA | Color |
| `normalMap`, `normalScale` | RGB | Relief (OpenGL convention, green up) |
| `bumpMap`, `bumpScale` | R | Relief from a gray image; scale = height in px (default 5) |
| `displacementMap`, `displacementScale`, `displacementBias` | R | Really changes the shape; scale in px (default 10) |
| `roughnessMap`, `metalnessMap` | G, B | Multiplied by the `material()` values |
| `aoMap`, `aoMapIntensity` | R | Darkens ambient light only |
| `lightMap`, `lightMapIntensity` | RGB | Baked light |
| `emissiveMap` | RGB | Glowing parts; white when there is no `emissive()` |
| `alphaMap`, `alphaTest` | G | Transparent, or hard holes with `alphaTest` |
| `specularMap` | R | Specular strength |
| `matcap` | RGB | All shading from one sphere image; no lights needed |
| `gradientMap` | R | Toon shading: a gradient image, or a number 2..16 |

- A map is an image, or `{ image, repeat, offset, rotation, center, wrap, filter, channel }`. Maps without their own settings follow `textureRepeat()`/`textureTransform()`.
- One `textureMaps()` call replaces the whole set. `push()`/`pop()` restore everything.
- Image sources: `loadImage()`, `createGraphics()`, `<canvas>`, `<video>`, `ImageBitmap`, `ImageData`, or `{ data, width, height }`. After changing the content of your own canvas, call `updateImage()`.
- For a generated texture that no longer changes: `const t = pg.toImage(); pg.remove();`. Every `createGraphics()` uses one GPU context, and browsers allow about 16.
- `pick(x, y).uv` gives the 0..1 position in the texture, for painting directly on a surface.
- Height maps should be smooth and at least 512 px. Visible steps show up as thin lines; `pg.filter('blur', 3)` usually fixes that.

Differences from three.js: `lightMapIntensity: 1` here equals `Math.PI` in three.js, and `bumpScale`/`displacementScale` are in px like `box()`. Not available: KTX2, clearcoat/sheen/iridescence maps, and decals. Full example: `examples/materials.js`.

### Models and your own geometry

```js
Grafika.sketch({
  async setup() {
    this.createCanvas(800, 600, '3d');
    this.chair = await this.loadModel('chair.glb', { size: 200 });   // centered, longest side 200
    this.tri = this.createMesh({ positions: [0, 0, 0, 80, 0, 0, 0, 80, 0] });
    this.vase = this.lathe([[30, -60], [45, -20], [15, 30], [25, 60]]);                  // a revolved profile
    this.plate = this.extrude([[-40, -60], [40, -60], [40, 60], [-40, 60]], 25);         // a thickened 2D shape
    this.cable = this.tube([[-90, 0, 0], [-30, 60, 0], [30, -60, 0], [90, 0, 0]], 8);    // a tube through points
  },
  draw() { this.background(20); this.lights(); this.mesh(this.vase); }
});
```

Create meshes once in `setup()`, not every frame. `createMesh()` accepts `positions`, `indices`, `normals`, `uvs`, `uvs2`, and `colors`; normals are computed when missing. `loadModel()` reads `.glb`, `.gltf` (hierarchy, materials, textures, skins, morph targets, animation), and `.obj` (no materials). Draco, Meshopt, and KTX2 compression are not supported yet.

GLB animation:

```text
mesh(fox, { clip: 'Run', time: millis() / 1000 });                          // loops; loop: false plays once
mesh(fox, { clip: 'Walk', time: t, blend: { clip: 'Run', time: t, amount: 0.4 } });
mesh(face, { morph: [0.3, 1] });
```

`fox.clips` lists the available clips. The sketch decides the time, so one model can be drawn many times in different poses, and recordings are always identical. Poses are computed on the CPU: dozens of characters are fine, hundreds with different times are heavy.

### Custom shaders

Write a single GLSL function; lights, shadows, and fog are still handled.

```js
Grafika.sketch({
  setup() {
    this.createCanvas(800, 600, '3d');
    this.rock = this.createShader(`
      uniform float height;
      vec3 displace(vec3 p, vec3 n, vec2 uv) { return p + n * height * noise(p * 0.03 + time * 0.2); }
      void surface(inout Surface s) { s.color = mix(vec3(0.1, 0.2, 0.3), s.color, noise(s.position * 0.05)); s.roughness = 0.3; }`);
    this.film = this.createShader(`
      uniform float shift;
      vec4 effect(vec2 uv, vec4 color) { return vec4(tex(uv + vec2(shift, 0.0)).r, color.g, tex(uv - vec2(shift, 0.0)).b, 1.0); }`);
  },
  draw() {
    this.background(20); this.lights(); this.noStroke();
    this.shader(this.rock, { height: 40 }); this.sphere(120, 160); this.noShader();
    this.filter(this.film, { shift: 0.003 });                       // works in 2D too
  }
});
```

| Function | Used through | Purpose |
|---|---|---|
| `vec4 effect(vec2 uv, vec4 color)` | `filter(sh, {...})` | The whole canvas, 2D or 3D. `uv` (0,0) is top left; `tex(uv)` reads other pixels |
| `void surface(inout Surface s)` | `shader(sh, {...})` | Change `s.color`, `alpha`, `roughness`, `metalness`, `emission`, `normal`; read `position`, `view`, `uv` |
| `vec3 displace(vec3 p, vec3 n, vec2 uv)` | `shader(sh, {...})` | Return a new position, in the same units as `sphere(120)`; normals are recomputed |

Always available: `time` (seconds), `frame`, `resolution`, `mouse` (0..1), `rand(vec2)`, `noise(vec2)`, `noise(vec3)`. Uniforms accept numbers, arrays, CSS colors (`vec3`/`vec4`), or images (`sampler2D`). Mistakes appear as `E_SHADER` with your own line number. `displace` needs vertices: raise the second argument of `sphere()`.

### Lines, text, and picking

```js
stroke('white'); strokeWeight(2); line3D(0, 0, 0, 100, 80, 0);
wireframe(); box(80); wireframe(false);
textSize(24); text3D('Hello', 0, 120, 0, { billboard: true });
tag('chair'); box(50); tag(null);
const hit = pick(mouseX, mouseY);                // { index, tag, point, distance, uv } or null
```

In 3D, `stroke` only applies to `line3D()`, `path3D()`, and `wireframe()`.

## 7. Text

```js
fill('#e8e3d5');
textFont('Georgia');          // any CSS font, including loaded web fonts
textStyle('bold');            // 'normal' | 'bold' | 'italic' | 'bolditalic'
textSize(32);
textAlign(CENTER, CENTER);    // LEFT|CENTER|RIGHT, TOP|CENTER|BOTTOM|BASELINE
                              // CENTER uses the line height of the font; capitals alone sit slightly off center
text('Hello, grafika!', width / 2, height / 2);
```

- `text(str, x, y, w, h)` wraps words in a box; (x, y) is then the top left corner. Text that does not fit is reported as `W_TEXT_OVERFLOW`.
- `\n` starts a new line; `textLeading(px)` sets the spacing (default `textSize * 1.25`).
- `textWidth(str)`, `textAscent()`, and `textDescent()` measure.
- Text stays sharp when scaled. Every `text()` call costs about one draw call per line, so render thousands of static labels once and call `noLoop()`.

### Letters as shapes

```js
Grafika.sketch({
  async setup() {
    this.createCanvas(600, 300);
    this.font = await this.loadFont('CrimsonText-Bold.ttf');
    this.noLoop();
  },
  draw() {
    this.background('white');
    this.textFont(this.font); this.textSize(160);
    for (const p of this.textPoints('form', 40, 200, 3)) {     // a point every 3 px on the outlines
      this.line(p.x, p.y, p.x + Math.cos(p.angle) * 10, p.y + Math.sin(p.angle) * 10);
    }
  }
});
```

`textPoints()` and text-to-curves in SVG need a `.ttf` or `.woff` font in the `normal` style. `.otf` and `.woff2` can write text but have no outlines. Full example: `examples/lettering.js`.

## 8. Images in 2D

```js
Grafika.sketch({
  async setup() {
    this.createCanvas(600, 400);
    this.logo = await this.loadImage('logo.png');
  },
  draw() {
    this.background(255);
    this.image(this.logo, 50, 50, 200);       // height follows the proportions
    this.tint(255, 128);                      // half transparent
    this.image(this.logo, 300, 50, 200);
    this.noTint();
  }
});
```

`image()` also accepts `<img>`, `<canvas>`, `<video>`, and `ImageBitmap`. `image(img, x, y, w, h, sx, sy, sw, sh)` draws a crop, such as one cell of a sprite sheet.

**Pixels:** `loadPixels()` fills `this.pixels` (RGBA 0-255, top row first, row width = `width * pixelDensity`); change it, then call `updatePixels()`. Copying the whole canvas back from the GPU is expensive, so use `filter()` or a shader for effects on every frame.

## 9. Persistent canvas and layers

The canvas is only cleared by `background()` or `clear()`. Call `background()` once in `setup()`, and every frame accumulates on top of the last one:

```js
Grafika.sketch({
  setup() {
    this.createCanvas(800, 800);
    this.background('#0d0d12');          // only once
    this.px = 400; this.py = 400;
  },
  draw() {
    const a = this.noise(this.px * 0.004, this.py * 0.004) * this.TWO_PI * 2;
    const nx = this.px + Math.cos(a) * 2, ny = this.py + Math.sin(a) * 2;
    this.stroke(233, 228, 214, 40);      // low alpha: strokes build up softly
    this.line(this.px, this.py, nx, ny);
    this.px = nx; this.py = ny;
  }
});
```

For fading trails, draw a semi-transparent rectangle over the canvas instead of calling `background()`; `background()` with alpha always clears completely.

`createGraphics(w, h)` creates a separate layer, transparent by default, with all the drawing methods:

```js
Grafika.sketch({
  setup() {
    this.createCanvas(800, 600);
    this.layer = this.createGraphics(800, 600);
  },
  draw() {
    this.background('#101018');
    const pg = this.layer;
    pg.noStroke();
    pg.fill(255, 120, 60, 30);
    pg.circle(this.mouseX, this.mouseY, 40);   // the layer accumulates, the main canvas does not
    this.image(pg, 0, 0);
  }
});
```

- Show it with `image()`, use it as a 3D texture with `texture()`, or save it with `pg.save()`.
- Buffer transforms are not reset between frames: wrap them in `pg.push()`/`pg.pop()`.
- `createGraphics(w, h, '3d')` gives a 3D buffer with its own lights and camera.
- Every buffer uses its own WebGL context, and browsers allow about 16. Call `pg.remove()` when you are done.

## 10. Math

```text
random()  random(max)  random(min, max)  random(array)      randomGaussian(mean, sd)   shuffle(array)
randomSeed(n)                                                deterministic: the same seed, the same work
noise(x)  noise(x, y)  noise(x, y, z)                        Perlin noise, 0..1        noiseSeed(n)
map(v, a1, a2, b1, b2, clamp)   lerp(a, b, t)   constrain(v, lo, hi)
dist(x1, y1, x2, y2)   dist(x1, y1, z1, x2, y2, z2)   radians(deg)   degrees(rad)
```

`noise()` is exactly 0.5 at integer coordinates, so use a scale: `noise(i * 0.2, j * 0.2)`. Constants: `PI`, `TWO_PI`, `TAU`, `HALF_PI`, `QUARTER_PI`.

## 11. Input and events

Properties: `mouseX`, `mouseY`, `pmouseX`, `pmouseY`, `mouseIsPressed`, `mouseButton`, `key`, `keyIsPressed`, `frameCount`, `deltaTime`, `width`, `height`.

Optional handlers in the sketch: `mousePressed`, `mouseReleased`, `mouseMoved`, `mouseDragged`, `mouseWheel` (read `wheelDelta`), `doubleClicked`, `keyPressed`, `keyReleased`, `windowResized`. Touch works through the same handlers. `keyIsDown('ArrowLeft')` supports several keys at once.

## 12. Loop, export, and print

```text
noLoop()  loop()  redraw()        redraw() is synchronous: it draws and renders before it returns
frameRate(30)  pixelDensity(1)
save('work.png')                  outside draw() it saves immediately
save('work.png', { dpi: 300 })    writes the print resolution into the file
```

`dpi` does not change the pixels; it tells print software how large the image is. A 5925 x 7755 px work at 300 dpi prints at about 50 x 66 cm.

### Batch export

```js
Grafika.sketch({
  setup() {
    this.createCanvas(1000, 1000);
    this.noLoop();
    this.palettes = [['#f3efe6', '#1d3557'], ['#101018', '#ff7a4d'], ['#e9f5db', '#6a994e']];
    this.pal = this.palettes[0]; this.flag = true; this.seed = 1000;
  },
  draw() {
    const [bg, ink] = this.pal;
    this.background(bg);                 // required: variations must not accumulate
    this.randomSeed(this.seed); this.noiseSeed(this.seed);
    this.fill(ink); this.circle(this.random(1000), 500, this.flag ? 400 : 200);
  },
  keyPressed() {
    if (this.key !== 'b') return;
    let n = 0;
    for (const pal of this.palettes) for (const flag of [true, false]) {
      this.pal = pal; this.flag = flag; this.seed = 1000 + n;
      this.redraw();                     // render this variation now
      this.save('work-' + String(n++).padStart(3, '0') + '.png', { dpi: 300 });
    }
  }
});
```

Browsers ask once for permission to download several files. The command line version of this is `npx grafika-agent batch` ([section 15](#15-automation-and-ai-agents)).

### Works larger than the screen

Draw into a full resolution buffer and show a small preview:

```js
Grafika.sketch({
  setup() {
    this.createCanvas(593, 776);              // preview at 1/10 scale
    this.art = this.createGraphics(5925, 7755, '2d', { pixelDensity: 1, antialias: false });
    this.noLoop();
  },
  draw() {
    const pg = this.art;
    pg.background('#f3efe6');
    pg.circle(2960, 3870, 3000);
    this.background(20);
    this.image(pg, 0, 0, this.width, this.height);
  },
  keyPressed() {
    if (this.key === 's') this.art.save('work.png', { dpi: 300 });
  }
});
```

The fourth argument matters: without `pixelDensity: 1` the buffer inherits the screen density, and `antialias: false` saves a lot of GPU memory. The largest canvas depends on the device, usually 8192 or 16384 px per side. When a canvas is too large you get `E_CANVAS_SIZE` with the limit of your device. 2D works have no size limit as SVG.

### SVG

```js
Grafika.sketch({
  setup() { this.createCanvas(400, 400); this.noLoop(); },
  draw() { this.background('white'); this.circle(200, 200, 300); },
  keyPressed() { this.saveSVG('work.svg'); }
}, { svg: true });
```

Curves, gradients, clips, dashed lines, blend modes, text, and `createGraphics()` buffers stay vectors; images are embedded as PNG. Filters and `ERASE` are not included. Text becomes curves when its font comes from `loadFont()`; otherwise the same font must be installed where the file is opened.

### Video

```text
keyPressed() { if (this.key === 'v') this.saveVideo('work.webm', { seconds: 8, fps: 30 }); }
```

The sketch runs again from the start in the background, frame by frame, so no frame is dropped however heavy it is. Mouse interaction is not recorded. This needs a browser with WebCodecs. For MP4, GIF, or a PNG sequence, use the command line.

## 13. WebGPU

```text
Grafika.sketch(def, { backend: 'webgpu' });
```

- All of 2D and 3D works, with the same sketch code and the same pictures; `test/visual.mjs` compares both backends pixel by pixel.
- **Shaders are still written in GLSL.** grafika.js translates them to WGSL. Not translatable yet: `switch`, `#if`, `inverse()`, `++` inside an expression, and a few rare functions. Such sketches move to WebGL2 with a `W_BACKEND_FALLBACK` warning, and the picture is still correct.
- The same fallback happens when WebGPU is missing, the canvas exceeds the device limit, or the device is lost repeatedly.
- `get()`, `loadPixels()`, and `updatePixels()` are not available on the main WebGPU canvas. Use a `createGraphics()` buffer or a shader.
- WebGL2 is the default because more browsers support it. Check support with `Grafika.webgpuSupported()`.

## 14. Performance

- **2D:** all shapes of a frame are collected and sent in as few draw calls as possible, usually one. Text, images, and blend mode changes split the batch.
- **3D:** objects with the same geometry and material are instanced automatically. Create meshes, shaders, and textures in `setup()`.
- **Phones:** keep small objects simple, e.g. `sphere(18, 12)` instead of `sphere(18, 32)`. Triangles smaller than a pixel are the most expensive kind. `pixelDensity(1)` and `{ antialias: false }` help too.
- **Windows with heavy 3D:** try `{ backend: 'webgpu' }`.
- `Grafika.run()` and `inspect()` tell you what a frame contains. Open `benchmark.html` to measure your own device.

## 15. Automation and AI agents

This section is just as useful for tests, CI, and batch work. Short rules for agents are in [AGENTS.md](../AGENTS.md).

### Declared parameters

```js
Grafika.sketch({
  params: {
    columns: { type: 'int', min: 4, max: 40, default: 14, description: 'Grid columns' },
    palette: { type: 'choice', options: ['sunset', 'sea'] },
    lines: true                                   // short form: the type comes from the default
  },
  setup() { this.createCanvas(600, 600); this.noLoop(); },
  draw()  { this.background('white'); this.circle(300, 300, this.params.columns * 10); }
}, { params: { columns: 20 } });
```

Types: `number`, `int`, `boolean`, `choice`, `color`, `string`. Wrong values are reported as `E_PARAM`. Change them while running with `setParams({ columns: 8 })`; `setup()` is not repeated.

### Run once and read the report

```text
const r = await Grafika.run(def, { frames: 10, seed: 7, params: { columns: 8 } });
r.ok            // false when there is an error or an E_* diagnostic
r.error         // { code, message, hint, at, phase } or null
r.diagnostics   // [{ severity, code, api, message, hint, at, frame, count }]
r.scene         // the last frame: counts per shape, bounding boxes, what is off canvas
r.pixels        // blank, coverage, contentBBox, dominant colors, hash (null in Node)
```

`run()` uses virtual time and a seeded `Math.random`, so the same seed gives the same result on the same machine and browser. `Date`, `performance.now()`, and network data are not controlled. In Node only the scene is recorded; text sizes and loaded files are approximations, listed in `r.approximations`.

### Command line

```bash
npx grafika-agent check  sketch.js                          # Node only, no browser
npx grafika-agent render sketch.js --out result.png --seed 7 --dpi 300
npx grafika-agent batch  sketch.js --seeds 1..8 --vary palette=sunset,sea --out variations
npx grafika-agent render sketch.js --baseline reference.png # visual regression test
npx grafika-agent svg    sketch.js --out work.svg
npx grafika-agent video  sketch.js --seconds 8 --out work.mp4   # .webm, .mp4, .gif, or a PNG folder
npx grafika-agent strip  sketch.js --frames 1,30,60,120     # an animation in one image
npx grafika-agent check  sketch.js --at 320,150             # which shapes are at this point
```

From a clone of the repository, use `node grafika-agent.mjs` instead of `npx grafika-agent`. `render`, `batch`, `strip`, and `video` need Playwright (`npm i -D playwright && npx playwright install chromium`). MP4 and GIF also need ffmpeg.

**Isolation.** Sketches run as untrusted code. `check` uses a separate process without environment variables, network, or file access beyond `.js` modules in the sketch folder. The browser commands block all outside network access and never serve hidden files such as `.env`. `--trust` turns this off, for your own sketches that need npm packages or online data. The isolation has several layers but is not a virtual machine; run truly suspicious code in a container. On an ordinary web page, a sketch has the same rights as any other script.

### Diagnostics

Common mistakes do not end in a silent blank canvas. Each problem is printed once in the console, with a hint and the line in your sketch. Codes starting with `E_` mean the result is wrong, `W_` means it is suspicious. When `setup()` or `draw()` throws, the loop stops and the message appears below the canvas.
