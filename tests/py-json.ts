/** JSON in the text Python's json.dumps gives (", " and ": "), so the fixtures stay the same bytes; `ascii` false keeps non-ASCII letters. */
export function dumps(v: unknown, ascii = true): string {
  if (Array.isArray(v)) return `[${v.map((x) => dumps(x, ascii)).join(", ")}]`;
  if (v && typeof v === "object") return `{${Object.entries(v).map(([k, x]) => `${dumps(k, ascii)}: ${dumps(x, ascii)}`).join(", ")}}`;
  const s = JSON.stringify(v);
  return ascii ? s.replace(/[\u007f-\uffff]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")) : s;
}
