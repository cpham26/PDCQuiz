// Approved help articles are shared by the offline guide and the server.
// The chat uses these articles as the source of product instructions.
const PdcGuide = (() => {
  const topics = [
    ["upload","Tải đề lên","tải đề|nhập đề|đưa đề|upload|tải file|đọc file|tạo từ file|docx|pdf|file word|định dạng|tệp đề",
      "Vào Thư viện → Tải đề lên rồi chọn tệp Word (.docx), PDF có lớp chữ, TXT, CSV hoặc JSON. Với tệp Word hoặc PDF, hãy kiểm tra số câu và các dòng báo lỗi trước khi lưu. Nếu PDF chỉ có ảnh, bạn có thể dùng tính năng đọc ảnh trong phần tạo đề."],
    ["answers","Sửa đáp án","đáp án|thiếu câu|mất câu|sai câu|thiếu dấu|dấu sao|nhiều đáp án|không lưu được|câu lỗi|báo lỗi khi lưu",
      "Trong phần nhập văn bản, đặt dấu * trước đúng một phương án, chẳng hạn *B. Hà Nội. Mỗi phương án nên nằm trên một dòng. Nếu đề có nhiều phương án đúng, hãy sửa câu hỏi hoặc gộp các ý đúng thành một lựa chọn. Xem lại các câu được báo lỗi rồi lưu."],
    ["share","Đăng đề công khai","công khai|chia sẻ|đăng đề|gửi đề|gửi link|lấy link|đường dẫn|liên kết|bạn bè",
      "Đăng nhập Google. Với đề trên máy, mở dấu … trên thẻ đề → Chia sẻ liên kết → Đăng lên thư viện công khai. Kiểm tra đúng đề rồi gửi và xác nhận. Với đề trong tài khoản, mở … → Quyền riêng tư và liên kết → Công khai. Ai có quyền truy cập đề công khai cũng xem được câu hỏi, ảnh và đáp án."],
    ["private","Thu hồi liên kết","riêng tư|thu hồi|gỡ link|ẩn đề|hủy chia sẻ|gỡ đề|huỷ chia sẻ|xóa liên kết",
      "Mở thư viện tài khoản bằng Đồng bộ. Trên thẻ đề của bạn, chọn … → Quyền riêng tư và liên kết → Riêng tư rồi xác nhận. Liên kết công khai cũ sẽ hết hiệu lực. Những bản người khác đã sao chép vẫn có thể tồn tại."],
    ["sync","Đồng bộ giữa các máy","đồng bộ|đổi máy|hai máy|thiết bị|điện thoại|mất đề|chuyển đề|máy tính|khác máy",
      "Trên máy có đề, bấm biểu tượng tài khoản → Chọn đề trên máy để gửi. Đánh dấu đề cần chuyển, chọn quyền rồi gửi. Trên thiết bị còn lại, đăng nhập cùng tài khoản Google và chọn Đồng bộ. Đăng nhập riêng lẻ chưa chuyển các đề trên máy lên tài khoản."],
    ["login","Đăng nhập Google","đăng nhập|đăng xuất|thoát tài khoản|google|tài khoản|avatar|ảnh đại diện",
      "Bấm biểu tượng tài khoản trên thanh trên cùng và chọn đăng nhập Google. Sau khi đăng nhập, bấm vào ảnh đại diện để đồng bộ hoặc đăng xuất. Trên máy dùng chung, hãy đăng xuất trước khi rời đi."],
    ["backup","Sao lưu và khôi phục","sao lưu|khôi phục|json|backup|xuất đề|xuất file|tải về",
      "Trong Thư viện, bấm … cạnh ô tìm kiếm → Sao lưu thư viện để tải tệp JSON. Muốn nhập lại, chọn Khôi phục từ JSON. Muốn lưu riêng một đề, mở … trên thẻ đề và chọn Sao lưu đề."],
    ["word","In hoặc xuất Word","in đề|in bài|xuất word|xuất pdf|lưu pdf|trộn mã|in file|in ra",
      "Mở … trên thẻ đề trong Thư viện. Chọn Xuất Word để tải tệp Word hoặc In hoặc lưu PDF để mở hộp thoại in. Muốn tạo nhiều mã đề, chọn Trộn mã đề."],
    ["create","Tạo đề bằng AI","tạo bằng ai|tạo đề bằng ai|sinh đề|tạo đề tự động|nhờ ai|tạo đề ai|tạo câu hỏi bằng ai|soạn đề bằng ai",
      "Đăng nhập rồi chọn Tạo bằng AI trong Thư viện. Nhập chủ đề, chọn số câu và độ khó. Bấm Tạo đề. Đọc lại câu hỏi, đáp án và lời giải trước khi lưu."],
    ["ai","Cấu hình AI và hạn mức","api|ai chung|mô hình|model|hạn mức|nhà cung cấp|khóa ai|key|lượt ai|trợ lý|chatbot",
      "Đăng nhập để dùng AI khi quản trị viên đã bật dịch vụ. Các tính năng AI dùng chung hạn mức, tính lại lúc 7 giờ sáng giờ Việt Nam. Chỉ quản trị viên có thể cấu hình AI trong trang Quản trị. Đừng gửi khóa vào khung chat."],
    ["controls","Điều khiển PDC Quiz","điều khiển|thao tác|lệnh|trợ lý thao tác|điều khiển trang",
      "Đăng nhập rồi chọn Trợ lý AI, bật Thao tác và bấm Xem lệnh. Thử nhập “Thi thử đề Toán 45 phút” hoặc “Đổi giao diện sang màu xanh”. Lệnh bắt đầu bằng dấu / chỉ xử lý trên máy. Lệnh khác có thể dùng một lượt AI để gợi ý. Kiểm tra đề, dữ liệu gửi đi và các bước xác nhận trước khi đồng ý."],
    ["chats","Trò chuyện và lịch sử","lịch sử chat|trò chuyện mới|xóa trò chuyện|chat tạm|hỏi ai|lịch sử trò chuyện",
      "Đăng nhập và mở Trợ lý AI trên thanh trên cùng. Chọn Lịch sử để mở lại hoặc xóa một cuộc trò chuyện. Chọn Trò chuyện mới để bắt đầu riêng. Bật Chat tạm trước khi gửi để không lưu cuộc trò chuyện đó vào tài khoản."],
    ["attach","Gửi tệp cho trợ lý","đính kèm|gửi tệp|gửi file|gửi ảnh|gửi tài liệu",
      "Khi AI đã bật, mở Trợ lý AI và bấm dấu cộng. Mặc định Quiz lấy toàn bộ chữ. Với tệp dài, bạn có thể chọn từng phần để tiết kiệm lượt. Bấm tên tệp để xem trước. Chỉ khi bạn bấm Gửi, Quiz mới chuyển nội dung đã chọn đến nhà cung cấp. Gỡ tệp bằng dấu × hoặc bắt đầu trò chuyện mới để xóa cả ngữ cảnh."],
    ["practice","Ôn tập và thi thử","ôn tập|thi thử|làm bài|bắt đầu thi|đảo câu|đảo đáp án|trộn câu|thời gian|đếm giờ|xáo trộn",
      "Trên thẻ đề, chọn Ôn tập để xem phản hồi sau từng câu hoặc Thi thử để làm bài có giới hạn thời gian. Trước khi bắt đầu, bạn có thể chọn số câu và bật đảo thứ tự câu hỏi hoặc phương án."],
    ["review","Ôn lại câu sai","câu sai|làm sai|thống kê|kết quả|điểm số|lịch sử|xem lại",
      "Chọn Câu sai trên thanh điều hướng để ôn lại các câu đã làm sai. Mở Thống kê để xem kết quả học tập. Lịch sử khi học trong thư viện tài khoản chỉ được giữ trong phiên đang mở."],
    ["manual","Tự soạn và sửa đề","tạo đề|soạn đề|thêm câu|thủ công|sửa đề|chỉnh sửa|đổi tên",
      "Chọn Tạo đề ở thanh trên cùng. Bạn có thể nhập câu hỏi thủ công hoặc dán văn bản có các phương án A, B, C, D. Để sửa đề của mình, mở biểu tượng bút trên thẻ đề rồi lưu thay đổi."],
    ["storage","Xử lý lỗi dung lượng","dung lượng|quá lớn|tệp lớn|file nặng|lưu bị lỗi|đề nặng|bộ nhớ|hết chỗ",
      "Hãy sao lưu bản hiện có trước khi sửa. Thử giảm kích thước ảnh hoặc chia đề thành nhiều phần. Thư viện tài khoản có giới hạn tổng 24 MB sau nén và 80 MB trước nén. Giữ bản trên máy nếu đồng bộ chưa thành công."],
    ["tools","Thẻ ghi nhớ và Sinh tồn","thẻ ghi nhớ|flashcard|sinh tồn|thẻ nhớ",
      "Trên thẻ đề, chọn biểu tượng Flashcard để ôn từng thẻ hoặc biểu tượng tia chớp để chơi Sinh tồn. Hãy kiểm tra đáp án của đề trước khi bắt đầu."]
  ].map(([id,title,keys,answer])=>({id,title,keys,answer}));
  const normalize = value => value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"")
    .replace(/đ/g,"d").replace(/[^a-z0-9]+/g," ").trim();
  function matches(text) {
    const query = " " + normalize(text) + " ";
    return topics.map(row=>{
      const score = row.keys.split("|").map(normalize).reduce((s,k)=>Math.max(s,query.includes(" "+k+" ")?k.length:0),0);
      return {id:row.id,score};
    }).filter(r=>r.score>0).sort((a,b)=>b.score-a.score).map(r=>r.id);
  }
  const sensitive = text => /(?:\b(?:sk-|AIza|Bearer\s|eyJ)[A-Za-z\d._-]{4,}|@|(?:mật khẩu|api key|otp)\s*[:=]|https?:\/\/)/i.test(text);
  const secret = text => /(?:\b(?:sk-|AIza|Bearer\s|eyJ)[A-Za-z\d._-]{5,}|(?:mật khẩu|password|api[ _-]?key|otp|access[ _-]?token)["']?\s*[:=]\s*["']?[^\s"']{3,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/i.test(text);
  return { topics, matches, sensitive, secret, get:id=>topics.find(t=>t.id===id) };
})();
if (typeof module !== "undefined" && module.exports) module.exports = PdcGuide;
