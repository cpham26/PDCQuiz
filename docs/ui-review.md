# Kiểm tra giao diện PDCQuiz 4.5.0

## Ảnh đối chiếu

Ảnh chụp từ trình duyệt thử trên máy tính. Các câu hỏi chỉ dùng để kiểm tra hiển thị. Thư viện của người mới vẫn trống.

| Màn hình | Trước | Sau |
| --- | --- | --- |
| Thư viện | [4.4.5](images/before-library.png) | [4.5.0](images/library.png) |
| Soạn đề | [4.4.5](images/before-creator.png) | [4.5.0](images/creator.png) |
| Làm bài | [4.4.5](images/before-runner.png) | [4.5.0](images/runner.png) |
| Điện thoại | [4.4.5](images/before-phone.png) | [4.5.0](images/phone.png) |

Xem thêm [trạng thái trống](images/empty.png), [câu cần sửa](images/check.png), [phản hồi sau khi chọn đáp án](images/answer.png), [tùy chọn giao diện](images/appearance.png), [danh sách](images/list.png), [chế độ tối](images/compact.png) và [đen trắng](images/mono.png).

## Cách thử và kết quả

- Dùng hồ sơ trình duyệt tạm và dữ liệu giả. Kiểm tra 17 kích thước khung nhìn từ 320 đến 1.920 px, gồm 844 × 390 px nằm ngang. Kiểm tra tỷ lệ điểm ảnh 1, 1,25, 1,5 và 2 ở khung 880 × 750 px. Đã sửa chỗ ô tìm kiếm đè bộ lọc và nút Quét ảnh bị chật. Các phần tử được đo ở thư viện, tạo đề, thiết lập, làm bài và kết quả đều nằm trong bề ngang.
- Kiểm tra với 180 đề, tên và đáp án tiếng Việt dài, thanh cuộn, menu cạnh dưới và trở về thư viện. Giữ được vị trí cuộn 1.700 px trong phép thử. Tìm “dai so” khớp “Đại số”. Thử xóa bộ lọc, lưu kiểu hiển thị, giữ bản nháp khi đổi thẻ và hủy thoát.
- Thử đổi mục khi vùng chọn còn đang di chuyển, kéo rồi thả, nhấn giữ ngoài vùng nút, mở đóng nhanh, dùng phím mũi tên và Esc. Theo dõi vị trí vùng chọn qua từng khung hình và kiểm tra điểm dừng. Đã sửa lỗi đóng hộp thoại khi giảm chuyển động.
- Kiểm tra thay đổi chế độ theo hệ thống, màu riêng, đen trắng, giảm chuyển động, nền đặc và chế độ màu tương phản của trình duyệt. Tải lại trang khi ngắt mạng, mở được thư viện và hiện thông báo ngoại tuyến.
- Kiểm tra bộ đếm thi từ 900 xuống 899 giây, thay đổi số câu đã trả lời, lời nhắc trước khi nộp, cờ, ghi chú, lật và vuốt thẻ. Kiểm thử tự động dùng mô phỏng cho dịch vụ AI.
- Chạy lại bằng `npm test`, `npm run test:web` và `npm run build`. Dùng `npm run release` để kiểm tra cả gói phát hành.

## Hiệu năng

Đo trên trình duyệt máy tính chạy ẩn với tăng tốc đồ họa bật, khung 1.360 × 848 px và 6 đề thử. Dùng giao thức chẩn đoán trình duyệt để lấy thời gian CPU từng tiến trình và bộ nhớ JavaScript. Chờ 2,8 giây để trang ổn định. Ghi lại mốc thời gian của các lần gọi vẽ trong lúc đổi lưới và danh sách 10 lần cách nhau 312 ms.

| Phép đo | Đứng yên | Đổi cách hiển thị |
| --- | ---: | ---: |
| Thời gian quan sát | 4.014 ms | 3.328 ms |
| CPU của tiến trình dựng trang | 4 ms | 841 ms |
| CPU của tiến trình đồ họa | 10 ms | 837 ms |
| Bộ nhớ JavaScript đã dùng | 3,44 → 3,44 MiB | 3,44 → 3,63 MiB |
| Số lần tính lại bố cục | 0 | 66 |

Trong lần đo sau khi ổn định, 240 khoảng giữa các khung hình có trung vị 13,3 ms, phân vị 95 là 13,6 ms, dài nhất 26,8 ms. Có 1 khoảng trên 25 ms. Lần đo sớm hơn khi mới mở trình duyệt có phân vị 95 là 14,6 ms và khoảng dài nhất 66,7 ms. Sau khi chuyển xong, trình duyệt báo 0 hoạt ảnh đang chạy trên trang thư viện.

Đây là mẫu đo ngắn trên máy phát triển. Thời gian CPU của tiến trình đồ họa không đo trực tiếp tải phần cứng GPU. Bộ nhớ JavaScript chỉ phản ánh một phần RAM. Tỷ lệ hiển thị và khung nhìn được mô phỏng. Chưa đo trên điện thoại, máy tính bảng thật hoặc từng tần số quét. Các số liệu này không bảo đảm tốc độ khung hình cố định.
