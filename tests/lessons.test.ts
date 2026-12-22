/** Faults the Python release had, found while the scripts moved to TypeScript. */
import * as assert from "node:assert/strict";
import { spawn } from "node:child_process";
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import * as path from "node:path";
import { test } from "node:test";
import { has, node, PHASE_A, put, read, tmp } from "./lib.js";

const retro = (pack: string, ...rows: string[]): string => `# Retro\n\nPack: ${pack}\n\n| ID | Event | Change | Lesson | Source |\n|---|---|---|---|---|\n${rows.join("\n")}\n`;

function apply(lessons: string, ...rows: string[]): { out: string; lessons: string } {
  const root = tmp(), pack = path.join(root, "pack"), W = path.join(root, "w");
  put(path.join(pack, "lessons.md"), lessons);
  put(path.join(W, "review/a.md"), "x\n");
  put(path.join(W, "retro.md"), retro(pack, ...rows));
  const r = node(PHASE_A, ["lessons", "apply", W, "--wave", "w1", "--today", "2026-07-15"]);
  assert.equal(r.code, 0, r.out);
  return { out: r.out, lessons: read(path.join(pack, "lessons.md")) };
}

test("two lessons for one new group are both kept", () => {
  const r = apply("# Lessons\n",
    "| L-1 | T-1 | ADD Sorting: order of lists | Dates are equal → keep the entry order | https://help.example/a |",
    "| L-2 | T-2 | ADD Sorting | Names have accents → sort by the Vietnamese alphabet | https://help.example/b |");
  has(r.lessons, "keep the entry order");
  has(r.lessons, "sort by the Vietnamese alphabet");
  assert.equal(r.lessons.split("## Sorting").length, 2, r.lessons);
  assert.equal(r.lessons.split("Summary: order of lists").length, 2, r.lessons);
});

test("a new lesson goes into the right cells wherever the Confirmed column stands", () => {
  const r = apply("# Lessons\n\n## Sorting\nSummary: order of lists\n| Confirmed | Date | Lesson | Source |\n|---|---|---|---|\n| 2026-07-01 w0 | 2026-07-01 | Totals differ → compare every line | https://help.example/a |\n",
    "| L-1 | T-1 | ADD Sorting | Names have accents → sort by the Vietnamese alphabet | https://help.example/b |");
  has(r.lessons, "| 2026-07-15 w1 | 2026-07-15 | Names have accents → sort by the Vietnamese alphabet | https://help.example/b |");
});

test("lint spec on a wave of the old flat layout says why it cannot run", () => {
  const W = tmp();
  put(path.join(W, "req.md"), "# Req\n- R-1 A rule\n");
  const r = node(PHASE_A, ["lint", "spec", W]);
  assert.equal(r.code, 1, r.out);
  has(r.stdout, "no spec/spec.md");
  assert.doesNotMatch(r.out, /KeyError|\n {4}at /);
});

test("a source address with Vietnamese letters can be verified", async () => {
  const asked: string[] = [];
  const server = http.createServer((q, a) => { asked.push(q.url!); a.end("<p>Bấm nút Lưu để giữ thay đổi</p>"); });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  try {
    const root = tmp(), pack = path.join(root, "pack"), url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/trợ-giúp/lưu`;
    put(path.join(pack, "README.md"), "# Example\n");
    put(path.join(pack, "ux.md"), `| ID | Pattern | Rule | Where | Check | Source |\n|---|---|---|---|---|---|\n| UX-1 | Save | x | forms | review: save | ${url} «Bấm nút Lưu để giữ thay đổi» |\n`);
    const env: NodeJS.ProcessEnv = { ...process.env, HOME: root, USERPROFILE: root };
    for (const k of Object.keys(env)) if (/_proxy$/i.test(k)) delete env[k];
    const out = await new Promise<string>((done) => { // not spawnSync: this process also serves the page
      const p = spawn(process.execPath, [PHASE_A, "lint", "pack", pack, "--verify"], { env, stdio: ["ignore", "pipe", "pipe"] });
      let s = "";
      p.stdout.on("data", (b) => { s += b; });
      p.stderr.on("data", (b) => { s += b; });
      p.on("close", () => done(s));
    });
    has(out, "1 quote(s) found");
    assert.deepEqual(asked, [encodeURI("/trợ-giúp/lưu")]);
  } finally { server.close(); }
});
