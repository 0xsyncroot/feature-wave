/**
 * 6.9: needs.md, the page written before an intent when nobody can yet say what an ask means (clarify.md). `lint needs` keeps
 * its shape honest: a labelled case, today's result with a source, one decision, a question for whatever is not certain.
 * `lint intent` refuses an intent for an ask that is still a question, or that a setting or an explanation already solves.
 */
import * as assert from "node:assert/strict";
import * as path from "node:path";
import { describe, test } from "node:test";
import { has, lacks, node, PHASE_A, put, type Ran, read, tmp } from "./lib.js";

const PAGE = `# Kế toán cần gì: phí ship trên báo cáo tháng

**Kết luận:** làm mới 1 mục, hỏi lại 1.
**Cần bạn:** gửi khách hai câu cuối trang.

## 1 · Phí ship của đơn đã hủy (dòng 4): làm mới
- **Muốn:** đơn 520.000đ, ship 15.000đ, trả tiền rồi hủy trước khi rời kho. Báo cáo ghi 0đ. **RÕ** Hủy sau khi rời kho: 15.000đ, **ĐOÁN**, cũng có thể là 0đ.
- **Hôm nay:** ghi 15.000đ vì tính theo ngày trả tiền [1]. Bật "bỏ đơn hủy" thì mất cả đơn đã rời kho [1, 2].
- **Sẽ làm:** làm mới, vì chưa thiết lập nào đúng cho cả hai đơn.

## 2 · Cột đối soát kho 2 (dòng 9): hỏi lại
- **Muốn:** **CHƯA HIỂU** "đối soát kho 2" là việc gì.
- **Hôm nay:** chưa biết: đã tìm trong wiki và trợ giúp, không có từ này.
- **Sẽ làm:** hỏi trước.

## Câu hỏi
1. (mục 1, khách trả lời) Lần gần nhất đơn hủy sau khi rời kho, ai trả phí ship?
2. (mục 2, khách trả lời) Lần gần nhất đối soát kho 2, anh chị làm gì?

## Nguồn
1. src/report.ts:48
2. https://help.example/report
`;

const lint = (kind: string, W: string): Ran => node(PHASE_A, ["lint", kind, W]);
/** A layout-2 wave with this needs.md. */
function wave(page: string): string {
  const W = tmp();
  put(path.join(W, "LAYOUT"), "2\n");
  put(path.join(W, "intent/raw.md"), "4. Phí ship trên báo cáo vẫn sai\n9. Thiếu cột đối soát kho 2\n");
  put(path.join(W, "intent/needs.md"), page);
  return W;
}
const after = (from: string, to: string): string => { assert.ok(PAGE.includes(from), from); return lint("needs", wave(PAGE.replace(from, to))).out; };

describe("needs.md", () => {
  test("a page with cases, sources, decisions and questions passes", () => {
    const r = lint("needs", wave(PAGE));
    assert.equal(r.code, 0, r.out);
  });
  test("an ask nobody understood cannot be decided", () => has(after("(dòng 9): hỏi lại", "(dòng 9): làm mới"), "2: CHƯA HIỂU"));
  test("a guess says what points to it; without that it needs a question", () => {
    has(after("(mục 1, khách trả lời)", "(khách trả lời)"), "1: a guess says what points to it");
    const r = lint("needs", wave(PAGE.replace("(mục 1, khách trả lời)", "(khách trả lời)").replace("**ĐOÁN**", "**ĐOÁN** vì báo cáo thuế cũng tính như vậy")));
    assert.equal(r.code, 0, r.out);
  });
  test("an ask nobody understood needs its question", () => has(after("(mục 2", "(2"), "2: not understood, and no question"));
  test("one question may cover several asks", () => {
    const r = lint("needs", wave(PAGE.replace("(mục 1, khách trả lời)", "(mục 1 và 2, khách trả lời)").replace(/^2\. \(mục 2.*\n/m, "")));
    assert.equal(r.code, 0, r.out);
  });
  test("today's result needs a source, or where was looked", () => {
    has(after("tính theo ngày trả tiền [1]. Bật \"bỏ đơn hủy\" thì mất cả đơn đã rời kho [1, 2].", "tính theo ngày trả tiền."), "1: `Hôm nay` has no source");
    has(after("2. https://help.example/report\n", ""), "source [2] is not in the list");
  });
  test("two decisions on one ask, no label, a placeholder", () => {
    has(after("(dòng 4): làm mới", "(dòng 4): thiết lập, làm mới"), "1: the heading ends with one decision");
    has(after("làm mới, vì chưa thiết lập nào đúng cho cả hai đơn.", "<một câu, và vì sao>"), "1: `Sẽ làm` is missing or still holds a placeholder");
    has(lint("needs", wave(PAGE.replace("**RÕ** ", "").replace("**ĐOÁN**", "có lẽ"))).out, "1: the case has no label");
  });
  test("a `<name>` inside code is text, not a placeholder", () => lacks(after("làm mới, vì chưa thiết lập nào", "làm mới (`backups/<giờ>/x.md`), vì chưa thiết lập nào"), "placeholder"));
  test("an ask to build says what breaks today and when it is done; a hint when it does not", () => {
    const bare = lint("needs", wave(PAGE)), told = `- **Sẽ làm:** làm mới, vì chưa thiết lập nào đúng cho cả hai đơn.
\n**Đặt vào phần mềm hôm nay thì**\n- ${"báo cáo quý cộng lại cột này nên sai theo ".repeat(30)}[1].\n\n**Đạt khi**\n- đơn trên: 0đ.`;
    has(bare.out, 'no part "Đặt vào phần mềm hôm nay thì"'); has(bare.out, 'no part "Đạt khi"');
    lacks(bare.out, "2: no part"); // a question is not built
    const full = lint("needs", wave(PAGE.replace("- **Sẽ làm:** làm mới, vì chưa thiết lập nào đúng cho cả hai đơn.", told)));
    assert.equal(full.code, 0, full.out);
    lacks(full.out, "warning"); // what was found may be as long as it is
  });
  test("an ask that takes minutes to read gets a warning, not an error", () => {
    const r = lint("needs", wave(PAGE.replace("làm mới, vì chưa", `làm mới, vì ${"đơn này khác đơn kia ".repeat(30)}chưa`)));
    assert.equal(r.code, 0, r.out);
    has(r.out, "warning: 1: ");
  });
  test("an English page passes too", () => {
    const en = PAGE.replaceAll("**Muốn:**", "**Wants:**").replaceAll("**Hôm nay:**", "**Today:**").replaceAll("**Sẽ làm:**", "**Next:**").replace("RÕ", "CLEAR")
      .replace("ĐOÁN", "GUESS").replace("CHƯA HIỂU", "NOT UNDERSTOOD").replace(": làm mới\n", ": add\n").replace(": hỏi lại\n", ": ask\n").replace("chưa biết:", "not known:")
      .replaceAll("(mục ", "(item ").replace("## Câu hỏi", "## Questions").replace("## Nguồn", "## Sources");
    const r = lint("needs", wave(en));
    assert.equal(r.code, 0, r.out);
  });
});

describe("an intent after needs.md", () => {
  const intent = (cite: string): string => { const W = wave(PAGE); put(path.join(W, "intent/intent.md"), `# Intent: x\nStatus: draft v1\n\n## Ghi chú cho agent\n| Số | Loại | Chi tiết | Nguồn |\n|---|---|---|---|\n| 1 | X | | ${cite} |\n`); return lint("intent", W).out; };
  test("serves an ask that needs building", () => lacks(intent("needs.md#1"), "needs.md"));
  test("is refused for an ask that is still a question", () => has(intent("needs.md#2"), 'needs.md#2: decided as "ask"'));
  test("names its ask", () => { has(intent("raw.md:1"), "which ask of needs.md"); has(intent("needs.md#7"), "there is no such ask"); });
  test("without needs.md there is a hint, no error", () => {
    const W = tmp();
    put(path.join(W, "LAYOUT"), "2\n");
    put(path.join(W, "intent/intent.md"), "# Intent: x\nStatus: draft v1\n");
    has(lint("intent", W).out, "warning: there is no needs.md");
  });
  test("what was found and is named nowhere in req.md comes back as a hint", () => {
    const W = wave(PAGE.replace("## 2 ·", "**Quy tắc đã có**\n- đơn hủy không tính doanh thu [1]\n\n**Đặt vào phần mềm hôm nay thì**\n- báo cáo quý vẫn cộng 15.000đ [1]\n- nút xuất tệp bỏ sót cột [1]\n\n**Chúng tôi tự chọn**\n- tên cột giữ nguyên\n\n## 2 ·"));
    const line = (s: string): number => read(path.join(W, "intent/needs.md")).split("\n").findIndex((l) => l.includes(s)) + 1;
    put(path.join(W, "intent/intent.md"), "# Intent: x\nStatus: draft v1\n\n## Ghi chú cho agent\n| Số | Loại | Chi tiết | Nguồn |\n|---|---|---|---|\n| 1 | X | | needs.md#1 |\n");
    const req = (cite: string): string => { put(path.join(W, "concept/req.md"), `# Concept\n\n## Quy tắc (EARS)\n- R-1 · When x, the system shall y. · nguồn: ${cite}\n`); return lint("req", W).out; };
    const [rule, a, b] = [line("không tính doanh thu"), line("báo cáo quý"), line("nút xuất")];
    has(req("raw.md:1"), `warning: needs.md:${rule}, ${a}, ${b}: rules or traps`);
    has(req(`needs.md:${rule}, needs.md:${a}`), `warning: needs.md:${b}: a rule or trap`);
    lacks(req(`needs.md:${rule}-${b}`), "rule or trap");
  });
});
