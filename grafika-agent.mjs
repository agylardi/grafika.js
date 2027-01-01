#!/usr/bin/env node
/*
 * grafika-agent: the grafika.js command line interface for AI agents and CI.
 * Sketches are treated as UNTRUSTED: no network, no environment, no file access outside
 * their folder (see AGENTS.md, Security). --trust turns this isolation off.
 * stdout is ALWAYS one JSON object (except `types`). Exit: 0 ok, 1 sketch has problems, 2 wrong usage/environment.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import http from 'node:http';
import { createRequire } from 'node:module';
import { execFileSync, spawn } from 'node:child_process';
import nodeModule from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LIB = path.join(HERE, 'grafika.js');
const USAGE = {
  usage: 'node grafika-agent.mjs <command> [options]',
  commands: {
    'api [name]': 'Short API list, or the details of one method',
    'check <sketch.js>': 'Run in Node without a browser: errors, diagnostics, scene content (fast)',
    'render <sketch.js>': 'Render in Chromium to PNG + pixel statistics',
    'batch <sketch.js>': 'Render many variations + one contact sheet',
    'strip <sketch.js>': 'Several animation frames in one image, e.g. --frames 1,20,40,60',
    'svg <sketch.js>': 'Export a 2D sketch as SVG (no browser needed unless it uses images)',
    'video <sketch.js>': 'Export an animation: --out .webm (no other tools), .mp4/.gif (needs ffmpeg), or a folder name (PNG sequence)',
    'types': 'Print the TypeScript declarations (grafika.d.ts)'
  },
  options: {
    '--frames N': 'number of frames (1); strip: list of frames', '--fps N': 'virtual time fps (60)', '--seed N': 'seed random/noise (1)',
    '--params JSON': 'params values, e.g. \'{"n":12}\'', '--items N': 'number of scene items in the report (20)',
    '--seconds S': 'video: duration (4); default fps is 30',
    '--at X,Y': 'check/render: which shapes are at that canvas point',
    '--strict': 'stop at the first error', '--trust': 'turn isolation off (only for your own sketches)', '--timeout MS': 'time limit (30000)',
    '--out PATH': 'render: PNG file; batch: folder', '--backend webgl|webgpu': 'render/batch (webgl)', '--density N': 'pixelDensity (1)', '--no-antialias': 'turn antialiasing off: needs much less GPU memory for very large canvases', '--dpi N': 'render/batch: write the print resolution into the PNG',
    '--baseline PNG': 'render: compare with a reference image', '--tolerance F': 'fraction of pixels allowed to differ (0.001)',
    '--seeds A..B|A,B': 'batch: list of seeds', '--vary k=a,b,c': 'batch: parameter values (repeatable; combined)'
  }
};

class Usage extends Error { constructor(code, msg, hint) { super(msg); this.code = code; this.hint = hint; } }
// Token-friendly JSON: values that fit on one line are not split.
function pack(v, ind = '') {
  const one = JSON.stringify(v);
  if (one === undefined || one.length <= 110 || typeof v !== 'object' || v === null) return one;
  const inner = ind + ' ', arr = Array.isArray(v);
  const parts = arr ? v.map(x => pack(x === undefined ? null : x, inner)) : Object.entries(v).filter(e => e[1] !== undefined).map(([k, x]) => JSON.stringify(k) + ': ' + pack(x, inner));
  return (arr ? '[' : '{') + '\n' + inner + parts.join(',\n' + inner) + '\n' + ind + (arr ? ']' : '}');
}
function emit(o, code) {
  const buf = Buffer.from(pack(o) + '\n');
  for (let i = 0; i < buf.length;) { try { i += fs.writeSync(1, buf, i); } catch (e) { if (e.code !== 'EAGAIN') throw e; } }
  process.exitCode = code;
}

function parseArgs(argv) {
  const o = { _: [], vary: [] };
  const known = new Set(Object.keys(USAGE.options).map(k => k.split(' ')[0].slice(2)));
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { o._.push(a); continue; }
    const eq = a.indexOf('='), k = eq > 0 ? a.slice(2, eq) : a.slice(2);
    if (!known.has(k)) throw new Usage('E_USAGE', 'unknown option: --' + k, 'Options: ' + [...known].map(x => '--' + x).join(' '));
    if (k === 'strict' || k === 'trust' || k === 'no-antialias') { o[k] = true; continue; }
    const v = eq > 0 ? a.slice(eq + 1) : argv[++i];
    if (v === undefined) throw new Usage('E_USAGE', '--' + k + ' needs a value');
    if (k === 'vary') o.vary.push(v); else o[k] = v;
  }
  if (o.at !== undefined) {
    o.at = o.at.split(',').map(Number);
    if (o.at.length !== 2 || !o.at.every(Number.isFinite)) throw new Usage('E_USAGE', '--at must look like X,Y', 'Example: --at 120,80');
  }
  if (o._[0] === 'strip') {
    o.capture = [...new Set((o.frames ?? '1,20,40,60').split(',').map(Number))].sort((a, b) => a - b);
    delete o.frames;
    if (o.capture.some(f => !Number.isInteger(f) || f < 1) || o.capture.length > 64) throw new Usage('E_USAGE', '--frames for strip must be a list of frame numbers (at most 64)', 'Example: --frames 1,20,40,60');
  }
  for (const k of ['frames', 'fps', 'seed', 'items', 'timeout', 'density', 'dpi', 'tolerance']) if (o[k] !== undefined) {
    o[k] = Number(o[k]);
    const whole = ['frames', 'seed', 'items', 'timeout'].includes(k);
    if (!Number.isFinite(o[k]) || (whole && !Number.isInteger(o[k])) || (k !== 'seed' && o[k] < 0) || (['frames', 'fps', 'timeout', 'density', 'dpi'].includes(k) && o[k] === 0)) {
      throw new Usage('E_USAGE', '--' + k + ' is not valid');
    }
  }
  if (o.backend && !['webgl', 'webgpu'].includes(o.backend)) throw new Usage('E_USAGE', '--backend must be webgl or webgpu');
  if (o.params !== undefined) {
    try { o.params = JSON.parse(o.params); } catch (e) { throw new Usage('E_USAGE', '--params is not valid JSON: ' + e.message, 'Example: --params \'{"n":12}\''); }
    if (!o.params || typeof o.params !== 'object' || Array.isArray(o.params)) throw new Usage('E_USAGE', '--params must be a JSON object');
  }
  return o;
}
function sketchPath(o) {
  const f = o._[1];
  if (!f) throw new Usage('E_USAGE', 'no sketch path given', 'Example: node grafika-agent.mjs check sketch.js');
  const p = path.resolve(f);
  if (!fs.existsSync(p) || !fs.statSync(p).isFile()) throw new Usage('E_FILE', 'file not found: ' + f);
  if (!/\.(js|mjs)$/.test(p)) throw new Usage('E_FILE', 'the sketch must be a .js or .mjs file');
  return p;
}
const isModule = (src) => /^\s*(import\s[\w{*'"]|export\s)/m.test(src);
const runOpts = (o) => ({ frames: o.frames ?? 1, fps: o.fps ?? 60, seed: o.seed ?? 1, params: o.params, items: o.items ?? 20, at: o.at, strict: !!o.strict, ...(o._[0] === 'svg' ? { svg: true } : {}) });

function loadLib() {
  const module = { exports: {} };
  vm.compileFunction(fs.readFileSync(LIB, 'utf8'), ['module', 'exports'], { filename: LIB })(module, module.exports);
  return module.exports;
}
const loadError = (e, file) => {
  const m = new RegExp(path.basename(file).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\)?:(\\d+)(?::(\\d+))?').exec(String(e && e.stack));
  return { schema: 'grafika.report/1', ok: false, error: {
    code: e instanceof SyntaxError || (e && e.name === 'SyntaxError') ? 'E_SYNTAX' : e && e.code && /^E_/.test(e.code) ? e.code : 'E_LOAD',
    message: e && e.message || String(e), hint: e && e.hint || '', at: m ? path.basename(file) + ':' + m[1] + (m[2] ? ':' + m[2] : '') : null, phase: 'load' } };
};
const NO_SKETCH = 'the file must call Grafika.sketch({...}) once, or export its definition (module.exports = {...} / export default {...})';

/* ---------- check: a separate, locked-down Node process ----------
 * - empty environment (no API keys to read)
 * - Node permissions (--permission): may only read .js/.mjs modules in the sketch folder; cannot
 *   write, run commands, create workers, or load addons
 * - built-in modules (fs, net, http, ...) and network APIs are removed
 * - memory and time limits; the report uses a separate pipe so sketch stdout cannot forge it
 * This is defense in depth, not a guarantee equal to a virtual machine.
 */
const CHILD = process.argv[2] === '__check';
if (CHILD) {
  const { file, opts, trust } = JSON.parse(process.argv[3]);
  const Grafika = loadLib(), send = fs.writeSync, exit = process.exit.bind(process), encode = Buffer.from.bind(Buffer), process_v = process.version;
  globalThis.Grafika = Grafika;
  const logs = [];
  for (const k of ['log', 'info', 'warn', 'error', 'debug']) console[k] = (...a) => { if (logs.length < 20) logs.push(k + ': ' + a.map(String).join(' ').slice(0, 300)); };
  const src = fs.readFileSync(file, 'utf8');
  let req = createRequire(file);
  if (!trust) {
    const deny = (id) => { throw Object.assign(new Error('modul "' + id + '" is not available'), { code: 'E_SANDBOX', hint: 'The sketch runs isolated: only relative (./...) .js/.mjs modules may be loaded. For your own sketches use --trust.' }); };
    // ESM: only relative module files. CommonJS through the Node loader would expose the Module class.
    if (nodeModule.registerHooks) nodeModule.registerHooks({
      resolve(id, ctx, next) { return /^(\.{0,2}\/|file:)/.test(id) ? next(id, ctx) : deny(id); },
      load(url, ctx, next) { const r = next(url, ctx); return r.format === 'module' || r.format === 'module-typescript' ? r : deny(url.split('/').pop()); }
    });
    // our own require(): relative modules are compiled without Node's Module object.
    const cache = new Map(), read = fs.readFileSync;
    const load = (from) => (id) => {
      if (typeof id !== 'string' || !/^\.{1,2}\//.test(id)) return deny(id);
      const base = path.resolve(path.dirname(from), id);
      for (const f of /\.(js|cjs)$/.test(base) ? [base] : [base + '.js', base + '/index.js']) {
        if (cache.has(f)) return cache.get(f).exports;
        let code; try { code = read(f, 'utf8'); } catch { continue; }
        const m = { exports: {} }; cache.set(f, m);
        vm.compileFunction(code, ['module', 'exports', 'require'], { filename: f }).call(m.exports, m, m.exports, load(f));
        return m.exports;
      }
      throw Object.assign(new Error('modul "' + id + '" not found'), { code: 'E_LOAD', hint: 'Paths are relative to the file that loads them, e.g. ./palette.js.' });
    };
    req = load(file);
    // An allow list, not a deny list: process, fetch, Buffer, WebSocket, etc. are all gone.
    // (process.stderr and console._stderr are net.Socket: enough to open a connection.)
    const keep = new Set(('Object Function Array Number parseFloat parseInt Infinity NaN undefined Boolean String Symbol Date Promise RegExp Error AggregateError EvalError ' +
      'RangeError ReferenceError SyntaxError TypeError URIError globalThis JSON Math Intl ArrayBuffer Atomics Uint8Array Int8Array Uint16Array Int16Array Uint32Array Int32Array ' +
      'Float32Array Float64Array Float16Array Uint8ClampedArray BigUint64Array BigInt64Array DataView Map BigInt Set Iterator WeakMap WeakSet WeakRef Proxy Reflect ' +
      'FinalizationRegistry decodeURI decodeURIComponent encodeURI encodeURIComponent escape unescape eval isFinite isNaN SharedArrayBuffer WebAssembly ' +
      'setTimeout clearTimeout setInterval clearInterval queueMicrotask structuredClone URL URLSearchParams TextEncoder TextDecoder atob btoa Grafika').split(' '));
    const now = performance.now.bind(performance), quiet = {};
    for (const k of ['log', 'info', 'warn', 'error', 'debug']) quiet[k] = console[k];
    for (const k of ['table', 'trace', 'group', 'groupEnd', 'time', 'timeEnd', 'assert', 'dir']) quiet[k] = () => {};
    for (const k of Reflect.ownKeys(globalThis)) if (typeof k === 'string' && !keep.has(k)) { try { delete globalThis[k]; } catch { /* kept */ } }
    globalThis.console = quiet;
    globalThis.performance = { now };
  }
  let rep;
  try {
    Grafika._capture = [];
    let exp;
    // Node < 22.15 cannot intercept imports: simple modules (export default without imports) are turned
    // into plain scripts, the rest is rejected. Without this, `import net from 'node:net'` gets through.
    let code = src, esm = isModule(src);
    if (esm && !trust && !nodeModule.registerHooks) {
      code = src.replace(/^([ \t]*)export\s+default\b/m, '$1module.exports =');
      if (/^\s*(import|export)\b/m.test(code)) throw Object.assign(new Error('sketches with imports cannot be isolated on Node ' + process_v), { code: 'E_SANDBOX', hint: 'Update Node to 22.15 or later, or put everything in one file with Grafika.sketch({...}).' });
      esm = false;
    }
    if (esm) exp = (await import(pathToFileURL(file))).default;
    else {
      const module = { exports: {} };
      vm.compileFunction(code, ['module', 'exports', 'require'], { filename: file })(module, module.exports, req);
      if (module.exports && (module.exports.setup || module.exports.draw)) exp = module.exports;
    }
    const cap = Grafika._capture; Grafika._capture = null;
    const found = exp ? { def: exp, opts: {} } : cap[0];
    if (!found) throw Object.assign(new Error('no sketch in the file'), { code: 'E_NO_SKETCH', hint: NO_SKETCH });
    rep = await Grafika.run(found.def, { global: found.opts.global, ...opts, params: { ...found.opts.params, ...opts.params }, backend: 'null' });
    if (rep.svg) Object.defineProperty(rep, 'svgText', { value: rep.svg, enumerable: true });
    rep.paramSchema = Grafika.paramsOf(found.def);
    if (cap.length > 1) rep.note = 'the file has ' + cap.length + ' sketches; only the first was checked';
  } catch (e) { rep = loadError(e, file); }
  if (logs.length) rep.console = logs;
  const buf = encode(JSON.stringify(rep) + '\n');
  for (let i = 0; i < buf.length;) { try { i += send(3, buf, i); } catch (e) { if (e.code !== 'EAGAIN') throw e; } }
  exit(0);
}

// Modules a sketch may read: .js/.mjs in its folder (no node_modules, no hidden files).
function readable(dir, depth = 0, out = []) {
  let list = []; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { /* unreadable */ }
  for (const e of list) {
    if (e.name[0] === '.' || e.name === 'node_modules' || out.length >= 400) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory() && depth < 3) readable(p, depth + 1, out);
    else if (e.isFile() && /\.(js|mjs|cjs)$/.test(e.name)) out.push(p);
  }
  return out;
}

async function runNode(o) {
  const file = fs.realpathSync(sketchPath(o)), ms = o.timeout ?? 30000, self = fs.realpathSync(fileURLToPath(import.meta.url));
  const flag = ['--permission', '--experimental-permission'].find(f => process.allowedNodeEnvironmentFlags.has(f));
  const args = ['--max-old-space-size=2048', '--no-warnings'];
  if (!o.trust && flag) {
    const files = new Set([self, fs.realpathSync(LIB), file, ...readable(path.dirname(file))]);
    // Node reads package.json to decide the module type
    for (let d = path.dirname(file); ; d = path.dirname(d)) { files.add(path.join(d, 'package.json')); if (d === path.dirname(d)) break; }
    for (let d = path.dirname(self); ; d = path.dirname(d)) { files.add(path.join(d, 'package.json')); if (d === path.dirname(d)) break; }
    args.push(flag, ...[...files].map(f => '--allow-fs-read=' + f));
  }
  const rep = await new Promise((res) => {
    const c = spawn(process.execPath, [...args, self, '__check', JSON.stringify({ file, opts: runOpts(o), trust: !!o.trust })],
      { env: o.trust ? process.env : {}, cwd: path.dirname(file), stdio: ['ignore', 'ignore', 'pipe', 'pipe'] });
    let out = '', err = '', hung = false;
    const t = setTimeout(() => { hung = true; c.kill('SIGKILL'); }, ms);
    c.stdio[3].on('data', d => { if (out.length < 5e7) out += d; });
    c.stderr.on('data', d => { if (err.length < 1e5) err += d; });
    c.on('error', e => { clearTimeout(t); res(loadError(e, file)); });
    c.on('close', (code) => {
      clearTimeout(t);
      if (hung) return res(timeoutReport(ms));
      try { return res(JSON.parse(out)); } catch { /* no report */ }
      const oom = /heap out of memory|Allocation failed/i.test(err);
      res({ schema: 'grafika.report/1', ok: false, error: oom
        ? { code: 'E_MEMORY', message: 'the sketch ran out of memory', hint: 'Use fewer shapes, or stop arrays that keep growing.', phase: 'run' }
        : { code: 'E_EXIT', message: 'the sketch stopped the process (exit ' + code + ')', hint: 'Do not call process.exit(), and make sure every Promise settles.', phase: 'run' } });
    });
  });
  rep.isolation = o.trust ? 'off (--trust)' : flag ? 'full' : 'partial (this Node lacks --permission; update to 22 LTS or later)';
  return rep;
}
async function check(o) { const rep = await runNode(o); emit({ command: 'check', ...rep }, rep.ok ? 0 : 1); }
const timeoutReport = (ms) => ({ schema: 'grafika.report/1', ok: false, error: { code: 'E_TIMEOUT', message: 'did not finish within ' + ms + ' ms', hint: 'Look for an endless loop or an await that never settles; or raise --timeout.', phase: 'run' } });

/* ---------- render/batch: Chromium through Playwright ---------- */
async function playwright() {
  const roots = [process.cwd() + '/', HERE + '/'];
  try { roots.push(execFileSync('npm', ['root', '-g'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() + '/'); } catch { /* npm is missing */ }
  for (const r of roots) for (const n of ['playwright', 'playwright-core']) {
    try { return createRequire(r + 'x.js')(n); } catch { try { return createRequire(import.meta.url)(path.join(r, n)); } catch { /* try the next one */ } }
  }
  throw new Usage('E_NO_BROWSER', 'Playwright not found', 'npm i -D playwright && npx playwright install chromium. Without a browser, `check` still works.');
}

async function withBrowser(file, o, fn) {
  const pw = await playwright(), root = path.dirname(file), src = fs.readFileSync(file, 'utf8');
  const MIME = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.gif': 'image/gif', '.avif': 'image/avif', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.mp4': 'video/mp4', '.webm': 'video/webm', '.csv': 'text/csv', '.txt': 'text/plain', '.obj': 'text/plain', '.hdr': 'application/octet-stream', '.exr': 'application/octet-stream', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.css': 'text/css' };
  const url = '/' + encodeURIComponent(path.basename(file));
  const mod = isModule(src);
  const page0 = '<!DOCTYPE html><meta charset="utf-8"><link rel="icon" href="data:,"><body><script>window.module={exports:{}};window.exports=module.exports</script>' +
    '<script src="/__grafika.js"></script><script>if(typeof Grafika==="undefined")window.Grafika=module.exports;window.module={exports:{}};window.exports=module.exports;Grafika._capture=[];window.__err=null;' +
    'addEventListener("error",e=>{if(!window.__err)window.__err={name:e.error&&e.error.name,message:e.message,at:(e.filename||"").split("/").pop()+":"+e.lineno+":"+e.colno}});</script>' +
    (mod ? '<script type="module">try{const m=await import(' + JSON.stringify(url) + ');window.__def=m.default}catch(e){window.__err=window.__err||{name:e.name,message:e.message}}window.__loaded=true</script>'
         : '<script src="' + url + '"></script><script>window.__loaded=true</script>');
  const server = http.createServer((q, r) => {
    let p; try { p = decodeURIComponent(q.url.split('?')[0]); } catch { r.writeHead(400).end(); return; }
    // only our own page: reject other sites (DNS rebinding) and cross-origin embedding
    if (q.headers.host !== '127.0.0.1:' + server.address().port || q.method !== 'GET') return void r.writeHead(403).end();
    r.setHeader('cross-origin-resource-policy', 'same-origin');
    r.setHeader('x-content-type-options', 'nosniff');
    if (!o.trust) r.setHeader('content-security-policy', "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' data: blob:; form-action 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'");
    if (p === '/') return void r.writeHead(200, { 'content-type': 'text/html' }).end(page0);
    if (p === '/__grafika.js') return void r.writeHead(200, { 'content-type': 'text/javascript' }).end(fs.readFileSync(LIB));
    const f = path.resolve(root, '.' + p);
    // hidden files (.env, .git) and file types that are not sketch assets are never served
    const hidden = p.split('/').some(x => x[0] === '.'), type = MIME[path.extname(f).toLowerCase()];
    let ok = false; try { ok = !hidden && !!type && (fs.realpathSync(f) + path.sep).startsWith(fs.realpathSync(root) + path.sep) && fs.statSync(f).isFile(); } catch { /* not found */ }
    if (!ok) return void r.writeHead(404).end();
    r.writeHead(200, { 'content-type': type }).end(fs.readFileSync(f));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  let browser;
  try {
    const args = ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--enable-unsafe-webgpu'];
    if (process.platform === 'linux') args.push('--use-angle=swiftshader', '--enable-features=Vulkan', '--use-webgpu-adapter=swiftshader');
    if (!o.trust) args.push('--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp');
    try {
      // Chromium's process sandbox: on when the system allows it (not possible as root on Linux).
      if (process.platform === 'linux' && process.getuid() === 0) browser = await pw.chromium.launch({ args });
      else try { browser = await pw.chromium.launch({ args, chromiumSandbox: true }); } catch { browser = await pw.chromium.launch({ args }); }
    } catch (e) { throw new Usage('E_NO_BROWSER', 'Chromium failed to start: ' + e.message.split('\n')[0], 'npx playwright install chromium'); }
    return await fn(browser, 'http://127.0.0.1:' + server.address().port + '/');
  } finally { if (browser) await browser.close().catch(() => {}); server.close(); }
}

async function isolated(browser, o, base) {
  const ctx = await browser.newContext({ acceptDownloads: false, serviceWorkers: 'block' }), blocked = new Set();
  if (!o.trust) { // network access only to our own small server
    await ctx.route('**/*', (route) => {
      const u = route.request().url();
      if (u.startsWith(base) || /^(data|blob):/.test(u)) return route.continue();
      if (blocked.size < 10) blocked.add(u.slice(0, 120));
      return route.abort();
    });
    await ctx.addInitScript(() => { for (const k of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'WebTransport']) delete window[k]; });
  }
  return { ctx, blocked };
}
// A page holding sketch code can return anything: accept only PNG data URLs.
const isPng = (u) => typeof u === 'string' && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(u);

// One variation = one new page: no state leaks between variations.
async function shoot(browser, base, o, extra = {}) {
  const { ctx, blocked } = await isolated(browser, o, base);
  const page = await ctx.newPage(), logs = [], ms = o.timeout ?? 30000;
  page.on('console', m => { if (logs.length < 20 && !/GL Driver Message/.test(m.text())) { if (!o.trust && /Content Security Policy/.test(m.text())) { const b = /'((?:https?|wss?):[^']+)'/.exec(m.text()); if (b && blocked.size < 10) blocked.add(b[1].slice(0, 120)); return; } logs.push(m.type() + ': ' + m.text().slice(0, 300)); } });
  const job = (async () => {
    if (extra._sink) await page.exposeFunction('__frame', extra._sink);
    await page.goto(base);
    await page.waitForFunction('window.__loaded', null, { timeout: ms });
    const { _sink, _video, _thumb, _baseline, ...more } = extra;
    return page.evaluate(async ({ opts, NO_SKETCH, thumb, baseline, video }) => {
      const cap = Grafika._capture; Grafika._capture = null;
      const exp = window.__def || (module.exports && (module.exports.setup || module.exports.draw) ? module.exports : null);
      if (window.__err && !exp && !cap.length) {
        return { report: { schema: 'grafika.report/1', ok: false, error: { code: window.__err.name === 'SyntaxError' ? 'E_SYNTAX' : 'E_LOAD', message: window.__err.message, hint: '', at: window.__err.at || null, phase: 'load' } } };
      }
      const found = exp ? { def: exp, opts: {} } : cap[0];
      if (!found) return { report: { schema: 'grafika.report/1', ok: false, error: { code: 'E_NO_SKETCH', message: 'no sketch in the file', hint: NO_SKETCH, phase: 'load' } } };
      const { canvas, parent, ...own } = found.opts;
      const all = { ...own, ...opts, params: { ...own.params, ...opts.params } };
      const b64 = async (blob) => { const u = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); }); return u.slice(u.indexOf(',') + 1); };
      if (video) {
        try {
          if (video.seconds) { const v = await Grafika.video(found.def, { ...all, seconds: video.seconds, fps: video.fps }); return { report: JSON.parse(JSON.stringify(v.report)), webm: v.blob ? await b64(v.blob) : null }; }
          let c = null, x;
          const rep = await Grafika.run(found.def, { ...all, onFrame: async (cv) => {
            if (!c) { c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; x = c.getContext('2d', { willReadFrequently: true }); }
            x.globalCompositeOperation = 'copy'; x.drawImage(cv, 0, 0);
            const blob = video.png ? await new Promise(r => c.toBlob(r)) : new Blob([x.getImageData(0, 0, c.width, c.height).data]);
            return window.__frame(c.width, c.height, await b64(blob));
          } });
          return { report: JSON.parse(JSON.stringify(rep)) };
        } catch (e) { return { report: { schema: 'grafika.report/1', ok: false, error: { code: e.code || 'E_VIDEO', message: e.message, hint: e.hint || '' } } }; }
      }
      const rep = await Grafika.run(found.def, all);
      const out = { report: JSON.parse(JSON.stringify(rep)), svg: rep.svg }, g = rep.sketch;
      if (rep.captures.length) out.shots = rep.captures.map(({ frame, canvas: v }) => {
        const k = Math.min(1, thumb / Math.max(v.width, v.height)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(v.width * k)); c.height = Math.max(1, Math.round(v.height * k));
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        return { frame, url: c.toDataURL() };
      });
      if (g._backend && !rep.error) {
        out.png = g.toDataURL();
        if (thumb) {
          const img = await createImageBitmap(await (await fetch(out.png)).blob()), k = Math.min(1, thumb / Math.max(img.width, img.height));
          const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); out.thumb = c.toDataURL();
        }
        if (baseline) {
          const load = async u => createImageBitmap(await (await fetch(u)).blob());
          out.compare = Grafika.compare(await load(out.png), await load(baseline));
        }
      }
      return out;
    }, { opts: { ...runOpts(o), ...more, backend: o.backend || 'webgl', pixelDensity: o.density ?? 1, ...(o['no-antialias'] ? { antialias: false } : {}) }, NO_SKETCH, thumb: _thumb, baseline: _baseline, video: _video });
  })();
  let timer;
  const r = await Promise.race([job.catch(e => ({ report: { schema: 'grafika.report/1', ok: false, error: { code: /Timeout/.test(e.name) ? 'E_TIMEOUT' : 'E_PAGE', message: e.message.split('\n')[0], hint: '' } } })),
    new Promise(res => { timer = setTimeout(() => res({ report: timeoutReport(ms), hung: true }), ms); })]);
  clearTimeout(timer);
  for (const k of ['png', 'thumb']) if (r[k] !== undefined && !isPng(r[k])) delete r[k];
  if (r.shots) r.shots = r.shots.filter(x => x && isPng(x.url)).map(x => ({ frame: Number(x.frame), url: x.url }));
  if (!r.report || typeof r.report !== 'object') r.report = { schema: 'grafika.report/1', ok: false, error: { code: 'E_PAGE', message: 'the page returned no report', hint: '' } };
  if (logs.length) r.report.console = logs;
  if (blocked.size) r.report.blockedRequests = [...blocked];
  if (!r.hung) await ctx.close(); // a stuck page is closed together with the browser
  return r;
}
const savePng = (file, dataUrl, dpi) => { fs.mkdirSync(path.dirname(file), { recursive: true }); let b = Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'); if (dpi) b = loadLib()._withDpi(b, dpi); fs.writeFileSync(file, b); };

async function render(o) {
  const file = sketchPath(o), out = path.resolve(o.out || path.basename(file).replace(/\.m?js$/, '') + '.png');
  let base64;
  if (o.baseline) {
    if (!fs.existsSync(o.baseline)) throw new Usage('E_FILE', 'baseline not found: ' + o.baseline, 'Render once without --baseline, inspect the image, then use it as the reference.');
    base64 = 'data:image/png;base64,' + fs.readFileSync(o.baseline).toString('base64');
  }
  const r = await withBrowser(file, o, (b, u) => shoot(b, u, o, { _baseline: base64 }));
  const rep = { command: 'render', ...r.report };
  if (r.png) { savePng(out, r.png, o.dpi); rep.file = out; }
  if (r.compare) {
    rep.compare = { ...r.compare, tolerance: o.tolerance ?? 0.001 };
    rep.compare.pass = r.compare.sizeMatch && r.compare.mismatch <= rep.compare.tolerance;
    if (!rep.compare.pass) rep.ok = false;
  }
  emit(rep, rep.ok ? 0 : 1);
}

// Combine small labelled images into one sheet.
async function sheet(b, thumbs, perRow = 0) {
  const { ctx } = await isolated(b, {}, 'about:blank'), page = await ctx.newPage();
  return page.evaluate(async ([T, perRow]) => {
    const im = await Promise.all(T.map(async t => t.url ? createImageBitmap(await (await fetch(t.url)).blob()) : null));
    const w = Math.max(120, ...im.map(i => i ? i.width : 0)), h = Math.max(80, ...im.map(i => i ? i.height : 0)), n = Math.ceil(Math.sqrt(T.length * h / w * 1.2)) || 1, cols = Math.min(T.length, perRow || Math.max(1, n));
    const c = document.createElement('canvas'); c.width = cols * (w + 12) + 12; c.height = Math.ceil(T.length / cols) * (h + 34) + 12;
    const x = c.getContext('2d'); x.fillStyle = '#26282f'; x.fillRect(0, 0, c.width, c.height); x.font = '13px sans-serif';
    T.forEach((t, i) => {
      const X = 12 + i % cols * (w + 12), Y = 12 + Math.floor(i / cols) * (h + 34);
      if (im[i]) x.drawImage(im[i], X, Y); else { x.fillStyle = '#5a2a2a'; x.fillRect(X, Y, w, h); }
      x.fillStyle = '#e8e8ea'; let s = t.label; while (s.length > 4 && x.measureText(s).width > w) s = s.slice(0, -2); x.fillText(s, X, Y + h + 17);
    });
    return c.toDataURL();
  }, [thumbs, perRow]).catch(() => null);
}

// The SVG text comes from the process that runs sketch code, so it can be forged. An SVG holding
// scripts would run when opened in a browser; write it only when every element & attribute is known.
function checkSvg(t) {
  const EL = new Set(['svg', 'g', 'defs', 'path', 'rect', 'text', 'image', 'clipPath', 'linearGradient', 'radialGradient', 'stop']);
  const AT = /^(xmlns|width|height|viewBox|d|fill|stroke|transform|id|offset|x|y|x1|y1|x2|y2|cx|cy|r|opacity|clip-path|preserveAspectRatio|xml:space|gradientUnits|text-anchor|font-(family|size|weight|style)|fill-(opacity|rule)|stroke-(width|opacity|linecap|linejoin|dasharray|dashoffset)|stop-(color|opacity)|style|href)$/;
  const bad = (m) => { throw new Usage('E_SVG_UNSAFE', 'SVG from the sketch was rejected: ' + m, 'The sketch tried to forge SVG output. Do not run this sketch with --trust.'); };
  if (typeof t !== 'string' || !t.startsWith('<svg ')) bad('not an SVG');
  let i = 0;
  while ((i = t.indexOf('<', i)) >= 0) {
    const m = /<(\/?)([A-Za-z]+)((?:\s+[A-Za-z][A-Za-z0-9:-]*="[^"<]*")*)\s*(\/?)>/y; m.lastIndex = i;
    const q = m.exec(t);
    if (!q || !EL.has(q[2])) bad('unknown element at position ' + i + ': ' + t.slice(i, i + 30));
    for (const [, k, v] of q[3].matchAll(/([A-Za-z][A-Za-z0-9:-]*)="([^"]*)"/g)) {
      if (!AT.test(k)) bad('attribute ' + k);
      if (k === 'href' && !/^data:image\/png;base64,[A-Za-z0-9+/=]*$/.test(v)) bad('external href');
      if (k === 'style' && !/^mix-blend-mode:[a-z-]+$/.test(v)) bad('style');
      if (k !== 'href' && k !== 'xmlns' && k !== 'font-family' && /url\((?!#)|:\/\/|javascript:/i.test(v)) bad('address in ' + k);
    }
    i = m.lastIndex;
  }
  return t;
}

async function svg(o) {
  const file = sketchPath(o), out = path.resolve(o.out || path.basename(file).replace(/\.m?js$/, '') + '.svg');
  let rep = await runNode(o), text = rep.svgText, engine = 'node';
  delete rep.svgText;
  // Exact images and text sizes need a browser; use one when available.
  const need = (rep.approximations || []).length > 0 && !(rep.approximations.length === 1 && rep.approximations[0] === 'text' && !/<\/text>/.test(text || ''));
  if (need || (rep.error && rep.error.code === 'E_NEEDS_BROWSER')) {
    try {
      const r = await withBrowser(file, o, (b, u) => shoot(b, u, o));
      if (typeof r.svg === 'string' && r.svg.startsWith('<svg ')) { rep = r.report; text = r.svg; engine = 'browser'; }
    } catch (e) { if (e.code !== 'E_NO_BROWSER') throw e; rep.note = 'Without Playwright: images are skipped and text sizes are estimates.'; }
  }
  delete rep.pixels;
  if (text) { checkSvg(text); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, text); Object.assign(rep, { file: out, bytes: Buffer.byteLength(text), engine }); }
  emit({ command: 'svg', ...rep }, rep.ok ? 0 : 1);
}

// Raw frames for ffmpeg/PNG are fetched one by one; the data length must be exact, so the page
// (which runs sketch code) cannot feed another format to ffmpeg.
async function video(o) {
  const file = sketchPath(o), stem = path.basename(file).replace(/\.m?js$/, ''), out = path.resolve(o.out || stem + '.webm'), ext = path.extname(out).toLowerCase();
  const seconds = o.seconds === undefined ? 4 : Number(o.seconds), fps = o.fps ?? 30, total = Math.round(seconds * fps);
  if (!(total >= 1 && total <= 36000 && fps <= 120)) throw new Usage('E_USAGE', 'unreasonable duration', 'Example: --seconds 6 --fps 30 (at most 36,000 frames).');
  if (!['', '.webm', '.mp4', '.gif'].includes(ext)) throw new Usage('E_USAGE', 'unknown format: ' + ext, 'Use .webm, .mp4, .gif, or a folder name without an extension.');
  const viaFF = ext === '.mp4' || ext === '.gif';
  if (viaFF) { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { throw new Usage('E_NO_FFMPEG', 'exporting ' + ext + ' needs ffmpeg', 'Install ffmpeg, or use --out ' + stem + '.webm, which does not need it.'); } }
  o.timeout ??= 600000;
  fs.mkdirSync(ext ? path.dirname(out) : out, { recursive: true });
  let ff = null, size = null, got = 0, ffErr = '', failed = null;
  const done = (p) => new Promise(r => p.on('close', r));
  let closed = null;
  const sink = async (w, h, b64) => {
    if (failed) return false;
    if (typeof b64 !== 'string' || b64.length > 5.4e8) { failed = 'invalid frame'; return false; }
    const data = Buffer.from(String(b64), 'base64');
    if (got >= total) return false;
    if (!ext) {
      if (data.readUInt32BE(0) !== 0x89504E47) { failed = 'frame is not a PNG'; return false; }
      fs.writeFileSync(path.join(out, stem + '-' + String(++got).padStart(5, '0') + '.png'), data); return true;
    }
    if (!Number.isInteger(w) || !Number.isInteger(h) || w < 2 || h < 2 || w * h > 1e8 || data.length !== w * h * 4 || (size && (size[0] !== w || size[1] !== h))) { failed = 'frame size does not match'; return false; }
    if (!ff) {
      size = [w, h];
      const vf = ext === '.gif' ? ['-filter_complex', 'split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a'] : ['-vf', 'crop=trunc(iw/2)*2:trunc(ih/2)*2,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:v', 'libx264', '-crf', '16', '-preset', 'medium', '-movflags', '+faststart'];
      ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', w + 'x' + h, '-r', String(fps), '-i', 'pipe:0', ...vf, out], { stdio: ['pipe', 'ignore', 'pipe'] });
      closed = done(ff); ff.stderr.on('data', d => { ffErr = (ffErr + d).slice(-500); }); ff.stdin.on('error', () => { failed = 'ffmpeg stopped: ' + ffErr; });
    }
    got++;
    if (!ff.stdin.write(data)) await Promise.race([new Promise(r => ff.stdin.once('drain', r)), closed]);
    return true;
  };
  const r = await withBrowser(file, o, (b, u) => shoot(b, u, o, { fps, items: o.items ?? 0, frames: total, _video: ext === '.webm' ? { seconds, fps } : { png: !ext }, _sink: ext === '.webm' ? null : sink }));
  if (ff) { ff.stdin.end(); const code = await closed; if (code && !failed) failed = 'ffmpeg failed: ' + ffErr; }
  const rep = { command: 'video', ...r.report };
  if (typeof r.webm === 'string' && r.webm.startsWith('GkXfo')) { fs.writeFileSync(out, Buffer.from(r.webm, 'base64')); rep.file = out; }
  else if (got && !failed) { rep.file = out; rep.video = { ...(size ? { width: size[0], height: size[1] } : {}), fps, frames: got, seconds: +(got / fps).toFixed(3) }; }
  if (failed || (!rep.file && rep.ok)) { rep.ok = false; rep.error ||= { code: 'E_VIDEO', message: failed || 'no frames', hint: '' }; }
  emit(rep, rep.ok ? 0 : 1);
}

async function strip(o) {
  const file = sketchPath(o), out = path.resolve(o.out || path.basename(file).replace(/\.m?js$/, '') + '-strip.png');
  const rep = await withBrowser(file, o, async (b, u) => {
    const r = await shoot(b, u, o, { capture: o.capture, items: o.items ?? 0, _thumb: o.capture.length > 16 ? 200 : 320 });
    if (r.shots && r.shots.length) {
      const fps = o.fps ?? 60, url = await sheet(b, r.shots.map(x => ({ url: x.url, label: 'frame ' + x.frame + ' · ' + ((x.frame - 1) / fps).toFixed(2) + ' s' })), r.shots.length <= 5 ? 5 : r.shots.length <= 12 ? 4 : 8);
      if (url) { savePng(out, url); r.report.file = out; }
    }
    return r.report;
  });
  emit({ command: 'strip', ...rep }, rep.ok ? 0 : 1);
}

async function batch(o) {
  const file = sketchPath(o), dir = path.resolve(o.out || path.basename(file).replace(/\.m?js$/, '') + '-batch');
  let seeds = [o.seed ?? 1];
  if (o.seeds) {
    const m = /^(-?\d+)\.\.(-?\d+)$/.exec(o.seeds);
    if (m && +m[2] - +m[1] > 999) throw new Usage('E_USAGE', 'too many seeds (at most 1000)');
    seeds = m ? Array.from({ length: Math.max(0, +m[2] - +m[1] + 1) }, (_, i) => +m[1] + i) : o.seeds.split(',').map(Number);
    if (!seeds.length || seeds.some(s => !Number.isInteger(s))) throw new Usage('E_USAGE', '--seeds is not valid', 'Example: --seeds 1..8 or --seeds 3,7,42');
  }
  let combos = [{}];
  for (const v of o.vary) {
    const i = v.indexOf('=');
    if (i < 1) throw new Usage('E_USAGE', '--vary must look like name=a,b,c');
    // a comma inside parentheses, e.g. hsl(1,2%,3%), is not a separator
    const k = v.slice(0, i), vals = v.slice(i + 1).split(/,(?![^(]*\))/);
    combos = combos.flatMap(c => vals.map(x => ({ ...c, [k]: x })));
  }
  const jobs = combos.flatMap(params => seeds.map(seed => ({ seed, params })));
  if (jobs.length > 1000) throw new Usage('E_USAGE', jobs.length + ' variations exceeds the limit of 1000', 'Reduce --seeds or --vary.');
  const stem = path.basename(file).replace(/\.m?js$/, ''), variants = [], thumbs = [];
  let contact = null;
  await withBrowser(file, o, async (b, u) => {
    for (const [i, j] of jobs.entries()) {
      const r = await shoot(b, u, o, { seed: j.seed, params: { ...o.params, ...j.params }, items: 0, _thumb: jobs.length > 64 ? 160 : 280 });
      const name = stem + '-' + String(i + 1).padStart(3, '0') + '.png', R = r.report;
      if (r.png) savePng(path.join(dir, name), r.png, o.dpi);
      variants.push({ n: i + 1, file: r.png ? name : null, ok: R.ok, seed: j.seed, params: R.params || j.params,
        ...(R.error ? { error: R.error } : {}), ...(R.diagnostics && R.diagnostics.length ? { diagnostics: R.diagnostics.map(d => d.code + (d.api ? ' ' + d.api : '') + ': ' + d.message) } : {}),
        ...(R.pixels ? { coverage: R.pixels.coverage, meanLuminance: R.pixels.meanLuminance, hash: R.pixels.hash } : {}) });
      thumbs.push({ url: r.thumb || null, label: '#' + (i + 1) + ' seed ' + j.seed + ' ' + Object.entries(j.params).map(e => e.join('=')).join(' ') + (R.ok ? '' : ' [FAILED]') });
      if (r.hung) break;
    }
    const url = await sheet(b, thumbs);
    if (url) { contact = path.join(dir, 'contact.png'); savePng(contact, url); }
  });
  const by = {}; for (const v of variants) if (v.hash) (by[v.hash] ||= []).push(v.n);
  const duplicates = Object.values(by).filter(a => a.length > 1);
  const ok = variants.length === jobs.length && variants.every(v => v.ok);
  const rep = { command: 'batch', schema: 'grafika.batch/1', ok, dir, contactSheet: contact, requested: jobs.length, completed: variants.length,
    failed: variants.filter(v => !v.ok).map(v => v.n), duplicates, variants };
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(rep, null, 1));
  emit(rep, ok ? 0 : 1);
}

function types() {
  const G = loadLib(), a = G.api();
  const L = ['// Generated by: node grafika-agent.mjs types (do not edit by hand). v' + a.version,
    'export type Color = string | number | number[] | Gradient;',
    'export interface MeshData { positions: ArrayLike<number> | number[][]; indices?: ArrayLike<number> | number[][]; normals?: ArrayLike<number> | number[][]; uvs?: ArrayLike<number> | number[][]; uvs2?: ArrayLike<number> | number[][]; colors?: ArrayLike<number> | number[][]; }',
    'export interface Mesh { readonly triangles: number; readonly vertices: number; readonly bounds: { min: number[]; max: number[] }; readonly clips: { name: string; duration: number }[]; }',
    'export interface Shader { readonly code: string; readonly uniforms: Record<string, string>; }',
    'export type Uniforms = Record<string, number | boolean | string | number[] | ImageSource>;',
    'export interface Font { readonly family: string; readonly outlines: boolean; }',
    'export interface TextPoint { x: number; y: number; angle: number; contour: number; }',
    'export interface PickResult { index: number; tag: string | null; point: [number, number, number]; distance: number; uv: [number, number]; }',
    'export type GradientStops = (string | number | number[] | [number, string | number[]])[];',
    "export interface Gradient { readonly kind: 'linear' | 'radial'; readonly label: string; }",
    'export interface HDRImage { readonly width: number; readonly height: number; readonly ready: boolean; }',
    'export interface GrafikaImage { element: HTMLImageElement; ready: boolean; width: number; height: number; promise: Promise<unknown>; }',
    'export type LoadingImage = GrafikaImage & PromiseLike<GrafikaImage>;',
    'export type ImageSource = GrafikaImage | Grafika | HTMLImageElement | HTMLCanvasElement | HTMLVideoElement | ImageBitmap | ImageData | { data: ArrayLike<number>; width: number; height: number };',
    "export type Wrap = 'repeat' | 'clamp' | 'mirror';",
    "export type MapSource = ImageSource | { image: ImageSource; channel?: 0 | 1; repeat?: number | number[]; offset?: number | number[]; rotation?: number; center?: number | number[]; wrap?: Wrap | [Wrap, Wrap]; filter?: 'linear' | 'nearest' };",
    'export interface TextureMaps { map?: MapSource; normalMap?: MapSource; normalScale?: number; roughnessMap?: MapSource; metalnessMap?: MapSource; emissiveMap?: MapSource; aoMap?: MapSource; aoMapIntensity?: number; lightMap?: MapSource; lightMapIntensity?: number; alphaMap?: MapSource; alphaTest?: number; bumpMap?: MapSource; bumpScale?: number; displacementMap?: MapSource; displacementScale?: number; displacementBias?: number; specularMap?: MapSource; matcap?: MapSource; gradientMap?: MapSource | number; }',
    "export interface Diagnostic { severity: 'error' | 'warning'; code: string; api: string | null; message: string; hint: string; at: string | null; frame: number; count: number; }",
    'export interface SketchError { code: string; message: string; hint: string; at: string | null; phase: string; }',
    'export type BBox = [x: number, y: number, w: number, h: number];',
    'export interface SceneItem { i: number; op: string; tag?: string; args: unknown[]; bbox?: BBox; visible?: false; clipped?: true; fill?: string; stroke?: string; strokeWeight?: number; blend?: string; }',
    'export interface Scene { background: string | null; total: number; ops: Record<string, number>; offCanvas: number; clipped: number; contentBBox: BBox | null; lights?: { on: boolean; ambient: string; directional: number; point: number; spot: number; shadows: boolean; hemisphere: boolean; environment: string | null; fog: boolean }; colors: string[]; items: SceneItem[]; itemsOmitted: number; at?: { point: [number, number]; count: number; topFirst: SceneItem[] }; }',
    'export interface PixelStats { blank: boolean; background: string; coverage: number; contentBBox: BBox | null; uniqueColors: number; dominant: { color: string; share: number }[]; meanLuminance: number; hash: string; sampledAt: [number, number]; }',
    "export type Param = number | string | boolean | { type?: 'number' | 'int' | 'boolean' | 'choice' | 'color' | 'string'; default?: unknown; min?: number; max?: number; step?: number; options?: unknown[]; description?: string };",
    'export interface SketchOptions { global?: boolean; backend?: \'auto\' | \'webgl\' | \'webgpu\' | \'null\'; canvas?: HTMLCanvasElement; parent?: string | HTMLElement; pixelDensity?: number; antialias?: boolean; strict?: boolean; inspect?: boolean; svg?: boolean; params?: Record<string, unknown>; }',
    'export interface RunOptions extends SketchOptions { frames?: number; fps?: number; seed?: number; pixels?: boolean; items?: number; at?: [number, number]; capture?: number[]; onFrame?: (canvas: HTMLCanvasElement, index: number) => unknown; }',
    'export interface Report { schema: string; ok: boolean; version: string; backend: string | null; canvas: { width: number; height: number; pixelDensity: number; mode: string } | null; frames: number; seed: number; params: Record<string, any>; error: SketchError | null; diagnostics: Diagnostic[]; scene: Scene | null; pixels: PixelStats | null; saved: string[]; approximations: string[]; captured?: { frame: number; ms: number; shapes: number; coverage?: number; hash?: string; changed?: number }[]; readonly svg?: string; readonly captures: { frame: number; canvas: HTMLCanvasElement }[]; readonly sketch: Grafika; }',
    'export interface SketchDef { params?: Record<string, Param>; setup?(this: Grafika & Record<string, any>, g: Grafika): void | Promise<void>; draw?(this: Grafika & Record<string, any>, g: Grafika): void;',
    ...a.handlers.slice(2).map(h => '  ' + h + '?(this: Grafika & Record<string, any>, g: Grafika): void;'),
    '  [helper: string]: any; }',
    'export declare class Grafika {'];
  const num = new Set(['key', 'mouseIsPressed', 'keyIsPressed', 'params']);
  for (const p of a.properties) L.push('  readonly ' + p + ': ' + (p === 'params' ? 'Record<string, any>' : p === 'key' || p === 'mouseButton' ? 'string' : num.has(p) ? 'boolean' : 'number') + ';');
  L.push('  /** RGBA 0-255, filled by loadPixels() */', '  pixels: Uint8ClampedArray;', '  canvas: HTMLCanvasElement;', '  readonly diagnostics: Diagnostic[];', '  readonly error: SketchError | null;');
  for (const c of a.constants) L.push('  readonly ' + c + (/PI|TAU/.test(c) ? ': number;' : ": '" + c.toLowerCase() + "';"));
  for (const m of a.methods) {
    const sig = m.signature.replace(/\.\.\.color: Color/, '...color: [Color, number?] | [number, number, number, number?]');
    L.push('  /** ' + m.description + ' */', '  ' + sig + ': ' + m.returns + ';');
  }
  L.push('  static version: string;', '  static sketch(def: SketchDef, opts?: SketchOptions): Grafika;', '  static run(def: SketchDef, opts?: RunOptions): Promise<Report>;',
    '  static video(def: SketchDef, opts?: RunOptions & { seconds?: number; bitrate?: number; onProgress?: (p: number) => void }): Promise<{ blob: Blob | null; report: Report }>;',
    '  static api(): any;', '  static api(name: string): any;', '  static paramsOf(def: SketchDef): Record<string, any>;',
    '  static compare(a: CanvasImageSource, b: CanvasImageSource, opts?: { threshold?: number; maxSize?: number }): { same: boolean; sizeMatch: boolean; mismatch: number; maxDelta?: number; bbox: BBox | null };',
    '  static color(...color: any[]): number[];', '  static noise(x: number, y?: number, z?: number): number;', '  static noiseSeed(seed: number): void;', '  static parseOBJ(text: string): MeshData;', '  static parseHDR(data: ArrayBuffer | ArrayBufferView): Promise<{ width: number; height: number; data: Float32Array }>;', '  static webgpuSupported(): boolean;', '}', 'export default Grafika;');
  fs.writeSync(1, L.join('\n') + '\n');
}

if (!CHILD) {
  try {
    const o = parseArgs(process.argv.slice(2)), cmd = o._[0];
    if (cmd === 'api') {
      const G = loadLib(), a = o._[1] ? G.api(o._[1]) : G.api();
      if (!o._[1]) { // compact: one line per method, grouped
        const by = {}; for (const m of a.methods) (by[m.category] ||= []).push(m.signature + (m.returns === 'this' ? '' : ' => ' + m.returns) + ' — ' + m.description);
        a.methods = by;
      }
      emit(a, a.error ? 1 : 0);
    } else if (cmd === 'check') await check(o);
    else if (cmd === 'render') await render(o);
    else if (cmd === 'batch') await batch(o);
    else if (cmd === 'strip') await strip(o);
    else if (cmd === 'svg') await svg(o);
    else if (cmd === 'video') await video(o);
    else if (cmd === 'types') types();
    else emit({ ok: !cmd, ...(cmd ? { error: { code: 'E_USAGE', message: 'unknown command: ' + cmd } } : {}), ...USAGE }, cmd ? 2 : 0);
  } catch (e) {
    emit({ ok: false, error: { code: e.code && /^E_/.test(e.code) ? e.code : 'E_INTERNAL', message: e.message, hint: e.hint || '' } }, 2);
  }
}
