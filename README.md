# PDCQuiz v4.4.4

[Mở PDCQuiz trên web](https://pdcquiz.vercel.app/)

PDCQuiz giúp bạn tạo đề trắc nghiệm từ văn bản, Word hoặc PDF, luyện tập và theo dõi kết quả ngay trong trình duyệt. Ứng dụng dùng HTML, CSS và JavaScript thuần. Thư viện đề và lịch sử làm bài được lưu trên thiết bị.

**Chuyển thư viện sang tên miền mới** bằng cách mở [trang cũ](https://web-thi-trac-nghiem-omega.vercel.app/) trong trình duyệt đã lưu đề, chọn **… → Sao lưu thư viện**, rồi chọn **… → Khôi phục từ JSON** trên [trang mới](https://pdcquiz.vercel.app/). Tệp JSON chỉ chứa thư viện đề. Lịch sử, ghi chú, cài đặt và khóa API vẫn ở trình duyệt trên tên miền cũ.

## Khởi chạy

Bạn có thể mở trực tiếp [index.html](./index.html) để dùng thử. Giữ nguyên cấu trúc thư mục của dự án.

Để cài đặt ứng dụng và dùng ngoại tuyến, hãy chạy một trong hai lệnh sau tại thư mục dự án, rồi mở [http://localhost:3000](http://localhost:3000).

| Công cụ | Lệnh |
| --- | --- |
| Python | `python -m http.server 3000` |
| Node.js | `npx serve -l 3000` |

**Khi nâng cấp lên 4.4.4**, hãy mở lại đúng địa chỉ web trong cùng trình duyệt. PDCQuiz tự chuyển thư viện, lịch sử, ghi chú và cài đặt từ phiên bản trước. Nếu bạn đổi địa chỉ hoặc trình duyệt, hãy xuất bản sao lưu JSON ở nơi cũ rồi nhập vào nơi mới. Bản sao lưu JSON cũ vẫn dùng được.

Thư viện mới bắt đầu trống. Khi nâng cấp, ứng dụng chỉ gỡ ba đề mẫu còn nguyên nội dung. Các đề đã chỉnh sửa vẫn được giữ lại.

## Tạo và kiểm tra đề

1. Chọn **Tạo đề** để soạn từng câu hoặc dán văn bản. Chọn **Tải đề lên** để nhập tệp Word (`.docx`) hoặc PDF (`.pdf`).
2. Mở **Cần kiểm tra** để xem số câu, dòng và nguyên nhân lỗi. Bấm **Sửa** để đến đúng dòng trong ô nhập. Danh sách cập nhật khi bạn sửa nội dung.
3. Kiểm tra mỗi câu có nội dung, ít nhất hai phương án và đúng một đáp án. Bạn có thể lưu từ cả hai thẻ chỉnh sửa. Nếu trình duyệt hết dung lượng, bản nháp vẫn ở trên màn hình.

| Nguồn | Cách nhận diện |
| --- | --- |
| Văn bản | Dùng `*A.` trước phương án đúng hoặc ghi `Đáp án: A` hay `Key: A` cuối câu. Thêm lời giải bằng `Giải thích: ...`. |
| Word | Ứng dụng tách phương án trên cùng dòng hoặc trong bảng, trích xuất hình minh họa và dùng màu chữ, màu nền, gạch chân để nhận diện đáp án. |
| PDF | Ứng dụng hỗ trợ bố cục hai cột và bảng đáp án cuối tài liệu. Hãy đối chiếu thứ tự câu và đáp án trong phần xem trước. |

**Trộn từ thư viện** dùng các câu hợp lệ trong đề đã lưu và hoạt động ngoại tuyến. Để trống chủ đề nếu muốn chọn từ tất cả các môn.

**Tạo đề bằng AI** cho phép nhập chủ đề. Khi dùng Google Gemini hoặc DeepSeek, bạn có thể chọn mô hình và kiểm tra khóa API riêng của từng nhà cung cấp. Với đề nhập sẵn, bạn có thể xem lại và hoàn tác từng câu đã được bộ lọc sửa.

## Làm bài và xem kết quả

| Chế độ | Cách sử dụng |
| --- | --- |
| Ôn tập | Xem đáp án và lời giải ngay sau khi chọn. Có thể tự động chuyển câu sau 0,5 giây hoặc làm lại từ đầu. |
| Thi thử | Theo dõi thời gian còn lại và đánh dấu câu cần xem lại. Bài tự nộp khi hết giờ. |
| Flashcard | Lật thẻ để xem đáp án rồi chọn **Cần ôn lại** hoặc **Đã thuộc**. |
| Sinh tồn | Bắt đầu với 3 mạng và 15 giây mỗi câu. Trả lời đúng được cộng 5 giây. |

Sau khi nộp bài, bạn có thể xem điểm trên thang 10, tỷ lệ đúng và biểu đồ tiến độ. Câu bỏ trống được thống kê riêng. Sổ tay câu sai và nút làm lại câu sai chỉ lấy các câu bạn đã trả lời sai.

## Thư viện và chia sẻ

- Tìm theo tên, mô tả hoặc môn học. Mở **…** cạnh bộ lọc để sao lưu, khôi phục, xem phím tắt hoặc xóa thư viện.
- Mở **…** trên từng thẻ đề để chia sẻ, trộn mã, xuất hoặc xóa đề. Bạn cũng có thể xuất Word hoặc in đề.
- **Liên kết chia sẻ có cả đáp án và lời giải.** Nếu cần gửi kèm ảnh nhúng, hãy xuất JSON.

## Giao diện

Mở **Tùy chỉnh giao diện** bằng biểu tượng bảng màu. Bạn có thể chọn **Sáng** hoặc **Tối** độc lập với **Có màu** hoặc **Đen trắng**. Ảnh trong đề giữ nguyên màu gốc.

Ở chế độ **Có màu**, chọn một trong tám màu mẫu, dùng bộ chọn màu hoặc nhập mã HEX như `#16A263`. Kéo **Độ đậm màu** và **Độ trong suốt của kính** để xem thay đổi. Nút **Mặc định** khôi phục nền sáng, màu xanh lam, độ đậm 50% và độ trong suốt 35%.

Trên trình duyệt hỗ trợ, bấm biểu tượng bốn góc cạnh nút âm thanh để vào hoặc thoát toàn màn hình.

## Phím tắt

| Phím | Thao tác |
| --- | --- |
| `A` – `D` hoặc `1` – `4` | Chọn phương án trắc nghiệm |
| `←` hoặc `J` / `→` hoặc `K` | Về câu trước / sang câu tiếp theo |
| Phím cách | Lật Flashcard |
| `1` / `2` khi học Flashcard | Cần ôn lại / Đã thuộc |
| `F` | Đặt hoặc bỏ cờ đánh dấu |
| `Z` | Bật hoặc tắt chế độ tập trung |
| `S` | Bật hoặc tắt âm thanh |
| `T` | Đổi sáng và tối |
| `?` / `Esc` | Mở bảng phím tắt / đóng hộp thoại |

## Kiểm thử

Dùng Node.js 20 trở lên và chạy `npm test` hoặc `node --test tests/pdcquiz.test.js` tại thư mục dự án. Bộ kiểm thử dùng bộ nhớ tạm và tệp Word trong thư mục `tests`. Bạn không cần khóa API.

Dự án đã kèm JSZip để đọc và xuất Word, cùng PDF.js và tệp worker để phân tích PDF.
