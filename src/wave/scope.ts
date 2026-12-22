/** Git: the base of the wave, the files changed since, and which of them the plan declares or explains. */
import * as path from "node:path";
import { fullmatch, sorted, splitlines, strip } from "../lib/py.js";
import { hashFile, layout, ROOT, run } from "./base.js";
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

const ofWave = (f: string): boolean => f.startsWith(".wave/") || f.startsWith(".qa/");
export const repoOf = (name: string): string => (name === "." ? ROOT : under(ROOT, name));

/**
 * ROOT-relative files changed since BASE in each repo (committed, staged, unstaged, untracked, not ignored).
 * null when the wave recorded no git base (plain folder); a git error with a recorded base is an error, not a pass.
 */
export function changedFiles(d: Dict): Set<string> | null {
  let bases: [string, string | null][] = [...d.get("repos", new Dict()) as Dict].map(([k, v]) => [k, v.get("base")]);
  if (!bases.length && truthy(d.get("base"))) bases = [[".", d.at("base")]];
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
 * Changed files the wave neither declares nor explains (`wave scope`). Another wave owning a file is a hint,
 * not an exemption: a shared function it changed can still break this wave. null = cannot check.
 */
export function undeclared(d: Dict, changed = changedFiles(d)): string[] | null {
  if (changed === null) return null;
  const pre: Dict = d.get("preexisting", new Dict()), scope: Dict = d.get("scope", new Dict()), known = declared(d);
  const all = new Set([...changed, ...[...pre].filter(([f, h]) => fileHash(f) !== h).map(([f]) => f)]); // restored to BASE counts as a change too
  return sorted([...all].filter((f) => !known.has(f) && !(pre.has(f) && pre.at(f) === fileHash(f)) && !(scope.has(f) && scope.at(f).at("hash") === fileHash(f))));
}

/** Ledgers of every wave of the project, in order. */
export const ledgers = (): string[] => glob(path.join(ROOT, ".wave"), "*").map((p) => path.join(p, "wave.json")).filter(exists);

function otherOwners(): Map<string, string> {
  const out = new Map<string, string>();
  for (const j of ledgers()) {
    let o: Dict;
    try { o = loads(read(j)); } catch (e) { if (isRefusalOrOs(e)) continue; throw e; }
    if (truthy(o.get("closed"))) continue;
    for (const st of (o.get("stages", new Dict()) as Dict).values()) {
      for (const files of (st.get("owners", new Dict()) as Dict).values()) {
        for (const f of files as string[]) if (!out.has(tidy(f))) out.set(tidy(f), o.get("slug", nameOf(parent(j))));
      }
    }
  }
  return out;
}

export function scopeProblem(d: Dict, left = undeclared(d)): string | null {
  if (!left?.length) return null;
  const owners = otherOwners(), slug: string = d.at("slug");
  const names = left.slice(0, 10).map((f) => f + ((owners.get(f) ?? slug) !== slug ? ` (owned by wave ${owners.get(f)})` : "")).join(", ");
  return `Changed since BASE but not declared by any stage: ${names}${left.length > 10 ? " …" : ""}. If this wave depends on ` +
    "a file, declare it (reopen, plan --inputs) and verify again; if it is unrelated, record why: " +
    `wave scope ${slug} <file>… --reason '<why unrelated>'`;
}
