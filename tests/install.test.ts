/**
 * Scenarios for dist/<edition>/install.mjs (run `npm run build` first), or for the dist folder in FW_DIST.
 * Each scenario uses a throwaway config folder and compares file trees (sha256) before and after.
 * Runs on Linux, macOS and Windows (the symlink scenario is skipped where symlinks need admin rights).
 */
import * as assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";
import { has, lacks, node, put, type Ran, read, REPO, tmp } from "./lib.js";

const DIST = process.env.FW_DIST ?? path.join(REPO, "dist");
const SOLO = path.join(DIST, "solo/install.mjs"), ENT = path.join(DIST, "enterprise/install.mjs");
const USER_TEXT = "# My rules\r\n\r\nKeep answers short.\r\n";
const MANIFEST = "feature-wave-version.json";

interface State { version: string; edition: string; files: Record<string, string>; teams?: string }
interface Settings { env?: Record<string, string>; hooks?: Record<string, { hooks: { command: string }[] }[]> }

const TMP = tmp();
/** A config folder of its own, below this file's temp folder. */
const target = (name: string): string => { const t = path.join(TMP, name); fs.mkdirSync(t); return t; };
/** Runs an installer. The target is always given and always below TMP: the real ~/.claude is never touched. */
function fw(installer: string, t: string, args: string[] = [], env: NodeJS.ProcessEnv = {}): Ran {
  assert.ok(t.startsWith(TMP + path.sep), `not a test folder: ${t}`);
  return node(installer, [...args, "--target", t], { env: { ...process.env, ...env } });
}
/** Every file below `t`, by its path with "/". */
const walk = (t: string): string[] => fs.readdirSync(t, { recursive: true, encoding: "utf8" })
  .filter((r) => fs.statSync(path.join(t, r), { throwIfNoEntry: false })?.isFile()).map((r) => r.replaceAll("\\", "/")).sort();
/** path → sha256, without the backups. */
const tree = (t: string): Record<string, string> => Object.fromEntries(walk(t).filter((r) => !r.startsWith("backups/"))
  .map((r) => [r, createHash("sha256").update(fs.readFileSync(path.join(t, r))).digest("hex")]));
const state = (t: string): State => JSON.parse(read(path.join(t, MANIFEST))) as State;
const commands = (s: Settings): string[] => Object.values(s.hooks ?? {}).flat().flatMap((g) => g.hooks.map((h) => h.command));
const exited = (r: Ran, code: number): void => assert.equal(r.code, code, r.out);
const there = (t: string, rel: string): boolean => fs.existsSync(path.join(t, rel));

/** Runs a hook command as Claude Code does. It may end without reading its input: that EPIPE is no failure (lib's run throws on it). */
function hookCommand(cmd: string, env: NodeJS.ProcessEnv): { code: number | null; stdout: string; stderr: string } {
  const r = spawnSync("sh", ["-c", cmd], { encoding: "utf8", input: "{}", env, timeout: 120_000 });
  if (r.error && (r.error as NodeJS.ErrnoException).code !== "EPIPE") throw r.error;
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

function legacy4x(t: string): void {
  const files: Record<string, string> = {
    "skills/feature-wave/scripts/fwlive.py": "old",
    "skills/feature-wave/scripts/fwgate.py": "old gate",
    "skills/feature-wave/.qa/keep.txt": "local state",
    "skills/feature-wave/.git/HEAD": "ref: refs/heads/main",
    "skills/feature-wave/my-notes.md": "mine",
    "skills/acceptance-testing/node_modules/x/i.js": "dep",
    "hooks/wave-spawn-guard.py": "old hook",
    "hooks/mine.py": "user hook",
    "fw.cmd": "old",
    "feature-wave-profiles/demo/profile.json": "{}",
    "runtime/py/python.exe": "bin",
    "packs/demo/README.md": "pack",
    [MANIFEST]: '{"package": "feature-wave", "version": "4.2.4"}',
    "settings.json": JSON.stringify({
      env: { A: "1" }, hooks: {
        UserPromptSubmit: [{ hooks: [{ type: "command", command: "C:/py/python.exe C:/Users/u/.claude/skills/feature-wave/scripts/fwgate.py" },
          { type: "command", command: "echo mine" },
          { type: "command", command: "npx tsc --noEmit fwhatever" }] }],
        PreToolUse: [{ matcher: "Agent|Task", hooks: [{ type: "command", command: "python -I hooks/wave-spawn-guard.py" }] }],
      },
    }, null, 4),
    "CLAUDE.md": "\ufeff" + USER_TEXT + "\r\n<!-- FEATURE_WAVE_WINDOWS_START -->\r\n## Feature Wave 4.2.4\r\n- dashboard\r\n"
      + "<!-- FEATURE_WAVE_WINDOWS_END -->\r\n\r\n## After\r\nMore of mine.\r\n",
  };
  for (const [rel, text] of Object.entries(files)) put(path.join(t, rel), text);
}

test("fresh install, then the same version again", async (t) => {
  const d = target("fresh");
  let r = fw(SOLO, d);
  await t.test("fresh install exits 0 and writes a manifest", () => {
    exited(r, 0);
    assert.ok(Object.keys(state(d).files).length > 50);
  });
  await t.test("fresh install creates CLAUDE.md with one managed block", () => {
    const md = read(path.join(d, "CLAUDE.md"));
    assert.equal(md.split("<!-- feature-wave:start").length - 1, 1, md);
    assert.equal(md.split("<!-- feature-wave:end -->").length - 1, 1, md);
  });
  r = fw(SOLO, d, ["check"]);
  await t.test("check is clean after install", () => {
    exited(r, 0);
    lacks(r.out, "FAIL");
  });
  await t.test("check has a row for Node, none for Python or PyYAML", () => { // new with the TypeScript scripts
    has(r.out, `Node ${process.versions.node}`);
    assert.doesNotMatch(r.out, /python|yaml/i);
  });
  const before = tree(d);
  r = fw(SOLO, d);
  await t.test("reinstall of the same version changes nothing and makes no backup", () => {
    exited(r, 0);
    has(r.out, "Already up to date");
    assert.deepEqual(tree(d), before);
    assert.equal(fs.readdirSync(path.join(d, "backups")).length, 1);
  });
});

test("your own file at a shipped path", async (t) => {
  const d = target("conflict"), own = path.join(d, "agents/code-reviewer.md");
  put(own, "my own reviewer");
  const pre = tree(d);
  let r = fw(SOLO, d);
  await t.test("refused, nothing written", () => {
    exited(r, 2);
    has(r.out, "agents/code-reviewer.md");
    assert.deepEqual(tree(d), pre);
  });
  r = fw(SOLO, d, ["--adopt"]);
  await t.test("--adopt replaces it", () => {
    exited(r, 0);
    assert.notEqual(read(own), "my own reviewer");
  });
  r = fw(SOLO, d, ["uninstall"]);
  await t.test("uninstall puts your own file back", () => {
    exited(r, 0);
    assert.equal(read(own), "my own reviewer");
    assert.deepEqual(tree(d), pre);
  });
});

test("an upgrade that ships a new path finds your own file there", async (t) => {
  const d = target("conflict-upgrade"), own = path.join(d, "agents/qa-engineer.md"), list = path.join(d, "feature-wave-version.json");
  fw(SOLO, d);
  const state = JSON.parse(read(list)); // as the version before left it: this path was not shipped yet
  delete state.files["agents/qa-engineer.md"];
  put(list, JSON.stringify(state));
  put(own, "my own tester");
  await t.test("refused, your file stays", () => {
    const r = fw(SOLO, d);
    exited(r, 2);
    has(r.out, "agents/qa-engineer.md");
    assert.equal(read(own), "my own tester");
  });
});

test("no role of ours is left behind by an upgrade", async (t) => {
  const KIT = path.dirname(SOLO), roles = JSON.parse(read(path.join(KIT, ".claude/skills/feature-wave/roles.json"))), known = read(path.join(KIT, "legacy-files.txt")).split("\n");
  const old = Object.values<any>(roles).flatMap((r) => r.was ?? []) as string[];
  assert.deepEqual(old.filter((n) => !known.includes(`agents/${n}.md`)), [], "a renamed role belongs in tools/legacy-files.txt too");
  const seeded = (name: string): string => {
    const d = target(name);
    fw(SOLO, d);
    for (const n of old) put(path.join(d, `agents/${n}.md`), `---\nname: ${n}\ndescription: 'A role of Feature Wave.'\n---\n`);
    put(path.join(d, "agents/my-agent.md"), "mine");
    return d;
  };
  const left = (d: string): string[] => fs.readdirSync(path.join(d, "agents")).filter((f) => !fs.existsSync(path.join(KIT, ".claude/agents", f))).sort();
  await t.test("with the record of the last install", () => {
    const d = seeded("old-roles"), list = path.join(d, MANIFEST), state = JSON.parse(read(list));
    for (const n of old) state.files[`agents/${n}.md`] = "0";
    put(list, JSON.stringify(state));
    exited(fw(SOLO, d), 0);
    assert.deepEqual(left(d), ["my-agent.md"]);
  });
  await t.test("without it, by the text of the file", () => {
    const d = seeded("old-roles-lost");
    fs.rmSync(path.join(d, MANIFEST));
    put(path.join(d, "agents/test-executor.md"), "my own tester");
    put(path.join(d, "agents/qa-engineer.md"), read(path.join(d, "agents/qa-engineer.md")) + "\nan older text\n");
    exited(fw(SOLO, d), 0);
    assert.deepEqual(left(d), ["my-agent.md", "test-executor.md"], "a file that is not ours stays");
    assert.ok(!read(path.join(d, "agents/qa-engineer.md")).includes("an older text"));
  });
});

test("an existing CLAUDE.md with mixed newlines", async (t) => {
  const d = target("user-md"), md = path.join(d, "CLAUDE.md");
  const orig = Buffer.from("\ufeff" + USER_TEXT + "mixed LF line\nend");
  put(md, orig);
  fw(SOLO, d);
  await t.test("keeps its BOM, every byte of user text, and its own newline style", () => {
    const raw = fs.readFileSync(md);
    assert.deepEqual(raw.subarray(0, orig.length), orig);
    has(raw.toString(), "\r\n<!-- feature-wave:end -->\r\n");
  });
  fw(SOLO, d, ["uninstall"]);
  await t.test("uninstall returns it byte for byte", () => assert.deepEqual(fs.readFileSync(md), orig));
});

test("upgrade from 4.x", async (t) => {
  const d = target("legacy");
  legacy4x(d);
  const pre = tree(d);
  let r = fw(SOLO, d, ["--dry-run"]);
  await t.test("dry run changes nothing and lists what it would remove", () => {
    exited(r, 0);
    assert.deepEqual(tree(d), pre);
    has(r.out, "remove skills/feature-wave/scripts/fwlive.py");
    has(r.out, "move 4.x fw.cmd");
  });
  r = fw(SOLO, d);
  await t.test("replaces the 4.x block in place and keeps user text", () => {
    exited(r, 0);
    const md = read(path.join(d, "CLAUDE.md")).replace(/^\ufeff/, "");
    lacks(md, "FEATURE_WAVE_WINDOWS");
    lacks(md, "dashboard");
    assert.ok(md.startsWith(USER_TEXT), md);
    has(md, "feature-wave:start");
    has(md, "## After");
    assert.ok(md.indexOf("feature-wave:start") < md.indexOf("## After"), md);
  });
  await t.test("4.x hooks removed; user hooks (even ones containing 'fw'), env and 4-space indent kept", () => {
    const raw = read(path.join(d, "settings.json")), s = JSON.parse(raw) as Settings;
    assert.deepEqual(commands(s), ["echo mine", "npx tsc --noEmit fwhatever"]);
    assert.deepEqual(s.env, { A: "1" });
    has(raw, '\n    "env"');
  });
  await t.test("4.x files moved; your notes, .git, .qa, node_modules, runtime and packs kept", () => {
    for (const rel of ["skills/feature-wave/scripts/fwlive.py", "skills/feature-wave/scripts/fwgate.py", "hooks/wave-spawn-guard.py",
      "fw.cmd", "feature-wave-profiles/demo/profile.json"]) assert.ok(!there(d, rel), `${rel} is still there\n${r.out}`);
    for (const rel of ["skills/feature-wave/.qa/keep.txt", "skills/feature-wave/.git/HEAD", "skills/feature-wave/my-notes.md",
      "skills/acceptance-testing/node_modules/x/i.js", "hooks/mine.py", "runtime/py/python.exe", "packs/demo/README.md"]) assert.ok(there(d, rel), `${rel} is gone\n${r.out}`);
    has(r.out, "left in place, not from Feature Wave: skills/feature-wave/my-notes.md");
  });
  r = fw(SOLO, d, ["restore"]);
  await t.test("restore after the upgrade returns the exact 4.x state", () => {
    exited(r, 0);
    assert.deepEqual(tree(d), pre);
  });
});

test("--keep-legacy keeps 4.x hooks AND the scripts they call", () => {
  const d = target("keep-legacy");
  legacy4x(d);
  const r = fw(SOLO, d, ["--keep-legacy"]);
  exited(r, 0);
  has(commands(JSON.parse(read(path.join(d, "settings.json"))) as Settings).join(" "), "fwgate.py");
  assert.ok(there(d, "skills/feature-wave/scripts/fwgate.py"), r.out);
  assert.ok(there(d, "hooks/wave-spawn-guard.py"), r.out);
});

test("upgrade within 5.x", async (t) => {
  const d = target("edits"), manifest = path.join(d, MANIFEST), md = path.join(d, "CLAUDE.md");
  fw(SOLO, d);
  let st = state(d);
  st.files["skills/feature-wave/obsolete.md"] = "0".repeat(64);
  put(path.join(d, "skills/feature-wave/obsolete.md"), "from an older 5.x");
  // the Python scripts of 5.5.0 and earlier
  const python = ["feature-wave/scripts/wave.py", "feature-wave/scripts/phase-a.py", "feature-wave/scripts/living-spec.py", "task-brief/scripts/brief.py", "acceptance-testing/scripts/qa.py"].map((f) => `skills/${f}`);
  for (const rel of python) {
    st.files[rel] = "0".repeat(64);
    put(path.join(d, rel), "print()\n");
  }
  put(manifest, JSON.stringify(st));
  put(path.join(d, "skills/feature-wave/front.md"), "my edit");
  let r = fw(SOLO, d);
  await t.test("removes files the new version no longer ships", () => assert.ok(!there(d, "skills/feature-wave/obsolete.md"), r.out));
  await t.test("removes the Python scripts of an older version", () => assert.deepEqual(python.filter((rel) => there(d, rel)), [], r.out)); // new with the TypeScript scripts
  await t.test("reports a hand-edited skill file", () => has(r.out, "you edited skills/feature-wave/front.md"));

  put(md, read(md).replaceAll("- Report in the conversation", "- My own line\n- Report in the conversation"));
  let pre = tree(d);
  r = fw(SOLO, d);
  await t.test("hand-edited block: refused, nothing changed", () => {
    exited(r, 2);
    has(r.out, "edited by hand");
    assert.deepEqual(tree(d), pre);
  });
  r = fw(SOLO, d, ["--force"]);
  await t.test("--force replaces a hand-edited block", () => {
    exited(r, 0);
    lacks(read(md), "My own line");
  });
  st = state(d);
  st.version = "9.0.0";
  put(manifest, JSON.stringify(st));
  pre = tree(d);
  r = fw(SOLO, d);
  await t.test("downgrade refused without --force", () => {
    exited(r, 2);
    has(r.out, "newer than this package");
    assert.deepEqual(tree(d), pre);
  });
  st.files["../outside.txt"] = "0".repeat(64);
  put(manifest, JSON.stringify(st));
  r = fw(SOLO, d, ["--force"]);
  await t.test("a manifest path outside the target is refused", () => {
    exited(r, 2);
    has(r.out, "unsafe path");
  });
});

test("broken markers: refused, nothing written", () => {
  const d = target("broken");
  put(path.join(d, "CLAUDE.md"), "x\n<!-- feature-wave:start version=5 -->\nno end\n");
  const pre = tree(d), r = fw(SOLO, d);
  exited(r, 2);
  has(r.out, "broken");
  assert.deepEqual(tree(d), pre);
});

test("the other edition", async (t) => {
  const d = target("edition");
  fw(SOLO, d);
  const pre = tree(d);
  let r = fw(ENT, d);
  await t.test("refused without --force", () => {
    exited(r, 2);
    assert.deepEqual(tree(d), pre);
  });
  r = fw(ENT, d, ["--force"]);
  await t.test("--force switches edition and leaves no file of the first one", () => {
    exited(r, 0);
    const st = state(d);
    assert.equal(st.edition, "enterprise");
    assert.deepEqual(Object.keys(tree(d)).filter((f) => /^(skills|agents)\//.test(f) && !(f in st.files)), []);
    has(read(path.join(d, "CLAUDE.md")), "enterprise edition");
    const back = target("edition-back");
    fw(ENT, back);
    const ent = Object.keys(tree(back)).filter((f) => f.startsWith("skills/"));
    exited(fw(SOLO, back, ["--force"]), 0);
    const left = tree(back), solo = state(back);
    assert.deepEqual(Object.keys(left).filter((f) => /^(skills|agents)\//.test(f) && !(f in solo.files)), []);
    assert.notDeepEqual(ent.filter((f) => !(f in left)), [], "enterprise ships no file of its own: this test proves nothing");
  });
  await t.test("enterprise prints the CLAUDE.md snippet text, not a cache path", () => {
    has(r.out, "FEATURE_WAVE_ENTERPRISE_START");
    has(r.out, "Roles: PO:");
    has(r.out, "paste the block below");
  });
});

test("uninstall and restore", async (t) => {
  const d = target("uninstall");
  put(path.join(d, "CLAUDE.md"), "mine\n");
  put(path.join(d, "packs/p/a.md"), "pack");
  const first = tree(d);
  fw(SOLO, d);
  const pre = tree(d);
  let r = fw(SOLO, d, ["uninstall"]);
  await t.test("uninstall leaves exactly what was there before install", () => {
    exited(r, 0);
    assert.deepEqual(tree(d), first);
  });
  r = fw(SOLO, d, ["restore"]);
  await t.test("restore undoes uninstall exactly", () => {
    exited(r, 0);
    assert.deepEqual(tree(d), pre);
  });
});

test("the switch for Agent Teams: only on a yes, and uninstall takes back what the installer set", async (t) => {
  const KEY = "CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS", quiet = { [KEY]: "" };
  const settings = (d: string): Settings => JSON.parse(read(path.join(d, "settings.json"))) as Settings;
  await t.test("no terminal and no flag: nothing is switched, and it says so", () => {
    const d = target("teams-none"), r = fw(SOLO, d, [], quiet);
    exited(r, 0);
    assert.ok(!there(d, "settings.json"));
    has(r.stdout, "Switch them on with --teams");
    has(fw(SOLO, d, ["check"], quiet).stdout, "WARN  Agent Teams: off");
  });
  await t.test("--teams keeps the person's settings, a later run changes nothing, uninstall leaves the rest", () => {
    const d = target("teams-set"), mine = '{\n  "env": {\n    "A": "1"\n  },\n  "model": "opus"\n}\n';
    put(path.join(d, "settings.json"), mine);
    has(fw(SOLO, d, ["--teams", "--dry-run"], quiet).stdout, "dry run: nothing changed");
    assert.equal(read(path.join(d, "settings.json")), mine);
    exited(fw(SOLO, d, ["--teams"], quiet), 0);
    const now = settings(d) as Settings & { model: string };
    assert.deepEqual([now.env, now.model, Object.keys(now.hooks!)], [{ A: "1", [KEY]: "1" }, "opus", ["PreToolUse", "TeammateIdle"]]);
    assert.equal(state(d).teams, "hooks,switch");
    has(fw(SOLO, d, ["check"], quiet).stdout, "OK    Agent Teams: on, with the hooks");
    for (const c of commands(now)) {
      const env = { ...process.env, CLAUDE_CONFIG_DIR: d };
      assert.deepEqual(hookCommand(c, env), { code: 0, stdout: "", stderr: "" });
      assert.equal(hookCommand(c, { ...env, CLAUDE_CONFIG_DIR: path.join(d, "gone") }).code, 0, "a deleted skill folder breaks nothing");
    }
    has(fw(SOLO, d, [], quiet).stdout, "Already up to date");
    assert.equal(state(d).teams, "hooks,switch", "a later run without the flag still knows who set it");
    exited(fw(SOLO, d, ["uninstall"], quiet), 0);
    assert.equal(read(path.join(d, "settings.json")), mine);
  });
  await t.test("a settings file made for the switch goes with it; a switch the person set stays", () => {
    const d = target("teams-created");
    exited(fw(SOLO, d, ["--teams"], quiet), 0);
    exited(fw(SOLO, d, ["uninstall"], quiet), 0);
    assert.ok(!there(d, "settings.json"));
    const own = target("teams-own"), text = JSON.stringify({ env: { [KEY]: "1" }, hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "echo mine" }] }] } }, null, 2) + "\n";
    put(path.join(own, "settings.json"), text);
    has(fw(SOLO, own, ["check"], quiet).stdout, "WARN  Agent Teams: on, without the hooks");
    exited(fw(SOLO, own, ["--teams"], quiet), 0);
    assert.equal(commands(settings(own)).length, 3);
    exited(fw(SOLO, own, ["uninstall"], quiet), 0);
    assert.equal(read(path.join(own, "settings.json")), text);
  });
  // `script` gives the installer a terminal; its options differ outside Linux
  await t.test("at a terminal it asks once: Enter is yes, n is remembered", { skip: process.platform !== "linux" || spawnSync("script", ["--version"]).status !== 0 }, () => {
    const ask = (d: string, answer: string): string => spawnSync("script", ["-qec", `"${process.execPath}" "${SOLO}" --target "${d}"`, "/dev/null"],
      { encoding: "utf8", input: answer, env: { ...process.env, ...quiet }, timeout: 60_000 }).stdout;
    for (const [name, answer, teams] of [["yes", "\n", "hooks,switch,file"], ["no", "n\n", "no"]] as const) {
      const d = target(`teams-ask-${name}`), first = ask(d, answer);
      assert.ok(first.indexOf("(new install)") < first.indexOf("[Y/n]"), "the plan, then the question");
      assert.equal(state(d).teams, teams);
      assert.equal(there(d, "settings.json"), name === "yes");
      lacks(ask(d, answer), "[Y/n]");
    }
  });
  await t.test("4.x hooks go in the same write, and a no is remembered", () => {
    const d = target("teams-4x");
    legacy4x(d);
    exited(fw(SOLO, d, ["--teams"], quiet), 0);
    assert.deepEqual(settings(d).env, { A: "1", [KEY]: "1" });
    lacks(commands(settings(d)).join(" "), "fwgate.py");
    const no = target("teams-no");
    exited(fw(SOLO, no, ["--no-teams"], quiet), 0);
    assert.equal(state(no).teams, "no");
    assert.ok(!there(no, "settings.json"));
  });
});

/** The lines a run says leave CLAUDE.md. */
const leaving = (r: Ran): string[] => [...r.out.matchAll(/^ {4}\| (.*)$/gm)].map((m) => m[1]!);
/** Adds a line of the user's inside the block. */
function editBlock(d: string, line = "- My own line"): void {
  const md = path.join(d, "CLAUDE.md"), was = read(md);
  put(md, was.replace(/^- Report in the conversation/m, () => line + "\n- Report in the conversation"));
  assert.notEqual(read(md), was, "the block has no line to edit: this test proves nothing");
}
/** Runs it dry, then for real: both name the lines that leave, the dry run changes nothing, the copy named at the end holds them. */
function saysWhatLeaves(installer: string, d: string, args: string[], lines: string[]): Ran {
  const pre = tree(d), was = read(path.join(d, "CLAUDE.md"));
  const dry = fw(installer, d, [...args, "--dry-run"]);
  exited(dry, 0);
  assert.deepEqual(leaving(dry), lines, dry.out);
  has(dry.out, path.join(d, "backups", "feature-wave-<time>", "files", "CLAUDE.md"));
  assert.deepEqual(tree(d), pre);
  const r = fw(installer, d, args);
  exited(r, 0);
  assert.deepEqual(leaving(r), lines, r.out);
  const copy = /^CLAUDE\.md as it was: (.+)$/m.exec(r.out)?.[1];
  assert.ok(copy, `no copy named\n${r.out}`);
  assert.equal(read(copy), was);
  return r;
}

test("no line of yours leaves CLAUDE.md in silence", async (t) => {
  const mine = ["- My own line"];
  const installed = (name: string): string => {
    const d = target(name);
    put(path.join(d, "CLAUDE.md"), "mine\n");
    exited(fw(SOLO, d), 0);
    return d;
  };
  await t.test("uninstall names the lines inside the block, a later install brings a clean block", () => {
    const d = installed("leave-uninstall");
    editBlock(d);
    saysWhatLeaves(SOLO, d, ["uninstall"], mine);
    assert.equal(read(path.join(d, "CLAUDE.md")), "mine\n");
    const r = fw(SOLO, d);
    exited(r, 0);
    assert.deepEqual(leaving(r), []);
  });
  await t.test("install without the record names them", () => {
    const d = installed("leave-no-record");
    editBlock(d);
    fs.rmSync(path.join(d, MANIFEST));
    saysWhatLeaves(SOLO, d, [], mine);
  });
  await t.test("--force for another edition names them, and not the lines of the first edition", () => {
    const d = installed("leave-force");
    editBlock(d);
    has(saysWhatLeaves(ENT, d, ["--force"], mine).out, "hand-edited block replaced");
  });
  await t.test("a record without the text of the block (6.8.0 and earlier): yours are named, and that others may be among them", () => {
    const d = installed("leave-force-old-record"), list = path.join(d, MANIFEST), st = JSON.parse(read(list));
    delete st.claude_md.block;
    put(list, JSON.stringify(st));
    editBlock(d);
    const r = fw(ENT, d, ["--force", "--dry-run"]);
    exited(r, 0);
    assert.ok(leaving(r).includes(mine[0]!), r.out);
    has(r.out, "may be among them");
  });
  await t.test("the 4.x block: every line that leaves is named", () => {
    const d = target("leave-4x");
    legacy4x(d);
    const r = saysWhatLeaves(SOLO, d, [], ["## Feature Wave 4.2.4", "- dashboard"]);
    has(r.out, "4.x block replaced");
  });
  await t.test("restore names the lines written since then, inside and outside the block", () => {
    const d = installed("leave-restore"), md = path.join(d, "CLAUDE.md");
    editBlock(d);
    put(md, read(md) + "\n- Written later\n");
    has(saysWhatLeaves(SOLO, d, ["restore"], [...mine, "- Written later"]).out, "CLAUDE.md: back to the whole file as it was");
    assert.equal(read(md), "mine\n");
  });
  await t.test("restore that removes the CLAUDE.md the install created names them", () => {
    const d = target("leave-restore-created"), md = path.join(d, "CLAUDE.md");
    fw(SOLO, d);
    put(md, read(md) + "\n- Written later\n");
    has(saysWhatLeaves(SOLO, d, ["restore"], ["- Written later"]).out, "CLAUDE.md: removed");
    assert.ok(!there(d, "CLAUDE.md"));
  });
  await t.test("restore refuses nothing new: broken markers and a broken record", () => {
    const d = installed("leave-restore-broken"), md = path.join(d, "CLAUDE.md");
    put(md, read(md).replace("<!-- feature-wave:end -->", "- Written later"));
    put(path.join(d, MANIFEST), '{"files": {"../outside.txt": "0"}}');
    const r = fw(SOLO, d, ["restore"]);
    exited(r, 0);
    assert.ok(leaving(r).includes("- Written later"), r.out);
    assert.equal(read(md), "mine\n");
  });
  await t.test("a block nobody edited goes without a list", () => {
    const d = installed("leave-nothing"), md = path.join(d, "CLAUDE.md");
    for (const [installer, args] of [[ENT, ["--force"]], [ENT, ["restore"]], [SOLO, ["uninstall"]], [SOLO, ["restore"]]] as const) {
      const r = fw(installer, d, [...args]);
      exited(r, 0);
      lacks(r.out, "leave CLAUDE.md");
      lacks(r.out, "CLAUDE.md as it was");
    }
    has(read(md), "solo edition");
  });
});

test("no skill or agent file you edited goes in silence", async (t) => {
  const front = "skills/feature-wave/front.md", role = "agents/qa-engineer.md";
  const YOURS = /^ {2}note: you edited (\S+); your copy goes to the backup$/gm, UNSURE = /^ {4}((?:skills|agents)\/\S+)$/gm;
  const named = (r: Ran, re: RegExp): string[] => [...r.out.matchAll(re)].map((m) => m[1]!).sort();
  const edited = (name: string): string => {
    const d = target(name);
    exited(fw(SOLO, d), 0);
    for (const rel of [front, role]) put(path.join(d, rel), read(path.join(d, rel)) + "\nmy edit\n");
    return d;
  };
  /** Dry, then for real: both name the files; the backup it makes holds them. Its name does not say which is the newest: a computer's clock can step back. */
  const says = (d: string, args: string[], yours: string[], unsure: string[] = []): void => {
    const pre = tree(d), backups = (): string[] => fs.existsSync(path.join(d, "backups")) ? fs.readdirSync(path.join(d, "backups")) : [], had = backups();
    const was = Object.fromEntries([...yours, ...unsure].map((rel) => [rel, read(path.join(d, rel))]));
    for (const a of [[...args, "--dry-run"], args]) {
      const r = fw(SOLO, d, a);
      exited(r, 0);
      assert.deepEqual(named(r, YOURS), [...yours].sort(), r.out);
      assert.deepEqual(named(r, UNSURE), [...unsure].sort(), r.out);
      assert.equal(r.out.includes("no record says whether they are yours"), unsure.length > 0, r.out);
      if (a.includes("--dry-run")) assert.deepEqual(tree(d), pre);
    }
    const [last] = backups().filter((n) => !had.includes(n));
    for (const [rel, text] of Object.entries(was)) assert.equal(read(path.join(d, "backups", last!, "files", rel)), text);
  };
  await t.test("uninstall names them", () => says(edited("edit-uninstall"), ["uninstall"], [front, role]));
  await t.test("restore names them", () => says(edited("edit-restore"), ["restore"], [front, role]));
  await t.test("restore names your own file at a path that an uninstall had freed", () => {
    const d = target("edit-restore-own");
    fw(SOLO, d);
    fw(SOLO, d, ["uninstall"]);
    put(path.join(d, role), "my own tester");
    says(d, ["restore"], [], [role]);
  });
  await t.test("an upgrade names an edited file that is no longer shipped", () => {
    const d = target("edit-dropped"), list = path.join(d, MANIFEST), gone = "skills/feature-wave/obsolete.md";
    fw(SOLO, d);
    const st = state(d);
    st.files[gone] = "0".repeat(64);
    put(list, JSON.stringify(st));
    put(path.join(d, gone), "from an older version, edited");
    says(d, [], [gone]);
  });
  await t.test("install without the record, same version: what differs is your edit", () => {
    const d = edited("edit-no-record");
    fs.rmSync(path.join(d, MANIFEST));
    says(d, [], [front, role]);
  });
  await t.test("install without the record over another version: names what differs, and that it cannot tell", () => {
    const d = edited("edit-no-record-older"), md = path.join(d, "CLAUDE.md");
    fs.rmSync(path.join(d, MANIFEST));
    put(md, read(md).replace(/version=\S+/, "version=6.0.0"));
    says(d, [], [], [front, role]);
  });
  await t.test("files nobody edited are not named", () => {
    const d = target("edit-none");
    fw(SOLO, d);
    for (const [installer, args] of [[ENT, ["--force"]], [ENT, ["restore"]], [SOLO, ["uninstall"]], [SOLO, ["restore"]], [ENT, ["--force"]], [SOLO, ["restore"]]] as const) {
      const r = fw(installer, d, [...args]);
      exited(r, 0);
      assert.deepEqual([...named(r, YOURS), ...named(r, UNSURE)], [], `${args.join(" ")}\n${r.out}`);
    }
  });
});

test("skills deleted by hand", async (t) => {
  const d = target("deleted-by-hand");
  const settings = '{"hooks": {"PreToolUse": [{"matcher": "Bash", "hooks": [{"type": "command", "command": "echo mine"}]}]}}';
  put(path.join(d, "CLAUDE.md"), "mine\n");
  put(path.join(d, "settings.json"), settings);
  const first = tree(d);
  fw(SOLO, d);
  await t.test("5.x writes no hook into settings.json", () => {
    assert.ok(!there(d, "hooks"));
    assert.equal(read(path.join(d, "settings.json")), settings);
  });
  fs.rmSync(path.join(d, "skills/feature-wave"), { recursive: true });
  fs.rmSync(path.join(d, "skills/task-brief"), { recursive: true });
  await t.test("the hooks in the agent files pass in silence once the skill folder is gone", () => {
    const cmds = walk(d).filter((f) => f.endsWith(".md"))
      .flatMap((f) => [...read(path.join(d, f)).split("\n---")[0]!.matchAll(/^\s+command: '(.+)'$/gm)].map((m) => m[1]!));
    assert.ok(cmds.length >= 7, `only ${cmds.length} hooks`);
    for (const cmd of new Set(cmds)) {
      const h = hookCommand(cmd, { ...process.env, CLAUDE_CONFIG_DIR: d });
      assert.deepEqual([h.code, h.stdout + h.stderr], [0, ""], cmd);
    }
  });
  let r = fw(SOLO, d, ["check"]);
  await t.test("check fails and names the missing skill files", () => {
    exited(r, 1);
    has(r.out, "missing");
    has(r.out, "skills/");
  });
  r = fw(SOLO, d, ["uninstall"]);
  await t.test("uninstall still leaves exactly what was there before install", () => {
    exited(r, 0);
    assert.deepEqual(tree(d), first);
  });
});

test("stale 4.x hooks to deleted files are removed; the user's hooks stay", () => {
  const d = target("legacy-deleted");
  legacy4x(d);
  fs.rmSync(path.join(d, "skills/feature-wave"), { recursive: true });
  fs.unlinkSync(path.join(d, "hooks/wave-spawn-guard.py"));
  const r = fw(SOLO, d);
  exited(r, 0);
  const cmds = JSON.stringify((JSON.parse(read(path.join(d, "settings.json")).replace(/^\ufeff/, "")) as Settings).hooks ?? {});
  lacks(cmds, "fwgate");
  lacks(cmds, "wave-spawn-guard");
  has(cmds, "echo mine");
});

test("a real failure inside the transaction", async (t) => {
  const d = target("rollback");
  legacy4x(d);
  const pre = tree(d);
  let r = fw(SOLO, d, [], { FW_TEST_FAIL_AFTER_WRITE: "1" });
  await t.test("failure after every write rolls back to the exact tree, no temp files", () => {
    exited(r, 1);
    has(r.out, "Rolled back");
    assert.deepEqual(tree(d), pre);
    assert.deepEqual(fs.readdirSync(d, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".fw-tmp")), []);
  });
  r = fw(SOLO, d, ["restore"]);
  await t.test("restore ignores the rolled-back run", () => {
    exited(r, 2);
    has(r.out, "No committed");
    assert.deepEqual(tree(d), pre);
  });
});

test("a symlinked CLAUDE.md (dotfiles)", async (t) => {
  const d = target("symlink"), link = path.join(d, "CLAUDE.md"), dot = put(path.join(TMP, "dotfiles-CLAUDE.md"), "dotfiles\n");
  try { fs.symlinkSync(dot, link); }
  catch { return t.skip("symlinks need admin rights here"); }
  fw(SOLO, d);
  await t.test("stays a link; the block lands in the linked file", () => {
    assert.ok(fs.lstatSync(link).isSymbolicLink());
    has(read(dot), "feature-wave:start");
  });
  fw(SOLO, d, ["uninstall"]);
  await t.test("uninstall through the link restores the linked file", () => {
    assert.ok(fs.lstatSync(link).isSymbolicLink());
    assert.equal(read(dot), "dotfiles\n");
  });
});
