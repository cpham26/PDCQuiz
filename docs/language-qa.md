# PDC Quiz 1.1.3 · Kiểm tra tiếng Việt và tiếng Anh

## Giao diện

Ảnh minh họa dưới đây đã cập nhật theo [Cài đặt 1.1.4](settings-1.1.4.md). Kết quả đo ở cuối trang lưu theo phiên bản đã thử.

Mở **Cài đặt → Ngôn ngữ → English** hoặc **Settings → Language → Tiếng Việt** từ biểu tượng bánh răng. Không cần đăng nhập. [Bảng Cài đặt trên máy tính](images/appearance.png) · [Settings ở 320 px](images/language-settings-320.png). Tiếng Việt là mặc định. Nút có thể dùng bằng bàn phím. Khi trình duyệt không cho ghi `pdcquiz_language`, trang vẫn chuyển ngôn ngữ và báo rằng lựa chọn chỉ áp dụng cho trang đang mở.

| Giao diện | Tiếng Việt | English |
| --- | --- | --- |
| Sáng, máy tính | [1280 × 842](images/language-vi-1280.png) | [1280 × 842](images/language-en-1280.png) |
| Tối, màn hình hẹp | [390 × 844](images/language-vi-390.png) | [320 × 844](images/language-en-320.png) |

Các ảnh chụp dùng cùng một thư viện giả. Tên môn, tên đề và mô tả vẫn giữ ngôn ngữ ban đầu. Ngày hiển thị theo ngôn ngữ giao diện. Ở 320 px, ngày được viết gọn và nằm riêng trên trang thư viện. Hai nút làm bài có cùng chiều cao.

## Cách kiểm tra

- `node --test tests/locale-keys.cjs` kiểm tra khóa trùng, số thứ tự của biến, nội dung thay thế và bản dịch bị thiếu. `src/locale.js` có 1.399 mục. Chỉ dịch nhãn ban đầu và chuỗi giao diện do ứng dụng tạo. Không dò nội dung người dùng trong trang để dịch.
- `node tests/language.cjs` chạy trình duyệt tạm trên gói web ở 320, 390 và 1280 px. Thử VI → EN → VI, tải lại khi mất mạng, 18 mục hướng dẫn, mẫu nhập hai ngôn ngữ, báo thiếu đáp án, lưu và mở lại, lọc đề chưa phân môn, đề có tên giống nhãn, chấm bài và lịch sử. Thử từ chối lưu lựa chọn ngôn ngữ.
- Cũng trong bài thử trên, giả lập tài khoản và bảng quản trị, mô hình và số lượt. Giữ trình duyệt ngoại tuyến, giả lập trạng thái có kết nối trong trang để thử lệnh mẫu phân tích kết quả. Đổi tiếng khi thu nhỏ trợ lý, giữ tin nhắn và nháp. Chỉ đọc cấu hình giả một lần, không gọi mô hình.
- `node tests/privacy-language.cjs` kiểm tra hai đường dẫn từ thư viện và hộp thoại đăng nhập, tám phần của chính sách ở mỗi ngôn ngữ, đọc ngoại tuyến và quay lại thư viện.
- `node tests/cloud.cjs` dùng kho và tài khoản mô phỏng. Thử đổi tiếng khi đang ở thư viện tài khoản, kiểm tra nhãn quyền xem, tên nút và so sánh mã băm ảnh trước và sau.
- Nâng cấp từ ZIP 1.1.2 đã kiểm tra SHA-256 và CRC lên bộ tệp phát hành 1.1.3, cùng địa chỉ cục bộ. Ở 390 × 844, lưu một đề mẫu và chọn tiếng Anh. Khi service worker mới đã kích hoạt, chỉ còn `pdcquiz-cache-v1.1.3`. Ngắt mạng, tải lại, kiểm tra tiếng Anh và mở **Settings → Language → Tiếng Việt**. Sau mỗi lần tải lại, JSON của thư viện khớp nội dung trước nâng cấp.
- Ở 320, 390, 768, 844 và 1280 px, có thể mở Cài đặt bằng biểu tượng bánh răng mà chưa cần đăng nhập. Kiểm tra màn hình thấp 844 × 390 và chế độ tương phản cao ở 768 px. Tại 320, 390 và 1280 px, thử cả hai chiều đổi ngôn ngữ, đóng bằng Esc và trả tiêu điểm về bánh răng.
- Bài thử lịch sử ở bản 1.1.0 nâng cấp PWA trên cùng địa chỉ loopback. Đọc ZIP 1.0.0 đã kiểm tra SHA-256 và CRC, lưu đề giả, thay bộ tệp do máy chủ thử trả về bằng gói 1.1.0. Chờ sự kiện `controllerchange` và trạng thái `activated` trước khi ngắt mạng. Còn duy nhất `pdcquiz-cache-v1.1.0`. Mở lại, chuyển sang English rồi tải lại ngoại tuyến. Dữ liệu đề ở dạng JSON khớp bản trước nâng cấp.

## Phạm vi

Đổi ngôn ngữ giao diện trên thiết bị. Giữ nguyên nội dung đề, tên riêng, lời giải, hội thoại và thông báo do quản trị viên viết. Giữ cú pháp đánh dấu của trình nhập, định dạng Word để nhập lại, mã lệnh và giao thức AI. Ngôn ngữ câu trả lời do nội dung yêu cầu và mô hình quyết định. Không thử tài khoản hay dịch vụ thật, không cài PWA lên thiết bị.

## Bản phát hành 1.1.3

- Từ Thư viện với dữ liệu mẫu, ở 1.1.2 nút đổi tiếng luôn nằm cạnh ngày. Thay đổi bố cục P2 trong 1.1.3 đưa nút vào đầu bảng Cài đặt. Cảnh báo không lưu được hiện ngay dưới nút để hộp thoại không che thông báo. Đặt lại giao diện giữ nguyên ngôn ngữ.
- Các lệnh Node tương ứng với test, test:web, build và release đã đạt, gồm các bài thử kho dữ liệu, tài khoản và trợ lý mô phỏng. Đã chạy thêm `node tests/navigation-toast.cjs`. Hai lượt đầu bị Windows khóa tạm khi đổi tên thư mục kiểm thử. Đã chạy lại nguyên quy trình và cập nhật thao tác mở Cài đặt ở bài thử thư viện tài khoản.
- `PDC Quiz 1.1.3 Web.zip` chứa 28 tệp khớp với bản dựng, kích thước 1.396.278 byte, SHA-256 `b4df8aa2a0c665ca13dc748c0a8487691231b23ba9235683667550c2f68c3ccf`. ZIP có hướng dẫn dùng ngoại tuyến. Để tái tạo bản trước, dựng lại ở commit `a43c327` trong thư mục riêng.

### Đo trên ZIP trước và sau

Chạy `node tests/web-stress.cjs` với 180 đề mẫu, đề đầu có 300 câu. Chạy thêm `node tests/web-stress.cjs --glass` với 12 đề mẫu. Dùng Chrome 159.0.8154.113 ở 1360 × 848, tỷ lệ điểm ảnh 1. Mỗi kịch bản chạy một lần mỗi phiên bản. Đơn vị thời gian là ms. Các cột luồng chính, trình dựng và GPU là tổng thời gian xử lý từng nhóm. Cột trễ đếm khoảng giữa hai khung vượt 16,67 ms.

| Nhóm | Bản | Mẫu | p50 | p95 | p99 | Lớn nhất | Trễ | Luồng chính | Trình dựng | GPU |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Bố cục | 1.1.2 | 184 | 13,3 | 27,8 | 68,3 | 95,1 | 15 | 1932 | 2145 | 1305 |
| Bố cục | 1.1.3 | 197 | 13,3 | 15,1 | 66,7 | 78,5 | 8 | 1670 | 1928 | 1382 |
| Tìm kiếm | 1.1.2 | 114 | 13,3 | 15,4 | 53,5 | 80 | 5 | 422 | 538 | 239 |
| Tìm kiếm | 1.1.3 | 118 | 13,3 | 14,9 | 40 | 40,1 | 3 | 271 | 327 | 253 |
| Làm bài | 1.1.2 | 244 | 13,3 | 15,1 | 67,5 | 107,5 | 3 | 954 | 1254 | 2114 |
| Làm bài | 1.1.3 | 252 | 13,3 | 14,6 | 40,1 | 67,7 | 3 | 777 | 1130 | 2096 |
| Điều hướng | 1.1.2 | 236 | 13,3 | 15 | 26,7 | 39,9 | 4 | 1573 | 1805 | 1350 |
| Điều hướng | 1.1.3 | 239 | 13,3 | 14,4 | 15,7 | 26,7 | 2 | 1157 | 1383 | 1322 |
| Phản sáng | 1.1.2 | 229 | 13,4 | 15,1 | 15,8 | 80,3 | 1 | 977 | 1164 | 617 |
| Phản sáng | 1.1.3 | 229 | 13,3 | 14,6 | 15,2 | 66,8 | 1 | 718 | 902 | 504 |
| Menu | 1.1.2 | 240 | 13,3 | 15,4 | 41,3 | 185,6 | 5 | 435 | 691 | 1336 |
| Menu | 1.1.3 | 239 | 13,3 | 14,3 | 53,4 | 120 | 6 | 315 | 534 | 1284 |

Cả hai bản đều qua 20 vòng chuyển nền mô phỏng, đổi kích thước và 4 lần nối lại mạng. Không còn hoạt ảnh chạy khi nghỉ. Ở bài menu, p99 tăng từ 41,3 lên 53,4 ms, khung chậm nhất của bản mới mất 120 ms. Một lượt đo trên trình duyệt mô phỏng chưa đủ để xác định nguyên nhân. Chưa đo trên điện thoại thật.

## Kết quả phát hành 1.1.0

- Đạt 56/56 bài trong nhóm `node --test`. Các nhóm kiểm thử tích hợp về phục hồi, đồng bộ, quyền truy cập, mô phỏng nhà cung cấp, quản trị, lịch sử và điều khiển bằng trợ lý đều đạt. Đã chạy các lệnh Node tương ứng với `sync`, `test`, `test:web`, `build` và `release` trong package.json. Máy thử không có npm trong PATH.
- Kiểm tra mở trực tiếp và qua máy chủ cục bộ, Word, PDF, lưu trữ, mở lại khi mất mạng, làm bài và thẻ ghi nhớ. Word giả 94 câu giữ đủ 38 ảnh với cả hai trường hợp đủ đáp án và thiếu đáp án số 84. Mẫu Word có định dạng đoạn giữ 402 câu, 1.607 phương án, 402 đáp án và 184 ảnh sau khi lưu và mở lại.
- ZIP đã chạy kiểm tra trước và sau khi ghi vào thư mục phát hành. Cả 28 tệp khớp bản dựng, CRC và SHA-256 hợp lệ. Gói 1.0.0 và tệp băm đi kèm đã được công cụ phát hành kiểm tra và thay thế.
- `releases/web/PDC Quiz 1.1.0 Web.zip` có 1.395.322 byte. SHA-256 `6e079c00a014a404e234948b7c201c42b920b6de5b74b1c03dae7a44fe819df3`.

## Đo tải và chuyển động 1.0.0 và 1.1.0

Dùng `node tests/web-stress.cjs` và `node tests/web-stress.cjs --glass` trên ZIP web. Đo 1.0.0 trước khi thay gói bằng tùy chọn `--baseline=1.0.0`. Chạy cùng kịch bản trên 1.1.0 sau khi đặt gói. Trình duyệt Chrome ẩn, 1360 × 848, tỉ lệ điểm ảnh 1, giao diện sáng và bật chuyển động. Mỗi kịch bản chạy một lần cho mỗi phiên bản.

Các cột thời gian dùng mili giây. Nhịp khung hình lấy từ trang. Cột trễ đếm khoảng khung hình vượt 16,67 ms. Tác vụ là thời gian xử lý của trang. Kết xuất và GPU là thời gian CPU cộng dồn của từng nhóm tiến trình trong lượt đo, không phải thời gian phần cứng vẽ một khung.

| Thao tác | Bản | Khung | p95 | p99 | Tối đa | Trễ | Tác vụ | Kết xuất | GPU |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Bố cục | 1.0.0 | 213 | 13.6 | 26.6 | 26.7 | 3 | 873 | 1049 | 782 |
| Bố cục | 1.1.0 | 211 | 13.5 | 26.6 | 40 | 3 | 998 | 1204 | 923 |
| Tìm kiếm | 1.0.0 | 115 | 13.5 | 13.6 | 26.8 | 1 | 140 | 176 | 131 |
| Tìm kiếm | 1.1.0 | 116 | 13.5 | 13.5 | 26.7 | 1 | 152 | 189 | 142 |
| Làm bài | 1.0.0 | 259 | 13.5 | 13.8 | 26.7 | 2 | 458 | 700 | 1202 |
| Làm bài | 1.1.0 | 258 | 13.5 | 21.6 | 26.6 | 3 | 495 | 729 | 1204 |
| Điều hướng | 1.0.0 | 230 | 13.6 | 26.6 | 106.7 | 3 | 793 | 964 | 1480 |
| Điều hướng | 1.1.0 | 225 | 13.5 | 39.9 | 133.3 | 5 | 866 | 1049 | 1973 |
| Phản sáng | 1.0.0 | 232 | 13.5 | 13.6 | 26.7 | 1 | 470 | 578 | 362 |
| Phản sáng | 1.1.0 | 233 | 13.5 | 13.6 | 26.6 | 1 | 522 | 639 | 371 |
| Menu | 1.0.0 | 259 | 13.5 | 13.6 | 53.4 | 2 | 232 | 383 | 726 |
| Menu | 1.1.0 | 257 | 13.5 | 13.6 | 79.9 | 2 | 238 | 400 | 756 |

Hai bản đều qua 20 chu kỳ chuyển nền mô phỏng, đổi kích thước và 4 lần nối lại mạng trên máy thử. Trên 1.1.0, bài thử tổng hợp gồm 200 lần bấm menu, 100 lần đổi độ trong suốt và 30 lần đổi giao diện. Lúc nghỉ còn 0 hoạt ảnh đang chạy. Vẫn có một số khoảng khung hình trễ. Số đo phản ánh phiên chạy mô phỏng này, không đại diện cho thiết bị thật.

Ở lượt đo điều hướng, p95 gần như không đổi, p99 tăng từ 26,6 lên 39,9 ms và khoảng lâu nhất tăng từ 106,7 lên 133,3 ms. Một lần chạy trên mỗi bản chưa đủ để kết luận nguyên nhân. Chưa kiểm tra trên điện thoại vật lý.
