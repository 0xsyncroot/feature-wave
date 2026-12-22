/**
 * Builds dist/<edition>/ from base (build machinery) + core (Phase A) + editions/<edition>, with the scripts of src/ bundled.
 *   npx tsx tools/build.ts [solo|enterprise …]   (default: both)
 * Then run tools/lint.ts on each result. Output: dist/<edition>/ and dist/feature-wave-<version>-<edition>.zip
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateRawSync } from "node:zlib";
import { posix, readText, sorted, walk, writeText } from "../src/lib/py.js";
import { bundle } from "./bundle.js";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export type Edition = "solo" | "enterprise";
export const VERSION = (JSON.parse(readText(path.join(ROOT, "package.json"))) as { version: string }).version;

const files = (dir: string): string[] => sorted(walk(dir).filter((f) => fs.statSync(f).isFile()), posix);
const fail = (m: string): never => { throw Error(m); };

function overlay(src: string, dst: string): void {
  for (const f of files(src)) {
    const out = path.join(dst, path.relative(src, f));
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.copyFileSync(f, out);
    fs.chmodSync(out, fs.statSync(f).mode);
  }
}

/** Private history from the author's machine must not ship to other organisations. */
const DROP = ["skills/feature-wave/evals", "skills/task-brief/evals", "skills/acceptance-testing/evals"];
const SCRUB: Record<string, [RegExp, string][]> = {
  "skills/feature-wave/team-protocol.md": [[/^Distilled from real team runs \([^)]*\)\./gm, "Distilled from real multi-agent team runs."]],
  "skills/feature-wave/design-gate.md": [
    [/^Why: the user's verdicts on UI waves[^\n]*/gm, "Why: approved designs were often built differently, because no one exported them as images, builders re-interpreted a text design, the visual audit checked rules instead of likeness, and tests used short fixtures. This gate makes the approved design a contract with images and checks the build against them, screen by screen, on real data."],
    [/\(e\.g\. Fable\)/gm, ""],
  ],
  "skills/task-brief/SKILL.md": [[/^Why this exists \(measured on this machine, 2026-11\):[^\n]*/gm, "Why this exists: short multi-ask requests with vague quality words and no thresholds led to misread premises and expensive rework; single-file bugs went through full agent teams."]],
};

function sanitize(payload: string): void {
  for (const rel of DROP) fs.rmSync(path.join(payload, rel), { recursive: true, force: true });
  for (const [rel, rules] of Object.entries(SCRUB)) {
    const f = path.join(payload, rel);
    let text = readText(f);
    for (const [pat, by] of rules) {
      if (text.search(pat) < 0) fail(`sanitize: pattern not found in ${rel}: ${pat.source}`);
      text = text.replace(pat, () => by);
    }
    writeText(f, text);
  }
}

const OTHER_NAME: Record<Edition, RegExp> = { solo: /\benterprise\b/i, enterprise: /(?<!--)\bsolo\b/i };

/** Resolves {{solo:…}} and {{enterprise:…}}; text for the other edition may not stay in the payload. */
function splitEditions(payload: string, edition: Edition): void {
  const leaks: string[] = [];
  for (const f of files(payload).filter((x) => x.endsWith(".md"))) {
    const rel = posix(path.relative(payload, f));
    const tagged = (t: string): boolean => t.includes("{{solo:") || t.includes("{{enterprise:");
    let t = readText(f);
    if (tagged(t)) {
      const out: string[] = [];
      for (const line of t.split("\n")) {
        const now = line.replace(/\{\{(solo|enterprise):(.*?)\}\}/g, (_, e: string, x: string) => (e === edition ? x : ""));
        if (now.trim() || !line.trim()) out.push(now); // a line that held only the other edition's text goes away
      }
      t = out.join("\n");
      writeText(f, t);
    }
    if (tagged(t)) leaks.push(`${rel}: unclosed edition tag`);
    if (!rel.includes("/evals/")) t.split("\n").forEach((line, i) => { if (OTHER_NAME[edition].test(line)) leaks.push(`${rel}:${i + 1}: ${line.trim().slice(0, 100)}`); });
  }
  if (leaks.length) fail(`build ${edition}: text for the other edition left in the payload:\n  ${leaks.join("\n  ")}`);
}

/** A plain zip: deflate, UTF-8 names, one fixed date so the same files give the same archive. */
export function zip(entries: [string, Buffer][]): Buffer {
  const parts: Buffer[] = [], dir: Buffer[] = [];
  let at = 0;
  for (const [name, data] of entries) {
    const n = Buffer.from(name), z = deflateRawSync(data);
    const h = Buffer.alloc(26);
    h.writeUInt16LE(20, 0); h.writeUInt16LE(0x0800, 2); h.writeUInt16LE(8, 4); h.writeUInt16LE(0, 6); h.writeUInt16LE(0x5c21, 8);
    h.writeUInt32LE(crc32(data), 10); h.writeUInt32LE(z.length, 14); h.writeUInt32LE(data.length, 18); h.writeUInt16LE(n.length, 22);
    parts.push(Buffer.from("PK\x03\x04", "latin1"), h, n, z);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE((0o100644 << 16) >>> 0, 6); tail.writeUInt32LE(at, 10);
    dir.push(Buffer.from("PK\x01\x02\x14\x03", "latin1"), h, tail, n);
    at += 30 + n.length + z.length;
  }
  const d = Buffer.concat(dir), end = Buffer.alloc(22);
  end.write("PK\x05\x06", "latin1");
  end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(d.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, d, end]);
}

export async function build(edition: Edition): Promise<string> {
  const out = path.join(ROOT, "dist", edition), payload = path.join(out, ".claude");
  fs.rmSync(out, { recursive: true, force: true });
  const seen = new Set<string>();
  for (const layer of ["base", "core"]) { // an edition may override a file on purpose; base and core may not (5.0 shipped a stale copy)
    for (const f of files(path.join(ROOT, layer))) {
      const rel = posix(path.relative(path.join(ROOT, layer), f));
      if (seen.has(rel)) fail(`build: ${rel} exists in base/ and core/; keep one source`);
      seen.add(rel);
    }
  }
  for (const layer of ["base", "core", path.join("editions", edition)]) overlay(path.join(ROOT, layer), payload);
  await bundle(payload, edition);
  await bundle(out, edition, ["install"]);
  splitEditions(payload, edition);
  if (edition === "enterprise") sanitize(payload);
  for (const name of ["CLAUDE-snippet.md", "claude-block.md"]) { // installer inputs, not files for ~/.claude
    if (fs.existsSync(path.join(payload, name))) fs.renameSync(path.join(payload, name), path.join(out, name));
  }
  if (!fs.existsSync(path.join(out, "claude-block.md"))) fail(`build: editions/${edition}/claude-block.md missing`);
  fs.copyFileSync(path.join(ROOT, "tools/legacy-files.txt"), path.join(out, "legacy-files.txt"));
  fs.copyFileSync(path.join(ROOT, "README.md"), path.join(out, "README.md"));
  writeText(path.join(out, "VERSION"), `feature-wave ${VERSION} ${edition}\n`);
  const name = `feature-wave-${VERSION}-${edition}`;
  fs.writeFileSync(path.join(ROOT, "dist", name + ".zip"), zip(files(out).map((f) => [`${name}/${posix(path.relative(out, f))}`, fs.readFileSync(f)])));
  console.log(`built ${out} and ${name}.zip`);
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const asked = process.argv.slice(2);
  try { for (const ed of asked.length ? asked : ["enterprise", "solo"]) await build(ed as Edition); }
  catch (e) { console.error((e as Error).message); process.exitCode = 1; }
}
