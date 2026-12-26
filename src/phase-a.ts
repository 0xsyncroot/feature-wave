/**
 * Phase A checks by script (A1-A4 and the pack). Generic: knows nothing about any product. USAGE below lists the commands.
 *
 * The lint covers what a script can decide: structure, cross-references and coverage. Whether a fact is true stays with the
 * business-analyst, who gets this output and does not re-report it.
 */
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as http from "node:http";
import * as https from "node:https";
import type { Socket } from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import { domainToASCII, fileURLToPath } from "node:url";
import {
  cut, dumps, escape, exists, finditer, findall, fullmatch, isDir, isFile, len, listdir, match, mkdirs, node, partition, print, re, relTo,
  resolve, resplit, rstrip, run, search, sh, sha256, sorted, splitlines, stem, str, strftime, strip, sub, walk, words, writeAtomic, writeText,
} from "./lib/py.js";
import { differs, existing, existingMap, namesOf, partLines, readReq, undrawn } from "./screens.js";
import { ASK_LINE, entryOf, framingOf, isVietnamese, pageHints, pageOf, pageProblems, printOf, shown } from "./intent-page.js";

const USAGE = `Phase A checks by script (A1-A4 and the pack). Generic: knows nothing about any product.

  node phase-a.mjs lint discovery <I> [--pack <pack dir>]   # LAYOUT 2: also the 10-category coverage table
  node phase-a.mjs lint needs <I>         # before the intent (clarify.md): each ask as a case, today's result, a decision
  node phase-a.mjs lint intent <I>
  node phase-a.mjs lint req <I>           # A5: every option, rule and state has a source that exists; which screens are
                                          #   drawn and which are built from what the product has already
  node phase-a.mjs map <I>                # the approved screens and states with their ids, for spec.md
  node phase-a.mjs stamp <I>              # A5/A7: \`Built from:\` for req.md, \`Reviewed:\` for each review
  node phase-a.mjs lint concept <I>       # A6-A7: prototype from proto-gen, proto-check with UX, reviewer answers
  node phase-a.mjs lint spec <I>          # LAYOUT 2, after Gate 2: spec/spec.md details every approved rule of
                                               # concept/req.md (scenarios, check), plus spec/checklists/requirements.md
  node phase-a.mjs lint pack <pack dir> [--verify --repo <dir> ... [--offline]]
  node phase-a.mjs page <I>            # A4: the page of intent.md without its notes, for the test readers
  node phase-a.mjs card <I>            # Gate 1: the same page for the person who approves, once readers have tried it
  node phase-a.mjs kept <I>            # the files of Phase A that outlive the wave, one per line; the rest is working material
  node phase-a.mjs lessons <pack dir> --request <I>/raw.md   # A1: group summaries + lessons sharing terms
  node phase-a.mjs lessons apply <wave dir> [--pack <dir>] [--wave <slug>]  # close: discovery verdicts + retro.md ops, archive stale

<I> is the intent directory (raw.md, discovery.md, intent.md). Exit 1 with one line per problem.
The lint covers what a script can decide: structure, cross-references and coverage. Whether a fact is true
stays with the business-analyst, who gets this output and does not re-report it.

\`lint pack --verify\` checks that sources say what the pack claims: every «quote» in a source cell must appear in
one of that cell's sources (a help URL, fetched and cached in ~/.cache/feature-wave/pages; a repo path, found
under a --repo root, within the cited lines; an image must exist in the pack). In ux.md every row with a primary
source needs a quote, and its Check cell holds proto-check rules or \`review: <what to look at>\`. With --repo it also
warns when a cited file is gone. lessons.md warnings: a group without \`Summary:\`, a lesson over 200 characters or not
written \`situation → what to do\`, more than 40 lessons, near-duplicate pairs, a lesson unconfirmed for 90 days.
`;

const HERE = path.dirname(resolve(fileURLToPath(import.meta.url)));
const LAYOUT = JSON.parse(text(path.join(path.dirname(HERE), "layout.json"))) as Record<"1" | "2", Record<string, string>> & { kept: string[] };

/** JSON objects a wave holds: storyboard.json, proto-check.json. */
type Json = Record<string, unknown>;
/** What a lint tells without judging it. */
const NOTES: string[] = [];
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
/** False for null, false, 0, "", [] and {}. */
const truthy = (v: unknown): boolean => (Array.isArray(v) ? v.length > 0 : isObject(v) ? Object.keys(v).length > 0 : Boolean(v));
/** A field the file must have. */
function need<T>(o: Json, key: string): T {
  if (!(key in o)) throw new Error(`KeyError: ${key}`);
  return o[key] as T;
}

/** A path as it is printed: no doubled or trailing separator, no \`.\` part; \`..\` stays, because a link may stand before it. */
function pure(p: string): string {
  const win = path.sep === "\\", q = win ? p.replace(/\//g, "\\") : p;
  const root = win ? path.win32.parse(q).root : /^\/\/(?!\/)/.test(q) ? "//" : q.startsWith("/") ? "/" : "";
  return root + q.slice(root.length).split(path.sep).filter((x) => x && x !== ".").join(path.sep) || ".";
}
function at(base: string, ...rest: string[]): string {
  return rest.reduce((a, b) => pure(path.isAbsolute(b) ? b : a.endsWith(path.sep) ? a + b : a + path.sep + b), pure(base));
}
/** Last part of a path; "" for `.` and the root. */
function nameOf(p: string): string {
  const q = pure(p);
  return q === "." || q === path.parse(q).root ? "" : q.slice(q.lastIndexOf(path.sep) + 1);
}
/** A path with a leading `~` replaced by the home folder. */
const home = (p: string): string => pure(p.startsWith("~") ? pure(os.homedir()) + p.slice(1) : p);

/** UTF-8 text with \n line ends; a file in another encoding stops the run instead of being read as something else. */
function readUtf8(p: string): string {
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(fs.readFileSync(p)).replace(/\r\n?/g, "\n");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ERR_ENCODING_INVALID_ENCODED_DATA") throw Object.assign(new Error(`${p} is not UTF-8`), { name: "UnicodeDecodeError" });
    throw e;
  }
}
/** Text of a file without a BOM; "" when there is no file. */
function text(p: string): string {
  return isFile(p) ? readUtf8(p).replace(/^\uFEFF/, "") : "";
}

/** Value of a run of digits in any script. */
function int(s: string): number {
  return Number(s.replace(/(?![0-9])\p{Nd}/gu, (c) => {
    let n = 0;
    while (/\p{Nd}/u.test(String.fromCodePoint(c.codePointAt(0)! - n - 1))) n++;
    return String(n % 10);
  }));
}

/** True for a wave started with 5.3 (a LAYOUT file holding 2): the checks added with that layout apply only there. */
function layout2(I: string): boolean {
  const f = at(I, "LAYOUT");
  return isFile(f) && strip(readUtf8(f)) === "2";
}

/** The path of a Phase A file by its role (layout.json): flat in waves before 5.3, in intent/ concept/ spec/ evidence/ after. */
function P(I: string, key: string): string {
  const rel = LAYOUT[layout2(I) ? "2" : "1"]![key];
  if (rel === undefined) throw new Error(`KeyError: ${key}`);
  return at(I, rel);
}

const CITE: Record<string, string> = { needs: "needs", intent: "intent", "discovery-web": "discovery_web", discovery: "discovery", decisions: "decisions", raw: "raw", req: "req" };

const RECOMMENDED = re(String.raw`^\s*-\s*\((?:Đề xuất|Recommended)\)`, "i");
const RUNGS = ["1", "2", "3", "4", "5"];
const INTERNAL = re(String.raw`\b(?:[QUCRDKFW]-\d+[a-z]?|LEAD|AC-\d+|NG-\d+)\b\s*[·:,]?\s*`);
const DIVIDER = re(String.raw`^\|[\s|:-]+\|\s*$`);

/** Body of the first `## ` section whose heading starts with one of names (case-insensitive). */
function section(doc: string, ...names: string[]): string | null {
  for (const part of resplit("^## +", doc, 0, "m").slice(1)) {
    const [head, , body] = partition(part, "\n");
    const h = strip(head).toLowerCase();
    if (names.some((n) => h.startsWith(n.toLowerCase()))) return body;
  }
  return null;
}

/** Table rows (cells) of a markdown section, header and divider left out. */
function rows(body: string | null): string[][] {
  return splitlines(body ?? "").filter((l) => strip(l).startsWith("|") && !match(String.raw`^\s*\|[\s|:-]+\|\s*$`, l)).map(splitCells).slice(1);
}

/** Cells of the first table line of a section. */
const headCells = (body: string | null): string[] => {
  const line = splitlines(body ?? "").find((l) => strip(l).startsWith("|"));
  return line === undefined ? [] : splitCells(line);
};

/** Cells of a markdown table row; `\|` is a literal bar inside a cell. */
function splitCells(line: string): string[] {
  const body = sub(String.raw`^\s*\||(?<!\\)\|\s*$`, "", rstrip(line));
  return resplit(String.raw`(?<!\\)\|`, body).map((c) => strip(c).replaceAll("\\|", "|"));
}

function bigrams(s: string): Set<string> {
  const ws = findall(String.raw`[\p{L}\p{Nl}\p{No}]+`, s.toLowerCase());
  const out = new Set<string>();
  for (let i = 1; i < ws.length; i++) if (len(ws[i - 1]!) + len(ws[i]!) >= 5) out.add(`${ws[i - 1]} ${ws[i]}`);
  return out;
}
const common = (x: Set<string>, y: Set<string>): number => { let n = 0; for (const w of x) if (y.has(w)) n++; return n; };

/** Words two questions share, as a part of the shorter one: the same matter asked in other words still shares most of them. */
function alike(a: string, b: string): boolean {
  const ws = (s: string): Set<string> => new Set(findall(String.raw`[\p{L}\p{N}]+`, s.toLowerCase()).filter((w) => len(w) > 1));
  const x = ws(a), y = ws(b), n = common(x, y);
  return n >= 4 && n / Math.min(x.size, y.size) >= 0.7;
}

/** Questions answered in this wave or a wave beside it (decisions.md, Clarifications), and those another wave has on its page now. */
function askedElsewhere(I: string): { q: string; where: string; answer: string }[] {
  const beside = path.dirname(path.resolve(I)), own = path.basename(path.resolve(I));
  const waves = path.basename(beside) === ".wave" ? sorted(listdir(beside).filter((n) => isDir(at(beside, n)))) : [own];
  return waves.flatMap((w) => {
    const W = at(beside, w), name = (key: string): string => (w === own ? "" : `.wave/${w}/`) + path.relative(W, P(W, key)).split(path.sep).join("/");
    const said = splitlines(text(P(W, "decisions"))).flatMap((l, i) => {
      const m = match(String.raw`^- Q:\s*(.+?)\s*→\s*A:\s*(.+?)(?:\s·\s.*)?$`, l);
      return m ? [{ q: m[1]!, where: `${name("decisions")}:${i + 1}`, answer: m[2]! }] : [];
    });
    return w === own ? said : [...said, ...questions(text(P(W, "intent"))).map((q) => ({ q: q.line, where: name("intent"), answer: "" }))];
  });
}

/** Pack lesson rows (lessons.md line numbers) that share ≥2 word pairs with the request. */
function matchingLessons(raw: string, pack: string): number[] {
  const req = bigrams(raw), hits: number[] = [];
  splitlines(text(at(pack, "lessons.md"))).forEach((line, i) => {
    if (line.startsWith("|") && !match(String.raw`^\|\s*(Date|Ngày|-)`, line) && common(bigrams(line), req) >= 2) hits.push(i + 1);
  });
  return hits;
}

/** Pack directory named on discovery.md's `Pack:` line, or null. */
function packOf(doc: string): string | null {
  const m = search(String.raw`^Pack:\s*([^·\n]+)`, doc, "m");
  const p = m ? strip(strip(m[1]!), "`") : "";
  return !p || p.toLowerCase() === "none" ? null : home(p);
}

function lintDiscovery(I: string, pack: string | null): string[] {
  const doc = text(P(I, "discovery")), raw = text(P(I, "raw")), probs: string[] = [];
  if (!doc) return ["discovery.md is missing"];
  const pm = section(doc, "Person and moment");
  if (pm === null || !search(String.raw`Who:\s*\S`, pm) || !search(String.raw`Moment:\s*\S`, pm))
    probs.push("Person and moment: needs `Who: …` and `Moment: …` from the request (front.md A1)");
  const cand = section(doc, "Attach candidates");
  if (cand === null) probs.push("Attach candidates: section missing (templates/discovery.md)");
  else {
    const rs = rows(cand).filter((r) => fullmatch(String.raw`C-\d+`, r[0]!));
    if (rs[0]?.[0] !== "C-1") probs.push("Attach candidates: C-1 (where the person is at that moment) is missing");
    if (rs.length < 2 && !search(String.raw`Only candidate:\s*\S`, cand)) probs.push("Attach candidates: list ≥2 places, or write `Only candidate: <reason>`");
    for (const r of rs) if (!r[5] || r[5].startsWith("<")) probs.push(`Attach candidates: ${r[0]} has no source`);
  }
  pack = pack || packOf(doc);
  if (pack && isDir(pack)) {
    const les = rows(section(doc, "Pack lessons"));
    for (const n of matchingLessons(raw, pack)) {
      const row = les.find((r) => search(String.raw`lessons\.md:${n}\b`, r[0]!));
      if (!row) probs.push(`Pack lessons: lessons.md:${n} shares terms with the request and is not listed`);
      else if (row.length < 2 || !match(String.raw`(applies|does not apply|outdated)\s*:\s*\S`, row[1]!, "i"))
        probs.push(`Pack lessons: lessons.md:${n} needs \`applies: …\`, \`does not apply: <reason>\` or \`outdated: <evidence>\``);
    }
    for (const row of les)
      if (row.length > 1 && match(String.raw`outdated\s*:`, row[1]!, "i") && !(search(URL_, row[1]!) || search(PATH, row[1]!)))
        probs.push(`Pack lessons: ${row[0]} is \`outdated\` without a source (URL, file or screenshot) showing the product changed`);
    const sites = findall(String.raw`https?://([^/\s)]+)`, search("^- Help sites.*$", text(at(pack, "README.md")), "m")?.[0] ?? "");
    const seen = doc + text(P(I, "discovery_web"));
    for (const host of new Set(sites))
      if (!seen.includes(host)) probs.push(`Web: help site ${host} from the pack README was not searched (no page from it in discovery)`);
  }
  for (const m of finditer(String.raw`^- (U-\d+) · (.*)$`, doc, "m")) {
    if (settled(m[2]!) !== "answer") for (const k of RUNGS) { // an answer names its source; proof of the search is for what stays open
      const v = strip(search(String.raw`· ${k} [^·:]*:\s*([^·]*)`, " · " + m[2])?.[1] ?? "");
      if (!v || v.startsWith("<") || fullmatch(String.raw`n/a\.?`, v, "i")) probs.push(`${m[1]}: rung ${k} is empty or n/a without a reason`);
      else if (k === "2" && !(search(String.raw`\b[\w.-]+\.[A-Za-z0-9]{1,5}\b`, v) || search(PATH, v) || search("`[^`]+`", v)))
        probs.push(`${m[1]}: rung 2 (code) names no path, symbol or search in backticks: say what was searched`);
      else if (k === "3" && !fullmatch(String.raw`n/a\s*:\s*\S.*`, v, "i")
        && !(search("[\"“`][^\"”`]{3,}[\"”`]", v) && (search(URL_, v) || search(String.raw`\b(no result|0 result|không có kết quả)`, v, "i"))))
        probs.push(`${m[1]}: rung 3 (web) needs the queries in quotes and what they found: a URL, or \`no result\``);
    }
    if (layout2(I) && !settled(m[2]!)) WARNINGS.push(`${m[1]} is still open: give it your own best answer first, \`→ answer: …\`, \`→ assumption: <pick>, because <what points to it>\` or \`→ person: <why nothing points to an answer> · <what a wrong pick costs>\` (front.md A3)`);
    else if (layout2(I) && contrary(m[2]!)) WARNINGS.push(`${m[1]}: something points the other way (${cut(contrary(m[2]!), 0, 70)}) and you picked all the same. Two sayings of the person, or two precedents, that pull apart point to nothing: leave it to the person when a wrong pick costs money, data or a right. If you keep the pick, the page quotes those words beside it (front.md A3)`);
    else if (layout2(I) && restsOnSilence(m[2]!)) WARNINGS.push(`${m[1]}: the reason given is that nobody said anything. Silence points to nothing: name what does, or leave it to the person when a wrong pick costs money, data or a right (front.md A3)`);
  }
  if (layout2(I)) probs.push(...questionProblems(I, doc), ...coverageProblems(doc, new Set(findall(String.raw`^- (U-\d+) ·`, doc, "m"))));
  return probs;
}

/**
 * discovery.md `## Questions to the sources` (ask-sources.md): Q-1 asks for the whole job today; each row has the question as
 * asked, its source, and an answer file that exists, or `n/a: <reason>`.
 */
function questionProblems(I: string, doc: string): string[] {
  const body = section(doc, "Questions to the sources", "Câu hỏi cho nguồn");
  if (body === null) return ["Questions to the sources: section missing: ask how the whole job is done today before lookups (ask-sources.md)"];
  const probs: string[] = [], seen = new Set<string>();
  for (const row of rows(body)) {
    const [qid, question = "", , answer = ""] = row.map((c) => strip(c, "*` "));
    if (!fullmatch(String.raw`Q-\d+`, qid!)) continue;
    seen.add(qid!);
    if (question.includes("<") || words(question).length < 8)
      probs.push(`${qid}: write the whole question as it was asked, in plain words, not keywords (ask-sources.md 1)`);
    if (match(String.raw`n/a\s*:\s*[^<\s]`, answer, "i")) continue;
    const name = nameOf(words(answer)[0] ?? "");
    const f = name === "needs.md" ? P(I, "needs") : at(P(I, "answers"), name);
    if (!name || answer.includes("<") || !strip(text(f)))
      probs.push(`${qid}: no answer file in ${LAYOUT[layout2(I) ? "2" : "1"]!.answers}/: write down who found what, an agent there, you in needs.md, or \`n/a: <reason>\``);
  }
  if (!seen.has("Q-1")) probs.push("Questions to the sources: Q-1 (how the whole job is done today) is missing");
  return probs;
}

/** Coverage scan (5.3, from Spec Kit clarify): ten categories, each rated after the research ladder. */
const COVERAGE = ["Functional scope & behaviour", "Domain & data model", "Interaction & UX flow",
  "Non-functional (performance, scale, reliability, security, privacy)", "Integration & external dependencies",
  "Edge cases & failure handling", "Constraints & tradeoffs", "Terminology & consistency",
  "Completion signals (acceptance, measurable done)", "Misc / placeholders"];
const RATINGS = new Map([["clear", "Clear"], ["rõ", "Clear"], ["partial", "Partial"], ["một phần", "Partial"], ["missing", "Missing"], ["thiếu", "Missing"]]);
const NEXT = re(String.raw`^(?:research|nghiên cứu|question|câu hỏi|LEAD assumption|giả định)\b\s*:?\s*\S`, "i");
const ASKED = re(String.raw`^(?:question|câu hỏi|LEAD assumption|giả định)\b`, "i");

/** An assumption whose only reason is that nobody said anything: silence points to nothing (front.md A3). */
function restsOnSilence(line: string): boolean {
  const why = search(String.raw`→\s*(?:assumption|giả định)\s*:.*?(?:because|\bvì)\s+(.*)$`, line, "i")?.[1] ?? "";
  return !!match(String.raw`[^,;.]*(?:(?:không|chưa)\s+(?:ai\s+)?(?:nêu|nói|nhắc|đặt|có\s+(?:mục|quy định|quyết định))|nobody|no one|no setting|(?:does|did) not (?:say|name|mention)|names no|not mentioned)`, why.split("·")[0]!, "i");
}

/** What the line itself names against its own pick, in `· against: …` or in passing ("khác lời …"); "" when nothing, or when it says that this is out of date. */
function contrary(line: string): string {
  const why = search(String.raw`→\s*(?:assumption|giả định)\s*:.*?(?:because|\bvì)\s+(.*)$`, line, "i")?.[1] ?? "";
  const named = strip(search(String.raw`·\s*(?:against|ngược lại)\s*:\s*(.*)$`, why, "i")?.[1] ?? "");
  const rest = named.replace(/^(?:none|nothing|n\/a|không (?:có|thấy|gì)|chưa thấy)(?!\p{L})[^,;:(]*[,;:(]?\s*/iu, "");
  if (named) return !rest || rest.startsWith("<") || match(String.raw`.*(?:outdated|cũ rồi|đã cũ|bản cũ)`, rest, "i") ? "" : rest;
  return search(String.raw`(?:(?:khác|trái|ngược)(?:\s+với)?\s+(?:lời|mục|quyết định|điều|câu|D-\d)|unlike |contrary to ).*$`, why, "i")?.[0] ?? "";
}

/** How an open point ended (front.md A3): the lead answers it, assumes something with a reason, or leaves it to the person. */
function settled(line: string): "answer" | "assumption" | "person" | null {
  const m = search(String.raw`→\s*(?:(answer|trả lời)|(assumption|giả định)|(person|người quyết))\s*:\s*[^\s<]`, line, "i");
  return !m ? null : m[1] ? "answer" : m[2] ? "assumption" : "person";
}

/**
 * discovery.md `## Coverage`: one row per category with a rating and its evidence; a Partial or Missing row names its next
 * step, and a question or LEAD assumption cites a U-n of the Unknown log (the ladder was climbed before asking).
 */
function coverageProblems(doc: string, units: Set<string>): string[] {
  const body = section(doc, "Coverage", "Độ phủ");
  if (body === null) return ["Coverage: section missing: rate the 10 categories Clear / Partial / Missing (templates/discovery.md, front.md A1)"];
  const probs: string[] = [], seen = new Set<number>();
  const blank = (v: string): boolean => !v || v.startsWith("<") || strip(v, "—- ") === "";
  const short = (i: number): string => `${i + 1} ${COVERAGE[i]!.split(" (")[0]}`;
  for (const row of rows(body)) {
    const r = row.map((c) => strip(c, "*` "));
    const num = fullmatch(String.raw`(\d{1,2})\.?`, r[0]!), given = num ? int(num[1]!) : 0;
    const head = r.slice(0, 2).join(" ").toLowerCase();
    const n = given >= 1 && given <= COVERAGE.length ? given - 1 : COVERAGE.findIndex((c) => head.startsWith(words(c)[0]!.toLowerCase()));
    if (n < 0) continue;
    seen.add(n);
    const name = short(n), ri = r.findIndex((c) => RATINGS.has(c.toLowerCase()));
    if (ri < 0) {
      probs.push(`Coverage: ${name}: rate it Clear, Partial or Missing`);
      continue;
    }
    const rating = RATINGS.get(r[ri]!.toLowerCase())!;
    const evidence = r[ri + 1] ?? "", next = r[ri + 2] ?? "";
    if (blank(evidence)) probs.push(`Coverage: ${name}: no evidence (file:line, help page URL or discovery.md line; for Missing, what was searched)`);
    if (rating === "Clear") continue;
    if (blank(next) || !match(NEXT, next))
      probs.push(`Coverage: ${name} is ${rating}: name the next step, \`research: <rung, what>\`, \`question: U-n\` or \`LEAD assumption: U-n\``);
    else if (match(ASKED, next)) {
      const us = findall(String.raw`\bU-\d+\b`, next);
      if (!us.length) probs.push(`Coverage: ${name}: a question or LEAD assumption cites the U-n whose ladder was climbed first`);
      for (const u of us) if (!units.has(u)) probs.push(`Coverage: ${name}: ${u} is not in the Unknown log`);
    }
  }
  COVERAGE.forEach((_, i) => { if (!seen.has(i)) probs.push(`Coverage: no row for ${short(i)}`); });
  return probs;
}

const QUESTION_WORDS = 100;
interface Question { id: string; line: string; options: string[] }
function questions(doc: string): Question[] {
  const body = section(doc, "Câu hỏi", "Open questions", "Questions") ?? "";
  return finditer(String.raw`^- \**(?:Q-|Câu |Question )(\d+)\**[ .:·]+(.*)\n((?:[ \t]+-.*\n?)*)`, body, "m").map((m) => ({
    id: `Q-${m[1]}`, line: m[2]!,
    options: splitlines(m[3]!).filter((l) => strip(l).startsWith("-") && !match(String.raw`\s*-\s*(Trạng thái|Status)\s*:`, l)),
  }));
}
const entryRow = (journey: string): string[] | undefined => rows(journey).find((r) => match("(Điểm vào|Entry)", r[0]!, "i"));

/** The framing of the request in intent.md: the problem X, each means Y the request names, and how X could still fail with Y built. */
function framing(doc: string): { x: string; ys: string[]; counters: { label: string; text: string }[] } {
  const page = pageOf(doc);
  if (page) return framingOf(page);
  const items: string[] = [];
  for (const l of splitlines(section(doc, "Vấn đề", "Problem") ?? "")) {
    if (match(String.raw`\s*[-*]\s`, l)) items.push(strip(sub(String.raw`^\s*[-*]\s+|\*\*`, "", l)));
    else if (items.length && match(String.raw`\s+\S`, l)) items[items.length - 1] += " " + strip(l); // a wrapped line
  }
  const counters = items.flatMap((i) => { const m = match(String.raw`(?:Phản ví dụ|Counterexample)\s*(\d*)[^:]*:\s*(.*)$`, i, "i"); return m ? [{ n: m[1]!, text: m[2]! }] : []; })
    .filter((c) => c.text && !c.text.startsWith("<"));
  return {
    x: items.map((i) => match(String.raw`X\b[^:]*:\s*([^<\s].*)$`, i)?.[1]).find(Boolean) ?? "",
    ys: items.filter((i) => match(String.raw`Y(?:-?\d+)?(?![\wÀ-ỹ])`, i)),
    counters: counters.map((c, k) => ({ label: counters.length > 1 ? `Phản ví dụ ${c.n || k + 1}` : "Phản ví dụ", text: c.text })),
  };
}
/** Front.md A2: X, every Y with its class, and at least one counterexample. */
function framingProblems(doc: string): string[] {
  const { x, ys, counters } = framing(doc), probs: string[] = [], notes = pageOf(doc) !== null;
  const how = (note: string, line: string): string => (notes ? `note \`${note}\` behind the sentence that says it` : `\`- ${line}\` line`);
  if (!x) probs.push(`Problem: no ${how("X", "X (vấn đề gốc): …")}: what blocks the person, without the means the request names`);
  if (!ys.length) probs.push(`Problem: no ${how("Y-1 · fixed | candidate", "Y (cách làm được nêu): …")}; the request names no means: \`Y · none\``);
  for (const y of ys) if (!search(String.raw`\b(?:fixed|candidate|none)\b`, y) || search(String.raw`fixed\s*\|\s*candidate`, y)) probs.push(`Problem: \`${cut(y, 0, 50)}\` has no class: fixed, candidate or none`);
  if (!counters.length) probs.push(`Problem: no ${how("Phản ví dụ", "Phản ví dụ: …")}: one situation in which Y is built exactly and X still fails`);
  return probs;
}
/** Each counterexample of the intent is answered in req.md: a rule that prevents it, or a no-go or concern that says it stays. */
function counterProblems(I: string, doc: string): string[] {
  const table = rows(section(doc, "Câu hỏi mở từ intent", "Open questions from intent") ?? "");
  const known = new Set([...rulesOf(doc)].map(([id]) => id).concat(findall(String.raw`^\s*[-*]\s*\**((?:NG|C)-\d+)\b`, doc, "m")));
  return framing(text(P(I, "intent"))).counters.flatMap(({ label, text: what }) => {
    const row = table.find((r) => match(escape(label) + String.raw`(?!\s*\d)`, strip(r[0]!, "*` "), "i"));
    const cited = findall(String.raw`\b(?:R-\d+[a-z]?|NG-\d+|C-\d+)\b`, row?.slice(1).join(" ") ?? ""), gone = cited.filter((c) => !known.has(c));
    if (gone.length) return [`${label}: ${gone.join(", ")} is not in req.md`];
    return cited.length ? [] : [`${label} (${cut(what, 0, 90)}): nothing in req.md answers it. Add the row \`| ${label} | R-n |\` to "Câu hỏi mở từ intent": the rule that prevents it, or the NG-n or C-n that says it stays`];
  });
}

/** What the software will do about an ask (clarify.md "Decide each ask"). Only `add` and `fix` can lead to an intent. */
const DECISIONS: [RegExp, string][] = [[/hướng dẫn|\bexplain\b/i, "explain"], [/thiết lập|\bset\b/i, "set"], [/sửa lỗi|\bfix\b/i, "fix"], [/làm mới|\badd\b/i, "add"], [/hỏi lại|\bask\b/i, "ask"]];
interface Need { n: string; decision: string; body: string }

/** The `## 1 · <ask>: <decision>` sections of needs.md. An unreadable decision is "". */
function needsOf(doc: string): Need[] {
  return resplit("^## +", doc, 0, "m").slice(1).flatMap((part) => {
    const [head, , body] = partition(part, "\n"), m = match(String.raw`(\d+)\s*·`, head);
    if (!m) return [];
    const said = DECISIONS.filter(([re]) => re.test(head.slice(head.lastIndexOf(":") + 1)));
    return [{ n: m[1]!, decision: said.length === 1 ? said[0]![1] : "", body }];
  });
}

/** What the one who builds, and the one who decides, miss most when it is not told (measured 2026-12-24). */
const PARTS: [RegExp, string, string][] = [
  [/^\*\*\s*(?:Đặt vào phần mềm hôm nay|Put into today)/im, "Đặt vào phần mềm hôm nay thì", "go through the request in today's program with real data and say what breaks, or that nothing does"],
  [/^\*\*\s*(?:Đạt khi|Done when)/im, "Đạt khi", "say which case, with which numbers, shows that it works"],
];

/** needs.md (clarify.md): each ask has a labelled case, today's result with a source, one decision; what is not certain is asked. */
function lintNeeds(I: string): string[] {
  const doc = text(P(I, "needs")), probs: string[] = [];
  if (!doc) return ["needs.md is missing (clarify.md, templates/needs.md)"];
  const needs = needsOf(doc), asked = new Set<string>(), sources = section(doc, "Nguồn", "Sources") ?? "";
  if (!needs.length) return ["needs.md: no ask of the form `## 1 · <ask>: <decision>` (templates/needs.md)"];
  for (const [, list] of finditer(String.raw`\((?:mục|items?)\s+(\d+(?:\s*(?:,|và|and)\s*\d+)*)`, section(doc, "Câu hỏi", "Questions") ?? "", "i"))
    for (const n of findall(String.raw`\d+`, list!)) asked.add(n);
  for (const { n, decision, body } of needs) {
    const line = (...names: string[]): string => splitlines(body).find((l) => names.some((x) => l.startsWith(`- **${x}:**`))) ?? "";
    const wants = line("Muốn", "Wants"), today = line("Hôm nay", "Today"), next = line("Sẽ làm", "Next");
    const top = words([wants, today, next].join(" ")).length;
    if (top > 160) WARNINGS.push(`${n}: its first three lines have ${top} words; a person reads them in half a minute (about 120 words): the detail stands in the parts below them`);
    if (decision === "add") for (const [re, name, why] of PARTS) if (!re.test(body)) WARNINGS.push(`${n}: no part "${name}": ${why}`);
    const lost = /CHƯA HIỂU|NOT UNDERSTOOD/.test(wants), guess = /ĐOÁN|GUESS/.test(wants);
    if (!decision) probs.push(`${n}: the heading ends with one decision: hướng dẫn, thiết lập, sửa lỗi, làm mới or hỏi lại (an ask that needs two is two asks)`);
    for (const [name, l] of [["Muốn", wants], ["Hôm nay", today], ["Sẽ làm", next]]) if (!l || /<[^>\s][^>]*>/.test(l.replace(/`[^`]*`/g, ""))) probs.push(`${n}: \`${name}\` is missing or still holds a placeholder`);
    if (wants && !lost && !guess && !/RÕ|CLEAR/.test(wants)) probs.push(`${n}: the case has no label (RÕ, ĐOÁN or CHƯA HIỂU)`);
    if (lost && decision && decision !== "ask") probs.push(`${n}: CHƯA HIỂU, and still a decision: nothing is built from an ask nobody understood; ask, or split off the part that is clear`);
    if ((lost || decision === "ask") && !asked.has(n)) probs.push(`${n}: not understood, and no question names it (\`(mục ${n}, <who> trả lời) …\` under Câu hỏi)`);
    else if (guess && !asked.has(n) && !search(String.raw`(?:^|[\s*,;:(])(?:vì|because)\s+[^\s<]`, wants, "i")) probs.push(`${n}: a guess says what points to it (\`**ĐOÁN** vì …\`); when nothing does and the other reading leads to different work, a question names it`);
    const cites = findall(String.raw`\[(\d+(?:\s*,\s*\d+)*)\]`, today).flatMap((c) => findall(String.raw`\d+`, c));
    if (today && !cites.length && !search(String.raw`(?:chưa biết|not known)\s*:\s*\S`, today, "i")) probs.push(`${n}: \`Hôm nay\` has no source [n]; nothing found: \`chưa biết: <where you looked>\``);
    for (const c of cites) if (!search(String.raw`^\s*${c}[.)]\s+\S`, sources, "m")) probs.push(`${n}: source [${c}] is not in the list under Nguồn`);
  }
  return probs;
}

/** Lines of needs.md, in the asks this intent serves, with a rule that holds or something that breaks when the request meets today's program. */
function foundLines(I: string, intent: string): number[] {
  const served = new Set(findall(String.raw`\bneeds\.md#(\d+)`, intent)), out: number[] = [];
  let ask = false, part = false;
  splitlines(text(P(I, "needs"))).forEach((l, i) => {
    if (l.startsWith("## ")) { ask = served.has(match(String.raw`## +(\d+)\s*·`, l)?.[1] ?? ""); part = false; }
    else if (/^\*\*[^*]+\*\*/.test(l)) part = FOUND.test(l);
    else if (ask && part && match(String.raw`(?:[-*]|\d+\.)\s+[^\s<]`, l)) out.push(i + 1);
  });
  return out;
}
const FOUND = /^\*\*\s*(?:Quy tắc đã có|Đặt vào phần mềm hôm nay|Rules that hold|Put into today)/i;
/** `needs.md:12`, or 12 inside `needs.md:10-14`, also in a list `needs.md:10, 12`. */
const cites = (doc: string, n: number): boolean => finditer(String.raw`\bneeds\.md:([\d\s,–-]+)`, doc).some((m) =>
  m[1]!.split(",").some((x) => { const [a, b] = x.split(/[–-]/).map((v) => Number(v.trim()) || 0); return n === a || (!!b && n >= a! && n <= b); }));

/** With a needs.md, the intent names the asks it serves (`needs.md#2` in its notes), and only asks that lead to a change. */
function servedProblems(I: string, doc: string): string[] {
  const needs = needsOf(text(P(I, "needs")));
  if (!needs.length) {
    if (layout2(I)) WARNINGS.push("there is no needs.md: the request was not made clear first, and nothing but this page tells the person and the builder what was found (clarify.md)");
    return [];
  }
  const probs: string[] = [], cited = [...new Set(findall(String.raw`\bneeds\.md#(\d+)`, doc))], open = lintNeeds(I).length;
  if (open) probs.push(`needs.md has ${open} problem(s): \`lint needs\` first`);
  if (!cited.length) probs.push("Notes: no note says which ask of needs.md this intent serves (`needs.md#<n>`)");
  for (const c of cited) {
    const need = needs.find((x) => x.n === c);
    if (!need) probs.push(`needs.md#${c}: there is no such ask`);
    else if (need.decision !== "add" && need.decision !== "fix") probs.push(`needs.md#${c}: decided as "${need.decision}" there, so it gets no intent. New evidence: change needs.md first`);
  }
  return probs;
}

function lintIntent(I: string): string[] {
  const doc = text(P(I, "intent")), disc = text(P(I, "discovery")), probs: string[] = [];
  if (!doc) return ["intent.md is missing"];
  const lines = splitlines(doc), first = lines.findIndex((l) => l.startsWith("## "));
  const head = lines.slice(0, first < 0 ? lines.length : first).filter((l) => strip(l));
  if (head.length < 2 || !head[0]!.startsWith("# ") || !head[1]!.startsWith("Status:") || head.length > 3 || (head[2] && !ASK_LINE.test(head[2])))
    probs.push("Header: before the first section only the title, one `Status:` line and one line `**Cần bạn:** …` (templates/intent.md)");
  if (layout2(I)) probs.push(...framingProblems(doc));
  probs.push(...servedProblems(I, doc));
  const page = pageOf(doc), approved = search(String.raw`^Status:\s*approved`, doc, "mi") !== null;
  if (page) {
    probs.push(...pageProblems(page));
    WARNINGS.push(...pageHints(page).map((h) => `the page, ${h}`));
    for (const n of page.notes) {
      if (/^LEAD/i.test(n.kind) ? !n.detail && !n.source : !n.source) probs.push(`Notes: note ${n.n} (${n.kind}) has no source`);
      else if (n.source && !(/^(?:LEAD|Y\b.*none)/i.test(n.kind))) probs.push(...sourceProblems(I, n.source, packOf(disc), `Note ${n.n}`));
    }
  } else {
    if (lines.length > 60) probs.push(`intent.md has ${lines.length} lines; the limit is 60`);
    if (layout2(I) && !approved) probs.push("intent.md has the form of an older version, which a person cannot read at Gate 1. Write the page and its notes as in templates/intent.md; an intent approved before keeps its form");
  }
  const qs = questions(doc), known = new Set(findall(String.raw`^- (U-\d+) ·`, disc, "m"));
  for (const { id: q, line, options } of qs) {
    if (options.length < 2 || options.length > 3) probs.push(`${q}: needs 2–3 options, has ${options.length}`);
    if (options.filter((o) => match(RECOMMENDED, o)).length !== 1) probs.push(`${q}: exactly one option marked (Đề xuất)/(Recommended)`);
    if (options.length && !match(RECOMMENDED, options[0]!)) probs.push(`${q}: the recommended option comes first`);
    for (const o of options) if (!/→|:\s*\S/.test(o)) probs.push(`${q}: option without what follows from it (\`<option>: <what it gives>, but <what it costs>\`): ${cut(strip(o), 0, 50)}`);
    const us = findall(String.raw`\bU-\d+\b`, page ? page.notes.filter((n) => match(String.raw`(?:Q-|Câu |Question )${q.slice(2)}(?!\d)`, n.kind, "i")).map((n) => `${n.detail} ${n.source}`).join(" ") : line);
    if (!us.length) probs.push(`${q}: cites no U-n`);
    for (const u of us) {
      if (!known.has(u)) probs.push(`${q}: ${u} is not in discovery.md's Unknown log`);
      else if (layout2(I) && settled(search(String.raw`^- ${u} ·.*$`, disc, "m")?.[0] ?? "") !== "person")
        WARNINGS.push(`${q}: ${u} does not end with \`→ person: <why nothing points to an answer> · <what a wrong pick costs>\`; if something points to one, take it as an assumption instead of asking (front.md A3)`);
    }
  }
  for (const { id, line, options } of approved ? [] : qs) {
    const size = words([line, ...options].join(" ")).length;
    if (size > QUESTION_WORDS) WARNINGS.push(`${id}: ${size} words; a question is decided fast when it takes about 70: the question, our pick with one reason the person recognises, the other options with what each gives and costs. The rest goes into its note`);
  }
  if (qs.length && !approved) {
    const before = askedElsewhere(I);
    for (const { id, line } of qs) for (const b of before) if (alike(line, b.q))
      WARNINGS.push(`${id} was ${b.answer ? `answered in ${b.where}: "${cut(b.answer, 0, 80)}". Is it the same matter? Then cite that answer` : `asked in ${b.where} too. Is it the same matter? Then name that wave`} instead of asking again (front.md A3)`);
  }
  if (qs.length > 3 && !approved) WARNINGS.push(`${qs.length} open questions: more than three means the need is not understood yet; research the whole job again before you ask (front.md A3)`);
  const entry = page ? entryOf(page) : entryRow(section(doc, "Hành trình", "Journey") ?? "");
  if (!entry) probs.push(page ? "Notes: no note `Điểm vào` / `Entry` with its C-n, behind the sentence that says where the person starts" : "Journey: no `Điểm vào` / `Entry` row");
  else if (search(String.raw`^\|\s*(C-\d+)\s*\|`, section(disc, "Attach candidates") ?? "", "m")) {
    const row = entry.join(" | "), cited = findall(String.raw`\bC-\d+\b`, row);
    if (!cited.length) probs.push("Journey: the entry row cites no attach candidate C-n from discovery.md");
    else if (!cited.includes("C-1")) {
      const asked = findall(String.raw`\bQ-\d+\b`, row);
      const options = qs.filter((q) => asked.includes(q.id)).map((q) => q.options.join(" ")).join(" ");
      if (!search(String.raw`not C-1:\s*\S`, row) && !options.includes("C-1"))
        probs.push("Journey: entry is not C-1 (where the person is at that moment); say `not C-1: <reason>` or ask it as a question with C-1 as an option");
    }
  }
  return probs;
}

const QUOTE = re("«([^»]+)»");
const URL_ = re("https?://[^\\s`|)»«;,]+");
const PATH = re("`?((?:[\\w.-]+/)+[\\w.-]+\\.[A-Za-z0-9]+)(?::(\\d+)(?:-(\\d+))?)?`?");
const CHECK = re("^(?:(?:when|after)\\s+`|has\\s+`|none\\s+`|max\\s+`|order\\s+`|review:\\s*\\S)", "i");
/** `CX:…` and `AUD:…`: shorthands for notes outside the repository. */
const SHORTHAND = re("`?(?:CX|AUD):[^`;]*`?");
const isImage = (p: string): boolean => [".png", ".jpg", ".jpeg", ".webp"].some((x) => p.toLowerCase().endsWith(x));

// Lessons stay short, current and few: a wave reads group summaries plus the lessons that share terms with the request.
const LESSON_MAX = 200, LESSONS_MAX = 40, STALE_DAYS = 90, ARCHIVE_DAYS = 180;
const DATE = re(String.raw`\d{4}-\d{2}-\d{2}`);
const SUMMARY = re(String.raw`^(?:Summary|Tóm tắt)\s*:\s*(\S.*)$`, "i");
const ARCHIVE_HEAD = "# Archived lessons\n\nMoved out of lessons.md: outdated, or not confirmed for a long time. Waves do not read this file;"
  + " move a row back with a fresh source when it holds again.\n\n| Date | Lesson | Archived | Source |\n|---|---|---|---|\n";
export const WARNINGS: string[] = [];

/** Columns of a lesson table by their index; `head` is the line of its header. */
interface Columns { head: number; date: number | null; lesson: number; confirmed: number | null; vi: boolean }
interface Lesson { n: number; group: string; summary: string; cells: string[]; cols: Columns }

/** Active lessons: rows of lessons.md tables whose header has a lesson column and ends with the source column. */
function lessonRows(pack: string): Lesson[] {
  const out: Lesson[] = [];
  let group = "", summary = "", cols: Columns | null = null;
  splitlines(text(at(pack, "lessons.md"))).forEach((line, i) => {
    if (line.startsWith("## ")) {
      [group, summary, cols] = [strip(line.slice(3)), "", null];
      return;
    }
    const m = match(SUMMARY, strip(line));
    if (m) {
      summary = strip(m[1]!);
      return;
    }
    if (!line.startsWith("|")) {
      cols = null; // any other line ends a table
      return;
    }
    if (match(DIVIDER, line)) return;
    const cells = splitCells(line);
    if (cols) {
      out.push({ n: i + 1, group, summary, cells, cols });
      return;
    }
    const names = cells.map((c) => c.toLowerCase());
    const find = (...ks: string[]): number | null => { const k = names.findIndex((c) => ks.some((x) => c.startsWith(x))); return k < 0 ? null : k; };
    const lesson = find("lesson", "bài học");
    if (lesson !== null && find("source", "nguồn") === cells.length - 1)
      cols = { head: i + 1, date: find("date", "ngày"), lesson, confirmed: find("confirmed", "xác nhận"), vi: names.at(-1)!.includes("nguồn") };
  });
  return out;
}

function cell(r: Lesson, key: "date" | "lesson" | "confirmed" | "source"): string {
  const i = key === "source" ? r.cells.length - 1 : r.cols[key];
  return i === null ? "" : r.cells[i] ?? "";
}

/** The date when the text is one, YYYY-MM-DD or YYYYMMDD. */
function isoDate(s: string): string | null {
  const m = /^(\d{4})(-?)(\d\d)\2(\d\d)$/.exec(s);
  if (!m || m[1] === "0000") return null;
  const iso = `${m[1]}-${m[3]}-${m[4]}`, d = new Date(iso + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(iso) ? iso : null;
}
const daysSince = (day: string, today: string): number => (Date.parse(today + "T00:00:00Z") - Date.parse(day + "T00:00:00Z")) / 86_400_000;

/** Date a lesson was last confirmed by a wave, else the date it was written. */
function lastSeen(r: Lesson): string | null {
  for (const key of ["confirmed", "date"] as const) {
    const m = search(DATE, cell(r, key)), day = m && isoDate(m[0]);
    if (day) return day;
  }
  return null;
}

/** Warnings that keep lessons.md readable: summaries, one short line each, a cap, duplicates, stale rows. */
function lintLessons(pack: string, today: string): string[] {
  const warns: string[] = [], rs = lessonRows(pack);
  for (const g of new Set(rs.map((r) => r.group)))
    if (!rs.find((r) => r.group === g)!.summary)
      warns.push(`lessons.md: group '${g || "(no heading)"}' has no \`Summary:\` line under its heading; waves read summaries, not the whole file`);
  if (rs.length > LESSONS_MAX) warns.push(`lessons.md: ${rs.length} lessons, cap ${LESSONS_MAX}: merge the similar pairs, or archive what no wave needs`);
  for (const r of rs) {
    const les = cell(r, "lesson");
    if (len(les) > LESSON_MAX)
      warns.push(`lessons.md:${r.n}: ${len(les)} characters, cap ${LESSON_MAX}: one line \`situation → what to do\`; the story belongs in the source file`);
    else if (!les.includes("→") && !les.includes("->")) warns.push(`lessons.md:${r.n}: write it as \`situation → what to do\``);
    const seen = lastSeen(r), days = seen ? daysSince(seen, today) : 0;
    if (days > STALE_DAYS)
      warns.push(`lessons.md:${r.n}: not confirmed for ${days} days: confirm it in a wave (\`applies\`) or mark it \`outdated\`;`
        + ` \`lessons apply\` archives it after ${ARCHIVE_DAYS}`);
  }
  const bg = rs.map((r) => [r.n, bigrams(cell(r, "lesson"))] as const);
  bg.forEach(([a, x], i) => {
    for (const [b, y] of bg.slice(i + 1)) if (similar(x, y)) warns.push(`lessons.md:${a} and :${b} say much the same: merge them into one line`);
  });
  return warns;
}

/** Repo paths and images cited in a source cell; URLs and the CX:/AUD: shorthands are left out. */
const sourcePaths = (src: string): string[] => finditer(PATH, sub(URL_, " ", sub(SHORTHAND, "", sub(QUOTE, " ", src)))).map((m) => m[1]!);

function inPack(pack: string, name: string): boolean {
  const same = path.sep === "\\" ? (a: string): boolean => a.toLowerCase() === name.toLowerCase() : (a: string): boolean => a === name;
  return walk(pack).some((p) => same(path.basename(p)));
}

function missingSource(pack: string, p: string, repos: string[]): boolean {
  return isImage(p) ? !inPack(pack, nameOf(p)) : ![...repos, pack, at(pack, "ui")].some((r) => exists(at(r, p)));
}

/** Case folding: ß and ss, ς and σ compare as equal; the dotless ı stays a letter of its own. */
const fold = (s: string): string => s.replace(/[^\0-\x7f]/gu, (c) => (c === "ı" ? c : c.toLowerCase().toUpperCase().toLowerCase())).replace(/[A-Z]+/g, (c) => c.toLowerCase());
const PLAIN: Record<string, string> = { "“": '"', "”": '"', "‘": "'", "’": "'", "–": "-", "—": "-", "\u00a0": " " };
function norm(s: string): string {
  const plain = fold(s.normalize("NFC")).replace(/[“”‘’–—\u00a0]/g, (c) => PLAIN[c]!);
  return strip(sub(String.raw`\s+`, " ", plain.replace(/[`*_]/g, "")));
}

/** An error the lint prints by name after the URL: the names of the first release, so notes and logs stay comparable. */
class PageError extends Error {
  constructor(name: string, message = name) { super(message); this.name = name; }
}
const FILE_ERRORS: Record<string, string> = {
  EACCES: "PermissionError", EPERM: "PermissionError", ENOENT: "FileNotFoundError", ENOTDIR: "NotADirectoryError", EISDIR: "IsADirectoryError", EEXIST: "FileExistsError",
};
function errorName(e: unknown): string {
  const code = (e as NodeJS.ErrnoException).code;
  return code && code.startsWith("E") && !code.startsWith("ERR_") ? FILE_ERRORS[code] ?? "OSError" : (e as Error).name;
}

interface Target { tls: boolean; host: string; path: string; url: string }

/** Host and path of a URL as it is written: nothing is normalised or percent-encoded. */
function target(url: string): Target {
  const hash = url.lastIndexOf("#"), m = /^(https?):\/\/([^/?#]*)([^]*)$/i.exec(hash < 0 ? url : url.slice(0, hash));
  if (!m || !m[2]) throw new PageError("URLError", "no host given");
  return { tls: m[1]!.toLowerCase() === "https", host: m[2], path: m[3]!.startsWith("/") ? m[3]! : "/" + m[3], url };
}

/** Name and port to connect to for `host`, `host:port` or `[::1]:port`. */
function address(host: string, tls: boolean): { host: string; port: number } {
  const colon = host.lastIndexOf(":"), given = colon > host.lastIndexOf("]") ? host.slice(colon + 1) : null;
  if (given && !/^\d+$/.test(given)) throw new PageError("InvalidURL", `nonnumeric port: ${given}`);
  const name = (given === null ? host : host.slice(0, colon)).replace(/^\[(.*)\]$/, "$1");
  if (/[\0-\x20\x7f]/.test(name)) throw new PageError("InvalidURL");
  return { host: /[^\0-\x7f]/.test(name) ? domainToASCII(name) : name, port: given ? Number(given) : tls ? 443 : 80 };
}

/** What a request line and a Host header can carry. */
function checkSendable(line: string, host: string): void {
  if (/[\0-\x20\x7f]/.test(line)) throw new PageError("InvalidURL");
  if (/[^\0-\x7f]/.test(line) || /[^\0-\xff]/.test(host)) throw new PageError("UnicodeEncodeError");
}

/** The proxy the environment names for a URL (http_proxy, https_proxy, no_proxy; lower case wins), or null. */
function proxyFor(t: Target): { tls: boolean; host: string; headers: http.OutgoingHttpHeaders } | null {
  const setting = (name: string): string => {
    const lower = process.env[name + "_proxy"];
    if (lower !== undefined) return lower;
    if (name === "http" && "REQUEST_METHOD" in process.env) return ""; // a web server sets HTTP_PROXY from a request header
    return Object.entries(process.env).find(([k, v]) => v && k.toLowerCase() === name + "_proxy")?.[1] ?? "";
  };
  const proxy = setting(t.tls ? "https" : "http"), no = setting("no");
  if (!proxy || no === "*") return null;
  const host = t.host.toLowerCase(), bare = host.replace(/:\d*$/, "");
  for (const x of no.split(",").map((n) => strip(n)).filter(Boolean)) {
    const n = x.replace(/^\.+/, "").toLowerCase();
    if (bare === n || host === n || bare.endsWith("." + n) || host.endsWith("." + n)) return null;
  }
  const m = /^(?:([a-z][a-z0-9+.-]*):\/\/)?(?:([^/]*)@)?([^/]*)/i.exec(proxy)!;
  const scheme = m[1]?.toLowerCase() ?? (t.tls ? "https" : "http");
  if (!t.tls && scheme !== "http" && scheme !== "https") throw new PageError("URLError", `unknown url type: ${scheme}`);
  const [user, , password] = partition(m[2] ?? "", ":");
  const auth = `${decodeURIComponent(user)}:${decodeURIComponent(password)}`;
  return {
    tls: scheme === "https", host: decodeURIComponent(m[3]!),
    headers: user && password ? { "Proxy-Authorization": "Basic " + Buffer.from(auth).toString("base64") } : {},
  };
}

const PAGE_TIMEOUT = 30_000;
/** One request. Rejects with URLError while connecting, and with the kind of break once the server was reached. */
async function ask(t: Target): Promise<http.IncomingMessage> {
  const via = proxyFor(t);
  const headers: http.OutgoingHttpHeaders = { "Accept-Encoding": "identity", Host: t.host, "User-Agent": "feature-wave source check", Connection: "close" };
  const connect = { agent: false as const, timeout: PAGE_TIMEOUT, autoSelectFamily: true, autoSelectFamilyAttemptTimeout: PAGE_TIMEOUT / 3 };
  const send = (options: https.RequestOptions, tls: boolean): Promise<http.IncomingMessage> => new Promise((done, fail) => {
    let reached = false, response: http.IncomingMessage | null = null;
    const req = (tls ? https : http).request({ ...connect, ...options });
    req.on("socket", (s) => s.once(tls ? "secureConnect" : "connect", () => { reached = true; }));
    req.on("timeout", () => (response ?? req).destroy(new PageError(reached ? "TimeoutError" : "URLError", "timed out")));
    req.on("error", (e: NodeJS.ErrnoException) => {
      if (e instanceof PageError) fail(e);
      else if (!reached) fail(new PageError("URLError", e.message));
      else fail(new PageError(e.code?.startsWith("HPE_") ? "BadStatusLine" : e.message === "socket hang up" ? "RemoteDisconnected" : "ConnectionResetError", e.message));
    });
    req.on("response", (res) => { response = res; done(res); });
    req.on("connect", (res, socket: Socket) => {
      if (res.statusCode === 200) done(Object.assign(res, { tunnel: socket }));
      else { socket.destroy(); fail(new PageError("URLError", `Tunnel connection failed: ${res.statusCode}`)); }
    });
    req.end();
  });
  if (via && !t.tls) {
    checkSendable(t.url, t.host);
    return send({ ...address(via.host, via.tls), path: t.url, headers: { ...headers, ...via.headers } }, via.tls);
  }
  const to = address(t.host, t.tls);
  checkSendable(t.path, t.host);
  if (!to.host.includes(":") && to.host.replace(/\.$/, "").split(".").some((x) => !x || x.length > 63)) throw new PageError("UnicodeError", "not a host name");
  if (to.port > 65535) throw new PageError("URLError", "no such port");
  const own = { ...to, path: t.path, headers };
  if (!via) return send(own, t.tls);
  const authority = `${to.host}:${to.port}`;
  let tunnel: http.IncomingMessage & { tunnel?: Socket };
  try { tunnel = await send({ ...address(via.host, true), method: "CONNECT", path: authority, headers: { Host: authority, ...via.headers } }, false); }
  catch (e) { throw new PageError("URLError", (e as Error).message); }
  return send({ ...own, servername: to.host, socket: tunnel.tunnel } as https.RequestOptions, true);
}

function readBody(res: http.IncomingMessage): Promise<Buffer> {
  return new Promise((done, fail) => {
    const parts: Buffer[] = [];
    res.on("data", (b: Buffer) => parts.push(b));
    res.on("end", () => done(Buffer.concat(parts)));
    res.on("error", (e) => fail(e instanceof PageError ? e : new PageError("IncompleteRead", e.message)));
  });
}

/** The address a redirect names, seen from the page that sent it. */
function redirected(from: string, location: string): string {
  const to = location.replace(/[^\x21-\x7e]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0"));
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(to)?.[1]!.toLowerCase();
  if (scheme && scheme !== "http" && scheme !== "https") throw new PageError(scheme === "ftp" ? "URLError" : "HTTPError", `redirect to ${to}`);
  const full = to.startsWith("//") ? from.slice(0, from.indexOf(":") + 1) + to : to;
  return scheme || to.startsWith("//") ? full.replace(/^(\w+:\/\/[^/?#]+)(?=$|[?#])/, "$1/") : new URL(to, from).href;
}

/** GET of a public page, redirects followed: at most 10 addresses, each at most 4 times. */
async function download(address: string): Promise<Buffer> {
  let url = /[^\x00-\x7f]/.test(address) ? new URL(address).href : address; // letters outside ASCII travel percent-encoded
  const visited = new Map<string, number>();
  for (let first = true; ; first = false) {
    const res = await ask(target(url)), code = res.statusCode ?? 0;
    if (code >= 200 && code < 300) return readBody(res);
    const location = res.headers.location ?? res.headers.uri;
    if (![301, 302, 303, 307, 308].includes(code) || typeof location !== "string") { res.destroy(); throw new PageError("HTTPError", `HTTP Error ${code}`); }
    let next: string;
    try {
      next = redirected(url, location);
      if (!first && ((visited.get(next) ?? 0) >= 4 || visited.size >= 10)) throw new PageError("HTTPError", "redirect loop");
    } catch (e) { res.destroy(); throw e; }
    visited.set(next, (visited.get(next) ?? 0) + 1);
    await readBody(res);
    url = next;
  }
}

/** Text of a page, from the cache or fetched once; null offline without a cached copy. */
async function pageText(url: string, offline: boolean): Promise<string | null> {
  const cache = at(os.homedir(), ".cache/feature-wave/pages", createHash("sha1").update(url).digest("hex") + ".txt");
  if (isFile(cache)) return readUtf8(cache);
  if (offline) return null;
  const raw = (await download(url)).toString("utf8");
  const body = unescapeHtml(sub("<[^>]+>", " ", sub(String.raw`(?is)<(script|style|noscript)[^>]*>.*?</\1>`, " ", raw)));
  mkdirs(path.dirname(cache));
  writeText(cache, body);
  return body;
}

interface Stats { ok: number; offline: number }
/** Problems for the «quotes» of one source cell: each must be found in one of the cell's sources. */
async function verifyCell(pack: string, src: string, repos: string[], offline: boolean, stats: Stats): Promise<string[]> {
  const probs: string[] = [], quotes = findall(QUOTE, src).map((q) => strip(q));
  const rest = sub(QUOTE, " ", src), urls = findall(URL_, rest), paths = finditer(PATH, sub(URL_, " ", rest));
  for (const m of paths) if (isImage(m[1]!) && !inPack(pack, nameOf(m[1]!))) probs.push(`image ${m[1]} not in the pack`);
  for (const q of quotes) {
    if (words(q).length < 3) {
      probs.push(`quote «${q}» is shorter than 3 words`);
      continue;
    }
    const wanted = norm(q), where: string[] = [];
    if (await onPage(urls, wanted, offline, stats, where) || inFile(paths, wanted, repos, where)) {
      stats.ok++;
      continue;
    }
    if (!urls.length && !paths.length) where.push("no URL or path to look in");
    else if (!where.length) where.push("only images, which cannot prove a quote");
    if (!where.some((w) => w.endsWith("offline"))) probs.push(`quote «${cut(q, 0, 60)}» not found: ` + where.join("; "));
  }
  return probs;
}

async function onPage(urls: string[], wanted: string, offline: boolean, stats: Stats, where: string[]): Promise<boolean> {
  for (const u of urls) {
    let t: string | null;
    try { t = await pageText(u, offline); }
    catch (e) { // network or HTTP error: the quote stays unproven
      where.push(`${u}: ${errorName(e)}`);
      continue;
    }
    if (t === null) {
      stats.offline++;
      where.push(`${u}: offline`);
      continue;
    }
    if (norm(t).includes(wanted)) return true;
    where.push(`not on ${u}`);
  }
  return false;
}

function inFile(paths: RegExpExecArray[], wanted: string, repos: string[], where: string[]): boolean {
  for (const m of paths) {
    const p = m[1]!, f = repos.map((r) => at(r, p)).find(isFile);
    if (f === undefined) {
      if (!isImage(p)) where.push(`${p} not found under --repo`);
      continue;
    }
    const lines = splitlines(fs.readFileSync(f, "utf8").replace(/\r\n?/g, "\n"));
    const a = int(m[2] || "1"), b = m[3] || m[2] ? int((m[3] || m[2])!) : lines.length;
    if (norm(lines.slice(Math.max(0, a - 6), b + 5).join(" ")).includes(wanted)) return true;
    let hit = lines.findIndex((l) => norm(l).includes(wanted)) + 1;
    if (!hit) hit = lines.findIndex((_, i) => norm(lines.slice(i, i + 3).join(" ")).includes(wanted)) + 1;
    where.push(hit ? `in ${p} at line ${hit}, not at ${a}-${b}` : `not in ${p}`);
  }
  return false;
}

async function lintPack(pack: string, verify: boolean, repos: string[], offline: boolean, today: string | null): Promise<string[]> {
  pack = pure(pack);
  const probs: string[] = [], stats: Stats = { ok: 0, offline: 0 };
  WARNINGS.push(...lintLessons(pack, today ?? strftime("%Y-%m-%d")));
  if (!isFile(at(pack, "README.md"))) // a pack the retro just started holds lessons only
    WARNINGS.push("README.md missing: add the product in 10 lines and its `- Help sites:` (packs.md Layout)");
  else if (!search("^- Help sites.*https?://", text(at(pack, "README.md")), "m")) probs.push("README.md: no `- Help sites:` line with URLs");
  const ids = new Set<string>();
  let checkCol = -1;
  for (const name of ["capabilities.md", "lessons.md", "glossary.md", "ux.md"]) {
    let sourced = false, prevOk = true, n = 0;
    for (const line of splitlines(text(at(pack, name)))) {
      n++;
      if (!line.startsWith("|")) {
        sourced = false; // a table ends; the next header decides again
        continue;
      }
      if (match(DIVIDER, line)) continue;
      const cells = splitCells(line), src = cells.at(-1)!;
      if (fullmatch("(Source|Sources|Nguồn)", src, "i")) {
        sourced = true; // header row of a table whose last column is the source
        checkCol = cells.findIndex((c) => fullmatch("(Kiểm|Check)", c, "i"));
        continue;
      }
      if (!sourced) continue;
      const ok: boolean = match("(như trên|same as above|ditto)", src, "i") ? prevOk
        : Boolean(search(String.raw`https?://|screens/|[\w.-]+/[\w./-]+|\.(?:ts|py|md|vue|js|json|cs)\b`, sub(SHORTHAND, "", src))) || line.toLowerCase().includes("unverified");
      prevOk = ok;
      if (!ok) probs.push(`${name}:${n}: no primary source (URL, repo path or screens/); mark \`unverified\` or add one`);
      if (repos.length)
        for (const p of new Set(sourcePaths(src)))
          if (missingSource(pack, p, repos))
            WARNINGS.push(`${name}:${n}: source ${p} is gone (not under --repo or the pack): check the fact again, then fix the source or archive the row`);
      if (name === "ux.md") {
        const id = cells[0]!;
        if (!fullmatch(String.raw`UX-\d+`, id)) probs.push(`ux.md:${n}: first cell must be the pattern ID UX-n`);
        else if (ids.has(id)) probs.push(`ux.md:${n}: duplicate ${id}`);
        ids.add(id);
        if (checkCol < 0 || !match(CHECK, cells[checkCol] ?? ""))
          probs.push(`ux.md:${n}: Check cell needs proto-check rules (has/none/max/order, when/after) or \`review: <what>\``);
        if (ok && !src.toLowerCase().includes("unverified") && !search(QUOTE, src)) probs.push(`ux.md:${n}: primary source without a «verbatim quote»`);
      }
      if (verify && search(QUOTE, src)) for (const x of await verifyCell(pack, src, repos, offline, stats)) probs.push(`${name}:${n}: ${x}`);
    }
  }
  if (verify) print(`sources: ${stats.ok} quote(s) found` + (stats.offline ? `, ${stats.offline} not checked (offline, no cache)` : ""));
  return probs;
}

/** What a wave reads instead of the whole lessons.md: each group's summary, then the lessons sharing terms with the request. */
function showLessons(pack: string, request: string | null): string {
  const rs = lessonRows(pack), out: string[] = [];
  for (const g of new Set(rs.map((r) => r.group))) {
    const grp = rs.filter((r) => r.group === g), summary = grp[0]!.summary;
    out.push(`## ${g || "(no heading)"} (${grp.length}) · ${summary || "no summary, so every lesson of the group follows:"}`);
    if (!summary) out.push(...grp.map((r) => `- lessons.md:${r.n} · ${cell(r, "lesson")}`));
  }
  if (request) {
    const hits = new Set(matchingLessons(text(request), pack)), found = rs.filter((r) => hits.has(r.n));
    out.push("\nLessons sharing terms with the request (list each in discovery.md, Pack lessons):");
    out.push(...(found.length ? found.map((r) => `- lessons.md:${r.n} · ${cell(r, "lesson")} · ${cell(r, "source")}`) : ["- none"]));
  }
  out.push("\nOpen a group in lessons.md only when its summary bears on the request.");
  return out.join("\n");
}

const rowLine = (cells: string[]): string => "| " + cells.map((c) => c.replaceAll("|", "\\|")).join(" | ") + " |";

function similar(x: Set<string>, y: Set<string>): boolean {
  const n = common(x, y);
  return n >= 3 && n >= 0.4 * Math.min(x.size, y.size);
}

/** A source path relative to the wave folder, rewritten relative to where the wave runs, so it resolves later. */
function lasting(W: string, src: string): string {
  const p = search(URL_, src) ? undefined : search(PATH, src)?.[1];
  if (!p || !exists(at(W, p))) return src;
  return src.replaceAll(p, () => (path.relative(process.cwd(), at(W, p)) || ".").replaceAll(path.sep, "/"));
}

/** Changes a cell the row has; a row that is too short stops the run before anything is written. */
function setCell(cells: string[], i: number, value: string): void {
  if (i < 0) i += cells.length;
  if (i < 0 || i >= cells.length) throw new Error("lessons.md: a row has fewer cells than its header");
  cells[i] = value;
}

/**
 * At wave close: apply the wave's lesson changes to the pack as small edits, never a rewrite.
 * From discovery.md: `applies` → confirm, `outdated` → archive. From retro.md: ADD, EDIT, CONFIRM, OUTDATE.
 * Lessons unconfirmed for ARCHIVE_DAYS move to lessons-archive.md. Nothing is deleted.
 */
function applyLessons(W: string, given: string | null, wave: string | null, day: string | null): { probs: string[]; report: string[] } {
  const today = day ?? strftime("%Y-%m-%d");
  const see = search(String.raw`^See:\s*(\S+)/raw\.md`, text(P(W, "raw")), "m");
  const disc = text(P(see ? see[1]! : W, "discovery")), retro = text(at(W, "retro.md"));
  const named = strip(search(String.raw`^Pack:\s*([^·\n]+)`, retro, "m")?.[1] ?? "");
  const pk = given || (named && !named.startsWith("<") && named.toLowerCase() !== "none" ? named : null) || packOf(disc);
  if (!pk) return { probs: ["no pack: name it on retro.md's `Pack:` line or with --pack"], report: [] };
  const pack = home(strip(strip(pk), "`"));
  const stamp = `${today} ${wave || nameOf(W)}`, lf = at(pack, "lessons.md");
  const rs = new Map(lessonRows(pack).map((r) => [r.n, r]));
  const probs: string[] = [], confirm = new Set<number>(), archive = new Map<number, string>(), edit = new Map<number, [lesson: string, source: string]>();
  const adds: { group: string; summary: string; lesson: string; source: string }[] = [];

  // Another session may have added or moved lessons since this wave read them.
  const read = splitlines(text(at(see ? see[1]! : W, "work", "lessons-read.md"))), now = splitlines(text(lf));
  const lessonAt = (lines: string[], n: number, cols: Columns | undefined): string => (cols && lines[n - 1]?.startsWith("|") ? strip(splitCells(lines[n - 1]!)[cols.lesson] ?? "") : "");
  const moved = (n: number): number | null => { // the line that holds it now; null when another wave reworded or archived it
    const cols = rs.get(n)?.cols ?? [...rs.values()][0]?.cols, was = lessonAt(read, n, cols);
    if (!was || was === lessonAt(now, n, cols)) return n;
    return [...rs.values()].find((r) => strip(cell(r, "lesson")) === was)?.n ?? null;
  };
  const followed: string[] = [];
  /** The row a number of retro.md means. It was read at the start of the wave or just now: an EDIT is much the same as its lesson, so its words tell which. */
  const pick = (n: number | null, id: string, said = ""): number | null => {
    const to = n === null ? null : moved(n);
    if (n !== null && to !== n) {
      const cols = (rs.get(n) ?? [...rs.values()][0])?.cols, [was, is] = [read, now].map((x) => lessonAt(x, n, cols)) as [string, string];
      const near = (x: string): number => common(bigrams(said), bigrams(x)), [a, b] = [near(was), near(is)];
      const hit = a >= 2 && a >= 2 * b ? to : b >= 2 && b >= 2 * a ? n : null; // clearly one of the two
      if (hit !== null && rs.has(hit)) {
        if (hit !== n) followed.push(`${id}: the lesson of lessons.md:${n} is line ${hit} now`);
        return hit;
      }
      probs.push(`${id}: lessons.md changed since this wave read it. Line ${n} was “${was}”${to === null ? ", which another wave reworded or archived" : ""}; it is ${is ? `“${is}”` : "no lesson"} now. `
        + `Read it again (\`phase-a.mjs lessons ${pack} --request ${P(see ? see[1]! : W, "raw")}\`), then write the line of the lesson you mean`);
      return null;
    }
    if (n !== null && rs.has(n)) return n;
    probs.push(`${id}: lessons.md:${str(n)} is not a lesson row now (lessons.md changed since?)`);
    return null;
  };

  for (const row of rows(section(disc, "Pack lessons"))) {
    const v = row[1] ?? "";
    for (const n of findall(String.raw`lessons\.md:(\d+)`, row[0]!).map(int)) {
      const to = moved(n); // written right after the reading, so the number is followed without a question
      if (to === null) continue;
      if (match(String.raw`applies\s*:`, v, "i")) { if (rs.has(to) || pick(to, "discovery.md") !== null) confirm.add(to); }
      else if (match(String.raw`outdated\s*:`, v, "i") && (rs.has(to) || pick(to, "discovery.md") !== null)) archive.set(to, `${stamp} · outdated: ${sub(String.raw`(?i)^outdated\s*:\s*`, "", v)}`);
    }
  }
  for (const line of splitlines(retro)) {
    const cells = line.startsWith("|") ? splitCells(line) : [];
    if (cells.length < 5 || !fullmatch(String.raw`L-\d+`, cells[0]!)) continue;
    const id = cells[0]!, op = cells[2]!, les = cells[3]!, src = lasting(W, cells[4]!);
    const n = op.includes("lessons.md:") ? int(search(String.raw`lessons\.md:(\d+)`, op)![1]!) : null;
    const kind = words(op)[0] ?? "";
    if (["CONFIRM", "OUTDATE", "EDIT"].includes(kind)) {
      const k = pick(n, id, kind === "EDIT" ? les : "");
      if (k === null) continue;
      if (kind === "CONFIRM") confirm.add(k);
      else if (kind === "OUTDATE") archive.set(k, `${stamp} · outdated: ${les} (${src})`);
      else edit.set(k, [les, src]);
    }
    else if (kind === "ADD") {
      const [g, , s] = partition(op.slice(4), ":"), group = strip(g), summary = strip(s), big = bigrams(les);
      const dup = [...rs].find(([k, r]) => !archive.has(k) && similar(big, bigrams(cell(r, "lesson"))))?.[0];
      if (dup) probs.push(`${id}: much the same as lessons.md:${dup}; use \`EDIT lessons.md:${dup}\` instead of ADD`);
      else if (!summary && ![...rs.values(), ...adds].some((r) => r.group === group)) probs.push(`${id}: group '${group}' is new: write \`ADD ${group}: <one-line summary of the group>\``);
      else adds.push({ group, summary, lesson: les, source: src });
    }
  }
  if (probs.length) return { probs, report: [] };
  for (const [n, r] of rs) {
    const seen = lastSeen(r);
    if (!confirm.has(n) && !edit.has(n) && !archive.has(n) && seen && daysSince(seen, today) > ARCHIVE_DAYS) archive.set(n, `${stamp} · not confirmed since ${seen}`);
  }
  const touched = new Set(adds.map((a) => a.group)), heads = new Map<number, Columns>(), lastOf = new Map<string, number>();
  const widen = new Set<number>(); // tables without a Confirmed column that need one now
  for (const [k, r] of rs) {
    heads.set(r.cols.head, r.cols);
    if ((confirm.has(k) || edit.has(k) || touched.has(r.group)) && r.cols.confirmed === null) widen.add(r.cols.head);
    lastOf.set(r.group, Math.max(lastOf.get(r.group) ?? 0, k));
  }
  const lines = splitlines(text(lf)), out: string[] = [], report: string[] = [...followed];
  let table = 0;
  lines.forEach((old, at0) => {
    const i = at0 + 1;
    let line = old;
    if (heads.has(i)) table = i;
    else if (!line.startsWith("|")) table = 0;
    if (!archive.has(i)) {
      const cols = heads.get(table);
      if (cols && widen.has(table) && line.startsWith("|")) {
        const cells = splitCells(line);
        cells.splice(-1, 0, i === table ? (cols.vi ? "Xác nhận" : "Confirmed") : match(DIVIDER, line) ? "---" : "");
        line = rowLine(cells);
      }
      if (confirm.has(i) || edit.has(i)) {
        const cells = splitCells(line), change = edit.get(i);
        setCell(cells, cols!.confirmed ?? cells.length - 2, stamp);
        if (change) {
          setCell(cells, cols!.lesson, change[0]);
          setCell(cells, -1, change[1]);
        }
        report.push(`${change ? "edited" : "confirmed"}: lessons.md:${i}`);
        line = rowLine(cells);
      }
      out.push(line);
    }
    for (const { group, lesson, source } of adds) {
      if (lastOf.get(group) !== i) continue;
      const c = rs.get(i)!.cols;
      const cells = Array<string>(splitCells(lines[c.head - 1]!).length + (widen.has(c.head) ? 1 : 0)).fill("");
      setCell(cells, c.lesson, lesson);
      setCell(cells, -1, source);
      setCell(cells, c.confirmed ?? cells.length - 2, stamp);
      if (c.date !== null) setCell(cells, c.date, today);
      out.push(rowLine(cells));
      report.push(`added to '${group}': ${cut(lesson, 0, 60)}`);
    }
  });
  for (const group of touched) {
    if (lastOf.has(group)) continue;
    const own = adds.filter((a) => a.group === group);
    out.push("", `## ${group}`, `Summary: ${own.find((a) => a.summary)!.summary}`, "| Date | Lesson | Confirmed | Source |", "|---|---|---|---|",
      ...own.map((a) => rowLine([today, a.lesson, stamp, a.source])));
    own.forEach((a, k) => report.push(`added ${k ? "to" : "group"} '${group}'${k ? "" : " with"}: ${cut(a.lesson, 0, 60)}`));
  }
  mkdirs(pack);
  writeAtomic(lf, (out.length ? out.join("\n") : "# Lessons") + "\n");
  if (archive.size) {
    const arc = at(pack, "lessons-archive.md");
    let body = text(arc) || ARCHIVE_HEAD;
    for (const [n, why] of sorted(archive, (e) => e[0])) {
      const r = rs.get(n)!;
      body = rstrip(body, "\n") + "\n" + rowLine([cell(r, "date"), cell(r, "lesson"), `${r.group} · ${why}`, cell(r, "source")]) + "\n";
      report.push(`archived: lessons.md:${n} (${why})`);
    }
    writeText(arc, body);
  }
  if (retro) {
    const done = `Applied: ${today} · ${report.length} change(s) to ${pack}/lessons.md`;
    writeText(at(W, "retro.md"), search("^Applied:", retro, "m") ? sub("^Applied:.*$", done, retro, 1, "m") : retro + "\n" + done + "\n");
  }
  return { probs: [], report: report.length ? report : ["nothing to change"] };
}

const RULE = re(String.raw`^\s*[-*]\s*\**(R-\d+[a-z]?)\b(.*)$`, "m");
const SOURCE = re(String.raw`(?:nguồn|source)\s*:\s*(.+)$`, "i");
const LEAD_ONLY = re(String.raw`\bLEAD\s*:\s*\S`, "i");
const FILE_LINE = re(String.raw`\b[\w.-]+\.[A-Za-z0-9]{1,5}:\d+\b`); // App.tsx:40 at a repo root
const IDS = re(String.raw`\b(?:R|P|S|T|D|U|Q|C|K|G|L|AC|NG|UX)-?\d+[a-z]?\b`); // R-2a, P1, S1, UX-3: identifiers, not numbers a rule sets

const hasLine = (lines: string[], n: number): boolean => n >= 1 && n <= lines.length && strip(lines[n - 1]!) !== "";

/** Each reference in a source cell must point at something that exists. */
function sourceProblems(I: string, src: string, pack: string | null, where: string): string[] {
  const probs: string[] = [];
  let found = false;
  for (const [, f, n] of finditer(String.raw`\b(needs|intent|discovery-web|discovery|decisions|raw|req|spec)\.md:(\d+)`, src)) {
    found = true;
    if (!hasLine(splitlines(text(P(I, CITE[f!] ?? "req"))), int(n!))) probs.push(`${where}: ${f}.md:${n} is not a line with content`);
  }
  if (search(String.raw`\bneeds\.md#\d+`, src)) found = true; // lint intent checks the number
  for (const d of findall(String.raw`\bD-\d+\b`, src)) {
    found = true;
    if (!search(String.raw`\b${d}\b`, text(P(I, "decisions")))) probs.push(`${where}: ${d} is not in decisions.md`);
  }
  for (const u of findall(String.raw`\bUX-\d+\b`, src)) {
    found = true;
    if (!pack) probs.push(`${where}: ${u}: there is no pack, so no ux.md; name the source itself (a page read, a file, a decision)`);
    else if (!search(String.raw`^\|\s*${u}\s*\|`, text(at(pack, "ux.md")), "m")) probs.push(`${where}: ${u} is not a pattern of the pack's ux.md`);
  }
  if (!found && !search(URL_, src) && !search(PATH, src) && !search(FILE_LINE, src))
    probs.push(`${where}: source \`${cut(strip(src), 0, 60)}\` names no line, decision, UX pattern, file or URL`);
  return probs;
}

/** 12 hex of sha256 over the file without its `Status:` lines (an approval edits only Status). */
export function fingerprint(p: string): string {
  const md = pure(p).endsWith(".md");
  return sha256(splitlines(text(p)).filter((l) => !(md && match(String.raw`\s*Status\s*:`, l))).join("\n")).slice(0, 12);
}

/** What stands for the prototype on a stamp: its fingerprint, or `none` when req.md draws no screen (from-existing.md). */
const drawnPrint = (I: string): string => (!isFile(P(I, "prototype")) && undrawn(text(P(I, "req"))) ? "none" : fingerprint(P(I, "prototype")));

/**
 * `Built from:` goes into req.md when A5 starts. `Reviewed:` goes into the prompt of every A7 reviewer, which copies it
 * as its last line. It names prototype.html, not the storyboard: lint concept proves the page is the generator's output,
 * so its fingerprint covers the storyboard and every file it pulls in (places, frames, protoCss, logic).
 */
function stamp(I: string): string {
  const top = resolve(strip(sh("git", ["rev-parse", "--show-toplevel"], { timeout: 10_000 }).stdout) || process.cwd()); // the task brief reads the Concept path relative to the repo root of the wave
  const full = resolve(I), where = relTo(full, top) ?? full;
  const pair = `${nameOf(P(I, "req"))} ${fingerprint(P(I, "req"))} · prototype.html ${drawnPrint(I)}`;
  // `Concept:` goes into task.md after Gate 2: the build checks it still names the approved files.
  // spec/spec.md (layout 2) starts with `Built from: <pair>`: lint spec checks it still names the approved files.
  return `Built from: intent.md ${fingerprint(P(I, "intent"))}\nReviewed: ${pair}\nConcept: ${where.replaceAll(path.sep, "/")} · ${pair}`
    + (layout2(I) ? `\nspec.md: Built from: ${pair}` : "");
}

const SCENARIO = re(String.raw`^\s*[-*]\s*\**(?:Kịch bản|Scenario)\b[^:]*:\**\s*(.+)$`, "i");
const CHECK_LINE = re(String.raw`^\s*[-*]\s*\**(?:Kiểm|Check)\**\s*:\s*\S`, "i");
const SPEC_HEAD = re(String.raw`^#{2,4}\s*\**(R-\d+[a-z]?)\b(.*)$`);

/** R-n → heading rest and lines, from spec/spec.md: one `### R-n · …` section per approved rule. */
function specSections(doc: string): Map<string, { head: string; lines: string[] }> {
  const out = new Map<string, { head: string; lines: string[] }>();
  let cur: string[] | null = null;
  for (const line of splitlines(doc)) {
    const m = match(SPEC_HEAD, line);
    if (m) out.set(m[1]!, { head: m[2]!, lines: (cur = []) });
    else if (line.startsWith("#")) cur = null;
    else cur?.push(line);
  }
  return out;
}

/** The rules of req.md: id → rest of the line. */
const rulesOf = (doc: string): [string, string][] => finditer(RULE, doc).map((m) => [m[1]!, m[2]!]);

/**
 * The approved prototype as data: [{id: "P-items/error", place, state, title, rules, steps, needs, open, text}], written by
 * proto-check into proto-check.json. spec.md, the plan's `Screens:` lines, walks.json and the test cases use these ids.
 */
function screenMap(I: string): Json[] {
  let data: unknown;
  try { data = JSON.parse(text(at(P(I, "review"), "proto-check.json"))); }
  catch (e) {
    if (e instanceof SyntaxError) return [];
    throw e;
  }
  if (!isObject(data)) throw new Error("proto-check.json is not an object");
  return truthy(data.map) ? (data.map as Json[]) : [];
}

/** One line per screen and state, ready for spec.md "Màn và trạng thái"; a screen that is not drawn, with the places it follows. */
function printMap(I: string): number {
  const m = screenMap(I), rest = existingMap(text(P(I, "req")));
  if (!m.length && !rest.length) {
    print("no map: run proto-check on the approved prototype (prototype.md step 3)");
    return 1;
  }
  for (const x of m) {
    const steps = truthy(x.needs) ? [] : need<string[]>(x, "steps");
    const how = truthy(x.needs) ? `cần chuẩn bị: ${str(x.needs)}` : steps.length ? "bấm: " + steps.join(" → ") : "mở màn";
    const said = x.text && need(x, "state") !== "many" ? ` · "${cut(x.text as string, 0, 160)}"` : "";
    print(`- ${str(need(x, "id"))} · ${str(need(x, "title"))}${said} · ${need<string[]>(x, "rules").join(", ") || "no rule"} · ${how}`);
  }
  for (const x of rest) {
    print(`- ${x.id} · ${x.title}${x.says ? ` · ${x.says}` : ""} · ${x.rules.join(", ") || "no rule"}${x.state ? "" : " · ghép từ cái có sẵn"}`);
    for (const l of partLines(x.parts)) print(l);
  }
  if (m.length) print("open one: prototype.html" + need<string>(m[0]!, "open"));
  return 0;
}

/** Every screen and state, drawn or not, is described in spec.md, and words quoted there are the words of the prototype. */
function screensInSpec(I: string, doc: string): string[] {
  const probs: string[] = [], squash = (s: string): string => strip(sub(String.raw`\s+(?:/\s+)?`, " ", s));
  const known = new Map(screenMap(I).map((x) => [need<string>(x, "id"), x])), lines = new Map<string, string>();
  for (const l of splitlines(doc)) {
    const m = match("^\\s*[-*|]\\s*`?(P-[a-z0-9-]+(?:/[\\w-]+)?)`?\\s*[·|]", l);
    if (m) lines.set(m[1]!, l);
  }
  for (const [id, x] of known) {
    const line = lines.get(id), said = x.text as string;
    if (line === undefined)
      probs.push(`${id} (${str(need(x, "title"))}) is drawn in the approved prototype and has no line in spec.md "Màn và trạng thái" (phase-a.mjs map <W> prints it)`);
    else if (said) {
      const shows = resplit(String.raw`[·|]\s*(?:mở|bấm|tick|dữ liệu|cần chuẩn bị|open|click|data|prepare)\b`, line)[0]!; // what it shows, not how to get there
      for (const q of findall('["“]([^"”]{3,})["”]', shows))
        if (!squash(said).includes(rstrip(squash(q), ".… ")) && len(said) < 300)
          probs.push(`${id}: "${cut(q, 0, 60)}" is not what the approved prototype says there ("${cut(said, 0, 80)}")`);
    }
  }
  const rest = existingMap(text(P(I, "req"))), ids = new Set([...known.keys(), ...rest.map((x) => x.id)]);
  for (const x of rest) if (!lines.has(x.id)) probs.push(`${x.id} (${x.title}) is a screen of req.md built from what exists and has no line in spec.md "Màn và trạng thái" (phase-a.mjs map <W> prints it)`);
  if (ids.size) for (const id of lines.keys()) if (!ids.has(id)) probs.push(`${id}: the approved prototype has no such screen or state; new behaviour reopens Gate 2`);
  return probs;
}

/**
 * After Gate 2, before the plan (layout 2). concept/req.md says what the product does, at the depth a prototype needs;
 * spec/spec.md says it at the depth an automatic build needs, one section per approved rule: where it comes from in
 * req.md, scenarios with concrete data (GIVEN/WHEN/THEN; a rule with a number or a limit also gets its boundary or
 * failure case), and how a test proves it. It adds detail, never behaviour: a rule req.md lacks goes back to req.md
 * and reopens Gate 2. `Built from:` binds it to the approved req.md and prototype.
 */
function lintSpec(I: string): string[] {
  if (!layout2(I)) return ["this wave keeps its files flat (started before 5.3) and has no spec/spec.md: its spec.md is the plan"];
  const req = text(P(I, "req")), doc = text(P(I, "spec"));
  if (!req) return ["req.md is missing: spec.md details the approved req.md of Phase A"];
  if (!doc) return ["spec.md is missing: write it from templates/spec.md after Gate 2 (spec-phase.md, Behaviour spec)"];
  const probs: string[] = [];
  const built = search(String.raw`^Built from\s*:\s*req\.md\s+([0-9a-f]{12})\s*·\s*prototype\.html\s+([0-9a-f]{12}|none\b)`, doc, "m");
  if (!built) probs.push("Header: no `Built from: req.md <fingerprint> · prototype.html <fingerprint>` line (phase-a.mjs stamp I)");
  else if (built[1] !== fingerprint(P(I, "req")) || built[2] !== drawnPrint(I))
    probs.push("req.md or prototype.html changed after spec.md was built from them: a changed rule reopens Gate 2; then update spec.md and its `Built from:` line");
  const rules = new Map(rulesOf(req)), secs = specSections(doc), reqLines = splitlines(req);
  for (const rid of rules.keys()) if (!secs.has(rid)) probs.push(`${rid} of req.md has no \`### ${rid} · …\` section`);
  for (const [rid, { head, lines }] of secs) {
    const approved = rules.get(rid);
    if (approved === undefined) {
      probs.push(`${rid}: not a rule of the approved req.md. New behaviour goes into req.md and reopens Gate 2; detail of an existing rule goes under that rule`);
      continue;
    }
    const cites = findall(String.raw`\breq\.md:(\d+)`, head + "\n" + lines.join("\n")).map(int);
    if (!cites.length) probs.push(`${rid}: no \`req.md:<line>\` naming the approved rule`);
    else if (!cites.some((n) => n >= 1 && n <= reqLines.length && search(String.raw`\b${escape(rid)}\b`, reqLines[n - 1]!)))
      probs.push(`${rid}: req.md:${cites[0]} is not the line of ${rid}`);
    const scenarios = lines.map((l) => match(SCENARIO, l)?.[1]).filter((s) => s !== undefined);
    if (!scenarios.length) probs.push(`${rid}: no scenario; add \`- Kịch bản: Cho <trạng thái và dữ liệu>, khi <hành động>, thì <kết quả thấy được>\``);
    for (const sc of scenarios)
      if (!(search(String.raw`\b(khi|when)\b`, sc, "i") && search(String.raw`\b(thì|then)\b`, sc, "i")))
        probs.push(`${rid}: scenario \`${cut(sc, 0, 60)}\` needs \`khi …\` (when) and \`thì …\` (then)`);
    const rule = sub(IDS, "", resplit(String.raw`·\s*(?:nguồn|source|LEAD)\b`, approved, 0, "i")[0]!);
    if (scenarios.length === 1 && search(String.raw`\d`, rule)) probs.push(`${rid}: the rule sets a number; add its boundary or failure scenario (at the limit, just past it)`);
    if (!lines.some((l) => match(CHECK_LINE, l))) probs.push(`${rid}: no \`- Kiểm: <how a test proves it>\` line`);
  }
  return [...probs, ...screensInSpec(I, doc), ...checklistProblems(I)];
}

/**
 * A5 by script: every option, rule and state of req.md ends with a source that exists; `LEAD:` marks reversible
 * design choices and never sets a number (a limit, amount or threshold needs research or a question).
 */
export function lintReq(I: string): string[] {
  const doc = text(P(I, "req"));
  if (!doc) return ["req.md is missing"];
  const probs: string[] = [], pack = packOf(text(P(I, "discovery")));
  const built = search(String.raw`^Built from\s*:\s*intent\.md\s+([0-9a-f]{12})\b`, doc, "m");
  if (!built) probs.push("Header: no `Built from: intent.md <fingerprint>` line (phase-a.mjs stamp I)");
  else if (built[1] !== fingerprint(P(I, "intent"))) probs.push("intent.md changed after Gate 1: the approved intent is frozen. Restore it; a change of goal is a new request");
  const rules = rulesOf(doc);
  if (!rules.length) probs.push("Rules: no `- R-n · …` line");
  if (layout2(I)) probs.push(...counterProblems(I, doc));
  const intent = text(P(I, "intent"));
  if (pageOf(intent)) { // the page leaves solutions out, so a decision about one must arrive here
    const lost = [...new Set(findall(String.raw`^\s*[-*|]?\s*\**(D-\d+)\b`, text(P(I, "decisions")), "m"))].filter((d) => !search(String.raw`\b${d}\b`, intent + doc));
    const found = foundLines(I, intent).filter((n) => !cites(doc, n));
    if (found.length) WARNINGS.push(`needs.md:${found.join(", ")}: ${found.length > 1 ? "rules or traps" : "a rule or trap"} found there and named nowhere in req.md. Cite each line in the rule, state or no-go that deals with it; one that does not touch this change may stay out`);
    if (lost.length) WARNINGS.push(`${lost.join(", ")} in decisions.md: neither intent.md nor req.md cites ${lost.length > 1 ? "them" : "it"}. Cite each in the rule it settles; one that needs no rule may stay out`);
  }
  const placeIds = [...readReq(doc).places.keys()];
  for (const [rid, body] of rules) {
    const m = search(SOURCE, body);
    if (m) probs.push(...sourceProblems(I, m[1]!, pack, rid));
    else if (search(LEAD_ONLY, body)) {
      const rule = placeIds.reduce((s, id) => s.replaceAll(new RegExp(`(?<![\\w-])${escape(id)}(?![\\w-])`, "g"), ""), sub("`?(?:vd|no-proto)\\s*:[^·]*", "", resplit(String.raw`·\s*LEAD`, body)[0]!)); // a screen called s3 is no number
      if (search(String.raw`\d`, sub(IDS, "", rule))) probs.push(`${rid}: sets a number on \`LEAD:\` only; research it (front.md A5, second research pass) or make it a question`);
    } else probs.push(`${rid}: no source; end it with \`· nguồn: …\` or, for a reversible design choice, \`· LEAD: <reason>\``);
  }
  for (const [names, ids, label] of [[["Phương án", "Options"], String.raw`P\d+`, "Options"], [["Trạng thái", "States"], null, "States"]] as const) {
    const body = section(doc, ...names);
    if (body === null) {
      probs.push(`${label}: section missing (templates/req.md)`);
      continue;
    }
    const head = headCells(body);
    if (!head.length || !match("(Nguồn|Source)", head.at(-1)!, "i")) {
      probs.push(`${label}: the table needs a last column \`Nguồn\` (templates/req.md)`);
      continue;
    }
    for (const r of rows(body)) {
      r[0] = strip(r[0]!, "*` ");
      if (ids && !fullmatch(ids, r[0]) || r[0].startsWith("<")) continue;
      const src = r.at(-1)!;
      if (!src || src.startsWith("<")) probs.push(`${label}: ${r[0]} has no source`);
      else if (!search(LEAD_ONLY, src)) probs.push(...sourceProblems(I, src, pack, `${label} ${r[0]}`));
    }
  }
  return [...probs, ...lookedUp(I, doc, pack)];
}

const NAMED_LINE = re(String.raw`\`<?([A-Za-z_$][\w$]*)[^\`]{0,4}\` ((?:[\w.@()\[\]-]+/)*[\w.@()\[\]-]+\.[A-Za-z0-9]{1,6}):(\d+)`);
const CODE_LINE = re(String.raw`(?<![\w/:.])((?:[\w.@()\[\]-]+/)*[\w.@()\[\]-]+\.[A-Za-z0-9]{1,6}):(\d+)`);
/** A code file as the requirement names it: from where the command runs, the folder that holds .wave, or the repo. */
function codeOf(I: string, file: string): string[] | null {
  const full = resolve(I), wave = full.split(path.sep).lastIndexOf(".wave");
  const roots = [process.cwd(), ...(wave > 0 ? [full.split(path.sep).slice(0, wave).join(path.sep) || path.sep] : []), strip(sh("git", ["rev-parse", "--show-toplevel"], { timeout: 10_000 }).stdout)];
  const hit = roots.filter(Boolean).map((r) => at(r, file)).find(isFile);
  return hit === undefined ? null : splitlines(text(hit));
}

/**
 * The table "Đã có sẵn ở đâu" (from-existing.md): a screen is built without a drawing only on proof. Each part names where it
 * exists; a code line has to be there, and a name in backticks has to stand in a file of that row. Whether the place named does
 * the same job is for the ux-designer. Without the table every screen is drawn, as before.
 */
function lookedUp(I: string, doc: string, pack: string | null): string[] {
  const { places, looked, strange } = readReq(doc), probs: string[] = [], oneRow: string[] = [], where = "What exists already";
  if (!looked) {
    if (layout2(I) && places.size) NOTES.push('no table "Đã có sẵn ở đâu": every screen is drawn. Screens whose parts the product has already need no drawing (from-existing.md)');
    return probs;
  }
  for (const x of strange) probs.push(`${where}: req.md:${x.n}: ${x.place} is no place of the breadboard`);
  for (const p of places.values()) {
    if (!fullmatch("[a-z0-9][a-z0-9-]*", p.id)) probs.push(`${where}: ${p.id}: a place id is lowercase letters, digits and dashes; plan, spec and tests use it as P-${p.id.toLowerCase()}`);
    if (!p.parts.length && !p.drawn) { probs.push(`${where}: ${p.id} has no row: say where its parts exist, or one row \`chưa có: <what, and where you looked>\``); continue; }
    if (p.open.length && !p.drawn) probs.push(`${where}: ${p.id} says nothing about ${p.open.join(", ")}: name where it exists, or write \`chưa có: …\` (then the screen is drawn)`);
    for (const x of p.parts) {
      const name = `${where}: ${p.id}, ${namesOf(x.keys) || "?"} (req.md:${x.n})`;
      if (!x.keys.length) probs.push(`${name}: the part is one or more of bố cục, control, tương tác, vào/ra, trạng thái`);
      if (x.none) {
        if (len(strip(x.from)) < 8) probs.push(`${name}: say what is missing and which names you searched, where`);
        continue;
      }
      if (!strip(x.differs)) probs.push(`${name}: say what is different from there, or \`không\``);
      if (x.keys.length === 5 && differs(x)) oneRow.push(p.id);
      if (x.shownOn) {
        const there = places.get(x.shownOn);
        if (!there || there.existing || there === p) probs.push(`${name}: ${x.shownOn} is not a screen that gets drawn; name the one that shows this part, or write \`chưa có: …\``);
        continue;
      }
      probs.push(...sourceProblems(I, x.from, pack, name));
      const files = finditer(CODE_LINE, sub(URL_, " ", x.from)).filter((m) => !/^(?:needs|intent|discovery(?:-web)?|decisions|raw|req|spec|ux)\.md$/.test(m[1]!));
      const found: string[] = [];
      for (const m of files) {
        const lines = codeOf(I, m[1]!);
        if (!lines) probs.push(`${name}: ${m[1]} is not there (a path from the folder that holds .wave, or from the repo)`);
        else if (!hasLine(lines, int(m[2]!))) probs.push(`${name}: ${m[1]}:${m[2]} is not a line with content`);
        else found.push(lines.join("\n") + "\n" + m[1]);
      }
      const names = findall("`<?[.#]?([A-Za-z_$][\\w$-]*(?:\\.[A-Za-z_$][\\w$-]*)*)(?: ?/)?>?`", x.from).filter((n) => !/\.(?:[jt]sx?|vue|svelte|html?|css|md|py|java|cs|php|rb|go|kt|swift|dart|png)$/i.test(n));
      if (found.length) for (const n of names) if (!found.some((f) => f.includes(n))) probs.push(`${name}: \`${n}\` does not occur in ${files.map((m) => m[1]).join(", ")}`);
      for (const m of finditer(NAMED_LINE, x.from)) { // `Name` file:line: the line is where the name stands
        const lines = codeOf(I, m[2]!), n = int(m[3]!);
        if (lines && lines.some((l) => l.includes(m[1]!)) && !lines.slice(Math.max(0, n - 6), n + 5).some((l) => l.includes(m[1]!))
          && !lines.slice(0, n).some((l) => new RegExp(`(?:function|const|class|struct|def|func)\\s+${escape(m[1]!)}\\b`).test(l))) WARNINGS.push(`${name}: \`${m[1]}\` stands in ${m[2]}, but not near line ${n}: is that the right line?`);
      }
      if (x.keys.some((k) => k === "layout" || k === "controls") && !files.length) probs.push(`${name}: name the code (\`file:line\`) the builder takes it from; a page or a picture alone shows that it exists, not how it is made`);
      if (x.keys.includes("controls") && !names.length) probs.push(`${name}: name each control as the code does, in backticks`);
    }
  }
  const all = [...places.values()], built = all.filter((p) => p.existing), drawn = all.filter((p) => !p.existing);
  if (oneRow.length) NOTES.push(`one place for all five parts, and a difference: ${oneRow.join(", ")}. Is that difference a part the product has nowhere? Then it is \`chưa có\``);
  NOTES.push(`built from what exists: ${built.map((p) => p.id).join(", ") || "none"}${built.length ? " (the places are there; whether they do the same job is for the ux-designer to say)" : ""}`, `drawn: ${drawn.map((p) => `${p.id} (${cut(p.drawn || "parts open", 0, 80)})`).join(", ") || "none, so no storyboard and no prototype"}`);
  return probs;
}

/** Id of a place as a table writes it: `P-items` · Items. */
const placeId = (c: string): string => strip(strip(c.split("·")[0]!), "`*");

/** Place id → targets cell and rule ids, from the req.md breadboard. */
function breadboard(doc: string): Map<string, { cell: string; rules: Set<string> }> {
  const out = new Map<string, { cell: string; rules: Set<string> }>();
  let last = "";
  for (const r of rows(section(doc, "Breadboard"))) {
    if (r.length < 4 || r[0]!.startsWith("<")) continue;
    const id = placeId(r[0]!) || last;
    if (!id) continue;
    const old = out.get(id);
    out.set(id, { cell: (old?.cell ?? "") + " " + r[2], rules: new Set([...old?.rules ?? [], ...findall(String.raw`\bR-\d+[a-z]?\b`, r[3]!)]) });
    last = id;
  }
  return out;
}

/** Markup of a place: inline, or `@file` beside the storyboard. */
function markupOf(I: string, value: unknown): string {
  if (!truthy(value)) return "";
  if (typeof value !== "string") throw new Error("storyboard.json: the html of a place is not a text");
  return value.startsWith("@") ? text(at(path.dirname(P(I, "storyboard")), value.slice(1))) : value;
}
const placeList = (story: Json): Json[] => ("places" in story ? [...(story.places as unknown[])] : []).filter(isObject);

/**
 * req.md and the storyboard say the same thing: the same places, the same links, the same rules per place.
 * A Gate 2 change made in one of them only fails here.
 */
function inStep(I: string): string[] {
  const doc = text(P(I, "req")), raw = text(P(I, "storyboard"));
  let story: unknown;
  try { story = JSON.parse(raw); } catch { return ["storyboard.json is not JSON"]; }
  if (!isObject(story)) return ["storyboard.json: an object with `places` (format in the header of proto-gen.mjs)"];
  const bb = breadboard(doc), built = existing(doc).map((p) => p.id);
  if (!bb.size) return ["req.md: the Breadboard has no place rows"];
  for (const x of built) bb.delete(x); // not drawn: from-existing.md
  const exempt = new Set(rulesOf(doc).filter(([, body]) => search(String.raw`no-proto:\s*\S`, body)).map(([rid]) => rid));
  const places = new Map(placeList(story).map((p) => [(p.id ?? null) as string, p])), probs: string[] = [];
  for (const x of bb.keys()) if (!places.has(x)) probs.push(`place ${x} is in the breadboard but not in the storyboard`);
  for (const x of places.keys()) if (built.includes(x)) probs.push(`place ${x} is drawn although req.md builds it from what exists: take it out of the storyboard, or add \`- Vẽ: ${x} — <why>\` to "Đã có sẵn ở đâu"`);
    else if (!bb.has(x)) probs.push(`place ${str(x)} is in the storyboard but not in the req.md breadboard`);
  for (const [id, { cell: targets, rules }] of bb) {
    const place = places.get(id);
    if (!place) continue;
    const want = new Set([...places.keys()].filter((x) => x !== id && search(String.raw`(?<![\w-])${escape(x)}(?![\w-])`, targets)));
    const found = dumps(place, { ascii: false }).replaceAll('\\"', '"') + markupOf(I, truthy(place.html) ? place.html : place.markup);
    const have = new Set(finditer(`data-go=(?:"([^"]+)"|'([^']+)')`, found).map((m) => m[1] ?? m[2]!));
    for (const x of findall(String.raw`"go"\s*:\s*"([^"]+)"`, found.replaceAll("&quot;", '"'))) have.add(x); // a control inside a kit component
    have.delete(id);
    for (const x of sorted(want)) if (!have.has(x)) probs.push(`${id}: the breadboard leads to ${x}, the storyboard has no data-go to it`);
    for (const x of sorted(have)) if (!want.has(x)) probs.push(`${id}: the storyboard leads to ${x}, the breadboard does not (add it to \`Dẫn tới\` or remove it)`);
    const shown = new Set(truthy(place.rules) ? (place.rules as string[]) : []);
    for (const x of sorted(rules)) if (!shown.has(x) && !exempt.has(x)) probs.push(`${id}: rule ${x} is on this place in the breadboard, not in the storyboard`);
    for (const x of sorted(shown)) if (!rules.has(x)) probs.push(`${id}: rule ${x} is on this place in the storyboard, not in the breadboard`);
  }
  if (layout2(I)) probs.push(...statesDrawn(I, doc, places));
  return [...probs, ...placeSources(I, story, packOf(text(P(I, "discovery"))))];
}

const STATES = [["empty", "rỗng|trống|empty"], ["loading", "tải|loading"], ["error", "lỗi|error"], ["denied", "quyền|denied|permission"], ["many", "nhiều|many|long"]] as const;

/** Place id → state → cell, from req.md's states table; a cell that says n/a, a dash or no-proto is left out. */
function statesTable(doc: string): Map<string, Map<string, string>> {
  const body = section(doc, "Trạng thái", "States"), cols = new Map<number, string>(), out = new Map<string, Map<string, string>>();
  headCells(body).forEach((h, i) => { for (const [key, pat] of STATES) if (i && search(pat, h, "i")) cols.set(i, key); });
  for (const r of rows(body)) {
    const id = placeId(r[0]!);
    for (const [i, key] of cols) {
      const c = strip(r[i] ?? "");
      if (!id || !c || match(String.raw`(?i)(n/?a\b|[-–—]+$|none\b|không áp dụng\b)`, c) || c.includes("no-proto:")) continue;
      if (!out.has(id)) out.set(id, new Map());
      out.get(id)!.set(key, c);
    }
  }
  return out;
}

/** Every state req.md describes is drawn on its place (`data-state`), and no place is still the script's draft. */
function statesDrawn(I: string, doc: string, places: Map<string, Json>): string[] {
  const probs: string[] = [], states = statesTable(doc);
  for (const [id, p] of places) {
    const markup = markupOf(I, p.html);
    if (markup.includes("<!-- fw-draft")) probs.push(`${str(id)}: still the draft of proto-draft.mjs: lay it out, then remove the fw-draft comment`);
    const have = new Set(findall(String.raw`data-state=["'](\w+)`, markup));
    for (const [key, c] of states.get(id) ?? [])
      if (!have.has(key)) probs.push(`${id}: req.md has the state ${key} ("${cut(c, 0, 50)}"), the place does not draw it (data-state="${key}")`);
  }
  return probs;
}

/**
 * Every place says where it comes from. The first place is the real attach point: it cites what shows the screen
 * as it is today (a screenshot in ref/, a discovery.md line, its code or a help page), not only req.md.
 */
function placeSources(I: string, story: Json, pack: string | null): string[] {
  const probs: string[] = [], entry = readReq(text(P(I, "req"))).places.keys().next().value; // the attach point, unless it is not drawn
  placeList(story).forEach((p, i) => {
    const id = str(p.id), src = truthy(p.source) ? strip(str(p.source)) : "";
    if (!src) {
      probs.push(`${id}: no \`source\` (prototype.md step 1: the screen today, or the req.md line of a new place)`);
      return;
    }
    probs.push(...sourceProblems(I, src, pack, `${id} source`));
    for (const ref of findall(String.raw`\bref/[\w./-]+\.(?:png|jpe?g|webp)\b`, src))
      if (!isFile(at(path.dirname(P(I, "ref")), ref))) probs.push(`${id} source: ${ref} does not exist`);
    const today = sub(String.raw`\b(?:req|spec)\.md:\d+`, "", src);
    if (i === 0 && id === entry && !(search(String.raw`\b(?:discovery|raw)\.md:\d+|\bref/`, today) || search(URL_, today) || search(PATH, today)))
      probs.push(`${id}: the first place is the attach point as it is today: cite its screenshot in ref/, a discovery.md line, its code or a help page`);
  });
  return probs;
}

/** Round of a review file: concept-r2.md → 2. */
const roundOf = (file: string): number => int(stem(file).replace(/\P{Nd}/gu, "") || "0");
/** Reviews of a kind by round, oldest first. */
function reviewsOf(I: string, kind: string): string[] {
  const dir = P(I, "review");
  return isDir(dir) ? sorted(fs.readdirSync(dir).filter((n) => n.startsWith(`${kind}-r`) && n.endsWith(".md")), roundOf).map((n) => at(dir, n)) : [];
}

/**
 * The newest design and concept reviews reviewed the files as they are now: a Gate 2 change needs a new round.
 * After the last allowed round (r3), fixes of open findings are logged instead: a decisions.md line
 * `After last review: <what changed> · req.md <fp> · prototype.html <fp>` with the current fingerprints.
 */
function reviewed(I: string): string[] {
  const probs: string[] = [];
  const now = new Map([[nameOf(P(I, "req")), fingerprint(P(I, "req"))], ["prototype.html", drawnPrint(I)]]);
  const names = (line: string, n: string, fp: string): boolean => search(String.raw`${escape(n)}\s+${fp}\b`, line) !== null;
  const current = (line: string): boolean => [...now].every(([n, fp]) => names(line, n, fp));
  const logged = splitlines(text(P(I, "decisions"))).some((l) => search(String.raw`After last review\s*:`, l) && current(l)); // a line or a table row
  for (const kind of ["design", "concept"]) {
    const newest = reviewsOf(I, kind).at(-1);
    if (!newest) {
      probs.push(`no review/${kind}-r<n>.md (A7)`);
      continue;
    }
    const name = path.basename(newest), line = findall(String.raw`^\W*Reviewed\s*:(.*)$`, text(newest), "m").at(-1);
    if (line !== undefined && current(line)) continue;
    if (logged && roundOf(newest) >= 3) WARNINGS.push(`${kind}: changed after the last review round, logged in decisions.md: list it at Gate 2`);
    else if (line === undefined) probs.push(`review/${name}: no \`Reviewed:\` line (the lead puts \`phase-a.mjs stamp I\` in the reviewer's prompt)`);
    else for (const [n, fp] of now) if (!names(line, n, fp)) probs.push(`review/${name} reviewed another version of ${n}: run a review round on the change`);
  }
  return probs;
}

/** A wave that passed Gate 2 before req.md had `Built from:` keeps the rules it was approved under. */
function beforeTheseChecks(I: string, doc: string): boolean {
  const gate2 = search(String.raw`^\W*G-2\b`, text(P(I, "decisions")), "m") ?? search(String.raw`Gate 2[^\n]*\|\s*approved`, text(at(I, "GATES.md")));
  return gate2 !== null && !search(String.raw`^Built from\s*:`, doc, "m");
}

const ITEM = re(String.raw`^\s*[-*]\s*\[([ xX])\]\s*(.+)$`);
const CHK_ID = re(String.raw`^\**(CHK-?\d+)\**\s*[·:.\-–]?\s*`);
const TESTS_PRODUCT = re(String.raw`^(?:verify|test|confirm|check|kiểm tra|xác minh|xác nhận)\w*\b`, "i");

/**
 * The requirement checklist (5.3, from Spec Kit): unit tests for the wording of spec.md. Items are questions about the
 * writing, never product tests; ≥80% cite a spec line or `[Gap]`; every item is answered (`[x]`) or left `open: <why>`.
 */
export function checklistProblems(I: string): string[] {
  const file = at(P(I, "checklists"), "requirements.md"), rel = `${LAYOUT[layout2(I) ? "2" : "1"]!.checklists}/requirements.md`;
  if (!isFile(file)) return [`${rel} is missing: copy templates/checklist-requirements.md, adapt and answer every item (spec-phase.md, Behaviour spec)`];
  const spec = splitlines(text(P(I, "spec")));
  const items = splitlines(text(file)).map((l) => match(ITEM, l)).filter((m) => m !== null);
  if (!items.length) return [`${rel}: no \`- [ ] <question>\` item`];
  const probs: string[] = [];
  let cited = 0, open = 0;
  items.forEach((item, i) => {
    const body = strip(item[2]!), m = match(CHK_ID, body);
    const label = m ? m[1]! : `item ${i + 1}`, start = match(TESTS_PRODUCT, m ? body.slice(m[0].length) : body);
    if (start) probs.push(`${rel}: ${label} starts with \`${start[0]}\`: ask about the wording ('Is … defined?'), do not test the product`);
    const refs = findall(String.raw`\bspec\.md:(\d+)`, body);
    if (refs.length || search(String.raw`\[Gap\]`, body, "i")) cited++;
    for (const n of refs) if (!hasLine(spec, int(n))) probs.push(`${rel}: ${label}: spec.md:${n} is not a line with content`);
    if (item[1] !== " ") return;
    if (search(String.raw`\b(?:open|còn mở)\s*:\s*\S`, body, "i")) open++;
    else probs.push(`${rel}: ${label} is not answered: \`[x]\` when spec.md holds (fix the spec first), or \`→ open: <why>\``);
  });
  if (cited < 0.8 * items.length) probs.push(`${rel}: ${cited} of ${items.length} items cite \`spec.md:<n>\` or \`[Gap]\`; at least 80% must`);
  if (open) WARNINGS.push(`${rel}: ${open} item(s) open: list each in the plan check and the close report`);
  return probs;
}

/**
 * The concept gate by script: the prototype is exactly what proto-gen makes from the storyboard, proto-check passed on
 * it (with the pack's UX patterns when the pack has ux.md), and the concept reviews answer every UX pattern
 * a script could not decide or never exercised (each pattern's newest answer across rounds counts).
 */
function lintConcept(I: string): string[] {
  let probs = lintReq(I).map((x) => `req.md: ${x}`); // the gate re-checks A5: sources for every option, rule and state
  const proto = P(I, "prototype"), story = P(I, "storyboard"), req = P(I, "req");
  if (undrawn(text(req))) { // nothing to draw: the two reviews read the table and the places it names
    for (const f of [story, proto]) if (isFile(f)) probs.push(`${nameOf(f)} is there although req.md builds every screen from what exists: remove it, or add \`- Vẽ: <screen> — <why>\` to "Đã có sẵn ở đâu"`);
    return [...probs, ...reviewed(I)];
  }
  if (isFile(story)) probs.push(...inStep(I), ...reviewed(I));
  if (probs.length && beforeTheseChecks(I, text(req))) {
    WARNINGS.push(...probs);
    probs = [];
  }
  if (!isFile(story) || !isFile(proto)) return [...probs, "storyboard.json and prototype.html are required (prototype.md)"];
  if (isDir(P(I, "canvas")) && text(story).includes('"design"')) { // drawn on a Claude Design canvas: the places are its artboards, read back
    const r = node(path.join(HERE, "proto-canvas.mjs"), ["import", "--check", "--req", req, "--canvas", P(I, "canvas"), "--out", story]);
    const found = splitlines(r.stderr).filter((x) => x.startsWith("- ")).map((x) => "canvas: " + x.slice(2));
    probs.push(...(found.length || !r.code ? found : ["proto-canvas: " + cut(strip(r.stderr), -200)]));
  }
  const tmp = at(path.dirname(proto), ".prototype.regen.html"); // same folder: relative paths in the output stay the same
  try {
    const args = ["--story", story, "--out", tmp];
    for (const [flag, key] of [["--req", "req"], ["--intent", "intent"]] as const) if (isFile(P(I, key))) args.push(flag, P(I, key));
    const r = node(path.join(HERE, "proto-gen.mjs"), args);
    if (r.code) probs.push("proto-gen fails on the storyboard: " + splitlines(strip(r.stdout + r.stderr)).at(-1));
    else if (!fs.readFileSync(tmp).equals(fs.readFileSync(proto))) probs.push("prototype.html differs from what proto-gen makes from storyboard.json: edit the storyboard and regenerate");
  } finally {
    fs.rmSync(tmp, { force: true });
  }
  const pc = at(P(I, "review"), "proto-check.json");
  if (!isFile(pc)) return [...probs, "review/proto-check.json missing: run proto-check (prototype.md step 3)"];
  const res = JSON.parse(text(pc) || "{}") as Json;
  if (!isObject(res)) throw new Error("proto-check.json is not an object");
  if (!truthy(res.pass)) probs.push(`proto-check did not pass (${"problems" in res ? (res.problems as unknown[]).length : 0} problem(s))`);
  if (fs.statSync(pc).mtimeMs < fs.statSync(proto).mtimeMs) probs.push("proto-check.json is older than prototype.html: run proto-check again");
  let data: unknown = null;
  try { data = JSON.parse(text(story)); } catch { /* inStep reported it */ }
  const pack = isObject(data) && truthy(data.pack) ? (data.pack as string) : null;
  const ux = truthy(res.ux) ? (res.ux as { review?: { id: string }[]; notExercised?: string[] }) : null;
  if (pack && !ux) {
    const root = resolve(at(path.dirname(story), pack === "~" || /^~[\\/]/.test(pack) ? home(pack) : pack));
    const file = [root, path.dirname(root), path.dirname(path.dirname(root))].map((d) => at(d, "ux.md")).find(isFile);
    if (file) probs.push(`the pack has ux.md: run proto-check with --ux ${file}`);
  }
  if (ux) {
    const open = new Map((ux.review ?? []).map((r) => [r.id, "review"]));
    for (const id of ux.notExercised ?? []) open.set(id, "not exercised");
    const bodies = reviewsOf(I, "concept").map(readUtf8).reverse(); // newest first
    if (open.size && !bodies.length) probs.push(`no review/concept-r<n>.md answers the ${open.size} UX pattern(s) proto-check left to the reviewer`);
    // Later rounds are diff-based and re-answer only what changed: each pattern's newest answer across rounds counts.
    if (bodies.length) for (const [id, why] of open) {
      const line = String.raw`^\W*${id}\b`, latest = bodies.find((b) => search(line, b, "m"));
      if (!latest || !search(line + String.raw`.*\b(ok|follows|n/a\b[^:\n]{0,40}:\s*\S|break\b[^:\n]{0,40}:\s*\S)`, latest, "mi"))
        probs.push(`review/concept-r<n>.md: no line \`${id} · ok | n/a: <reason> | break: <finding>\` (${why} by proto-check)`);
    }
  }
  return probs;
}

/** What Gate 1 asks, so that the page itself need not say it. */
const GATE1 = {
  vi: "Trang dưới đây gọi là intent: vấn đề cần giải quyết và kết quả mong muốn. Nhờ bạn xem chúng tôi (nhóm làm phần mềm) đã hiểu đúng chưa. Cách làm chưa bàn ở đây, trừ điều người yêu cầu đã chốt. Lần duyệt sau bạn xem cách làm trên một bản mẫu bấm thử được.",
  en: "The page below is called the intent: the problem to solve and the result you want. Please check that we (the team that builds it) understood it. The solution is not discussed here, except for what the requester has already settled. At the next approval you see the solution in a prototype you can click through.",
};

/** Why the page may not go to a person yet: nobody without the project's knowledge has read this wording. "" when it may. */
function unread(I: string, print: string): string {
  const dir = P(I, "review"), names = isDir(dir) ? fs.readdirSync(dir).filter((n) => /^reader-r\d+\.md$/.test(n)) : [];
  const read = names.map((n) => search(String.raw`^\W*Page\s*:\s*([0-9a-f]{12})\b`, text(at(dir, n)), "m")?.[1]);
  if (read.includes(print)) return "";
  // after two rounds a last correction of the words needs no third
  return names.length > 1 ? "" : `Not ready for a person: ${names.length ? "the words changed since the readers read them" : "no fresh reader has tried this page"}. ` +
    `Run the reading test (front.md A4) and save the answers as ${nameOf(dir)}/reader-r${names.length + 1}.md with the line \`Page: ${print}\``;
}

/** What a person reads at Gate 1: no internal IDs, each question with its options. */
function card(I: string): string {
  const doc = text(P(I, "intent")), page = pageOf(doc);
  if (page) return `${GATE1[isVietnamese(page) ? "vi" : "en"]}\n\n${shown(page)}`;
  const clean = (s: string): string => strip(sub(String.raw`\s{2,}`, " ", sub(INTERNAL, "", s)), " ·");
  const first = (name: string): string => clean(strip(section(doc, name) ?? "").split("\n")[0]!);
  const out = [`**${search(String.raw`^# (?:Intent:\s*)?(.*)$`, doc, "m")?.[1] ?? "?"}**`, `Vấn đề: ${first("Vấn đề")}`, `Kết quả mong muốn: ${first("Kết quả mong muốn")}`];
  const entry = entryRow(section(doc, "Hành trình", "Journey") ?? "");
  if (entry && entry.length > 1) out.push(`Điểm vào: ${clean(entry[1]!)}`);
  const qs = questions(doc);
  if (!qs.length) out.push("Câu hỏi: không có.");
  qs.forEach(({ line, options }, i) => {
    const [ask, , basis] = partition(line, "· căn cứ:");
    out.push(`\n${i + 1}. ${clean(ask)}` + (basis ? `\n   Căn cứ: ${clean(basis)}` : ""));
    for (const o of options) {
      const [head, , why] = partition(sub(String.raw`^\s*-\s*`, "", o), "→");
      const label = sub(String.raw`^\((?:Đề xuất|Recommended)\)\s*`, "", strip(head), 0, "i");
      out.push(`   - ${clean(label)}${match(RECOMMENDED, o) ? " (Recommended)" : ""} → ${clean(why)}`);
    }
  });
  return out.join("\n");
}

/** Value after an option, or null. */
function opt(argv: string[], name: string): string | null {
  const i = argv.indexOf(name);
  return i < 0 ? null : argv[i + 1] ?? null;
}
/** Values after every use of an option; the last one needs a value too. */
function values(argv: string[], name: string): string[] {
  return argv.flatMap((a, i) => {
    if (a !== name) return [];
    if (i + 1 >= argv.length) throw new Error(`${name} needs a value`);
    return [argv[i + 1]!];
  });
}

/** Messages name the flat paths; these are the ones of layout 2 (layout.json). */
const FULL_PATHS: Record<string, string> = {
  "review/": "evidence/review/", "req.md": "concept/req.md", "storyboard.json": "concept/storyboard.json", "prototype.html": "concept/prototype.html",
  "spec.md": "spec/spec.md", "discovery.md": "intent/discovery.md", "decisions.md": "intent/decisions.md",
};

async function main(argv: string[]): Promise<number> {
  const [cmd, kind, folder] = argv;
  if (cmd === "stamp" && kind !== undefined) {
    print(stamp(kind));
    return 0;
  }
  if (cmd === "page" && kind !== undefined) {
    const page = pageOf(text(P(kind, "intent")));
    print(page ? `${card(kind)}\n\nPage: ${printOf(page)}` : card(kind));
    return 0;
  }
  if (cmd === "card" && kind !== undefined) {
    const page = pageOf(text(P(kind, "intent"))), not = page ? unread(kind, printOf(page)) : "";
    print(not || card(kind));
    return not ? 1 : 0;
  }
  if (cmd === "map" && kind !== undefined) return printMap(kind);
  if (cmd === "kept" && kind !== undefined) {
    for (const p of [...LAYOUT.kept.map((k) => P(kind, k)), at(kind, "GATES.md")]) if (exists(p)) print(p);
    return 0;
  }
  const day = opt(argv, "--today") || null, today = day && isoDate(day);
  if (day && !today) throw new Error(`--today: not a date: ${day}`);
  if (cmd === "lessons" && kind === "apply" && folder !== undefined) {
    const { probs, report } = applyLessons(folder, opt(argv, "--pack"), opt(argv, "--wave"), today);
    for (const line of probs.length ? probs : report) print(`- ${line}`);
    return probs.length ? 1 : 0;
  }
  if (cmd === "lessons" && kind !== undefined) {
    const request = opt(argv, "--request"), dir = path.dirname(request ?? "");
    const work = request ? [at(dir, "work"), at(path.dirname(dir), "work")].find(isDir) : undefined; // raw.md stands in <wave>/intent/
    print(showLessons(kind, request));
    if (work && isFile(at(kind, "lessons.md"))) writeText(at(work, "lessons-read.md"), text(at(kind, "lessons.md"))); // `lessons apply` finds a line again that has moved
    return 0;
  }
  const lints: Record<string, (I: string) => string[] | Promise<string[]>> = {
    discovery: (I) => lintDiscovery(I, values(argv, "--pack")[0] ?? null), needs: lintNeeds, intent: lintIntent, req: lintReq, concept: lintConcept, spec: lintSpec,
    pack: (I) => lintPack(I, argv.includes("--verify"), values(argv, "--repo"), argv.includes("--offline"), today),
  };
  if (cmd !== "lint" || folder === undefined || !Object.hasOwn(lints, kind!)) {
    print(USAGE);
    return 2;
  }
  let probs = await lints[kind!]!(folder);
  if (kind !== "pack" && layout2(folder))
    probs = probs.map((x) => sub(String.raw`(?<![\w/])(${Object.keys(FULL_PATHS).map(escape).join("|")})`, (m) => FULL_PATHS[m[1]!]!, x));
  for (const p of probs) print(`- ${p}`);
  for (const w of WARNINGS) print(`- warning: ${w}`);
  if (kind === "req") for (const n of NOTES) print(n);
  print(`phase-a lint ${kind}: ${probs.length ? `${probs.length} problem(s)` : "PASS"}${WARNINGS.length ? ` (${WARNINGS.length} warning(s))` : ""}`);
  return probs.length ? 1 : 0;
}

/** Characters 0x80 to 0x9f of a numeric reference mean the Windows letters old pages were written with. */
const WINDOWS = "\u20ac\x81\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\x8d\u017d\x8f\x90\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\x9d\u017e\u0178";
/** Character of `&#n;`: "" for control characters and the code points Unicode never assigns. */
function character(n: number): string {
  if (n === 13) return "\r";
  if (n >= 0x80 && n <= 0x9f) return WINDOWS[n - 0x80]!;
  if (n === 0 || (n >= 0xd800 && n <= 0xdfff) || n > 0x10ffff) return "\ufffd";
  if (n < 9 || n === 11 || (n > 13 && n < 32) || n === 127 || (n >= 0xfdd0 && n <= 0xfdef) || (n & 0xfffe) === 0xfffe) return "";
  return String.fromCodePoint(n);
}
let entities: Map<string, string> | null = null;
/** Text with its character references replaced as HTML 5 defines it: `&eacute;`, and `&eacute` where old pages omit the `;`. */
function unescapeHtml(s: string): string {
  return s.replace(/&(#[0-9]+;?|#[xX][0-9a-fA-F]+;?|[^\t\n\f <&#;]{1,32};?)/gu, (whole, ref: string) => {
    if (ref[0] === "#") return character(/^#x/i.test(ref) ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10));
    entities ??= new Map(ENTITIES.trim().split(/\s+/).flatMap((e): [string, string][] => {
      const [, name, mark, hex] = /^(\w+)([=~])(.*)$/.exec(e)!;
      const c = String.fromCodePoint(...hex!.split("+").map((x) => parseInt(x, 16)));
      return mark === "~" ? [[name!, c], [name + ";", c]] : [[name + ";", c]];
    }));
    const hit = entities.get(ref);
    if (hit !== undefined) return hit;
    const chars = [...ref];
    for (let n = chars.length - 1; n > 1; n--) {
      const c = entities.get(chars.slice(0, n).join(""));
      if (c !== undefined) return c + chars.slice(n).join("");
    }
    return whole;
  });
}
/** Every named reference of HTML 5 with its code points in hex; `~` marks those also valid without the `;`. */
const ENTITIES = `
AElig~c6 AMP~26 Aacute~c1 Abreve=102 Acirc~c2 Acy=410 Afr=1d504 Agrave~c0 Alpha=391 Amacr=100 And=2a53 Aogon=104 Aopf=1d538 ApplyFunction=2061
Aring~c5 Ascr=1d49c Assign=2254 Atilde~c3 Auml~c4 Backslash=2216 Barv=2ae7 Barwed=2306 Bcy=411 Because=2235 Bernoullis=212c Beta=392 Bfr=1d505
Bopf=1d539 Breve=2d8 Bscr=212c Bumpeq=224e CHcy=427 COPY~a9 Cacute=106 Cap=22d2 CapitalDifferentialD=2145 Cayleys=212d Ccaron=10c Ccedil~c7 Ccirc=108
Cconint=2230 Cdot=10a Cedilla=b8 CenterDot=b7 Cfr=212d Chi=3a7 CircleDot=2299 CircleMinus=2296 CirclePlus=2295 CircleTimes=2297
ClockwiseContourIntegral=2232 CloseCurlyDoubleQuote=201d CloseCurlyQuote=2019 Colon=2237 Colone=2a74 Congruent=2261 Conint=222f ContourIntegral=222e
Copf=2102 Coproduct=2210 CounterClockwiseContourIntegral=2233 Cross=2a2f Cscr=1d49e Cup=22d3 CupCap=224d DD=2145 DDotrahd=2911 DJcy=402 DScy=405
DZcy=40f Dagger=2021 Darr=21a1 Dashv=2ae4 Dcaron=10e Dcy=414 Del=2207 Delta=394 Dfr=1d507 DiacriticalAcute=b4 DiacriticalDot=2d9
DiacriticalDoubleAcute=2dd DiacriticalGrave=60 DiacriticalTilde=2dc Diamond=22c4 DifferentialD=2146 Dopf=1d53b Dot=a8 DotDot=20dc DotEqual=2250
DoubleContourIntegral=222f DoubleDot=a8 DoubleDownArrow=21d3 DoubleLeftArrow=21d0 DoubleLeftRightArrow=21d4 DoubleLeftTee=2ae4
DoubleLongLeftArrow=27f8 DoubleLongLeftRightArrow=27fa DoubleLongRightArrow=27f9 DoubleRightArrow=21d2 DoubleRightTee=22a8 DoubleUpArrow=21d1
DoubleUpDownArrow=21d5 DoubleVerticalBar=2225 DownArrow=2193 DownArrowBar=2913 DownArrowUpArrow=21f5 DownBreve=311 DownLeftRightVector=2950
DownLeftTeeVector=295e DownLeftVector=21bd DownLeftVectorBar=2956 DownRightTeeVector=295f DownRightVector=21c1 DownRightVectorBar=2957 DownTee=22a4
DownTeeArrow=21a7 Downarrow=21d3 Dscr=1d49f Dstrok=110 ENG=14a ETH~d0 Eacute~c9 Ecaron=11a Ecirc~ca Ecy=42d Edot=116 Efr=1d508 Egrave~c8 Element=2208
Emacr=112 EmptySmallSquare=25fb EmptyVerySmallSquare=25ab Eogon=118 Eopf=1d53c Epsilon=395 Equal=2a75 EqualTilde=2242 Equilibrium=21cc Escr=2130
Esim=2a73 Eta=397 Euml~cb Exists=2203 ExponentialE=2147 Fcy=424 Ffr=1d509 FilledSmallSquare=25fc FilledVerySmallSquare=25aa Fopf=1d53d ForAll=2200
Fouriertrf=2131 Fscr=2131 GJcy=403 GT~3e Gamma=393 Gammad=3dc Gbreve=11e Gcedil=122 Gcirc=11c Gcy=413 Gdot=120 Gfr=1d50a Gg=22d9 Gopf=1d53e
GreaterEqual=2265 GreaterEqualLess=22db GreaterFullEqual=2267 GreaterGreater=2aa2 GreaterLess=2277 GreaterSlantEqual=2a7e GreaterTilde=2273 Gscr=1d4a2
Gt=226b HARDcy=42a Hacek=2c7 Hat=5e Hcirc=124 Hfr=210c HilbertSpace=210b Hopf=210d HorizontalLine=2500 Hscr=210b Hstrok=126 HumpDownHump=224e
HumpEqual=224f IEcy=415 IJlig=132 IOcy=401 Iacute~cd Icirc~ce Icy=418 Idot=130 Ifr=2111 Igrave~cc Im=2111 Imacr=12a ImaginaryI=2148 Implies=21d2
Int=222c Integral=222b Intersection=22c2 InvisibleComma=2063 InvisibleTimes=2062 Iogon=12e Iopf=1d540 Iota=399 Iscr=2110 Itilde=128 Iukcy=406 Iuml~cf
Jcirc=134 Jcy=419 Jfr=1d50d Jopf=1d541 Jscr=1d4a5 Jsercy=408 Jukcy=404 KHcy=425 KJcy=40c Kappa=39a Kcedil=136 Kcy=41a Kfr=1d50e Kopf=1d542 Kscr=1d4a6
LJcy=409 LT~3c Lacute=139 Lambda=39b Lang=27ea Laplacetrf=2112 Larr=219e Lcaron=13d Lcedil=13b Lcy=41b LeftAngleBracket=27e8 LeftArrow=2190
LeftArrowBar=21e4 LeftArrowRightArrow=21c6 LeftCeiling=2308 LeftDoubleBracket=27e6 LeftDownTeeVector=2961 LeftDownVector=21c3 LeftDownVectorBar=2959
LeftFloor=230a LeftRightArrow=2194 LeftRightVector=294e LeftTee=22a3 LeftTeeArrow=21a4 LeftTeeVector=295a LeftTriangle=22b2 LeftTriangleBar=29cf
LeftTriangleEqual=22b4 LeftUpDownVector=2951 LeftUpTeeVector=2960 LeftUpVector=21bf LeftUpVectorBar=2958 LeftVector=21bc LeftVectorBar=2952
Leftarrow=21d0 Leftrightarrow=21d4 LessEqualGreater=22da LessFullEqual=2266 LessGreater=2276 LessLess=2aa1 LessSlantEqual=2a7d LessTilde=2272
Lfr=1d50f Ll=22d8 Lleftarrow=21da Lmidot=13f LongLeftArrow=27f5 LongLeftRightArrow=27f7 LongRightArrow=27f6 Longleftarrow=27f8 Longleftrightarrow=27fa
Longrightarrow=27f9 Lopf=1d543 LowerLeftArrow=2199 LowerRightArrow=2198 Lscr=2112 Lsh=21b0 Lstrok=141 Lt=226a Map=2905 Mcy=41c MediumSpace=205f
Mellintrf=2133 Mfr=1d510 MinusPlus=2213 Mopf=1d544 Mscr=2133 Mu=39c NJcy=40a Nacute=143 Ncaron=147 Ncedil=145 Ncy=41d NegativeMediumSpace=200b
NegativeThickSpace=200b NegativeThinSpace=200b NegativeVeryThinSpace=200b NestedGreaterGreater=226b NestedLessLess=226a NewLine=a Nfr=1d511
NoBreak=2060 NonBreakingSpace=a0 Nopf=2115 Not=2aec NotCongruent=2262 NotCupCap=226d NotDoubleVerticalBar=2226 NotElement=2209 NotEqual=2260
NotEqualTilde=2242+338 NotExists=2204 NotGreater=226f NotGreaterEqual=2271 NotGreaterFullEqual=2267+338 NotGreaterGreater=226b+338 NotGreaterLess=2279
NotGreaterSlantEqual=2a7e+338 NotGreaterTilde=2275 NotHumpDownHump=224e+338 NotHumpEqual=224f+338 NotLeftTriangle=22ea NotLeftTriangleBar=29cf+338
NotLeftTriangleEqual=22ec NotLess=226e NotLessEqual=2270 NotLessGreater=2278 NotLessLess=226a+338 NotLessSlantEqual=2a7d+338 NotLessTilde=2274
NotNestedGreaterGreater=2aa2+338 NotNestedLessLess=2aa1+338 NotPrecedes=2280 NotPrecedesEqual=2aaf+338 NotPrecedesSlantEqual=22e0
NotReverseElement=220c NotRightTriangle=22eb NotRightTriangleBar=29d0+338 NotRightTriangleEqual=22ed NotSquareSubset=228f+338
NotSquareSubsetEqual=22e2 NotSquareSuperset=2290+338 NotSquareSupersetEqual=22e3 NotSubset=2282+20d2 NotSubsetEqual=2288 NotSucceeds=2281
NotSucceedsEqual=2ab0+338 NotSucceedsSlantEqual=22e1 NotSucceedsTilde=227f+338 NotSuperset=2283+20d2 NotSupersetEqual=2289 NotTilde=2241
NotTildeEqual=2244 NotTildeFullEqual=2247 NotTildeTilde=2249 NotVerticalBar=2224 Nscr=1d4a9 Ntilde~d1 Nu=39d OElig=152 Oacute~d3 Ocirc~d4 Ocy=41e
Odblac=150 Ofr=1d512 Ograve~d2 Omacr=14c Omega=3a9 Omicron=39f Oopf=1d546 OpenCurlyDoubleQuote=201c OpenCurlyQuote=2018 Or=2a54 Oscr=1d4aa Oslash~d8
Otilde~d5 Otimes=2a37 Ouml~d6 OverBar=203e OverBrace=23de OverBracket=23b4 OverParenthesis=23dc PartialD=2202 Pcy=41f Pfr=1d513 Phi=3a6 Pi=3a0
PlusMinus=b1 Poincareplane=210c Popf=2119 Pr=2abb Precedes=227a PrecedesEqual=2aaf PrecedesSlantEqual=227c PrecedesTilde=227e Prime=2033 Product=220f
Proportion=2237 Proportional=221d Pscr=1d4ab Psi=3a8 QUOT~22 Qfr=1d514 Qopf=211a Qscr=1d4ac RBarr=2910 REG~ae Racute=154 Rang=27eb Rarr=21a0
Rarrtl=2916 Rcaron=158 Rcedil=156 Rcy=420 Re=211c ReverseElement=220b ReverseEquilibrium=21cb ReverseUpEquilibrium=296f Rfr=211c Rho=3a1
RightAngleBracket=27e9 RightArrow=2192 RightArrowBar=21e5 RightArrowLeftArrow=21c4 RightCeiling=2309 RightDoubleBracket=27e7 RightDownTeeVector=295d
RightDownVector=21c2 RightDownVectorBar=2955 RightFloor=230b RightTee=22a2 RightTeeArrow=21a6 RightTeeVector=295b RightTriangle=22b3
RightTriangleBar=29d0 RightTriangleEqual=22b5 RightUpDownVector=294f RightUpTeeVector=295c RightUpVector=21be RightUpVectorBar=2954 RightVector=21c0
RightVectorBar=2953 Rightarrow=21d2 Ropf=211d RoundImplies=2970 Rrightarrow=21db Rscr=211b Rsh=21b1 RuleDelayed=29f4 SHCHcy=429 SHcy=428 SOFTcy=42c
Sacute=15a Sc=2abc Scaron=160 Scedil=15e Scirc=15c Scy=421 Sfr=1d516 ShortDownArrow=2193 ShortLeftArrow=2190 ShortRightArrow=2192 ShortUpArrow=2191
Sigma=3a3 SmallCircle=2218 Sopf=1d54a Sqrt=221a Square=25a1 SquareIntersection=2293 SquareSubset=228f SquareSubsetEqual=2291 SquareSuperset=2290
SquareSupersetEqual=2292 SquareUnion=2294 Sscr=1d4ae Star=22c6 Sub=22d0 Subset=22d0 SubsetEqual=2286 Succeeds=227b SucceedsEqual=2ab0
SucceedsSlantEqual=227d SucceedsTilde=227f SuchThat=220b Sum=2211 Sup=22d1 Superset=2283 SupersetEqual=2287 Supset=22d1 THORN~de TRADE=2122 TSHcy=40b
TScy=426 Tab=9 Tau=3a4 Tcaron=164 Tcedil=162 Tcy=422 Tfr=1d517 Therefore=2234 Theta=398 ThickSpace=205f+200a ThinSpace=2009 Tilde=223c TildeEqual=2243
TildeFullEqual=2245 TildeTilde=2248 Topf=1d54b TripleDot=20db Tscr=1d4af Tstrok=166 Uacute~da Uarr=219f Uarrocir=2949 Ubrcy=40e Ubreve=16c Ucirc~db
Ucy=423 Udblac=170 Ufr=1d518 Ugrave~d9 Umacr=16a UnderBar=5f UnderBrace=23df UnderBracket=23b5 UnderParenthesis=23dd Union=22c3 UnionPlus=228e
Uogon=172 Uopf=1d54c UpArrow=2191 UpArrowBar=2912 UpArrowDownArrow=21c5 UpDownArrow=2195 UpEquilibrium=296e UpTee=22a5 UpTeeArrow=21a5 Uparrow=21d1
Updownarrow=21d5 UpperLeftArrow=2196 UpperRightArrow=2197 Upsi=3d2 Upsilon=3a5 Uring=16e Uscr=1d4b0 Utilde=168 Uuml~dc VDash=22ab Vbar=2aeb Vcy=412
Vdash=22a9 Vdashl=2ae6 Vee=22c1 Verbar=2016 Vert=2016 VerticalBar=2223 VerticalLine=7c VerticalSeparator=2758 VerticalTilde=2240 VeryThinSpace=200a
Vfr=1d519 Vopf=1d54d Vscr=1d4b1 Vvdash=22aa Wcirc=174 Wedge=22c0 Wfr=1d51a Wopf=1d54e Wscr=1d4b2 Xfr=1d51b Xi=39e Xopf=1d54f Xscr=1d4b3 YAcy=42f
YIcy=407 YUcy=42e Yacute~dd Ycirc=176 Ycy=42b Yfr=1d51c Yopf=1d550 Yscr=1d4b4 Yuml=178 ZHcy=416 Zacute=179 Zcaron=17d Zcy=417 Zdot=17b
ZeroWidthSpace=200b Zeta=396 Zfr=2128 Zopf=2124 Zscr=1d4b5 aacute~e1 abreve=103 ac=223e acE=223e+333 acd=223f acirc~e2 acute~b4 acy=430 aelig~e6
af=2061 afr=1d51e agrave~e0 alefsym=2135 aleph=2135 alpha=3b1 amacr=101 amalg=2a3f amp~26 and=2227 andand=2a55 andd=2a5c andslope=2a58 andv=2a5a
ang=2220 ange=29a4 angle=2220 angmsd=2221 angmsdaa=29a8 angmsdab=29a9 angmsdac=29aa angmsdad=29ab angmsdae=29ac angmsdaf=29ad angmsdag=29ae
angmsdah=29af angrt=221f angrtvb=22be angrtvbd=299d angsph=2222 angst=c5 angzarr=237c aogon=105 aopf=1d552 ap=2248 apE=2a70 apacir=2a6f ape=224a
apid=224b apos=27 approx=2248 approxeq=224a aring~e5 ascr=1d4b6 ast=2a asymp=2248 asympeq=224d atilde~e3 auml~e4 awconint=2233 awint=2a11 bNot=2aed
backcong=224c backepsilon=3f6 backprime=2035 backsim=223d backsimeq=22cd barvee=22bd barwed=2305 barwedge=2305 bbrk=23b5 bbrktbrk=23b6 bcong=224c
bcy=431 bdquo=201e becaus=2235 because=2235 bemptyv=29b0 bepsi=3f6 bernou=212c beta=3b2 beth=2136 between=226c bfr=1d51f bigcap=22c2 bigcirc=25ef
bigcup=22c3 bigodot=2a00 bigoplus=2a01 bigotimes=2a02 bigsqcup=2a06 bigstar=2605 bigtriangledown=25bd bigtriangleup=25b3 biguplus=2a04 bigvee=22c1
bigwedge=22c0 bkarow=290d blacklozenge=29eb blacksquare=25aa blacktriangle=25b4 blacktriangledown=25be blacktriangleleft=25c2 blacktriangleright=25b8
blank=2423 blk12=2592 blk14=2591 blk34=2593 block=2588 bne=3d+20e5 bnequiv=2261+20e5 bnot=2310 bopf=1d553 bot=22a5 bottom=22a5 bowtie=22c8 boxDL=2557
boxDR=2554 boxDl=2556 boxDr=2553 boxH=2550 boxHD=2566 boxHU=2569 boxHd=2564 boxHu=2567 boxUL=255d boxUR=255a boxUl=255c boxUr=2559 boxV=2551
boxVH=256c boxVL=2563 boxVR=2560 boxVh=256b boxVl=2562 boxVr=255f boxbox=29c9 boxdL=2555 boxdR=2552 boxdl=2510 boxdr=250c boxh=2500 boxhD=2565
boxhU=2568 boxhd=252c boxhu=2534 boxminus=229f boxplus=229e boxtimes=22a0 boxuL=255b boxuR=2558 boxul=2518 boxur=2514 boxv=2502 boxvH=256a boxvL=2561
boxvR=255e boxvh=253c boxvl=2524 boxvr=251c bprime=2035 breve=2d8 brvbar~a6 bscr=1d4b7 bsemi=204f bsim=223d bsime=22cd bsol=5c bsolb=29c5
bsolhsub=27c8 bull=2022 bullet=2022 bump=224e bumpE=2aae bumpe=224f bumpeq=224f cacute=107 cap=2229 capand=2a44 capbrcup=2a49 capcap=2a4b capcup=2a47
capdot=2a40 caps=2229+fe00 caret=2041 caron=2c7 ccaps=2a4d ccaron=10d ccedil~e7 ccirc=109 ccups=2a4c ccupssm=2a50 cdot=10b cedil~b8 cemptyv=29b2
cent~a2 centerdot=b7 cfr=1d520 chcy=447 check=2713 checkmark=2713 chi=3c7 cir=25cb cirE=29c3 circ=2c6 circeq=2257 circlearrowleft=21ba
circlearrowright=21bb circledR=ae circledS=24c8 circledast=229b circledcirc=229a circleddash=229d cire=2257 cirfnint=2a10 cirmid=2aef cirscir=29c2
clubs=2663 clubsuit=2663 colon=3a colone=2254 coloneq=2254 comma=2c commat=40 comp=2201 compfn=2218 complement=2201 complexes=2102 cong=2245
congdot=2a6d conint=222e copf=1d554 coprod=2210 copy~a9 copysr=2117 crarr=21b5 cross=2717 cscr=1d4b8 csub=2acf csube=2ad1 csup=2ad0 csupe=2ad2
ctdot=22ef cudarrl=2938 cudarrr=2935 cuepr=22de cuesc=22df cularr=21b6 cularrp=293d cup=222a cupbrcap=2a48 cupcap=2a46 cupcup=2a4a cupdot=228d
cupor=2a45 cups=222a+fe00 curarr=21b7 curarrm=293c curlyeqprec=22de curlyeqsucc=22df curlyvee=22ce curlywedge=22cf curren~a4 curvearrowleft=21b6
curvearrowright=21b7 cuvee=22ce cuwed=22cf cwconint=2232 cwint=2231 cylcty=232d dArr=21d3 dHar=2965 dagger=2020 daleth=2138 darr=2193 dash=2010
dashv=22a3 dbkarow=290f dblac=2dd dcaron=10f dcy=434 dd=2146 ddagger=2021 ddarr=21ca ddotseq=2a77 deg~b0 delta=3b4 demptyv=29b1 dfisht=297f dfr=1d521
dharl=21c3 dharr=21c2 diam=22c4 diamond=22c4 diamondsuit=2666 diams=2666 die=a8 digamma=3dd disin=22f2 div=f7 divide~f7 divideontimes=22c7 divonx=22c7
djcy=452 dlcorn=231e dlcrop=230d dollar=24 dopf=1d555 dot=2d9 doteq=2250 doteqdot=2251 dotminus=2238 dotplus=2214 dotsquare=22a1 doublebarwedge=2306
downarrow=2193 downdownarrows=21ca downharpoonleft=21c3 downharpoonright=21c2 drbkarow=2910 drcorn=231f drcrop=230c dscr=1d4b9 dscy=455 dsol=29f6
dstrok=111 dtdot=22f1 dtri=25bf dtrif=25be duarr=21f5 duhar=296f dwangle=29a6 dzcy=45f dzigrarr=27ff eDDot=2a77 eDot=2251 eacute~e9 easter=2a6e
ecaron=11b ecir=2256 ecirc~ea ecolon=2255 ecy=44d edot=117 ee=2147 efDot=2252 efr=1d522 eg=2a9a egrave~e8 egs=2a96 egsdot=2a98 el=2a99 elinters=23e7
ell=2113 els=2a95 elsdot=2a97 emacr=113 empty=2205 emptyset=2205 emptyv=2205 emsp13=2004 emsp14=2005 emsp=2003 eng=14b ensp=2002 eogon=119 eopf=1d556
epar=22d5 eparsl=29e3 eplus=2a71 epsi=3b5 epsilon=3b5 epsiv=3f5 eqcirc=2256 eqcolon=2255 eqsim=2242 eqslantgtr=2a96 eqslantless=2a95 equals=3d
equest=225f equiv=2261 equivDD=2a78 eqvparsl=29e5 erDot=2253 erarr=2971 escr=212f esdot=2250 esim=2242 eta=3b7 eth~f0 euml~eb euro=20ac excl=21
exist=2203 expectation=2130 exponentiale=2147 fallingdotseq=2252 fcy=444 female=2640 ffilig=fb03 fflig=fb00 ffllig=fb04 ffr=1d523 filig=fb01
fjlig=66+6a flat=266d fllig=fb02 fltns=25b1 fnof=192 fopf=1d557 forall=2200 fork=22d4 forkv=2ad9 fpartint=2a0d frac12~bd frac13=2153 frac14~bc
frac15=2155 frac16=2159 frac18=215b frac23=2154 frac25=2156 frac34~be frac35=2157 frac38=215c frac45=2158 frac56=215a frac58=215d frac78=215e
frasl=2044 frown=2322 fscr=1d4bb gE=2267 gEl=2a8c gacute=1f5 gamma=3b3 gammad=3dd gap=2a86 gbreve=11f gcirc=11d gcy=433 gdot=121 ge=2265 gel=22db
geq=2265 geqq=2267 geqslant=2a7e ges=2a7e gescc=2aa9 gesdot=2a80 gesdoto=2a82 gesdotol=2a84 gesl=22db+fe00 gesles=2a94 gfr=1d524 gg=226b ggg=22d9
gimel=2137 gjcy=453 gl=2277 glE=2a92 gla=2aa5 glj=2aa4 gnE=2269 gnap=2a8a gnapprox=2a8a gne=2a88 gneq=2a88 gneqq=2269 gnsim=22e7 gopf=1d558 grave=60
gscr=210a gsim=2273 gsime=2a8e gsiml=2a90 gt~3e gtcc=2aa7 gtcir=2a7a gtdot=22d7 gtlPar=2995 gtquest=2a7c gtrapprox=2a86 gtrarr=2978 gtrdot=22d7
gtreqless=22db gtreqqless=2a8c gtrless=2277 gtrsim=2273 gvertneqq=2269+fe00 gvnE=2269+fe00 hArr=21d4 hairsp=200a half=bd hamilt=210b hardcy=44a
harr=2194 harrcir=2948 harrw=21ad hbar=210f hcirc=125 hearts=2665 heartsuit=2665 hellip=2026 hercon=22b9 hfr=1d525 hksearow=2925 hkswarow=2926
hoarr=21ff homtht=223b hookleftarrow=21a9 hookrightarrow=21aa hopf=1d559 horbar=2015 hscr=1d4bd hslash=210f hstrok=127 hybull=2043 hyphen=2010
iacute~ed ic=2063 icirc~ee icy=438 iecy=435 iexcl~a1 iff=21d4 ifr=1d526 igrave~ec ii=2148 iiiint=2a0c iiint=222d iinfin=29dc iiota=2129 ijlig=133
imacr=12b image=2111 imagline=2110 imagpart=2111 imath=131 imof=22b7 imped=1b5 in=2208 incare=2105 infin=221e infintie=29dd inodot=131 int=222b
intcal=22ba integers=2124 intercal=22ba intlarhk=2a17 intprod=2a3c iocy=451 iogon=12f iopf=1d55a iota=3b9 iprod=2a3c iquest~bf iscr=1d4be isin=2208
isinE=22f9 isindot=22f5 isins=22f4 isinsv=22f3 isinv=2208 it=2062 itilde=129 iukcy=456 iuml~ef jcirc=135 jcy=439 jfr=1d527 jmath=237 jopf=1d55b
jscr=1d4bf jsercy=458 jukcy=454 kappa=3ba kappav=3f0 kcedil=137 kcy=43a kfr=1d528 kgreen=138 khcy=445 kjcy=45c kopf=1d55c kscr=1d4c0 lAarr=21da
lArr=21d0 lAtail=291b lBarr=290e lE=2266 lEg=2a8b lHar=2962 lacute=13a laemptyv=29b4 lagran=2112 lambda=3bb lang=27e8 langd=2991 langle=27e8 lap=2a85
laquo~ab larr=2190 larrb=21e4 larrbfs=291f larrfs=291d larrhk=21a9 larrlp=21ab larrpl=2939 larrsim=2973 larrtl=21a2 lat=2aab latail=2919 late=2aad
lates=2aad+fe00 lbarr=290c lbbrk=2772 lbrace=7b lbrack=5b lbrke=298b lbrksld=298f lbrkslu=298d lcaron=13e lcedil=13c lceil=2308 lcub=7b lcy=43b
ldca=2936 ldquo=201c ldquor=201e ldrdhar=2967 ldrushar=294b ldsh=21b2 le=2264 leftarrow=2190 leftarrowtail=21a2 leftharpoondown=21bd
leftharpoonup=21bc leftleftarrows=21c7 leftrightarrow=2194 leftrightarrows=21c6 leftrightharpoons=21cb leftrightsquigarrow=21ad leftthreetimes=22cb
leg=22da leq=2264 leqq=2266 leqslant=2a7d les=2a7d lescc=2aa8 lesdot=2a7f lesdoto=2a81 lesdotor=2a83 lesg=22da+fe00 lesges=2a93 lessapprox=2a85
lessdot=22d6 lesseqgtr=22da lesseqqgtr=2a8b lessgtr=2276 lesssim=2272 lfisht=297c lfloor=230a lfr=1d529 lg=2276 lgE=2a91 lhard=21bd lharu=21bc
lharul=296a lhblk=2584 ljcy=459 ll=226a llarr=21c7 llcorner=231e llhard=296b lltri=25fa lmidot=140 lmoust=23b0 lmoustache=23b0 lnE=2268 lnap=2a89
lnapprox=2a89 lne=2a87 lneq=2a87 lneqq=2268 lnsim=22e6 loang=27ec loarr=21fd lobrk=27e6 longleftarrow=27f5 longleftrightarrow=27f7 longmapsto=27fc
longrightarrow=27f6 looparrowleft=21ab looparrowright=21ac lopar=2985 lopf=1d55d loplus=2a2d lotimes=2a34 lowast=2217 lowbar=5f loz=25ca lozenge=25ca
lozf=29eb lpar=28 lparlt=2993 lrarr=21c6 lrcorner=231f lrhar=21cb lrhard=296d lrm=200e lrtri=22bf lsaquo=2039 lscr=1d4c1 lsh=21b0 lsim=2272 lsime=2a8d
lsimg=2a8f lsqb=5b lsquo=2018 lsquor=201a lstrok=142 lt~3c ltcc=2aa6 ltcir=2a79 ltdot=22d6 lthree=22cb ltimes=22c9 ltlarr=2976 ltquest=2a7b
ltrPar=2996 ltri=25c3 ltrie=22b4 ltrif=25c2 lurdshar=294a luruhar=2966 lvertneqq=2268+fe00 lvnE=2268+fe00 mDDot=223a macr~af male=2642 malt=2720
maltese=2720 map=21a6 mapsto=21a6 mapstodown=21a7 mapstoleft=21a4 mapstoup=21a5 marker=25ae mcomma=2a29 mcy=43c mdash=2014 measuredangle=2221
mfr=1d52a mho=2127 micro~b5 mid=2223 midast=2a midcir=2af0 middot~b7 minus=2212 minusb=229f minusd=2238 minusdu=2a2a mlcp=2adb mldr=2026 mnplus=2213
models=22a7 mopf=1d55e mp=2213 mscr=1d4c2 mstpos=223e mu=3bc multimap=22b8 mumap=22b8 nGg=22d9+338 nGt=226b+20d2 nGtv=226b+338 nLeftarrow=21cd
nLeftrightarrow=21ce nLl=22d8+338 nLt=226a+20d2 nLtv=226a+338 nRightarrow=21cf nVDash=22af nVdash=22ae nabla=2207 nacute=144 nang=2220+20d2 nap=2249
napE=2a70+338 napid=224b+338 napos=149 napprox=2249 natur=266e natural=266e naturals=2115 nbsp~a0 nbump=224e+338 nbumpe=224f+338 ncap=2a43 ncaron=148
ncedil=146 ncong=2247 ncongdot=2a6d+338 ncup=2a42 ncy=43d ndash=2013 ne=2260 neArr=21d7 nearhk=2924 nearr=2197 nearrow=2197 nedot=2250+338 nequiv=2262
nesear=2928 nesim=2242+338 nexist=2204 nexists=2204 nfr=1d52b ngE=2267+338 nge=2271 ngeq=2271 ngeqq=2267+338 ngeqslant=2a7e+338 nges=2a7e+338
ngsim=2275 ngt=226f ngtr=226f nhArr=21ce nharr=21ae nhpar=2af2 ni=220b nis=22fc nisd=22fa niv=220b njcy=45a nlArr=21cd nlE=2266+338 nlarr=219a
nldr=2025 nle=2270 nleftarrow=219a nleftrightarrow=21ae nleq=2270 nleqq=2266+338 nleqslant=2a7d+338 nles=2a7d+338 nless=226e nlsim=2274 nlt=226e
nltri=22ea nltrie=22ec nmid=2224 nopf=1d55f not~ac notin=2209 notinE=22f9+338 notindot=22f5+338 notinva=2209 notinvb=22f7 notinvc=22f6 notni=220c
notniva=220c notnivb=22fe notnivc=22fd npar=2226 nparallel=2226 nparsl=2afd+20e5 npart=2202+338 npolint=2a14 npr=2280 nprcue=22e0 npre=2aaf+338
nprec=2280 npreceq=2aaf+338 nrArr=21cf nrarr=219b nrarrc=2933+338 nrarrw=219d+338 nrightarrow=219b nrtri=22eb nrtrie=22ed nsc=2281 nsccue=22e1
nsce=2ab0+338 nscr=1d4c3 nshortmid=2224 nshortparallel=2226 nsim=2241 nsime=2244 nsimeq=2244 nsmid=2224 nspar=2226 nsqsube=22e2 nsqsupe=22e3 nsub=2284
nsubE=2ac5+338 nsube=2288 nsubset=2282+20d2 nsubseteq=2288 nsubseteqq=2ac5+338 nsucc=2281 nsucceq=2ab0+338 nsup=2285 nsupE=2ac6+338 nsupe=2289
nsupset=2283+20d2 nsupseteq=2289 nsupseteqq=2ac6+338 ntgl=2279 ntilde~f1 ntlg=2278 ntriangleleft=22ea ntrianglelefteq=22ec ntriangleright=22eb
ntrianglerighteq=22ed nu=3bd num=23 numero=2116 numsp=2007 nvDash=22ad nvHarr=2904 nvap=224d+20d2 nvdash=22ac nvge=2265+20d2 nvgt=3e+20d2 nvinfin=29de
nvlArr=2902 nvle=2264+20d2 nvlt=3c+20d2 nvltrie=22b4+20d2 nvrArr=2903 nvrtrie=22b5+20d2 nvsim=223c+20d2 nwArr=21d6 nwarhk=2923 nwarr=2196 nwarrow=2196
nwnear=2927 oS=24c8 oacute~f3 oast=229b ocir=229a ocirc~f4 ocy=43e odash=229d odblac=151 odiv=2a38 odot=2299 odsold=29bc oelig=153 ofcir=29bf
ofr=1d52c ogon=2db ograve~f2 ogt=29c1 ohbar=29b5 ohm=3a9 oint=222e olarr=21ba olcir=29be olcross=29bb oline=203e olt=29c0 omacr=14d omega=3c9
omicron=3bf omid=29b6 ominus=2296 oopf=1d560 opar=29b7 operp=29b9 oplus=2295 or=2228 orarr=21bb ord=2a5d order=2134 orderof=2134 ordf~aa ordm~ba
origof=22b6 oror=2a56 orslope=2a57 orv=2a5b oscr=2134 oslash~f8 osol=2298 otilde~f5 otimes=2297 otimesas=2a36 ouml~f6 ovbar=233d par=2225 para~b6
parallel=2225 parsim=2af3 parsl=2afd part=2202 pcy=43f percnt=25 period=2e permil=2030 perp=22a5 pertenk=2031 pfr=1d52d phi=3c6 phiv=3d5 phmmat=2133
phone=260e pi=3c0 pitchfork=22d4 piv=3d6 planck=210f planckh=210e plankv=210f plus=2b plusacir=2a23 plusb=229e pluscir=2a22 plusdo=2214 plusdu=2a25
pluse=2a72 plusmn~b1 plussim=2a26 plustwo=2a27 pm=b1 pointint=2a15 popf=1d561 pound~a3 pr=227a prE=2ab3 prap=2ab7 prcue=227c pre=2aaf prec=227a
precapprox=2ab7 preccurlyeq=227c preceq=2aaf precnapprox=2ab9 precneqq=2ab5 precnsim=22e8 precsim=227e prime=2032 primes=2119 prnE=2ab5 prnap=2ab9
prnsim=22e8 prod=220f profalar=232e profline=2312 profsurf=2313 prop=221d propto=221d prsim=227e prurel=22b0 pscr=1d4c5 psi=3c8 puncsp=2008 qfr=1d52e
qint=2a0c qopf=1d562 qprime=2057 qscr=1d4c6 quaternions=210d quatint=2a16 quest=3f questeq=225f quot~22 rAarr=21db rArr=21d2 rAtail=291c rBarr=290f
rHar=2964 race=223d+331 racute=155 radic=221a raemptyv=29b3 rang=27e9 rangd=2992 range=29a5 rangle=27e9 raquo~bb rarr=2192 rarrap=2975 rarrb=21e5
rarrbfs=2920 rarrc=2933 rarrfs=291e rarrhk=21aa rarrlp=21ac rarrpl=2945 rarrsim=2974 rarrtl=21a3 rarrw=219d ratail=291a ratio=2236 rationals=211a
rbarr=290d rbbrk=2773 rbrace=7d rbrack=5d rbrke=298c rbrksld=298e rbrkslu=2990 rcaron=159 rcedil=157 rceil=2309 rcub=7d rcy=440 rdca=2937 rdldhar=2969
rdquo=201d rdquor=201d rdsh=21b3 real=211c realine=211b realpart=211c reals=211d rect=25ad reg~ae rfisht=297d rfloor=230b rfr=1d52f rhard=21c1
rharu=21c0 rharul=296c rho=3c1 rhov=3f1 rightarrow=2192 rightarrowtail=21a3 rightharpoondown=21c1 rightharpoonup=21c0 rightleftarrows=21c4
rightleftharpoons=21cc rightrightarrows=21c9 rightsquigarrow=219d rightthreetimes=22cc ring=2da risingdotseq=2253 rlarr=21c4 rlhar=21cc rlm=200f
rmoust=23b1 rmoustache=23b1 rnmid=2aee roang=27ed roarr=21fe robrk=27e7 ropar=2986 ropf=1d563 roplus=2a2e rotimes=2a35 rpar=29 rpargt=2994
rppolint=2a12 rrarr=21c9 rsaquo=203a rscr=1d4c7 rsh=21b1 rsqb=5d rsquo=2019 rsquor=2019 rthree=22cc rtimes=22ca rtri=25b9 rtrie=22b5 rtrif=25b8
rtriltri=29ce ruluhar=2968 rx=211e sacute=15b sbquo=201a sc=227b scE=2ab4 scap=2ab8 scaron=161 sccue=227d sce=2ab0 scedil=15f scirc=15d scnE=2ab6
scnap=2aba scnsim=22e9 scpolint=2a13 scsim=227f scy=441 sdot=22c5 sdotb=22a1 sdote=2a66 seArr=21d8 searhk=2925 searr=2198 searrow=2198 sect~a7 semi=3b
seswar=2929 setminus=2216 setmn=2216 sext=2736 sfr=1d530 sfrown=2322 sharp=266f shchcy=449 shcy=448 shortmid=2223 shortparallel=2225 shy~ad sigma=3c3
sigmaf=3c2 sigmav=3c2 sim=223c simdot=2a6a sime=2243 simeq=2243 simg=2a9e simgE=2aa0 siml=2a9d simlE=2a9f simne=2246 simplus=2a24 simrarr=2972
slarr=2190 smallsetminus=2216 smashp=2a33 smeparsl=29e4 smid=2223 smile=2323 smt=2aaa smte=2aac smtes=2aac+fe00 softcy=44c sol=2f solb=29c4
solbar=233f sopf=1d564 spades=2660 spadesuit=2660 spar=2225 sqcap=2293 sqcaps=2293+fe00 sqcup=2294 sqcups=2294+fe00 sqsub=228f sqsube=2291
sqsubset=228f sqsubseteq=2291 sqsup=2290 sqsupe=2292 sqsupset=2290 sqsupseteq=2292 squ=25a1 square=25a1 squarf=25aa squf=25aa srarr=2192 sscr=1d4c8
ssetmn=2216 ssmile=2323 sstarf=22c6 star=2606 starf=2605 straightepsilon=3f5 straightphi=3d5 strns=af sub=2282 subE=2ac5 subdot=2abd sube=2286
subedot=2ac3 submult=2ac1 subnE=2acb subne=228a subplus=2abf subrarr=2979 subset=2282 subseteq=2286 subseteqq=2ac5 subsetneq=228a subsetneqq=2acb
subsim=2ac7 subsub=2ad5 subsup=2ad3 succ=227b succapprox=2ab8 succcurlyeq=227d succeq=2ab0 succnapprox=2aba succneqq=2ab6 succnsim=22e9 succsim=227f
sum=2211 sung=266a sup1~b9 sup2~b2 sup3~b3 sup=2283 supE=2ac6 supdot=2abe supdsub=2ad8 supe=2287 supedot=2ac4 suphsol=27c9 suphsub=2ad7 suplarr=297b
supmult=2ac2 supnE=2acc supne=228b supplus=2ac0 supset=2283 supseteq=2287 supseteqq=2ac6 supsetneq=228b supsetneqq=2acc supsim=2ac8 supsub=2ad4
supsup=2ad6 swArr=21d9 swarhk=2926 swarr=2199 swarrow=2199 swnwar=292a szlig~df target=2316 tau=3c4 tbrk=23b4 tcaron=165 tcedil=163 tcy=442 tdot=20db
telrec=2315 tfr=1d531 there4=2234 therefore=2234 theta=3b8 thetasym=3d1 thetav=3d1 thickapprox=2248 thicksim=223c thinsp=2009 thkap=2248 thksim=223c
thorn~fe tilde=2dc times~d7 timesb=22a0 timesbar=2a31 timesd=2a30 tint=222d toea=2928 top=22a4 topbot=2336 topcir=2af1 topf=1d565 topfork=2ada
tosa=2929 tprime=2034 trade=2122 triangle=25b5 triangledown=25bf triangleleft=25c3 trianglelefteq=22b4 triangleq=225c triangleright=25b9
trianglerighteq=22b5 tridot=25ec trie=225c triminus=2a3a triplus=2a39 trisb=29cd tritime=2a3b trpezium=23e2 tscr=1d4c9 tscy=446 tshcy=45b tstrok=167
twixt=226c twoheadleftarrow=219e twoheadrightarrow=21a0 uArr=21d1 uHar=2963 uacute~fa uarr=2191 ubrcy=45e ubreve=16d ucirc~fb ucy=443 udarr=21c5
udblac=171 udhar=296e ufisht=297e ufr=1d532 ugrave~f9 uharl=21bf uharr=21be uhblk=2580 ulcorn=231c ulcorner=231c ulcrop=230f ultri=25f8 umacr=16b
uml~a8 uogon=173 uopf=1d566 uparrow=2191 updownarrow=2195 upharpoonleft=21bf upharpoonright=21be uplus=228e upsi=3c5 upsih=3d2 upsilon=3c5
upuparrows=21c8 urcorn=231d urcorner=231d urcrop=230e uring=16f urtri=25f9 uscr=1d4ca utdot=22f0 utilde=169 utri=25b5 utrif=25b4 uuarr=21c8 uuml~fc
uwangle=29a7 vArr=21d5 vBar=2ae8 vBarv=2ae9 vDash=22a8 vangrt=299c varepsilon=3f5 varkappa=3f0 varnothing=2205 varphi=3d5 varpi=3d6 varpropto=221d
varr=2195 varrho=3f1 varsigma=3c2 varsubsetneq=228a+fe00 varsubsetneqq=2acb+fe00 varsupsetneq=228b+fe00 varsupsetneqq=2acc+fe00 vartheta=3d1
vartriangleleft=22b2 vartriangleright=22b3 vcy=432 vdash=22a2 vee=2228 veebar=22bb veeeq=225a vellip=22ee verbar=7c vert=7c vfr=1d533 vltri=22b2
vnsub=2282+20d2 vnsup=2283+20d2 vopf=1d567 vprop=221d vrtri=22b3 vscr=1d4cb vsubnE=2acb+fe00 vsubne=228a+fe00 vsupnE=2acc+fe00 vsupne=228b+fe00
vzigzag=299a wcirc=175 wedbar=2a5f wedge=2227 wedgeq=2259 weierp=2118 wfr=1d534 wopf=1d568 wp=2118 wr=2240 wreath=2240 wscr=1d4cc xcap=22c2 xcirc=25ef
xcup=22c3 xdtri=25bd xfr=1d535 xhArr=27fa xharr=27f7 xi=3be xlArr=27f8 xlarr=27f5 xmap=27fc xnis=22fb xodot=2a00 xopf=1d569 xoplus=2a01 xotime=2a02
xrArr=27f9 xrarr=27f6 xscr=1d4cd xsqcup=2a06 xuplus=2a04 xutri=25b3 xvee=22c1 xwedge=22c0 yacute~fd yacy=44f ycirc=177 ycy=44b yen~a5 yfr=1d536
yicy=457 yopf=1d56a yscr=1d4ce yucy=44e yuml~ff zacute=17a zcaron=17e zcy=437 zdot=17c zeetrf=2128 zeta=3b6 zfr=1d537 zhcy=436 zigrarr=21dd zopf=1d56b
zscr=1d4cf zwj=200d zwnj=200c`;

if (process.argv[1] !== undefined && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url)))
  main(process.argv.slice(2)).then((code) => run(() => code), (e: unknown) => run(() => { throw e; }));
