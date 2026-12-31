// =============================================================================
// WORD (.DOCX) PARSER WITH IMAGES & COLORED QUESTION RECOGNITION
// =============================================================================

function readWordText(xml) {
  const parts = xml.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:(?:tab|br)\b[^>]*\/>/g);
  return Array.from(parts, part => part[1] ?? (part[0].startsWith("<w:br") ? "\n" : " ")).join("")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}

// Bảng ba cột trong đề Word xuất từ PDC Quiz có cả lời giải, không phải câu hỏi mới.
function extractWordAnswerTable(xml) {
  const entries = new Map();
  const body = xml.replace(/<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/g, table => {
    const rows = Array.from(table.matchAll(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g), row =>
      Array.from(row[0].matchAll(/<w:tc\b[^>]*>[\s\S]*?<\/w:tc>/g), cell => readWordText(cell[0]).trim()));
    const [header, ...data] = rows;
    if (!data.length || !/^Câu(?: hỏi)?$/i.test(header[0]) || !/^Đáp án$/i.test(header[1]) ||
        !data.every(([n, letter]) => /^\d+$/.test(n) && /^[A-H]$/i.test(letter))) return table;
    for (const [n, letter, explanation] of data) {
      const number = Number(n);
      if (!entries.has(number)) entries.set(number, []);
      entries.get(number).push("Đáp án: " + letter.toUpperCase());
      if (explanation && explanation !== "Đáp án chuẩn xác") entries.get(number).push("Giải thích: " + explanation);
    }
    return "";
  });
  return { body, entries };
}

// Templates with explicit paragraph roles already specify all question boundaries.
// Keep continuation lines indented so even "B." inside a command stays literal.
let wordParagraphDraft = false;

function extractStyledWord(paragraphs, mediaMap, entries) {
  // Đề do PDC Quiz xuất có mỗi phương án trong một đoạn và bảng đáp án riêng.
  // Giữ nguyên cả những nội dung như “Mẫu B. ví dụ” hoặc “SELECT *”.
  const exported = entries.size && paragraphs.length >= 6 &&
    /^Chủ đề: .+•\s+Thời gian: .+•\s+Số lượng: \d+ câu$/.test(readWordText(paragraphs[1])) &&
    readWordText(paragraphs.at(-1)) === "BẢNG ĐÁP ÁN & HƯỚNG DẪN GIẢI CHI TIẾT";
  if (entries.size && !exported) return null;
  if (exported) paragraphs = paragraphs.slice(2, -1);
  const styleOf = p => (p.match(/<w:pStyle\b[^>]*\bw:val=["']([^"']+)["']/i)?.[1] || "")
    .normalize("NFD").replace(/[\u0300-\u036f\s_-]/g,"").toLowerCase().replace(/đ/g,"d");
  const styles = paragraphs.map(styleOf);
  if (!exported && (!styles.includes("cauhoi") || !styles.some(s => s === "phuongan" || s === "dapandung"))) return null;

  const blocks = [], images = new Map();
  const indent = value => value.replace(/\r?\n/g,"\n  ");
  let lines, section = "", title = "", hasOptions = false, hasMarkedOption = false;
  for (const [index,p] of paragraphs.entries()) {
    const style = styles[index];
    const text = readWordText(p).trim();
    if (/^(?:heading\d*|title|tieude)$/.test(style)) {
      if (style.startsWith("heading")) section = text;
      else if (!blocks.length) title = text;
      lines = null;
      continue;
    }
    if (style === "cauhoi" || /^Câu\s*\d+\s*[.:)]/i.test(text) && !["chuthich", "phuongan", "dapandung"].includes(style)) {
      const heading = text.match(/^Câu\s*(\d+)\s*[.:)]\s*([\s\S]*)$/i);
      if (!heading) return null;
      lines = ["Câu " + heading[1] + ": " + indent(heading[2])];
      if (section) lines.push("Mục: " + section.replace(/\s*\n\s*/g," "));
      hasOptions = false;
      blocks.push(lines);
    } else if (lines && text) {
      if (style === "chuthich") lines.push((hasOptions ? "Giải thích: " : "  ") + indent(text));
      else if (style === "phuongan" || style === "dapandung" || /^(?:[*+]|X\s+)?\s*[A-H][.):]/i.test(text)) {
        const label = text.replace(/^X\s+(?=[A-H][.):])/i, "*");
        if (!/^[*+]?\s*[A-H][.):]/i.test(label)) return null;
        if (/^[*+]/.test(label)) hasMarkedOption = true;
        hasOptions = true;
        lines.push(indent(label));
      } else {
        lines.push("  " + indent(text));
      }
    }
    if (!lines) continue;
    for (const [,id] of p.matchAll(/(?:r:embed|r:id)="([^"]+)"/gi)) {
      if (!mediaMap.has(id)) continue;
      const key = "word_img_" + images.size;
      images.set(key,mediaMap.get(id));
      lines.push("[HINHANH:" + key + "]");
    }
  }
  if (exported) {
    if (blocks.length !== entries.size) return null;
    for (const [index, block] of blocks.entries()) {
      const answer = entries.get(index + 1);
      if (!block[0].startsWith("Câu " + (index + 1) + ":") || !answer || answer.length > 2 ||
          answer[1]?.startsWith("Đáp án:")) return null;
      const key = answer[0].slice(-1) + ". ";
      const position = block.findIndex(line => line.startsWith(key));
      if (position < 0) return null;
      block[position] = "*" + block[position];
      if (answer[1]) block.push(indent(answer[1]));
    }
    hasMarkedOption = true;
  }
  // A paragraph style alone is not an answer key. Keep the existing run-based
  // recognition for templates that rely on color, bold or underline.
  return hasMarkedOption ? {title,text:blocks.map(lines=>lines.join("\n")).join("\n\n"),images} : null;
}

function parseWordParagraphs(text) {
  const blocks = text.trim().split(/\n(?=Câu\s*\d+\s*[.:)])/i);
  const questions = [], questionNumbers = [], issues = [];
  let validCount = 0;
  for (const [blockIndex,block] of blocks.entries()) {
    const [first,...lines] = block.split("\n");
    const heading = first.match(/^Câu\s*(\d+)\s*[.:)]\s*(.*)$/i);
    const number = heading ? Number(heading[1]) : blockIndex+1;
    const stem = [heading?.[2] || ""], notes = [], images = [], options = [], marked = [];
    let current = stem, section = "", reason = "";
    for (const line of lines) {
      if (line.startsWith("  ")) { current.push(line.slice(2)); continue; }
      if (!line.trim()) continue;
      const image = line.match(/^\[HINHANH:([^\]]+)\]$/i);
      const option = line.match(/^([*+]?)\s*([A-H])[.):]\s*(.*)$/i);
      const note = line.match(/^Giải thích:\s*(.*)$/i);
      if (line.startsWith("Mục: ")) section = line.slice(5);
      else if (image) images.push(pdfImageRegistry.get(image[1]) || image[1]);
      else if (note) { current = notes; notes.push(note[1]); }
      else if (option) {
        if (option[2].toUpperCase() !== String.fromCharCode(65+options.length)) reason = quizText("Kiểm tra thứ tự các phương án A, B, C…");
        if (option[1]) marked.push(options.length);
        current = [option[3]];
        options.push(current);
      } else reason = quizText("Kiểm tra dòng chưa có nhãn phương án.");
    }
    const values = options.map(parts=>parts.join("\n").trim());
    const title = stem.join("\n").trim();
    if (!title) reason = quizText("Thiếu nội dung câu hỏi.");
    else if (values.length < 2 || values.includes("")) reason = quizText("Cần ít nhất hai phương án và không được để trống.");
    else if (marked.length > 1) reason = quizText("Đáp án mâu thuẫn. Chỉ giữ một đáp án đúng.");
    else if (!marked.length) reason ||= quizText("Chưa có đáp án. Thêm dấu * trước phương án đúng.");
    if (reason) issues.push({number,blockIndex,excerpt:title.slice(0,160),reason});
    else validCount++;
    questionNumbers.push(number);
    questions.push({id:"q-"+Date.now()+"-"+blockIndex,text:title,section,image:images[0] || null,images,
      options:values,correctIndex:reason ? -1 : marked[0],hasConflictingAnswers:marked.length>1,
      hasValidAnswer:!reason,explanation:notes.join("\n").trim()});
  }
  if (issues.length) locateParseIssues(text,blocks,issues);
  return {questions,questionNumbers,issues,totalCount:questions.length,validCount,invalidCount:issues.length,skippedCount:0};
}

// Đổi thẻ trước khi ghi để phần soạn thủ công không ghi đè tệp vừa đọc.
function replaceImportedDraft(text, images, structured) {
  const textarea = document.getElementById("smart-text-input");
  if (!textarea) return false;
  document.querySelector('[data-tab="tab-smart-paste"]')?.click();
  wordParagraphDraft = !!structured;
  manualTextSnapshot = null;
  pdfImageRegistry.clear();
  if (images) for (const [key, image] of images) pdfImageRegistry.set(key, image);
  textarea.value = text;
  if (typeof QuizRecovery !== "undefined") QuizRecovery.editorChanged();
  return true;
}

async function parseDocxFile(fileOrBuffer, fileName = "de_thi.docx") {
  if (typeof JSZip === "undefined") {
    showToast(quizText("Chưa thể đọc tệp Word. Hãy tải lại trang."), "danger");
    return;
  }

  const task = beginDraftTask();
  showToast(quizFormat("Đang đọc nội dung, ảnh và định dạng trong “{0}”…",fileName), "info");

  try {
    let zip;
    if (fileOrBuffer instanceof Blob || fileOrBuffer instanceof File) {
      const arrayBuffer = await fileOrBuffer.arrayBuffer();
      if (!task.current()) return;
      zip = await JSZip.loadAsync(arrayBuffer);
    } else {
      zip = await JSZip.loadAsync(fileOrBuffer);
    }

    if (!task.current()) return;
    const docXmlFile = zip.file("word/document.xml");
    if (!docXmlFile) {
      showToast(quizText("Tệp Word thiếu nội dung chính. Thử lưu lại dưới dạng DOCX."), "danger");
      return;
    }

    // 1. Trích xuất bản đồ hình ảnh đính kèm từ word/_rels/document.xml.rels
    const mediaMap = new Map(), unavailable = new Set();
    const mimeTypes = new Map([
      ["png", "png"], ["jpg", "jpeg"], ["jpeg", "jpeg"], ["gif", "gif"],
      ["webp", "webp"], ["bmp", "bmp"], ["avif", "avif"]
    ]);
    const relsFile = zip.file("word/_rels/document.xml.rels");
    if (relsFile) {
      const relsXml = await relsFile.async("text");
      if (!task.current()) return;
      for (const [tag] of relsXml.matchAll(/<Relationship\b[^>]*>/gi)) {
        const id = tag.match(/\bId="([^"]+)"/i)?.[1];
        const path = tag.match(/\bTarget="([^"]+)"/i)?.[1];
        if (!id || !path) continue;
        const target = path.replace(/^\/?(?:word\/|\.\.\/)?/, "word/");
        const ext = target.split(".").pop().toLowerCase();
        const mime = mimeTypes.get(ext);
        if (!mime && !/^(svg|tiff?|emf|wmf)$/.test(ext) && !/\bType="[^"]*\/image"/i.test(tag)) continue;
        const mediaFile = zip.file(target);
        if (!mime || !mediaFile || /\bTargetMode="External"/i.test(tag)) {
          unavailable.add(id);
          continue;
        }
        const b64 = await mediaFile.async("base64");
        if (!task.current()) return;
        if (b64) mediaMap.set(id, `data:image/${mime};base64,${b64}`);
        else unavailable.add(id);
      }
    }

    const { body: xmlText, entries } = extractWordAnswerTable(await docXmlFile.async("text"));
    if (!task.current()) return;
    if (unavailable.size) {
      // Word thường kèm SVG bên trong cùng một hình đã có PNG dự phòng.
      const unchecked = xmlText.replace(/<a:blip\b[^>]*?(?:\/>|>[\s\S]*?<\/a:blip>)/gi, block =>
        mediaMap.has(block.match(/^<a:blip\b[^>]*\br:embed="([^"]+)"/i)?.[1]) ? "" : block);
      const missing = Array.from(unchecked.matchAll(/(?:r:embed|r:id|r:link)="([^"]+)"/gi))
        .filter(([,id]) => unavailable.has(id)).length;
      if (missing && !confirm(quizFormat("Không đọc được {0} ảnh trong tệp Word. Để giữ đủ ảnh, hãy hủy và chuyển ảnh sang PNG hoặc JPEG trong Word. Tiếp tục nhập đề thiếu ảnh?",missing))) return;
      if (!task.current()) return;
    }

    // Lấy tùy chọn nhận diện định dạng từ giao diện
    const useColor = document.getElementById("docx-opt-color") ? document.getElementById("docx-opt-color").checked : true;
    const useUnderline = document.getElementById("docx-opt-underline") ? document.getElementById("docx-opt-underline").checked : true;
    const useBold = document.getElementById("docx-opt-bold") ? document.getElementById("docx-opt-bold").checked : true;

    // Phân tích các khối đoạn văn <w:p>
    const pRegex = /<w:p\b(?:[\s>][\s\S]*?<\/w:p>|\/>)/g;
    const rRegex = /<w:r\b(?:[\s>][\s\S]*?<\/w:r>|\/>)/g;
    const colorRegex = /<w:color\s+[^>]*w:val="([^"]+)"/i;
    const highlightRegex = /<w:highlight\s+[^>]*w:val="([^"]+)"/i;
    const uRegex = /<w:u\s+[^>]*w:val="([^"]+)"/i;
    const boldRegex = /<w:b\b(?![^>]*w:val="(?:false|0|off)")[^>]*>/i;

    const paragraphs = xmlText.match(pRegex) || [];
    const styled = extractStyledWord(paragraphs,mediaMap,entries);
    const lines = [];
    // Keep embedded data out of the editable text and the matching passes.
    const images = styled?.images || new Map();
    let heading = "";
    const pendingImages = [];
    let detectedImagesCount = images.size;
    let insideQuestion = false;
    let optionStyles = [];
    // Khi mọi nhãn đều đậm hoặc có màu, đó là định dạng chung của đề.
    function finishOptionGroup() {
      const uniform = optionStyles.length > 1 && optionStyles.every(option => option.marked);
      for (const { index, marked } of optionStyles) {
        if (!uniform && marked && !/^[*+]/.test(lines[index])) {
          lines[index] = "*" + lines[index];
        }
      }
      optionStyles = [];
    }

    for (const p of styled ? [] : paragraphs) {
      // Kiểm tra xem đoạn văn này có chứa hình ảnh hay không
      const blipMatches = [...p.matchAll(/(?:r:embed|r:id)="([^"]+)"/gi)];
      for (const bm of blipMatches) {
        if (mediaMap.has(bm[1])) {
          const key = "word_img_" + images.size;
          images.set(key, mediaMap.get(bm[1]));
          const tag = "[HINHANH:" + key + "]";
          if (heading) pendingImages.push(tag);
          else lines.push(tag);
          detectedImagesCount++;
        }
      }

      const runs = p.match(rRegex) || [];
      let pRuns = [];

      for (const r of runs) {
        let isColored = false;
        if (useColor) {
          const colorMatch = r.match(colorRegex);
          if (colorMatch) {
            const c = colorMatch[1].toUpperCase();
            if (!['AUTO', '000000', '00000000', 'WINDOWTEXT', 'INHERIT'].includes(c)) {
              isColored = true;
            }
          }

          const hMatch = r.match(highlightRegex);
          if (hMatch && hMatch[1].toLowerCase() !== 'none') {
            isColored = true;
          }
        }

        let isUnderlined = false;
        if (useUnderline) {
          const uMatch = r.match(uRegex);
          if (uMatch && uMatch[1].toLowerCase() !== 'none') {
            isUnderlined = true;
          }
        }

        let isBold = false;
        if (useBold && boldRegex.test(r)) {
          isBold = true;
        }

        const text = readWordText(r);

        if (text) {
          pRuns.push({
            text,
            isSpecial: isColored || isUnderlined || isBold
          });
        }
      }

      if (pRuns.length === 0) continue;

      let fullText = '';
      const charMeta = [];

      for (const run of pRuns) {
        for (let i = 0; i < run.text.length; i++) {
          charMeta.push(run.isSpecial);
        }
        fullText += run.text;
      }

      // Some Word templates put the number, stem and drawing in separate paragraphs.
      const number = fullText.trim().match(/^Câu\s*(\d+)\s*(?:\(\s*\d+(?:[.,]\d+)?\s*đ\s*\))?\s*[.:)]?$/i);
      if (number) {
        finishOptionGroup();
        if (heading) lines.push(heading, ...pendingImages.splice(0));
        heading = "Câu " + number[1] + ":";
        insideQuestion = true;
        continue;
      }
      if (heading) {
        if (!fullText.trim()) continue;
        lines.push(heading + " " + fullText.trim(), ...pendingImages.splice(0));
        heading = "";
        continue;
      }
      // A standalone X before a label marks that option. Keep run offsets intact.
      fullText = fullText.replace(/^(\s*)X(?=\s+[A-H][.):])/u, "$1*");

      // Nhận diện xem trong dòng này có các lựa chọn A., B., C., D. hay không (hỗ trợ [A], (A), a., b..., 50a:, b Công nghệ)
      const optRegex = /(?:^|[\s\t]+)(?:\*|\+|\([xX]\)|\[[xX]\])?\s*(?:\d+[\.\/\-]?\s*)?(?:[\(\[]?([A-Ha-h])(?:[\.\)\:\/\]]|(?=\s+[A-ZÀ-Ỹa-zà-ỹ])))\s*/g;
      const optMatches = [...fullText.matchAll(optRegex)].filter(m =>
        m.index === 0 || /[.):/\]]\s*$/.test(m[0]));
      if (/^(?:Câu|Bài|Question|Part)\s*\d+[.):/\s-]/i.test(fullText.trim()) || ANSWER_PREFIX_TEST_REGEX.test(fullText.trim())) {
        finishOptionGroup();
      }
      if (entries.size && /^BẢNG ĐÁP ÁN(?:\s|$)/i.test(fullText.trim())) continue;

      // Word có thể đặt mỗi phương án trong một đoạn văn hoặc ô bảng riêng.
      const isValidOptionSequence = optMatches.length >= 2 ||
        (optMatches.length === 1 && !fullText.slice(0, optMatches[0].index).trim());

      if (optMatches.length > 0 && isValidOptionSequence) {
        const extractedOpts = [];
        for (let i = 0; i < optMatches.length; i++) {
          const curMatch = optMatches[i];
          const endIdx = (i + 1 < optMatches.length) ? optMatches[i + 1].index : fullText.length;
          const optChunk = fullText.slice(curMatch.index, endIdx).trim();

          let hasSpecialChar = false;
          for (let c = curMatch.index; c < endIdx; c++) {
            if (charMeta[c]) {
              hasSpecialChar = true;
              break;
            }
          }

          extractedOpts.push({
            optChunk,
            hasSpecialChar,
            letter: curMatch[1].toUpperCase()
          });
        }

        for (let i = 0; i < extractedOpts.length; i++) {
          const opt = extractedOpts[i];
          const curMatch = optMatches[i];
          if (opt.letter === "A") finishOptionGroup();
          if (i === 0 && curMatch.index > 0) {
            const preText = fullText.slice(0, curMatch.index).trim();
            if (preText) lines.push(preText);
          }
          optionStyles.push({ index: lines.length, marked: opt.hasSpecialChar });
          lines.push(opt.optChunk);
        }
      } else {
        // Dòng không có A., B., C., D. (có thể là câu hỏi hoặc phương án gạch đầu dòng)
        const trimmed = fullText.trim();
        const isQuestionLine = /^(?:Câu|Bài|Question|Part)\s*\d+[.):/\s-]/i.test(trimmed) ||
                               /^\d+[\.\:\)]\s*[A-Za-zÀ-ỹ]/.test(trimmed) ||
                               trimmed.endsWith("?") ||
                               trimmed.endsWith(":?");
        const isMetadata = ANSWER_PREFIX_TEST_REGEX.test(trimmed) || ANSWER_LINE_REGEX.test(trimmed);
        if (isQuestionLine) insideQuestion = true;
        if (isMetadata) insideQuestion = false;
        const hasSpecialChar = charMeta.some(Boolean);

        // Phương án tô nền trong đề không có nhãn.
        let prefix = '';
        if (hasSpecialChar && !isQuestionLine && insideQuestion && trimmed && !trimmed.startsWith("*")) {
          prefix = '*';
        }
        lines.push(`${prefix}${trimmed}`);
      }
    }

    finishOptionGroup();
    if (heading) lines.push(heading, ...pendingImages);
    let extractedText = styled ? styled.text : lines.join("\n");
    if (!extractedText.replace(/\[HINHANH:word_img_\d+\]/g, "").trim()) {
      showToast(quizText("Không tìm thấy văn bản trong tệp Word. Hãy chọn tệp khác."), "warning");
      return;
    }
    if (!styled && entries.size) {
      const blocks = splitIntoQuestionBlocks(smartPreprocessExamText(extractedText).split("\n"));
      if (blocks.length) {
        extractedText = blocks.map((block, i) => {
          const n = Number(block.match(/^Câu\s*(\d+)/im)?.[1] || i + 1);
          return [block.trimEnd(), ...(entries.get(n) || [])].join("\n");
        }).join("\n\n");
      }
    }

    // 1. Tự động kiểm tra xem có bảng đáp án riêng ở cuối file không
    const sepResult = styled ? {appliedCount:0} : autoDetectAndApplySeparateAnswers(extractedText);
    let sepApplied = false;
    if (sepResult.appliedCount > 0) {
      extractedText = sepResult.text;
      sepApplied = true;
    }

    // Tự động chạy bộ lọc AI làm sạch rác và gắn nhãn A, B, C, D cho các phương án chưa có nhãn
    if (!styled) extractedText = aiFilterAndCleanExam(extractedText);

    // Đưa kết quả vào smart-text-input
    if (replaceImportedDraft(extractedText, images, styled)) {
      // Gợi ý tên đề thi từ tên tệp (bỏ đuôi .docx)
      const titleInput = document.getElementById("input-quiz-title");
      if (titleInput && (!titleInput.value || titleInput.value.trim() === "")) {
        const cleanName = fileName.replace(/\.docx?$/i, '').replace(/[-_]/g, ' ');
        titleInput.value = styled?.title || cleanName.charAt(0).toUpperCase() + cleanName.slice(1);
      }

      const parsed = parseRawQuestions(extractedText);
      refreshSmartParsePreview(parsed);
      let toastMsg = quizFormat("Đã đọc {0} câu và {1} ảnh. Có {2} câu hợp lệ.",parsed.totalCount,detectedImagesCount,parsed.validCount);
      if (sepApplied) {
        toastMsg += quizFormat(" Đã ghép {0} đáp án từ bảng riêng.",sepResult.appliedCount);
      }
      showToast(toastMsg, parsed.issues.length ? "warning" : "success");
    }
  } catch (error) {
    if (!task.current()) return;
    console.error(quizText("Lỗi đọc file Word:"), error);
    showToast(quizText("Không đọc được tệp Word. Hãy kiểm tra xem tệp DOCX có mở được không."), "danger");
  } finally {
    task.finish();
  }
}

// =============================================================================
// SEPARATE ANSWER KEY ENGINE (GHÉP BẢNG ĐÁP ÁN RIÊNG)
// =============================================================================

// Phân tích và trích xuất danh sách cặp (Câu, Đáp án) từ văn bản bảng đáp án
function parseAnswerKeyText(text) {
  const answers = new Map();
  const add = (number, letter) => {
    const key = Number(number);
    if (!answers.has(key)) answers.set(key, new Set());
    answers.get(key).add(letter.toUpperCase());
  };
  const rows = text.split(/\r?\n/).map(row => row.trim()).filter(Boolean);
  for (let i = 0; i < rows.length; i++) {
    const numbers = rows[i].split(/[\s,;|]+/);
    const letters = (rows[i + 1] || "").split(/[\s,;|]+/);
    if (numbers.length === letters.length && numbers.every(n => /^\d+$/.test(n)) &&
        letters.every(l => /^[A-H]$/i.test(l))) {
      numbers.forEach((n, j) => add(n, letters[j]));
      i++;
      continue;
    }
    for (const match of rows[i].matchAll(/(?:^|[\s,;|])(?:(?:Câu|Q)\s*)?(\d{1,4})[\s.:\-/)|]*([A-H])(?=[\s,;|]|$)/gi)) {
      add(match[1], match[2]);
    }
  }
  return answers;
}

// Giữ các dấu đã có trong Word/PDF để trình phân tích phát hiện mâu thuẫn với bảng đáp án.
function autoDetectAndApplySeparateAnswers(text) {
  if (!text) return { text, appliedCount: 0 };
  const section = splitAnswerKeySection(text);
  if (!section.answers.size) return { text, appliedCount: 0 };
  const blocks = splitIntoQuestionBlocks(smartPreprocessExamText(section.text).split("\n"));
  let appliedCount = 0;
  const updated = blocks.map((block, idx) => {
    const number = block.match(/^(?:Câu|Bài|Question|Part)\s*(\d+)[.:/\s]/im);
    const letters = section.answers.get(number ? Number(number[1]) : idx + 1);
    if (!letters) return block;
    appliedCount++;
    return [block.trimEnd(), ...Array.from(letters, letter => "Đáp án: " + letter)].join("\n");
  });
  return { text: appliedCount ? updated.join("\n\n") : text, appliedCount };
}


// Dùng cùng kết quả với phần xem trước và chấm điểm, không suy đoán từ lời giải.
function autoDetectAndLinkAnswers() {
  const textarea = document.getElementById("smart-text-input");
  const beforeText = textarea?.value || "";
  const result = parseRawQuestions(beforeText);
  if (!result.totalCount || result.skippedCount) {
    showToast(quizText("Hãy kiểm tra các câu hỏi và phương án trước khi ghép đáp án."), "warning");
    return;
  }
  // Không đánh lại nhãn hoặc bỏ dấu đáp án khi còn câu cần đối chiếu.
  if (!result.invalidCount) {
    textarea.value = convertQuestionsToSmartText(result.questions);
    updateSmartParsePreview();
  }
  processAndShowAiAuditDiff(beforeText, textarea.value);
  playSound("click");
  const summary = quizFormat("Đã nhận diện {0}/{1} đáp án.",result.validCount,result.totalCount);
  showToast(result.invalidCount ? summary + quizText(" Kiểm tra nhãn phương án và đáp án của các câu còn lại.") : summary,
    result.invalidCount ? "warning" : "success");
}

// =============================================================================
// PDF (.PDF) PARSER USING PDF.JS (CLIENT-SIDE OFFLINE CAPABLE)
// =============================================================================

/**
 * Chuyển đổi đối tượng hình ảnh từ PDF.js (imgObj / ImageBitmap / Uint8Array) thành Data URL PNG
 */
function convertPdfImageToDataUrl(imgObj) {
  if (!imgObj || !imgObj.width || !imgObj.height) return null;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = imgObj.width;
    canvas.height = imgObj.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    if (imgObj.bitmap) {
      ctx.drawImage(imgObj.bitmap, 0, 0);
    } else if ((typeof HTMLImageElement !== "undefined" && imgObj instanceof HTMLImageElement) || (typeof ImageBitmap !== "undefined" && imgObj instanceof ImageBitmap)) {
      ctx.drawImage(imgObj, 0, 0);
    } else if (imgObj.data) {
      const imgData = ctx.createImageData(imgObj.width, imgObj.height);
      const src = imgObj.data;
      const dst = imgData.data;
      const totalPixels = imgObj.width * imgObj.height;

      if (src.length === totalPixels * 3) {
        let s = 0, d = 0;
        for (let i = 0; i < totalPixels; i++) {
          dst[d++] = src[s++];
          dst[d++] = src[s++];
          dst[d++] = src[s++];
          dst[d++] = 255;
        }
      } else if (src.length === totalPixels * 4) {
        dst.set(src);
      } else if (src.length === totalPixels) {
        let s = 0, d = 0;
        for (let i = 0; i < totalPixels; i++) {
          const v = src[s++];
          dst[d++] = v;
          dst[d++] = v;
          dst[d++] = v;
          dst[d++] = 255;
        }
      } else {
        let s = 0, d = 0;
        for (let i = 0; i < totalPixels && s < src.length; i++) {
          dst[d++] = src[s++];
          dst[d++] = src[s++] || 0;
          dst[d++] = src[s++] || 0;
          dst[d++] = 255;
        }
      }
      ctx.putImageData(imgData, 0, 0);
    }
    return canvas.toDataURL("image/png");
  } catch (e) {
    console.warn(quizText("Không thể chuyển ảnh PDF sang DataURL:"), e);
    return null;
  }
}

// EduQuiz places separate font runs (even single Vietnamese vowels) on one
// baseline. Keep the PDF's logical order, including wrapped two-column choices.
function readEduQuizPage(items, height) {
  const lines = [];
  for (const item of items) {
    const [, , , , x, y] = item.transform;
    const text = item.str.trim();
    if (!text || y < height * .035) continue;
    const label = /^[A-H]\.$/.test(text);
    let row = lines.at(-1);
    const star = text === "*" && item.height >= 11;
    if (!row || Math.abs(row.y - y) > 3 || star || (label && row.text !== "*")) {
      row = { y, text: "", size: item.height, x };
      lines.push(row);
    }
    const gap = x - row.end;
    row.text += (gap > 1.1 || row.space || /^\s/.test(item.str) ? " " : "") + text;
    row.space = /\s$/.test(item.str);
    row.end = x + item.width;
  }
  return lines;
}

function formatEduQuiz(lines) {
  const output = [];
  let note = false, option = false;
  for (const row of lines) {
    let s = row.text.trim();
    if (/^Câu\s*\d+\s*:/i.test(s)) {
      output.push(s);
      note = option = false;
    } else if (!output.length || /^PHẦN\s+\d+/.test(s)) continue;
    else if (/^(?:-\s*){4,}H\s*Ế\s*T/i.test(s)) break;
    else if (!note && /^\*?\s*[A-H]\.\s*/.test(s) && row.size >= 11.5) {
      output.push(s.replace(/^\*\s*/, "*"));
      option = true;
    } else {
      if (option && !note && (/^(?:HƯỚNG DẪN GIẢI|\*?\s*Bổ sung)/i.test(s) || row.size < 11.5)) {
        output.push("Giải thích:");
        note = true;
        s = s.replace(/^HƯỚNG DẪN GIẢI CHI TIẾT\s*:\s*/i, "");
      }
      if (s) output[output.length - 1] += " " + s;
    }
  }
  return output.join("\n");
}

async function parsePdfFile(fileOrBuffer, fileName = "de_thi.pdf") {
  if (typeof pdfjsLib === "undefined") {
    showToast(quizText("Chưa thể đọc tệp PDF. Hãy tải lại trang."), "danger");
    return;
  }

  showToast(quizText("Đang đọc PDF…"), "info");
  const task = beginDraftTask();
  const images = new Map();
  let loadingTask;
  let destruction;
  function releasePdf() {
    if (loadingTask) {
      destruction ??= loadingTask.destroy().catch(error => console.warn(quizText("Không thể đóng PDF"), error));
    }
    return destruction;
  }
  try {
    if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = "vendor/pdf.worker.min.js";
    }
    let arrayBuffer;
    if (fileOrBuffer instanceof ArrayBuffer) {
      arrayBuffer = fileOrBuffer;
    } else if (fileOrBuffer && typeof fileOrBuffer.arrayBuffer === "function") {
      arrayBuffer = await fileOrBuffer.arrayBuffer();
    } else if (fileOrBuffer && fileOrBuffer.buffer instanceof ArrayBuffer) {
      arrayBuffer = fileOrBuffer.buffer;
    } else if (fileOrBuffer && fileOrBuffer.byteLength !== undefined) {
      arrayBuffer = fileOrBuffer;
    } else {
      throw new Error(quizText("Không thể đọc định dạng dữ liệu PDF"));
    }

    if (!task.current()) return;
    loadingTask = pdfjsLib.getDocument({ data: arrayBuffer, isEvalSupported: false });
    task.signal?.addEventListener("abort", releasePdf, { once: true });
    const pdfDoc = await loadingTask.promise;
    const numPages = pdfDoc.numPages;

    let fullText = "";
    const questionImageMap = new Map();
    let eduLines = null;

    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      if (!task.current()) return;
      const page = await pdfDoc.getPage(pageNum);

      const viewport = page.getViewport({ scale: 1.0 });
      const pageWidth = viewport.width;
      const pageHeight = viewport.height;

      // 1. Trích xuất văn bản từ trang
      const textContent = await page.getTextContent();
      if (!task.current()) return;
      const rawItems = textContent.items || [];

      // Lọc bỏ Header / Footer / Số trang ở mép trên và dưới trang
      const validItems = rawItems.filter(item => {
        const str = (item.str || "").trim();
        if (!str) return false;
        const curY = item.transform[5];
        const isEdge = (curY > pageHeight - 35 || curY < 35);
        if (isEdge && /^(?:Trang|Page|\d+\s*\/\s*\d+|\d+)$/i.test(str)) {
          return false;
        }
        return true;
      });

      // Nhận diện bố cục 2 cột (Two-Column Layout) trong đề thi:
      // Chỉ coi là 2 cột NẾU không có nhiều dòng vắt ngang (dưới 3 dòng) VÀ có các đầu mục độc lập ở cột 2
      if (pageNum === 1 && rawItems.some(item => /eduquiz\.vn/i.test(item.str)) &&
          validItems.some(item => /^Câu\s*\d+\s*:/.test(item.str.trim()))) eduLines = [];
      if (eduLines) eduLines.push(...readEduQuizPage(validItems, pageHeight));
      let isTwoColumn = false;
      const midLeft = pageWidth * 0.42;
      const midRight = pageWidth * 0.55;

      const lineMap = new Map();
      for (const item of validItems) {
        const y = Math.round(item.transform[5] / 6) * 6;
        if (!lineMap.has(y)) lineMap.set(y, []);
        lineMap.get(y).push(item);
      }

      let spanningLinesCount = 0;
      let col2StartsCount = 0;

      for (const [y, rowItems] of lineMap.entries()) {
        rowItems.sort((a, b) => a.transform[4] - b.transform[4]);
        const minX = rowItems[0].transform[4];
        const lastItem = rowItems[rowItems.length - 1];
        const maxX = lastItem.transform[4] + (lastItem.width || 20);

        if (minX < midLeft && maxX > midRight) {
          spanningLinesCount++;
        }

        for (let idx = 0; idx < rowItems.length; idx++) {
          const it = rowItems[idx];
          if (it.transform[4] >= midLeft && it.transform[4] <= midRight + 50) {
            const str = (it.str || "").trim();
            if (/^(?:Câu|Bài|[A-Da-d][\.\)\:\/])/i.test(str)) {
              col2StartsCount++;
            }
          }
        }
      }

      if (spanningLinesCount < 3 && col2StartsCount >= 2) {
        isTwoColumn = true;
      }

      let sortedItems = [];
      if (isTwoColumn) {
        // Tách 2 cột: Cột 1 trước, Cột 2 sau
        const col1 = validItems.filter(item => item.transform[4] < pageWidth * 0.5);
        const col2 = validItems.filter(item => item.transform[4] >= pageWidth * 0.5);

        const sortCol = (list) => {
          list.sort((a, b) => {
            const yDiff = b.transform[5] - a.transform[5];
            if (Math.abs(yDiff) > 6) return yDiff;
            return a.transform[4] - b.transform[4];
          });
        };

        sortCol(col1);
        sortCol(col2);
        sortedItems = [...col1, ...col2];
      } else {
        // 1 cột tiêu chuẩn
        sortedItems = [...validItems];
        sortedItems.sort((a, b) => {
          const yDiff = b.transform[5] - a.transform[5];
          if (Math.abs(yDiff) > 6) return yDiff;
          return a.transform[4] - b.transform[4];
        });
      }

      let lastY = null;
      let pageText = "";

      for (const item of sortedItems) {
        const curY = item.transform[5];
        const str = item.str;
        const isBold = item.fontName && /(?:bold|black|heavy|mediumbld|w[6-9]|semibold)/i.test(item.fontName);

        let tokenText = str;
        if (isBold && /^\s*([A-Fa-f])[\.\)\:\/\-]\s*/.test(tokenText) && !tokenText.trim().startsWith('*')) {
          tokenText = '*' + tokenText.trim();
        }

        if (lastY === null) {
          pageText += tokenText;
        } else if (Math.abs(lastY - curY) > 6) {
          pageText += "\n" + tokenText;
        } else {
          if (!pageText.endsWith(" ") && !tokenText.startsWith(" ") && tokenText.length > 0) {
            pageText += " " + tokenText;
          } else {
            pageText += tokenText;
          }
        }
        lastY = curY;
      }

      // Tách nếu các phương án A., B., C., D. nằm cùng trên 1 dòng trong PDF
      pageText = pageText.split('\n').map(line => {
        const matches = [...line.matchAll(/(?:^|[\s\t]{2,}|\t+)(?:\*|\+)?\s*([A-Ha-h])[\.\)\:\/]\s*/g)];
        if (matches.length > 1) {
          const prefix = line.slice(0, matches[0].index).trim();
          const result = prefix ? [prefix] : [];
          for (let i = 0; i < matches.length; i++) {
            const start = matches[i].index;
            const end = (i + 1 < matches.length) ? matches[i + 1].index : line.length;
            result.push(line.slice(start, end).trim());
          }
          return result.join('\n');
        }
        return line;
      }).join('\n');

      fullText += pageText + "\n\n";

      // 2. Trích xuất hình ảnh (chụp màn hình code, sơ đồ) gắn theo từng câu hỏi
      try {
        const opList = await page.getOperatorList();
        let curQ = null;
        let pText = "";

        for (let i = 0; i < opList.fnArray.length; i++) {
          const fn = opList.fnArray[i];
          const args = opList.argsArray[i];

          if (fn === pdfjsLib.OPS.showText || fn === pdfjsLib.OPS.showSpacedText) {
            if (Array.isArray(args[0])) {
              for (const item of args[0]) {
                if (item && item.unicode) pText += item.unicode;
                else if (typeof item === "string") pText += item;
              }
              const m = pText.match(/(?:Câu|Bài)\s*(\d+)/gi);
              if (m) {
                const last = m[m.length - 1];
                const num = last.match(/\d+/);
                if (num) curQ = parseInt(num[0], 10);
              }
            }
          } else if (fn === pdfjsLib.OPS.paintImageXObject || fn === pdfjsLib.OPS.paintInlineImageXObject) {
            const imgName = args[0];
            // Bỏ qua logo trang 1 trước Câu 1
            if (pageNum === 1 && i < 100) continue;
            if (eduLines && args[2] < 90) continue; // Repeated footer logos
            if (curQ !== null) {
              await new Promise(resolve => {
                let resolved = false;
                const timer = setTimeout(() => {
                  if (!resolved) {
                    resolved = true;
                    resolve();
                  }
                }, 300);

                try {
                  page.objs.get(imgName, imgObj => {
                    if (!resolved) {
                      resolved = true;
                      clearTimeout(timer);
                      if (imgObj && imgObj.width >= 50 && imgObj.height >= 50) {
                        const dataUrl = convertPdfImageToDataUrl(imgObj);
                        if (dataUrl) {
                          const imgToken = `pdf_img_q${curQ}_${questionImageMap.get(curQ)?.length || 0}`;
                          images.set(imgToken, dataUrl);
                          if (!questionImageMap.has(curQ)) {
                            questionImageMap.set(curQ, [imgToken]);
                          } else {
                            questionImageMap.get(curQ).push(imgToken);
                          }
                        }
                      }
                      resolve();
                    }
                  });
                } catch (e) {
                  if (!resolved) {
                    resolved = true;
                    clearTimeout(timer);
                    resolve();
                  }
                }
              });
            }
          }
        }
      } catch (errImg) {
        console.warn(`Lỗi trích xuất ảnh trang ${pageNum}:`, errImg);
      }

      page.cleanup();
      // Nhường luồng cho giao diện trình duyệt để tránh lag/treo
      await new Promise(r => setTimeout(r, 0));
    }
    if (!task.current()) return;

    // Chèn các thẻ token [HINHANH:pdf_img_...] vào đúng vị trí câu hỏi (siêu nhẹ, không làm nặng DOM)
    if (eduLines) fullText = formatEduQuiz(eduLines);
    if (!fullText.trim()) {
      showToast(quizText("Không tìm thấy văn bản trong PDF. Hãy chọn tệp có thể bôi đen văn bản."), "warning");
      return;
    }
    for (const [qNum, tokens] of questionImageMap.entries()) {
      const qRegex = new RegExp(`((?:Câu|Bài)\\s*${qNum}[:\\.\\s][^\\n]*\\??)`, "i");
      if (qRegex.test(fullText)) {
        const imgTags = tokens.map(u => `\n[HINHANH:${u}]\n`).join("");
        fullText = fullText.replace(qRegex, `$1${imgTags}`);
      }
    }

    let extractedText = fullText;

    // 1. Kiểm tra xem có bảng đáp án riêng ở cuối không
    const sepResult = eduLines ? { appliedCount: 0 } : autoDetectAndApplySeparateAnswers(extractedText);
    let sepApplied = false;
    if (sepResult.appliedCount > 0) {
      extractedText = sepResult.text;
      sepApplied = true;
    }

    // 2. Chạy bộ lọc AI làm sạch rác và chuẩn hóa câu hỏi
    if (!eduLines) extractedText = aiFilterAndCleanExam(extractedText);

    // 3. Đưa vào textarea và cập nhật giao diện
    if (replaceImportedDraft(extractedText, images, eduLines)) {
      const titleInput = document.getElementById("input-quiz-title");
      if (titleInput && (!titleInput.value || titleInput.value.trim() === "")) {
        const cleanName = fileName.replace(/\.pdf$/i, '').replace(/[-_]/g, ' ');
        titleInput.value = cleanName.charAt(0).toUpperCase() + cleanName.slice(1);
      }

      const parsed = parseRawQuestions(extractedText);
      refreshSmartParsePreview(parsed);
      let toastMsg = quizFormat("Đã đọc PDF và nhận diện {0} câu hỏi.",parsed.totalCount);
      if (questionImageMap.size > 0) {
        toastMsg += quizFormat(" Đã giữ lại {0} hình minh họa.",questionImageMap.size);
      }
      if (sepApplied) {
        toastMsg += quizFormat(" Đã ghép {0} đáp án từ bảng riêng.",sepResult.appliedCount);
      }
      showToast(toastMsg, "success");
    }
  } catch (err) {
    if (!task.current()) return;
    console.error(quizText("Lỗi đọc PDF:"), err);
    showToast(quizText("Không đọc được PDF. Hãy chọn tệp có thể bôi đen văn bản hoặc quét ảnh từng trang."), "danger");
  } finally {
    task.signal?.removeEventListener("abort", releasePdf);
    task.finish();
    await releasePdf();
  }
}

// File dropzone handler
function handleFileUpload(file) {
  if (!file) return;

  cancelDraftTask();
  const fileName = file.name.toLowerCase();

  if (fileName.endsWith(".doc")) {
    showToast(quizText("Hãy mở tệp .doc trong Word và lưu thành .docx trước khi tải lên."), "warning");
    return;
  }
  if (fileName.endsWith(".docx")) {
    parseDocxFile(file, file.name);
    return;
  }

  // Kiểm tra nếu là file PDF (.pdf)
  if (fileName.endsWith(".pdf")) {
    parsePdfFile(file, file.name);
    return;
  }
  if (!/\.(?:txt|csv|json)$/.test(fileName)) {
    showToast(quizText("Hãy chọn tệp .docx, .pdf, .txt, .csv hoặc .json."), "warning");
    return;
  }

  const reader = new FileReader();
  const task = beginDraftTask();
  task.signal?.addEventListener("abort", () => reader.abort(), { once: true });
  reader.onerror = () => {
    if (task.current()) showToast(quizText("Không thể đọc tệp. Hãy kiểm tra quyền truy cập và thử lại."), "danger");
    task.finish();
  };
  reader.onloadend = () => task.finish();
  reader.onload = async function(e) {
    if (!task.current()) return;
    const content = e.target.result;

    if (fileName.endsWith(".json")) {
      try {
        const parsed = JSON.parse(content);
        const incoming = normalizeQuizLibrary(Array.isArray(parsed) ? parsed : [parsed], AppState.quizzes);
        if (!incoming.length) throw new Error(quizText("Tệp trống."));
        // Cho phép khôi phục đề cũ thiếu đáp án để sửa, nhưng chặn làm bài đến khi sửa xong.
        const incomplete = incoming.filter(quiz => validateQuizQuestions(quiz.questions));
        if (QuizCloud.active && !confirm(quizFormat("Gửi {0} đề từ tệp này vào tài khoản ở chế độ riêng tư? Hủy để giữ nguyên thư viện.",incoming.length))) return;
        if (!await saveQuizzes([...incoming, ...AppState.quizzes])) return;
        if (incomplete.length) {
          showToast(quizFormat("Đã nhập {0} đề. Cần sửa {1} đề trước khi làm bài.",incoming.length,incomplete.length), "warning");
        } else {
          showToast(quizFormat("Đã nhập {0} đề.",incoming.length), "success");
        }
        renderDashboard();
        switchView("view-dashboard");
      } catch (err) {
        showToast(err instanceof QuizImageError ? quizText("Chưa nhập tệp JSON. ") + err.message : quizText("Tệp JSON không đúng định dạng. Hãy chọn bản sao lưu của PDC Quiz."), "danger");
      }
    } else {
      // .txt or .csv text parsing
      if (!content.trim() || content.includes("\0")) {
        showToast(quizText("Tệp trống hoặc không phải văn bản UTF-8. Hãy chọn tệp khác."), "warning");
        return;
      }
      if (replaceImportedDraft(content)) {
        updateSmartParsePreview();
        showToast(quizText("Đã nhập nội dung tệp."), "success");
      }
    }
  };

  reader.readAsText(file, "UTF-8");
}

// Trình tạo đề luôn tạo bản ghi mới. Cập nhật đề cũ thuộc về saveEditedQuiz.
async function saveCurrentQuiz(autoStart = false, saveAsCopy = false) {
  if (libraryBusy) return null;
  if (draftTask) {
    showToast(quizText("Hãy chờ xử lý đề xong rồi lưu."), "warning");
    return null;
  }
  const title = (document.getElementById("input-quiz-title").value || "").trim();
  const category = (document.getElementById("input-quiz-category").value || "").trim() || quizText("Chung");
  const timeLimit = Number(document.getElementById("input-quiz-time").value || 15);
  const description = (document.getElementById("input-quiz-desc").value || "").trim();

  if (!title) {
    showToast(quizText("Nhập tên đề trước khi lưu."), "danger");
    document.getElementById("input-quiz-title").focus();
    return null;
  }

  if (!Number.isInteger(timeLimit) || timeLimit < 1 || timeLimit > 180) {
    showToast(quizText("Thời gian làm bài phải là số nguyên từ 1 đến 180 phút."), "warning");
    return null;
  }
  const activeTab = document.querySelector(".creator-tab[data-tab].active")?.dataset.tab;
  let questions = manualQuestionsList;
  const input = document.getElementById("smart-text-input");
  if (activeTab !== "tab-manual-builder" && input.value !== manualTextSnapshot) {
    const parsed = parseRawQuestions(input.value);
    if (parsed.issues.length) {
      document.querySelector('[data-tab="tab-smart-paste"]')?.click();
      refreshSmartParsePreview(parsed);
      showParseIssues("parse-issues");
      showToast(quizText("Kiểm tra các câu được liệt kê trước khi lưu đề."), "warning");
      return null;
    }
    questions = parsed.questions;
  }
  const error = validateQuizQuestions(questions);
  if (error) {
    showToast(error, "warning");
    return null;
  }
  const targetQuizId = `quiz-${Date.now()}`;
  const newQuiz = {
    id: targetQuizId,
    title: saveAsCopy ? quizFormat("{0} (Bản sao)",title) : title,
    category,
    timeLimit,
    description: description || quizFormat("Đề {0} · {1}",category,quizCount(questions.length)),
    createdAt: new Date().toISOString(),
    isCustom: true,
    questions
  };
  if (!await saveQuizzes([newQuiz, ...AppState.quizzes], newQuiz, true)) return null;
  showToast(quizFormat("Đã lưu “{0}” ({1}).",newQuiz.title,quizCount(questions.length)), "success");

  // Đặt lại sạch sẽ form tạo đề như lúc reload trang web
  resetCreatorForm();

  renderDashboard();

  if (autoStart) {
    openSetupModal(targetQuizId, "PRACTICE");
  } else {
    switchView("view-dashboard");
  }

  return targetQuizId;
}
