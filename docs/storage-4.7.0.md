# PDC Quiz 4.7.0 · Nhập và lưu đề nhiều ảnh

## Kết quả trên dữ liệu giả

Dùng hồ sơ trình duyệt riêng, máy chủ vòng lặp cục bộ và tệp tạo trong bộ nhớ. Trình duyệt chạy trên máy phát triển. Khi kiểm tra ngoại tuyến, bộ thử dừng máy chủ và ngắt mạng trong hồ sơ thử.

| Tình huống | Kết quả |
| --- | --- |
| Bản 4.6.1, bấm Lưu đề với PNG 1280 × 1280 | Chuỗi ảnh 8.773.602 ký tự làm thao tác ghi toàn bộ thư viện báo `QuotaExceededError`. Thư viện vẫn có 0 đề. |
| Bản 4.7.0, cùng cách tạo ảnh | Lưu được một đề kể cả khi gọi lưu hai lần trong cùng lượt. Thẻ mở lại thấy ID đã lưu, SHA-256 của ảnh khớp sau tải lại. Làm bài hiển thị đúng kích thước. Khi trả lời sai, ảnh còn trong sổ câu sai sau khi tải lại. |
| Mẫu Word giả 94 câu, 38 ảnh nhỏ, tiêu đề riêng, đáp án X trước nhãn | ZIP 4.6.1 đọc 76 câu, 28 câu có ảnh và 0 đáp án đúng được nhận diện. Bản 4.7.0 đọc 94 câu, 38 ảnh và 94 đáp án. Đây là số liệu trên cấu trúc giả, có thể khác các tệp khác. |
| Word giả gồm 38 PNG phân biệt, tệp khoảng 5,69 MB | Thử có đủ đáp án và bỏ một dấu X ở câu 84. Nhận đúng 94/94 và 93/94. Chỉ yêu cầu sửa câu 84 trong lượt thiếu. Sau khi bổ sung dấu sao, cả hai đề lưu được và mở lại ngoại tuyến. Kiểm tra nội dung, thứ tự bốn lựa chọn, đáp án của từng câu và SHA-256 của từng ảnh. |
| Nâng cấp trên cùng địa chỉ | Nạp ZIP 4.6.1, tạo dữ liệu giả, thay bộ tệp bằng bản dựng 4.7.0. Sau cập nhật service worker và mở lại ngoại tuyến, ID đề và câu sai, ghi chú, lịch sử còn nguyên. Thử sửa, tạo bản sao, nhập JSON và mở lại. |
| Đề nhỏ | Lưu và làm bài mở đúng bảng thiết lập. Vào bài và tải lại vẫn thấy đề nhỏ cùng đề cũ. |
| Lỗi ghi và thao tác từ thẻ cũ | Mô phỏng hết chỗ khi ghi chỉ mục và chặn mở IndexedDB. Giữ bản soạn, tải JSON có ảnh khớp trong lượt hết chỗ. Từ chối thao tác xóa từ phiên bản cũ. Xóa hết rồi nạp lại với dữ liệu cũ còn trong kho chuỗi vẫn thấy thư viện rỗng. |
| Hủy giữa quá trình chuyển dữ liệu | Chủ động hủy giao dịch sau khi yêu cầu ghi chỉ mục báo thành công. Chuỗi cũ vẫn nguyên vẹn và lần nạp kế tiếp chuyển lại thành công. |

## Quy tắc lưu

- `src/storage.js` quản lý `pdcquiz_library`. Kho `quizzes` và `mistakes` lưu từng bản ghi. Kho `index` lưu thứ tự và mã phiên bản theo từng nhóm. Chỉ ghi lại bản ghi thay đổi. Khi hai trường ảnh đầu tiên trùng nhau, chỉ lưu một lần và phục hồi trường tương thích lúc đọc.
- Nếu chưa có chỉ mục, đọc dữ liệu cũ, chuẩn hóa ID bằng quy tắc hiện có và ghi cùng chỉ mục trong một giao dịch. Với dữ liệu cũ hỏng một phần, giữ nguồn và sao lưu chuỗi gốc trong `recovery`. Chỉ giải phóng chuỗi hợp lệ khi giao dịch hoàn tất và nguồn chưa đổi. Chỉ mục rỗng ghi nhận trạng thái đã xóa hết.
- So sánh phiên bản trong cùng giao dịch ghi. Trình duyệt chỉ cập nhật thư viện đang hiển thị sau khi giao dịch hoàn tất. Nếu ghi thất bại, dùng **Tải bản JSON** để giữ bản soạn và ảnh. Đóng các thẻ cũ khi nâng cấp. Bản cũ chỉ đọc được kho chuỗi trước khi chuyển.
- Lịch sử lưu điểm và thông tin phiên. Sổ câu sai giữ ảnh độc lập để ôn lại sau khi xóa đề. Ghi chú, lịch sử, tùy chọn vẫn dùng bộ nhớ chuỗi.

## Kiểm tra lại và giới hạn

Chạy `node tools/test.cjs` và `node tools/web.cjs`. Hai tệp `tests/storage.cjs` và `tests/word-layout.cjs` cũng chạy trên ZIP cục bộ trong quy trình phát hành. Lượt thử với chuỗi PNG lớn tái hiện giới hạn thật của bộ nhớ chuỗi. Lỗi hết dung lượng IndexedDB, chặn quyền và hủy giao dịch được tạo có kiểm soát. Chưa thử ghi đến khi ổ đĩa thật đầy hoặc dùng thiết bị di động thật.

Ứng dụng vẫn nạp các bản ghi của thư viện vào bộ nhớ khi khởi động. Hạn mức trình duyệt, kích thước tối đa mỗi bản ghi và RAM vẫn giới hạn đề rất lớn. Dữ liệu chỉ ở trên trình duyệt theo từng địa chỉ. Xóa dữ liệu trang sẽ mất dữ liệu cục bộ. Sao lưu JSON để chuyển đề giữa các địa chỉ. Tệp sao lưu đề không chứa lịch sử, ghi chú và sổ câu sai.
