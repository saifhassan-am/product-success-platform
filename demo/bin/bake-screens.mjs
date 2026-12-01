#!/usr/bin/env node
// Bake the default state of each screen into its HTML file.
//
//   node demo/bin/bake-screens.mjs             every screen
//   node demo/bin/bake-screens.mjs --only onboarding
//
// For each screen it opens http://127.0.0.1:8787/screens/<name>.html?bake=1 in its own headless Chrome,
// waits for window.__screensBaked, reads the HTML of every [data-region] element and writes it between
// <!-- region:x --> and <!-- /region:x --> in the source file. Baking twice gives the same file.
// The demo server must be running (php -S 127.0.0.1:8787 -t public). Override with --base http://host:port.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startChrome, openPage } from './_chrome.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const screensDir = path.resolve(here, '../public/screens');
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const only = opt('--only');
const base = (opt('--base') || 'http://127.0.0.1:8787').replace(/\/$/, '');

// Every screen is a top-level .html file that has regions (the catalog, template and _reference are skipped).
const screens = fs.readdirSync(screensDir)
  .filter((f) => f.endsWith('.html') && !f.startsWith('_') && f !== 'index.html')
  .map((f) => f.replace(/\.html$/, ''))
  .filter((n) => !only || n === only || only.split(',').includes(n))
  .filter((n) => /data-region=/.test(fs.readFileSync(path.join(screensDir, `${n}.html`), 'utf8')));

if (!screens.length) { console.error(only ? `No screen named ${only} with regions.` : 'No screens with regions to bake.'); process.exit(1); }

// Make the baked markup readable in view source: a new line and an indent between block elements that follow each other.
// Inline elements and text are never touched, and the SVG of a chart is kept on one line, so the page
// renders the same (whitespace between block elements never shows).
const BLOCK = new Set(['div', 'section', 'header', 'nav', 'ul', 'ol', 'li', 'p', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'h1', 'h2', 'h3', 'h4']);
function prettify(html, base) {
  const tokens = html.match(/<[^>]+>|[^<]+/g) || [];
  const out = [];
  let depth = 0, inSvg = false, prevBlock = false;
  const pad = (d) => '\n' + base + '  '.repeat(d);
  for (const tk of tokens) {
    const m = /^<(\/?)([a-z0-9]+)/i.exec(tk);
    if (!m) { out.push(tk); prevBlock = false; continue; }
    const closing = m[1] === '/', name = m[2].toLowerCase();
    if (inSvg) { out.push(tk); if (closing && name === 'svg') inSvg = false; prevBlock = false; continue; }
    if (name === 'svg' && !closing) { out.push(tk); inSvg = true; prevBlock = false; continue; }
    const block = BLOCK.has(name);
    if (block && closing) depth = Math.max(0, depth - 1);
    if (block && prevBlock) out.push(pad(depth));
    out.push(tk);
    if (block && !closing && !tk.endsWith('/>')) depth += 1;
    prevBlock = block;
  }
  return out.join('');
}

const chrome = await startChrome();
let failed = 0;
try {
  for (const name of screens) {
    const file = path.join(screensDir, `${name}.html`);
    const page = await openPage(chrome.port);
    try {
      await page.goto(`${base}/screens/${name}.html?bake=1`);
      const ok = await page.waitFor('window.__screensBaked === true || !!window.__screensBakeError', 30000);
      const err = ok && await page.evaluate('window.__screensBakeError || null');
      if (!ok || err) throw new Error(err || 'timed out waiting for __screensBaked');
      const regions = await page.evaluate(`Array.from(document.querySelectorAll('[data-region]')).map((e) => [e.getAttribute('data-region'), e.innerHTML])`);
      let src = fs.readFileSync(file, 'utf8');
      for (const [region, html] of regions) {
        const open = `<!-- region:${region} -->`, close = `<!-- /region:${region} -->`;
        const a = src.indexOf(open), b = src.indexOf(close);
        if (a < 0 || b < a) throw new Error(`markers for region "${region}" are missing in ${name}.html`);
        const lineStart = src.lastIndexOf('\n', a) + 1;
        const base = /^\s*/.exec(src.slice(lineStart, a))[0];
        const text = prettify(html, base + '  ');
        const body = text.includes('\n') ? `\n${base}  ${text.trimStart()}\n${base}` : text;
        src = src.slice(0, a + open.length) + body + src.slice(b);
      }
      fs.writeFileSync(file, src);
      console.log(`baked  ${name}  (${regions.length} regions)`);
      if (page.errors.length) console.log(`  console errors: ${page.errors.join(' | ')}`);
    } catch (e) {
      failed += 1;
      console.log(`FAILED ${name}: ${e.message}`);
    } finally {
      page.close();
    }
  }
} finally {
  chrome.close();
}
process.exit(failed ? 1 : 0);
