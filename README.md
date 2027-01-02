# PDC Quiz v1.1.6

<img src="assets/branding/PDC%20Quiz.png" alt="PDC Quiz" width="104" height="104">

[Mở PDC Quiz trên web](https://pdcquiz.vercel.app/)

**Bản 1.0.0 của bộ PDC** kế tiếp 4.20.0. Tải lại trong cùng thẻ để tiếp tục bài đang làm hoặc đề đang soạn của thư viện máy. Xem [giới hạn khôi phục](docs/usage.md#tiếp-tục-sau-khi-tải-lại) và [kết quả kiểm thử](docs/quality-1.0.0.md).

PDC Quiz giúp bạn tạo đề trắc nghiệm từ văn bản, Word hoặc PDF, luyện tập và theo dõi kết quả ngay trong trình duyệt. Ứng dụng dùng HTML, CSS và JavaScript thuần. Thư viện đề và lịch sử làm bài được lưu trên thiết bị.

**Chuyển thư viện sang tên miền mới** bằng cách mở [trang cũ](https://web-thi-trac-nghiem-omega.vercel.app/) trong trình duyệt đã lưu đề, chọn **… → Sao lưu thư viện**, rồi chọn **… → Khôi phục từ JSON** trên [trang mới](https://pdcquiz.vercel.app/). Tệp JSON chỉ chứa thư viện đề. Lịch sử, ghi chú và cài đặt vẫn ở trình duyệt trên tên miền cũ.

![Thư viện PDC Quiz với dữ liệu minh họa](docs/images/library.png)

[Ảnh trước và sau khi cập nhật](docs/ui-review.md) · [Quy chuẩn giao diện](docs/design-system.md)

[Quyền riêng tư](https://pdcquiz.vercel.app/privacy.html)

## Tài khoản

Mở **Cài đặt → Tài khoản** để đăng nhập Google. Khi đã đăng nhập, chọn ảnh hoặc chữ cái tại cùng vị trí để đồng bộ và đăng xuất. Bạn vẫn có thể mở tài khoản qua menu **…** của Thư viện.

Trình duyệt giữ đăng nhập khi tải lại trang hoặc mở lại trình duyệt. Việc mở ứng dụng không tự gửi đề. Trên máy dùng chung, hãy **Đăng xuất** khi có mạng và kiểm tra biểu tượng đã trở về hình người. Đóng tab không đăng xuất. Xóa cookie, sử dụng cửa sổ riêng tư, hết hạn hoặc thu hồi phiên có thể khiến bạn phải đăng nhập lại. Phiên cũ của bản 4.10.0 sẽ hết hạn như trước, bạn cần đăng nhập lại một lần để dùng phiên dài hạn.

## Đề công khai và quyền xem

- **Thư viện đề thi** hiển thị đề của bạn trước, tiếp theo là đề công khai của mọi người. Đề trên máy và thư viện tài khoản vẫn tách riêng. Nếu bạn đã mở thư viện tài khoản, đề bạn công khai chỉ xuất hiện một lần. Đề khác cùng tên vẫn được giữ.
- Chọn thẻ **Công khai** của người khác hoặc bấm **Xem đề** để xem câu hỏi, ảnh, đáp án, làm bài hoặc sao chép liên kết. Khách không cần đăng nhập. Những thẻ này chỉ xuất hiện khi có mạng, không tham gia sao lưu, đồng bộ hay thống kê cá nhân.
- Số cạnh tiêu đề đếm các thẻ đã tải phù hợp với bộ lọc. Cuộn xuống cuối để nhận thêm đề hoặc bấm **Xem thêm**. Tìm kiếm và lọc môn tự kiểm tra thêm một số trang. Bấm **Tìm tiếp** nếu vẫn còn trang chưa kiểm tra. Khi mất mạng, bạn vẫn có thể học với đề trên máy.
- Trong **Cài đặt**, ảnh tròn hoặc chữ viết tắt mở tài khoản. Khi gửi đề từ máy, đánh dấu từng đề rồi chọn **Riêng tư** hoặc **Công khai**. Khi lưu vào tài khoản, kiểm tra lại quyền trước khi xác nhận. Tối đa 12 đề công khai mỗi tài khoản. Đề cũ và đề mới mặc định riêng tư.
- Khi gửi lại đề giống hệt, chọn **Công khai** và xác nhận để đăng đề. Lựa chọn mặc định giữ các liên kết đang có. Để thu hồi hoặc sao chép liên kết, mở **… → Quyền riêng tư và liên kết** trên thẻ đề trong thư viện tài khoản.
- Đề công khai có thể được bất kỳ ai đọc và sao chép, gồm cả ảnh và đáp án. Chuyển lại thành riêng tư hoặc xóa để ngăn lượt mở mới. Đăng lại tạo liên kết khác. Các bản sao đã tải và liên kết nhúng từ thư viện trên máy không thể thu hồi.

## Đồng bộ tùy chọn

Xem [hướng dẫn dùng và cấu hình đồng bộ](docs/sync.md). Thư viện trên máy vẫn dùng được ngoại tuyến. Chạy `npm ci --ignore-scripts` trước khi kiểm thử để cài cả thư viện máy chủ. ZIP chỉ chứa phần web tĩnh.

## Yêu cầu và khởi chạy

Dùng trình duyệt hiện đại có JavaScript và bộ nhớ trang web. Bạn có thể mở trực tiếp [index.html](./index.html) để dùng thử. Giữ nguyên cấu trúc thư mục đi kèm. Xem [hướng dẫn sử dụng](docs/usage.md) cho bản ZIP.

Để cài PWA và dùng ngoại tuyến, mở qua HTTPS hoặc máy chủ cục bộ. Với Node.js 20 trở lên và npm, chạy `npm start` từ thư mục `PDC Quiz` rồi truy cập [localhost trên cổng 3000](http://localhost:3000). Khởi động lại máy chủ sau khi sửa mã. Khi dùng Python, có thể chạy `python -m http.server 3000 --bind 127.0.0.1` trong thư mục đã giải nén. Có thể dùng `npx serve -l 3000` cho cùng thư mục.

## Vị trí lưu dữ liệu

Trình duyệt lưu từng đề và từng mục sổ câu sai trong IndexedDB. Lịch sử, ghi chú và tùy chọn vẫn nằm trong `localStorage` theo từng địa chỉ. Cache Storage giữ các tệp cần để chạy PWA. Thư mục dự án không chứa dữ liệu học tập. Hãy mở lại cùng trình duyệt, giao thức, tên miền và cổng. Với tệp mở trực tiếp, đổi đường dẫn có thể khiến trình duyệt dùng vùng lưu trữ khác.

Khi mở trực tiếp bằng `file://`, trình duyệt có thể tách dữ liệu theo đường dẫn. Hãy sao lưu thư viện trước khi di chuyển tệp. Cập nhật PWA trên cùng địa chỉ để giữ thư viện và lịch sử.

Từ bản 4.4.4, PDC Quiz tự chuyển dữ liệu cũ trên cùng địa chỉ. Trước khi đổi máy hoặc xóa dữ liệu trang, hãy xuất thư viện đề thành JSON. Bản sao lưu JSON cũ vẫn dùng được. Khi ngoại tuyến, công thức có thể hiện dạng văn bản.

Nếu từng lưu khóa API cá nhân, khóa đó có thể vẫn còn trong trình duyệt. Từ bản 4.14.0, PDC Quiz không đọc, dùng hoặc gửi khóa cá nhân.

Thư viện mới bắt đầu trống. Khi nâng cấp, ứng dụng chỉ gỡ ba đề mẫu còn nguyên nội dung. Các đề đã chỉnh sửa vẫn được giữ lại.

## Tạo và kiểm tra đề

1. Chọn **Tạo đề** trong Thư viện để soạn từng câu hoặc dán văn bản. Chọn **Tải đề lên** để nhập tệp Word (`.docx`) hoặc PDF (`.pdf`).
2. Mở **Cần kiểm tra** để xem số câu, dòng và nguyên nhân lỗi. Bấm **Sửa** để đến đúng dòng trong ô nhập. Danh sách cập nhật khi bạn sửa nội dung.
3. Kiểm tra mỗi câu có nội dung, ít nhất hai phương án và đúng một đáp án. Bạn có thể lưu từ cả hai thẻ chỉnh sửa. Nếu trình duyệt hết dung lượng, bản nháp vẫn ở trên màn hình. Chọn **Tải bản JSON** trước khi đóng thẻ. Xem [kiểm tra lưu đề và nhập Word](docs/storage-4.7.0.md).

| Nguồn | Cách nhận diện |
| --- | --- |
| Văn bản | Dùng `*A.` trước phương án đúng hoặc ghi `Đáp án: A` hay `Key: A` cuối câu. Thêm lời giải bằng `Giải thích: ...`. |
| Word | Ứng dụng tách phương án trên cùng dòng hoặc trong bảng, trích xuất hình minh họa và dùng màu chữ, màu nền, gạch chân để nhận diện đáp án. |
| PDF | Ứng dụng hỗ trợ bố cục hai cột và bảng đáp án cuối tài liệu. Hãy đối chiếu thứ tự câu và đáp án trong phần xem trước. |

**Trộn từ thư viện** dùng các câu hợp lệ trong đề đã lưu và hoạt động ngoại tuyến. Để trống chủ đề nếu muốn chọn từ tất cả các môn.

**AI dùng chung** hỗ trợ tạo đề theo chủ đề, rà soát câu hỏi, đọc ảnh và giải thích câu sai. Tất cả tính năng AI dùng [cấu hình do quản trị viên đặt](docs/management.md), cần đăng nhập, có kết nối mạng và còn lượt sử dụng. Với đề nhập sẵn, bạn có thể xem lại và hoàn tác từng câu đã được bộ lọc sửa.

Mở **Cài đặt → Trợ lý AI** từ mọi màn hình. Đăng nhập để hỏi đáp, dịch, tóm tắt tài liệu và tiếp tục hội thoại trên thiết bị khác. Dùng **Trò chuyện mới** để bắt đầu riêng, **Lịch sử** để mở hoặc xóa hội thoại, **Chat tạm** để không lưu phần hỏi đáp vào tài khoản. Tệp gốc chỉ ở trong trang. Khách có thể mở **Hướng dẫn** bên dưới Thư viện ngay cả khi ngoại tuyến. Xem [định dạng tệp và cách dùng](docs/usage.md#trợ-lý-pdc-quiz).

Bật **Thao tác** trong trợ lý để tìm đề, chuẩn bị bài thi, tạo bản nháp từ tệp hoặc chỉnh câu hỏi. Ví dụ, nhập “Thi thử đề Đại số 45 phút, đảo câu và đáp án”. Xem [các lệnh theo màn hình và cách duyệt thao tác](docs/usage.md#điều-khiển-pdc-quiz).

![Điều khiển trong Trợ lý AI với tài khoản mô phỏng](docs/images/quiz-actions.png)

## Làm bài và xem kết quả

| Chế độ | Cách sử dụng |
| --- | --- |
| Ôn tập | Xem đáp án và lời giải ngay sau khi chọn. Có thể tự động chuyển câu sau 0,5 giây hoặc làm lại từ đầu. |
| Thi thử | Theo dõi thời gian còn lại và đánh dấu câu cần xem lại. Bài tự nộp khi hết giờ. |
| Flashcard | Lật thẻ để xem đáp án rồi chọn **Cần ôn lại** hoặc **Đã thuộc**. |
| Sinh tồn | Bắt đầu với 3 mạng và 15 giây mỗi câu. Trả lời đúng được cộng 5 giây. |

Sau khi nộp bài, bạn có thể xem điểm trên thang 10, tỷ lệ đúng và biểu đồ tiến độ. Câu bỏ trống được thống kê riêng. Sổ tay câu sai và nút làm lại câu sai chỉ lấy các câu bạn đã trả lời sai.

## Thư viện và chia sẻ

- Tìm theo tên, mô tả hoặc môn học, kể cả khi gõ không dấu. Chọn **Dạng lưới** hoặc **Danh sách** cạnh bộ lọc. PDC Quiz ghi nhớ lựa chọn trên thiết bị. Mở **…** cạnh bộ lọc để sao lưu, khôi phục, xem phím tắt hoặc xóa thư viện.
- Mở **…** trên từng thẻ đề để chia sẻ, trộn mã, xuất hoặc xóa đề. Bạn cũng có thể xuất Word hoặc in đề.
- **Liên kết chia sẻ có cả đáp án và lời giải.** Nếu cần gửi kèm ảnh nhúng, hãy xuất JSON.

## Giao diện

PDC Quiz mặc định dùng tiếng Việt. Bấm hoặc kéo đến **Cài đặt** ở cuối thanh điều hướng (bánh răng ở góc phải khi thanh này ẩn), vào **Ngôn ngữ** và chọn **English** để đổi sang tiếng Anh. Chọn **Settings → Language → Tiếng Việt** để đổi lại. Không cần đăng nhập. Trình duyệt ghi nhớ lựa chọn trên máy, kể cả khi dùng ngoại tuyến. Nếu trình duyệt chặn lưu, lựa chọn chỉ có hiệu lực trên trang đang mở.

Ngôn ngữ hiển thị không thay đổi đề đã lưu, tên môn, đáp án, ghi chú, lịch sử hoặc tin nhắn. Mở **Quyền riêng tư** từ thư viện hoặc cửa sổ tài khoản để đọc chính sách theo ngôn ngữ đang dùng. [Xem ảnh và kết quả kiểm tra](docs/language-qa.md).

Mở **Cài đặt**. Chọn **Hệ thống**, **Sáng** hoặc **Tối** độc lập với **Có màu** hoặc **Đen trắng**. Ảnh trong đề giữ nguyên màu gốc.

Màu mặc định là nâu đồng (`#A66236`). Màu đã lưu được giữ khi nâng cấp. Chọn một trong chín màu, dùng bộ chọn màu hoặc nhập mã HEX. Kéo **Độ đậm màu** và **Độ trong suốt** để xem thay đổi. Bật **Giảm độ trong suốt** để dùng nền đặc, hoặc **Giảm chuyển động** để chuyển mục ngay. **Đặt lại** khôi phục chế độ theo hệ thống, nâu đồng `#A66236`, độ đậm 50% và độ trong suốt 35%. Chọn **Xong** để đóng.

[Thanh nổi](docs/design-system.md) · [Giao diện tối](docs/images/compact.png) · [Làm bài](docs/images/runner.png) · [Xem bảng tùy chỉnh](docs/images/appearance.png) · [Thư viện trên điện thoại](docs/images/phone.png) · [Đen trắng](docs/images/mono.png)

Trong **Cài đặt**, chọn **Hướng dẫn** để tra cứu cách dùng, **Âm thanh** để bật hoặc tắt hiệu ứng, **Toàn màn hình** để đổi chế độ trên trình duyệt có hỗ trợ.

## Phím tắt

| Phím | Thao tác |
| --- | --- |
| `A` – `D` hoặc `1` – `4` | Chọn phương án trắc nghiệm |
| `←` hoặc `J` / `→` hoặc `K` | Về câu trước / sang câu tiếp theo |
| Phím cách | Lật Flashcard |
| `1` / `2` khi học Flashcard | Cần ôn lại / Đã thuộc |
| `F` | Đặt hoặc bỏ cờ đánh dấu |
| `Z` | Bật hoặc tắt chế độ tập trung |
| `S` | Bật hoặc tắt âm thanh |
| `T` | Đổi sáng và tối |
| `?` / `Esc` | Mở bảng phím tắt / đóng hộp thoại |

## Cấu trúc dự án

| Vị trí | Nội dung |
| --- | --- |
| `index.html`, `manifest.json`, `sw.js` | Điểm vào, cấu hình cài PWA và bộ nhớ đệm |
| `src/locale.js` | Nhãn giao diện, câu có biến và lựa chọn ngôn ngữ trên máy |
| `src/`, `src/styles/` | Mã JavaScript theo chức năng và các lớp CSS |
| `assets/` | Hình minh họa và [bộ nhận diện](assets/branding/) của PDC Quiz |
| `vendor/` | JSZip, PDF.js, worker PDF và [thông báo giấy phép](vendor/NOTICE.txt) |
| `docs/` | Hướng dẫn sử dụng, quy chuẩn giao diện, ảnh và phát hành |
| `tools/` | Phục vụ cục bộ, đồng bộ, build, kiểm thử và tạo gói |
| `tests/` | Kiểm thử ứng dụng, AI, phát hành và tệp Word chuẩn |
| `.artifacts/` | Đầu ra tạm, có thể tái tạo |
| `releases/web/` | ZIP web hiện hành và SHA-256 cục bộ |

## Phát triển và kiểm thử

Xem [kiểm tra Cài đặt 1.1.5](docs/settings-1.1.5.md), [kiểm tra hai ngôn ngữ 1.1.3](docs/language-qa.md) và [kết quả rà soát 4.20.0](docs/quality-4.20.0.md) để biết các tình huống đã kiểm tra, số đo trên gói web và giới hạn thử nghiệm.

Cài Node.js từ 20, npm và Chrome. Có thể dùng Edge bằng cách đặt `$env:PDC_BROWSER = "msedge"` trong PowerShell. Tại thư mục dự án, chạy `npm ci --ignore-scripts` để chuẩn bị thư viện kiểm thử theo `package-lock.json`. Kiểm thử dùng dữ liệu giả và hồ sơ trình duyệt tạm, không cần khóa API.

| Lệnh | Mục đích |
| --- | --- |
| `npm start` | Phục vụ ứng dụng tại máy, chỉ mở những tệp trong danh sách cho phép |
| `npm run icons` | Tạo lại PNG và SVG đơn sắc từ `assets/branding/PDC Quiz.svg` |
| `npm run sync` | Đồng bộ chỉ mục HTML, manifest, phiên bản và cache từ cấu hình |
| `npm test` | Kiểm thử ứng dụng, nhập/xuất, lưu trữ, AI giả lập và chính sách phát hành |
| `npm run test:web` | Mở trực tiếp, thử Chrome hoặc Edge, kiểm tra PWA và ngoại tuyến |
| `npm run build` | Dựng trang tĩnh tại `.artifacts/web/` |
| `npm run release` | Build, kiểm thử, đóng ZIP, xác minh, triển khai cục bộ và dọn gói web cũ |
| `npm run clean` | Xem trước tệp có thể dọn |
| `npm run clean -- --apply` | Dọn build đã kiểm tra theo biên nhận |

Nếu môi trường chỉ có Node.js, dùng `node tools/serve.cjs`, `node tools/test.cjs`, `node tools/build.cjs` và `node tools/clean.cjs`. Có thể dùng `node tools/branding.cjs`, `node tools/web.cjs` và `node tools/release.cjs` khi môi trường Node đã kèm `playwright-core` và máy có Chrome hoặc Edge. Ưu tiên `npm ci --ignore-scripts` để dùng đúng phiên bản đã khóa.

Sau khi tạo ZIP cục bộ, chạy `node tests/web-stress.cjs` để kiểm tra thư viện lớn và làm bài. Thêm `--glass` để đo riêng vùng chọn, phản sáng và menu trên cùng gói.

## Phiên bản và phát hành

Phiên bản web duy nhất nằm trong `package.json`, theo SemVer. Tăng PATCH cho sửa lỗi nhỏ, MINOR cho tính năng lớn, MAJOR cho thay đổi lớn hoặc mất tương thích. Tăng một lần mỗi đợt và cập nhật [lịch sử thay đổi](CHANGELOG.md).

Chạy `npm run release` để nhận `releases/web/PDC Quiz <phiên bản> Web.zip` và tệp `.zip.sha256`. Chỉ xóa các gói web cũ đã nhận diện sau khi bản mới hoạt động đúng. Cấu hình Vercel dùng thư mục build web. Quy trình trên máy không xuất bản ra Internet.

Đọc [quy trình phát hành](docs/release.md) và [quy ước bảo trì](AGENTS.md) trước khi thay đổi cấu trúc hay thư viện.
