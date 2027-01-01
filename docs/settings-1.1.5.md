# PDC Quiz 1.1.5 · Cài đặt

Mở **Cài đặt** ở cuối thanh điều hướng bằng cách bấm, dùng Enter hoặc kéo vùng chọn. Khi đang soạn, sửa, làm bài hay xem kết quả, dùng nút bánh răng ở góc phải. Trong chế độ tập trung, thanh trên vẫn ẩn.

Bốn nhóm trong cùng một danh sách cuộn gồm tài khoản và trợ lý, ngôn ngữ và giao diện, màu sắc và hiệu ứng, trợ giúp. Các lựa chọn dài xuống dưới nhãn khi chiều rộng không quá 680 px. Vẫn có thể dùng **Đặt lại** và **Xong** dưới danh sách. Khi chạy trên HTTPS, PWA đăng ký service worker theo phiên bản. Không có chức năng yêu cầu kiểm tra cập nhật thủ công.

| Máy tính · 1280 × 842 | Điện thoại mô phỏng · 320 × 844 |
| --- | --- |
| [Tiếng Việt, sáng](images/settings-115-vi.png) | [English, tối](images/settings-115-en.png) |

## Kiểm tra cục bộ

Dùng hồ sơ trình duyệt tạm, dữ liệu mẫu và dịch vụ mô phỏng. Hai ảnh trên chụp từ bản web chạy ngoại tuyến. Không dùng tài khoản hoặc thiết bị thật.

- `tests/settings.cjs` kiểm tra các khổ 320 × 844, 844 × 390 và 1280 × 842, cuộn tới cuối, tên nút, hai ngôn ngữ, phím S, Enter, Space, Esc, toàn màn hình, đóng ngoài, Hướng dẫn và tài khoản khách. Khi mở bảng khác hoặc đóng Cài đặt, đưa thanh về trước khi đóng hộp thoại để trình duyệt trả tiêu điểm đúng nút.
- `tests/navigation-toast.cjs` kiểm tra kéo từ Thư viện đến Cài đặt, hủy bằng Esc, kéo sang Thống kê và ngược lại, kể cả khi giảm chuyển động. Dùng lại chính thanh điều hướng trong hộp thoại để giữ thao tác kéo và phím Tab.
- `tests/chat.cjs` mô phỏng đổi trạng thái màn hình trực tiếp. Theo dõi trạng thái hiển thị của Thư viện để giữ đúng một lối vào Cài đặt cả khi màn hình đổi bằng cách này.
- Chạy kịch bản `tests/pwa-upgrade.cjs` trong bộ nhớ với mốc 1.1.4, kiểm tra SHA-256 theo [biên nhận bản trước](settings-1.1.4.md) và CRC trước khi thử. Khi thiếu `static/app.js`, bản 1.1.4 vẫn mở lại ngoại tuyến. Khi đủ tài nguyên, chỉ còn bộ nhớ đệm 1.1.5. Sau khi ngắt mạng và tải lại, đề mẫu còn đáp án đúng, lựa chọn English được giữ và có thể đổi về tiếng Việt.

## Kết quả phát hành

Chrome 159.0.8154.113, 56 bài thử Node đạt. Các bộ kiểm thử trình duyệt, tài khoản, trợ lý mô phỏng và hai ngôn ngữ đều đạt. Đã chạy các lệnh Node tương ứng với test, test:web, build, release và kiểm tra Git. Bài thử web gồm mở trực tiếp, khởi động lại ngoại tuyến, Word mẫu 402 câu, 1.607 lựa chọn và 184 ảnh, PDF và làm bài.

Gói PDC Quiz 1.1.5 Web.zip có 28 tệp, 1.397.700 byte. Đã kiểm tra trình duyệt trên ZIP trước và sau khi ghi vào releases/web. SHA-256 là `eba46afe6ee7ee4cf4d8443dd16cb44f1917b59ce8de7d73cc54394343cb1679`.

Hai chế độ của web-stress.cjs chạy trên ZIP ở 1360 × 848, đạt 20 chu kỳ chuyển nền mô phỏng, đổi kích thước và 4 lần nối lại mạng. Không sót thao tác trong nhóm đo chuyển động. Khi nghỉ còn 0 hoạt ảnh. Khoảng khung hình tính theo ms.

| Nhóm | Số khung | p50 | p95 | p99 | Lớn nhất |
| --- | ---: | ---: | ---: | ---: | ---: |
| Điều hướng | 224 | 13,3 | 14,8 | 36,61 | 186,4 |
| Phản sáng | 234 | 13,3 | 14,5 | 15,2 | 15,3 |
| Menu | 256 | 13,3 | 14,6 | 26,7 | 66,6 |

So với [1.1.4](settings-1.1.4.md), p99 điều hướng giảm từ 40,1 ms nhưng khung chậm nhất tăng từ 66,6 ms. Đây là một lượt đo trên máy, chưa đủ để kết luận về tốc độ trên thiết bị khác.
