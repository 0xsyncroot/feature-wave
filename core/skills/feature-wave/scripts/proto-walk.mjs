#!/usr/bin/env node
// Walk the approved prototype and the built app through the same steps and compare what a user can perceive.
//
// node proto-walk.mjs --init .wave/<slug>/evidence/review/proto-check.json --walks .qa/<slug>/walks.json      drafts one walk per screen and state
// node proto-walk.mjs --walks .qa/<slug>/walks.json --out .qa/<slug>/evidence/walks/ [--only W-confirm|P-confirm] [--build http://127.0.0.1:3000]
//
// walks.json (drafted by --init from what proto-check found; the test-designer fills `open`, adds data steps and the spec's scenarios):
// { "prototype": ".wave/<slug>/concept/prototype.html",
//   "build": "http://127.0.0.1:3000", "storage": ".qa/.auth/user.json",      // storage: Playwright storageState, optional
//   "viewport": [390, 844],
//   "open": "/orders/1",                                  // where the build opens when a walk has no `open` of its own
//   "mask": ["\\d{2}/\\d{2}/\\d{4}", "DH-\\d+"],       // regexes for data that differs; none when the build is seeded with the prototype's data
//   "walks": [{
//     "id": "W-confirm", "place": "confirm", "state": "error",   // the screen it proves, and which drawn state (none: the normal one)
//     "needs": "30 món",                                 // a state no click reaches: the data the build must be seeded with, then `open`
//     "skip": "loading lasts under 0,1 s on a local build",   // not walked, with its reason; a person or another case checks it
//     "from": {"place": "order", "state": "paid="},     // where the prototype opens (default: place)
//     "open": "/orders/1",                                // where the build opens (path on "build")
//     "before": ["Đóng"],                               // steps only the build needs, for example closing a consent banner
//     "steps": ["Trả hàng", {"fill": "Lý do", "with": "Sai cỡ"}, "Gửi"],   // the same steps on both, by the name a user reads
//                                                        // the build gets there another way: {"prototype": "Sai cỡ", "build": ["Lý do", "Sai cỡ"], "why": "spec.md:41"}
//     "says": "Chưa gửi được",                          // the approved words of this state; they must be on the build's screen
//     "hold": "/api/orders", "fail": "/api/returns",   // build only: requests whose address contains this never answer (loading) / answer 500 (error)
//     "within": "dialog",                               // compare only this region: a role, or "role=name"; default: the whole page
//     "accept": [{"has": "In phiếu", "why": "decisions.md:12"}]    // judged differences (also at the top level, for every walk); each needs its reason
//   }] }
// A build is never a copy of its prototype, so differences have two levels (method and sources: prototype.md, "What the build must keep"):
//   MUST    a step that cannot be taken; an approved control, heading or message whose words are not on the screen; another state of a control
//           (off, open, chosen by default). Exit 1. Accepted only with a `why` that cites the line of decisions.md, spec.md or req.md that approved it.
//   REVIEW  the same words on another kind of control, another order, something the prototype does not have, plain text that differs, another
//           look than the kit. Exit 0. A person or the test reviewer looks at the picture and writes one `accept` line, or files a defect.
// Never compared: pixels, spacing, code. Not proven: data, permissions, what the server stores. Those need their own test cases.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]);
  return acc;
}, []));
const die = (m, code = 2) => { console.error(`proto-walk: ${m}`); process.exit(code); };
if (typeof args.init === 'string' && typeof args.walks === 'string') {
  const check = JSON.parse(readFileSync(args.init, 'utf8')), old = existsSync(args.walks) ? JSON.parse(readFileSync(args.walks, 'utf8')) : { prototype: check.file, build: 'http://127.0.0.1:3000', open: 'TODO', viewport: [390, 844], walks: [] };
  const has = new Set(old.walks.map((w) => `${w.place}/${w.state || ''}`)), add = (check.map || []).filter((m) => !has.has(`${m.place}/${m.state || ''}`));
  if (!check.map) die(`${args.init} has no map: run proto-check again`);
  for (const m of add) old.walks.push({ id: `W-${m.place}${m.state ? `-${m.state}` : ''}`, place: m.place, ...(m.state ? { state: m.state } : {}), from: m.from, ...(m.needs ? { needs: m.needs, open: 'TODO' } : {}), ...(m.state && m.text ? { says: m.text } : {}), steps: m.steps });
  writeFileSync(args.walks, JSON.stringify(old, null, 2) + '\n');
  console.log(`${args.walks}: ${add.length} walk(s) added, ${has.size} kept. Fill every "open": "TODO" with the address in the build; prepare the data each "needs" names, or write "skip" with the reason.`);
  process.exit(0);
}
if (typeof args.walks !== 'string' || typeof args.out !== 'string') die('usage: proto-walk.mjs --walks walks.json --out <dir> [--only W-id] [--build URL]');
let cfg; try { cfg = JSON.parse(readFileSync(args.walks, 'utf8')); } catch (e) { die(`${args.walks}: ${e.message}`); }
const KEYS = { top: ['prototype', 'build', 'storage', 'viewport', 'open', 'mask', 'accept', 'walks'], walk: ['id', 'place', 'state', 'needs', 'skip', 'says', 'hold', 'fail', 'from', 'open', 'before', 'steps', 'within', 'accept'] };
const bad = (o, k, at) => Object.keys(o).filter((x) => !KEYS[k].includes(x)).forEach((x) => die(`${at}: unknown key "${x}" (allowed: ${KEYS[k].join(', ')})`));
bad(cfg, 'top', 'walks.json');
if (!cfg.walks?.length) die('walks: at least one walk');
cfg.walks.forEach((w, i) => { bad(w, 'walk', w.id || `walks[${i}]`); if (!w.id || !w.place) die(`walks[${i}]: id and place are required`);
  for (const a of [...(w.accept || []), ...(cfg.accept || [])]) if (!a.has || !a.why) die(`${w.id}: accept needs "has" and "why" (who approved the difference, where)`);
  for (const s of w.steps || []) if (typeof s === 'object' && s.fill === undefined && !(s.prototype && s.build && s.why)) die(`${w.id}: a step is a name, {"fill", "with"} or {"prototype", "build", "why"}`); });
const proto = resolve(cfg.prototype || ''), base = typeof args.build === 'string' ? args.build : cfg.build;
if (!existsSync(proto)) die(`no prototype at ${cfg.prototype}`);
if (!base) die('build: the URL of the running app');
const picked = cfg.walks.filter((w) => !args.only || w.id === args.only || `P-${w.place}` === args.only || (w.state && `P-${w.place}/${w.state}` === args.only)), walks = picked.filter((w) => !w.skip);
for (const w of picked.filter((x) => x.skip)) console.log(`SKIPPED   ${w.id} · ${w.skip}`);
if (!picked.length) die(`no walk ${args.only}`);
if (!walks.length) process.exit(0);
for (const w of walks) if (/TODO/.test(w.open ?? cfg.open ?? '')) die(`${w.id}: open is still TODO: the address that shows this screen in the build${w.needs ? ` with this data: ${w.needs}` : ''}`);
mkdirSync(args.out, { recursive: true });
const pw = (() => { const req = createRequire(resolve('package.json'));
  for (const p of [process.env.PW_PATH, resolve('.qa/node_modules/playwright'), resolve('.qa/node_modules/@playwright/test'), 'playwright', '@playwright/test'].filter(Boolean)) try { return req(p); } catch { /* next */ }
  return die('Playwright not found: run acceptance-testing scripts/pw-setup.sh or set PW_PATH'); })();
const masks = (cfg.mask || []).map((m) => new RegExp(m, 'g'));
const mask = (s) => masks.reduce((t, m) => t.replace(m, '‹data›'), s);
const ROLES = ['button', 'link', 'radio', 'switch', 'checkbox', 'tab', 'menuitem', 'option', 'combobox', 'textbox'];
const KEEP = /^- (button|link|radio|switch|checkbox|tab|menuitem|option|combobox|textbox|searchbox|heading|status|alert|dialog|alertdialog|spinbutton|slider)\b/;
const [width, height] = cfg.viewport || [1280, 800];

// The topmost visible control with that name: a dialog's button wins over the page behind it.
async function target(page, name, roles) {
  for (const role of roles) { const l = page.getByRole(role, { name, exact: true }); for (let i = (await l.count()) - 1; i >= 0; i--) if (await l.nth(i).isVisible()) return l.nth(i); }
  // The build may read a row or a card in other words or another order: take the one control whose words are the same.
  const names = [...new Set((await page.locator('body').ariaSnapshot()).split('\n').map((x) => x.trim().match(/^- '?([a-z]+) "((?:[^"\\]|\\.)*)"/)).filter((m) => m && roles.includes(m[1])).map((m) => `${m[1]}\t${m[2].replace(/\\"/g, '"')}`))];
  const want = words(name), near = want.length < 2 ? [] : names.filter((n) => { const w = words(n.split('\t')[1]), hit = want.filter((x) => w.includes(x)).length; return hit >= 2 && hit / Math.min(want.length, w.length) >= 0.9; });
  if (near.length === 1) { const [role, n] = near[0].split('\t'), l = page.getByRole(role, { name: n, exact: true }); if (await l.count()) return l.last(); }
  return null;
}
const words = (s) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean), flat = (s) => words(s).join(' ');
async function act(page, step) {
  if (step.build !== undefined) { for (const s of [step.build].flat()) { const p = await act(page, s); if (p) return p; } return ''; }
  const name = typeof step === 'string' ? step : step.fill, roles = typeof step === 'string' ? ROLES : ['textbox', 'searchbox', 'combobox', 'spinbutton'];
  let el = null; const end = Date.now() + 5000;
  while (!(el = await target(page, name, roles)) && Date.now() < end) await page.waitForTimeout(100);
  if (el && await el.evaluate((x) => x.tagName === 'OPTION')) { // a choice in the browser's own list is picked, not clicked
    await el.locator('xpath=ancestor::select').selectOption({ label: (await el.innerText()).trim() }); await page.waitForTimeout(250); return '';
  }
  if (!el) return `no control named "${name}"`;
  try { if (typeof step === 'string') await el.click({ timeout: 4000 }); else await el.fill(String(step.with), { timeout: 4000 }); } catch (e) { return `"${name}" cannot be used: ${String(e.message).split('\n')[0]}`; }
  await page.waitForTimeout(250);
  return '';
}
const LOOK = (el) => { const root = el || document.body; return [...root.querySelectorAll('button,a,input,textarea,select,[role=switch],[role=radio],[role=tab]')].filter((e) => e.getClientRects().length && !e.closest('.fw-bar,.fw-sims')).map((e) => {
  const c = getComputedStyle(e); return [(e.getAttribute('aria-label') || e.innerText || e.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 60),
    { height: `${Math.round(e.getBoundingClientRect().height)}px`, radius: c.borderRadius, font: `${c.fontSize}/${c.fontWeight}`, color: c.color, background: c.backgroundColor }]; }).filter(([n]) => n); };

async function run(ctx, w, side) {
  const page = await ctx.newPage(), from = w.from || { place: w.place };
  const url = side === 'prototype' ? `${pathToFileURL(proto).href}?clean=1&place=${encodeURIComponent(from.place)}${from.state ? `&state=${encodeURIComponent(from.state)}` : ''}` : new URL(w.open || cfg.open || '/', base).href;
  const r = { problem: '', tree: [], look: {}, shot: join(args.out, `${w.id}-${side}.png`) };
  if (side === 'build') for (const [k, go] of [['hold', () => {}], ['fail', (x) => x.fulfill({ status: 500, contentType: 'application/json', body: '{}' })]]) if (w[k]) await page.route((u) => u.href.includes(w[k]), go);
  try { await page.goto(url, { waitUntil: 'load', timeout: 20000 }); } catch (e) { r.problem = `cannot open ${url}: ${String(e.message).split('\n')[0]}`; }
  await page.addStyleTag({ content: '*,*::before,*::after{animation-duration:0s!important;transition-duration:0s!important}' }).catch(() => {});
  await page.waitForTimeout(400);
  for (const s of [...(side === 'build' ? w.before || [] : []), ...(w.steps || []).map((x) => (x.prototype !== undefined ? { build: side === 'build' ? x.build : x.prototype } : x))]) { if (r.problem) break; const p = await act(page, s); if (p) r.problem = `step ${JSON.stringify(s)}: ${p}`; }
  if (!r.problem) {
    await page.waitForTimeout(300);
    const [role, ...rest] = (w.within || '').split('='), name = rest.join('=');
    let region = page.locator('body');
    if (role) { const l = page.getByRole(role, name ? { name, exact: true } : {}), shown = []; for (let i = 0; i < await l.count(); i++) if (await l.nth(i).isVisible()) shown.push(l.nth(i)); if (shown.length) region = shown.at(-1); else r.problem = `no visible region ${w.within}`; }
    if (!r.problem) {
      r.tree = mask(await region.ariaSnapshot()).split('\n').map((x) => x.trim().replace(/ \[ref=\w+\]| \[cursor=\w+\]/g, '').replace(/:$/, '')).filter((x) => KEEP.test(x));
      r.text = mask(await region.evaluate((el) => { const hide = [...el.querySelectorAll('.fw-bar,.fw-sims,.fw-note')], was = hide.map((x) => x.style.display); hide.forEach((x) => { x.style.display = 'none'; }); const t = el.innerText; hide.forEach((x, i) => { x.style.display = was[i]; }); return t; })).split('\n').map((x) => x.trim()).filter(Boolean);
      r.look = Object.fromEntries((await region.evaluate(LOOK)).map(([k, v]) => [mask(k), v]));
      r.kit = await page.evaluate(() => !!window.FwKit);
    }
  }
  await page.screenshot({ path: r.shot }).catch(() => {});
  await page.close();
  return r;
}
// "button "Gửi" [disabled]" → what it is, its words, its state. The level of a heading is not something a user sees.
const item = (x) => { const m = x.slice(2).replace(/^'|'$/g, '').match(/^([a-z]+)(?: "((?:[^"\\]|\\.)*)")?((?: \[[^\]]+\])*)(?:: (.*))?$/) || [, 'text', x, '', ''];
  return { role: m[1], name: (m[2] ?? m[4] ?? '').replace(/\\"/g, '"'), state: (m[3] || '').replace(/ \[level=\d+\]/g, '').trim(), line: x.slice(2) }; };
function compare(a, b, w) {
  const must = [], review = [], kinds = {}, P = a.tree.map(item), B = b.tree.map(item), free = new Set(B.keys()), pair = [];
  const take = (f) => { for (const i of free) if (f(B[i])) { free.delete(i); return i; } return -1; };
  const onScreen = ` ${flat(`${b.text.join(' ')} ${B.map((x) => x.name).join(' ')}`)} `, has = (s) => !flat(s) || onScreen.includes(` ${flat(s)} `);
  P.forEach((x, i) => { pair[i] = take((y) => y.role === x.role && y.name === x.name && y.state === x.state); });
  P.forEach((x, i) => { if (pair[i] < 0 && x.name) pair[i] = take((y) => flat(y.name) === flat(x.name) && y.role === x.role); });
  P.forEach((x, i) => { if (pair[i] < 0 && x.name) pair[i] = take((y) => flat(y.name) === flat(x.name)); });
  P.forEach((x, i) => {
    const y = B[pair[i]], quiet = !x.name && ['status', 'alert', 'dialog'].includes(x.role); // an empty message region says nothing yet
    if (!y) { if (!quiet) (x.name && has(x.name) ? review : must).push(x.name && has(x.name) ? `same words, but no such control in the build: ${x.line}` : `missing in the build: ${x.line}`); return; }
    const data = w.state && y.state.replace(/ ?\[(checked|selected|pressed)\]/g, '') === x.state.replace(/ ?\[(checked|selected|pressed)\]/g, ''); // a drawn state seldom draws what the user chose before it
    if (y.state !== x.state) (data ? review : must).push(`other state: the prototype has ${x.line}, the build has ${y.line}`);
    else if (y.role !== x.role) (kinds[`${x.role} → ${y.role}`] ??= []).push(`"${x.name}"`);
  });
  for (const [k, n] of Object.entries(kinds)) review.push(`another kind of control: ${k} for ${n.join(', ')}`);
  if (w.says) for (const s of w.says.split(' / ')) if (!has(mask(s))) must.push(`the approved words of this state are not on the screen: "${s}"`);
  for (const i of free) if (B[i].name || !['status', 'alert', 'dialog'].includes(B[i].role)) review.push(`not in the prototype: ${B[i].line}`);
  const order = pair.filter((n) => n >= 0), at = order.findIndex((n, k) => k && n < order[k - 1]);
  if (at > 0) review.push(`different order: the build has ${B[order[at]].line} before ${B[order[at - 1]].line}`);
  const said = [...must, ...review].join(' ');
  a.text.filter((s) => words(s).length > 1 && !has(s) && !said.includes(s)).forEach((s) => review.push(`words of the prototype not on the screen: "${s}"`));
  if (a.kit) for (const [n, v] of Object.entries(a.look)) { const o = b.look[n]; if (!o) continue; const d = Object.keys(v).filter((k) => v[k] !== o[k]); if (d.length) review.push(`looks different: "${n}" ${d.map((k) => `${k} ${o[k]}, prototype ${v[k]}`).join('; ')}`); }
  return { must, review };
}

const browser = await pw.chromium.launch();
const opts = { viewport: { width, height }, reducedMotion: 'reduce' };
const [pc, bc] = await Promise.all([browser.newContext(opts), browser.newContext({ ...opts, ...(cfg.storage ? { storageState: cfg.storage } : {}) })]);
const one = async (w) => {
  const [a, b] = await Promise.all([run(pc, w, 'prototype'), run(bc, w, 'build')]);
  const d = a.problem || b.problem ? { must: [a.problem && `prototype: ${a.problem} (the walk itself is wrong: fix walks.json)`, b.problem && `build: ${b.problem}`].filter(Boolean), review: [] } : compare(a, b, w);
  const say = [...(w.accept || []), ...(cfg.accept || [])], ok = (x, cited) => say.some((s) => x.includes(s.has) && (!cited || /\b(decisions|spec|req)\.md:\d+/.test(s.why)));
  const open = d.must.filter((x) => !ok(x, true)), review = d.review.filter((x) => !ok(x)), accepted = [...d.must, ...d.review].filter((x) => !open.includes(x) && !review.includes(x));
  const unproven = open.filter((x) => ok(x)); // accepted without the line that approved it
  const page = await pc.newPage(), img = (r) => existsSync(r.shot) ? `data:image/png;base64,${readFileSync(r.shot).toString('base64')}` : '';
  await page.setViewportSize({ width: width * 2 + 24, height: height + 40 });
  await page.setContent(`<body style="margin:0;font:16px system-ui;background:#888;color:#fff;display:flex;gap:24px">${[['PROTOTYPE', a], ['BUILD', b]].map(([t, r]) => `<div><div style="height:40px;line-height:40px;padding:0 8px">${t}</div><img width="${width}" src="${img(r)}"></div>`).join('')}</body>`);
  await page.screenshot({ path: join(args.out, `${w.id}.png`) }); await page.close();
  return { id: w.id, at: new Date().toISOString(), screen: `P-${w.place}${w.state ? `/${w.state}` : ''}`, place: w.place, same: !open.length, differences: open, review, accepted, ...(unproven.length ? { uncited: unproven } : {}), look: a.kit ? 'compared' : 'not compared: the prototype has no kit', compared: a.tree.length };
};
const results = []; const queue = [...walks];
await Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => { while (queue.length) results.push(await one(queue.shift())); }));
await browser.close();
results.sort((x, y) => walks.findIndex((w) => w.id === x.id) - walks.findIndex((w) => w.id === y.id));
// One case runs one screen: keep the results of the others, drop those of walks that no longer exist.
const kept = existsSync(join(args.out, 'walks.json')) ? JSON.parse(readFileSync(join(args.out, 'walks.json'), 'utf8')).results.filter((r) => cfg.walks.some((w) => w.id === r.id && !w.skip) && !results.some((x) => x.id === r.id)) : [];
writeFileSync(join(args.out, 'walks.json'), JSON.stringify({ prototype: cfg.prototype, build: base, viewport: [width, height], results: [...kept, ...results] }, null, 2) + '\n');
for (const r of results) {
  console.log(`${!r.same ? 'DIFFERENT' : r.review.length ? 'REVIEW   ' : 'SAME     '} ${r.id} (${r.screen}) · ${r.compared} items compared${r.accepted.length ? ` · ${r.accepted.length} accepted` : ''}`);
  r.differences.slice(0, 12).forEach((d) => console.log(`  MUST   ${d}${r.uncited?.includes(d) ? ' (accept.why must cite the line of decisions.md, spec.md or req.md that approved it)' : ''}`)); r.review.slice(0, 12).forEach((d) => console.log(`  review ${d}`));
  const more = Math.max(0, r.differences.length - 12) + Math.max(0, r.review.length - 12); if (more) console.log(`  … ${more} more in walks.json`);
}
const off = results.filter((r) => !r.same).length, judge = results.reduce((n, r) => n + r.review.length, 0);
console.log(`${results.length - off}/${results.length} walks keep what was approved · ${judge} difference(s) to judge · pictures in ${args.out}`);
process.exit(off ? 1 : 0);
