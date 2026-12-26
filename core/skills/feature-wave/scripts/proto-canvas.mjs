#!/usr/bin/env node
// The prototype drawn on a Claude Design canvas. Generic: knows nothing about any product. No dependencies, no network.
//
// node proto-canvas.mjs brief  --req <I>/req.md [--intent <I>/intent.md] --out <I>/canvas [--frame web|phone|page] [--system <design system link>] [--look <file.md>]
// node proto-canvas.mjs import --req <I>/req.md --canvas <I>/canvas --out <I>/storyboard.json [--url <canvas link>] [--version <id>] [--check]
//
// brief   writes what to draw and an empty canvas for it: brief.md (the whole prompt) and project/ (canvas.json and one artboard per screen
//         and per state of req.md, each with its links). Run again after req.md changed: it adds artboards and never touches one that exists.
// import  turns the artboards, as read back from the canvas, into places/ and storyboard.json. proto-gen.mjs then makes prototype.html, so
//         every later step (proto-check, reviews, spec, plan, tests) works as with any other prototype. It refuses an artboard that is
//         missing, still empty, or that says other words than req.md: a change made by hand on the canvas goes to req.md first.
// --check writes nothing and fails when places/ is not what the canvas copy gives (phase-a.mjs lint concept runs it).
//
// Files:  Main.dc.html = the first screen · <place>.dc.html · <place>.<state>.dc.html, a state of req.md or one more named by the artist (info.phone-wrong) · assets/<id>.<ext> = an upload the canvas shows as /_blob/<id>
// In an artboard:  <a href="done.dc.html"> goes to a screen and becomes a button; data-as="link" keeps it a link ·
//                  data-state="error" marks the part that says the state · data-set, data-show-if, data-bind … work in the prototype
import { writeFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { resolve, dirname, join, extname, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { read, readReq, rulesNotDrawn, STATES, split, label, kindOf } from './req-read.mjs';

const [cmd, ...rest] = process.argv.slice(2);
const args = Object.fromEntries(rest.reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]] : acc), []));
const usage = () => { console.error('usage: proto-canvas.mjs brief --req req.md [--intent intent.md] --out canvas/ [--frame web|phone|page] [--system link] [--look file.md]\n       proto-canvas.mjs import --req req.md --canvas canvas/ --out storyboard.json [--url link] [--version id] [--check]'); process.exit(2); };
if (!['brief', 'import'].includes(cmd) || typeof args.req !== 'string' || typeof args.out !== 'string' || (cmd === 'import' && typeof args.canvas !== 'string')) usage();
if (typeof args.intent === 'string' && !existsSync(resolve(args.intent))) { console.error(`--intent: file not found ${args.intent}`); process.exit(1); }
const { lines, places, states, cited, main, order, title } = readReq(args.req);
const nameOf = (k) => STATES.find((x) => x[0] === k)?.[2] || k;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const fileOf = (id, state) => `${id === order[0] && !state ? 'Main' : id}${state ? `.${state}` : ''}.dc.html`;
const pid = (id, state) => `P-${id}${state ? `/${state}` : ''}`;
const quotes = (s) => [...String(s).matchAll(/["“]([^"”]+)["”]/g)].map((m) => m[1].trim());
const norm = (s) => s.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
const screens = order.flatMap((id) => ['', ...Object.keys(states[id] || {})].map((state) => ({ id, state, file: fileOf(id, state) })));

if (cmd === 'brief') brief(); else importCanvas();

function brief() {
  const frame = args.frame || 'web';
  if (!['web', 'phone', 'page'].includes(frame)) { console.error('--frame: web, phone or page'); process.exit(2); }
  const [w, h] = frame === 'phone' ? [390, 844] : [1280, 860], out = resolve(args.out), dir = join(out, 'project');
  mkdirSync(dir, { recursive: true });
  const intent = typeof args.intent === 'string' ? read(args.intent) : '';
  const part = (re) => (intent.split(/^(?=## )/m).find((s) => re.test(s)) || '').split('\n').slice(1).join('\n').trim();
  const notDrawn = rulesNotDrawn(lines.join('\n')); // from-existing.md
  const rules = lines.filter((l) => /^\s*-\s*R-\d+[a-z]?\s*·/.test(l) && !/no-proto:/.test(l) && !notDrawn.has(l.match(/R-\d+[a-z]?/)[0])).map((l) => l.trim().replace(/\s*·\s*(nguồn|source):.*$/i, ''));
  const goes = (p) => [...new Set(p.rows.flatMap((r) => cited(r.to)))].filter((x) => x !== p.id);
  const one = ({ id, state, file }) => {
    const p = places.get(id);
    if (state) return `### ${file}  (${pid(id, state)})\n${fileOf(id, '')} again, in the state "${nameOf(state)}": ${states[id][state]}\nMark the part that says it with \`data-state="${state}"\`.${quotes(states[id][state]).length ? ' Use the quoted words exactly.' : ' Write its words.'}`;
    const rows = p.rows.map((r) => `- ${r.items}${cited(r.to).length ? `  → ${cited(r.to).map((x) => `\`<a href="${fileOf(x, '')}">\``).join(', ')}` : ''}`).join('\n');
    return `### ${file}  (${pid(id, '')} · ${p.title})\n${rows}\nRules: ${[...p.rules].join(', ') || 'none'}`;
  };
  const look = typeof args.look === 'string' ? read(args.look).trim() : '';
  const text = `# Draw on a Claude Design canvas: ${title}

Draw the ${screens.length} artboards below, one file each, in \`project/\`. They become the prototype that a product owner tries, a team builds and a tester compares with the build. So what is drawn is what will be approved: nothing extra, nothing missing.

## For whom and why
${[part(/^## +(Vấn đề|Problem)/i), part(/^## +(Kết quả|Outcome|Expected)/i)].filter(Boolean).join('\n\n').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, '') || 'No intent.md was given: the screens and rules below say what it is for.'}

## The look
${[typeof args.system === 'string' ? `Design system of this project: ${args.system}. Read its README and tokens first and install it as the canvas's own instructions say. Its colours, type, spacing and controls win over everything here. Draw its components as plain markup with its exact values, for a mounted component (\`x-import\`) cannot be read back.` : '', look].filter(Boolean).join('\n\n') || `No design system was given. Choose one look for this subject and keep it on every artboard. A tool people work in all day is quiet: one accent colour, for the main action and what is chosen.`}
- Frame ${w}×${h}${frame === 'phone' ? '. The root is `width: 100%; max-width: 390px; min-height: 844px; margin: 0 auto; box-sizing: border-box`' : '. The root is fluid (`expand: "fill"`): no fixed width, one column at phone width, a wide table scrolls in its own box'}. Nothing is cut or scrolls sideways at 390 px.
- Text 4.5:1 against its ground; controls at least ${frame === 'phone' ? '44' : '32'} px high${frame === 'phone' ? '' : ', 44 px at phone width'}; Vietnamese marks need a line height of 1.4 or more.
- One main action per artboard, in the same place on each. An error sits next to what caused it, says how to fix it, and keeps what was typed.
- The same screen looks the same on every artboard: copy the markup of the screen, then change only what its state changes.

## The artboards
${screens.map(one).join('\n\n')}

## Rules to show
${rules.join('\n') || '- none'}
Show each with data from its \`vd:\` example. All data is invented: no real person, customer or figure. Include one long name and one long list.

## So that the canvas can be read back
1. Static markup only, a data table as a plain \`<table>\`: no \`{{holes}}\`, \`sc-if\`, \`sc-for\`, \`dc-import\`, \`x-import\` or handlers. One artboard per state does their work.
2. A control that leads to another artboard is \`<a href="<file>.dc.html">\`, styled as the button it is. Add \`data-as="link"\` when it is a link in a sentence or a menu. Every link listed above is drawn; the button that causes an error leads to that state's artboard when the wrong input is what the artboard shows.
3. Real controls elsewhere: \`<button>\`, \`<input>\` with its \`<label>\`, \`<select>\`, \`<table>\`. A dialog is drawn over the screen it opens on.
4. Words in quotes above are the product's words: use them exactly. Keep the file names. Delete an artboard's \`fw-draft\` comment when it is drawn.
5. Styles: inline, or classes and \`@media\` rules in the \`<style>\` of \`<helmet>\`, the same on every artboard.
6. A wrong input that a rule names and no artboard above shows gets one more artboard, \`<screen>.<name>.dc.html\` with its entry in canvas.json, its message marked \`data-state="<name>"\`.
7. What the prototype must remember or compute may carry its own attributes (\`data-set\`, \`data-capture\`, \`data-bind\`, \`data-show-if\`, \`data-on-if\`, \`data-pop\`, \`data-invalid-if\`, \`data-alike\`: head of templates/prototype-shell.html). The canvas ignores them, so give a part that shows only later \`style="display: none"\` as well: the import takes that off. A field opens with the value it is drawn with. A link may carry \`data-set\` too. A step only typing reaches: \`<button class="fw-sim" data-set="…">[Giả lập] …</button>\`, which moves to the strip above the screen. The class \`fw-new\` marks what this change adds to a screen that exists today, \`fw-changed\` what it alters.
`;
  const idxPath = join(dir, 'canvas.json');
  const idx = existsSync(idxPath) ? JSON.parse(read(idxPath)) : { v: 3, createdOnFiles: { v: 1, at: new Date().toISOString().replace(/\.\d+Z/, 'Z') }, title, launch: { view: 'canvas' }, pages: [], boards: {}, order: [], notes: {}, designSystems: [] };
  let bottom = Math.max(-120, ...Object.values(idx.boards).map((b) => b.y + b.h));
  const added = [];
  for (const id of order) {
    const row = screens.filter((s) => s.id === id), mine = row.map((s) => idx.boards[s.file]).filter(Boolean);
    const y = mine.length ? mine[0].y : bottom + 120;
    let x = mine.length ? Math.max(...mine.map((b) => b.x + b.w)) + 80 : 0;
    for (const s of row) {
      if (!idx.boards[s.file]) { idx.boards[s.file] = { x, y, w, h, title: `${pid(id, s.state)} · ${places.get(id).title}${s.state ? ` · ${nameOf(s.state)}` : ''}`, ...(frame === 'phone' ? {} : { expand: 'fill' }), is_interactive: true }; idx.order.push(s.file); x += w + 80; }
      bottom = Math.max(bottom, y + h);
      if (existsSync(join(dir, s.file))) continue;
      added.push(s.file);
      const links = s.state ? [] : goes(places.get(id));
      writeFileSync(join(dir, s.file), `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<title>${esc(places.get(id).title)}${s.state ? ` · ${nameOf(s.state)}` : ''}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<style>
body{margin:0}
</style>
</helmet>
<!-- fw-draft: draw ${pid(id, s.state)} as brief.md says, then delete this comment -->
<div style="box-sizing: border-box; ${frame === 'phone' ? 'width: 100%; max-width: 390px; min-height: 844px; margin: 0 auto' : 'min-height: 860px'}; padding: 24px">
<h1>${esc(places.get(id).title)}</h1>
${s.state ? `<p data-state="${s.state}">${esc(quotes(states[id][s.state])[0] || `[${states[id][s.state]}]`)}</p>` : ''}${links.map((x) => `<a href="${fileOf(x, '')}">${esc(places.get(x).title)}</a>`).join('\n')}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":${w},"height":${h}}}'>
class Component extends DCLogic {
renderVals() { return {}; }
}
</script>
</body>
</html>
`);
    }
  }
  writeFileSync(idxPath, JSON.stringify(idx, null, 1) + '\n');
  writeFileSync(join(out, 'brief.md'), text);
  console.log(`brief: ${join(out, 'brief.md')} · ${screens.length} artboard(s), ${added.length} new${added.length ? ': ' + added.join(' ') : ''}`);
}

function importCanvas() {
  const errors = [], notes = [], canvas = resolve(args.canvas), dir = join(canvas, 'project'), out = resolve(args.out), base = dirname(out);
  const fail = (m) => errors.push(m);
  if (!existsSync(join(dir, 'canvas.json'))) { console.error(`${join(dir, 'canvas.json')} not found: save the canvas's files there (list_files, read_file)`); process.exit(1); }
  const files = readdirSync(dir).filter((f) => f.endsWith('.dc.html')).sort(), byFile = new Map(screens.map((s) => [s.file, s]));
  const titles = JSON.parse(read(join(dir, 'canvas.json'))).boards || {}, called = new Map();
  for (const f of files) if (!byFile.has(f)) { // one more artboard of a screen: a message or a step the states table has no column for
    const [, id, state] = f.match(/^([a-z0-9][a-z0-9-]*)\.([a-z][a-z0-9-]*)\.dc\.html$/) || [];
    if (!places.has(id)) { notes.push(`${f} is no screen or state of req.md: left out`); continue; }
    const s = { id, state, file: f }; screens.push(s); byFile.set(f, s); called.set(f, (titles[f]?.title || state).split(' · ').pop());
  }
  const stateName = (s) => called.get(s.file) || nameOf(s.state), simulated = new Map();
  const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf' };
  const assets = existsSync(join(canvas, 'assets')) ? readdirSync(join(canvas, 'assets')) : [];
  const asset = (url, f, from = dir) => { // an upload or a file next to the artboard, as a data: address; anything else stays
    const id = url.match(/^\/_blob\/([\w-]+)/)?.[1];
    if (!id && /^(data:|https?:|#|\/|mailto:)/.test(url)) return url;
    const path = id ? assets.filter((x) => x.startsWith(`${id}.`)).map((x) => join(canvas, 'assets', x))[0] : resolve(from, url.split(/[?#]/)[0]);
    if (!path || !existsSync(path) || relative(canvas, path).startsWith('..')) { fail(`${f}: ${id ? `the upload ${url} is not in canvas/assets/: save it as ${id}.<ext> (read_asset)` : `file not found: ${url}`}`); return url; }
    return `data:${MIME[extname(path).toLowerCase()] || 'application/octet-stream'};base64,${readFileSync(path).toString('base64')}`;
  };
  const ATTR = `(?:"[^"]*"|'[^']*'|[^>"'])*`;
  const textOf = (html) => norm(html.replace(new RegExp(`<\\w[\\w-]*\\b${ATTR}>`, 'g'), (t) => ` ${[...t.matchAll(/\b(?:placeholder|aria-label|value|alt)="([^"]*)"/g)].map((m) => m[1]).join(' ')} `).replace(/<\/[^>]+>/g, ' '));
  // Same screens in the words of the reader: tags inside a word group do not split it.
  const flat = (html) => norm(html.replace(new RegExp(`</?(?:b|strong|em|i|u|span|a|mark|small|abbr)\\b${ATTR}>`, 'g'), '').replace(new RegExp(`<\\/?\\w[\\w-]*\\b${ATTR}>`, 'g'), ' '));
  const keyframes = new Set(), imports = new Set(), css = new Map();

  function sheet(text, sel, f, from) { // the artboard's own styles, kept inside it
    const hoist = (re, into) => { text = text.replace(re, (m) => { into.add(m.trim()); return ''; }); };
    text = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, (_, q, u) => `url("${asset(u, f, from)}")`);
    if (/@import/.test(text)) fail(`${f}: @import in a style: link a Google Font in <helmet>, or write the rules there`);
    if (/url\(\s*["']?(?:https?:)?\/\//.test(text)) fail(`${f}: a style loads from the web: upload the file to the canvas`);
    hoist(/@font-face\s*\{[^}]*\}/g, keyframes);
    hoist(/@keyframes\s+[\w-]+\s*\{(?:[^{}]*\{[^{}]*\})*\s*\}/g, keyframes);
    text = text.replace(/([^{};]+)\{/g, (m, head) => (/^\s*@/.test(head) ? m : `${head.replace(/(^|[\s,>+~])(?:html|body|:root)(?![\w-])/g, '$1:scope').replace(/(^|[\s,>+~])a(?![\w-])/g, '$1:where(a,[data-a])')}{`)).trim();
    if (text) css.set(text, [...(css.get(text) || []), sel]);
  }

  function board(s) {
    const f = s.file;
    if (!files.includes(f)) { fail(`${f}: missing; ${pid(s.id, s.state)} of req.md is not drawn`); return ''; }
    const src = read(join(dir, f)), dc = `${s.id}${s.state ? `.${s.state}` : ''}`;
    if (/fw-draft:/.test(src)) fail(`${f}: still the empty artboard of the brief: draw it, then delete its fw-draft comment`);
    let html = src.match(/<x-dc\b[^>]*>([\s\S]*)<\/x-dc>/)?.[1];
    if (html === undefined) { fail(`${f}: no <x-dc> part`); return ''; }
    for (const [l] of src.split('<x-dc')[0].matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)) {
      const href = l.match(/href="([^"]+)"/)?.[1] || '', p = resolve(dir, href);
      if (/^\/_blob\//.test(href) || /^https?:/.test(href) || !existsSync(p)) fail(`${f}: stylesheet ${href} is not in the canvas copy`); else sheet(read(p), `[data-dc="${dc}"]`, f, dirname(p));
    }
    html = html.replace(/<helmet\b[^>]*>([\s\S]*?)<\/helmet>/g, (_, head) => {
      for (const [, t] of head.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)) sheet(t, `[data-dc="${dc}"]`, f, dir);
      for (const [l] of head.matchAll(/<link\b[^>]*fonts\.googleapis\.com\/css2[^>]*>/g)) imports.add(`@import url("${l.match(/href="([^"]+)"/)[1].replace(/&amp;/g, '&')}");`);
      return '';
    }).replace(/<!--[\s\S]*?-->/g, '');
    let props = {};
    try { props = JSON.parse(norm0(src.match(/data-props='([^']*)'/)?.[1] || '{}')); } catch { /* reported below when a hole needs it */ }
    html = html.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => (props[k] && props[k].default !== undefined ? esc(props[k].default) : m));
    for (const [re, what] of [[/\{\{[^}]*\}\}/, 'a {{hole}}'], [/<(?:sc-for|sc-if|dc-import|x-import)\b/, 'a repeat, a condition or an imported component'], [/<(?:script|iframe|object|embed|base|meta|link|form)\b/i, 'a script, a form or an embed'],
      [/<[^>]*[\s"'/]on[a-z]+\s*=/i, 'a handler'], [/(?:href|src|action)\s*=\s*["']?\s*javascript:/i, 'a script address'], [/\s(?:src|srcset|poster)\s*=\s*["']?(?:https?:)?\/\/|url\([^)]*https?:/i, 'a picture from the web']]) {
      const hit = html.match(re); if (hit) fail(`${f}: ${what} cannot be read back (${hit[0].slice(-40).trim()}): write it as plain markup`);
    }
    if (s.state && !new RegExp(`data-state=["']${s.state}["']`).test(html)) { // put the mark back when the words say where it goes
      const words = quotes(states[s.id]?.[s.state] || '')[0];
      const at = words && html.match(new RegExp(`<\\w[\\w-]*\\b${ATTR}>(?=\\s*${words.slice(0, 24).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`));
      if (at) html = html.slice(0, at.index) + at[0].replace(/\/?>$/, ` data-state="${s.state}">`) + html.slice(at.index + at[0].length);
      else if (s.state !== 'many') fail(`${f}: mark the part that says it with data-state="${s.state}"`);
    }
    // A simulated step moves to the strip above the product screen; a part that shows later may be hidden on the canvas.
    html = html.replace(new RegExp(`<button\\b${ATTR}\\bclass="[^"]*\\bfw-sim\\b[^"]*"${ATTR}>[\\s\\S]*?</button>`, 'g'), (b) => { simulated.set(s.id, new Set([...(simulated.get(s.id) || []), b.replace(/\sstyle="[^"]*"/, '')])); return ''; })
      .replace(new RegExp(`<\\w[\\w-]*\\b${ATTR}\\bdata-(?:show-if|hide-if|pop)=${ATTR}>`, 'g'), (t) => t.replace(/(\sstyle="[^"]*?)display:\s*none;?\s*/, '$1'));
    // Links between artboards
    html = html.replace(new RegExp(`<a\\b(${ATTR})>([\\s\\S]*?)</a>`, 'g'), (m, attrs, inner) => {
      const href = attrs.match(/\shref="([^"]*)"/)?.[1] ?? '', target = href.replace(/^\.?\//, '');
      if (!/\.dc\.html(#.*)?$/.test(target)) return m;
      const to = byFile.get(target.replace(/#.*$/, ''));
      if (!to) { fail(`${f}: a link leads to ${target}, which is no screen or state of req.md`); return m; }
      const also = (attrs.match(/\sdata-set="([^"]*)"/)?.[1] || '').split(';').filter((x) => x && !/^\s*view=/.test(x));
      const kept = attrs.replace(/\s(?:href|target|rel|type|data-as|data-set|data-go)="[^"]*"/g, ''), act = `${to.id === s.id ? '' : ` data-go="${to.id}"`} data-set="${[...also, `view=${to.state}`].join(';')}"`;
      return /\sdata-as="link"/.test(attrs) ? `<a href="#"${kept}${act}>${inner}</a>` : `<button type="button" data-a${kept}${act}>${inner}</button>`;
    });
    html = html.replace(new RegExp(`<button\\b(${ATTR})>([\\s\\S]*?)</button>`, 'g'), (m, attrs, inner) => {
      if (/\s(?:data-go|data-set|data-static|disabled)\b/.test(attrs)) return m;
      const n = `${pid(s.id, '')}: "${(inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() || attrs.match(/aria-label="([^"]*)"/)?.[1] || '?').slice(0, 40)}" leads nowhere`;
      if (!notes.includes(n)) notes.push(n);
      return `<button${attrs} data-static>${inner}</button>`;
    });
    html = html.replace(/(\s(?:src|poster)=")([^"]+)"/g, (_, a, u) => `${a}${asset(u, f)}"`).replace(/url\(\s*(&quot;|')?([^"')]+?)\1\s*\)/g, (m, q, u) => (/^#/.test(u) ? m : `url('${asset(u, f)}')`));
    // Ids and what points at them stay unique when the artboards share one page.
    const mark = dc.replace(/\W/g, '-');
    html = html.replace(/(\s(?:id|for|list|aria-labelledby|aria-describedby|aria-controls)=")([^"]+)"/g, (_, a, v) => `${a}${v.split(/\s+/).map((x) => `${mark}-${x}`).join(' ')}"`)
      .replace(/(\s(?:href|xlink:href)=")#([^"]+)"/g, (_, a, v) => `${a}#${mark}-${v}"`).replace(/url\((['"]?)#([^)'"]+)\1\)/g, (_, q, v) => `url(${q}#${mark}-${v}${q})`)
      .replace(/(<input\b(?:"[^"]*"|'[^']*'|[^>"'])*\sname=")([^"]+)"/g, (_, a, v) => `${a}${mark}-${v}"`);
    return html.trim();
  }
  function norm0(s) { return s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&'); }

  const made = new Map();
  for (const id of order) {
    const mine = screens.filter((s) => s.id === id), drawn = mine.map((s) => ({ ...s, html: board(s) })), alt = drawn.filter((s) => s.state);
    const own = [...(simulated.get(id) || [])].join('');
    const sims = alt.length || own ? `<div class="fw-sims">${own}${alt.map((s) => `<button type="button" class="fw-sim" data-set="view=${s.state}">[Giả lập] ${esc(stateName(s))}</button>`).join('')}${alt.length ? '<button type="button" class="fw-sim" data-set="view=">[Giả lập] Bình thường</button>' : ''}</div>\n` : '';
    // The first artboard shows for any other state, so that a state left over from another screen never gives an empty page.
    made.set(`places/${id}.html`, sims + drawn.map((s) => `<div data-dc="${id}${s.state ? `.${s.state}` : ''}"${s.state === 'many' && !/data-state="many"/.test(s.html) ? ' data-state="many"' : ''}${alt.length ? ` data-show-if="${s.state ? `view=${s.state}` : alt.map((x) => `view=!${x.state}`).join(',')}"` : ''}>\n${s.html}\n</div>`).join('\n') + '\n');
    // The canvas and req.md say the same
    for (const s of alt) for (const q of quotes(states[id]?.[s.state] || '')) if (s.html && !flat(s.html).includes(norm(q)) && !textOf(s.html).includes(norm(q))) fail(`${s.file}: req.md says "${q}" for ${pid(id, s.state)}, the artboard does not. Changed on purpose? Change req.md first`);
    const all = drawn.map((s) => `${flat(s.html)} ${textOf(s.html)}`).join(' ');
    for (const row of places.get(id).rows) {
      for (const item of split(row.items)) if (kindOf(item) === 'button' && quotes(item).length && !all.includes(norm(label(item)))) fail(`${pid(id, '')}: the button "${label(item)}" of req.md is on none of its artboards`);
      for (const to of cited(row.to)) if (to !== id && !drawn.some((s) => s.html.includes(`data-go="${to}"`))) fail(`${pid(id, '')}: req.md leads to ${to}; no artboard has <a href="${fileOf(to, '')}">`);
    }
  }
  const unscoped = [...imports, ...keyframes].join('\n');
  made.set('places/canvas.css', `${unscoped ? unscoped + '\n' : ''}body{margin:0}\n:where([data-dc] [data-a]){appearance:none;margin:0;padding:0;border:0;background:none;color:inherit;font:inherit;letter-spacing:inherit;text-align:inherit;cursor:pointer}\n${[...css].map(([t, sel]) => `@scope (${[...new Set(sel)].join(',')}) {\n${t}\n}`).join('\n')}\n`);
  const sha = (f) => createHash('sha256').update(read(join(dir, f))).digest('hex').slice(0, 12);
  const prints = Object.fromEntries(screens.filter((s) => files.includes(s.file)).map((s) => [s.file, sha(s.file)]));
  const story = existsSync(out) ? JSON.parse(read(out)) : { title, init: '', main, places: [] };

  if (args.check && !errors.length) {
    for (const [f, text] of made) if (!existsSync(join(base, f)) || read(join(base, f)) !== text) fail(`${f} is not what the canvas copy gives: change the canvas, read it back and import again`);
    if (JSON.stringify(story.design?.files) !== JSON.stringify(prints)) fail('storyboard.json: the canvas copy changed after the last import');
  }
  for (const n of args.check ? [] : notes) console.log(`~ ${n}`);
  if (errors.length) { console.error(`proto-canvas: ${errors.length} problem(s)`); errors.forEach((e) => console.error(`- ${e}`)); process.exit(1); }
  if (args.check) return;

  mkdirSync(join(base, 'places'), { recursive: true });
  for (const [f, text] of made) {
    const p = join(base, f), was = existsSync(p) && f.endsWith('.html') ? read(p) : null; // what a hand edit on the canvas changed
    if (was !== null && was !== text) {
      const say = (t) => new Set(t.replace(new RegExp(`<\\/?\\w[\\w-]*\\b${ATTR}>`, 'g'), '\n').split('\n').map((x) => x.trim()).filter(Boolean)), a = say(was), b = say(text);
      const gone = [...a].filter((x) => !b.has(x)), come = [...b].filter((x) => !a.has(x));
      console.log(`changed ${f}${gone.length || come.length ? `: ${gone.slice(0, 6).map((x) => `-"${x.slice(0, 60)}"`).join(' ')} ${come.slice(0, 6).map((x) => `+"${x.slice(0, 60)}"`).join(' ')}` : ': look only'}`);
    }
    writeFileSync(p, text);
  }
  const old = new Map((story.places || []).map((p) => [p.id, p]));
  for (const k of ['pack', 'kit', 'css', 'theme', 'frames', 'assets']) delete story[k]; // the look comes from the canvas
  story.protoCss = '@places/canvas.css';
  story.main ||= main;
  // What a field shows on the canvas is its value when the prototype opens, so that a script computes from it.
  const init = new Map(String(story.init || '').split(';').filter(Boolean).map((x) => [x.split('=')[0].trim(), x]));
  for (const [, text] of made) for (const [t] of text.matchAll(new RegExp(`<input\\b${ATTR}>`, 'g'))) {
    const k = t.match(/data-capture="([^"]+)"/)?.[1], v = t.match(/\svalue="([^"]*)"/)?.[1];
    if (k && v && !init.has(k) && !/[;=]/.test(v)) init.set(k, `${k}=${norm0(v)}`);
  }
  for (const [, text] of made) for (const [, a, inner] of text.matchAll(new RegExp(`<select\\b(${ATTR})>([\\s\\S]*?)</select>`, 'g'))) {
    const k = a.match(/data-capture="([^"]+)"/)?.[1], all = [...inner.matchAll(new RegExp(`<option\\b(${ATTR})>([^<]*)`, 'g'))], o = all.find((x) => /\sselected\b/.test(x[1])) || all[0];
    const v = o && (o[1].match(/\svalue="([^"]*)"/)?.[1] ?? o[2].trim());
    if (k && v && !init.has(k) && !/[;=]/.test(v)) init.set(k, `${k}=${norm0(v)}`);
  }
  story.init = [...init.values()].join(';');
  if (typeof args.intent === 'string' && !story.entry) {
    const c = (read(args.intent).split('\n').find((l) => /^\|\s*(?:\d+\s*\|\s*)?(Điểm vào|Entry)\b/i.test(l)) || '').match(/\bC-\d+\b/)?.[0];
    if (c) story.entry = { candidate: c, place: order[0] };
  }
  story.places = order.map((id) => { const { frame, enter, html, ...rest } = old.get(id) || {}, keep = { ...rest, ...(story.design && enter ? { enter } : {}) }; return { source: `req.md:${places.get(id).line}`, ...keep, id, title: places.get(id).title, rules: [...places.get(id).rules], html: `@places/${id}.html` }; });
  story.design = { url: typeof args.url === 'string' ? args.url : story.design?.url || '', version: typeof args.version === 'string' ? args.version : story.design?.version || '', files: prints };
  if (!story.design.url) console.log('~ no --url: the storyboard does not say which canvas this is');
  writeFileSync(out, JSON.stringify(story, null, 2) + '\n');
  console.log(`imported ${screens.length} artboard(s) into ${order.length} place(s) · next: proto-gen.mjs, then proto-check.mjs`);
}
