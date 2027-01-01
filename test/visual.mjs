// Compare grafika.js with the browser's Canvas2D, pixel by pixel, on WebGL2 and WebGPU.
// Run: node test/visual.mjs   (needs Playwright + Chromium)
import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import http from 'node:http';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let pw; for (const r of [ROOT, execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim()]) { try { pw = createRequire(path.join(r, 'x.js'))('playwright'); break; } catch { try { pw = createRequire(import.meta.url)(path.join(r, 'playwright')); break; } catch { /* continue */ } } }
if (!pw) { console.log('Playwright is missing, skipped'); process.exit(0); }
const page$ = async (mode) => {
  const backend = mode === 'svg' ? 'webgl' : mode, skip = mode === 'svg' ? /^erase|moire|^filter/ : /^$/;
  const P = Math.PI, out = [];
  const src = document.createElement('canvas'); src.width = src.height = 40;
  { const x = src.getContext('2d'); [['#d33', 0, 0], ['#3a3', 20, 0], ['#33d', 0, 20], ['#dd3', 20, 20]].forEach(([c, a, b]) => { x.fillStyle = c; x.fillRect(a, b, 20, 20); }); }
  // [name, sketch, Canvas2D reference, max % of different pixels (AA edges), color difference threshold]
  const lin = (x, a, s) => { const g = x.createLinearGradient(...a); s.forEach(([t, c]) => g.addColorStop(t, c)); return g; };
  // Fraction of pixels outside the color range of their 3x3 neighborhood in the reference.
  const strays = (a, b, thr) => {
    const W = 200, px = k => { const q = document.createElement('canvas'); q.width = q.height = W; const x = q.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, W, W); x.drawImage(k, 0, 0, W, W); return x.getImageData(0, 0, W, W).data; }, A = px(a), B = px(b); let n = 0;
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) {
      let lo = 255, hi = 0; for (let j = Math.max(0, y - 1); j <= Math.min(W - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(W - 1, x + 1); i++) { const v = B[(j * W + i) * 4 + c]; if (v < lo) lo = v; if (v > hi) hi = v; }
      const v = A[(y * W + x) * 4 + c]; if (v < lo - thr || v > hi + thr) { n++; break; }
    }
    return n / (W * W);
  };
  const star = (n, k, r = 90) => Array.from({ length: n }, (_, i) => [100 + r * Math.sin(i * k * 2 * P / n), 100 - r * Math.cos(i * k * 2 * P / n)]);
  let s = 5; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  const acak = Array.from({ length: 25 }, (_, i) => Array.from({ length: 4 + i % 20 }, () => [rnd() * 200, rnd() * 200]));
  const poly = (g, p) => { g.beginShape(); p.forEach(q => g.vertex(...q)); g.endShape('close'); }, path2 = (x, p) => { x.beginPath(); p.forEach(q => x.lineTo(...q)); x.closePath(); };
  const T = [
    ...acak.map((p, i) => ['random polygon ' + i, g => { g.fill(0, 128); poly(g, p); }, x => { x.fillStyle = 'rgba(0,0,0,.502)'; path2(x, p); x.fill(); }]),
    ['tilted 7/3 star', g => { g.translate(100, 100); g.rotate(.3); g.scale(1, .7); g.translate(-100, -100); poly(g, star(7, 3)); }, x => { x.translate(100, 100); x.rotate(.3); x.scale(1, .7); x.translate(-100, -100); path2(x, star(7, 3)); x.fill(); }],
    ['600 chords (slices)', g => { g.fill(0, 128); poly(g, Array.from({ length: 600 }, (_, i) => [100 + 95 * Math.cos(i * 2.4), 100 + 95 * Math.sin(i * 3.7)])); }, x => { x.fillStyle = 'rgba(0,0,0,.502)'; path2(x, Array.from({ length: 600 }, (_, i) => [100 + 95 * Math.cos(i * 2.4), 100 + 95 * Math.sin(i * 3.7)])); x.fill(); }],
    ['two holes, opposite winding', g => { g.beginShape(); star(40, 1).forEach(q => g.vertex(...q)); g.beginContour(); [[60, 60], [90, 60], [90, 90], [60, 90]].forEach(q => g.vertex(...q)); g.endContour(); g.beginContour(); [[110, 110], [110, 150], [150, 150], [150, 110]].forEach(q => g.vertex(...q)); g.endContour(); g.endShape('close'); },
      x => { path2(x, star(40, 1)); x.rect(60, 60, 30, 30); x.rect(110, 110, 40, 40); x.fill('evenodd'); }],
    ['bezierVertex + quadraticVertex', g => { g.beginShape(); g.vertex(20, 100); g.bezierVertex(20, 0, 180, 0, 180, 100); g.quadraticVertex(150, 220, 100, 120); g.quadraticVertex(50, 220, 20, 100); g.endShape('close'); }, x => { x.moveTo(20, 100); x.bezierCurveTo(20, 0, 180, 0, 180, 100); x.quadraticCurveTo(150, 220, 100, 120); x.quadraticCurveTo(50, 220, 20, 100); x.fill(); }],
    ['looping bezier() line', g => { g.noFill(); g.stroke(0); g.strokeWeight(9); g.bezier(20, 180, 260, -60, -60, -60, 180, 180); }, x => { x.lineWidth = 9; x.moveTo(20, 180); x.bezierCurveTo(260, -60, -60, -60, 180, 180); x.stroke(); }],
    ['rounded rect', g => { g.rect(10, 10, 80, 60, 15); g.rect(110, 20, 70, 150, 0, 30, 5, 100); g.rect(90, 190, -70, -90, 12); }, x => { x.beginPath(); x.roundRect(10, 10, 80, 60, 15); x.roundRect(110, 20, 70, 150, [0, 30, 5, 35]); x.roundRect(20, 100, 70, 90, 12); x.fill(); }],
    ['dashed line', g => { g.noFill(); g.stroke(0); g.strokeWeight(8); g.strokeCap('square'); g.strokeDash(20, 9, 5); g.rect(30, 30, 140, 110); g.strokeDash(14, 14); g.line(10, 170, 190, 185); g.strokeDash(0); g.line(10, 10, 190, 10); }, x => { x.lineWidth = 8; x.lineCap = 'butt'; x.lineDashOffset = 5; x.setLineDash([20, 9]); x.strokeRect(30, 30, 140, 110); x.lineDashOffset = 0; x.setLineDash([14, 14]); x.beginPath(); x.moveTo(10, 170); x.lineTo(190, 185); x.stroke(); x.setLineDash([]); x.beginPath(); x.moveTo(10, 10); x.lineTo(190, 10); x.stroke(); }, 1.5],
    ['circular clip, then an intersection', g => { g.push(); g.clip(() => g.circle(90, 100, 130)); g.fill('#d33'); g.rect(0, 0, 200, 200); g.clip(() => { g.rect(100, 0, 100, 200); g.rect(60, 110, 60, 90); }); g.fill(0, 0, 255, 128); g.rect(0, 0, 200, 200); g.pop(); g.fill('#3a3'); g.rect(150, 150, 50, 50); },
      x => { x.save(); x.beginPath(); x.arc(90, 100, 65, 0, 7); x.clip(); x.fillStyle = '#d33'; x.fillRect(0, 0, 200, 200); x.beginPath(); x.rect(100, 0, 100, 200); x.rect(60, 110, 60, 90); x.clip(); x.fillStyle = 'rgba(0,0,255,.502)'; x.fillRect(0, 0, 200, 200); x.restore(); x.fillStyle = '#3a3'; x.fillRect(150, 150, 50, 50); }],
    ['clip on an image + transform', g => { g.translate(100, 100); g.rotate(.5); g.clip(() => g.rect(-50, -30, 100, 60)); g.image(src, -80, -80, 160, 160); }, x => { x.translate(100, 100); x.rotate(.5); x.beginPath(); x.rect(-50, -30, 100, 60); x.clip(); x.imageSmoothingEnabled = true; x.drawImage(src, -80, -80, 160, 160); }, 3],
    ['centered bold text', g => { g.textSize(36); g.textStyle('bold'); g.textAlign('center', 'baseline'); g.text('Ab <&> "c"', 100, 110); }, x => { x.font = 'bold 36px sans-serif'; x.textAlign = 'center'; x.fillText('Ab <&> "c"', 100, 110); }],
    ...[['blur', 6, 'blur(6px)', 3], ['blur', 45, 'blur(45px)', 3], ['gray', 1, 'grayscale(1)', 2], ['invert', 1, 'invert(1)', 1], ['contrast', 1.8, 'contrast(1.8)', 1.5], ['brightness', 1.3, null, 1.5]].map(([f, a, css, max]) => ['filter ' + f + ' ' + a, g => { const p = g.createGraphics(600, 600); p.noStroke(); p.background('#8a5'); p.fill('#d42'); p.rect(260, 240, 90, 120); p.fill('#24d'); p.circle(340, 330, 70); p.filter(f, a); g.image(p, -200, -200); },
      x => { const c = document.createElement('canvas'); c.width = c.height = 600; const k = c.getContext('2d'); k.fillStyle = '#8a5'; k.fillRect(0, 0, 600, 600); k.fillStyle = '#d42'; k.fillRect(260, 240, 90, 120); k.fillStyle = '#24d'; k.beginPath(); k.arc(340, 330, 35, 0, 7); k.fill();
        if (css) x.filter = css; else { const d = k.getImageData(0, 0, 600, 600); for (let i = 0; i < d.data.length; i++) if (i % 4 < 3) d.data[i] += 76.5; k.putImageData(d, 0, 0); } x.drawImage(c, -200, -200); }, max, 14]),
    ['arc passing 0', g => g.arc(100, 100, 160, 120, P * 1.7, P * .4), x => { x.moveTo(100, 100); x.ellipse(100, 100, 80, 60, 0, P * 1.7, P * .4); x.fill(); }],
    ['arc chord + outline', g => { g.fill(200); g.stroke(0); g.strokeWeight(6); g.arc(100, 100, 160, 160, 0, P * 1.3, g.CHORD); }, x => { x.arc(100, 100, 80, 0, P * 1.3); x.closePath(); x.fillStyle = 'rgb(200,200,200)'; x.fill(); x.lineWidth = 6; x.stroke(); }],
    ['straight gradient, 3 colors', g => { g.fill(g.linearGradient(40, 40, 160, 120, [[0, '#102040'], [.3, 'gold'], [1, 'tomato']])); g.rect(10, 10, 180, 180); }, x => { x.fillStyle = lin(x, [40, 40, 160, 120], [[0, '#102040'], [.3, 'gold'], [1, 'tomato']]); x.fillRect(10, 10, 180, 180); }, .1, 6],
    ['gradient inside a transform', g => { g.translate(100, 100); g.rotate(.7); g.scale(1.5, .8); g.fill(g.linearGradient(-50, 0, 50, 0, ['#fff', '#000'])); g.circle(0, 0, 100); }, x => { x.translate(100, 100); x.rotate(.7); x.scale(1.5, .8); x.fillStyle = lin(x, [-50, 0, 50, 0], [[0, '#fff'], [1, '#000']]); x.arc(0, 0, 50, 0, 7); x.fill(); }, .8, 8],
    ['radial gradient', g => { g.fill(g.radialGradient(80, 90, 70, ['#ffeeaa', '#aa3355', '#112233'])); g.rect(0, 0, 200, 200); }, x => { const q = x.createRadialGradient(80, 90, 0, 80, 90, 70); ['#ffeeaa', '#aa3355', '#112233'].forEach((c, i) => q.addColorStop(i / 2, c)); x.fillStyle = q; x.fillRect(0, 0, 200, 200); }, .1, 8],
    ['text with a gradient', g => { g.fill(g.linearGradient(20, 0, 180, 0, ['#e63946', '#ffb703', '#1d3557'])); g.textSize(60); g.textStyle('bold'); g.text('Agyl', 20, 110); }, x => { x.font = 'bold 60px sans-serif'; x.fillStyle = lin(x, [20, 0, 180, 0], [[0, '#e63946'], [.5, '#ffb703'], [1, '#1d3557']]); x.fillText('Agyl', 20, 110); }],
    ['text with a radial gradient, rotated', g => { g.translate(100, 100); g.rotate(.4); g.fill(g.radialGradient(0, 0, 80, ['#fb0', '#a0f'])); g.textSize(50); g.textAlign('center', 'baseline'); g.text('Halo', 0, 15); }, x => { x.translate(100, 100); x.rotate(.4); const q = x.createRadialGradient(0, 0, 0, 0, 0, 80); q.addColorStop(0, '#fb0'); q.addColorStop(1, '#a0f'); x.fillStyle = q; x.font = '50px sans-serif'; x.textAlign = 'center'; x.fillText('Halo', 0, 15); }],
    ['transparent gradient', g => { g.fill(g.linearGradient(0, 0, 200, 0, ['#ff0000', '#ff000000'])); g.rect(0, 0, 200, 200); }, x => { x.fillStyle = lin(x, [0, 0, 200, 0], [[0, '#ff0000'], [1, '#ff000000']]); x.fillRect(0, 0, 200, 200); }, .1, 6],
    ['gradient on a line', g => { g.noFill(); g.strokeWeight(20); g.stroke(g.linearGradient(20, 0, 180, 0, ['blue', 'red'])); g.line(30, 100, 170, 60); }, x => { x.lineWidth = 20; x.strokeStyle = lin(x, [20, 0, 180, 0], [[0, 'blue'], [1, 'red']]); x.moveTo(30, 100); x.lineTo(170, 60); x.stroke(); }, .3, 60],
    ...[['multiply', 'multiply'], ['screen', 'screen'], ['add', 'lighter']].map(([a, b]) => ['blend ' + a, g => { g.background('#8090a0'); g.blendMode(a); g.fill('#c04060'); g.rect(20, 20, 100, 100); g.fill('rgba(80,200,120,.5)'); g.rect(80, 80, 100, 100); g.blendMode('blend'); g.fill('#fff'); g.rect(0, 180, 20, 20); }, x => { x.fillStyle = '#8090a0'; x.fillRect(0, 0, 200, 200); x.globalCompositeOperation = b; x.fillStyle = '#c04060'; x.fillRect(20, 20, 100, 100); x.fillStyle = 'rgba(80,200,120,.5)'; x.fillRect(80, 80, 100, 100); x.globalCompositeOperation = 'source-over'; x.fillStyle = '#fff'; x.fillRect(0, 180, 20, 20); }, .1, 4]),
    ['erase in a buffer', g => { const p = g.createGraphics(200, 200); p.background('navy'); p.noStroke(); p.blendMode('erase'); p.circle(100, 100, 100); g.image(p, 0, 0); }, x => { x.fillStyle = 'navy'; x.beginPath(); x.rect(0, 0, 200, 200); x.moveTo(150, 100); x.arc(100, 100, 50, 0, 7); x.fill('evenodd'); }],
    ['image crop', g => { g.image(src, 20, 20, 80, 80, 20, 0, 20, 20); g.tint(255, 128); g.image(src, 110, 110, 80, 80); }, x => { x.imageSmoothingEnabled = false; x.drawImage(src, 20, 0, 20, 20, 20, 20, 80, 80); x.globalAlpha = .502; x.imageSmoothingEnabled = true; x.drawImage(src, 110, 110, 80, 80); }, 2.5],
    ['16x preview without moire', g => { const c = document.createElement('canvas'); c.width = c.height = 3200; const x = c.getContext('2d'); x.fillRect(0, 0, 3200, 3200); x.fillStyle = '#fff'; for (let i = 0; i < 3200; i += 3) x.fillRect(i, 0, 1, 3200); g.image(c, 0, 0, 200, 200); }, x => { x.fillStyle = 'rgb(85,85,85)'; x.fillRect(0, 0, 200, 200); }, .5, 12]
  ];
  for (const [name, sk, ref, max = 1.2, thr = 60] of T) {
    if (skip.test(name)) continue;
    const r = await Grafika.run({ setup() { this.createCanvas(200, 200); this.noLoop(); }, draw() { this.background(255); this.noStroke(); this.fill(0); sk(this); } }, { pixels: false, backend, svg: mode === 'svg' });
    const c = document.createElement('canvas'); c.width = c.height = 200; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 200, 200); x.fillStyle = '#000'; x.lineCap = 'round'; ref(x);
    let hasil = r.sketch.canvas;
    if (mode === 'svg' && !r.error) { const im = new Image(); im.src = URL.createObjectURL(new Blob([r.svg], { type: 'image/svg+xml' })); try { await im.decode(); } catch { out.push({ name, ok: false, err: 'invalid SVG', svg: r.svg.slice(0, 500) }); continue; }
      hasil = document.createElement('canvas'); hasil.width = hasil.height = 200; hasil.getContext('2d').drawImage(im, 0, 0, 200, 200); }
    const m = r.error ? null : Grafika.compare(hasil, c, { threshold: thr });
    // Browsers on other processors antialias edges a little differently. So a few more edge pixels are fine, as long as
    // every pixel stays within the colors around it in the reference: nothing may be missing, extra, or moved by over a pixel.
    const far = m ? strays(hasil, c, thr) * 100 : 100;
    out.push({ name, far: +far.toFixed(3), ok: !!m && m.mismatch * 100 <= max * 2.5 && far <= 0.05 && !r.diagnostics.length && r.backend.startsWith(backend), pct: m && +(m.mismatch * 100).toFixed(2), err: r.error?.message, d: r.diagnostics.map(d => d.message) });
    r.sketch.remove();
  }
  return out;
};
// 3D: there is no Canvas2D reference, so chosen pixels are compared with values computed beforehand.
const page3 = async () => {
  const out = [], P = Math.PI, near = (a, b, t = 6) => a.every((v, i) => Math.abs(v - b[i]) <= t);
  const kotak = (n, f) => { const c = document.createElement('canvas'); c.width = c.height = n; f(c.getContext('2d'), n); return c; };
  const empat = kotak(64, x => [['#f00', 0, 0], ['#0f0', 32, 0], ['#00f', 0, 32], ['#ff0', 32, 32]].forEach(([c, a, b]) => { x.fillStyle = c; x.fillRect(a, b, 32, 32); }));
  const nmap = rgb => kotak(8, (x, n) => { x.fillStyle = rgb; x.fillRect(0, 0, n, n); });
  const R = [255, 0, 0], Gn = [0, 255, 0], B = [0, 0, 255], K = [0, 0, 0], W = [255, 255, 255];
  const lantai = g => { g.push(); g.rotateX(-P / 2); g.plane(600, 600); g.pop(); };
  // camera exactly above: world point (x, z) appears at (100 + x*s, 100 + z*s)
  const atas = g => { g.camera(0, 1000, 0); g.ortho(-100, 100, -100, 100); };
  const T = [
    ['box shadow: position and size', g => { atas(g); g.ambientLight(51); g.directionalLight(204, 204, 204, 1, -1, 0); g.shadows({ softness: 0 }); lantai(g); g.translate(-40, 50, 0); g.box(20); },
      // box x -50..-30, height 40..60, light at 45 degrees: shadow x -10..30 = pixels 90..130
      [[110, 100, [51, 51, 51]], [110, 115, null, 'terang'], [127, 100, [51, 51, 51]], [93, 100, [51, 51, 51]], [134, 100, null, 'terang'], [86, 100, null, 'terang'], [180, 180, null, 'terang']]],
    ['strength 0.5', g => { atas(g); g.ambientLight(51); g.directionalLight(204, 204, 204, 1, -1, 0); g.shadows({ softness: 0, strength: .5 }); lantai(g); g.translate(-40, 50, 0); g.box(20); }, [[110, 100, [123, 123, 123]]]],
    ['no false shadows on floor & sphere', g => { atas(g); g.directionalLight(255, 255, 255, .3, -1, .2); g.shadows(); g.castShadow(true); lantai(g); }, [[20, 20, [240, 240, 240]], [100, 100, [240, 240, 240]], [180, 150, [240, 240, 240]]]],
    ...[[1, 'directional'], [2, 'spot'], [3, 'point']].map(([k, n]) => ['no shadow acne, very soft: ' + n, g => { atas(g); if (k === 1) g.directionalLight(255, 255, 255, 1.2, -1, .4); else if (k === 2) g.spotLight(255, 255, 255, -200, 200, 0, 1, -1, 0, .7, 0); else g.pointLight(255, 255, 255, -150, 120, 40); g.shadows({ softness: 5, point: true }); g.castShadow(true); lantai(g); },
      [[60, 60, null, 'mulus'], [100, 100, null, 'mulus'], [140, 130, null, 'mulus']]]),
    ['castShadow(false)', g => { atas(g); g.directionalLight(255, 255, 255, 1, -1, 0); g.shadows(); lantai(g); g.castShadow(false); g.translate(-40, 50, 0); g.box(20); }, [[110, 100, [180, 180, 180]]]],
    ['texture with holes -> shadow with holes', g => { atas(g); g.ambientLight(51); g.directionalLight(204, 204, 204, 1, -1, 0); g.shadows({ softness: 0 }); lantai(g); g.castShadow(true); g.translate(-50, 50, 0); g.rotateX(-P / 2); g.texture(kotak(64, x => { x.fillRect(0, 0, 64, 20); x.fillRect(0, 44, 64, 20); })); g.plane(60, 60); },
      [[100, 100, null, 'terang'], [100, 78, [51, 51, 51]], [100, 122, [51, 51, 51]]]],
    ['textureRepeat(2)', g => { g.texture(empat); g.textureRepeat(2); g.plane(160, 160); }, [[40, 40, R], [80, 40, Gn], [120, 40, R], [40, 80, B], [160, 160, [255, 255, 0]]]],
    ['texture offset', g => { g.texture(empat); g.textureRepeat(1, 1, .5, 0); g.plane(160, 160); }, [[60, 60, Gn], [140, 60, R]]],
    ['flat normal map = no normal map', g => { g.directionalLight(255, 255, 255, 0, 0, -1); g.normalMap(nmap('rgb(128,128,255)')); g.plane(150, 150); }, [[100, 100, W]]],
    ['normal map tilted right', g => { g.directionalLight(255, 255, 255, -1, 0, 0); g.normalMap(nmap('rgb(218,128,218)')); g.plane(150, 150); }, [[100, 100, [180, 180, 180]]]],
    ['normal map tilted up', g => { g.directionalLight(255, 255, 255, 0, -1, 0); g.normalMap(nmap('rgb(128,218,218)')); g.plane(150, 150); }, [[100, 100, [180, 180, 180]]]],
    ['emissive without any light', g => { g.directionalLight(255, 255, 255, 0, 0, 1); g.emissive(0, 100, 50); g.plane(150, 150); }, [[100, 100, [0, 100, 50]]]],
    ['spotLight: bright inside, dark outside', g => { g.spotLight(255, 255, 255, 0, 0, 100, 0, 0, -1, P / 6, 0); g.plane(400, 400); }, [[100, 100, [252, 252, 252]], [100 + 50, 100, null, 'terang'], [100 + 66, 100, K], [100, 100 + 66, K]]],
    ['transparent objects', g => { g.push(); g.translate(0, 0, 50); g.fill(0, 0, 255, 128); g.plane(80, 80); g.pop(); g.translate(0, 0, -50); g.fill(R); g.plane(300, 300); }, [[100, 100, [127, 0, 128]]]],
    ['sphere texture is not mirrored', g => { g.texture(kotak(256, x => { const l = x.createLinearGradient(0, 0, 256, 0); l.addColorStop(0, '#000'); l.addColorStop(1, '#fff'); x.fillStyle = l; x.fillRect(0, 0, 256, 256); })); g.sphere(80); }, [[100, 100, [128, 128, 128]], [150, 100, [143, 143, 143]]]],
    ['mirrored scale stays lit', g => { g.directionalLight(255, 255, 255, 0, 0, -1); g.scale(-1, 1, 1); g.sphere(60); }, [[100, 100, W]]],
    ['createMesh + size', g => { g.m ||= g.createMesh({ positions: [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], indices: [0, 1, 2, 0, 2, 3] }, { size: 100 }); g.fill(R); g.mesh(g.m); }, [[100, 100, R], [55, 55, R], [145, 145, R], [40, 100, K]]],
    ['instancing: 3 colors, 1 geometry', g => { [[-60, R], [0, Gn], [60, B]].forEach(([x, c]) => { g.push(); g.translate(x, 0, 0); g.fill(c); g.box(30); g.pop(); }); }, [[36, 100, R], [100, 100, Gn], [164, 100, B], [68, 100, K]]],
    ['hemisphere: sky above, ground below', g => { g.camera(0, 0, 400); g.hemisphereLight(R, B); g.sphere(100); }, [[100, 60, null, 'terang'], [100, 100, [128, 0, 128], '', 8]]],
    ['rough PBR = lambert', g => { g.directionalLight(255, 255, 255, 0, 0, -1); g.material({ roughness: 1 }); g.fill(200, 100, 50); g.plane(150, 150); }, [[60, 60, [200, 106, 58], '', 14]]],
    ['full fog far away', g => { g.fog('#336699', 10, 300); g.translate(0, 0, -300); g.fill(255); g.plane(900, 900); }, [[100, 100, [51, 102, 153]]]],
    ['no fog nearby', g => { g.fog('#336699', 5000, 9000); g.plane(150, 150); }, [[100, 100, W]]],
    ['line3D keeps its width, hidden by objects', g => { g.stroke(R); g.strokeWeight(6); g.line3D(-80, 0, 0, 80, 0, 0); g.fill(Gn); g.translate(0, 0, 30); g.box(30); }, [[40, 100, R], [40, 98, R], [40, 106, K], [100, 100, Gn]]],
    ['line crossing the near plane', g => { g.stroke(R); g.strokeWeight(6); g.line3D(0, -40, 5000, 0, 0, -10); }, [[100, 101, R], [40, 40, K]]],
    ['ortho: no bright rim on the dark side', g => { g.ortho(); g.directionalLight(255, 255, 255, 1, 0, 0); g.sphere(80, 64); }, [[176, 100, K], [168, 62, K], [30, 100, null, 'terang']]],
    ['box wireframe: no diagonals', g => { g.camera(0, 0, 300); g.ortho(-100, 100, -100, 100); g.stroke(Gn); g.strokeWeight(4); g.wireframe(); g.box(100); }, [[50, 100, Gn], [100, 50, Gn], [100, 100, K], [75, 75, K]]],
    ['sprite & text3D face the camera', g => { g.camera(300, 0, 0); g.sprite(empat, 0, 0, 0, 100, 100); }, [[80, 80, R], [120, 80, Gn], [80, 120, B]]],
    ['spot light shadow', g => { atas(g); g.spotLight(255, 255, 255, 0, 200, 0, 0, -1, 0, .8, 0); g.shadows({ softness: 0 }); lantai(g); g.translate(0, 100, 0); g.box(20); },
      // box 20 at height 90..110, light at 200: the floor shadow widens to +-22
      [[118, 100, K], [82, 100, K], [130, 100, null, 'terang'], [100, 128, null, 'terang']]],
    ['point light shadows in every direction', g => { g.camera(0, 0, 500); g.pointLight(255, 255, 255, 0, 0, 0); g.shadows({ softness: 0, point: true }); g.push(); g.translate(0, 0, -100); g.plane(600, 600); g.pop(); g.push(); g.translate(20, 0, -50); g.castShadow(true); g.box(12); g.pop(); },
      // box x 14..26 at z -44..-56 -> shadow on the plane z -100: x 25..59 = pixels 107..117
      [[112, 100, K], [88, 100, null, 'terang'], [124, 100, null, 'terang'], [112, 115, null, 'terang']]],
    ['toneMapping: black & white', g => { g.toneMapping('aces'); g.fill(0); g.plane(50, 50); }, [[100, 100, K]]],
    ['studio environment on metal', g => { g.environment('studio', { background: false }); g.material({ roughness: .1, metalness: 1 }); g.sphere(80); }, [[100, 60, null, 'terang'], [10, 10, K]]],
    ['colors per vertex', g => { g.m ||= g.createMesh({ positions: [-50, -50, 0, 50, -50, 0, 50, 50, 0, -50, 50, 0], indices: [0, 1, 2, 0, 2, 3], colors: [255, 0, 0, 255, 0, 0, 255, 0, 0, 255, 0, 0] }); g.mesh(g.m); }, [[100, 100, R]]],
    ['extrude with a hole', g => { g.m ||= g.extrude([[[-60, -60], [60, -60], [60, 60], [-60, 60]], [[-20, -20], [20, -20], [20, 20], [-20, 20]]], 20); g.fill(Gn); g.mesh(g.m); }, [[100, 100, K], [55, 100, Gn], [100, 145, Gn]]],
    ['GLB: nodes, materials, textures', g => { g.mesh(window.GLB); }, [[70, 100, R], [130, 100, Gn], [100, 100, K]]],
    ['blur filter in 3D', g => { g.fill(255); g.plane(100, 100); g.filter('blur', 10); }, [[100, 100, W], [50, 100, [128, 128, 128], '', 12], [10, 100, K]]],
    ['OBJ: per-face texture', g => { g.m ||= g.createMesh(Grafika.parseOBJ(window.OBJ), { size: 100 }); g.texture(empat); g.mesh(g.m); }, [[75, 75, R], [125, 75, Gn], [75, 125, B], [125, 125, [255, 255, 0]]]]
  ];
  { // handmade GLB: two nodes using the same mesh, a plain red material and a green texture
    const tex = await new Promise(o => kotak(8, (x, n) => { x.fillStyle = '#0f0'; x.fillRect(0, 0, n, n); }).toBlob(async b => o(new Uint8Array(await b.arrayBuffer()))));
    const P = new Float32Array([-20, -20, 0, 20, -20, 0, 20, 20, 0, -20, 20, 0]), U = new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]), I = new Uint16Array([0, 1, 2, 0, 2, 3]);
    const pad = n => (n + 3) & ~3, bin = new Uint8Array(92 + pad(tex.length)); bin.set(new Uint8Array(P.buffer), 0); bin.set(new Uint8Array(U.buffer), 48); bin.set(new Uint8Array(I.buffer), 80); bin.set(tex, 92);
    const J = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ children: [1, 2] }, { mesh: 0, translation: [-30, 0, 0] }, { mesh: 1, translation: [30, 0, 0], rotation: [0, 0, .7071068, .7071068] }],
      meshes: [0, 1].map(material => ({ primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, indices: 2, material }] })),
      materials: [{ pbrMetallicRoughness: { baseColorFactor: [1, 0, 0, 1], metallicFactor: 0 } }, { pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0 } }], textures: [{ source: 0 }], images: [{ bufferView: 3, mimeType: 'image/png' }],
      accessors: [{ bufferView: 0, componentType: 5126, count: 4, type: 'VEC3' }, { bufferView: 1, componentType: 5126, count: 4, type: 'VEC2' }, { bufferView: 2, componentType: 5123, count: 6, type: 'SCALAR' }],
      bufferViews: [{ buffer: 0, byteLength: 48 }, { buffer: 0, byteOffset: 48, byteLength: 32 }, { buffer: 0, byteOffset: 80, byteLength: 12 }, { buffer: 0, byteOffset: 92, byteLength: tex.length }], buffers: [{ byteLength: bin.length }] };
    const js = new TextEncoder().encode(JSON.stringify(J)), jl = pad(js.length), all = new Uint8Array(12 + 8 + jl + 8 + bin.length).fill(32), dv = new DataView(all.buffer);
    [[0, 0x46546C67], [4, 2], [8, all.length], [12, jl], [16, 0x4E4F534A], [20 + jl, bin.length], [24 + jl, 0x004E4942]].forEach(([o, x]) => dv.setUint32(o, x, true)); all.set(js, 20); all.set(bin, 28 + jl);
    const load = b => new Grafika().loadModel(URL.createObjectURL(new Blob([b])));
    window.GLB = await load(all); const bad = all.slice(); new DataView(bad.buffer).setUint32(20 + jl, 4e9, true);
    const e = await load(bad).then(() => 'lolos', e => e.code); out.push({ name: 'broken GLB is rejected', ok: e === 'E_MESH', got: e });
  }
  { // pick, and the number of draw calls for 3000 boxes
    let n = 0; const P = WebGL2RenderingContext.prototype, o = P.drawElementsInstanced; P.drawElementsInstanced = function (...a) { n++; return o.apply(this, a); }; if (window.BE === 'webgpu') { const Q = GPURenderPassEncoder.prototype, k = Q.drawIndexed; Q.drawIndexed = function (...a) { n++; return k.apply(this, a); }; }
    const r = await Grafika.run({ setup() { this.createCanvas(200, 200, '3d'); }, draw() { this.background(0); this.camera(0, 0, 400); this.lights(); this.tag('red'); this.push(); this.translate(-50, 0, 0); this.box(40); this.pop(); this.tag('ball'); this.translate(50, 0, 0); this.sphere(30); this.tag(null); for (let i = 0; i < 3000; i++) this.box(1); this.filter('gray', 0); } }, { pixels: false, backend: window.BE }), s = r.sketch; P.drawElementsInstanced = o;
    const [x, y] = s.worldToScreen(50, 0, 0), a = s.pick(x, y), b = s.pick(...s.worldToScreen(-50, 0, 0)), c = s.pick(5, 5);
    out.push({ name: 'pick & worldToScreen', ok: a?.tag === 'ball' && Math.abs(a.point[2] - 30) < 1 && b?.tag === 'red' && b.index === 0 && c === null, got: [a, b, c] }, { name: '3002 objects = 2 draw calls', ok: n === 2, got: n }); s.remove();
  }
  { // Texture mapping. Without lights colors come out unchanged, so the values can be computed.
    const kv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f((s, ...r) => { const x = c.getContext('2d'); x.fillStyle = s; x.fillRect(...r); }); return c; };
    const Q = kv(64, 64, f => { f('#ff0000', 0, 0, 32, 32); f('#00ff00', 32, 0, 32, 32); f('#0000ff', 0, 32, 32, 32); f('#ffffff', 32, 32, 32, 32); }); // red green / blue white
    const HB = kv(64, 64, f => { f('#000', 0, 0, 32, 64); f('#fff', 32, 0, 32, 64); }), sisi = ['#ff0000', '#00ff00', '#0000ff', '#ffff00', '#ff00ff', '#00ffff'].map(c => kv(8, 8, f => f(c, 0, 0, 8, 8)));
    const Y = [255, 255, 0], Mg = [255, 0, 255], C = [0, 255, 255];
    T.push(['texture: 90 degree rotation around the middle', g => { g.texture(Q); g.textureTransform({ rotation: Math.PI / 2, center: .5 }); g.plane(100, 100); }, [[75, 75, Gn], [125, 75, W], [75, 125, R], [125, 125, B]]],
      ['texture: repeat + offset as in three', g => { g.texture(Q); g.textureTransform({ repeat: [1, 1], offset: [.5, 0] }); g.plane(100, 100); }, [[75, 75, Gn], [125, 75, R]]],
      ['texture: mirror', g => { g.texture(Q); g.textureTransform({ repeat: [2, 1] }); g.textureWrap('mirror', 'clamp'); g.plane(160, 80); }, [[35, 80, R], [80, 80, Gn], [115, 80, Gn], [165, 80, R]]],
      ['texture: clamp stretches the edge', g => { g.texture(Q); g.textureTransform({ repeat: [2, 1] }); g.textureWrap('clamp'); g.plane(160, 80); }, [[35, 80, R], [80, 80, Gn], [165, 80, Gn]]],
      ['texture: 6 box faces', g => { g.texture(sisi); g.box(60); g.translate(-65, 0, 0); g.rotateY(-Math.PI / 2); g.box(60); }, [[100, 100, Mg], [35, 100, R]]],
      ['texture: 6 box faces, top', g => { g.texture(sisi); g.rotateX(Math.PI / 2); g.box(60); }, [[100, 100, B]]],
      ['texture: cylinder, 3 images', g => { g.texture(sisi.slice(0, 3)); g.cylinder(30, 60); g.translate(65, 0, 0); g.rotateX(Math.PI / 2); g.cylinder(25, 60); g.translate(0, 0, 0); }, [[100, 100, R], [165, 100, Gn]]],
      ['planar projection on a torus', g => { g.texture(Q); g.textureMapping('planar'); g.torus(50, 20); }, [[65, 65, R], [135, 65, Gn], [65, 135, B], [135, 135, W]]],
      ['tiled box projection', g => { g.texture(Q); g.textureMapping('box', { size: 40 }); g.box(80); }, [[90, 90, R], [110, 90, Gn], [90, 110, B], [70, 90, Gn]]],
      ['box projection on a mesh without uvs', g => { g.nouv ||= g.createMesh({ positions: [-40, -40, 0, 40, -40, 0, 40, 40, 0, -40, 40, 0], indices: [0, 1, 2, 0, 2, 3] }); g.texture(Q); g.textureMapping('box', { size: 80 }); g.mesh(g.nouv); }, [[80, 80, R], [120, 80, Gn], [80, 120, B]]],
      ['cylinder & sphere projection: front', g => { g.texture(Q); g.textureMapping('cylinder'); g.translate(-45, 0, 0); g.box(60); g.textureMapping('sphere'); g.translate(90, 0, 0); g.box(60); }, [[32, 80, R], [68, 80, Gn], [32, 120, B], [130, 80, R], [168, 120, W]]],
      ['alphaTest cuts holes', g => { g.fill(R); g.textureMaps({ alphaMap: HB, alphaTest: .5 }); g.plane(100, 100); }, [[75, 100, K], [125, 100, R]]],
      ['transparent alphaMap', g => { g.fill(B); g.push(); g.translate(0, 0, -5); g.plane(120, 120); g.pop(); g.fill(R); g.textureMaps({ alphaMap: HB }); g.plane(80, 80); }, [[80, 100, B], [120, 100, R]]],
      ['emissiveMap without emissive()', g => { g.ambientLight(0); g.fill(0); g.textureMaps({ emissiveMap: Q }); g.plane(100, 100); }, [[75, 75, R], [125, 75, Gn]]],
      ['aoMap affects ambient light only', g => { g.ambientLight(255); g.textureMaps({ aoMap: HB, aoMapIntensity: .6 }); g.plane(100, 100); }, [[75, 100, [102, 102, 102]], [125, 100, W]]],
      ['lightMap on the second channel', g => { g.u2 ||= g.createMesh({ positions: [-50, -50, 0, 50, -50, 0, 50, 50, 0, -50, 50, 0], indices: [0, 1, 2, 0, 2, 3], uvs: [0, 1, 1, 1, 1, 0, 0, 0], uvs2: [1, 1, 0, 1, 0, 0, 1, 0] }); g.ambientLight(0); g.textureMaps({ lightMap: { image: HB, channel: 1 } }); g.mesh(g.u2); }, [[75, 100, W], [125, 100, K]]],
      ['displacementMap moves', g => { g.ortho(); g.rotateY(Math.PI / 2); g.textureMaps({ displacementMap: HB, displacementScale: 0, displacementBias: 40 }); g.plane(100, 100, 32); g.textureMaps(null); g.plane(60, 60); }, [[60, 100, K], [100, 60, K]]],
      ['displacementMap shapes', g => { g.fill(R); g.textureMaps({ displacementMap: HB, displacementScale: 60 }); g.plane(80, 80, 64); g.fill(B); g.textureMaps(null); g.translate(0, 0, 30); g.plane(100, 100); }, [[75, 100, B], [125, 100, R]]],
      ['matcap faces the camera', g => { g.textureMaps({ matcap: Q }); g.sphere(60); }, [[70, 70, R], [130, 70, Gn], [70, 130, B], [130, 130, W]]],
      ['gradientMap with 2 steps', g => { g.directionalLight(255, 255, 255, -1, 0, 0); g.textureMaps({ gradientMap: 2 }); g.sphere(60); }, [[70, 100, [128, 128, 128]], [130, 100, W]]],
      ['cube map: directions as in three.js', g => { g.environment(sisi); }, [[100, 100, C]]],
      ['texture from data', g => { g.dt ||= { width: 2, height: 1, data: [255, 0, 0, 0, 0, 255] }; g.texture(g.dt); g.textureFilter('nearest'); g.plane(100, 100); }, [[75, 100, R], [125, 100, B]]],
      ['toImage: buffer frozen, then released', g => { if (!g.im) { const p = g.createGraphics(40, 40); p.background('#ff0000'); p.noStroke(); p.fill('#0000ff'); p.rect(20, 0, 20, 40); g.im = p.toImage(); p.remove(); } g.textureMaps({ map: g.im }); g.plane(100, 100); }, [[75, 100, R], [125, 100, B]]],
      ['map straight from createGraphics', g => { g.pg2 ||= (() => { const p = g.createGraphics(8, 8); p.background('#00ff00'); return p; })(); g.textureMaps({ map: g.pg2 }); g.plane(100, 100); }, [[75, 100, Gn]]],
      ['push/pop & noTexture restore maps', g => { g.fill(R); g.push(); g.texture(Q); g.textureMapping('box'); g.textureMaps({ alphaMap: HB, alphaTest: .5 }); g.pop(); g.plane(50, 50); g.texture(Q); g.textureRepeat(3); g.noTexture(); g.translate(60, 0, 0); g.plane(40, 40); }, [[85, 100, R], [160, 100, R]]]);
  }
  T.push(['displace + surface shader using gl_FrontFacing and dFdx', g => { g.sh4 ||= g.createShader('vec3 displace(vec3 p, vec3 n, vec2 uv) { return p + vec3(0.0, 10.0, 0.0); } void surface(inout Surface s) { s.color = gl_FrontFacing && dFdx(s.uv.x) < 9.0 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0); }'); g.shader(g.sh4); g.plane(60, 60); }, [[100, 65, R], [100, 125, K]]]);
  { // HDR panorama: screen value = linear value ^ (1/2.2)
    const hdr = async f => { const w = 64, h = 32, b = [...'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 32 +X 64\n'].map(c => c.charCodeAt(0)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = f((x + .5) / w, (y + .5) / h), m = Math.max(...c); if (!m) b.push(0, 0, 0, 0); else { const e = Math.floor(Math.log2(m)) + 1; b.push(...c.map(v => Math.round(v * 256 / 2 ** e)), e + 128); } }
      return Grafika.prototype.loadHDR.call({ _opts: {}, _approx: new Set(), _issue() {} }, URL.createObjectURL(new Blob([new Uint8Array(b)]))); };
    const rata = await hdr(() => [.5, .25, .125]), kk = await hdr(u => u < .5 ? [1, 0, 0] : [0, 0, 1]), depan = await hdr(u => u > .3 && u < .7 ? [1, 0, 0] : [0, 0, 0]), siang = await hdr((u, v) => v < .5 ? [1, 1, 1] : [0, 0, 0]), G4 = [186, 136, 99], L = (h, o) => g => { g.toneMapping('linear'); g.environment(h, o); };
    T.push(['HDR: latar', L(rata), [[100, 100, G4]]], ['HDR: intensity', L(rata, { intensity: .5 }), [[100, 100, [136, 99, 72]]]],
      ['HDR: left and right', L(kk), [[40, 100, R], [160, 100, B]]], ['HDR: rotation by half a turn', L(kk, { rotation: Math.PI }), [[40, 100, B], [160, 100, R]]],
      ['HDR: metal reflects the full value', g => { L(rata, { background: false })(g); g.material({ roughness: 0, metalness: 1 }); g.sphere(70); }, [[100, 100, G4], [130, 80, G4], [5, 5, K]]],
      ['HDR: rough metal keeps the same brightness', g => { L(rata, { background: false })(g); g.material({ roughness: .5, metalness: 1 }); g.sphere(70); }, [[100, 100, [180, 131, 96]]]],
      ['HDR: glass with ior 1 = see-through', g => { L(depan, { background: false })(g); g.material({ roughness: 0, refraction: 1, ior: 1.0001 }); g.sphere(60); }, [[100, 100, R, '', 9], [120, 100, R, '', 9]]],
      ['HDR: ambient light has a direction', g => { L(siang, { background: false })(g); g.camera(0, 0, 300); g.material({ roughness: 1, metalness: 0 }); g.fill(255); g.sphere(100); }, [[100, 50, [233, 233, 233]], [100, 150, [116, 116, 116]]]]);
  }
  T.push(['fog = background color even with aces', g => { g.toneMapping('aces'); g.fog('#336699', 10, 300); g.translate(0, 0, -300); g.plane(900, 900); }, [[100, 100, [51, 102, 153]]]],
    ['surface shader', g => { g.sh ||= g.createShader('uniform vec3 w; void surface(inout Surface s) { s.color = s.uv.x < 0.5 ? w : vec3(0.0, 1.0, 0.0); }'); g.shader(g.sh, { w: '#ff0000' }); g.plane(100, 100); g.noShader(); g.fill(B); g.translate(0, 70, 0); g.plane(40, 20); }, [[70, 100, R], [130, 100, Gn], [100, 30, B]]],
    ['displace shader: the edge moves', g => { g.sh2 ||= g.createShader('uniform float d; vec3 displace(vec3 p, vec3 n, vec2 uv) { return p + vec3(d, 0.0, 0.0); }'); g.shader(g.sh2, { d: 50 }); g.fill(R); g.plane(60, 60); }, [[140, 100, R], [90, 100, K]]],
    ['effect shader in 3D', g => { g.sh3 ||= g.createShader('vec4 effect(vec2 uv, vec4 c) { return uv.y < 0.5 ? vec4(1.0 - c.rgb, 1.0) : c; }'); g.fill(R); g.plane(100, 100); g.filter(g.sh3); }, [[100, 70, [0, 255, 255]], [100, 130, R], [5, 5, W], [5, 195, K]]],
    ['GLB: UV rotation + second channel', g => { g.mesh(window.PETA); }, [[75, 75, B], [125, 75, R], [75, 125, W], [125, 125, Gn]]],
    ['GLB animation: halfway translation', g => { g.mesh(window.ANIM, { clip: 'geser', time: 0.5 }); }, [[140, 100, R], [90, 100, K]]],
    ['GLB animation: looping & blending', g => { g.mesh(window.ANIM, { clip: 'geser', time: 2.5, blend: { clip: 'diam', amount: 0.5 } }); }, [[120, 100, R], [90, 100, K], [150, 100, K]]],
    ['GLB skin: the joint turns one half', g => { g.mesh(window.SKIN, { clip: 0, time: 1 }); }, [[100, 120, R], [60, 80, R], [100, 60, K]]],
    ['GLB morph', g => { g.mesh(window.ANIM, { morph: [1] }); }, [[100, 45, R], [100, 100, K]]]);
  { // handmade glTF: 'geser' (translation), morph up by 50, and a two-joint ribbon bent by 90 degrees
    const buat = (J, arr) => { let o = 0; const views = [], acc = [], parts = []; for (const [A, type, ct] of arr) { views.push({ buffer: 0, byteOffset: o, byteLength: A.byteLength }); acc.push({ bufferView: views.length - 1, componentType: ct || 5126, type, count: A.length / { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[type] }); const u = new Uint8Array((A.byteLength + 3) & ~3); u.set(new Uint8Array(A.buffer)); parts.push(u); o += u.length; }
      const bin = new Uint8Array(o); o = 0; for (const u of parts) { bin.set(u, o); o += u.length; } let s = ''; bin.forEach(v => { s += String.fromCharCode(v); });
      return new Grafika().loadModel(URL.createObjectURL(new Blob([JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], materials: [{ doubleSided: true, pbrMetallicRoughness: { baseColorFactor: [1, 0, 0, 1], metallicFactor: 0 } }], bufferViews: views, accessors: acc, buffers: [{ byteLength: bin.length, uri: 'data:application/octet-stream;base64,' + btoa(s) }], ...J })])) + '#x.gltf'); };
    const F = (...a) => new Float32Array(a), I = new Uint16Array([0, 1, 2, 0, 2, 3]), q = [-20, -20, 0, 20, -20, 0, 20, 20, 0, -20, 20, 0];
    { // GLB: UV rotation, clamp sampler, and the second UV channel
      const u = await (async () => { const c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d'); [['#f00', 0, 0], ['#0f0', 4, 0], ['#00f', 0, 4], ['#fff', 4, 4]].forEach(([s, a, b]) => { x.fillStyle = s; x.fillRect(a, b, 4, 4); }); return c.toDataURL(); })(), F = (...a) => new Float32Array(a);
      window.PETA = await buat({ nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 2, TEXCOORD_1: 3 }, indices: 1, material: 0 }] }], extensionsUsed: ['KHR_texture_transform'], materials: [{ extensions: { KHR_materials_unlit: {} }, pbrMetallicRoughness: { baseColorTexture: { index: 0, texCoord: 1, extensions: { KHR_texture_transform: { offset: [0, 1], rotation: Math.PI / 2 } } } } }], images: [{ uri: u }], samplers: [{ wrapS: 33071, wrapT: 33071, magFilter: 9728 }], textures: [{ source: 0, sampler: 0 }] },
        [[F(-50, -50, 0, 50, -50, 0, 50, 50, 0, -50, 50, 0), 'VEC3'], [new Uint16Array([0, 1, 2, 0, 2, 3]), 'SCALAR', 5123], [F(0, 0, 0, 0, 0, 0, 0, 0), 'VEC2'], [F(0, 1, 1, 1, 1, 0, 0, 0), 'VEC2']]); }
    window.ANIM = await buat({ nodes: [{ mesh: 0 }], meshes: [{ weights: [0], primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0, targets: [{ POSITION: 2 }] }] }],
      animations: [{ name: 'geser', samplers: [{ input: 3, output: 4 }], channels: [{ sampler: 0, target: { node: 0, path: 'translation' } }] }, { name: 'diam', samplers: [{ input: 3, output: 5 }], channels: [{ sampler: 0, target: { node: 0, path: 'translation' } }] }] },
      [[F(...q), 'VEC3'], [I, 'SCALAR', 5123], [F(...Array.from({ length: 12 }, (_, i) => i % 3 === 1 ? 50 : 0)), 'VEC3'], [F(0, 1), 'SCALAR'], [F(0, 0, 0, 80, 0, 0), 'VEC3'], [F(0, 0, 0, 0, 0, 0), 'VEC3']]);
    window.SKIN = await buat({ nodes: [{ children: [1, 2] }, { mesh: 0, skin: 0 }, { translation: [0, 0, 0] }], skins: [{ joints: [0, 2], inverseBindMatrices: 4 }], meshes: [{ primitives: [{ attributes: { POSITION: 0, JOINTS_0: 2, WEIGHTS_0: 3 }, indices: 1, material: 0 }] }],
      animations: [{ samplers: [{ input: 5, output: 6 }], channels: [{ sampler: 0, target: { node: 2, path: 'rotation' } }] }] },
      [[F(-10, -40, 0, 10, -40, 0, 10, 0, 0, -10, 0, 0, 10, 0, 0, 30, 0, 0, 30, 60, 0, 10, 60, 0), 'VEC3'], [new Uint16Array([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]), 'SCALAR', 5123], [new Uint16Array([...Array(16).fill(0), ...Array(4).fill([1, 0, 0, 0]).flat()]), 'VEC4', 5123], [F(...Array(8).fill([1, 0, 0, 0]).flat()), 'VEC4'], [F(...Array(2).fill([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]).flat()), 'MAT4'], [F(0, 1.0001), 'SCALAR'], [F(0, 0, 0, 1, 0, 0, .70710678, .70710678), 'VEC4']]);
    out.push({ name: 'clip list', ok: JSON.stringify(window.ANIM.clips) === '[{"name":"geser","duration":1},{"name":"diam","duration":1}]', got: window.ANIM.clips });
    const jahat = { nodes: [...Array.from({ length: 40 }, (_, i) => ({ children: [i + 1, i + 1] })), {}], meshes: [{ primitives: [] }] }, t0 = performance.now(), e = await buat(jahat, []).then(() => 'lolos', e => e.code); out.push({ name: 'glTF node bomb is rejected', ok: e === 'E_MESH' && performance.now() - t0 < 1000, got: e });
  }
  { // shader errors name the line; the WebM video plays and has the exact frame count; pixels
    const r = await Grafika.run({ setup() { this.createCanvas(50, 50); this.sh = this.createShader('\nvec4 effect(vec2 uv, vec4 c) {\n return vec4(salah);\n}'); }, draw() { this.background(0); this.circle(9, 9, 9); this.filter(this.sh); } }, { backend: window.BE });
    out.push({ name: 'E_SHADER names line 3', ok: r.diagnostics.some(d => d.code === 'E_SHADER' && /line 3/.test(d.message)), got: r.diagnostics });
    const v = await Grafika.video({ setup() { this.createCanvas(64, 48); }, draw() { this.background(this.frameCount <= 15 ? 'red' : 'blue'); } }, { seconds: 1, fps: 30, backend: window.BE }), el = document.createElement('video'); el.muted = true; el.src = URL.createObjectURL(v.blob);
    await new Promise((o, x) => { el.onloadeddata = o; el.onerror = () => x(new Error('the video cannot be opened')); }); el.currentTime = 0.8; await new Promise(o => { el.onseeked = o; });
    const c = document.createElement('canvas'); c.width = 64; c.height = 48; const x = c.getContext('2d'); let p;
    for (let k = 0; k < 40; k++) { x.drawImage(el, 0, 0); p = [...x.getImageData(30, 20, 1, 1).data]; if (p[3]) break; await new Promise(o => setTimeout(o, 50)); } // the frame may arrive a little after "seeked"
    out.push({ name: 'video: 30 frames, 1 second, seekable', ok: v.report.video.frames === 30 && Math.abs(el.duration - 1) < 0.01 && p[2] > 200 && p[0] < 40, got: [v.report.video, el.duration, p] });
    const g = (await Grafika.run({ setup() { this.createCanvas(40, 40); }, draw() { this.background(255); this.noStroke(); this.fill(0, 0, 255); this.rect(0, 0, 20, 20); this.loadPixels(); for (let i = 0; i < this.pixels.length; i += 4) this.pixels[i] = 255 - this.pixels[i]; this.updatePixels(); this.a = [this.get(5, 5), this.get(30, 30)].join('|'); } })).sketch;
    out.push({ name: 'loadPixels/updatePixels', ok: g.a === '255,0,255,255|0,255,255,255', got: g.a });
  }
  for (const [name, f, pts] of T) {
    const r = await Grafika.run({ setup() { this.createCanvas(200, 200, '3d'); this.noLoop(); }, draw() { this.background(0); this.fill(255); f(this); } }, { pixels: false, backend: window.BE });
    const c = document.createElement('canvas'); c.width = c.height = 200; const x = c.getContext('2d', { willReadFrequently: true }); if (!r.error) x.drawImage(r.sketch.canvas, 0, 0);
    const got = pts.map(([a, b]) => [...x.getImageData(a, b, 1, 1).data].slice(0, 3));
    const mulus = ([a, b]) => { const d = x.getImageData(a - 12, b - 12, 24, 24).data; let mx = 0; for (let j = 1; j < 23; j++) for (let i = 1; i < 23; i++) { const q = (j * 24 + i) * 4; mx = Math.max(mx, Math.abs(2 * d[q] - d[q - 4] - d[q + 4]), Math.abs(2 * d[q] - d[q - 96] - d[q + 96])); } return mx <= 3 && d[0] > 40; };
    out.push({ name, draws: r.sketch._backend && r.sketch._backend.draws, ok: !r.error && r.backend.startsWith(window.BE) && !r.diagnostics.length && got.every((v, i) => (pts[i][3] === 'mulus' ? mulus(pts[i]) : 0) || (pts[i][3] ? v[0] > 90 : near(v, pts[i][2], pts[i][4]))), got, err: r.error?.message, d: r.diagnostics.map(d => d.message) });
    r.sketch.remove();
  }
  return out;
};
const srv = http.createServer((q, r) => { if (q.url === '/g.js') r.end(fs.readFileSync(path.join(ROOT, 'grafika.js'))); else { r.setHeader('content-type', 'text/html'); r.end('<meta charset=utf-8><body><script src="/g.js"></script>'); } });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const args = ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--enable-unsafe-webgpu']; if (process.platform === 'linux') args.push('--use-angle=swiftshader', '--enable-features=Vulkan', '--use-webgpu-adapter=swiftshader');
const b = await pw.chromium.launch({ args }); let fail = 0;
for (const be of ['webgl', 'webgpu', 'svg']) {
  const p = await b.newPage(); p.on('console', m => { if (m.type() === 'error') { fail++; console.log('  console:', m.text().slice(0, 400)); } }); await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  const R = await p.evaluate(page$, be); const bad = R.filter(r => !r.ok); fail += bad.length;
  console.log(`${be}: ${R.length - bad.length}/${R.length} match Canvas2D, largest difference ${Math.max(...R.map(r => r.pct ?? 100))}%`); bad.forEach(r => console.log('  FAILED', JSON.stringify(r)));
  await p.close();
}
for (const be of ['webgl', 'webgpu']) { const p = await b.newPage(); p.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/GL Driver Message|willReadFrequently/.test(m.text()))) { fail++; console.log('  console:', m.text().slice(0, 400)); } }); await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  await p.evaluate(t => { window.OBJ = t[0]; window.BE = t[1]; }, [fs.readFileSync(path.join(ROOT, 'examples/cube.obj'), 'utf8'), be]);
  const R = await p.evaluate(page3), bad = R.filter(r => !r.ok); fail += bad.length;
  console.log(`3D ${be}: ${R.length - bad.length}/${R.length} match the computed values`); bad.forEach(r => console.log('  FAILED', JSON.stringify(r))); }
{ // Valid GLSL must look the same on both backends; broken GLSL must be rejected by the built-in checker and the GPU.
  const p = await b.newPage(); await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.addScriptTag({ content: fs.readFileSync(path.join(ROOT, 'test/shader.js'), 'utf8') });
  const R = await p.evaluate(async () => {
    const c = document.createElement('canvas'), bad = []; c.width = c.height = 32; const x = c.getContext('2d'); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = `rgb(${i * 32},${j * 32},${(i ^ j) * 30})`; x.fillRect(i * 4, j * 4, 4, 4); }
    const uni = sh => Object.fromEntries(Object.entries(sh.uniforms).map(([k, t]) => [k, { sampler2D: c, float: .8, int: 7, bool: true, vec2: [.6, .9] }[t]]));
    const run = async (src, backend) => { const r = await Grafika.run({ setup() { this.createCanvas(64, 64); this.sh = this.createShader(src); }, draw() { this.background('#4080c0'); this.noStroke(); this.fill('gold'); this.circle(30, 34, 40); this.filter(this.sh, uni(this.sh)); } }, { backend, pixels: false }), k = document.createElement('canvas'); k.width = k.height = 64; k.getContext('2d').drawImage(r.sketch.canvas, 0, 0); r.sketch.remove(); return [k, r]; };
    for (const [n, src] of Object.entries(VALID)) { const [A, a] = await run(src, 'webgl'), [B, q] = await run(src, 'webgpu'), d = Grafika.compare(A, B, { threshold: 30 }); if (!q.backend.startsWith('webgpu') || a.diagnostics.length || q.diagnostics.length || d.mismatch > .01) bad.push([n, q.backend, d.mismatch, a.diagnostics.concat(q.diagnostics).map(d => d.message)]); }
    for (const [n, src] of Object.entries(BROKEN)) { const [, a] = await run(src, 'webgl'); let m = null; try { m = (await Grafika.run({ setup() { this.createCanvas(9, 9); this.createShader(src); } }, { backend: 'null' })).diagnostics.some(d => d.code === 'E_SHADER'); } catch {} if (!m || !(a.error || a.diagnostics.some(d => d.code === 'E_SHADER'))) bad.push([n, m]); }
    return { n: Object.keys(VALID).length + Object.keys(BROKEN).length, bad };
  });
  fail += R.bad.length; console.log(`shaders: ${R.n - R.bad.length}/${R.n} agree between the checker, WebGL2, and WebGPU`); R.bad.forEach(r => console.log('  FAILED', JSON.stringify(r))); }
{ // Direct3D 12 needs a cleared texture before antialiasing may resolve into it; without that, Firefox on AMD stays black.
  const p = await b.newPage(); await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  const R = await p.evaluate(async () => {
    const V = new WeakMap(), ready = new WeakSet(), bad = [], E = GPUCommandEncoder.prototype, T = GPUTexture.prototype, cv = T.createView, br = E.beginRenderPass; let label = '', resolves = 0;
    T.createView = function (d) { const v = cv.call(this, d); V.set(v, this); return v; };
    E.beginRenderPass = function (d) { for (const c of d.colorAttachments) { const t = V.get(c.view), r = c.resolveTarget && V.get(c.resolveTarget); if (r) { resolves++; if (!ready.has(r)) bad.push(label); } if (t && c.loadOp === 'clear') ready.add(t); } return br.call(this, d); };
    try {
      for (const [n, mode, draw] of [['2d', '2d', g => g.circle(50, 50, 40)], ['3d', '3d', g => g.box(30)], ['filter', '2d', g => { g.circle(50, 50, 40); g.filter('invert'); }], ['resize', '2d', g => { if (g.frameCount === 1) g.resizeCanvas(90, 70); g.circle(40, 40, 30); }]]) { label = n; const r = await Grafika.run({ setup() { this.createCanvas(100, 100, mode); }, draw() { this.background(0); draw(this); } }, { backend: 'webgpu', pixels: false, frames: 2 }); if (r.backend !== 'webgpu' || r.error) bad.push(n + ': ' + r.backend); r.sketch.remove(); }
    } finally { T.createView = cv; E.beginRenderPass = br; }
    return { bad, resolves };
  });
  const ok = !R.bad.length && R.resolves >= 8; if (!ok) fail++; console.log('antialias targets are cleared before their first use: ' + (ok ? 'yes' : 'FAILED ' + JSON.stringify(R))); }
await b.close();
{ // WebGPU straight to the screen (not Grafika.run headless mode): shows, accumulates, resizes, and recovers after a device loss.
  const b = await pw.chromium.launch({ args: [...args.filter(a => !a.startsWith('--enable-features')), ...(process.platform === 'linux' ? ['--use-vulkan=swiftshader', '--enable-features=Vulkan,VulkanFromANGLE,DefaultANGLEVulkan', '--disable-vulkan-surface'] : [])] }), p = await b.newPage(); await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  const r = await p.evaluate(async () => {
    const tunggu = ms => new Promise(o => setTimeout(o, ms)), baca = async g => { const i = new Image(); i.src = g.toDataURL(); await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return [i.width, i.height, ...x.getImageData(i.width / 2, i.height / 2, 1, 1).data].join(); };
    const g = Grafika.sketch({ setup() { this.createCanvas(100, 80, '3d'); this.background(0); this.noStroke(); }, draw() { this.fill(255, 0, 0); this.box(30); } }, { backend: 'webgpu', pixelDensity: 1 }), out = [];
    await tunggu(1500); if (g._backend.name !== 'webgpu') return { lewat: g.diagnostics.map(d => d.message).join('; ') };
    out.push(await baca(g)); g.resizeCanvas(120, 60); await tunggu(600); out.push(await baca(g));
    const n = g.frameCount; g._backend.device.destroy(); await tunggu(1500); out.push(await baca(g), g._backend.name, g.frameCount > n + 5, g.diagnostics.map(d => d.code).join()); return { out: out.join('|') };
  });
  const want = '100,80,255,0,0,255|120,60,255,0,0,255|120,60,255,0,0,255|webgpu|true|W_CONTEXT_LOST';
  if (r.lewat) console.log('WebGPU to screen: skipped (' + r.lewat.slice(0, 160) + ')'); else { if (r.out !== want) fail++; console.log('WebGPU to screen: ' + (r.out === want ? 'shows, resizes, and recovers' : 'FAILED ' + r.out)); }
  await b.close(); }
srv.close(); process.exit(fail ? 1 : 0);
