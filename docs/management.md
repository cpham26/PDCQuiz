# Quản trị PDC Quiz

## Mở trang quản trị

Đăng nhập đúng tài khoản Google rồi chọn ảnh đại diện → **Quản trị PDC Quiz**, hoặc mở [trang quản trị](https://pdcquiz.vercel.app/#quan-tri). Trong Thư viện cũng có nút **Quản trị** bên dưới danh sách đề. Tài khoản thường không có quyền mở trang hoặc sửa cấu hình, kể cả khi biết đường dẫn.

![Tổng quan bằng dữ liệu mẫu](images/quiz-admin.png)

## Chọn nhà cung cấp

1. Mở **Nhà cung cấp**. Chọn Google Gemini, DeepSeek, OpenAI, OpenAI Chat hoặc Xingchi. Đọc tên miền và giao thức bên dưới trước khi nhập khóa. Mỗi lựa chọn có một ô lưu riêng.
2. Nhập khóa của đúng dịch vụ. Chọn **Tìm mô hình** để yêu cầu danh sách, hoặc nhập mã mô hình chính xác do dịch vụ cấp. Danh sách không đảm bảo mô hình có thể tạo nội dung hay đọc ảnh.
3. Chọn **Dùng cấu hình này cho AI chung** rồi **Lưu cấu hình**. Mở **Cài đặt**, đặt hạn mức, bật quyền cho tài khoản đã đăng nhập và lưu. Đổi mô hình đã lưu bằng cách để trống ô khóa. Xóa khóa đang dùng sẽ tắt AI chung.
4. Xem **Tổng quan** để biết số lượt từng tính năng, số tài khoản sử dụng và số lượt còn lại. Chọn **Làm mới** để cập nhật. Không có danh sách nội dung câu hỏi hay dữ liệu đề cá nhân.

Xingchi dùng đường dẫn cố định `https://api.xingchiapi.com/v1/responses` và hiện chỉ nhận văn bản. Nếu nhà cung cấp chặn ứng dụng, hãy xác nhận quyền API với họ hoặc chọn nhà cung cấp khác. Hệ thống không tự chuyển khóa hay nội dung sang dịch vụ khác.

## Giới hạn và quyền riêng tư

- Ban đầu AI chung tắt. Mức mặc định là 5 lượt mỗi tài khoản, 50 lượt toàn web mỗi ngày UTC, tối đa 4.096 token trả lời mỗi lượt. Hạn mức đặt lại lúc 7 giờ sáng giờ Việt Nam. Đề dài có thể chia thành nhiều lượt. Yêu cầu đã cấp lượt vẫn được tính nếu nhà cung cấp trả lỗi.
- Ảnh giới hạn 4 tệp mỗi lượt AI chung, tổng dữ liệu mã hóa dưới khoảng 3,9 MB. Nội dung văn bản tối đa 48.000 ký tự mỗi lượt. Nhà cung cấp có thể áp dụng giới hạn thấp hơn và tính phí. Nên đặt trần chi phí tại nhà cung cấp nếu có.
- Thông báo tối đa 240 ký tự, hiển thị cho tài khoản đã đăng nhập khi làm mới. Cài đặt trợ lý áp dụng cho tài khoản đăng nhập. Khách có thể tra cứu hướng dẫn trên máy.
- **Trợ lý** chỉ đưa ra bài hướng dẫn có sẵn. Các gợi ý và tra cứu ngoại tuyến chạy trên thiết bị. Khi dùng AI, chỉ câu hỏi hiện tại được gửi để chọn bài. Không tự gửi nội dung đề, lịch sử hay thông tin tài khoản. Đóng hộp thoại sẽ xóa nội dung trò chuyện khỏi trang.

![Trợ lý trên màn hình điện thoại với dữ liệu giả](images/quiz-assistant.png)

## Vận hành trên máy chủ

Cần [cấu hình đồng bộ](sync.md) và biến môi trường máy chủ `PDC_ADMIN_EMAIL_SHA256` trên Production. Giá trị là SHA-256 dạng hex của địa chỉ Gmail đã xác minh, viết thường và bỏ khoảng trắng ở hai đầu. Biến này xác định một tài khoản. Không có biến hợp lệ thì toàn bộ quyền quản trị và AI chung bị khóa. Không thêm khóa hoặc email vào Git. Triển khai lại sau khi thay biến.

Máy chủ kiểm tra phiên Google, nguồn yêu cầu, mã gắn với phiên và quyền cho từng thao tác. Cấu hình lưu trong Blob riêng tư dưới dạng JWE mã hóa bằng khóa dẫn xuất riêng từ `SESSION_SECRET`. Khi thay bí mật phiên, cần lập kế hoạch chuyển cấu hình trước vì khóa cũ sẽ không giải mã được. Bộ đếm sử dụng mã thay đổi theo ngày và hết hạn sau hai ngày. Giới hạn toàn web và từng người được cập nhật trong cùng một lần ghi có điều kiện. Nếu có xung đột, tải lại rồi thử lại.

Chạy `node tests/management.cjs`, `node tests/providers.cjs` và `node tests/shared-client.cjs` với kho, tài khoản và nhà cung cấp giả lập. Bộ thử kiểm tra cả phiên khách, quyền người dùng thường, hạn mức, gỡ khóa và phản hồi ngoài phạm vi. Chưa kiểm chứng tài khoản trả phí hoặc mô hình thực.
