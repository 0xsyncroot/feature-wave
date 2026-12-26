/**
 * Which screens of a requirement are drawn, and which are built from what the product has already (from-existing.md).
 * The table "Đã có sẵn ở đâu" of req.md decides it; the reader is the one the drawing scripts use (req-read.mjs), so that
 * phase-a, brief, wave and qa cannot see it differently.
 */
import { namesOf, parseReq } from "../core/skills/feature-wave/scripts/req-read.mjs";

/** One row of the table: which parts of a screen exist, where, and what is different from there. */
export interface Part { n: number; place: string; keys: string[]; from: string; none: boolean; /** the drawn screen that shows this part */ shownOn: string; differs: string }
export interface Screen {
  id: string; title: string; line: number; rules: Set<string>; rows: { items: string; to: string }[];
  parts: Part[];
  /** Parts the table says nothing about. */
  open: string[];
  /** Why it is drawn: a part that exists nowhere, or somebody asked for it. Empty: no reason. */
  drawn: string;
  existing: boolean;
}
export interface Req {
  places: Map<string, Screen>;
  states: Record<string, Record<string, string>>;
  /** Has the table at all: a requirement without it draws every screen. */
  looked: boolean;
  /** Rows that name no screen of the breadboard. */
  strange: { n: number; place: string }[];
}
export const readReq = (text: string): Req => parseReq(text) as unknown as Req;
export { namesOf };

/** The screens built from what exists. */
export const existing = (text: string): Screen[] => [...readReq(text).places.values()].filter((p) => p.existing);
/** True when the requirement has screens and none of them is drawn: such a wave has no prototype. */
export const undrawn = (text: string): boolean => {
  const { places } = readReq(text);
  return places.size > 0 && [...places.values()].every((p) => p.existing);
};
/** `P-items`, `P-items/error` … of the screens built from what exists, with what req.md says about each. */
export function existingMap(text: string): { id: string; place: string; state: string; title: string; rules: string[]; says: string; parts: Part[] }[] {
  const { states } = readReq(text);
  return existing(text).flatMap((p) => [["", ""], ...Object.entries(states[p.id] ?? {})].map(([state, says]) => (
    { id: `P-${p.id}${state ? `/${state}` : ""}`, place: p.id, state: state!, title: p.title, rules: [...p.rules].sort(), says: says!, parts: state ? [] : p.parts })));
}
/** Does the row name a difference, or say `không`? */
export const differs = (x: Part): boolean => !/^\W*(?:không|no|none|n\/a|-|–|—)?\W*$/i.test(x.differs);
/** The rows of a screen as a builder or a reviewer reads them. */
export const partLines = (parts: Part[]): string[] =>
  parts.map((x) => `  - ${namesOf(x.keys)}: ${x.from}${x.shownOn ? ` (prototype.html?place=${x.shownOn})` : ""}${differs(x) ? ` · khác: ${x.differs}` : ""}`);
/** What stands on a screen, as the breadboard says it: a builder without a picture has nothing else. `to` may add to where a control leads. */
export const onIt = (p: Screen, to: (cell: string) => string): string => p.rows.filter((r) => r.items).map((r) => `${r.items}${r.to && !/^\W*$/.test(r.to) ? ` → ${to(r.to)}` : ""}`).join("; ");
