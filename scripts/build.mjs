// Build dist/ from grafika.js: an ES module, its types, and a minified script.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), at = (...p) => path.join(ROOT, ...p);
const src = fs.readFileSync(at('grafika.js'), 'utf8'), version = /grafika\.js v(\S+)/.exec(src)[1], pkg = JSON.parse(fs.readFileSync(at('package.json'), 'utf8'));
if (version !== pkg.version) throw new Error('grafika.js is v' + version + ' but package.json is v' + pkg.version);
const head = src.indexOf('(function (root, factory)'), body = src.indexOf("'use strict';", head), tail = src.lastIndexOf('});');
if (head < 0 || body < 0 || tail < 0) throw new Error('the wrapper of grafika.js changed; update scripts/build.mjs');
fs.mkdirSync(at('dist'), { recursive: true });
fs.writeFileSync(at('dist/grafika.mjs'), src.slice(0, head) + 'const Grafika = (function () {\n' + src.slice(body, tail) + '})();\nexport { Grafika };\nexport default Grafika;\n');
fs.copyFileSync(at('grafika.d.ts'), at('dist/grafika.d.mts'));
const { transform } = await import('esbuild');
const min = await transform(src, { minify: true, target: 'es2020', legalComments: 'inline', banner: '/*! grafika.js v' + version + ' | MIT License */' });
fs.writeFileSync(at('dist/grafika.min.js'), min.code);
// benchmark.html with the library inside: one file that can be sent to a phone
fs.writeFileSync(at('dist/benchmark-standalone.html'), fs.readFileSync(at('benchmark.html'), 'utf8').replace('<script src="grafika.js"></script>', () => '<script>' + min.code.replace(/<\/script/gi, '<\\/script') + '</script>'));
for (const f of ['grafika.mjs', 'grafika.min.js']) console.log('dist/' + f + '  ' + Math.round(fs.statSync(at('dist', f)).size / 1024) + ' KB');
