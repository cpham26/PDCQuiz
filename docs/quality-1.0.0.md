# PDC Quiz 1.0.0 · Kiểm tra đợt 1I

Mốc 1.0.0 của bộ PDC kế tiếp Quiz 4.20.0. Thử trên máy tại địa chỉ cục bộ trong hồ sơ trình duyệt tạm bằng đề, tài khoản, kho đồng bộ và phản hồi AI mô phỏng.

## Kết quả chức năng

| Trường hợp | Kết quả quan sát |
| --- | --- |
| Lỡ tải lại trong cùng thẻ | Bài thi giữ thứ tự ngẫu nhiên, đáp án, số câu đã trả lời, cờ và thời hạn nộp. Đã thử cả ôn tập, Flashcard, Sinh tồn và bài hết giờ khi tải lại. |
| Bản nháp chưa lưu | Khôi phục được dữ liệu soạn trong thư viện máy, kể cả ảnh trong giới hạn bộ nhớ. Thử kho bị chặn, hết chỗ, thay đổi thư viện và thoát chủ động. Không đưa bài tài khoản hoặc bài công khai vào kho khôi phục của thẻ. |
| Nâng PWA ngoại tuyến | Trên cùng địa chỉ, tải đủ bản mới rồi ngắt mạng vẫn còn đề mẫu. Khi cố ý bỏ tệp JavaScript chính lúc cập nhật, trình duyệt vẫn mở được bản 4.20.0 cũ ngoại tuyến. |
| Đề Word và JSON | Đề Word mô phỏng 402 câu có 1.607 lựa chọn, 402 đáp án và 184 ảnh vẫn đủ sau lưu và tải lại. Kiểm tra ảnh dự phòng PNG, nhãn BMP, dữ liệu URI sai, gỡ ảnh giữa bằng bàn phím và giữ các ảnh còn lại. |
| Hai yêu cầu cùng giữ lượt AI | Nếu còn lượt, đọc lại bộ đếm và chỉ gửi một yêu cầu mô phỏng. Nếu lượt cuối đã bị lấy, trả 429. Dừng sau tối đa bốn lần ghi gặp 409. |
| Điều hướng | Đã kiểm tra thanh nổi ở độ rộng 320, 390, 768, 960, 961 và 1.440 px. Kiểm tra mở, đóng menu, trả tiêu điểm bằng Escape, xoay màn hình, giảm chuyển động và tương phản. |

## Đo với 180 đề

Chrome 159, 1.366 × 768, DPR 1, 12 lượt cho từng thao tác bằng `tests/library-perf.cjs`. Mỗi ô ghi trung vị và giá trị lớn nhất, đơn vị mili giây. Thời gian xử lý cú bấm chỉ tính đến khi hàm trả về. Khoảng cách khung hình còn bao gồm công việc trình duyệt vẽ lại.

| Thao tác | Xử lý 4.20.0 | Xử lý 1.0.0 | Khung hình 4.20.0 | Khung hình 1.0.0 |
| --- | ---: | ---: | ---: | ---: |
| Đổi lưới và danh sách | 8,1 / 18,7 | 0,2 / 0,6 | 13,3 / 133,4 | 13,3 / 92,3 |
| Mở menu thư viện | 3,5 / 9,3 | 3,5 / 7,8 | 13,3 / 67,5 | 13,3 / 66,8 |
| Mở menu của đề | 3,7 / 7,3 | 3,4 / 7,1 | 13,3 / 80,1 | 13,3 / 53,3 |

Với thư viện lớn, trình duyệt đo lại vị trí thẻ sau khi bố trí. Cả hai lần đo đổi bố cục đều có bốn khoảng giữa khung hình vượt 20 ms. Ở phép đo riêng với hiệu ứng kính, chuyển tab trên bản mới có một khoảng 105,3 ms. Vẫn có thể khựng ngắn. Bài thử chịu tải gồm 200 lần bấm menu, 100 lần đổi bố cục, 100 lần chuyển thẻ, 20 chu kỳ chạy nền mô phỏng và bốn lần kết nối lại.

## Hình kiểm tra

[Thư viện sáng](images/quiz-1.0-library.png) · [Menu tối](images/quiz-1.0-menu.png) · [Khôi phục bài trên khổ hẹp](images/quiz-1.0-resume.png)

## Giới hạn

- Dùng cùng thẻ cho khôi phục tạm. Khả năng cảnh báo phụ thuộc trình duyệt. Xem [hướng dẫn](usage.md#tiếp-tục-sau-khi-tải-lại).
- Chưa chuyển đổi riêng SVG, TIFF, EMF và WMF. Nếu Word thiếu bản thay thế phù hợp, ứng dụng hỏi trước khi tiếp tục. Kiểm tra URI và Base64 khi nhập JSON chưa phát hiện được hết trường hợp ảnh hỏng bên trong.
- Chưa thử trên điện thoại thật, tài khoản Google cá nhân hoặc dịch vụ AI tính phí. Chính sách cho phép thuộc tính sự kiện HTML hiện hành được giữ nguyên. Việc chuyển toàn bộ các trình xử lý này sang JavaScript riêng cần một lượt kiểm tra giao diện độc lập.
