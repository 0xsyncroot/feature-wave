#!/usr/bin/env node
// Design vs build compare sheet: DESIGN | BUILD | DIFF at the same viewport, plus a mismatch ratio.
//
// node design-compare.mjs --ref design/ref/W1-1440.png --url http://127.0.0.1:3000/ \
//      --out .wave/<slug>/compare/W1-1440.png [--width 1440] [--height 900] \
//      [--storage .qa/.auth/user.json] [--wait "<css selector>" | --wait 1500] [--full]
//
// --ref   the approved design exported as PNG at this viewport (design/ref/<screen>-<width>.png)
// --url   the built screen, loaded with REAL data (long real content, not short fixtures)
// --full  full-page screenshot (default: viewport only, height = ref height scaled to --width)
// Prints one JSON line: {"screen","width","mismatch","out"}. mismatch = share of pixels whose RGB
// differs by > 48 after scaling both to the same size (a signal for humans, not a pass/fail oracle).
// Playwright is resolved from $PW_PATH, ./.qa/node_modules, ./node_modules.
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, basename, resolve } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]);
  return acc;
}, []));
if (!args.ref || !args.url || !args.out) {
  console.error('usage: design-compare.mjs --ref <png> --url <url> --out <png> [--width N] [--height N] [--storage json] [--wait sel|ms] [--full]');
  process.exit(2);
}

function loadPlaywright() {
  const req = createRequire(resolve('package.json'));
  for (const p of [process.env.PW_PATH, resolve('.qa/node_modules/@playwright/test'), resolve('.qa/node_modules/playwright'),
    'playwright', '@playwright/test'].filter(Boolean)) {
    try { return req(p); } catch { /* try next */ }
  }
  console.error('Playwright not found: run acceptance-testing scripts/pw-setup.sh or set PW_PATH');
  process.exit(2);
}

const ref = readFileSync(args.ref);
const refW = ref.readUInt32BE(16), refH = ref.readUInt32BE(20); // PNG IHDR
const width = Number(args.width || refW);
const height = Number(args.height || Math.round(refH * width / refW));
const dpr=Number(args.dpr || 1);
if (!Number.isFinite(dpr) || dpr<=0 || dpr>4) throw new Error('Expected --dpr in (0, 4]');
const { chromium } = loadPlaywright();
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ deviceScaleFactor:dpr, viewport: { width, height: Math.min(height, 4000) },
    ...(args.storage ? { storageState: args.storage } : {}) });
  const page = await ctx.newPage();
  const response = await page.goto(args.url, { waitUntil: 'load', timeout: 60000 });
  if (response && !response.ok()) throw new Error('Unexpected HTTP status ' + response.status());
  await page.waitForLoadState('networkidle', {timeout: 3000}).catch(() => {});
  if (args.wait && /^\d+$/.test(String(args.wait))) await page.waitForTimeout(Number(args.wait));
  else if (args.wait && args.wait !== true) await page.locator(args.wait).first().waitFor({ timeout: 30000 });
  // Use --action for a known safe, reproducible interaction on an isolated test account.
  if (args.action) {
    await page.evaluate(() => {
      window.__waveFrames = [];
      const frame = t => {
        window.__waveFrames.push(t);
        if (window.__waveFrames.length < 1000) window.__waveRaf = requestAnimationFrame(frame);
      };
      window.__waveRaf = requestAnimationFrame(frame);
    });
    await page.locator(args.action).first().click({timeout:10000});
    await page.waitForTimeout(1000);
  }
  const metrics = await page.evaluate(async measure => {
    await document.fonts.ready;
    const widths = document.documentElement;
    const info = {viewport:innerWidth, horizontalOverflow:Math.max(0,widths.scrollWidth-innerWidth),
      dpr:devicePixelRatio, canvases:[...document.querySelectorAll('canvas')].map(c=>{
        const r=c.getBoundingClientRect();
        return {pixels:[c.width,c.height],css:[r.width,r.height],undersampled:c.width+1<r.width*devicePixelRatio || c.height+1<r.height*devicePixelRatio};
      })};
    if (measure) {
      cancelAnimationFrame(window.__waveRaf);
      const ts=window.__waveFrames || [];
      const deltas=ts.slice(1).map((t,i)=>t-ts[i]).sort((a,b)=>a-b);
      info.motion={samples:deltas.length,p95ms:deltas[Math.ceil(.95*deltas.length)-1]??null,
        maxMs:deltas.at(-1)??null,over50ms:deltas.filter(v=>v>50).length};
    }
    return info;
  },Boolean(args.action));
  const build = await page.screenshot({ fullPage: Boolean(args.full) });

  const sheet = await ctx.newPage();
  await sheet.setViewportSize({ width: 1800, height: 1000 });
  const result = await sheet.evaluate(async ({ refB64, buildB64, w, h }) => {
    const load = (b64) => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = 'data:image/png;base64,' + b64; });
    const [a, b] = await Promise.all([load(refB64), load(buildB64)]);
    const H = Math.round(Math.max(a.height * w / a.width, b.height * w / b.width));
    const draw = (img) => { const c = document.createElement('canvas'); c.width = w; c.height = H; const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, w, H); x.drawImage(img, 0, 0, w, img.height * w / img.width); return c; };
    const ca = draw(a), cb = draw(b);
    const da = ca.getContext('2d').getImageData(0, 0, w, H), db = cb.getContext('2d').getImageData(0, 0, w, H);
    const cd = document.createElement('canvas'); cd.width = w; cd.height = H; const xd = cd.getContext('2d');
    const out = xd.createImageData(w, H); let diff = 0;
    for (let p = 0; p < da.data.length; p += 4) {
      const d = Math.abs(da.data[p] - db.data[p]) + Math.abs(da.data[p + 1] - db.data[p + 1]) + Math.abs(da.data[p + 2] - db.data[p + 2]);
      const g = (da.data[p] + da.data[p + 1] + da.data[p + 2]) / 3;
      if (d > 48) { diff++; out.data.set([230, 30, 30, 255], p); } else out.data.set([g, g, g, 90], p);
    }
    xd.putImageData(out, 0, 0);
    const scale = Math.min(1, 860 / w);
    document.body.style.cssText = 'margin:0;background:#fff;font:600 14px system-ui;display:flex;flex-wrap:wrap;gap:12px;padding:12px';
    for (const [label, c] of [['REFERENCE', ca], ['BUILD (real data)', cb], ['DIFF (red = differs)', cd]]) {
      const col = document.createElement('div'); col.innerHTML = `<div style="margin:0 0 6px">${label}</div>`;
      c.style.cssText = `width:${w * scale}px;height:${H * scale}px;border:1px solid #999`; col.appendChild(c); document.body.appendChild(col);
    }
    return { mismatch: diff / (w * H), sheetH: Math.ceil(H * scale + 50) };
  }, { refB64: ref.toString('base64'), buildB64: build.toString('base64'), w: width, h: height });
  await sheet.setViewportSize({ width: 1800, height: Math.min(result.sheetH, 8000) });
  mkdirSync(dirname(resolve(args.out)), { recursive: true });
  writeFileSync(args.out, await sheet.screenshot({ fullPage: true }));
  writeFileSync(args.out.replace(/\.png$/, '') + '.build.png', build);
  writeFileSync(args.out.replace(/\.png$/, '') + '.metrics.json', JSON.stringify(metrics,null,2));
  console.log(JSON.stringify({ metrics, screen: basename(args.ref, '.png'), width, mismatch: Number(result.mismatch.toFixed(4)), out: args.out }));
} finally {
  await browser.close();
}
