// Install the packed npm package into an empty project, then use it the way a user would.
import { execFileSync, spawnSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'grafika-pkg-')), npm = (cwd, ...a) => execFileSync('npm', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], shell: process.platform === 'win32' });
let bad = 0; const t = (n, ok, x = '') => { if (!ok) { bad++; console.log('FAILED: ' + n, x); } };
try {
  const [p] = JSON.parse(npm(ROOT, 'pack', '--json', '--ignore-scripts', '--pack-destination', tmp)), names = p.files.map(f => f.path);
  t('contents', ['grafika.js', 'dist/grafika.mjs', 'dist/grafika.min.js', 'dist/grafika.d.mts', 'grafika.d.ts', 'grafika-agent.mjs', 'LICENSE', 'README.md', 'AGENTS.md'].every(f => names.includes(f)) && !names.some(f => /^(test|scripts|examples)\//.test(f)), names);
  const app = path.join(tmp, 'app'); fs.mkdirSync(app); fs.writeFileSync(path.join(app, 'package.json'), '{"name":"app","version":"1.0.0"}');
  npm(app, 'install', '--no-audit', '--no-fund', '--offline', path.join(tmp, path.basename(p.filename)));
  const run = (f, s) => { fs.writeFileSync(path.join(app, f), s); const r = spawnSync(process.execPath, [f], { cwd: app, encoding: 'utf8' }); return r.stdout.trim() || r.stderr.slice(0, 400); };
  const body = "const r = await Grafika.run({ setup() { this.createCanvas(9, 9); }, draw() { this.circle(4, 4, 4); } }); console.log(Grafika.version, r.ok);";
  const want = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version + ' true';
  let o = run('a.mjs', "import Grafika, { Grafika as B } from 'grafika.js'; if (Grafika !== B) throw 1; " + body); t('import', o === want, o);
  o = run('b.cjs', "const Grafika = require('grafika.js'); (async () => { " + body + ' })();'); t('require', o === want, o);
  fs.writeFileSync(path.join(app, 's.js'), 'Grafika.sketch({ setup() { this.createCanvas(9, 9); }, draw() { this.circle(4, 4, 4); } });');
  const c = spawnSync('npx', ['--no-install', 'grafika-agent', 'check', 's.js'], { cwd: app, encoding: 'utf8', shell: process.platform === 'win32' }); t('npx grafika-agent', /"ok": true/.test(c.stdout), c.stdout.slice(0, 300) + c.stderr.slice(0, 300));
  const min = { console }; new Function('globalThis', 'module', fs.readFileSync(path.join(app, 'node_modules/grafika.js/dist/grafika.min.js'), 'utf8')).call(min, min, undefined); t('minified script sets the global', min.Grafika && min.Grafika.version === want.split(' ')[0]);
  console.log('package: ' + Math.round(p.size / 1024) + ' KB, ' + names.length + ' files' + (bad ? '' : ', works with import, require, npx, and a script tag'));
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
process.exitCode = bad ? 1 : 0;
