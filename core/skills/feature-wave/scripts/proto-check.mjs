#!/usr/bin/env node
// Prototype self-check for Phase A6. Generic: knows nothing about any product.
//
// node proto-check.mjs --file <I>/prototype.html --places start,review,done --out <I>/review/ [--req <I>/req.md] [--main start>review>done] [--no-shots] [--limit 400]
//
// Explores every reachable (place, state) configuration breadth-first by clicking each visible data-go / data-set
// control, so conditional paths are exercised. Fails (exit 1) when: a place listed in req.md is missing, a place
// is unreachable, a data-go target does not exist, a click does not land on its data-go target, a data-go control
// is never clickable in any reachable state, a button has no action (no data-go/data-set/data-capture/data-static),
// horizontal scroll at 390 px, console errors, or (with --req) a rule R-n of req.md that no reachable place cites in its
// fw-note (traceability rule → place); a rule line containing `no-proto: <reason>` is exempt. Screenshots show each place in the state reached along the
// main path (--main, the happy path from req.md); without --main, the first (shortest-path) visit. Writes proto-check.json and <place>-1440.png / <place>-390.png.
// Playwright is resolved from $PW_PATH, ./.qa/node_modules, ./node_modules.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]);
  return acc;
}, []));
if (!args.file || !args.out) {
  console.error('usage: proto-check.mjs --file <prototype.html> --out <dir> [--places id1,id2] [--req req.md] [--no-shots] [--limit N]');
  process.exit(2);
}
function loadPlaywright() {
  const req = createRequire(resolve('package.json'));
  for (const p of [process.env.PW_PATH, resolve('.qa/node_modules/playwright'), resolve('.qa/node_modules/@playwright/test'),
    'playwright', '@playwright/test'].filter(Boolean)) {
    try { return req(p); } catch { /* next */ }
  }
  console.error('Playwright not found: run acceptance-testing scripts/pw-setup.sh or set PW_PATH');
  process.exit(2);
}
const file = resolve(args.file);
if (!existsSync(file)) { console.error('No such file: ' + file); process.exit(2); }
mkdirSync(args.out, { recursive: true });
const LIMIT = Number(args.limit || 400);

const { chromium } = loadPlaywright();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const consoleErrors = [];
page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', e => consoleErrors.push(String(e)));
await page.goto(pathToFileURL(file).href);

const problems = [];
const warnings = [];
const inFile = await page.evaluate(() => (window.__fw && window.__fw.restore ? window.__fw.places : null));
if (!inFile) { console.error('window.__fw.restore missing: build the prototype from the current templates/prototype-shell.html'); process.exit(1); }
const expected = typeof args.places === 'string' ? args.places.split(',').map(s => s.trim()).filter(Boolean) : [];
for (const id of expected) if (!inFile.includes(id)) problems.push(`missing place from req.md: ${id}`);
for (const id of inFile) if (expected.length && !expected.includes(id)) warnings.push(`place not in req.md breadboard: ${id}`);

// Static structure: tag every control, collect data-go targets and inert buttons.
const controls = await page.evaluate(() => {
  let n = 0; const out = [];
  document.querySelectorAll('.place').forEach(p => {
    p.querySelectorAll('[data-go],[data-set]').forEach(el => {
      el.dataset.fwId = String(n++);
      out.push({ id: el.dataset.fwId, place: p.dataset.place, go: el.dataset.go || null, label: (el.textContent || el.getAttribute('aria-label') || '?').trim().slice(0, 50) });
    });
  });
  const inert = [];
  document.querySelectorAll('.place').forEach(p => {
    p.querySelectorAll('button, [role=button], a[href="#"], a:not([href])').forEach(el => {
      if (!el.dataset.go && !el.dataset.set && !el.dataset.capture && !('static' in el.dataset) && !el.disabled)
        inert.push(`${p.dataset.place}: "${(el.textContent || el.getAttribute('aria-label') || '?').trim().slice(0, 50)}"`);
    });
  });
  return { list: out, inert };
});
for (const c of controls.list) if (c.go && !inFile.includes(c.go)) problems.push(`${c.place}: "${c.label}" goes to unknown place ${c.go}`);
for (const s of controls.inert) problems.push(`button without action ${s} (add data-go/data-set, or data-static for an existing out-of-scope control)`);

// Breadth-first exploration of (place, state).
const key = (place, st) => place + '|' + JSON.stringify(Object.keys(st).sort().map(k => [k, st[k]]));
const startCfg = await page.evaluate(() => ({ place: window.__fw.current(), state: window.__fw.state() }));
startCfg.path = [startCfg.place];
const main = typeof args.main === 'string' ? args.main.split('>').map(s => s.trim()) : [];
const candidates = { [startCfg.place]: [startCfg] };
const queue = [startCfg];
const seen = new Set([key(startCfg.place, startCfg.state)]);
const firstVisit = { [startCfg.place]: startCfg };
const clicked = new Set();
let clicks = 0, truncated = false;
while (queue.length) {
  const cfg = queue.shift();
  await page.evaluate(c => window.__fw.restore(c.place, c.state), cfg);
  const visible = await page.evaluate(pid => [...document.querySelectorAll(`.place[data-place="${pid}"] [data-fw-id]`)]
    .filter(el => (el.checkVisibility ? el.checkVisibility({ visibilityProperty: true }) : el.getClientRects().length > 0) && el.getClientRects().length > 0).map(el => el.dataset.fwId), cfg.place);
  for (const fid of visible) {
    await page.evaluate(c => window.__fw.restore(c.place, c.state), cfg);
    const meta = controls.list.find(c => c.id === fid);
    await page.locator(`[data-fw-id="${fid}"]`).click();
    clicks++;
    clicked.add(fid);
    const next = await page.evaluate(() => ({ place: window.__fw.current(), state: window.__fw.state() }));
    next.path = cfg.path.concat(next.place);
    (candidates[next.place] = candidates[next.place] || []).length < 40 && candidates[next.place].push(next);
    if (meta.go && next.place !== meta.go) problems.push(`${cfg.place}: "${meta.label}" should open ${meta.go} but landed on ${next.place}`);
    if (!firstVisit[next.place]) firstVisit[next.place] = next;
    const k = key(next.place, next.state);
    if (!seen.has(k)) {
      if (seen.size >= LIMIT) { truncated = true; continue; }
      seen.add(k); queue.push(next);
    }
  }
}
if (truncated) warnings.push(`exploration stopped at ${LIMIT} states; raise --limit or simplify state`);
for (const id of inFile) if (!firstVisit[id]) problems.push(`unreachable from ${startCfg.place}: ${id}`);
const neverClicked = controls.list.filter(c => !clicked.has(c.id));
for (const c of neverClicked) {
  const msg = `${c.place}: "${c.label}"${c.go ? ' → ' + c.go : ''} is never visible in any reachable state`;
  if (truncated) warnings.push(msg); else problems.push(msg);
}

// Score a configuration by how far its path follows the main path, in order.
function follows(path) { let i = 0; for (const p of path) if (i < main.length && p === main[i]) i++; return i; }
function shotCfg(id) {
  const list = candidates[id] || [firstVisit[id]];
  if (!main.length) return list[0];
  return list.reduce((best, c) => (follows(c.path) > follows(best.path) ? c : best), list[0]);
}
for (const id of main) if (!inFile.includes(id)) problems.push(`--main names unknown place ${id}`);
const shots = [];
if (!args['no-shots']) {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const id of inFile) {
      if (!firstVisit[id]) continue;
      await page.evaluate(c => window.__fw.restore(c.place, c.state), shotCfg(id));
      const p = join(args.out, `${id}-${width}.png`);
      await page.screenshot({ path: p, fullPage: true });
      shots.push(p);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      if (overflow && width === 390) problems.push(`${id}: horizontal scroll at 390 px`);
    }
  }
}
// Traceability: every EARS rule in req.md ("- R-n · ...") is cited by the fw-note of at least one reachable place.
let rules = null;
if (typeof args.req === 'string') {
  if (!existsSync(args.req)) { problems.push('--req file not found: ' + args.req); }
  else {
    const lines = [...readFileSync(args.req, 'utf8').matchAll(/^\s*[-*]\s*\**(R-\d+)\b(.*)$/gm)];
    const defined = [...new Set(lines.map(m => m[1]))];
    const exempt = new Set(lines.filter(m => /no-proto:\s*\S/.test(m[2])).map(m => m[1]));
    const notes = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.place')].map(p =>
      [p.dataset.place, [...p.querySelectorAll('.fw-note')].map(n => n.textContent).join(' ')])));
    rules = {};
    for (const r of defined) rules[r] = Object.keys(notes).filter(id => firstVisit[id] && new RegExp(`\\b${r}\\b`).test(notes[id]));
    for (const r of defined) if (!rules[r].length && !exempt.has(r)) problems.push(`rule ${r} of req.md is not cited by any reachable place (fw-note); show it or mark the rule "no-proto: <reason>")`);
    const cited = new Set(Object.values(notes).flatMap(t => t.match(/\bR-\d+\b/g) || []));
    for (const r of cited) if (!defined.includes(r)) warnings.push(`fw-note cites ${r}, not defined in req.md`);
    if (!defined.length) warnings.push('--req: no rule lines "- R-n · ..." found');
  }
}
for (const e of consoleErrors) problems.push('console: ' + e);
await browser.close();

const result = {
  file, places: inFile, expected, reachable: Object.keys(firstVisit), states: seen.size, clicks,
  controls: controls.list.length, controlsClicked: clicked.size, shotPaths: Object.fromEntries(inFile.filter(i => firstVisit[i]).map(i => [i, shotCfg(i).path])), rules, problems, warnings, shots, pass: problems.length === 0,
};
writeFileSync(join(args.out, 'proto-check.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify({ pass: result.pass, places: inFile.length, states: seen.size, controls: controls.list.length, controlsClicked: clicked.size, problems: problems.length, warnings: warnings.length }));
for (const p of problems) console.log(' - ' + p);
for (const w of warnings) console.log(' ~ ' + w);
process.exit(result.pass ? 0 : 1);
