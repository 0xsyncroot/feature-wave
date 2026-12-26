/**
 * Maintainer lint for a built edition (not installed).
 *   1. No product or domain words in shared skill files (product knowledge belongs in packs).
 *   2. Line budgets for the Phase A files and SKILL.md.
 *   3. Every relative Markdown link in feature-wave/*.md and task-brief/SKILL.md resolves.
 *   4. gates.md declares the expected edition.
 *   5. Nothing in the payload needs Python, and every script a guide names exists.
 *   6. No Python file or pytest in what a person reads: the start pages, docs/guide, the pictures, the skill texts (the scripts are TypeScript).
 *   7. No private name in either edition, nor in any file git tracks (the repository is public).
 * Usage: npx tsx tools/lint.ts dist/solo/.claude solo
 */
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { posix, re, readText, walk } from "../src/lib/py.js";

const DOMAIN = re(String.raw`\b(payroll|salary|excel|bảng lương|tiền lương|thực lĩnh|phụ cấp)\b`, "i");
// Optional local list of private product and project names (one per line, git-ignored): tools/private-terms.txt
const TERMS = path.join(path.dirname(fileURLToPath(import.meta.url)), "private-terms.txt");
const PRIVATE = fs.existsSync(TERMS) ? readText(TERMS).split("\n").map((t) => t.trim()).filter((t) => t && !t.startsWith("#")) : [];
const BUDGET: Record<string, number> = { "SKILL.md": 92, "front.md": 130, "prototype.md": 45, "prototype-use.md": 40, "prototype-canvas.md": 30, "packs.md": 50, "gates.md": 80, "clarify.md": 45, "from-existing.md": 85 };
// Files carried from the 3.x base keep their own history; only the files written for Phase A must be free of domain words.
const PHASE_A = [
  "SKILL.md", "front.md", "prototype.md", "prototype-use.md", "prototype-canvas.md", "packs.md", "gates.md", "design-gate.md", "ask-sources.md", "clarify.md", "from-existing.md",
  "templates/needs.md", "templates/intent.md", "templates/req.md", "templates/decisions.md", "templates/prototype-shell.html", "templates/kit-runtime.js",
  "scripts/proto-check.mjs", "scripts/proto-kit.mjs", "scripts/proto-walk.mjs", "scripts/proto-draft.mjs", "scripts/proto-canvas.mjs", "scripts/req-read.mjs",
  "default-ui/tokens.css", "default-ui/components.css", "default-ui/components.md", "default-ui/STANDARD.md", "default-ui/fonts.css", "default-ui/fonts/OFL.txt",
  "default-ui/icons/icons.json", "default-ui/icons/LICENSE.txt", "scripts/default-ui.mjs", "scripts/wave-guard.sh",
];

/** Examples and pictures that still show a Python file or pytest. A bare `.py` in a list of file types is fine. */
function pythonShown(root: string): string[] {
  const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  const files = [...["README.md", "README.vi.md", "SOLO.md", "REFERENCE.md"].map((f) => path.join(repo, f)), ...walk(path.join(repo, "docs/guide")), ...walk(path.join(repo, "docs/images")), ...walk(root)];
  return files.filter((f) => /\.(md|svg)$/.test(f)).flatMap((f) => readText(f).split("\n").flatMap((line, i) =>
    (/[\w-]\.py\b|\bpytest\b/.test(line) ? [`Python shown in ${posix(path.relative(repo, f))}:${i + 1}: ${/.{0,30}(?:\.py\b|\bpytest\b)/.exec(line)![0]}`] : [])));
}

/** Words of rules that are gone. Each came back once in some guide that nobody had updated. */
const GONE: [RegExp, string][] = [
  [/Every ĐOÁN and every CHƯA HIỂU has its question|guess without a question/i, "a guess with a reason is an assumption on the page; only what nothing points to is asked, front.md A3"],
  [/one question at a time|từng câu một/i, "independent questions go out together"],
  [/You stop at \d+ turns/, "builders have no turn limit"],
  [/explicit `--team`/, "whoever builds is a team member by default"],
  [/[Tt]wo or more builders (?:at work )?(?:are|form) an agent team|one builder is an ordinary subagent/, "whoever builds or tests is a team member, also a builder alone"],
  [/^maxTurns:|researchers_max|workflow_min_items|est\. turns|SIZE-WAIVER/, "no limit on turns or on the number of agents: the lead steers (autonomous.md)"],
  [/model: "sonnet"/, "agents run on the session model unless the person asks for another"],
  [/install\.cmd/, "there is no such file"],
  [/detached trial tree/, "a trial builds in a worktree (side-by-side.md)"],
  [/`wave ask\b|worktree\.md/, "removed in 6.5.0"],
  [/(?:by|the) agent team (?:checks|reviews|audits)|(?:done|checked) by the agent team/, "those who judge are independent agents, never the team that builds"],
  [/(?<![\w-])(?:brief-judge|intent-reviewer|ui-ux-designer|performance-engineer|database-engineer|game-developer|wave-(?:critic|researcher|builder|design-reviewer|auditor)|test-(?:designer|executor|reviewer))(?![\w-])/, "renamed or merged into another role (`was` in roles.json)"],
  [/reviewed on (?:the current|this) set|until (?:its|the) cases are (?:ready and )?reviewed|T1 design \+ T2 review|→ reviewer approves/, "a review of the test cases is asked for, never required (process.md T2)"],
  [/one-off scripts go in `work/, "scripts go to .qa/<slug>/probes/"],
];
export function goneRules(files: string[], name: (f: string) => string): string[] {
  return files.flatMap((f) => readText(f).split("\n").flatMap((l, i) => GONE.filter(([re]) => re.test(l)).map(([re, why]) => `old rule in ${name(f)}:${i + 1}: "${re.exec(l)![0]}" (${why})`)));
}

export function lint(root: string, edition: string): string[] {
  const errs: string[] = [];
  const fw = path.join(root, "skills/feature-wave");
  const lower = PRIVATE.map((t) => t.toLowerCase());
  const privateIn = (line: string): boolean => { const l = line.toLowerCase(); return lower.some((t) => l.includes(t)); };
  const all = walk(root).filter((f) => fs.statSync(f).isFile() && !posix(f).includes("/evals/"));
  const rel = (f: string): string => posix(path.relative(root, f));

  for (const name of PHASE_A) {
    const p = path.join(fw, name);
    if (!fs.existsSync(p)) { errs.push(`missing ${p}`); continue; }
    readText(p).split("\n").forEach((line, i) => { if (DOMAIN.test(line) || privateIn(line)) errs.push(`domain word in ${name}:${i + 1}: ${line.trim().slice(0, 80)}`); });
  }
  for (const [name, limit] of Object.entries(BUDGET)) {
    const p = path.join(fw, name);
    const n = fs.existsSync(p) ? readText(p).split("\n").filter((l) => l.trim()).length : 0;
    if (n > limit) errs.push(`${name}: ${n} non-empty lines > budget ${limit}`);
  }
  for (const p of [...fs.readdirSync(fw).filter((f) => f.endsWith(".md")).map((f) => path.join(fw, f)), path.join(root, "skills/task-brief/SKILL.md")]) {
    for (const [, target] of readText(p).matchAll(/\]\(([^)#\s]+)\)/g)) {
      if (target!.includes("://") || target!.startsWith("${")) continue;
      if (!fs.existsSync(path.join(path.dirname(p), target!))) errs.push(`broken link in ${path.basename(p)}: ${target}`);
    }
  }
  const text = all.filter((f) => /\.(md|json|sh|mjs|cjs|js|yml|txt|html)$/.test(f));
  {
    for (const f of text) readText(f).split("\n").forEach((line, i) => { if (/\/root\/|\/home\/[a-z]/i.test(line) || privateIn(line)) errs.push(`private reference ${rel(f)}:${i + 1}: ${line.trim().slice(0, 70)}`); });
  }
  const scripts = new Set(all.filter((f) => /\/scripts\//.test(posix(f))).map((f) => path.basename(f)));
  for (const f of all) if (f.endsWith(".py") || (!path.extname(f) && fs.readFileSync(f).subarray(0, 60).includes("python"))) errs.push(`Python file in the payload: ${rel(f)}`);
  for (const f of text) {
    readText(f).split("\n").forEach((line, i) => {
      if (/python3? -|\b(phase-a|living-spec|brief|qa|wave-cost)\.py\b|scripts\/wave(?![\w.-])|PyYAML/.test(line)) errs.push(`old Python call in ${rel(f)}:${i + 1}: ${line.trim().slice(0, 90)}`);
      if (f.endsWith(".md")) for (const [, s] of line.matchAll(/\/scripts\/([\w-]+\.(?:mjs|sh))/g)) if (!scripts.has(s!)) errs.push(`no such script in ${rel(f)}:${i + 1}: ${s}`);
    });
  }
  const gates = path.join(fw, "gates.md");
  if (!fs.existsSync(gates) || !readText(gates).includes(`Edition: **${edition}**`)) errs.push(`gates.md is not the ${edition} edition`);
  const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), shown = [...["README.md", "README.vi.md", "SOLO.md"].map((f) => path.join(repo, f)), ...walk(path.join(repo, "docs/guide"))];
  errs.push(...pythonShown(root), ...privateTracked(), ...goneRules([...text.filter((f) => !f.endsWith("roles.json")), ...shown.filter((f) => f.endsWith(".md"))], (f) => posix(path.relative(repo, f))));
  return errs;
}

/** Names of the owner's other projects in files that git publishes. Needs the local word list; without it nothing is checked. */
function privateTracked(): string[] {
  if (!PRIVATE.length) return [];
  const home = path.dirname(path.dirname(fileURLToPath(import.meta.url))), r = spawnSync("git", ["-C", home, "ls-files", "-z"], { encoding: "utf8" });
  if (r.status !== 0) return [];
  return r.stdout.split("\0").filter((f) => f && fs.existsSync(path.join(home, f))).flatMap((f) => {
    const t = fs.readFileSync(path.join(home, f), "utf8").toLowerCase();
    return PRIVATE.filter((w) => t.includes(w.toLowerCase())).map((w) => `private name in a public file: ${f} (${w})`);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [root, edition] = process.argv.slice(2) as [string, string];
  const errs = lint(path.resolve(root), edition);
  for (const e of errs) console.log("ERROR", e);
  console.log(`lint ${edition}: ${errs.length ? "FAIL" : "PASS"} (${errs.length} errors)`);
  process.exitCode = errs.length ? 1 : 0;
}
