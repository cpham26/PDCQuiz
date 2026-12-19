# Kiểm tra chất lượng PDCQuiz 4.5.2

Đã kiểm tra web và PWA, mã nguồn, gói phát hành và chuyển phiên bản trên máy cục bộ. Giữ nguyên hướng giao diện, cách chấm và định dạng đề. Chỉ dùng hồ sơ tạm, dữ liệu giả và phản hồi AI mô phỏng.

## Phát hiện và cách xử lý

**Đã xử lý 23 nhóm lỗi gồm 7 P0, 10 P1, 5 P2 và 1 P3.** Có 22 nhóm liên quan tới phiên bản 4.5.0, trong đó một nguyên nhân gây khựng được cô lập khi đo lại 4.5.1. Thêm một P0 khi thử chuyển cache giữa hai phiên bản trong bản dựng trung gian. Mỗi dòng tính một nhóm nguyên nhân. Hai nhận định từ mã nguồn được ghi rõ. Các số liệu về độ mượt và giới hạn kiểm chứng nằm dưới bảng.

| Mức | Hiện tượng và nguyên nhân | Cách sửa và kiểm tra lại |
| --- | --- | --- |
| P0 · 01 | Đồng hồ trừ mỗi lần hàm hẹn giờ chạy nên bỏ mất giây khi luồng chính bận. Có thể nhận đáp án muộn. | Dùng mốc đơn điệu, kiểm tra hạn trước khi ghi, tính lại khi hiện trang. Chặn luồng chính hơn 3 giây trên dữ liệu giả cho kết quả 1 giây trước sửa và 3 giây sau sửa. Mô phỏng quá hạn cho cả Thi thử và Sinh tồn. |
| P0 · 02 | Tệp đọc xong muộn có thể ghi đè đoạn vừa sửa. | Gắn tác vụ với bản nháp, hủy khi sửa, đổi trang hoặc nhập tệp mới. Mô phỏng trình đọc trả nội dung cũ, văn bản mới vẫn nguyên. |
| P0 · 03 | Kết quả tạo đề tới sau khi đóng hộp thoại vẫn thay đề mới. | Kiểm tra quyền cập nhật, truyền tín hiệu hủy cho tạo đề, xử lý ảnh và chỉnh sửa theo đợt. Phản hồi giả sau khi đóng không thay bản nháp hoặc khóa nút. |
| P0 · 04 | Đọc cài đặt trực tiếp gây lỗi khi bị từ chối truy cập bộ nhớ. | Giữ tùy chọn tạm trong phiên. Mô phỏng chặn lưu trữ, trang chủ và trình soạn vẫn mở. |
| P0 · 05 | Kho ghi chú chứa null khiến ghi chú mới không được lưu, chỉ báo lỗi trong nhật ký. | Sao lưu trước khi ghi lại. Khi ghi thất bại, giữ thay đổi trong phiên và cảnh báo. Đặt kho thành null, thử lưu rồi đọc lại ghi chú. |
| P0 · 06 | Kỷ lục Sinh tồn chứa null làm lỗi bước kết thúc. | Kiểm tra kiểu dữ liệu trước khi dùng. Chạy lại với null, kết thúc được lượt chơi. |
| P1 · 07 | Chọn đáp án dựng lại nội dung và nút, mất tiêu điểm, đọc kho ghi chú theo số câu. | Tái sử dụng nút và chỉ cập nhật phản hồi, tiến độ, ô liên quan. Trong bài 100 câu, số lần đọc kho khi chọn giảm từ 101 xuống 1. Nút, tiêu điểm và văn bản câu được giữ. |
| P1 · 08 | Khi thẻ đang lật, đổi nội dung rồi mới quay về mặt trước để lộ đáp án tiếp theo. | Đặt lại mặt thẻ và thao tác vuốt khi chuyển câu. Khung đầu của thẻ mới có transform bằng none, trước đó còn ma trận quay mặt sau. |
| P1 · 09 | Nền, thẻ và hình minh họa đổi màu theo thời lượng khác nhau. | Đồng bộ màu trong cùng lần vẽ. Ở khung đầu khi đổi tối, nền trang và thẻ cùng tối, không còn thẻ trắng cạnh hình đã đổi tông. |
| P1 · 10 | Lớp phủ mất độ đậm trước khi hộp thoại đóng hết. Hiệu ứng có thể mất trạng thái cuối khi đảo chiều. | Tách màu lớp phủ khỏi độ mờ nội dung. Mỗi bề mặt giữ một hoạt ảnh, đảo từ vị trí hiện tại, hủy đúng phiên. Kiểm tra chuỗi khung, nhấn nhanh và đóng bằng Esc. |
| P1 · 11 | Tìm kiếm dựng lại cả thư viện, kể cả khi tập kết quả không đổi. | Lưu chuỗi tìm kiếm theo đề, giữ phần tử không đổi, chỉ chèn hoặc gỡ phần chênh lệch. Thử gõ và xóa từ khóa trên 180 đề. |
| P1 · 12 | Đổi lưới và danh sách phải tính lại nhiều thẻ ngoài màn hình, đọc kích thước xen với chạy hoạt ảnh. | Giới hạn nội dung ngoài vùng nhìn, lấy vị trí cũ, giải phóng hiệu ứng trước khi đo đích và di chuyển thẻ trong vùng nhìn. Đo hai chiều và cuộn nhanh. |
| P1 · 13 | Kéo thanh kính tính lại kiểu toàn trang. Hộp thoại đã đóng và từng ô trên nền đặc vẫn mang hiệu ứng tốn tài nguyên. | Xem trực tiếp trên bề mặt kính, đồng bộ khi kết thúc kéo. Chỉ bố trí hộp thoại mở hoặc đang đóng. Với 300 câu, số ô làm mờ riêng từ 300 xuống 0. Thanh đầu trang và các bề mặt nổi vẫn có kính. |
| P1 · 14 | Lịch sử có phần tử null làm hỏng thống kê. | Cô lập hàng lỗi, đọc điểm cũ, sao lưu chuỗi gốc trước khi thay. Thử lại với ba hàng, giữ một hàng hợp lệ. |
| P1 · 15 | Sổ câu sai chứa hàng thiếu câu hoặc đáp án gây lỗi khi mở. | Xác thực từng hàng và bảo toàn dữ liệu gốc trước khi ghi. Thử lại với hai hàng lỗi và sổ hợp lệ. |
| P2 · 16 | Cắm cờ khi thẻ đang lật làm thẻ quay về mặt trước. | Chỉ cập nhật nút cờ và trạng thái ô câu. Kiểm tra giữ mặt sau và đồng bộ nút với đánh dấu ôn lại. |
| P2 · 17 | Phím tắt được xử lý lặp khi giữ phím, có thể đảo trạng thái hoặc trả lời câu sau. | Chặn lặp ngoài phím điều hướng, tránh xử lý khi ghép ký tự. Giữ phím F chỉ đổi cờ một lần. |
| P2 · 18 | Phân tích câu sai hoàn tất sau khi đóng hộp thoại vẫn sửa nội dung. | Hủy yêu cầu và kiểm tra đúng phiên. Với phản hồi giả trả muộn, số lần thay nội dung sau đóng giảm từ 1 xuống 0. |
| P2 · 19 | Mỗi chuỗi truy vấn tạo thêm một khóa cache dù cùng tệp. | Giới hạn cache theo danh sách phiên bản. Bốn truy vấn trước sửa tăng từ 19 lên 23 khóa, sau sửa vẫn là 19. |
| P2 · 20 | Qua đọc mã, tài liệu PDF và ảnh trung gian có thể tồn tại sau khi hủy. | Đóng tác vụ trong cả đường thành công, lỗi hoặc hủy, chỉ nhận ảnh từ kết quả còn hiệu lực. Đã kiểm tra nhập PDF ngoại tuyến, chưa đo riêng bộ nhớ worker. |
| P3 · 21 | Qua đọc mã, dán văn bản kích hoạt cả sự kiện nhập và một lần lên lịch xem trước khác. | Dùng chung đường cập nhật khi nhập. Mô phỏng dán 300 câu, nhận đủ và giữ tiêu điểm. |
| P0 · 22 | Bản dựng trung gian có thể bỏ lỡ tệp khi trang cũ và bộ đệm mới chuyển giao đúng lúc rớt mạng. | Cho phép tìm tệp cục bộ đã cài theo đường dẫn khi truy vấn phiên bản bị lỗi mạng. Không tạo bản sao theo tham số. Kiểm tra chuyển giao và ngoại tuyến riêng. |

| P1 · 23 | Lần chọn đáp án đầu có thể mất hơn 100 ms ở bước vẽ chấm chọn bằng nền chuyển sắc. | Bản vá 4.5.2 giữ dấu tròn 17 px bằng viền 2 px, khoảng cách 2 px và nền đặc bên trong. Đo đối chứng riêng và bổ sung kiểm tra kích thước trong bộ thử trình duyệt. |

## Điều tra lần chọn đáp án đầu tiên

Thử tách thời điểm mở bài khỏi thời điểm trả lời trên gói 4.5.1. Sau khi mở bài và chờ 1,52 giây mới chọn đáp án, khoảng trễ vẫn đi theo lần chọn đầu. Trong một lượt truy vết, tác vụ raster của tiến trình đồ họa kéo dài 114 ms, tiếp theo là 42 ms. Các tác vụ luồng chính cùng khoảng đo chỉ khoảng 2–6 ms. Âm thanh đã tắt và không có ngữ cảnh âm thanh được tạo. Đây là quan sát bằng công cụ của trình duyệt, chưa thể suy ra tải của phần cứng.

Trên cùng gói, mỗi cấu hình dùng một tiến trình trình duyệt mới và 12 lần trả lời, đều ghi nhận 12/300. Kết quả là khoảng khung hình lớn nhất, đơn vị ms, làm tròn.

| Cấu hình thử | Cực đại |
| --- | ---: |
| Giao diện 4.5.1 | 133 |
| Chỉ đổi viền ngoài nút đáp án | 119 |
| Chỉ đổi nền chấm tròn, giữ viền nút | 40 |
| Đổi cả hai | 54 |
| Lặp lại riêng cách đổi nền chấm tròn | 41 và 40 |

Vì phần thay đổi riêng ở dấu chọn đem lại cải thiện lặp lại được, bản vá chỉ thay cách vẽ chi tiết đó. Gói 4.5.1 đã được xác minh nên thay đổi này có phiên bản riêng 4.5.2.

## Hiệu năng trên gói phát hành

Đọc ZIP đã kiểm tra, phục vụ trên localhost, mở hồ sơ tạm với khung nhìn 1360 × 848, hệ màu sáng, chuyển động bình thường. Dùng 180 đề giả, đề đầu 300 câu. Kịch bản gồm 8 lần đảo bố cục cách nhau 310 ms, 12 lần đổi truy vấn cách nhau 95 ms, 40 lần chuyển câu và chọn đáp án cách nhau 72 ms. Mỗi nhóm quan sát thêm 360 ms. Có thể chạy lại trên gói hiện hành bằng `node tests/web-stress.cjs` với môi trường kiểm thử của dự án.

Đo theo mốc requestAnimationFrame. Các mẫu biểu thị khoảng cách giữa hai callback, không xác nhận số khung hình thực xuất ra màn hình. Các cột thời gian dùng ms. JS đo phần đồng bộ của thao tác, không bao gồm mọi bước vẽ. Trong bảng đầu tiên A và B là hai lượt trên gói trung gian 4.5.1. Kết quả trên gói bàn giao 4.5.2 nằm ngay dưới phần chi phí tài nguyên. Không chọn riêng lượt tốt nhất.

| Kịch bản | Bản | Số khoảng | p50 | p95 | p99 | Max | Vượt 16,67 / 25 / 50 ms | JS p50 / p95 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- | --- |
| Đổi bố cục | 4.5.0 | 213 | 13,3 | 13,5 | 106,6 | 120,1 | 9 / 9 / 9 | 69,9 / 96,5 |
| Đổi bố cục | 4.5.1 A | 218 | 13,3 | 14,6 | 15,2 | 40,1 | 2 / 2 / 0 | 9,1 / 15,8 |
| Đổi bố cục | 4.5.1 B | 220 | 13,3 | 14,8 | 26,6 | 40,0 | 4 / 4 / 0 | 12,7 / 26,6 |
| Tìm kiếm | 4.5.0 | 127 | 13,3 | 26,7 | 120,0 | 183,33 | 8 / 8 / 4 | 27,9 / 152,5 |
| Tìm kiếm | 4.5.1 A | 116 | 13,3 | 14,5 | 15,5 | 27,9 | 1 / 1 / 0 | 0,3 / 16,2 |
| Tìm kiếm | 4.5.1 B | 118 | 13,3 | 14,8 | 15,3 | 15,3 | 0 / 0 / 0 | 0,3 / 13,5 |
| Làm bài | 4.5.0 | 256 | 13,3 | 13,5 | 26,6 | 120,0 | 3 / 3 / 1 | 5,7 / 7,7 |
| Làm bài | 4.5.1 A | 245 | 13,3 | 13,7 | 40,0 | 133,9 | 3 / 3 / 2 | 0,7 / 1,4 |
| Làm bài | 4.5.1 B | 249 | 13,3 | 14,4 | 26,6 | 119,9 | 3 / 3 / 2 | 0,5 / 1,1 |

Các khoảng dài ở thư viện giảm rõ. Trong lượt thi, thời gian JS đã giảm nhưng hai lần chạy 4.5.1 đều có hai khoảng vượt 50 ms. Mốc trung vị 13,3 ms không đủ để suy ra khả năng hiển thị 90, 120 hoặc 144 Hz. Ngay cả mức 16,67 ms cũng còn lần vượt.

### Chi phí tài nguyên

Đơn vị là ms tích lũy của mỗi nhóm. Ba số trong mỗi ô theo thứ tự 4.5.0, 4.5.1 A, 4.5.1 B. Số CPU của tiến trình đồ họa không phải thời gian bận của phần cứng GPU. Tổng CPU có thể vượt thời gian thực do nhiều luồng.

| Nhóm | Thời gian thực | Tác vụ trang | CPU tiến trình dựng trang | CPU tiến trình đồ họa | Lần bố trí |
| --- | --- | --- | --- | --- | --- |
| Đứng yên | 2310 / 2320 / 2320 | 1 / 2 / 2 | 2 / 3 / 3 | 14 / 16 / 29 | 0 / 0 / 0 |
| Đổi bố cục | 3491 / 2945 / 3005 | 2142 / 1030 / 1193 | 2385 / 1199 / 1401 | 882 / 639 / 724 | 52 / 32 / 32 |
| Tìm kiếm | 2193 / 1580 / 1586 | 874 / 150 / 182 | 1024 / 189 / 220 | 105 / 86 / 95 | 24 / 24 / 24 |
| Làm bài | 3576 / 3458 / 3493 | 667 / 761 / 601 | 1175 / 1147 / 886 | 1799 / 1547 / 1207 | 82 / 43 / 43 |

- Khởi động gồm tải trang và chờ bộ điều khiển ngoại tuyến. Thời gian thực lần lượt 1908, 2265, 588 ms. Tác vụ trang 620, 195, 233 ms. Mẫu ít và chênh lớn, chưa thể kết luận khởi động nhanh hơn.
- Hai lượt 4.5.1 ở trạng thái nghỉ có 0 hoạt ảnh và 0 lần tính kiểu hay bố trí. Bộ nhớ JS chưa ép thu gom khoảng 7,4 MiB, so với 3,38 MiB ở lượt cũ. Sau đổi bố cục còn khoảng 3,7 MiB. Để kiểm tra tích lũy, xem số đo sau thu gom trong phần lặp.
- Số nút DOM con trực tiếp bị gỡ khi tìm kiếm từ 1.920 còn 300, gồm cả nút văn bản. Khi làm bài, vùng đáp án từ 720 xuống 0 với đủ 40 lựa chọn. Hai lượt đảo bố cục mới có 189 lần tính kiểu mỗi lượt. Tổng thời gian tác vụ giảm, vẫn nên theo dõi khi đổi tỷ lệ màn hình.
- Thử bổ sung trên bản dựng, chưa đóng ZIP, với màn hình 390 × 700 và 300 câu. Tác vụ trang trong lượt mở trình sửa giảm từ 500 xuống 137 ms, trong lượt xem kết quả từ 179 xuống 92 ms. Phân tách chi phí bằng cách giữ bố cục thẻ và chỉ vẽ nội dung gần vùng nhìn.

### Xác nhận trên ZIP 4.5.2

Kịch bản giống bảng trên. Đơn vị thời gian ms. Cùng điều kiện thu thập, 4.5.2 A là lượt chạy trọn bài thử tải, B là lượt đo lại độc lập trước kiểm tra đáp án trên các kích thước màn hình.

| Nhóm | Lượt | Số khoảng | p50 / p95 / p99 / max | Vượt 16,67 / 25 / 50 | JS p50 / p95 | Tác vụ trang | CPU dựng trang / đồ họa | Bố trí |
| --- | --- | ---: | --- | --- | --- | ---: | --- | ---: |
| Đổi bố cục | A | 218 | 13,3 / 14,5 / 15,3 / 40,1 | 2 / 2 / 0 | 10,3 / 17,0 | 991 | 1201 / 662 | 32 |
| Tìm kiếm | A | 118 | 13,3 / 14,3 / 14,7 / 14,7 | 0 / 0 / 0 | 0,3 / 11,6 | 153 | 198 / 93 | 24 |
| Làm bài | A | 256 | 13,3 / 13,5 / 15,6 / 40,1 | 2 / 2 / 0 | 0,5 / 0,7 | 503 | 791 / 1029 | 44 |
| Đổi bố cục | B | 220 | 13,3 / 14,7 / 15,5 / 53,2 | 2 / 1 / 1 | 10,1 / 17,6 | 1004 | 1183 / 1001 | 32 |
| Tìm kiếm | B | 119 | 13,3 / 13,7 / 15,1 / 26,8 | 1 / 1 / 0 | 0,3 / 11,7 | 161 | 206 / 151 | 24 |
| Làm bài | B | 255 | 13,3 / 14,5 / 26,6 / 39,9 | 3 / 3 / 0 | 0,5 / 0,7 | 509 | 804 / 1234 | 44 |

- Trong cả hai lượt, không có khoảng vượt 50 ms ở tìm kiếm hoặc làm bài. Một lần đảo bố cục có khoảng 53,2 ms. Tổng số khoảng vượt 16,67 ms là 4/592 ở A và 6/594 ở B, so với 20/596 trên gói 4.5.0. Mỗi lượt dùng cùng số thao tác, số mẫu thực tế có thể khác nhau. Mức p95 không giảm trong mọi nhóm.
- Khởi động 682 và 1221 ms, chi phí tác vụ trang 252 và 258 ms. Khi nghỉ 2,32 giây mỗi lượt ghi nhận 1 ms tác vụ, 3 ms CPU dựng trang, 25 và 37 ms CPU tiến trình đồ họa, không có hoạt ảnh, không tính lại kiểu hoặc bố trí.
- Đã xem lại ảnh lựa chọn đáp án trên ZIP mới ở màn hình sáng máy tính và tối điện thoại. Xác minh kích thước 17 px trên 14 cấu hình và kiểm tra lại 14 cấu hình ở thư viện. Kéo độ trong suốt bằng chuột đến 90%, đóng bảng và tải lại vẫn đúng giá trị và chế độ tối.

## Kiểm thử chức năng và trình bày

- Đạt 32 bài logic và đóng gói, hai bộ 43 và 77 tình huống AI mô phỏng. Thử trình duyệt trên mã nguồn và nội dung ZIP trước và sau khi đưa vào thư mục phát hành. Mỗi lượt gồm kiểm tra cũ cùng 15 kiểm tra tương tác mới ở 4.5.2, kiểm tra cache và tệp được yêu cầu theo phiên bản cũ.
- Thử điều kiện cài đặt PWA trong hồ sơ riêng, tắt máy chủ, mở lại ngoại tuyến từ trang khởi động, kiểm tra logo, dữ liệu, phím tắt, nhập PDF và đọc ZIP. Trong ba lần chuyển giao sớm, HTML cũ vẫn có thể xuất hiện khi mất mạng, mã ứng dụng tải được và giữ cài đặt, ghi chú, lịch sử thử. Sau sự kiện đổi trình điều khiển, tải lại ngoại tuyến cho đúng 4.5.1 và chỉ còn cache 4.5.1.
- Kiểm tra điều hướng, trình tạo, nhập tệp và ảnh, soạn tay, chỉnh sửa, thư viện, hộp thiết lập, thống kê, sổ câu sai, phím tắt, giao diện, bốn chế độ làm bài và kết quả. Xem trực tiếp ảnh chụp ở kích thước điện thoại và máy tính. Dùng chuỗi giá trị theo khung để kiểm tra lật thẻ, màu, lớp phủ và điểm dừng của thanh chọn.
- Kiểm tra hình học ở chiều rộng 320, 390, 768, 844, 1024, 1360 px. Thử thêm 1920 × 1080, 2560 × 1440, 3840 × 2160 cùng các tỷ lệ điểm ảnh 100%, 125%, 150%, 175% và 200% trên thư viện và màn hình thi. Không phát hiện cuộn ngang toàn trang hay nút tràn theo điều kiện đã đo. Dùng 844 × 390 cho chiều ngang và 390 × 376 để mô phỏng giảm vùng hiển thị khi có bàn phím.
- Thử sáng, tối, hệ thống, màu, đen trắng, giảm chuyển động, giảm trong suốt, các đầu mút tùy chọn màu và thanh trượt. Khi vuốt thẻ qua ngưỡng, chỉ ghi nhận một đáp án. Cắm cờ không làm lật thẻ. Chuyển tay tới câu khác hủy tự chuyển đang chờ.
- Bài Thi thử 80 câu trong kiểm thử hồi quy ghi nhận 1 đúng, 1 sai, 78 bỏ qua sau khi sửa đáp án và giả lập hết giờ. Ôn tập khóa đáp án đã chọn. Sinh tồn đúng câu đầu được 100 điểm và 20 giây cho câu kế, sai một câu còn 2 mạng và hệ số về 1. Đối chiếu lại sau khi đổi phiên, cả đường hết giờ.
- Mô phỏng dán một lần bằng thay vùng văn bản và phát sự kiện nhập. Bản dựng nhận đủ 300 câu, giữ tiêu điểm, chuyển sang soạn tay đủ 300. Chỉnh văn bản, chuyển lại thẻ vẫn có câu đã sửa và giữ đáp án cuối. Đo riêng xử lý sự kiện khoảng 0,8 ms, phân tích khoảng 9 ms. Chèn hàng nghìn dòng qua công cụ điều khiển bàn phím mất 5–7 giây cả với ô trống độc lập, phát sinh khoảng 4.800 lần bố trí. Chưa thể suy từ đó ra tốc độ dán clipboard thực tế.
- Thử trên hai kênh trình duyệt cùng họ Chromium. Các tình huống AI và hết hạn dùng dữ liệu giả hoặc thay mốc thời gian trong phiên thử. Không gửi đề hay khóa ra ngoài.

## Thử lặp và tài nguyên

Bài thử tự động trên ZIP 4.5.1 và 4.5.2 đều hoàn tất 100 chu kỳ mở đóng menu, 161 bước cuộn, 100 lượt đổi công tắc, 30 lượt đổi sáng tối, 100 lượt kéo thanh kính và 100 lượt chuyển tab. Trên ZIP 4.5.2, tổng thời gian thực của các nhóm trên là 11.076 ms, thời gian tác vụ trang 7.077 ms, CPU tiến trình dựng trang 8.053 ms, CPU tiến trình đồ họa 4.738 ms. Sau đó thử thêm 20 lần mô phỏng vòng đời ẩn và khôi phục, đổi kích thước và 4 vòng ngắt mạng rồi kết nối lại. Kiểm tra đồng hồ và số đề sau tải lại đều đạt.

Các số dưới đây từ đợt đo phân tách trên bản dựng trong quá trình sửa. Mỗi mốc đã chờ giao diện dừng rồi yêu cầu thu gom bộ nhớ JS. Thống kê hệ điều hành chỉ gồm nhóm tiến trình trình duyệt thử, dựng trang và đồ họa được nhận diện. Bộ nhớ thường trú là tổng các tiến trình nên có thể tính trùng vùng dùng chung.

| Mốc | Heap JS MiB | Sự kiện | Luồng | Handle | Bộ nhớ thường trú MiB |
| --- | ---: | ---: | ---: | ---: | ---: |
| Thư viện | 2,3 | 336 | 171 | 2847 | 544 |
| Menu | 2,4 | 336 | 171 | 2819 | 546 |
| Cuộn | 3,2 | 349 | 171 | 2819 | 578 |
| Công tắc | 3,7 | 362 | 171 | 2821 | 588 |
| Đổi màu | 3,7 | 362 | 171 | 2890 | 594 |
| Kéo thanh kính | 3,7 | 362 | 159 | 2845 | 598 |
| Chuyển tab | 3,8 | 363 | 158 | 2835 | 591 |
| Khôi phục khi làm bài | 4,5 | 367 | 158 | 2845 | 561 |
| Đổi kích thước | 4,5 | 367 | 158 | 2851 | 562 |
| Mở đóng thêm 5 tab | 3,4 | 336 | 161 | 2980 | 623 |

- 80 bước di chuột trong 1.047 ms sử dụng 225 ms tác vụ trang. 161 bước cuộn có p95 13,5 ms. Trong các lượt thử liên tục, p95 từng bước đổi công tắc 13,5 ms, đổi màu 26,8 ms, kéo thanh kính 13,6 ms, chuyển tab 13,5 ms. Trước tối ưu riêng thanh kính trong bản dựng, p95 kéo liên tục là 66,6 ms. Độ lệch thanh chọn so với đích khi dừng dưới 0,3 px.
- Trong mô phỏng nền 2.315 ms, tác vụ trang 11 ms và đồng hồ đồng bộ đúng sau khi hiện lại. Dùng tín hiệu ẩn trang và lệnh đóng băng của trình duyệt. Có môi trường báo vẫn hiển thị khi chỉ nhận lệnh đóng băng.
- Kiểm tra riêng sáu vòng trên cùng trang, mỗi vòng gồm 10 lần mở đóng thống kê, mở trình sửa, làm 20 câu và đổi bố cục 12 lần. Từ vòng 1 tới 6 có cùng 22.588 nút DOM và 341 trình xử lý, heap sau thu gom từ 2,47 đến 2,53 MiB. Mỗi mốc còn một màn hình hoạt động, không có hộp thoại mở hoặc hoạt ảnh chạy. Nghỉ thêm 3.517 ms chỉ có 1 ms tác vụ trang, không bố trí lại.
- Sau nhiều loại thao tác và mở lại tab, mức thường trú cuối cao hơn ban đầu. Chưa đủ bằng chứng quy kết rò rỉ hoặc loại trừ rò rỉ dài hạn.

## Giới hạn

- Chưa tái hiện khung trắng hoặc đen toàn màn hình. Có bằng chứng cho hiện tượng sai màu tạm thời, lộ mặt sau thẻ và lớp phủ đóng sớm. Không có bằng chứng để cam kết tuyệt đối mọi khung hình đều hoàn chỉnh.
- Chưa kiểm thử trên điện thoại thật, nhiều màn hình vật lý khác DPI, bàn phím ảo hệ điều hành, thao tác Alt + Tab thực hoặc các họ trình duyệt khác. Không có số đo pin, bộ nhớ đồ họa riêng, tải GPU phần cứng hay thử chạy nhiều giờ. PDCQuiz là web và PWA nên không có cửa sổ khay hệ thống riêng.
- Chưa gửi yêu cầu tới nhà cung cấp thật. Đã thử phản hồi giả và trình đọc tệp cục bộ. Khả năng lưu khi trình duyệt chặn truy cập hoặc hết dung lượng vẫn bị giới hạn theo thiết bị. Cần sao chép dữ liệu chưa lưu trước khi đóng trang nếu được cảnh báo.
- Thử trên máy cục bộ. Chưa xuất bản trực tuyến hoặc đẩy thay đổi lên kho từ xa trong đợt này.

## Gói bàn giao

Bản web mới nhất nằm tại [PDCQuiz-4.5.2-web.zip](../releases/web/PDCQuiz-4.5.2-web.zip) trên máy. [Mã SHA-256](../releases/web/PDCQuiz-4.5.2-web.zip.sha256) được kiểm tra cùng gói.

`f64a69fc93bd5872a292c20758ac558bafa939eb9a306893be34544af9d92c0d`

Bản 4.5.1 đã qua xác minh trước khi dọn 4.5.0. Sau khi cô lập thêm nguyên nhân chậm ở lần chọn đầu, phát hành 4.5.2 và chỉ dọn gói 4.5.1 sau lần kiểm tra lại bản đã triển khai. Các tệp đóng gói cục bộ không thuộc mã nguồn cần đưa lên kho.
