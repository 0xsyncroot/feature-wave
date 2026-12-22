// Reads req.md for proto-draft.mjs and proto-canvas.mjs, so that both see the same screens, links, rules and states.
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

export function readReq(file) {
  const lines = read(file).split('\n');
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

  // States table.
  const st = table(/^## +(Trạng thái|States)/i), states = {};
  for (const { c } of st.rows) st.head.forEach((h, i) => {
    const s = i && STATES.find(([, re]) => re.test(h)), v = c[i] || '';
    if (s && v && !/^(n\/?a\b|[-–—]+$|none\b|không áp dụng)/i.test(v) && !/no-proto:/.test(v)) (states[idOf(c[0])] ||= {})[s[0]] = v;
  });
  // Place ids named in a `Dẫn tới` cell, in the order they are written there.
  const cited = (cell) => [...places.keys()].map((x) => [cell.search(new RegExp(`(?<![\\w-])${x}(?![\\w-])`)), x]).filter(([i]) => i >= 0).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  // Happy path: from the entry, the first unvisited target of each place, in the order req.md lists them.
  const order = [...places.keys()];
  const targets = (id) => places.get(id).rows.flatMap((r) => cited(r.to));
  const main = [order[0]];
  for (let next; (next = targets(main[main.length - 1]).find((x) => !main.includes(x)));) main.push(next);
  const title = (lines.find((l) => /^# /.test(l)) || '# Prototype').replace(/^# +[^:]*:\s*/, '').replace(/^# /, '').trim();
  return { lines, places, states, cited, main, order, title };
}
