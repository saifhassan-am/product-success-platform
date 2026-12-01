#!/usr/bin/env node
// Proves the CSS split changed nothing. Loaded in the order tokens, base, components, the screens' CSS must equal
// console/app.css rule for rule, in the same order (comments and whitespace ignored), and every
// assets/pages/*.css must be a byte-for-byte copy of its console/pages file.
//   node demo/bin/check-css-split.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pub = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
const rules = (css) => {
  const out = [];
  let depth = 0, cur = '';
  for (const ch of css.replace(/\/\*[\s\S]*?\*\//g, '')) {
    cur += ch;
    if (ch === '{') depth += 1;
    else if (ch === '}') { depth -= 1; if (depth === 0) { out.push(cur.replace(/\s+/g, ' ').trim()); cur = ''; } }
    else if (ch === ';' && depth === 0) { out.push(cur.trim()); cur = ''; }
  }
  return out;
};
const read = (f) => fs.readFileSync(path.join(pub, f), 'utf8');
const a = rules(read('console/app.css'));
const b = ['tokens', 'base', 'components'].flatMap((n) => rules(read(`screens/assets/${n}.css`)));
let ok = a.length === b.length && a.every((r, i) => r === b[i]);
console.log(`app.css: ${a.length} rules; tokens + base + components: ${b.length} rules; ${ok ? 'identical, same order' : 'DIFFERENT'}`);
if (!ok) { const i = a.findIndex((r, k) => r !== b[k]); console.log(`  first difference at rule ${i + 1}:\n  app.css: ${a[i]}\n  split:   ${b[i]}`); }
for (const f of fs.readdirSync(path.join(pub, 'console/pages')).filter((x) => x.endsWith('.css'))) {
  const copy = `screens/assets/pages/${f.replace(/^_/, '')}`;
  const same = fs.existsSync(path.join(pub, copy)) && read(`console/pages/${f}`) === read(copy);
  console.log(`  ${same ? 'identical' : 'DIFFERENT'}  pages/${f}`);
  ok = ok && same;
}
process.exit(ok ? 0 : 1);
