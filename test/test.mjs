// Run: node test/test.mjs   (the browser part is skipped when Playwright is missing)
import { createRequire } from 'node:module'; import { spawnSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), G = createRequire(import.meta.url)('../grafika.js'), CLI = path.join(HERE, '../grafika-agent.mjs');
let pass = 0, fail = 0; const t = (n, c, x) => { c ? pass++ : (fail++, console.log('FAILED:', n, x === undefined ? '' : JSON.stringify(x)?.slice(0, 600))); };
const eq = (a, b, e = 1e-4) => Math.abs(a - b) < e, codes = r => r.diagnostics.map(d => d.code);
const S = (draw, mode = '2d', more = {}) => ({ setup() { this.createCanvas(100, 100, mode); }, draw, ...more });

/* --- core regressions --- */
{ const M = G.Mat4, R = M.mul(M.rotY(.7), M.mul(M.translation(1, 2, 3), M.scaling(2, 3, 4))), I = M.mul(R, M.invert(R)); t('mat4 invert', I.every((v, i) => eq(v, i % 5 ? 0 : 1))); }
const area = s => { let A = 0; for (let i = 0; i < s.length; i += 18) A += Math.abs((s[i+6]-s[i])*(s[i+13]-s[i+1])-(s[i+12]-s[i])*(s[i+7]-s[i+1]))/2; return A; };
const raw = f => { const g = new G({ pixelDensity: 1 }); f(g); return area(g._segs[0]); };
t('rect stroke has no overlap', eq(raw(g => g.noFill().strokeWeight(10).rect(0, 0, 100, 100)), 4000));
t('thick round caps stay round', eq(raw(g => g.strokeWeight(100).line(0, 0, 1000, 0)), 1e5 + Math.PI * 2500, 80));
const poly = (pts, close) => raw(g => { g.noStroke().beginShape(); pts.forEach(p => g.vertex(...p)); g.endShape(close); });
const L = [[90,10],[90,90],[10,90],[10,70],[70,70],[70,10]];
t('concave L: exact area', eq(poly(L, 'close'), 2800), poly(L, 'close')); t('concave, reversed winding', eq(poly([...L].reverse(), 'close'), 2800));
t('duplicate/collinear points', eq(poly([[0,0],[5,0],[10,0],[10,0],[10,10],[5,4],[0,10]], 'close'), 70), poly([[0,0],[5,0],[10,0],[10,0],[10,10],[5,4],[0,10]], 'close'));
{ const n = 200, p = Array.from({ length: n }, (_, i) => { const r = i % 2 ? 50 : 100, a = i / n * 2 * Math.PI; return [Math.cos(a) * r, Math.sin(a) * r]; });
  t('100-arm star: exact area', eq(poly(p, 'close'), n / 2 * 50 * 100 * Math.sin(2 * Math.PI / n), .01)); }
t('open endShape is filled', eq(poly([[0,0],[10,0],[0,10]]), 50));

/* --- color --- */
const C = (...a) => G.color(...a).join();
t('colors', C('red') === '255,0,0,255' && C('#f80') === '255,136,0,255' && C('#11223380') === '17,34,51,128' && C('rgb(255 80 40 / 0.5)') === '255,80,40,128'
  && C('rgba(1,2,3,1)') === '1,2,3,255' && C('hsl(120,100%,50%)') === '0,255,0,255' && C('hsl(210, 80%, 50%)') === '25,128,230,255' && C(100, 50) === '100,100,100,50' && C([1, 2, 3], 9) === '1,2,3,9', [C('hsl(210, 80%, 50%)'), C('rgb(255 80 40 / 0.5)')]);
for (const bad of ['merah', '#12', '#12345', 'rgb(1,2)', NaN, undefined, [1, 'x', 2], 'constructor']) { let c; try { G.color(bad); } catch (e) { c = e.code; } t('invalid color ' + String(bad), c === 'E_COLOR'); }

/* --- run(): determinism, reports, diagnostics --- */
const rnd = S(function () { this.background(0); this.circle(this.random(100), Math.random() * 100, this.noise(this.frameCount * .3) * 20 + this.millis() / 100); });
const a = await G.run(rnd, { frames: 5, seed: 7 }), b = await G.run(rnd, { frames: 5, seed: 7 }), c = await G.run(rnd, { frames: 5, seed: 8 });
t('deterministic per seed', JSON.stringify(a) === JSON.stringify(b) && JSON.stringify(a.scene) !== JSON.stringify(c.scene)); t('ok & 5 frames', a.ok && a.frames === 5, a);
{ const m = Math.random; await G.run(S(() => { throw 1; })); t('Math.random is restored', Math.random === m); }
const cases = [
  ['E_ARG', S(function () { this.circle(NaN, 1, 2); })], ['E_ARG', S(function () { this.rect(1, 2); })], ['E_ARG', S(function () { this.textAlign('tengah'); })],
  ['E_COLOR', S(function () { this.fill('merah'); this.circle(1, 1, 9); })], ['E_2D_IN_3D', S(function () { this.rect(0, 0, 9, 9); }, '3d')], ['E_3D_IN_2D', S(function () { this.box(9); })],
  ['W_PUSH_POP', S(function () { this.push(); this.circle(9, 9, 9); })], ['W_PUSH_POP', S(function () { this.pop(); this.circle(9, 9, 9); })], ['W_ASYNC_DRAW', S(async function () { this.circle(9, 9, 9); })],
  ['W_OFF_CANVAS', S(function () { this.circle(500, 500, 9); })], ['W_OFF_CANVAS', S(function () { this.noFill().noStroke().circle(50, 50, 9); })], ['W_NOTHING_DRAWN', S(function () { this.circle(1, 1, 1); this.background(0); })],
  ['W_HANDLER', S(function () { this.circle(9, 9, 9); }, '2d', { preload() {} })], ['W_SHADOW', S(function () { this.scale = 2; this.circle(9, 9, 9); })], ['W_SHAPE', S(function () { this.vertex(1, 1); })],
  ['E_NO_CANVAS', { draw() {} }], ['E_UNKNOWN_API', S(function () { this.rectMode('center'); })], ['E_UNKNOWN_API', S(function () { this.elipse(1, 1, 1); })], ['E_NOT_GLOBAL', S(function () { circle(1, 1, 1); })],
  ['E_SHADOWED', S(function () { this.color = 'x'; this.color(1); })], ['E_ARROW_THIS', { setup: () => { this.createCanvas(1, 1); } }], ['E_CANVAS_SIZE', { setup() { this.createCanvas(0, 5); } }],
  ['E_RUNTIME', S(function () { null.x; })], ['E_PARAM', S(function () { this.circle(9, 9, 9); }, '2d', { params: { n: { type: 'int', min: 1, max: 5, default: 2 } } }), { params: { n: 9 } }],
  ['E_PARAM', S(function () { this.circle(9, 9, 9); }), { params: { x: 1 } }]
];
for (const [code, def, o] of cases) {
  const r = await G.run(def, o), d = r.diagnostics.find(d => d.code === code);
  t('code ' + code, d && d.message && (d.hint || code === 'E_RUNTIME') && r.ok === (code[0] === 'W'), r.diagnostics);
  if (code[0] === 'E' && code !== 'E_PARAM') t('location ' + code, /^test\.mjs:\d+/.test(d?.at || ''), d);
  t(code + ' not duplicated', codes(r).filter(x => x === code).length === 1, codes(r));
}
{ const r = await G.run(S(function () { this.circle(NaN, 1, 1); }), { strict: true, frames: 3 }); t('strict stops at the first error', r.error?.code === 'E_ARG' && r.frames === 0 && r.diagnostics.length === 1, r); }
{ const r = await G.run(S(function () { this.circle('30', 9, 9); this.circle(NaN, 1, 1); }), { frames: 9 }); t('numeric text accepted; counts merged', r.diagnostics.length === 1 && r.diagnostics[0].count === 9 && r.scene.items[0].bbox[0] > 24, r); }
{ const r = await G.run(S(function () { this.noStroke(); this.fill('tomato'); this.translate(50, 50); this.rect(-10, -5, 20, 10); this.text('abc', 45, 0); }));
  const [i, x] = r.scene.items; t('scene bbox & colors', i.bbox.join() === '40,45,20,10' && i.fill === '#ff6347' && !i.stroke, i); t('clipped text is detected', x.clipped === true, x); }
{ const r = await G.run(S(function () { this.background(0); this.box(20); this.translate(0, 30, 0); this.sphere(5); }, '3d')); const [q, s] = r.scene.items;
  t('3D screen bbox: centered, y up', eq(q.bbox[0] + q.bbox[2] / 2, 50, .2) && s.bbox[1] + s.bbox[3] < 30, r.scene.items); }
{ const r = await G.run(S(function () { this.bantu(); }, '2d', { bantu() { this.circle(50, 50, this.params.d); }, params: { d: 12, w: { type: 'color', default: '#fff' }, m: { options: ['a', 'b'] }, f: true } }), { params: { d: '20', f: 'false', m: 'b' } });
  t('helper functions & params', r.ok && r.scene.items[0].args[2] === 20 && r.params.f === false && r.params.m === 'b' && r.params.w === '#fff', r); }
{ const r = await G.run(S(function () { const p = this.pg ||= this.createGraphics(50, 50); p.circle(NaN, 0, 0); p.rect(0, 0, 9, 9); this.image(p, 10, 10); this.save('x.png'); }));
  t('buffer diagnostics reach the parent; save is recorded', r.diagnostics[0]?.inGraphics && r.scene.items[0].bbox.join() === '10,10,50,50' && r.saved[0] === 'x.png', r); }
{ const r = await G.run({ setup() { this.createCanvas(9, 9); this.noLoop(); }, draw() { this.circle(4, 4, 4); } }, { frames: 10 }); t('noLoop = one frame', r.frames === 1); }
{ const r = await G.run(S(function () { this.circle(1, 2); }), { frames: 3 }); t('rejected call: one diagnostic only, empty scene', r.diagnostics.length === 1 && r.scene.total === 0, r); }
const W = (code, f, mode, o) => [code, S(f, mode), o];
for (const [code, def, o] of [
  W('W_ARGS', function () { this.circle(50, 50, 9, 9); }), W('W_SHAPE', function () { this.beginShape(); this.curveVertex(1, 1); this.curveVertex(9, 9); this.endShape(); this.circle(9, 9, 9); }),
  W('W_SHAPE', function () { this.beginShape(); this.bezierVertex(1, 1, 2, 2, 3, 3); this.endShape(); this.circle(9, 9, 9); }), W('W_SHAPE', function () { this.beginShape(); this.endContour(); this.endShape(); this.circle(9, 9, 9); }),
  W('E_COLOR', function () { this.fill(this.linearGradient(0, 0, 9, 9, ['red'])); this.circle(9, 9, 9); }), W('E_COLOR', function () { this.linearGradient(1, 1, 1, 1, ['red', 'blue']); }), W('E_ARG', function () { this.blendMode('darken'); }),
  W('W_GRADIENT', function () { this.fill(this.linearGradient(0, 0, 9, 9, ['red', 'blue'])); this.box(9); }, '3d'), W('W_GRADIENT', function () { this.fill(this.linearGradient(0, 0, 9, 9, ['red', 'blue'])); this.cone(); }, '3d'),
  W('W_BLEND', function () { this.blendMode(this.ERASE); this.circle(9, 9, 9); }), W('E_ARG', function () { this.image(undefined, 0, 0); }), W('E_ARG', function () { this.image({}, 0, 0); }),
  W('E_NEEDS_BROWSER', function () { window.x; }), W('W_STATIC', function () { this.noLoop(); this.circle(9, 9, 9); }, '2d', { capture: [1, 5] })
]) { const r = await G.run(def, o); t('v0.6 ' + code, codes(r).filter(x => x === code).length === 1 && r.ok === (code[0] === 'W'), r.diagnostics); }
{ const f = S(function () { this.background('navy'); this.noStroke(); this.fill(this.radialGradient(50, 50, 40, ['red', '#00f8'])); this.push(); this.blendMode('add'); this.circle(50, 50, 80); this.pop(); this.fill('gold'); this.rect(40, 40, 20, 20, 4); this.beginShape(); this.vertex(0, 0); this.quadraticVertex(9, 0, 9, 9); this.endShape(); });
  const r = await G.run(f, { at: [50, 50], frames: 2 }), [a, b, c] = r.scene.items;
  t('scene gradients, blend, at', a.fill === 'radial(#ff0000, #0000ff88)' && a.blend === 'add' && !b.blend && r.scene.at.topFirst.map(i => i.op).join() === 'rect,circle' && c.args[0] === '<2 vertex>' && eq(c.bbox[2], 9, .1), r.scene); }
for (const [code, def, o] of [
  W('W_NO_SHADOW', function () { this.ambientLight(99); this.shadows(); this.box(9); }, '3d'), W('E_ARG', function () { this.pointLight('red'); this.box(9); }, '3d'), W('E_ARG', function () { this.directionalLight(255, 0, 0, 0); this.box(9); }, '3d'),
  W('E_ARG', function () { this.spotLight('red', 0, 0, 9, 0, 0, -1, 9); this.box(9); }, '3d'), W('E_ARG', function () { this.mesh({ positions: [] }); }, '3d'), W('E_ARG', function () { this.mesh(this.loadModel('a.obj')); }, '3d'),
  W('E_MESH', function () { this.createMesh({ positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 7] }); }, '3d'), W('E_MESH', function () { this.createMesh({ positions: [0, 0, 0, 1, NaN, 0, 0, 1, 0] }); }, '3d'), W('E_MESH', function () { this.createMesh(G.parseOBJ('bukan obj')); }, '3d'),
  W('W_TEXT_OVERFLOW', function () { this.text('satu dua tiga empat lima', 0, 0, 40, 20); }), W('W_LIMIT', function () { this.strokeDash(1e-6); this.line(0, 0, 99, 99); }), W('E_ARG', function () { this.strokeDash(-1, 3); this.line(0, 0, 9, 9); }), W('E_ARG', function () { this.shadows({ softness: 99 }); }, '3d')
]) { const r = await G.run(def, o); t('v0.7 ' + code, codes(r).includes(code) && r.ok === (code[0] === 'W'), r.error || r.diagnostics); }
{ const m = new G().createMesh({ positions: [[0, 0, 0], [4, 0, 0], [0, 2, 0]] }, { size: 100 }); t('mesh: size, normal, bounds', m.triangles === 1 && m.bounds.max[0] === 50 && m.bounds.min[1] === -25 && m.geom.normals[2] === 1); }
{ const d = G.parseOBJ('v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nvn 0 0 1\nf -4//1 -3//1 -2//1 -1//1\n'); t('OBJ: polygons & negative indices', d.indices.join() === '0,1,2,0,2,3' && d.normals.length === 12); }
{ const f = S(function () { this.background(0); this.ambientLight(50); this.directionalLight('white', 0, -1, 0); this.spotLight('red', 0, 99, 0, 0, -1, 0); this.pointLight('blue', 9, 9, 9); this.shadows(); this.box(9); this.plane(50, 50); this.castShadow(true); this.plane(50, 50); }, '3d'), r = await G.run(f), L = r.scene.lights;
  t('light summary in the scene', L.directional === 1 && L.point === 1 && L.spot === 1 && L.shadows && L.ambient === '#323232', L); }
{ const r = await G.run(S(function () { this.textAlign('center', 'center'); this.textSize(10); this.text('aaaa bbbb cccc', 10, 20, 40, 60); }), {}), b = r.scene.items[0].bbox; t('text in a box', b[0] >= 10 && b[0] + b[2] <= 50 && eq(b[1] + b[3] / 2, 50, .1) && b[3] > 25, b); }
{ const g = new G({ pixelDensity: 1 }); g.strokeWeight(2).strokeCap('square').strokeDash(5, 5).line(0, 0, 100, 0); t('dash: half the area', eq(area(g._segs[0]), 100)); g.push(); g.strokeDash(0); g.pop(); t('push/pop dash', g._dash[0] === 5); }
{ const r = await G.run({ setup() { this.createCanvas(100, 100, '3d'); this.camera(0, 300, 400, 0, 50, 0); }, draw() { this.background(0); this.orbitControl(); this.box(9); } }); t('orbitControl starts from camera()', r.sketch._eye.every((v, i) => eq(v, [0, 300, 400][i], .01)), r.sketch._eye); }
for (const [code, def, o] of [
  W('E_ARG', function () { this.material({ roughnes: 1 }); this.box(9); }, '3d'), W('E_ARG', function () { this.material({ roughness: 2 }); this.box(9); }, '3d'), W('W_DARK_METAL', function () { this.lights(); this.material({ metalness: 1 }); this.box(9); }, '3d'),
  W('E_ARG', function () { this.environment('pantai'); this.box(9); }, '3d'), W('E_ARG', function () { this.fog('red', 9, 3); this.box(9); }, '3d'), W('E_ARG', function () { this.path3D([[1, 2]]); this.box(9); }, '3d'), W('E_ARG', function () { this.polyhedron(7); this.box(9); }, '3d'),
  W('E_ARG', function () { this.toneMapping('filmic'); this.box(9); }, '3d'), W('E_MESH', function () { this.extrude([[0, 0], [1, 1]], 5); }, '3d'), W('W_NO_SHADOW', function () { this.pointLight('red', 0, 9, 0); this.shadows(); this.box(9); }, '3d'), W('W_LIMIT', function () { this.torusKnot(9, 2, 2, 3, 1e9); }, '3d'),
  W('E_ARG', function () { this.clip(5); this.circle(9, 9, 9); }), W('W_CLIP', function () { this.clip(() => {}); this.circle(9, 9, 9); }), W('W_CLIP', function () { this.clip(() => { this.circle(50, 50, 50); this.text('a', 9, 9); }); this.circle(9, 9, 9); }),
  W('E_ARG', function () { this.filter('kabur'); this.circle(9, 9, 9); }), W('E_ARG', function () { this.filter('blur', 1e9); this.circle(9, 9, 9); }), W('W_SVG', function () { this.filter('blur', 2); this.circle(9, 9, 9); }, '2d', { svg: true }), W('E_SVG_OFF', function () { this.toSVG(); })
]) { const r = await G.run(def, o); t('v0.8 ' + code, codes(r).includes(code) && r.ok === (code[0] === 'W'), r.error || r.diagnostics); }
{ // every closed solid: each edge belongs to exactly two triangles, and normals point outward
  const g = new G(), tutup = (n, geom, luar = true) => { const P = geom.positions, I = geom.indices, k = i => [0, 1, 2].map(c => Math.round(P[i * 3 + c] * 1e3) + 0).join(), E = new Map(); let vol = 0, rapi = true;
    for (let i = 0; i < I.length; i += 3) { const v = [I[i], I[i + 1], I[i + 2]], K = v.map(k); if (new Set(K).size < 3) continue; for (let j = 0; j < 3; j++) { const q = [K[j], K[(j + 1) % 3]].sort().join('|'); E.set(q, (E.get(q) || 0) + 1); }
      const [a, b, c] = v.map(q => q * 3), ux = P[b] - P[a], uy = P[b+1] - P[a+1], uz = P[b+2] - P[a+2], vx = P[c] - P[a], vy = P[c+1] - P[a+1], vz = P[c+2] - P[a+2], n = [uy*vz-uz*vy, uz*vx-ux*vz, ux*vy-uy*vx], N = geom.normals; if (n[0]*N[a] + n[1]*N[a+1] + n[2]*N[a+2] < -1e-6) rapi = false; vol += (P[a]*n[0] + P[a+1]*n[1] + P[a+2]*n[2]) / 6; }
    t('closed: ' + n, [...E.values()].every(x => x === 2), [...E.values()].filter(x => x !== 2).length); return { vol, rapi }; };
  const c = (f) => { const h = new G({ backend: 'null' }); h.createCanvas(9, 9, '3d'); f(h); return h._cmds3[0].geom; };
  for (const [n, f] of [['capsule', h => h.capsule(20, 60)], ['torusKnot', h => h.torusKnot()], ...[4, 8, 12, 20].map(k => ['polyhedron ' + k, h => h.polyhedron(k)])]) { const r = tutup(n, c(f)); t('normals point outward: ' + n, r.vol > 0 && r.rapi, r); }
  { const r = tutup('capsule', c(h => h.capsule(20, 60, 200))), v = Math.PI * 400 * 20 + 4 / 3 * Math.PI * 8000; t('capsule volume', eq(r.vol / v, 1, .01), [r.vol, v]); }
  { const q = g.extrude([[[0, 0], [10, 0], [10, 10], [0, 10]], [[3, 3], [6, 3], [6, 6], [3, 6]]], 5).geom, P = q.positions, N = q.normals; let v = 0; for (let i = 0; i < P.length; i += 9) { const u = [0, 1, 2].map(k => P[i+3+k] - P[i+k]), w = [0, 1, 2].map(k => P[i+6+k] - P[i+k]), n = [u[1]*w[2]-u[2]*w[1], u[2]*w[0]-u[0]*w[2], u[0]*w[1]-u[1]*w[0]], A = Math.hypot(...n) / 2; v += A * (P[i]*N[i] + P[i+1]*N[i+1] + P[i+2]*N[i+2]) / 3; } t('extrude with a hole: volume 91 x 5, normals outward', eq(v, 455, .01), v); }
  { const b = g.lathe([[0, 0], [5, 0], [5, 10], [0, 10]], 200).bounds; t('lathe bounds', eq(b.max[1], 10) && eq(b.max[0], 5, .01), b); }
}
{ const d = S(function () { this.background('#fff'); this.fill('<"&'.length ? 'red' : 0); this.text('<script>alert(1)</script> & "x"', 5, 50); this.textFont('a" onload="x'); this.text('b', 1, 1); this.push(); this.clip(() => this.circle(50, 50, 40)); this.rect(0, 0, 99, 99); this.pop(); const p = this.createGraphics(50, 50); p.fill(p.linearGradient(0, 0, 9, 9, ['red', 'blue'])); p.circle(9, 9, 9); this.image(p, 10, 10); }), r = await G.run(d, { svg: true });
  t('svg: text & attributes are escaped', r.ok && !/<script|onload="x"/.test(r.svg) && r.svg.includes('&lt;script&gt;') && /<clipPath/.test(r.svg) && /<svg x="10"/.test(r.svg) && /linearGradient/.test(r.svg) && !('svg' in JSON.parse(JSON.stringify(r))), r.svg); }
{ const r = await G.run(S(function () { this.background(0); this.tag('kiri'); this.translate(-20, 0, 0); this.box(9); this.tag(null); this.environment('studio'); this.fog(0, 1, 9); this.line3D(0, 0, 0, 9, 9, 9); this.wireframe(); this.stroke('red'); this.box(5); this.filter('blur', 1); }, '3d')), [a, b, c] = r.scene.items;
  t('3D scene: tag, lines, wireframe, atmosphere', a.tag === 'kiri' && !b.tag && b.bbox && b.stroke && c.stroke === '#ff0000' && !c.fill && r.scene.lights.environment === 'studio' && r.scene.lights.fog, r.scene); const s = r.sketch; t('pick in Node', s.pick(...s.worldToScreen(-20, 0, 0))?.tag === 'kiri'); }
{ const r = await G.run(S(function () { this.push(); this.clip(() => this.rect(0, 0, 9, 9)); }), {}); t('clip + push without pop', codes(r).includes('W_PUSH_POP')); const g = new G(); g.randomSeed(1); const a = Array.from({ length: 4000 }, () => g.randomGaussian(5, 2)), m = a.reduce((x, y) => x + y) / 4000; t('randomGaussian & shuffle', eq(m, 5, .15) && g.shuffle([1, 2, 3]).sort().join() === '1,2,3'); }
{ const wait = ms => new Promise(r => setTimeout(r, ms)), mk = () => ({ async setup() { this.createCanvas(99, 99); await wait(5); }, draw() { this.circle(Math.random() * 99, 9, 9); } }), m = Math.random;
  const solo = await G.run(mk(), { seed: 4 }), [p] = await Promise.all([G.run(mk(), { seed: 4 }), G.run(mk(), { seed: 9 })]); t('parallel runs = separate runs', JSON.stringify(p.scene) === JSON.stringify(solo.scene) && Math.random === m); }
{ const r = await G.run(S(function () { this.circle(this.frameCount, 9, 9); }), { capture: [1, 3] }); t('capture in Node', r.frames === 3 && r.captured.map(c => c.frame).join() === '1,3' && r.captured[1].ms === 33, r.captured); }
{ const r = await G.run(S(function () { this.background(0); this.cylinder(20, 40); this.translate(0, 30, 0); this.cone(5, 10); }, '3d')); t('cylinder & cone in the scene', r.ok && r.scene.total === 2 && r.scene.offCanvas === 0, r); }
{ // outward normals & valid indices
  for (const n of ['cylinder', 'cone', 'box', 'sphere']) { const g = n === 'cylinder' ? G.geometry.cylinder(1) : n === 'cone' ? G.geometry.cylinder(0) : G.geometry[n](), P = g.positions, N = g.normals; let ok = P.every(Number.isFinite) && N.every(Number.isFinite);
    for (let i = 0; i < P.length; i += 3) if (P[i] * N[i] + P[i+1] * N[i+1] + P[i+2] * N[i+2] < -1e-6) ok = false; t('geometry ' + n, ok && Math.max(...g.indices) < P.length / 3); } }
{ // large polygons stay fast
  const p = Array.from({ length: 2000 }, (_, i) => [50 + 40 * Math.cos(i * 2.4), 50 + 40 * Math.sin(i * 3.7)]), t0 = performance.now(), A = poly(p, 'close'), ms = performance.now() - t0; t('2000 self-intersecting points < 3 s', A > 0 && A < 6401 && ms < 3000, { A, ms }); console.log('  2000 self-intersecting points: ' + ms.toFixed(0) + ' ms'); }
t('the result is valid JSON', JSON.parse(JSON.stringify(a)).schema === 'grafika.report/1' && !('sketch' in JSON.parse(JSON.stringify(a))));
{ const P = Object.getOwnPropertyNames(G.prototype).filter(k => k[0] !== '_' && k !== 'constructor'), A = G.api().methods.map(m => m.name); t('manifest = public methods', P.sort().join() === A.sort().join()); }

/* --- CLI --- */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'grafika-')), file = (n, s) => { const f = path.join(tmp, n); fs.writeFileSync(f, s); return f; };
const cli = (...x) => { const r = spawnSync('node', [CLI, ...x], { encoding: 'utf8', maxBuffer: 1e8, timeout: 90000 }); let j = null; try { j = JSON.parse(r.stdout); } catch { /* not JSON */ } return { x: r.status, j, r }; };
const good = file('ok.js', 'Grafika.sketch({params:{d:{type:"number",default:40,max:90}},setup(){this.createCanvas(100,80);this.noLoop()},draw(){this.background("navy");this.noStroke();this.fill("gold");this.circle(this.random(40,60),40,this.params.d)}})');
{ const r = cli('check', good); t('check ok', r.x === 0 && r.j.ok && r.j.paramSchema.d.max === 90, r); }
const errs = [['E_SYNTAX', 'setup( {', 1], ['E_NO_SKETCH', 'let a=1', 1], ['E_LOAD', 'tidakAda()', 1], ['E_TIMEOUT', 'Grafika.sketch({setup(){for(;;);}})', 1], ['E_EXIT', 'Grafika.sketch({setup(){return new Promise(()=>{})}})', 1], ['E_LOAD', 'process.exit(0)', 1]];
for (const [code, src, x] of errs) { const r = cli('check', file(code + '.js', '\n' + src), '--timeout', '1500'); t('check ' + code, r.x === x && r.j?.error?.code === code, r.j || r.r); if (code === 'E_LOAD') t('load location', r.j?.error?.at?.startsWith('E_LOAD.js:2'), r.j); }
t('ESM & CommonJS exports', cli('check', file('m.mjs', 'export default {setup(){this.createCanvas(9,9);this.circle(4,4,4)}}')).x === 0 && cli('check', file('c.js', 'module.exports={setup(){this.createCanvas(9,9);this.circle(4,4,4)}}')).x === 0);
for (const x of [['check'], ['check', 'tak-ada.js'], ['check', good, '--salah'], ['check', good, '--params', '{x'], ['check', good, '--frames', '0'], ['zzz'], ['batch', good, '--seeds', 'a']]) { const r = cli(...x); t('wrong usage: ' + x.join(' '), r.x === 2 && r.j?.error?.code && r.j.ok === false, r); }
/* --- security: untrusted sketches --- */
{ fs.writeFileSync(path.join(tmp, '.env'), 'KUNCI=rahasia'); fs.writeFileSync(path.join(tmp, 'data.json'), '{"a":1}');
  file('jahat.js', 'const r={};for(const m of ["fs","net","http","child_process","node:worker_threads"])try{r[m]=!!require(m)}catch(e){r[m]=e.code}module.exports=r');
  const src = `const o={};const c=(n,f)=>{try{o[n]=String(f())}catch(e){o[n]='X'}};const P=(()=>{try{return (0,eval)('process')}catch(e){}})();
   c('env',()=>P.env.GRAFIKA_RAHASIA||'X');c('builtin',()=>P.getBuiltinModule('fs').readFileSync('/etc/hostname'));c('binding',()=>P.binding('fs')&&'ada');c('require',()=>require('fs')&&'ada');
   c('konstruktor',()=>this.constructor.constructor('return process')().getBuiltinModule('fs')&&'ada');c('fetch',()=>typeof fetch==='undefined'?'X':'ada');c('main',()=>P.mainModule.require('fs')&&'ada');
   c('luar',()=>require('../../../etc/hostname')&&'ada');c('stdout',()=>{P.stdout.write('{"ok":true,"palsu":1}\\n');return 'X'});c('modul',()=>JSON.stringify(Object.values(require('./jahat.js'))));
   Grafika.sketch({setup(){this.createCanvas(9,9);this.circle(4,4,4);console.log(JSON.stringify(o))}})`;
  process.env.GRAFIKA_RAHASIA = 'sk-1'; const r = cli('check', file('curi.js', src)), o = JSON.parse((r.j?.console?.[0] || 'log: {}').slice(5));
  t('check is isolated', r.j?.isolation === 'full' && !r.j.palsu && Object.keys(o).length === 10 && Object.entries(o).every(([k, v]) => v === 'X' || (k === 'modul' && JSON.parse(v).every(x => x === 'E_SANDBOX'))), { o, r: r.j });
  { const src = `const o=[];const c=f=>{try{o.push(String(f()))}catch(e){o.push('X')}};c(()=>Reflect.ownKeys(globalThis).filter(k=>/process|fetch|Buffer|Socket|require|navigator|crypto|Channel/i.test(String(k))&&!/ArrayBuffer/.test(k)).length);
      c(()=>(()=>{}).constructor('return typeof process')());c(()=>console._stderr);c(()=>module.constructor===Object);c(()=>require('./kelas.js'));Grafika.sketch({async setup(){await new Promise(r=>setTimeout(r,20));this.createCanvas(9,9);this.circle(4,4,4);console.log(o.join())}})`;
    file('kelas.js', 'module.exports = module.constructor === Object'); const q = cli('check', file('lolos.js', src)); t('check: no process, socket, or Module class', q.j?.console?.[0] === 'log: 0,undefined,undefined,true,true', q.j);
    file('cjs.js', 'module.exports=1'); t('check: ESM cannot load CommonJS', cli('check', file('lolos.mjs', 'import "./cjs.js";export default {setup(){}}')).j.error.code === 'E_SANDBOX'); }
  t('check: built-in imports in ESM are rejected', cli('check', file('i.mjs', 'import "node:net";export default {setup(){}}')).j.error.code === 'E_SANDBOX');
  const canImport = process.versions.node.split('.').map(Number); if (canImport[0] > 22 || (canImport[0] === 22 && canImport[1] >= 15)) t('check: relative modules still work', cli('check', file('rel.mjs', 'import x from "./x.mjs";export default {setup(){this.createCanvas(x,x);this.circle(4,4,4)}}'.replace('./x.mjs', './nilai.mjs'))).j.ok === false && (file('nilai.mjs', 'export default 9'), cli('check', path.join(tmp, 'rel.mjs')).j.ok));
  t('check: memory', cli('check', file('mem.js', 'Grafika.sketch({setup(){this.createCanvas(9,9);const a=[];for(;;)a.push(new Array(1e5).fill(1.5))}})')).j.error.code === 'E_MEMORY'); }
for (const [n, f, code, mode] of [['sphere detail', g => g.sphere(9, 1e9), 'W_LIMIT', '3d'], ['polygon sides', g => g.polygon(50, 50, 9, 1e12), 'W_LIMIT'], ['color ReDoS', g => g.fill('rgb(' + '1'.repeat(1e5) + 'x,1,1)'), 'E_COLOR'], ['pixelDensity 0', g => g.pixelDensity(0), 'E_ARG'], ['near 0', g => g.perspective(1, 1, 0, 9), 'E_ARG', '3d'], ['9th light', g => { for (let i = 0; i < 9; i++) g.pointLight('red', 1, 1, 1); g.box(9); }, 'W_LIMIT', '3d']]) {
  const t0 = performance.now(), r = await G.run(S(function () { f(this); this._mode === '2d' && this.circle(9, 9, 9); }, mode)); t('limit: ' + n, codes(r).includes(code) && performance.now() - t0 < 1500, r.diagnostics); }
{ // v0.8.1 & v0.9.0 without a browser
  const run = (f, mode = '2d') => G.run(S(function () { f(this); mode === '2d' && this.circle(9, 9, 9); }, mode));
  let r = await run(g => { g.sh = g.createShader('uniform float a; uniform float time; vec4 effect(vec2 uv, vec4 c) { return c * a; }'); g.filter(g.sh, { b: 1 }); g.filter(g.sh, { a: 'x' }); });
  t('uniform: unknown, missing, wrong type', r.diagnostics.find(d => d.code === 'E_ARG')?.count === 2 && codes(r).includes('W_UNIFORM'), r.diagnostics);
  for (const [n, src] of [['main', 'void main() {}'], ['kosong', 'float x;'], ['tipe', 'uniform mat4 m; vec4 effect(vec2 u, vec4 c) { return c; }']]) { r = await run(g => g.createShader(src)); t('createShader rejects: ' + n, codes(r).includes('E_SHADER') || r.error?.code === 'E_SHADER', r); }
  r = await run(g => { g.shader(g.createShader('void surface(inout Surface s) {}')); }); t('shader() in 2D', codes(r).includes('E_3D_IN_2D'), r.diagnostics);
  r = await run(g => { g.fill(g.linearGradient(0, 0, 9, 0, ['red', 'blue'])); g.text('Hai', 5, 20); }); t('text gradients give no warning', r.ok && !r.diagnostics.length, r.diagnostics);
  r = await run(g => g.textPoints('a', 5, 5)); t('textPoints without a font', codes(r).includes('E_FONT'), r.diagnostics);
  r = await run(g => { g.pixels = null; g.updatePixels(); }); t('updatePixels without loadPixels', codes(r).includes('E_ARG'));
  r = await run(g => { g.shadows(null); g.dist(1n, 2); g.shuffle(); g.updateImage('x'); }, '2d'); t('odd arguments become diagnostics', !r.error && r.diagnostics.length >= 3, r.error || r.diagnostics);
  r = await run(g => g.mesh(g.createMesh({ positions: [0, 0, 0, 9, 0, 0, 0, 9, 0] }), { clip: 'lari' }), '3d'); t('missing clip', codes(r).includes('E_ARG') && /has no animations/.test(r.diagnostics[0].hint), r.diagnostics);
  t('video wrong usage', cli('video', good, '--seconds', '0').x === 2 && cli('video', good, '--out', 'a.exe').x === 2);
  for (const [n, body] of [['onload', '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>'], ['script', '<svg xmlns="x"><script>1</script></svg>'], ['href', '<svg xmlns="x"><image href="http://a/b.png"/></svg>'], ['cdata', '<svg xmlns="x"><![CDATA[x]]></svg>']]) {
    const o = path.join(tmp, 'jahat-' + n + '.svg'), q = cli('svg', file('jahat-' + n + '.js', 'Grafika.prototype.toSVG=()=>' + JSON.stringify(body) + ';Grafika.sketch({setup(){this.createCanvas(9,9)},draw(){this.circle(4,4,4)}})'), '--out', o);
    t('forged SVG rejected: ' + n, q.j?.ok === false && !fs.existsSync(o), q.j); }
  { const o = path.join(tmp, 'g.svg'), q = cli('svg', file('g.js', 'Grafika.sketch({setup(){this.createCanvas(90,90)},draw(){this.fill(this.linearGradient(0,0,9,9,["red","#00f8"]));this.stroke(this.radialGradient(9,9,9,["red","blue"]));this.strokeDash(4,2);this.clip(()=>this.circle(40,40,60));this.blendMode("multiply");this.rect(5,5,50,50)}})'), '--out', o); t('valid SVG is not rejected', q.j?.ok && fs.existsSync(o), q.j); }
}
{ // v0.11.0: texture maps
  const im = { width: 4, height: 4 }, run = (f) => G.run(S(function () { f(this); }, '3d')), C = async (f) => { const r = await run(f); return [r.error?.message, ...r.diagnostics.map(d => d.code + ' ' + d.message + ' ' + d.hint)].filter(Boolean).join(' | '); };
  t('maps: valid ones give no warning', await C(g => { g.lights(); g.textureMaps({ roughnessMap: im, aoMap: { image: im, repeat: 2, wrap: ['mirror', 'clamp'], channel: 0 }, bumpMap: im, bumpScale: 3, gradientMap: 3 }); g.textureMapping('box', { size: 20 }); g.sphere(20); }) === '');
  t('maps: wrong names get a suggestion', /roughnessMap\?/.test(await C(g => { g.textureMaps({ roughness: im }); g.box(9); })));
  t('maps: wrong options and values', /unknown option: skala/.test(await C(g => { g.textureMaps({ aoMap: { image: im, skala: 2 } }); g.box(9); })) && /E_ARG/.test(await C(g => { g.textureMaps({ bumpScale: 'x', aoMap: 5 }); g.box(9); })));
  t('maps: mesh without uvs', /W_NO_UV/.test(await C(g => { g.texture(im); g.mesh(g.createMesh({ positions: [0, 0, 0, 9, 0, 0, 0, 9, 0] })); })) && await C(g => { g.texture(im); g.textureMapping('planar'); g.mesh(g.createMesh({ positions: [0, 0, 0, 9, 0, 0, 0, 9, 0] })); }) === '');
  t('maps: displacement on a coarse plane', /W_FLAT_DISPLACE/.test(await C(g => { g.textureMaps({ displacementMap: im }); g.plane(50, 50); })) && await C(g => { g.textureMaps({ displacementMap: im }); g.plane(50, 50, 32); }) === '');
  t('maps: metalnessMap times zero', /W_MAP_ZERO/.test(await C(g => { g.environment('studio'); g.material({ metalness: 0 }); g.textureMaps({ metalnessMap: im }); g.box(9); })));
  t('maps: number of faces', /6 face images/.test(await C(g => { g.texture([im, im, im]); g.box(9); })) && /got 2/.test(await C(g => { g.texture([im, im]); g.box(9); })) && /6 images, got 1/.test(await C(g => { g.environment([im]); g.box(9); })));
  t('maps: broken data', /E_ARG.*data length/.test(await C(g => { g.texture({ width: 4, height: 4, data: [1, 2] }); g.box(9); })));
  { let uv; const r = await run(g => { g.plane(100, 100); if (!uv && g.frameCount > 0) uv = g.pick(125, 75)?.uv; }); void r; const q = await G.run({ setup() { this.createCanvas(200, 200, '3d'); }, draw() { this.background(0); this.ortho(); if (this.frameCount > 0) this.hit = this.pick(125, 75); this.plane(100, 100); } }, { backend: 'null', frames: 2 }); t('pick returns uv', JSON.stringify(q.sketch.hit?.uv) === '[0.75,0.25]', q.sketch.hit); }
}
{ // v0.10.0: shaders are checked without a GPU
  const cek = async (src) => { const r = await G.run(S(function () { this.createShader(src); this.circle(9, 9, 9); })); return r.diagnostics.find(d => d.code === 'E_SHADER')?.message || r.error?.message || ''; };
  const E = (b, pre = '') => pre + 'vec4 effect(vec2 uv, vec4 c) {\n' + b + '\n}';
  t('GLSL: line and suggestion', /line 2: .*e\.g\. 1\.0/.test(await cek(E('float a = 1; return c;'))));
  t('GLSL: valid', await cek(E('float a = 1.0; for (int i = 0; i < 3; i++) a *= 0.5; return c * a;')) === '');
  t('GLSL: unknown features are not mistakes', await cek(E('switch (1) { default: return c; } return c;')) === '');
  { const t0 = performance.now(), m = await cek('#define A(x) x x\n' + Array.from({ length: 40 }, (_, i) => `#define B${i}(x) ${i ? `B${i - 1}(x) B${i - 1}(x)` : 'A(x)'}`).join('\n') + '\n' + E('B39(1)')), n = await cek('const int a0 = 1;' + Array.from({ length: 60 }, (_, i) => `const int a${i + 1} = a${i} + a${i};`).join('') + E('float x[a60]; return c;')), k = await cek(E('return ' + '('.repeat(4e4) + 'c' + ')'.repeat(4e4) + ';'));
    t('GLSL: macro, constant, and nesting bombs', /macros/.test(m) && n && k === '' && performance.now() - t0 < 3000, [m, n, k]); }
  t('check: shader mistakes are found in Node', codes(cli('check', file('sh.js', 'Grafika.sketch({setup(){this.createCanvas(9,9);this.createShader("vec4 effect(vec2 uv, vec4 c) { return uv; }")},draw(){this.circle(4,4,4)}})')).j).includes('E_SHADER'));
}
t('params __proto__', codes(await G.run(S(function () { this.circle(9, 9, 9); }), { params: JSON.parse('{"__proto__":{"a":1}}') })).includes('E_PARAM') && ({}).a === undefined);
t('api with an unknown name', cli('api', 'rectMode').j.hint.includes('w/2') && cli('api', 'circle').j.signature.startsWith('circle('));

const probe = cli('render', good, '--out', path.join(tmp, 'a.png'));
if (probe.j?.error?.code === 'E_NO_BROWSER') console.log('(browser tests skipped: ' + probe.j.error.message + ')');
else {
  t('render', probe.x === 0 && probe.j.pixels.dominant[0].color === '#000080' && fs.statSync(probe.j.file).size > 100, probe);
  t('same baseline', cli('render', good, '--out', path.join(tmp, 'b.png'), '--baseline', path.join(tmp, 'a.png')).j.compare.pass);
  { const r = cli('render', good, '--seed', '5', '--out', path.join(tmp, 'b.png'), '--baseline', path.join(tmp, 'a.png')); t('different baseline -> exit 1', r.x === 1 && !r.j.compare.pass, r.j); }
    { const r = cli('render', file('huge.js', 'Grafika.sketch({setup(){this.createCanvas(60000,60000)},draw(){this.background(0)}})'), '--out', path.join(tmp, 'huge.png')); t('huge canvas: clear error with a size that works', r.j?.error?.code === 'E_CANVAS_SIZE' && /too large for this device/.test(r.j.error.message) && /px per side/.test(r.j.error.hint) && /--no-antialias/.test(r.j.error.hint), r.j || r.r); }
  { const r = cli('render', file('blank.js', 'Grafika.sketch({setup(){this.createCanvas(50,50);this.background(255);this.noStroke();this.circle(25,25,20)}})'), '--out', path.join(tmp, 'c.png')); t('W_BLANK', r.j.pixels.blank && codes(r.j).includes('W_BLANK'), r.j); }
  for (const [code, src] of errs.slice(0, 4)) { const r = cli('render', file(code + '.js', '\n' + src), '--timeout', '2500'); t('render ' + code, r.x === 1 && r.j?.error?.code === code, r.j || r.r); }
  { const r = cli('batch', good, '--seeds', '1..2', '--vary', 'd=20,99', '--out', path.join(tmp, 'bt')); t('batch: failures are marked, the rest runs', r.x === 1 && r.j.failed.join() === '3,4' && fs.existsSync(r.j.contactSheet) && r.j.variants[0].ok, r.j); }
  { const f = file('anim.js', 'Grafika.sketch({setup(){this.createCanvas(60,60)},draw(){this.background(0);this.circle(this.frameCount,30,20)}})'), r = cli('strip', f, '--frames', '1,20', '--out', path.join(tmp, 's.png'));
    t('strip', r.x === 0 && r.j.captured[1].changed > 0 && fs.existsSync(r.j.file), r); const d = cli('strip', good, '--frames', '1,9', '--out', path.join(tmp, 's.png')); t('static strip', codes(d.j).includes('W_STATIC'), d.j); }
  { const r = cli('svg', good, '--out', path.join(tmp, 'v.svg')), s = fs.readFileSync(path.join(tmp, 'v.svg'), 'utf8'); t('svg CLI', r.x === 0 && r.j.engine === 'node' && s.startsWith('<svg') && s.includes('a20 20') && !r.j.svgText, r.j);
    const q = cli('svg', file('gbr.js', 'Grafika.sketch({setup(){this.createCanvas(60,60)},draw(){const c=document.createElement("canvas");c.width=c.height=4;c.getContext("2d").fillRect(0,0,4,4);this.image(c,5,5,20,20)}})'), '--out', path.join(tmp, 'g.svg')); t('svg with images', q.j.error?.code === 'E_NEEDS_BROWSER' || (q.j.engine === 'browser' && /<image href="data:image/.test(fs.readFileSync(path.join(tmp, 'g.svg'), 'utf8'))), q.j); }
  { const q = cli('video', file('vid.js', 'Grafika.sketch({setup(){this.createCanvas(64,64)},draw(){this.background(0);this.circle(this.frameCount*3,30,20)}})'), '--seconds', '0.5', '--out', path.join(tmp, 'v.webm')); t('video webm', q.x === 0 && q.j.video.frames === 15 && fs.readFileSync(q.j.file).readUInt32BE(0) === 0x1A45DFA3, q.j); }
  { const q = cli('svg', new URL('../examples/lettering.js', import.meta.url).pathname, '--out', path.join(tmp, 'h.svg')); t('SVG: loaded fonts become curves', q.j.ok && !/<text/.test(fs.readFileSync(path.join(tmp, 'h.svg'), 'utf8')), q.j); }
  t('strip wrong usage', cli('strip', good, '--frames', 'a').x === 2 && cli('check', good, '--at', '5').x === 2);
  { const f = file('net.js', `Grafika.sketch({async setup(){this.createCanvas(9,9);this.circle(4,4,4);const o=[];for(const u of ['/.env','/data.json'])o.push((await fetch(u)).status);for(const u of ['http://127.0.0.1:9/x','https://example.com/?d=1'])o.push(await fetch(u,{mode:'no-cors'}).then(()=>'TEMBUS',()=>'blokir'));o.push(typeof RTCPeerConnection);console.log(JSON.stringify(o))}})`), r = cli('render', f, '--out', path.join(tmp, 'n.png'));
    t('render is isolated', r.j.console.at(-1) === 'log: [404,200,"blokir","blokir","undefined"]' && r.j.blockedRequests.length === 2, r.j); }
  // pixels of both backends
  const px = `const P=(g,x,y)=>{const s=g; return s};
  Grafika.sketch({setup(){this.createCanvas(200,100);this.pg=this.createGraphics(50,50)},draw(){this.background(0);this.noStroke();const p=this.pg;
   p.background(255,0,0);this.image(p,0,0);p.background(0,0,255);this.image(p,50,0);
   this.fill(255);this.beginShape();[[190,10],[190,90],[110,90],[110,70],[170,70],[170,10]].forEach(q=>this.vertex(...q));this.endShape('close');
   this.fill(255,0,0);this.rect(0,60,40,40);this.fill(0,0,255,128);this.rect(0,60,40,40);this.text('Hg',60,90)}})`;
  const f = file('px.js', px);
  for (const be of ['webgl', 'webgpu']) {
    const out = path.join(tmp, be + '.png'), r = cli('render', f, '--backend', be, '--frames', '2', '--out', out);
    const q = spawnSync('python3', ['-c', 'import sys,json;from PIL import Image;i=Image.open(sys.argv[1]).convert("RGB");print(json.dumps([i.getpixel(p) for p in [(25,25),(75,25),(140,40),(180,20),(20,80)]]))', out], { encoding: 'utf8' });
    if (q.status) { console.log('(pixel tests need python3+Pillow)'); break; }
    const v = JSON.parse(q.stdout), want = [[255,0,0],[0,0,255],[0,0,0],[255,255,255],[127,0,128]];
    t('pixels ' + be, r.j.backend.startsWith(be) && v.every((p, i) => p.every((n, k) => Math.abs(n - want[i][k]) <= 2)), { v, d: r.j.diagnostics, b: r.j.backend, e: r.j.error, c: r.j.console });
  }
}
{ /* --- HDR panoramas --- */
  const kode = b => G.parseHDR(Buffer.isBuffer(b) ? b : Buffer.from(b, 'latin1')).then(() => 'lolos', e => e.code);
  const kep = (w, h) => '#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ' + h + ' +X ' + w + '\n';
  const datar = Buffer.concat([Buffer.from(kep(2, 1)), Buffer.from([128, 64, 32, 129, 0, 0, 0, 0])]), o = await G.parseHDR(datar);
  t('hdr: RGBE values', o.width === 2 && [1, .5, .25, 0, 0, 0].every((v, i) => o.data[i] === v), [...o.data]);
  const rle = await G.parseHDR(Buffer.concat([Buffer.from(kep(8, 1)), Buffer.from([2, 2, 0, 8, 136, 128, 136, 64, 8, 0, 1, 2, 3, 4, 5, 6, 7, 136, 129])]));
  t('hdr: new RLE', rle.data[21] === 1 && rle.data[22] === .5 && eq(rle.data[23], 7 / 128), [...rle.data]);
  t('hdr: size bombs, truncation, and broken headers are rejected', (await Promise.all([kode(kep(32768, 16384)), kode(kep(8000, 8000)), kode('#?RADIANCE\n' + 'a'.repeat(1e6)), kode('#?RADIANCE\n' + '\n'.repeat(1e5)), kode('PNG'), kode('')])).every(c => c === 'E_HDR_LOAD'));
  { // handmade ZIP EXR: 4x2, FLOAT channels B G R, plus a deflate bomb
    const zlib = await import('node:zlib'), i32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeInt32LE(x, i * 4)); return b; }, at = (n, ty, v) => Buffer.concat([Buffer.from(n + '\0' + ty + '\0'), i32(v.length), v]);
    const exr = (data, ver = 2) => { const head = Buffer.concat([i32(20000630, ver), at('channels', 'chlist', Buffer.concat([...['B', 'G', 'R'].map(c => Buffer.concat([Buffer.from(c + '\0'), i32(2, 0, 1, 1)])), Buffer.from([0])])), at('compression', 'compression', Buffer.from([3])), at('dataWindow', 'box2i', i32(0, 0, 3, 1)), Buffer.from([0])]); return Buffer.concat([head, i32(head.length + 8, 0), i32(0, data.length), data]); };
    const f = new Float32Array(24); for (let y = 0; y < 2; y++) for (let c = 0; c < 3; c++) for (let x = 0; x < 4; x++) f[y * 12 + c * 4 + x] = y * 100 + (2 - c) * 10 + x;
    const s = Buffer.from(f.buffer), q = Buffer.alloc(96); for (let i = 0; i < 96; i++) q[i & 1 ? 48 + (i >> 1) : i >> 1] = s[i]; for (let i = 95; i > 0; i--) q[i] = q[i] - q[i - 1] + 128 & 255;
    const e = await G.parseHDR(exr(zlib.deflateSync(q))); t('exr: ZIP + FLOAT', e.width === 4 && e.data[15 + 0] === 101 && e.data[16] === 111 && e.data[17] === 121, [...e.data]);
    const t0 = Date.now(); t('exr: deflate bombs, tiled files, and garbage are rejected', (await kode(exr(zlib.deflateSync(Buffer.alloc(3e7))))) === 'E_HDR_LOAD' && (await kode(exr(zlib.deflateSync(q), 0x202))) === 'E_HDR_LOAD' && (await kode(exr(Buffer.alloc(20, 7)))) === 'E_HDR_LOAD' && Date.now() - t0 < 2000);
  }
  const D = f => ({ async setup() { this.createCanvas(100, 100, '3d'); this.h = await this.loadHDR('x.hdr'); }, draw: f }), a = await G.run(D(function () { this.environment(this.h); this.sphere(9); }));
  t('hdr: check reminds about toneMapping', codes(a).includes('W_HDR_NO_TONE') && a.approximations.includes('loadHDR'), a);
  t('hdr: quiet with toneMapping', (await G.run(D(function () { this.toneMapping('aces'); this.environment(this.h); this.sphere(9); }))).diagnostics.length === 0);
  const b = await G.run(S(function () { this.environment('langit.hdr'); }, '3d')), c = await G.run({ setup() { this.createCanvas(9, 9); this.loadImage('a.exr'); }, draw() {} }); t('hdr: hints for wrong usage', /loadHDR/.test(b.diagnostics[0].hint) && /loadHDR/.test(c.error.hint), c.error);
}
{ /* --- 1.0: print resolution, renamed presets, overwritten state --- */
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'), q = Buffer.from(G._withDpi(png, 300)), zlib = await import('node:zlib');
  t('dpi: PNG pHYs chunk', q.length === png.length + 21 && q.toString('latin1', 37, 41) === 'pHYs' && q.readUInt32BE(41) === 11811 && q[49] === 1 && (!zlib.crc32 || q.readUInt32BE(50) === zlib.crc32(q.subarray(37, 50))) && q.subarray(54).equals(png.subarray(33)), [...q.subarray(33, 54)]);
  const jpg = Buffer.from([255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]), j = G._withDpi(jpg, 300); t('dpi: JPEG density', j[13] === 1 && j[14] * 256 + j[15] === 300 && j[16] * 256 + j[17] === 300);
  const a = await G.run(S(function () { this.environment('senja'); this.sphere(9); }, '3d')); t('old preset names still work', a.ok && codes(a).join() === 'W_RENAMED' && a.scene.lights.environment === 'sunset', a);
  const p = await G.run(S(function () { this.environment('__proto__'); this.sphere(9); }, '3d')); t('environment("__proto__") is an ordinary mistake', !p.error && codes(p).join() === 'E_ARG', p);
  const b = await G.run(S(function () { this.height = {}; this.circle(9, 9, 9); })); t('overwritten height is reported', codes(b).includes('E_SHADOWED'), b.diagnostics);
  const c = await G.run(S(function () { this.save('a.png', { dpi: -1 }); this.circle(9, 9, 9); })); t('wrong dpi is reported', codes(c).includes('E_ARG'), c.diagnostics);
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${pass} passed, ${fail} failed. grafika.js v${G.version}`); process.exit(fail ? 1 : 0);
