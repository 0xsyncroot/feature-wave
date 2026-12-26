/**
 * The test engineer of a wave. Only the lead starts agents, and a check that refuses at the end reminds it too late: so the scripts
 * hand out this call where they hand out the builders', and the message to run the cases where a built stage goes to its checks.
 */
import * as path from "node:path";
import { layout, P, QA, ROLES, ROOT, tiered, v2 } from "./base.js";
import { qaDesign, qaSlugs } from "./qa.js";
import { stagesOf, teamsHere } from "./stages.js";
import { Dict, dict, exists } from "./values.js";

/** Waves whose stages need test cases (`wave verify`). */
const tested = (d: Dict): boolean => v2(d) && !tiered(d) && (d.get("rules", 1) as number) >= 3;
const linked = (d: Dict): string => { try { return qaSlugs(d.at("slug"))[0] ?? d.at("slug"); } catch { return d.at("slug"); } };
const named = (q: string): string => `td-${q}`.slice(0, 64);

/** What is missing in the test cases, with the call for whoever writes them. Null when they are ready. `begun`: somebody is or was at it. */
export function testDesign(w: string, d: Dict): { why: string; begun: boolean; call: Dict } | null {
  const why = tested(d) ? qaDesign(d).why : null;
  if (!why) return null;
  const q = linked(d), dir = path.join(ROOT, ".qa", q), note = path.join(dir, "handoff", `${named(q)}.md`), left = [...stagesOf(d)].filter(([s]) => !d.at("verified").has(s));
  const who = (st: Dict): string => [...(st.at("owners") as Dict).keys()].map((o: string) => `${o} (${o === "lead" ? "the lead" : ROLES().at((st.get("dispatch", new Dict()) as Dict).get(o)?.get("role") ?? "software-engineer").at("title")})`).join(", ");
  const call = dict({
    subagent_type: "test-engineer", run_in_background: true, description: `${ROLES().at("test-engineer").at("title")} · ${q}`,
    prompt: [
      `Job: design, now, while the stage is built. Job: run follows when the lead says that a stage is ready. Test run ${q} (mode wave). Run dir: ${dir}`,
      `No testcases.yml in the run dir yet: node ${QA} init ${q} --wave ${d.at("slug")}`,
      `Test basis: ${["task", "plan", ...(layout(w) === "2" ? ["spec"] : [])].map((k) => P(w, k)).filter(exists).join(", ")} (the asks, the criteria, every rule with its scenarios, what must keep working, the risks).`,
      `Stages, in the order they are built:\n${left.map(([s, st]) => `- ${s} · ${(st.at("ac") as string[]).join(", ")} · built by ${who(st)}`).join("\n")}\nWrite the cases of the first one first: they run as soon as it is built.`,
      "Screens and calls that exist already and that this work can reach: automate their regression cases now and run them, as the baseline.",
      ...(teamsHere() ? ["You are a member of this wave's team: ask a builder directly (SendMessage) for data, accounts and the way to a screen."] : []),
      `Lint to 0 errors. Handoff: ${note}`,
    ].join("\n"),
  });
  if (teamsHere()) call.set("name", named(q));
  return { why, begun: exists(path.join(dir, "testcases.yml")), call };
}

/** What the lead sends the test engineer when a built stage goes to its checks. */
export function testRun(d: Dict, sid: string, run: string, again: boolean): string | null {
  if (!tested(d)) return null;
  const q = linked(d), { why } = qaDesign(d), last = ![...stagesOf(d).keys()].some((s) => s !== sid && !d.at("verified").has(s));
  const job = again
    ? `The repairs of ${sid} are in: run the failed cases again and those the repair can reach (qa.mjs select ${q})`
    : `Stage ${sid} is built: use it freely, then run its cases${last ? " and, because it is the last stage, every other ready case" : ""}`;
  return `Send this to the test engineer at the same time as the call above (SendMessage to ${named(q)}, or to its agent ID; no live agent: a new test-engineer with this as its mission):\n` +
    `Job: run. Test run ${q}, run dir ${path.join(ROOT, ".qa", q)}. ${job}. App: ${run}. Your own account and data: the QA Engineer checks the same build. Register the run first (qa.mjs start), report every defect as soon as it reproduces twice.` +
    (why ? `\nThe cases are not ready yet: ${why}` : "");
}

/** The test engineer's line among those of the stages at work. */
export const testLine = (w: string, d: Dict): string[] => {
  const t = testDesign(w, d);
  return t ? [`- ${named(linked(d))} · ${ROLES().at("test-engineer").at("title")} · ${t.why}`, `  → without a live agent: wave next ${d.at("slug")} prints its call`] : [];
};
