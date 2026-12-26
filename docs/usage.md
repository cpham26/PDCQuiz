# PDC Quiz · Hướng dẫn sử dụng

<img src="../assets/branding/PDC%20Quiz%20192.png" alt="PDC Quiz" width="64" height="64">

1. Giải nén toàn bộ ZIP. Mở `index.html` để sử dụng trực tiếp. Giữ nguyên các thư mục đi kèm. Nếu mở trực tiếp, hãy sao lưu đề trước khi chuyển tệp sang đường dẫn khác.
2. Để cài như ứng dụng, truy cập bản do bạn tin cậy qua HTTPS hoặc máy chủ cục bộ tại `localhost`. Mở trang một lần khi có mạng, chờ tải xong rồi dùng mục **Cài đặt PDC Quiz** nếu trình duyệt hỗ trợ.
3. Chọn nút **+** (Tạo đề) ở góc trên bên phải để gõ hoặc dán câu hỏi, hoặc **Tải đề lên** để đọc Word và PDF. Đánh dấu phương án đúng bằng dấu sao, chẳng hạn `*A.`. Kiểm tra từng mục **Cần kiểm tra** trước khi lưu.
4. Chọn **Ôn tập**, **Thi thử**, **Flashcard** hoặc **Sinh tồn** trên thẻ đề. Nhấn `?` để xem phím tắt.
5. Chọn **… → Sao lưu thư viện** để giữ đề và hình ảnh trong JSON. Để nhập lại, chọn **… → Khôi phục từ JSON**.

## Trợ lý PDC Quiz

Mở **Trợ lý PDC Quiz** dưới danh sách đề hoặc trong menu **…** cạnh ô tìm kiếm. Khi chưa đăng nhập hoặc mất mạng, bạn có thể tra cứu hướng dẫn ngay trên máy, miễn phí và không tốn lượt AI.

Để trò chuyện nhiều lượt, hãy đăng nhập trên web khi quản trị viên đã bật AI và trợ lý. Bạn có thể hỏi cách dùng PDC Quiz, nhờ soạn đề, kiểm tra đáp án hoặc giải thích một câu khó. Chẳng hạn, đính kèm đề rồi hỏi “Vì sao câu 3 chọn B?”. Sau đó hỏi tiếp “Còn phương án C sai ở đâu?”. Trợ lý không tự sửa hoặc công khai đề. Hãy kiểm tra câu trả lời trước khi sử dụng.

### Đính kèm tài liệu

- Bấm **+** để chọn tối đa 4 tệp, mỗi tệp tối đa 20 MiB và 2 triệu ký tự văn bản. Bạn cũng có thể kéo thả tệp hoặc dán ảnh.
- Trợ lý mặc định đọc **Toàn bộ** phần chữ từ Word (.docx), PDF có lớp chữ (tối đa 500 trang), TXT, CSV và JSON. Với Word, Quiz lấy cả bảng, đầu trang, chân trang và chú thích. Hình, sơ đồ và chữ nằm trong ảnh không được tự trích từ tệp. Nếu PDF có trang không lấy được chữ, Quiz báo số trang đó trước khi gửi.
- Chọn PNG, JPEG hoặc WebP riêng để hỏi về hình hoặc trang quét. Với Xingchi, Quiz hỏi trước khi gửi thử ảnh vì khả năng đọc ảnh phụ thuộc mô hình và dịch vụ. Nếu mô hình từ chối, hãy gỡ ảnh rồi gửi lại phần chữ.
- Bấm tên tệp để xem trước. Tệp dài có danh sách **Toàn bộ** và các phần nhỏ tối đa 32.000 ký tự. Chọn một phần để chỉ gửi phần đó. Giới hạn 3.000 ký tự áp dụng cho câu hỏi bạn gõ.
- Mỗi lượt đọc tối đa 192.000 ký tự từ tệp. Khi cần chia nhỏ, Quiz báo số lượt trước khi gửi. Ví dụ, 2 phần cần 2 lượt đọc và 1 lượt tổng hợp. Hãy giữ trang mở trong lúc chờ. Nếu không đủ lượt, chọn một phần ngắn hơn. Giới hạn đầu vào của mô hình có thể thấp hơn.
- Khi chờ lâu, xem thời gian và trạng thái ngay dưới ô nhập. Nếu dịch vụ hỗ trợ, bạn sẽ thấy câu trả lời hiện dần. Đợi nút **Sao chép** xuất hiện để lấy kết quả đầy đủ. Bấm **Dừng** để bỏ phần trả lời dở và giữ lại câu hỏi, tệp. Quiz không tự thử lại. Gửi lại sẽ tính lượt từ đầu.
- Bấm **Thu nhỏ** (dấu trừ) để tiếp tục dùng Quiz trong cùng trang. Bấm nút nổi để trở lại cuộc trò chuyện. Thu nhỏ và mở lại không tốn thêm lượt AI. Tải lại trang, đăng xuất hoặc đóng trợ lý sẽ xóa cuộc trò chuyện, bản nháp và tệp khỏi bộ nhớ trang.
- Sau khi có câu trả lời, chọn **Hỏi tiếp từ đoạn chat, không gửi lại tệp** nếu chỉ cần giải thích ý vừa đọc. Khi đó mỗi câu hỏi dùng một lượt và trợ lý chỉ nhận câu hỏi cùng lịch sử gần nhất. Bỏ chọn nếu bạn muốn trợ lý xem lại tài liệu gốc. Bộ đếm trong tab chỉ ghi số lượt chat máy chủ đã báo nhận kể từ khi mở trang với cùng tài khoản và cấu hình. Hạn mức nhà cung cấp có thể được tính riêng hoặc dùng chung với người khác.

**Mỗi lần nhấn Gửi**, máy chủ PDC Quiz chuyển câu hỏi, tối đa 6 cặp hỏi đáp gần nhất (tổng cộng tối đa 12.000 ký tự lịch sử) và nội dung đã chọn của các tệp còn đính kèm tới nhà cung cấp do quản trị viên chọn. Nếu tài liệu chia thành nhiều phần, mỗi phần đi kèm câu hỏi và lịch sử. Lượt cuối dùng ghi chú của các phần để tổng hợp câu trả lời. Tên tệp không được gửi kèm. Hãy gỡ tệp khi không cần gửi lại. Đóng trợ lý hoặc bắt đầu trò chuyện mới để xóa ngữ cảnh cũ.

Hội thoại chỉ nằm trong bộ nhớ tạm của trang. PDC Quiz không lưu nội dung trò chuyện hay tệp đính kèm vào kho đồng bộ. Nhà cung cấp xử lý dữ liệu theo chính sách riêng. Hãy loại bỏ thông tin cá nhân hoặc nhạy cảm trước khi gửi.

### Hạn mức AI

Trợ lý, tạo đề, rà soát, đọc ảnh và giải thích câu sai đều dùng cấu hình AI của quản trị viên. Mỗi lần gửi cho AI tính một lượt. Đề dài có thể cần nhiều lượt. Hạn mức cho từng tài khoản và toàn web được tính lại lúc 7 giờ sáng theo giờ Việt Nam. Khi hết lượt, bạn vẫn có thể tự soạn đề, nhập tài liệu và ôn tập.

## Thư viện và giao diện

Gõ tên đề hoặc môn học, có dấu hoặc không dấu. Dùng hai nút cạnh bộ lọc để đổi giữa **Dạng lưới** và **Danh sách**. Muốn làm lại các câu trả lời sai, chọn **Câu sai**. Để xem điểm và lịch sử, chọn **Thống kê**.

Bấm biểu tượng bảng màu để mở **Giao diện**. Chọn **Hệ thống**, **Sáng** hoặc **Tối**, rồi chọn **Có màu** hoặc **Đen trắng**. Màu mặc định là nâu đồng. Ứng dụng giữ màu đã lưu khi nâng cấp trên cùng địa chỉ. Bạn có thể đổi màu chủ đạo, độ đậm, độ trong suốt và giảm chuyển động. **Đặt lại** khôi phục giao diện mặc định. Đóng bằng **Xong** hoặc Esc để lưu trên trình duyệt này.

## Làm bài

Khi thi thử, xem số câu đã trả lời bên trên danh sách câu hỏi. Với phím tắt đang bật, dùng A–D hoặc 1–4 để chọn đáp án, dùng phím mũi tên để đổi câu. Trước khi nộp, chọn **Làm tiếp** để quay lại các câu còn trống. Hết thời gian, ứng dụng sẽ tự nộp bài.

## Nhập Word và lưu đề nhiều ảnh

Trình đọc Word nhận tiêu đề đứng riêng như **Câu 1** hoặc **Câu 84 (1.2đ) :**. Dấu **X** đứng riêng trước nhãn phương án, ví dụ **X B. Lựa chọn 2**, đánh dấu đáp án đúng. Nếu thiếu dấu, chọn **Cần kiểm tra**, kiểm tra lại đề rồi thêm dấu sao trước phương án đúng.

Khi nâng cấp, hãy đóng các thẻ cũ và mở lại cùng địa chỉ. Ứng dụng chuyển đề và sổ câu sai sang IndexedDB. Chờ thông báo lưu thành công trước khi đóng trang. Nếu gặp lỗi, chọn **Tải bản JSON** ngay để giữ bản soạn cùng ảnh. Kiểm tra tệp đã tải trước khi tải lại trang. Cho phép trang lưu dữ liệu hoặc giải phóng dung lượng trên thiết bị rồi chọn **Khôi phục từ JSON**. Nếu đã sửa ở thẻ khác, tải bản soạn về trước, mở lại thư viện và so sánh hai bản. Nhập JSON có thể tạo thêm một bản sao. Tránh xóa dữ liệu trang khi chưa sao lưu.

## Dữ liệu và kết nối

Thư viện trên máy, lịch sử, ghi chú và cài đặt được lưu trong trình duyệt theo từng địa chỉ. Khi đổi trình duyệt, tên miền, cổng hoặc vị trí tệp cục bộ, hãy sao lưu đề trước. JSON chỉ chuyển thư viện đề. Hãy giữ dữ liệu trang cũ nếu cần lịch sử và ghi chú.

Đề lưu sẵn và thao tác đọc Word, PDF hoạt động ngoại tuyến sau khi tải đủ ứng dụng. Khi mất mạng, công thức có thể hiện dạng văn bản. Nếu từng lưu khóa API cá nhân, khóa này có thể vẫn còn trên máy. Từ bản 4.14.0, PDC Quiz không đọc, dùng hoặc gửi khóa cá nhân.

Liên kết chia sẻ chứa câu hỏi, đáp án và lời giải. Chỉ gửi cho người được phép xem. Ảnh nhúng được giữ trong JSON.

Thông báo về thư viện bên thứ ba nằm trong `vendor/NOTICE.txt`.

## Đồng bộ đề giữa các thiết bị

Chọn **biểu tượng tài khoản** trên thanh trên cùng để đăng nhập Google. Khi đã đăng nhập, chọn ảnh hoặc chữ cái tại cùng vị trí để đồng bộ và đăng xuất. Bạn vẫn có thể mở tài khoản qua menu **…** của Thư viện.

Trình duyệt giữ đăng nhập khi tải lại trang hoặc mở lại trình duyệt. Việc mở ứng dụng không tự gửi đề. Trên máy dùng chung, hãy **Đăng xuất** khi có mạng và kiểm tra biểu tượng đã trở về hình người. Đóng tab không đăng xuất. Xóa cookie, sử dụng cửa sổ riêng tư, hết hạn hoặc thu hồi phiên có thể khiến bạn phải đăng nhập lại. Phiên cũ của bản 4.10.0 sẽ hết hạn như trước, bạn cần đăng nhập lại một lần để dùng phiên dài hạn.

1. Vào Thư viện khi muốn đồng bộ. Đề trên máy vẫn ở nguyên trên máy. Khi đang soạn, sửa hoặc làm bài, các thao tác đổi thư viện tạm ẩn.
2. Để gửi bản sao, mở **Chọn đề trên máy để gửi**, đánh dấu từng đề rồi chọn **Gửi đề đã chọn** và xác nhận. Để chỉ mở thư viện tài khoản, chọn **Đồng bộ**.
3. Trên thiết bị khác, đăng nhập cùng tài khoản và nhấn **Đồng bộ**. Trong thư viện tài khoản, lưu, sửa hoặc xóa đề sẽ cập nhật trực tuyến. Nhấn **Đồng bộ** để nhận thay đổi từ thiết bị khác. Nếu có xung đột, tải bản soạn về JSON trước khi tải lại thư viện.
4. Chọn **Về thư viện trên máy** để học ngoại tuyến. Trên máy dùng chung, hãy **Đăng xuất** khi còn mạng và kiểm tra đã thoát. Việc trở về thư viện máy không kết thúc phiên.

Chỉ đề và ảnh được đồng bộ. Lịch sử, ghi chú và câu sai khi học trong thư viện tài khoản chỉ tồn tại trong phiên làm việc, mất khi tải lại trang hoặc thoát. Bản trên máy và các tệp đã tải về vẫn có thể được người dùng chung máy xem. Hãy lưu bản soạn trước khi hết phiên hoặc chuyển trang.

Mỗi tài khoản có tối đa 500 đề, tổng cộng 24 MB sau nén và 80 MB trước nén. Mỗi ngày UTC có tối đa 12 lần ghi, 20 lần nhận và 72 MB tải lên. Khi kho đầy hoặc mất kết nối, tải bản soạn về JSON để giữ dữ liệu. Bản mở trực tiếp từ ZIP dùng thư viện trên máy.

## Đề công khai và quyền xem

- **Thư viện đề thi** hiển thị đề của bạn trước, tiếp theo là đề công khai của mọi người. Đề trên máy và thư viện tài khoản vẫn tách riêng. Nếu bạn đã mở thư viện tài khoản, đề bạn công khai chỉ xuất hiện một lần. Đề khác cùng tên vẫn được giữ.
- Chọn thẻ **Công khai** của người khác hoặc bấm **Xem đề** để xem câu hỏi, ảnh, đáp án, làm bài hoặc sao chép liên kết. Khách không cần đăng nhập. Những thẻ này chỉ xuất hiện khi có mạng, không tham gia sao lưu, đồng bộ hay thống kê cá nhân.
- Số cạnh tiêu đề đếm các thẻ đã tải phù hợp với bộ lọc. Cuộn xuống cuối để nhận thêm đề hoặc bấm **Xem thêm**. Tìm kiếm và lọc môn tự kiểm tra thêm một số trang. Bấm **Tìm tiếp** nếu vẫn còn trang chưa kiểm tra. Khi mất mạng, bạn vẫn có thể học với đề trên máy.
- Ảnh tròn hoặc chữ viết tắt trên thanh trên cùng mở tài khoản. Khi gửi đề từ máy, đánh dấu từng đề rồi chọn **Riêng tư** hoặc **Công khai**. Khi lưu vào tài khoản, kiểm tra lại quyền trước khi xác nhận. Tối đa 12 đề công khai mỗi tài khoản. Đề cũ và đề mới mặc định riêng tư.
- Nếu gửi lại đề giống hệt, quyền đã có trong tài khoản được giữ nguyên. Để đổi, mở **… → Quyền riêng tư và liên kết** trên thẻ đề. Tại đây bạn cũng có thể sao chép liên kết công khai.
- Đề công khai có thể được bất kỳ ai đọc và sao chép, gồm cả ảnh và đáp án. Chuyển lại thành riêng tư hoặc xóa để ngăn lượt mở mới. Đăng lại tạo liên kết khác. Các bản sao đã tải và liên kết nhúng từ thư viện trên máy không thể thu hồi.
