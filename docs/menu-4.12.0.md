# Lần mở menu thư viện đầu tiên · PDC Quiz 4.12.0

## Cách đo cục bộ

Lỗi cần kiểm tra ở mức P1. Cửa sổ thử từng có khoảng cách khung hình 160–186,7 ms trong lượt đóng mở menu. Phép đo cũ gộp nhiều lần bấm sau khi đã rê chuột và đổi mục, nên không tách được chi phí lần đầu.

- Đối chiếu SHA-256 của `releases/preview/PDC Quiz 4.12.0 Web.zip` với tệp đi kèm, rồi dùng `unpack` của `tools/package.cjs` đối chiếu 27 tệp với `site(true)`. Mã kiểm tra là `4d52324b43e28cc4894507333c541f7eb81a1aaf98664f8efcd7775239397a1a`.
- Mỗi lượt mở tiến trình trình duyệt ẩn mới, hồ sơ tạm, 1360 × 848, DPR 1, chủ đề sáng, giữ chuyển động và kính. Chỉ cho phép máy chủ thử trên 127.0.0.1. Chờ service worker kiểm soát trang, tạo 12 đề Toán giả (đề đầu 15 câu, các đề còn lại 4 câu), chuyển ngoại tuyến và tải lại từ bộ nhớ đệm. Chờ `libraryReady` và xác nhận 12 thẻ.
- Ghi thời gian từ `requestAnimationFrame` trong 450 ms. Ở nhánh mở sớm, bấm `[aria-controls="library-menu"]` bằng `click()` trên trang, đo 340 ms, bấm đóng và đo 260 ms. Ở nhánh đối chứng, giữ nguyên trang trong 600 ms. Đo thêm 1.300 ms không thao tác ở cả hai nhánh, rồi đo hai cặp mở và đóng theo cùng cách. Kiểm tra trạng thái ẩn, `aria-expanded`, tiêu điểm và số hoạt ảnh sau khi đóng.
- Tính p95, p99 theo hạng làm tròn lên của chênh lệch giữa hai khung liên tiếp. Ghi riêng thời gian chạy đồng bộ của lệnh bấm, thời gian tác vụ trang, CPU của tiến trình dựng trang và tiến trình đồ họa. Những thời gian này có thể chồng lấn. Khoảng cách khung hình trong trình duyệt ẩn không cho biết chính xác lúc điểm ảnh hiện trên màn hình vật lý.

## Kết quả đối chứng

Trình duyệt 159.0.8154.110, mức kính cao. Bốn tiến trình độc lập, theo thứ tự sớm, muộn, muộn, sớm. Đơn vị ms. Cột cuối lần lượt là tác vụ trang, CPU dựng trang và CPU đồ họa trong cả cửa sổ đo. Các hàng mở lại dưới đây là lần lặp ngay sau lần mở đầu tiên ở mỗi nhánh. Số mẫu nhỏ khiến p95 và p99 thường trùng cực đại. Đây là số đo từng lượt, không phải phân vị của nhiều người dùng.

| Lượt và thao tác | Khoảng đo | p95 | p99 | Đỉnh | Trên 16,67 | Bấm | Trang / dựng / đồ họa |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1 · Mở sớm | 15 | 93,6 | 93,6 | 93,6 | 3 | 6,9 | 20 / 30 / 1861 |
| 1 · Mở lại | 26 | 13,6 | 13,6 | 13,6 | 0 | 1,3 | 17 / 33 / 92 |
| 2 · Không bấm | 15 | 280,2 | 280,2 | 280,2 | 2 | — | 5 / 10 / 2649 |
| 2 · Đứng yên | 98 | 13,5 | 13,5 | 13,5 | 0 | — | 22 / 40 / 39 |
| 2 · Mở muộn | 15 | 120,3 | 120,3 | 120,3 | 3 | 6,1 | 18 / 28 / 388 |
| 2 · Mở lại | 26 | 13,5 | 13,5 | 13,5 | 0 | 2,3 | 19 / 35 / 70 |
| 3 · Không bấm | 46 | 13,5 | 13,5 | 13,5 | 0 | — | 11 / 18 / 11 |
| 3 · Đứng yên | 98 | 13,5 | 13,6 | 13,6 | 0 | — | 21 / 39 / 66 |
| 3 · Mở muộn | 16 | 106,7 | 106,7 | 106,7 | 3 | 7,3 | 19 / 27 / 348 |
| 3 · Mở lại | 26 | 13,5 | 13,5 | 13,5 | 0 | 1,5 | 23 / 41 / 146 |
| 4 · Mở sớm | 15 | 120,0 | 120,0 | 120,0 | 3 | 4,7 | 14 / 24 / 559 |
| 4 · Mở lại | 26 | 13,4 | 13,5 | 13,5 | 0 | 2,4 | 22 / 41 / 148 |

Hai lần mở lại tiếp theo ở lượt 1 và 4 đều có 26 khoảng đo, đỉnh 13,6 ms. Tổng cộng 0/156 khoảng trễ khi mở lại. Lần đóng đầu tiên có đỉnh 40–66,7 ms, đo riêng với lần mở. Cả bốn lượt kết thúc với 0 hoạt ảnh đang chạy.

Khoảng đầu trang đã có đỉnh 386,6 / 506,6 / 79,9 / 213,5 ms khi chưa thao tác. Không dùng thời gian chờ cố định để kết luận trang đã ổn định. Ở cả hai lượt mở muộn, 98 khoảng liên tiếp đều dưới 14 ms trước khi bấm. Khoảng trễ lớn nhất khi mở xuất hiện từ khoảng 53,3 ms sau khi bấm ở cả hai lượt.

## Kiểm tra dấu vết và quyết định

Lượt thứ năm dùng cùng nhánh mở muộn, đo riêng bằng CDP `Tracing.start` với các nhóm `toplevel,devtools.timeline,blink.user_timing,gpu,cc,viz,disabled-by-default-gpu.service`. Đặt `performance.mark` ngay trước lệnh bấm và so mốc với các sự kiện trong bộ nhớ. Thời gian đồng bộ là 8,2 ms. Khoảng khung hình dài nhất 106,5 ms bắt đầu ở mốc 53,3 ms. Luồng đồ họa ghi nhận bước hoàn tất dựng lớp dài 95,85 ms từ mốc 68,63 ms, trùng với tác vụ nền dài 101,2 ms từ mốc 63 ms. Mở lại có đỉnh 13,5 ms.

Có khựng riêng ở lần đầu mở menu sau khi tải trang đã ổn định. Đo được thời gian ở tiến trình đồ họa nhưng chưa cô lập được thuộc tính giao diện hay thao tác nào trong ứng dụng gây ra nó. Chưa có bản sửa được đối chứng. Giữ nguyên mã ứng dụng, hiệu ứng và gói thử. Không mở sẵn menu, trì hoãn thao tác hay giảm hiệu ứng. Không dùng hồ sơ, tài khoản hay thiết bị thật.

## Đối chứng riêng lớp kính menu thư viện

Bốn tiến trình mới theo thứ tự gốc, tĩnh, tĩnh, gốc. Dùng trình duyệt 159.0.8154.110 chạy ẩn, 1360 × 848, DPR 1, 12 đề giả, chủ đề sáng, mức kính cao. Sau khi tải lại ngoại tuyến và thấy 12 thẻ, đợi 2,25 giây **trong bài đo** rồi bấm hai lần mở và hai lần đóng xen kẽ. Đo 340 ms khi mở và 260 ms khi đóng. Dùng ZIP 4.12.0 đã xác minh ở trên. Nhánh tĩnh chỉ thay CSS của `#library-menu` trong bộ nhớ, bỏ làm mờ nền trực tiếp và dùng độ phủ tối thiểu 97%. Giữ nguyên thời lượng, vùng cắt, bóng, viền và ánh sáng.

| Lượt | Khoảng đo | p95 | p99 | Đỉnh | Trên 16,67 | Bấm | Trang / dựng / đồ họa |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1 · Gốc · Mở đầu | 18 | 93,4 | 93,4 | 93,4 | 3 | 4,8 | 18 / 29 / 384 |
| 1 · Gốc · Đóng đầu | 15 | 53,3 | 53,3 | 53,3 | 2 | 1,5 | 18 / 27 / 170 |
| 2 · Tĩnh · Mở đầu | 24 | 13,6 | 40,1 | 40,1 | 1 | 6,6 | 29 / 49 / 273 |
| 2 · Tĩnh · Đóng đầu | 17 | 40,1 | 40,1 | 40,1 | 2 | 2,4 | 20 / 29 / 130 |
| 3 · Tĩnh · Mở đầu | 25 | 13,6 | 26,7 | 26,7 | 1 | 4,3 | 24 / 43 / 142 |
| 3 · Tĩnh · Đóng đầu | 14 | 66,4 | 66,4 | 66,4 | 2 | 2,1 | 16 / 23 / 413 |
| 4 · Gốc · Mở đầu | 16 | 106,5 | 106,5 | 106,5 | 3 | 5,1 | 19 / 32 / 364 |
| 4 · Gốc · Đóng đầu | 17 | 53,4 | 53,4 | 53,4 | 1 | 3,2 | 39 / 52 / 138 |

Đỉnh mở lại ở cả bốn lượt từ 13,5 đến 13,6 ms. Đỉnh đóng lại theo thứ tự là 13,5 / 26,7 / 39,8 / 13,5 ms. Không còn hoạt ảnh sau khi đóng. Nhánh tĩnh giảm số khoảng trễ khi mở đầu từ 6/34 xuống 2/49. **Chưa thấy cải thiện ổn định khi đóng** và vẫn có khoảng trên 16,67 ms khi mở. Hai lượt mỗi cấu hình chưa đủ để dự báo trên thiết bị thật hay tách riêng tác động của từng thuộc tính.

Ảnh thử ở 1360 px sáng và tối, 320 px sáng, 390 px tối cho thấy menu nằm trong cửa sổ, chữ rõ. Vẫn thấy mờ vài nét nền phía dưới ở màn hình hẹp. Màu lót sáng và tối có kênh alpha 247/255. Menu từng đề giữ làm mờ 22 px.

## Giữ tiêu điểm khi mở menu · 4.12.2

- Trên ZIP 4.12.1, cuộn ra khỏi nút rồi gọi `focus()` và `click()` cùng lượt. Menu thư viện và menu từng đề vừa nhận tiêu điểm đã đóng. Ở 390 × 644, trang cuộn từ 2971 về 67 px trước khi mở. Khi nhận `scroll`, trang vẫn ở 67 px. Tái hiện tương tự khi mở ngay trong lúc đổi khổ.
- Trong `src/core.js`, lưu tọa độ cuộn và kích thước cửa sổ lúc đặt menu. Chỉ đóng theo `scroll` hoặc `resize` nếu giá trị đã đổi. Mỗi lần mở lại lấy mốc mới. Không thêm độ trễ. Giữ nguyên CSS và chuyển động của 4.12.1.
- ZIP 4.12.2, trình duyệt ẩn ngoại tuyến, 12 đề giả, DPR 1. Tại 390 × 844, 1360 × 848, 844 × 390 và 320 × 655, mỗi menu được thử 3 lần ở từng chế độ chuyển động thường và giảm. Cả 48 lần đều giữ tiêu điểm khi mở và đóng khi cuộn tiếp. Thử riêng Enter sau cuộn, sự kiện đổi khổ đến muộn, Esc, bấm ngoài, đổi khổ thật và đóng mở nhanh đều đạt. Kiểm thử tự động nằm ở `tests/glass.cjs`. Chưa thử trên thiết bị vật lý.
