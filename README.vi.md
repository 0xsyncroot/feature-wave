# sdlc-native-wave

[English](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/README.md) · **Tiếng Việt** (trang này) · [Bản solo, tiếng Anh](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/SOLO.md)

**Bộ skill giúp Claude Code hiểu đúng việc cần làm trước, rồi mới viết code.**

Giao một tính năng cho Claude Code, nó làm rất nhanh. Nhưng có khi làm xong mới biết là sai ý. Bộ skill này lo chuyện đó ngay từ đầu. Agent phải tìm hiểu, viết ra cách nó hiểu yêu cầu, rồi dựng một bản bấm thử (prototype) cho product owner xem. Product owner, gọi tắt là PO, là người quyết định về sản phẩm. PO đồng ý thì agent mới lập plan, viết code, kiểm tra và gửi lại một pull request nháp.

[![npm](https://img.shields.io/npm/v/feature-wave)](https://www.npmjs.com/package/feature-wave) [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/LICENSE) ![Claude Code](https://img.shields.io/badge/Claude%20Code-skills-d97706)

> Đây là dự án cộng đồng, không phải sản phẩm của Anthropic và không được Anthropic bảo trợ. Các bước dựa theo [AI-native SDLC playbook](https://claude.com/resources/articles/the-ai-native-sdlc-playbook) của Anthropic.

## Bắt đầu

Bạn cần [Claude Code](https://claude.com/claude-code) và Node.js 20 trở lên. Dùng Windows thì cài thêm [Git for Windows](https://git-scm.com/downloads/win). Thiếu nó thì các script kiểm tra tự chạy của skill (hook) bị lỗi, và Claude Code sẽ chặn mọi lần sửa file.

Có hai bản. Làm theo đội, có PO duyệt, thì cài bản `enterprise` như dưới đây. Làm một mình thì xem [bản solo](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/SOLO.md). Mỗi máy chỉ cài được một bản.

**Bước 1: cài đặt.** Gói npm tên là `feature-wave`. Lệnh đầu chỉ cho xem sẽ thay đổi những gì, chưa cài. Thấy ổn thì chạy lệnh thứ hai.

```bash
npx feature-wave --edition enterprise --dry-run
npx feature-wave --edition enterprise
```

**Bước 2: cho skill biết ai quyết định.** Cài xong, màn hình hiện một đoạn cấu hình ([xem trước](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/editions/enterprise/CLAUDE-snippet.md)). Bạn chép đoạn đó vào file `CLAUDE.md` của dự án rồi điền:

- ai là PO, ai phụ trách bảo mật, thương hiệu và các quy định khác
- repo nào dùng để lưu và duyệt tài liệu, gọi là repo intent
- agent được tự làm đến đâu

Chưa điền đủ cũng không sao, đến lúc cần agent sẽ hỏi.

**Bước 3: mở lại Claude Code và nói việc bạn muốn làm.**

```text
/task-brief Miễn phí ship cho đơn mới từ 500.000đ tiền hàng.
Hóa đơn đã chốt thì giữ nguyên phí ship cũ.
```

Bạn không cần nhớ lệnh này. Agent tự gọi khi thấy làm sai ý sẽ tốn kém: yêu cầu còn mơ hồ, cách làm việc của người dùng sẽ khác đi, nhiều phần mềm phải sửa cùng lúc, hoặc dính tới tiền, dữ liệu, quyền truy cập. Những việc còn lại agent cứ thế mà làm.

Đã vào đây thì việc nào cũng đi đúng một quy trình: **ý định → prototype → plan → build → test → bàn giao**. Mỗi bước làm nhiều hay ít là do tính năng lớn tới đâu. Agent làm rõ yêu cầu trước, rồi đếm từ code và cho bạn xem bốn con số:

- **Thêm mới:** bao nhiêu màn hình, bước, bảng, quy tắc mới?
- **Sửa:** bao nhiêu luồng và quy tắc đang chạy sẽ chạy khác đi?
- **Ảnh hưởng:** bao nhiêu màn hình, phần mềm, nhóm người đang dùng chỗ sắp sửa?
- **Làm sai thì mất gì:** có ai thiệt về tiền, dữ liệu, quyền hay thông tin riêng không?

![Việc nào cũng qua ý định, prototype, plan, build, test, bàn giao. Bốn con số đếm từ code cho biết bước nào phải làm nhiều hơn: thêm mới, sửa, ảnh hưởng, và làm sai thì ai thiệt.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/routes-enterprise.svg)

**Cả bốn đều nhỏ** (thêm ô tìm kiếm, thêm một cột, sửa lỗi đã rõ nguyên nhân) thì làm luôn. Bạn đọc vài dòng, xem màn hình trước và sau, PO gật một lần. Sửa lỗi hay sửa chữ sai thì khỏi cần duyệt. Agent viết plan mười dòng, làm, thử trên bản chạy thật rồi bàn giao.

**Có số lớn** thì agent mở một **wave**, tức là một đợt làm trọn vẹn cho một thay đổi, từ lúc tìm hiểu đến lúc test xong. Agent tìm được gì, quyết định gì, kiểm tra ra sao đều ghi lại thành file để bạn mở ra xem. Chỉ những bước mà con số đó đòi hỏi mới phải làm nhiều hơn.

Đang làm mà thấy việc lớn hơn lúc đếm thì chuyển sang wave, những gì bạn đã trả lời không bị hỏi lại.

### Icon

Trong hình, **mỗi robot là một agent**. Dấu trên ngực robot cho biết agent đó giữ vai gì. Tất cả hình trong trang này dùng chung bộ icon dưới đây.

![Robot đội vương miện là lead, một robot là subagent, ba robot là agent team, chuỗi ô là workflow, cửa sổ lệnh là script, hình người là người, nét đứt là phần mà plan sẽ chọn có những ai. Mỗi chức danh là một robot nhỏ, có dấu màu riêng trên ngực.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/key.svg)

## Ai làm việc gì

![Bạn nói chuyện với lead. Với từng phần việc, lead chọn một trong bốn cách: tự làm, gọi một subagent, lập agent team hoặc chạy workflow. Dưới mỗi cách là các chức danh làm việc trong đó. Tiến độ được ghi vào file nên phiên sau làm tiếp được.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/orchestration.svg)

Agent bạn nói chuyện cùng là **lead**. Lead lập plan, tự giải quyết các câu hỏi kỹ thuật và chọn cách làm cho từng phần việc:

- **Tự làm,** khi các file dính chặt vào nhau.
- **Gọi một subagent,** khi chỉ có một việc và không cần bàn với ai: tra một chỗ hoặc soát lỗi độc lập. Làm xong, subagent trả kết quả về cho lead. Agent soát lỗi luôn là subagent, đứng ngoài team mà nó chấm.
- **Lập agent team,** để các agent nhắn thẳng cho nhau, không cần qua lead. Mọi agent viết code hoặc viết test đều ở trong team: mỗi agent viết code giữ file của mình và cùng thống nhất chỗ nối, còn Test Engineer hỏi thẳng người viết code. Lúc tìm hiểu cũng lập team, nếu nguồn này cần thứ nguồn kia biết: một agent đọc wiki, một agent đọc code, một agent đọc trang trợ giúp; bên wiki biết tên màn hình, bên code cần đúng tên đó mới tìm ra. Trang này gọi agent viết code là **builder**.
- **Chạy workflow,** khi kiểm tra một phần vừa làm xong. Script gọi các agent soát lỗi theo trình tự định sẵn, rồi gọi thêm agent khác kiểm lại xem lỗi có thật không.

Agent soát lỗi không bao giờ là agent đã viết phần đó. Phần việc có đạt hay không cũng do script quyết định, không phải agent.

## Một wave chạy thế nào

![Trước khi code: yêu cầu, intent (làm rõ yêu cầu trước), Gate 1, requirement và prototype, Gate 2. Sau Gate 2: spec, plan, build, verify và close chạy tự động. Dưới mỗi khâu là các agent làm việc ở đó: build team gồm năm loại kỹ sư, stage check và các reviewer. Cuối cùng một người dùng thử.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/files-0-overview-enterprise.svg)

Một wave đi qua năm luồng. PO duyệt hai luồng đầu, sau đó agent tự làm tới lúc có bản để người dùng thử.

1. **[Intent](#luồng-1--chốt-intent): hiểu đúng vấn đề.** Agent xem sản phẩm hôm nay chạy thế nào, vấn đề thật nằm ở đâu, rồi viết lại trong một trang `intent.md`. PO đọc và duyệt. Lần duyệt này gọi là **Gate 1**.
2. **[Requirement và prototype](#luồng-2--chốt-requirement-và-prototype): chốt sản phẩm sẽ chạy ra sao.** Các quy tắc nằm trong `req.md`, bản bấm thử là `prototype.html`. PO duyệt cả hai cùng lúc, gọi là **Gate 2**.
3. **[Build](#luồng-3--build-và-kiểm-tra): làm thật.** Agent chia việc, viết code rồi kiểm tra trên bản đang chạy. Phần được làm và kiểm tra chung một lượt gọi là **stage**. Phần lớn wave chỉ cần một stage; việc lớn, hoặc phần sau phải dựa vào phần trước, thì mới tách thêm.
4. **[Test](#luồng-4--test-kết-quả): thử lại toàn bộ.** Test case được viết sẵn trong lúc build. Build xong thì chạy hết một lượt, chỗ nào hỏng thì sửa rồi test lại. Kết quả nằm trong `report.html`.
5. **[Bài học](#luồng-5--giữ-lại-bài-học): nhớ cho lần sau.** Những gì đã vấp được ghi vào `lessons.md`, wave sau đọc trước khi bắt đầu.

Với ví dụ miễn phí ship ở trên, wave chỉ xong khi đã kiểm chứng hai điều: giỏ mới đủ 500.000đ thì được miễn phí ship, và hóa đơn xuất hôm qua vẫn hiện đúng phí khách đã trả.

Trong trang này, *yêu cầu* là câu bạn gõ lúc đầu, còn *requirement* là bộ quy tắc trong `req.md`.

## Khi nào cần đến người

- **Gate 1:** agent gửi `intent.md` trong một pull request chỉ có tài liệu, chưa có code. PO đọc, đúng ý thì merge.
- **Gate 2:** PO bấm thử prototype, đọc các quy tắc rồi merge. Người phụ trách bảo mật hay thương hiệu trả lời phần của mình.
- **Khi build xong:** một người trong đội tự tay dùng thử, rồi trả lời trên pull request là nhận hay trả lại.

Agent không hỏi lắt nhắt trong lúc tìm hiểu. Câu nào nó không tự trả lời được thì ghi sẵn vào `intent.md`, đến Gate 1 mới hỏi một lượt. Người gõ lệnh cũng có thể chính là PO.

Trong lúc build cũng có thể có một câu hỏi: tài liệu của bạn đã ghi một quy định, ví dụ hợp đồng API, mà agent thấy cần nới ra. Agent phải hỏi, và giữ nguyên quy định đó cho đến khi có người đồng ý. Trong lúc chờ, nó làm tiếp các phần khác.

Đội bạn không có repo intent cũng dùng được. Khi đó PO duyệt bằng cách trả lời ngay trong phiên, và câu trả lời được ghi lại nguyên văn.

Có những việc agent không bao giờ làm: merge, duyệt thay người, triển khai, sửa CI/CD hay đụng vào thông tin bí mật.

## Vì sao agent không làm lệch ý

![raw.md, needs.md và decisions.md là đầu vào của intent.md. Gate 1 khóa intent.md. Từ đó sinh ra req.md, storyboard.json rồi prototype.html. Gate 2 duyệt req.md và prototype.html cùng lúc. task.md và spec.md dựng từ hai file đó.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/chain.svg)

Agent không được làm theo trí nhớ. Nó khẳng định điều gì thì điều đó phải có trong file, và mỗi file phải ghi rõ lấy từ file nào trước nó.

Thế nếu có ai sửa một file đã duyệt thì sao? Mỗi file có một mã ngắn tính từ nội dung, gọi là **fingerprint**. `req.md` giữ fingerprint của bản `intent.md` đã duyệt. Intent bị sửa thì hai mã không khớp nữa, và script cho dừng lại.

## File nào giữ lại, file nào bỏ

Một wave sinh ra khá nhiều file, nhưng không phải file nào cũng đáng giữ. Sau này còn người cần đọc thì giữ. Chỉ giúp agent làm việc trong lúc chạy thì xong việc là bỏ được.

| Xong bước | Giữ lại | Chỉ dùng trong wave |
|---|---|---|
| **Gate 1** | `intent.md`: vấn đề cần giải quyết, đã được duyệt<br>`raw.md`: lời yêu cầu gốc<br>`needs.md`: yêu cầu đã làm rõ, kèm mọi điều đã tìm được<br>`decisions.md`: ai quyết điều gì, vì sao<br>`GATES.md`: ai duyệt, lúc nào | `discovery.md`, `answers/`: ghi chép lúc tìm hiểu<br>`review/`: các bản soát lỗi |
| **Gate 2** | `req.md`: sản phẩm phải làm gì<br>`prototype.html`: bản bấm thử đã được duyệt<br>`ref/`: ảnh mà các file trên nhắc tới | `storyboard.json`, `places/`: nguyên liệu để script dựng prototype |
| **Build** | Code và unit test, trong repo sản phẩm | `spec.md`, `plan.md`, `tasks.md`, ghi chú bàn giao, bằng chứng kiểm tra |
| **Test** | Test case và test tự động trong `.qa/`, để wave sau chạy lại | Ảnh chụp và kết quả của từng lần chạy |
| **Đóng wave** | `specs/`: các quy tắc sản phẩm đang theo<br>`lessons.md`: bài học cho lần sau<br>Wave sau đọc cả hai trước khi bắt đầu | `report.md`, `retro.md`. Bản nháp và script dùng một lần thì được xóa ngay |

**Vì sao không giữ `discovery.md`?** File đó ghi sản phẩm chạy thế nào vào lúc tìm hiểu, code đổi là nó cũ. Điều gì còn giá trị thì đã nằm trong `intent.md` và `decisions.md`. Phần ghi chú cuối `intent.md` ghi luôn dòng code, trang web hay câu nói gốc, nên không có `discovery.md` vẫn tra lại được.

**Các file nằm ở đâu?**

- **Đội có repo intent:** các file ở cột "Giữ lại" của hai gate được commit vào đó qua pull request. File ở cột bên phải không được commit.
- **Đội không có repo intent:** các file của hai gate nằm trong `.wave/<tên wave>/` trên máy bạn, git bỏ qua thư mục này. Muốn giữ lâu dài thì chép các file ở cột "Giữ lại" sang chỗ của đội.
- **Dọn dẹp:** ngoài bản nháp và script dùng một lần, không ai tự xóa gì trong `.wave/`. Khi người dùng thử đã nhận kết quả thì bạn xóa được các file ở cột bên phải.

## Các agent soát lỗi cho nhau

Tự đọc lại bài của mình thì khó thấy lỗi, agent cũng vậy. Nên phần nào quan trọng cũng có một agent khác, không tham gia viết, đọc lại và cố tìm chỗ sai. Trang này gọi agent đó là **reviewer**. Luồng nào cũng làm theo bốn bước:

1. **Script kiểm trước.** Có thiếu mục nào không, có ghi nguồn không, các file có khớp nhau không.
2. **Reviewer tìm chỗ sai.** Reviewer chỉ nhận file, không đọc cuộc trò chuyện. Nhờ vậy nó không nghĩ theo người viết. Chê chỗ nào phải có bằng chứng và cách sửa gọn nhất.
3. **Agent viết sửa lại, reviewer xem phần đã sửa.** Số vòng có giới hạn nên không lặp mãi.
4. **Kết quả chỉ tính cho bản vừa đọc.** Phần đó đổi thì soát lại, nhưng chỉ đọc chỗ vừa đổi. Nếu chỉ phần khác của wave đổi thì kết quả cũ vẫn còn giá trị.

Lỗi nặng đến mức phải sửa xong mới được đi tiếp thì gọi là **blocker**.

Các reviewer làm riêng, không bàn với nhau. Ở luồng build còn có thêm một agent kiểm lại từng blocker xem lỗi có thật không, để khỏi mất công sửa lỗi không có.

Vì sao phải tách riêng? [Theo Anthropic](https://www.anthropic.com/engineering/harness-design-long-running-apps), dựng một agent chuyên đi bắt lỗi dễ hơn nhiều so với bắt agent viết tự khắt khe với bài của mình. Chúng tôi cũng thấy vậy: trong 60 wave mà agent viết code đã tự chấm là đạt, một reviewer độc lập vẫn tìm ra lỗi nghiêm trọng ở khoảng 50 wave.

## Luồng 1 · Chốt intent

**Câu hỏi ở Gate 1: mình đã hiểu đúng vấn đề chưa?** Lúc này chưa bàn cách làm.

Người ta thường đưa sẵn cách làm thay vì nói vấn đề. "Miễn phí ship từ 500.000đ" là một cách làm. Vấn đề phía sau có thể là khách bỏ đi khi thấy phí ship. Không hỏi đến chỗ đó thì rất dễ làm đúng từng chữ mà vấn đề vẫn còn nguyên. Dân kỹ thuật gọi đây là [XY problem](https://xyproblem.info/): hỏi về cách làm Y trong khi vấn đề thật là X.

Để tìm ra X, agent hỏi **khi nào** chứ không hỏi tại sao: lần gần nhất chuyện này xảy ra, người đó đang làm gì? Hỏi tại sao thì hay nhận lại đúng cách làm đã nêu. Đây là cách của [Shape Up](https://basecamp.com/shapeup/1.2-chapter-03).

![Ghi yêu cầu vào raw.md, làm rõ yêu cầu trong needs.md, dò chỗ còn thiếu vào discovery.md, tự trả lời những chỗ còn trống vào decisions.md, viết intent.md kèm vài câu còn phải hỏi, rồi tới Gate 1.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/files-1-intent-enterprise.svg)

### Việc đầu tiên: làm rõ yêu cầu

Trước khi điền bất cứ mẫu nào, agent trả lời một câu hỏi đơn giản: nhìn từ wiki, code, phần mềm đang chạy và những gì đã quyết, yêu cầu này nghĩa là gì? Làm kỹ chỗ này thì các bước sau mới đúng.

- **Xem từng ý thật ra là gì.** Phiếu khách gửi thường chỉ có một câu, kiểu "số trên báo cáo vẫn sai". Đó có thể là lỗi, có thể do chưa bật một thiết lập, có thể phần mềm chưa làm được, cũng có thể khách chỉ cần được chỉ chỗ. Nên agent kể mỗi ý thành một ca có thật: "Đơn 520.000đ, phí ship 15.000đ, trả tiền rồi hủy. Báo cáo tháng 7 phải ghi phí ship 0đ." Chỗ nào phải đoán thì ghi rõ là đoán, và vì sao đoán vậy. Sau đó dò sáu câu ai, cái gì, khi nào, ở đâu, vì sao, làm thế nào ([5W1H](https://accedia.com/insights/blog/using-the-5w-1h-method-for-software-business-analysis)) để biết ca này còn thiếu gì.
- **Đặt yêu cầu vào phần mềm hôm nay rồi đi thử từng bước** bằng dữ liệu thật ([fit–gap](https://learn.microsoft.com/en-us/training/modules/fit-gap-analysis/4-analysis)). Chỗ nào vỡ? Số nào ra sai? Màn hình nào sẽ nói một điều không đúng với khách?
- **Quyết cho từng ý:** hướng dẫn, thiết lập, sửa lỗi, làm mới, hay hỏi lại. Phần mềm chưa làm được thì mới viết intent. Ý nào tìm mãi vẫn chưa hiểu thì thành câu hỏi, các ý khác cứ đi tiếp.
- **Tìm được gì thì đưa ra hết.** Quy tắc, bẫy, lỗi đều nằm trong `needs.md`, kèm nguồn. Bạn nhận file này cùng với intent, và các bước sau cũng làm từ nó.

Nguồn ít thì lead tự đọc. Nguồn nhiều thì giao cho một agent team: người đọc wiki, người đọc code, người xem trang trợ giúp và tìm trên mạng. Họ nhắn nhau để đối chiếu.

### Agent làm lần lượt thế nào

1. **Chép lại yêu cầu** vào `raw.md`, đúng nguyên văn.
2. **Làm rõ yêu cầu** trong `needs.md`, như trên.
3. **Rà xem còn hổng chỗ nào.** Agent chấm mười mảng, như chức năng, dữ liệu, cách dùng, bảo mật, tình huống lỗi, xem mảng nào đã rõ, mảng nào còn thiếu. Nó xem cả trang trợ giúp, bài học của các wave trước và mở đúng màn sẽ thay đổi. Kết quả nằm trong `discovery.md`. Cách rà này mượn từ bước `clarify` của [Spec Kit](https://github.com/github/spec-kit).
4. **Tự trả lời trước đã.** Còn trống chỗ nào, agent đọc lại những gì đã tìm được, rồi hỏi lại chính các researcher vừa đọc nguồn đó. Không nguồn nào nói thẳng thì xem có gì gợi ra câu trả lời không: bạn từng quyết thế nào, sản phẩm đang xử lý việc gần giống nhất ra sao, luật nói gì. Có căn cứ thì agent chọn luôn, ghi lại dựa vào đâu và để trên trang ở mục đang giả định. Bạn thấy sai thì chỉ cần nói một câu. Còn khi hai điều đã quyết trước đây kéo về hai phía thì agent không được tự chọn bên nào, phải hỏi.
5. **Còn lại vài câu thì gom vào một lần hỏi.** Chỉ những câu không có gì gợi ra câu trả lời, mà chọn sai thì mất tiền, mất dữ liệu hoặc phải làm lại. Agent không ngắt bạn giữa chừng. Nó ghi các câu đó vào `intent.md` rồi dừng đúng một lần, nên bạn cứ chạy nhiều phiên cùng lúc, quay lại lúc nào thì trả lời lúc đó. Mỗi câu nêu agent đề xuất gì, dựa vào đâu, và các lựa chọn khác được gì mất gì. Còn hơn ba câu thì thường là chưa hiểu yêu cầu, agent quay lại tìm hiểu tiếp. Điều đã trả lời rồi, kể cả ở wave khác, thì không hỏi lại. Ai trả lời điều gì đều ghi vào `decisions.md`. Nếu đội dùng repo intent, câu trả lời trong phiên chỉ là đề xuất, PO chốt khi merge.
6. **Viết `intent.md`.** File này để PO duyệt, nên chỉ nói vấn đề và kết quả mong muốn, bằng lời thường. Trước khi viết, lead phải tự trả lời năm câu: hiện nay ai mất gì, sau này họ làm được gì, làm đúng yêu cầu thì còn hỏng ở đâu, chúng tôi đang giả định điều gì, và PO phải quyết điều gì. Câu nào trên trang không giúp hiểu năm câu trả lời đó thì bỏ. Toàn bộ prompt nằm trong [Steps (tiếng Anh)](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/steps.md).
7. **Lọc cách làm ra khỏi `intent.md`.** Với mỗi câu, agent tự hỏi: giả sử làm theo một cách hoàn toàn khác, câu này còn đúng không? "Khách thoát ra khi thấy phí ship" vẫn đúng, nên giữ lại. "Tính lại phí mỗi khi giỏ hàng đổi" thì không, vì đó là một cách làm. Câu như vậy được chuyển vào `decisions.md`, để dành cho `req.md` ở luồng sau. Chỉ giữ lại cách làm mà người yêu cầu đã chốt, hoặc luật và hợp đồng bắt phải theo.

Đây là một `intent.md` rút gọn, ví dụ do chúng tôi tự đặt:

> **Cần bạn** trả lời 1 câu hỏi và xem lại 1 điều chúng tôi đang giả định.
>
> #### Vấn đề
> Chị Lan bỏ vào giỏ 520.000đ tiền hàng. Lúc thanh toán, **chị thấy cộng thêm 15.000đ phí ship rồi thoát ra**.¹<br>
> Anh Nam, trưởng nhóm bán hàng, yêu cầu: *"miễn phí ship cho đơn từ 500.000đ"*.²<br>
> Nếu chỉ làm đúng như vậy, hóa đơn cũ cũng bị tính lại. **Khách mở hóa đơn tháng trước sẽ thấy một số tiền khác.**³
>
> #### Kết quả mong muốn
> Với giỏ hàng đó, chị Lan **đặt hàng mà không phải trả phí ship**. Hóa đơn cũ giữ nguyên số khách đã trả.
>
> #### Ràng buộc
> Đã chốt: đơn từ 500.000đ thì miễn phí ship.²<br>
> Chúng tôi đang giả định, bạn sửa được: **chỉ miễn phí ship cho đơn giao trong nước**, vì cửa hàng hiện chưa bán ra nước ngoài.⁴
>
> #### Câu hỏi mở
> **Đơn dùng mã giảm giá còn 480.000đ có được miễn phí ship không?**⁵
> - (Đề xuất) Có: khách dùng mã không bỏ đơn vì phí ship, nhưng cửa hàng chịu phí cho cả đơn dưới 500.000đ. Báo cáo bán hàng hiện cũng tính theo giá trước khi giảm.
> - Không: cửa hàng chỉ chịu phí cho đơn từ 500.000đ, nhưng khách dùng mã có thể bỏ đơn.

Mỗi kiểu chữ trên trang chỉ có một nghĩa. Dùng càng ít càng tốt, vì chỗ nào cũng nổi bật thì chẳng còn chỗ nào nổi bật:

| Kiểu | Nghĩa là |
|---|---|
| **In đậm** | Một trong năm câu trả lời ở trên. Đọc riêng chữ đậm vẫn phải hiểu, và đủ để biết trang này cần gì ở mình |
| *"In nghiêng trong ngoặc kép"* | Lời nguyên văn của ai đó |
| 🔴 | Sai chỗ này thì có người mất tiền, mất dữ liệu, mất quyền lợi, hoặc không sửa lại được. Ngay sau dấu đỏ là chữ nói rõ mất gì và lần này đã chặn hay chưa. Mỗi trang nhiều nhất hai chỗ, không có thì thôi, như ví dụ trên |

Không có chữ tô màu đỏ, vì file Markdown không tô màu được và GitHub cũng xóa màu đi. Dấu đỏ kèm chữ thì mở ở đâu cũng thấy.

Những số nhỏ ¹ ² ³ dẫn tới bảng ghi chú ở cuối file. PO không cần đọc bảng này, nó dành cho các agent làm bước sau:

| Số | Câu đó là gì | Lấy từ đâu |
|---|---|---|
| 1 | Vấn đề gốc (X) | `raw.md:1`, `checkout/fees.ts:22` |
| 2 | Cách làm người yêu cầu đã nêu và muốn giữ (Y) | `raw.md:1` |
| 3 | Trường hợp làm đúng yêu cầu mà vẫn hỏng | `checkout/invoice.ts:40` |
| 4 | Điều agent tạm chọn, người duyệt sửa được | `D-2` trong `decisions.md` |
| 5 | Câu hỏi chờ người duyệt trả lời | Đã tìm trong code và trang trợ giúp, không thấy quy định |

Để ý câu số 3: làm đúng yêu cầu mà khách vẫn gặp chuyện. Lần nào agent cũng phải tìm ra một tình huống như vậy. Sang luồng sau, `req.md` phải có quy tắc để chuyện đó không xảy ra.

### Soát lại rồi mới đến Gate 1

![Lead viết intent.md, script kiểm việc tìm hiểu và hình thức, reviewer độc lập tìm chỗ sai, blocker được trả về, rồi tới Gate 1.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/challenge-1-intent-enterprise.svg)

Reviewer còn tự đi tìm đáp án cho từng câu hỏi chưa ai trả lời. Tìm ra được thì câu đó không cần hỏi người nữa. Câu nào trong `intent.md` lỡ nói luôn cách làm mà chưa ai chốt thì reviewer trả về.

**Trang này có dễ hiểu không?** Agent viết và reviewer đều đã biết dự án, nên không thấy được chỗ nào khó hiểu. Vì vậy có thêm hai agent mới, chỉ được đưa đúng trang đó. Mỗi agent kể lại bằng lời của mình và liệt kê những từ phải đoán. Kể sai hoặc phải đoán thì câu đó được viết lại, trước khi đến tay PO.

Soát xong, agent mở một pull request. Phần mô tả là chính trang đó, giữ nguyên từng chữ, kèm kết quả soát lỗi và các câu còn phải hỏi dưới dạng ô chọn. Rồi nó dừng lại chờ. PO chọn câu trả lời, yêu cầu sửa hoặc merge. **Merge mới tính là duyệt,** im lặng thì không. Đội không có repo intent thì PO duyệt bằng câu trả lời ngay trong phiên. `GATES.md` ghi lại ai duyệt, lúc nào, ở commit nào.

**Qua Gate 1, intent được khóa.** Trước đó muốn sửa gì cứ sửa, agent sẽ cập nhật mọi file liên quan. Sau đó mới muốn đổi mục tiêu thì mở một wave khác. Nếu không, wave này sẽ chẳng bao giờ xong.

## Luồng 2 · Chốt requirement và prototype

**Câu hỏi ở Gate 2: sản phẩm chạy như thế này đã đúng ý chưa, và người dùng có dùng như vậy thật không?** `req.md` trả lời bằng chữ, `prototype.html` cho bấm thử.

![req.md, rồi storyboard.json, rồi prototype.html do script sinh ra, hai review độc lập, rồi tới Gate 2.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/files-2-concept-enterprise.svg)

Có ba file nghe khá giống nhau, nhưng mỗi file trả lời một câu hỏi khác:

| File | Trả lời câu hỏi | Viết lúc nào |
|---|---|---|
| `req.md` | Sản phẩm phải làm gì? Quy tắc, giới hạn, quyền, lỗi, ai bị ảnh hưởng, phần nào không làm | Trước Gate 2 |
| `prototype.html` | Trông thế nào và dùng ra sao? | Trước Gate 2 |
| `spec/spec.md` | Agent viết code phải xây chính xác cái gì? Dữ liệu, câu thông báo, từng tình huống | Sau Gate 2 |

### Viết `req.md`

1. **So vài cách làm.** Từ intent đã khóa, agent so hai hoặc ba cách đạt mục tiêu, chọn một và ghi lý do, để ý tưởng đầu tiên không phải là ý tưởng duy nhất. Cách nghĩ này lấy từ [opportunity solution tree](https://www.producttalk.org/opportunity-solution-trees/).
2. **Đi qua các màn bằng chữ.** Màn này có gì, bấm nút kia thì sang đâu, lúc trống hay lúc lỗi thì hiện gì. Chưa bàn bố cục. [Shape Up](https://basecamp.com/shapeup/1.3-chapter-04) gọi cách phác này là breadboard: chốt đường đi trước, hình thức tính sau.
3. **Viết từng quy tắc thành một câu kiểm tra được.** Câu theo mẫu [EARS](https://alistairmavin.com/ears/), "Khi… thì hệ thống phải…" hoặc "Nếu… thì hệ thống phải…", để ai đọc cũng hiểu như nhau. Quy tắc có tính toán thì kèm ví dụ bằng số, theo [Example Mapping](https://cucumber.io/blog/bdd/example-mapping-introduction/):

```text
R-2 · Khi tiền hàng đạt 500.000đ, hệ thống phải hiện phí ship 0đ.
      vd: 499.999đ → 15.000đ · 500.000đ → 0đ                          nguồn: intent.md:14
R-4 · Nếu hóa đơn đã xuất trước thay đổi, thì hệ thống phải
      hiện đúng phí ship đã lưu.                                      nguồn: needs.md:24
```

4. **Không bịa.** Quy tắc nào cũng phải có nguồn. Con số, giới hạn, quyền hay câu chữ của sản phẩm thì phải tra hoặc hỏi. Quy tắc chứa con số do agent tự nghĩ ra sẽ bị script từ chối.

Hai số 499.999đ và 500.000đ ở trên cho thấy ngay ngưỡng nằm ở đâu, và đến lúc test sẽ dùng lại đúng hai số này.

![Lead viết req.md, script kiểm nguồn, reviewer độc lập tìm cách chứng minh từng quy tắc sai, blocker quay về req.md.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/challenge-2-req-enterprise.svg)

### Màn nào cần vẽ prototype?

![Với từng màn trong req.md, lead hỏi sản phẩm đã có sẵn bố cục, control, cách thao tác, đường vào ra và trạng thái như vậy chưa. Đủ năm phần thì dựng thật luôn. Thiếu một phần thì vẽ màn đó trước. Hai đường gặp nhau ở Gate 2.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/draw-or-build.svg)

Chỉ vẽ những màn mà chưa ai hình dung ra được. Một màn dù mới tinh, nếu trong sản phẩm đã có chỗ bố cục như thế, dùng những control ấy và thao tác kiểu ấy, thì chỉ còn việc ghép lại, vẽ thử làm gì cho tốn công.

Để không đoán bừa, agent tìm từng phần trong trang trợ giúp, rồi trong code, rồi mở màn đang chạy lên xem, và ghi lại đúng chỗ tìm thấy. Script kiểm chỗ đó có thật không. UX Designer mở từng chỗ ra xem nó có làm đúng việc ấy không, hay chỉ giống cái tên.

- **Đủ cả năm phần:** dựng thật luôn. Ở Gate 2, PO xem ảnh màn mẫu đang chạy kèm một câu nói màn mới khác ở đâu. PO muốn xem bản vẽ thì vẫn được vẽ.
- **Thiếu một phần:** vẽ màn đó. Các màn khác không phải vẽ theo.
- **Người build không làm theo ý mình.** Họ nhận danh sách chỗ mẫu và một bộ hướng dẫn cố định: mở từng chỗ ra đọc, ghi lại sản phẩm đang làm nhãn, báo lỗi, nút, bảng và màn trống thế nào, dùng lại đúng component đó, không tự chế, rồi nộp ảnh hai màn đặt cạnh nhau. Làm tới nơi mới thấy thiếu một phần thì báo lại để vẽ phần đó.

### Dựng `prototype.html`

Nhìn một màn hình dễ góp ý hơn đọc một câu văn, và sửa một trang bấm thử rẻ hơn sửa sản phẩm thật. Ý tưởng làm một bản giống thật để dùng thử trước khi xây là của [Design Sprint](https://www.gv.com/sprint/).

1. **Vẽ các màn.** Tài khoản của bạn có Claude Design thì agent vẽ ở đó, đủ màn và trạng thái trên một canvas, bạn sửa tay được. Không có thì script dựng bản nháp từ `req.md` rồi agent sắp lại bố cục.
2. **Dùng đúng nút và ô nhập của sản phẩm,** lấy từ code hoặc design system. Sản phẩm chưa có gì thì dùng bộ có sẵn.
3. **Ghép thành trang bấm được.** `storyboard.json` ghi các màn theo thứ tự, link, quy tắc và dữ liệu giả. Script đọc file này rồi sinh ra `prototype.html`. Quy tắc có công thức thì trang tính thật: ba món giá 150.000đ sẽ hiện 450.000đ.
4. **Cho script bấm thử hết.** Nó đi qua mọi trạng thái ở cỡ máy tính và điện thoại. Thiếu màn, link, quy tắc hay trạng thái nào có trong `req.md` là báo hỏng.

Không ai sửa tay `prototype.html`. Trang luôn được sinh từ storyboard, còn storyboard mà lệch với `req.md` thì script báo ngay.

![Script sinh prototype, script khác bấm mọi trạng thái. UX Designer và Business Analyst soát riêng, blocker được trả về, rồi tới Gate 2.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/challenge-3-prototype-enterprise.svg)

**Gate 2.** Pull request lần này có requirement, prototype, ảnh chụp màn hình và cả hai bản soát lỗi. Người phụ trách bảo mật hay thương hiệu trả lời phần của mình ngay tại đó. PO bấm thử rồi merge. Còn blocker mà PO vẫn merge thì Gate 2 chưa qua: phải sửa xong, hoặc PO ghi rõ trên pull request vì sao bỏ qua.

### PO muốn sửa thì sao

Giả sử PO muốn giỏ hàng hiện thêm "còn thiếu bao nhiêu để được miễn phí ship". Agent sửa từ trên xuống:

1. Ghi nguyên văn góp ý vào `decisions.md`.
2. Thêm một quy tắc vào `req.md`, cùng dòng chữ trên màn giỏ hàng.
3. Sửa bản vẽ và `storyboard.json` theo.
4. Sinh lại `prototype.html`, rồi soát lại các màn đã đổi.

Chỉ sửa mỗi prototype thì không qua được bước kiểm, vì lúc đó requirement nói một đằng, bản bấm thử một nẻo.

## Luồng 3 · Build và kiểm tra

**Từ đây agent tự chạy.** Agent chuyển mỗi quy tắc đã duyệt thành một tiêu chí trong `task.md`. `spec/spec.md` viết thêm những chi tiết cần cho lúc viết code: từng tình huống, dữ liệu, câu thông báo chính xác.

![spec.md chi tiết hóa từng quy tắc đã duyệt, rồi plan.md, tasks.md, build, review và audit trên bản thật, retro và close.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/files-3-build-enterprise.svg)

1. **Lập plan.** `plan.md` và `tasks.md` chia việc thành các task. Mỗi task kèm danh sách file, và mỗi file chỉ do một agent giữ, nên nhiều agent làm cùng lúc mà không ghi đè nhau. Chỉ tách thêm stage khi phần sau phải dựa vào phần trước, hoặc khi việc quá lớn. Cách đi từ spec sang plan rồi sang task là theo [Spec Kit](https://github.com/github/spec-kit).
2. **So lại với bản đã duyệt.** Không được thiếu, thừa hay đổi ý nào.
3. **Làm từng stage.** Với tiêu chí quan trọng nhất, agent viết test trước, thấy test báo hỏng rồi mới viết code cho nó đạt. Có thấy test báo hỏng thì mới tin được lúc nó báo đạt. Đây là [test-driven development](https://martinfowler.com/bliki/TestDrivenDevelopment.html).
4. **Kiểm tra stage đó** trên bản đang chạy. Hỏng chỗ nào thì trả về cho agent giữ phần đó. Sửa mãi không tiến thì dừng và đổi cách, giống "circuit breaker" của [Shape Up](https://basecamp.com/shapeup/2.2-chapter-08).
5. **Xong mọi stage thì test toàn bộ** (luồng 4) rồi đóng wave. `report.md` kể lại cả wave và trả lời từng ý trong yêu cầu của bạn.

Có test nào máy này không chạy được thì wave vẫn đi tiếp. Test đó được ghi là chưa chạy, kèm lý do còn thiếu gì.

Mỗi lần phải sửa, bị trả lại hay gặp giới hạn, agent ghi ngay nguyên nhân rồi mới làm tiếp. Agent vào sau đọc được luôn, và cuối wave các ghi chú này thành bài học.

Muốn xem từng bước đọc file nào, ghi file nào: [Steps (tiếng Anh)](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/steps.md).

### Ba lần soát lỗi

![Ba lần soát lỗi: plan trước khi code, plan so với bản đã duyệt, và từng stage đã làm. Một agent khác thử bác từng blocker. Script quyết định. Chỗ hỏng quay về agent giữ file.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/challenge-4-build-enterprise.svg)

Cả ba lần đều bắt buộc, wave nhỏ cũng không bỏ.

**Lỗi được gom lại sửa một lượt.** Mọi reviewer cùng xem một bản build, trong lúc đó Test Engineer chạy nốt các case còn lại. Builder sửa hết những gì họ tìm ra, rồi mới chạy kiểm tra đầy đủ một lần, không chạy lại sau từng lỗi.

Plan quyết định cần những builder nào, xem lại hình ở mục [Ai làm việc gì](#ai-làm-việc-gì). Trong Claude Code, tên agent là chức danh viết thường, ví dụ `backend-engineer`. Riêng Researcher là agent `general-purpose` có sẵn của Claude Code. Danh sách mọi bước kiểm và lỗi mà nó bắt: [Checks (tiếng Anh)](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/checks.md).

### Lỡ đóng phiên giữa chừng

![Đóng phiên thì agent team dừng. Code, task đã tích, handoff, review và ledger còn trên đĩa; trí nhớ của từng thành viên và thỏa thuận không ghi lại thì mất. wave resume chia các agent thành xong, dở dang, đang chờ và cần sửa.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/resume.svg)

Agent team dừng khi bạn đóng phiên, nhưng code, các task đã xong và kết quả soát lỗi vẫn còn trên đĩa. Thứ bị mất là trí nhớ của từng agent và những gì chúng thỏa thuận mà chưa ghi lại. Mở phiên mới, gọi skill `feature-wave` và bảo nó làm tiếp. Nó liệt kê các wave còn dở và làm tiếp từ những gì đã ghi.

### Mở nhiều phiên cùng lúc

Bạn có thể mở mỗi việc một phiên, trong cùng thư mục dự án, dùng CLI hay app desktop đều được.

Kết quả của mỗi wave là một pull request nháp từ nhánh `feature/<slug>`. Vì cần nhánh riêng, đến lúc build wave làm trong một git worktree, tức là một thư mục khác của cùng repo. Thư mục bạn đang mở không bị đụng tới và không bị đổi nhánh. Nếu thư mục đó đã ở sẵn nhánh của wave thì agent làm luôn tại chỗ. Có conflict thì agent xử lý trong worktree trước khi gửi pull request. Agent chỉ commit code khi wave đã test và đóng xong, không commit sau từng stage.

Khi hai phiên cùng làm trong một thư mục, chúng tránh nhau thế này:

- Mỗi wave ghi rõ file nào là của mình. Agent chạy `wave list --open` để thấy các wave đang mở và file nào có hai wave cùng định sửa.
- Trước khi sửa file mà phiên khác đang làm, phiên này nhắn cho phiên kia. Claude Code chuyển tin nhắn giữa các phiên của bạn.
- Đóng một wave thì thay đổi của wave khác được giữ nguyên.

Dù làm cách nào, các phiên vẫn dùng chung database và cổng mạng. Hai wave cùng đổi một database thì nên làm lần lượt.

## Luồng 4 · Test kết quả

**Câu hỏi: sản phẩm có làm đúng điều đã duyệt không, và những thứ cũ có còn chạy không?**

Test case được viết trong lúc build, dựa vào quy tắc đã duyệt chứ không dựa vào code. Nhìn code mà viết test thì code sai, test cũng sai theo. Cách làm này là theo [ATDD](https://www.agilealliance.org/glossary/atdd/).

Các file nằm trong `.qa/<wave>/`, cạnh thư mục của wave:

- `testcases.yml` chứa mọi case: các bước, dữ liệu, kết quả mong đợi. Kết quả mong đợi được chốt trước khi chạy.
- `testcases.md` là cùng nội dung đó, trình bày cho dễ đọc.
- `runs/` giữ kết quả và bằng chứng của từng lần chạy. Lần trước đạt mà lần này hỏng thì vẫn tính là hỏng.
- `report.html` cho biết kết luận và những lỗi chưa xử lý xong. Kết luận do script tính.

### Nghĩ ra test case bằng cách nào

Agent đi theo bốn câu hỏi: điều gì phải đúng, điều gì có thể hỏng, case nào cho thấy điều đó, và lấy gì làm bằng chứng. Để tìm case, agent dùng các kỹ thuật quen thuộc của [ISTQB](https://istqb.org/certifications/certified-tester-foundation-level-ctfl-v4-0/). Thử với ví dụ miễn phí ship:

| Kỹ thuật | Case |
|---|---|
| Giá trị biên | 499.999đ · 500.000đ · 500.001đ |
| Bảng quyết định | Trên hoặc dưới ngưỡng × đơn mới hoặc đã xuất hóa đơn |
| Chuyển trạng thái | Giỏ vượt ngưỡng, rồi bỏ bớt một món |
| Dữ liệu cũ | Hóa đơn xuất trước khi có thay đổi |

Ngoài ra, agent dò xem đoạn code vừa đổi còn được dùng ở những màn nào, để test cả các màn đó.

**Test đúng và đủ, không tách vụn.** Một tính năng thường chỉ cần 3 đến 10 case. Case đi theo cách người ta dùng tính năng, không theo danh sách tiêu chí:

- **Luồng dùng:** làm từ đầu đến cuối một việc, dọc đường kiểm luôn số tiền, trạng thái, thông báo và dữ liệu được lưu.
- **Bảng quy tắc:** quy tắc nào có mức tiền, vai trò hay ngày tháng thì gom vào một bảng, mỗi giá trị là một dòng.
- **Luồng cũ:** những việc đang chạy tốt mà thay đổi này có thể làm hỏng.

Case nào không chỉ ra được "làm sai kiểu này thì chỉ mình nó phát hiện" thì bỏ.

![Một Test Engineer viết case từ quy tắc đã duyệt, script kiểm độ phủ, rồi chính agent đó dùng thử app tự do và chạy case. Lỗi được sửa và test lại.](https://raw.githubusercontent.com/0xsyncroot/sdlc-native-wave/main/docs/images/skill-page/vi/challenge-5-qa.svg)

**Từ đầu đến cuối chỉ một Test Engineer làm,** và bắt đầu cùng lúc với người viết code: script in sẵn lời gọi của cả hai để lead gửi đi một lượt. Agent viết case cũng là agent dùng thử app tự do như người dùng thật, rồi chạy case. Chỉ khi case sai có thể làm mất tiền, hỏng dữ liệu hoặc sai quyền truy cập thì mới nhờ QA Engineer soát case trước. Dù có soát hay không, stage nào build xong cũng được QA Engineer thử trên app thật.

**Khi một case hỏng,** Test Engineer làm lại hai lần cho chắc, rồi viết báo cáo lỗi kèm các bước và bằng chứng. Mỗi lỗi đã báo có một chỗ kiểm riêng, sửa xong lỗi thì chỗ đó đạt. Builder sửa. Trước tiên phải xem test nào đáng lẽ đã bắt được lỗi này và sửa chính test đó. Chỉ thêm test mới khi chưa có test nào lo hành vi ấy, và test phải hỏng trên bản lỗi, đạt trên bản đã sửa. Sau đó chỉ chạy lại case hỏng cùng những case có thể bị ảnh hưởng; đến bản bàn giao thì các case quan trọng nhất (P0) luôn được chạy lại, còn case khác đã đạt mà những gì nó dựa vào chưa đổi thì lấy luôn kết quả cũ. Test Engineer không tự sửa sản phẩm, và không hạ kết quả mong đợi xuống cho đạt.

### Test một thứ đã làm xong

Việc này không cần mở wave. Chỉ cần nói muốn test gì:

```text
/acceptance-testing trang hoàn tiền, thứ sáu này phát hành
```

Một agent đọc xem tính năng phải làm gì, rồi dùng thử tự do trước, như người dùng thật. Sau đó nó lập một bảng kiểm với giá trị cụ thể: ngay tại từng ngưỡng, khi người khác làm, sau lần sửa thứ hai, sau khi bị từ chối. Cuối cùng bạn nhận được danh sách lỗi có đánh số. Bảng kiểm và một file test nằm lại trong `.qa/`, sửa xong thì chạy lại file đó. Khi nào cần test case viết ra giấy, file lỗi riêng hay báo cáo HTML thì bảo nó làm thêm.

## Luồng 5 · Giữ lại bài học

Trước khi đóng wave, script liệt kê những gì đã sai hoặc phải sửa. Agent viết mỗi chuyện thành một dòng "gặp tình huống này thì làm thế này", kèm nguồn, và lưu vào `lessons.md` của sản phẩm.

Các quy tắc đã duyệt được nhập vào **living spec**, bản mô tả sản phẩm luôn được cập nhật. Wave sau đọc cả hai trước khi bắt đầu. Xem thêm: [bài học được viết và loại bỏ thế nào (tiếng Anh)](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/steps.md#4-lessons-what-a-wave-learns-and-how-the-next-one-uses-it).

## Nên biết trước khi dùng

- **Script không biết điều viết ra có đúng hay không.** Nó chỉ kiểm hình thức và nguồn. Nội dung đúng hay sai là do reviewer xét, và cuối cùng vẫn cần có người dùng thử.
- **Agent team là tính năng thử nghiệm của Claude Code.** Khi cài, installer hỏi một lần có bật không (`npx feature-wave --teams` thì bật luôn); `npx feature-wave check` cho biết đang bật hay tắt. Không đặt thì builder và Test Engineer chạy như subagent thường, lead chuyển tin nhắn giúp.
- **Skill không chặn được người khác tự merge.** Hãy bật bảo vệ nhánh trên máy chủ Git cho repo intent, để chỉ PO merge được.
- **Chưa có nhiều số liệu cho thấy bộ skill hiệu quả đến đâu.** Chúng tôi đã đo gì và chưa đo gì: [các hạn chế đã biết (tiếng Anh)](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/background.md#known-limits).

## Đọc thêm

Các trang này viết bằng tiếng Anh.

- [Steps](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/steps.md): từng bước, đọc và ghi file nào
- [Checks](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/checks.md): những gì được kiểm và kiểm thế nào
- [Install](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/install.md): nâng cấp, gỡ bỏ, build từ mã nguồn
- [Background](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/docs/guide/background.md): hạn chế, nguồn tham khảo, ghi chú phát triển
- [Workflow reference](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/REFERENCE.md): lỗi, cách sửa và ngoại lệ
- [Contributing](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/CONTRIBUTING.md): báo lỗi, gửi pull request (viết tiếng Việt cũng được)

## Giấy phép

MIT, xem [LICENSE](https://github.com/0xsyncroot/sdlc-native-wave/blob/main/LICENSE). Bộ control mặc định kèm font Geist (SIL OFL 1.1) và icon của Lucide (ISC). Giấy phép của chúng nằm cạnh các file đó.
