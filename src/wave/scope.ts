/** Git: the base of the wave, the files changed since, and which of them the plan declares or explains. */
import * as path from "node:path";
import { escape, fullmatch, search, sorted, splitlines, strip } from "../lib/py.js";
import { hashFile, layout, P, ROOT, run } from "./base.js";
import { writers } from "./touch.js";
import { children, ChildFailed, Dict, dict, errText, exists, glob, isChildError, isDir, isFile, isRefusalOrOs, loads, nameOf, parent, read, Refusal, tidy, truthy, under } from "./values.js";

const GIT_SKIP = new Set(["node_modules", "dist", "build", "venv"]);
export const isCommit = (s: unknown): boolean => fullmatch("[0-9a-f]{40,64}", String(s ?? "")) !== null;

export function gitState(repo: string): Dict {
  const ask = <T, U>(args: string[], use: (out: string) => T, none: U): T | U => {
    try { return use(run("git", "-C", repo, ...args)); } catch (e) { if (isChildError(e)) return none; throw e; }
  };
  return dict({
    base: ask(["rev-parse", "--verify", "HEAD"], (o) => strip(o), "(no commits)"),
    dirty: ask(["status", "--porcelain"], (o) => splitlines(o).length, null),
  });
}

/** Git repos one level below a wave root that is a plain folder holding several repos. */
export function childRepos(root: string): Dict {
  try { run("git", "-C", root, "rev-parse", "--show-toplevel"); return new Dict(); }
  catch (e) { if (!isChildError(e)) throw e; }
  return new Dict(children(root).filter((c) => isDir(c) && !nameOf(c).startsWith(".") && !GIT_SKIP.has(nameOf(c)) && exists(path.join(c, ".git")))
    .map((c) => [nameOf(c), gitState(c)]));
}

/** Not product code: records of the waves, and the worktrees Claude Code keeps inside the main checkout. */
const ofWave = (f: string): boolean => [".wave/", ".qa/", ".claude/worktrees/"].some((x) => f.startsWith(x));
export const repoOf = (name: string): string => (name === "." ? ROOT : under(ROOT, name));

/** The commit each repo of the wave stood at when it began. */
function basesOf(d: Dict): [string, string | null][] {
  const repos = [...d.get("repos", new Dict()) as Dict].map(([k, v]): [string, string | null] => [k, v.get("base")]);
  return repos.length || !truthy(d.get("base")) ? repos : [[".", d.at("base")]];
}
/** The text a file had when the wave began; null when it was not there, or without a git base. */
export function atBase(d: Dict, file: string): string | null {
  const [name, base] = basesOf(d).find(([n]) => n === "." || file.startsWith(n + "/")) ?? [];
  if (!name || !isCommit(base)) return null;
  try { return run("git", "-C", repoOf(name), "show", `${base}:./${name === "." ? file : file.slice(name.length + 1)}`); }
  catch (e) { if (isChildError(e)) return null; throw e; }
}

/**
 * ROOT-relative files changed since BASE in each repo (committed, staged, unstaged, untracked, not ignored).
 * null when the wave recorded no git base (plain folder); a git error with a recorded base is an error, not a pass.
 */
export function changedFiles(d: Dict): Set<string> | null {
  const bases = basesOf(d);
  if (!bases.length) return null;
  const out = new Set<string>();
  for (const [name, base] of bases) {
    if (!base || !isCommit(base)) return null;
    let raw: string;
    try {
      raw = run("git", "-C", repoOf(name), "diff", "--no-renames", "--name-only", "--relative", "-z", base, "--") + untracked(name);
    } catch (e) {
      if (!isChildError(e)) throw e;
      throw new Refusal(`Changed-file check failed in ${name} (git diff ${base.slice(0, 12)}): ${(e instanceof ChildFailed && e.stderr) || errText(e)}. ` +
        "Fix git (or the base commit) and run again");
    }
    for (const f of raw.split("\0")) {
      if (f && !ofWave(f) && !f.split("/").includes("node_modules")) out.add(name === "." ? f : `${name}/${f}`);
    }
  }
  return out;
}
const untracked = (name: string): string => run("git", "-C", repoOf(name), "ls-files", "--others", "--exclude-standard", "-z");
/** Untracked files of a repo that belong to the product. */
export const newFiles = (name: string): string[] => untracked(name).split("\0").filter((f) => f && !ofWave(f));

export function fileHash(name: string): string | null {
  const p = under(ROOT, name);
  return isFile(p) ? hashFile(p) : null;
}
export const hashes = (names: Iterable<string>): Dict => new Dict(sorted(names).map((f) => [f, fileHash(f)]));

export function declared(d: Dict): Set<string> {
  const names = new Set<string>();
  const add = (xs: Iterable<string>): void => { for (const x of xs) names.add(tidy(x)); };
  for (const st of (d.at("stages") as Dict).values()) {
    add(st.at("inputs"));
    for (const files of st.at("owners").values()) add(files);
    for (const key of st.at("screens") as string[]) { // in a 2 wave the design files live in the wave, outside the repo diff
      if (layout(path.join(ROOT, ".wave", d.at("slug"))) === "1") add([`design/ref/${key}.png`, `design/screens/${screenName(key)}.md`]);
    }
  }
  return names;
}
/** The screen of a `<name>-<width>` key. */
export const screenName = (key: string): string => (key.includes("-") ? key.slice(0, key.lastIndexOf("-")) : key);

/**
 * Changed files the wave neither declares nor explains (`wave scope`), without those that others in this folder
 * changed: close names them instead, since a shared function changed there can still break this wave. null = cannot check.
 */
export function undeclared(d: Dict, changed = changedFiles(d)): string[] | null {
  if (changed === null) return null;
  const theirs = othersFiles(d);
  const pre: Dict = d.get("preexisting", new Dict()), scope: Dict = d.get("scope", new Dict()), known = declared(d);
  const all = new Set([...changed, ...[...pre].filter(([f, h]) => fileHash(f) !== h).map(([f]) => f)]); // restored to BASE counts as a change too
  return sorted([...all].filter((f) => !known.has(f) && !theirs.has(f) && !(pre.has(f) && pre.at(f) === fileHash(f)) && !(scope.has(f) && scope.at(f).at("hash") === fileHash(f))));
}

/**
 * What `undeclared` lists, by who changed it: another session that does not work for this wave (`others`), or this wave and
 * whoever is not on record (`own`).
 */
export function unowned(d: Dict): { own: string[]; others: string[] } {
  const left = undeclared(d) ?? [], w = writers(d), slug: string = d.at("slug");
  const other = (f: string): boolean => w.of(f).length > 0 && w.of(f).every((s) => !w.waves(s).includes(slug));
  return { own: left.filter((f) => !other(f)), others: left.filter(other) };
}

/** Ledgers of every wave of the project, in order. */
export const ledgers = (): string[] => glob(path.join(ROOT, ".wave"), "*").map((p) => path.join(p, "wave.json")).filter(exists);

/** {file: wave} over the stages of the other waves in this folder; the first wave that owns a file names it. */
function ownedBy(d: Dict, wave: (o: Dict) => boolean, stage: (o: Dict, sid: string) => boolean = () => true): Map<string, string> {
  const out = new Map<string, string>();
  for (const j of ledgers()) {
    let o: Dict;
    try { o = loads(read(j)); } catch (e) { if (isRefusalOrOs(e)) continue; throw e; }
    const slug: string = o.get("slug", nameOf(parent(j)));
    if (slug === d.at("slug") || !wave(o)) continue;
    for (const [sid, st] of o.get("stages", new Dict()) as Dict) {
      if (!stage(o, sid)) continue;
      for (const files of (st.get("owners", new Dict()) as Dict).values()) for (const f of files as string[]) if (!out.has(tidy(f))) out.set(tidy(f), slug);
    }
  }
  return out;
}
const open = (o: Dict): boolean => !truthy(o.get("closed"));
const begun = (o: Dict, sid: string): boolean => truthy(o.get("closed")) || (o.get("running", []) as string[]).includes(sid)
  || ["verified", "accepted", "retries"].some((k) => (o.get(k, new Dict()) as Dict).has(sid));

/** Files of begun stages of the other waves that were at work while this one was. */
const inWork = (d: Dict): Map<string, string> => ownedBy(d, (o) => open(o) || String(o.get("closed")) >= String(d.get("started") ?? ""), begun);

/**
 * Members of an agent team can have written for this wave. Claude Code runs no hook of an agent or skill file for them, only those of settings.json (tried in 2.1.357): without the hooks `npx feature-wave --teams` adds there, touch.ts has no line of theirs.
 * Whether an `auto` builder was one depends on the session it ran in: `wave mission` notes `team` in the ledger when it hands out a member's call.
 */
function hasTeam(d: Dict): boolean {
  const modes = [...(d.at("stages") as Dict).values()].flatMap((st: Dict) => [...st.at("owners") as Dict].filter(([o]) => o !== "lead").map(([o]) => (st.get("dispatch", new Dict()) as Dict).get(o)?.get("mode") ?? "legacy"));
  return truthy(d.get("team")) || modes.some((m) => m === "team" || m === "legacy") || modes.filter((m) => m === "auto").length > 1;
}
/** The files a wave's builders name in their handoffs and task lists: what a team member says it changed. */
function named(slug: string): (file: string) => boolean {
  const w = path.join(ROOT, ".wave", slug), notes = ["handoff", "progress"].flatMap((k) => glob(P(w, k), "*.md")).map((f) => read(f)).join("\n");
  return (f) => search(String.raw`(?<![\w./-])(?:\./)?` + escape(f) + String.raw`(?![\w/-])`, notes) !== null;
}

/** Why a changed file counts as this wave's own to answer for, or null when nothing points to this wave. */
function ours(d: Dict): (file: string) => string | null {
  const w = writers(d), slug: string = d.at("slug"), at = inWork(d), team = hasTeam(d), mine = team ? named(slug) : () => false;
  const theirs = new Map([...new Set(at.values())].map((s) => [s, named(s)]));
  return (f) => {
    const owner = at.get(f);
    // a session that also works for the wave that owns the file did it there
    if (w.of(f).some((s) => w.waves(s).includes(slug) && !(owner && w.waves(s).includes(owner)))) return "written by this wave";
    if (mine(f)) return "named in a handoff of this wave";
    if (team && owner && !w.of(f).length && !theirs.get(owner)!(f)) return `in work in wave ${owner}, but no record or handoff says who changed it`;
    return null;
  };
}

/**
 * {file: wave} of what other waves of this folder worked on since this one began and this one does not declare: a file
 * in a begun stage of another wave, or one that only sessions of other waves are on record for (touch.ts). A file that
 * points to this wave (`ours`) is never among them, whoever else plans to change it. Work without a wave is not either:
 * nobody else answers for it, so it needs a reason (`wave scope`).
 */
export function othersFiles(d: Dict): Map<string, string> {
  const known = declared(d), slug: string = d.at("slug"), w = writers(d), owned = inWork(d), why = ours(d), out = new Map<string, string>();
  for (const f of new Set([...owned.keys(), ...w.files])) {
    if (known.has(f) || why(f)) continue;
    const by = w.of(f).map((s) => w.waves(s).filter((x) => x !== slug)[0]);
    if (owned.has(f)) out.set(f, owned.get(f)!);
    else if (by.length && by.every(Boolean)) out.set(f, by[0]!);
  }
  return out;
}
/** {file: wave} of files this wave and another open wave in this folder both own. */
export function sharedFiles(d: Dict): Map<string, string> {
  const mine = new Set([...(d.at("stages") as Dict).values()].flatMap((st: Dict) => [...(st.at("owners") as Dict).values()].flat().map((f) => tidy(f as string))));
  return new Map([...ownedBy(d, open)].filter(([f]) => mine.has(f)));
}
/** What the wave itself changed: declared, and not merely unfinished work it found there. */
export function ownChanges(d: Dict): string[] | null {
  const changed = changedFiles(d), pre: Dict = d.get("preexisting", new Dict()), known = declared(d);
  return changed && sorted([...changed].filter((f) => known.has(f) && !(pre.has(f) && pre.at(f) === fileHash(f))));
}

export function scopeProblem(d: Dict, left = undeclared(d)): string | null {
  if (!left?.length) return null;
  const owners = ownedBy(d, open), w = writers(d), slug: string = d.at("slug"), why = ours(d);
  const note = (f: string): string => {
    const x = why(f) ?? (owners.has(f) ? `planned by wave ${owners.get(f)}, not begun there` : w.of(f).length ? "written by a session without a wave on record" : null);
    return x ? ` (${x})` : "";
  };
  return `Changed since BASE but not declared by any stage: ${left.map((f) => f + note(f)).join(", ")}. If this wave depends on ` +
    "a file, declare it (reopen, plan --inputs) and verify again; if it is unrelated, record why: " +
    `wave scope ${slug} <file>… --reason '<why unrelated>'`;
}
