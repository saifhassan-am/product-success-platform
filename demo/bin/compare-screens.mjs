#!/usr/bin/env node
// Compare each screen's visible text with the console's, state by state.
//
//   node demo/bin/compare-screens.mjs             every state of every page
//   node demo/bin/compare-screens.mjs --only onboarding     one page file (by name), or one state (by its name)
//
// Reads public/screens/assets/pages/*.states.json: an array of { "name", "ref", "screen" }, where ref is a
// _reference/index.html#/... link (the console) and screen is a screen link such as onboarding.html?product=tl.
// Both are opened in a private headless Chrome at 1280px. When both have settled the script takes the innerText of
// #view (or main), normalizes whitespace, and prints PASS or FAIL with the first differing lines. Exit code 1 on any FAIL.
// Needs the demo server (php -S 127.0.0.1:8787 -t public). Override with --base http://host:port.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startChrome, openPage, sleep } from './_chrome.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const screensDir = path.resolve(here, '../public/screens');
const pagesDir = path.join(screensDir, 'assets/pages');
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const only = opt('--only');
const base = (opt('--base') || 'http://127.0.0.1:8787').replace(/\/$/, '');
const width = Number(opt('--width') || 1280);

const files = fs.readdirSync(pagesDir).filter((f) => f.endsWith('.states.json')).sort();
const states = [];
for (const f of files) {
  const page = f.replace(/\.states\.json$/, '');
  for (const s of JSON.parse(fs.readFileSync(path.join(pagesDir, f), 'utf8'))) states.push({ page, ...s });
}
const wanted = states.filter((s) => !only || only.split(',').some((o) => o === s.page || o === s.name));
if (!wanted.length) { console.error(only ? `No states match ${only}.` : 'No *.states.json files found.'); process.exit(1); }

// innerText, one trimmed line per row, runs of whitespace collapsed, blank lines dropped.
const TEXT = `(() => { const n = document.querySelector('#view') || document.querySelector('main'); return n ? n.innerText : ''; })()`;
const normalize = (t) => t.split('\n').map((l) => l.replace(/[\s ]+/g, ' ').trim()).filter(Boolean);

async function textOf(page, url, kind) {
  await page.goto(url);
  if (kind === 'ref') {
    // The console is settled when it has a heading and no loading skeleton.
    await page.waitFor(`!!document.querySelector('#view h1') && !document.querySelector('[data-skeleton]')`, 20000);
  } else {
    await page.waitFor('window.__screensReady === true', 20000);
  }
  await sleep(400); // charts redraw at the real width a moment after settling
  return normalize(await page.evaluate(TEXT));
}

const chrome = await startChrome({ width });
let failed = 0;
try {
  const page = await openPage(chrome.port, { width });
  for (const s of wanted) {
    try {
      const a = await textOf(page, `${base}/screens/${s.ref}`, 'ref');
      const b = await textOf(page, `${base}/screens/${s.screen}`, 'screen');
      const n = Math.max(a.length, b.length);
      const diffs = [];
      for (let i = 0; i < n && diffs.length < 5; i++) if (a[i] !== b[i]) diffs.push(`    line ${i + 1}\n      console: ${a[i] ?? '(none)'}\n      screen:  ${b[i] ?? '(none)'}`);
      if (!a.length || !b.length) diffs.unshift(`    ${!a.length ? 'the console' : 'the screen'} showed no text`);
      if (diffs.length) { failed += 1; console.log(`FAIL  ${s.page}: ${s.name}  (${a.length} vs ${b.length} lines)\n${diffs.join('\n')}`); }
      else console.log(`PASS  ${s.page}: ${s.name}  (${a.length} lines)`);
      if (page.errors.length) { console.log(`      console errors: ${page.errors.splice(0).join(' | ')}`); }
    } catch (e) {
      failed += 1;
      console.log(`FAIL  ${s.page}: ${s.name}  ${e.message}`);
    }
  }
  page.close();
} finally {
  chrome.close();
}
console.log(failed ? `\n${failed} of ${wanted.length} states differ.` : `\nAll ${wanted.length} states match.`);
process.exit(failed ? 1 : 0);
