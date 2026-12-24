/** Several waves at once: together in one folder, or each in a git worktree of its own. All of them show from any checkout. */
import * as assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { BRIEF, has, lacks, node, put, type Ran, read, run, SKILL, tmp, WAVE } from "./lib.js";
import { BRIEF_MD, DEMO, gitIn, Project, SLUG } from "./wave-fixture.js";

const wave = (cwd: string, ...args: string[]): Ran => node(WAVE, args, { cwd });
const git = (dir: string, ...args: string[]): string => run("git", ["-C", dir, ...args]).stdout;

/** A repo whose owner is in the middle of something, with one worktree per name as the guide makes them. */
function repo(...names: string[]): { main: string; tree: (name: string) => string } {
  const main = path.join(tmp(), "my repo"), tree = (name: string): string => path.join(main, ".claude/worktrees", name);
  put(path.join(main, "items.py"), "items=[2,1]");
  put(path.join(main, "prices.py"), "prices=[]");
  gitIn(main, "init", "-q", "-b", "work");
  gitIn(main, "add", ".");
  gitIn(main, "commit", "-qm", "base");
  put(path.join(main, "mine.txt"), "the owner's unfinished work");
  put(path.join(main, "prices.py"), "prices=[1] # the owner's too");
  assert.equal(node(BRIEF, ["init", "first-idea"], { cwd: main }).code, 0); // hides .wave/ and the worktrees from git status
  for (const n of names) gitIn(main, "worktree", "add", "-q", tree(n), "-b", `worktree-${n}`, "HEAD");
  return { main, tree };
}
/** A wave with one started stage that owns the given files. */
function open(cwd: string, slug: string, ...files: string[]): void {
  put(path.join(cwd, `.wave/${slug}/task.md`), BRIEF_MD);
  put(path.join(cwd, `.wave/${slug}/raw.md`), "Preserve item order");
  put(path.join(cwd, `.wave/${slug}/spec.md`), "AC-1 | The items shall preserve order | verify: python3 -I check_order.py | S1 | P0\n");
  for (const args of [["init", slug], ["plan", slug, "S1", "--ac", "AC-1"], ["assign", slug, "S1", "b-api", ...files]]) {
    const r = wave(cwd, ...args);
    assert.equal(r.code, 0, r.out);
  }
}

test("two waves run side by side and the owner's checkout does not move", () => {
  const { main, tree } = repo("a", "b"), before = git(main, "status", "--porcelain");
  assert.equal(before, " M prices.py\n?? mine.txt\n");
  const a = new Project(tree("a"));
  a.init();
  a.cli("start", "S1");
  open(tree("b"), "price-list", "prices.py", "items.py");
  put(path.join(tree("b"), "prices.py"), "prices=[3]");
  put(path.join(tree("b"), "items.py"), "items=[3]");
  a.root.write("items.py", "items=[2,1] # kept");
  a.proof();

  for (const from of [main, tree("a"), tree("b")]) {
    const out = wave(from, "list", "--open").stdout;
    for (const slug of [SLUG, "price-list"]) has(out, `${slug} · open`);
    has(out, `${SLUG} and price-list both change items.py`, from);
    lacks(out, "first-idea", "an old brief in the main checkout is no open wave");
  }
  has(wave(main, "list", "--open").stdout, `wave resume price-list · in ${tree("b")}`);
  lacks(wave(tree("b"), "list", "--open").stdout, `in ${tree("b")}`);

  a.asksDone();
  a.cli("close", ...DEMO); // the other wave's prices.py is not "a changed file nobody declared"
  assert.equal(git(main, "status", "--porcelain"), before);
  assert.equal(git(main, "branch", "--show-current"), "work\n");
  assert.equal(git(main, "log", "--oneline", "--all").trim().split("\n").length, 1, "no wave needs a commit");
});

test("a closed wave leaves its records in the main checkout, before the worktree goes", () => {
  const { main, tree } = repo("a"), a = new Project(tree("a"));
  a.init();
  a.cli("start", "S1");
  a.proof();
  a.asksDone();
  put(path.join(tree("a"), ".qa", SLUG, "node_modules/x.js"), "x");
  has(a.cli("close", ...DEMO), "Records copied to");
  const copy = path.join(main, ".wave", SLUG);
  assert.equal(read(path.join(copy, "wave.json")), a.w.read("wave.json"));
  for (const gone of [".wave-lock", "work"]) assert.ok(!fs.existsSync(path.join(copy, gone)), gone);
  assert.ok(fs.existsSync(path.join(main, ".qa", SLUG)) && !fs.existsSync(path.join(main, ".qa", SLUG, "node_modules")));
  const list = wave(main, "list", "--awaiting-uat").stdout;
  assert.equal(list.split(SLUG).length - 1, 1, "once, not once per copy");
  has(list, "READY_FOR_UAT");
  has(list, `open it: ${DEMO[1]} · in ${tree("a")}`);

  a.cli("accept", "all", "--quote", "đạt"); // the copy follows
  gitIn(main, "worktree", "remove", "--force", tree("a"));
  has(read(path.join(copy, "wave.json")), "đạt");
  has(wave(main, "status", SLUG).out, SLUG);
});

test("another wave of the same name in the main checkout is not overwritten", () => {
  const { main, tree } = repo("a"), a = new Project(tree("a")), theirs = put(path.join(main, ".wave", SLUG, "wave.json"), '{"slug": "check-wave", "started": "2026-01-01"}');
  a.init();
  a.cli("start", "S1");
  a.proof();
  a.asksDone();
  has(a.cli("close", ...DEMO), "Records not copied");
  assert.equal(read(theirs), '{"slug": "check-wave", "started": "2026-01-01"}');
});

test("a command for a wave in another worktree says where it lives", () => {
  const { main, tree } = repo("b", "empty");
  open(tree("b"), "price-list", "prices.py");
  for (const from of [main, tree("empty")]) {
    const shown = wave(from, "resume", "price-list"), held = wave(from, "start", "price-list", "S1");
    assert.equal(shown.code, 0, shown.out);
    for (const out of [shown.stdout, held.stderr]) has(out, `EnterWorktree({ path: "${tree("b")}" })`);
    assert.notEqual(held.code, 0);
  }
  has(wave(main, "resume", "no-such-wave").out, "Missing wave directory");
});

test("a worktree outside the main checkout, as the desktop app may be set to, is found too", () => {
  const { main } = repo(), far = path.join(tmp(), "far away");
  gitIn(main, "worktree", "add", "-q", far, "-b", "far", "HEAD");
  open(far, "price-list", "prices.py");
  has(wave(main, "list", "--open").stdout, `price-list · open · wave resume price-list · in ${far}`);
});

test("two waves in one folder: each closes with its own files, whatever the other one is doing", () => {
  const { main } = repo(), a = new Project(main);
  open(main, "price-list", "prices.py", "new.py", "later.py"); // began first: prices.py held the owner's unfinished work
  a.init();
  a.cli("start", "S1");
  const other = (...args: string[]): Ran => wave(main, args[0]!, "price-list", ...args.slice(1));
  put(path.join(main, "prices.py"), "prices=[2]");
  a.proof();
  a.asksDone();
  has(a.refused("close", ...DEMO), "prices.py (planned by wave price-list, not begun there)"); // a plan is no proof of who changed it
  const j = path.join(main, ".wave/price-list/wave.json"), d = JSON.parse(read(j));
  put(j, JSON.stringify({ ...d, running: ["S1"] })); // the stage is in work over there
  put(path.join(main, "new.py"), "n=1");
  const diff = wave(main, "diff", SLUG);
  has(diff.stdout, "by others. Open one when this change depends on it.\n#   new.py (price-list)\n#   prices.py (price-list)\n"); // named, not shown
  for (const theirs of ["+prices=[2]", "+n=1"]) lacks(diff.stdout, theirs);
  has(diff.stderr, "2 more changed by others in this folder");
  const out = a.cli("close", ...DEMO);
  has(out, "Changed by others in this folder, left to them: new.py (price-list), prices.py (price-list)");
  put(path.join(main, "prices.py"), "prices=[2,3]"); // the other wave goes on while the person looks at this one
  has(a.cli("accept", "all", "--quote", "đạt"), "");
  has(a.cli("status"), "ACCEPTED");

  put(path.join(main, "later.py"), "l=1");
  assert.deepEqual(other("files").stdout.split("\n").filter(Boolean), ["later.py", "new.py", "prices.py"]);
  assert.equal(git(main, "branch", "--show-current"), "work\n");
});

test("files begun as direct work belong to the wave it became", () => {
  const { main } = repo(), a = new Project(main);
  a.root.write("items.py", "items=[2,1] # begun directly");
  a.w.write("task.md", a.w.read("task.md").replace("- Items are sorted in items.py:1", "- Items are sorted in items.py:1\nChanged so far: `items.py`"));
  a.init();
  assert.deepEqual(wave(main, "files", SLUG).stdout.split("\n").filter(Boolean), ["items.py"]);
});

test("a wave commits its own files out of a folder with other changes, staged ones too", () => {
  const { main } = repo(), a = new Project(main);
  a.init();
  a.cli("start", "S1");
  gitIn(main, "add", "prices.py"); // another session staged its file
  const none = wave(main, "files", SLUG);
  assert.deepEqual([none.code === 0, none.stdout], [false, ""], "an empty list would commit what is staged");
  has(none.stderr, "Nothing to commit");
  a.root.write("items.py", "items=[2,1] # kept");
  a.proof();
  a.asksDone();
  a.cli("close", ...DEMO); // the commit is offered after close
  const list = put(path.join(tmp(), "files.txt"), wave(main, "files", SLUG).stdout);
  assert.equal(read(list), "items.py\n");
  has(wave(main, "diff", SLUG).stdout, "+items=[2,1] # kept");
  gitIn(main, "--literal-pathspecs", "add", `--pathspec-from-file=${list}`);
  gitIn(main, "--literal-pathspecs", "commit", "-qm", "wave", `--pathspec-from-file=${list}`);
  assert.equal(git(main, "show", "--name-only", "--format="), "items.py\n");
  assert.equal(git(main, "status", "--porcelain"), "M  prices.py\n?? mine.txt\n");
  a.root.write("items.py", "items=[] # later");
  has(wave(main, "files", SLUG).stderr, "changed after it was closed");
});

test("a file name with brackets or a star is a name, not a pattern", () => {
  const { main } = repo(), names = ["app/[id]/page.tsx", ...(process.platform === "win32" ? [] : ["star*.py"])]; // Windows allows no star in a name
  open(main, "price-list", ...names);
  for (const f of [...names, "app/i/page.tsx", "stars.py"]) put(path.join(main, f), "x"); // the last two match as patterns
  const list = put(path.join(tmp(), "files.txt"), wave(main, "files", "price-list").stdout);
  gitIn(main, "--literal-pathspecs", "add", `--pathspec-from-file=${list}`);
  gitIn(main, "--literal-pathspecs", "commit", "-qm", "wave", `--pathspec-from-file=${list}`);
  assert.deepEqual(git(main, "show", "--name-only", "--format=").trim().split("\n").sort(), names);
});

test("who wrote a file decides whose it is; without a record it stays an open question", () => {
  const { main } = repo(), a = new Project(main);
  a.init();
  a.cli("start", "S1");
  open(main, "price-list", "prices.py");
  const j = path.join(main, ".wave/price-list/wave.json");
  put(j, JSON.stringify({ ...JSON.parse(read(j)), running: ["S1"] }));
  /** A Write as the hook sees it, then the file. */
  const write = (session: string, file: string, text = "x = 1"): void => {
    const input = JSON.stringify({ session_id: session, tool_name: "Write", tool_input: { file_path: path.join(main, file), content: text } });
    assert.equal(run("sh", [path.join(SKILL, "scripts/wave-guard.sh")], { input }).code, 0);
    put(path.join(main, file), text);
  };
  write("sess-a", `.wave/${SLUG}/note.md`);
  write("sess-b", ".wave/price-list/note.md");
  write("sess-b", "prices.py", "prices=[2]");
  write("sess-b", "helper.py");
  a.proof();
  a.asksDone();
  write("sess-c", "loose.py"); // a session without a wave
  put(path.join(main, "made.py"), "by a shell command");
  let said = a.refused("close", ...DEMO);
  has(said, "loose.py (written by a session without a wave on record), made.py.");
  for (const theirs of ["prices.py", "helper.py"]) lacks(said, theirs);
  has(wave(main, "diff", SLUG).stdout, "#   helper.py (price-list)\n#   prices.py (price-list)\n");
  a.cli("scope", "loose.py", "made.py", "--reason", "work beside this wave");

  write("sess-a", "prices.py", "prices=[9]"); // this wave reaches into the other one's file
  said = a.refused("close", ...DEMO);
  has(said, "prices.py (written by this wave)");
  has(wave(main, "diff", SLUG).stdout, "+prices=[9]", "the reviewers see it");
});

test("a team member leaves no record, so its handoff says what it changed, and a silent change is asked about", () => {
  const { main } = repo(), a = new Project(main);
  a.init();
  a.cli("assign", "S1", "b-api", "items.py", "--team");
  a.cli("start", "S1");
  open(main, "price-list", "prices.py", "rates.py", "tax.py");
  const j = path.join(main, ".wave/price-list/wave.json");
  put(j, JSON.stringify({ ...JSON.parse(read(j)), running: ["S1"] }));
  a.proof();
  a.asksDone();
  for (const f of ["prices.py", "rates.py", "tax.py"]) put(path.join(main, f), "x = 1");
  const handoff = (slug: string, text: string): string => put(path.join(main, ".wave", slug, "handoff/b-api.md"), text);
  handoff("price-list", "STATUS: IN PROGRESS\nFiles: prices.py, tax.py.");
  const mine = path.join(main, ".wave", SLUG, "handoff/b-api.md"), before = fs.existsSync(mine) ? read(mine) : "";
  handoff(SLUG, before + "\nFiles: items.py, `tax.py`");
  const said = a.refused("close", ...DEMO);
  has(said, "rates.py (in work in wave price-list, but no record or handoff says who changed it), tax.py (named in a handoff of this wave).");
  lacks(said, "prices.py"); // the other wave's handoff answers for it
  const diff = wave(main, "diff", SLUG).stdout;
  has(diff, "#   prices.py (price-list)\n");
  for (const f of ["rates.py", "tax.py"]) has(diff, `b/${f}`, "the reviewers see it");
  a.cli("scope", "rates.py", "tax.py", "--reason", "price-list made them, its session says so");
  has(a.cli("close", ...DEMO), "left to them: prices.py (price-list)");
});

test("commands that meet wait for each other; a lock of a killed command goes, a held one is named", async () => {
  const { main } = repo(), a = new Project(main), lock = path.join(main, ".wave", SLUG, ".wave-lock"), here = `${os.hostname()} ${process.platform}`;
  a.init();
  const status = (): Promise<number | null> => new Promise((done) => spawn(process.execPath, [WAVE, "status", SLUG], { cwd: main, stdio: "ignore" }).on("close", done));
  assert.deepEqual(await Promise.all(Array.from({ length: 8 }, status)), Array(8).fill(0));
  const gone = spawnSync(process.execPath, ["-e", ""]).pid;
  put(path.join(lock, "holder.json"), JSON.stringify({ pid: gone, host: here, cmd: "verify" }));
  assert.equal(await status(), 0);
  assert.deepEqual(fs.readdirSync(path.dirname(lock)).filter((f) => f.startsWith(".wave-lock")), []);
  put(path.join(lock, "holder.json"), JSON.stringify({ pid: process.pid, host: here, cmd: "verify" }));
  const held = wave(main, "status", SLUG);
  assert.notEqual(held.code, 0);
  has(held.stderr, `by \`wave verify\` (process ${process.pid}`);
  assert.ok(fs.existsSync(lock), "a lock in use stays");
});

test("a file that two open waves of one folder own is named while planning, and stops nothing", () => {
  const { main } = repo(), a = new Project(main);
  a.init();
  open(main, "price-list", "prices.py");
  lacks(wave(main, "list", "--open").stdout, "both own");
  const r = wave(main, "assign", "price-list", "S1", "b-api", "items.py", "prices.py");
  assert.equal(r.code, 0, r.out);
  has(r.stdout, `items.py (${SLUG})`);
  has(wave(main, "list", "--open").stdout, "both own items.py");
  has(a.cli("start", "S1"), "items.py (price-list)");
});

test("a wave over several repos: one folder, one worktree per repo", () => {
  const parent = tmp(), names = ["web", "api"], at = path.join(parent, ".claude/worktrees/price-list");
  for (const n of names) {
    put(path.join(parent, n, "app.py"), "x = 1");
    gitIn(path.join(parent, n), "init", "-q", "-b", "work");
    gitIn(path.join(parent, n), "add", ".");
    gitIn(path.join(parent, n), "commit", "-qm", n);
    gitIn(path.join(parent, n), "worktree", "add", "-q", path.join(at, n), "-b", "worktree-price-list", "HEAD");
  }
  open(at, "price-list", "web/app.py", "api/app.py");
  assert.deepEqual(Object.keys(JSON.parse(read(path.join(at, ".wave/price-list/wave.json"))).repos).sort(), ["api", "web"]);
  put(path.join(at, "web/app.py"), "x = 2");
  has(wave(at, "diff", "price-list").stdout, "+x = 2");
  assert.equal(wave(at, "files", "price-list", "--repo", "web").stdout, "app.py\n");
  const api = wave(at, "files", "price-list", "--repo", "api");
  assert.deepEqual([api.code === 0, api.stdout], [false, ""]);
  has(api.stderr, "Nothing to commit in api");
  has(wave(parent, "list", "--open").stdout, `price-list · open · wave resume price-list · in ${at}`);
  assert.equal(read(path.join(parent, "web/app.py")), "x = 1");
});
