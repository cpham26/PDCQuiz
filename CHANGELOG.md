# Lịch sử thay đổi PDC Quiz

## 1.1.7 · 02/01/2027

- Trên thanh điều hướng, tên thẻ nằm dưới biểu tượng cả trên máy tính và điện thoại.

## 1.1.6 · 02/01/2027

- Mở Câu sai, Thống kê và Cài đặt ngay trong trang chính. Thanh điều hướng giữ nguyên vị trí khi đổi mục bằng chuột, bàn phím hoặc thao tác kéo.

## 1.1.5 · Cài đặt ở cuối thanh điều hướng

- Bấm hoặc kéo đến Cài đặt để mở các nhóm tùy chọn. Khi soạn đề, làm bài và xem kết quả, mở bằng bánh răng ở góc phải.
- Cuộn một cột để chỉnh giao diện, âm thanh và màu sắc. Trên màn hình hẹp, các lựa chọn dài nằm dưới nhãn. Hướng dẫn nằm ở cuối danh sách.

## 1.1.4 · Một nút Cài đặt trên thanh trên cùng

- Mở bánh răng để vào Tài khoản, Trợ lý AI, Hướng dẫn, Toàn màn hình và Âm thanh. Giữ các tùy chọn ngôn ngữ, màu sắc và trợ năng.
- Chọn Tạo đề trong Thư viện, cạnh Tải đề lên và Tạo bằng AI. Trên điện thoại, tên PDC Quiz hiện đầy đủ bên cạnh logo.

## 1.1.3 · Ngôn ngữ trong Cài đặt

- Mở biểu tượng bánh răng để vào **Cài đặt → Ngôn ngữ**. Thư viện chỉ hiện ngày ở vị trí cũ. Giữ lựa chọn tiếng Việt hoặc tiếng Anh khi nâng cấp, kể cả khi chưa đăng nhập.
- Khi trình duyệt chặn lưu, cảnh báo hiện ngay dưới nút đổi ngôn ngữ. Các tùy chọn giao diện vẫn nằm trong cùng bảng.

## 1.1.2 · Chuyển mục và thông báo

- Kéo thấu kính để chuyển giữa Thư viện, Câu sai và Thống kê ngay cả khi bảng đang mở. Có thể kéo ngược, hủy bằng Esc hoặc dùng Tab và Enter. Giữ vùng chọn và viền tiêu điểm, bỏ gạch dưới nhãn.
- Thông báo tạm hiện ở góc dưới bên phải trong 3,6 giây. Cảnh báo và lỗi hiện trong 6 giây. Thẻ không nhận thao tác và không đẩy nội dung.
- Kiểm tra ngoại tuyến bằng `node tests/navigation-toast.cjs` với chuột, cảm ứng mô phỏng, bàn phím, hai ngôn ngữ và chế độ giảm chuyển động.

## 1.1.1 · Chuyển mục trên thanh điều hướng

- Giữ kích thước gốc của thấu kính khi đổi liên tiếp giữa Thư viện, Câu sai và Thống kê. Thanh điều hướng vẫn khớp với nút khi đổi ngôn ngữ hoặc kích thước cửa sổ.
- [Kết quả kiểm tra điều hướng](docs/navigation-1.1.1.md).

## 1.1.0 · Tiếng Việt và English

- Chọn **English** hoặc **Tiếng Việt** cạnh ngày trong thư viện. Đổi trực tiếp trên trang, lưu lựa chọn trong trình duyệt và dùng được ngoại tuyến.
- Rút gọn lời nhắc bằng tiếng Việt. Bổ sung tiếng Anh cho thư viện, tạo và nhập đề, làm bài, kết quả, tài khoản, đồng bộ, trợ lý, quản trị, hướng dẫn, quyền riêng tư và nhãn trợ năng.
- Giữ nguyên nội dung người dùng khi chuyển ngôn ngữ. Giữ bộ lọc môn, lịch sử, đề có ảnh và bản nháp trò chuyện đang thu nhỏ.
- Thêm [kiểm thử và ảnh giao diện](docs/language-qa.md) với dữ liệu giả.

## 1.0.0 · Bộ PDC, kế tiếp 4.20.0

- Tiếp tục bài làm và đề soạn dở trong cùng thẻ với thư viện máy. Giữ thứ tự câu và đáp án đã đảo, cờ đánh dấu và thời hạn nộp bài.
- Kiểm tra ảnh JSON sớm, đọc đúng ảnh BMP và ảnh dự phòng trong Word, cảnh báo trước khi bỏ ảnh không hỗ trợ. Trình soạn và xem trước hiển thị nhiều ảnh.
- Hạn chế việc trình duyệt phải tính lại bố cục khi mở menu hoặc đổi cách xem thư viện lớn.
- Khi hai người dùng AI cùng lúc, máy chủ đọc lại hạn mức nếu gặp xung đột khi ghi. Mỗi lượt chỉ gọi nhà cung cấp một lần sau khi giữ được lượt.
- Đồng bộ phiên bản, bộ nhớ đệm ngoại tuyến và gói web theo mốc chung của bộ PDC. Giữ dữ liệu cũ trên cùng địa chỉ.

## 4.20.0

- Điều khiển Quiz bằng tiếng Việt trong Trợ lý AI. Lệnh quen thuộc chạy trên máy. Đề xuất từ mô hình cần được duyệt và chỉ có hiệu lực trên màn hình hiện tại.
- Tìm và chọn đề trùng tên, thiết lập bài thi, chỉnh giao diện, xem lại câu sai và phân tích kết quả. Đồng bộ dòng tóm tắt với thời gian và số câu đã chọn.
- Chuyển câu hỏi tạo từ tài liệu sang bản nháp, duyệt nội dung gửi và kết quả khi sửa một câu. Giữ các bước xác nhận khi lưu, xuất, chia sẻ, xóa và nộp bài.
- Giữ bản nháp khi chọn tệp trống, không hỗ trợ hoặc PDF không có chữ. Bỏ qua kết quả đọc cũ nếu đã chọn tệp khác. Hỏi trước khi thay nội dung bằng đề vừa tạo và khi rời trang sau khi sửa câu qua trợ lý.
- Cảnh báo nhãn phương án thiếu, trùng hoặc sai thứ tự. Giữ nguyên câu cần kiểm tra khi ghép đáp án. Đọc lại đề Word xuất từ Quiz có ký hiệu giống nhãn trong nội dung phương án.
- Khi chọn một phần đề và tắt trộn câu, lấy ngẫu nhiên rồi giữ thứ tự gốc. Giữ riêng ghi chú chưa lưu của đề trên máy và sửa lưu kỷ lục Sinh tồn với một số mã đề đặc biệt.
- Giữ ô nhập, nút Gửi và phần duyệt thao tác trong tầm nhìn khi xoay ngang. Tách tùy chọn đảo câu và đảo phương án. Hủy đề xuất cũ khi màn hình hoặc tài khoản thay đổi.

## 4.19.0

- Mở Trợ lý AI từ mọi màn hình sau khi đăng nhập. Tách hướng dẫn ngoại tuyến cho khách.
- Thêm lịch sử hỏi đáp riêng theo tài khoản, tìm kiếm, mở lại, xóa, trò chuyện mới và chat tạm. Giữ tệp gốc ngoài lịch sử.
- Hỗ trợ hỏi đáp chung, dịch, tóm tắt, so sánh, thêm phần chữ của câu đang làm và đọc PPTX, XLSX, Markdown, TSV.

## 4.18.1

- Gỡ Xingchi và các gợi ý riêng của dịch vụ này khỏi Quản trị và máy chủ.

## 4.18.0

- Quản trị viên có thể chọn mô hình từ danh sách nhà cung cấp, xem gợi ý OpenCode cho Xingchi hoặc nhập mã khác.
- Thử một câu mẫu có xác nhận trước khi lưu. Mỗi lần thử dùng một lượt, tách riêng trong Tổng quan. Chọn hoặc thử mô hình không thay đổi cấu hình chung.

## 4.17.1

- Trợ lý và các công cụ AI phân biệt lỗi xác thực, quyền truy cập, giới hạn ứng dụng, mô hình và định dạng yêu cầu. Khi dịch vụ không nêu rõ lý do, Quiz chỉ báo nhóm lỗi đã xác nhận.
- Giữ nguyên cấu hình, hạn mức và cách tính lượt. Không tự gửi lại hay hiển thị chi tiết lỗi riêng của nhà cung cấp.

## 4.17.0

- Trợ lý hiển thị dần câu trả lời khi nhà cung cấp hỗ trợ. Dừng hoặc mất kết nối sẽ bỏ phần trả lời dở và giữ câu hỏi để bạn quyết định có gửi lại hay không.
- Thu nhỏ để làm việc khác trong Quiz trong khi chờ. Mở lại để tiếp tục với cùng cuộc trò chuyện, bản nháp và tệp.
- Có thể hỏi tiếp từ đoạn chat với một lượt, không cần gửi lại tài liệu dài. Xem số lượt chat đã gửi trong tab hiện tại.
- Quản trị hiển thị trạng thái lưu khóa theo từng nhà cung cấp. Có thể đổi mô hình mà không cần nhập lại khóa.

## 4.16.0

- Trợ lý đọc toàn bộ phần chữ trong các tệp được hỗ trợ theo mặc định. Có thể chỉ gửi một phần. Với tài liệu dài, báo số lượt trước khi đọc từng phần và tổng hợp.
- Tăng thời gian chờ AI, có đồng hồ, trạng thái kết nối và nút dừng. Không tự gửi lại khi lỗi hoặc hiển thị nội dung trả về dở dang.
- Cho phép thử gửi ảnh qua Xingchi sau xác nhận. Giữ nguyên khóa, mô hình và hạn mức do quản trị viên đặt.

## 4.15.0

- Quản trị viên có thể bỏ giới hạn lượt AI mỗi ngày theo từng người hoặc toàn web. Các mức đang dùng và số lượt đã tính vẫn được giữ nguyên.

## 4.14.1

- Sửa lỗi trang Quản trị có thể trống khi đóng rồi mở lại ngay. Lần mở mới luôn tải lại cấu hình hiện tại.

## 4.14.0

- Trợ lý PDC Quiz hỗ trợ hỏi đáp nhiều lượt về cách dùng ứng dụng, soạn đề, kiểm tra và giải thích câu hỏi. Có thể đính kèm tài liệu và ảnh khi mô hình hỗ trợ.
- Tất cả tính năng AI dùng chung cấu hình và hạn mức do quản trị viên đặt. Bỏ phần nhập khóa và chọn mô hình cá nhân. Khóa cũ có thể còn trong trình duyệt nhưng ứng dụng không đọc, dùng hoặc gửi đi.
- Tra cứu hướng dẫn trên máy vẫn miễn phí khi chưa đăng nhập hoặc mất mạng. Đóng trợ lý hoặc bắt đầu cuộc trò chuyện mới sẽ xóa hội thoại khỏi bộ nhớ của trang.

## 4.13.0

- Thêm trang Quản trị cho tài khoản Google được chỉ định. Chọn nhà cung cấp, thay hoặc xóa khóa API, chọn mô hình, đặt giới hạn lượt và xem thống kê trong ngày.
- Dùng AI chung khi đăng nhập để tạo đề, rà soát, đọc ảnh và giải thích câu sai. Giữ lựa chọn khóa cá nhân. Máy chủ chỉ kết nối tới các địa chỉ đã duyệt.
- Thêm Trợ lý PDC Quiz. Câu trả lời lấy từ hướng dẫn của web. Có thể tra cứu ngay trên máy khi chưa bật AI.

## 4.12.3

- Đọc PDF EduQuiz có phương án hai cột, ghép dấu tiếng Việt, giữ hình minh họa và tách lời giải. Các câu thiếu dấu sao hoặc có nhiều dấu sao được đưa vào danh sách cần kiểm tra.
- Khi gửi lại đề giống hệt đã đồng bộ, lựa chọn Công khai được áp dụng sau khi xác nhận. Thêm lối đăng từ cửa sổ chia sẻ đề trên máy.

## 4.12.2

- Sửa lỗi menu thư viện và menu từng đề vừa mở đã tự đóng khi trình duyệt báo cuộn hoặc đổi khổ muộn. Giữ tiêu điểm trong menu và vẫn đóng khi cuộn hoặc thay đổi kích thước sau khi mở.

## 4.12.1

- Giảm độ trễ khi mở menu thư viện lần đầu. Nền menu che chữ phía dưới tốt hơn và vẫn giữ ánh viền, bóng cùng chuyển động khi mở và đóng.
- Kiểm tra mở bằng Enter, trả tiêu điểm khi nhấn Esc và độ phủ của nền khi bật chế độ giảm trong suốt.

## 4.12.0

- Căn giữa thanh điều hướng, giữ logo và tài khoản trên cùng. Khi thu hẹp cửa sổ, điều hướng chuyển xuống hàng riêng.
- Cập nhật cảnh đồi và máy bay giấy theo chế độ sáng, tối và màu đã chọn. Dùng chung hiệu ứng kính trên thư viện, vùng nhập, bài làm, kết quả và hộp thoại.
- Tăng độ phủ vùng đọc. Đồng bộ các bề mặt ngay khi bật giảm độ trong suốt. Kiểm tra bố cục và vùng bấm từ 320 đến 1440 px.

## 4.11.1

- Sửa lỗi tách nhầm phương án và mất đáp án khi nhập Word có kiểu đoạn riêng cho câu hỏi, lựa chọn và chú thích. Giữ nguyên dấu câu, ngắt dòng, hình và thứ tự lựa chọn khi xem trước, lưu và mở lại.
- Bổ sung kiểm thử đề Word nhiều phần, nhiều ảnh, phương án có chữ viết tắt, ký hiệu và câu thiếu hoặc mâu thuẫn đáp án.

## 4.11.0

- Giữ nút tài khoản cố định trên thanh trên cùng cho cả khách và người đã đăng nhập. Cho phép thử lại khi mạng gián đoạn.
- Duy trì phiên mới khi mở lại trình duyệt, gia hạn theo hoạt động và dọn phiên trên các tab khi đăng xuất. Giữ nguyên thời hạn của phiên cũ.
- Khóa chuyển thư viện trong lúc soạn, sửa hoặc làm bài. Kiểm tra lại phiên khi trở về trang tài khoản mà vẫn giữ bản soạn nếu mạng gián đoạn.

## 4.10.0

- Hiển thị đề công khai ngay trong Thư viện cùng đề của bạn, dùng chung tìm kiếm, lọc môn, dạng lưới và danh sách.
- Tải tiếp khi cuộn, giữ bộ lọc khi làm mới và kiểm tra quyền khi mở đề. Thẻ công khai của người khác không nhập vào thư viện cá nhân.

## 4.9.0

- Thêm ảnh tài khoản, lựa chọn quyền xem khi gửi và lưu đề, danh sách đề công khai và liên kết có thể thu hồi.
- Giữ đề cũ riêng tư. Khách xem và làm đề công khai ngay trên trang. Kiểm tra lại quyền ở máy chủ và đồng bộ nhãn quyền ở cả dạng lưới và danh sách.

## 4.8.1

- Thêm trang Quyền riêng tư trong Thư viện và trước khi đăng nhập, hỗ trợ đọc ngoại tuyến.

## 4.8.0

- Thêm đăng nhập Google và đồng bộ đề có ảnh theo lựa chọn. Tách thư viện tài khoản khỏi dữ liệu học trên máy.
- Kiểm tra phiên, quyền sở hữu, phiên bản và dung lượng ở máy chủ. Bổ sung kiểm thử với hai tài khoản giả, mạng lỗi và kho đầy.

## 4.7.0

- Lưu từng đề và từng mục sổ câu sai trong IndexedDB. Chuyển thư viện cũ trên cùng địa chỉ, giữ ID, lịch sử, ghi chú và dữ liệu ảnh.
- Chờ hoàn tất giao dịch trước khi báo thành công. Chặn lưu lặp và ghi đè từ thẻ cũ. Khi lưu thất bại, giữ bản soạn và cho phép tải JSON có ảnh.
- Nhận tiêu đề Word tách dòng, điểm số và dấu X đứng trước phương án. Hiển thị đúng câu còn thiếu đáp án để người dùng bổ sung.
- Thêm [kiểm thử nhập và lưu đề nhiều ảnh](docs/storage-4.7.0.md) cho bản nguồn và ZIP ngoại tuyến.

## 4.6.1

- Giảm chi phí lần đầu rê chuột trên nút tác vụ. Một dải sáng rộng 1 px di chuyển theo con trỏ, dùng chung giữa các nút và nằm ngoài phần chữ.
- Thêm kiểm tra kích thước lớp phản sáng và khả năng nhận thao tác của nút bên dưới. Xem [kết quả đo trên gói web](docs/glass-4.6.0.md).

## 4.6.0

- Nâng cấp lớp kính ở thanh điều hướng, vùng chọn, nút tác vụ, công tắc, bảng giao diện và menu. Trình duyệt hỗ trợ có thể uốn nhẹ nền gần mép vùng chọn. Chữ, biểu tượng và nội dung bài làm vẫn rõ.
- Giữ điểm bám khi kéo vùng chọn từ mép. Sửa lỗi ngón tay đang kéo bị ngắt khi chuyển quyền nhận sự kiện từ nút sang thanh điều khiển. Cho phép đổi hướng giữa hai hàng thẻ khi soạn đề.
- Cải thiện bóng khi mở đóng menu, tôn trọng cài đặt giảm hiệu ứng ngay khi chuyển trạng thái và giảm tải khi thiết bị liên tục vẽ chậm.
- Thêm kiểm tra điều khiển bằng chuột, chạm, tương phản cao và mở ngoại tuyến. Xem [kết quả kiểm tra](docs/glass-4.6.0.md).

## 4.5.3

- Thống nhất tên **PDC Quiz** trên trang web, bản cài PWA, liên kết chia sẻ, bản sao lưu và gói phát hành.
- Thay biểu tượng bằng hai thẻ đáp án và dấu tích nâu đồng. Thêm bản đơn sắc, biểu tượng màn hình chính và bản có vùng an toàn cho thiết bị tự cắt hình.
- Dùng màu nâu đồng mặc định, giữ màu người dùng đã chọn và các thiết lập giao diện hiện có.
- Cập nhật kiểm thử đường dẫn có khoảng trắng, Unicode, biểu tượng ngoại tuyến và khả năng nhận diện gói web đời trước.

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

- Chuyển ứng dụng sang thương hiệu PDC. Giữ khả năng đọc thư viện, lịch sử, ghi chú, cài đặt và bản sao lưu cũ.
- Cập nhật liên kết chia sẻ sang `pdcquiz.vercel.app` cho bản chạy trên máy và địa chỉ cũ.

## 4.4.3

- Thêm tùy chỉnh màu, độ đậm, độ trong suốt của kính và chế độ sáng tối.
- Hiển thị vị trí cùng lý do cần kiểm tra khi nhập đề, hỗ trợ chuyển tới dòng cần sửa.
