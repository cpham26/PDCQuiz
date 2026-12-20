// =============================================================================
// 12. EXPORT & IMPORT DATA
// =============================================================================

function exportAllQuizzes() {
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(AppState.quizzes, null, 2));
  const downloadAnchor = document.createElement("a");
  downloadAnchor.setAttribute("href", dataStr);
  downloadAnchor.setAttribute("download", `PDC Quiz Backup ${new Date().toISOString().slice(0, 10)}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
  showToast("Đã sao lưu tất cả đề thi về máy!", "success");
}

function exportSingleQuiz(quizId) {
  const quiz = AppState.quizzes.find(q => q.id === quizId);
  if (!quiz) return;
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(quiz, null, 2));
  const downloadAnchor = document.createElement("a");
  downloadAnchor.setAttribute("href", dataStr);
  downloadAnchor.setAttribute("download", `${quiz.title.replace(/[^\w\s-]/gi, '_')}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
  showToast(`Đã xuất đề "${quiz.title}"!`, "success");
}

function openImageZoom(src) {
  const overlay = document.getElementById("image-zoom-overlay");
  const img = document.getElementById("image-zoom-img");
  if (overlay && img) {
    img.src = src;
    overlay.classList.add("open");
  }
}

function closeImageZoom() {
  const overlay = document.getElementById("image-zoom-overlay");
  if (overlay) overlay.classList.remove("open");
}

// --- WORD (.DOCX) EXPORT ENGINE ---

function escapeXml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function checkQuizForOutput(quiz) {
  const error = validateQuizQuestions(quiz?.questions);
  if (error) showToast(error, "warning");
  return !error;
}

// Word cần dữ liệu ảnh trong gói DOCX và kích thước hiển thị theo EMU.
async function prepareDocxImage(src) {
  const match = typeof src === "string" && src.match(/^data:image\/(png|jpe?g|gif|webp|bmp);base64,([a-z0-9+/]+={0,2})$/i);
  if (!match) return null;
  let extension = match[1].toLowerCase().replace("jpeg", "jpg");
  let base64 = match[2].replace(/=+$/, "");
  if (base64.length % 4 === 1) return null;
  base64 = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
  // Môi trường không có DOM vẫn có thể đóng gói trực tiếp PNG, JPEG và GIF.
  let width = 320, height = 180;
  const convertToPng = extension === "webp" || extension === "bmp";
  if (typeof Image !== "undefined") {
    const img = new Image();
    const loaded = await new Promise(resolve => {
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = src;
    });
    if (!loaded || !img.naturalWidth || !img.naturalHeight) return null;
    width = img.naturalWidth;
    height = img.naturalHeight;
    if (convertToPng) {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) return null;
      context.drawImage(img, 0, 0);
      base64 = canvas.toDataURL("image/png").split(",")[1];
      if (!base64) return null;
      extension = "png";
    }
  } else if (convertToPng) {
    return null;
  }
  // 1 px ở 96 dpi = 9525 EMU. Giới hạn kích thước để còn chỗ cho câu hỏi trên khổ A4.
  const scale = Math.min(1, 600 / width, 520 / height) * 9525;
  return { extension, base64, cx: Math.round(width * scale), cy: Math.round(height * scale) };
}

async function createQuizDocx(questions) {
  const zip = new JSZip();
  const media = new Map();
  const relationships = [];
  let skipped = 0;

  // Các mã đề dùng chung tệp ảnh và quan hệ, mỗi lần hiển thị có ID bản vẽ riêng.
  for (const src of new Set(questions.flatMap(getQuestionImages))) {
    const image = await prepareDocxImage(src);
    if (!image) {
      skipped++;
      continue;
    }
    const number = media.size + 1;
    const id = `rId${number}`;
    const target = `media/image${number}.${image.extension}`;
    zip.file("word/" + target, image.base64, { base64: true });
    media.set(src, { id, cx: image.cx, cy: image.cy });
    relationships.push(`<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${target}"/>`);
  }

  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Default Extension="jpg" ContentType="image/jpeg"/>
  <Default Extension="gif" ContentType="image/gif"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`);

  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`);

  zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${relationships.join("\n  ")}
</Relationships>`);

  let drawingId = 0;
  function renderImages(question) {
    return getQuestionImages(question).map(src => {
      const image = media.get(src);
      if (!image) return "";
      const { id, cx, cy } = image;
      const n = ++drawingId;
      return `
      <w:p>
        <w:pPr><w:keepNext/><w:spacing w:after="100"/><w:jc w:val="center"/></w:pPr>
        <w:r><w:drawing><wp:inline>
          <wp:extent cx="${cx}" cy="${cy}"/>
          <wp:docPr id="${n}" name="Hình ${n}"/>
          <wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>
          <a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
            <pic:pic>
              <pic:nvPicPr><pic:cNvPr id="${n}" name="Hình ${n}"/><pic:cNvPicPr/></pic:nvPicPr>
              <pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
              <pic:spPr>
                <a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>
                <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
              </pic:spPr>
            </pic:pic>
          </a:graphicData></a:graphic>
        </wp:inline></w:drawing></w:r>
      </w:p>`;
    }).join("");
  }

  function toBlob(bodyXml) {
    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
  xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
  xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
  xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
  <w:body>
    ${bodyXml}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/>
    </w:sectPr>
  </w:body>
</w:document>`;

    zip.file('word/document.xml', documentXml);

    return zip.generateAsync({
      type: "blob",
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    });
  }

  return { renderImages, toBlob, skipped };
}

async function exportQuizToDocx(quiz) {
  if (!checkQuizForOutput(quiz)) return;
  if (typeof JSZip === "undefined") {
    showToast("Thư viện JSZip chưa sẵn sàng!", "danger");
    return;
  }

  try {
    showToast("Đang tạo tệp Word (.docx)...", "info");
    const docx = await createQuizDocx(quiz.questions);

    let bodyXml = '';

    // Title
    bodyXml += `
    <w:p>
      <w:pPr><w:jc w:val="center"/><w:spacing w:after="160"/></w:pPr>
      <w:r><w:rPr><w:b/><w:sz w:val="34"/><w:color w:val="1E293B"/></w:rPr><w:t>${escapeXml(quiz.title || "ĐỀ THI TRẮC NGHIỆM")}</w:t></w:r>
    </w:p>`;

    // Subtitle
    bodyXml += `
    <w:p>
      <w:pPr><w:jc w:val="center"/><w:spacing w:after="280"/><w:pBdr><w:bottom w:val="single" w:sz="8" w:space="8" w:color="94A3B8"/></w:pBdr></w:pPr>
      <w:r><w:rPr><w:i/><w:sz w:val="20"/><w:color w:val="64748B"/></w:rPr><w:t>Chủ đề: ${escapeXml(quiz.category || "Tổng hợp")}  •  Thời gian: ${quiz.timeLimit || 15} phút  •  Số lượng: ${quiz.questions.length} câu</w:t></w:r>
    </w:p>`;

    // Questions
    quiz.questions.forEach((q, idx) => {
      bodyXml += `
      <w:p>
        <w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/></w:pPr>
        <w:r><w:rPr><w:b/><w:sz w:val="23"/><w:color w:val="0F172A"/></w:rPr><w:t>Câu ${idx + 1}: ${escapeXml(q.text || "")}</w:t></w:r>
      </w:p>`;
      bodyXml += docx.renderImages(q);

      if (Array.isArray(q.options)) {
        q.options.forEach((opt, optIdx) => {
          const letter = String.fromCharCode(65 + optIdx);
          bodyXml += `
          <w:p>
            <w:pPr><w:ind w:left="400"/><w:spacing w:after="80"/></w:pPr>
            <w:r><w:rPr><w:b/><w:sz w:val="22"/><w:color w:val="334155"/></w:rPr><w:t>${letter}. </w:t></w:r>
            <w:r><w:rPr><w:sz w:val="22"/><w:color w:val="334155"/></w:rPr><w:t>${escapeXml(opt || "")}</w:t></w:r>
          </w:p>`;
        });
      }
    });

    // Answer Key Section
    bodyXml += `
    <w:p>
      <w:pPr><w:spacing w:before="400" w:after="200"/><w:pBdr><w:top w:val="double" w:sz="12" w:space="12" w:color="3B82F6"/></w:pBdr></w:pPr>
      <w:r><w:rPr><w:b/><w:sz w:val="28"/><w:color w:val="2563EB"/></w:rPr><w:t>BẢNG ĐÁP ÁN &amp; HƯỚNG DẪN GIẢI CHI TIẾT</w:t></w:r>
    </w:p>`;

    bodyXml += `<w:tbl>
      <w:tblPr>
        <w:tblW w:w="5000" w:type="pct"/>
        <w:tblBorders>
          <w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
          <w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
          <w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
          <w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
          <w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>
          <w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>
        </w:tblBorders>
      </w:tblPr>
      <w:tr>
        <w:tc><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/><w:tcW w:w="1200" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="0F172A"/></w:rPr><w:t>Câu</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/><w:tcW w:w="1400" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="0F172A"/></w:rPr><w:t>Đáp án</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/><w:tcW w:w="6000" w:type="dxa"/></w:tcPr><w:p><w:r><w:rPr><w:b/><w:color w:val="0F172A"/></w:rPr><w:t>Giải thích chi tiết</w:t></w:r></w:p></w:tc>
      </w:tr>`;

    quiz.questions.forEach((q, idx) => {
      const correctLetter = String.fromCharCode(65 + q.correctIndex);
      const expl = q.explanation || "Đáp án chuẩn xác";
      bodyXml += `
      <w:tr>
        <w:tc><w:tcPr><w:tcW w:w="1200" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>${idx + 1}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="1400" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="16A34A"/></w:rPr><w:t>${correctLetter}</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="6000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>${escapeXml(expl)}</w:t></w:r></w:p></w:tc>
      </w:tr>`;
    });

    bodyXml += `</w:tbl>`;

    const blob = await docx.toBlob(bodyXml);

    const filename = `${(quiz.title || "De_Thi").replace(/[^\w\s-]/gi, '_')}.docx`;
    downloadBlob(blob, filename);
    if (docx.skipped) showToast(`Đã xuất Word. Có ${docx.skipped} ảnh không thể nhúng.`, "warning");
    else showToast("Đã xuất tệp Word.", "success");
  } catch (err) {
    console.error("Lỗi xuất Word:", err);
    showToast("Không tạo được tệp Word. Hãy tải lại trang rồi thử xuất đề lần nữa.", "danger");
  }
}

function exportQuizDocxById(quizId) {
  const quiz = AppState.quizzes.find(q => q.id === quizId);
  if (!quiz) {
    showToast("Không tìm thấy đề thi!", "danger");
    return;
  }
  exportQuizToDocx(quiz);
}

function exportCurrentResultDocx() {
  if (!AppState.session || !AppState.session.questions || AppState.session.questions.length === 0) {
    showToast("Không có kết quả bài thi hiện tại để xuất!", "warning");
    return;
  }
  const currentQuiz = {
    id: AppState.session.quizId || "KQ",
    title: AppState.session.quizTitle || "Bảng Điểm & Đề Thi",
    category: AppState.session.category || "Tổng hợp",
    timeLimit: Math.ceil(AppState.session.timeSpent / 60) || 15,
    questions: AppState.session.questions
  };
  exportQuizToDocx(currentQuiz);
}

// --- MULTI-CODE EXAM GENERATOR & MASTER MATRIX ENGINE ---

function openMultiCodeModal(quizId) {
  const quiz = AppState.quizzes.find(q => q.id === quizId);
  if (!quiz) {
    showToast("Không tìm thấy đề thi!", "danger");
    return;
  }
  if (!checkQuizForOutput(quiz)) return;
  AppState.activeMultiCodeQuiz = quiz;
  const titleEl = document.getElementById("multi-code-modal-title");
  if (titleEl) {
    titleEl.textContent = `Trộn Đề Thi: ${quiz.title}`;
  }
  updateMultiCodePreviewBadges();
  const modal = document.getElementById("modal-multi-code");
  if (modal) modal.classList.add("open");
}

function closeMultiCodeModal() {
  const modal = document.getElementById("modal-multi-code");
  if (modal) modal.classList.remove("open");
}

function readMultiCodeSettings() {
  const count = Number(document.getElementById("select-multicode-count").value);
  const startCode = Number(document.getElementById("input-multicode-start").value);
  if (!Number.isInteger(startCode) || startCode < 1 || startCode > 999 || ![2, 4, 6, 8].includes(count)) return null;
  return {
    count, startCode,
    shuffleQ: document.getElementById("multicode-opt-shuffle-q")?.checked ?? true,
    shuffleOpts: document.getElementById("multicode-opt-shuffle-opts")?.checked ?? true
  };
}

function updateMultiCodePreviewBadges() {
  const badgeContainer = document.getElementById("multicode-badge-list");
  if (!badgeContainer) return;
  const settings = readMultiCodeSettings();
  if (!settings) {
    badgeContainer.textContent = "Mã đề bắt đầu phải là số nguyên từ 1 đến 999.";
    return;
  }
  const { count, startCode } = settings;

  let html = "";
  for (let i = 0; i < count; i++) {
    const code = startCode + i;
    html += `<span class="multicode-variant-tag">Mã ${code}</span>`;
  }
  badgeContainer.innerHTML = html;
}

function generateMultiCodeVariants(quiz, count, startCode, shuffleQ, shuffleOpts) {
  const variants = [];
  const baseQuestions = quiz.questions || [];

  for (let i = 0; i < count; i++) {
    const code = startCode + i;
    let variantQuestions = baseQuestions.map((q, origIdx) => {
      let options = Array.isArray(q.options) ? [...q.options] : [];
      let correctIndex = q.correctIndex;

      if (shuffleOpts && options.length > 1) {
        const paired = options.map((opt, oIdx) => ({ opt, isCorrect: oIdx === correctIndex }));
        const shuffledPairs = shuffleArray(paired);
        options = shuffledPairs.map(p => p.opt);
        correctIndex = shuffledPairs.findIndex(p => p.isCorrect);
      }

      return {
        ...q,
        id: `q_${code}_${origIdx + 1}_${Date.now()}`,
        originalIndex: origIdx,
        text: q.text,
        options,
        correctIndex,
        explanation: q.explanation || ""
      };
    });

    if (shuffleQ && variantQuestions.length > 1) {
      variantQuestions = shuffleArray(variantQuestions);
    }

    variants.push({
      code,
      title: `${quiz.title} - Mã đề ${code}`,
      questions: variantQuestions
    });
  }

  return variants;
}

function saveMultiCodeToLibrary() {
  const quiz = AppState.activeMultiCodeQuiz;
  if (!quiz || !quiz.questions || quiz.questions.length === 0) {
    showToast("Không có câu hỏi để tạo mã đề!", "warning");
    return;
  }

  const settings = readMultiCodeSettings();
  if (!settings) return updateMultiCodePreviewBadges();
  const { count, startCode, shuffleQ, shuffleOpts } = settings;

  const variants = generateMultiCodeVariants(quiz, count, startCode, shuffleQ, shuffleOpts);

  const newQuizzes = variants.map(v => ({
      id: `quiz_var_${Date.now()}_${v.code}_${Math.random().toString(36).substr(2, 4)}`,
      title: `${quiz.title} (Mã ${v.code})`,
      category: quiz.category || "Chung",
      timeLimit: quiz.timeLimit || 15,
      questions: v.questions,
      isCustom: true,
      createdAt: new Date().toISOString()
  }));

  if (!saveQuizzes([...newQuizzes, ...AppState.quizzes])) return;
  renderDashboard();
  closeMultiCodeModal();
  showToast(`Đã tạo và lưu thành công ${count} mã đề thi vào Thư viện!`, "success");
}

async function exportMultiCodeDocx() {
  if (typeof JSZip === "undefined") {
    showToast("Thư viện JSZip chưa sẵn sàng!", "danger");
    return;
  }
  const quiz = AppState.activeMultiCodeQuiz;
  if (!quiz || !quiz.questions || quiz.questions.length === 0) {
    showToast("Không có câu hỏi để tạo mã đề!", "warning");
    return;
  }

  const settings = readMultiCodeSettings();
  if (!settings) return updateMultiCodePreviewBadges();
  const { count, startCode, shuffleQ, shuffleOpts } = settings;

  try {
    showToast(`Đang tạo tệp Word gồm ${count} mã đề & ma trận đáp án...`, "info");
    const variants = generateMultiCodeVariants(quiz, count, startCode, shuffleQ, shuffleOpts);

    const docx = await createQuizDocx(quiz.questions);

    let bodyXml = '';

    variants.forEach((v, vIdx) => {
      // If not the first variant, add page break
      if (vIdx > 0) {
        bodyXml += `
        <w:p>
          <w:r><w:br w:type="page"/></w:r>
        </w:p>`;
      }

      // Exam Header
      bodyXml += `
      <w:p>
        <w:pPr><w:jc w:val="center"/><w:spacing w:after="100"/></w:pPr>
        <w:r><w:rPr><w:b/><w:sz w:val="32"/><w:color w:val="1E293B"/></w:rPr><w:t>${escapeXml(v.title.toUpperCase())}</w:t></w:r>
      </w:p>
      <w:p>
        <w:pPr><w:jc w:val="center"/><w:spacing w:after="160"/></w:pPr>
        <w:r><w:rPr><w:i/><w:sz w:val="21"/><w:color w:val="475569"/></w:rPr><w:t>Môn: ${escapeXml(quiz.category || "Tổng hợp")}  •  Thời gian: ${quiz.timeLimit || 15} phút  •  Số câu hỏi: ${v.questions.length} câu</w:t></w:r>
      </w:p>
      <w:p>
        <w:pPr><w:spacing w:after="240"/><w:pBdr><w:bottom w:val="single" w:sz="8" w:space="8" w:color="94A3B8"/></w:pBdr></w:pPr>
        <w:r><w:rPr><w:b/><w:sz w:val="22"/><w:color w:val="334155"/></w:rPr><w:t>Họ và tên thí sinh: ............................................................................ SBD: ......................  </w:t></w:r>
        <w:r><w:rPr><w:b/><w:sz w:val="24"/><w:color w:val="2563EB"/></w:rPr><w:t>[ MÃ ĐỀ: ${v.code} ]</w:t></w:r>
      </w:p>`;

      // Questions for this variant
      v.questions.forEach((q, qIdx) => {
        bodyXml += `
        <w:p>
          <w:pPr><w:keepNext/><w:spacing w:before="200" w:after="80"/></w:pPr>
          <w:r><w:rPr><w:b/><w:sz w:val="23"/><w:color w:val="0F172A"/></w:rPr><w:t>Câu ${qIdx + 1}: </w:t></w:r>
          <w:r><w:rPr><w:sz w:val="23"/><w:color w:val="0F172A"/></w:rPr><w:t>${escapeXml(q.text || "")}</w:t></w:r>
        </w:p>`;
        bodyXml += docx.renderImages(q);

        if (Array.isArray(q.options)) {
          q.options.forEach((opt, optIdx) => {
            const letter = String.fromCharCode(65 + optIdx);
            bodyXml += `
            <w:p>
              <w:pPr><w:ind w:left="400"/><w:spacing w:after="60"/></w:pPr>
              <w:r><w:rPr><w:b/><w:sz w:val="22"/><w:color w:val="334155"/></w:rPr><w:t>${letter}. </w:t></w:r>
              <w:r><w:rPr><w:sz w:val="22"/><w:color w:val="334155"/></w:rPr><w:t>${escapeXml(opt || "")}</w:t></w:r>
            </w:p>`;
          });
        }
      });
    });

    // Master Answer Key Matrix Section (on a fresh page)
    bodyXml += `
    <w:p>
      <w:r><w:br w:type="page"/></w:r>
    </w:p>
    <w:p>
      <w:pPr><w:jc w:val="center"/><w:spacing w:before="200" w:after="160"/></w:pPr>
      <w:r><w:rPr><w:b/><w:sz w:val="32"/><w:color w:val="2563EB"/></w:rPr><w:t>BẢNG TỔNG HỢP MA TRẬN ĐÁP ÁN CÁC MÃ ĐỀ</w:t></w:r>
    </w:p>
    <w:p>
      <w:pPr><w:jc w:val="center"/><w:spacing w:after="280"/></w:pPr>
      <w:r><w:rPr><w:i/><w:sz w:val="20"/><w:color w:val="64748B"/></w:rPr><w:t>Dùng đối chiếu nhanh khi chấm thi trắc nghiệm (${variants.map(v => "Mã " + v.code).join(" - ")})</w:t></w:r>
    </w:p>`;

    // Table
    const totalQ = variants[0].questions.length;
    const colCount = variants.length + 1; // 1 for "Câu" + N codes
    const colPct = Math.floor(5000 / colCount);

    bodyXml += `<w:tbl>
      <w:tblPr>
        <w:tblW w:w="5000" w:type="pct"/>
        <w:tblBorders>
          <w:top w:val="single" w:sz="6" w:space="0" w:color="3B82F6"/>
          <w:left w:val="single" w:sz="6" w:space="0" w:color="3B82F6"/>
          <w:bottom w:val="single" w:sz="6" w:space="0" w:color="3B82F6"/>
          <w:right w:val="single" w:sz="6" w:space="0" w:color="3B82F6"/>
          <w:insideH w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
          <w:insideV w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
        </w:tblBorders>
      </w:tblPr>
      <w:tr>
        <w:tc><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="2563EB"/><w:tcW w:w="${colPct}" w:type="pct"/></w:tcPr><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="FFFFFF"/></w:rPr><w:t>Câu</w:t></w:r></w:p></w:tc>`;

    variants.forEach(v => {
      bodyXml += `<w:tc><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="2563EB"/><w:tcW w:w="${colPct}" w:type="pct"/></w:tcPr><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="FFFFFF"/></w:rPr><w:t>Mã ${v.code}</w:t></w:r></w:p></w:tc>`;
    });

    bodyXml += `</w:tr>`;

    for (let qIdx = 0; qIdx < totalQ; qIdx++) {
      const bg = qIdx % 2 === 1 ? ' fill="F8FAFC"' : '';
      bodyXml += `<w:tr>
        <w:tc><w:tcPr><w:shd w:val="clear" w:color="auto"${bg}/><w:tcW w:w="${colPct}" w:type="pct"/></w:tcPr><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="1E293B"/></w:rPr><w:t>${qIdx + 1}</w:t></w:r></w:p></w:tc>`;

      variants.forEach(v => {
        const q = v.questions[qIdx];
        const correctLetter = q ? String.fromCharCode(65 + q.correctIndex) : "-";
        bodyXml += `<w:tc><w:tcPr><w:shd w:val="clear" w:color="auto"${bg}/><w:tcW w:w="${colPct}" w:type="pct"/></w:tcPr><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="24"/><w:color w:val="16A34A"/></w:rPr><w:t>${correctLetter}</w:t></w:r></w:p></w:tc>`;
      });

      bodyXml += `</w:tr>`;
    }

    bodyXml += `</w:tbl>`;

    const blob = await docx.toBlob(bodyXml);

    const safeTitle = (quiz.title || "Bo_Ma_De").replace(/[^\w\s-]/gi, '_');
    const filename = `${safeTitle}_Cac_Ma_De_${startCode}_den_${startCode + count - 1}.docx`;
    downloadBlob(blob, filename);
    if (docx.skipped) showToast(`Đã xuất ${count} mã đề. Có ${docx.skipped} ảnh không thể nhúng.`, "warning");
    else showToast(`Đã xuất bộ ${count} mã đề kèm ma trận đáp án Word thành công!`, "success");
    closeMultiCodeModal();
  } catch (err) {
    console.error("Lỗi xuất Word nhiều mã đề:", err);
    showToast("Không tạo được tệp Word. Hãy tải lại trang rồi thử xuất đề lần nữa.", "danger");
  }
}
