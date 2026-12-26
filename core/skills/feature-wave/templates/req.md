# Concept & requirement: <tên ngắn>
Status: draft, from intent v<n> | approved at Gate 2 (<time>, <who>: "<verbatim reply>"{{enterprise: | merge <sha>}})
Built from: intent.md <fingerprint from `phase-a.mjs stamp I`>

## Phương án
| # | Cách làm (≤3 dòng) | Ưu | Nhược | Nguồn |
|---|---|---|---|---|
| P1 | | | | <intent.md:n, discovery.md:n (sản phẩm đã có gì)> |
| P2 | | | | |
Chọn: P<n> — vì <lý do gắn với X và ràng buộc>.

## Breadboard
| Place (màn/hộp thoại) | Affordance (nút, trường, thông báo) | Dẫn tới | Rule |
|---|---|---|---|
| <id chữ thường> · <tên> | <…> | <place id> | R-n |

## Đã có sẵn ở đâu
<Mỗi màn đủ năm phần: bố cục, control, tương tác, vào/ra, trạng thái (from-existing.md). Tìm trong wiki, code rồi màn đang chạy. Đủ cả năm thì dựng thật, không vẽ prototype, kể cả màn mới. Gộp phần nào cùng một chỗ vào một dòng (`tất cả` khi cả năm phần cùng một chỗ).>
| Place | Phần | Có sẵn ở (màn · `Tên` file:dòng · ảnh ref/ · trang wiki) | Khác chỗ đó |
|---|---|---|---|
| <id> | bố cục, trạng thái | <màn đang có> · `<Component>` <file:dòng> · ref/<ảnh>.png | <một câu, hoặc `không`> |
| <id> | control | `<Control>` <file:dòng>, `<Control>` <file:dòng> | <…> |
| <id> | tương tác, vào/ra | <màn đang có> · <file:dòng> · <URL trợ giúp> | <…> |
| <id> | <phần> | chưa có: <thiếu gì; đã tìm những tên nào, ở đâu> (màn này được vẽ, không cần thêm dòng) | |
| <id> | <phần> | vẽ ở <id màn đã vẽ phần này> | <…> |
<Đủ mà vẫn muốn xem trước: `- Vẽ: <id> — <lý do>`.>

## Quy tắc (EARS)
Mỗi quy tắc kết thúc bằng nguồn của nó: `· nguồn: intent.md:<n> | discovery.md:<n> (<nguồn gốc: file code:dòng, URL>) | decisions.md:<n> | D-n | UX-n | <file code:dòng> | <URL trợ giúp>`.
Lựa chọn thiết kế đảo ngược được: `· LEAD: <lý do>`. Không dùng LEAD cho số, ngưỡng, câu chữ của sản phẩm, quyền, tiền hay dữ liệu được ghi: tìm nguồn, hoặc đưa thành câu hỏi / giả định.
- R-1 · When <trigger>, the system shall <observable response>. · nguồn: <…>
- R-2 · If <unwanted condition>, then the system shall <response>. · nguồn: <…>
- R-3 · While <state>, the system shall <behavior>. · LEAD: <lý do>
<Luật có tính toán, ghép hoặc ngưỡng: thêm một ví dụ `vd: <đầu vào> → <kết quả>` (prototype dùng làm dữ liệu giả, test dùng làm ca kiểm). Luật không thể hiện trên prototype: thêm `no-proto: <lý do>`.>

## Trạng thái và ca biên
| Place | Rỗng | Đang tải | Lỗi | Không có quyền (hoặc n/a + lý do) | Nhiều / dài | Nguồn |
|---|---|---|---|---|---|---|

## Người và hệ thống bị ảnh hưởng
| Vai trò / hệ thống (năng lực, không ghi endpoint) | Trước → sau | Đọc / ghi | Khi lỗi |
|---|---|---|---|

## Câu hỏi mở từ intent
| Q-n / LEAD assumption | Đã trả lời (R-n, D-n) hoặc chuyển tiếp (giả định, C-n + owner) |
|---|---|
| Phản ví dụ | <R-n ngăn nó, hoặc NG-n / C-n nói rõ nó còn đó> |

## Không làm
- NG-1 · <…> · vì <…>

## Điểm đáng lo
- C-1 · <rủi ro hoặc mâu thuẫn chính sách> · owner: <người/vai trò> · trạng thái
