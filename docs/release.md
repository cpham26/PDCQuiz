# Phát hành PDCQuiz trên máy

## Chuẩn bị

Tại thư mục có `package.json`, dùng Node.js 20 trở lên và npm. Cần Chrome hoặc Edge đã cài trên máy. Chạy `npm ci --ignore-scripts` để lấy đúng phiên bản `playwright-core` đã khóa. Không cần cài thêm trình duyệt bằng Playwright. Nếu dùng Edge trên PowerShell, đặt `$env:PDC_BROWSER = "msedge"` trong phiên hiện tại.

Phiên bản chính thức nằm trong `package.json` theo dạng MAJOR.MINOR.PATCH. Khi bắt đầu đợt mới, chọn đúng một mức tăng. Dùng `npm version patch --no-git-tag-version` cho sửa lỗi, thay `patch` bằng `minor` cho tính năng lớn hoặc `major` cho thay đổi không tương thích. Lệnh này cập nhật lock và gọi script đồng bộ. Nếu đã sửa phiên bản bằng tay, chạy `npm install --package-lock-only --ignore-scripts` rồi `npm run sync`. Ghi thay đổi trong CHANGELOG trước khi phát hành.

## Một lệnh phát hành

```sh
npm run release
```

1. Dựng bộ tệp chạy web trong thư mục riêng dưới `.artifacts/`. Danh sách cho phép nằm ở `tools/site.cjs`. Thư mục nguồn, bộ thử, khóa API, ZIP nguồn và cấu hình phát triển không đi vào ZIP web.
2. Chạy bộ kiểm thử Node, hai bộ mô phỏng AI và bài thử phát hành với dữ liệu tạm.
3. Tạo ZIP theo thứ tự cố định. Giải nén trong bộ nhớ, kiểm tra CRC, tên, nội dung từng tệp, đường dẫn, phiên bản và danh sách cache.
4. Khởi chạy các tệp lấy từ ZIP qua máy chủ loopback với hồ sơ trình duyệt tạm. Kiểm tra điều kiện cài PWA, ngắt máy chủ và mạng, mở lại bằng service worker, kiểm tra dữ liệu, Flashcard và PDF.
5. Tính SHA-256. Ghi ZIP và tệp `.zip.sha256` vào `releases/web/` trên máy. Không ghi đè bản cùng phiên bản có nội dung khác.
6. Đọc lại gói đã đặt vào thư mục đích, đối chiếu SHA-256 và nội dung. Chạy lại kiểm tra trình duyệt bằng dữ liệu từ gói tại đích.
7. Chỉ sau khi thành công mới gỡ cặp ZIP và checksum web cũ đủ điều kiện. Cuối cùng dọn thư mục tạm riêng. Lệnh không push Git, tạo GitHub Release hay triển khai lên Internet.

## Chính sách chỉ giữ bản mới nhất

Mỗi ứng dụng, nền tảng, kiến trúc và loại gói chỉ giữ một bản phát hành hiện hành. Dự án này chỉ tạo `PDCQuiz-<MAJOR.MINOR.PATCH>-web.zip` và tệp SHA-256 tương ứng. Gói web gồm mã chạy trong trình duyệt, tài nguyên, thư viện đi kèm, `GUIDE.md` và `vendor/NOTICE.txt`.

Chỉ xét các tệp trực tiếp trong `releases/web/`. So sánh phiên bản bằng số, kiểm tra tên, dấu của công cụ đóng gói, nội dung manifest, CRC và checksum. Kiểm tra lại trước khi xóa. Gói không rõ nguồn, bị khóa, liên kết, gói nguồn và nền tảng khác đều phải được giữ. Nếu gặp bản hợp lệ mới hơn, quy trình dừng để tránh hạ cấp. Không tích lũy thư mục bản cũ.

- Nếu lỗi trước khi xác minh bản mới, bản cũ vẫn còn. Khi kiểm tra sau triển khai thất bại, công cụ chỉ thu hồi tệp vừa tạo và còn khớp nội dung.
- Nếu dọn bản cũ bị chặn, giữ bản mới đã xác minh, báo tệp còn lại và chạy lại cùng lệnh sau khi hết khóa. Không ép đóng ứng dụng.
- Khi gián đoạn bất thường, xác nhận không có tác vụ phát hành nào đang chạy trước khi xử lý `.artifacts/release.lock` hoặc thư mục tạm còn lại. Không xóa cả cây thư mục theo tên.
- `npm run clean` mặc định chỉ xem trước. `npm run clean -- --apply` dọn riêng `.artifacts/web` và biên nhận kiểm tra. Nếu có tệp lạ hoặc nội dung bị sửa, công cụ dừng để bảo vệ dữ liệu. Bản phát hành không thuộc phạm vi của lệnh này.

## Kiểm tra lại và triển khai web

Trong PowerShell, dùng hai lệnh dưới đây để so sánh mã của ZIP với dòng trong tệp SHA-256. Chọn đúng bộ tệp vừa tạo nếu có gói chưa xác định.

```powershell
Get-ChildItem .\releases\web -Filter 'PDCQuiz-*-web.zip' | Get-FileHash -Algorithm SHA256
Get-Content .\releases\web\PDCQuiz-*-web.zip.sha256
```

Để kiểm tra thủ công, giải nén vào một thư mục riêng, mở `index.html` hoặc phục vụ thư mục đó qua localhost. Không đưa thư mục dự án đầy đủ lên máy chủ tĩnh. Cấu hình `vercel.json` dùng `node tools/build.cjs` và thư mục đầu ra `.artifacts/web`. Việc phát hành trực tuyến cần được cho phép riêng.

Giữ nguyên giao thức, tên miền, cổng và đường dẫn vào PWA khi cập nhật. Các tài nguyên dùng URL tương đối. Service worker dùng mạng trước, chỉ lưu tài nguyên cục bộ của ứng dụng và đọc cache khi mất mạng. Khóa trình duyệt và dữ liệu người dùng không nằm trong thư mục build.
