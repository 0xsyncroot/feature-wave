/**
 * Rules written in the project's documents. A lead that plans to loosen one needs somebody's leave for it, and the
 * reviewers of a stage see which written lines the wave touched. What is certain blocks (a row that says CHANGED and
 * names nobody); whether a new wording is looser is a judgement, so the script only shows the lines and asks.
 */
import { cut, findall, finditer, search, splitlines, strip, sub } from "../lib/py.js";
import { P, ROOT } from "./base.js";
import { atBase, changedFiles, fileHash, othersFiles } from "./scope.js";
import { Dict, isFile, read, tidy, under } from "./values.js";

/** Documents hold rules; code and tests are what the rules are about. */
const DOCUMENT = String.raw`[\w@./-]*[\w-]\.(?:mdx?|txt|rst|adoc|ya?ml|json|proto|graphql)\b`;
/** Files of rules that hold whether or not the plan cites them. */
const ALWAYS = /(?:^|\/)(?:(?:CLAUDE|AGENTS)\.md$|\.claude\/rules\/)/;

interface Row { rule: string; source: string; how: string }
function rowsOf(plan: string): Row[] {
  const body = finditer(String.raw`^## Project rules check[^\n]*\n(.*?)(?=^## |\Z)`, sub("<!--.*?-->", "", plan, 0, "s"), "ms").map((m) => m[1]).join("\n");
  return splitlines(body).flatMap((x) => {
    const [rule, source, ...how] = sub(String.raw`^\s*\|`, "", x).split("|").map((c) => strip(c));
    return how.length && /[^\s:-]/.test(rule! + source!) ? [{ rule: rule!, source: source!, how: how.join("|") }] : [];
  });
}
const loosens = (r: Row): boolean => search(String.raw`^\W*CHANGED\b[^\w:]*:`, r.how, "i") !== null;
/** Whether the plan says that it changes a written rule. */
export const changesRule = (plan: string): Row | undefined => rowsOf(plan).find(loosens);

/** A row that changes a written rule names who asked for it: an ask, a criterion, an approved rule, or quoted words. */
export function ruleProblems(w: string, plan: string): string[] {
  const approved = ["task", "req"].map((k) => P(w, k)).filter((f) => isFile(f)).map((f) => read(f)).join("\n");
  return rowsOf(plan).filter(loosens).flatMap((r) => {
    const ids = findall(String.raw`\b(A\d+|AC-\d+|R-\d+)\b`, r.how).filter((x) => search(String.raw`\b${x}\b`, approved));
    return ids.length || search(String.raw`\b(?:USER|PO)\b[^"“|]*["“][^"”]*\w[^"”]*["”]`, r.how) ? []
      : [`the written rule "${cut(r.rule, 0, 80)}" (${r.source}) is marked CHANGED, but no ask, criterion or rule of the approved request is named for it: ` +
        'keep the rule and build to it, or ask the person and add USER "<their words>" (a LEAD decision cannot loosen a written rule)'];
  });
}

/** Documents of the project that hold rules: those the plan cites as a source, and the files of project rules among `also`. */
function ruleFiles(d: Dict, plan: string, also: Iterable<string>): Set<string> {
  const repos = [...(d.get("repos", new Dict()) as Dict).keys()] as string[];
  const cited = rowsOf(plan).flatMap((r) => findall(`(${DOCUMENT})`, r.source)).map(tidy).flatMap((f) => [f, ...repos.map((r) => `${r}/${f}`)]);
  return new Set([...cited.filter((f) => isFile(under(ROOT, f)) || atBase(d, f) !== null), ...[...also].filter((f) => ALWAYS.test(f))]);
}
const owned = (st: Dict): string[] => ([...(st.get("owners", new Dict()) as Dict).values()].flat() as string[]).map(tidy);

/** For `wave check-spec`: a stage is going to write in a document of rules, and the plan says nothing about changing one. */
export function ruleNote(d: Dict, plan: string): string | null {
  const said = rowsOf(plan).filter(loosens).map((r) => r.source).join(" "), stages = [...d.get("stages", new Dict()) as Dict] as [string, Dict][];
  const hits = stages.flatMap(([sid, st]) => { const f = owned(st), rules = ruleFiles(d, plan, f); return f.filter((x) => rules.has(x) && !said.includes(x)).map((x) => `${x} (${sid})`); });
  return hits.length ? `Note: this wave changes ${hits.join(", ")}, where the plan finds rules of the project. Describing the new behaviour there is fine. ` +
    'Loosening a rule is not a LEAD decision: keep it, or ask the person and write its row as `CHANGED: <new rule> · <A-n, AC-n, R-n or USER "words">`.' : null;
}

const lines = (text: string): string[] => splitlines(text).map((x) => strip(x)).filter((x) => /[\p{L}\p{N}]/u.test(x));
/** For the reviewers of a stage: every line of a rule document that this wave removed, reworded or added. */
export function ruleLines(w: string, d: Dict, sid: string, plan: string, most = 30): string[] {
  const changed = changedFiles(d), pre: Dict = d.get("preexisting", new Dict()), others = changed ? othersFiles(d) : new Map<string, string>();
  const elsewhere = new Set(([...d.at("stages") as Dict] as [string, Dict][]).filter(([s]) => s !== sid).flatMap(([, st]) => owned(st)));
  for (const f of owned(d.at("stages").at(sid))) elsewhere.delete(f);
  const show = (mark: string, xs: string[]): string[] => [...xs.slice(0, most).map((x) => `  ${mark}: ${cut(x, 0, 240)}`), ...(xs.length > most ? [`  and ${xs.length - most} more lines ${mark}: see the change`] : [])];
  const out = [...ruleFiles(d, plan, changed ?? [])].filter((f) => changed?.has(f) && !others.has(f) && !elsewhere.has(f) && !(pre.has(f) && pre.at(f) === fileHash(f))).sort().flatMap((f) => {
    const was = atBase(d, f);
    if (was === null) return []; // a new document loosens nothing
    const old = lines(was), now = lines(isFile(under(ROOT, f)) ? read(under(ROOT, f)) : ""), had = new Set(old), has = new Set(now);
    const gone = old.filter((x) => !has.has(x)), fresh = now.filter((x) => !had.has(x));
    return gone.length || fresh.length ? [f, ...show("gone", gone), ...show("new", fresh)] : [];
  });
  return out.length ? ["Lines this wave changed in documents that hold rules of the project:", ...out,
    `For each: is a written rule now looser, by a line that is gone, reworded or added as an exception? Then name the ask, criterion or quoted words of the person in ${P(w, "task")} that allow it. ` +
    "Nobody allowed it: P1, also when the plan has it as a LEAD decision; the fix is to put the rule back and build to it, or to ask the person. A description of the new behaviour, or a correction that keeps the meaning, is no finding."] : [];
}
