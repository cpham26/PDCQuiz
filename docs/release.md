# Phát hành PDC Quiz trên máy

## Chuẩn bị

Tại thư mục có `package.json`, dùng Node.js 20 trở lên và npm. Cần Chrome hoặc Edge đã cài trên máy. Chạy `npm ci --ignore-scripts` để lấy đúng phiên bản `playwright-core` đã khóa. Không cần cài thêm trình duyệt bằng Playwright. Nếu dùng Edge trên PowerShell, đặt `$env:PDC_BROWSER = "msedge"` trong phiên hiện tại.

Phiên bản chính thức nằm trong `package.json` theo dạng MAJOR.MINOR.PATCH. Khi bắt đầu đợt mới, chọn đúng một mức tăng. Dùng `npm version patch --no-git-tag-version` cho sửa lỗi, thay `patch` bằng `minor` cho tính năng lớn hoặc `major` cho thay đổi không tương thích. Lệnh này cập nhật lock và gọi script đồng bộ. Nếu đã sửa phiên bản bằng tay, chạy `npm install --package-lock-only --ignore-scripts` rồi `npm run sync`. Ghi thay đổi trong CHANGELOG trước khi phát hành.

Nếu đổi logo, chỉnh `assets/branding/PDC Quiz.svg` và chạy `npm run icons` trước khi đồng bộ. Kiểm tra đường dẫn trong manifest, HTML và bộ nhớ đệm bằng `npm run sync`. Giữ dấu cách trong tên tệp và dùng `%20` khi viết URL. Từ thư mục cha có thể dùng `Set-Location -LiteralPath ".\PDC Quiz"` trong PowerShell.

## Đổi tên thư mục dự án đang mở

Nếu thư mục đã mang tên `PDC Quiz`, bỏ qua bước này. Khi thư mục còn tên cũ và bị khóa, lưu công việc rồi đóng các cửa sổ dự án và máy chủ cục bộ đang dùng thư mục đó. Mở PowerShell tại **thư mục cha PDCApp** và chạy lệnh sau.

```powershell
node ".\PDCQuiz\tools\rename-project.cjs"
```

Công cụ kiểm tra đường dẫn thật, tên gói, manifest và thư mục gốc Git. Nó dừng nếu đích đã tồn tại. Thao tác đổi tên tại chỗ giữ cả thay đổi chưa commit và đối chiếu trạng thái Git sau khi đổi. Nếu hệ điều hành vẫn báo khóa, giữ nguyên thư mục và thử lại sau khi đã đóng phiên làm việc. Mở lại `PDCApp\PDC Quiz` rồi chạy `node tools/site.cjs`.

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

Sau khi xác minh ZIP, chạy `node tests/web-stress.cjs` và `node tests/web-stress.cjs --glass` trong cùng điều kiện trước và sau khi thay đổi chuyển động. Ghi lại kích thước cửa sổ, số mẫu và các khoảng khung hình chậm.

## Chính sách chỉ giữ bản mới nhất

Mỗi ứng dụng, nền tảng, kiến trúc và loại gói chỉ giữ một bản phát hành hiện hành. Dự án này chỉ tạo `PDC Quiz <MAJOR.MINOR.PATCH> Web.zip` và tệp SHA-256 tương ứng. Gói web gồm mã chạy trong trình duyệt, tài nguyên, thư viện đi kèm, `GUIDE.md` và `vendor/NOTICE.txt`.

Chỉ xét các tệp trực tiếp trong `releases/web/`. So sánh phiên bản bằng số, kiểm tra tên, dấu của công cụ đóng gói, nội dung manifest, CRC và checksum. Đối với gói đời trước, cả tên cũ, dấu nhận diện và tên trong manifest phải cùng khớp định dạng cũ. Kiểm tra lại trước khi xóa. Gói không rõ nguồn, bị khóa, liên kết, gói nguồn và nền tảng khác đều phải được giữ. Nếu gặp bản hợp lệ mới hơn, quy trình dừng để tránh hạ cấp. Không tích lũy thư mục bản cũ.

- Nếu lỗi trước khi xác minh bản mới, bản cũ vẫn còn. Khi kiểm tra sau triển khai thất bại, công cụ chỉ thu hồi tệp vừa tạo và còn khớp nội dung.
- Nếu dọn bản cũ bị chặn, giữ bản mới đã xác minh, báo tệp còn lại và chạy lại cùng lệnh sau khi hết khóa. Không ép đóng ứng dụng.
- Khi gián đoạn bất thường, xác nhận không có tác vụ phát hành nào đang chạy trước khi xử lý `.artifacts/release.lock` hoặc thư mục tạm còn lại. Không xóa cả cây thư mục theo tên.
- `npm run clean` mặc định chỉ xem trước. `npm run clean -- --apply` dọn riêng `.artifacts/web` và biên nhận kiểm tra. Nếu có tệp lạ hoặc nội dung bị sửa, công cụ dừng để bảo vệ dữ liệu. Bản phát hành không thuộc phạm vi của lệnh này.

## Kiểm tra lại và triển khai web

Trước khi thay ZIP, có thể đo gói cũ đã xác minh bằng `node tests/web-stress.cjs --baseline=4.19.0` và `node tests/web-stress.cjs --glass --baseline=4.19.0`. Thay 4.19.0 bằng số phiên bản của gói cũ đang có trên máy. Sau khi phát hành cục bộ, chạy lại hai lệnh bỏ tham số `--baseline` để so với gói mới. Bài đo dùng hồ sơ tạm trên localhost.

Trong PowerShell, dùng hai lệnh dưới đây để so sánh mã của ZIP với dòng trong tệp SHA-256. Chọn đúng bộ tệp vừa tạo nếu có gói chưa xác định.

```powershell
$zip = 'releases\web\PDC Quiz ' + (Get-Content -LiteralPath 'package.json' -Raw | ConvertFrom-Json).version + ' Web.zip'
Get-FileHash -LiteralPath $zip -Algorithm SHA256
Get-Content -LiteralPath ($zip + '.sha256')
```

Để kiểm tra thủ công, giải nén vào một thư mục riêng, mở `index.html` hoặc phục vụ thư mục đó qua localhost. Không đưa thư mục dự án đầy đủ lên máy chủ tĩnh. Cấu hình `vercel.json` dùng `node tools/build.cjs` và thư mục đầu ra `.artifacts/web`. Việc phát hành trực tuyến cần được cho phép riêng.

Giữ nguyên giao thức, tên miền, cổng và đường dẫn vào PWA khi cập nhật. Các tài nguyên dùng URL tương đối. Service worker dùng mạng trước, chỉ lưu tài nguyên cục bộ của ứng dụng và đọc cache khi mất mạng. Khóa trình duyệt và dữ liệu người dùng không nằm trong thư mục build.

## Máy chủ đồng bộ

Cài cả phụ thuộc máy chủ bằng `npm ci --ignore-scripts`. ZIP chỉ chứa ứng dụng tĩnh. Triển khai từ mã nguồn theo [cấu hình đồng bộ](sync.md). Kiểm thử cục bộ dùng kho và đăng nhập mô phỏng. Trước khi mở công khai, kiểm tra phiên, ghi có điều kiện và tải hai chiều trên 4,5 MB trong môi trường được cấp phép.
