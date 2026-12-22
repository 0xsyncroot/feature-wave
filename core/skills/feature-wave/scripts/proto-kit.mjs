#!/usr/bin/env node
// Bundle a React product's own components into a kit that prototypes draw with (prototype.md, "The kit").
//
// node proto-kit.mjs --init --repo <repo> [--app <app folder in it>] --out <pack>/ui/kit   → kit.config.json with the most used components
// node proto-kit.mjs --config <pack>/ui/kit/kit.config.json                                → kit.js, kit.css, kit.md, kit.json beside it
//
// Reads the repo, writes only the kit folder. Uses the repo's own esbuild, TypeScript and Tailwind: nothing is installed.
// kit.config.json:
// { "repo": "/abs/repo", "app": "apps/web",
//   "modules": ["components/Button.tsx"],               // files of the app whose exported components go into the kit
//   "css": "app/globals.css",                           // the app's CSS entry (Tailwind 4 or 3 is compiled with the app's own version)
//   "cssBuilt": ["dist/assets/index.css"],              // or CSS a build already made (Sass, other pipelines)
//   "alias": {"@/": "./"},                              // default: compilerOptions.paths of tsconfig.json, which esbuild reads itself
//   "stubs": {"next-auth/react": "export const useSession = () => ({data: null})"},   // imports that need a server or a session
//   "define": {"process.env.X": "\"\""},
//   "fonts": [{"family": "Inter", "weight": 600, "file": "assets/Inter-SemiBold.ttf"}],  // path from the repo
//   "extraCss": ":root{--font-sans:'Inter'}",
//   "icons": {"file": "lib/icons.tsx", "name": "case '([\\w-]+)'"} }                   // a regex that finds icon names, for kit.md
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname, join, relative, extname, basename } from 'node:path';
import { pathToFileURL } from 'node:url';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]);
  return acc;
}, []));
const die = (m, code = 1) => { console.error(`proto-kit: ${m}`); process.exit(code); };
const read = (p) => readFileSync(p, 'utf8');
const posix = (p) => p.split('\\').join('/');
const SKIP = /^(node_modules|\.next|dist|build|out|coverage|\.git|\.wave|\.qa|__tests__|e2e|tests?)$/;
const walk = (d) => !existsSync(d) ? [] : readdirSync(d, { withFileTypes: true }).flatMap((e) => SKIP.test(e.name) ? []
  : e.isDirectory() ? walk(join(d, e.name)) : /\.[jt]sx$/.test(e.name) && !/\.(test|spec|stories)\./.test(e.name) ? [join(d, e.name)] : []);

if (args.init) {
  if (typeof args.repo !== 'string' || typeof args.out !== 'string') die('--init needs --repo and --out', 2);
  const repo = resolve(args.repo), appRel = typeof args.app === 'string' ? args.app : '.', app = join(repo, appRel);
  if (!existsSync(join(app, 'package.json'))) die(`no package.json in ${app}`);
  const target = join(resolve(args.out), 'kit.config.json');
  if (existsSync(target)) die(`${target} exists: edit it, or build with --config`);
  const files = walk(app).map((f) => [f, read(f)]);
  const all = files.map(([, t]) => t).join('\n');
  // A shared control is a component other files use often; pages and layouts are used nowhere.
  const rows = files.map(([f, t]) => {
    const names = [...t.matchAll(/export\s+(?:default\s+)?(?:async\s+)?(?:function|const|class)\s+([A-Z]\w*)/g), ...[...t.matchAll(/export\s*\{([^}]*)\}(?!\s*from)/g)]
      .flatMap((m) => m[1].split(',').map((x) => [null, x.trim().split(/\s+as\s+/).pop()]))].map((m) => m[1]).filter((n) => /^[A-Z]\w*[a-z]/.test(n || ''));
    const uses = Math.max(0, ...names.map((n) => (all.match(new RegExp(`<${n}[\\s/>]`, 'g')) || []).length - (t.match(new RegExp(`<${n}[\\s/>]`, 'g')) || []).length));
    return { f: posix(relative(app, f)), uses };
  }).filter((r) => r.uses >= 2).sort((a, b) => b.uses - a.uses || (a.f < b.f ? -1 : 1)).slice(0, 40);
  // The CSS entry is the first stylesheet the app's own root file imports.
  const roots = files.filter(([f]) => /(^|[\\/])(layout|_app|main|index|App)\.[jt]sx$/.test(f)).sort((a, b) => a[0].length - b[0].length);
  const css = roots.flatMap(([f, t]) => [...t.matchAll(/import\s+['"](\.[^'"]+\.css)['"]/g)].map((m) => posix(relative(app, resolve(dirname(f), m[1]))))).find((c) => existsSync(join(app, c)));
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, JSON.stringify({ repo, app: appRel, modules: rows.map((r) => r.f), ...(css ? { css } : {}), stubs: {}, fonts: [], extraCss: '' }, null, 2) + '\n');
  console.log(`wrote ${target}: ${rows.length} modules used in two or more places${css ? `, css ${css}` : ', no css entry found: set "css" or "cssBuilt"'}`);
  console.log('next: drop what is not a control, add fonts, then build with --config');
  process.exit(0);
}

if (typeof args.config !== 'string') die('usage: proto-kit.mjs --init --repo <repo> --out <kit folder> | --config <kit.config.json>', 2);
const cfgPath = resolve(args.config), out = dirname(cfgPath);
let cfg; try { cfg = JSON.parse(read(cfgPath)); } catch (e) { die(`kit.config.json: ${e.message}`); }
const KEYS = ['repo', 'app', 'modules', 'css', 'cssBuilt', 'alias', 'stubs', 'define', 'fonts', 'extraCss', 'icons'];
for (const k of Object.keys(cfg)) if (!KEYS.includes(k)) die(`unknown key "${k}" (allowed: ${KEYS.join(', ')})`);
const repo = resolve(out, cfg.repo || '.'), app = join(repo, cfg.app || '.');
if (!cfg.modules?.length) die('modules: name at least one component file');
for (const m of cfg.modules) if (!existsSync(join(app, m))) die(`modules: no file ${m} in ${app}`);
const reqs = [join(app, 'package.json'), join(repo, 'package.json'), join(repo, 'node_modules/.pnpm/node_modules/x.js')].filter((p) => existsSync(dirname(p))).map((p) => createRequire(p));
const where = (n) => { for (const r of reqs) try { return r.resolve(n); } catch { /* next */ } return null; };
const need = (n, why) => { const p = where(n); if (!p) die(`the repo has no ${n} (${why}). Install its dependencies first, or capture markup and CSS by hand (packs.md)`); return p; };
const load = async (n, why) => { const m = await import(pathToFileURL(need(n, why)).href); return m.default && Object.keys(m).length <= 2 ? m.default : m; };
if (!where('react')) die('not a React app: capture markup and CSS by hand (packs.md)');
const esbuild = await load('esbuild', 'it bundles the components');
const t0 = Date.now();

const NEXT = {
  'next/link': "import * as React from 'react'; export default function Link({href, children, prefetch, replace, scroll, ...p}){return React.createElement('a', {href: '#', ...p}, children)}",
  'next/image': "import * as React from 'react'; export default function Image({src, alt, fill, priority, loader, quality, placeholder, blurDataURL, unoptimized, ...p}){return React.createElement('img', {src: (src && src.src) || src, alt, ...p})}",
  'next/navigation': "const r = {push(){}, replace(){}, back(){}, forward(){}, refresh(){}, prefetch(){}}; export const useRouter = () => r; export const usePathname = () => '/'; export const useSearchParams = () => new URLSearchParams(); export const useParams = () => ({}); export const redirect = () => {}; export const notFound = () => {};",
  'next/router': "const r = {push(){}, replace(){}, back(){}, query: {}, pathname: '/', asPath: '/', events: {on(){}, off(){}}}; export const useRouter = () => r; export default r;",
  'next/dynamic': 'export default function dynamic(){return () => null}',
};
const stubs = { ...NEXT, ...(cfg.stubs || {}) };
const fromApp = (a) => !/[\\/]node_modules[\\/]/.test(a.importer);
const plugin = { name: 'fw-kit', setup(b) {
  b.onResolve({ filter: /.*/ }, (a) => a.namespace !== 'fw-stub' && a.path in stubs ? { path: a.path, namespace: 'fw-stub' } : undefined);
  b.onLoad({ filter: /.*/, namespace: 'fw-stub' }, (a) => ({ contents: stubs[a.path], loader: 'jsx', resolveDir: app }));
  // A dialog portals to <body>, outside its place. In a prototype it stays in the place, so its controls are found and checked there.
  b.onResolve({ filter: /^react-dom$/ }, (a) => a.namespace !== 'fw-dom' && fromApp(a) ? { path: 'react-dom', namespace: 'fw-dom' } : undefined);
  b.onLoad({ filter: /.*/, namespace: 'fw-dom' }, () => ({ contents: "export * from 'react-dom'; export const createPortal = (node) => node;", loader: 'js', resolveDir: app }));
} };
const nm = (i) => `m${i}`;
const base = (m) => basename(m).replace(/\.\w+$/, '').replace(/(^|[-_.])(\w)/g, (_, _s, c) => c.toUpperCase());
const entry = cfg.modules.map((m, i) => `import * as ${nm(i)} from ${JSON.stringify(posix(join(app, m)))};`).join('\n') + `
import * as React from 'react'; import { createRoot } from 'react-dom/client'; import { flushSync } from 'react-dom';
const Kit = {}; const add = (m, name) => { for (const k of Object.keys(m)) if (k !== 'default') Kit[k] = m[k]; if (m.default && !Kit[name]) Kit[name] = m.default; };
${cfg.modules.map((m, i) => `add(${nm(i)}, ${JSON.stringify(base(m))});`).join('\n')}
window.FwKit = { Kit, React, createRoot, flushSync };`;
let r;
try {
  r = await esbuild.build({ stdin: { contents: entry, resolveDir: app, loader: 'tsx', sourcefile: 'fw-kit-entry.tsx' }, bundle: true, format: 'iife', platform: 'browser', minify: true, jsx: 'automatic', target: 'es2020',
    outdir: join(out, 'x'), write: false, metafile: true, logLevel: 'silent', absWorkingDir: app, alias: cfg.alias, plugins: [plugin],
    define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}', 'import.meta.env': '{}', ...(cfg.define || {}) },
    loader: { '.png': 'dataurl', '.jpg': 'dataurl', '.jpeg': 'dataurl', '.gif': 'dataurl', '.svg': 'dataurl', '.webp': 'dataurl', '.woff': 'dataurl', '.woff2': 'dataurl', '.ttf': 'dataurl', '.css': 'css' } });
} catch (e) {
  const list = (e.errors || [{ text: e.message }]).slice(0, 8).map((x) => `- ${x.location ? `${posix(x.location.file)}:${x.location.line} ` : ''}${x.text}`);
  die(`the components do not bundle. Drop the module, or add a stub for an import that needs a server:\n${list.join('\n')}`);
}
const js = r.outputFiles.find((f) => f.path.endsWith('.js')).text;
const inputs = Object.keys(r.metafile.inputs).filter((f) => !/node_modules|^fw-|:/.test(f) || /^[A-Za-z]:[\\/]/.test(f)).map((f) => resolve(app, f)).filter((f) => existsSync(f) && /\.([jt]sx?|css)$/.test(f));

// CSS: what the components import, then the app's own entry compiled by the app's own Tailwind, over the bundled sources.
let css = r.outputFiles.filter((f) => f.path.endsWith('.css')).map((f) => f.text).join('\n');
const sources = inputs.filter((f) => /\.[jt]sx?$/.test(f));
const SAFE = 'flex grid block hidden relative absolute fixed inline-flex flex-col flex-1 flex-wrap items-start items-center items-end justify-center justify-between justify-end w-full h-full min-w-0 text-center text-right truncate overflow-hidden overflow-auto'.split(' ')
  .concat(['gap', 'p', 'px', 'py', 'pt', 'pb', 'pl', 'pr', 'm', 'mx', 'my', 'mt', 'mb', 'ml', 'mr', 'space-y', 'space-x'].flatMap((k) => [0, 1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => `${k}-${n}`)));
if (cfg.css) {
  const file = join(app, cfg.css), src = read(file);
  const tw = where('tailwindcss/package.json') || (where('tailwindcss') && join(dirname(where('tailwindcss')).replace(/([\\/]tailwindcss)[\\/].*$/, '$1'), 'package.json'));
  const major = tw && existsSync(tw) ? Number(JSON.parse(read(tw)).version.split('.')[0]) : 0;
  inputs.push(file);
  if (major >= 4 && /@import\s+["']tailwindcss|@theme|@tailwind/.test(src)) {
    const req = createRequire(where('@tailwindcss/node') || where('@tailwindcss/postcss') || die('Tailwind 4 without @tailwindcss/node or @tailwindcss/postcss: use "cssBuilt"'));
    const { compile } = await import(pathToFileURL(where('@tailwindcss/node') || req.resolve('@tailwindcss/node')).href);
    const ox = await import(pathToFileURL(where('@tailwindcss/oxide') || req.resolve('@tailwindcss/oxide')).href);
    const Scanner = ox.Scanner || ox.default.Scanner;
    const c = await compile(src, { base: dirname(file), onDependency: (d) => inputs.push(d) });
    css += '\n' + c.build([...new Set([...new Scanner({ sources: [] }).scanFiles(sources.map((f) => ({ content: read(f), extension: extname(f).slice(1) }))), ...SAFE])]);
  } else if (major === 3 && /@tailwind\b/.test(src)) {
    const treq = createRequire(where('tailwindcss')), postcss = treq('postcss'), tailwind = treq(where('tailwindcss'));
    const conf = ['ts', 'js', 'mjs', 'cjs'].map((x) => join(app, `tailwind.config.${x}`)).find(existsSync);
    const user = conf ? treq(join(dirname(tw), 'loadConfig.js')) : null;
    const config = user ? (user.default || user)(conf) : {};
    process.chdir(app);
    css += '\n' + (await postcss([tailwind({ ...config, content: sources.map(posix), safelist: [...(config.safelist || []), ...SAFE] })]).process(src, { from: file })).css;
  } else css += '\n' + (await esbuild.build({ entryPoints: [file], bundle: true, write: false, logLevel: 'silent', plugins: [{ name: 'public', setup(b) { b.onResolve({ filter: /^\// }, (a) => a.kind === 'url-token' ? { external: true } : undefined); } }], loader: { '.woff2': 'dataurl', '.woff': 'dataurl', '.ttf': 'dataurl', '.png': 'dataurl', '.svg': 'dataurl' } })).outputFiles[0].text;
}
for (const f of cfg.cssBuilt || []) { const p = join(app, f); if (!existsSync(p)) die(`cssBuilt: no file ${f}; build the app first`); css += '\n' + read(p); inputs.push(p); }
const FONT = { ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2' };
const faces = (cfg.fonts || []).map((f) => { const p = join(repo, f.file); if (!existsSync(p)) die(`fonts: no file ${f.file}`);
  return `@font-face{font-family:"${f.family}";font-weight:${f.weight || 400};font-style:${f.style || 'normal'};font-display:block;src:url(data:${FONT[extname(p).slice(1)] || 'font/ttf'};base64,${readFileSync(p).toString('base64')})}`; });
css = [...faces, css, cfg.extraCss || ''].join('\n').replace(/<\/style/gi, '<\\/style');

// A kit without styles or fonts still bundles, and looks nothing like the product: say so here, not at the review.
const notes = [], files_ = [...walk(app), ...readdirSync(app).filter((f) => /\.ts$/.test(f)).map((f) => join(app, f)), ...['lib', 'src/lib', 'app', 'src/app'].map((d) => join(app, d)).filter(existsSync).flatMap((d) => readdirSync(d).filter((f) => /\.ts$/.test(f)).map((f) => join(d, f)))].map(read);
const used = [...new Set(sources.flatMap((f) => [...read(f).matchAll(/className=(?:"([^"]+)"|\{['"`]([^'"`$]+))/g)].flatMap((m) => (m[1] || m[2]).split(/\s+/))))].filter((c) => /^[a-z][\w-]*$/.test(c));
const styled = used.filter((c) => new RegExp(`\\.${c}(?![\\w-])`).test(css)).length;
if (!css.trim() || (used.length >= 10 && styled / used.length < 0.4)) notes.push(`only ${styled} of ${used.length} class names used by the components have styles: set "css" to the app's stylesheet, or "cssBuilt" to the CSS its build makes`);
const faced = new Set([...css.matchAll(/@font-face\s*\{[^}]*?font-family:\s*["']?([^"';}]+)/g)].map((m) => m[1].trim()));
const google = [...new Set(files_.flatMap((t) => [...t.matchAll(/import\s*\{([^}]+)\}\s*from\s*['"]next\/font\/google['"]/g)].flatMap((m) => m[1].split(',').map((x) => x.trim().replace(/_/g, ' ')))))].filter((f) => f && !faced.has(f));
if (google.length) notes.push(`the app loads ${google.join(', ')} from next/font: add the font files to "fonts" and their variable to "extraCss"`);
// Catalog: each exported component with its props as the source writes them and two places the product uses it.
const ts = await load('typescript', 'it reads the props');
const comps = {}; let md = '';
const usage = walk(app).map((f) => [posix(relative(app, f)), read(f).split('\n')]);
for (const m of cfg.modules) {
  const f = join(app, m), s = ts.createSourceFile(f, read(f), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX), txt = (n) => n.getText(s);
  const types = new Map(), decl = new Map(), names = new Set();
  const has = (n, k) => n.modifiers?.some((x) => x.kind === k);
  s.forEachChild((n) => {
    if (ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n)) types.set(n.name.text, txt(n));
    if (ts.isFunctionDeclaration(n)) { const id = n.name?.text || base(m); decl.set(id, n); if (has(n, ts.SyntaxKind.ExportKeyword)) names.add(has(n, ts.SyntaxKind.DefaultKeyword) ? (n.name?.text || base(m)) : id); }
    if (ts.isVariableStatement(n)) for (const d of n.declarationList.declarations) { decl.set(txt(d.name), d); if (has(n, ts.SyntaxKind.ExportKeyword)) names.add(txt(d.name)); }
    if (ts.isExportDeclaration(n) && n.exportClause?.elements) for (const e of n.exportClause.elements) names.add(e.name.text === 'default' ? base(m) : e.name.text);
    if (ts.isExportAssignment(n)) names.add(base(m));
  });
  for (const n of names) {
    if (!/^[A-Z]\w*[a-z]/.test(n) || comps[n]) continue;
    const d = decl.get(n); let type = '';
    if (d && ts.isFunctionDeclaration(d)) type = d.parameters[0]?.type ? txt(d.parameters[0].type) : '';
    else if (d) { const t = txt(d); type = (t.match(/(?:FC|FunctionComponent)<\s*([\w.]+)/) || t.match(/forwardRef\s*<[^,>]*(?:<[^>]*>)?\s*,\s*([^>]+)>/) || t.match(/\(\s*\{[\s\S]*?\}\s*:\s*([\w.]+)/) || [])[1] || ''; }
    let props = types.get(type.trim().replace(/<[\s\S]*/, '')) || type || 'see the source';
    // The values a prop accepts: local types it names, and the keys of a constant it takes them from.
    const refs = [...types].filter(([k]) => k !== type.trim() && new RegExp(`:[^;\\n]*\\b${k}\\b`).test(props)).map(([, v]) => v.slice(0, 400));
    for (const [, k] of props.matchAll(/keyof typeof (\w+)/g)) { let o = decl.get(k)?.initializer; while (o && !ts.isObjectLiteralExpression(o) && o.expression) o = o.expression; if (o?.properties) refs.push(`// ${k}: ${o.properties.map((x) => x.name && txt(x.name)).filter(Boolean).join(' | ')}`); }
    const required = [...props.matchAll(/^\s*(on[A-Z]\w*)\s*(?::|\()/gm)].map((x) => x[1]);
    props = [props.slice(0, 1600), ...refs.slice(0, 6)].join('\n');
    comps[n] = { module: m, required };
    const ex = [];
    for (const [file, L] of usage) {
      if (file === m || ex.length >= 2) continue;
      const i = L.findIndex((l) => new RegExp(`<${n}[\\s/>]`).test(l)); if (i < 0) continue;
      let j = i; while (j < i + 7 && j < L.length - 1 && !/\/>|<\/|>\s*$/.test(L[j])) j++;
      ex.push(`${file}:${i + 1}\n${L.slice(i, j + 1).map((l) => l.slice(0, 200)).join('\n')}`);
    }
    md += `\n## ${n}  (${m})\n\`\`\`ts\n${props}\n\`\`\`\n${ex.length ? `Used in the product:\n\`\`\`tsx\n${ex.join('\n\n')}\n\`\`\`\n` : ''}`;
  }
}
if (cfg.icons) md += `\n## Icon names\n${[...new Set([...read(join(app, cfg.icons.file)).matchAll(new RegExp(cfg.icons.name, 'gm'))].map((x) => x[1]))].join(' ')}\n`;
let commit = ''; try { commit = execFileSync('git', ['-C', repo, 'rev-parse', '--short=12', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { /* not a git repo */ }
const hash = (f) => createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 12);
const files = Object.fromEntries([...new Set(inputs)].filter((f) => existsSync(f) && statSync(f).isFile() && !/node_modules/.test(f)).sort().map((f) => [posix(relative(repo, f)), hash(f)]));
writeFileSync(join(out, 'kit.js'), js.replace(/<\/script/gi, '<\\/script'));
writeFileSync(join(out, 'kit.css'), css);
writeFileSync(join(out, 'kit.json'), JSON.stringify({ repo: posix(repo), commit, components: comps, files }, null, 1) + '\n');
writeFileSync(join(out, 'kit.md'), `# Kit: the product's own components\n\nBuilt by proto-kit.mjs${commit ? ` at ${commit}` : ''}. In a place: \`<fw-kit c="Name" props='{"…": "…"}'>children</fw-kit>\` (prototype.md, "The kit").\n${md}`);
console.log(`kit: ${Object.keys(comps).length} components · js ${Math.round(js.length / 1024)} KB · css ${Math.round(css.length / 1024)} KB · ${Object.keys(files).length} source files · ${Date.now() - t0} ms`);
notes.forEach((n) => console.log(`~ ${n}`));
if (notes.length) console.log('~ look at one component before drawing: the kit does not look like the product yet');
