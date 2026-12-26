#!/usr/bin/env node
// Prototype self-check for Phase A6. Generic: knows nothing about any product.
//
// node proto-check.mjs --file <I>/prototype.html --places start,review,done --out <I>/review/ [--req <I>/req.md] [--main start>review>done] [--ux <pack>/ux.md] [--no-shots] [--limit 400]
//
// Explores every reachable (place, state) configuration breadth-first by clicking each visible data-go / data-set
// control, so conditional paths are exercised. Fails (exit 1) when: a place listed in req.md is missing, a place
// is unreachable, a data-go target does not exist, a click does not land on its data-go target, a data-go control
// is never clickable in any reachable state, a button has no action (no data-go/data-set/data-capture/data-static),
// horizontal scroll at 390 px, a place that renders blank at 1440 or 390 px (no text visible below the prototype bar,
// e.g. a fixed layer with no height covering it), console errors, or (with --req) a rule R-n of req.md that no reachable place cites in its
// fw-note (traceability rule → place); a rule line containing `no-proto: <reason>` is exempt. Screenshots show each place in the state reached along the
// main path (--main, the happy path from req.md); without --main, the first (shortest-path) visit. Writes proto-check.json and <place>-1440.png / <place>-390.png.
// With --ux, every reachable state is also checked against the product's UX patterns: each table row `| UX-n | … | Check | … | Source |`
// whose Check cell holds rules (grammar below) is run; a failure is a problem, or a warning when the row's source says `unverified`.
// Rows whose Check cell starts with `review:` are listed in proto-check.json for the reviewer, who must answer each one.
//   rule  := [ ("when" | "after") SEL ":" ] op          several rules: separated by " ; "
//   op    := "has" SEL | "none" SEL | "max" SEL N | "order" SEL "<" SEL "in" SEL
//   SEL   := `css` [ /regex/flags ]                      the regex filters on the element's visible text; write | as \| in a table
// Without when/after a rule holds in every state; "when S:" only in states where S is visible; "after S:" in the state
// reached by clicking a control that matches S. Rules a run never exercises are reported, never counted as passed.
// Playwright is resolved from $PW_PATH, ./.qa/node_modules, ./node_modules.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { rulesNotDrawn } from './req-read.mjs';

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
      const same = el.closest('[data-alike]'); // a long list of equal choices: its first and last stand for all
      if (same && !el.dataset.go) { const all = [...same.querySelectorAll('[data-set]:not(:disabled)')]; if (el !== all[0] && el !== all[all.length - 1]) return; }
      el.dataset.fwId = String(n++);
      out.push({ id: el.dataset.fwId, place: p.dataset.place, go: el.dataset.go || null, sim: !!el.closest('.fw-sims,.fw-sim'), label: (el.textContent || el.getAttribute('aria-label') || '?').trim().slice(0, 50) });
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

// UX patterns (--ux): parse the table rows into rules.
const ux = { rules: [], review: [], bad: [] };
if (typeof args.ux === 'string') {
  if (!existsSync(args.ux)) problems.push('--ux file not found: ' + args.ux);
  else {
    let checkCol = -1;
    for (const line of readFileSync(args.ux, 'utf8').split(/\r?\n/)) {
      if (!line.trim().startsWith('|')) { checkCol = -1; continue; }  // a new table starts after any other line
      const cells = line.trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));  // \| is a literal bar
      if (checkCol === -1) { checkCol = cells.findIndex(c => /^(Kiểm|Check)$/i.test(c)); if (checkCol === -1) checkCol = -2; continue; }
      const id = (cells[0] || '').match(/^UX-\d+$/)?.[0];
      if (!id || checkCol < 0) continue;
      const cell = cells[checkCol] || '', name = cells[1] || '', unverified = /unverified/i.test(cells[cells.length - 1] || '');
      if (/^review:\s*\S/i.test(cell)) { ux.review.push({ id, name, what: cell.replace(/^review:\s*/i, '') }); continue; }
      for (const text of cell.split(/\s+;\s+/)) {
        const r = parseRule(text);
        if (r.error) ux.bad.push(`${id}: ${r.error} in "${text}"`);
        else ux.rules.push({ id, name, unverified, text, ...r, hits: 0, fails: [] });
      }
    }
    for (const b of ux.bad) problems.push('ux.md ' + b);
    if (!ux.rules.length && !ux.review.length) warnings.push('--ux: no `| UX-n |` rows under a table with a Check/Kiểm column');
  }
}
function parseRule(t) {
  const SEL = '`([^`]+)`(?:\\s*/((?:[^/\\\\]|\\\\.)+)/([a-z]*))?';
  const sel = (m, i) => ({ css: m[i], re: m[i + 1] ? [m[i + 1], m[i + 2] || ''] : null });
  let m = t.match(new RegExp(`^(?:(when|after)\\s+${SEL}\\s*:\\s*)?(.*)$`));
  const scope = m[1] ? { kind: m[1], sel: sel(m, 2) } : null;
  const op = m[5];
  if ((m = op.match(new RegExp(`^(has|none)\\s+${SEL}$`)))) return { scope, op: m[1], a: sel(m, 2) };
  if ((m = op.match(new RegExp(`^max\\s+${SEL}\\s+(\\d+)$`)))) return { scope, op: 'max', a: sel(m, 1), n: Number(m[4]) };
  if ((m = op.match(new RegExp(`^order\\s+${SEL}\\s*<\\s*${SEL}\\s+in\\s+${SEL}$`)))) return { scope, op: 'order', a: sel(m, 1), b: sel(m, 4), in: sel(m, 7) };
  return { error: 'unknown rule (has, none, max, order)' };
}
// Runs in the page: evaluate rules in the current state. Returns [{i, applies, ok, detail}].
const UX_EVAL = ([rules, afterHits]) => {
  const vis = el => (el.checkVisibility ? el.checkVisibility({ visibilityProperty: true }) : true) && el.getClientRects().length > 0;
  const txt = el => (el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || '').trim();
  const find = (s, root = document) => {
    let list; try { list = [...root.querySelectorAll(s.css)]; } catch { return null; }
    list = list.filter(vis);
    if (s.re) { const re = new RegExp(s.re[0], s.re[1]); list = list.filter(el => re.test(txt(el))); }
    return list;
  };
  return rules.map((r, i) => {
    if (r.scope?.kind === 'after' && !afterHits.includes(i)) return { i, applies: false };
    if (r.scope?.kind === 'when') { const w = find(r.scope.sel); if (!w) return { i, applies: true, ok: false, detail: 'bad selector ' + r.scope.sel.css }; if (!w.length) return { i, applies: false }; }
    const a = find(r.a);
    if (!a) return { i, applies: true, ok: false, detail: 'bad selector ' + r.a.css };
    if (r.op === 'has') return { i, applies: true, ok: a.length > 0, detail: 'nothing matches' };
    if (r.op === 'none') return { i, applies: true, ok: a.length === 0, detail: 'found "' + (a[0] && txt(a[0]).slice(0, 40)) + '"' };
    if (r.op === 'max') return { i, applies: true, ok: a.length <= r.n, detail: a.length + ' > ' + r.n };
    const boxes = find(r.in) || [];
    let applies = false;
    for (const box of boxes) {
      const x = find(r.a, box)[0], y = find(r.b, box)[0];
      if (!x || !y) continue;
      applies = true;
      if (x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_PRECEDING) return { i, applies, ok: false, detail: `"${txt(y).slice(0, 30)}" comes before "${txt(x).slice(0, 30)}"` };
    }
    return { i, applies, ok: true };
  });
};
const uxWire = ux.rules.map(r => ({ scope: r.scope, op: r.op, a: r.a, b: r.b, in: r.in, n: r.n }));
async function uxCheck(place, afterHits = []) {
  if (!uxWire.length) return;
  for (const res of await page.evaluate(UX_EVAL, [uxWire, afterHits])) {
    if (!res.applies) continue;
    const r = ux.rules[res.i];
    r.hits++;
    if (!res.ok && r.fails.length < 3 && !r.fails.some(f => f.place === place)) r.fails.push({ place, detail: res.detail, after: afterHits.length > 0 });
  }
}
const afterRules = ux.rules.map((r, i) => (r.scope?.kind === 'after' ? i : -1)).filter(i => i >= 0);
async function afterMatches(fid) {
  if (!afterRules.length) return [];
  return page.evaluate(([fid, list]) => {
    const el = document.querySelector(`[data-fw-id="${fid}"]`);
    const txt = (el.innerText || el.getAttribute('aria-label') || '').trim();
    return list.filter(([, s]) => { try { return el.matches(s.css) && (!s.re || new RegExp(s.re[0], s.re[1]).test(txt)); } catch { return false; } }).map(([i]) => i);
  }, [fid, afterRules.map(i => [i, ux.rules[i].scope.sel])]);
}

// Breadth-first exploration of (place, state).
const key = (place, st) => place + '|' + JSON.stringify(Object.keys(st).sort().map(k => [k, st[k]]));
const startCfg = await page.evaluate(() => ({ place: window.__fw.current(), state: window.__fw.state() }));
startCfg.path = [startCfg.place]; startCfg.steps = []; startCfg.sims = [];
// The map for the later phases: every place, and every drawn state of it, with the clicks that lead there (names as a user reads
// them) or, for a state only a [Giả lập] button shows, what must be prepared. spec.md, the plan, the walks and the test cases use its ids.
const names = new Map(), map = new Map(), unnamed = new Set();
const nameOf = async (fid) => { if (!names.has(fid)) { const s = (await page.locator(`[data-fw-id="${fid}"]`).ariaSnapshot()).split('\n')[0]; names.set(fid, (s.match(/"((?:[^"\\]|\\.)*)"/)?.[1] ?? '').replace(/\\(.)/g, '$1')); } return names.get(fid); };
const stateKeys = await page.evaluate(() => { const out = new Set(); document.querySelectorAll('[data-set],[data-enter],[data-init],[data-capture]').forEach(el => { for (const p of [el.dataset.set, el.dataset.enter, el.dataset.init].filter(Boolean).join(';').split(';')) out.add(p.split('=')[0].trim()); if (el.dataset.capture) out.add(el.dataset.capture); }); return [...out].filter(Boolean); });
const stateText = (st) => stateKeys.filter(k => (st[k] ?? '') !== (startCfg.state[k] ?? '')).map(k => `${k}=${st[k] ?? ''}`).join(';');
function note(cfg, state, text) {
  const id = `P-${cfg.place}${state ? `/${state}` : ''}`, old = map.get(id);
  if (old && (!old.needs || cfg.sims.length)) return;
  map.set(id, { id, place: cfg.place, state, ...(cfg.sims.length ? { needs: cfg.sims.at(-1), from: { place: cfg.place, state: stateText(cfg.state) }, steps: [] } : { from: { place: startCfg.place, state: '' }, steps: cfg.steps }),
    open: `?place=${cfg.place}${stateText(cfg.state) ? `&state=${encodeURIComponent(stateText(cfg.state))}` : ''}&clean=1`, text });
}
const main = typeof args.main === 'string' ? args.main.split('>').map(s => s.trim()) : [];
const candidates = { [startCfg.place]: [startCfg] };
const queue = [startCfg], later = []; // states that show something new go first, so a stop at the limit still leaves every screen seen
const looks = new Set();
const look = () => page.evaluate(() => { const p = document.querySelector('.place.fw-on'); return p.dataset.place + '|' + p.innerText + '|' + [...p.querySelectorAll('.is-on')].length; });
const seen = new Set([key(startCfg.place, startCfg.state)]);
const firstVisit = { [startCfg.place]: startCfg };
const clicked = new Set();
let clicks = 0, truncated = false, stuck = 0, told = Date.now();
const neverSeen = () => controls.list.filter(c => !clicked.has(c.id)).length;
const shown = new Set(); // data-state elements a person can reach
const inFileStates = await page.evaluate(() => [...document.querySelectorAll('.place [data-state]')].map(el => el.closest('.place').dataset.place + ' ' + el.dataset.state));
while (queue.length || later.length) {
  const cfg = queue.shift() ?? later.shift();
  if (Date.now() - told > 15000) { told = Date.now(); console.error(`… ${seen.size} states, ${neverSeen()} control(s) not pressed yet`); }
  await page.evaluate(c => window.__fw.restore(c.place, c.state), cfg);
  await uxCheck(cfg.place);
  for (const s of await page.evaluate(pid => [...document.querySelectorAll(`.place[data-place="${pid}"] [data-state]`)].filter(el => el.getClientRects().length).map(el => [el.dataset.state, (() => { const act = [...el.querySelectorAll('button,[role=button],a')], was = act.map(b => b.style.display); act.forEach(b => { b.style.display = 'none'; }); const s = el.innerText; act.forEach((b, i) => { b.style.display = was[i]; }); return s.split('\n').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' / ').slice(0, 300); })() || el.getAttribute('aria-label') || '']), cfg.place)) { shown.add(cfg.place + ' ' + s[0]); note(cfg, s[0], s[1]); }
  for (const s of await page.evaluate(pid => [...document.querySelectorAll(`.place[data-place="${pid}"] :is([role=alert],.ui-error)`)].filter(el => el.getClientRects().length && !el.closest('[data-state]')).map(el => el.innerText.replace(/\s+/g, ' ').trim()).filter(Boolean), cfg.place)) unnamed.add(`${cfg.place}: "${s.slice(0, 80)}"`);
  if (!map.has(`P-${cfg.place}`) || map.get(`P-${cfg.place}`).needs) note(cfg, '', '');
  const visible = await page.evaluate(pid => [...document.querySelectorAll(`.place[data-place="${pid}"] [data-fw-id]`)]
    .filter(el => (el.checkVisibility ? el.checkVisibility({ visibilityProperty: true }) : el.getClientRects().length > 0) && el.getClientRects().length > 0 && !el.disabled)
    .filter(el => { // a control under a dialog or an open list cannot be pressed in this state; it must be reachable in another
      el.scrollIntoView({ block: 'center', inline: 'center' });
      const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !hit || el === hit || el.contains(hit) || (hit.contains(el) && getComputedStyle(hit).position !== 'fixed');
    }).map(el => el.dataset.fwId), cfg.place);
  for (const fid of visible) {
    await page.evaluate(c => window.__fw.restore(c.place, c.state), cfg);
    const meta = controls.list.find(c => c.id === fid);
    const hits = await afterMatches(fid), name = await nameOf(fid);
    // The first press of a control is a real mouse click; in later states the same events are sent in the page, which saves the wait
    // for two frames per click. That nothing lies over it was tested above, in every state.
    try {
      if (clicked.has(fid) && !args['real-clicks']) await page.evaluate((id) => {
        const el = document.querySelector(`[data-fw-id="${id}"]`), r = el.getBoundingClientRect(), at = { bubbles: true, cancelable: true, composed: true, button: 0, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
        for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) { if (t === 'mouseup') el.focus?.({ preventScroll: true }); el.dispatchEvent(new (t[0] === 'p' ? PointerEvent : MouseEvent)(t, { ...at, pointerType: 'mouse', isPrimary: true })); }
        el.click();
      }, fid);
      else await page.locator(`[data-fw-id="${fid}"]`).click({ timeout: 4000 });
    } catch (e) {
      const why = `${cfg.place}: "${meta.label}" cannot be pressed: ${(/<[^>]+>[^\n]*intercepts pointer events|element is not (?:enabled|stable|visible)/.exec(e.message) || ['no click within 4 s'])[0].slice(0, 160)}`;
      if (!problems.includes(why)) problems.push(why);
      if (++stuck > 5) { console.error(problems.join('\n')); process.exit(1); }
      continue;
    }
    if (hits.length) await uxCheck(await page.evaluate(() => window.__fw.current()), hits);
    clicks++;
    clicked.add(fid);
    const next = await page.evaluate(() => ({ place: window.__fw.current(), state: window.__fw.state() }));
    next.path = cfg.path.concat(next.place);
    next.steps = cfg.steps.concat(meta.sim ? [] : [name || meta.label]); next.sims = meta.sim ? cfg.sims.concat(meta.label.replace(/^\[Giả lập\]\s*/, '')) : cfg.sims;
    (candidates[next.place] = candidates[next.place] || []).length < 40 && candidates[next.place].push(next);
    if (meta.go && next.place !== meta.go) problems.push(`${cfg.place}: "${meta.label}" should open ${meta.go} but landed on ${next.place}`);
    if (!firstVisit[next.place]) firstVisit[next.place] = next;
    const k = key(next.place, next.state);
    if (!seen.has(k)) {
      if (seen.size >= LIMIT) { truncated = true; continue; }
      seen.add(k); const l = await look(); (looks.has(l) ? later : queue).push(next); looks.add(l);
    }
  }
}
for (const s of [...unnamed].slice(0, 8)) warnings.push(`message without a name: ${s}. Put it in data-state="<name>" so that spec, plan and tests can cite it (P-<place>/<name>)`);
if (truncated) warnings.push(`exploration stopped at ${LIMIT} states, ${neverSeen()} control(s) not pressed; reset keys a place does not need with "enter", mark a list of equal choices data-alike, or raise --limit`);
for (const id of inFile) if (!firstVisit[id]) problems.push(`unreachable from ${startCfg.place}: ${id}`);
for (const s of new Set(inFileStates)) if (!shown.has(s)) (truncated ? warnings : problems).push(`${s.replace(' ', ': state "')}" is drawn but no click reaches it (add a fw-sim button for it)`);
const neverClicked = controls.list.filter(c => !clicked.has(c.id));
for (const c of neverClicked) {
  const msg = `${c.place}: "${c.label}"${c.go ? ' → ' + c.go : ''} can be pressed in no reachable state (never visible, always off, or always under something)`;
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
// Layout checks run at both widths whether or not screenshots are saved: --no-shots skips only the files.
{
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const id of inFile) {
      if (!firstVisit[id]) continue;
      await page.evaluate(c => window.__fw.restore(c.place, c.state), shotCfg(id));
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); // painted, also when no picture is taken
      if (!args['no-shots']) {
        const p = join(args.out, `${id}-${width}.png`);
        await page.screenshot({ path: p, fullPage: true });
        shots.push(p);
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      if (overflow && width === 390) problems.push(`${id}: horizontal scroll at 390 px`);
      // Blank render: count text a person can actually see in the first screen below the prototype bar
      // (non-zero box, inside the viewport, not hidden or transparent, and the topmost element at its centre).
      const seen = await page.evaluate(() => {
        const bar = document.querySelector('.fw-bar');
        const top = bar && !document.body.classList.contains('fw-clean') ? bar.getBoundingClientRect().bottom : 0;
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let chars = 0;
        for (let n = walker.nextNode(); n && !chars; n = walker.nextNode()) {
          const t = n.textContent.trim(); const el = n.parentElement;
          if (!t || !el || el.closest('.fw-bar,.fw-note,script,style')) continue;
          if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
          const cs = getComputedStyle(el); if (cs.visibility !== 'visible' || cs.color === cs.backgroundColor) continue;
          const r = document.createRange(); r.selectNodeContents(n);
          const b = r.getBoundingClientRect();
          if (b.width < 1 || b.height < 1 || b.bottom <= top || b.top >= innerHeight || b.right <= 0 || b.left >= innerWidth) continue;
          const x = Math.min(Math.max(b.left + b.width / 2, 0), innerWidth - 1), y = Math.min(Math.max(b.top + b.height / 2, top + 1), innerHeight - 1);
          const hit = document.elementFromPoint(x, y);
          if (hit && (hit === el || el.contains(hit) || hit.contains(el))) chars += t.length;
        }
        return chars;
      });
      if (!seen) problems.push(`${id}: renders blank at ${width} px (no text visible below the prototype bar; check fixed layers, heights and visibility)`);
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
    // a rule that belongs only to screens built from what exists is not drawn either (from-existing.md)
    for (const r of rulesNotDrawn(readFileSync(args.req, 'utf8'))) exempt.add(r);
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
for (const r of ux.rules) {
  const where = r.fails.map(f => `${f.place}${f.after ? ' (after click)' : ''}: ${f.detail}`).join('; ');
  if (r.fails.length) (r.unverified ? warnings : problems).push(`${r.id} ${r.name}: \`${r.text}\` fails at ${where}`);
}
const uxResult = typeof args.ux === 'string' ? {
  checked: ux.rules.map(r => ({ id: r.id, rule: r.text, states: r.hits, pass: r.hits > 0 && !r.fails.length, fails: r.fails })),
  notExercised: [...new Set(ux.rules.filter(r => !r.hits).map(r => r.id))],
  review: ux.review,
} : null;
for (const e of consoleErrors) problems.push('console: ' + e);
const titles = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.place')].map(p => [p.dataset.place, p.dataset.title])));
await browser.close();

const result = {
  file, places: inFile, expected, reachable: Object.keys(firstVisit), states: seen.size, clicks,
  controls: controls.list.length, controlsClicked: clicked.size, shotPaths: Object.fromEntries(inFile.filter(i => firstVisit[i]).map(i => [i, shotCfg(i).path])), rules, map: [...map.values()].sort((a, b) => inFile.indexOf(a.place) - inFile.indexOf(b.place) || a.id.localeCompare(b.id)).map(m => ({ ...m, title: titles[m.place] || m.place, rules: Object.keys(rules || {}).filter(r => rules[r].includes(m.place)) })), ux: uxResult, problems, warnings, shots, pass: problems.length === 0,
};
writeFileSync(join(args.out, 'proto-check.json'), JSON.stringify(result, null, 2));
if (uxResult) console.log(`UX: ${uxResult.checked.filter(c => c.pass).length}/${uxResult.checked.length} rules pass, ${uxResult.notExercised.length} not exercised (${uxResult.notExercised.join(', ') || '-'}), ${uxResult.review.length} for the reviewer`);
console.log(JSON.stringify({ pass: result.pass, places: inFile.length, states: seen.size, controls: controls.list.length, controlsClicked: clicked.size, problems: problems.length, warnings: warnings.length }));
for (const p of problems) console.log(' - ' + p);
for (const w of warnings) console.log(' ~ ' + w);
process.exit(result.pass ? 0 : 1);
