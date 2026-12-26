# Spec: <tiêu đề>
<!-- Viết sau Cổng 2, trước plan.md (spec-phase.md "Behaviour spec"). req.md giữ nguyên như đã duyệt; file này nói cùng các quy tắc đó, đủ chi tiết để build tự động. Không thêm hành vi: quy tắc mới hoặc đổi quy tắc → sửa req.md, mở lại Cổng 2. -->
Built from: req.md <12hex> · prototype.html <12hex>   <!-- dòng `spec.md:` của `phase-a.mjs stamp I` -->
Domain: <mảng sản phẩm> · base: <12hex | new>   <!-- `living-spec.mjs show <domain>` in ra -->

## Quy tắc

### R-1 · <quy tắc EARS đúng như req.md> · nguồn: req.md:<dòng>
- Kịch bản: Cho <trạng thái, dữ liệu cụ thể>, khi <một hành động>, thì <kết quả người dùng thấy>
- Kịch bản (biên): Cho <đúng ngưỡng>, khi <…>, thì <…>
- Kịch bản (vượt ngưỡng / lỗi): Cho <…>, khi <…>, thì <…>
- Dữ liệu: <trường> · <kiểu> · <ràng buộc> · nguồn: <file:dòng>
- Thông báo: "<câu chữ đúng như hiển thị>" · nguồn: <prototype place | thuật ngữ sản phẩm>
- Quyền: <ai được làm> · nguồn: <…>
- Kiểm: AC-<n> · <loại kiểm: unit | API | e2e trên màn nào>

### R-2 · <…> · nguồn: req.md:<dòng> · delta: MODIFIED <domain>-<k>
- Kịch bản: Cho <…>, khi <…>, thì <…>
- Kiểm: AC-<n> · <…>

## Màn và trạng thái
<!-- `phase-a.mjs map <W>` in sẵn từng dòng từ prototype đã duyệt, và từ req.md cho màn dựng từ cái có sẵn. Giữ mã; câu trong ngoặc kép đúng như đã duyệt; thêm dữ liệu để bản build vào được trạng thái đó. -->
- P-<place> · <tiêu đề màn> · R-<n> · mở: <đường dẫn trong bản build>
- P-<place>/error · "<câu chữ đã duyệt>" · R-<n> · dữ liệu: <cách đưa bản build vào trạng thái này>

## Khác bản đã duyệt
<!-- Chỗ bản build được phép khác prototype (prototype-use.md). Không có thì ghi "n/a". Đổi quy tắc, bước hoặc câu chữ thì không ghi ở đây: sửa req.md, mở lại Cổng 2. -->
- P-<place> · <khác gì> · vì: <lý do> · LEAD|USER <yyyy-mm-dd>

## Giữ nguyên (K-n)
- K-1 · <hành vi đang có> · kiểm: <cách kiểm> · nguồn: <file:dòng>

## Phi chức năng
- <hiệu năng, bảo mật, truy cập: con số> · nguồn: <…>
