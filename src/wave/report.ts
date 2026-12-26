/** What a person reads: the state of the wave, the summary in STATUS.md, the close report; and the save after every command. */
import * as path from "node:path";
import { cut, finditer, match, print, rstrip, search, sorted, str, sub, words } from "../lib/py.js";
import { auto, finished, jobOf, L, layout, now, P, POL, ROLES, save, tiered, v2 } from "./base.js";
import { chained, traceBaseline, traceNew } from "./chain.js";
import { qaFailedSince, stillNotRun } from "./qa.js";
import { explains, retroLive, retroTables } from "./retro.js";
import { standing } from "./resume.js";
import { indexWrite } from "./rounds.js";
import { fileHash } from "./scope.js";
import { buildId, fresh, phases, ready, stagesOf, strategy } from "./stages.js";
import { testDesign } from "./tester.js";
import { Dict, dict, dumps, errText, fixed3, Float, floatText, glob, isFile, isRefusalOrOs, num, read, Refusal, stem, textOf, truthy } from "./values.js";

/** Files a delivery explained at close that changed since. */
export const movedSince = (d: Dict): string[] => [...d.get("explained", new Dict()) as Dict].filter(([f, h]) => fileHash(f) !== h).map(([f]) => f);

/** Derived, never stored: OPEN · READY_FOR_UAT · VERIFIED · limits … · ACCEPTED (by a person, on this build). */
export function uatState(d: Dict, w: string): string {
  if (!truthy(d.get("closed"))) return "OPEN · not closed, nothing to test yet";
  const build = d.get("build_id"), stale = "STALE · the delivered build changed: return, verify and close again";
  try { if (buildId(w, d) !== build || movedSince(d).length) return stale; }
  catch (e) { if (e instanceof Refusal) return stale; throw e; }
  let bad: string[];
  try { bad = qaFailedSince(d); } catch (e) { if (!(e instanceof Refusal)) throw e; bad = [cut(e.message, 0, 80)]; }
  if (bad.length) return "STALE · QA failed after close (" + bad.slice(0, 3).join(", ") + "): return the wave, fix, verify and close again";
  const round = d.get("handoffs", []).length;
  if ((d.get("acceptances", []) as Dict[]).some((x) => x.get("build_id") === build && !truthy(x.get("history")) && x.get("round", 0) === round)) return "ACCEPTED";
  const u: Dict = d.get("uat") ?? new Dict(), verified: Dict = d.at("verified");
  if (truthy(u.get("none"))) return "CLOSED · UAT n/a: " + u.at("none");
  const lim = [...verified].filter(([, v]) => v.get("level", 3) < 3).map(([sid, v]) => `${sid} P0 at E${v.at("level")}`);
  for (const [sid, st] of stagesOf(d)) if (truthy(st.get("limit")) && verified.get(sid, new Dict()).get("level", 0) < 3) lim.push(`${sid}: ${st.at("limit")}`);
  const off = stillNotRun(d).length;
  if (off) lim.push(`${off} test case(s) not run here`);
  if (d.get("scope_check") === "unavailable") lim.push("changed-file check unavailable (no git)");
  if (v2(d) && !truthy(u.get("demo"))) lim.push("no way to open the build for UAT (close --demo)");
  return lim.length ? "VERIFIED · limits: " + lim.join("; ") : "READY_FOR_UAT";
}

export function nextActions(w: string, d: Dict): Dict[] {
  if (truthy(d.get("closed"))) return [dict({ action: "closed", released: truthy(d.get("released")) })];
  if (!stagesOf(d).size) return [dict({ action: "plan" })];
  const result: Dict[] = [];
  for (const [sid, st] of stagesOf(d)) {
    try {
      if (d.at("verified").has(sid)) {
        fresh(w, d, sid);
        if (!finished(d).has(sid)) result.push(dict({ stage: sid, action: "await-user" }));
        continue;
      }
      ready(w, d, sid);
      result.push(dict({ stage: sid, action: d.at("running").includes(sid) ? "execute-or-verify" : "start", strategy: strategy(d, st) }));
    } catch (e) {
      if (!isRefusalOrOs(e)) throw e;
      result.push(dict({ stage: sid, action: "blocked", reason: errText(e) }));
    }
  }
  const test = result.some((r) => ["start", "execute-or-verify"].includes(r.at("action"))) ? testDesign(w, d) : null;
  if (test) result.push(dict({ action: "design-tests", beside: "the build", why: test.why, call: test.call }));
  return result.length ? result : [dict({ action: "converge-and-close", full_qa: !tiered(d) || d.at("tier") === "L" || d.at("release") })];
}

/** What a check says about a stage, or why it refuses. */
function stateOr(say: (why: string) => string, f: () => string): string {
  try { return f(); } catch (e) { if (isRefusalOrOs(e)) return say(errText(e)); throw e; }
}

export function summary(w: string, d: Dict): string {
  const closed = truthy(d.get("closed")), build: string = d.get("build_id", "");
  const out = [
    `${d.get("mode") || "Feature wave"} · ${d.at("slug")} · ` + (closed ? `closed · ${uatState(d, w)} · build ${build.slice(0, 12)}` : "open"),
    "Review: " + (auto(d) ? "autonomous" : "manual"),
    phases(w, d),
  ];
  for (const [name, rs] of sorted(d.get("repos", new Dict()) as Dict, ([k]) => k)) {
    out.push(`Repo ${name} · BASE ${rs.at("base")} · dirty at start ${str(rs.at("dirty"))} · diff: git -C ${name} diff ${rs.at("base")}`);
  }
  if (truthy(d.get("released"))) out.push("RELEASED · " + d.at("released").at("target"));
  for (const [sid, st] of stagesOf(d)) {
    const status = d.at("accepted").has(sid) ? stateOr((e) => `stale after acceptance: ${e}`, () => { if (!closed) fresh(w, d, sid); return "accepted"; })
      : d.at("verified").has(sid) ? stateOr((e) => "stale: " + e, () => { fresh(w, d, sid); return auto(d) ? "VERIFIED" : "verified, awaiting user"; })
        : stateOr((e) => e, () => { ready(w, d, sid); return d.at("running").includes(sid) ? "running" : "ready"; });
    const roster = [...st.at("owners").keys()].map((owner: string) => {
      const job: Dict | null = st.get("dispatch", new Dict()).get(owner);
      return job && truthy(job) ? `${ROLES().at(job.at("role")).at("title")} (${owner}, ${job.at("mode")})` : owner === "lead" ? "Tech Lead" : owner;
    });
    out.push(`${sid} ${status} · ${st.at("ac").join(", ")} · ${roster.join(", ")}`);
  }
  for (const p of glob(P(w, "handoff"), "*.md")) {
    const m = search(String.raw`^STATUS:\s*(WAITING|BLOCKED).*`, read(p), "m");
    if (m) out.push(`${stem(p)}: ${m[0]}`);
  }
  if (!closed) out.push(...standing(w, d));
  if (layout(w) === "2" && isFile(P(w, "index"))) out.push(`Reviews: ${L(w, "index")} names the round that counts for each check`);
  if (num(d.get("lead_last", 0)) > 450000) out.push("WARNING: hand over at next stage boundary");
  if (d.has("usd")) out.push(`API estimate $${fixed3(d.at("usd"))} · output ${str(d.at("out"))} · forecast $${fixed3(d.at("forecast"))}`);
  return out.join("\n");
}

/** STATUS.md: the parts the lead used to fill in by hand, from the ledger. The QA report reads the first two. */
function board(d: Dict): string {
  const rows = [...stagesOf(d)].flatMap(([sid, st]) => (st.at("ac") as string[]).map((ac) =>
    `- ${ac} · ${sid} · ${d.at("accepted").has(sid) ? "accepted" : d.at("verified").has(sid) ? "verified" : d.at("running").includes(sid) ? "in work" : "open"}`));
  const log = (d.at("events") as [string, string][]).slice(-20).map(([at, what]) => `- ${at} · ${cut(words(what).join(" "), 0, 160)}`);
  return `## AC board\n${rows.join("\n") || "- no stage planned yet"}\n\n## Stage log (last 20 commands of \`wave\`)\n${log.join("\n")}\n\n## State now\n`;
}

/** Updates only the owned block. Retains the lead's handwritten grants and notes. */
function updateOwners(w: string, d: Dict): void {
  const p = path.join(w, "BRIEF.md"), was = read(p), rows: string[] = [];
  for (const [sid, st] of stagesOf(d)) {
    for (const [owner, files] of st.at("owners") as Dict) {
      const job: Dict | null = st.get("dispatch", new Dict()).get(owner);
      if (!truthy(job) && owner !== "lead") continue;
      const labels = (files as string[]).map((x) => x.replaceAll("|", "&#124;").replaceAll("\n", " ").replaceAll("\r", " ")).join(", ");
      rows.push(`| ${owner} | ${job && truthy(job) ? ROLES().at(job.at("role")).at("title") : "Tech Lead"} | ${sid} | ${labels} |`);
    }
  }
  const block = ["<!-- wave:owners -->", "| Owner | Job title | Stage | Assigned files |", "| --- | --- | --- | --- |", ...rows, "<!-- /wave:owners -->"].join("\n");
  let is: string;
  if (was.includes("<!-- wave:owners -->")) is = sub("<!-- wave:owners -->.*?<!-- /wave:owners -->", block, was, 0, "s");
  else if (rows.length) {
    const at = was.indexOf("\nGrants (lead only)"), mark = at < 0 ? was.length : at;
    is = was.slice(0, mark) + "\n" + block + "\n" + was.slice(mark);
  } else return;
  if (is !== was) save(p, is);
}

export function persist(w: string, d: Dict, event: string): void {
  const what = words(event)[0]!, traced = truthy(d.get("trace"));
  if (["start", "verify", "close"].includes(what) && chained(w, d)) {
    if (traced) traceNew(w, d);
    else if (what === "start") traceBaseline(w, d);
  }
  indexWrite(w, d);
  d.at("events").push([now(), event]);
  if (explains(d) && ["retry", "blocked", "unblock", "limit", "return", "reopen", "rebrief", "miss"].includes(what)) {
    const news = retroLive(w, d);
    if (news) print(`retro.md: ${news} new event(s). Fill expected, actual, why and evidence as soon as you know the cause: wave verify asks for them.`);
  }
  save(path.join(w, "wave.json"), dumps(d, { ascii: false, indent: 2 }) + "\n");
  if (["init", "plan", "assign", "start"].includes(what)) updateOwners(w, d);
  const p = path.join(w, "STATUS.md"), s = read(p), mark = "<!-- wave:auto -->";
  const block = mark + "\n" + board(d) + summary(w, d) + "\n<!-- /wave:auto -->";
  save(p, s.includes(mark) ? sub("<!-- wave:auto -->.*?<!-- /wave:auto -->", block, s, 0, "s") : rstrip(s) + "\n\n" + block + "\n");
}

export function budget(d: Dict): void {
  const est = d.has("forecast") ? d.at("forecast") : d.at("estimate"), cap = d.at("budget");
  if (est === null) return;
  const show = (x: unknown): string => (x instanceof Float ? floatText(x.v) : str(x));
  print("API estimate USD", est instanceof Float ? floatText(Number(fixed3(est))) : show(est), "budget", show(cap));
  if (truthy(cap) && num(est) >= num(cap) * num(POL().at("budget_warning_fraction"))) print("WARNING: near or over planned budget, review before next dispatch");
}

const STAMP = String.raw`(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d(?::\d\d(?:\.\d+)?)?)(Z|[+-]\d\d:\d\d)?`;
function moment(s: string): number {
  const m = match(STAMP + String.raw`\Z`, s);
  if (!m) throw new Refusal(`Invalid isoformat string: '${s}'`);
  return Date.parse(`${m[1]}T${m[2]}${m[3] ?? "Z"}`);
}
/** 1 day, 2:03:04 */
function elapsed(from: string, to: string): string {
  const s = Math.floor((moment(to) - moment(from)) / 1000), days = Math.floor(s / 86400), rest = s - days * 86400;
  const two = (n: number): string => String(n).padStart(2, "0");
  return (days ? `${days} day${Math.abs(days) === 1 ? "" : "s"}, ` : "") + `${Math.floor(rest / 3600)}:${two(Math.floor(rest / 60) % 60)}:${two(rest % 60)}`;
}
/** " · impl 2 · infra 1" */
function tally(xs: string[]): string {
  return sorted(new Set(xs)).map((k) => ` · ${k} ${xs.filter((x) => x === k).length}`).join("");
}

/** Close report: fixed retro sections so waves compare (Delivery, Quality, Efficiency, Cost, Autonomy, Lessons). */
export function report(w: string, d: Dict): string {
  let out = summary(w, d) + "\n";
  const asks = read(path.join(w, "ASKS.md")), returns: Dict = d.at("returns"), accepted: string[] = [...d.at("accepted").keys()];
  const done = finditer(String.raw`^- A\d+\s*·.*·\s*done\s*·\s*\S`, asks, "mi").length, total = finditer(String.raw`^- A\d+\s*·`, asks, "m").length;
  const lists = (key: string): Dict[] => [...(d.get(key, new Dict()) as Dict).values()].flat();
  const retries: string[] = [...d.get("past_retries", []), ...lists("retries"), ...lists("env_retries")].map((r: Dict) => r.get("kind", "impl"));
  const closed = truthy(d.get("closed")), time = elapsed(d.at("started"), d.get("closed", now()));
  const firsts = (d.at("events") as [string, string][]).map(([, e]) => words(e)[0]!);
  const led = d.get("lead_unblocks", new Dict()).size, decisions = firsts.filter((e) => ["accept", "return", "approve", "consent", "released"].includes(e));
  decisions.push(...firsts.filter((e) => e === "unblock").slice(led)); // the lead's own are not the person's
  const off = stillNotRun(d);
  if (off.length || truthy(d.get("limits"))) {
    out += "\n## Not tested here\n";
    for (const [sid, x] of d.get("limits", new Dict()) as Dict) out += `${sid} · tried: ${x.at("tried")} · needs: ${x.at("needs")} · ${x.at("evidence")}\n`;
    for (const x of off) out += `${str(x.at("tc"))} ${str(x.at("priority"))} ${str(x.get("title"))} · needs: ${str(x.at("needs"))}\n`;
  }
  out += "\n## Delivery\n";
  const rounds = d.get("handoffs", []).length + (closed ? 1 : 0), state = uatState(d, w), all: Dict[] = d.get("acceptances", []);
  const human = all.filter((x) => !truthy(x.get("history"))).length;
  out += `UAT ${state} · UAT rounds ${rounds} · human acceptances ${human} (+${all.length - human} on other builds)`;
  out += ` · accepted on the first round ${state === "ACCEPTED" && rounds === 1 ? "yes" : "no"}\n`;
  out += `Technically verified stages ${d.at("verified").size}/${stagesOf(d).size} · stages accepted (manual mode) ${accepted.length} · asks done ${done}/${total}`;
  out += " · " + (truthy(d.get("released")) ? "RELEASED" : "not released") + "\n";
  out += "\n## Quality\n";
  for (const [sid, v] of d.at("verified") as Dict) {
    const st: Dict = stagesOf(d).get(sid) ?? new Dict(), limit = truthy(st.get("limit")) ? ` · limit: ${st.at("limit")}` : "";
    out += `${sid} ${v.at("env")} · P0 ${v.has("level") ? `E${v.at("level")}` : "level not recorded"}${limit} · ` + [...v.at("files").keys()].join(", ") + "\n";
  }
  if (truthy(d.get("scope"))) out += "Unrelated changes (wave scope): " + sorted(d.at("scope") as Dict, ([k]) => k).map(([k, v]) => `${k}: ${v.at("reason")}`).join("; ") + "\n";
  if (d.get("scope_check") === "unavailable") out += "Changed-file check unavailable: no git BASE to compare\n";
  if (truthy(d.get("qa"))) out += `QA ${d.at("qa").get("slug", "")} run ${str(d.at("qa").get("run", ""))} · ${d.at("qa").get("path", "")}\n`;
  out += `Misses ${d.at("misses").length}\n`;
  for (const m of d.at("misses") as Dict[]) out += `Regression [${m.at("category")}] ${m.at("test")}\n`;
  out += "\n## Efficiency\n";
  out += `Elapsed ${time} · stage first-pass (manual mode) ${accepted.filter((s) => !returns.has(s)).length}/${accepted.length} · returns ${[...returns.values()].reduce((a, b) => a + b, 0)}\n`;
  out += `reported failures ${retries.length}${tally(retries)}\n`;
  out += "\n## Cost\n";
  if (d.has("usd")) out += `API estimate $${fixed3(d.at("usd"))}` + (done ? ` · per completed ask $${fixed3(num(d.at("usd")) / done)}` : "") + "\n";
  else out += "Unknown: run `wave cost` with the session files before close\n";
  for (const [role, stat] of sorted(d.get("usage_by_role", new Dict()) as Dict, ([k]) => k)) {
    out += `${ROLES().get(jobOf(role), new Dict()).get("title", role)} · Agents ${stat.at("agents")} · Turns ${stat.at("turns")} · API USD ${fixed3(stat.at("usd"))}\n`;
  }
  out += "\n## Autonomy\n";
  out += `Recorded user decisions ${decisions.length}${tally(decisions)}\n`;
  out += `Blocked events ${firsts.filter((e) => e === "blocked").length} · unblocked by the lead ${led}\n`;
  out += "\n## Lessons\n";
  const [, lessons] = retroTables(textOf(path.join(w, "retro.md")));
  out += lessons.length ? `retro.md: ${lessons.length} row(s)${tally(lessons.filter((l) => l[2]).map((l) => words(l[2]!)[0]!))}\n` : "retro.md: no event, nothing to learn by rule\n";
  out += lessons.filter((l) => l.length > 3 && l[2] === "SKILL").map((l) => `Skill: ${l[3]}\n`).join("");
  return out + "\n" + asks;
}
