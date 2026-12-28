# Rà soát PDC Quiz 4.20.0

Ngày 28/12/2026 · Bản web, PWA và ZIP tĩnh. Đối chiếu với 4.19.0 trong hồ sơ Chrome tạm, dùng đề, tài khoản và phản hồi AI mô phỏng.

## Các lỗi đã tái hiện và sửa

| Mức | Thao tác trước khi sửa | Kết quả sau khi sửa |
| --- | --- | --- |
| P0 | Đề có A, C, D và đáp án C bị chấm theo vị trí thứ ba, tức D | Báo sai thứ tự, giữ nguyên nguồn khi ghép đáp án, yêu cầu sửa trước khi lưu. Kiểm tra cả nhãn trùng, đảo, lệch và nhóm E–H liên tiếp. |
| P0 | Xuất Word rồi nhập lại phương án chứa “Mẫu B. ví dụ” làm đổi số phương án | Giữ nguyên đoạn và dấu đáp án trong mẫu Word của Quiz. Kiểm tra cả dấu sao trong nội dung. |
| P0 | Chọn tệp trống, không hỗ trợ hoặc PDF không có chữ khi có bản nháp kèm ảnh | Giữ nguyên bản nháp và ảnh. Chọn tệp mới sẽ hủy việc đọc trước đó. |
| P0 | Nhân đôi hoặc xóa câu qua trợ lý rồi bấm logo. Trộn đề từ thư viện khi đang soạn thủ công | Hỏi trước khi bỏ thay đổi hoặc thay đề. Hủy giữ nguyên câu cũ. |
| P0 | Bộ nhớ đầy, ghi chú trên máy chưa lưu, rồi mở đề công khai | Tách riêng ghi chú tạm theo ngữ cảnh. Bài thử xác nhận ghi chú đang chờ vẫn còn khi trở lại đề trên máy trong cùng trang. |
| P1 | Chọn ngẫu nhiên 5 trong 7 câu nhưng tắt đảo thứ tự | Lấy mẫu khác nhau và giữ thứ tự gốc trong mẫu. |
| P1 | Mã đề trùng tên thuộc tính đối tượng khi lưu điểm Sinh tồn | Lưu và đọc đúng kỷ lục, giữ điểm cao hơn. |
| P1 | Lệnh gần nghĩa, hai đề trùng tên hoặc duyệt gợi ý cũ khi đổi trang | Phân biệt xóa câu và xóa đề. Hỏi lại khi trùng tên. Kiểm tra lại lệnh và màn hình trước khi thực hiện. |
| P2 | Xoay ngang 667 × 375, nút Gửi nằm dưới vùng nhìn thấy | Cuộn riêng phần hội thoại, giữ chỗ cho ô nhập và nút duyệt. |

![Duyệt yêu cầu trên màn hình ngang, tài khoản và đề mô phỏng](images/quiz-actions-landscape.png)

## Phạm vi đã thử

- 50 bài Node trong nhóm chính. Các bộ kiểm thử riêng bao gồm quyền sở hữu, phiên, đăng xuất hai thẻ, xung đột khi lưu, gửi thư viện nén trên 4,5 MB, công khai và thu hồi liên kết, hạn mức, quản trị, lịch sử và tổ hợp lệnh tiếng Việt.
- Kiểm tra trong trình duyệt với thư viện trống, lưu trữ bị chặn, dữ liệu cũ, bài có ảnh, tìm kiếm, bỏ qua câu, hết giờ, nộp trùng, ôn tập, thi, thẻ nhớ và kiểm tra đáp án. Mẫu Word lớn lưu và tải lại đủ 402 câu, 402 đáp án, 1.607 phương án và 184 ảnh. Mẫu 94 câu cố tình thiếu đáp án được báo đúng câu 84, sau sửa đạt 94/94.
- Kiểm tra thanh nổi từ 320 đến 1.440 px, chuột, cảm ứng mô phỏng, Esc, trả tiêu điểm, mở đóng nhanh, nền đặc, sáng/tối, giảm chuyển động và tương phản cao. Kiểm tra trợ lý ở 320 × 640, 390 × 844, 667 × 375, 844 × 390 và 1.280 × 844.
- Cài 4.19.0 từ ZIP qua localhost rồi đổi máy chủ sang 4.20.0 cùng địa chỉ. Ngắt mạng ngay khi cache mới xuất hiện vẫn có thể mở 4.19.0 trong lúc trình duyệt chuyển phiên bản. Đợi trình duyệt kích hoạt xong rồi tải lại ngoại tuyến đã thấy 4.20.0, đề mẫu, đáp án và giao diện tối. Thử cả cập nhật nền lẫn tải lại khi trực tuyến. Bộ nhớ đệm cuối chỉ còn phiên bản mới.
- Dùng Node trực tiếp cho các script trong package.json, gồm đồng bộ tài nguyên, kiểm thử, dựng gói, phát hành và dọn. ZIP chạy tĩnh, riêng đăng nhập, đồng bộ và AI cần máy chủ. Giữ nguyên nhà cung cấp, khóa, giới hạn và hạ tầng hiện có.

## Số đo trên hai ZIP

Chrome 159.0.8154.113, 1.360 × 848, tỷ lệ điểm ảnh 1, một lượt 4.19.0 và hai lượt 4.20.0. Thư viện 180 đề, đề đầu 300 câu. Chạy `node tests/web-stress.cjs` và thêm `--glass` cho nhóm giao diện 12 đề. Trước khi thay gói cũ, thêm `--baseline=4.19.0` cho cả hai lệnh. Bảng dùng mili giây và đếm khoảng giữa hai khung hình. Cột trễ đếm số khoảng vượt 16,67 / 25 / 50 ms. Các cột CPU là thời gian tích lũy của tiến trình dựng trang và tiến trình đồ họa, có thể chạy song song. Không đo tải phần cứng trực tiếp.

| Tình huống | Phiên bản | Số khoảng | p95 | p99 | Lớn nhất | Trễ | Tác vụ | CPU dựng trang | CPU đồ họa |
| --- | --- | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: |
| Đổi bố cục | 4.19.0 | 215 | 14.8 | 26.8 | 38.5 | 3 / 3 / 0 | 1010 | 1182 | 934 |
| Đổi bố cục | 4.20.0 | 212 | 15.2 | 40.2 | 68 | 7 / 7 / 2 | 1478 | 1712 | 1234 |
| Đổi bố cục | 4.20.0 lần 2 | 219 | 14.9 | 25.4 | 41.5 | 4 / 3 / 0 | 1248 | 1459 | 1056 |
| Tìm kiếm | 4.19.0 | 116 | 14.8 | 15.1 | 15.2 | 0 / 0 / 0 | 151 | 184 | 136 |
| Tìm kiếm | 4.20.0 | 118 | 14.9 | 15.3 | 26.7 | 1 / 1 / 0 | 179 | 220 | 172 |
| Tìm kiếm | 4.20.0 lần 2 | 117 | 15 | 15.2 | 15.3 | 0 / 0 / 0 | 171 | 210 | 155 |
| Làm bài | 4.19.0 | 260 | 14.2 | 15.1 | 28.5 | 2 / 2 / 0 | 786 | 1081 | 1703 |
| Làm bài | 4.20.0 | 254 | 14.6 | 26.7 | 53.5 | 4 / 4 / 1 | 682 | 985 | 1760 |
| Làm bài | 4.20.0 lần 2 | 255 | 14.5 | 26.4 | 40.1 | 3 / 3 / 0 | 726 | 1015 | 1724 |
| Chuyển mục | 4.19.0 | 226 | 14.6 | 40 | 105 | 5 / 5 / 2 | 1266 | 1408 | 2068 |
| Chuyển mục | 4.20.0 | 234 | 14.8 | 15.7 | 66.7 | 2 / 2 / 1 | 1310 | 1518 | 1381 |
| Chuyển mục | 4.20.0 lần 2 | 190 | 14.4 | 147.4 | 356.63 | 5 / 5 / 4 | 917 | 1083 | 2150 |
| Ánh sáng | 4.19.0 | 232 | 14.4 | 15.3 | 28.1 | 1 / 1 / 0 | 552 | 617 | 364 |
| Ánh sáng | 4.20.0 | 232 | 14.7 | 15.3 | 26.6 | 1 / 1 / 0 | 658 | 802 | 426 |
| Ánh sáng | 4.20.0 lần 2 | 233 | 14.6 | 15.1 | 26.7 | 1 / 1 / 0 | 588 | 671 | 405 |
| Menu | 4.19.0 | 261 | 14.5 | 26.4 | 27.7 | 3 / 3 / 0 | 322 | 543 | 883 |
| Menu | 4.20.0 | 260 | 14.6 | 20.48 | 39.9 | 3 / 2 / 0 | 367 | 584 | 921 |
| Menu | 4.20.0 lần 2 | 255 | 14.8 | 15.4 | 106.6 | 2 / 2 / 1 | 394 | 651 | 986 |

| Gói | Mở lần đầu (ms) | Bộ nhớ JS khi nghỉ (MiB) | Tính lại bố cục khi nghỉ | Chạy chuỗi thao tác (ms) | Bộ nhớ JS sau chuỗi (MiB) | Số nút DOM sau chuỗi | Trình nghe sự kiện |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 4.19.0 | 555 | 6.61 | 0 | 10811 | 4.65 | 22602 | 425 |
| 4.20.0 | 973 | 7.75 | 0 | 16689 | 4.51 | 22408 | 432 |
| 4.20.0 lần 2 | 642 | 6.89 | 0 | 11485 | 4.71 | 22611 | 433 |

Mỗi lượt đổi bố cục 8 lần, nhập tìm kiếm 12 lần và trả lời 40 câu. Chuỗi thao tác gồm 200 lần bấm menu, 161 lần cuộn, 100 lần đổi trạng thái, 30 lần đổi giao diện, 100 lần kéo và 100 lần chuyển thẻ. Đồng hồ vẫn khớp trong sai số bài thử sau 20 lần mô phỏng chạy nền. Bốn lần mất mạng và nối lại đều giữ 180 đề.

Lượt đầu của 4.20.0 có hai khoảng trên 50 ms khi đổi bố cục với 180 đề. Khi đo lại, khoảng dài nhất ở thao tác này là 41,5 ms, p95 là 14,9 ms. Cả hai lượt có tổng thời gian đổi bố cục lớn hơn mẫu gốc. Lượt đo lại có một khoảng 106,6 ms khi thao tác menu. Cần theo dõi thêm thời gian vẽ khi chuyển bố cục hoặc mở menu. Số lượt đo hiện tại chưa đủ để quy nguyên nhân cho một thay đổi cụ thể.

## Phạm vi còn lại

- Chưa gọi nhà cung cấp AI thật hoặc thử bằng tài khoản Google cá nhân. Chưa kiểm tra trên điện thoại vật lý. PDF chỉ chứa ảnh cần nhận dạng chữ riêng. Đề thiếu nhãn phương án cần người soạn kiểm tra.
- Bài đang làm chưa hỗ trợ phục hồi khi tải lại trang. Không tải lại trong lúc thi. Ghi chú chưa lưu do hết chỗ vẫn cần sao chép trước khi đóng trang.
- Không đề xuất gỡ tính năng ở đợt này. Hai mục **Trợ lý AI** và **Tạo bằng AI** có luồng sử dụng khác nhau. Nên giữ cả hai đến khi có số liệu sử dụng hoặc phản hồi cụ thể.

Gói tĩnh gồm 28 tệp. ZIP 4.20.0 có 1.350.159 byte. SHA-256 `70a0f40cd2b98d9b2644d11f6e19cf4e162d06cf4f3d73cabe58abf47e58e8e2`.
