/** phase-a.mjs: the problem X, the means Y and the counterexample of intent.md, and their answer in req.md (LAYOUT 2). */
import * as assert from "node:assert/strict";
import * as path from "node:path";
import { test } from "node:test";
import { has, lacks, node, PHASE_A, put, read, tmp } from "./lib.js";

const FRAME = `- X (vấn đề gốc): the bookkeeper copies every order by hand at month end
- Y (cách làm được nêu): "an Excel button on the orders page" · loại: candidate
- Phản ví dụ: the button is there, but the other program refuses the file, so the copying goes on
`;
const REQ = `# Concept & requirement: export
Status: draft, from intent v1

## Quy tắc (EARS)
- R-1 · When the user exports, the system shall write the columns the other program reads. · nguồn: intent.md:7

## Câu hỏi mở từ intent
| Q-n / LEAD assumption | Đã trả lời |
|---|---|
ROW

## Không làm
- NG-1 · no scheduled export · vì one export a month
`;
function wave(frame = FRAME, layout = "2") {
  const w = tmp(), at = (name: string): string => path.join(w, layout === "2" ? { intent: "intent", req: "concept" }[name]! : "", `${name}.md`);
  if (layout === "2") put(path.join(w, "LAYOUT"), "2\n");
  put(at("intent"), `# Intent: Export\nStatus: draft v1\n\n## Vấn đề\nOrders are copied by hand.\n${frame}\n## Hành trình\n`);
  const lint = (kind: string): string => node(PHASE_A, ["lint", kind, w]).out;
  return { lint, req: (row: string): string => { put(at("req"), REQ.replace("ROW", row)); return lint("req"); }, intent: (): string => read(at("intent")) };
}

test("intent.md names the problem, the means with its class, and a counterexample", () => {
  lacks(wave().lint("intent"), "Problem:");
  for (const [frame, want] of [
    [FRAME.replace(/^- X.*\n/m, ""), "no `- X"],
    [FRAME.replace(/: the bookkeeper.*$/m, ": <…>"), "no `- X"],
    [FRAME.replace(/^- Y.*\n/m, ""), "no `- Y"],
    [FRAME.replace(" · loại: candidate", ""), "has no class"],
    [FRAME.replace("loại: candidate", "loại: fixed | candidate | none"), "has no class"],
    [FRAME.replace(/^- Phản.*\n/m, ""), "no `- Phản ví dụ"],
  ] as const) has(wave(frame).lint("intent"), want);
});

test("the ways waves really write it all pass", () => {
  lacks(wave(FRAME.replace(/^- Y.*$/m, '- Y-1: "a button" · fixed (raw.md:4)\n- Y2 "one file\n  a month" (raw.md:4) · fixed. See D-4.')).lint("intent"), "Problem:");
  lacks(wave(FRAME.replace(/^- Y.*$/m, "- **Y**: none")).lint("intent"), "Problem:");
});

test("req.md answers every counterexample with something it contains", () => {
  const w = wave();
  has(w.req("| Q-1 | R-1 |"), "nothing in concept/req.md answers it");
  has(w.req("| Phản ví dụ | D-3 |"), "nothing in concept/req.md answers it"); // a decision alone gives no rule to test
  has(w.req("| Phản ví dụ | R-7 |"), "R-7 is not in");
  for (const id of ["R-1", "NG-1"]) lacks(w.req(`| Phản ví dụ | ${id} |`), "Phản ví dụ");
  const two = wave(FRAME.replace(/^- Phản ví dụ: (.*)$/m, "- Phản ví dụ 1: $1\n- Phản ví dụ 2: the file is right, but nobody may open it"));
  const out = two.req("| Phản ví dụ 1 | R-1 |");
  has(out, "Phản ví dụ 2 (the file is right");
  lacks(out, "Phản ví dụ 1 (");
});

test("a wave from before 5.3 is not asked for it", () => {
  const w = wave("", "1");
  lacks(w.lint("intent"), "Problem:");
  assert.ok(w.intent().includes("Vấn đề"));
});
