/**
 * Who changed a file: .wave/touched.log, one line per Write or Edit (`<epoch> TAB <session> TAB <path from the project folder>`).
 * wave-guard.sh appends to it for the lead and the writing agents, from the input Claude Code gives a hook. A session
 * belongs to a wave when it wrote into that wave's folder. Git cannot tell sessions of one folder apart, so this is the
 * only record. A change made by a shell command is not in it, nor one by a member of an agent team without the hook in settings.json: no line means "unknown",
 * never "not ours". For a team scope.ts also reads the handoffs.
 */
import * as path from "node:path";
import { ROOT } from "./base.js";
import { type Dict, exists, read, truthy } from "./values.js";

type Line = [when: number, session: string, file: string];
function lines(): Line[] {
  const log = path.join(ROOT, ".wave", "touched.log");
  return (exists(log) ? read(log) : "").split("\n").map((l) => l.split("\t")).filter((x) => x.length === 3 && Number(x[0]) > 0)
    .map(([when, session, file]) => [Number(when), session!, file!]);
}

export interface Writers {
  /** The sessions on record for a file while the wave was open. */
  of: (file: string) => string[];
  /** The waves a session wrote into. */
  waves: (session: string) => string[];
  files: string[];
}
export function writers(d: Dict): Writers {
  const all = lines(), second = (s: unknown): number => Math.floor(Date.parse(String(s)) / 1000);
  const from = second(d.get("started")) || 0, to = truthy(d.get("closed")) ? second(d.at("closed")) + 1 : Infinity;
  const by = new Map<string, Set<string>>(), waves = new Map<string, Set<string>>();
  for (const [when, s, f] of all) {
    const slug = f.startsWith(".wave/") ? f.split("/")[1]! : null;
    if (slug) waves.set(s, (waves.get(s) ?? new Set()).add(slug));
    else if (when >= from && when <= to) by.set(f, (by.get(f) ?? new Set()).add(s));
  }
  return { of: (f) => [...(by.get(f) ?? [])], waves: (s) => [...(waves.get(s) ?? [])], files: [...by.keys()] };
}
