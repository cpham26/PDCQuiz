# PDC Quiz · Kiểm tra kính và chuyển động 4.6

Bản bàn giao trên máy là **4.6.1**. Chạy bằng trình duyệt cục bộ với hồ sơ tạm và dữ liệu giả. Không đưa đề thử, hình đo hay công cụ kiểm tra vào ứng dụng.

[Xem thao tác trong trình duyệt](images/glass-motion.webp) · [Thư viện](images/library.png) · [Tùy chọn](images/appearance.png) · [Điện thoại](images/phone.png) · [Chế độ tối](images/compact.png) · [Đen trắng](images/mono.png)

## Thay đổi và cách kiểm tra

| Hiện tượng | Nguyên nhân và cách xử lý |
| --- | --- |
| Ở 4.5.3 vùng chọn khá đục, đường nền đi qua mép gần như không đổi | Thử trên thanh điều hướng rồi dùng cùng trường dịch chuyển cho các vùng chọn và hai nút trên hình minh họa. Dùng nền thật của thành phần tại vị trí hiện tại. Giữ chữ, biểu tượng và phần đọc độc lập. |
| Trong mẫu thử ban đầu, ở giữa cũng bị lệch | Kích thước ảnh SVG tính theo phần trăm phụ thuộc vào khung nhìn. Đặt theo chiều rộng và chiều cao thực của vùng chọn, chỉ liên kết bộ lọc sau khi giải mã ảnh. |
| Kéo 9 px ở gần mép từng làm tâm nhảy khoảng 56,5 px | Mã cũ đặt tâm vào chỗ nhấn. Giờ giữ khoảng cách đến mép tại điểm bắt đầu, dùng số đo từ lúc nhận thao tác, giữ nhãn đứng yên. Kiểm thử yêu cầu tâm đi theo 9 px với sai số dưới 1,1 px. |
| Đôi khi kéo trên màn hình cảm ứng kết thúc ngay sau lần di chuyển đầu | Sự kiện mất quyền nhận chạm của nút con nổi lên khi chuyển sang thanh cha. Chỉ xử lý sự kiện này khi chính thanh cha mất quyền nhận chạm. Thử đổi hướng và hủy giữa chừng. |
| Chuyển giữa hai hàng hoặc hai nút khác bề rộng dễ nhảy | Cập nhật chiều rộng và phép biến đổi trong cùng lần vẽ. Lò xo có giảm chấn xử lý cả hai trục và bề rộng, giữ vận tốc khi đổi đích. Khớp chính xác đích lúc dừng. |
| Bóng menu đột ngột hiện ở khung cuối | Mặt cắt trước đây chặn phần bóng cho tới khi bỏ hoạt ảnh. Mở dần vùng cắt ra ngoài viền, đổi chiều hoạt ảnh đang chạy khi đóng rồi mở. |
| Khi thử 4.6.0 trên tiến trình mới, lần đầu rê nút tạo đề có khoảng trễ 186,7 ms | Khi bỏ riêng phản sáng động, độ trễ này biến mất trong lượt kiểm tra tách lớp. Thay cặp dải sáng có lớp cắt và độ mờ bằng một dải cao 1 px dùng chung, chỉ tịnh tiến. Đo lại bản sửa 4.6.1 ở dưới. |

Xem [thông số và ba mức chất lượng](design-system.md). Không chụp màn hình trong mã ứng dụng. Mỗi hình dạng có một bản đồ nhỏ dùng lại. Viền màu là phép xấp xỉ, chỉ dùng ở mức cao với bảng màu có màu. Thanh đầu trang, nút thông thường, công tắc và bảng nổi dùng mức nhẹ hơn. Khi nghỉ hoặc ẩn, vòng vẽ của kính dừng. Đồng hồ và lưu bài chạy độc lập.

## Phép đo trên gói web

Đo trên cùng máy, trình duyệt 159.0.8154.110 chạy không cửa sổ, 1360 × 848, tỷ lệ điểm ảnh 1, giao diện sáng, chuyển động bình thường, hồ sơ riêng. Thư viện được phục vụ trên địa chỉ vòng lặp cục bộ. Đọc ZIP và đối chiếu tệp với bản dựng. Không dùng hồ sơ hay dữ liệu học thật.

- `node tests/web-stress.cjs --glass` dùng 12 đề. Đổi đích vùng chọn 20 lần trong khoảng 3,2 giây, phát sự kiện con trỏ trên nút tạo đề trong 3,1 giây, kích hoạt menu 13 lần trong 3,5 giây. Trước khi sửa, chạy cùng phần đo bằng tập lệnh tạm trên 4.5.3. Dữ liệu này mô phỏng luồng sự kiện. Ở 4.5.3 chưa có lớp phản sáng bám con trỏ.
- `node tests/web-stress.cjs` dùng 180 đề, đề đầu 300 câu. Đổi bố cục 8 lần, tìm kiếm 12 bước, làm 40 câu. Kiểm tra 40 câu trả lời và chỉ báo tiến độ. Bộ thử này không xuất FPS trung bình.
- Mỗi hàng là một lượt. Thời gian tính bằng ms. Số khoảng vượt ngưỡng là số đếm tích lũy. FPS tính từ nhịp gọi lại `requestAnimationFrame`. Cột JS chỉ tính phần đồng bộ của thao tác do bài thử phát. Ba số cuối là tổng thời gian tác vụ của trang, CPU tiến trình dựng trang và CPU tiến trình đồ họa. Các số này có thể chồng lấn.

| Nhóm | Bản | Số khoảng | FPS | p50 / p95 / p99 / max | Vượt 16,67 / 25 / 50 | JS p50 / p95 / max | Trang / dựng / đồ họa |
| --- | --- | ---: | ---: | --- | --- | --- | --- |
| Chuyển vùng chọn | 4.5.3 | 238 | 74,3 | 13,3 / 13,5 / 13,6 / 53,4 | 1 / 1 / 1 | 0 / 0,1 / 0,2 | 1229 / 1397 / 1257 |
| Chuyển vùng chọn | 4.6.0 | 240 | 74,7 | 13,3 / 13,5 / 13,6 / 26,6 | 1 / 1 / 0 | 0 / 0,1 / 0,1 | 1407 / 1622 / 1472 |
| Chuyển vùng chọn | 4.6.1 | 241 | 75 | 13,3 / 13,5 / 13,5 / 13,7 | 0 / 0 / 0 | 0 / 0,1 / 0,1 | 1124 / 1330 / 1119 |
| Rê và nhấn nút | 4.5.3 | 233 | 75 | 13,3 / 13,6 / 13,7 / 14,2 | 0 / 0 / 0 | 0 / 0,1 / 0,8 | 73 / 122 / 57 |
| Rê và nhấn nút | 4.6.0 | 220 | 70,8 | 13,3 / 13,5 / 13,6 / 186,7 | 1 / 1 / 1 | 0,1 / 0,2 / 0,5 | 701 / 829 / 825 |
| Rê và nhấn nút | 4.6.1 | 233 | 75 | 13,3 / 13,5 / 13,6 / 13,6 | 0 / 0 / 0 | 0,1 / 0,2 / 0,8 | 728 / 898 / 385 |
| Đóng mở menu | 4.5.3 | 249 | 71 | 13,3 / 13,6 / 40 / 133,3 | 4 / 4 / 1 | 0 / 0,8 / 6,1 | 273 / 421 / 1016 |
| Đóng mở menu | 4.6.0 | 250 | 71,3 | 13,3 / 13,5 / 40 / 120,1 | 4 / 4 / 1 | 0 / 1 / 5,9 | 349 / 569 / 1220 |
| Đóng mở menu | 4.6.1 | 249 | 70,9 | 13,3 / 13,5 / 40 / 119,9 | 5 / 5 / 1 | 0 / 0,7 / 5,8 | 293 / 475 / 1123 |
| Đổi bố cục | 4.5.3 | 219 | — | 13,3 / 13,6 / 13,8 / 39,9 | 2 / 2 / 0 | 11,7 / 26,4 / 26,4 | 1094 / 1269 / 730 |
| Đổi bố cục | 4.6.1 | 215 | — | 13,3 / 13,6 / 26,7 / 40 | 3 / 3 / 0 | 8,8 / 15,6 / 15,6 | 1010 / 1183 / 779 |
| Tìm kiếm | 4.5.3 | 117 | — | 13,4 / 13,6 / 13,7 / 13,8 | 0 / 0 / 0 | 0,3 / 10,4 / 10,4 | 162 / 199 / 92 |
| Tìm kiếm | 4.6.1 | 116 | — | 13,3 / 13,6 / 13,7 / 13,8 | 0 / 0 / 0 | 0,2 / 11 / 11 | 143 / 175 / 90 |
| Làm bài | 4.5.3 | 256 | — | 13,3 / 13,5 / 13,7 / 40 | 2 / 2 / 0 | 0,5 / 1,4 / 1,9 | 690 / 1026 / 1196 |
| Làm bài | 4.6.1 | 259 | — | 13,3 / 13,5 / 13,7 / 13,7 | 0 / 0 / 0 | 0,4 / 0,9 / 1,4 | 471 / 677 / 714 |

### Những điểm cần lưu ý

- Khi chuyển vùng chọn, rê trên nút và làm bài, p95 ở lượt đo 4.6.1 là 13,5 ms. Đổi bố cục có ba khoảng trên 25 ms và p99 tăng từ 13,8 lên 26,7 ms. Bài thử tìm kiếm không ghi nhận khoảng nào vượt 16,67 ms.
- Mở menu vẫn có thể khựng ở lần đầu. Mức lớn nhất trong lượt so sánh giảm từ 133,3 xuống 119,9 ms, nhưng số khoảng trên 25 ms tăng từ 4 lên 5. Thử riêng thay bóng, bỏ mờ, thay đổi vùng cắt hoặc giảm số lớp nền chưa loại được độ trễ này một cách ổn định. Chưa đủ bằng chứng để quy nguyên nhân cho một bộ lọc cụ thể.
- Trong một phiên mới, lặp thêm ba lượt trên 4.6.1, tải lại trang giữa các lượt. Cực đại khi rê nút lần lượt là 13,8 / 13,7 / 13,8 ms. Cực đại với menu là 80,1 / 13,9 / 13,8 ms. Ở lượt đầu, khoảng 80,1 ms xuất hiện trong 127 ms đầu tiên.
- Trong phiên riêng dùng chuột do trình duyệt điều khiển, rê chậm, nhấn, đổi nhanh giữa nhiều nút, kéo rồi đảo hướng. Ba lượt có 181 / 183 / 182 khoảng. Cực đại lần lượt 53,3 / 13,6 / 13,7 ms. Lượt đầu còn hai khoảng trên 25 ms. Không dùng kết quả hai lượt sau để thay cho lần đầu.

### Tài nguyên

| Phép đo | 4.5.3 | 4.6.1 |
| --- | ---: | ---: |
| Từ lúc điều hướng tới khi có service worker kiểm soát, ms | 790 | 994 |
| CPU dựng trang / tiến trình đồ họa trong thời gian trên, ms | 536 / 1574 | 524 / 3162 |
| Thời gian quan sát đứng yên, ms | 2307 | 2314 |
| Khi nghỉ, tác vụ trang / CPU dựng trang / CPU tiến trình đồ họa, ms | 2 / 3 / 19 | 2 / 3 / 29 |
| Khi nghỉ, số lần tính bố cục / tính lại kiểu / hoạt ảnh đang chạy | 0 / 0 / 0 | 0 / 0 / 0 |
| Thử tải hỗn hợp, thời gian trôi qua, ms | 10518 | 10560 |
| Thử tải hỗn hợp, tác vụ trang / CPU dựng trang / CPU tiến trình đồ họa, ms | 6968 / 7760 / 4544 | 6943 / 7795 / 5617 |
| Bộ nhớ JS sau thử tải hỗn hợp trước khi ép thu gom, MiB | 4,49 | 4,74 |

Lần nạp đầu và phần CPU dành cho đồ họa trong thử tải tăng trong mẫu này. Mốc service worker bao gồm cả thời gian cài cache. Dải sáng mới làm tăng chi phí khi rê liên tục so với 4.5.3. Trong cùng bài rê nút, phần CPU của tiến trình đồ họa giảm từ 825 ms ở 4.6.0 xuống 385 ms ở 4.6.1. Thời gian tác vụ trang vẫn cao hơn bản cũ. Để hạn chế chi phí, chỉ một dải sáng được hoạt động tại một thời điểm, dừng cập nhật khi đã đến đích và gỡ khi rời điều khiển.

Trong một phép đo riêng trên 16 đề, khi đứng yên 2.418 ms, thời gian tác vụ trang, CPU dựng trang và CPU của tiến trình đồ họa lần lượt là 6 / 7 / 106 ms. Khi mô phỏng ẩn và đóng băng trang 2.413 ms, ba số là 13 / 21 / 47 ms. Khoảng này tính cả chuyển trạng thái, có 9 lần tính lại kiểu, 0 lần tính bố cục. Sau khi khôi phục, còn đủ 16 đề, không có hoạt ảnh hay dải sáng đang hoạt động.

Sau mỗi nhóm 100 lần mô phỏng rê, nhấn, di chuyển và nhả trên 16 đề, ép thu gom rác để so sánh. Bộ nhớ JS lần lượt là 1,907 / 1,926 / 1,927 MiB. Cả ba lần có 7.095 nút DOM theo bộ đếm của trình duyệt, 347 trình xử lý sự kiện, 4 đầu vào ảnh SVG, 0 dải sáng và 0 hoạt ảnh sau khi nghỉ. Phần tăng nhỏ dần, cần phép thử dài hơn để đánh giá rò rỉ dài hạn. Số đầu vào SVG chỉ phản ánh cấu trúc tài liệu.

## Kiểm tra ảnh nền và chuyển động

![Mẫu thử ở hai vị trí, trước và sau khi bật khúc xạ](images/glass-profile.png)

Đây là ảnh phóng lớn 4 lần từ gói 4.6.1. Trong phiên thử, nền thanh điều hướng được thay bằng sọc chéo và nhãn được ẩn để đo. Hàng trên tắt riêng bộ lọc khúc xạ, hàng dưới bật lại. Hai cột tương ứng hai vị trí cách nhau 115 px, bề rộng kính thay đổi từ 113 xuống 103 px. Hai khung cắt cùng rộng 113 px. Hình thử chỉ dùng trong tài liệu này.

| Vị trí | Mép trên | Giữa | Mép dưới |
| --- | ---: | ---: | ---: |
| Đầu | 2,112 | 0,129 | 2,925 |
| Sau khi chuyển | 2,144 | 0,133 | 3,009 |

Các số là độ chênh tuyệt đối trung bình ở kênh đỏ, thang 0–255. Bỏ 20 px ở hai phía khung cắt, lấy 6 hàng trên và dưới, phần giữa bỏ 9 hàng ở mỗi đầu. Đây là phép đo chênh màu tại hai điểm dừng. Độ cong khi kéo được xem trong chuỗi khung hình riêng.

- Kéo qua lại, mở rồi đóng khi menu chưa mở xong, chuyển sáng tối. Đã xem các khung trích từ đoạn kiểm tra 183 khung và kiểm tra thêm 128 khung lấy từ lần ghi ảnh động ngoại tuyến khoảng 7,9 giây. Tệp WebP còn 114 khung sau mã hóa.
- Thu nhỏ mỗi khung xuống 160 × 100, đổi sang thang xám. Không thấy khung gần đơn sắc có độ trải sáng dưới 25 hoặc bước nhảy sáng trung bình vượt 65 rồi trở lại trong khoảng 10 ở khung kề. Mức trải nhỏ nhất trong đoạn kiểm tra đầu là 186. Không phát hiện chớp trắng hay đen toàn khung theo hai phép thử. Lấy mẫu có thể bỏ sót lỗi cục bộ hoặc khung không được trình duyệt gửi.

## Chức năng và khả năng tương thích

- Qua 35 kiểm thử Node, hai bộ mô phỏng AI gồm 43 và 77 trường hợp, 15 kiểm tra hồi quy trình duyệt và kiểm tra kính bằng chuột, chạm, đổi hướng, hủy kéo, tùy chọn và tương phản cao. Đã kiểm tra bản nguồn, chạy gói trước và sau khi ghi ra thư mục phát hành. Gọi trực tiếp các tập lệnh Node tương ứng trong `package.json`.
- Đã thử mở lại khi mất mạng, tìm kiếm, điều khiển bàn phím, làm bài, ôn thẻ, đọc tài liệu và xử lý tệp nén. Chạy riêng thử nâng cấp 4.5.3 → 4.6.0 và 4.6.0 → 4.6.1 ở cùng địa chỉ cục bộ. Kiểm tra 6 khóa lưu của 7 đề giả, lịch sử, ghi chú, bố cục, màu và chế độ tối. Cache của ứng dụng được thay đúng phiên bản, cache ngoài ứng dụng còn nguyên.
- Mô phỏng khung nhìn rộng 320, 844, 768, 390, 412 và 1920 px, tỷ lệ điểm ảnh lần lượt 1, 1,25, 1,5, 2, 3 và 1. Không tràn ngang ở các trang đo. Sai số lớn nhất về vị trí và chiều rộng vùng chọn là 0,48 px, kể cả ở thanh soạn đề xuống hàng. Đã thử cả ba mức chất lượng bằng cấu hình phần cứng giả lập. Tạo nhịp 32 ms bằng đồng hồ thử để xác nhận hệ thống chỉ chuyển từ cao sang cân bằng rồi sang nhẹ sau khi dừng chuyển động.
- Trên 180 đề giả, hoàn thành 100 vòng mở và đóng menu, 161 bước cuộn, 100 lần đổi công tắc, 30 lần đổi sáng tối, 100 bước chỉnh độ trong suốt, 100 lần chuyển thẻ. Qua 20 vòng giả lập ẩn, đóng băng và khôi phục trang kèm đổi kích thước. Đồng hồ nằm trong sai số kiểm thử 1,1 giây so với thời gian đã trôi qua. Sau 4 vòng mất mạng và nối lại vẫn thấy đủ 180 đề.

## Phạm vi kiểm chứng

Trình duyệt chạy trên máy phát triển. Sự kiện chuột và cảm ứng được điều khiển bằng công cụ tự động. Chưa đo trên điện thoại thật, trình duyệt dùng bộ dựng khác, khi di chuyển giữa màn hình vật lý, khi thu nhỏ cửa sổ bằng hệ điều hành hay trong một ca sử dụng kéo dài. Chưa đo được điện năng, tổng RAM, tải phần cứng GPU, số texture nội bộ hoặc xé hình trên màn hình thật. Các mốc 16,67 / 11,11 / 8,33 / 6,94 ms lần lượt là ngân sách lý thuyết cho 60 / 90 / 120 / 144 Hz. Các kết quả ở trên không bảo đảm tần số khung hình cố định.

Bản ZIP trên máy gồm 26 tệp, dung lượng 1.285.986 byte. SHA-256 của `PDC Quiz 4.6.1 Web.zip` là `c5eac953624066f71662cc9bda33ea09da29eedd9fd30c3feefe8a2aa3f69b27`. Xem [cách kiểm tra gói](release.md).
