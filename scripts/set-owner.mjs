// Put your GitHub user name into the links: node scripts/set-owner.mjs <github-user>
import fs from 'node:fs';
const owner = process.argv[2];
if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(owner || '')) { console.error('Usage: node scripts/set-owner.mjs <github-user>'); process.exit(2); }
for (const f of ['README.md', 'CONTRIBUTING.md', 'package.json']) {
  const url = new URL('../' + f, import.meta.url), s = fs.readFileSync(url, 'utf8');
  fs.writeFileSync(url, s.replaceAll('github.com/OWNER/', 'github.com/' + owner + '/'));
  console.log(f + ': ' + (s.split('github.com/OWNER/').length - 1) + ' links');
}
