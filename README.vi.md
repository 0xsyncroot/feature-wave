# sdlc-native-wave

[English](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/README.md) · **Tiếng Việt** (trang này) · [Bản solo, tiếng Anh](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/SOLO.md)

**Bộ skill cho Claude Code, dành cho đội muốn thống nhất về một thay đổi trước khi có người bắt tay làm.** Product owner (PO, người quyết định về sản phẩm) duyệt mục tiêu và một prototype bấm được. Sau đó đội agent lập plan, build, kiểm tra rồi giao pull request ở dạng nháp.

[![npm](https://img.shields.io/npm/v/feature-wave)](https://www.npmjs.com/package/feature-wave) [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/LICENSE) ![Claude Code](https://img.shields.io/badge/Claude%20Code-skills-d97706)

> Dự án cộng đồng, không chính thức, không thuộc Anthropic và không được Anthropic bảo trợ. Các giai đoạn đi theo [AI-native SDLC playbook](https://claude.com/resources/articles/the-ai-native-sdlc-playbook) của Anthropic.

## Bắt đầu

Bạn cần [Claude Code](https://claude.com/claude-code) và Node.js 20 trở lên. Gói npm và skill có tên là `feature-wave`.

**1. Cài đặt.** Dòng đầu chỉ cho xem sẽ thay đổi những gì.

```bash
npx feature-wave --edition enterprise --dry-run
npx feature-wave --edition enterprise
```

**2. Khai báo ai quyết định.** Bộ cài in ra một khối cấu hình ([xem trước](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/editions/enterprise/CLAUDE-snippet.md)). Dán khối đó vào `CLAUDE.md` của sản phẩm. Điền product owner, người giữ chính sách, repo chứa intent và những gì agent được tự làm. Thiếu một dòng cũng không làm wave dừng: agent sẽ hỏi ai là người duyệt.

**3. Mở lại Claude Code và mô tả một thay đổi.**

```text
/task-brief Miễn phí ship cho đơn mới từ 500.000đ tiền hàng.
Hóa đơn đã chốt thì giữ nguyên phí ship cũ.
```

`task-brief` chọn cách làm. Lỗi nhỏ đã rõ nguyên nhân thì sửa luôn, viết test fail trước rồi mới sửa. Những việc còn lại thành một **wave**: một thay đổi có phạm vi rõ, có bản mô tả, plan, kiểm tra trên bản chạy thật và hồ sơ kết quả.

## Một wave chạy thế nào

![Trước khi code: yêu cầu, intent, Gate 1, requirement và prototype, Gate 2. Sau Gate 2: spec, plan, build, verify và close chạy tự động. Cuối cùng một người dùng thử.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/files-0-overview-enterprise.svg)

| Phần | Việc diễn ra | Bạn mở xem được | Ai cho qua |
|---|---|---|---|
| **1. Intent** | Agent tìm hiểu sản phẩm hôm nay chạy thế nào và vấn đề thật là gì | `intent.md` | Product owner, Gate 1 |
| **2. Requirement và prototype** | Viết các quy tắc, dựng prototype bấm được từ control của chính sản phẩm | `req.md`, `prototype.html` | Product owner, Gate 2 |
| **3. Build** | Lập plan, làm theo từng stage, kiểm mỗi stage trên bản đang chạy | bản build chạy được | Script và các checker |
| **4. Test** | Thiết kế test case trong lúc build, chạy, rồi sửa chỗ hỏng | `testcases.md`, `report.html` | Script, dựa trên kết quả |
| **5. Bài học** | Ghi điều học được vào sổ của sản phẩm cho wave sau | `lessons.md` | Script |

**Đi tới từng luồng:** [1 Intent](#luồng-1--chốt-intent) · [2 Requirement và prototype](#luồng-2--chốt-requirement-và-prototype) · [3 Build](#luồng-3--build-và-kiểm-tra) · [4 Test](#luồng-4--test-kết-quả) · [5 Bài học](#luồng-5--giữ-lại-bài-học)

Với ví dụ miễn phí ship, wave kết thúc bằng hai điều đã kiểm chứng: giỏ mới đạt ngưỡng thì được miễn phí ship, và hóa đơn xuất hôm qua vẫn hiện đúng phí khách đã trả.

## Con người quyết định gì

| Lúc nào | Ai | Làm gì |
|---|---|---|
| Gate 1 | Product owner | Đọc intent dài một trang và merge pull request |
| Gate 2 | Product owner, và người giữ chính sách cho phần của họ | Bấm thử prototype, đọc các quy tắc và merge pull request |
| Sau khi build | Người dùng thử | Nhận hoặc trả lại, bằng lời của chính họ |

Mọi việc từ Gate 2 tới bản build hoàn chỉnh đều tự động. Nếu không có repo chứa intent, product owner duyệt bằng cách trả lời ngay trong phiên, và câu trả lời được ghi nguyên văn.

Agent giao pull request ở dạng nháp. Nó không bao giờ merge, duyệt, triển khai, hay sửa CI/CD và thông tin bí mật.

## Các file khóa vào nhau thế nào

![raw.md, discovery.md và decisions.md là đầu vào của intent.md. Gate 1 đóng băng intent.md. Từ đó sinh ra req.md, storyboard.json rồi prototype.html. Gate 2 duyệt req.md và prototype.html cùng lúc. task.md và spec.md dựng từ hai file đó.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/chain.svg)

Agent không được làm việc theo trí nhớ. Mọi điều nó khẳng định đều nằm trong file, và mỗi file dựa vào file ở trên.

**Fingerprint** là một mã ngắn tính từ nội dung file. `req.md` mang fingerprint của `intent.md` đã duyệt. Nếu sau đó ai sửa intent, hai mã lệch nhau và script dừng công việc.

## Phản biện diễn ra thế nào

Mọi luồng bên dưới dùng chung một cơ chế:

1. **Script chặn trước.** Nó kiểm hình thức, nguồn và sự liên kết giữa các file. Cùng đầu vào thì luôn ra cùng kết quả.
2. **Một agent không viết ra phần đó tìm cách chứng minh nó sai.** Agent này nhận file, không nhận cuộc trò chuyện. Mỗi finding phải có bằng chứng và cách sửa nhỏ nhất.
3. **Người viết sửa, reviewer kiểm lại phần đã sửa.** Số vòng có giới hạn, nên không lặp mãi.
4. **Kết quả đạt chỉ tính cho đúng một phiên bản.** File đổi thì review cũ hết giá trị.

Đây là review độc lập, không phải tranh luận: các reviewer báo cáo riêng, không nói chuyện với nhau. Chỉ trong phần build, chính các finding mới bị thêm một agent nữa phản biện.

Vì sao cần agent riêng: [Anthropic nhận thấy](https://www.anthropic.com/engineering/harness-design-long-running-apps) rằng tạo một người chấm độc lập, đa nghi thì dễ hơn là bắt người viết tự khắt khe với bài của mình. Trong các wave trước đây của chúng tôi, auditor độc lập tìm ra lỗi nghiêm trọng ở khoảng 50 trên 60 wave mà người làm đã tự đánh dấu là đạt.

## Luồng 1 · Chốt intent

**Câu hỏi ở Gate 1: đã hiểu đúng vấn đề và mục tiêu chưa?** Lúc này chưa bàn giải pháp.

![Ghi yêu cầu vào raw.md, tìm hiểu vào discovery.md, chỉ hỏi điều tìm hiểu không trả lời được vào decisions.md, viết intent.md, rồi tới Gate 1.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/files-1-intent-enterprise.svg)

### Các file

| File | Chứa gì | Luật |
|---|---|---|
| `raw.md` | Yêu cầu đúng như bạn đưa, dành cho ai và vào lúc nào | Không bao giờ viết lại lời |
| `answers/` | Hôm nay việc này được làm thế nào, theo wiki của đội, trang trợ giúp và các yêu cầu cũ | Mỗi agent một câu hỏi trọn vẹn, câu trả lời có nguồn |
| `discovery.md` | Sự thật về sản phẩm hôm nay, mười mảng được chấm rõ, một phần hoặc thiếu, và điều còn chưa biết | Mỗi sự thật ghi nguồn, ví dụ `checkout/fees.ts:22` |
| `decisions.md` | Mọi câu trả lời và lựa chọn, kèm ai quyết | Chỉ thêm dòng, không sửa dòng cũ |
| `intent.md` | Kết luận, tối đa 60 dòng | Chỉ dẫn từ các file ở trên |

### Agent làm thế nào

1. **Tìm hiểu trước.** Nó đọc wiki, code, trang trợ giúp và màn đang chạy trước khi hỏi bất cứ điều gì.
2. **Tách vấn đề khỏi cách làm.** "Miễn phí ship từ 500.000đ" là cách làm. Vấn đề phía sau có thể là khách bỏ đi khi thấy phí ship.
3. **Đưa mỗi điều chưa biết về đúng chỗ.** Sự thật thì đi tìm tiếp. Lựa chọn dễ đảo ngược thì agent tự quyết và ghi lý do. Quyết định nghiệp vụ thì thành câu hỏi.
4. **Chỉ hỏi phần còn lại.** Câu hỏi nghiệp vụ thành câu hỏi mở có người trả lời, thường là product owner. Câu hỏi ghi đã tìm ở đâu và nêu các phương án kèm hệ quả, phương án đề xuất đứng đầu. Câu trả lời trong phiên chỉ là đề xuất cho tới khi product owner xác nhận.
5. **Viết `intent.md`.** Ví dụ rút gọn, do chúng tôi tự đặt:

```text
Vấn đề (X)        Khách có giỏ lớn bỏ đi khi thấy phí ship.               raw.md:3
Cách làm nêu (Y)  Miễn phí ship từ 500.000đ · người yêu cầu đã chốt       raw.md:5
Vẫn có thể hỏng   Hóa đơn cũ bị tính lại theo phí mới                     discovery.md:9
Điểm vào          Giỏ hàng, trước khi thanh toán                          discovery.md:14
Kết quả           Khách thấy phí ship 0đ                                  D-1
Câu hỏi mở        Ngưỡng tính trước hay sau khi giảm giá?                 U-1 · product owner trả lời
                  (đề xuất) trước → dễ giải thích · tốn hơn
                  sau → giữ lợi nhuận · khó giải thích hơn
```

### Phương pháp phía sau

Thứ tự suy nghĩ: **ai, lúc nào → vấn đề → hôm nay có gì → còn chưa biết gì → mục tiêu.**

| Phương pháp | Dùng để làm gì ở đây | Từ đâu |
|---|---|---|
| Intent trước spec | Thống nhất riêng mục tiêu, trước mọi giải pháp | [AI-native SDLC playbook](https://claude.com/resources/articles/the-ai-native-sdlc-playbook) |
| Tách vấn đề và cách làm | Yêu cầu thường nêu sẵn giải pháp. Agent đi tìm vấn đề phía sau, và nêu một tình huống mà làm đúng giải pháp rồi vấn đề vẫn còn. Requirement phải trả lời tình huống đó | [XY problem](https://xyproblem.info/) |
| Quét độ phủ | Chấm mười mảng, để chỗ hổng lộ ra trước khi build chứ không phải sau đó | [Spec Kit](https://github.com/github/spec-kit), `clarify` |
| Thử bác bỏ | Reviewer tự đi tìm câu trả lời cho từng câu hỏi mở | Quy tắc của chúng tôi |

### Bị phản biện thế nào

![Lead viết intent.md, script kiểm việc tìm hiểu và hình thức, reviewer độc lập tìm cách chứng minh sai, blocker được trả về, rồi tới Gate 1.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/challenge-1-intent-enterprise.svg)

**Gate 1.** Agent mở pull request gồm tóm tắt năm dòng, review và mỗi câu hỏi mở dưới dạng ô chọn. Sau đó nó dừng và chờ. Product owner chọn câu trả lời, yêu cầu sửa, hoặc merge. **Chỉ merge mới là duyệt.** `GATES.md` ghi ai duyệt, lúc nào và commit nào.

Nếu không có repo chứa intent, product owner duyệt bằng một câu trả lời trong phiên, được ghi nguyên văn. Im lặng không bao giờ là đồng ý.

**Sau Gate 1, intent đóng băng.** Câu trả lời hay chỉnh sửa trước gate thì cập nhật mọi file liên quan. Mục tiêu mới sau gate thành một yêu cầu mới, để wave này còn kết thúc được.

## Luồng 2 · Chốt requirement và prototype

**Câu hỏi ở Gate 2: sản phẩm có nên làm thế này không, và người dùng có thật sự dùng như vậy không?** `req.md` trả lời bằng quy tắc, `prototype.html` cho bạn bấm thử. Hai file được duyệt cùng lúc.

`req.md` là requirement nghiệp vụ, không phải tài liệu thiết kế:

| File | Trả lời câu hỏi | Khi nào |
|---|---|---|
| `req.md` | Sản phẩm phải làm gì? Quy tắc, giới hạn, quyền, lỗi, ai bị ảnh hưởng, phần không làm | Trước Gate 2 |
| `prototype.html` | Trông thế nào và dùng ra sao? | Trước Gate 2 |
| `spec/spec.md` | Builder phải xây chính xác cái gì? Dữ liệu, câu thông báo, từng tình huống | Sau Gate 2 |

![req.md, rồi storyboard.json, rồi prototype.html do script sinh ra, hai review độc lập, rồi tới Gate 2.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/files-2-concept-enterprise.svg)

### Các file

| File | Chứa gì | Luật |
|---|---|---|
| `req.md` | Phương án đã chọn, các màn và mỗi nút dẫn tới đâu, quy tắc, trạng thái rỗng và lỗi, phần không làm | Nói sản phẩm làm gì, không nói xây thế nào |
| `canvas/`, `places/` | Bản vẽ từng màn | Từ control và kiểu dáng của chính sản phẩm |
| `storyboard.json` | Các màn theo thứ tự, kèm link, quy tắc và dữ liệu giả | Phải khớp `req.md` từng màn |
| `prototype.html` | Trang bấm được để product owner thử | Do script sinh ra, không sửa tay |
| `evidence/review/` | Hai review | Chỉ tính cho đúng các file đã đọc |

### `req.md` được viết thế nào

1. **Bắt đầu từ intent đã đóng băng** và so hai hoặc ba cách đạt mục tiêu. Chọn một, kèm lý do.
2. **Liệt kê các màn bằng chữ:** mỗi màn có gì và mỗi nút dẫn tới đâu. Chưa bàn bố cục.
3. **Viết mỗi quy tắc thành một câu kiểm thử được,** kèm nguồn và ví dụ:

```text
R-2 · Khi tiền hàng đạt 500.000đ, hệ thống phải hiện phí ship 0đ.
      vd: 499.999đ → 15.000đ · 500.000đ → 0đ                          nguồn: intent.md:14
R-4 · Nếu hóa đơn đã xuất trước thay đổi, thì hệ thống phải
      hiện đúng phí ship đã lưu.                                      nguồn: discovery.md:9
```

4. **Không bịa con số, giới hạn, quyền hay câu chữ của sản phẩm.** Agent phải tra hoặc hỏi. Script từ chối quy tắc do agent tự quyết mà lại đặt ra con số.

### Phương pháp phía sau `req.md`

Thứ tự suy nghĩ: **phương án → màn → quy tắc → trạng thái → phần không làm.** Bước trước thu hẹp bước sau, và không bước nào nói phải xây thế nào.

| Phương pháp | Dùng để làm gì ở đây | Từ đâu |
|---|---|---|
| So nhiều phương án | Có hai hoặc ba lựa chọn thật, để ý tưởng đầu tiên không phải là ý tưởng duy nhất | [Opportunity solution tree](https://www.producttalk.org/opportunity-solution-trees/) |
| Breadboard | Ghi màn, nút và nơi dẫn tới bằng chữ. Chốt luồng trước, hình thức sau | [Shape Up](https://basecamp.com/shapeup/1.3-chapter-04) |
| Câu theo mẫu EARS | "Khi…", "Nếu…", "Trong khi…, hệ thống phải…". Một cách hiểu, một cách kiểm | [Alistair Mavin](https://alistairmavin.com/ears/) |
| Ví dụ cho mỗi quy tắc có tính toán | 499.999đ và 500.000đ cho thấy ngưỡng nằm ở đâu. Test dùng lại đúng các số này | [Example Mapping](https://cucumber.io/blog/bdd/example-mapping-introduction/) |
| Quy tắc nào cũng có nguồn | Không ai thêm được quy tắc mà không nói nó từ đâu ra | Quy tắc của chúng tôi |

### `req.md` bị phản biện thế nào

![Lead viết req.md, script kiểm nguồn, reviewer độc lập tìm cách chứng minh từng quy tắc sai, blocker quay về req.md.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/challenge-2-req-enterprise.svg)

### `prototype.html` được làm thế nào

1. **Vẽ các màn.** Dùng Claude Design nếu tài khoản của bạn có: một canvas chứa mọi màn và trạng thái, bạn sửa tay được. Nếu không, script dựng bản nháp từ `req.md` rồi agent sắp bố cục.
2. **Dùng control thật.** Lấy từ code hoặc design system của sản phẩm. Sản phẩm chưa có gì thì dùng bộ có sẵn.
3. **Sinh trang.** Script biến storyboard thành `prototype.html`. Quy tắc có công thức thì tính thật: ba món giá 150.000đ hiện 450.000đ.
4. **Bấm qua tất cả.** Script đi qua mọi trạng thái ở cỡ máy tính và điện thoại, và báo hỏng khi thiếu màn, link, quy tắc hay trạng thái của `req.md`.

### Phương pháp phía sau `prototype.html`

Thứ tự suy nghĩ: **cùng quy tắc → control thật → đủ trạng thái → bấm thử trước khi xây.** Người ta đánh giá một màn hình dễ hơn một câu văn, và sửa một trang rẻ hơn sửa một sản phẩm.

| Phương pháp | Dùng để làm gì ở đây | Từ đâu |
|---|---|---|
| Prototype giống thật trước khi xây | Người xem phản ứng với thứ họ dùng thử được | [Design Sprint](https://www.gv.com/sprint/) |
| Mẫu có sẵn của sản phẩm | Thay đổi nhìn và chạy giống phần còn lại | Design system hoặc sổ kiến thức của sản phẩm |
| Một nguồn, một bộ sinh | Trang sinh từ storyboard, nên không thể nói khác quy tắc | Quy tắc của chúng tôi |
| Đi qua mọi trạng thái | Chương trình tìm ra ngõ cụt mà bản demo suôn sẻ che mất | Quy tắc của chúng tôi |

### `prototype.html` bị phản biện thế nào

![Script sinh prototype, script khác bấm mọi trạng thái. UX reviewer và requirements reviewer phản biện riêng, blocker được trả về, rồi tới Gate 2.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/challenge-3-prototype-enterprise.svg)

**Gate 2.** Agent mở pull request gồm requirement, prototype, ảnh chụp màn hình và cả hai review. Người giữ chính sách, như bảo mật hay thương hiệu, trả lời phần của họ ngay tại đó. Product owner bấm thử prototype rồi merge. **Merge không làm blocker tự biến mất:** muốn bỏ qua phải có lý do bằng văn bản.

### Khi có người muốn sửa

Giả sử product owner muốn giỏ hàng hiện còn thiếu bao nhiêu thì được miễn phí ship. Thay đổi đi xuống từ file cao nhất mà nó đụng tới:

1. `decisions.md` ghi lại nguyên văn lời góp ý.
2. `req.md` có thêm một quy tắc và dòng chữ trên màn giỏ hàng.
3. Bản vẽ và `storyboard.json` sửa theo.
4. `prototype.html` được sinh lại, các màn đã đổi được review lại.

Chỉ sửa mỗi prototype thì không qua được bước kiểm, vì khi đó requirement sẽ nói khác với thứ được duyệt.

## Luồng 3 · Build và kiểm tra

**Từ đây mọi việc tự chạy.** Mỗi quy tắc đã duyệt thành một tiêu chí trong `task.md`. `spec/spec.md` thêm chi tiết mà builder cần: tình huống, dữ liệu, câu thông báo chính xác.

![spec.md chi tiết hóa từng quy tắc đã duyệt, rồi plan.md, tasks.md, build, review và audit trên bản thật, retro và close.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/files-3-build-enterprise.svg)

1. **Lập plan.** `plan.md` và `tasks.md` chia task thành các stage, mỗi file có một chủ.
2. **Đối chiếu với bản đã duyệt.** Không được mất, thêm hay đổi điều gì.
3. **Làm từng stage,** với tiêu chí quan trọng nhất thì có test fail trước.
4. **Kiểm stage đó** trên bản đang chạy. Chỗ hỏng quay về người giữ phần đó. Test nào máy này không chạy được thì wave vẫn đi tiếp: test đó được ghi là chưa chạy, kèm thứ còn thiếu.
5. **Close** sau lần test cuối trên bản hoàn chỉnh. `report.md` trả lời từng ý trong yêu cầu của bạn.

**Bài học được gom ngay trong lúc làm.** Mỗi lần sửa, bị trả lại hay gặp giới hạn đều được ghi kèm nguyên nhân khi vừa xảy ra, rồi mới làm tiếp. Builder sau đọc được ngay. Cuối wave, nó thành bài học cho wave kế tiếp.

[Từng bước, kèm file đọc và ghi (tiếng Anh)](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/steps.md)

### Phương pháp phía sau

Thứ tự suy nghĩ: **quy tắc đã duyệt → tiêu chí → task → test fail → code → bằng chứng.** Đoạn code nào cũng lần ngược được về một quy tắc đã duyệt.

| Phương pháp | Dùng để làm gì ở đây | Từ đâu |
|---|---|---|
| Spec, plan, task | Builder nhận một task kèm danh sách file, không phải cả yêu cầu | [Spec Kit](https://github.com/github/spec-kit) |
| Test fail trước | Chứng minh test có thể hỏng trước khi code làm nó đạt | [Test-driven development](https://martinfowler.com/bliki/TestDrivenDevelopment.html) |
| Mỗi file một chủ | Nhiều agent làm cùng lúc mà không ghi đè nhau | Quy tắc của chúng tôi |
| Giới hạn vòng sửa | Việc không tiến bộ thì dừng và đổi cách làm | [Shape Up](https://basecamp.com/shapeup/2.2-chapter-08), circuit breaker |

### Bị phản biện thế nào

![Ba lần phản biện: plan trước khi code, plan so với bản đã duyệt, và từng stage đã làm. Một agent khác thử bác từng blocker. Chương trình quyết định. Chỗ hỏng quay về chủ của file.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/challenge-4-build-enterprise.svg)

Plan nào cũng bị phản biện. Bước đối chiếu với bản đã duyệt và bước kiểm từng stage luôn chạy.

### Ai làm việc gì

![Lead chọn cách làm cho từng nhóm việc: tự làm khi file dính chặt nhau, agent team khi có từ hai builder, subagent cho một agent hoặc việc tra cứu, workflow để kiểm một stage.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/orchestration.svg)

- **Lead** là agent bạn nói chuyện cùng. Nó lập plan, giao việc và tự giải quyết câu hỏi kỹ thuật.
- **Builder** giữ file riêng của mình. Từ hai agent trở lên thì thành một agent team và tự thống nhất interface.
- **Checker** không viết ra đoạn code mà nó chấm. Script, không phải agent, quyết định stage có qua hay không.

[Mọi bước kiểm và lỗi mà nó bắt (tiếng Anh)](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/checks.md)

### Nếu bạn đóng phiên

![Đóng phiên thì agent team dừng. Code, task đã tích, handoff, review và ledger còn trên đĩa; trí nhớ của từng thành viên và thỏa thuận không ghi lại thì mất. wave resume chia các agent thành xong, dở dang, đang chờ và cần sửa.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/resume.svg)

Gọi lại skill `feature-wave` và bảo nó làm tiếp. Nó liệt kê các wave còn mở và làm tiếp từ các file.

## Luồng 4 · Test kết quả

**Câu hỏi: sản phẩm hoàn chỉnh có làm đúng điều đã duyệt không, và mọi thứ khác còn chạy không?** Test case được thiết kế trong lúc build. Chúng lấy từ quy tắc đã duyệt, không lấy từ code.

### Các file

| File | Chứa gì | Luật |
|---|---|---|
| `testcases.yml` | Mọi case: các bước, dữ liệu và kết quả mong đợi | Kết quả mong đợi chốt trước khi chạy |
| `testcases.md` | Cùng các case đó, cho người đọc | Được sinh ra, không sửa tay |
| `runs/` | Kết quả và bằng chứng của từng lần chạy | Lần chạy cũ không che được lỗi mới hơn |
| `report.html` | Kết luận và những gì còn mở | Do script tính |

Các file nằm trong `.qa/<wave>/`, cạnh thư mục wave.

### Phương pháp phía sau

Thứ tự suy nghĩ: **điều gì phải đúng → điều gì có thể hỏng → case nào cho thấy → bằng chứng là gì.**

| Phương pháp | Dùng để làm gì ở đây | Từ đâu |
|---|---|---|
| Test nghiệm thu trước khi có code | Quy tắc quyết định thế nào là đúng, không phải code | [ATDD](https://www.agilealliance.org/glossary/atdd/) |
| Quy trình test | Phân tích, thiết kế, chuẩn bị, chạy, kết thúc | [ISTQB](https://istqb.org/certifications/certified-tester-foundation-level-ctfl-v4-0/) |
| Kỹ thuật thiết kế test | Xem bảng bên dưới | ISTQB |
| Phân tích ảnh hưởng | Tìm mọi màn dùng đoạn code đã đổi, để test cả hành vi cũ | ISTQB, cùng với bản đồ code |

Các kỹ thuật đó trên ví dụ miễn phí ship:

| Kỹ thuật | Case |
|---|---|
| Giá trị biên | 499.999đ · 500.000đ · 500.001đ |
| Bảng quyết định | Trên hoặc dưới ngưỡng × đơn mới hoặc đã xuất hóa đơn |
| Chuyển trạng thái | Giỏ vượt ngưỡng, rồi bỏ bớt một món |
| Dữ liệu cũ | Hóa đơn xuất trước khi có thay đổi |

### Bị phản biện thế nào

![Test designer viết case từ quy tắc đã duyệt, script kiểm độ phủ, reviewer riêng tìm cách chứng minh case yếu, rồi chạy trên app thật. Lỗi được sửa và test lại.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/challenge-5-qa.svg)

**Khi một case hỏng,** tester tái hiện hai lần rồi viết defect report kèm các bước và bằng chứng. Builder sửa. Sau đó case hỏng chạy lại, cùng những case mà bản sửa có thể ảnh hưởng. Tester không bao giờ sửa sản phẩm và không bao giờ hạ kết quả mong đợi.

## Luồng 5 · Giữ lại bài học

Cuối wave, script liệt kê những gì đã sai hoặc bị sửa. Agent biến mỗi sự việc thành một dòng "gặp tình huống này thì làm thế này", kèm nguồn, và lưu vào `lessons.md` của sản phẩm. Các quy tắc đã duyệt nhập vào living spec của sản phẩm, tức bản mô tả luôn được cập nhật theo sản phẩm. Wave sau đọc cả hai trước khi bắt đầu. [Bài học được viết và loại bỏ thế nào (tiếng Anh)](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/steps.md#4-lessons-what-a-wave-learns-and-how-the-next-one-uses-it)

## Nên biết

- **Script kiểm hình thức và nguồn, không kiểm sự thật.** Reviewer độc lập xét nội dung, và một người dùng thử kết quả.
- **Agent team là tính năng thử nghiệm của Claude Code.** Đặt `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` để dùng. Không có thì các builder là subagent thường.
- **Việc duyệt chỉ chắc bằng máy chủ Git của bạn.** Hãy bật bảo vệ nhánh cho repo chứa intent; skill không ép được việc này.
- **Bằng chứng còn ít.** Đã đo gì và chưa đo gì: [các hạn chế đã biết (tiếng Anh)](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/background.md#known-limits).

Làm một mình? [Bản solo (tiếng Anh)](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/SOLO.md) chạy các bước tương tự mà không cần product owner duyệt. Mỗi máy chỉ giữ một bản tại một thời điểm.

## Đọc thêm

Các trang này viết bằng tiếng Anh.

| Bạn muốn | Mở |
|---|---|
| Theo dõi một bước và các file của nó | [Steps](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/steps.md) |
| Biết những gì được kiểm và kiểm thế nào | [Checks](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/checks.md) |
| Nâng cấp, gỡ bỏ hoặc build từ mã nguồn | [Install](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/install.md) |
| Xem hạn chế, nguồn và ghi chú phát triển | [Background](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/background.md) |
| Tìm hiểu lỗi, việc sửa và ngoại lệ | [Workflow reference](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/REFERENCE.md) |

## Giấy phép

MIT, xem [LICENSE](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/LICENSE). Bộ control mặc định kèm font Geist (SIL OFL 1.1) và icon của Lucide (ISC); giấy phép của chúng nằm cạnh các file đó.
