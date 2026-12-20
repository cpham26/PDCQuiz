# Kiểm tra giao diện PDC Quiz

## Giao diện 4.6.1

Xem [phép đo và ảnh kiểm tra](glass-4.6.0.md). Ảnh thư viện và tùy chọn được cập nhật ở 4.6.1. Các ảnh minh họa khác được giữ từ 4.5.3.

## Ảnh đối chiếu

Các ảnh dùng dữ liệu giả trong hồ sơ trình duyệt tạm. Người mới mở ứng dụng sẽ thấy thư viện trống.

[Thư viện](images/library.png) · [Soạn đề](images/creator.png) · [Làm bài](images/runner.png) · [Điện thoại](images/phone.png)

Xem thêm [trạng thái trống](images/empty.png), [câu cần sửa](images/check.png), [phản hồi sau khi chọn đáp án](images/answer.png), [tùy chọn giao diện](images/appearance.png), [danh sách](images/list.png), [chế độ tối](images/compact.png) và [đen trắng](images/mono.png).

## Xác minh nhận diện 4.5.3

![Biểu tượng PDC Quiz ở bốn kích thước và hai kiểu cắt](images/icons.png)

- Đã thử biểu tượng SVG ở 16, 24, 32 và 48 px trên nền sáng và tối, ở dạng màu, đơn sắc và thang xám. Ảnh 180 px và bản có thể cắt hình 512 px đều có nền đặc. Vùng sáng của hai thẻ nằm trong bán kính 37,1% cạnh ở bản có thể cắt hình.
- Thử cập nhật PWA trên cùng địa chỉ cục bộ từ ZIP 4.5.2. Trang đầu tiên từng nhận hai hình minh họa cũ từ bộ nhớ đệm. Sau khi đổi đường dẫn hai hình, dữ liệu tải về khớp bản mới. Trong 24 khung hình đầu có logo, tên, vị trí và màu chủ đạo ổn định. Sau khi kích hoạt, chỉ còn bộ nhớ đệm hiện hành của ứng dụng. Bộ nhớ đệm thử của ứng dụng khác vẫn còn.
- Mở ngoại tuyến với 5 đề giả. So sánh 9 mục lưu trữ trước và sau khi nâng cấp, gồm cả ghi chú, lịch sử, thiết lập màu xanh cũ và chế độ tối. Tất cả đều giữ nguyên.
- Đạt 35 bài kiểm thử logic và đóng gói, 43 và 77 trường hợp mô phỏng AI. Đạt 15 kiểm tra hồi quy trình duyệt trên mã nguồn và trên ZIP trước và sau khi triển khai cục bộ. Đã kiểm tra điều kiện cài đặt PWA trong hồ sơ thử. Chưa kiểm tra biểu tượng ghim trên thiết bị thật.
- Thử đổi tên tại chỗ trên bản sao tạm. Công cụ giữ nguyên thư mục đích khi đã tồn tại và đổi được tên khi đích trống. PowerShell và CMD đều chạy được ở đường dẫn có dấu tiếng Việt và khoảng trắng. ZIP dựng lại tại đó trùng từng byte với `PDC Quiz 4.5.3 Web.zip` trên máy. SHA-256 của gói là `fcdc22185d4164b22fb23f60a767cd6195e18135dba45def0b4f8b57472d4a3d`.

### Đo hiệu năng ở 1360 × 848, tỷ lệ điểm ảnh 1

Chạy cùng phần đo của `tests/web-stress.cjs` trên dữ liệu 180 đề giả, đề đầu 300 câu. Mỗi lượt dùng hồ sơ tạm, chuyển động bình thường, 8 lần đổi bố cục, 12 bước tìm kiếm và 40 lần chọn đáp án. Lượt 1 và 4 chạy bản dựng từ mã nguồn 4.5.2. Lượt 2 và 3 đọc trực tiếp gói 4.5.3 đã xác minh. Các cột thời gian tính bằng ms. Cột cuối ghi thời gian tác vụ của trang và thời gian CPU của hai tiến trình dựng trang và đồ họa.

| Lượt · bản | Nhóm | Số khoảng | Khung hình p50 / p95 / p99 / max | Vượt 16,67 / 25 / 50 | JS p50 / p95 | Trang / dựng / đồ họa |
| --- | --- | ---: | --- | --- | --- | --- |
| 1 · 4.5.2 | Đổi bố cục | 199 | 14,7 / 15,4 / 17,38 / 60,3 | 2 / 1 / 1 | 15,4 / 20,2 | 1077 / 1243 / 650 |
| 1 · 4.5.2 | Tìm kiếm | 105 | 14,7 / 15,4 / 15,6 / 15,6 | 0 / 0 / 0 | 0,2 / 11,3 | 137 / 176 / 82 |
| 1 · 4.5.2 | Làm bài | 216 | 14,7 / 15,6 / 30,6 / 220,8 | 6 / 6 / 1 | 0,6 / 1,1 | 541 / 806 / 1032 |
| 2 · 4.5.3 | Đổi bố cục | 217 | 13,3 / 13,5 / 13,7 / 40,2 | 2 / 2 / 0 | 8,3 / 17,8 | 990 / 1151 / 612 |
| 2 · 4.5.3 | Tìm kiếm | 119 | 13,3 / 13,5 / 13,6 / 13,6 | 0 / 0 / 0 | 0,3 / 13,3 | 154 / 195 / 85 |
| 2 · 4.5.3 | Làm bài | 255 | 13,3 / 13,5 / 26,5 / 40 | 3 / 3 / 0 | 0,5 / 1,1 | 556 / 839 / 1047 |
| 3 · 4.5.3 | Đổi bố cục | 219 | 13,3 / 13,5 / 26,6 / 66,6 | 3 / 3 / 1 | 15,1 / 23,3 | 1268 / 1402 / 681 |
| 3 · 4.5.3 | Tìm kiếm | 117 | 13,3 / 13,5 / 13,6 / 26,6 | 1 / 1 / 0 | 0,3 / 13,5 | 167 / 200 / 91 |
| 3 · 4.5.3 | Làm bài | 256 | 13,3 / 13,5 / 13,6 / 26,7 | 2 / 2 / 0 | 0,6 / 1,3 | 573 / 843 / 1140 |
| 4 · 4.5.2 | Đổi bố cục | 218 | 13,3 / 13,5 / 13,6 / 40 | 1 / 1 / 0 | 8 / 15,1 | 854 / 1019 / 578 |
| 4 · 4.5.2 | Tìm kiếm | 116 | 13,3 / 13,6 / 13,6 / 13,7 | 0 / 0 / 0 | 0,2 / 11,3 | 128 / 165 / 78 |
| 4 · 4.5.2 | Làm bài | 258 | 13,3 / 13,6 / 14,1 / 26,7 | 2 / 2 / 0 | 0,5 / 1,5 | 574 / 828 / 1059 |

Cả bốn lượt đều có 0 hoạt ảnh và 0 lần bố trí khi nghỉ trong khoảng 2,3 giây. Thời gian từ mở trang đến khi service worker điều khiển trang lần lượt là 550, 603, 718 và 519 ms. Hai lượt ở bản mới lâu hơn trong phép đo này. Cỡ mẫu nhỏ và thời gian này bao gồm cả cài bộ nhớ đệm lần đầu.

Ở lượt thử tải riêng trên ZIP 4.5.3, khoảng giữa hai khung hình dài nhất khi đổi bố cục là 66,7 ms. Đã hoàn tất 100 chu kỳ menu, 161 bước cuộn, 100 lần đổi công tắc, 30 lần đổi sáng tối, 100 lần kéo thanh trong suốt, 100 lần chuyển thẻ, 20 chu kỳ mô phỏng chuyển nền và 4 lần kết nối lại. Kết quả phản ánh trình duyệt tự động trên máy thử. Thời gian CPU của tiến trình đồ họa không đo trực tiếp tải phần cứng.

## Kết quả kiểm tra trước đây ở bản 4.5.0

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
