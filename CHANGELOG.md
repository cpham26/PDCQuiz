# Lịch sử thay đổi PDCQuiz

## 4.5.2

- Giảm giật khi chọn đáp án lần đầu trong Thi thử. Dấu chọn vẫn rộng 17 px và dùng màu chủ đạo. Vòng ngoài và chấm giữa dùng viền và nền đặc để giảm chi phí vẽ ở lần chọn đầu tiên.
- Bổ sung kiểm tra hình học dấu chọn và bài thử tải riêng chạy trên ZIP phát hành. Xem [báo cáo chất lượng](docs/quality-4.5.2.md).

## 4.5.1

- Sửa đồng hồ Thi thử và Sinh tồn khi trình duyệt bận hoặc chuyển nền. Chặn ghi nhận đáp án sau hạn và xử lý trùng khi giữ phím.
- Cập nhật tại chỗ khi chọn đáp án, đặt cờ hoặc ghi chú. Giữ tiêu điểm, trạng thái lật thẻ và không để lộ đáp án của thẻ kế tiếp.
- Đồng bộ màu trong cùng lần vẽ, sửa đảo chiều và kết thúc chuyển động của menu, hộp thoại, thay đổi bố cục và chuyển câu. Giảm lớp làm mờ trùng trên nền đặc, giới hạn phạm vi cập nhật khi kéo thanh kính.
- Tái sử dụng thẻ đề và nội dung tìm kiếm. Giảm công việc ngoài vùng nhìn khi mở thư viện, sửa và xem lại đề dài.
- Hủy tác vụ nhập và xử lý đề đã mất hiệu lực. Giải phóng tài liệu PDF, bảo vệ bản nháp khỏi phản hồi cũ và cô lập bản ghi hỏng khi đọc lịch sử, ghi chú, kỷ lục và sổ câu sai.
- Giới hạn bộ nhớ đệm theo phiên bản và giữ khả năng tải tài nguyên ngoại tuyến trong lúc chuyển phiên bản. Bổ sung kiểm thử hồi quy và [báo cáo chất lượng](docs/quality-4.5.2.md).

## 4.5.0

- Cập nhật thư viện, trình soạn, màn hình làm bài và kết quả. Thêm dạng danh sách, tìm không dấu và nhớ cách hiển thị.
- Dùng xanh lá làm màu mặc định. Thêm chế độ theo hệ thống, giảm trong suốt và giảm chuyển động. Giữ các lựa chọn màu, độ đậm, độ trong suốt và bảng màu cũ.
- Thống nhất trạng thái nhấn, chuyển mục, menu, hộp thoại và thao tác bàn phím. Thêm tiến độ, rút gọn xác nhận nộp bài và bảo vệ bài đang làm khi bấm logo.
- Dùng phông hệ thống, cập nhật hình minh họa và tài nguyên ngoại tuyến. Thêm hướng dẫn, quy chuẩn giao diện và kiểm thử trình duyệt cho tìm kiếm, hiển thị, bàn phím, tùy chọn và làm bài.

## 4.4.5

- Sắp xếp lại JavaScript theo chức năng, tách CSS, tài nguyên và thư viện kèm giấy phép. Giữ ba điểm vào Web/PWA tại thư mục gốc.
- Đồng bộ phiên bản từ `package.json` vào HTML, manifest, bộ nhớ đệm và tên gói. Cấu hình Vercel chỉ xuất bản đầu ra web.
- Thêm quy trình phát hành ZIP web trên máy, SHA-256, xác minh bằng Chrome và dọn gói đã thay thế sau khi xác nhận bản mới.
- Đưa kiểm thử Gemini và DeepSeek vào bộ kiểm thử chính. Bổ sung kiểm thử đóng gói, bảo vệ dữ liệu, khóa tệp và hoạt động ngoại tuyến.

## 4.4.4

- Đổi thương hiệu thành PDCQuiz. Giữ khả năng đọc thư viện, lịch sử, ghi chú, cài đặt và bản sao lưu cũ.
- Cập nhật liên kết chia sẻ sang `pdcquiz.vercel.app` cho bản chạy trên máy và địa chỉ cũ.

## 4.4.3

- Thêm tùy chỉnh màu, độ đậm, độ trong suốt của kính và chế độ sáng tối.
- Hiển thị vị trí cùng lý do cần kiểm tra khi nhập đề, hỗ trợ chuyển tới dòng cần sửa.
