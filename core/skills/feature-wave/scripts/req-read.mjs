// Reads req.md for proto-draft.mjs and proto-canvas.mjs, so that both see the same screens, links, rules and states.
// parseReq is also part of phase-a.mjs, wave.mjs, brief.mjs and qa.mjs: one reader decides which screens are drawn.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const read = (p) => readFileSync(resolve(p), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
// The same words decide a column here and in phase-a.mjs (STATES).
export const STATES = [['empty', /rỗng|trống|empty/i, 'Rỗng'], ['loading', /tải|loading/i, 'Đang tải'], ['error', /lỗi|error/i, 'Lỗi'], ['denied', /quyền|denied|permission/i, 'Không có quyền'], ['many', /nhiều|many|long/i, 'Nhiều / dài']];

// One item of the affordance cell → a control. The words only choose the kind; the agent decides the rest.
export const split = (s) => { const out = []; let cur = '', depth = 0, q = false; for (const ch of s) { if ('"“”'.includes(ch)) q = !q; if (!q && '([{'.includes(ch)) depth++; if (!q && ')]}'.includes(ch)) depth--; if (!q && depth <= 0 && ',;'.includes(ch)) { out.push(cur); cur = ''; } else cur += ch; } return [...out, cur].map((x) => x.trim()).filter(Boolean); };
export const label = (s) => { const q = s.match(/["“`']([^"”`']+)["”`']/); return (q ? q[1] : s.replace(/^(nút|trường|ô nhập|ô chọn|ô|công tắc|thông báo|bảng|danh sách|liên kết|link|button|field|input|select|switch|checkbox|message|table|list)\s*:?\s*/i, '')).trim() || s; };
export const kindOf = (s) => (/^(công tắc|switch|toggle)/i.test(s) ? 'switch' : /^(ô đánh dấu|checkbox|tick)/i.test(s) ? 'check' : /^(ô chọn|chọn\b.*(danh sách|loại)|select|dropdown)/i.test(s) ? 'select' : /^(trường|ô\b|nhập|field|input|textbox)/i.test(s) ? 'field' : /^(bảng|table)/i.test(s) ? 'table' : /^(danh sách|list)/i.test(s) ? 'list' : /^(thông báo|message|toast|banner|cảnh báo|lỗi|error)/i.test(s) ? 'message' : /^(nút|button|link|liên kết|tab\b|chip)/i.test(s) || /^["“]/.test(s) ? 'button' : 'text');
export const said = (cell) => cell.match(/["“]([^"”]+)["”]/)?.[1] ?? `[${cell}]`; // the product's words are the quoted part; anything else describes the state

/** The five parts of a screen that the product may have already (from-existing.md). */
export const PARTS = [['layout', /bố cục|layout/i, 'bố cục'], ['controls', /control/i, 'control'], ['interaction', /tương tác|interaction/i, 'tương tác'], ['way', /vào\s*(?:[/,]|và)?\s*ra|way in/i, 'vào/ra'], ['states', /trạng thái|states/i, 'trạng thái']];
export const namesOf = (keys) => PARTS.filter(([k]) => keys.includes(k)).map(([, , name]) => name).join(', ');
const SHOWN_ON = /^[\s`*]*(?:vẽ ở|drawn on)\s+`?([a-z0-9][a-z0-9-]*)/i;
// A part is missing when its cell says so at the start, or names no place at all. No other word decides: "Thêm mới" is a button and
// "Không có quyền" a state, and a screen that has everything must not be drawn for them. "không có …" counts when the cell says where was searched.
const NOWHERE = /^[\s`*]*(?:chưa có(?!\s+(?:dữ liệu|kết quả))|chưa thấy|không tìm thấy|not found|nowhere|none(?=\s*(?:[:;,.(–—-]|$))|không (?:có|thấy)(?=.*(?:đã tìm|searched)))(?!\p{L})\s*:?\s*/iu;
const NAMES_A_PLACE = /\.\w{1,8}:\d+|https?:\/\/|[\w)\]-]\/[^\s|]*\.\w{1,8}\b|\b(?:UX|D)-\d+|[\w-]+\.(?:png|jpe?g|webp|md)\b/i;

/**
 * What req.md says; what is wrong with it is for the caller to say. A screen is built from what exists (`existing`) when the table
 * "Đã có sẵn ở đâu" names a place in the product for all five parts and nobody asked to see it drawn; every other screen is drawn.
 * @param {string} text
 */
export function parseReq(text) {
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').split('\n');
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

  // States table.
  const st = table(/^## +(Trạng thái|States)/i), states = {};
  for (const { c } of st.rows) st.head.forEach((h, i) => {
    const s = i && STATES.find(([, re]) => re.test(h)), v = c[i] || '';
    if (s && v && !/^(n\/?a\b|[-–—]+$|none\b|không áp dụng)/i.test(v) && !/no-proto:/.test(v)) (states[idOf(c[0])] ||= {})[s[0]] = v;
  });

  // Where each part of a screen exists already, and the screens somebody wants to see drawn all the same.
  const HEAD = /^## +(?:\d+[.)]? +)?(Đã có sẵn ở đâu|What exists already)/i, at = lines.findIndex((l) => HEAD.test(l)), parts = [], asked = new Map(), strange = [];
  for (const { n, c } of table(HEAD).rows) {
    const said = idOf(c[0]), id = (places.has(said) ? said : places.has(said.replace(/^P-/, '')) ? said.replace(/^P-/, '') : said) || parts.at(-1)?.place;
    if (!id || id.startsWith('<')) continue;
    const from = c[2] || '', shown = from.match(SHOWN_ON)?.[1] ?? '', none = NOWHERE.test(from) || (!shown && !NAMES_A_PLACE.test(from)), part = (c[1] || '').replace(/[`*]/g, '').trim();
    const keys = /^(tất cả|all\b)/i.test(part) ? PARTS.map(([k]) => k) : PARTS.filter(([, re]) => re.test(part)).map(([k]) => k);
    if (!places.has(id)) strange.push({ n, place: id });
    else parts.push({ n, place: id, keys, from: none ? from.replace(NOWHERE, '') : from, none, shownOn: none ? '' : shown, differs: c[3] || '' });
  }
  for (let i = at + 1; at >= 0 && i < lines.length && !/^## /.test(lines[i]); i++) {
    const m = lines[i].match(/^\s*[-*]\s*\**(?:Vẽ|Draw)\**\s*:\s*\**`?(?:P-)?([a-z0-9][a-z0-9-]*)`?\s*(?:[—–:·-]+\s*(.*))?$/i);
    if (m && places.has(m[1])) asked.set(m[1], (m[2] || '').trim());
    else if (m) strange.push({ n: i + 1, place: m[1] });
  }
  for (const p of places.values()) {
    p.parts = parts.filter((x) => x.place === p.id);
    p.open = PARTS.filter(([k]) => !p.parts.some((x) => x.keys.includes(k))).map(([, , name]) => name);
    p.drawn = asked.has(p.id) ? asked.get(p.id) || 'asked for' : p.parts.filter((x) => x.none).map((x) => `${namesOf(x.keys)}: ${x.from}`).join(' · ');
    p.existing = at >= 0 && !p.drawn && !p.open.length;
  }
  const title = (lines.find((l) => /^# /.test(l)) || '# Prototype').replace(/^# +[^:]*:\s*/, '').replace(/^# /, '').trim();
  return { lines, places, states, title, looked: at >= 0, strange };
}

/** Rules that stand only on screens built from what exists: no drawing shows them. */
export function rulesNotDrawn(text) {
  const all = [...parseReq(text).places.values()], drawn = new Set(all.filter((p) => !p.existing).flatMap((p) => [...p.rules]));
  return new Set(all.filter((p) => p.existing).flatMap((p) => [...p.rules]).filter((r) => !drawn.has(r)));
}

/** For the scripts that draw: only the screens to draw, the links between them and the way through them. */
export function readReq(file) {
  const { lines, places: all, states, title } = parseReq(read(file));
  if (!all.size) { console.error('req.md: the Breadboard has no place rows'); process.exit(1); }
  const bad = [...all.keys()].filter((id) => !/^[a-z0-9][a-z0-9-]*$/.test(id));
  if (bad.length) { console.error(`req.md: place ids are lowercase letters, digits, dashes: ${bad.join(', ')}`); process.exit(1); }
  const places = new Map([...all].filter(([, p]) => !p.existing));
  if (!places.size) { console.error('req.md: every screen is built from what the product has already ("Đã có sẵn ở đâu"): nothing to draw (from-existing.md)'); process.exit(1); }
  // Place ids named in a `Dẫn tới` cell, in the order they are written there.
  const named = (cell, among) => [...among.keys()].map((x) => [cell.search(new RegExp(`(?<![\\w-])${x}(?![\\w-])`)), x]).filter(([i]) => i >= 0).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  const cited = (cell) => named(cell, places), citedAll = (cell) => named(cell, all); // all: also the screens nobody draws
  // Happy path: from the entry, the first unvisited target of each place, in the order req.md lists them.
  const order = [...places.keys()];
  const targets = (id) => places.get(id).rows.flatMap((r) => cited(r.to));
  const main = [order[0]];
  for (let next; (next = targets(main[main.length - 1]).find((x) => !main.includes(x)));) main.push(next);
  return { lines, places, states, cited, citedAll, main, order, title };
}
