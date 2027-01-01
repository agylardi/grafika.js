#!/usr/bin/env node
// Agent benchmark: grades sketches from their rendered picture. See README.md.
//   node bench.mjs list                                   all tasks
//   node bench.mjs workspace <library> <folder>           a folder for one agent: instructions, tasks, assets, and a check command
//   node bench.mjs check <library> <task> <file> [--log results.jsonl]   one attempt
//   node bench.mjs report <results.jsonl...>              tables in Markdown
//   node bench.mjs verify [library]                       the reference solutions pass, and wrong pictures do not
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
import { TASKS, VERSION, Wrong } from './tasks.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, '..'), require = createRequire(import.meta.url), MAX = 5;
const MODULES = process.env.BENCH_MODULES || path.join(HERE, 'node_modules');
const PAGE = (head, type) => `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>html,body{margin:0;background:#777;overflow:hidden}canvas{display:block}</style>${head}</head><body><script${type} src="sketch.js"></script></body></html>`;
export const LIBRARIES = {
  grafika: { name: 'grafika.js', version: () => JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version, page: PAGE('<script src="/lib/grafika.js"></script>', ''), files: { '/lib/grafika.js': path.join(ROOT, 'grafika.js') },
    how: 'grafika.js is loaded as the global `Grafika`; `sketch.js` is a classic script that calls `Grafika.sketch({...})`. Its documentation is in `docs/` in this folder (start with `docs/AGENTS.md`; the command line tool it mentions is not available here).', docs: ['AGENTS.md', 'docs/GUIDE.md', 'grafika.d.ts'] },
  p5: { name: 'p5.js', version: () => lib('p5/package.json').version, page: PAGE('<script src="/lib/p5.js"></script>', ''), files: { '/lib/p5.js': 'p5/lib/p5.js' },
    how: 'p5.js 1.11 is loaded; `sketch.js` is a classic script in global mode (`function setup() {...}`, `function draw() {...}`).', docs: [] },
  three: { name: 'three.js', version: () => lib('three/package.json').version, page: PAGE('<script type="importmap">{"imports":{"three":"/lib/three/build/three.module.js","three/addons/":"/lib/three/examples/jsm/"}}</script>', ' type="module"'), folder: ['/lib/three/', 'three'],
    how: 'three.js r170 is available; `sketch.js` is a module that starts with `import * as THREE from \'three\'` and may import from `three/addons/...`. The page has no canvas yet: create a renderer and add it to `document.body`.', docs: [] }
};
const lib = f => JSON.parse(fs.readFileSync(path.join(MODULES, f), 'utf8'));
const MIME = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.png': 'image/png', '.obj': 'text/plain', '.wasm': 'application/wasm' };
const sleep = ms => new Promise(f => setTimeout(f, ms));

// ---------- picture: a plain 8 bit PNG as written by Chromium ----------
export function decode(buf) {
  let at = 8, w = 0, h = 0, n = 0; const parts = [];
  while (at < buf.length) { const len = buf.readUInt32BE(at), type = buf.toString('latin1', at + 4, at + 8), d = buf.subarray(at + 8, at + 8 + len); if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); if (d[8] !== 8 || d[12]) throw new Error('unexpected PNG'); n = { 2: 3, 6: 4 }[d[9]]; } if (type === 'IDAT') parts.push(d); at += len + 12; }
  const raw = zlib.inflateSync(Buffer.concat(parts)), s = w * n, px = new Uint8Array(s * h);
  for (let y = 0; y < h; y++) { const f = raw[y * (s + 1)]; for (let i = 0; i < s; i++) { const a = i >= n ? px[y * s + i - n] : 0, b = y ? px[(y - 1) * s + i] : 0, c = i >= n && y ? px[(y - 1) * s + i - n] : 0; let p = 0; if (f === 1) p = a; else if (f === 2) p = b; else if (f === 3) p = (a + b) >> 1; else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; } px[y * s + i] = raw[y * (s + 1) + 1 + i] + p; } }
  const at2 = (x, y) => { const i = (y * w + x) * n; return [px[i], px[i + 1], px[i + 2]]; };
  return { w, h, at: at2, each(f) { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) f(at2(x, y), x, y); } };
}

// ---------- one attempt ----------
let browser;
async function open() {
  if (browser) return browser;
  let pw; try { pw = require('playwright'); } catch { throw new Error('Playwright is missing: npm install && npx playwright install chromium'); }
  return (browser = await pw.chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', ...(process.platform === 'linux' ? ['--use-angle=swiftshader'] : [])] }));
}
export async function attempt(library, task, source) {
  const L = LIBRARIES[library], T = TASKS.find(t => t.id === task), b = await open(), ctx = await b.newContext({ viewport: { width: 400, height: 400 }, deviceScaleFactor: 1, serviceWorkers: 'block' }), messages = []; let page;
  const say = (kind, text) => { text = String(text).replace(/\s+/g, ' ').slice(0, 400); if (messages.length < 8 && !messages.some(m => m.text === text) && !/GPU stall due to ReadPixels|GL Driver Message|Automatic fallback to software WebGL/.test(text)) messages.push({ kind, text }); };
  await ctx.route('**/*', r => { // the page only sees the library, the assets, and the sketch: no network, no other files
    const u = new URL(r.request().url()); if (u.protocol === 'data:' || u.protocol === 'blob:') return r.continue(); if (u.host !== 'bench.test') { say('blocked', 'no network here: ' + u.href); return r.abort(); }
    const send = (body, ext) => r.fulfill({ status: 200, contentType: MIME[ext] || 'application/octet-stream', body });
    if (u.pathname === '/') return send(L.page, '.html'); if (u.pathname === '/sketch.js') return send(source, '.js'); if (u.pathname === '/favicon.ico') return r.fulfill({ status: 204, body: '' });
    let f = null; if (L.files && Object.hasOwn(L.files, u.pathname)) f = path.resolve(MODULES, L.files[u.pathname]); else if (L.folder && u.pathname.startsWith(L.folder[0])) { const base = path.join(MODULES, L.folder[1]); f = path.join(base, decodeURIComponent(u.pathname.slice(L.folder[0].length))); if (!f.startsWith(base + path.sep)) f = null; } else if (/^\/assets\/[\w.-]+$/.test(u.pathname)) f = path.join(HERE, u.pathname);
    if (!f || !fs.existsSync(f) || !fs.statSync(f).isFile()) { say('error', 'file not found: ' + u.pathname); return r.fulfill({ status: 404, body: '' }); }
    return send(fs.readFileSync(f), path.extname(f));
  });
  const load = async () => { // time is virtual: it only passes inside wait()
    if (page) await page.close(); page = await ctx.newPage(); page.on('pageerror', e => say('error', e.message)); page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') say(m.type(), m.text()); }); page.on('dialog', d => d.dismiss());
    await page.clock.install({ time: new Date('2027-01-01T00:00:00Z') }); await page.clock.pauseAt(new Date('2027-01-01T00:00:01Z')); await page.goto('http://bench.test/', { waitUntil: 'load' });
    for (let i = 0; i < 20; i++) { await page.clock.runFor(17); await sleep(i < 10 ? 25 : 10); } await page.waitForLoadState('networkidle'); await page.clock.runFor(100);
  };
  const h = { source, wait: ms => page.clock.runFor(ms), reload: load, async shot() { await sleep(60); return decode(await page.screenshot({ clip: { x: 0, y: 0, width: 400, height: 400 }, animations: 'allow' })); },
    async move(x, y) { await page.mouse.move(x - 2, y); await page.mouse.move(x, y); await h.wait(100); }, async click(x, y) { await h.move(x, y); await page.mouse.down(); await h.wait(50); await page.mouse.up(); await h.wait(100); }, async key(k) { await page.keyboard.down(k); await h.wait(50); await page.keyboard.up(k); await h.wait(100); },
    async drag(x0, y0, x1, y1) { await h.move(x0, y0); await page.mouse.down(); for (let i = 1; i <= 9; i++) { await page.mouse.move(x0 + (x1 - x0) * i / 9, y0 + (y1 - y0) * i / 9); await h.wait(34); } await page.mouse.up(); await h.wait(50); } };
  let pass = false, reason = null, picture = null;
  const work = async () => {
    await load(); const box = await page.evaluate(() => { const c = document.querySelector('canvas'); if (!c) return null; const r = c.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); });
    if (!box) throw new Wrong('there is no canvas on the page'); if (box.join() !== '0,0,400,400') throw new Wrong(`the canvas is ${box[2]} x ${box[3]} at (${box[0]}, ${box[1]}), expected 400 x 400 at (0, 0)`);
    await T.grade(h); pass = true;
  };
  try { await Promise.race([work(), sleep(60000).then(() => { throw new Wrong('no result within 60 seconds'); })]); } catch (e) { reason = e instanceof Wrong ? e.message : 'the sketch could not be graded: ' + String(e.message).split('\n')[0].slice(0, 200); }
  try { picture = await Promise.race([page.screenshot({ timeout: 5000 }), sleep(6000).then(() => null)]); } catch { /* the page is stuck */ }
  await Promise.race([ctx.close(), sleep(3000)]);
  return { pass, reason, messages, picture };
}

// ---------- commands ----------
const readLog = f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
const RULES = `- Write one file per task. The canvas is exactly 400 x 400 CSS pixels in the top left corner of the page (pixel density 1), and it is the only thing on the page. Positions are pixels from the top left corner, x to the right and y down.
- There is no network. Images and models are in \`assets/\`, relative to the page.
- Animation follows time, not the number of frames.
- Each check counts as one attempt. You have at most ${MAX} attempts per task. Think before you check.
- Solve the tasks in order, and go on when a task passes or its attempts are used up.
- Use only the library named here, not the plain Canvas 2D or WebGL API by yourself. Do not look for the grader or for other solutions; judge by the message of the check and by the picture it saves.`;
function workspace(library, dir) {
  const L = LIBRARIES[library], ids = TASKS.map(t => t.id); fs.mkdirSync(path.join(dir, 'assets'), { recursive: true }); fs.cpSync(path.join(HERE, 'assets'), path.join(dir, 'assets'), { recursive: true });
  for (const d of L.docs) { fs.mkdirSync(path.join(dir, 'docs'), { recursive: true }); fs.copyFileSync(path.join(ROOT, d), path.join(dir, 'docs', path.basename(d))); }
  const log = path.resolve(dir, 'results.jsonl');
  fs.writeFileSync(path.join(dir, 'check.mjs'), `// node check.mjs <task id>  grades <task id>.js in this folder\nimport { spawnSync } from 'node:child_process';\nconst id = process.argv[2], r = spawnSync(process.execPath, [${JSON.stringify(path.join(HERE, 'bench.mjs'))}, 'check', ${JSON.stringify(library)}, id, new URL('./' + id + '.js', import.meta.url).pathname.replace(/^\\/([A-Za-z]:)/, '$1'), '--log', ${JSON.stringify(log)}], { stdio: 'inherit' });\nprocess.exitCode = r.status;\n`);
  fs.writeFileSync(path.join(dir, 'TASKS.md'), `# ${ids.length} drawing tasks with ${L.name}\n\n${L.how}\n\n## Rules\n\n${RULES}\n\n## How to check\n\nWrite \`<task id>.js\`, for example \`${ids[0]}.js\`, and run \`node check.mjs ${ids[0]}\`. The answer is PASS or FAIL with the first thing that is wrong, and the console messages of the page. The picture is saved as \`<task id>.png\`.\n\n## Tasks\n\n${TASKS.map(t => `### ${t.id}\n\n${t.text}\n`).join('\n')}`);
  console.log('Ready: give an agent the folder ' + path.resolve(dir) + ' and ask it to follow TASKS.md.');
}
export function summary(rows) { // rows: one line per attempt
  const out = {}; for (const r of rows) { const k = r.run + '|' + r.task, o = (out[r.library] ||= {}); (o[k] ||= { task: r.task, tries: 0, pass: false }).tries++; if (r.pass) { o[k].pass = true; o[k].at = o[k].tries; } } return out;
}
function report(files) {
  const rows = files.flatMap((f, i) => readLog(f).map(r => ({ ...r, run: i }))), S = summary(rows), libs = Object.keys(LIBRARIES).filter(l => S[l]), groups = ['All', ...new Set(TASKS.map(t => t.group))], part = (l, g) => Object.values(S[l]).filter(o => g === 'All' || TASKS.find(t => t.id === o.task).group === g);
  let md = `| | ${libs.map(l => LIBRARIES[l].name).join(' | ')} |\n|---|${libs.map(() => '---|').join('')}\n`; const line = (name, f) => { md += `| ${name} | ${libs.map(f).join(' | ')} |\n`; };
  for (const g of groups) { const n = l => part(l, g); line(`**${g}**: solved`, l => `${n(l).filter(o => o.pass).length} of ${n(l).length}`); line(`${g}: solved at the first attempt`, l => `${n(l).filter(o => o.at === 1).length} of ${n(l).length}`); line(`${g}: attempts per task`, l => (n(l).reduce((a, o) => a + o.tries, 0) / Math.max(1, n(l).length)).toFixed(2)); }
  md += `\n| Task | ${libs.map(l => LIBRARIES[l].name).join(' | ')} |\n|---|${libs.map(() => '---|').join('')}\n`; for (const t of TASKS) md += `| ${t.id} | ${libs.map(l => Object.values(S[l]).filter(o => o.task === t.id).map(o => o.pass ? o.at : 'failed').join(', ') || '-').join(' | ')} |\n`;
  return md;
}
async function verify(only) {
  let bad = 0, n = 0; const ref = {};
  for (const l of Object.keys(LIBRARIES)) { if (only && only !== l && !(l === 'grafika')) continue; ref[l] = (await import('./reference/' + l + '.mjs')).default; }
  for (const l of Object.keys(ref)) { if (only && only !== l) continue; for (const t of TASKS) { const r = ref[l][t.id] ? await attempt(l, t.id, ref[l][t.id]) : { reason: 'no reference solution', messages: [] }; n++; if (!r.pass || r.messages.length) { bad++; console.log(`FAILED ${l} ${t.id}: ${r.reason || 'passes, but with messages'} ${r.messages.map(m => m.text).join(' | ')}`); if (process.env.BENCH_SHOTS && r.picture) fs.writeFileSync(path.join(process.env.BENCH_SHOTS, l + '-' + t.id + '.png'), r.picture); } } console.log(l + ': done'); }
  if (!only || only === 'wrong') { const g = ref.grafika, black = 'Grafika.sketch({ setup() { this.createCanvas(400, 400); this.noLoop(); }, draw() { this.background(0); } });'; for (let i = 0; i < TASKS.length; i++) for (const [what, src] of [['a black canvas', black], ['a white canvas', black.replace('background(0)', 'background(255)')], ['the next task', g[TASKS[(i + 1) % TASKS.length].id]], ['another task', g[TASKS[(i + 11) % TASKS.length].id]]]) { n++; if ((await attempt('grafika', TASKS[i].id, src)).pass) { bad++; console.log(`FAILED ${TASKS[i].id} accepts ${what}`); } } console.log('wrong pictures: done'); }
  console.log(`agent benchmark: ${n - bad} of ${n} checks correct`); return bad;
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, ...a] = process.argv.slice(2), usage = 'Usage: node bench.mjs list | workspace <library> <folder> | check <library> <task> <file> [--log file] | report <file...> | verify [library]\nLibraries: ' + Object.keys(LIBRARIES).join(', ');
  const known = l => { if (!Object.hasOwn(LIBRARIES, l || '')) { console.error(usage); process.exit(2); } };
  if (cmd === 'list') for (const t of TASKS) console.log(t.id + '  (' + t.group + ')\n    ' + t.text);
  else if (cmd === 'workspace' && a[1]) { known(a[0]); workspace(a[0], a[1]); }
  else if (cmd === 'report' && a.length) console.log(report(a));
  else if (cmd === 'verify') { const bad = await verify(a[0]); process.exit(bad ? 1 : 0); }
  else if (cmd === 'check' && a[2]) {
    known(a[0]); const [library, task, file] = a, at = a.indexOf('--log'), log = at > 0 ? a[at + 1] : null; if (!TASKS.some(t => t.id === task)) { console.error('Unknown task ' + task + '. See: node bench.mjs list'); process.exit(2); } if (!fs.existsSync(file)) { console.error('File not found: ' + file); process.exit(2); }
    const before = log ? readLog(log).filter(r => r.task === task && r.library === library) : []; if (before.some(r => r.pass)) { console.log('Already passed. Go on with the next task.'); process.exit(0); } if (before.length >= MAX) { console.log('No attempts left for this task. Go on with the next one.'); process.exit(1); }
    const source = fs.readFileSync(file, 'utf8'), r = await attempt(library, task, source), k = before.length + 1; if (r.picture) fs.writeFileSync(file.replace(/\.m?js$/, '') + '.png', r.picture);
    if (log) fs.appendFileSync(log, JSON.stringify({ version: VERSION, library, libraryVersion: LIBRARIES[library].version(), task, attempt: k, pass: r.pass, reason: r.reason, messages: r.messages.map(m => m.text), bytes: source.length, date: new Date().toISOString() }) + '\n');
    console.log((r.pass ? 'PASS' : 'FAIL: ' + r.reason) + (log ? `  (attempt ${k} of ${MAX})` : '')); for (const m of r.messages) console.log('  page ' + m.kind + ': ' + m.text); process.exit(r.pass ? 0 : 1);
  } else { console.error(usage); process.exit(2); }
}
