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
//   "pack": "~/.claude/packs/<product>" | "default",     // pack root or its ui/ folder; optional. "default": the built-in control
//                                                        // set (default-ui/), for a project with no controls of its own
//   "theme": { "accent": "#0b6e4f", "radius": "6px" },   // with "default": the project's own values (names: tokens.css without --ui-)
//   "css": ["fonts.css", "tokens.css", "components.css", {"file": "ava.css", "scope": ".mcw-host"}],
//                                                        // pack ui files in include order; default: those that exist.
//                                                        // scope wraps a widget's CSS in @scope (…) so it cannot leak
//                                                        // into the page (shadow-root CSS hosted in light DOM, packs.md)
//   "kit": "~/.claude/packs/<product>/ui/kit",           // the product's own components (proto-kit.mjs); default: <pack ui>/kit when it
//                                                        // exists. Places then draw controls with <fw-kit c="Button" props='{…}'>
//   "assets": "copy",                                    // copy (default): referenced pack files → <out dir>/assets/ | inline: data: URIs
//   "protoCss": "…" | "@file.css",                       // layout glue the pack lacks (counted as approximation)
//   "init": "k=v;k2=v2",                                  // starting state
//   "logic": "function fwCompute(s) { … }" | "@logic.js", // optional: computes state keys from state before every render,
//                                                        // for rules with a formula or a `vd: input → output` example.
//                                                        // State only: no DOM, network, storage, time or randomness.
//   "frames": { "app": "…{{content}}…" | "@frame.html" }, // shared chrome, e.g. top bar + side nav around the content
//   "entry": { "candidate": "C-1", "place": "start" },   // the attach candidate intent.md chose; must be the first place
//   "design": {…},                                      // written by proto-canvas.mjs: the canvas the places were read from
//   "main": ["start", "upload", "result"],                // happy path; starts at the entry; printed for proto-check --main
//   "places": [
//     { "id": "start", "title": "Điểm vào", "rules": ["R-1"], "enter": "k=", "frame": "app",
//       "source": "ref/start.png, discovery.md:12, src/pages/Start.tsx:40",   // where this place comes from (phase-a lint concept)
//       "note": "breaks ux: UX-35 because …",        // optional, shown with the reviewer's rule notes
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
import { expandDefault } from './default-ui.mjs';
import { rulesNotDrawn } from './req-read.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SHELL = resolve(HERE, '../templates/prototype-shell.html');
const RUNTIME = resolve(HERE, '../templates/kit-runtime.js');
const DEFAULT_UI = resolve(HERE, '../default-ui');
const TOP = new Set(['title', 'pack', 'theme', 'kit', 'css', 'assets', 'protoCss', 'init', 'logic', 'frames', 'entry', 'main', 'places', 'design']);
const PLACE = new Set(['id', 'title', 'rules', 'enter', 'frame', 'html', 'source', 'note']);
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
const plain = story.pack === 'default';
if (plain) ui = DEFAULT_UI;
else if (story.pack) {
  const root = resolve(storyDir, expandHome(story.pack));
  ui = existsSync(join(root, 'ui')) ? join(root, 'ui') : root;
  if (!existsSync(ui)) fail(`pack: folder not found ${story.pack}`);
}
// A product pack may build on the default set: ui/theme.css sets the product's values and restyles only what differs, components.md adds
// or replaces patterns. The controls, their lists, dialogs and checks are then those of the default set (packs.md, "On the default set").
const onDefault = !plain && ui && existsSync(join(ui, 'theme.css'));
const cssFiles = story.css ?? (ui ? (onDefault ? ['fonts.css', 'theme.css'] : ['fonts.css', 'tokens.css', 'components.css']).filter((f) => existsSync(join(ui, f))) : []);
if (cssFiles.length && !ui) fail('css: needs "pack"');
const snippets = new Map();
for (const dir of [onDefault && DEFAULT_UI, ui]) if (dir && existsSync(join(dir, 'components.md'))) {
  // "### Name (`.x`) — origin" followed by the first ```html block before the next heading.
  const md = read(join(dir, 'components.md')).replace(/\r\n/g, '\n');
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
const expand = (html, what) => { const out = snip(html, what); return plain || onDefault ? expandDefault(out, what, fail) : out; };
const snip = (html, what, depth = 0) => html.replace(/\{\{snippet:([^}]+)\}\}/g, (_, n) => {
  const s = snippets.get(n.trim().toLowerCase());
  if (s === undefined) { fail(`${what}: unknown snippet "${n.trim()}" (known: ${[...snippets.keys()].join(' | ') || 'none'})`); return ''; }
  if (depth > 3) { fail(`${what}: snippet "${n.trim()}" contains itself`); return ''; }
  return snip(s, what, depth + 1); // a pattern may hold another one
});

// Kit: the product's own components, built by proto-kit.mjs. With a kit, a control drawn by hand is an error, not a style choice.
let kit = null;
const kitDir = story.kit ? resolve(storyDir, expandHome(story.kit)) : ui && existsSync(join(ui, 'kit', 'kit.json')) ? join(ui, 'kit') : null;
if (kitDir) {
  if (['kit.json', 'kit.js', 'kit.css'].some((f) => !existsSync(join(kitDir, f)))) fail(`kit: ${story.kit || kitDir} has no built kit; run proto-kit.mjs`);
  else {
    kit = JSON.parse(read(join(kitDir, 'kit.json')));
    const old = Object.entries(kit.files).filter(([f, h]) => { const p = join(kit.repo, f); return existsSync(kit.repo) && (!existsSync(p) || createHash('sha256').update(readFileSync(p)).digest('hex').slice(0, 12) !== h); }).map(([f]) => f);
    if (old.length) console.warn(`~ the kit is older than the code (${old.length} file(s): ${old.slice(0, 4).join(', ')}): build it again with proto-kit.mjs --config ${join(kitDir, 'kit.config.json')}`);
  }
}
// Default control set: only its classes, and every button or field carries one. A typo or a home-made control fails here.
const uiClasses = plain || onDefault ? new Set([...(read(join(DEFAULT_UI, 'components.css')) + (onDefault ? read(join(ui, 'theme.css')) : '')).matchAll(/\.(ui-[\w-]+)/g)].map((m) => m[1])) : null;
const checkPlain = (html, at) => {
  if (!plain && !onDefault) return;
  for (const [m] of html.matchAll(/\bclass=(?:"[^"]*"|'[^']*')/g)) for (const x of m.slice(7, -1).split(/\s+/)) if (/^ui-/.test(x) && !uiClasses.has(x)) fail(`${at}: the default set has no class "${x}" (default-ui/components.md)`);
  for (const [tag, n] of html.matchAll(/<(button|input|select|textarea)\b[^>]*>/g)) if (!/\b(ui-[\w-]+|fw-(approx|sim))\b/.test(tag)) fail(`${at}: <${n}> without a class of the default set (default-ui/components.md), or mark it fw-approx`);
  if (/<select\b/.test(html)) fail(`${at}: <select> opens the browser's own list; write {{select …}} (default-ui/components.md)`);
};
let theme = '';
if (story.theme !== undefined) {
  const names = new Set([...read(join(DEFAULT_UI, 'tokens.css')).split('/* standard:')[0].matchAll(/--ui-([\w-]+)\s*:/g)].map((m) => m[1]));
  if (!plain) fail('theme: only with "pack": "default"; a product pack brings its own tokens');
  for (const [k, v] of Object.entries(story.theme ?? {})) if (!names.has(k) || typeof v !== 'string' || /[;{}<]/.test(v)) fail(`theme.${k}: names are ${[...names].join(' ')}, each with one CSS value`);
  const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const [a, b] = [story.theme?.accent, story.theme?.['accent-ink'] ?? '#ffffff'], hex = /^#[0-9a-f]{6}$/i;
  if (hex.test(a) && hex.test(b)) { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p), r = (x + 0.05) / (y + 0.05); if (r < 4.5) fail(`theme: text ${b} on accent ${a} has contrast ${r.toFixed(1)}, under 4.5; set "accent-ink" to a dark colour`); }
  theme = `\n/* theme from the storyboard */\n:root{${Object.entries(story.theme ?? {}).map(([k, v]) => `--ui-${k}:${v}`).join(';')}}`;
}
const used_kit = new Set();
const checkKit = (html, at) => {
  const tags = [...html.matchAll(/<fw-kit\b((?:[^>"']|"[^"]*"|'[^']*')*)>/g)];
  if (tags.length && !kit) { fail(`${at}: <fw-kit> needs a kit (storyboard "kit", built by proto-kit.mjs)`); return; }
  if (!kit) return;
  for (const [, a] of tags) {
    const get = (n) => { const m = a.match(new RegExp(`(?:^|\\s)${n}=(?:"([^"]*)"|'([^']*)')`)); return m ? (m[1] ?? m[2]).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&') : null; };
    const name = (get('c') || '').split('.')[0];
    if (!kit.components[name]) fail(`${at}: the kit has no "${name}". Add its module to kit.config.json, or report the control as missing; known: ${Object.keys(kit.components).join(' ')}`);
    else used_kit.add(name);
    for (const n of ['props', 'on']) if (get(n)) try { JSON.parse(get(n)); } catch (e) { fail(`${at}: <fw-kit c="${name}"> ${n} is not JSON: ${e.message}`); }
  }
  for (const [tag, n] of html.matchAll(/<(button|input|select|textarea)\b[^>]*>/g)) if (!/\bfw-(approx|sim)\b/.test(tag)) fail(`${at}: hand-drawn <${n}>: use the kit's component, or mark it fw-approx and list it as missing`);
};

// Frames and places.
const frames = {};
for (const [name, v] of Object.entries(story.frames ?? {})) {
  const html = expand(ref(v, `frames.${name}`), `frames.${name}`);
  if ((html.match(/\{\{content\}\}/g) || []).length !== 1) fail(`frames.${name}: needs exactly one {{content}}`);
  frames[name] = html;
}
const ids = new Set();
const cited = new Set();
const sections = [], drafts = [];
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
  if (/class="[^"]*\bfw-sim\b/.test(body) && !/^<div class="fw-sims">/.test(body)) console.warn(`~ ${at}: a simulated step sits inside the product screen; put it in <div class="fw-sims"> at the top of the place`);
  if (/<section[^>]*class="[^"]*\bplace\b/.test(body)) fail(`${at}: a place cannot contain another place`);
  if (p.frame !== undefined) {
    if (!frames[p.frame]) fail(`${at}: unknown frame "${p.frame}"`);
    else {
      const sims = body.match(/^<div class="fw-sims">[\s\S]*?<\/div>/)?.[0] ?? '', rest = body.slice(sims.length); // simulated steps stay outside the product frame
      body = sims + frames[p.frame].replace('{{content}}', () => rest);
    }
  }
  checkKit(body, at);
  checkPlain(body, at);
  if (/<!-- fw-draft\b/.test(body)) drafts.push(p.id);
  const attr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const enter = p.enter ? ` data-enter="${attr(p.enter)}"` : '';
  const note = rules.length || p.note ? `<div class="fw-note">${rules.length ? `Rules: ${rules.join(', ')}` : ''}${p.note ? ` · ${attr(p.note)}` : ''}</div>\n` : '';
  sections.push(`<section class="place" data-place="${p.id}" data-title="${attr(p.title)}"${enter}>\n${note}${body}\n</section>`);
}
const all = sections.join('\n');
for (const m of all.matchAll(/data-go="([^"]*)"/g)) if (!ids.has(m[1])) fail(`data-go="${m[1]}": no place with that id`);
for (const m of all.matchAll(/\son=(?:'([^']*)'|"([^"]*)")/g)) for (const g of (m[1] ?? m[2]).replace(/&quot;/g, '"').matchAll(/"go"\s*:\s*"([^"]*)"/g)) if (!ids.has(g[1])) fail(`on "go":"${g[1]}": no place with that id`);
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
      const row = read(resolve(args.intent)).split(/\r?\n/).find((l) => /^\|\s*(?:\d+\s*\|\s*)?(Điểm vào|Entry)\b/i.test(l)) || '';
      if (!new RegExp(`\\b${e.candidate}\\b`).test(row)) fail(`entry: intent.md's entry row does not cite ${e.candidate}`);
    }
  }
} else if (args.intent) fail('entry: required with --intent (which attach candidate and which place)');

// Rules against req.md: every rule cited exists; every rule is cited or says no-proto.
if (args.req) {
  const req = read(resolve(args.req));
  const defined = new Map(), notDrawn = rulesNotDrawn(req); // from-existing.md
  for (const line of req.split(/\r?\n/)) {
    const m = line.match(/\b(R-\d+[a-z]?)\s*·/);
    if (m && !defined.has(m[1])) defined.set(m[1], /no-proto:/.test(line));
  }
  for (const r of cited) if (!defined.has(r)) fail(`rule ${r} is cited but not defined in req.md`);
  for (const [r, exempt] of defined) if (!exempt && !cited.has(r) && !notDrawn.has(r)) fail(`rule ${r} of req.md is on no place (add it to a place or write no-proto: <reason> on its line)`);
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
const base = onDefault ? ['tokens.css', 'components.css'].map((f) => `/* default-ui/${f} */\n${read(join(DEFAULT_UI, f))}`).join('\n') + '\n' : '';
const product = base + cssFiles.map((entry) => {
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
swap(/<style id="product">[\s\S]*?<\/style>/, () => `<style id="product">\n${product}${theme}\n</style>`, 'product style');
swap(/<style id="proto">[\s\S]*?<\/style>/, () => `<style id="proto">\n${proto}\n</style>`, 'proto style');
swap(/<body data-init="[^"]*"/, () => `<body data-init="${(story.init ?? '').replace(/"/g, '&quot;')}"`, 'body data-init');
swap(/<section class="place" data-place="start"[\s\S]*?<\/section>/, () => placesHtml, 'example place');
if (kit) {  // only then: a storyboard without a kit gives the same bytes as before
  const need = Object.fromEntries([...used_kit].map((n) => [n, kit.components[n].required]).filter(([, v]) => v.length));
  swap(/<style id="proto">/, (m) => `<style id="kit">\n${read(join(kitDir, 'kit.css'))}\n</style>\n${m}`, 'proto style');
  swap(/\n<script>\n\(function \(\) \{/, (m) => `\n<script id="kit-js">\n${read(join(kitDir, 'kit.js'))}\n</script>\n<script id="kit-runtime">\nwindow.FwKitRequired = ${JSON.stringify(need)};\n${read(RUNTIME)}</script>${m}`, 'shell script');
  swap(/function apply\(\) \{\n/, (m) => `${m}    fwKit(state, holds);\n`, 'apply()');
  swap(/window\.__fw = \{\n/, (m) => `${m}    set: function (k, v) { state[k] = v; apply(); },\n`, '__fw');
}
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
console.log(`wrote ${relative(process.cwd(), outPath) || outPath} · ${ids.size} places · ${kb(Buffer.byteLength(shell))} · assets ${mode}: ${used.size} file(s)${kit ? ` · kit: ${[...used_kit].sort().join(' ') || 'no component used'}` : ''}`);
const placeArg = [...ids].join(',');
console.log(`next: node ${join(HERE, 'proto-check.mjs')} --file ${relative(process.cwd(), outPath)} --places ${placeArg}${args.req ? ` --req ${args.req}` : ''}${story.main ? ` --main "${story.main.join('>')}"` : ''} --out ${relative(process.cwd(), existsSync(join(outDir, '..', 'LAYOUT')) ? join(outDir, '..', 'evidence', 'review') : join(outDir, 'review'))}/`);
if (drafts.length) console.log(`~ still a draft from proto-draft: ${drafts.join(' ')} (lay the place out, then remove its fw-draft comment; lint concept refuses a draft)`);
