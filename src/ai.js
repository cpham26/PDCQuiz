function aiFeedback(error, fallback) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return quizText("Đang ngoại tuyến. Hãy kết nối mạng và thử lại.");
  if (error?.sharedAi) return error.message;
  return fallback;
}

// =============================================================================
// AI FILTER, CLEANER & ENHANCER
// =============================================================================

function aiFilterAndCleanExam(rawText) {
  if (!rawText || !rawText.trim()) return rawText;

  // 1. Tách và làm sạch tiêu đề mở đầu / watermark đề thi
  const { text: examText } = splitAnswerKeySection(rawText);
  const headerInfo = extractAndCleanExamHeader(examText);
  if (headerInfo.title) {
    maybeApplyExtractedQuizTitle(headerInfo.title);
  }

  let text = cleanExamNoiseLines(headerInfo.text);

  // 1. Loại bỏ các thông tin rác đầu đề/cuối đề của kỳ thi
  const noisePatterns = [
    /^(?:SỞ|PHÒNG)\s+GD(?:&|\s+VÀ\s+)ĐT[^\n]*/gim,
    /^TRƯỜNG\s+THPT[^\n]*/gim,
    /^ĐỀ\s+THI\s+(?:HỌC\s+KỲ|THỬ|CHÍNH\s+THỨC)[^\n]*/gim,
    /^NĂM\s+HỌC\s+\d{4}[^\n]*/gim,
    /^MÃ\s+ĐỀ(?:\s+THI)?\s*[:\s]\s*\w+/gim,
    /^(?:Họ\s+và\s+tên|Họ\s+tên)\s+thí\s+sinh\s*[:\s\.…_-]+/gim,
    /^Số\s+báo\s+danh\s*[:\s\.…_-]+/gim,
    /^Lớp\s*[:\s\.…_-]+/gim,
    /^Trang\s+\d+\s*\/\s*\d+/gim,
    /^---\s*(?:HẾT|HET)\s*---/gim,
    /^Cán\s+bộ\s+coi\s+thi\s+không\s+giải\s+thích\s+gì\s+thêm\.?/gim
  ];

  noisePatterns.forEach(pattern => {
    text = text.replace(pattern, "");
  });

  // 2. Chạy bộ tiền xử lý thông minh để chuẩn hóa và tách các câu hỏi bị dính chùm
  text = smartPreprocessExamText(text);

  // 3. Tự động thêm A, B, C, D cho những câu còn lại nếu chưa có tiền tố
  const questionBlocks = splitIntoQuestionBlocks(text.split("\n"));
  const cleanedParts = questionBlocks.map(part => {
    const lines = part.split("\n").map(l => l.trim()).filter(l => l.length > 0);
    if (lines.length < 3) return part;

    const imageLines = lines.filter(l => l.startsWith("[HINHANH:"));
    const textLines = lines.filter(l => !l.startsWith("[HINHANH:"));

    if (textLines.length < 2) return part;

    const qLine = textLines[0];
    const restLines = textLines.slice(1);

    // Kiểm tra xem đã có A., B., C., D. chưa (cho phép \s*)
    const hasAbcd = restLines.some(l => /^(\*|\+)?\s*[A-Fa-f][\.\)\:\/]\s*/.test(l));
    if (hasAbcd) return part;

    // Tách riêng giải thích hoặc dòng đáp án
    const optionLines = [];
    const trailing = [];
    restLines.forEach(l => {
      if (ANSWER_PREFIX_TEST_REGEX.test(l)) {
        trailing.push(l);
      } else {
        optionLines.push(l);
      }
    });

    if (optionLines.length >= 2 && optionLines.length <= 6) {
      const formattedOptions = optionLines.map((opt, idx) => {
        let cleanedOpt = opt.replace(/^[\*\+]\s*/, "");
        cleanedOpt = cleanedOpt.replace(/^[A-Fa-f][\.\)\:\/]\s*/, "");
        cleanedOpt = stripOptionBullet(cleanedOpt);
        const isCorrect = opt.startsWith("*") || opt.startsWith("+") || /\((?:đúng|dung)\)$/i.test(cleanedOpt);
        cleanedOpt = cleanedOpt.replace(/\s*\((?:đúng|dung)\)$/i, "").trim();
        const letter = String.fromCharCode(65 + idx);
        return `${isCorrect ? '*' : ''}${letter}. ${cleanedOpt}`;
      });

      return [qLine, ...imageLines, ...formattedOptions, ...trailing].join("\n");
    }

    return part;
  });

  const result = cleanedParts.join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
  return result ? result + rawText.slice(examText.length) : rawText;
}

// All online tasks use one server-managed profile per operation.
function sharedAiConfig() {
  return typeof QuizCloud === "undefined" ? null : QuizCloud.shared;
}

function aiUnavailableMessage() {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return quizText("Hãy kết nối mạng để dùng AI.");
  return typeof QuizCloud !== "undefined" && QuizCloud.signedIn
    ? quizText("Quản trị viên chưa bật AI chung.")
    : quizText("Đăng nhập bằng Google để dùng AI chung.");
}

function refreshAiProviderUi() {
  const cfg = sharedAiConfig();
  const status = cfg ? cfg.label + " · " + cfg.model + " · " + (cfg.perUser?cfg.perUser+quizText(" lượt/ngày"):quizText("Không giới hạn mỗi người")) : aiUnavailableMessage();
  const hints = {
    "ai-provider-hint": cfg ? status : status + quizText(" Bạn vẫn có thể lọc ngoại tuyến."),
    "ai-gen-provider-hint": cfg ? status : status + quizText(" Bạn vẫn có thể trộn câu từ thư viện."),
    "ai-ocr-hint":
      cfg && !cfg.vision ? quizText("AI chung hiện chỉ nhận văn bản.") : status
  };
  for (const [id, message] of Object.entries(hints)) {
    const field = document.getElementById(id);
    if (field) field.textContent = message;
  }
}

function aiRoute(kind) {
  return {kind, config:{...sharedAiConfig()}};
}

async function askSharedAi(route, parts, signal, onProgress) {
  const {kind, config} = route;
  const failed = message => Object.assign(new Error(message),{sharedAi:true});
  const check = () => {
    signal?.throwIfAborted();
    if (!config.revision) throw failed(aiUnavailableMessage());
    if (sharedAiConfig()?.revision !== config.revision) {
      throw failed(quizText("AI chung đã thay đổi hoặc ngừng hoạt động. Hãy kiểm tra lại trước khi gửi."));
    }
  };
  check();
  if (kind === "ocr" && !config.vision) throw failed(quizText("AI chung hiện chỉ nhận văn bản. Hãy dán nội dung đề vào khung soạn thảo."));
  if (parts.reduce((sum,p)=>sum+(p.text?.length || 0),0) > 48000) {
    throw failed(quizText("Nội dung quá dài cho một lượt AI chung. Hãy chia nhỏ nội dung rồi thử lại."));
  }
  if (kind === "ocr") {
    if (parts.length > 5) throw failed(quizText("AI chung đọc tối đa 4 ảnh mỗi lượt. Hãy chọn ít ảnh hơn."));
    const sizes = parts.filter(p=>p.inlineData).map(p=>p.inlineData.data.length);
    if (sizes.some(n=>n>3400000) || sizes.reduce((a,b)=>a+b,0)>3900000) {
      throw failed(quizText("Ảnh quá lớn cho một lượt AI chung. Hãy giảm kích thước ảnh hoặc gửi ít ảnh hơn."));
    }
  }
  if (!route.approved) {
    const subject = {quiz:quizText("chủ đề và yêu cầu tạo đề"), audit:quizText("nội dung đề, đáp án và lời giải"),
      tutor:quizText("các câu sai, lựa chọn của bạn, đáp án và lời giải"), ocr:quizText("ảnh đề thi bạn đã chọn")}[kind];
    const count = route.batches || 1;
    if (config.perUser && count > config.perUser) throw failed(quizFormat("Đề cần {0} lượt, vượt giới hạn {1} lượt mỗi ngày. Hãy chia nhỏ đề.",count,config.perUser));
    if (!confirm(quizFormat("Gửi {0} qua PDC Quiz đến {1} ({2})?\n\nThao tác này dùng {3} lượt AI. {4}",subject,config.label,config.model,count,config.perUser?quizText("Hạn mức của bạn là ")+config.perUser+quizText(" lượt/ngày."):quizText("Không giới hạn riêng mỗi người.")))) {
      throw Object.assign(failed(quizText("Bạn đã hủy gửi.")),{cancelled:true});
    }
    route.approved = true;
  }
  check();
  onProgress?.(quizText("Đang dùng AI chung…"));
  try {
    const result = await QuizCloud.ask(kind,parts,signal,config.revision);
    check();
    return result;
  } catch (err) {
    signal?.throwIfAborted();
    throw failed(err.message || quizText("Chưa dùng được AI chung. Hãy thử lại sau."));
  }
}

// Nén và tối ưu kích thước ảnh trước khi gửi sang AI (Đảm bảo chạy mượt và siêu nhẹ trên cả điện thoại 4G)
function resizeImageIfNeeded(file, maxDimension = 2000, quality = 0.85) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width <= maxDimension && height <= maxDimension && file.size < 2.5 * 1024 * 1024) {
          const base64Data = e.target.result.split(",")[1];
          resolve({
            mimeType: file.type || "image/jpeg",
            base64: base64Data,
            dataUrl: e.target.result
          });
          return;
        }

        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);

        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        const base64Data = dataUrl.split(",")[1];
        resolve({
          mimeType: "image/jpeg",
          base64: base64Data,
          dataUrl: dataUrl
        });
      };
      img.onerror = () => {
        const base64Data = e.target.result.split(",")[1];
        resolve({
          mimeType: file.type || "image/jpeg",
          base64: base64Data,
          dataUrl: e.target.result
        });
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

function setupAiImageOcr() {
  const fileInput = document.getElementById("input-ai-ocr-files");
  const dropzone = document.getElementById("ocr-dropzone");
  const btnTrigger = document.getElementById("btn-trigger-ocr-file-select");
  const btnAddMore = document.getElementById("btn-ocr-add-more");
  const btnClearAll = document.getElementById("btn-ocr-clear-all");
  const btnRun = document.getElementById("btn-run-ai-ocr");
  const btnQuickOcr = document.getElementById("btn-quick-ocr-upload");

  if (btnQuickOcr) {
    btnQuickOcr.addEventListener("click", () => {
      const tabOcr = document.getElementById("tab-btn-ai-ocr");
      if (tabOcr) tabOcr.click();
      if (fileInput) fileInput.click();
    });
  }

  if (btnTrigger && fileInput) {
    btnTrigger.addEventListener("click", () => fileInput.click());
  }
  if (btnAddMore && fileInput) {
    btnAddMore.addEventListener("click", () => fileInput.click());
  }

  if (btnClearAll) {
    btnClearAll.addEventListener("click", () => {
      cancelDraftTask();
      AppState.ocrImages = [];
      renderOcrThumbnails();
      if (fileInput) fileInput.value = "";
      showToast(quizText("Đã xóa danh sách ảnh đã chọn"), "info");
    });
  }

  if (btnRun) {
    btnRun.addEventListener("click", runAiImageOcr);
  }

  async function handleOcrFiles(files) {
    if (!files || files.length === 0) return;
    const validFiles = Array.from(files).filter(f => f.type.startsWith("image/") || /\.(png|jpe?g|webp|bmp)$/i.test(f.name));
    if (validFiles.length === 0) {
      showToast(quizText("Chọn ảnh PNG, JPG hoặc WebP."), "warning");
      return;
    }

    if (AppState.ocrImages.length + validFiles.length > 4) {
      showToast(quizText("Mỗi lượt đọc tối đa 4 ảnh. Hãy chọn ít ảnh hơn."), "warning");
      return;
    }
    showToast(quizFormat("Đang chuẩn bị ảnh ({0})…",validFiles.length), "info");

    const images = AppState.ocrImages;
    for (const f of validFiles) {
      try {
        const item = await resizeImageIfNeeded(f, 2048, 0.85);
        if (images !== AppState.ocrImages || images.length >= 4) return;
        cancelDraftTask();
        item.name = f.name;
        item.size = f.size;
        AppState.ocrImages.push(item);
      } catch (err) {
        console.error("Error loading image file", f.name, err);
      }
    }

    renderOcrThumbnails();
    if (fileInput) fileInput.value = "";
  }

  if (fileInput) {
    fileInput.addEventListener("change", (e) => {
      handleOcrFiles(e.target.files);
    });
  }

  if (dropzone) {
    ["dragenter", "dragover"].forEach(ev => {
      dropzone.addEventListener(ev, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.add("dragover");
      });
    });

    ["dragleave", "drop"].forEach(ev => {
      dropzone.addEventListener(ev, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.remove("dragover");
      });
    });

    dropzone.addEventListener("drop", (e) => {
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        handleOcrFiles(e.dataTransfer.files);
      }
    });

    dropzone.addEventListener("click", (e) => {
      if (e.target.closest("button") || e.target.closest("a") || e.target.closest("input")) return;
      if (fileInput) fileInput.click();
    });
  }
}

function renderOcrThumbnails() {
  const container = document.getElementById("ocr-selected-images-container");
  const grid = document.getElementById("ocr-thumbnails-grid");
  const countSpan = document.getElementById("ocr-selected-count");

  if (!container || !grid) return;

  const count = AppState.ocrImages ? AppState.ocrImages.length : 0;
  if (countSpan) countSpan.textContent = count;

  if (count === 0) {
    container.style.display = "none";
    grid.innerHTML = "";
    return;
  }

  container.style.display = "block";
  grid.innerHTML = AppState.ocrImages.map((img, idx) => `
    <div class="ocr-thumb-card" data-index="${idx}">
      <div class="ocr-thumb-img-wrapper">
        <img src="${escapeHtml(img.dataUrl)}" alt="Trang ${idx + 1}" />
        <span class="ocr-thumb-badge">Trang ${idx + 1}</span>
        <button type="button" class="ocr-thumb-btn-remove" onclick="removeOcrImage(${idx})" title="${quizText("Xóa ảnh này")}">×</button>
      </div>
      <div class="ocr-thumb-meta">
        <span class="ocr-thumb-name" title="${escapeHtml(img.name || `Trang ${idx + 1}`)}">${escapeHtml(img.name || `Trang ${idx + 1}`)}</span>
        <span class="ocr-thumb-size">${formatBytes(img.size || 0)}</span>
      </div>
    </div>
  `).join("");
}

function removeOcrImage(index) {
  if (AppState.ocrImages && AppState.ocrImages[index]) {
  cancelDraftTask();
    AppState.ocrImages.splice(index, 1);
    renderOcrThumbnails();
  }
}

async function runAiImageOcr() {
  const route = aiRoute("ocr");
  if (!route.config.revision) {
    showToast(aiUnavailableMessage(), "warning");
    return;
  }

  if (!AppState.ocrImages || AppState.ocrImages.length === 0) {
    showToast(quizText("Chọn hoặc kéo thả ít nhất một ảnh đề thi."), "warning");
    return;
  }

  const btnRun = document.getElementById("btn-run-ai-ocr");
  const origBtnHtml = btnRun ? btnRun.innerHTML : "";
  const task = beginDraftTask(() => {
    if (btnRun) {
      btnRun.disabled = false;
      btnRun.innerHTML = origBtnHtml;
    }
  });
  if (btnRun) {
    btnRun.disabled = true;
    btnRun.innerHTML = `<span class="spinner" style="display:inline-block; width:18px; height:18px; border:2px solid currentColor; border-top-color:transparent; border-radius:50%; animation:spin 0.8s linear infinite; margin-right:8px; vertical-align:middle;"></span> ${quizFormat("AI đang đọc ảnh ({0})…",AppState.ocrImages.length)}`;
  }

  const detectMarked = document.getElementById("ocr-opt-detect-marked") ? document.getElementById("ocr-opt-detect-marked").checked : true;
  const autoSolve = document.getElementById("ocr-opt-auto-solve") ? document.getElementById("ocr-opt-auto-solve").checked : true;
  const fixSpelling = document.getElementById("ocr-opt-fix-spelling") ? document.getElementById("ocr-opt-fix-spelling").checked : true;

  try {
    const parts = [];

    let promptInstruction = `Bạn là chuyên gia số hóa đề thi và thị giác máy tính hàng đầu cho tiếng Việt (Multimodal OCR & Exam Parser).
Dưới đây là ${AppState.ocrImages.length} hình ảnh chứa các trang đề thi trắc nghiệm tiếng Việt (sắp xếp theo thứ tự Trang 1, Trang 2...).
Nhiệm vụ của bạn là: Đọc kỹ từng trang ảnh và trích xuất TOÀN BỘ các câu hỏi trắc nghiệm có trong TẤT CẢ các ảnh, ghép lại thành một bộ đề thi hoàn chỉnh.

QUY TẮC ĐỊNH DẠNG ĐẦU RA BẮT BUỘC:
Xuất ra văn bản theo cấu trúc chuẩn sau cho từng câu hỏi:
Câu 1: [Nội dung câu hỏi đầy đủ]
A. [Nội dung phương án A]
*B. [Nội dung phương án đúng - Đặt dấu * ngay trước chữ cái của phương án đúng (nếu A đúng ghi *A., nếu B đúng ghi *B., nếu C đúng ghi *C., nếu D đúng ghi *D.)]
C. [Nội dung phương án C]
D. [Nội dung phương án D]
Lời giải: [Giải thích ngắn gọn lý do vì sao đáp án đúng]

QUY TẮC PHƯƠNG ÁN & LỜI GIẢI (CỰC KỲ QUAN TRỌNG):
1. Dòng 'Lời giải: ...' BẮT BUỘC NẰM Ở MỘT DÒNG RIÊNG BIỆT ĐỘC LẬP sau phương án cuối cùng.
2. TUYỆT ĐỐI KHÔNG ĐƯỢC viết lời giải lồng vào bên trong nội dung câu trả lời A, B, C, D (ví dụ CẤM viết 'A. Hà Nội (Lời giải: ...)' hay 'D. Cần Thơ Lời giải: ...'). Nội dung mỗi phương án A, B, C, D chỉ chứa câu trả lời thuần túy!
3. Dấu * đặt trước phương án đúng nhất (ví dụ: *A. hoặc *B. hoặc *C. hoặc *D.).`;

    if (detectMarked) {
      promptInstruction += `\n4. NHẬN DIỆN ĐÁP ÁN ĐÃ KHOANH: Nếu trên hình ảnh câu hỏi có phương án được khoanh tròn bằng bút chì/bút bi, gạch chân hoặc in đậm, hãy nhận diện đó là đáp án đúng và đặt dấu * ngay trước chữ cái đó (ví dụ: *A. hoặc *B.).`;
    }

    if (autoSolve) {
      promptInstruction += `\n5. TỰ ĐỘNG GIẢI ĐỀ: Với những câu hỏi mà người làm chưa khoanh hoặc chưa đánh dấu đáp án trên ảnh, bạn hãy tự suy luận, phân tích và chọn đáp án chính xác nhất bằng cách đặt dấu * trước phương án đó, kèm lời giải ngắn gọn ở dòng 'Lời giải:'.`;
    } else {
      promptInstruction += `\n5. Với câu chưa có đáp án, giữ nguyên trạng thái không đặt dấu *.`;
    }

    if (fixSpelling) {
      promptInstruction += `\n6. SỬA CHÍNH TẢ & CHUẨN HÓA: Tự động sửa các lỗi nhòe chữ, dãn chữ do ảnh chụp (vd: 'dư ới đây' -> 'dưới đây', 'đáp á n' -> 'đáp án'). Giữ nguyên các ký hiệu toán học hoặc công thức.`;
    }

    promptInstruction += `\n7. BẢO TOÀN THỨ TỰ: Đánh số câu tăng dần liên tục từ Câu 1, Câu 2... theo thứ tự xuất hiện từ trang ảnh đầu tiên đến trang ảnh cuối cùng. Tuyệt đối không bỏ sót câu hỏi nào.
8. CHỈ TRẢ VỀ NỘI DUNG ĐỀ THI theo đúng cấu trúc trên. Không thêm lời chào, không thêm markdown code block \`\`\`.`;

    parts.push({ text: promptInstruction });

    for (let i = 0; i < AppState.ocrImages.length; i++) {
      const imgItem = AppState.ocrImages[i];
      parts.push({
        inlineData: {
          mimeType: imgItem.mimeType || "image/jpeg",
          data: imgItem.base64
        }
      });
    }

    const extractedText = await askSharedAi(route, parts, task.signal, (statusMsg) => {
      if (btnRun && task.current()) {
        btnRun.textContent = statusMsg;
      }
    });
    if (!task.current()) return;
    if (!extractedText || !extractedText.trim()) {
      throw new Error(quizText("AI chưa đọc được đề. Hãy chọn ảnh rõ hơn."));
    }

    let cleanText = extractedText.trim();
    if (cleanText.startsWith("```")) {
      cleanText = cleanText.replace(/^```[a-z]*\s*\n/i, "").replace(/\n```$/g, "").trim();
    }

    const smartTextarea = document.getElementById("smart-text-input");
    if (smartTextarea) {
      smartTextarea.value = cleanText;
    }

    const titleInput = document.getElementById("input-quiz-title");
    if (titleInput && !titleInput.value.trim()) {
      titleInput.value = quizFormat("Đề từ ảnh ({0} trang) · {1}",AppState.ocrImages.length,new Date().toLocaleDateString(QuizLocale.tag));
    }

    if (typeof updateSmartParsePreview === "function") {
      updateSmartParsePreview();
    }

    const tabPasteBtn = document.querySelector('.creator-tab[data-tab="tab-smart-paste"]');
    if (tabPasteBtn) {
      tabPasteBtn.click();
    } else {
      document.querySelectorAll(".creator-tab[data-tab]").forEach(t => t.classList.remove("active"));
      document.querySelectorAll(".tab-pane").forEach(p => p.style.display = "none");
      const pastePane = document.getElementById("tab-smart-paste");
      if (pastePane) pastePane.style.display = "block";
    }

    const parsed = parseRawQuestions(cleanText);
    const count = parsed && parsed.questions ? parsed.questions.length : 0;
    showToast(quizFormat("Đã nhận diện {0} câu từ {1} ảnh.",count,AppState.ocrImages.length), "success");

  } catch (err) {
    if (!task.current()) return;
    if (err.cancelled) return;
    showToast(aiFeedback(err, quizText("Không đọc được ảnh. Hãy chọn ảnh rõ hơn hoặc thử lại.")), "danger");
  } finally {
    task.finish();
  }
}

async function enhanceQuizText(rawText, taskType = "audit-correct", signal) {
  const route = aiRoute("audit");
  const loadingTitle = document.getElementById("ai-loading-title");
  const loadingSub = document.getElementById("ai-loading-sub");

  let promptInstruction = "";
  if (taskType === "fix-spelling-only") {
    promptInstruction = `Bạn là một chuyên gia hiệu đính, biên tập ngôn ngữ tiếng Việt và làm đẹp văn bản đề thi trắc nghiệm.
Nhiệm vụ của bạn là: TỰ ĐỘNG SỬA TẤT CẢ CÁC LỖI CHÍNH TẢ, NGỮ PHÁP, LỖI FONT, DÃN CHỮ, NỐI TỪ BỊ TÁCH, WATERMARK TRONG ĐỀ THI.

ĐIỀU KIỆN TIÊN QUYẾT & BẮT BUỘC (TUYỆT ĐỐI TUÂN THỦ):
1. TUYỆT ĐỐI KHÔNG ĐƯỢC THAY ĐỔI ĐÁP ÁN ĐÚNG!
   - Đáp án đúng của người dùng đang được đánh dấu bằng dấu * trước phương án nào (hoặc trong dòng Đáp án: ...), BẮT BUỘC GIỮ NGUYÊN 100% PHƯƠNG ÁN ĐÓ!
   - Tuyệt đối KHÔNG tự ý đổi đáp án đúng từ A sang B hay C, D. Bất kể đáp án gốc như thế nào, bạn CHỈ ĐƯỢC SỬA CHÍNH TẢ từ ngữ, câu chữ, KHÔNG can thiệp vào sự lựa chọn đáp án.
   - Nếu câu nào chưa có đáp án đánh dấu, hãy giữ nguyên trạng thái chưa đánh dấu, không tự ý đoán đáp án.
2. SỬA CÁC LỖI VĂN BẢN VÀ CHÍNH TẢ:
   - Sửa các từ tiếng Việt bị dãn chữ hoặc tách rời do lỗi quét OCR / PDF (vd: "đơ n" -> "đơn", "tươ ng tựnhư" -> "tương tự như", "đ ápán" -> "đáp án", "đ úng" -> "đúng", "củ a" -> "của", "máy ch ủứng dụng" -> "máy chủ ứng dụng", "dưới đ ây" -> "dưới đây").
   - Gỡ bỏ hoàn toàn mọi watermark rác lẫn vào câu chữ và số trang.
   - Sửa các lỗi lặp từ/lặp tiêu đề (vd: "Kiểu String là:Kiểu String là:" -> "Kiểu String là:").
   - Chuẩn hóa khoảng trắng, dấu câu (., ?, :, !) sát chữ phía trước và cách chữ phía sau đúng chuẩn ngữ pháp tiếng Việt.
   - Chuẩn hóa cú pháp code nếu có dòng code bị lỗi ngắt dòng ngoặc kép do copy-paste.
3. BẢO TOÀN THẺ HÌNH ẢNH:
   - Giữ nguyên các thẻ [HINHANH_GOC_0], [HINHANH_GOC_1]... đúng vị trí.
4. ĐỊNH DẠNG ĐẦU RA (PDC Quiz):
Câu 1: [Nội dung câu hỏi đã sửa chính tả]
*A. [Phương án đúng gốc được giữ nguyên vị trí dấu *, chỉ sửa chính tả câu chữ]
B. [Phương án đã sửa chính tả]
C. [Phương án đã sửa chính tả]
D. [Phương án đã sửa chính tả]
[Nếu có sẵn dòng Giải thích: ... thì sửa chính tả giải thích, nếu không có thì không tự bịa ra]

(Chỉ xuất kết quả theo định dạng trên, không thêm bất kỳ lời chào nào khác)`;
  } else if (taskType === "audit-correct") {
    promptInstruction = `Bạn là một chuyên gia giáo dục và thẩm định đề thi trắc nghiệm hàng đầu.
Nhiệm vụ của bạn là RÀ SOÁT CHUYÊN MÔN VÀ SỬA TẤT CẢ CÁC CÂU BỊ SAI ĐÁP ÁN trong đề thi sau.

YÊU CẦU BẮT BUỘC:
1. VỚI MỖI CÂU HỎI:
   - Thẩm định tính chính xác của nội dung câu hỏi và 4 phương án A, B, C, D theo kiến thức khoa học chuẩn.
   - Kiểm tra xem đáp án hiện tại đang được đánh dấu (dấu * trước phương án hoặc trong dòng Đáp án) có CHÍNH XÁC không.
   - NẾU ĐÁP ÁN ĐANG BỊ SAI: Bỏ dấu * ở phương án sai, ĐẶT DẤU * TRƯỚC PHƯƠNG ÁN ĐÚNG THỰC SỰ!
   - NẾU CÂU HỎI CHƯA CÓ ĐÁP ÁN: Tìm phương án đúng nhất và thêm dấu * vào trước phương án đó.
   - NẾU CÂU HỎI THIẾU PHƯƠNG ÁN: Tự động bổ sung đủ 4 phương án A, B, C, D chuẩn xác và đánh dấu * đáp án đúng.
2. PHẦN GIẢI THÍCH:
   - Bắt buộc viết dòng "Giải thích: [Lý giải chi tiết]" cho từng câu.
   - ĐẶC BIỆT: Nếu bạn phát hiện và sửa một câu bị sai đáp án gốc, hãy mở đầu phần giải thích bằng:
     "⚠️ [ĐÃ ĐÍNH CHÍNH]: Đáp án gốc bị sai. Đã sửa sang đáp án đúng là [chữ cái] vì [lý do chi tiết]..."
3. BẢO TOÀN THẺ HÌNH ẢNH:
   - Nếu câu hỏi có thẻ hình ảnh dạng [HINHANH_GOC_0], [HINHANH_GOC_1]..., bạn BẮT BUỘC giữ nguyên thẻ đó đúng vị trí dưới câu hỏi.
4. ĐỊNH DẠNG ĐẦU RA (PDC Quiz):
Câu 1: [Nội dung câu hỏi]
*A. [Phương án đúng có dấu *]
B. [Phương án]
C. [Phương án]
D. [Phương án]
Giải thích: [Lời giải chi tiết hoặc đính chính]

(Chỉ xuất kết quả theo định dạng trên, không thêm bất kỳ lời chào nào khác)`;
  } else if (taskType === "full-solve") {
    promptInstruction = `Bạn là chuyên gia sư phạm trắc nghiệm. Hãy xử lý văn bản đề thi sau:
1. Lọc bỏ thông tin rác của trường, lớp, tiêu đề thi, số trang.
2. Với mọi câu hỏi, nếu chưa có A, B, C, D thì hãy tự động gắn A, B, C, D. Nếu câu hỏi bị thiếu đáp án hoặc câu tự luận, hãy tự động tạo ra 4 phương án trắc nghiệm A, B, C, D hợp lý.
3. Xác định đáp án chính xác và đánh dấu * trước chữ cái đáp án đúng (ví dụ: *A. hoặc *B.).
4. Viết phần Giải thích: ... chi tiết cho từng câu hỏi.
5. Nếu câu hỏi có thẻ [HINHANH_GOC_X], hãy giữ nguyên đúng vị trí.
Xuất định dạng chuẩn PDC Quiz:
Câu 1: [Câu hỏi]
*A. [Đáp án đúng có dấu *]
B. [Đáp án]
C. [Đáp án]
D. [Đáp án]
Giải thích: [Lời giải chi tiết]

(Chỉ xuất kết quả theo định dạng trên, không thêm bất kỳ văn bản chào hỏi nào khác)`;
  } else if (taskType === "add-options") {
    promptInstruction = `Hãy tự động viết 4 phương án A, B, C, D cho các câu hỏi sau, đánh dấu * trước đáp án đúng và viết giải thích. Giữ nguyên các thẻ [HINHANH_GOC_X]. Xuất định dạng chuẩn: Câu X: ... A. ... B. ... C. ... D. ... Giải thích: ...`;
  } else {
    promptInstruction = `Giữ nguyên nội dung câu hỏi và các phương án, xác định đáp án đúng (đánh dấu *) và viết thêm dòng Giải thích: ... cho từng câu hỏi. Giữ nguyên các thẻ [HINHANH_GOC_X].`;
  }

  // Tạm ẩn các chuỗi ảnh Base64 cực lớn để tránh làm nổ dung lượng request (hàng triệu ký tự)
  const imageMap = new Map();
  let imgCounter = 0;
  const textWithoutHugeImages = rawText.replace(/\[HINHANH:(data:image\/[^\]]+)\]/gi, (match, dataUri) => {
    const token = `[HINHANH_GOC_${imgCounter++}]`;
    imageMap.set(token, match);
    return token;
  });

  const rawLines = textWithoutHugeImages.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const blocks = splitIntoQuestionBlocks(rawLines);

  let enhancedOutput = "";

  // Với đề thi ngắn (<= 15 câu), gửi 1 lần xử lý nhanh chóng
  if (blocks.length <= 15) {
    const fullPrompt = `${promptInstruction}\n\nNỘI DUNG ĐỀ THI:\n${textWithoutHugeImages}`;
    enhancedOutput = await askSharedAi(route, [{text:fullPrompt}], signal, (statusMsg) => {
      if (loadingSub) loadingSub.textContent = statusMsg;
    });
  } else {
    // Với đề thi dài (ví dụ 30, 50, 100 câu), xử lý chia đợt 12 câu để bảo toàn chất lượng và tránh quá tải token
    const batchSize = 12;
    const totalBatches = Math.ceil(blocks.length / batchSize);
    route.batches = totalBatches;
    const enhancedChunks = [];

    for (let b = 0; b < totalBatches; b++) {
      signal?.throwIfAborted();
      const chunkBlocks = blocks.slice(b * batchSize, (b + 1) * batchSize);
      const chunkText = chunkBlocks.join("\n\n");
      const progressMsg = quizFormat("Đang xử lý phần {0}/{1} (câu {2}–{3})…",b + 1,totalBatches,b * batchSize + 1,Math.min((b + 1) * batchSize, blocks.length));

      if (loadingTitle) loadingTitle.textContent = quizText("AI đang kiểm tra và giải đề…");
      if (loadingSub) loadingSub.textContent = progressMsg;

      const chunkPrompt = `${promptInstruction}\n\nNỘI DUNG ĐỀ THI (ĐỢT ${b + 1}/${totalBatches}):\n${chunkText}`;
      const resultChunk = await askSharedAi(route, [{text:chunkPrompt}], signal, (statusMsg) => {
        if (loadingSub) loadingSub.textContent = `${progressMsg} (${statusMsg})`;
      });
      enhancedChunks.push(resultChunk.trim());

      if (b < totalBatches - 1) {
        await new Promise(r => setTimeout(r, 350));
      }
    }
    enhancedOutput = enhancedChunks.join("\n\n\n");
  }

  // Khôi phục lại toàn bộ ảnh Base64 gốc nguyên vẹn vào các câu hỏi
  let finalText = enhancedOutput;
  for (const [token, originalTag] of imageMap.entries()) {
    finalText = finalText.replaceAll(token, originalTag);
  }

  return finalText;
}

// Bộ rà soát và sửa lỗi đề thi Offline (miễn phí, không cần kết nối mạng hoặc Key)
function offlineAuditAndFixExam(rawText) {
  const cleanedText = aiFilterAndCleanExam(rawText) || rawText;
  const { questions } = parseRawQuestions(cleanedText);
  let missingAnswers = 0;
  let multiAnswers = 0;
  let fixed = 0;

  // Dùng cùng cách nhận diện đáp án với phần xem trước. Nếu thiếu hoặc có
  // nhiều đáp án thì giữ nguyên dữ liệu để người dùng chọn trong bảng duyệt.
  const { text: examText } = splitAnswerKeySection(cleanedText || "");
  const blocks = splitIntoQuestionBlocks(examText.split("\n"));
  questions.forEach((q, i) => {
    if (q.hasConflictingAnswers) {
      multiAnswers++;
    } else if (!q.hasValidAnswer) {
      missingAnswers++;
    } else if (blocks.length === questions.length) {
      // Chỉ thêm dấu * cho đáp án đã xác định được từ đề gốc.
      const letter = String.fromCharCode(65 + q.correctIndex);
      const lines = blocks[i].split("\n");
      const optionIndex = lines.findIndex(line => line.startsWith(letter + ". "));
      if (optionIndex !== -1) {
        lines[optionIndex] = "*" + lines[optionIndex];
        blocks[i] = lines.join("\n");
        fixed++;
      }
    }
  });

  return {
    cleanedText: fixed ? blocks.join("\n\n").replace(/\n{3,}/g, "\n\n").trim() + cleanedText.slice(examText.length) : cleanedText,
    stats: { total: questions.length, fixed, missingAnswers, multiAnswers }
  };
}

// =============================================================================
// AI AUDIT DIFF REVIEW ENGINE (MỤC RIÊNG CÁC CÂU HỎI AI VỪA SỬA ĐÁP ÁN)
// =============================================================================

let currentAiAuditChanges = [];
let lastAuditSnapshot = null;

function isQuestionMatch(t1, t2) {
  if (!t1 || !t2) return false;
  if (t1 === t2) return true;
  const c1 = t1.toLowerCase().replace(/[^a-z0-9à-ỹ]/gi, "").slice(0, 45);
  const c2 = t2.toLowerCase().replace(/[^a-z0-9à-ỹ]/gi, "").slice(0, 45);
  return c1.length > 5 && c2.length > 5 && (c1.includes(c2) || c2.includes(c1));
}

function detectAiAuditChanges(oldText, newText) {
  if (!oldText || !newText) return [];

  const oldParsed = parseRawQuestions(oldText);
  const newParsed = parseRawQuestions(newText);

  const oldQuestions = oldParsed.questions || [];
  const newQuestions = newParsed.questions || [];

  const changes = [];

  newQuestions.forEach((newQ, idx) => {
    let oldQ = oldQuestions[idx];
    if (!oldQ || (oldQ.text && newQ.text && !isQuestionMatch(oldQ.text, newQ.text))) {
      const match = oldQuestions.find(q => isQuestionMatch(q.text, newQ.text));
      if (match) oldQ = match;
    }

    const oldHasValid = !!(oldQ && oldQ.hasValidAnswer && oldQ.correctIndex >= 0);
    const newHasValid = !!(newQ.hasValidAnswer && newQ.correctIndex >= 0);

    const oldLetter = oldHasValid ? String.fromCharCode(65 + oldQ.correctIndex) : null;
    const newLetter = newHasValid ? String.fromCharCode(65 + newQ.correctIndex) : null;

    const oldAnswerText = (oldHasValid && oldQ.options[oldQ.correctIndex]) ? oldQ.options[oldQ.correctIndex] : "";
    const newAnswerText = (newHasValid && newQ.options[newQ.correctIndex]) ? newQ.options[newQ.correctIndex] : "";

    let isChanged = false;
    let changeType = "MODIFIED";
    let changeReason = "";

    // Các câu chưa xác định được đáp án cũng cần có trong bảng duyệt.
    if (!newHasValid) {
      isChanged = true;
      changeType = newQ.hasConflictingAnswers ? "ANSWER_CONFLICT" : "ANSWER_MISSING";
      changeReason = newQ.hasConflictingAnswers ? quizText("Có nhiều đáp án mâu thuẫn") : quizText("Chưa có đáp án hợp lệ");
    }
    else if (oldHasValid && oldLetter !== newLetter) {
      isChanged = true;
      changeType = "ANSWER_CHANGED";
      changeReason = quizFormat("Đổi đáp án từ {0} sang {1}",oldLetter,newLetter);
    }
    // 2. Trước đó chưa có đáp án, AI đã bổ sung
    else if (!oldHasValid && newHasValid) {
      isChanged = true;
      changeType = "ANSWER_ADDED";
      changeReason = quizFormat("Bổ sung đáp án đúng: {0}",newLetter);
    }
    // 3. Giải thích có đánh dấu đính chính từ AI
    else if (newQ.explanation && (newQ.explanation.includes("[ĐÃ ĐÍNH CHÍNH]") || newQ.explanation.includes("[ĐÃ SỬA]") || newQ.explanation.includes("[CẦN SOÁT ĐÁP ÁN]"))) {
      isChanged = true;
      changeType = "EXPLANATION_CORRECTED";
      changeReason = quizText("Đính chính đáp án và giải thích chi tiết");
    }

    if (isChanged) {
      changes.push({
        questionIndex: idx,
        displayNumber: idx + 1,
        questionText: newQ.text,
        images: questionImageSources(newQ.image || newQ.images?.length ? newQ : oldQ || {}),
        oldLetter,
        oldHasConflict: !!oldQ?.hasConflictingAnswers,
        oldAnswerText,
        newLetter,
        newAnswerText,
        oldCorrectIndex: oldQ ? oldQ.correctIndex : -1,
        newCorrectIndex: newQ.correctIndex,
        options: newQ.options || [],
        oldOptions: oldQ ? (oldQ.options || []) : [],
        explanation: newQ.explanation || "",
        changeType,
        changeReason,
        currentSelectedLetter: newLetter
      });
    }
  });

  return changes;
}

function renderAiAuditDiffPanel(changes) {
  const container = document.getElementById("ai-audit-diff-items-container");
  const countBadge = document.getElementById("ai-audit-diff-badge");
  const statCount = document.getElementById("parse-stat-audited-count");
  const btnCount = document.getElementById("btn-toggle-audited-count");

  if (countBadge) countBadge.textContent = quizCount(changes.length);
  if (statCount) statCount.textContent = changes.length;
  if (btnCount) btnCount.textContent = changes.length;

  if (!container) return;

  if (changes.length === 0) {
    container.innerHTML = `<p style="text-align: center; color: var(--text-muted); padding: 1.5rem 0;">${quizText("Không có câu nào thay đổi.")}</p>`;
    return;
  }

  const letters = ["A", "B", "C", "D", "E", "F"];

  container.innerHTML = changes.map(item => {
    const qNum = item.displayNumber;
    const oldLetterDisplay = item.oldLetter || quizText("Chưa có");
    const newLetterDisplay = item.newLetter || quizText("Chưa có");

    let badgeText = quizFormat("Sửa: {0} ➔ {1}",oldLetterDisplay,newLetterDisplay);
    let badgeClass = "badge-warning";
    if (item.changeType === "ANSWER_ADDED") {
      badgeText = quizFormat("+ Bổ sung: {0}",newLetterDisplay);
      badgeClass = "badge-success";
    } else if (!item.newLetter) {
      badgeText = item.changeReason;
    }

    const availableOptions = (item.options && item.options.length > 0)
      ? item.options
      : ((item.oldOptions && item.oldOptions.length > 0) ? item.oldOptions : ["", "", "", ""]);

    const optionButtonsHtml = availableOptions.map((opt, oIdx) => {
      const letter = letters[oIdx] || String.fromCharCode(65 + oIdx);
      const isActive = item.currentSelectedLetter === letter;
      return `
        <button type="button" class="diff-opt-btn ${isActive ? 'active' : ''}" data-letter="${letter}" onclick="setAuditedQuestionAnswer(${item.questionIndex}, '${letter}')" title="${letter}. ${escapeHtml(opt)}">
          ${letter}
        </button>
      `;
    }).join("");

    return `
      <div class="ai-audit-diff-card" data-q-idx="${item.questionIndex}">
        <div class="ai-audit-diff-card-header">
          <div class="ai-audit-diff-q-title">
            <span style="color: var(--primary);">${quizText("Câu ")}${qNum}:</span> ${escapeHtml(item.questionText)}
          </div>
          <span class="badge ${badgeClass}" style="font-weight: 700; flex-shrink: 0;">${badgeText}</span>
        </div>

        ${renderPreviewImages(item, qNum)}

        <div class="ai-audit-diff-comparison-grid">
          <!-- Cột Đáp Án Ban Đầu -->
          <div class="diff-box old-answer">
            <div class="diff-box-label">
              <span>${quizText("Đáp án gốc:")}</span>
            </div>
            <div class="diff-box-content">
              ${item.oldLetter ? `<strong>${item.oldLetter}.</strong> ${escapeHtml(item.oldAnswerText)}` : (item.oldHasConflict ? quizText("Các đáp án gốc mâu thuẫn nhau.") : quizText("Chưa có đáp án."))}
            </div>
            ${item.oldLetter ? `
              <div style="margin-top: 0.35rem;">
                <button type="button" class="btn btn-outline btn-xs" onclick="revertSingleAiQuestion(${item.questionIndex})" title="${quizText("Giữ đáp án gốc")}">
                  ${quizText("↩︎ Giữ lại đáp án gốc (")}${item.oldLetter})
                </button>
              </div>
            ` : ''}
          </div>

          <!-- Cột Đáp Án AI Đã Sửa -->
          <div class="diff-box new-answer">
            <div class="diff-box-label">
              <span>${quizText("Đáp án sau khi rà soát")}</span>
              <span class="badge diff-selected-badge" style="font-size: 0.72rem;">${item.currentSelectedLetter ? quizFormat("✓ Đang chọn ({0})",item.currentSelectedLetter) : quizText("Chưa chọn")}</span>
            </div>
            <div class="diff-box-content">
              ${item.newLetter ? `<strong>${newLetterDisplay}.</strong> ${escapeHtml(item.newAnswerText)}` : availableOptions.map((opt, i) => `<div>${String.fromCharCode(65 + i)}. ${escapeHtml(opt)}</div>`).join("")}
            </div>
          </div>
        </div>

        ${item.explanation ? `
          <div class="diff-explanation-box">
            <strong>${quizText("Giải thích:")}</strong> ${escapeHtml(item.explanation)}
          </div>
        ` : ''}

        <div class="diff-card-footer">
          <div style="font-size: 0.8rem; color: var(--text-muted); display: flex; align-items: center; gap: 0.35rem; flex-wrap: wrap;">
            <span>${quizText("Chọn đáp án")}</span>
            <div class="diff-option-buttons">
              ${optionButtonsHtml}
            </div>
          </div>
          ${!item.oldLetter ? `
            <button type="button" class="btn btn-ghost btn-xs" style="color: var(--danger);" onclick="revertSingleAiQuestion(${item.questionIndex})">
              ${quizText("↩︎ Bỏ chọn đáp án")}
            </button>
          ` : ''}
        </div>
      </div>
    `;
  }).join("");

  renderMathInElementSafe(container);
}

function setAuditedQuestionAnswer(questionIndex, targetLetter) {
  const textarea = document.getElementById("smart-text-input");
  if (!textarea) return;

  // Đưa đáp án cuối đề vào đúng câu trước khi chỉnh để không xóa nhầm
  // cả bảng khi đổi câu cuối, hoặc để lại hai đáp án xung đột.
  const { questions } = parseRawQuestions(textarea.value);
  const { text: rawText } = autoDetectAndApplySeparateAnswers(textarea.value);
  const question = questions[questionIndex];
  const changeItem = currentAiAuditChanges.find(c => c.questionIndex === questionIndex);
  const blocks = splitIntoQuestionBlocks(rawText.split("\n"));
  if (!question || blocks.length !== questions.length ||
      (changeItem && (changeItem.questionText !== question.text ||
        changeItem.options.some((opt, i) => opt !== question.options[i]) ||
        changeItem.options.length !== question.options.length))) {
    showToast(quizText("Nội dung đã thay đổi. Vui lòng rà soát lại trước khi chọn đáp án."), "warning");
    return;
  }

  const letter = targetLetter === null ? null : String(targetLetter).toUpperCase();
  const correctIndex = letter === null ? -1 : letter.charCodeAt(0) - 65;
  if (letter !== null && (!/^[A-H]$/.test(letter) || !question.options[correctIndex])) {
    showToast(quizText("Phương án bạn chọn không có trong câu hỏi."), "warning");
    return;
  }

  // Viết lại riêng câu đang chọn để loại cả dấu *, đáp án nhúng và dòng Key
  // cũ. Giữ nguyên số câu gốc và nội dung các câu khác trong ô nhập.
  const block = blocks[questionIndex];
  const number = block.match(/^\s*(?:Câu|Bài|Question|Part)?\s*(\d+)[.:/\s]/im)?.[1] || questionIndex + 1;
  const replacement = convertQuestionsToSmartText([{
    ...question,
    correctIndex,
    hasValidAnswer: correctIndex !== -1,
    hasConflictingAnswers: false
  }]).replace(/^Câu 1:/, `Câu ${number}:`);
  let offset = 0;
  for (let i = 0; i < questionIndex; i++) {
    offset = rawText.indexOf(blocks[i], offset) + blocks[i].length;
  }
  const start = rawText.indexOf(block, offset);
  const updated = rawText.slice(0, start) + replacement + rawText.slice(start + block.trimEnd().length);
  const parsed = parseRawQuestions(updated);
  const changed = parsed.questions[questionIndex];
  if (start < 0 || parsed.questions.length !== questions.length || !changed ||
      parsed.questions.some((q, i) => i !== questionIndex &&
        (q.correctIndex !== questions[i].correctIndex || q.hasConflictingAnswers !== questions[i].hasConflictingAnswers)) ||
      changed.correctIndex !== correctIndex || changed.hasConflictingAnswers ||
      changed.text !== question.text || changed.options.length !== question.options.length ||
      changed.options.some((opt, i) => opt !== question.options[i])) {
    showToast(quizText("Không thể cập nhật an toàn. Hãy kiểm tra lại câu hỏi và bảng đáp án trong đề."), "warning");
    return;
  }

  textarea.value = updated;
  updateSmartParsePreview();
  if (changeItem) changeItem.currentSelectedLetter = letter;

  const card = document.querySelector(`.ai-audit-diff-card[data-q-idx="${questionIndex}"]`);
  if (card) {
    card.querySelectorAll(".diff-opt-btn").forEach(btn => {
      btn.classList.toggle("active", btn.getAttribute("data-letter") === letter);
    });
    const badge = card.querySelector(".diff-selected-badge");
    if (badge) badge.textContent = letter ? quizFormat("✓ Đang chọn ({0})",letter) : quizText("Chưa chọn");
  }

  showToast(letter ? quizFormat("Đã chọn đáp án {0} cho câu {1}.",letter,questionIndex + 1) : quizFormat("Đã bỏ chọn đáp án câu {0}.",questionIndex + 1), "info");
}

function revertSingleAiQuestion(questionIndex) {
  const item = currentAiAuditChanges.find(c => c.questionIndex === questionIndex);
  if (!item) return;
  setAuditedQuestionAnswer(questionIndex, item.oldLetter);
}

function revertAllAiAudit() {
  if (!lastAuditSnapshot || !lastAuditSnapshot.beforeText) {
    showToast(quizText("Không tìm thấy bản gốc để hoàn tác."), "warning");
    return;
  }
  const textarea = document.getElementById("smart-text-input");
  if (textarea) {
    textarea.value = lastAuditSnapshot.beforeText;
    updateSmartParsePreview();
  }
  const diffPanel = document.getElementById("ai-audit-diff-panel");
  if (diffPanel) diffPanel.style.display = "none";

  const statusBadge = document.getElementById("parse-stat-audited-container");
  const statusBtn = document.getElementById("btn-toggle-audited-panel");
  if (statusBadge) statusBadge.style.display = "none";
  if (statusBtn) statusBtn.style.display = "none";

  currentAiAuditChanges = [];
  showToast(quizText("Đã khôi phục đề trước khi AI kiểm tra."), "info");
}

function acceptAllAiAudit() {
  const textarea = document.getElementById("smart-text-input");
  if (!textarea) return;
  const { questions, skippedCount } = parseRawQuestions(textarea.value);
  const error = validateQuizQuestions(questions);
  if (error || skippedCount) {
    showToast(error || quizFormat("Còn {0} câu chưa đọc được đầy đủ. Hãy kiểm tra lại.",skippedCount), "warning");
    return;
  }
  const diffPanel = document.getElementById("ai-audit-diff-panel");
  if (diffPanel) diffPanel.style.display = "none";
  showToast(quizText("✓ Đã xác nhận các đáp án đang chọn."), "success");
}

function processAndShowAiAuditDiff(beforeText, afterText) {
  const changes = detectAiAuditChanges(beforeText, afterText);
  currentAiAuditChanges = changes;
  lastAuditSnapshot = { beforeText, afterText, changes };

  const diffPanel = document.getElementById("ai-audit-diff-panel");
  const statusBadge = document.getElementById("parse-stat-audited-container");
  const statusBtn = document.getElementById("btn-toggle-audited-panel");

  if (changes.length > 0) {
    renderAiAuditDiffPanel(changes);
    if (diffPanel) {
      diffPanel.style.display = "block";
      setTimeout(() => {
        diffPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 150);
    }
    if (statusBadge) statusBadge.style.display = "flex";
    if (statusBtn) statusBtn.style.display = "inline-flex";

    const pending = changes.filter(item => !item.currentSelectedLetter).length;
    if (pending) {
      showToast(quizFormat("Có {0} câu thiếu đáp án hoặc có đáp án mâu thuẫn. Hãy chọn lại trong bảng duyệt.",pending), "warning");
    } else {
      showToast(quizFormat("Cần duyệt lại {0} câu đã thay đổi.",changes.length), "info");
    }
  } else {
    if (diffPanel) diffPanel.style.display = "none";
    if (statusBadge) statusBadge.style.display = "none";
    if (statusBtn) statusBtn.style.display = "none";

    showToast(quizText("Không phát hiện thay đổi đáp án trong các câu đã đọc được."), "info");
  }
}

function setupAiAuditDiffListeners() {
  const btnTogglePanel = document.getElementById("btn-toggle-audited-panel");
  const btnClosePanel = document.getElementById("btn-close-ai-audit-panel");
  const btnRevertAll = document.getElementById("btn-revert-all-ai-audit");
  const btnAcceptAll = document.getElementById("btn-accept-all-ai-audit");
  const statusAuditedContainer = document.getElementById("parse-stat-audited-container");

  const diffPanel = document.getElementById("ai-audit-diff-panel");

  if (btnTogglePanel && diffPanel) {
    btnTogglePanel.addEventListener("click", () => {
      const isHidden = diffPanel.style.display === "none";
      diffPanel.style.display = isHidden ? "block" : "none";
      if (isHidden) {
        diffPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    });
  }

  if (statusAuditedContainer && diffPanel) {
    statusAuditedContainer.addEventListener("click", () => {
      diffPanel.style.display = "block";
      diffPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  }

  if (btnClosePanel && diffPanel) {
    btnClosePanel.addEventListener("click", () => {
      diffPanel.style.display = "none";
    });
  }

  if (btnRevertAll) {
    btnRevertAll.addEventListener("click", revertAllAiAudit);
  }

  if (btnAcceptAll) {
    btnAcceptAll.addEventListener("click", acceptAllAiAudit);
  }
}
