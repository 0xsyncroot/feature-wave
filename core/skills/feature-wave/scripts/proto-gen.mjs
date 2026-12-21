#!/usr/bin/env node
// Prototype generator for Phase A6. Generic: knows nothing about any product. No dependencies.
//
// node proto-gen.mjs --story <I>/storyboard.json --out <I>/prototype.html [--req <I>/req.md] [--intent <I>/intent.md]
//
// The agent writes a short storyboard (JSON); this script does the mechanical part the same way every time:
// copies the shell, pastes the pack CSS byte for byte, expands pack snippets and shared frames, writes one
// <section class="place"> per place with its fw-note, copies only the referenced pack assets, and fails early on
// anything it can check without a browser. Same storyboard + same pack → same bytes. proto-check.mjs then clicks
// through the result.
//
// Storyboard (unknown keys are errors):
// {
//   "title": "Lập bảng lương từ Excel",                 // prototype title
//   "pack": "~/.claude/packs/<product>",                 // pack root or its ui/ folder; optional
//   "css": ["fonts.css", "tokens.css", "components.css", {"file": "ava.css", "scope": ".mcw-host"}],
//                                                        // pack ui files in include order; default: those that exist.
//                                                        // scope wraps a widget's CSS in @scope (…) so it cannot leak
//                                                        // into the page (shadow-root CSS hosted in light DOM, packs.md)
//   "assets": "copy",                                    // copy (default): referenced pack files → <out dir>/assets/ | inline: data: URIs
//   "protoCss": "…" | "@file.css",                       // layout glue the pack lacks (counted as approximation)
//   "init": "k=v;k2=v2",                                  // starting state
//   "logic": "function fwCompute(s) { … }" | "@logic.js", // optional: computes state keys from state before every render,
//                                                        // for rules with a formula or a `vd: input → output` example.
//                                                        // State only: no DOM, network, storage, time or randomness.
//   "frames": { "app": "…{{content}}…" | "@frame.html" }, // shared chrome, e.g. top bar + side nav around the content
//   "entry": { "candidate": "C-1", "place": "start" },   // the attach candidate intent.md chose; must be the first place
//   "main": ["start", "upload", "result"],                // happy path; starts at the entry; printed for proto-check --main
//   "places": [
//     { "id": "start", "title": "Điểm vào", "rules": ["R-1"], "enter": "k=", "frame": "app",
//       "source": "ref/start.png, discovery.md:12, src/pages/Start.tsx:40",   // where this place comes from (phase-a lint concept)
//       "html": "…" | "@places/start.html" }
//   ]
// }
// In html, frames and snippets: {{snippet:<heading in components.md>}} inserts that catalog markup verbatim.
// "@path" values are read relative to the storyboard file.
import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync, statSync } from 'node:fs';
import { resolve, dirname, join, extname, relative } from 'node:path';
import { homedir } from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SHELL = resolve(HERE, '../templates/prototype-shell.html');
const TOP = new Set(['title', 'pack', 'css', 'assets', 'protoCss', 'init', 'logic', 'frames', 'entry', 'main', 'places']);
const PLACE = new Set(['id', 'title', 'rules', 'enter', 'frame', 'html', 'source']);
const MIME = { '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.webp': 'image/webp' };

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]);
  return acc;
}, []));
if (!args.story || !args.out) {
  console.error('usage: proto-gen.mjs --story storyboard.json --out prototype.html [--req req.md]');
  process.exit(2);
}
const errors = [];
const fail = (m) => errors.push(m);
const read = (p) => readFileSync(p, 'utf8');
const storyPath = resolve(args.story);
const storyDir = dirname(storyPath);
const outPath = resolve(args.out);
const outDir = dirname(outPath);
const expandHome = (p) => p.replace(/^~(?=$|[\\/])/, homedir());
const ref = (v, what) => {
  if (typeof v !== 'string') { fail(`${what}: must be a string`); return ''; }
  if (!v.startsWith('@')) return v;
  const p = resolve(storyDir, v.slice(1));
  if (!existsSync(p)) { fail(`${what}: file not found ${v.slice(1)}`); return ''; }
  return read(p).replace(/\r\n/g, '\n');
};

let story;
try { story = JSON.parse(read(storyPath)); } catch (e) { console.error(`storyboard: ${e.message}`); process.exit(1); }
for (const k of Object.keys(story)) if (!TOP.has(k)) fail(`unknown key "${k}" (allowed: ${[...TOP].join(', ')})`);
if (!story.title) fail('title is required');
if (!Array.isArray(story.places) || !story.places.length) fail('places: at least one place is required');

// Pack: ui folder, CSS in include order, snippet catalog.
let ui = null;
if (story.pack) {
  const root = resolve(storyDir, expandHome(story.pack));
  ui = existsSync(join(root, 'ui')) ? join(root, 'ui') : root;
  if (!existsSync(ui)) fail(`pack: folder not found ${story.pack}`);
}
const cssFiles = story.css ?? (ui ? ['fonts.css', 'tokens.css', 'components.css'].filter((f) => existsSync(join(ui, f))) : []);
if (cssFiles.length && !ui) fail('css: needs "pack"');
const snippets = new Map();
if (ui && existsSync(join(ui, 'components.md'))) {
  // "### Name (`.x`) — origin" followed by the first ```html block before the next heading.
  const md = read(join(ui, 'components.md')).replace(/\r\n/g, '\n');
  const re = /^#{2,4} +(.+)$/gm;
  const heads = [...md.matchAll(re)];
  heads.forEach((h, i) => {
    const body = md.slice(h.index + h[0].length, i + 1 < heads.length ? heads[i + 1].index : md.length);
    const code = body.match(/```html\n([\s\S]*?)```/);
    if (!code) return;
    const name = h[1].replace(/\s+[—–-]\s+[^—–-]*$/, '').replace(/\s*\(.*?\)\s*/g, ' ').trim();
    snippets.set(name.toLowerCase(), code[1].replace(/\n$/, ''));
  });
}
const expand = (html, what) => html.replace(/\{\{snippet:([^}]+)\}\}/g, (_, n) => {
  const s = snippets.get(n.trim().toLowerCase());
  if (s === undefined) { fail(`${what}: unknown snippet "${n.trim()}" (known: ${[...snippets.keys()].join(' | ') || 'none'})`); return ''; }
  return s;
});

// Frames and places.
const frames = {};
for (const [name, v] of Object.entries(story.frames ?? {})) {
  const html = expand(ref(v, `frames.${name}`), `frames.${name}`);
  if ((html.match(/\{\{content\}\}/g) || []).length !== 1) fail(`frames.${name}: needs exactly one {{content}}`);
  frames[name] = html;
}
const ids = new Set();
const cited = new Set();
const sections = [];
for (const [i, p] of (story.places ?? []).entries()) {
  const at = `places[${i}]${p && p.id ? ` (${p.id})` : ''}`;
  for (const k of Object.keys(p ?? {})) if (!PLACE.has(k)) fail(`${at}: unknown key "${k}" (allowed: ${[...PLACE].join(', ')})`);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(p.id || '')) fail(`${at}: id must be lowercase letters, digits, dashes`);
  if (ids.has(p.id)) fail(`${at}: duplicate id`);
  ids.add(p.id);
  if (!p.title) fail(`${at}: title is required`);
  const rules = p.rules ?? [];
  if (!Array.isArray(rules) || rules.some((r) => !/^R-\d+[a-z]?$/.test(r))) fail(`${at}: rules must be a list like ["R-1", "R-2"]`);
  rules.forEach((r) => cited.add(r));
  let body = expand(ref(p.html ?? '', `${at}.html`), `${at}.html`).trim();
  if (/<script\b/i.test(body)) fail(`${at}: no <script> in a place; behavior comes only from the data-* contract`);
  if (/<section[^>]*class="[^"]*\bplace\b/.test(body)) fail(`${at}: a place cannot contain another place`);
  if (p.frame !== undefined) {
    if (!frames[p.frame]) fail(`${at}: unknown frame "${p.frame}"`);
    else body = frames[p.frame].replace('{{content}}', () => body);
  }
  const attr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const enter = p.enter ? ` data-enter="${attr(p.enter)}"` : '';
  const note = rules.length ? `<div class="fw-note">Rules: ${rules.join(', ')}</div>\n` : '';
  sections.push(`<section class="place" data-place="${p.id}" data-title="${attr(p.title)}"${enter}>\n${note}${body}\n</section>`);
}
const all = sections.join('\n');
for (const m of all.matchAll(/data-go="([^"]*)"/g)) if (!ids.has(m[1])) fail(`data-go="${m[1]}": no place with that id`);
if (story.main !== undefined) {
  if (!Array.isArray(story.main) || !story.main.length) fail('main: a list of place ids');
  else story.main.forEach((id) => { if (!ids.has(id)) fail(`main: unknown place "${id}"`); });
}

// Entry point: the prototype opens where intent.md says the journey starts.
if (story.entry !== undefined) {
  const e = story.entry ?? {};
  if (!/^C-\d+$/.test(e.candidate || '') || !e.place) fail('entry: {"candidate": "C-n", "place": "<place id>"}');
  else {
    if ((story.places ?? [])[0]?.id !== e.place) fail(`entry: place "${e.place}" must be the first place`);
    if (Array.isArray(story.main) && story.main[0] !== e.place) fail(`entry: main must start at "${e.place}"`);
    if (args.intent) {
      const row = read(resolve(args.intent)).split(/\r?\n/).find((l) => /^\|\s*(Điểm vào|Entry)\b/i.test(l)) || '';
      if (!new RegExp(`\\b${e.candidate}\\b`).test(row)) fail(`entry: intent.md's entry row does not cite ${e.candidate}`);
    }
  }
} else if (args.intent) fail('entry: required with --intent (which attach candidate and which place)');

// Rules against req.md: every rule cited exists; every rule is cited or says no-proto.
if (args.req) {
  const req = read(resolve(args.req));
  const defined = new Map();
  for (const line of req.split(/\r?\n/)) {
    const m = line.match(/\b(R-\d+[a-z]?)\s*·/);
    if (m && !defined.has(m[1])) defined.set(m[1], /no-proto:/.test(line));
  }
  for (const r of cited) if (!defined.has(r)) fail(`rule ${r} is cited but not defined in req.md`);
  for (const [r, exempt] of defined) if (!exempt && !cited.has(r)) fail(`rule ${r} of req.md is on no place (add it to a place or write no-proto: <reason> on its line)`);
}

// CSS and assets. CSS is pasted byte for byte; only url(...) targets are rewritten when inlined.
const mode = story.assets ?? 'copy';
if (!['copy', 'inline'].includes(mode)) fail('assets: "copy" or "inline"');
const used = new Set();
const assetRef = (target, baseDir, what) => {
  if (/^(data:|https?:|#|\/)/.test(target)) return null;
  const file = resolve(baseDir, target.split(/[?#]/)[0]);
  if (!ui || !file.startsWith(ui)) return null;
  if (!existsSync(file) || !statSync(file).isFile()) { fail(`${what}: asset not found ${target}`); return null; }
  used.add(file);
  if (mode === 'inline') return `data:${MIME[extname(file).toLowerCase()] || 'application/octet-stream'};base64,${readFileSync(file).toString('base64')}`;
  return relative(ui, file).split('\\').join('/'); // the out dir mirrors the pack ui layout
};
const product = cssFiles.map((entry) => {
  const { file: f, scope } = typeof entry === 'string' ? { file: entry } : (entry ?? {});
  if (typeof f !== 'string' || (scope !== undefined && typeof scope !== 'string')) { fail('css: each entry is "file.css" or {"file": "…", "scope": ".selector"}'); return ''; }
  if (entry && typeof entry === 'object') for (const k of Object.keys(entry)) if (!['file', 'scope'].includes(k)) fail(`css ${f}: unknown key "${k}"`);
  const p = join(ui ?? '', f);
  if (!existsSync(p)) { fail(`css: file not found ${f}`); return ''; }
  let css = read(p);
  css = css.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, (m, q, t) => {
    const r = assetRef(t, dirname(p), `css ${f}`);
    return r === null ? m : `url(${q}${r}${q})`;
  });
  if (scope) return `/* ${f} (pack ui, unedited), scoped to ${scope} */\n@scope (${scope}) {\n${css}\n}`;
  return `/* ${f} (pack ui, unedited) */\n${css}`;
}).join('\n');
const fixSrc = (html) => html.replace(/(\b(?:src|href)=")([^"]+)"/g, (m, a, t) => {
  const r = ui ? assetRef(t, ui, 'markup') : null;
  return r === null ? m : `${a}${r}"`;
});
const placesHtml = fixSrc(all);

if (errors.length) {
  console.error(`proto-gen: ${errors.length} error(s)`);
  errors.forEach((e) => console.error(`- ${e}`));
  process.exit(1);
}

// Assemble from the shell: title, CSS, init, places. Everything else in the shell stays as is.
let shell = read(SHELL).replace(/\r\n/g, '\n');
const swap = (re, fn, what) => {
  if (!re.test(shell)) { console.error(`proto-gen: shell has no ${what}; templates/prototype-shell.html changed?`); process.exit(1); }
  shell = shell.replace(re, fn);
};
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const proto = story.protoCss ? ref(story.protoCss, 'protoCss') : '';
const logic = story.logic ? ref(story.logic, 'logic').trim() : '';
if (logic) {
  // Logic computes state from state; the data-* contract still draws it. Same state in, same state out.
  if (!/function\s+fwCompute\s*\(/.test(logic)) fail('logic: must define function fwCompute(s), which sets state keys on s');
  // A lint for repeatable prototypes, not a sandbox: the prototype runs mock data on the reviewer's own machine.
  const code = logic;
  const banned = [/<\/script/i, /(?<![\w$.])(?:document|window|globalThis|self|top|parent|location|navigator)\s*[.[]/, /innerHTML|outerHTML/, /\bfetch\s*\(/,
    /\bFunction\s*\(/, /\bconstructor\b/, /(?<![\w$.])Date\s*\(/, /(?<![\w$.])open\s*\(/, /(?<![\w$.])this\b/,
    /XMLHttpRequest/, /WebSocket/, /EventSource/, /sendBeacon/, /\bimport\s*\(/, /localStorage|sessionStorage|indexedDB|\.cookie\b/,
    /Math\.random/, /crypto\s*\./, /performance\s*\./, /Date\.now/, /\bnew\s+Date\b/, /\bset(?:Timeout|Interval)\s*\(/,
    /requestAnimationFrame/, /\beval\s*\(/, /new\s+Function/];
  for (const b of banned) if (b.test(code)) fail(`logic: ${b.source.replace(/\\[bs]|\\/g, '')} is not allowed: logic reads and sets state only`);
}
if (errors.length) {
  console.error(`proto-gen: ${errors.length} error(s)`);
  errors.forEach((e) => console.error(`- ${e}`));
  process.exit(1);
}
const digest = createHash('sha256').update(read(storyPath)).digest('hex').slice(0, 12);
swap(/WAVE_TITLE/, () => esc(story.title), 'WAVE_TITLE');
swap(/<style id="product">[\s\S]*?<\/style>/, () => `<style id="product">\n${product}\n</style>`, 'product style');
swap(/<style id="proto">[\s\S]*?<\/style>/, () => `<style id="proto">\n${proto}\n</style>`, 'proto style');
swap(/<body data-init="[^"]*">/, () => `<body data-init="${(story.init ?? '').replace(/"/g, '&quot;')}">`, 'body data-init');
swap(/<section class="place" data-place="start"[\s\S]*?<\/section>/, () => placesHtml, 'example place');
if (logic) {  // only then: a storyboard without logic gives the same bytes as before
  swap(/\n<script>\n\(function \(\) \{/, (m) => `\n<script id="proto-logic">\n${logic}\n</script>${m}`, 'shell script');
  swap(/function apply\(\) \{\n/, (m) => `${m}    fwCompute(state);\n`, 'apply()');
}
shell = shell.replace('<!DOCTYPE html>', `<!DOCTYPE html>\n<!-- Generated by proto-gen.mjs from ${relative(outDir, storyPath).split('\\').join('/')} (sha256 ${digest}). Edit the storyboard, not this file. -->`);

mkdirSync(outDir, { recursive: true });
writeFileSync(outPath, shell);
if (mode === 'copy') for (const f of [...used].sort()) {
  const to = join(outDir, relative(ui, f));
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(f, to);
}
const kb = (n) => `${Math.round(n / 1024)} KB`;
console.log(`wrote ${relative(process.cwd(), outPath) || outPath} · ${ids.size} places · ${kb(Buffer.byteLength(shell))} · assets ${mode}: ${used.size} file(s)`);
const placeArg = [...ids].join(',');
console.log(`next: node ${join(HERE, 'proto-check.mjs')} --file ${relative(process.cwd(), outPath)} --places ${placeArg}${args.req ? ` --req ${args.req}` : ''}${story.main ? ` --main "${story.main.join('>')}"` : ''} --out ${relative(process.cwd(), existsSync(join(outDir, '..', 'LAYOUT')) ? join(outDir, '..', 'evidence', 'review') : join(outDir, 'review'))}/`);
