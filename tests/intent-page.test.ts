/** phase-a.mjs: intent.md as a page a person approves, and the notes that tell agents the class and source of each statement. */
import * as assert from "node:assert/strict";
import * as path from "node:path";
import { test } from "node:test";
import { has, lacks, matches, node, PHASE_A, put, read, tmp } from "./lib.js";

const PAGE = `# Intent: Khách mua nhiều không bỏ giỏ vì phí ship
Status: draft v1

## Vấn đề
Chị Lan bỏ vào giỏ 520.000đ tiền hàng. Lúc thanh toán, chị thấy cộng thêm 15.000đ phí ship rồi thoát ra.¹ Kho hàng rộng 20 m² vẫn vậy.
Miễn phí ship đúng như yêu cầu rồi, khách mở hóa đơn tháng trước vẫn có thể thấy số tiền đã đổi.²

## Kết quả mong muốn
Vẫn giỏ hàng đó, chị Lan không phải trả phí ship.³

## Hành trình
- Bắt đầu: chị đang xem giỏ hàng, sắp thanh toán.⁴

## Người và hệ thống bị ảnh hưởng
- Kế toán: hôm nay thu 15.000đ mỗi đơn, sau này đơn lớn không có khoản này.

## Ràng buộc
- Miễn phí ship từ 500.000đ, đúng như bạn đã nêu.⁵
- Không làm trong lần này: đổi mức 15.000đ của đơn nhỏ.

## Câu hỏi mở
- Câu 1 · Đơn dùng mã giảm giá còn 480.000đ có được miễn phí ship không?⁶
  - (Đề xuất) Có: giống cách tính hôm nay
  - Không: phải đổi cách tính của mọi đơn

## Ghi chú cho agent
| Số | Loại | Chi tiết | Nguồn |
|---|---|---|---|
| 1 | X | | raw.md:1 · checkout/fees.ts:22 |
| 2 | Phản ví dụ | | checkout/invoice.ts:40 |
| 3 | Kết quả | | raw.md:1 |
| 4 | Điểm vào | C-1 | checkout/Cart.tsx:14 |
| 5 | Y-1 · fixed | "miễn phí ship cho đơn từ 500k" | raw.md:1 |
| 6 | Câu 1 | U-1 · owner PO | checkout/fees.ts:31 |
`;
function wave(page = PAGE) {
  const w = tmp(), at = (...p: string[]): string => path.join(w, ...p);
  put(at("LAYOUT"), "2\n");
  put(at("intent/raw.md"), "miễn phí ship cho đơn từ 500k\n");
  put(at("intent/discovery.md"), "# Discovery: x\n\n## Unknown log\n- U-1 · Mã giảm giá?\n");
  put(at("intent/intent.md"), page);
  const run = (...args: string[]) => node(PHASE_A, args);
  return { at, lint: (): string => run("lint", "intent", w).out, card: () => run("card", w), page: () => run("page", w), req: (body: string): string => { put(at("concept/req.md"), body); return run("lint", "req", w).out; } };
}
const swap = (old: string, by: string): string => { assert.ok(PAGE.includes(old), old); return PAGE.replace(old, by); };

test("a good page passes, and a unit is not a note number", () => {
  matches(wave().lint(), /lint intent: PASS/);
  assert.ok(!wave().lint().includes("signs a reader"));
});

test("codes on the page are refused, in the notes they are welcome", () => {
  for (const [by, code] of [["(F-6, D-17)", "F-6, D-17"], ["(raw.md:4)", "raw.md:4"], ["LEAD chọn vậy", "LEAD"], ["X: vấn đề gốc", "X"], ["src/pay/fees.ts:22", "fees.ts:22"]] as const) {
    const out = wave(swap("sắp thanh toán.", `sắp thanh toán ${by}.`)).lint();
    has(out, code);
    has(out, "means nothing to the person who approves");
  }
});

test("an option says what it gives and costs, in words", () => {
  has(wave(swap("  - Không: phải đổi cách tính của mọi đơn", "  - Không")).lint(), "option without what follows from it");
  const arrow = wave(swap("  - Không: phải", "  - Không → phải")).lint();
  matches(arrow, /lint intent: PASS/);
  has(arrow, "signs a reader has to guess: →");
});

test("page and notes stay tied to each other", () => {
  has(wave(swap("| 2 | Phản ví dụ | | checkout/invoice.ts:40 |\n", "")).lint(), "the page has a mark 2, the table has no note 2");
  has(wave(swap("đã đổi.²", "đã đổi.")).lint(), "note 2 (Phản ví dụ) stands behind no sentence of the page");
  has(wave(swap("| 6 | Câu 1 |", "| 4 | Câu 1 |")).lint(), "two notes carry the number 4");
  has(wave(swap("| 1 | X | | raw.md:1 · checkout/fees.ts:22 |", "| 1 | X | | raw.md:9 |")).lint(), "raw.md:9 is not a line with content");
  has(wave(swap("| 1 | X | | raw.md:1 · checkout/fees.ts:22 |", "| 1 | X | | |")).lint(), "note 1 (X) has no source");
});

test("what the older form had to say is still asked for", () => {
  has(wave(swap("| 1 | X |", "| 1 | Ràng buộc |")).lint(), "no note `X`");
  has(wave(swap("| 5 | Y-1 · fixed |", "| 5 | Y-1 |")).lint(), "has no class");
  has(wave(swap("| 2 | Phản ví dụ |", "| 2 | Ràng buộc |")).lint(), "no note `Phản ví dụ`");
  has(wave(swap("| 4 | Điểm vào |", "| 4 | Ràng buộc |")).lint(), "no note `Điểm vào`");
  has(wave(swap("U-1 · owner PO", "owner PO")).lint(), "Q-1");
  has(wave(swap("  - (Đề xuất) Có", "  - Có")).lint(), "exactly one option");
  has(wave(swap("## Ràng buộc\n", "")).lint(), "no section \"Ràng buộc");
});

test("a long sentence and an unknown word are hints, not refusals", () => {
  const long = "Khách mở giỏ hàng như mọi khi rồi xem từng món một và sửa số lượng của từng món cho đúng ý mình trước khi bấm vào nút thanh toán ở cuối trang";
  const out = wave(swap("chị đang xem giỏ hàng, sắp thanh toán", `${long}; checkout_flow gọi API`)).lint();
  matches(out, /warning: the page, a sentence of \d+ words/);
  matches(out, /words a reader may not know: .*checkout_flow.*API/);
  has(out, "PASS");
});

test("a question is asked only when nothing points to an answer: a hint, not a refusal", () => {
  const said = (end: string, page = PAGE): string => {
    const w = wave(page);
    put(w.at("intent/discovery.md"), `# Discovery: x\n\n## Unknown log\n- U-1 · Mã giảm giá? · 5 decisions/pack: none ${end}\n`);
    return w.lint();
  };
  for (const end of ["→ open", "→ assumption: có, because báo cáo cũng tính trước giảm giá", "→ person: <why>"]) {
    has(said(end), "Q-1: U-1 does not end with `→ person:");
    has(said(end), "PASS");
  }
  for (const end of ["→ person: không nguồn nào nhắc tới · tính sai thì trả lại tiền ship", "→ người quyết: không nguồn nào nhắc tới"]) lacks(said(end), "does not end with");
  const ask = "- Câu 1 · Đơn dùng mã giảm giá còn 480.000đ có được miễn phí ship không?⁶\n  - (Đề xuất) Có: giống cách tính hôm nay\n  - Không: phải đổi cách tính của mọi đơn\n";
  assert.ok(PAGE.includes(ask));
  has(said("→ open", PAGE.replace(ask, [1, 2, 3, 4].map((n) => ask.replace("Câu 1", `Câu ${n}`)).join(""))), "4 open questions: more than three means the need is not understood yet");
  lacks(said("→ open"), "open questions: more than three");
});

test("what was answered or asked in this wave or one beside it is named, not asked again", () => {
  const w = tmp(), at = (...p: string[]): string => path.join(w, ".wave", ...p);
  for (const slug of ["ship", "coupon", "stock"]) put(at(slug, "LAYOUT"), "2\n");
  put(at("ship/intent/raw.md"), "miễn phí ship cho đơn từ 500k\n");
  put(at("ship/intent/discovery.md"), "# Discovery: x\n\n## Unknown log\n- U-1 · Mã giảm giá? → person: không nguồn nào nhắc tới · tính sai thì trả lại tiền ship\n");
  put(at("ship/intent/intent.md"), PAGE);
  const lint = (): string => node(PHASE_A, ["lint", "intent", at("ship")]).out;
  put(at("stock/intent/decisions.md"), "## Clarifications\n- Q: Kho nào giao đơn lẻ cho khách ở tỉnh? → A: kho 2 · D-1 · folded into: intent.md#Ràng buộc\n");
  lacks(lint(), "instead of asking again");
  put(at("coupon/intent/intent.md"), PAGE);
  has(lint(), "Q-1 was asked in .wave/coupon/intent/intent.md too");
  put(at("coupon/intent/decisions.md"), "## Clarifications\n### Session 2026-12-24\n- Q: Đơn có mã giảm giá còn 480.000đ thì có được miễn phí ship không? → A: không, tính theo tiền khách trả · D-3 · folded into: intent.md#Ràng buộc\n");
  has(lint(), 'Q-1 was answered in .wave/coupon/intent/decisions.md:3: "không, tính theo tiền khách trả"');
  has(lint(), "PASS");
});

test("a question that takes a minute to read is a hint", () => {
  const out = wave(swap("  - Không: phải đổi cách tính của mọi đơn", `  - Không: ${"phải đổi cách tính của mọi đơn đã lập từ đầu năm tới giờ, ".repeat(8)}`)).lint();
  matches(out, /Q-1: \d+ words; a question is decided fast/);
  lacks(wave().lint(), "is decided fast");
});

test("bold, italic and the red mark each mean one thing; too many of them are a hint, not a refusal", () => {
  const cost = "Lúc thanh toán, chị thấy cộng thêm 15.000đ phí ship rồi thoát ra.¹", good = swap(cost, "Lúc thanh toán, **chị thấy cộng thêm 15.000đ phí ship** rồi thoát ra.¹");
  has(wave().lint(), "nothing is bold");
  has(wave().lint(), "does not open with what you need from the person");
  const marked = wave(good.replace("- Miễn phí ship từ", "- 🔴 **Hóa đơn cũ không được tính lại, nếu không khách mở hóa đơn tháng trước sẽ thấy số tiền khác.** Miễn phí ship từ").replace("## Vấn đề", "**Cần bạn:** trả lời 1 câu hỏi.\n\n## Vấn đề")
    .replace("- Câu 1 · Đơn dùng mã giảm giá còn 480.000đ có được miễn phí ship không?⁶", "- Câu 1 · **Đơn dùng mã giảm giá, sau khi trừ mã chỉ còn 480.000đ, thì có được miễn phí ship không?**⁶")).lint();
  matches(marked, /lint intent: PASS/);
  for (const h of ["nothing is bold", "words in bold", "bold parts", "lines with 🔴", "does not show everywhere", "does not open with", "the opening line", "after 🔴 say in bold"]) lacks(marked, h);
  const loud = wave(good.replace("**chị thấy", "**Lúc thanh toán chị Lan nhìn lại giỏ hàng của mình một lần nữa và** **chị thấy").replace("- Bắt đầu:", "- 🔴 Bắt đầu:").replace("## Vấn đề", "**Cần bạn:** trả lời 2 câu hỏi.\n\n## Vấn đề")
    .replace("- Kế toán:", "- 🔴 Kế toán:").replace("- Không làm", "- 🔴 Không làm").replace("Vẫn giỏ hàng đó", 'Vẫn <span style="color:red">giỏ hàng</span> đó')).lint();
  matches(loud, /lint intent: PASS/);
  for (const h of ["2 bold parts in one paragraph", "15 words in bold", "3 lines with 🔴; keep the 2 worst", "<span, </span does not show everywhere", "does not say that there is 1 question to answer", "after 🔴 say in bold what is lost"]) has(loud, h);
});

test("marks do not get into what the next step quotes", () => {
  const w = wave(swap("Miễn phí ship đúng như yêu cầu rồi, khách mở hóa đơn tháng trước", "🔴 Miễn phí ship đúng như yêu cầu rồi, **khách mở hóa đơn tháng trước**"));
  const out = w.req("# C\nStatus: draft, from intent v1\n\n## Quy tắc (EARS)\n- R-1 · Hóa đơn cũ giữ nguyên số tiền · nguồn: intent.md:20\n\n## Câu hỏi mở từ intent\n| Q-n | Đã trả lời ở |\n|---|---|\n| Q-1 | R-1 |\n");
  has(out, "Phản ví dụ (Miễn phí ship đúng như yêu cầu rồi, khách mở hóa đơn");
});

test("an unapproved intent in the older form is sent to the new one; an approved one keeps its form", () => {
  const old = "# Intent: Export\nStatus: draft v1\n\n## Vấn đề\nOrders are copied by hand.\n";
  has(wave(old).lint(), "form of an older version");
  lacks(wave(old.replace("draft v1", "approved v1 (2026-12-20, PO: \"ok\")")).lint(), "form of an older version");
});

test("the card is the page word for word, once a fresh reader has tried this wording", () => {
  const w = wave(), shown = w.page().stdout, print = /^Page: ([0-9a-f]{12})$/m.exec(shown)![1]!;
  for (const gone of ["Ghi chú", "raw.md", "²", "Status"]) lacks(shown.replace("20 m²", ""), gone);
  has(shown, "20 m²");
  let r = w.card();
  assert.equal(r.code, 1);
  has(r.out, `reader-r1.md with the line \`Page: ${print}\``);
  put(w.at("evidence/review/reader-r1.md"), `Đọc hiểu\nPage: ${print}\n`);
  r = w.card();
  assert.equal(r.code, 0, r.out);
  assert.equal(r.stdout.trim(), shown.replace(/\n+Page: .*/, "").trim());
  // the words change: read again; the notes change: not
  const f = w.at("intent/intent.md");
  put(f, read(f).replace("checkout/fees.ts:22", "checkout/fees.ts:23"));
  assert.equal(w.card().code, 0);
  put(f, read(f).replace("Chị Lan bỏ vào giỏ", "Chị Lan để vào giỏ"));
  r = w.card();
  assert.equal(r.code, 1);
  has(r.out, "the words changed since the readers read them");
  // two rounds are enough; the last correction goes to the person
  put(w.at("evidence/review/reader-r2.md"), "Page: 000000000000\n");
  assert.equal(w.card().code, 0);
});

test("a decision that neither the intent nor the requirement cites is pointed at", () => {
  const w = wave(), body = "# C\nStatus: draft, from intent v1\n\n## Quy tắc (EARS)\n- R-1 · Hóa đơn cũ giữ nguyên số tiền · nguồn: D-1\n";
  put(w.at("intent/decisions.md"), "| ID | Quyết định | Nguồn |\n|---|---|---|\n| D-1 | Giữ hóa đơn cũ | LEAD |\n| D-2 | Phí ship hiện ngay trong giỏ | LEAD |\n");
  matches(w.req(body), /warning: D-2 in decisions\.md: neither intent\.md nor req\.md cites it/);
  lacks(w.req(body.replace("nguồn: D-1", "nguồn: D-1, D-2")), "D-2 in decisions.md");
});

test("req.md answers a counterexample the page tells", () => {
  const w = wave(), req = (row: string): string => `# C\nStatus: draft, from intent v1\n\n## Quy tắc (EARS)\n- R-1 · Hóa đơn cũ giữ nguyên số tiền · nguồn: intent.md:20\n\n## Câu hỏi mở từ intent\n| Q-n | Đã trả lời |\n|---|---|\n${row}\n`;
  has(w.req(req("| Q-1 | R-1 |")), "Phản ví dụ (Miễn phí ship đúng như yêu cầu rồi");
  lacks(w.req(req("| Phản ví dụ | R-1 |")), "Phản ví dụ (");
});
