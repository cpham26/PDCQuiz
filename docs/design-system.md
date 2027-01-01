# PDC Design System cho PDC Quiz

Ưu tiên câu hỏi, đáp án và thao tác tiếp theo. Dùng cùng quy ước cho thư viện, trình soạn đề, bài làm, kết quả, cài đặt và hộp thoại. Mọi hình minh họa chỉ mang tính trang trí. Đề trong ảnh hướng dẫn là dữ liệu thử.

## Thành phần dùng chung

| Nơi quản lý | Trách nhiệm |
| --- | --- |
| `src/styles/glass.css` | Màu, chữ, khoảng cách, góc, bóng, thời lượng, nút, trường nhập, thư viện |
| `src/styles/material.css`, `src/optics.js` | Độ phủ, phản sáng, độ sâu và thấu kính của vùng chọn |
| `src/appearance.js` | Đọc lựa chọn trước lần vẽ đầu, tính màu chữ và màu chủ đạo, cập nhật tùy chọn |
| `src/styles/workspace.css` | Trạng thái tương tác, vùng chọn, công tắc, tiến độ, tương phản và giảm hiệu ứng |
| `src/motion.js` | Chuyển mục, cửa sổ nổi, tiêu điểm, sắp xếp lại danh sách và chuyển câu |
| `index.html`, `assets/` | Biểu tượng nét SVG, dấu hiệu nhận diện và hình minh họa |
| `src/styles/creator.css`, `runner.css`, `dialogs.css`, `appearance.css` | Bố cục theo chức năng, dùng lại biến chung |

## Nhận diện

Tên hiển thị là **PDC Quiz**. Chữ PDC có độ đậm 800, chữ Quiz có độ đậm 620. Biểu tượng luôn vuông và không chứa chữ. Chỉ dùng bản đơn sắc khi người dùng chọn Đen trắng. Khi đổi màu chủ đạo, giữ nguyên màu logo.

![Biểu tượng PDC Quiz](../assets/branding/PDC%20Quiz%20192.png)

| Thành phần | Màu |
| --- | --- |
| Nâu đồng sáng, chính và sâu | `#DFAB77` · `#A66236` · `#62351E` |
| Thẻ trước và ánh sáng | `#FFFFFF` · `#FFFCF7` |
| Thẻ sau | `#F5DCA8` |

Chỉnh [bản vector](../assets/branding/PDC%20Quiz.svg) rồi chạy `npm run icons`. Bản 1024 px dùng cho tài liệu. Bản 192 và 512 px dùng khi cài đặt. Bản 180 px và bản có thể cắt hình 512 px dùng nền tràn cạnh. Giữ hình chính trong vòng tròn có đường kính 80% cạnh ở bản có thể cắt hình.

## Màu và bề mặt

Màu chủ đạo mặc định là `#A66236`. Độ đậm 50%, độ trong suốt 35%. Nút và chữ được điều chỉnh độ sáng riêng để duy trì độ tương phản. Luôn dùng cặp `--primary` và `--on-primary`. Đừng đặt chữ trực tiếp lên mã HEX tùy chọn.

| Vai trò | Sáng | Tối |
| --- | --- | --- |
| Nền trang | `#FAF8F5` | `#1A1816` |
| Bề mặt đọc | `#FFFFFF` | `#24211F` |
| Chữ chính | `#2F251F` | `#F7F3EE` |
| Chữ phụ | `#6A6058` | `#C7BCB3` |
| Đường phân cách | `#E7E1DA` | `#463E37` |

1. Đặt logo gốc 36 px và tên PDC Quiz bên trái, điều hướng ở chính giữa, Cài đặt là mục cuối, dùng chung thấu kính và thao tác kéo. Khi ẩn thanh điều hướng, giữ một nút bánh răng bên phải. Danh sách Cài đặt cuộn theo một cột, mỗi nhóm kính cách nhau 16 px. Giữa các hàng có đường phân cách mảnh. Đến 680 px, nhóm lựa chọn dài nằm dưới nhãn. Tạo đề nằm cùng Tải đề lên và Tạo bằng AI trong Thư viện. Thanh trên cao 76 px. Đến 960 px, điều hướng xuống hàng riêng. Khi làm bài hoặc soạn đề, thu gọn phần điều hướng và minh họa.
2. Dùng cùng cảnh đồi, mặt nước, máy bay giấy và đường bay trong `assets/study-landscape.svg`. Đổi sắc cảnh theo giao diện sáng, tối và màu đã lưu. Không áp dụng bộ lọc lên ảnh trong đề.
3. Dùng kính đậm ở vùng đọc và kính nhẹ ở thanh điều hướng. Độ phủ tăng khi giảm độ trong suốt. Chuyển sang nền đặc khi người dùng yêu cầu, cần tăng tương phản, thiết bị hạn chế hoặc trình duyệt không hỗ trợ làm mờ.

Chế độ Hệ thống, Sáng và Tối hoạt động độc lập với Có màu và Đen trắng. Luôn có ký hiệu, chữ, kiểu nét hoặc trạng thái trợ năng bên cạnh màu báo đúng, sai, đã chọn hay đặt cờ.

## Kích thước và chữ

- Khoảng cách theo các biến `--s1` đến `--s10` tương ứng 4, 8, 12, 16, 20, 24, 32 và 40 px.
- Góc nhỏ 8 px. Nút và ô nhập thông thường 13 px. Khối nội dung, menu và hộp thoại 20 px. Lề trang 24 px, giảm còn 16 hoặc 12 px khi thu hẹp. Khoảng cách nhóm 16 px. Dành hình viên thuốc cho điều hướng, công tắc và chỉ báo ngắn.
- Ưu tiên Segoe UI Variable, Segoe UI rồi đến phông hệ thống. Tiêu đề thư viện 28–42 px trên máy tính, tiêu đề nhóm 16–18 px, nội dung 14–16 px, chú thích 12–14 px. Chữ trong câu hỏi có thể lớn hơn. Giữ khoảng cách dòng ít nhất 1,4 cho đoạn văn.
- Nút tiêu chuẩn cao 42 px, nút gọn 36 px. Các nút chính trên điện thoại có vùng bấm từ 44 px. Cùng một nhóm dùng cùng chiều cao. Cho phép nhóm tăng chiều cao khi nội dung dài. Dùng biểu tượng SVG khung 24 × 24, nét tròn khoảng 1,8 đơn vị. Nút chỉ có biểu tượng cần tên trợ năng và gợi ý ngắn.
- Kiểm tra ở 320 px, trên máy tính bảng, màn hình ngang thấp và màn hình rộng. Cho nội dung dài xuống dòng. Luôn để người dùng truy cập được hành động chính khi cuộn.

## Chuyển động

| Thao tác | Thời gian mặc định |
| --- | --- |
| Di chuột, nhấn, nhả | 130, 110, 170 ms |
| Công tắc | 180 ms |
| Chuyển câu | 170 ms |
| Sắp xếp danh sách, tiến độ | 260 ms |
| Menu, hộp thoại, chuyển trang | 190, 210, 250 ms |
| Lật thẻ | 390 ms |

Vùng chọn chuyển động theo vị trí và vận tốc hiện tại bằng `requestAnimationFrame`. Đổi đích khi có thao tác mới. Dừng khi ổn định. Đo lại vị trí sau khi đổi kích thước. Menu mở từ hình chữ nhật của nút, dùng vùng cắt và dịch chuyển để giữ chữ rõ. Đảo hướng khi người dùng đổi ý. Chỉ di chuyển các đề đang nhìn thấy. Tôn trọng thiết lập giảm chuyển động và trạng thái ẩn. Không gắn bộ đếm thời gian, chấm điểm hay lưu dữ liệu với thời điểm kết thúc hiệu ứng.

## Bề mặt kính

Đặt thông số quang học và nhịp cập nhật ở `src/optics.js`. Dùng `src/styles/material.css` cho viền, phản chiếu và bóng. Bộ lọc chỉ tác động lên nền. Chữ và biểu tượng của các tab là phần tử cùng cấp với vùng chọn.

| Bề mặt | Cách xử lý |
| --- | --- |
| Thanh nổi | Độ phủ mặc định khoảng 56% ở chế độ sáng và 62% ở chế độ tối. Làm mờ nền 18 px. |
| Thẻ đề và bảng | Độ phủ 74% và 78%. Dùng nền tĩnh, ánh sáng xiên và mép 1 px, tránh đặt bộ lọc trên từng hàng dài. |
| Điều khiển | Độ phủ 60% và 64%. Tăng độ phủ cho ô tìm kiếm và bộ lọc nằm trên hình. |
| Soạn đề, câu hỏi và đáp án | Độ phủ 89% và 91%. Giữ nguyên màu trạng thái đáp án và đường viền lấy nét. |
| Menu và hộp thoại | Độ phủ 88% và 92%, khuếch tán nền 22 px. Riêng menu thư viện dùng nền kính tĩnh phủ ít nhất 97% để giảm độ trễ lần mở đầu. Hộp tài khoản và quyền truy cập có lớp nền đặc dưới mép sáng để che nội dung bên dưới. |
| Vùng chọn trượt và ba nút trên hình minh họa | Lấy mẫu nền bên dưới theo trường dịch chuyển. Dùng lại ba bản đồ cho dạng viên thuốc, chữ nhật bo góc và nút gọn. |

Khoảng cách đến đường biên xác định hướng pháp tuyến. Biên độ giảm dần trong dải 17% cạnh ngắn ở hình mẫu, có độ dốc đảo nhẹ gần phần phẳng. Độ dịch chuyển tối đa đặt ở 7,4% cạnh ngắn, giới hạn 3,4 px. Kích thước đầu vào của `feImage` dùng đơn vị CSS, được cập nhật khi đổi kích thước. Dải màu bù ở viền rộng dưới 1 px, chỉ dùng ở mức cao và chế độ có màu. Đây là phép xấp xỉ màu viền.

Từ 4.6.1, một dải sáng cao 1 px dùng chung di chuyển bằng phép tịnh tiến. Đổi nút sẽ chuyển dải sáng sang nút mới. Đo lần tương tác đầu trên một tiến trình trình duyệt mới và so sánh với lần lặp lại.

Trên thiết bị đủ khả năng, các vùng chọn và nút nổi dùng bộ lọc nền. Mức cân bằng giới hạn khúc xạ ở vùng chọn. Mức nhẹ dùng màu, viền và bóng. Sau hai nhóm liên tiếp, mỗi nhóm có ít nhất 12 trong 48 khoảng khung hình vượt 25 ms, hệ thống giảm một mức khi cử động kết thúc. Tải trang lần tới sẽ đánh giá lại. Thao tác không phải chờ mức chất lượng mới.

Với thiết lập giảm độ trong suốt hoặc tương phản cao, dùng nền đặc. Khi người dùng bật giảm chuyển động, kết thúc chuyển tiếp ở đúng đích. Đo thời gian và tài nguyên theo [quy trình kiểm tra 4.6.1](glass-4.6.0.md).

## Nội dung, trợ năng và kiểm thử

- Nút dùng động từ, tiêu đề dùng danh từ. Tránh thông báo thành công cho thao tác đã có phản hồi trực tiếp. Báo lỗi cần nói rõ vấn đề và bước khắc phục. Giữ số câu, số dòng và nút **Sửa** khi nhập đề.
- Dùng Tab để đi qua điều khiển, Esc để đóng lớp trên cùng và đưa tiêu điểm về nơi mở. Không kích hoạt phím tắt bài làm trong ô nhập hoặc hộp thoại. Kiểm tra cả chuột, chạm, kéo và bàn phím.
- Kiểm thử bằng dữ liệu giả. Đổi màu và chế độ khi có nội dung dài, thử trạng thái trống, nhập sai, mất mạng, quay lại thư viện, đổi hướng liên tục và mở lại sau khi cài PWA. So sánh ảnh trước và sau, kiểm tra thời gian khung hình, bố cục và tài nguyên khi nghỉ.
- Dùng tên trung tính hoặc tên PDC trong mọi thành phần, tài liệu, ảnh, thông báo, mã nguồn và gói phát hành. Không ghi nguồn cảm hứng, tên thương hiệu tham khảo hay tên hiệu ứng độc quyền. Giữ nguyên định danh API, nền tảng và thông báo giấy phép cần thiết.
