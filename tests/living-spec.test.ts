/** living-spec.mjs: show and merge, on throwaway project folders. */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";
import { has, lacks, LIVING as CLI, matches, node, put, type Ran, read, tmp } from "./lib.js";

const SLUG = "refund-flow";

const LIVING = `# Living spec: orders
How the product behaves today in orders.

## Requirements

- orders-1 · When a user opens an order, the system shall show its total.
  - Kịch bản: Cho đơn 100, khi mở đơn, thì thấy tổng 100
  - source: wave first 2026-11-01 (R-1)
- orders-2 · When a user cancels an order, the system shall ask to confirm.
  - Kịch bản: Cho đơn mở, khi bấm Huỷ, thì thấy hộp xác nhận
  - source: wave first 2026-11-01 (R-2)

## Removed

## History

- 2026-11-01 · wave first · base new · added 2, modified 0, removed 0
`;

/** spec/spec.md, the behaviour spec written after Gate 2: one `### R-n` section per approved rule. */
const spec = (domainLine: string, ...rules: string[]): string => `# Spec: refund
Built from: req.md 000000000000 · prototype.html 000000000000
${domainLine}

## Quy tắc

${rules.join("\n")}
## Giữ nguyên
- K-1 · none
`;

const ADD = `### R-1 · When a user asks for a refund, the system shall show the refundable amount. · nguồn: req.md:3
- Kịch bản: Cho đơn 100 đã trả, khi bấm Hoàn tiền, thì thấy số hoàn 100
- Kiểm: AC-1 · e2e
`;
const MOD = `### R-2 · When a user opens an order, the system shall show its total and refunds. · nguồn: req.md:4 · delta: MODIFIED orders-1
- Dữ liệu: refunds · số tiền · nguồn: orders.py:10
- Kịch bản: Cho đơn 100 hoàn 20, khi mở đơn, thì thấy tổng 100 và hoàn 20
`;
const REM = `### R-3 · When a user cancels an order, the system shall cancel it at once. · nguồn: req.md:5 · delta: REMOVED orders-2
- Kịch bản: Cho đơn mở, khi bấm Huỷ, thì đơn huỷ ngay
`;
const OLD_FORM = `- R-1 · When a user asks for a refund, the system shall show the refundable amount. · nguồn: intent.md:3
  - Kịch bản: Cho đơn 100 đã trả, khi bấm Hoàn tiền, thì thấy số hoàn 100
`;

/** A project with one layout 2 wave, and the CLI run from its root. */
function project() {
  const root = tmp(), w = path.join(root, ".wave", SLUG), living = path.join(root, "docs/specs/orders/spec.md");
  fs.mkdirSync(path.join(w, "spec"), { recursive: true });
  put(path.join(w, "LAYOUT"), "2\n");
  put(path.join(w, "intent/discovery.md"), "# Discovery\nPack: none · Help sites searched: none\n");
  const cli = (...args: string[]): Ran => node(CLI, args, { cwd: root });
  return {
    root, w, living, cli,
    merge: (...args: string[]): Ran => cli("merge", w, ...args),
    seed: (): Ran => { put(living, LIVING); return cli("show", "orders", "--root", root); },
    writeSpec: (domainLine: string, ...rules: string[]): string => put(path.join(w, "spec/spec.md"), spec(domainLine, ...rules)),
  };
}
/** The `Domain: … · base: …` line that `show` tells the wave to copy. */
function base(shown: Ran): string {
  const lead = "Write in spec/spec.md: ", line = shown.stdout.split("\n").find((l) => l.startsWith(lead));
  assert.ok(line, shown.out);
  return line.slice(lead.length);
}
const ok = (r: Ran): void => assert.equal(r.code, 0, r.out);

test("ADDED creates the living spec", () => {
  const p = project();
  p.writeSpec("Domain: orders · base: new", ADD);
  ok(p.merge());
  const doc = read(p.living);
  has(doc, "- orders-1 · When a user asks for a refund, the system shall show the refundable amount.\n");
  has(doc, "  - Kịch bản: Cho đơn 100 đã trả, khi bấm Hoàn tiền, thì thấy số hoàn 100");
  matches(doc, new RegExp(String.raw`  - source: wave ${SLUG} \d{4}-\d\d-\d\d \(R-1\)`));
  lacks(doc, "nguồn");
  has(doc, "# Living spec: orders");
});

test("only the rule and its scenarios enter the living spec", () => {
  const p = project();
  p.writeSpec(base(p.seed()), MOD);
  ok(p.merge());
  const doc = read(p.living);
  has(doc, "  - Kịch bản: Cho đơn 100 hoàn 20, khi mở đơn, thì thấy tổng 100 và hoàn 20");
  lacks(doc, "Dữ liệu");
  lacks(doc, "Kiểm");
});

test("the older item form is still read", () => {
  const p = project();
  p.writeSpec("Domain: orders · base: new", OLD_FORM);
  ok(p.merge());
  has(read(p.living), "  - Kịch bản: Cho đơn 100 đã trả");
});

test("MODIFIED, REMOVED and ADDED in one merge", () => {
  const p = project(), shown = p.seed();
  has(shown.stdout, p.living);
  has(shown.stdout, "orders-2 · When a user cancels");
  p.writeSpec(base(shown), ADD, MOD, REM);
  ok(p.merge());
  const parts = read(p.living).split("## Removed");
  assert.equal(parts.length, 2);
  const [req, removed] = parts as [string, string];
  has(req, "- orders-1 · When a user opens an order, the system shall show its total and refunds.");
  has(req, "source: wave first 2026-11-01 (R-1)");
  matches(req, new RegExp(String.raw`modified: wave ${SLUG} \S+ \(R-2\)`));
  lacks(req, "shall show its total.\n");
  has(req, "- orders-3 · When a user asks for a refund");
  lacks(req, "orders-2");
  has(removed, "- orders-2 · When a user cancels an order, the system shall ask to confirm.");
  matches(removed, new RegExp(String.raw`removed: wave ${SLUG} \S+ \(R-3\)`));
  has(removed, `wave ${SLUG} · base`);
});

test("a second merge adds nothing", () => {
  const p = project();
  p.writeSpec(base(p.seed()), ADD, MOD);
  ok(p.merge());
  const once = read(p.living), r = p.merge();
  ok(r);
  has(r.stdout, "already merged");
  assert.equal(read(p.living), once);
});

test("--dry-run writes nothing", () => {
  const p = project();
  p.writeSpec(base(p.seed()), ADD);
  const r = p.merge("--dry-run");
  ok(r);
  has(r.stdout, "would write");
  assert.equal(read(p.living), LIVING);
});

test("an unknown id is refused, nothing written", () => {
  const p = project();
  p.writeSpec(base(p.seed()), ADD, MOD.replaceAll("MODIFIED orders-1", "MODIFIED orders-9"));
  const r = p.merge();
  assert.equal(r.code, 1, r.out);
  has(r.stderr, "orders-9");
  assert.equal(read(p.living), LIVING);
});

test("a stale fingerprint is refused", () => {
  const p = project();
  p.writeSpec(base(p.seed()), ADD);
  put(p.living, LIVING.replaceAll("ask to confirm", "ask twice"));
  const r = p.merge();
  assert.equal(r.code, 1, r.out);
  has(r.stderr, "changed since this wave read it");
  lacks(read(p.living), SLUG);
});

test("two waves of one domain: only a rule both of them change stops the second", () => {
  const p = project(), shown = base(p.seed()), other = path.join(p.root, ".wave", "other-wave");
  put(path.join(other, "LAYOUT"), "2\n");
  put(path.join(other, "intent/discovery.md"), "# Discovery\nPack: none · Help sites searched: none\n");
  put(path.join(other, "spec/spec.md"), spec(shown, ADD, MOD)); // changes orders-1, adds one
  ok(p.cli("merge", other));
  p.writeSpec(shown, MOD);
  const r = p.merge();
  assert.equal(r.code, 1, r.out);
  has(r.stderr, "that rule was modified by wave other-wave after this wave read it");
  p.writeSpec(shown, ADD);
  const second = p.merge();
  ok(second);
  has(second.stdout, "orders-1 (modified by wave other-wave)");
  has(read(p.living), "wave other-wave");
  has(read(p.living), `wave ${SLUG}`);
});

test("a rule edited by hand between the merges of other waves stops a wave that read an older version", () => {
  const p = project(), shown = base(p.seed()), before = read(p.living);
  const other = (name: string, line: string, rule: string): void => {
    const w = path.join(p.root, ".wave", name);
    put(path.join(w, "LAYOUT"), "2\n");
    put(path.join(w, "intent/discovery.md"), "# Discovery\nPack: none · Help sites searched: none\n");
    put(path.join(w, "spec/spec.md"), spec(line, rule));
    ok(p.cli("merge", w));
  };
  const byHand = (): void => { const s = read(p.living), t = s.replace("ask to confirm", "ask twice"); assert.notEqual(s, t); put(p.living, t); };
  const now = (): string => base(p.cli("show", "orders", "--root", p.root));
  const refused = (): void => { const r = p.merge(); assert.equal(r.code, 1, r.out); has(r.stderr, "not through a wave"); lacks(read(p.living), SLUG); };
  p.writeSpec(shown, REM); // orders-2, the rule edited by hand

  other("wave-a", shown, ADD);
  byHand(); // after the last merge
  refused();
  other("wave-b", now(), ADD); // read the edited version, so its own merge is right
  refused();

  put(p.living, before);
  for (const [n, name] of [["wave-c", shown], ["wave-d", ""]]) other(n!, name || now(), ADD);
  ok(p.merge()); // the same two merges without an edit in between
});

test("a missing base is refused when the living spec exists", () => {
  const p = project();
  p.seed();
  p.writeSpec("Domain: orders", ADD);
  const r = p.merge();
  assert.equal(r.code, 1, r.out);
  has(r.stderr, "base");
});

test("with a pack in discovery.md the living spec is in the pack", () => {
  const p = project(), pack = path.join(p.root, "pack");
  fs.mkdirSync(pack);
  put(path.join(p.w, "intent/discovery.md"), `# Discovery\nPack: ${pack} · Help sites searched: none\n`);
  p.writeSpec("Domain: orders · base: new", ADD);
  ok(p.merge());
  assert.ok(fs.statSync(path.join(pack, "specs/orders/spec.md")).isFile());
  assert.ok(!fs.existsSync(p.living));
  has(p.cli("show", "orders", "--pack", pack).stdout, "orders-1 · When a user asks for a refund");
});

test("the domain defaults to the slug", () => {
  const p = project();
  p.writeSpec("", ADD);
  ok(p.merge());
  assert.ok(fs.statSync(path.join(p.root, "docs/specs", SLUG, "spec.md")).isFile());
});

test("a layout 1 wave has no merge", () => {
  const p = project();
  fs.unlinkSync(path.join(p.w, "LAYOUT"));
  put(path.join(p.w, "req.md"), spec("Domain: orders · base: new", ADD));
  const r = p.merge();
  ok(r);
  has(r.stdout, "layout 1 waves have no living-spec merge");
  assert.ok(!fs.existsSync(path.join(p.root, "docs")));
});
