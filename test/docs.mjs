// Run every ```js example of the documentation in Node: they must work without errors.
import { createRequire } from 'node:module'; import fs from 'node:fs'; import vm from 'node:vm';
const G = createRequire(import.meta.url)('../grafika.js'), ROOT = new URL('../', import.meta.url);
let n = 0, bad = 0;
for (const f of ['README.md', 'AGENTS.md', 'docs/GUIDE.md']) for (const m of fs.readFileSync(new URL(f, ROOT), 'utf8').matchAll(/```(js|html)\n([\s\S]*?)```/g)) {
  let code = m[2]; n++;
  if (m[1] === 'html') { code = (/<script>([\s\S]*?)<\/script>/.exec(code) || [])[1]; if (!code) { n--; continue; } }
  const line = fs.readFileSync(new URL(f, ROOT), 'utf8').slice(0, m.index).split('\n').length, name = f + ':' + line;
  try {
    let def, opts;
    if (/Grafika\.sketch\(/.test(code)) {
      G._capture = []; vm.runInThisContext('(function (Grafika) {' + code + '})', { filename: name })(G);
      ({ def, opts } = G._capture[0]); G._capture = null;
    } else { // a fragment in global mode
      const d3 = /box\(|sphere\(|line3D/.test(code), fn = vm.runInThisContext('(function () {' + code + '})', { filename: name });
      def = { setup() { this.createCanvas(400, 400, d3 ? '3d' : '2d'); }, draw() { fn(); d3 ? this.box(9) : this.circle(20, 20, 9); } }; opts = { global: true };
    }
    const r = await G.run(def, { global: opts.global, params: opts.params, svg: opts.svg, frames: 2 }), W = r.diagnostics.filter(d => d.code !== 'W_NOTHING_DRAWN');
    if (!r.ok || W.length) { bad++; console.log('FAILED ' + name + ' ' + (r.error ? r.error.code + ' ' + r.error.message : '') + W.map(d => d.code + ' ' + d.message).join('; ')); }
  } catch (e) { bad++; G._capture = null; console.log('FAILED ' + name + ' ' + e.message); }
}
console.log(n + ' documentation examples, ' + bad + ' failed');
process.exitCode = bad ? 1 : 0;
