# PDC Quiz 1.1.4 · Thanh trên cùng và Cài đặt

## Cách dùng

- Bấm bánh răng bên phải để mở **Cài đặt**. Chọn **Tài khoản**, **Trợ lý AI**, **Hướng dẫn**, **Toàn màn hình** hoặc **Âm thanh**. Nút toàn màn hình chỉ hiện khi trình duyệt hỗ trợ. Tài khoản vẫn mở được từ menu **…** của Thư viện. Khách có thể đọc hướng dẫn, đổi ngôn ngữ và tùy chỉnh giao diện khi chưa đăng nhập.
- Trong **Thư viện**, chọn **Tạo đề** để nhập câu hỏi, **Tải đề lên** để đọc tệp hoặc **Tạo bằng AI** để mở trình tạo đề. Màn hình hẹp đặt Tạo đề trên hàng riêng. Trong trình soạn, dùng **Về thư viện** để quay lại.
- Chọn **Cài đặt → Ngôn ngữ → English** hoặc **Settings → Language → Tiếng Việt**. Giữ phím S cho âm thanh và T cho giao diện khi phím tắt được bật.

| Màn hình | Thư viện | Cài đặt |
| --- | --- | --- |
| Sáng, 1280 × 842 | [Tiếng Việt](images/library.png) · [English](images/language-en-1280.png) | [Tiếng Việt](images/appearance.png) |
| Tối, 390 và 320 × 844 | [Tiếng Việt](images/phone.png) · [English](images/language-en-320.png) | [English](images/language-settings-320.png) |

## Các trường hợp kiểm tra

Dùng Chrome 159 trên Windows, hồ sơ tạm và đề kiểm thử. Các kích thước điện thoại và máy tính bảng là mô phỏng. Không đăng nhập tài khoản thật, gọi nhà cung cấp AI thật hay cài ứng dụng vào thiết bị.

- **P2 · Bố cục**. Bản 1.1.3 đặt các công cụ cạnh bánh răng. Ở màn hình hẹp, thanh này chỉ còn chỗ cho biểu tượng và có thể ẩn tên ứng dụng. Ở 1.1.4, kiểm tra chỉ còn bánh răng trong vùng bên phải, tên ứng dụng hiện đầy đủ, thanh chọn nằm giữa và giao diện không tràn ở 320, 390, 768, 960, 961 và 1440 px.
- **P1 · Nút quay lại**. Khi thử bản sửa đầu tiên, mở Tạo đề, nhập câu hỏi, tải lại rồi bấm Về thư viện. Thanh điều hướng đã che nút sau khi tách Tạo đề khỏi thanh trên. Đã sửa quy tắc ẩn thanh chọn ngoài Thư viện. Các bài settings.cjs và recovery.cjs kiểm tra lại đường quay về và dữ liệu nháp, kể cả ảnh.
- **settings.cjs**. Ngoại tuyến ở 320 × 844, 844 × 390 và 1280 × 842, kiểm tra hai ngôn ngữ, mở Cài đặt bằng Enter, đổi âm thanh bằng phím cách và S, mở tài khoản khách, Trợ lý AI khi chưa đăng nhập, Hướng dẫn, đóng bằng Esc và kiểm tra tiêu điểm trở lại bánh răng. Kiểm tra cả chế độ giảm chuyển động, đóng bằng bấm ngoài, vào và rời toàn màn hình, mở và đóng liên tiếp. Đợi trình duyệt phát sự kiện toàn màn hình trước khi kiểm tra tên nút mới.
- **cloud.cjs**. Kiểm tra biểu tượng tài khoản, ảnh và chữ viết tắt trên dữ liệu giả, quay lại khi mất mạng, phiên làm việc qua nhiều thẻ, quyền chia sẻ, kiểm tra ảnh sau khi đổi ngôn ngữ, giữ bản nháp trong trình soạn. Kiểm tra kích thước nút ở hai chế độ màu trước và sau đăng nhập.
- **Nâng cấp ngoại tuyến**. Mở ZIP 1.1.3 đã kiểm tra SHA-256 và CRC ở 390 × 844. Lưu đề giả, chọn tiếng Anh, chuyển máy chủ cục bộ sang bộ tệp 1.1.4 tại cùng địa chỉ và đợi service worker kích hoạt. Còn một bộ nhớ đệm pdcquiz-cache-v1.1.4. Ngắt mạng, tải lại, đổi về tiếng Việt và tải lại lần nữa. Dữ liệu đề dạng JSON khớp bản đầu.

## Đóng gói

Các lệnh Node tương ứng với test, test:web, build và release đều đạt. Đã chạy thêm navigation-toast.cjs. Khi Windows khóa tạm thư mục lúc đổi tên, chạy lại nguyên bài. Kiểm tra trình duyệt hai lần trên gói ZIP, gồm nhập, lưu và mở lại tệp Word mẫu 402 câu và 184 ảnh. Gói **PDC Quiz 1.1.4 Web.zip** gồm 28 tệp, 1.396.398 byte. SHA-256 đi kèm là `49a215e58a83ed9e1b2d2ce0cb2ba11959d34f2138e4400a8eaff4c2ef88aaa2`. Để tái tạo bản 1.1.3 khi cần, dùng commit `7c9055c` trong thư mục riêng.

## Đo tải và chuyển động

Chạy `node tests/web-stress.cjs` và `node tests/web-stress.cjs --glass` trên ZIP. So sánh với [kết quả ZIP 1.1.3](language-qa.md) cùng trình duyệt và độ phân giải 1360 × 848, tỷ lệ điểm ảnh 1. Kịch bản thư viện có 180 đề giả, đề đầu gồm 300 câu. Nhóm kiểm tra chuyển động dùng 12 đề và lấy nút Tạo đề tại vị trí mới. Các thời gian tính theo ms. Cột trễ đếm khoảng giữa hai khung vượt 16,67 ms. Ba cột cuối là tổng thời gian xử lý của từng thành phần.

| Nhóm | Khung | p50 | p95 | p99 | Lớn nhất | Trễ | Luồng chính | Trình dựng | GPU |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Bố cục | 197 | 13,3 | 15,2 | 80 | 81 | 8 | 1435 | 1692 | 1394 |
| Tìm kiếm | 119 | 13,3 | 15,1 | 24,9 | 42,1 | 2 | 242 | 299 | 243 |
| Làm bài | 252 | 13,3 | 14,6 | 26,5 | 81,9 | 3 | 739 | 1045 | 2042 |
| Điều hướng | 229 | 13,3 | 15 | 40,1 | 66,6 | 6 | 1123 | 1373 | 1803 |
| Phản sáng | 233 | 13,3 | 14,6 | 15 | 15,2 | 0 | 683 | 844 | 620 |
| Menu | 249 | 13,3 | 14,8 | 26,7 | 120 | 4 | 341 | 579 | 1150 |

Không sót thao tác trong bài đo chuyển động, không còn hoạt ảnh chạy khi nghỉ. Đạt 20 vòng chuyển nền mô phỏng, đổi kích thước và 4 lần nối lại mạng. Khoảng khung chậm nhất khi mở menu vẫn là 120 ms. p99 điều hướng tăng từ 15,7 lên 40,1 ms, p99 menu giảm từ 53,4 xuống 26,7 ms. Có tác vụ dựng ứng dụng khác trong cùng đợt. Một lượt trên mỗi bản chưa đủ để xác định nguyên nhân.
