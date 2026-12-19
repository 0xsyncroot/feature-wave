// Regression test for prototype-shell.html holds(): repeated keys (k=!a,k=!b) must all hold. Run: node tools/test_prototype_shell.mjs [file]
import { readFileSync } from 'node:fs';
const html = readFileSync(process.argv[2] || new URL('../core/skills/feature-wave/templates/prototype-shell.html', import.meta.url), 'utf8');
const src = (html.match(/function parse\([\s\S]*?\n  \}/) || [''])[0] + html.match(/function holds\(cond\) \{[\s\S]*?\n  \}/)[0];
let state = {};
const holds = new Function('state', src + '; return holds;')(state);
const cases = [
  [{ env: 'hr' }, 'env=!hr,env=!clean', false],
  [{ env: 'clean' }, 'env=!hr,env=!clean', false],
  [{ env: 'x' }, 'env=!hr,env=!clean', true],
  [{ a: '1', b: '2' }, 'a=1,b=*', true],
  [{ a: '1' }, 'a=1,b=*', false],
];
let ok = true;
for (const [st, cond, exp] of cases) { Object.keys(state).forEach(k => delete state[k]); Object.assign(state, st); const got = holds(cond); if (got !== exp) { ok = false; console.log('FAIL', cond, st, got); } }
console.log(ok ? 'holds() tests PASS (5/5)' : 'holds() tests FAIL');
