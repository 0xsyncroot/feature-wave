/** Several waves at once, in one folder or in worktrees. This file only looks at the checkouts: git and Claude Code make and remove them. */
import * as fs from "node:fs";
import * as path from "node:path";
import { print, splitlines } from "../lib/py.js";
import { ROOT, run, setRoot } from "./base.js";
import { changedFiles, fileHash, ledgers, sharedFiles } from "./scope.js";
import { children, type Dict, errText, exists, isChildError, isDir, isFile, isRefusalOrOs, loads, nameOf, parent, parents, read, realpath, truthy, unique } from "./values.js";

/** Where Claude Code keeps the worktrees of a repo: inside its main checkout. */
const TREES = path.join(".claude", "worktrees");

/** From a folder up, to the top of the worktree it is in: the main checkout around that worktree has other waves. */
export function upwards(from: string): string[] {
  const up = [from, ...parents(from)], edge = up.findIndex((p) => parent(p).endsWith(path.sep + TREES));
  return edge < 0 ? up : up.slice(0, edge + 1);
}

/** The worktrees git knows, the main checkout first; none in a plain folder or without git. */
function known(): string[] {
  try {
    return splitlines(run("git", "-C", ROOT, "worktree", "list", "--porcelain")).filter((l) => l.startsWith("worktree "))
      .map((l) => l.slice("worktree ".length)).filter(isDir).map(realpath);
  } catch (e) { if (isChildError(e) || isRefusalOrOs(e)) return []; throw e; }
}
/** The checkout the person works in. */
export function home(): string {
  const at = ROOT.lastIndexOf(path.sep + TREES + path.sep);
  return at > 0 ? ROOT.slice(0, at) : known()[0] ?? ROOT;
}
/** Every checkout of this project that holds waves; the worktrees first, so a wave is read where its code is. */
export function checkouts(): string[] {
  const main = home(), dir = path.join(main, TREES);
  return unique([...(isDir(dir) ? children(dir) : []), ...known().filter((p) => p !== main), ...(ROOT === main ? [] : [ROOT]), main])
    .filter((p) => isDir(path.join(p, ".wave")));
}
/** The other checkout a wave lives in, or null. */
export const elsewhere = (slug: string): string | null => checkouts().find((p) => p !== ROOT && isDir(path.join(p, ".wave", slug))) ?? null;

/** Files that two open waves both change (each in its worktree) or both own (in one folder). */
export function overlaps(): string[] {
  const back = ROOT, open: { slug: string; at: string; files: Set<string>; shared: Map<string, string> }[] = [], out: string[] = [];
  try {
    for (const at of checkouts()) {
      setRoot(at);
      for (const j of ledgers()) {
        try {
          const d: Dict = loads(read(j)), pre: Dict | null = d.get("preexisting");
          if (truthy(d.get("closed")) || open.some((x) => x.slug === d.at("slug"))) continue;
          open.push({ slug: d.at("slug"), at, files: new Set([...(changedFiles(d) ?? [])].filter((f) => !pre?.has(f) || pre.at(f) !== fileHash(f))), shared: sharedFiles(d) });
        } catch (e) { if (!isRefusalOrOs(e)) throw e; } // an unreadable ledger is named by the list itself
      }
    }
  } finally { setRoot(back); }
  open.forEach((a, i) => open.slice(i + 1).forEach((b) => {
    const here = a.at === b.at, both = (here ? [...a.shared].filter(([, o]) => o === b.slug).map(([f]) => f) : [...a.files].filter((f) => b.files.has(f))).sort();
    if (both.length) out.push(`${a.slug} and ${b.slug} both ${here ? "own" : "change"} ${both.slice(0, 5).join(", ")}${both.length > 5 ? ` and ${both.length - 5} more` : ""}`);
  }));
  return out;
}

/**
 * A closed wave leaves a copy of its records in the main checkout. Git does not count ignored files, so removing a
 * worktree, or archiving its session, deletes .wave/ and .qa/ without a word.
 */
export function copyHome(w: string): void {
  const main = home(), slug = nameOf(w), to = path.join(main, ".wave", slug);
  if (main === ROOT || !(exists(path.join(main, ".git")) || ROOT.startsWith(path.join(main, TREES) + path.sep))) return;
  try {
    if (exists(to)) {
      const theirs = path.join(to, "wave.json");
      if (!isFile(theirs) || loads(read(theirs)).get("started") !== loads(read(path.join(w, "wave.json"))).get("started")) {
        return print(`Records not copied: ${to} is another wave. Copy ${w} yourself before this worktree goes.`);
      }
    }
    const copy = (from: string, dest: string, skip: string[]): void => {
      if (isDir(from)) fs.cpSync(from, dest, { recursive: true, filter: (p) => !skip.includes(path.relative(from, p)) && nameOf(p) !== "node_modules" });
    };
    copy(w, to, ["work", ".wave-lock"]);
    copy(path.join(ROOT, ".qa", slug), path.join(main, ".qa", slug), ["probes"]);
    print(`Records copied to ${to}: this worktree can go once its changes are where the person wants them.`);
  } catch (e) {
    if (!isRefusalOrOs(e)) throw e;
    print(`Records not copied to ${to} (${errText(e)}). Copy them before this worktree goes.`);
  }
}
