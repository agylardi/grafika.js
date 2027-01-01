// Open demo.html over HTTP in a subfolder, as on GitHub Pages: no missing files and no sketch errors.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), BASE = '/grafika.js/';
let chromium; try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { console.log('demo: skipped, Playwright is missing'); process.exit(0); }
const server = http.createServer((q, r) => {
  const name = decodeURIComponent(q.url.split('?')[0]), file = path.join(ROOT, name.slice(BASE.length));
  if (name === '/favicon.ico') { r.writeHead(204).end(); return; }
  if (!name.startsWith(BASE) || !file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { r.writeHead(404).end(); return; }
  r.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript' }[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
}).listen(0, '127.0.0.1'); await new Promise(f => server.once('listening', f));
let browser; try { browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); } catch { console.log('demo: skipped, Chromium failed to start'); server.close(); process.exit(0); }
const page = await browser.newPage(), bad = [];
page.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); }); page.on('pageerror', e => bad.push(String(e)));
await page.goto('http://127.0.0.1:' + server.address().port + BASE + 'demo.html');
await page.waitForFunction('all.every(g => g.error || g.frameCount > 0)', null, { timeout: 90000 }).catch(() => bad.push('some demos never drew a frame'));
const r = await page.evaluate('({ n: all.length, e: all.filter(g => g.error).map(g => g.error.code + " " + g.error.message) })'); bad.push(...r.e);
await browser.close(); server.close();
console.log(bad.length ? 'FAILED: demo\n  ' + bad.join('\n  ') : 'demo: ' + r.n + ' sketches run over HTTP');
process.exitCode = bad.length ? 1 : 0;
