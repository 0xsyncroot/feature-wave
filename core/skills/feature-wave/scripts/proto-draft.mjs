#!/usr/bin/env node
// First draft of the storyboard, from req.md and intent.md. Generic: knows nothing about any product. No dependencies.
//
// node proto-draft.mjs --req <I>/req.md --intent <I>/intent.md --out <I>/storyboard.json [--pack <dir>|default] [--frame web|phone|page]
//
// The script does what needs no judgement: one place per breadboard row group, its links, rules and source line, one drawing per
// state of the states table with a button that reaches it, and the happy path. The result generates and clicks at once.
// The agent then lays out each place (places/<id>.html): real order and grouping, real wording, mock data, the product's
// controls. Every drafted place starts with a `fw-draft` comment; phase-a.py lint concept refuses a place that still has it.
// Run again after req.md changed: it adds what is missing and never touches a place that exists.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]] : acc), []));
if (typeof args.req !== 'string' || typeof args.out !== 'string') { console.error('usage: proto-draft.mjs --req req.md --intent intent.md --out storyboard.json [--pack <dir>|default] [--frame web|phone|page]'); process.exit(2); }
const FRAMES = { web: 'Web app', phone: 'Phone app', page: 'Single page' };
const frame = args.frame || 'web';
if (!FRAMES[frame]) { console.error('--frame: web, phone or page'); process.exit(2); }
const read = (p) => readFileSync(resolve(p), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
const lines = read(args.req).split('\n');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const cells = (l) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((x) => x.replace(/\\\|/g, '|').trim());
// Rows of the first table under a heading, with their line numbers.
const table = (re) => {
  const at = lines.findIndex((l) => re.test(l)), out = [];
  for (let i = at + 1; at >= 0 && i < lines.length && !/^## /.test(lines[i]); i++) if (/^\s*\|/.test(lines[i]) && !/^\s*\|[\s|:-]+\|\s*$/.test(lines[i])) out.push({ n: i + 1, c: cells(lines[i]) });
  return { head: out[0]?.c ?? [], rows: out.slice(1) };
};
const idOf = (c) => (c || '').split('·')[0].trim().replace(/^[`*]+|[`*]+$/g, '');

// Breadboard: a row with an empty first cell continues the place above.
const places = new Map();
let last = null;
for (const { n, c } of table(/^## +Breadboard/i).rows) {
  const id = idOf(c[0]) || last;
  if (!id || id.startsWith('<')) continue;
  last = id;
  if (!places.has(id)) places.set(id, { id, title: (c[0].split('·')[1] || id).trim(), line: n, rows: [], rules: new Set() });
  places.get(id).rows.push({ items: c[1] || '', to: c[2] || '' });
  for (const r of (c[3] || '').match(/\bR-\d+[a-z]?\b/g) || []) places.get(id).rules.add(r);
}
if (!places.size) { console.error('req.md: the Breadboard has no place rows'); process.exit(1); }
const bad = [...places.keys()].filter((id) => !/^[a-z0-9][a-z0-9-]*$/.test(id));
if (bad.length) { console.error(`req.md: place ids are lowercase letters, digits, dashes: ${bad.join(', ')}`); process.exit(1); }

// States table. The same words decide a column here and in phase-a.py (STATES).
const STATES = [['empty', /rỗng|trống|empty/i, 'Rỗng'], ['loading', /tải|loading/i, 'Đang tải'], ['error', /lỗi|error/i, 'Lỗi'], ['denied', /quyền|denied|permission/i, 'Không có quyền'], ['many', /nhiều|many|long/i, 'Nhiều / dài']];
const st = table(/^## +(Trạng thái|States)/i), states = {};
for (const { c } of st.rows) st.head.forEach((h, i) => {
  const s = i && STATES.find(([, re]) => re.test(h)), v = c[i] || '';
  if (s && v && !/^(n\/?a\b|[-–—]+$|none\b|không áp dụng)/i.test(v) && !/no-proto:/.test(v)) (states[idOf(c[0])] ||= {})[s[0]] = v;
});

// One item of the affordance cell → a control. The words only choose the kind; the agent decides the rest.
const split = (s) => { const out = []; let cur = '', depth = 0, q = false; for (const ch of s) { if ('"“”'.includes(ch)) q = !q; if (!q && '([{'.includes(ch)) depth++; if (!q && ')]}'.includes(ch)) depth--; if (!q && depth <= 0 && ',;'.includes(ch)) { out.push(cur); cur = ''; } else cur += ch; } return [...out, cur].map((x) => x.trim()).filter(Boolean); };
const label = (s) => { const q = s.match(/["“`']([^"”`']+)["”`']/); return (q ? q[1] : s.replace(/^(nút|trường|ô nhập|ô chọn|ô|công tắc|thông báo|bảng|danh sách|liên kết|link|button|field|input|select|switch|checkbox|message|table|list)\s*:?\s*/i, '')).trim() || s; };
const kindOf = (s) => (/^(công tắc|switch|toggle)/i.test(s) ? 'switch' : /^(ô đánh dấu|checkbox|tick)/i.test(s) ? 'check' : /^(ô chọn|chọn\b.*(danh sách|loại)|select|dropdown)/i.test(s) ? 'select' : /^(trường|ô\b|nhập|field|input|textbox)/i.test(s) ? 'field' : /^(bảng|table)/i.test(s) ? 'table' : /^(danh sách|list)/i.test(s) ? 'list' : /^(thông báo|message|toast|banner|cảnh báo|lỗi|error)/i.test(s) ? 'message' : /^(nút|button|link|liên kết|tab\b|chip)/i.test(s) || /^["“]/.test(s) ? 'button' : 'text');
// A pack with ui/theme.css restyles the default set, so the draft can use its controls; its shell is the first pattern with {{content}}.
const packUi = args.pack && args.pack !== 'default' ? [join(resolve(String(args.pack).replace(/^~(?=\/)/, process.env.HOME || '~')), 'ui'), resolve(String(args.pack))].find((d) => existsSync(join(d, 'theme.css'))) : null;
const shell = packUi && existsSync(join(packUi, 'components.md')) ? read(join(packUi, 'components.md')).split(/^### +/m).find((x) => x.includes('{{content}}'))?.split('\n')[0].trim() : null;
const own = args.pack && args.pack !== 'default' && !packUi; // a product's own controls: plain ones here, marked as approximations until replaced
const cls = (c) => (own ? 'fw-approx' : c);
const key = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 16) || 'v';
const button = (text, attrs, main) => `<button type="button" class="${cls(main ? 'ui-btn ui-btn--primary' : 'ui-btn')}" ${attrs}>${esc(text)}</button>`;
function control(item, pid) {
  const k = kindOf(item), t = label(item), n = `${pid.replace(/-/g, '')}_${key(t)}`;
  if (k === 'field') return `<label class="${cls('ui-field')}"><span class="${cls('ui-label')}">${esc(t)}</span><input class="${cls('ui-input')}" data-capture="${n}"></label>`;
  if (k === 'select' && !own) return `{{select key=${/^[a-z]/.test(n) ? n : 'k' + n} label="${t.replace(/["{}]/g, '')}" options="[mock]"}}`;
  if (k === 'select') return `<label class="${cls('ui-field')}"><span class="${cls('ui-label')}">${esc(t)}</span><select class="${cls('ui-select')}" data-capture="${n}"><option>[mock]</option></select></label>`;
  if (k === 'switch' || k === 'check') return `<button type="button" class="${cls(k === 'switch' ? 'ui-switch' : 'ui-check')}" role="${k === 'switch' ? 'switch' : 'checkbox'}" data-set="${n}=!" data-on-if="${n}=1">${esc(t)}</button>`;
  if (k === 'table') return `<div class="${own ? '' : 'ui-table-box'}"><table class="${own ? '' : 'ui-table'}"><thead><tr><th>${esc(t)}</th></tr></thead><tbody><tr><td>[mock]</td></tr></tbody></table></div>`;
  if (k === 'list') return `<div class="${own ? '' : 'ui-list'}"><div class="${own ? '' : 'ui-row'}"><span class="${own ? '' : 'ui-row-main'}"><strong>${esc(t)}</strong></span></div></div>`;
  if (k === 'message') return `<div class="${own ? '' : 'ui-alert'}" role="status"><span>${esc(t)}</span></div>`;
  return `<p>${esc(item)}</p>`;
}
// Place ids named in a `Dẫn tới` cell, in the order they are written there.
const cited = (cell) => [...places.keys()].map((x) => [cell.search(new RegExp(`(?<![\\w-])${x}(?![\\w-])`)), x]).filter(([i]) => i >= 0).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
const said = (cell) => cell.match(/["“]([^"”]+)["”]/)?.[1] ?? `[${cell}]`; // the product's words are the quoted part; anything else describes the state
function draft(p) {
  const s = states[p.id] || {}, body = [], actions = [], linked = new Set();
  for (const row of p.rows) {
    const to = cited(row.to).filter((x) => x !== p.id); // the n-th button leads to the n-th place of the cell
    for (const item of split(row.items)) {
      if (kindOf(item) !== 'button') { body.push(control(item, p.id)); continue; }
      const go = to.find((x) => !linked.has(x));
      if (go) linked.add(go);
      actions.push(button(label(item), go ? `data-go="${go}"` : 'data-static', !actions.length));
    }
    for (const x of to) if (!linked.has(x)) { linked.add(x); actions.push(button(places.get(x).title, `data-go="${x}"`, !actions.length)); }
  }
  const alt = Object.keys(s), swap = alt.filter((k) => k !== 'error' && k !== 'many'); // these replace the content; an error and a long list sit with it
  const view = { empty: (t) => `<div class="${own ? '' : 'ui-empty'}" data-state="empty" data-show-if="view=empty"><p>${esc(t)}</p></div>`,
    loading: (t) => `<div class="${own ? '' : 'ui-skeleton'}" data-state="loading" data-show-if="view=loading" role="status" aria-label="Đang tải">${own ? esc(t) : '<i></i><i></i><i></i>'}</div>`,
    error: (t) => `<div class="${own ? '' : 'ui-alert ui-alert--danger'}" data-state="error" data-show-if="view=error" role="alert"><span>${esc(t)}</span>${/thử lại|tải|gửi|kết nối|retry|again|load/i.test(t) ? button('Thử lại', 'data-set="view="') : ''}</div>`,
    denied: (t) => `<div class="${own ? '' : 'ui-empty'}" data-state="denied" data-show-if="view=denied"><p>${esc(t)}</p></div>`,
    many: (t) => `<div data-state="many" data-show-if="view=many"><p>${esc(t)}</p></div>` };
  const sims = alt.length ? `<div class="fw-sims">${alt.map((k) => `<button type="button" class="fw-sim" data-set="view=${k}">[Giả lập] ${STATES.find((x) => x[0] === k)[2]}</button>`).join('')}<button type="button" class="fw-sim" data-set="view=">[Giả lập] Bình thường</button></div>\n` : '';
  const hide = swap.length ? ` ${swap.map((k) => `view=!${k}`).join(',').replace(/^/, 'data-show-if="')}"` : '';
  const head = !own && frame === 'phone' ? `<header class="ui-appbar"><h1 class="ui-appbar-title">${esc(p.title)}</h1></header>\n<div class="ui-body ui-stack">` : `<h1 class="${own ? '' : 'ui-title'}">${esc(p.title)}</h1>\n<div class="${own ? '' : 'ui-stack'}">`;
  const bar = actions.length ? `<div class="${own ? '' : frame === 'phone' ? 'ui-actionbar' : 'ui-toolbar'}"${hide}>${actions.join('')}</div>` : '';
  const html = `${sims}<!-- fw-draft: req.md:${p.line}. Lay this place out, then delete this comment. -->\n${head}\n${alt.map((k) => '  ' + view[k](k === 'many' ? s[k] : said(s[k]))).join('\n')}${alt.length ? '\n' : ''}  <div class="${own ? '' : 'ui-stack'}"${hide}>\n${body.map((b) => '    ' + b).join('\n')}\n  </div>\n</div>\n${bar}\n`;
  return { html: html.replace(/ class=""/g, ''), enter: alt.length ? 'view=' : undefined };
}

// Happy path: from the entry, the first unvisited target of each place, in the order req.md lists them.
const order = [...places.keys()];
const targets = (id) => places.get(id).rows.flatMap((r) => cited(r.to));
const main = [order[0]];
for (let next; (next = targets(main[main.length - 1]).find((x) => !main.includes(x)));) main.push(next);
const entryRow = typeof args.intent === 'string' ? read(args.intent).split('\n').find((l) => /^\|\s*(Điểm vào|Entry)\b/i.test(l)) || '' : '';
const candidate = entryRow.match(/\bC-\d+\b/)?.[0];

const out = resolve(args.out), dir = dirname(out);
const title = (lines.find((l) => /^# /.test(l)) || '# Prototype').replace(/^# +[^:]*:\s*/, '').replace(/^# /, '').trim();
const story = existsSync(out) ? JSON.parse(read(out)) : { title, pack: args.pack || 'default', ...(own ? {} : { assets: 'inline' }), init: '', ...(own ? {} : { frames: { app: `{{snippet:${shell || FRAMES[frame]}}}` } }), ...(candidate ? { entry: { candidate, place: order[0] } } : {}), main, places: [] };
mkdirSync(join(dir, 'places'), { recursive: true });
const added = [], kept = [];
for (const p of places.values()) {
  if (story.places.some((x) => x.id === p.id)) { kept.push(p.id); continue; }
  const d = draft(p), file = join(dir, 'places', `${p.id}.html`);
  if (existsSync(file)) kept.push(`places/${p.id}.html`); else writeFileSync(file, d.html);
  story.places.push({ id: p.id, title: p.title, rules: [...p.rules], ...(d.enter ? { enter: d.enter } : {}), ...(own || !story.frames?.app ? {} : { frame: 'app' }), source: `req.md:${p.line}`, html: `@places/${p.id}.html` });
  added.push(p.id);
}
writeFileSync(out, JSON.stringify(story, null, 2) + '\n');
console.log(`drafted ${added.length} place(s)${added.length ? ': ' + added.join(' ') : ''}${kept.length ? ` · kept ${kept.join(' ')}` : ''} · states ${Object.values(states).reduce((n, s) => n + Object.keys(s).length, 0)} · happy path ${main.join('>')}`);
const orphan = Object.keys(states).filter((id) => !places.has(id)), gone = story.places.map((p) => p.id).filter((id) => !places.has(id));
if (orphan.length) console.log(`~ states table names places the breadboard lacks: ${orphan.join(' ')}`);
if (gone.length) console.log(`~ in the storyboard, no longer in req.md: ${gone.join(' ')}`);
if (typeof args.intent === 'string' && !candidate) console.log('~ intent.md: the entry row cites no C-n; fill "entry" by hand');
console.log(`~ the first place is the screen as it is today: cite its screenshot, code or help page in "source" (now req.md:${places.get(order[0]).line})`);
