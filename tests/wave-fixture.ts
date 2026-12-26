/** A throwaway project with one approved wave, for the tests of wave.mjs. Every test makes its own; they share nothing. */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { crc32, deflateSync } from "node:zlib";
import { node, PHASE_A, QA, type Ran, read, REPO, run, tmp, WAVE } from "./lib.js";

export const SLUG = "check-wave";
/** The enterprise payload: the edition is fixed when the scripts are bundled. */
export const ENT_SKILL = process.env.FW_ENT_SKILL_DIR ?? path.join(REPO, "dist/enterprise/.claude/skills/feature-wave");
export const BRIEF_MD = `# Task brief
STATUS: APPROVED (2026-12-01T08:00:00Z, USER: "test fixture approval")
Route: feature-wave · Destructive: no
UI: no · Design: n/a
Origin: user · Run: real
## Goal
Keep the original order.
## Asks
| A1 | "Preserve item order" | Keep order | AC-1 |
## Current state
- Items are sorted in items.py:1
## Acceptance criteria
AC-1 | The items shall preserve order | verify: run order test | P0
## Quality bar
none
## Constraints
none
## Keep working
none
## Non-goals
none
## Open decisions
none
## Assumptions
none
## Decisions
none
## Left to the build
Implementation details
`;
/** P0 evidence that says too little, and P0 evidence that passes. */
export const P0_SHORT = "Level: E3\nData: order list\nResult: PASS\n";
export const P0_FULL = "Level: E3\nData: order list 2,1 from the dev database\nOrder kept 2,1\nResult: PASS\n";
export const DEMO = ["--demo", "python3 items.py"];

/** Every occurrence, taken literally. */
export const sub = (text: string, from: string, to: string): string => text.split(from).join(to);
/** The brief with one thing worth keeping. */
export const briefKeeping = (row: string): string => sub(BRIEF_MD, "## Keep working\nnone", `## Keep working\n${row}`);

/** A 390 × 1 image. */
export function png(): Buffer {
  const u32 = (n: number): Buffer => { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0); return b; };
  const chunk = (tag: string, data: Buffer): Buffer => {
    const body = Buffer.concat([Buffer.from(tag, "latin1"), data]);
    return Buffer.concat([u32(data.length), body, u32(crc32(body))]);
  };
  return Buffer.concat([Buffer.from("\x89PNG\r\n\x1a\n", "latin1"), chunk("IHDR", Buffer.concat([u32(390), u32(1), Buffer.from([8, 0, 0, 0, 0])])),
    chunk("IDAT", deflateSync(Buffer.alloc(391))), chunk("IEND", Buffer.alloc(0))]);
}

/** The files below one folder. `write` does not make folders: those the scripts promise must be there. */
export class Folder {
  constructor(readonly dir: string) {}
  at(rel: string): string { return path.join(this.dir, rel); }
  has(rel: string): boolean { return fs.existsSync(this.at(rel)); }
  read(rel: string): string { return read(this.at(rel)); }
  write(rel: string, text: string | Buffer): void { fs.writeFileSync(this.at(rel), text); }
  append(rel: string, text: string): void { fs.appendFileSync(this.at(rel), text); }
  edit(rel: string, from: string, to: string): void { this.write(rel, sub(this.read(rel), from, to)); }
  mkdir(rel: string): void { fs.mkdirSync(this.at(rel), { recursive: true }); }
  rm(rel: string): void { fs.unlinkSync(this.at(rel)); }
  /** Names in a folder that match, sorted; none when the folder is missing. */
  names(rel: string, re = /(?:)/): string[] { return this.has(rel) ? fs.readdirSync(this.at(rel)).filter((n) => re.test(n)).sort() : []; }
}

export interface TestCase { id: string; stage?: string; [key: string]: unknown }
export type Point = [viewport: string, status: string];
/** wave.json, testcases.yml or the output of `qa status --json`. */
export type Json = Record<string, any>;

export class Project {
  readonly root: Folder;
  readonly w: Folder;
  /** 5.3: ready test cases before start, a stage smoke before verify, a final run before close. */
  autoQa = true;
  /** Rules 4: explain the events in retro.md before the next step asks for them. */
  explain = true;
  /** Register a passing final run before close. */
  finalQa = true;
  private wave = WAVE;
  /** Write a passing plan check before start. */
  private planCheck = true;

  constructor(dir = tmp()) {
    this.root = new Folder(dir);
    this.w = new Folder(this.root.at(`.wave/${SLUG}`));
    this.w.mkdir("");
    this.w.write("task.md", BRIEF_MD);
    this.w.write("raw.md", "Preserve item order");
    this.root.write("items.py", "items=[2,1]");
  }

  // ---- the commands

  /** What the last command said beside its output. */
  beside = "";
  /** Runs `wave <cmd> check-wave …`, checks how it ended and gives what it printed. */
  call(ok: boolean, cmd: string, args: string[], o: { cwd?: string; env?: NodeJS.ProcessEnv } = {}): string {
    this.before(cmd, args);
    const r = node(this.wave, [cmd, SLUG, ...args], { cwd: this.root.dir, ...o });
    assert.equal(r.code === 0, ok, `wave ${cmd} ${args.join(" ")} ended with ${r.code}\n${r.out}`);
    if (!ok) assert.doesNotMatch(r.stderr, /^ {4}at /m, "a refusal, not a crash");
    this.beside = r.stderr;
    return (ok && cmd === "stage-check" ? r.stdout : r.out).trim(); // its stdout is the call of the workflow
  }
  cli(cmd: string, ...args: string[]): string { return this.call(true, cmd, args); }
  /** The same for a command that must refuse. */
  refused(cmd: string, ...args: string[]): string { return this.call(false, cmd, args); }
  /** `wave list --awaiting-uat`. */
  awaitingUat(): string { return node(WAVE, ["list", "--awaiting-uat"], { cwd: this.root.dir }).stdout; }

  private qaRun(...args: string[]): Ran { return node(QA, args, { cwd: this.root.dir }); }
  qa(...args: string[]): string { const r = this.qaRun(...args); assert.equal(r.code, 0, r.out); return r.out; }
  qaRefused(...args: string[]): string { const r = this.qaRun(...args); assert.notEqual(r.code, 0, r.out); return r.out; }
  qaStatus(slug: string): Json { return JSON.parse(this.qa("status", slug, "--json")); }
  phaseA(...args: string[]): Ran { return node(PHASE_A, args, { cwd: this.root.dir }); }
  git(...args: string[]): void { gitIn(this.root.dir, ...args); }

  // ---- the ledger

  state(): Json { return JSON.parse(this.w.read("wave.json")); }
  setState(d: Json): void { this.w.write("wave.json", JSON.stringify(d)); }
  private ledger(): Json | null { try { return this.state(); } catch { return null; } }

  specAc(...ids: string[]): void {
    for (const ac of ids.length ? ids : ["AC-1"]) this.w.append("spec.md", `${ac} | The items shall preserve order | verify: python3 -I check_order.py | S1 | P0\n`);
  }
  init(...extra: string[]): void {
    this.cli("init", ...extra);
    this.specAc();
    this.cli("plan", "S1", "--ac", "AC-1");
    this.cli("assign", "S1", "b-api", "items.py");
  }
  /** The approval the lead gives itself in automatic mode. */
  autoBrief(design = ""): void {
    const text = sub(BRIEF_MD, 'USER: "test fixture approval"', "LEAD auto: feature-wave");
    this.w.write("task.md", design ? sub(text, "UI: no · Design: n/a", `UI: yes · Design: ${design}`) : text);
  }
  /** The dispatch contract is the output of `wave mission`; there is no spawn hook since 5.x. */
  mission(ok: boolean, owner = "b-api"): string { return this.call(ok, "mission", ["S1", owner]); }
  /** The call `wave mission` prints; without Agent Teams a note follows it on stderr. */
  agentCall(owner = "b-api"): Json { return JSON.parse(/^\{[^]*?\n\}/.exec(this.mission(true, owner))![0]); }

  // ---- the evidence of a stage

  buildNotes(sid = "S1", acs = ["AC-1"]): void {
    this.w.mkdir("tasks");
    this.w.write(`tasks/${sid}-b-api.md`, acs.map((ac, i) => `- [x] T${i + 1} [${ac}] items.py — keep order\n`).join(""));
    this.w.mkdir("handoff");
    for (const ac of acs) this.w.append("handoff/b-api.md", `RED: ${ac} python3 -I check_order.py → exit 1\n`);
    this.w.mkdir("review");
    this.w.write(`review/code-${sid}.md`, "No defects found.\nVerdict: PASS\n");
  }
  /** Reviewers cite the build they reviewed (`Snapshot:`); rounds already stamped keep their build.
   * 5.3: every stage has a code review, so a rebuilt stage gets a new passing round on the new build. */
  stamp(sig: string, sid = "S1"): void {
    const codes = this.w.names("review", new RegExp(`^code-${sid}.*\\.md$`)).map((n) => `review/${n}`);
    const security = this.w.names("review", new RegExp(`^security-${sid}.*\\.md$`)).map((n) => `review/${n}`);
    const perf = this.w.names("evidence", new RegExp(`^perf-${sid}`)).map((n) => `evidence/${n}`);
    for (const f of [...codes, ...security, ...perf]) {
      const text = this.w.read(f);
      if (!text.includes("Snapshot:")) this.w.write(f, `Snapshot: ${sig}\n${text}`);
    }
    if (this.autoQa && !codes.some((f) => this.w.read(f).includes(`Snapshot: ${sig}`))) {
      this.w.mkdir("review");
      this.w.write(`review/code-${sid}-r${codes.length + 1}.md`, `Snapshot: ${sig}\nNo defects found.\nVerdict: PASS\n`);
    }
  }
  snapshot(): string { return this.cli("snapshot", "S1", "--env", "runtime-v1"); }
  verify(ok: boolean, sig: string, audit = "audit/one"): string {
    return this.call(ok, "verify", ["S1", "--env", "runtime-v1", "--snapshot", sig, "--ci", "evidence/ci", "--p0", "evidence/p0", "--audit", audit]);
  }
  /** Verifies S1 with the given P0 evidence; all other evidence passes. */
  p0(ok: boolean, text: string, seen = "run"): string {
    if (!this.w.names("tasks", /\.md$/).length) this.buildNotes();
    const sig = this.snapshot();
    this.stamp(sig);
    this.w.write("evidence/ci", `Snapshot: ${sig}\nResult: PASS\n`);
    this.w.write("evidence/p0", `Snapshot: ${sig}\n${text}`);
    this.w.write("audit/one", `Snapshot: ${sig}\nAC-1 | MET | ${seen}\n## Verdict: PASS\n`);
    return this.verify(ok, sig);
  }
  /** Verifies S1 with evidence that passes. */
  proof(ok = true): string { return this.p0(ok, P0_FULL, "fixture"); }
  asksDone(): void { this.w.edit("ASKS.md", "· open · brief: AC-1", "· done · audit/one"); }
  accept(): void {
    this.cli("accept", "S1", "--quote", "fixture accepted");
    this.asksDone();
  }

  // ---- test cases and runs

  q(slug = SLUG): Folder { return new Folder(this.root.at(`.qa/${slug}`)); }

  /** What a wave has ready before start, verify and close. */
  private before(cmd: string, args: string[]): void {
    if (!["start", "verify", "close"].includes(cmd) || !this.autoQa) return;
    const d = this.ledger();
    if (this.planCheck && cmd === "start" && d && !d.tier && (d.rules ?? 1) >= 3) {
      const reviews = this.w.has("LAYOUT") && this.w.read("LAYOUT").trim() === "2" ? "evidence/review" : "review";
      if (!this.w.names(reviews, /^(?:plan-r.*|critic-.*-r.*)\.md$/).length) { // solo needs it for more than one owner, destructive work, the data model and contracts
        this.w.mkdir(reviews);
        this.w.write(`${reviews}/plan-r1.md`, "# Plan review\n## Verdict: APPROVE\n");
      }
    }
    if (cmd !== "close" && this.explain && (d?.rules ?? 1) >= 4 && this.w.has("retro.md")) this.fillRetro();
    const cases = this.fixtureCases();
    if (!cases) return;
    const runs = this.q().names("runs").length, rid = (kind: string): string => `${kind}-${String(runs + 1).padStart(3, "0")}`;
    if (cmd === "verify" && args.length) {
      const stage = cases.filter((c) => c.stage === args[0]);
      if (stage.length) this.passRun(rid("smoke"), stage);
    }
    if (cmd === "close" && this.finalQa) {
      const b = node(WAVE, ["build-id", SLUG], { cwd: this.root.dir }), bid = b.stdout.trim();
      if (b.code || !/^[0-9a-f]{64}$/.test(bid)) return;
      const st: Json = JSON.parse(this.qaRun("status", SLUG, "--json").stdout || "{}");
      if (st.last_build !== bid || st.pending?.length) this.passRun(rid("final"), cases, bid);
    }
  }

  /** Test cases for every AC of the plan, each P0 and tied to the stage that owns the AC, ready and lint clean.
   * null when this wave needs none, or when the test wrote its own. */
  fixtureCases(): TestCase[] | null {
    const d = this.ledger(), q = this.q();
    if (!this.autoQa || !d || d.tier || (d.rules ?? 1) < 3) return null;
    if (q.has("testcases.yml") && JSON.parse(q.read("testcases.yml")).feature !== "fixture") return null;
    if (!q.has("testcases.yml")) this.qaRun("init", SLUG, "--wave", SLUG);
    const plan = ["plan/plan.md", "spec.md"].find((f) => this.w.has(f));
    const acs = new Map<string, string>();
    for (const line of plan ? this.w.read(plan).split("\n") : []) {
      const m = /^\s*\|?\s*(AC-\d+)(?:\s*(?:←|<-)[^|\n]*)?\s*\|\s*([^|]+?)\s*\|/.exec(line);
      if (m) acs.set(m[1]!, m[2]!);
    }
    if (!acs.size) acs.set("AC-1", "The items shall preserve order");
    const owner = new Map<string, string>();
    for (const [sid, st] of Object.entries<Json>(d.stages ?? {})) for (const ac of st.ac ?? []) owner.set(ac, sid);
    const rules = new Map<string, number>(); // R-n of the behaviour spec → its scenarios
    let cur = "";
    for (const line of this.w.has("spec/spec.md") ? this.w.read("spec/spec.md").split("\n") : []) {
      const m = /^#{2,4}\s*\**(R-\d+[a-z]?)\b/.exec(line);
      if (m) rules.set(cur = m[1]!, 0);
      else if (cur && /^\s*[-*]\s*\**(?:Kịch bản|Scenario)\b[^:]*:/i.test(line)) rules.set(cur, rules.get(cur)! + 1);
    }
    const basis = [...[...acs].map(([id, text]) => ({ id, kind: "ac", text, priority: "P0", negative: "n/a: fixture" })),
      ...[...rules.keys()].map((id) => ({ id, kind: "spec", text: `rule ${id}`, priority: "P1" }))];
    const cases: TestCase[] = [], id = (): string => `TC-W-${String(cases.length + 1).padStart(3, "0")}`;
    const common = { surface: "web", automation: "manual: fixture", status: "ready", viewports: ["desktop"] };
    for (const ac of acs.keys()) {
      cases.push({ ...common, id: id(), title: `${ac} holds`, covers: [ac, ...(cases.length ? [] : rules.keys())], type: "functional", priority: "P0",
        steps: ["Open the order"], preconditions: ["Order list 2,1 saved"], expected: [`ui: order 2,1 for ${ac}`], stage: owner.get(ac) ?? "S1" });
    }
    for (const [r, k] of rules) for (let j = 2; j <= k; j++) {
      cases.push({ ...common, id: id(), title: `${r} scenario ${j}`, covers: [r], type: "business-rule", priority: "P1",
        steps: [`Try scenario ${j}`], expected: [`ui: scenario ${j} of ${r}`] });
    }
    q.write("testcases.yml", JSON.stringify({ slug: SLUG, wave: SLUG, feature: "fixture", basis, cases, surfaces: ["web"], viewports: ["desktop"] }));
    this.lintCases(SLUG);
    q.write("shot.png", png());
    return cases;
  }
  /** `qa lint` writes the map; gives the fingerprint of this set of cases. */
  lintCases(slug: string): string { return /^Cases: ([0-9a-f]{12})/m.exec(this.qaRun("lint", slug).stdout)?.[1] ?? "none"; }
  /** A review somebody asked for cites the set of cases it read (`Cases:` from qa lint). */
  reviewCases(slug: string, verdict = "APPROVE"): void {
    const cases = this.lintCases(slug);
    this.q(slug).mkdir("reviews");
    this.q(slug).write("reviews/review-r1.md", `Fixture review of the cases.\nCases: ${cases}\n## Verdict: ${verdict}\n`);
  }
  /** A registered run in which every given case passes. */
  passRun(rid: string, cases: TestCase[], build = ""): void {
    if (this.qaRun("start", SLUG, "--run", rid, ...(build ? ["--build-id", build] : [])).code) return;
    this.q().mkdir(`runs/${rid}`);
    this.q().write(`runs/${rid}/manual.yml`, JSON.stringify(cases.map((c) => ({ tc: c.id, viewport: "desktop", status: "pass", evidence: ["shot.png"] }))));
    this.qaRun("collect", SLUG, "--run", rid);
  }
  /** `.qa/<slug>` with one P0 case, written by the test itself. */
  qaCase(slug: string, wave: string | null = null, viewports = ["desktop", "mobile"]): Folder {
    this.qa("init", slug, ...(wave ? ["--wave", wave] : []));
    const q = this.q(slug);
    q.write("testcases.yml", JSON.stringify({ slug, wave, basis: [{ id: "AC-1", kind: "ac", text: "Order", priority: "P0", negative: "n/a: fixture" }],
      cases: [{ id: "TC-W-001", title: "Order", covers: ["AC-1"], type: "functional", priority: "P0", surface: "web", steps: ["Open the order"],
        expected: ["ui: order 2,1"], automation: "manual: fixture", status: "ready", viewports, stage: "S1", preconditions: ["Order list 2,1 saved"], changes: ["fixture: takes the place of the wave's own TC-W-001"] }] }));
    q.write("shot.png", png());
    return q;
  }
  /** Registers a run and writes its results; `collect` is left to the test. */
  qaResults(slug: string, rid: string, rows: Point[], build = ""): void {
    this.qa("start", slug, "--run", rid, ...(build ? ["--build-id", build] : []));
    this.q(slug).mkdir(`runs/${rid}`);
    this.q(slug).write(`runs/${rid}/manual.yml`, points(rows));
  }

  // ---- Phase A and the enterprise edition

  /** The req.md and prototype.html approved at Gate 2; gives the `Concept:` line task.md carries (phase-a stamp). */
  concept(rules = ["R-1"], wording = "keep the order"): string {
    this.w.write("req.md", "# Concept & requirement\nStatus: approved\n## Quy tắc (EARS)\n"
      + rules.map((r) => `- ${r} · When a list is shown, the system shall ${wording}. · nguồn: raw.md:1\n`).join(""));
    this.w.write("prototype.html", "<!doctype html><p>list</p>");
    const r = this.phaseA("stamp", this.w.dir), line = r.stdout.split("\n").find((l) => l.startsWith("Concept:"));
    if (!line) throw Error(`phase-a stamp gave no Concept line:\n${r.out}`);
    return line;
  }
  /** Writes task.md with its `Front:` line and approval. */
  front(front: "yes" | "no", approval: string, o: { brief?: string; concept?: string } = {}): void {
    let text = sub(o.brief ?? BRIEF_MD, "UI: no · Design: n/a", `UI: no · Design: n/a\nFront: ${front}`);
    text = sub(text, 'USER: "test fixture approval"', approval);
    if (front === "yes") text = sub(sub(text, "UI: no · Design: n/a", `UI: no · Design: n/a\n${o.concept ?? this.concept()}`), "AC-1 |", "AC-1 ← R-1 |");
    this.w.write("task.md", text);
  }
  /** From here on the wave commands are those of the enterprise edition, and the test writes its own plan check. */
  useEnterprise(): void {
    this.wave = path.join(ENT_SKILL, "scripts/wave.mjs");
    this.planCheck = false;
    if (!fs.existsSync(this.wave)) throw Error(`Build first: ${this.wave} is missing (npm run build)`);
  }
  /** An enterprise wave with a spec and its approved plan check. */
  enterprise(): void {
    this.useEnterprise();
    this.front("no", "LEAD auto: feature-wave");
    this.w.mkdir("review");
    this.w.write("spec.md", "# Spec\n## Change log — time · change · why\n");
    this.specAc();
    this.w.write("review/plan-r1.md", `# Plan review\nSpec: ${specSha(this.cli("check-spec"))}\n## Verdict: APPROVE\n`);
    this.w.write("GATES.md", "| Plan check | approved | solution-architect | review/plan-r1.md | 2026-12-19 |\n");
  }

  /** Fills the empty event rows of retro.md and adds lesson rows. */
  fillRetro(...lessons: string[]): void {
    const doc = this.w.read("retro.md").replace(/^(\| T-\d+ \| [^|]+)\| *\| *\| *\| *[^|]*\|$/gm,
      (_, row: string) => `${row}| order kept | order reversed | the fixture reversed it | items.py |`);
    this.w.write("retro.md", `${doc.replace(/\n+$/, "")}\n${lessons.length ? lessons.join("\n") + "\n" : ""}`);
  }
}

/** The rows of a manual.yml for the one case of `qaCase`. */
export const points = (rows: Point[]): string =>
  JSON.stringify(rows.map(([viewport, status]) => ({ tc: "TC-W-001", viewport, status, evidence: ["shot.png"] })));
/** The hash in the `Spec: …` line of check-spec. */
export const specSha = (out: string): string => { const m = /Spec: (\S+)/.exec(out); assert.ok(m, out); return m[1]!; };
export function gitIn(dir: string, ...args: string[]): void {
  const r = run("git", ["-C", dir, "-c", "user.email=t@t", "-c", "user.name=t", ...args]);
  assert.equal(r.code, 0, r.out);
}
