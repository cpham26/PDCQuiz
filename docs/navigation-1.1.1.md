# PDC Quiz 1.1.1 · Thanh điều hướng

Giữ kích thước gốc của thấu kính khi đổi mục ngang. Dùng phép biến đổi sẵn có để khớp chiều rộng mục đang chọn. Không đổi lò xo, bộ lọc kính, nội dung, bộ đo hay thời gian chờ.

Chrome 159.0.8154.113 ẩn, 1360 × 848, 12 đề giả. Chạy `node tests/web-stress.cjs --baseline=1.1.0 --glass` và `node tests/web-stress.cjs --candidate --glass`. Mỗi lượt đổi mục 20 lần, cách nhau 160 ms. Bộ đo chỉ đổi trạng thái điều hướng, không mở hộp thoại.

| Bản | Tính lại bố cục | Khoảng khung | Trên 16,67 ms | p95 / p99 / cực đại (ms) |
| --- | ---: | ---: | ---: | --- |
| ZIP 1.1.0 | 22 | 227 | 6 | 13,5 / 26,7 / 106,7 |
| Thử giữ kích thước gốc trong bộ nhớ | 0 | 241 | 0 | 13,5 / 13,6 / 13,6 |
| Nguồn 1.1.1 cuối | 1 | 222 | 5 | 13,5 / 40 / 173,4 |

Số lần tính lại bố cục giảm. Chưa xác nhận giảm độ trễ đỉnh. Lượt cuối trùng đợt kiểm thử chung. Không có mẫu nào mất thấu kính. Đã kiểm tra mở Câu sai và Thống kê, Esc trả tiêu điểm, đổi ngôn ngữ và kích thước 320, 1360, 390 px, giảm chuyển động ở 320 px và mô phỏng ẩn trang khi đang chuyển mục. Đều đạt.

## Đo lại khi không chạy bộ kiểm thử khác

Cùng Chrome 1360 × 848, 20 lần đổi mục mỗi lượt. Chạy lần lượt hai lệnh ở trên. Thời gian tính bằng ms.

| Bản | Khoảng khung | Số lần tính bố cục | Trên 16,67 ms | p95 / p99 / cực đại | Tác vụ / dựng trang / tiến trình GPU |
| --- | ---: | ---: | ---: | --- | --- |
| 1.1.0 | 229 | 22 | 3 | 13,6 / 39,9 / 106,9 | 789 / 936 / 1469 |
| 1.1.1 | 225 | 1 | 3 | 13,6 / 26,8 / 106,7 | 753 / 894 / 1467 |

Ở lượt này, p99 giảm, p95 và đỉnh gần như giữ nguyên. Cả hai bản vẫn có ba khoảng vượt 16,67 ms. Đây là phép đo mô phỏng, kết quả từng lượt có thể khác nhau. Thử riêng 12 lần mở và đóng Câu sai, Thống kê bằng chuột, Enter và Esc ở 1360 × 848 và 390 × 848 (giảm chuyển động). Tiêu điểm, vị trí cuộn và mục được chọn đều đúng khi trở lại Thư viện. Không còn hoạt ảnh chạy trên thanh điều hướng lúc nghỉ.
