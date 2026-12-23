# Feature Wave 5.0 ↔ Anthropic "The AI-native SDLC playbook"

Nguồn: bản PDF đầy đủ của playbook (https://claude.com/resources/articles/the-ai-native-sdlc-playbook, PDF 21/08/2026). Đọc ngày 2026-12-19, trích bằng `pdftotext`.

## Kết luận

- **Bản doanh nghiệp** đi đúng chuỗi artifact của playbook: intent.md (PO duyệt) → spec (req.md + prototype.html, PO duyệt) → plan (agent độc lập duyệt) → diff + test → PR + review → intent mới.
  - Người duyệt 2 điểm: PO ở Gate 1 và Gate 2. Plan (Gate 3) do `architecture-reviewer` tự kiểm, không cần người; tech lead chỉ duyệt thao tác phá dữ liệu dùng chung.
  - Chỗ playbook không làm: CI/CD và triển khai production. Feature Wave dừng ở PR.
- **Bản solo** theo đúng mô hình "headless" ở giai đoạn Maintain của playbook. Giữa các giai đoạn có "independent confidence gate, a deterministic check or an adversarial reviewing agent". Cổng này quyết định cho đi tiếp hay chuyển cho người.
  - Ở bản solo, cổng đó là `proto-check` (kiểm tất định) cộng `requirements-reviewer` và `ux-reviewer` (review độc lập).
  - Người dùng không chốt trước. Họ xem và can thiệp khi thấy sai.
- **Lệch có chủ đích:**
  1. Front-end mock vẽ bằng Claude Design khi tài khoản có, rồi script đọc ngược thành `prototype.html` (từ 5.5). Không có thì dựng `prototype.html` từ control của dự án. Thứ được duyệt và đem so luôn là `prototype.html`.
  2. Spec tách làm hai: req.md trả lời "làm gì, dùng thế nào". Spec kỹ thuật viết sau khi duyệt, trong bước build.

## Bảng ánh xạ từng play

Mã trạng thái: **Có** = đã làm và có kiểm chứng; **Một phần** = có trong tài liệu nhưng chưa ép bằng script, hoặc thiếu một phần; **Ngoài phạm vi** = việc của platform/CI, Feature Wave không làm; **Khác có chủ đích** = lệch có lý do.

| Giai đoạn · play | Playbook yêu cầu | Solo | Doanh nghiệp | Trạng thái |
|---|---|---|---|---|
| Plan · Capture as intent.md | intent.md theo mẫu thống nhất. PO review và sửa. Duyệt ghi bằng merge. Có nơi để intent chung. | `front.md` A1–A4, `templates/intent.md`. Thang tìm hiểu trước khi hỏi. Gate 1 tự kiểm bằng `requirements-reviewer`. | Intents repo, nhánh `intent/<slug>`, PR, PO merge. GATES.md ghi SHA. Câu hỏi nghiệp vụ gửi PO. | Có |
| Plan · Intent repo riêng | Chỉ đáng làm khi intent trải trên nhiều repo. | `.wave/<slug>/` ở thư mục cha. | Intents repo riêng, hoặc thư mục `intents/` trong repo khi chỉ có một repo. | Có |
| Design · Requirements and design | spec.md theo skill tổ chức (brand, security, compliance, UX). PO duyệt. Concern chuyển cho policy owner. Ghi spec, prompt và phiên bản skill vào VCS. | req.md: breadboard, EARS, trạng thái, concern. Nạp policy skill nếu có, ghi phiên bản ở header. | Như solo. Thêm Gate 2: concern phải được owner chốt, rồi PO merge. | Có. Phiên bản prompt được ghi qua decisions.md và raw.md. |
| Design · Claude Design mock | PO mock trong Claude Design, rồi export sang Claude Code. | Vẽ trên canvas riêng tư, script nhập thành `prototype.html`; không có thì dựng từ pack/DS. | Như solo; bản sao canvas và `prototype.html` kèm vào PR. | Khớp, thêm bước nhập |
| Build · Plan mode + plan.md | Claude chưa được sửa file cho tới khi engineer chấp nhận plan. Rủi ro cao thì tech lead hoặc architect duyệt. Ghi log ai chấp nhận. | Không có gate người. `architecture-reviewer` review plan với tier M/L. | Không có gate người (chọn theo yêu cầu tự động 100% khi thi công). `architecture-reviewer` độc lập phải APPROVE plan ở mọi tier, ghi `W/GATES.md`; `wave start` chặn khi thiếu. Tech lead chỉ duyệt hành động phá dữ liệu thật. | Khác có chủ đích. Dựa vào giai đoạn 6 của playbook: cổng tin cậy độc lập giữa các bước. |
| Build · Auto mode | Chỉ khi spec chặt, blast radius nhỏ, có test phủ. | Tự chạy sau Gate 2 tự kiểm. Tier S/M/L theo rủi ro. | Tự chạy sau khi plan qua `architecture-reviewer`. | Có |
| Build · Source of truth | Một hệ thống lưu cho mỗi artifact. | `.wave/<slug>/` | Intents repo cho intent/spec/plan, repo sản phẩm cho code. | Có |
| Build · CLAUDE.md | Ngắn hơn 1 trang, sửa khi Claude sai 2 lần. | Đọc CLAUDE.md của dự án. Bài học đi vào pack hoặc dự án, không vào skill (front.md "Lessons"). | Như solo, thêm snippet cấu hình vai trò. | Một phần: Feature Wave không tự tạo CLAUDE.md. |
| Build · Skills as institutional knowledge | Tri thức cần áp nhất quán thì viết thành skill. Policy owner review skill như code. | Pack sản phẩm (tri thức, control) tách khỏi skill. Lint cấm chữ nghiệp vụ trong core. | Như solo. Bản build lọc dữ liệu riêng tư. | Có |
| Build · Hooks (build-time) | Chặn sửa đường dẫn được bảo vệ, chạy lint, không để lộ credential. | Hook có sẵn của bản 3.x (base). | Thêm `managed-settings.example.json`, ghi rõ là điểm khởi đầu. | Một phần |
| Build · Parallel sessions, subagents | `.claude/agents/*.md`, một worktree cho mỗi phiên, bắt đầu với 2–3 phiên. | `team-protocol`, các agent chuyên môn. | Như solo. | Có |
| Test · Feedback loop | Một lệnh kiểm, thoát khác 0 khi lỗi. Sửa bug thì bắt đầu bằng test fail. UI so ảnh với mock. | Xác minh từng stage, `design-compare.mjs` so với ảnh tham chiếu và prototype, `acceptance-testing`. | Như solo, bằng chứng gắn vào PR. | Có |
| Test · Continuous evals in CI | 20–50 task thật. Chạy khi CLAUDE.md, skill hoặc hook đổi. Mỗi sự cố thêm một eval. | Có `evals/` của skill. Hai lượt chạy thật trên một yêu cầu khách hàng là eval thủ công. | Bản build bỏ `evals/` riêng tư. Platform team tự dựng. | Một phần: chưa có eval CI cho chính skill. |
| Deploy · AI in the PR review loop | `REVIEW.md` với các lượt bug, security, compliance. Finding không tự duyệt hay chặn. Agent tác giả không được duyệt. | Agent `code-reviewer`, `security-engineer`. | Theo `REVIEW.md` nếu có. Agent tác giả không duyệt. Branch protection bắt code owner duyệt. | Có |
| Deploy · Hooks as approval gates | Gate viết thành hook trong managed settings. Production cần người cấp quyền release có tên. | Không commit, push hay deploy nếu không được bảo. | Agent không bao giờ merge hay deploy. Chỉ có ví dụ managed settings. | Ngoài phạm vi (platform) |
| Deploy · CI/CD integration | Agent làm tới production gate và không được qua gate đó. | Dừng ở demo và bàn giao. | Dừng ở draft PR. | Ngoài phạm vi |
| Maintain · Closing the loop | Control band 1σ/2σ/3σ. Vượt band thì viết intent.md mới. Giữa các giai đoạn có cổng tự tin độc lập. | Mô hình gate tự kiểm của solo dựa trên đoạn này. | Tín hiệu production bất thường thì tạo `I/raw.md` mới, chạy lại Phase A. | Một phần: chưa có script phát hiện bất thường. |
| Chung · Run by hand first, then codify | Chạy tay từng bước tới khi thành vòng lặp, rồi mới đóng gói. | Lượt chạy thật trên dự án mẫu nghỉ phép và một yêu cầu khách hàng thật trước khi chốt 5.0. | Như solo. | Có |
| Chung · Adoption order | Bắt đầu từ play nào cũng được. Tổ chức tự chọn ưu tiên. | Phase A chỉ chạy khi đổi hành vi, luồng hoặc quy tắc nghiệp vụ. | Có biến `Phase A scope` trong cấu hình. | Có |

## Khoảng trống còn lại (không chặn 5.0)

1. Chưa có eval CI cho chính skill (playbook Test · Continuous evals). Đề xuất: biến 2 lượt chạy thật thành `evals/` có kết quả kỳ vọng. Chạy lại khi sửa core.
2. Hook và managed settings chỉ là ví dụ. Chặn thật phải làm ở Git server (branch protection) và managed settings của tổ chức.
3. Chưa có script phát hiện bất thường cho giai đoạn Maintain. Việc này thuộc vận hành sản phẩm.

## Đối chiếu quy trình doanh nghiệp và best practice (2026-12-19)

Nguồn chi tiết (URL cho từng ý): [research-enterprise-processes.md](research-enterprise-processes.md). Nguồn chính: AWS AI-DLC, GitHub Spec Kit, Kiro, BMAD, Shape Up, Amazon PR/FAQ, GV Design Sprint, Teresa Torres (continuous discovery), Definition of Ready. Thoughtworks cảnh báo các quy trình spec-driven dễ "overkill" và "tedious to review", nên chỉ thêm mục ngắn, kiểm được bằng máy.

| Thực hành | Nguồn | Quyết định | Thay đổi trong 5.0 | Chi phí |
|---|---|---|---|---|
| Biên nhận tìm hiểu trước khi hỏi người | Spec Kit `/clarify`, `/plan` research.md; AI-DLC question files | Áp dụng | `front.md` A1 "Unknown log": mỗi U-n có 5 ô theo thang; chỉ U-n đủ 5 ô mới thành câu hỏi hoặc LEAD assumption | Gần 0 (vài dòng trong discovery.md) |
| Người thứ hai thử trả lời câu hỏi mở | Playbook Stage 2 bước 3; AI-DLC follow-up | Áp dụng, gộp vào reviewer | `requirements-reviewer` mission intent: kiểm nhật ký (mục 5), tự tra ≤5 lần mỗi câu kể cả web (mục 6). Không thêm agent | Thêm khoảng 10–20 lần gọi tool mỗi vòng review |
| Câu hỏi mở không được mất giữa intent và spec | Playbook Stage 2 bước 3 ("answered or carried forward") | Áp dụng | `templates/req.md` mục "Câu hỏi mở từ intent"; concept review mục 6 | Gần 0 |
| Truy vết luật → prototype kiểm bằng máy | AI-DLC traceability; Spec Kit `/analyze`; Kiro | Áp dụng | `proto-check.mjs --req`: mỗi R-n phải có trên một place đi tới được, hoặc ghi `no-proto: <lý do>` | 0 token (script) |
| Ví dụ cụ thể cho luật có tính toán | Example Mapping | Áp dụng một phần | Luật tính toán, ghép, ngưỡng có `e.g. đầu vào → kết quả`; prototype và test dùng lại | Thấp |
| Thử prototype với 3–5 người dùng thật | GV Sprint, NN/g | Doanh nghiệp: tuỳ chọn, PO bật khi UI rủi ro cao. Solo: không | `gates.md` (enterprise) Gate 2 bước 2 | Cao (thời gian người) |
| Chỉ số đo của playbook | Playbook Stage 1–2 "How to measure" | Doanh nghiệp: đọc từ git, không thêm tool | `gates.md` (enterprise) "Records" | 0 |
| Bảng quét 10 hạng mục rõ/thiếu | Spec Kit `/clarify` | Không áp dụng | Template intent và thang tìm hiểu đã phủ; thêm bảng là thêm giấy tờ | — |
| Kiểm mâu thuẫn luật bằng solver / nhiều cách đọc | Kiro, BMAD | Chưa áp dụng | Concept reviewer đang làm việc này; xem lại khi có số liệu lỗi | Trung bình |
| Ngân sách cố định, "circuit breaker" | Shape Up | Đã có dạng giới hạn vòng | Giới hạn vòng review, critic, sửa lỗi | — |

Bằng chứng: trên prototype lượt 1 (đã qua 2 reviewer), `proto-check --req` báo 7/33 luật không có trên place nào.

## Kiểm chứng bằng chạy thật

Hai lượt độc lập trên cùng một yêu cầu thật của khách hàng (không công bố), dừng ở Gate 2, trước và sau khi thêm nhật ký 5 bậc, reviewer tự tra và truy vết luật bằng máy:

| Chỉ số | Lượt 1 | Lượt 2 |
|---|---|---|
| Luật có trên prototype (`proto-check --req`) | 26/33, thiếu 7 | 29/29 (27 có trên màn, 2 `no-proto`) |
| Tìm hiểu bị reviewer bắt | câu hỏi repo đã trả lời; bằng chứng web chưa dùng | bỏ sót một site trợ giúp của sản phẩm (reviewer tự tìm ra) |
| Token output (ước tính) | ≈ 1,03M | ≈ 1,10M (+7%) |

Kết luận: phần thêm đáng giữ. Bước tự tra lúc đầu làm vòng review không hội tụ; đã sửa thành chỉ vòng 1 tự tra, các vòng sau chỉ xem phần thay đổi. Lượt 2 lộ một lỗi `holds()` của template; đã sửa và thêm `tools/test_prototype_shell.mjs`.
