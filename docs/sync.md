# PDC Quiz · Đồng bộ

## Đồng bộ đề giữa các thiết bị

Chọn **biểu tượng tài khoản** trên thanh trên cùng để đăng nhập Google. Khi đã đăng nhập, chọn ảnh hoặc chữ cái tại cùng vị trí để đồng bộ và đăng xuất. Bạn vẫn có thể mở tài khoản qua menu **…** của Thư viện.

Trình duyệt giữ đăng nhập khi tải lại trang hoặc mở lại trình duyệt. Việc mở ứng dụng không tự gửi đề. Trên máy dùng chung, hãy **Đăng xuất** khi có mạng và kiểm tra biểu tượng đã trở về hình người. Đóng tab không đăng xuất. Xóa cookie, sử dụng cửa sổ riêng tư, hết hạn hoặc thu hồi phiên có thể khiến bạn phải đăng nhập lại. Phiên cũ của bản 4.10.0 sẽ hết hạn như trước, bạn cần đăng nhập lại một lần để dùng phiên dài hạn.

1. Vào Thư viện khi muốn đồng bộ. Đề trên máy vẫn ở nguyên trên máy. Khi đang soạn, sửa hoặc làm bài, các thao tác đổi thư viện tạm ẩn.
2. Để gửi bản sao, mở **Chọn đề trên máy để gửi**, đánh dấu từng đề rồi chọn **Gửi đề đã chọn** và xác nhận. Để chỉ mở thư viện tài khoản, chọn **Đồng bộ**.
3. Trên thiết bị khác, đăng nhập cùng tài khoản và nhấn **Đồng bộ**. Trong thư viện tài khoản, lưu, sửa hoặc xóa đề sẽ cập nhật trực tuyến. Nhấn **Đồng bộ** để nhận thay đổi từ thiết bị khác. Nếu có xung đột, tải bản soạn về JSON trước khi tải lại thư viện.
4. Chọn **Về thư viện trên máy** để học ngoại tuyến. Trên máy dùng chung, hãy **Đăng xuất** khi còn mạng và kiểm tra đã thoát. Việc trở về thư viện máy không kết thúc phiên.

Đồng bộ đề chỉ chuyển đề và ảnh. Lịch sử trò chuyện có [kho riêng theo tài khoản](usage.md#trò-chuyện-mới-và-lịch-sử). Lịch sử làm bài, ghi chú và câu sai khi học trong thư viện tài khoản chỉ tồn tại trong phiên làm việc, mất khi tải lại trang hoặc thoát. Bản trên máy và các tệp đã tải về vẫn có thể được người dùng chung máy xem. Hãy lưu bản soạn trước khi hết phiên hoặc chuyển trang.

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

Máy chủ xác minh chữ ký, thời gian, bên phát hành, ứng dụng nhận và nonce dùng một lần. Quyền đọc ghi gắn với định danh sub qua bản ghi phiên trong kho riêng. Cookie dùng Secure, HttpOnly và SameSite Strict. Yêu cầu phải cùng origin và có tiêu đề riêng. Người sử dụng trình duyệt có thể xem dữ liệu đã tải trong phiên của mình bằng công cụ phát triển. Không chia sẻ hồ sơ trình duyệt đang đăng nhập.

Phiên mới có cookie 365 ngày. Khi kiểm tra phiên sau ít nhất 30 ngày kể từ lần cấp hoặc gia hạn gần nhất, máy chủ thử gia hạn thêm một chu kỳ 365 ngày tính từ lúc đó. Bản ghi phiên có thời hạn dọn dẹp 370 ngày kể từ lần ghi. Cookie và bản ghi phải cùng hợp lệ. Gia hạn dùng ETag và kiểm tra lại bản ghi để không tạo lại phiên đã bị xóa. Nếu ghi thất bại, phiên hiện tại còn hiệu lực vẫn dùng được khi máy chủ đọc lại được bản ghi. Các phiên cũ thiếu hạn gia hạn chỉ hoạt động đến hạn gốc.

Đăng xuất xóa bản ghi và cookie của phiên này, các tab trong cùng hồ sơ nhận thông báo để dọn giao diện. Thiết bị khác giữ phiên riêng. Khi quay lại trang dữ liệu tài khoản mà chưa kiểm tra được phiên, ứng dụng có thể yêu cầu kết nối lại. Hãy giữ tab mở để không mất bản soạn. Ghi có thời hạn dài tốn thêm lượt thao tác kho, theo dõi hạn mức khi có nhiều tài khoản. Không cần thêm biến môi trường.

Mỗi lần lưu gửi toàn bộ thư viện tài khoản đã nén, chia tối đa 8 phần, mỗi phần 3 MB. Máy chủ kiểm tra nội dung, mã băm và phiên bản trước khi thay thế. Tải về theo luồng. Giới hạn bổ sung mỗi ngày UTC gồm 8 lần đăng nhập và 32 phần tải lên. Yêu cầu thất bại sau khi giữ lượt vẫn tính hạn mức. Tệp tạm có thời hạn một ngày. Bộ đếm theo phút chỉ áp dụng trên từng tiến trình.

Hạn mức dịch vụ dùng chung cho toàn dự án. Tài khoản mới cũng tiêu thụ lượt đọc ghi. Theo dõi dung lượng, lượt thao tác và lưu lượng. Nên giới hạn tần suất tại cổng vào cho /api/sync trước khi mở rộng. Kiểm thử giả không xác nhận hạn mức, xác thực hoặc truyền theo luồng trên dịch vụ thật.

## Đề công khai và quyền xem

- **Thư viện đề thi** hiển thị đề của bạn trước, tiếp theo là đề công khai của mọi người. Đề trên máy và thư viện tài khoản vẫn tách riêng. Nếu bạn đã mở thư viện tài khoản, đề bạn công khai chỉ xuất hiện một lần. Đề khác cùng tên vẫn được giữ.
- Chọn thẻ **Công khai** của người khác hoặc bấm **Xem đề** để xem câu hỏi, ảnh, đáp án, làm bài hoặc sao chép liên kết. Khách không cần đăng nhập. Những thẻ này chỉ xuất hiện khi có mạng, không tham gia sao lưu, đồng bộ hay thống kê cá nhân.
- Số cạnh tiêu đề đếm các thẻ đã tải phù hợp với bộ lọc. Cuộn xuống cuối để nhận thêm đề hoặc bấm **Xem thêm**. Tìm kiếm và lọc môn tự kiểm tra thêm một số trang. Bấm **Tìm tiếp** nếu vẫn còn trang chưa kiểm tra. Khi mất mạng, bạn vẫn có thể học với đề trên máy.
- Ảnh tròn hoặc chữ viết tắt trên thanh trên cùng mở tài khoản. Khi gửi đề từ máy, đánh dấu từng đề rồi chọn **Riêng tư** hoặc **Công khai**. Khi lưu vào tài khoản, kiểm tra lại quyền trước khi xác nhận. Tối đa 12 đề công khai mỗi tài khoản. Đề cũ và đề mới mặc định riêng tư.
- Khi gửi lại đề giống hệt, chọn **Công khai** và xác nhận để đăng đề. Lựa chọn mặc định giữ các liên kết đang có. Để thu hồi hoặc sao chép liên kết, mở **… → Quyền riêng tư và liên kết** trên thẻ đề trong thư viện tài khoản.
- Đề công khai có thể được bất kỳ ai đọc và sao chép, gồm cả ảnh và đáp án. Chuyển lại thành riêng tư hoặc xóa để ngăn lượt mở mới. Đăng lại tạo liên kết khác. Các bản sao đã tải và liên kết nhúng từ thư viện trên máy không thể thu hồi.

![Quyền riêng tư trên điện thoại](images/access.png)
![Thư viện có cả đề công khai](images/public.png)
![Xem đề với ảnh thử nghiệm](images/public-preview.png)

### Vận hành

Không cần biến mới. Mã ngẫu nhiên 128 bit trong `#p=…` trỏ tới một mục trong kho riêng. Máy chủ đối chiếu với quyền và nội dung trong cùng phiên bản thư viện. Gỡ quyền qua menu không cần gửi lại ảnh và không tiêu tốn lượt lưu đề hằng ngày. Khi ghi thất bại, hãy đồng bộ lại để kiểm tra trạng thái. Nếu dọn chỉ mục gặp lỗi, mã cũ không có trong phiên bản hiện hành vẫn bị từ chối. Có thể còn mục chỉ dẫn dư trong kho.

Danh sách phân trang 6 đề mỗi lần. Mỗi lượt đọc trang dùng một lệnh liệt kê và tối đa 12 lần đọc kho. Lượt mở một đề đọc mục chỉ dẫn và thư viện nén của chủ sở hữu trên máy chủ, chỉ trả dữ liệu đề được phép. Giới hạn mỗi phút trên một IP ở từng tiến trình là 20 yêu cầu công khai, trong đó tối đa 10 lượt tải đề. Đây không phải giới hạn toàn hệ thống. Nhiều người cùng mạng có thể bị giới hạn. Theo dõi chi phí lưu lượng, lượt đọc và lượt liệt kê của cả dự án. Thư viện có đề công khai yêu cầu máy khách từ 4.9.0.

### Danh sách trong Thư viện

Trình duyệt chỉ ghép thẻ khi hiển thị và loại trùng theo mã liên kết đang thuộc thư viện tài khoản. Yêu cầu danh sách không chứa cookie, khóa phiên, nội dung tìm kiếm hoặc định danh đề riêng. Mỗi trang chỉ lấy thông tin tóm tắt công khai. Đề xuất bản từ 4.9.0 thiếu dữ liệu môn và thời gian trong phần tóm tắt sẽ hiện “Chưa phân môn” cho tới lần chủ sở hữu lưu lại. Liên kết cũ vẫn hoạt động.

Mỗi đợt tự tải tối đa 4 trang, mỗi trang 6 mục. Cuộn chủ động xuống cuối vẫn tiếp tục lấy thêm từng trang. Dữ liệu thẻ chỉ giữ trong bộ nhớ trang, làm mới khi có mạng trở lại hoặc khi quay lại Thư viện sau hơn 90 giây kể từ lần tải đầu. Việc gỡ đề ở thiết bị khác có thể chưa phản ánh ngay trên thẻ. Mỗi lần mở đều kiểm tra lại quyền. Nếu máy chủ từ chối vì liên kết đã bị gỡ, ứng dụng bỏ thẻ đó.
