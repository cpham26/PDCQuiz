# Quản trị PDC Quiz

## Mở trang quản trị

Đăng nhập đúng tài khoản Google rồi chọn ảnh đại diện → **Quản trị PDC Quiz**, hoặc mở [trang quản trị](https://pdcquiz.vercel.app/#quan-tri). Trong Thư viện cũng có nút **Quản trị** bên dưới danh sách đề. Tài khoản thường không có quyền mở trang hoặc sửa cấu hình, kể cả khi biết đường dẫn.

![Tổng quan bằng dữ liệu mẫu](images/quiz-admin.png)

Từ bản 4.14.0, tất cả tính năng AI dùng cấu hình và hạn mức do quản trị viên đặt. Nếu từng lưu khóa cá nhân, khóa cũ có thể vẫn còn trên máy. PDC Quiz không đọc, dùng hoặc gửi khóa đó.

## Chọn nhà cung cấp

1. Mở **Nhà cung cấp**. Chọn Google Gemini, DeepSeek, OpenAI, OpenAI Chat hoặc Xingchi. Đọc tên miền và giao thức bên dưới trước khi nhập khóa. Mỗi lựa chọn có một ô lưu riêng.
2. Nhập khóa nếu chưa lưu. Mở **Mô hình** để chọn mã đã lưu, chọn **Tìm mô hình** để lấy danh sách từ nhà cung cấp hoặc chọn **Nhập mã khác…**. Riêng Xingchi còn có nhóm gợi ý từ cấu hình OpenCode. Gợi ý không đảm bảo khóa có quyền sử dụng. **Thử mô hình** gửi một câu toán cố định, dùng một lượt kể cả khi dịch vụ từ chối. Bước thử không gửi đề, không thay đổi khóa hoặc mô hình đang lưu. Kết quả chỉ cho biết có nhận được phản hồi văn bản hay không.
3. Chọn **Dùng cấu hình này cho AI chung** rồi **Lưu cấu hình**. Mở **Cài đặt**, đặt hạn mức, bật quyền cho tài khoản đã đăng nhập và lưu. Đổi mô hình đã lưu bằng cách để trống ô khóa. Xóa khóa đang dùng sẽ tắt AI chung.
4. Xem **Tổng quan** để biết số lượt từng tính năng, số tài khoản sử dụng và số lượt còn lại. Chọn **Làm mới** để cập nhật. Không có danh sách nội dung câu hỏi hay dữ liệu đề cá nhân.

Khi mở lại **Nhà cung cấp**, chọn đúng dịch vụ và tìm dấu **✓ Đã lưu khóa**. Ô nhập luôn trống vì máy chủ không gửi khóa đã lưu về trình duyệt. Bạn có thể đổi mã mô hình và bấm **Lưu cấu hình** mà không cần nhập lại khóa. Trạng thái đã lưu chỉ xác nhận máy chủ có khóa, không xác nhận khóa còn hiệu lực hay còn lượt.

**Tìm mô hình** chỉ kiểm tra quyền xem danh sách. Nếu dịch vụ trả lỗi 401 khi tạo nội dung, hãy kiểm tra hiệu lực của khóa. Với lỗi 403, xem quyền dùng mô hình và quy định của dịch vụ về ứng dụng được phép kết nối. Khi dịch vụ chặn ứng dụng web, hãy liên hệ nhà cung cấp hoặc chọn dịch vụ cho phép tích hợp web. Gửi lại liên tục có thể tốn thêm lượt. Quiz chỉ hiển thị thông báo cố định và không chuyển nội dung lỗi gốc tới trình duyệt.

Xingchi dùng đường dẫn cố định `https://api.xingchiapi.com/v1/responses` với tùy chọn không lưu phản hồi (`store: false`). Một số mô hình có thể nhận ảnh, cần người dùng xác nhận trước khi gửi thử. Không chuyển cờ tính năng, đường dẫn hay thông tin đăng nhập riêng của Codex và OpenCode sang trang web. Nếu nhà cung cấp chặn ứng dụng, hãy xác nhận quyền API với họ hoặc chọn nhà cung cấp khác. Hệ thống không tự chuyển khóa hay nội dung sang dịch vụ khác.

## Giới hạn và quyền riêng tư

- Ban đầu AI chung tắt. Mức mặc định là 5 lượt mỗi tài khoản, 50 lượt toàn web mỗi ngày UTC, tối đa 4.096 token trả lời mỗi lượt. Hạn mức đặt lại lúc 7 giờ sáng giờ Việt Nam. Đề dài có thể chia thành nhiều lượt. Yêu cầu đã cấp lượt vẫn được tính nếu nhà cung cấp trả lỗi.
- Tạo đề, rà soát, đọc ảnh và giải thích câu sai nhận tối đa 48.000 ký tự văn bản mỗi lượt. Chỉ tính năng đọc ảnh và trợ lý nhận ảnh với mô hình có hỗ trợ. Nhà cung cấp có thể áp dụng giới hạn thấp hơn và tính phí. Nên đặt trần chi phí tại nhà cung cấp nếu có.
- Thông báo tối đa 240 ký tự, hiển thị cho tài khoản đã đăng nhập khi làm mới.

## Tùy chỉnh hạn mức

Trong Quản trị → Cài đặt, nhập số lượt mỗi ngày hoặc chọn **Không giới hạn** riêng cho mỗi người hoặc toàn web. Mỗi giới hạn còn bật vẫn được áp dụng. Chọn cả hai để bỏ giới hạn lượt trong ngày. Việc này có thể làm tăng phí API. Giới hạn mỗi yêu cầu và hạn mức của nhà cung cấp vẫn áp dụng. Lưu cài đặt rồi tải lại trang. Thay đổi không xóa lượt đã dùng.

## Trợ lý PDC Quiz

Bật AI chung và quyền trò chuyện để tài khoản đã đăng nhập có thể hỏi tiếp về cách dùng PDC Quiz, soạn, kiểm tra và giải thích đề. Trợ lý không tự sửa hoặc công khai đề. Khách và người dùng ngoại tuyến vẫn tra cứu được hướng dẫn miễn phí ngay trên máy.

Mỗi lần gọi mô hình dùng một lượt. Khi một câu hỏi cần nhiều lượt, máy chủ kiểm tra số lượt còn lại trước mỗi phần và tính từng lượt thực sự cấp. Không đặt trước toàn bộ số lượt, nên người dùng khác vẫn có thể dùng hết hạn mức chung trong khi đọc. Khi người dùng nhấn **Gửi**, máy chủ chuyển câu hỏi, tối đa 6 cặp hỏi đáp gần nhất (tối đa 12.000 ký tự lịch sử) và nội dung các tệp còn đính kèm tới nhà cung cấp đã chọn. Ứng dụng không gửi tên tệp. Xem [định dạng và giới hạn tệp](usage.md#đính-kèm-tài-liệu) trước khi chọn mô hình.

Đóng trợ lý hoặc bắt đầu cuộc trò chuyện mới sẽ xóa hội thoại khỏi bộ nhớ của trang. PDC Quiz đếm số lượt dùng AI và không lưu hội thoại hay nội dung tệp đính kèm vào kho đồng bộ. Nhà cung cấp xử lý dữ liệu theo chính sách riêng.

![Trợ lý trên màn hình điện thoại với dữ liệu giả](images/quiz-assistant.png)

Máy chủ chờ tối đa 210 giây cho mỗi yêu cầu tạo nội dung, trình duyệt chờ 235 giây. Giới hạn thời gian của hàm Vercel là 270 giây. Với OpenAI Responses và Xingchi, trợ lý có thể hiện từng đoạn văn bản sau khi kiểm tra chủ đề và lọc nội dung. Chỉ câu trả lời hoàn chỉnh mới được đưa vào lịch sử. Nếu dịch vụ trả JSON một lần, Quiz chờ kết quả đó. Khi dịch vụ báo rõ rằng không hỗ trợ trả lời từng đoạn, lần gửi kế tiếp trong cùng trang với cùng cấu hình sẽ dùng chế độ thông thường.

Quiz không gọi AI để giữ kết nối hay tự gửi lại khi lỗi. Bộ đếm trong trợ lý chỉ tính lượt chat mà máy chủ đã báo nhận trong tab, tách riêng với hạn mức ngày ở Quản trị và cách nhà cung cấp tính phiên. Khi người dùng chọn hỏi tiếp từ đoạn chat, Quiz bỏ tệp khỏi lượt đó và chỉ gửi câu hỏi cùng lịch sử gần nhất.

## Vận hành trên máy chủ

Cần [cấu hình đồng bộ](sync.md) và biến môi trường máy chủ `PDC_ADMIN_EMAIL_SHA256` trên Production. Giá trị là SHA-256 dạng hex của địa chỉ Gmail đã xác minh, viết thường và bỏ khoảng trắng ở hai đầu. Biến này xác định một tài khoản. Không có biến hợp lệ thì toàn bộ quyền quản trị và AI chung bị khóa. Không thêm khóa hoặc email vào Git. Triển khai lại sau khi thay biến.

Máy chủ kiểm tra phiên Google, nguồn yêu cầu, mã gắn với phiên và quyền cho từng thao tác. Cấu hình lưu trong Blob riêng tư dưới dạng JWE mã hóa bằng khóa dẫn xuất riêng từ `SESSION_SECRET`. Khi thay bí mật phiên, cần lập kế hoạch chuyển cấu hình trước vì khóa cũ sẽ không giải mã được. Bộ đếm sử dụng mã thay đổi theo ngày và hết hạn sau hai ngày. Giới hạn toàn web và từng người được cập nhật trong cùng một lần ghi có điều kiện. Nếu có xung đột, tải lại rồi thử lại.

Chạy `node tests/management.cjs`, `node tests/providers.cjs` và `node tests/shared-client.cjs` với kho, tài khoản và nhà cung cấp giả lập. Bộ thử kiểm tra cả phiên khách, quyền người dùng thường, hạn mức, gỡ khóa và phản hồi ngoài phạm vi. Chưa kiểm chứng tài khoản trả phí hoặc mô hình thực.
