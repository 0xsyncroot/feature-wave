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

test("a lesson is found again after another session added one above it", () => {
  const row = (d: string, l: string): string => `| ${d} | ${l} | | https://help.example/a |\n`;
  const head = "# Lessons\n\n## Sorting\nSummary: order of lists\n| Date | Lesson | Confirmed | Source |\n|---|---|---|---|\n";
  const root = tmp(), pack = path.join(root, "pack"), W = path.join(root, "w"), file = path.join(pack, "lessons.md");
  const accents = row("2026-07-02", "Names have accents → use the Vietnamese alphabet"), totals = row("2026-07-01", "Totals differ → compare every line");
  put(file, head + totals + accents);
  put(path.join(W, "LAYOUT"), "2\n");
  put(path.join(W, "work/.keep"), "");
  put(path.join(W, "evidence/review/a.md"), "x\n");
  put(path.join(W, "intent/raw.md"), "# Raw\nSort the names\n");
  assert.equal(node(PHASE_A, ["lessons", pack, "--request", path.join(W, "intent/raw.md")]).code, 0);
  put(file, head + row("2026-07-10", "Dates are equal → keep the entry order") + totals + accents); // the other session
  put(path.join(W, "intent/discovery.md"), `# Discovery\nPack: ${pack}\n\n## Pack lessons\n| Lesson | Verdict |\n|---|---|\n| lessons.md:8 | applies: names are sorted |\n`);
  const go = (n: number): string => {
    put(path.join(W, "retro.md"), retro(pack, `| L-1 | T-1 | EDIT lessons.md:${n} | Names have accents → sort with localeCompare vi | https://help.example/b |`));
    return node(PHASE_A, ["lessons", "apply", W, "--wave", "w1", "--today", "2026-07-15"]).out;
  };
  const before = read(file);
  // The number of the reading at the start: line 8 was the accents lesson, and the new words say so.
  has(go(8), "L-1: the lesson of lessons.md:8 is line 9 now");
  has(read(file), "Totals differ → compare every line");
  has(read(file), "Dates are equal → keep the entry order");
  has(read(file), "Names have accents → sort with localeCompare vi");
  assert.doesNotMatch(read(file), /use the Vietnamese alphabet/);
  // The number of the file as it is today: the same row, not the one that stood there before.
  put(file, before);
  has(go(9), "edited: lessons.md:9");
  has(read(file), "Dates are equal → keep the entry order");
  // Words that fit neither lesson, and a CONFIRM, which has none: both lessons are quoted and nothing is written.
  put(file, before);
  put(path.join(W, "retro.md"), retro(pack, "| L-1 | T-1 | CONFIRM lessons.md:7 | seen again | https://help.example/b |"));
  const out = node(PHASE_A, ["lessons", "apply", W, "--wave", "w1", "--today", "2026-07-15"]).out;
  has(out, "Line 7 was “Totals differ → compare every line”; it is “Dates are equal → keep the entry order” now");
  assert.equal(read(file), before);
  // Read again: the number is the one of today.
  node(PHASE_A, ["lessons", pack, "--request", path.join(W, "intent/raw.md")]);
  put(path.join(W, "intent/discovery.md"), `# Discovery\nPack: ${pack}\n`);
  has(go(9), "edited: lessons.md:9");
  has(read(file), "Totals differ → compare every line");
  assert.doesNotMatch(read(file), /use the Vietnamese alphabet/);
});
