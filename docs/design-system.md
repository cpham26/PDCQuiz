# PDC Design System cho PDCQuiz

Ưu tiên câu hỏi, đáp án và thao tác tiếp theo. Dùng cùng quy ước cho thư viện, trình soạn đề, bài làm, kết quả, cài đặt và hộp thoại. Mọi hình minh họa chỉ mang tính trang trí. Đề trong ảnh hướng dẫn là dữ liệu thử.

## Thành phần dùng chung

| Nơi quản lý | Trách nhiệm |
| --- | --- |
| `src/styles/glass.css` | Màu, chữ, khoảng cách, góc, bóng, thời lượng, nút, trường nhập, thư viện |
| `src/appearance.js` | Đọc lựa chọn trước lần vẽ đầu, tính màu chữ và màu chủ đạo, cập nhật tùy chọn |
| `src/styles/workspace.css` | Trạng thái tương tác, vùng chọn, công tắc, tiến độ, tương phản và giảm hiệu ứng |
| `src/motion.js` | Chuyển mục, cửa sổ nổi, tiêu điểm, sắp xếp lại danh sách và chuyển câu |
| `index.html`, `assets/` | Biểu tượng nét SVG, dấu hiệu nhận diện và hình minh họa |
| `src/styles/creator.css`, `runner.css`, `dialogs.css`, `appearance.css` | Bố cục theo chức năng, dùng lại biến chung |

## Màu và bề mặt

Màu chủ đạo mặc định là `#10865C`. Độ đậm 50%, độ trong suốt 35%. Nút và chữ được điều chỉnh độ sáng riêng để duy trì độ tương phản. Luôn dùng cặp `--primary` và `--on-primary`. Đừng đặt chữ trực tiếp lên mã HEX tùy chọn.

| Vai trò | Sáng | Tối |
| --- | --- | --- |
| Nền trang | `#F5F8F7` | `#101816` |
| Bề mặt đọc | `#FFFFFF` | `#192421` |
| Chữ chính | `#192E29` | `#EEF5F1` |
| Chữ phụ | `#546862` | `#AFC2BB` |
| Đường phân cách | `#DCE5E1` | `#32433E` |

1. Giữ nền yên tĩnh. Giới hạn minh họa ở thư viện.
2. Dùng nền đặc cho nội dung đề, đáp án, vùng soạn và kết quả. Giữ nguyên ảnh trong đề khi đổi bảng màu.
3. Dùng hiệu ứng kính cho thanh điều khiển và menu. Nền pha màu, viền mảnh và bóng nhẹ tách điều khiển khỏi nội dung. Thanh trong suốt thay đổi mức pha trong giới hạn đọc được. Dùng nền đặc khi người dùng giảm độ trong suốt, hệ thống tăng tương phản hoặc trình duyệt thiếu khả năng làm mờ.

Chế độ Hệ thống, Sáng và Tối hoạt động độc lập với Có màu và Đen trắng. Luôn có ký hiệu, chữ, kiểu nét hoặc trạng thái trợ năng bên cạnh màu báo đúng, sai, đã chọn hay đặt cờ.

## Kích thước và chữ

- Khoảng cách theo các biến `--s1` đến `--s10` tương ứng 4, 8, 12, 16, 20, 24, 32 và 40 px.
- Góc nhỏ 8 px. Nút và ô nhập 10–12 px. Khối nội dung 14–18 px. Menu 18–20 px. Hộp thoại 24 px. Dành hình viên thuốc cho điều hướng, công tắc và chỉ báo ngắn.
- Ưu tiên Segoe UI Variable, Segoe UI rồi đến phông hệ thống. Tiêu đề trang 22–28 px, tiêu đề nhóm 16–18 px, nội dung 14–16 px, chú thích 12–14 px. Chữ trong câu hỏi có thể lớn hơn. Giữ khoảng cách dòng ít nhất 1,4 cho đoạn văn.
- Nút tiêu chuẩn cao 40 px, nút gọn 36 px. Cùng một nhóm dùng cùng chiều cao. Cho phép nhóm tăng chiều cao khi nội dung dài. Dùng biểu tượng SVG khung 24 × 24, nét tròn khoảng 1,8 đơn vị. Nút chỉ có biểu tượng cần tên trợ năng và gợi ý ngắn.
- Kiểm tra ở 320 px, trên máy tính bảng, màn hình ngang thấp và màn hình rộng. Cho nội dung dài xuống dòng. Luôn để người dùng truy cập được hành động chính khi cuộn.

## Chuyển động

| Thao tác | Thời gian mặc định |
| --- | --- |
| Di chuột, nhấn, nhả | 130, 80, 170 ms |
| Công tắc | 210 ms |
| Chuyển câu | 170 ms |
| Sắp xếp danh sách, tiến độ | 260 ms |
| Menu, hộp thoại, chuyển trang | 240, 300, 320 ms |
| Lật thẻ | 390 ms |

Vùng chọn chuyển động theo vị trí và vận tốc hiện tại bằng `requestAnimationFrame`. Đổi đích khi có thao tác mới. Dừng khi ổn định. Đo lại vị trí sau khi đổi kích thước. Menu mở từ hình chữ nhật của nút, dùng vùng cắt và dịch chuyển để giữ chữ rõ. Đảo hướng khi người dùng đổi ý. Chỉ di chuyển các đề đang nhìn thấy. Tôn trọng thiết lập giảm chuyển động và trạng thái ẩn. Không gắn bộ đếm thời gian, chấm điểm hay lưu dữ liệu với thời điểm kết thúc hiệu ứng.

## Nội dung, trợ năng và kiểm thử

- Nút dùng động từ, tiêu đề dùng danh từ. Tránh thông báo thành công cho thao tác đã có phản hồi trực tiếp. Báo lỗi cần nói rõ vấn đề và bước khắc phục. Giữ số câu, số dòng và nút **Sửa** khi nhập đề.
- Dùng Tab để đi qua điều khiển, Esc để đóng lớp trên cùng và đưa tiêu điểm về nơi mở. Không kích hoạt phím tắt bài làm trong ô nhập hoặc hộp thoại. Kiểm tra cả chuột, chạm, kéo và bàn phím.
- Kiểm thử bằng dữ liệu giả. Đổi màu và chế độ khi có nội dung dài, thử trạng thái trống, nhập sai, mất mạng, quay lại thư viện, đổi hướng liên tục và mở lại sau khi cài PWA. So sánh ảnh trước và sau, kiểm tra thời gian khung hình, bố cục và tài nguyên khi nghỉ.
- Dùng tên trung tính hoặc tên PDC trong mọi thành phần, tài liệu, ảnh, thông báo, mã nguồn và gói phát hành. Không ghi nguồn cảm hứng, tên thương hiệu tham khảo hay tên hiệu ứng độc quyền. Giữ nguyên định danh API, nền tảng và thông báo giấy phép cần thiết.
