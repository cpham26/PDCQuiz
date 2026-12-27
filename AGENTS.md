# Hướng dẫn làm việc với PDC Quiz

## Thanh nổi · PDC 1.0

Khi chỉnh giao diện, đối chiếu `../design-system/README.md`, `../design-system/tokens.json` và `../design-system/review.md` nếu có trong bộ dự án. Logo và tên ở trái, thanh điều hướng nổi có thấu kính chọn ở giữa, nút phụ ở phải. Dùng chất liệu kính cho tất cả bề mặt do app vẽ, kể cả bảng, nút, danh sách, ô nhập và hộp thoại. Ưu tiên quy chuẩn này thay cho giới hạn cũ về phạm vi phủ kính. Vùng đọc dùng kính đậm, không làm mờ nội dung. Tôn trọng giảm chuyển động, giảm trong suốt và tương phản cao. Dùng nền riêng cho PDC Quiz, không phụ thuộc thư mục cha khi chạy.

## Tự dọn sau mỗi lượt làm việc

Nếu đã tạo tệp tạm hoặc bản dựng, hãy tự dọn phần có thể tạo lại sau khi kiểm tra kết quả, kể cả khi không phát hành. Dùng công cụ và quy tắc dọn của dự án bên dưới. Xác minh đường dẫn và nguồn gốc, bỏ qua liên kết, tệp đang dùng hoặc chưa xác định. Chỉ dọn bản dựng đã đối chiếu với biên nhận và không được dùng để xem trước. Giữ dữ liệu đề, cấu hình riêng, thư viện phụ thuộc và gói web hiện hành. Kiểm tra lại sau khi dọn và báo nếu còn tệp tạm đáng kể.

## Giới hạn dự án

- Chỉ làm việc trong thư mục **PDC Quiz** đã xác minh có `package.json` với tên `pdcquiz`. Giữ nguyên thư mục cha PDCApp, ứng dụng khác, lịch sử Git và thay đổi của người dùng.
- Đây là ứng dụng Web/PWA thuần HTML, CSS, JavaScript. Giữ `index.html`, `manifest.json` và `sw.js` ở gốc, hỗ trợ mở trực tiếp và chạy trên HTTPS hoặc localhost. Không cần EXE, driver, firmware, gói di động riêng hoặc thư mục dữ liệu cục bộ.
- Không thay đổi giao diện, dữ liệu, thuật toán chấm, trình phân tích đề hoặc nhà cung cấp AI ngoài yêu cầu. Chỉ push, công bố, triển khai trực tuyến hay cài trên thiết bị khi người dùng cho phép rõ ràng.

## Cấu trúc và tương thích

- `src/appearance.js` chạy trước lần vẽ đầu tiên. Các tệp JS còn lại là script cổ điển dùng chung phạm vi toàn cục. Thứ tự trong `tools/site.cjs` cũng là thứ tự ghép mã trong gói. Chú ý các hàm dùng từ HTML và hai trình xử lý DOMContentLoaded.
- `src/styles/` chứa CSS theo thứ tự hiện có, `assets/` chứa SVG và PNG. `vendor/` giữ JSZip, PDF.js, worker cùng thông báo giấy phép. Đổi thư viện phải kiểm tra nguồn gốc, giấy phép, nhập/xuất Word và PDF, kể cả ngoại tuyến.
- Đổi tài nguyên phải cập nhật danh sách cho phép ở `tools/site.cjs` và đường dẫn trong mã. Chạy `npm run sync` để sinh lại các khối script, precache và phiên bản. Kiểm tra cả bản mở từ mã nguồn và bản phát hành.
- Giữ nguyên origin, khóa `pdcquiz_*`, khả năng đọc dữ liệu cũ `novaquiz_*` và `eduquiz_*`. Không dùng dữ liệu thật, hồ sơ trình duyệt thật, khóa API, chứng chỉ hoặc sao lưu của người dùng để thử. Chỉ dọn cache ứng dụng sau khi cache mới đã cài thành công.
- Tài liệu hỗ trợ ở `docs/`. Giữ tệp Word kiểm thử, hai bộ mô phỏng AI, `package-lock.json`, thông báo bản quyền và `CHANGELOG.md`.

## Giao diện và nhận diện PDC

- Tên chính thức là **PDC Quiz**, đúng một dấu cách. Khi đặt chữ cạnh logo, ưu tiên chữ PDC đậm hơn chữ Quiz. Dùng tên này trong giao diện, tiêu đề, thông báo, tài liệu và gói `PDC Quiz <phiên bản> Web.zip`. Dự án nằm ở `PDCApp/PDC Quiz/`. Luôn xử lý đường dẫn có dấu và dấu cách bằng đối số riêng, URL tương đối được mã hóa và `-LiteralPath` trong PowerShell.
- Giữ `pdcquiz` cho npm, tên miền, định danh nội bộ, URL kho mã và khóa dữ liệu. Không đổi `./index.html` làm điểm khởi động PWA, phạm vi service worker hay tiền tố cache. Chỉ đọc tên cũ để xác minh bản dựng và gói cũ hoặc thử tương thích.
- Nguồn duy nhất là `assets/branding/PDC Quiz.svg`. Giữ hai thẻ, dấu tích, ba sắc nâu đồng `#DFAB77`, `#A66236`, `#62351E` và nền trung tính. Mặc định dùng nâu đồng cho người mới, giữ màu đã lưu, chế độ đen trắng và màu báo trạng thái.
- Khi sửa logo, chạy `npm run icons`, kiểm tra SVG đơn sắc, PNG gốc, biểu tượng cài đặt, vùng an toàn, favicon ở 16, 24, 32 và 48 px trên nền sáng và tối. Chạy `npm run sync` và kiểm tra nâng cấp cache bằng hồ sơ tạm. Giữ tệp nguồn 1024 px trong dự án, chỉ đóng gói các biểu tượng cần khi chạy.

- Đọc [PDC Design System](docs/design-system.md) trước khi sửa giao diện. Dùng biến chung trong `src/styles/glass.css` và tương tác trong `src/motion.js`. Phần đọc đề dùng kính đậm để dễ đọc và chuyển sang nền đặc khi cần hỗ trợ tiếp cận. Không thêm hoạt ảnh chạy khi nghỉ.
- Dùng tên trung tính hoặc tên riêng PDC. Không đưa tên thương hiệu tham khảo, tên hiệu ứng độc quyền, câu giới thiệu nguồn cảm hứng hay quảng cáo công nghệ giao diện vào sản phẩm. Áp dụng cho văn bản, hình ảnh, biến, hàm, lớp, chú thích, tên tệp, thư mục, hướng dẫn, nhật ký, báo cáo, thông tin phiên bản, gói và bộ cài. Giữ tên API, định danh nền tảng và thông báo giấy phép bắt buộc.
- Rà quy tắc trên ở mã nguồn và gói trước khi bàn giao. Nếu thêm tương tác, kiểm tra bàn phím, đóng ngoài, Esc, trả tiêu điểm, nhấn nhanh, giảm chuyển động, giảm trong suốt, tương phản cao và ngoại tuyến. Dùng đề giả để chụp ảnh trong `docs/images/`. Không đưa dữ liệu học tập vào gói.
- Cập nhật ảnh, tài liệu và kiểm thử khi thay đổi hành vi. Kiểm tra cả màn hình nhỏ, nằm ngang, máy tính bảng, máy tính, tên đề dài và các bảng màu. Giữ độ chính xác của đồng hồ, tiến độ và kết quả độc lập với chuyển động.

## Kính và chuyển động

- Dùng `src/optics.js` và `src/styles/material.css` cho các bề mặt mới. Dùng lại nhịp vẽ trong `PdcGlass`. Vùng chọn nằm sau chữ và biểu tượng. Chỉ lấy mẫu nền của ứng dụng trong phạm vi điều khiển. Không khúc xạ nội dung đề và đáp án.
- Tạo bản đồ khúc xạ theo hình dạng, chờ giải mã xong rồi mới dùng. Cập nhật kích thước khi bố cục đổi. Không đọc lại màn hình, tạo ảnh hay đo bố cục từng khung hình. Giữ vùng bấm cố định và dừng cập nhật khi nghỉ hoặc ẩn.
- Kiểm tra lúc bắt đầu kéo, chuyển quyền nhận chạm từ nút con, hủy thao tác, đảo hướng, thay đổi kích thước, bật giảm chuyển động giữa chừng và khung cuối khi đóng menu. Đo trên ZIP bằng `node tests/web-stress.cjs` và `node tests/web-stress.cjs --glass`. Đối chiếu nhiều khung hình. Phân biệt kết quả mô phỏng với thiết bị thật.

## Lưu đề và dữ liệu ảnh

- Đợi `libraryReady` trước khi đọc đề. Thay bản ghi đã sửa bằng đối tượng mới. Giữ chỉ mục thứ tự, phiên bản và thay đổi bản ghi trong cùng giao dịch. Chỉ cập nhật giao diện sau `oncomplete`. Không xóa chỉ mục rỗng hoặc nhập lại dữ liệu cũ khi đọc IndexedDB lỗi.
- Chạy thử với hồ sơ tạm, đề vượt hạn mức lưu chuỗi, ảnh trong đề và sổ câu sai, hủy giao dịch, thẻ cũ và tải JSON. Giữ nguyên ảnh. Không đưa đề thật vào kiểm thử.

## Kiểm soát chất lượng và hiệu năng

- Ghi bước tái hiện, dữ liệu giả và mức độ trước khi sửa. Xử lý P0 (sai kết quả, treo, mất dữ liệu) trước P1 (nhấp nháy, chậm, lỗi tương tác), P2 (bố cục, trải nghiệm) và P3 (chi tiết). Kiểm thử lại đúng tình huống, luồng liên quan và bổ sung kiểm thử tự động khi có thể.
- Đo cùng kịch bản trên gói web trước và sau khi sửa. Ghi kích thước cửa sổ, tỷ lệ điểm ảnh, số mẫu, p95, p99, cực đại, số khoảng khung hình trễ và thời gian xử lý. Tách số đo của bộ dựng trang, tiến trình đồ họa và thiết bị vật lý. Nêu rõ mô phỏng và giới hạn đo.
- Giữ ổn định nút, tiêu điểm, con trỏ và vị trí cuộn. Tách đọc và ghi bố cục. Đo trước khi tạo thêm lớp làm mờ hoặc làm mới danh sách dài. Thử đảo hướng, đóng rồi mở, đổi màu, thu hẹp cửa sổ và chuyển nền trong lúc đang chuyển động. Kiểm tra nhiều khung hình.
- Mỗi hiệu ứng chỉ có một chủ sở hữu. Dùng thời gian đơn điệu, kết thúc chính xác, dừng vẽ khi nghỉ hoặc ẩn. Không chèn thời gian chờ, phủ màn hình, hạ chất lượng hoặc tắt kiểm thử để giấu lỗi. Đánh giá đồng hồ, điểm và tiến độ độc lập với nhịp vẽ.
- Kiểm tra quyền sở hữu của kết quả bất đồng bộ trước khi ghi. Hủy tác vụ cũ, giải phóng tài liệu, bộ hẹn giờ và trình xử lý khi kết thúc. Thử bộ nhớ bị chặn, hết dung lượng và bản ghi hỏng. Tôn trọng bản gốc, cảnh báo nếu không lưu được.
- Dùng hồ sơ tạm cho các vòng thử tải, kiểm tra cả lúc nghỉ sau mỗi nhóm. Theo dõi bộ nhớ, số phần tử, sự kiện, luồng và tài nguyên có thể đo. Kiểm tra ngoại tuyến, mở lại, kết nối lại và cache đúng phiên bản. Chỉ kết luận trong phạm vi đã đo.

## Quy trình bắt buộc

1. Kiểm tra `git status --short --branch`, đọc README và [quy trình phát hành](docs/release.md). Chuẩn bị Node.js từ 20, npm, Chrome hoặc Edge và chạy `npm ci --ignore-scripts` khi cần.
2. Dùng SemVer từ `package.json`. Tăng tối đa một lần mỗi đợt phát hành, cập nhật lock, chạy `npm run sync`, ghi thay đổi trong CHANGELOG. Không sửa ZIP hay tệp sinh tự động để thay phiên bản.
3. Chạy `npm test`, `npm run test:web`, `npm run build` và `git diff --check`. Nếu thay đổi hiển thị, so sánh giao diện trên điện thoại và máy tính.
4. Khi được giao phát hành, chạy `npm run release`. Lệnh này chỉ triển khai gói vào `releases/web/` trên máy. Không gửi nội dung lên dịch vụ ngoài.
5. **Chỉ giữ bản phát hành mới nhất của từng ứng dụng, nền tảng, kiến trúc và loại gói.** Với PDC Quiz, chỉ dọn ZIP web cũ và SHA-256 đi cùng sau khi bản mới qua kiểm thử, xác minh nội dung, chạy được trước và sau triển khai. Xác nhận tên, dấu nhận diện, manifest và checksum. Không suy đoán bằng ngày sửa hoặc đuôi tệp. Không giữ thư mục tích lũy bản cũ. Giữ gói đang dùng nếu có lỗi.
6. Từ chối liên kết, đường dẫn ngoài phạm vi, tệp không nhận diện và tệp bị khóa. Không ép ghi đè, không dừng tiến trình của người dùng để dọn tệp. Xem trước bằng `npm run clean`. Chỉ áp dụng `npm run clean -- --apply` cho build đã xác thực. Dọn các tệp tạm do lần làm việc tạo ra, kiểm tra lại Git và báo những gì chưa xác minh.

## Đồng bộ đề

- Đọc [cấu hình](docs/sync.md). Giữ API và dữ liệu tài khoản ngoài bộ nhớ đệm, thư viện máy và ZIP. Chỉ máy chủ xác định chủ đề từ phiên. Không ghi log nội dung, token hay cookie.
- Chạy `node tests/cloud.cjs` với kho, khóa và tài khoản giả khi sửa đồng bộ. Kiểm tra cả quyền truy cập, hạn mức và xung đột.
