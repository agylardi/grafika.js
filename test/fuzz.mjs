// Random wrong arguments for every public method, and damaged files for every parser.
// Nothing may crash with an unstructured error, produce NaN, hang, or use unbounded memory.
// Run: node test/fuzz.mjs [seed] [rounds]   Without a seed a new one is chosen and printed, so a failure can be repeated.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import fs from 'node:fs'; import os from 'node:os';
const G = createRequire(import.meta.url)('../grafika.js'), SELF = fileURLToPath(import.meta.url), [, , A, B, JOB] = process.argv;
const seed = Number(A) || 1 + Math.floor(Math.random() * 2147483645), rounds = Number(B) || 60;
let s = seed; const R = () => (s = s * 16807 % 2147483647) / 2147483647, pick = a => a[Math.floor(R() * a.length)];
const found = new Map(), report = (k, m) => { if (!found.has(k)) { found.set(k, m); console.log('FOUND ' + k + ' | ' + String(m).slice(0, 260)); } };
const SKIP = new Set(['remove', 'loop', 'save', 'saveCanvas', 'createCanvas']), FILES = ['hdr', 'exr', 'gltf', 'obj', 'font', 'shader'];

async function method(name) {
  const odd = [null, undefined, NaN, 0, -1, 'x', [], {}, () => {}, [[]], [[0, 0]], [NaN, NaN], '__proto__', Symbol('s'), 1n], numbers = [0, -1, 1e9, -1e9, 1e-9, 0.5, 1e300, NaN, 'x', null], ps = G.api(name).params;
  const show = a => typeof a === 'symbol' ? 'Symbol' : typeof a === 'bigint' ? '1n' : typeof a === 'function' ? 'function' : typeof a === 'string' ? a.slice(0, 12) : Number.isNaN(a) ? 'NaN' : a === undefined ? 'undefined' : JSON.stringify(a);
  for (const mode of ['2d', '3d']) for (let t = 0; t < rounds; t++) {
    const g = new G({ backend: 'null', svg: mode === '2d', inspect: true, _manual: true, _dt: 16 }); g.createCanvas(100, 100, mode); g._handlers = { draw() {} };
    const args = Array.from({ length: pick([0, ps.length, ps.length, ps.length, ps.length + 2]) }, (_, i) => { const p = ps[Math.min(i, ps.length - 1)]; return !p || R() < 0.25 ? pick(odd) : p.type === 'number' ? pick(numbers) : /^'/.test(p.type) ? pick(p.type.match(/'([^']+)'/g).map(v => v.slice(1, -1))) : p.type === 'Color' ? pick(['red', '#fff', 0, NaN, 'zz']) : pick(odd); });
    const what = mode + ' ' + name + '(' + args.map(show).join(', ') + ')', t0 = performance.now();
    try {
      const r = g[name](...args); if (r && r.then) await Promise.race([r.catch(e => { if (!(e instanceof G.Error)) report(what, e); }), 0]);
      if (mode === '2d') g.circle(5, 5, 5);
      g._safeFrame(0, true); g.inspect(); if (g.error && g.error.code === 'E_RUNTIME') report('frame ' + name, g.error.message + ' <- ' + what);
      if (g._svg && /="[^"]*NaN/.test(g.toSVG())) report('NaN in SVG ' + name, what);
    } catch (e) { if (!(e instanceof G.Error)) report('crash ' + name, e + ' <- ' + what); }
    if (performance.now() - t0 > 2000) report('slow ' + name, what);
    for (const q of g._segs || []) { const v = q.tri || q; if (v.some && v.some(n => n !== n)) report('NaN ' + name, what); }
  }
}

function exr() { // 4x2, uncompressed, FLOAT B G R
  const i32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeInt32LE(x, i * 4)); return b; }, at = (n, ty, v) => Buffer.concat([Buffer.from(n + '\0' + ty + '\0'), i32(v.length), v]);
  const row = y => Buffer.concat([i32(y, 48), Buffer.from(new Float32Array(12).fill(y + 1).buffer)]), h = Buffer.concat([i32(20000630, 2), at('channels', 'chlist', Buffer.concat([...['B', 'G', 'R'].map(c => Buffer.concat([Buffer.from(c + '\0'), i32(2, 0, 1, 1)])), Buffer.from([0])])), at('compression', 'compression', Buffer.from([0])), at('dataWindow', 'box2i', i32(0, 0, 3, 1)), Buffer.from([0])]);
  return Buffer.concat([h, i32(h.length + 16, 0, h.length + 16 + 56, 0), row(0), row(1)]);
}
function glb() { // one triangle, an animated node
  const bin = Buffer.concat([Buffer.from(new Float32Array([0, 0, 0, 10, 0, 0, 0, 10, 0]).buffer), Buffer.from(new Uint16Array([0, 1, 2, 0]).buffer), Buffer.from(new Float32Array([0, 1, 0, 0, 0, 5, 0, 0]).buffer)]);
  let j = JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, children: [1] }, { translation: [1, 0, 0] }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }], materials: [{ pbrMetallicRoughness: { baseColorFactor: [1, 0, 0, 1] } }],
    animations: [{ name: 'move', samplers: [{ input: 2, output: 3 }], channels: [{ sampler: 0, target: { node: 0, path: 'translation' } }] }], buffers: [{ byteLength: bin.length }], bufferViews: [[0, 36], [36, 8], [44, 8], [52, 24]].map(([o, n]) => ({ buffer: 0, byteOffset: o, byteLength: n })),
    accessors: [[0, 5126, 3, 'VEC3'], [1, 5123, 3, 'SCALAR'], [2, 5126, 2, 'SCALAR'], [3, 5126, 2, 'VEC3']].map(([bufferView, componentType, count, type]) => ({ bufferView, componentType, count, type })) });
  while (j.length % 4) j += ' ';
  const u = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32LE(x, i * 4)); return b; };
  return Buffer.concat([u(0x46546C67, 2, 28 + j.length + bin.length, j.length, 0x4E4F534A), Buffer.from(j), u(bin.length, 0x004E4942), bin]);
}
const ab = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.length), file = f => fs.readFileSync(new URL('../examples/' + f, import.meta.url));
const SHADER = `uniform float k; uniform sampler2D t;
#define TWICE(x) ((x) * 2.0)
float f(vec2 p) { float a = 0.0; for (int i = 0; i < 4; i++) { a += TWICE(noise(p * float(i))); if (a > 3.0) break; } return a; }
vec4 effect(vec2 uv, vec4 color) { vec3 c = mix(color.rgb, texture(t, uv).rgb, clamp(f(uv) * k, 0.0, 1.0)); return vec4(c, color.a); }`;
const KIND = {
  hdr: [() => file('venice_sunset_512.hdr'), b => G.parseHDR(b), 4], exr: [exr, b => G.parseHDR(b), 20],
  gltf: [glb, async b => { const m = await G._parsers.gltf(ab(b), 'a.glb', 100); if (m.clips && m.clips.length) { const r = await G.run({ setup() { this.createCanvas(9, 9, '3d'); }, draw() { this.mesh(m, { clip: m.clips[0].name, time: 0.5 }); } }); if (r.error && r.error.code === 'E_RUNTIME') throw new Error(r.error.message); } }, 20],
  obj: [() => file('cube.obj'), b => G.parseOBJ(b.toString('latin1')), 20],
  // loadFont() treats every error as "no outlines", so only hangs and memory matter here
  font: [() => file('CrimsonText-Bold.ttf'), b => G._parsers.font(ab(b)).then(o => { for (const c of 'Aégü%') for (const k of o.glyph(o.id(c.codePointAt(0)))) o.segments(k); }).catch(() => {}), 4],
  shader: [() => Buffer.from(SHADER), async b => { const r = await G.run({ setup() { this.createCanvas(9, 9); this.createShader(b.toString('latin1')); }, draw() { this.circle(4, 4, 4); } }); if (r.error && r.error.code === 'E_RUNTIME') throw new Error(r.error.message); }, 20]
};
async function files(kind) {
  const [make, parse, n] = KIND[kind], good = make(), text = '{}()[];,.0123456789-+*/"\\n abcxyz'; await parse(Buffer.from(good)); // the original must be fine
  for (let i = 0; i < rounds * n / 4; i++) {
    let b = Buffer.from(good); const how = i % 5, start = s;
    if (how === 0) b = b.subarray(0, Math.floor(R() * b.length));
    else if (how === 4) { const p = Math.floor(R() * b.length), q = Math.floor(R() * Math.min(400, b.length)); b = Buffer.concat([b.subarray(0, p), b.subarray(p, p + q), b.subarray(p)]); }
    else for (let k = how === 1 ? 1 : 12; k--;) b[Math.floor(R() * (how === 3 ? Math.min(600, b.length) : b.length))] = kind === 'obj' || kind === 'shader' || R() < 0.3 ? text.charCodeAt(Math.floor(R() * text.length)) : Math.floor(R() * 256);
    const t0 = performance.now(); try { await parse(b); } catch (e) { if (!(e instanceof G.Error)) report(kind + ' ' + e.constructor.name + ' ' + String(e.message).slice(0, 50), (e.stack || '').split('\n')[1] + ' (state ' + start + ')'); }
    if (performance.now() - t0 > 5000) report('slow ' + kind, 'state ' + start);
  }
}

if (JOB) { process.on('unhandledRejection', e => { if (!(e instanceof G.Error)) report('promise ' + JOB, e.stack || e); }); await (JOB.startsWith('file:') ? files(JOB.slice(5)) : method(JOB)); process.exit(found.size ? 1 : 0); }
const jobs = [...G.api().methods.map(m => m.name).filter(n => !SKIP.has(n)), ...FILES.map(f => 'file:' + f)], total = jobs.length; let bad = 0;
const work = async () => { for (let j; (j = jobs.shift());) await new Promise(done => {
  const p = spawn(process.execPath, ['--max-old-space-size=2048', SELF, seed, rounds, j], { stdio: ['ignore', 'pipe', 'pipe'] }); let out = '', late = false; const k = setTimeout(() => { late = true; p.kill('SIGKILL'); }, 60000 + rounds * 500);
  p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
  p.on('close', c => { clearTimeout(k); if (c) { bad++; console.log('FAILED ' + j + (late ? ': did not finish' : '') + '\n' + out.split('\n').filter(l => late || c > 1 || l.startsWith('FOUND')).slice(-8).join('\n')); } done(); });
}); };
await Promise.all(Array.from({ length: Math.max(2, os.availableParallelism()) }, work));
console.log('fuzz: ' + total + ' targets, ' + bad + ' failed (seed ' + seed + ', rounds ' + rounds + ')');
process.exitCode = bad ? 1 : 0;
