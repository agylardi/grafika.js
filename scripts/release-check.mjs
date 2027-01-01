// The automatic part of RELEASING.md. Run: npm run release:check
// With --quick only versions, changelog, types, and secrets are checked (used by the Release workflow together with a tag).
import { spawnSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), args = process.argv.slice(2), quick = args.includes('--quick'), tag = args.find(a => /^v\d/.test(a));
const rows = []; const add = (name, ok, note = '') => { rows.push([name, ok, note]); console.log((ok ? '  ok      ' : '  FAILED  ') + name + (note ? '  (' + note + ')' : '')); };
const run = (name, cmd, argv, good) => { const t = Date.now(), r = spawnSync(cmd, argv, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1e8, shell: cmd === 'npm' && process.platform === 'win32' }), out = (r.stdout || '') + (r.stderr || ''), ok = r.status === 0 && !/skipped/.test(out) && (!good || good.test(out)); add(name, ok, /skipped/.test(out) ? 'something was skipped' : Math.round((Date.now() - t) / 1000) + ' s'); if (!ok) console.log(out.trim().split('\n').slice(-25).map(l => '      ' + l.slice(0, 300)).join('\n')); };

const version = JSON.parse(read('package.json')).version, lib = read('grafika.js'), log = read('CHANGELOG.md');
console.log('grafika.js ' + version);
add('versions agree', lib.includes('grafika.js v' + version) && lib.includes("Grafika.version = '" + version + "'") && (!tag || tag === 'v' + version), tag || '');
const notes = (log.split('\n## ').find(s => s.split(/[\s(]/)[0] === version) || '').split('\n').slice(1).join('\n').trim();
add('changelog has this version, its model, and a Security part', /\*Model: .+\*/.test(notes) && /\*\*Security/.test(notes));
add('no runtime dependencies', !Object.keys(JSON.parse(read('package.json')).dependencies || {}).length);
{ const r = spawnSync(process.execPath, ['grafika-agent.mjs', 'types'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1e7 }); add('grafika.d.ts is up to date', r.stdout.replace(/\r/g, '') === read('grafika.d.ts').replace(/\r/g, ''), 'npm run types'); }
{
  const hits = [], walk = d => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const f = path.join(d, e.name); if (['node_modules', 'dist', '.git'].includes(e.name)) continue; if (e.isDirectory()) walk(f); else if (/^\.env|\.(pem|key|p12)$/.test(e.name)) hits.push(f); else if (fs.statSync(path.join(ROOT, f)).size < 2e6 && /gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{40,}|npm_[A-Za-z0-9]{36}|AKIA[0-9A-Z]{16}|sk-ant-[\w-]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY/.test(read(f))) hits.push(f); } };
  walk('.'); add('no secrets in the files', !hits.length, hits.join(', '));
}
if (args.includes('--notes')) fs.writeFileSync(path.join(ROOT, 'dist', 'notes.md'), notes + '\n');
if (!quick) {
  const node = process.execPath;
  run('unit and command line tests', node, ['test/test.mjs'], / 0 failed/);
  run('documentation examples', node, ['test/docs.mjs'], / 0 failed/);
  run('demo page over HTTP', node, ['test/demo.mjs'], /sketches run/);
  run('build', node, ['scripts/build.mjs']);
  run('npm package', node, ['test/package.mjs'], /works with/);
  run('npm audit', 'npm', ['audit', '--audit-level=high']);
  run('fuzzing', node, ['test/fuzz.mjs', String(1 + Math.floor(Math.random() * 1e9)), '200'], / 0 failed/);
  run('pixel tests on both backends', node, ['test/visual.mjs'], /recovers/);
}
const bad = rows.filter(r => !r[1]).length;
console.log(bad ? '\n' + bad + ' of ' + rows.length + ' checks failed. Do not release.' : '\nAll ' + rows.length + ' automatic checks passed.' + (quick ? '' : ' Still to do by hand: the security review and the real devices in RELEASING.md.'));
process.exitCode = bad ? 1 : 0;
