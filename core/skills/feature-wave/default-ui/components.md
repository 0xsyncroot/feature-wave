# Default control set

For a project with no controls of its own: storyboard `"pack": "default"`. Write the classes below, or paste one with `{{snippet:<name>}}` and change its words. proto-gen refuses a class that is not here and a button or field without one. `"theme": {"accent": "#0b6e4f", "radius": "6px"}` puts the project's own values on it (brand block of tokens.css without `--ui-`). Type, heights and spacing are fixed: [STANDARD.md](STANDARD.md) says why, and how to lay a screen out.

**Anything that opens or needs an icon is written as one line** and becomes the whole control, with its chosen item, closing by a click outside or Esc, and names for a screen reader: `{{icon:…}}`, `{{select …}}`, `{{combobox …}}`, `{{multiselect …}}`, `{{date …}}`, `{{menu …}}`, `{{split …}}`. Never `<select>` or `type="date"`: the browser draws that list its own way. Icon names: `icons/icons.json`.

| The user has to | Control |
|---|---|
| pick one of 2 to 5 | Radio; Segmented control when it changes the view at once |
| pick one of 6 to 15 | Select |
| pick one of more, or one they know by name | Combobox |
| pick several | Checkbox up to 7, Multiselect above |
| turn one thing on or off | Switch when it acts at once; Checkbox when a button sends it |
| do one of several things to an item | One or two buttons in view, the rest in a Menu |
| do the usual thing, sometimes a variant of it | Split button |
| confirm what cannot be undone | Dialog; what can be undone gets a Toast with "Hoàn tác" |
| fill 1 to 6 fields without leaving the page | Form dialog; more fields or a long record: Drawer or a place of its own; on a phone: Bottom sheet |
| compare rows by column | Table; one thing after another: List; things known by their picture: Tiles |

A chosen item (tab, chip, switch, checkbox, nav item): `data-on-if="k=v"` marks it chosen, `data-set="k=!"` flips a yes/no key.

## Frames

### Web app
```html
<div class="ui-app"><header class="ui-topbar"><span class="ui-brand">Tên sản phẩm</span><span class="ui-push ui-avatar" aria-label="Tài khoản">MA</span></header><nav class="ui-nav" aria-label="Chính"><a class="ui-nav-item" aria-current="page" data-static>{{icon:package}}Mục hiện tại</a><a class="ui-nav-item" data-static>{{icon:users}}Mục khác</a></nav><main class="ui-main"><div class="ui-stack">{{content}}</div></main></div>
```
### Phone app
```html
<div class="ui-phone">{{content}}</div>
```
### Single page
```html
<main class="ui-page"><div class="ui-stack">{{content}}</div></main>
```

## Page parts

### Page head
```html
<div class="ui-head"><div><h1 class="ui-title">Đơn hàng</h1><p class="ui-muted">24 đơn trong tuần này</p></div><button class="ui-btn ui-btn--primary" data-static>Tạo đơn</button></div>
```
### App bar
Phone only, first inside the frame; the rest goes in `<div class="ui-body ui-stack">`, main actions in `<div class="ui-actionbar">`.
```html
<header class="ui-appbar"><button class="ui-btn ui-btn--quiet ui-btn--icon" aria-label="Quay lại" data-static>{{icon:chevron-left}}</button><h1 class="ui-appbar-title">Chi tiết đơn</h1></header>
```
### Bottom nav
```html
<nav class="ui-bottomnav" aria-label="Chính"><a class="ui-nav-item" aria-current="page" data-static>{{icon:package}}Đơn</a><a class="ui-nav-item" data-static>{{icon:user}}Tài khoản</a></nav>
```
### Toolbar
```html
<div class="ui-toolbar"><button class="ui-chip" data-set="f=" data-on-if="f=">Tất cả</button><button class="ui-chip" data-set="f=late" data-on-if="f=late">Quá hạn</button></div>
```
### Breadcrumb
```html
<nav class="ui-crumbs" aria-label="Đường dẫn"><button class="ui-link" data-static>Đơn hàng</button><span aria-hidden="true">/</span><span aria-current="page">Đơn 1042</span></nav>
```
### Tabs
```html
<div class="ui-tabs" role="tablist"><button class="ui-tab" role="tab" data-set="t=" data-on-if="t=">Đang mở</button><button class="ui-tab" role="tab" data-set="t=done" data-on-if="t=done">Đã xong</button></div>
```

### Action bar
Stays in view on a phone; a line above the buttons says what they act on, or why they cannot go on yet.
```html
<div class="ui-actionbar"><div class="ui-sum"><span>Đã chọn 2 món</span><strong class="ui-num">640.000đ</strong></div><button class="ui-btn ui-btn--primary" data-static>Tiếp tục</button></div>
```

## Buttons

### Buttons
One `--primary` per screen. Variants: `--primary`, `--danger` (the button that deletes, in its dialog), `--danger-quiet` (the one that opens that dialog), `--quiet`, `--large`, `--block`; `disabled`; `is-busy` while working.
```html
<div class="ui-toolbar"><button class="ui-btn ui-btn--primary" data-static>Lưu</button><button class="ui-btn" data-static>Xem trước</button><button class="ui-btn ui-btn--quiet" data-static>Hủy</button><button class="ui-btn ui-btn--danger-quiet" data-static>Xóa đơn</button></div>
```
### Button with an icon
The icon helps to find a button again; it never replaces the word on a main action.
```html
<div class="ui-toolbar"><button class="ui-btn ui-btn--primary" data-static>{{icon:plus}}Tạo đơn</button><button class="ui-btn" data-static>{{icon:download}}Xuất tệp</button><button class="ui-btn ui-btn--primary is-busy" data-static>Đang lưu</button><button class="ui-btn" disabled>Gửi lại</button></div>
```
### Icon button
Only for a meaning everyone knows, always with `aria-label` and a tip.
```html
<div class="ui-toolbar"><button class="ui-btn ui-btn--quiet ui-btn--icon ui-tip" aria-label="Sửa" data-tip="Sửa" data-static>{{icon:pencil}}</button><button class="ui-btn ui-btn--icon ui-tip" aria-label="In" data-tip="In" data-static>{{icon:printer}}</button></div>
```
### Menu button
An item: `[icon] Words`, then `> place` or `= key=value`; `!` marks a destructive one, `--` a divider.
```html
{{menu key=m_more label="Thao tác" items="[pencil] Sửa|[copy] Nhân bản|[send] Gửi lại cho khách|--|![trash-2] Xóa đơn"}}
```
### More button
```html
{{menu key=m_dots icon=ellipsis label="Thao tác khác" items="[pencil] Sửa|[copy] Nhân bản|--|![trash-2] Xóa"}}
```
### Split button
```html
{{split key=m_save label="Lưu" items="Lưu và tạo tiếp|Lưu thành bản nháp"}}
```
### Button group
Actions of one kind that belong together.
```html
<div class="ui-group" role="group" aria-label="Trang"><button class="ui-btn ui-btn--icon" aria-label="Trang trước" data-static>{{icon:chevron-left}}</button><button class="ui-btn" data-static>Hôm nay</button><button class="ui-btn ui-btn--icon" aria-label="Trang sau" data-static>{{icon:chevron-right}}</button></div>
```
### Segmented control
```html
<div class="ui-seg" role="radiogroup" aria-label="Kiểu xem"><button role="radio" class="ui-seg-item" data-set="as=" data-on-if="as=">Bảng</button><button role="radio" class="ui-seg-item" data-set="as=tile" data-on-if="as=tile">Ô ảnh</button></div>
```
### Link
```html
<button class="ui-link" data-static>Xem lịch sử</button>
```

## Fields

### Text field
Label above, hint or error below. An optional field says so in its label: `<span class="ui-muted">(không bắt buộc)</span>`. Fields sit in `<div class="ui-stack ui-stack--form">`.
```html
<label class="ui-field"><span class="ui-label">Tên</span><input class="ui-input" data-capture="name" placeholder="Ví dụ: Lê Minh An"><span class="ui-help">Tối đa 40 ký tự</span></label>
```
### Field in error
`data-invalid-if` turns the field red under that condition; the line says how to fix it.
```html
<label class="ui-field" data-invalid-if="view=error"><span class="ui-label">Điện thoại</span><input class="ui-input" value="09123"><span class="ui-error" role="alert" data-show-if="view=error">Nhập đủ 10 số, ví dụ 0912 345 678</span></label>
```
### Field that is off
```html
<label class="ui-field"><span class="ui-label">Mã đơn</span><input class="ui-input" value="1042" disabled><span class="ui-help">Hệ thống tự đặt</span></label>
```
### Search
```html
<div class="ui-affix">{{icon:search}}<input class="ui-input" data-capture="q" aria-label="Tìm đơn" placeholder="Tìm theo mã hoặc tên khách"></div>
```
### Field with a unit
```html
<label class="ui-field"><span class="ui-label">Phí giao</span><span class="ui-affix"><input class="ui-input ui-num" value="25.000"><span>đ</span></span></label>
```
### Password
```html
<label class="ui-field"><span class="ui-label">Mật khẩu</span><span class="ui-affix"><input class="ui-input" type="password" value="matkhau12"><button class="ui-btn ui-btn--quiet ui-btn--icon" aria-label="Hiện mật khẩu" data-static>{{icon:eye}}</button></span></label>
```
### Number
```html
<div class="ui-field"><span class="ui-label">Số lượng</span><span class="ui-number"><button class="ui-btn ui-btn--icon" aria-label="Bớt một" data-static>{{icon:minus}}</button><input class="ui-input" value="2" aria-label="Số lượng"><button class="ui-btn ui-btn--icon" aria-label="Thêm một" data-static>{{icon:plus}}</button></span></div>
```
### Text area
```html
<label class="ui-field"><span class="ui-label">Ghi chú <span class="ui-muted">(không bắt buộc)</span></span><textarea class="ui-textarea" data-capture="note" placeholder="Ví dụ: gọi trước khi giao"></textarea><span class="ui-help">Tối đa 300 ký tự</span></label>
```
### Select
Options: `Words`, `id: Words`, `Words // second line`, `# Group`. State keeps the id: `reason=size`. `error="view=error: how to fix it"`, with `state=error` to name it for spec and tests (`data-state`); `optional`, or `required` for a product that marks required fields with a star; `disabled`; `help="…"`.
```html
{{select key=reason label="Lý do trả" placeholder="Chọn lý do" options="size: Sai kích cỡ|bad: Hàng lỗi|photo: Không giống ảnh|mind: Đổi ý"}}
```
### Select with groups
```html
{{select key=wh label="Kho nhận" placeholder="Chọn kho" options="# Miền Bắc|Kho Hà Nội // Còn 120 chỗ|Kho Hải Phòng // Còn 18 chỗ|# Miền Nam|Kho Thủ Đức // Còn 64 chỗ"}}
```
### Combobox
The typed words filter the list, with or without Vietnamese marks.
```html
{{combobox key=city label="Tỉnh, thành" placeholder="Chọn tỉnh, thành" options="Hà Nội|Hải Phòng|Huế|Đà Nẵng|Đà Lạt|Nha Trang|Cần Thơ|Vũng Tàu"}}
```
### Multiselect
State keeps one key per option: `tag_gap=1`.
```html
{{multiselect key=tag label="Nhãn" placeholder="Chọn nhãn" options="gap: Giao gấp|vo: Hàng dễ vỡ|qua: Gói quà|cod: Thu tiền khi giao"}}
```
### Date
`from` is the first day of `month` that can be chosen. With `to`, the last one, the arrows move between the months (at most 5); without it one month is drawn. State: `day=24`, in a later month `day=2027-01-05`.
```html
{{date key=day label="Ngày giao" month=2026-12 today=22 from=22 to=2027-01-20}}
```
### Time slots
One of a few short choices. A full one is `disabled` and says why.
```html
<div class="ui-field" role="group" aria-labelledby="slot-l"><span class="ui-label" id="slot-l">Giờ hẹn</span><div class="ui-toolbar"><button type="button" class="ui-chip" data-set="slot=0800" data-on-if="slot=0800">08:00</button><button type="button" class="ui-chip" data-set="slot=0830" data-on-if="slot=0830">08:30</button><button type="button" class="ui-chip" disabled>09:00 · Hết chỗ</button></div></div>
```
### Checkbox
```html
<button class="ui-check" role="checkbox" data-set="agree=!" data-on-if="agree=1">Gửi bản sao cho tôi</button>
```
### Checkbox group
```html
<fieldset class="ui-fieldset"><legend>Báo cho tôi khi</legend><button class="ui-check" role="checkbox" data-set="n1=!" data-on-if="n1=1">Có đơn mới</button><button class="ui-check" role="checkbox" data-set="n2=!" data-on-if="n2=1">Đơn bị hủy</button></fieldset>
```
### Radio
```html
<div class="ui-fieldset" role="radiogroup" aria-label="Cách giao"><button class="ui-radio" role="radio" data-set="ship=" data-on-if="ship=">Tiêu chuẩn, 3 ngày</button><button class="ui-radio" role="radio" data-set="ship=fast" data-on-if="ship=fast">Nhanh, trong ngày</button></div>
```
### Switch
```html
<button class="ui-switch" role="switch" data-set="on=!" data-on-if="on=1">Nhận thông báo</button>
```
### Slider
```html
<label class="ui-field"><span class="ui-label">Mức giảm: 20%</span><input class="ui-range" type="range" min="0" max="50" value="20"></label>
```
### File chosen
```html
<div class="ui-list"><div class="ui-row">{{icon:file-text}}<span class="ui-row-main"><strong>don-thang-12.csv</strong><span class="ui-muted ui-small">1,2 MB</span></span><button class="ui-btn ui-btn--quiet ui-btn--icon" aria-label="Bỏ tệp" data-static>{{icon:x}}</button></div></div>
```
### File drop
```html
<div class="ui-file"><strong>Kéo tệp vào đây</strong><span class="ui-muted ui-small">CSV, tối đa 5 MB</span><button class="ui-btn" data-static>{{icon:upload}}Chọn tệp</button></div>
```

## Tables

Words left, numbers right with `ui-num`, dates in one form. The first column names the row and opens it. A table scrolls inside its own box, never the page. On a phone, up to 3 columns; more becomes a List.

### Table
```html
<div class="ui-table-box" tabindex="0"><table class="ui-table"><thead><tr><th>Mã</th><th>Khách</th><th>Trạng thái</th><th class="ui-num">Tiền</th></tr></thead><tbody><tr><td><button class="ui-link" data-static>1042</button></td><td>Lê Minh An</td><td><span class="ui-badge ui-badge--ok">Đã giao</span></td><td class="ui-num">390.000</td></tr><tr><td><button class="ui-link" data-static>1041</button></td><td>Phạm Thu Hà</td><td><span class="ui-badge ui-badge--warn">Chờ duyệt</span></td><td class="ui-num">1.250.000</td></tr></tbody></table></div>
```
### Table with row actions
One or two actions in view, the rest in the menu at the end of the row.
```html
<div class="ui-table-box" tabindex="0"><table class="ui-table"><thead><tr><th>Mã</th><th>Khách</th><th class="ui-num">Tiền</th><th><span class="ui-sr">Thao tác</span></th></tr></thead><tbody><tr><td>1042</td><td>Lê Minh An</td><td class="ui-num">390.000</td><td class="ui-cell-actions"><button class="ui-btn" data-static>Duyệt</button> {{menu key=r1 icon=ellipsis label="Thao tác khác với đơn 1042" items="[pencil] Sửa|[printer] In|--|![trash-2] Xóa"}}</td></tr><tr><td>1041</td><td>Phạm Thu Hà</td><td class="ui-num">1.250.000</td><td class="ui-cell-actions"><button class="ui-btn" data-static>Duyệt</button> {{menu key=r2 icon=ellipsis label="Thao tác khác với đơn 1041" items="[pencil] Sửa|[printer] In|--|![trash-2] Xóa"}}</td></tr></tbody></table></div>
```
### Table to choose from
The bar replaces the toolbar while something is chosen.
```html
<div class="ui-stack ui-stack--tight"><div class="ui-bulk" data-show-if="p1=1,p2="><span>Đã chọn 1 đơn</span><button class="ui-btn" data-static>In phiếu</button><button class="ui-btn ui-btn--danger-quiet" data-static>Hủy đơn</button></div><div class="ui-table-box" tabindex="0"><table class="ui-table"><thead><tr><th class="ui-cell-check"><button class="ui-check" role="checkbox" aria-label="Chọn tất cả" data-static></button></th><th>Mã</th><th>Khách</th><th class="ui-num">Tiền</th></tr></thead><tbody><tr data-on-if="p1=1"><td class="ui-cell-check"><button class="ui-check" role="checkbox" aria-label="Chọn đơn 1042" data-set="p1=!" data-on-if="p1=1"></button></td><td>1042</td><td>Lê Minh An</td><td class="ui-num">390.000</td></tr><tr data-on-if="p2=1"><td class="ui-cell-check"><button class="ui-check" role="checkbox" aria-label="Chọn đơn 1041" data-set="p2=!" data-on-if="p2=1"></button></td><td>1041</td><td>Phạm Thu Hà</td><td class="ui-num">1.250.000</td></tr></tbody></table></div></div>
```
### Table that sorts, with a total
```html
<div class="ui-table-box" tabindex="0"><table class="ui-table"><thead><tr><th aria-sort="descending"><button class="ui-sort" data-static>Ngày{{icon:arrow-down}}</button></th><th><button class="ui-sort" data-static>Khách</button></th><th class="ui-num"><button class="ui-sort" data-static>Tiền</button></th></tr></thead><tbody><tr><td>14/12/2026</td><td>Lê Minh An</td><td class="ui-num">390.000</td></tr><tr><td>13/12/2026</td><td>Phạm Thu Hà</td><td class="ui-num">1.250.000</td></tr></tbody><tfoot><tr><td colspan="2">Tổng 2 đơn</td><td class="ui-num">1.640.000</td></tr></tfoot></table></div>
```
### Table with groups
`ui-table--dense` for long reference lists read with a pointer.
```html
<div class="ui-table-box" tabindex="0"><table class="ui-table ui-table--dense"><thead><tr><th>Mặt hàng</th><th class="ui-num">Tồn</th><th class="ui-num">Đã đặt</th></tr></thead><tbody><tr class="ui-table-group"><td colspan="3">Áo</td></tr><tr><td>Áo linen cổ tròn</td><td class="ui-num">42</td><td class="ui-num">6</td></tr><tr><td>Áo khoác gió</td><td class="ui-num">8</td><td class="ui-num">0</td></tr><tr class="ui-table-group"><td colspan="3">Quần</td></tr><tr><td>Quần ống suông</td><td class="ui-num">17</td><td class="ui-num">3</td></tr></tbody></table></div>
```
### Table to type in
Lines all round, because every cell is a field. A wrong cell gets `data-invalid-if` on its input, and the line under the table says how to fix it.
```html
<div class="ui-field"><div class="ui-table-box" tabindex="0"><table class="ui-table ui-table--lined"><thead><tr><th>Mặt hàng</th><th class="ui-num">Số lượng</th><th class="ui-num">Đơn giá</th><th><span class="ui-sr">Xóa dòng</span></th></tr></thead><tbody><tr><td><input class="ui-cell-input" aria-label="Mặt hàng, dòng 1" value="Áo linen cổ tròn"></td><td><input class="ui-cell-input ui-num" aria-label="Số lượng, dòng 1" value="2"></td><td><input class="ui-cell-input ui-num" aria-label="Đơn giá, dòng 1" value="390.000"></td><td class="ui-cell-actions"><button class="ui-btn ui-btn--quiet ui-btn--icon" aria-label="Xóa dòng 1" data-static>{{icon:trash-2}}</button></td></tr><tr><td><input class="ui-cell-input" aria-label="Mặt hàng, dòng 2" value="Quần ống suông"></td><td><input class="ui-cell-input ui-num is-invalid" aria-label="Số lượng, dòng 2" aria-invalid="true" value="0"></td><td><input class="ui-cell-input ui-num" aria-label="Đơn giá, dòng 2" value="250.000"></td><td class="ui-cell-actions"><button class="ui-btn ui-btn--quiet ui-btn--icon" aria-label="Xóa dòng 2" data-static>{{icon:trash-2}}</button></td></tr></tbody></table></div><span class="ui-error" role="alert">Dòng 2: số lượng phải từ 1 trở lên</span><button class="ui-btn ui-btn--quiet" style="align-self:flex-start" data-static>{{icon:plus}}Thêm dòng</button></div>
```
### Wide table
The head and the first column stay while the rest scrolls.
```html
<div class="ui-table-box ui-table-box--fixed" tabindex="0"><table class="ui-table" style="min-width:760px"><thead><tr><th>Cửa hàng</th><th class="ui-num">Tháng 8</th><th class="ui-num">Tháng 9</th><th class="ui-num">Tháng 10</th><th class="ui-num">Tháng 11</th><th class="ui-num">Tháng 12</th></tr></thead><tbody><tr><td>Hà Nội</td><td class="ui-num">120</td><td class="ui-num">134</td><td class="ui-num">128</td><td class="ui-num">151</td><td class="ui-num">97</td></tr><tr><td>Đà Nẵng</td><td class="ui-num">64</td><td class="ui-num">70</td><td class="ui-num">58</td><td class="ui-num">73</td><td class="ui-num">41</td></tr></tbody></table></div>
```
### Filter bar
Above a table: search, one or two filters, then the main action at the far end.
```html
<div class="ui-toolbar"><div class="ui-affix">{{icon:search}}<input class="ui-input" data-capture="fq" aria-label="Tìm đơn" placeholder="Tìm đơn"></div>{{menu key=f_state label="Trạng thái: Tất cả" items="Tất cả|Chờ duyệt|Đã giao|Đã hủy"}}<button class="ui-btn ui-btn--quiet" data-static>Xóa lọc</button><button class="ui-btn ui-push" data-static>{{icon:download}}Xuất tệp</button></div>
```
### Pager
```html
<div class="ui-pager"><span>1–20 trong 134</span><span class="ui-toolbar"><button class="ui-btn" disabled>Trước</button><button class="ui-btn" data-static>Sau</button></span></div>
```

## Lists and cards

### List
```html
<div class="ui-list"><button class="ui-row" data-static><span class="ui-row-main"><strong>Đơn 1042</strong><span class="ui-muted ui-small">Giao 14/12, 3 món</span></span><span class="ui-badge ui-badge--ok">Đã giao</span></button></div>
```
### Row with a picture
A real picture as `<img class="ui-thumb" alt="">`; without one, leave the picture out.
```html
<div class="ui-list"><div class="ui-row"><span class="ui-thumb" aria-hidden="true"></span><span class="ui-row-main"><strong>Áo linen cổ tròn</strong><span class="ui-muted ui-small">Cỡ M</span></span><span class="ui-num">390.000đ</span></div></div>
```
### Row to choose
The whole row is the control. A row that cannot be chosen says why: `is-off`, `disabled`, the reason as its last line.
```html
<div class="ui-list"><button class="ui-row ui-check" role="checkbox" data-set="i1=!" data-on-if="i1=1"><span class="ui-row-main"><strong>Áo linen cổ tròn</strong><span class="ui-muted ui-small">Cỡ M</span></span><span class="ui-num">390.000đ</span></button><button class="ui-row ui-check is-off" role="checkbox" aria-checked="false" disabled><span class="ui-row-main"><strong>Váy hai dây</strong><span class="ui-small">Hàng giảm giá cuối mùa không đổi trả</span></span><span class="ui-num">120.000đ</span></button></div>
```
### Sum lines
```html
<div class="ui-stack ui-stack--tight"><div class="ui-sum"><span>Tạm tính</span><span class="ui-num">640.000đ</span></div><div class="ui-sum ui-sum--total"><span>Tổng hoàn</span><span class="ui-num">640.000đ</span></div></div>
```
### Details
```html
<dl class="ui-card ui-details"><dt>Khách</dt><dd>Lê Minh An</dd><dt>Ngày giao</dt><dd>14/12/2026</dd></dl>
```
### Card
```html
<section class="ui-card ui-stack ui-stack--tight"><h2 class="ui-subtitle">Tiêu đề</h2><p>Nội dung</p></section>
```
### Badge
Variants: `--ok`, `--warn`, `--danger`. The word says the state; color only helps.
```html
<span class="ui-badge ui-badge--warn">Chờ duyệt</span>
```
### Steps
```html
<ol class="ui-steps"><li>1. Chọn món</li><li class="is-on" aria-current="step">2. Lý do</li><li>3. Gửi</li></ol>
```
### Tiles
```html
<div class="ui-tiles"><button class="ui-tile" data-static><span class="ui-thumb" aria-hidden="true"></span><strong>Áo linen cổ tròn</strong><span class="ui-num">390.000đ</span></button><button class="ui-tile" data-static><span class="ui-thumb" aria-hidden="true"></span><strong>Quần ống suông</strong><span class="ui-num">250.000đ</span></button></div>
```
### Figures
```html
<div class="ui-stats"><div class="ui-stat"><span class="ui-muted">Đơn hôm nay</span><strong>24</strong><span class="ui-small">Hôm qua 19</span></div><div class="ui-stat"><span class="ui-muted">Tiền thu</span><strong>8.420.000đ</strong><span class="ui-small">Hôm qua 7.100.000đ</span></div></div>
```
### Fold
```html
<div><details class="ui-fold" open><summary>Giao hàng{{icon:chevron-down}}</summary><p>Giao trong 3 ngày làm việc.</p></details><details class="ui-fold"><summary>Đổi trả{{icon:chevron-down}}</summary><p>Đổi trong 7 ngày.</p></details></div>
```
### Tree
```html
<ul class="ui-tree"><li><details open><summary class="ui-tree-item">{{icon:chevron-right}}{{icon:folder}}Hợp đồng</summary><ul><li><button class="ui-tree-item is-on" data-static>{{icon:file-text}}Hợp đồng 2026</button></li><li><button class="ui-tree-item" data-static>{{icon:file-text}}Phụ lục 1</button></li></ul></details></li></ul>
```
### History
```html
<ol class="ui-events"><li class="is-on"><strong>Đã giao</strong><p class="ui-muted ui-small">14/12/2026 09:40, Trần Bảo</p></li><li><strong>Đang giao</strong><p class="ui-muted ui-small">14/12/2026 07:15</p></li><li><strong>Đã nhận đơn</strong><p class="ui-muted ui-small">13/12/2026 16:02</p></li></ol>
```

## States and feedback

### Empty
```html
<div class="ui-empty" data-state="empty"><h2 class="ui-subtitle">Chưa có đơn nào</h2><p>Đơn mới sẽ hiện ở đây.</p><button class="ui-btn ui-btn--primary" data-static>Tạo đơn đầu tiên</button></div>
```
### Loading
```html
<div class="ui-skeleton" data-state="loading" role="status" aria-label="Đang tải"><i></i><i></i><i></i><i></i><i></i></div>
```
### Error
```html
<div class="ui-alert ui-alert--danger" data-state="error" role="alert"><span>Chưa tải được đơn. Kiểm tra mạng rồi thử lại.</span><button class="ui-btn" data-set="view=">Thử lại</button></div>
```
### No permission
```html
<div class="ui-empty" data-state="denied"><h2 class="ui-subtitle">Bạn không xem được mục này</h2><p>Hỏi quản trị viên để được cấp quyền.</p></div>
```
### Message
Variants: `--ok`, `--warn`, `--danger`.
```html
<div class="ui-alert ui-alert--ok" role="status"><span>Đã lưu thay đổi.</span></div>
```
### Toast
```html
<div class="ui-toast" role="status"><span>Đã xóa đơn 1042</span><button class="ui-link" data-static>Hoàn tác</button></div>
```
### Spinner
For a wait inside a small area; a page that loads shows Loading.
```html
<div class="ui-toolbar" role="status"><span class="ui-spinner" aria-hidden="true"></span><span>Đang kiểm tra mã</span></div>
```
### Progress
```html
<div class="ui-progress" role="progressbar" aria-valuenow="60" aria-valuemin="0" aria-valuemax="100" aria-label="Tiến độ"><i style="width:60%"></i></div>
```

## What opens over the page

`data-pop="k"` opens it while `k` is 1 (`data-pop="dlg=del"`: while `dlg` is `del`). A button opens it with `data-set="dlg=del"`; a click outside, Esc or `data-set="dlg="` closes it. A dialog has a title, its main action at the bottom right, and one way back.

### Dialog
```html
<div class="ui-scrim" data-pop="dlg=del"><div class="ui-dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-del"><h2 class="ui-subtitle" id="dlg-del">Xóa đơn 1042?</h2><p>Không khôi phục được sau khi xóa.</p><div class="ui-dialog-actions"><button class="ui-btn" data-set="dlg=">Giữ lại</button><button class="ui-btn ui-btn--danger" data-set="dlg=">Xóa đơn</button></div></div></div>
```
### Form dialog
`ui-dialog--large` for a table inside. The middle scrolls; the title and the buttons stay.
```html
<div class="ui-scrim" data-pop="dlg=new"><div class="ui-dialog ui-dialog--form" role="dialog" aria-modal="true" aria-labelledby="dlg-new"><div class="ui-dialog-head"><h2 class="ui-subtitle" id="dlg-new">Thêm khách</h2><button class="ui-btn ui-btn--quiet ui-btn--icon" aria-label="Đóng" data-set="dlg=">{{icon:x}}</button></div><div class="ui-dialog-body ui-stack ui-stack--form"><label class="ui-field"><span class="ui-label">Tên</span><input class="ui-input" data-capture="cname"></label>{{select key=ctype label="Loại khách" placeholder="Chọn loại" options="Khách lẻ|Đại lý|Công ty"}}</div><div class="ui-dialog-actions"><button class="ui-btn" data-set="dlg=">Hủy</button><button class="ui-btn ui-btn--primary" data-set="dlg=">Thêm khách</button></div></div></div>
```
### Drawer
A record beside its list, on a wide screen.
```html
<div class="ui-scrim ui-scrim--side" data-pop="dlg=side"><div class="ui-dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-side"><div class="ui-dialog-head"><h2 class="ui-subtitle" id="dlg-side">Đơn 1042</h2><button class="ui-btn ui-btn--quiet ui-btn--icon" aria-label="Đóng" data-set="dlg=">{{icon:x}}</button></div><div class="ui-dialog-body"><dl class="ui-details"><dt>Khách</dt><dd>Lê Minh An</dd><dt>Ngày giao</dt><dd>14/12/2026</dd></dl></div><div class="ui-dialog-actions"><button class="ui-btn ui-btn--primary" data-set="dlg=">Duyệt đơn</button></div></div></div>
```
### Bottom sheet
```html
<div class="ui-scrim ui-scrim--sheet" data-pop="dlg=sheet"><div class="ui-sheet" role="dialog" aria-modal="true" aria-label="Lọc đơn"><h2 class="ui-subtitle">Lọc đơn</h2><fieldset class="ui-fieldset"><legend>Trạng thái</legend><button class="ui-check" role="checkbox" data-set="f1=!" data-on-if="f1=1">Chờ duyệt</button><button class="ui-check" role="checkbox" data-set="f2=!" data-on-if="f2=1">Đã giao</button></fieldset><button class="ui-btn ui-btn--primary ui-btn--block" data-set="dlg=">Xem 12 đơn</button></div></div>
```
### Popover
A short explanation or two or three controls next to what opened them.
```html
<div class="ui-anchor ui-anchor--fit"><button class="ui-btn ui-btn--quiet" aria-haspopup="dialog" data-set="why=!" data-on-if="why=1">{{icon:info}}Cách tính phí</button><div class="ui-pop ui-pop--text" role="dialog" aria-label="Cách tính phí" data-pop="why"><p>25.000đ cho 3 km đầu, sau đó 5.000đ mỗi km.</p></div></div>
```
