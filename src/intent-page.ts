/**
 * intent.md has two readers. A person approves the page: plain words, no codes. The agents after it need the class and the
 * source of each statement: a table of notes at the end, tied to the page by small raised numbers (¹ ² ³).
 * What the page says is what is approved; a note adds a class and a source, never a new statement.
 */
import { cut, findall, match, re, search, sha256, splitlines, strip, sub } from "./lib/py.js";

export interface Note { n: number; kind: string; detail: string; source: string }
export interface Page {
  /** The part a person reads: everything before the notes, without the `Status:` line. */
  text: string;
  notes: Note[];
  /** The sentences each number stands behind. */
  said: Map<number, string>;
}

const RAISED = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const plain = (s: string): number => Number([...s].map((c) => RAISED.indexOf(c)).join(""));
/** A run of raised digits is a note, unless it belongs to a unit: m², km³. */
const MARK = new RegExp(`(?<!(?:^|[\\s\\d/])(?:m|km|cm|mm|dm))[${RAISED}]+(?:[ ,]?[${RAISED}]+)*`, "gu");
const ONE = new RegExp(`[${RAISED}]+`, "gu");
export const withoutMarks = (s: string): string => s.replace(MARK, "");

/** The page and its notes; null for an intent.md of the older form (a wave approved before this one). */
export function pageOf(doc: string): Page | null {
  const at = search(String.raw`^## +(?:Ghi chú cho agent|Notes for agents)`, doc, "mi");
  if (!at) return null;
  const text = splitlines(doc.slice(0, at.index)).filter((l) => !match(String.raw`Status\s*:`, l)).join("\n").trim();
  const notes = splitlines(doc.slice(at.index)).flatMap((l): Note[] => {
    const [n, kind, detail, ...source] = sub(String.raw`^\s*\||\|\s*$`, "", l).split("|").map((c) => strip(c));
    return /^\d+$/.test(n ?? "") && source.length ? [{ n: Number(n), kind: kind!, detail: detail!, source: source.join(" | ") }] : [];
  });
  const said = new Map<number, string>();
  for (const line of splitlines(text)) {
    // each mark covers the words since the mark before it; a mark at the start of a rest belongs to the whole line
    let from = 0;
    for (const m of line.matchAll(MARK)) {
      const words = strip(sub(String.raw`^\s*(?:[-*]|\d+\.)\s+|\*\*`, "", withoutMarks(line.slice(from, m.index))), " .;,");
      const whole = words || strip(withoutMarks(line));
      for (const k of m[0].match(ONE)!) said.set(plain(k), said.has(plain(k)) ? `${said.get(plain(k))} ${whole}` : whole);
      from = m.index + m[0].length;
    }
  }
  return { text, notes, said };
}
const ofKind = (p: Page, kind: string): Note[] => p.notes.filter((x) => match(String.raw`\**(?:${kind})(?![\wÀ-ỹ-])`, x.kind, "i"));

/** X, every Y with its class, and the counterexamples, in the words the person read. */
export function framingOf(p: Page): { x: string; ys: string[]; counters: { label: string; text: string }[] } {
  const words = (n: Note): string => p.said.get(n.n) ?? "", counters = ofKind(p, String.raw`Phản ví dụ(?: \d+)?|Counterexample(?: \d+)?`);
  return {
    x: ofKind(p, "X").map(words).find(Boolean) ?? "",
    ys: ofKind(p, String.raw`Y(?:-\d+)?`).map((n) => `${n.kind} · ${n.detail}`),
    counters: counters.map((n, k) => ({ label: counters.length > 1 ? `Phản ví dụ ${/\d+/.exec(n.kind)?.[0] ?? k + 1}` : "Phản ví dụ", text: words(n) })),
  };
}
/** The note that says where the journey starts, as the row the older form had. */
export const entryOf = (p: Page): string[] | undefined => ofKind(p, "Điểm vào|Entry").map((n) => [n.kind, `${p.said.get(n.n) ?? ""} ${n.detail}`, n.source])[0];

const SECTIONS: [name: string, heads: string][] = [
  ["Vấn đề / Problem", "Vấn đề|Problem"], ["Kết quả mong muốn / Outcome", "Kết quả|Outcome|Expected"], ["Hành trình / Journey", "Hành trình|Journey"],
  ["Người và hệ thống bị ảnh hưởng / Affected users and systems", "Người và hệ thống|Affected|Users"], ["Ràng buộc / Constraints", "Ràng buộc|Constraints"],
  ["Câu hỏi mở / Open questions", "Câu hỏi|Open questions|Questions"]];
/** Marks of the team's own bookkeeping. They say nothing to the person who approves. */
const CODES = re(String.raw`(?<![\w-])(?:(?:[QUCRDKFWGNSTPA]|AC|NG|UX)-?\d+[a-z]?|[XY](?:-\d+)?(?=\s*[(:·])|LEAD|Gate \d|[\w./-]+\.(?:md|tsx?|jsx?|py|go|java|cs|sql|json|ya?ml|html|css|vue|kt|swift|rb|php)(?::\d+(?:-\d+)?)?|\w+(?:/\w[\w.-]*)+:\d+)(?![\w-])`);
const LINES_MAX = 40, WORDS_MAX = 25;

/** What the person reads, as it goes to a reader, into a pull request or onto a card; its print tells one wording from another. */
export const shown = (p: Page): string => withoutMarks(p.text);
export const printOf = (p: Page): string => sha256(shown(p)).slice(0, 12);

/** What a script can decide about the page: its parts, no codes in it, and every number tied to one note. */
export function pageProblems(p: Page): string[] {
  const probs: string[] = [], lines = splitlines(p.text);
  for (const [name, heads] of SECTIONS) {
    const body = sectionOf(p.text, heads);
    if (body === null) probs.push(`Page: no section "${name}"`);
    else if (!strip(body) || strip(body).startsWith("<")) probs.push(`Page: "${name}" is empty; when there is nothing to say, say so in words`);
  }
  for (const l of lines) {
    const codes = [...new Set(findall(CODES, sub(String.raw`https?://\S+`, "", withoutMarks(l))))];
    if (codes.length) probs.push(`Page, "${cut(strip(l), 0, 50)}…": ${codes.slice(0, 4).join(", ")} means nothing to the person who approves. Say it in words; the code goes into a note`);
  }
  const nums = p.notes.map((x) => x.n), known = new Set(nums);
  for (const n of [...new Set(nums.filter((x, i) => nums.indexOf(x) !== i))]) probs.push(`Notes: two notes carry the number ${n}`);
  for (const n of p.said.keys()) if (!known.has(n)) probs.push(`Notes: the page has a mark ${n}, the table has no note ${n}`);
  for (const x of p.notes) if (!p.said.has(x.n)) probs.push(`Notes: note ${x.n} (${cut(x.kind, 0, 30)}) stands behind no sentence of the page, so nobody has approved it. Say it on the page, or drop it`);
  return probs;
}
function sectionOf(doc: string, heads: string): string | null {
  const m = search(String.raw`^## +(?:${heads})[^\n]*\n(.*?)(?=^## |\Z)`, doc, "msi");
  return m ? m[1]! : null;
}

/** A syllable of Vietnamese written without marks; every other plain word in a Vietnamese text is a foreign one. */
const SYLLABLE = /^(?:b|ch?|d|gh?|gi|h|kh?|l|m|nh?|ngh?|ph?|qu|r|s|th?|tr|v|x)?(?:[aeiouy]{1,3})(?:ch?|m|nh?|ng|p|t)?$/i;
export const isVietnamese = (p: Page): boolean => /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(p.text);
/** What only a reader can judge, so the script asks: long sentences, and words the person may not know. */
export function pageHints(p: Page): string[] {
  const hints: string[] = [], vi = isVietnamese(p), odd = new Set<string>(), signs = new Set<string>(), size = splitlines(p.text).length;
  if (size > LINES_MAX) hints.push(`${size} lines; most intents fit in ${LINES_MAX}. What describes a solution goes to decisions.md, and from there into req.md`);
  for (const l of splitlines(p.text)) {
    if (l.startsWith("#")) continue;
    const bare = withoutMarks(sub(String.raw`https?://\S+|[*\x60]`, "", l));
    for (const c of bare.replace(/^(\s*-\s*\S+(?: \d+)?) ·/, "$1").match(/→|(?<=\s)·(?=\s)/g) ?? []) signs.add(c);
    for (const s of bare.split(/(?<=[.!?:;])\s+|\s→\s/)) {
      const n = strip(s).split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
      if (n > WORDS_MAX) hints.push(`a sentence of ${n} words: "${cut(strip(s), 0, 60)}…". One fact per sentence reads easier`);
    }
    for (const w of bare.match(/[\p{L}][\p{L}\p{N}_-]*/gu) ?? [])
      if (/^[A-Z]{2,}\d*$/.test(w) || /_|[a-z][A-Z]/.test(w) || (vi && /^[a-z]+$/i.test(w) && w.length > 1 && !SYLLABLE.test(w))) odd.add(w);
  }
  if (odd.size) hints.push(`words a reader may not know: ${[...odd].slice(0, 20).join(", ")}. Keep one only when the product shows it on screen or the person used it`);
  if (signs.size) hints.push(`signs a reader has to guess: ${[...signs].join(" ")}. Write the words: "được …, nhưng …"`);
  return hints;
}
