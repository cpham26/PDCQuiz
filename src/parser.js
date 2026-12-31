// =============================================================================
// 7. SMART TEXT QUESTION PARSER (CHUẨN PDC Quiz & WORD / PDF COPY)
// =============================================================================

/**
 * Tự động sửa lỗi dãn chữ tiếng Việt (lỗi phổ biến khi copy văn bản từ file PDF hoặc OCR scan):
 * Ghép các âm tiết bị tách rời như "Khái ni ệ m" -> "Khái niệm", "m ạ ng" -> "mạng", "l ầ n" -> "lần", "đư ợ c" -> "được"
 */
/**
 * Kiểm tra xem một dòng văn bản lựa chọn có bị ngắt dở dang không (chưa đóng ngoặc, chưa đóng nháy kép, kết thúc bằng dấu phẩy...)
 */
function isUnfinishedLine(str) {
  if (!str) return false;
  const trimmed = str.trim();
  if (/[,\:\(\[\{\-\+]$/.test(trimmed)) return true;
  const openParens = (trimmed.match(/\(/g) || []).length;
  const closeParens = (trimmed.match(/\)/g) || []).length;
  if (openParens > closeParens) return true;
  const quoteCount = (trimmed.match(/\"/g) || []).length;
  if (quoteCount % 2 !== 0) return true;
  return false;
}

/**
 * Xử lý lỗi trôi dòng khi copy từ văn bản PDF/Word chia 2 cột phương án (A - B trên cùng 1 hàng, C - D trên cùng 1 hàng):
 * Khi phương án A bị dài và rớt xuống dòng thứ 2, dòng rớt đó thường nằm sau phương án B (ví dụ: Dictionary nằm sau B. Long...).
 * Tương tự với C và D. Hàm này tự động ghép các dòng rớt về đúng phương án A và C ban đầu.
 */
function fixTwoColumnWrappingInBlocks(rawText) {
  if (!rawText) return rawText;

  // Tách văn bản thành từng khối câu hỏi dựa trên tiêu đề câu hỏi hoặc 2 dòng trống
  const lines = rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const questionStartRegex = /^(?:Câu|Bài|Question|Part)\s*\d+[.):/\s-]|^\d+[\.\:\/]\s*[A-Za-zÀ-ỹ]|^\d+\s+[A-Za-zÀ-ỹ]{2,}/i;
  const rawBlocks = [];
  let curBlockLines = [];

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const trimmed = l.trim();
    if (questionStartRegex.test(trimmed) && curBlockLines.length > 0) {
      rawBlocks.push(curBlockLines.join("\n"));
      curBlockLines = [];
    }
    curBlockLines.push(l);
  }
  if (curBlockLines.length > 0) {
    rawBlocks.push(curBlockLines.join("\n"));
  }

  const fixedBlocks = rawBlocks.map(block => {
    let bLines = block.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    const optRegex = /^(\*|\+)?\s*([A-Ha-h])[\.\)\:\/]\s*(.*)$/;

    // Hàm nhận diện các dòng đáp án, giải thích, hình ảnh để TUYỆT ĐỐI KHÔNG gộp vào phương án lựa chọn
    const isNotOrphanLine = (l) => {
      const t = l.trim();
      if (!t) return false;
      if (optRegex.test(t)) return true;
      if (questionStartRegex.test(t)) return true;
      if (/^(?:\[HINHANH:[^\]]+\]|__IMG_TOKEN_\d+__)/i.test(t)) return true;
      if (/^[\*\#\-\–\—\>\s💡✍️⚡]*(?:(?:Đáp\s*án|Dap\s*an)(?:\s*(?:đúng|dung))?(?:\s*là)?|Đ\/?A|D\/?A|Key|Ans(?:wer)?|Câu\s*đúng|Chọn|Phương\s*án|Giải\s*thích(?:\s*chi\s*tiết)?|Lời\s*giải(?:\s*chi\s*tiết)?|Hướng\s*dẫn(?:\s*giải)?|Explanation|HD|HDG)[\s\:\-\.\*]/i.test(t)) return true;
      if (/^[\*\#\-\–\—\>\s💡✍️⚡]*(?:Lời\s*giải|Giải\s*thích|Hướng\s*dẫn|Explanation)\b/i.test(t)) return true;
      return false;
    };

    let idxA = -1, idxB = -1, idxC = -1, idxD = -1;
    bLines.forEach((l, idx) => {
      const m = l.match(optRegex);
      if (m) {
        const letter = m[2].toUpperCase();
        if (letter === 'A' && idxA === -1) idxA = idx;
        else if (letter === 'B' && idxB === -1) idxB = idx;
        else if (letter === 'C' && idxC === -1) idxC = idx;
        else if (letter === 'D' && idxD === -1) idxD = idx;
      }
    });

    // Các dòng giữa A và B
    if (idxA !== -1 && idxB !== -1 && idxB > idxA + 1) {
      const orphanLines = bLines.slice(idxA + 1, idxB).filter(l => !isNotOrphanLine(l));
      if (orphanLines.length > 0) {
        bLines[idxA] += ' ' + orphanLines.join(' ');
        bLines.splice(idxA + 1, orphanLines.length);
        idxB -= orphanLines.length;
        if (idxC !== -1) idxC -= orphanLines.length;
        if (idxD !== -1) idxD -= orphanLines.length;
      }
    }

    // Các dòng giữa B và C
    if (idxB !== -1 && idxC !== -1 && idxC > idxB + 1) {
      const orphanLines = bLines.slice(idxB + 1, idxC).filter(l => !isNotOrphanLine(l));
      if (orphanLines.length > 0) {
        const textA = idxA !== -1 ? bLines[idxA].replace(optRegex, '$3').trim() : '';
        const textB = bLines[idxB].replace(optRegex, '$3').trim();
        if (idxA !== -1 && isUnfinishedLine(textA) && !isUnfinishedLine(textB)) {
          bLines[idxA] += ' ' + orphanLines.join(' ');
        } else {
          bLines[idxB] += ' ' + orphanLines.join(' ');
        }
        bLines.splice(idxB + 1, orphanLines.length);
        idxC -= orphanLines.length;
        if (idxD !== -1) idxD -= orphanLines.length;
      }
    }

    // Các dòng giữa C và D
    if (idxC !== -1 && idxD !== -1 && idxD > idxC + 1) {
      const orphanLines = bLines.slice(idxC + 1, idxD).filter(l => !isNotOrphanLine(l));
      if (orphanLines.length > 0) {
        bLines[idxC] += ' ' + orphanLines.join(' ');
        bLines.splice(idxC + 1, orphanLines.length);
        idxD -= orphanLines.length;
      }
    }

    // Các dòng sau D (nhưng trước khi gặp câu hỏi mới hoặc giải thích/đáp án)
    if (idxD !== -1 && bLines.length > idxD + 1) {
      const orphanLines = [];
      for (const line of bLines.slice(idxD + 1)) {
        if (isNotOrphanLine(line) || line.endsWith("?")) break;
        orphanLines.push(line);
      }
      if (orphanLines.length > 0) {
        const textC = idxC !== -1 ? bLines[idxC].replace(optRegex, '$3').trim() : '';
        const textD = bLines[idxD].replace(optRegex, '$3').trim();
        if (idxC !== -1 && isUnfinishedLine(textC) && !isUnfinishedLine(textD)) {
          bLines[idxC] += ' ' + orphanLines.join(' ');
        } else {
          bLines[idxD] += ' ' + orphanLines.join(' ');
        }
        bLines.splice(idxD + 1, orphanLines.length);
      }
    }

    return bLines.join('\n');
  });

  return fixedBlocks.join('\n\n');
}

/**
 * Tách và định dạng các dòng code bị dính liền nhau do lỗi copy-paste/quét PDF:
 * 1. Dính đáp án vào ký tự trước: '}B. ' -> '}\nB. '
 * 2. Colon trước câu lệnh: def square(x):return -> def square(x):\n    return
 * 3. Statement keyword dính sau biểu thức: return x**2print(...) -> return x**2\nprint(...)
 * 4. Method call sau đóng ngoặc/nháy: } L.add(...) -> }\nL.add(...)
 * 5. for/while/if sau đóng ngoặc: print(...) for i in range... -> print(...)\nfor i in range...
 * 6. for i in range(...) s += i mà thiếu dấu hai chấm -> for i in range(...):\n    s += i
 * 7. Nhiều dấu nhắc >>> trên cùng một dòng -> tách xuống dòng
 */
function formatSquishedCode(text) {
  if (!text) return text;
  let s = text;

  // 1. Tách đáp án dính vào ký tự code trước (ngoặc, nháy): '}B. ' -> '}\nB. ' hoặc '10* B. ' -> '10\n* B. '
  // (Tránh ngắt dòng trong các cụm từ kích thước/công nghệ như 2D, 3D, 4D, 5D)
  s = s.replace(/([\}\"\'\]])\s*((\*|\+)?\s*[A-Ha-h][\.\)\:\/]\s+)/g, '$1\n$2');
  s = s.replace(/([0-9])\s*((\*|\+)\s*[A-Ha-h][\.\)\:\/]\s+)/g, '$1\n$2');
  s = s.replace(/(?<!\b[2345])([0-9])([A-Ha-h]\.\s+)/g, '$1\n$2');

  // 2. Colon trước câu lệnh: def square(x):return -> def square(x):\n    return
  s = s.replace(/(\:\s*)(return\b|print\b|for\b|while\b|if\b)/g, ':\n    $2');

  // 3. Statement keyword dính sau biểu thức (tránh ngắt dòng nếu đứng trước là từ mô tả tiếng Việt: "Lệnh print", "Biểu thức print")
  s = s.replace(/([0-9_\)\"]|\'|\]|\})\s*(print\(|print\s*[\'\"\(]|return\b)/g, (match, p1, p2, offset, fullStr) => {
    const before = fullStr.substring(Math.max(0, offset - 15), offset + p1.length);
    if (/(?:lệnh|thức|hàm|cho|biểu thức|dòng)\s*$/i.test(before)) {
      return match;
    }
    return `${p1}\n${p2}`;
  });

  // Sau phép gán: s += i print(s) -> s += i\nprint(s)
  s = s.replace(/([a-zA-Z_]\w*\s*[\+\-\*/]?=\s*[^;\n\(\)\"\']+?)\s+(print\(|print\s*[\'\"\(]|return\b)/g, '$1\n$2');

  // 4. Method call sau đóng ngoặc/nháy: } L.add(...) -> }\nL.add(...)
  s = s.replace(/(\})\s*([A-Za-z_]\w*\.(?:add|append|remove|clear|get|pop|update)\b)/g, '$1\n$2');

  // 5. for/while/if sau đóng ngoặc: print(...) for i in range... -> print(...)\nfor i in range...
  s = s.replace(/([\)\"]|\'|\]|\})\s*(for\s+[a-zA-Z_]\w*\s+in\b|while\b)/g, '$1\n$2');

  // 6. for i in range(...) s += i mà bị dính liền:
  s = s.replace(/(for\s+[a-zA-Z_]\w*\s+in\s+range\([^\)]+\):?)\s*([a-zA-Z_]\w*\s*[\+\-\*/]?=)/g, '$1\n$2');

  // 7. Nhiều dấu nhắc >>> trên cùng một dòng:
  s = s.replace(/(>>>[^\n]+?)\s*(>>>)/g, '$1\n$2');

  return s;
}

/**
 * Tự động sửa lỗi dãn chữ tiếng Việt và lỗi định dạng font khi copy từ PDF hoặc OCR scan:
 * 1. Ghép các dòng trôi từ chia 2 cột (Dictionary -> A, vào: "" -> A).
 * 2. Gỡ dấu chìm lẫn trong từ.
 * 3. Khử lặp lại tiêu đề câu hỏi (Kiểu String là:Kiểu String là: -> Kiểu String là:).
 * 4. Ghép các âm tiết bị tách rời (đ ây -> đây, đơ n -> đơn, tươ ng -> tương, đ ápán -> đáp án, đ úng -> đúng).
 * 5. Tách và chuẩn hóa các câu lệnh code bị dính liền nhau.
 */
function fixSpacedVietnamese(text) {
  if (!text) return text;

  // 0. Tách và bảo vệ tuyệt đối tất cả các thẻ hình ảnh [HINHANH:...]
  // để các biểu thức chính quy xử lý văn bản không bao giờ quét qua dữ liệu ảnh nặng (chống 100% treo trình duyệt / ReDoS)
  const imageMarkers = [];
  let s = text.replace(/\[HINHANH:[^\]]+\]/gi, match => {
    const placeholder = `__IMG_TOKEN_${imageMarkers.length}__`;
    imageMarkers.push({ placeholder, match });
    return placeholder;
  });

  s = s.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  // 1. Gỡ lỗi gói 2 cột trong PDF
  s = fixTwoColumnWrappingInBlocks(s);

  // 2. Gỡ dấu chìm nhúng trong từ hoặc cuối dòng
  s = s.replace(/[ \t]*(?:EDUQUIZ(?:\s*UIZ)?|\bUIZ\b)[ \t]*/gi, '');

  // 3. Sửa lặp tiêu đề câu hỏi do lỗi OCR/PDF (giới hạn độ dài 4-80 ký tự để chống ReDoS)
  s = s.replace(/([^:\.\?\n]{4,80}[:\.\?])\s*\1/gi, '$1');

  // 4. Sửa dấu câu bị cách xa chữ: "đồ thị ?" -> "đồ thị?"
  s = s.replace(/([A-Za-zÀ-ỹ0-9])\s+([?!:;,])/g, '$1$2');

  // 5. Phụ âm đầu đơn lẻ bị cách rời (không dùng \b vì \b không khớp chữ đ/Đ tiếng Việt)
  s = s.replace(/(^|[\s\t\(\[\{\"\',;:])([đĐdDcCtTnNmMlLbBhHgGsSpPkKrRvVxX]|ch|th|kh|ph|tr|nh|ng|gi)[ \t]+([aàáảãạăằắẳẵặâầấẩẫậeèéẻẽẹêềếểễệiìíỉĩịoòóỏõọôồốổỗộơờớởỡợuùúủũụưừứửữựyỳýỷỹỵ][a-zA-ZÀ-ỹĐđ]{0,5})(?=[ \t\r\n.,!?:;)\/]|$)/gi, (match, prefix, cons, vowelPart) => {
    return prefix + cons + vowelPart;
  });

  // 6. Phụ âm cuối bị cách rời (coda): "đơ n" -> "đơn", "tươ ng" -> "tương", "lầ n" -> "lần", "mạ ng" -> "mạng", "họ c" -> "học", "mộ t" -> "một"
  s = s.replace(/([a-zA-ZÀ-ỹĐđ]*[aàáảãạăằắẳẵặâầấẩẫậeèéẻẽẹêềếểễệiìíỉĩịoòóỏõọôồốổỗộơờớởỡợuùúủũụưừứửữựyỳýỷỹỵ])[ \t]+(ng|nh|ch|[cmnpt])(?=[ \t\r\n.,!?:;)\/]|$)/gi, '$1$2');

  // 7. Bán nguyên âm đuôi bị cách rời: "củ a" -> "của", "tạ o" -> "tạo", "bở i" -> "bởi", "giớ i" -> "giới", "thiệ u" -> "thiệu"
  s = s.replace(/([a-zA-ZÀ-ỹĐđ]*[àáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộơờớởỡợùúủũụừứửữựỳýỷỹỵươ])[ \t]+([aouiyeê])(?=[ \t\r\n.,!?:;)\/]|$)/gi, '$1$2');

  // 8. Tách các cụm từ bị dính chùm
  s = s.replace(/(^|[\s\t\(\[\{\"\',;:])đápán(?=[ \t\r\n.,!?:;)\/]|$)/gi, '$1đáp án');
  s = s.replace(/(^|[\s\t\(\[\{\"\',;:])tựnhư(?=[ \t\r\n.,!?:;)\/]|$)/gi, '$1tự như');
  s = s.replace(/(^|[\s\t\(\[\{\"\',;:])thứtự(?=[ \t\r\n.,!?:;)\/]|$)/gi, '$1thứ tự');
  s = s.replace(/Tối[ \t]*ư[ \t]*u/g, 'Tối ưu');
  s = s.replace(/tối[ \t]*ư[ \t]*u/g, 'tối ưu');
  s = s.replace(/([a-zÀ-ỹ])(chủứng)/gi, '$1 chủ ứng');
  s = s.replace(/\bchủứng\b/gi, 'chủ ứng');

  // 9. Tách và chuẩn hóa các câu lệnh code bị dính liền nhau
  s = formatSquishedCode(s);

  // 10. Khôi phục lại toàn bộ thẻ hình ảnh nguyên vẹn
  imageMarkers.forEach(item => {
    s = s.replace(item.placeholder, item.match);
  });

  // 11. Lọc các dòng chỉ có khoảng trắng
  return s.split('\n').filter(l => l.trim().length > 0).join('\n');
}

function fixSpellingAndFormattingKeepAnswers(rawText) {
  if (!rawText || !rawText.trim()) return rawText;

  // 1. Tách và làm sạch tiêu đề mở đầu / watermark rác
  const headerInfo = extractAndCleanExamHeader(rawText);
  if (headerInfo.title) {
    maybeApplyExtractedQuizTitle(headerInfo.title);
  }

  // 2. Sửa toàn diện lỗi chính tả, dãn chữ, nối âm tiết, gỡ watermark, ghép 2 cột bị trôi dòng
  let fixedText = fixSpacedVietnamese(headerInfo.text);

  // 3. Chuẩn hóa format câu hỏi và đánh số thứ tự gọn gàng
  fixedText = smartPreprocessExamText(fixedText);

  return fixedText;
}

// Regex nhận diện dòng đáp án toàn diện (DA: C, ĐA: C, D/A: C, Key: C, Đáp án: C, Answer: C, Ans: C, Chọn: C, DA:3 a, DA:1)a...)
const ANSWER_LINE_REGEX = /^(?:[\(\[\{]\s*)?(?:(?:Đáp\s*án|Dap\s*an)(?:\s*(?:đúng|dung))?(?:\s*là)?|Đ\/?A|D\/?A|Key|Ans(?:wer)?|Câu\s*đúng|Chọn(?:\s*đáp\s*án)?|Phương\s*án(?:\s*đúng)?)\s*[:\-\.]*\s*(?:\d+[.):\s-]*)?([A-H])(?=$|[\s.,;:/&+)\]}-])/i;

// Regex kiểm tra xem dòng có phải là tiền tố đáp án hoặc giải thích hay không
const ANSWER_PREFIX_TEST_REGEX = /^(?:(?:Đáp\s*án|Dap\s*an)(?:\s*(?:đúng|dung))?(?:\s*là)?|Đ\/?A|D\/?A|Key|Ans(?:wer)?|Câu\s*đúng|Chọn|Phương\s*án|Giải\s*thích|Lời\s*giải|Hướng\s*dẫn)[\s\:\-\.]/i;

// Regex nhận diện đáp án được đóng ngoặc nhúng trong dòng câu hỏi: [DA: C], (ĐA: C), (Đáp án: C)...
const EMBEDDED_ANSWER_REGEX = /(?:\[|\()(?:\s*(?:(?:Đáp\s*án|Dap\s*an)(?:\s*(?:đúng|dung))?(?:\s*là)?|Đ\/?A|D\/?A|Key|Ans(?:wer)?)[\s\:\-\.]*([A-Ha-h]))(?:\s*\]|\))/i;

// Nhận diện dòng dấu chìm của tài liệu nhập.
const EXAM_NOISE_LINE_REGEX = /^(?:EDUQUIZ(?:\s+UIZ)?|QUIZLET|AZOTA|SUBALIVE|VIETJACK|LOIGIAIHAY|VNDOC|THUVIENHOCLIEU|HOC247|TUYENSINH247)\b/i;

// Các dòng thông số đề thi, trang, mã đề, thời gian, thông tin thí sinh
const EXAM_METADATA_LINE_REGEX = /^(?:Số\s+trang\s*[:\s]\s*\d+|Số\s+câu\s*hỏi\s*[:\s]\s*\d+|Mã\s+đề(?:\s+thi)?\s*[:\s]\s*\w+|Thời\s+gian(?:\s+làm\s+bài)?\s*[:\s]|Trang\s+\d+(?:\s*[\/\-]\s*\d+)?\b|Page\s+\d+(?:\s*(?:of|\/)\s*\d+)?\b|Họ\s+(?:và\s+)?tên\s*(?:thí\s+sinh)?\s*[:\s\.…_-]|Số\s+báo\s+danh\s*[:\s\.…_-]|Lớp\s*[:\s\.…_-]|MSSV\s*[:\s\.…_-]|Phòng\s+thi\s*[:\s\.…_-])/i;

// Các tiêu đề phân đoạn thi trắc nghiệm (Phần 1, Phần 2, Phần I, Chương 1...)
const EXAM_SECTION_LINE_REGEX = /^(?:PHẦN|CHƯƠNG|MỤC|PART|SECTION)\s+(?:\d+|[IVXLCDM]+|[A-Z])(?:\s*[:\.\-].*)?$/i;

// Các ghi chú chân trang đề thi
const EXAM_FOOTER_NOISE_REGEX = /^(?:---\s*(?:HẾT|HET)\s*---|Cán\s+bộ\s+coi\s+thi\s+không\s+giải\s+thích|Thí\s+sinh\s+không\s+được\s+sử\s+dụng\s+tài\s+liệu)/i;

/**
 * Loại bỏ các dòng watermark, thông số trang, mã đề, phân đoạn khỏi luồng câu hỏi
 */
function cleanExamNoiseLines(text) {
  if (!text) return text;
  return text.split("\n").filter(line => {
    const trimmed = line.trim();
    if (!trimmed) return true;
    if (EXAM_NOISE_LINE_REGEX.test(trimmed)) return false;
    if (EXAM_METADATA_LINE_REGEX.test(trimmed)) return false;
    if (EXAM_SECTION_LINE_REGEX.test(trimmed)) return false;
    if (EXAM_FOOTER_NOISE_REGEX.test(trimmed)) return false;
    return true;
  }).join("\n");
}

/**
 * Tách và làm sạch tiêu đề mở đầu đề thi (Document Header / Preamble)
 * Giúp tránh việc tiêu đề bài thi bị nhận diện nhầm thành câu hỏi đầu tiên.
 * Đồng thời tự động trích xuất tên đề thi (ví dụ: LẬP TRÌNH PYTHON HUBT (2TC) - 2026).
 */
function extractAndCleanExamHeader(rawText) {
  if (!rawText || !rawText.trim()) return { title: null, text: rawText };

  let normalizedRaw = rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  // Nếu câu hỏi đầu tiên bị dính tiền tố trò chuyện hoặc tiêu đề trên cùng 1 dòng (vd: "lỗi chữ bạn ơi Câu 1: ...")
  normalizedRaw = normalizedRaw.replace(/^([^\n]+?)[ \t]+((?:Câu|Bài|Question|Part)\s*1[\.\:\/\-][^\n]*)$/gim, (m, p1, p2) => p1 + '\n' + p2);

  const lines = normalizedRaw.split("\n");
  const questionStartRegex = /^(?:Câu|Bài|Question|Part)\s*\d+[.):/\s-]|^\d+[\.\:\/]\s*[A-Za-zÀ-ỹ]|^\d+\s+[A-Za-zÀ-ỹ]{2,}/i;

  let firstQIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (questionStartRegex.test(t)) {
      firstQIdx = i;
      break;
    }
  }

  // Nếu không có số thứ tự câu hỏi rõ ràng, tìm câu hỏi kết thúc bằng '?' có phương án A, B, C, D theo sau
  if (firstQIdx === -1) {
    for (let i = 0; i < lines.length; i++) {
      const t = lines[i].trim();
      if ((t.endsWith("?") || t.endsWith(":?")) && !t.startsWith("*") && !/^[A-Fa-f][\.\)\:\/]/.test(t)) {
        const nextLines = lines.slice(i + 1, i + 6);
        const hasOpts = nextLines.some(l => /^(\*|\+)?\s*[A-Fa-f][\.\)\:\/]/.test(l.trim()));
        if (hasOpts) {
          firstQIdx = i;
          break;
        }
      }
    }
  }

  if (firstQIdx <= 0) {
    return { title: null, text: cleanExamNoiseLines(rawText) };
  }

  // Ảnh ngay trước câu đầu tiên thuộc về câu hỏi, không phải tên đề.
  while (firstQIdx > 0 && (!lines[firstQIdx - 1].trim() || lines[firstQIdx - 1].trim().startsWith("[HINHANH:"))) {
    firstQIdx--;
  }
  const preambleLines = lines.slice(0, firstQIdx).map(l => l.trim()).filter(l => l.length > 0);
  const questionsPart = lines.slice(firstQIdx).join("\n");

  // Nếu trong phần trước câu hỏi có chứa phương án A, B, C, D thì không được xóa (vì có thể là câu hỏi trần đầu tiên)
  const hasOptionsInPreamble = preambleLines.some(l => /^(\*|\+)?\s*[A-Fa-f][\.\)\:\/]/.test(l));
  if (hasOptionsInPreamble) {
    return { title: null, text: cleanExamNoiseLines(rawText) };
  }

  let candidateTitle = null;
  for (const line of preambleLines) {
    if (EXAM_NOISE_LINE_REGEX.test(line)) continue;
    if (EXAM_METADATA_LINE_REGEX.test(line)) continue;
    if (EXAM_SECTION_LINE_REGEX.test(line)) continue;
    if (EXAM_FOOTER_NOISE_REGEX.test(line)) continue;
    if (/^(?:BỘ|SỞ|PHÒNG)\s+GD/i.test(line)) continue;
    if (/^TRƯỜNG\s+(?:ĐẠI\s+HỌC|CAO\s+ĐẲNG|THPT|THCS|TIỂU\s+HỌC)/i.test(line)) continue;
    if (/^(?:KHOA|BỘ\s+MÔN)\s+/i.test(line)) continue;
    if (/^--+/.test(line)) continue;
    // Bỏ qua các câu chào hỏi/trò chuyện hoặc thông báo lỗi
    if (/^(?:lỗi|bạn\s*ơi|ad\s*ơi|thầy\s*ơi|cô\s*ơi|giúp\s*(?:mình|em)|cho\s*(?:mình|em)\s*hỏi|chào|hello|hi\b)/i.test(line)) continue;

    if (line.length >= 4) {
      candidateTitle = line.replace(/^(?:Môn|Học\s+phần|Tên\s+học\s+phần|Đề\s+thi)\s*[:\-\.]\s*/i, "").trim();
      break;
    }
  }

  return {
    title: candidateTitle,
    text: cleanExamNoiseLines(questionsPart)
  };
}

/**
 * Gợi ý tự động điền tiêu đề đề thi vào ô input nếu ô input đang trống hoặc mặc định
 */
function maybeApplyExtractedQuizTitle(title) {
  if (!title) return;
  const titleInput = document.getElementById("input-quiz-title");
  if (titleInput && (!titleInput.value || titleInput.value.trim() === "" || titleInput.value.startsWith("Đề thi ") || titleInput.value === "Chưa đặt tên")) {
    titleInput.value = title;
  }
}

// Chỉ đọc các hàng đáp án ở cuối đề. Nội dung như "Câu 1: A bus ..." không phải bảng đáp án.
function splitAnswerKeySection(text) {
  const lines = text.trimEnd().split("\n");
  const header = /^(?:[-=*_]{3,}\s*)?(?:(?:BẢNG|PHIẾU|KEY)\s+ĐÁP\s+ÁN|ĐÁP\s+ÁN(?:\s+(?:THAM KHẢO|CHI TIẾT))?|HƯỚNG\s+DẪN\s+CHẤM|BẢNG\s+TRẢ\s+LỜI|ANSWER\s+KEY)\s*[:.\-]*\s*/i;
  const rows = [];
  let start = lines.length;
  let hasHeader = false;
  while (start > 0) {
    const line = lines[start - 1].trim().replace(/^\|\s*|\s*\|$|\.$/g, "");
    if (!rows.length && /^(?:[-–—\s]*HẾT[-–—\s]*|Trang\s+\d+(?:\s*\/\s*\d+)?)$/i.test(line)) {
      start--;
      continue;
    }
    const row = line.replace(header, "");
    const pairs = row.replace(/(?:^|[\s,;|])(?:(?:Câu|Q)\s*)?\d{1,4}[\s.:\-/)|]*[A-H](?=[\s,;|]|$)/gi, "");
    if (row && !/^[\s,;|]*$/.test(pairs) && !/^(?:\d{1,4}|[A-H])(?:[\s,;|]+(?:\d{1,4}|[A-H]))*$/i.test(row)) break;
    if (row) rows.unshift(row);
    start--;
    if (line !== row) {
      hasHeader = true;
      break;
    }
  }
  const answers = parseAnswerKeyText(rows.join("\n"));
  if (!answers.size || (!hasHeader && answers.size < 2)) return { text, answers: new Map() };
  return { text: lines.slice(0, start).join("\n").trimEnd(), answers };
}

function stripOptionBullet(text) {
  return text.replace(/^(?:[•●]\s*|[-o]\s+|\d+[.)]\s+)/, "").trim();
}

function hasValidQuizAnswer(q) {
  return q.hasValidAnswer !== false && !q.hasConflictingAnswers &&
    Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < q.options.length;
}

function validateQuizQuestions(questions) {
  if (!Array.isArray(questions) || !questions.length) return quizText("Đề phải có ít nhất một câu hỏi.");
  for (const [i, q] of questions.entries()) {
    const label = "Câu " + (i + 1);
    if (typeof q?.text !== "string" || !q.text.trim()) return label + quizText(" thiếu nội dung câu hỏi.");
    if (!Array.isArray(q.options) || q.options.length < 2 ||
        q.options.some(o => typeof o !== "string" || !o.trim())) {
      return label + quizText(" cần ít nhất hai phương án và không được để trống phương án.");
    }
    if (q.hasConflictingAnswers) return label + quizText(" có nhiều đáp án khác nhau. Hãy chọn lại một đáp án.");
    if (!hasValidQuizAnswer(q)) return label + quizText(" chưa có đáp án hợp lệ. Hãy chọn đáp án trước khi tiếp tục.");
    const imageError = quizImageError(q);
    if (imageError) return label + " " + imageError;
  }
  return "";
}

/**
 * Tiền xử lý thông minh để chuẩn hóa đề thi, khắc phục triệt để các lỗi nhận diện:
 * 1. Tách nhiều phương án trên cùng 1 dòng (A. ...  B. ...).
 * 2. Phát hiện câu hỏi bị gắn nhãn phương án (như "E. Cơ sở dữ liệu tập trung...?") và tách thành câu hỏi mới.
 * 3. Chuyển đổi các chữ cái bị nhảy (E, F, G, H...) về lại A, B, C, D tương ứng.
 * 4. Nhận diện các câu hỏi không có tiền tố "Câu X:" (câu hỏi trần kết thúc bằng dấu '?').
 * 5. Tự động đánh số liên tục Câu 1, Câu 2, Câu 3...
 */
function smartPreprocessExamText(rawText, applyTitle = true) {
  if (!rawText || !rawText.trim()) return "";

  // 1. Tách và làm sạch tiêu đề mở đầu / watermark đề thi
  const headerInfo = extractAndCleanExamHeader(rawText);
  if (applyTitle && headerInfo.title) {
    maybeApplyExtractedQuizTitle(headerInfo.title);
  }

  let normalized = fixSpacedVietnamese(headerInfo.text).replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  // 2. Tách nếu có nhiều đáp án trên 1 dòng: "A. xxx   B. yyy" hoặc "* A. xxx B. yyy"
  normalized = normalized.split("\n").map((line, index, lines) => {
    const matches = [...line.matchAll(/(?:^|[\s\t]+)(\*|\+)?\s*([A-Ha-h])[\.\)\:\/]\s*/g)];
    const firstOptionInQuestion = matches.length === 1 && matches[0].index > 0 &&
      matches[0][2].toUpperCase() === "A" && /^\s*[*+]?\s*B[.):/]/i.test(lines[index + 1] || "");
    const consecutiveOptions = matches.length > 1 &&
      matches[1][2].toUpperCase() === String.fromCharCode(matches[0][2].toUpperCase().charCodeAt(0) + 1);
    if (firstOptionInQuestion || consecutiveOptions) {
      const prefix = line.slice(0, matches[0].index).trim();
      const result = prefix ? [prefix] : [];
      for (let i = 0; i < matches.length; i++) {
        const start = matches[i].index;
        const end = (i + 1 < matches.length) ? matches[i + 1].index : line.length;
        result.push(line.slice(start, end).trim());
      }
      return result.join("\n");
    }
    return line;
  }).join("\n");

  const lines = normalized.split("\n").map(l => l.trim()).filter(l => l.length > 0);
  const processedLines = [];

  let currentOptionsCount = 0;
  const shiftedOptions = [];
  function normalizeShiftedOptions() {
    // Chỉ đổi nhóm E, F, G, H liền nhau. Tự sửa từng chữ sẽ che mất nhãn thiếu hoặc lặp.
    if (shiftedOptions.length >= 2) {
      shiftedOptions.forEach((index, i) => {
        processedLines[index] = processedLines[index].replace(/^(\*?)[E-H]\./, "$1" + String.fromCharCode(65 + i) + ".");
      });
    }
    shiftedOptions.length = 0;
  }

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];

    // Dòng thẻ ảnh
    if (line.startsWith("[HINHANH:")) {
      let isForNextQuestion = false;
      for (let k = i + 1; k < lines.length; k++) {
        const nextT = lines[k].trim();
        if (!nextT || nextT.startsWith("[HINHANH:")) continue;
        const isNextQ = /^(?:Câu|Bài|Question|Part)\s*\d+[.):/\s-]/i.test(nextT) ||
                        /^\d+[\.\:\/\)]\s*[A-Za-zÀ-ỹ]/i.test(nextT) ||
                        /^\d+\s+[A-Za-zÀ-ỹ]{2,}/i.test(nextT) ||
                        nextT.endsWith(":?") ||
                        ((nextT.endsWith("?") || nextT.endsWith(":?")) && currentOptionsCount >= 2);
        if (isNextQ || (currentOptionsCount >= 2 && !/^(\*|\+)?\s*[A-Fa-f][\.\)\:\/]/.test(nextT))) {
          isForNextQuestion = true;
        }
        break;
      }

      if (isForNextQuestion && currentOptionsCount >= 2) {
        currentOptionsCount = 0;
        processedLines.push(`\n${line}`);
      } else {
        processedLines.push(line);
      }
      continue;
    }

    // Nếu là câu hỏi trần đầu tiên không có tiền tố "Câu 1:" nhưng kết thúc bằng '?' hoặc có từ khóa câu hỏi và theo sau là các lựa chọn A, B, C, D
    const isExplicitQPrefix = /^(?:Câu|Bài|Question|Part)\s*\d+[.):/\s-]/i.test(line);
    if (i === 0 && !isExplicitQPrefix && !line.startsWith("Câu:") && (line.endsWith("?") || /^(?:Chọn|Hãy\s+chọn|Tìm|Cho|Biết|Xét|Đâu\s+là|Trong\s+các)\b/i.test(line))) {
      const nextFew = lines.slice(1, 6);
      if (nextFew.some(l => /^(\*|\+)?\s*[A-Fa-f][\.\)\:\/]/.test(l.trim()))) {
        processedLines.push(`Câu 1: ${line}`);
        continue;
      }
    }

    // Dòng bắt đầu câu hỏi rõ ràng:
    // Hỗ trợ "Câu 1:", "Bài 1.", "1. Nội dung", "76.Rút gọn" (không khoảng trắng), "83 Anh/chị" (thiếu dấu chấm)
    const methodCallRegex = /^[A-Za-z_]\w*\.[a-zA-Z_]\w*\s*\(/;
    const isNumberedCodeOrList = /^\d+[\.\:\/]\s*(?:[a-zA-Z_]\w*\s*[\=\+\-\*\/\%]|(?:def|class|import|from|for|while|if|return|print|console)\b|.*[\[\{\}\]\(\)\=\+\-\*\/;])/i;

    const isMethodCall = methodCallRegex.test(line);
    const isNumberedQuestion = !isMethodCall && !isNumberedCodeOrList.test(line) &&
      (currentOptionsCount >= 2 || processedLines.length === 0) &&
      (/^\d+[.:/)]\s*[A-Za-zÀ-ỹ]/i.test(line) || /^\d+\s+[A-Za-zÀ-ỹ]{2,}/i.test(line));
    if (isExplicitQPrefix || isNumberedQuestion) {
      currentOptionsCount = 0;
      line = line.replace(/^(?:Câu|Bài|Question|Part)?\s*(\d+)[.):/\s-]\s*/i, "Câu $1: ");
      const prevLine = processedLines.length > 0 ? processedLines[processedLines.length - 1].trim() : "";
      if (prevLine.startsWith("[HINHANH:")) {
        processedLines.push(line);
      } else {
        processedLines.push(`\n${line}`);
      }
      continue;
    }

    // Nhận diện câu hỏi không đánh số:
    // 1. Câu kết thúc bằng ":?" (như "Các phương pháp tối ưu cơ bản:?")
    // 2. Câu trần có đuôi '?' xuất hiện khi câu trước đã có >= 2 đáp án A, B, C, D
    const isUnnumberedQ = line.endsWith("?") && (line.endsWith(":?") || currentOptionsCount >= 2) &&
      !/^(?:Câu|Bài|Question|Part|\d+|(?:\*|\+)?\s*[A-H][.):/])/i.test(line) && !ANSWER_PREFIX_TEST_REGEX.test(line);

    if (isUnnumberedQ) {
      currentOptionsCount = 0;
      processedLines.push(`\nCâu: ${line}`);
      continue;
    }

    // Kiểm tra dòng đáp án A, B, C, D, E, F... (hỗ trợ a:2000, 50a:, b Công nghệ...)
    const optMatch = !isMethodCall ? line.match(/^(\*+|\+|\([xX]\)|\[[xX]\])?\s*(?:\d+[\.\/\-]?\s*)?([A-Ha-h])(?:[\.\)\:\/\-]|(?=\s+[A-ZÀ-Ỹa-zà-ỹ]))\s*(.*)$/) : null;
    if (optMatch) {
      const isStar = !!optMatch[1];
      const letter = optMatch[2].toUpperCase();
      const content = optMatch[3].trim();

      // Kiểm tra xem dòng này có thực sự là câu hỏi bị gán nhãn phương án không:
      const isActuallyQuestion = (content.endsWith("?") || content.endsWith(":?") || /\b(?:là gì|như thế nào|sự gì)\s*[\?\:]?$/i.test(content)) &&
                                 currentOptionsCount >= 4 && letter >= "E";

      if (isActuallyQuestion) {
        currentOptionsCount = 0;
        processedLines.push(`\nCâu: ${content}`);
        continue;
      }

      // Nếu gặp lại 'A.' khi đã có từ 2 đáp án trở lên -> Chắc chắn bắt đầu câu hỏi mới
      if (letter === 'A' && currentOptionsCount >= 2) {
        currentOptionsCount = 0;
        processedLines.push(`\nCâu:`);
      }

      if (currentOptionsCount === 0) normalizeShiftedOptions();
      if (shiftedOptions.length === currentOptionsCount && letter === "EFGH"[currentOptionsCount]) {
        shiftedOptions.push(processedLines.length);
      } else shiftedOptions.length = 0;

      currentOptionsCount++;
      processedLines.push(`${isStar ? '*' : ''}${letter}. ${content}`);
      continue;
    }

    processedLines.push(line);
  }

  normalizeShiftedOptions();
  // Giữ nguyên số thứ tự câu hỏi gốc nếu đã có, chỉ đánh số lại nếu thiếu số
  let result = processedLines.join("\n");
  let qNum = 1;
  result = result.replace(/^Câu(?:\s*(\d+))?\s*[:\.]/gim, (match, existingNum) => {
    if (existingNum) {
      qNum = parseInt(existingNum) + 1;
      return `Câu ${existingNum}:`;
    }
    return `Câu ${qNum++}:`;
  });

  return result.trim();
}

/**
 * Tách danh sách các dòng văn bản thành các khối câu hỏi độc lập,
 * xử lý chính xác vị trí của hình ảnh (hình ảnh nằm trước câu hỏi sẽ được gán cho câu hỏi đó)
 */
function splitIntoQuestionBlocks(lines) {
  const questionBlocks = [];
  let currentBlockLines = [];
  const isNumberedCodeOrList = /^\d+[\.\:\/]\s*(?:[a-zA-Z_]\w*\s*[\=\+\-\*\/\%]|(?:def|class|import|from|for|while|if|return|print|console)\b|.*[\[\{\}\]\(\)\=\+\-\*\/;])/i;
  const isMethodCall = /^[A-Za-z_]\w*\.[a-zA-Z_]\w*\s*\(/;

  function isLineQuestionStart(t) {
    if (!t) return false;
    if (isMethodCall.test(t)) return false;
    if (isNumberedCodeOrList.test(t)) return false;
    if (/^(?:Câu|Bài|Question|Part)\s*\d+[.):/\s-]/i.test(t)) return true;
    if (/^(?:Câu|Bài|Question)\s*[:\.]/i.test(t)) return true;
    if (t.endsWith(":?")) return true;
    const currentHasOptions = currentBlockLines.some(l => /^(\*|\+)?\s*[A-Fa-f][\.\)\:\/]\s*/.test(l.trim()));
    if (/^\d+[\.\:\/]\s*[A-Za-zÀ-ỹ]/i.test(t) || /^\d+\s+[A-Za-zÀ-ỹ]{2,}/i.test(t)) {
      return currentHasOptions || currentBlockLines.length === 0;
    }
    return false;
  }

  function hasSubsequentQuestionStart(startIndex) {
    for (let k = startIndex; k < lines.length; k++) {
      const t = lines[k].trim();
      if (!t || t.startsWith("[HINHANH:")) continue;
      if (isLineQuestionStart(t)) return true;
      return false;
    }
    return false;
  }

  function currentBlockHasOnlyImagesOrEmpty() {
    return currentBlockLines.every(l => {
      const t = l.trim();
      return !t || t.startsWith("[HINHANH:");
    });
  }

  function isValidQuestionCandidateBlock(blockLines) {
    if (!blockLines || blockLines.length === 0) return false;
    const hasOptions = blockLines.some(l => /^(\*|\+)?\s*[A-Fa-f][\.\)\:\/]\s*/.test(l.trim()));
    const firstLine = blockLines.find(l => l.trim().length > 0 && !l.startsWith("[HINHANH:")) || "";
    const trimmedFirst = firstLine.trim();
    return hasOptions || isLineQuestionStart(trimmedFirst);
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Dòng thẻ hình ảnh
    if (trimmed.startsWith("[HINHANH:")) {
      if (hasSubsequentQuestionStart(i + 1) && !currentBlockHasOnlyImagesOrEmpty() && currentBlockLines.length > 0) {
        if (isValidQuestionCandidateBlock(currentBlockLines)) {
          questionBlocks.push(currentBlockLines.join("\n"));
        }
        currentBlockLines = [];
      }
      currentBlockLines.push(line);
      continue;
    }

    if (isLineQuestionStart(trimmed)) {
      if (!currentBlockHasOnlyImagesOrEmpty() && currentBlockLines.length > 0) {
        if (isValidQuestionCandidateBlock(currentBlockLines)) {
          questionBlocks.push(currentBlockLines.join("\n"));
        }
        currentBlockLines = [];
      }
      currentBlockLines.push(line);
      continue;
    }

    currentBlockLines.push(line);
  }

  if (currentBlockLines.length > 0 && !currentBlockHasOnlyImagesOrEmpty()) {
    if (isValidQuestionCandidateBlock(currentBlockLines)) {
      questionBlocks.push(currentBlockLines.join("\n"));
    }
  }

  return questionBlocks;
}

/**
 * Phân tích văn bản trắc nghiệm thông minh:
 * Nhận diện dạng:
 * Câu 1: [Nội dung]
 * A. ...
 * *B. ... (Đáp án đúng)
 * C. ...
 * D. ...
 * Hoặc:
 * Đáp án: B / ĐA: B / Key: B
 * Giải thích: ...
 */
function parseRawQuestions(rawText, applyTitle = true) {
  const issues = [];
  const questionNumbers = [];
  if (!rawText || !rawText.trim()) {
    return { questions: [], questionNumbers, issues, totalCount: 0, validCount: 0, invalidCount: 0, skippedCount: 0 };
  }

  // 1. Tách và làm sạch tiêu đề mở đầu / watermark đề thi
  if (typeof wordParagraphDraft !== "undefined" && wordParagraphDraft && rawText === document.getElementById("smart-text-input")?.value) {
    return parseWordParagraphs(rawText);
  }

  const { text, answers } = splitAnswerKeySection(rawText);
  const headerInfo = extractAndCleanExamHeader(text);
  if (applyTitle && headerInfo.title) {
    maybeApplyExtractedQuizTitle(headerInfo.title);
  }

  // 2. Tiền xử lý thông minh để sửa lỗi nhận diện
  const preprocessed = smartPreprocessExamText(headerInfo.text, applyTitle);

  const normalized = preprocessed
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .trim();

  // Tách các câu hỏi bằng thuật toán thông minh, đảm bảo hình ảnh nằm đúng câu
  const lines = normalized.split("\n");
  let candidateBlocks = splitIntoQuestionBlocks(lines);

  // Nếu không nhận diện được tiền tố "Câu X:", thử chia theo 2 dòng trống liên tiếp
  if (candidateBlocks.length <= 1) {
    const doubleNewlineBlocks = normalized.split(/\n\s*\n+/);
    if (doubleNewlineBlocks.length > 1) {
      candidateBlocks = doubleNewlineBlocks;
    }
  }

  const parsedQuestions = [];
  let validCount = 0;
  let invalidCount = 0;
  let skippedCount = 0;

  candidateBlocks.forEach((block, bIdx) => {
    const bLines = block.split("\n").map(l => l.trim()).filter(l => l.length > 0);
    const numbered = block.match(/^(?:Câu|Bài|Question|Part)\s*(\d+)[.:/\s]/im);
    const number = numbered ? Number(numbered[1]) : bIdx + 1;
    const report = (reason, title) => {
      const excerpt = title || bLines.find(line => !line.startsWith("[HINHANH:")) || "";
      issues.push({ number, blockIndex: bIdx, excerpt: excerpt.slice(0, 160), reason });
    };

    // Trích xuất hình ảnh nếu có trong khối câu hỏi (hỗ trợ cả data:image/... và token pdf_img_...)
    let questionImage = null;
    let questionImages = [];
    const imgMatches = [...block.matchAll(/\[HINHANH:([^\]]+)\]/gi)];
    if (imgMatches.length > 0) {
      questionImages = imgMatches.map(m => {
        const rawKey = m[1].trim();
        return pdfImageRegistry.get(rawKey) || rawKey;
      });
      questionImage = questionImages[0];
    }

    let questionText = "";
    const options = [];
    let invalidOptionOrder = false;
    const marked = new Set();
    const answerTexts = [];
    let explanation = "";

    // Regex nhận diện các lựa chọn: A. / A) / A: / [A] / *A. / **A. / +A. / 50a: / a:2000 / b Công nghệ (cho phép \s*)
    const optionRegex = /^(\*+|\[x\]|\(x\)|\+)?\s*(?:\d+[\.\/\-]?\s*)?([A-Ha-h])(?:[\.\)\:\/\-]|(?=\s+[A-ZÀ-Ỹa-zà-ỹ]))\s*(.*)$/;
    // Regex nhận diện giải thích (hỗ trợ cả markdown **Lời giải:**, Lời giải chi tiết:, Hướng dẫn giải:...)
    const explanationRegex = /^[\*\#\-\–\—\>\s💡✍️⚡]*(?:Giải\s*thích(?:\s*chi\s*tiết)?|Lời\s*giải(?:\s*chi\s*tiết)?|Hướng\s*dẫn(?:\s*giải)?|Explanation)[\s\:\-\.\*]+(.*)$/i;

    let readingQuestion = true;
    let readingExplanation = false;
    let questionTitleFound = false;
    const multiLineQuestionExtra = [];
    const plainCandidateOptionLines = [];

    for (let i = 0; i < bLines.length; i++) {
      let line = bLines[i];

      // Bỏ qua dòng thẻ ảnh khi đọc văn bản câu hỏi
      if (line.startsWith("[HINHANH:")) {
        continue;
      }

      // Kiểm tra dòng giải thích
      const explMatch = line.match(explanationRegex);
      if (explMatch) {
        readingExplanation = true;
        readingQuestion = false;
        explanation = explMatch[1] || "";
        continue;
      }
      // Kiểm tra dòng đáp án (hỗ trợ DA: C, ĐA: C, Key: C, Đáp án: C, Ans: C, Chọn: C...)
      const answerText = line.match(/^(?:Đáp\s*án|Dap\s*an|Đ\/?A|D\/?A|Key|Ans(?:wer)?)\s*:\s*(.+)$/i);
      const answerValue = answerText?.[1].trim().toLowerCase();
      const ansMatch = line.match(ANSWER_LINE_REGEX);
      if (answerValue && !/^[a-h]$/.test(answerValue) && options.some(o => o.toLowerCase() === answerValue)) {
        answerTexts.push(answerValue);
        continue;
      }
      if (ansMatch) {
        readingQuestion = false;
        marked.add(ansMatch[1].toUpperCase().charCodeAt(0) - 65);
        if (/^\s*[,;/&+]\s*[A-H]\b/i.test(line.slice(ansMatch[0].length))) marked.add(-1);
        continue;
      }
      if (readingExplanation) {
        explanation += " " + line;
        continue;
      }
      if (answerValue) {
        answerTexts.push(answerValue);
        continue;
      }

      // Kiểm tra dòng lựa chọn A, B, C, D
      const optMatch = line.match(optionRegex);
      if (optMatch) {
        readingQuestion = false;
        const isStar = !!optMatch[1];
        let text = optMatch[3].trim();
        const optionIdx = options.length;
        // Đáp án theo chữ cái chỉ khớp vị trí khi nhãn liên tục, không bị lặp.
        if (optMatch[2].toUpperCase() !== String.fromCharCode(65 + optionIdx)) invalidOptionOrder = true;

        // Tách Lời giải / Giải thích nếu nó bị dính cùng dòng với phương án lựa chọn
        const inlineExplMatch = text.match(/(?:[\.\;\-\–\—\s]+|\s*[\(\[\{]\s*)(?:Lời\s*giải|Giải\s*thích|Hướng\s*dẫn|Explanation)[\s\:\-\.]+([^\)\]\}]+)[\)\]\}]?$/i);
        if (inlineExplMatch) {
          if (!explanation) {
            explanation = inlineExplMatch[1].trim();
          }
          text = text.slice(0, inlineExplMatch.index).trim();
        }

        // Làm sạch đuôi (đúng) hoặc * nếu có trong nội dung
        if (isStar || /(?:\((?:đúng|dung)\)|\*)$/i.test(text)) marked.add(optionIdx);
        const cleanedText = text.replace(/\s*\((?:đúng|dung)\)$/i, "").replace(/\*$/, "").trim();
        options.push(cleanedText);
        continue;
      }

      // Nếu đang ở phần câu hỏi
      if (readingQuestion) {
        if (!questionTitleFound) {
          const stripped = line.replace(/^(?:Câu|Bài|Question)?\s*\d+[\.\:\/]\s*/i, "");
          questionText = stripped;
          questionTitleFound = true;
        } else {
          multiLineQuestionExtra.push(line);
          plainCandidateOptionLines.push(line);
        }
      }
    }

    // Nếu đã có các phương án lựa chọn chính thức (A, B, C, D), thì các dòng văn bản phụ trước đó chính là phần mô tả của câu hỏi (giữ nguyên ngắt dòng để hiển thị khối code đẹp mắt)!
    if (options.length >= 2 && multiLineQuestionExtra.length > 0) {
      questionText += "\n" + multiLineQuestionExtra.join("\n");
    }

    // TỰ ĐỘNG THÊM A, B, C, D NẾU CÂU HỎI CHƯA CÓ TIỀN TỐ LỰA CHỌN
    const isExplicitQuestionStart = questionTitleFound && (
      /^(?:Câu|Bài|Question|Part)\s*\d+/i.test(bLines[0]) ||
      /^\d+[\.\:\)]/.test(bLines[0]) ||
      bLines[0].trim().endsWith("?") ||
      bLines[0].trim().endsWith(":?")
    );

    if (isExplicitQuestionStart && options.length === 0 && plainCandidateOptionLines.length >= 2) {
      plainCandidateOptionLines.forEach((pLine, pIdx) => {
        let cleanOpt = pLine;
        const isStar = cleanOpt.startsWith("*") || cleanOpt.startsWith("+") || cleanOpt.includes("(đúng)");
        cleanOpt = cleanOpt.replace(/^[\*\+]\s*/, "");
        cleanOpt = stripOptionBullet(cleanOpt);
        cleanOpt = cleanOpt.replace(/\s*\((?:đúng|dung)\)$/i, "").trim();

        if (isStar) {
          marked.add(pIdx);
        }
        options.push(cleanOpt);
      });
    }

    // Làm sạch thẻ hình ảnh còn sót lại trong questionText
    questionText = questionText.replace(/\[HINHANH:[^\]]+\]/gi, "").trim();

    // Các nguồn có thể lặp cùng một đáp án, nhưng không được ghi đè đáp án khác.
    questionText = questionText.replace(new RegExp(EMBEDDED_ANSWER_REGEX.source, "gi"), (_, letter) => {
      marked.add(letter.toUpperCase().charCodeAt(0) - 65);
      return "";
    }).trim();
    for (const answer of answerTexts) {
      const matches = options.map((o, i) => o.toLowerCase() === answer ? i : -1).filter(i => i >= 0);
      if (!matches.length) marked.add(-1);
      matches.forEach(i => marked.add(i));
    }
    for (const letter of answers.get(number) || []) marked.add(letter.charCodeAt(0) - 65);

    if (questionText && options.length >= 2) {
      const correctIndex = marked.size === 1 ? [...marked][0] : -1;
      const isValid = !invalidOptionOrder && correctIndex >= 0 && correctIndex < options.length;
      const empty = options.findIndex(option => !option.trim());
      if (isValid && empty === -1) {
        validCount++;
      } else {
        invalidCount++;
        if (empty !== -1) {
          report(quizText("Phương án ") + String.fromCharCode(65 + empty) + quizText(" đang để trống."), questionText);
        } else if (invalidOptionOrder) {
          report(quizText("Kiểm tra thứ tự các phương án A, B, C…"), questionText);
        } else if (marked.size > 1) {
          report(quizText("Đáp án mâu thuẫn. Chỉ giữ một đáp án đúng."), questionText);
        } else if (marked.size) {
          report(quizText("Đáp án không khớp với các phương án của câu này."), questionText);
        } else {
          report(quizText("Chưa có đáp án. Thêm dấu * trước phương án đúng."), questionText);
        }
      }

      questionNumbers.push(number);
      parsedQuestions.push({
        id: `q-${Date.now()}-${bIdx}`,
        text: questionText.trim(),
        image: questionImage,
        images: questionImages,
        options: options,
        correctIndex: isValid ? correctIndex : -1,
        hasConflictingAnswers: marked.size > 1,
        hasValidAnswer: isValid,
        explanation: explanation.trim()
      });
    } else {
      skippedCount++;
      report(!questionText ? quizText("Thiếu nội dung câu hỏi.")
        : options.length === 1 ? quizText("Chỉ đọc được một phương án. Cần ít nhất hai.")
        : quizText("Chưa đọc được phương án. Kiểm tra các dòng A., B., …"), questionText);
    }
  });

  if (!candidateBlocks.length) {
    skippedCount++;
    issues.push({ number: null, excerpt: rawText.trim().replace(/\[HINHANH:[^\]]+\]/gi, "").slice(0, 160),
      reason: quizText("Chưa tách được câu hỏi. Bắt đầu mỗi câu bằng “Câu 1:”, “Câu 2:”, …") });
  }
  if (issues.length) locateParseIssues(text, candidateBlocks, issues);
  return {
    questions: parsedQuestions,
    questionNumbers,
    issues,
    totalCount: parsedQuestions.length,
    validCount: validCount,
    invalidCount: invalidCount,
    skippedCount
  };
}

// Match the headings in the original textarea, before whitespace, images and inline options
// were normalized. Walk in source order so repeated numbers still point to different lines.
function locateParseIssues(text, blocks, issues) {
  const prefix = /^(?:(?:Câu|Bài|Question|Part)\s*)?(\d+)[.):/\s-]\s*/i;
  const key = line => line.replace(/^(?:Câu|Bài|Question)\s*[:.]\s*/i, "").replace(/\s+/g, "").toLowerCase().slice(0, 40);
  const lines = [];
  let lineNumber = 0;
  for (const match of text.matchAll(/([^\r\n]*)(?:\r\n?|\n|$)/g)) {
    lineNumber++;
    const line = match[1].trim();
    if (!line || line.startsWith("[HINHANH:")) continue;
    const start = match.index + match[1].indexOf(line);
    const marker = line.match(prefix);
    lines.push({ start, end: start + line.length, lineNumber, number: marker ? Number(marker[1]) : null,
      key: key(line.slice(marker?.[0].length || 0)) });
  }
  const byBlock = new Map(issues.map(issue => [issue.blockIndex, issue]));
  let cursor = 0;
  for (const [index, block] of blocks.entries()) {
    const content = block.split("\n").map(line => line.trim()).filter(line => line && !line.startsWith("[HINHANH:"));
    const first = content[0] || "";
    const marker = first.match(prefix);
    const title = key(first.slice(marker?.[0].length || 0));
    const number = marker ? Number(marker[1]) : null;
    // A repeated A. can start a question with no heading. Its number was synthesized.
    const firstOption = !title && content[1] ? key(content[1]) : "";
    for (let i = cursor; i < lines.length; i++) {
      const source = lines[i];
      const sameNumber = number !== null && source.number === number;
      const sameTitle = title && source.key.startsWith(title) && (source.number === null || number === null);
      const missingHeading = firstOption && source.key === firstOption;
      if (!sameNumber && !sameTitle && !missingHeading) continue;
      cursor = i + 1;
      const issue = byBlock.get(index);
      if (issue) {
        issue.start = source.start;
        issue.end = source.end;
        issue.lineNumber = source.lineNumber;
      }
      break;
    }
  }
  if (!blocks.length && lines.length) {
    const { start, end, lineNumber } = lines[0];
    Object.assign(issues[0], { start, end, lineNumber });
  }
}

// Debounce helper for fast typing without lag
function debounce(func, wait) {
  let timeout;
  return function(...args) {
    clearTimeout(timeout);
    timeout = setTimeout(() => func.apply(this, args), wait);
  };
}

// Measure wrapped lines with the same font and width, without rewriting the draft or its undo history.
function jumpToParseIssue(textarea, issue) {
  const mirror = textarea.cloneNode(false);
  mirror.removeAttribute("id");
  mirror.setAttribute("aria-hidden", "true");
  mirror.tabIndex = -1;
  mirror.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;height:0;min-height:0;overflow:hidden;";
  const style = getComputedStyle(textarea);
  mirror.style.font = style.font;
  mirror.style.lineHeight = style.lineHeight;
  mirror.style.padding = style.padding;
  mirror.style.border = "none";
  mirror.style.width = textarea.clientWidth + "px";
  mirror.value = textarea.value.slice(0, issue.start) + " ";
  textarea.after(mirror);
  const offset = mirror.scrollHeight - parseFloat(style.lineHeight);
  mirror.remove();
  textarea.focus({ preventScroll: true });
  textarea.setSelectionRange(issue.start, issue.end);
  textarea.scrollTop = Math.max(0, offset - textarea.clientHeight * .25);
  textarea.scrollIntoView({ block: "center" });
}

function renderParseIssues(textarea, issues) {
  const panel = document.getElementById(textarea.id === "edit-quiz-raw-text" ? "edit-parse-issues" : "parse-issues");
  if (!panel) return;
  panel.hidden = !issues.length;
  panel.onclick = null;
  if (!issues.length) {
    panel.innerHTML = "";
    return;
  }
  const snapshot = textarea.value;
  const rows = issues.map((issue, index) => {
    const label = issue.number === null ? quizText("Văn bản") : quizText("Câu ") + issue.number;
    const canJump = Number.isInteger(issue.start);
    const line = canJump ? `<small>${quizText("Dòng ")}${issue.lineNumber}</small>` : "";
    const title = issue.excerpt ? `<strong>${escapeHtml(issue.excerpt)}</strong>` : "";
    const detail = `<span class="issue-index">${label}${line}</span>
      <span class="issue-detail">${title}<span>${escapeHtml(issue.reason)}</span></span>`;
    return canJump
      ? `<li><button type="button" class="parse-issue" data-issue="${index}">${detail}
          <span class="issue-jump">${glyph("edit")} ${quizText("Sửa")}</span></button></li>`
      : `<li><div class="parse-issue">${detail}</div></li>`;
  });
  panel.innerHTML = `<h3>${quizText("Cần kiểm tra (")}${issues.length})</h3><ul>${rows.join("")}</ul>`;
  panel.onclick = event => {
    const row = event.target.closest("button[data-issue]");
    if (!row) return;
    if (snapshot !== textarea.value) {
      renderParseIssues(textarea, parseRawQuestions(textarea.value, false).issues);
      return;
    }
    jumpToParseIssue(textarea, issues[Number(row.dataset.issue)]);
  };
}

function showParseIssues(panelId) {
  const panel = document.getElementById(panelId);
  if (!panel || panel.hidden) return;
  const first = panel.querySelector?.("button[data-issue]");
  if (first) first.closest("ul").scrollTop = 0;
  first?.focus({ preventScroll: true });
  panel.scrollIntoView?.({ block: "nearest" });
}

// Live preview & status bar update for Smart Paste
function refreshSmartParsePreview(result) {
  const textarea = document.getElementById("smart-text-input");
  if (!textarea) return;
  result = result || parseRawQuestions(textarea.value);

  const totalEl = document.getElementById("parse-stat-total");
  const validEl = document.getElementById("parse-stat-valid");
  const invalidEl = document.getElementById("parse-stat-invalid");
  const invalidContainer = document.getElementById("parse-stat-invalid-container");

  if (totalEl) totalEl.textContent = result.totalCount + result.skippedCount;
  if (validEl) validEl.textContent = result.validCount;
  if (invalidEl) invalidEl.textContent = result.issues.length;

  if (invalidContainer) {
    invalidContainer.style.display = result.issues.length ? "flex" : "none";
  }
  renderParseIssues(textarea, result.issues);

  // Render preview questions
  const previewContainer = document.getElementById("parsed-preview-container");
  if (previewContainer && previewContainer.style.display !== "none") {
    renderParsedQuestionsList(result);
  }
}
const updateSmartParsePreview = debounce(() => refreshSmartParsePreview(), 250);

function renderParsedQuestionsList({ questions, questionNumbers }) {
  const container = document.getElementById("parsed-preview-container");
  if (!container) return;

  if (questions.length === 0) {
    container.innerHTML = `<p style="color: var(--text-muted); font-size: 0.875rem;">${quizText("Chưa nhận diện được câu hỏi nào.")}</p>`;
    return;
  }

  container.innerHTML = questions.map((q, idx) => {
    return `
      <div class="preview-question-card">
        <div class="preview-question-header">
          <strong>${quizText("Câu ")}${questionNumbers[idx]}: ${escapeHtml(q.text)}</strong>
          ${q.hasValidAnswer
            ? `<span class="badge badge-success">${quizText("Đã có đáp án")}</span>`
            : `<span class="badge badge-danger">${q.hasConflictingAnswers ? quizText("Đáp án mâu thuẫn") : quizText("Chưa có đáp án")}</span>`}
        </div>
        ${renderPreviewImages(q, questionNumbers[idx])}
        <div class="preview-options-list">
          ${q.options.map((opt, optIdx) => {
            const isCorrect = optIdx === q.correctIndex;
            const letter = String.fromCharCode(65 + optIdx);
            return `
              <div class="preview-option-item ${isCorrect ? 'correct' : ''}">
                <strong>${letter}.</strong>
                <span>${escapeHtml(opt)}</span>
                ${isCorrect ? `<span style="margin-left: auto;">${quizText("✔ Đáp án đúng")}</span>` : ''}
              </div>
            `;
          }).join("")}
        </div>
        ${q.explanation ? `<div style="margin-top: 0.5rem; font-size: 0.8rem; color: var(--text-muted);"><em>${quizText("Giải thích:")} ${escapeHtml(q.explanation)}</em></div>` : ''}
      </div>
    `;
  }).join("");
}

function renderPreviewImages(question, number) {
  const warning = quizImageError(question);
  const images = getQuestionImages(question).map((src, i) =>
    `<div style="margin: 0.5rem 0;"><img src="${escapeHtml(src)}" alt="${quizFormat("Ảnh {0} của câu {1}",i+1,number)}" loading="lazy" style="max-height: 140px; max-width: 100%; border-radius: var(--radius-sm); border: 1px solid var(--border-subtle); display: block;"></div>`
  ).join("");
  return warning ? images + `<p>${quizText("Câu ")}${number} ${warning}</p>` : images;
}
