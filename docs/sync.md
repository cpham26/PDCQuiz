# PDC Quiz · Đồng bộ

## Đồng bộ đề giữa các thiết bị

1. Trên trang web đã bật đồng bộ, mở **… → Đăng nhập Google**. Đăng nhập xong, đề trên máy vẫn ở nguyên trên máy.
2. Để gửi bản sao, mở **Chọn đề trên máy để gửi**, đánh dấu từng đề rồi chọn **Gửi đề đã chọn** và xác nhận. Để chỉ mở thư viện tài khoản, chọn **Đồng bộ**.
3. Trên thiết bị khác, đăng nhập cùng tài khoản và nhấn **Đồng bộ**. Trong thư viện tài khoản, lưu, sửa hoặc xóa đề sẽ cập nhật trực tuyến. Nhấn **Đồng bộ** để nhận thay đổi từ thiết bị khác. Nếu có xung đột, tải bản soạn về JSON trước khi tải lại thư viện.
4. Chọn **Về thư viện trên máy** để học ngoại tuyến. Trên máy dùng chung, hãy **Đăng xuất** khi còn mạng và kiểm tra đã thoát. Việc trở về thư viện máy không kết thúc phiên.

Chỉ đề và ảnh được đồng bộ. Lịch sử, ghi chú và câu sai khi học trong thư viện tài khoản chỉ tồn tại trong phiên làm việc, mất khi tải lại trang hoặc thoát. Bản trên máy và các tệp đã tải về vẫn có thể được người dùng chung máy xem. Hãy lưu bản soạn trước khi hết phiên hoặc chuyển trang.

Mỗi tài khoản có tối đa 500 đề, tổng cộng 24 MB sau nén và 80 MB trước nén. Mỗi ngày UTC có tối đa 12 lần ghi, 20 lần nhận và 72 MB tải lên. Khi kho đầy hoặc mất kết nối, tải bản soạn về JSON để giữ dữ liệu. Bản mở trực tiếp từ ZIP dùng thư viện trên máy.

Ảnh minh họa dùng tài khoản giả và tên đề chứa ký tự đánh dấu để kiểm tra cách hiển thị văn bản.

![Chọn đề trên máy](images/sync.png)
![Nhận đề trên điện thoại](images/sync-phone.png)

## Cấu hình máy chủ

Triển khai từ gốc dự án với `vercel.json`, `api/sync.js`, `server/sync.cjs`, `src/sync-schema.js` và các phụ thuộc đã khóa. Hàm POST `/api/sync` chạy ở `sin1`. Dùng kho Vercel Blob **Private** cùng vùng. Đặt các biến trong môi trường máy chủ, giữ bí mật ngoài Git và gói tĩnh.

| Biến | Giá trị |
| --- | --- |
| GOOGLE_CLIENT_ID | Client ID công khai loại Web application. Chọn đối tượng External và mở cho mọi tài khoản Google khi sẵn sàng. |
| SESSION_SECRET | Chuỗi ngẫu nhiên riêng ít nhất 32 ký tự, nên tạo từ 32 byte ngẫu nhiên. Đổi khóa sẽ kết thúc phiên cũ. |
| BLOB_READ_WRITE_TOKEN | Token đọc ghi do kho riêng cấp cho Production. |
| APP_ORIGIN | Tùy chọn. Mặc định `https://pdcquiz.vercel.app`. Dùng đúng origin HTTPS, không có dấu gạch chéo cuối. |

Thêm origin này vào Authorized JavaScript origins. Đăng nhập bằng cửa sổ bật lên, không cần URL chuyển hướng hoặc client secret. Thiếu biến bắt buộc thì API bị khóa. Không dùng chung kho và bí mật với môi trường thử.

## Phiên và hạn mức

Máy chủ xác minh chữ ký, thời gian, bên phát hành, ứng dụng nhận và nonce dùng một lần. Quyền đọc ghi gắn với định danh sub qua phiên 2 giờ. Cookie dùng Secure, HttpOnly và SameSite Strict. Yêu cầu phải cùng origin và có tiêu đề riêng. Người sử dụng trình duyệt có thể xem dữ liệu đã tải trong phiên của mình bằng công cụ phát triển. Không chia sẻ hồ sơ trình duyệt đang đăng nhập.

Mỗi lần lưu gửi toàn bộ thư viện tài khoản đã nén, chia tối đa 8 phần, mỗi phần 3 MB. Máy chủ kiểm tra nội dung, mã băm và phiên bản trước khi thay thế. Tải về theo luồng. Giới hạn bổ sung mỗi ngày UTC gồm 8 lần đăng nhập và 32 phần tải lên. Yêu cầu thất bại sau khi giữ lượt vẫn tính hạn mức. Tệp tạm có thời hạn một ngày. Bộ đếm theo phút chỉ áp dụng trên từng tiến trình.

Hạn mức dịch vụ dùng chung cho toàn dự án. Tài khoản mới cũng tiêu thụ lượt đọc ghi. Theo dõi dung lượng, lượt thao tác và lưu lượng. Nên giới hạn tần suất tại cổng vào cho /api/sync trước khi mở rộng. Kiểm thử giả không xác nhận hạn mức, xác thực hoặc truyền theo luồng trên dịch vụ thật.

## Đề công khai và quyền xem

- Từ **Thư viện → Đề công khai**, chọn đề để xem câu hỏi, ảnh và đáp án hoặc bấm **Làm bài**. Dùng **Xem thêm** để đọc tiếp đề dài. Khách có thể mở liên kết trực tiếp khi có mạng, không cần đăng nhập hay thêm đề vào máy.
- Ảnh tròn hoặc chữ viết tắt trên thanh trên cùng mở tài khoản. Khi gửi đề từ máy, đánh dấu từng đề rồi chọn **Riêng tư** hoặc **Công khai**. Khi lưu vào tài khoản, kiểm tra lại quyền trước khi xác nhận. Tối đa 12 đề công khai mỗi tài khoản. Đề cũ và đề mới mặc định riêng tư.
- Nếu gửi lại đề giống hệt, quyền đã có trong tài khoản được giữ nguyên. Để đổi, mở **… → Quyền riêng tư và liên kết** trên thẻ đề. Tại đây bạn cũng có thể sao chép liên kết công khai.
- Đề công khai có thể được bất kỳ ai đọc và sao chép, gồm cả ảnh và đáp án. Chuyển lại thành riêng tư hoặc xóa để ngăn lượt mở mới. Đăng lại tạo liên kết khác. Các bản sao đã tải và liên kết nhúng từ thư viện trên máy không thể thu hồi.

![Quyền riêng tư trên điện thoại](images/access.png)
![Danh sách mở cho khách](images/public.png)
![Xem đề với ảnh thử nghiệm](images/public-preview.png)

### Vận hành

Không cần biến mới. Mã ngẫu nhiên 128 bit trong `#p=…` trỏ tới một mục trong kho riêng. Máy chủ đối chiếu với quyền và nội dung trong cùng phiên bản thư viện. Gỡ quyền qua menu không cần gửi lại ảnh và không tiêu tốn lượt lưu đề hằng ngày. Khi ghi thất bại, hãy đồng bộ lại để kiểm tra trạng thái. Nếu dọn chỉ mục gặp lỗi, mã cũ không có trong phiên bản hiện hành vẫn bị từ chối. Có thể còn mục chỉ dẫn dư trong kho.

Danh sách phân trang 6 đề mỗi lần. Mỗi lượt đọc trang dùng một lệnh liệt kê và tối đa 12 lần đọc kho. Lượt mở một đề đọc mục chỉ dẫn và thư viện nén của chủ sở hữu trên máy chủ, chỉ trả dữ liệu đề được phép. Giới hạn mỗi phút trên một IP ở từng tiến trình là 20 yêu cầu công khai, trong đó tối đa 10 lượt tải đề. Đây không phải giới hạn toàn hệ thống. Nhiều người cùng mạng có thể bị giới hạn. Theo dõi chi phí lưu lượng, lượt đọc và lượt liệt kê của cả dự án. Thư viện có đề công khai yêu cầu máy khách từ 4.9.0.
