// =============================================================================
// 8. CREATOR TABS & MANUAL BUILDER
// =============================================================================

let manualQuestionsList = [];
let manualTextSnapshot = null;

// Chỉ tác vụ còn sở hữu bản nháp mới được thay nội dung hoặc điều khiển.
let draftTask = null;

function cancelDraftTask() {
  draftTask?.cancel();
}

function beginDraftTask(cleanup, dialog) {
  cancelDraftTask();
  const input = document.getElementById("smart-text-input");
  const original = input?.value;
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const task = {
    signal: controller?.signal,
    current: () => draftTask === task && input?.value === original &&
      (!dialog || dialog.classList.contains("open")),
    finish() {
      if (draftTask !== task) return;
      draftTask = null;
      dialog?.removeEventListener("input", cancelDraftTask);
      cleanup?.();
    },
    cancel() {
      task.finish();
      controller?.abort();
    }
  };
  draftTask = task;
  dialog?.addEventListener("input", cancelDraftTask);
  return task;
}

// Đặt lại toàn bộ dữ liệu Creator về trạng thái ban đầu sạch sẽ như lúc vừa tải trang
function resetCreatorForm() {
  if (typeof QuizRecovery !== "undefined" && QuizRecovery.edited) QuizRecovery.clear();
  cancelDraftTask();
  wordParagraphDraft = false;
  pdfImageRegistry.clear();
  const titleInput = document.getElementById("input-quiz-title");
  const catInput = document.getElementById("input-quiz-category");
  const timeInput = document.getElementById("input-quiz-time");
  const descInput = document.getElementById("input-quiz-desc");
  const textarea = document.getElementById("smart-text-input");

  if (titleInput) titleInput.value = "";
  if (catInput) catInput.value = QuizLocale.en ? "" : "Chung";
  if (timeInput) timeInput.value = 15;
  if (descInput) descInput.value = "";
  if (textarea) textarea.value = "";

  // Reset file uploader nếu có
  const fileUploader = document.getElementById("file-uploader");
  if (fileUploader) fileUploader.value = "";

  // Reset OCR images
  const ocrInput = document.getElementById("input-ai-ocr-files");
  if (ocrInput) ocrInput.value = "";
  const ocrGallery = document.getElementById("ocr-thumbnails-grid");
  if (ocrGallery) ocrGallery.innerHTML = "";
  const ocrPreviewArea = document.getElementById("ocr-selected-images-container");
  if (ocrPreviewArea) ocrPreviewArea.style.display = "none";
  if (AppState) AppState.ocrImages = [];

  // Reset toàn bộ thông báo và panel "AI vừa sửa đáp án"
  currentAiAuditChanges = [];
  lastAuditSnapshot = null;
  const statAuditedContainer = document.getElementById("parse-stat-audited-container");
  if (statAuditedContainer) statAuditedContainer.style.display = "none";
  const statAuditedCount = document.getElementById("parse-stat-audited-count");
  if (statAuditedCount) statAuditedCount.textContent = "0";

  const btnToggleAudited = document.getElementById("btn-toggle-audited-panel");
  if (btnToggleAudited) btnToggleAudited.style.display = "none";
  const btnToggleAuditedCount = document.getElementById("btn-toggle-audited-count");
  if (btnToggleAuditedCount) btnToggleAuditedCount.textContent = "0";

  const diffPanel = document.getElementById("ai-audit-diff-panel");
  if (diffPanel) diffPanel.style.display = "none";
  const diffItems = document.getElementById("ai-audit-diff-items-container");
  if (diffItems) diffItems.innerHTML = "";
  const diffBadge = document.getElementById("ai-audit-diff-badge");
  if (diffBadge) diffBadge.textContent = quizText("0 câu đã sửa");

  // Reset thống kê số câu đã nhận diện
  const totalEl = document.getElementById("parse-stat-total");
  const validEl = document.getElementById("parse-stat-valid");
  const invalidEl = document.getElementById("parse-stat-invalid");
  const invalidContainer = document.getElementById("parse-stat-invalid-container");
  if (totalEl) totalEl.textContent = "0";
  if (validEl) validEl.textContent = "0";
  if (invalidEl) invalidEl.textContent = "0";
  if (invalidContainer) invalidContainer.style.display = "none";
  if (textarea) renderParseIssues(textarea, []);

  const parsedPreview = document.getElementById("parsed-preview-container");
  if (parsedPreview) {
    parsedPreview.style.display = "none";
    parsedPreview.innerHTML = "";
  }
  const btnToggleParsed = document.getElementById("btn-toggle-parsed-preview");
  if (btnToggleParsed) btnToggleParsed.textContent = quizText("Xem trước câu hỏi");

  // Reset trạng thái chỉnh sửa đề thi
  AppState.currentEditingQuizId = null;
  updateCreatorEditModeUI(false);

  // Reset câu hỏi soạn thủ công
  manualQuestionsList = [];
  manualTextSnapshot = null;
  renderManualQuestions();

  // Reset tab về tab-smart-paste
  document.querySelectorAll(".creator-tab[data-tab]").forEach(t => t.classList.remove("active"));
  const firstTab = document.querySelector('.creator-tab[data-tab="tab-smart-paste"]');
  if (firstTab) firstTab.classList.add("active");
  document.querySelectorAll(".tab-pane").forEach(p => p.style.display = "none");
  const firstPane = document.getElementById("tab-smart-paste");
  if (firstPane) firstPane.style.display = "block";
}

/**
 * Chuyển đổi danh sách câu hỏi dạng Object sang chuỗi văn bản định dạng PDC Quiz Smart Text
 * Giữ nguyên 100% nội dung câu hỏi, hình ảnh [HINHANH:...], các lựa chọn và đáp án đúng (*)
 */
function convertQuestionsToSmartText(questions) {
  if (!Array.isArray(questions) || questions.length === 0) return "";

  return questions.map((q, idx) => {
    const lines = [];

    // Làm sạch tiêu đề câu hỏi để tránh lặp "Câu 1: Câu 1: ..."
    let cleanText = (q.text || "").trim();
    cleanText = cleanText.replace(/^(?:Câu|Bài|Question|Part)\s*\d+[.:/\s]*/i, "").trim();
    lines.push(`Câu ${idx + 1}: ${cleanText}`);

    // Đính kèm các hình ảnh của câu hỏi (nếu có)
    const images = questionImageSources(q);
    images.forEach(img => {
      if (img && typeof img === "string") {
        lines.push(`[HINHANH:${img.trim()}]`);
      }
    });

    // Các lựa chọn phương án
    if (Array.isArray(q.options)) {
      q.options.forEach((opt, optIdx) => {
        const letter = String.fromCharCode(65 + optIdx);
        const cleanOpt = (opt || "").trim();
        const isCorrect = hasValidQuizAnswer(q) && optIdx === q.correctIndex;
        const prefix = isCorrect ? `*${letter}.` : `${letter}.`;
        lines.push(`${prefix} ${cleanOpt}`);
      });
    }

    // Lời giải thích nếu có
    if (q.explanation && typeof q.explanation === "string" && q.explanation.trim()) {
      let cleanExpl = q.explanation.trim();
      cleanExpl = cleanExpl.replace(/^(?:Giải\s*thích|Lời\s*giải|Hướng\s*dẫn|Explanation)[\s\:\-\.]*/i, "").trim();
      lines.push(`Giải thích: ${cleanExpl}`);
    }

    return lines.join("\n");
  }).join("\n\n");
}

/**
 * Cập nhật giao diện Creator giữa 2 chế độ: Tạo Đề Mới hoặc Đang sửa Đề
 */
function updateCreatorEditModeUI(isEditing, quiz = null) {
  const titleEl = document.getElementById("creator-main-title");
  const descEl = document.getElementById("creator-main-desc");
  const badgeEl = document.getElementById("creator-edit-badge");
  const saveBtnText = document.getElementById("btn-save-quiz-text");
  const saveStartBtnText = document.getElementById("btn-save-and-start-quiz-text");
  const saveCopyBtn = document.getElementById("btn-save-as-copy-quiz");

  if (isEditing && quiz) {
    if (titleEl) titleEl.textContent = quizText("Chỉnh sửa đề");
    if (descEl) descEl.textContent = quiz.title;
    if (badgeEl) {
      badgeEl.style.display = "inline-flex";
      badgeEl.textContent = quizFormat("Đang sửa: {0}",quiz.title);
    }
    if (saveBtnText) saveBtnText.textContent = quizText("Lưu");
    if (saveStartBtnText) saveStartBtnText.textContent = quizText("Lưu và làm bài");
    if (saveCopyBtn) saveCopyBtn.style.display = "inline-flex";
  } else {
    if (titleEl) titleEl.textContent = quizText("Tạo đề mới");
    if (descEl) descEl.textContent = quizText("Chọn cách nhập câu hỏi.");
    if (badgeEl) badgeEl.style.display = "none";
    if (saveBtnText) saveBtnText.textContent = quizText("Lưu đề");
    if (saveStartBtnText) saveStartBtnText.textContent = quizText("Lưu và làm bài");
    if (saveCopyBtn) saveCopyBtn.style.display = "none";
  }
}

/**
 * Mở giao diện tạo đề mới hoàn toàn
 */
function openCreator(editQuiz = null) {
  if (editQuiz) {
    const qId = typeof editQuiz === "object" ? editQuiz.id : editQuiz;
    openEditQuiz(qId);
    return;
  }
  switchView("view-creator");
  resetCreatorForm();
  updateSmartParsePreview();
}

let editQuizQuestionsList = [];
// null khi sửa bằng thẻ. Giữ nguyên dữ liệu gốc nếu người dùng chỉ xem văn bản.
let editRawSnapshot = null;

function resetEditQuiz() {
  AppState.currentEditingQuizId = null;
  editQuizQuestionsList = [];
  editRawSnapshot = null;
  const textarea = document.getElementById("edit-quiz-raw-text");
  const container = document.getElementById("edit-questions-container");
  if (textarea) textarea.value = "";
  if (container) container.innerHTML = "";
}

/**
 * Mở giao diện chuyên biệt ĐỘC LẬP để chỉnh sửa bộ đề thi đã có
 */
function openEditQuiz(quizId, event = null) {
  if (event) {
    event.stopPropagation();
  }
  const quiz = AppState.quizzes.find(q => String(q.id) === String(quizId));
  if (!quiz) {
    showToast(quizText("Không tìm thấy đề cần sửa."), "danger");
    return;
  }

  // 1. Lưu lại ID đang chỉnh sửa
  resetEditQuiz();
  AppState.currentEditingQuizId = quiz.id;

  // 2. Chuyển sang View Chuyên Biệt Edit Quiz
  switchView("view-edit-quiz");

  // 3. Điền thông tin metadata bộ đề
  const titleInput = document.getElementById("edit-quiz-title");
  const catInput = document.getElementById("edit-quiz-category");
  const timeInput = document.getElementById("edit-quiz-time");
  const descInput = document.getElementById("edit-quiz-desc");

  if (titleInput) titleInput.value = quiz.title || "";
  if (catInput) catInput.value = quiz.category || "Chung";
  if (timeInput) timeInput.value = quiz.timeLimit || 15;
  if (descInput) descInput.value = quiz.description || "";

  // 4. Tách bản nháp khỏi đề gốc, kể cả các mảng sẽ chỉnh sửa.
  const questions = Array.isArray(quiz.questions) ? quiz.questions : [];
  editQuizQuestionsList = questions.map(original => {
    const q = { ...original };
    q.text = String(q.text ?? "");
    q.options = Array.isArray(q.options) && q.options.length
      ? q.options.map(option => String(option ?? ""))
      : ["", "", "", ""];
    q.hasValidAnswer = hasValidQuizAnswer(q);
    if (!q.hasValidAnswer) q.correctIndex = -1;
    if (q.options.length === 1) q.options.push("");
    if (typeof q.explanation !== "string") q.explanation = "";
    if (Array.isArray(q.images) && q.images.length) {
      q.images = [...q.images];
      q.image = q.images[0];
    }
    return q;
  });

  // 5. Mở danh sách thẻ. Chỉ tạo văn bản khi người dùng chuyển tab.
  renderEditQuestionsList();
  switchEditQuizTab("edit-tab-cards");

  playSound("click");
}

function switchEditQuizTab(tabId) {
  const showText = tabId === "edit-tab-text";
  if (showText) {
    // Bấm lại tab đang mở không được ghi đè phần văn bản đang sửa.
    if (editRawSnapshot !== null) return true;
    const textarea = document.getElementById("edit-quiz-raw-text");
    if (!textarea) return false;
    textarea.value = convertQuestionsToSmartText(editQuizQuestionsList);
    editRawSnapshot = textarea.value;
    renderParseIssues(textarea, parseRawQuestions(textarea.value, false).issues);
  } else if (editRawSnapshot !== null) {
    const questions = readEditedQuestions();
    if (!questions) return false;
    editRawSnapshot = null;
    if (questions !== editQuizQuestionsList) {
      editQuizQuestionsList = questions;
      renderEditQuestionsList();
    }
  }

  document.querySelectorAll(".edit-mode-tabs .creator-tab").forEach(btn => {
    if (btn.getAttribute("data-edit-tab") === tabId) {
      btn.classList.add("active");
    } else {
      btn.classList.remove("active");
    }
  });

  const paneCards = document.getElementById("edit-tab-cards");
  const paneText = document.getElementById("edit-tab-text");

  if (paneCards) paneCards.style.display = showText ? "none" : "block";
  if (paneText) paneText.style.display = showText ? "block" : "none";
  return true;
}

function questionImageSources(question) {
  return Array.isArray(question.images) && question.images.length
    ? question.images
    : (question.image ? [question.image] : []);
}

function getQuestionImages(question) {
  return questionImageSources(question).filter(isQuizImageUri);
}

function renderCreatorImages(question, idx, mode) {
  return questionImageSources(question).map((src, imageIdx) => {
    const label = quizFormat("Ảnh {0} của câu {1}",imageIdx + 1,idx + 1);
    const image = isQuizImageUri(src)
      ? `<img src="${escapeHtml(src)}" alt="${label}" loading="lazy" style="max-height: 90px; max-width: min(160px, 100%); border-radius: var(--radius-sm); border: 1px solid var(--border-subtle); object-fit: contain;">`
      : `<span>${quizFormat("Không hiển thị được hình này ({0}).",label)}</span>`;
    return `
      <div style="margin: 0.65rem 0; display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem;">
        ${image}
        <button type="button" class="btn btn-outline-danger btn-sm" data-remove-image="${mode}" data-question="${idx}" data-picture="${imageIdx}" aria-label="${quizText("Gỡ ")}${label}">${quizText("Gỡ ảnh")}</button>
      </div>
    `;
  }).join("");
}

function removeQuestionImage(question, index) {
  if (!question) return false;
  const images = questionImageSources(question);
  if (!Number.isInteger(index) || index < 0 || index >= images.length) return false;
  question.images = images.filter((_, i) => i !== index);
  question.image = question.images[0] || null;
  return true;
}

function bindImageRemoval(container, remove) {
  container.querySelectorAll?.("button[data-remove-image]").forEach(button => {
    button.addEventListener("click", () => {
      const q = Number(button.dataset.question), i = Number(button.dataset.picture);
      remove(q, i);
      const remaining = container.querySelectorAll(`button[data-remove-image][data-question="${q}"]`);
      const card = container.children[q];
      (remaining[i] || remaining[i - 1] || card?.querySelector("textarea, input[type=text]"))?.focus();
    });
  });
}

function renderEditQuestionsList() {
  const container = document.getElementById("edit-questions-container");
  const badgeCount = document.getElementById("edit-quiz-badge-count");
  const summaryText = document.getElementById("edit-questions-summary-text");

  if (badgeCount) badgeCount.textContent = quizCount(editQuizQuestionsList.length);
  if (summaryText) summaryText.textContent = quizFormat("Câu hỏi ({0})",editQuizQuestionsList.length);

  if (!container) return;

  if (editQuizQuestionsList.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 2.5rem 1rem; color: var(--text-muted); background: var(--bg-muted); border-radius: var(--radius-lg); border: 2px dashed var(--border-subtle);">
        <div style="font-size: 2rem; margin-bottom: 0.5rem;">✎</div>
        <p style="font-weight: 600; margin-bottom: 0.75rem;">${quizText("Đề này chưa có câu hỏi.")}</p>
        <button type="button" class="btn btn-secondary btn-sm" onclick="addNewEditQuestion()">
          ${quizText("+ Thêm câu hỏi đầu tiên")}
        </button>
      </div>
    `;
    return;
  }

  container.innerHTML = editQuizQuestionsList.map((q, idx) => {
    const optionsHtml = (q.options || []).map((opt, optIdx) => {
      const letter = String.fromCharCode(65 + optIdx);
      const isCorrect = (optIdx === q.correctIndex);
      return `
        <div class="edit-opt-row ${isCorrect ? 'correct' : ''}" id="edit-opt-row-${idx}-${optIdx}">
          <label class="edit-opt-radio-label" title="${quizFormat("Chọn {0} làm đáp án đúng",letter)}">
            <input type="radio" name="edit-correct-${idx}" value="${optIdx}" ${isCorrect ? 'checked' : ''} onchange="setEditQuestionCorrect(${idx}, ${optIdx})">
            <span>${letter}.</span>
          </label>
          <input type="text" class="form-input edit-opt-input" value="${escapeHtml(opt || '')}" placeholder="${quizFormat("Nội dung phương án {0}…",letter)}" oninput="updateEditOptionText(${idx}, ${optIdx}, this.value)">
        </div>
      `;
    }).join("");

    return `
      <div class="edit-question-card" id="edit-q-card-${idx}">
        <div class="edit-q-header">
          <div class="edit-q-number">
            <span>${quizText("Câu ")}${idx + 1}</span>
          </div>
          <div class="edit-q-actions">
            ${idx > 0 ? `<button type="button" class="btn btn-ghost btn-sm" style="padding: 0.25rem 0.45rem;" onclick="moveEditQuestion(${idx}, -1)" title="${quizText("Di chuyển lên trên")}">${glyph("up")}</button>` : ''}
            ${idx < editQuizQuestionsList.length - 1 ? `<button type="button" class="btn btn-ghost btn-sm" style="padding: 0.25rem 0.45rem;" onclick="moveEditQuestion(${idx}, 1)" title="${quizText("Di chuyển xuống dưới")}">${glyph("down")}</button>` : ''}
            <button type="button" class="btn btn-ghost btn-sm" style="padding: 0.25rem 0.45rem;" onclick="duplicateEditQuestion(${idx})" title="${quizText("Nhân đôi câu hỏi")}">${glyph("copy")}</button>
            <button type="button" class="btn btn-ghost btn-sm" style="padding: 0.25rem 0.45rem; color: var(--danger);" onclick="deleteEditQuestion(${idx})" title="${quizText("Xóa câu hỏi này")}">${glyph("trash")}</button>
          </div>
        </div>

        <div style="margin-bottom: 0.65rem;">
          <textarea class="form-textarea edit-q-text" rows="2" placeholder="${quizText("Nhập câu hỏi…")}" oninput="updateEditQuestionText(${idx}, this.value)" style="font-weight: 600; font-size: 0.925rem;">${escapeHtml(q.text || '')}</textarea>
        </div>

        ${renderCreatorImages(q, idx, "edit")}

        ${!hasValidQuizAnswer(q) ? `
          <p id="edit-answer-warning-${idx}" style="color: var(--danger); font-size: 0.875rem;">
            ${q.hasConflictingAnswers ? quizText('Câu này có nhiều đáp án khác nhau. ') : ''}${quizText("Chọn đáp án đúng bên dưới.")}
          </p>` : ''}
        <div class="edit-options-grid">
          ${optionsHtml}
        </div>

        <div style="margin-top: 0.75rem;">
          <input type="text" class="form-input edit-expl-input" value="${escapeHtml(q.explanation || '')}" placeholder="${quizText("Lời giải (không bắt buộc)")}" oninput="updateEditExplanation(${idx}, this.value)" style="font-size: 0.85rem; color: var(--text-muted);">
        </div>
      </div>
    `;
  }).join("");
  bindImageRemoval(container, removeEditQuestionImage);
}

function addNewEditQuestion() {
  editQuizQuestionsList.push({
    id: `q-edit-${Date.now()}-${editQuizQuestionsList.length}`,
    text: "",
    options: ["", "", "", ""],
    correctIndex: -1,
    hasValidAnswer: false,
    explanation: ""
  });
  renderEditQuestionsList();
  const lastCard = document.getElementById(`edit-q-card-${editQuizQuestionsList.length - 1}`);
  if (lastCard) {
    lastCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const textarea = lastCard.querySelector('textarea');
    if (textarea) textarea.focus();
  }
}

function deleteEditQuestion(idx) {
  if (idx < 0 || idx >= editQuizQuestionsList.length) return;
  editQuizQuestionsList.splice(idx, 1);
  renderEditQuestionsList();
  showToast(quizFormat("Đã xóa câu {0}.",idx + 1), "info");
}

function duplicateEditQuestion(idx) {
  if (idx < 0 || idx >= editQuizQuestionsList.length) return;
  const clone = JSON.parse(JSON.stringify(editQuizQuestionsList[idx]));
  clone.id = `q-edit-${Date.now()}-${editQuizQuestionsList.length}`;
  editQuizQuestionsList.splice(idx + 1, 0, clone);
  renderEditQuestionsList();
  showToast(quizFormat("Đã nhân đôi câu {0}.",idx + 1), "success");
}

function moveEditQuestion(idx, direction) {
  const targetIdx = idx + direction;
  if (targetIdx < 0 || targetIdx >= editQuizQuestionsList.length) return;
  const temp = editQuizQuestionsList[idx];
  editQuizQuestionsList[idx] = editQuizQuestionsList[targetIdx];
  editQuizQuestionsList[targetIdx] = temp;
  renderEditQuestionsList();
  const movedCard = document.getElementById(`edit-q-card-${targetIdx}`);
  if (movedCard) movedCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function setEditQuestionCorrect(qIdx, optIdx) {
  const question = editQuizQuestionsList[qIdx];
  if (!question || !Number.isInteger(optIdx) || optIdx < 0 || optIdx >= question.options.length) return;
  question.correctIndex = optIdx;
  question.hasValidAnswer = true;
  delete question.hasConflictingAnswers;
  const warning = document.getElementById(`edit-answer-warning-${qIdx}`);
  if (warning) warning.style.display = "none";
  for (let i = 0; i < question.options.length; i++) {
    const row = document.getElementById(`edit-opt-row-${qIdx}-${i}`);
    if (row) row.classList.toggle("correct", i === optIdx);
  }
}

function updateEditQuestionText(idx, val) {
  if (editQuizQuestionsList[idx]) {
    editQuizQuestionsList[idx].text = val;
  }
}

function updateEditOptionText(qIdx, optIdx, val) {
  if (editQuizQuestionsList[qIdx] && editQuizQuestionsList[qIdx].options) {
    editQuizQuestionsList[qIdx].options[optIdx] = val;
  }
}

function updateEditExplanation(qIdx, val) {
  if (editQuizQuestionsList[qIdx]) {
    editQuizQuestionsList[qIdx].explanation = val;
  }
}

function removeEditQuestionImage(qIdx, imageIdx = 0) {
  if (!removeQuestionImage(editQuizQuestionsList[qIdx], imageIdx)) return;
  renderEditQuestionsList();
}

// Nút lưu và thao tác chuyển tab cùng đọc từ bản nháp đang hiển thị.
function readEditedQuestions() {
  if (editRawSnapshot === null) return editQuizQuestionsList;
  const textarea = document.getElementById("edit-quiz-raw-text");
  if (textarea && textarea.value === editRawSnapshot) return editQuizQuestionsList;
  if (!textarea || !textarea.value.trim()) {
    showToast(quizText("Nhập nội dung đề trước."), "warning");
    return null;
  }
  const { questions, skippedCount, issues } = parseRawQuestions(textarea.value, false);
  renderParseIssues(textarea, issues);
  if (skippedCount) {
    showParseIssues("edit-parse-issues");
    showToast(quizFormat("Chưa đọc được {0} câu. Kiểm tra nội dung và các phương án trước khi cập nhật.",skippedCount), "warning");
    return null;
  }
  if (!questions.length) {
    showToast(quizText("Chưa nhận diện được câu hỏi. Kiểm tra số câu và các phương án."), "warning");
    return null;
  }

  // Giữ ID gắn với ghi chú khi đổi thứ tự câu, sửa đáp án hoặc sửa lời giải.
  const byText = new Map();
  for (const original of editQuizQuestionsList) {
    const key = (original.text || "").trim();
    if (!byText.has(key)) byText.set(key, []);
    byText.get(key).push(original);
  }
  const matches = questions.map(q => byText.get(q.text)?.shift());
  const used = new Set(matches);
  return questions.map((q, index) => {
    // Nếu chỉ sửa nội dung câu ở cùng vị trí, giữ lại ID chưa được dùng.
    const prev = editQuizQuestionsList[index];
    const original = matches[index] || (questions.length === editQuizQuestionsList.length && !used.has(prev) ? prev : null);
    if (!original) return q;
    return { ...original, ...q, id: original.id ?? q.id };
  });
}

function syncEditQuestionsFromRawText() {
  if (switchEditQuizTab("edit-tab-cards")) {
    showToast(quizFormat("Đã cập nhật danh sách gồm {0} câu.",editQuizQuestionsList.length), "success");
  }
}

async function saveEditedQuiz(saveAsCopy = false) {
  const titleInput = document.getElementById("edit-quiz-title");
  const catInput = document.getElementById("edit-quiz-category");
  const timeInput = document.getElementById("edit-quiz-time");
  const descInput = document.getElementById("edit-quiz-desc");

  const title = titleInput ? titleInput.value.trim() : "";
  if (!title) {
    showToast(quizText("Nhập tên đề trước khi lưu."), "warning");
    if (titleInput) titleInput.focus();
    return;
  }

  const questions = readEditedQuestions();
  if (!questions) return;
  const validationError = validateQuizQuestions(questions);
  if (validationError) {
    if (editRawSnapshot !== null) showParseIssues("edit-parse-issues");
    showToast(validationError, "warning");
    return;
  }

  const category = catInput && catInput.value.trim() ? catInput.value.trim() : "Chung";
  const timeLimit = Number(timeInput?.value || 15);
  if (!Number.isInteger(timeLimit) || timeLimit < 1 || timeLimit > 180) {
    showToast(quizText("Thời gian làm bài phải là số nguyên từ 1 đến 180 phút."), "warning");
    timeInput?.focus();
    return;
  }
  const description = descInput ? descInput.value.trim() : "";

  const quizIndex = AppState.quizzes.findIndex(q => String(q.id) === String(AppState.currentEditingQuizId));
  if (AppState.currentEditingQuizId == null || quizIndex === -1) {
    showToast(quizText("Không tìm thấy đề gốc để cập nhật."), "danger");
    return;
  }

  const updatedAt = new Date().toISOString();
  const changes = { title, category, timeLimit, description, questions, updatedAt };
  const nextQuizzes = [...AppState.quizzes];
  if (saveAsCopy) {
    nextQuizzes.unshift({
      ...changes,
      id: `quiz-${Date.now()}-${nextQuizzes.length}`,
      title: quizFormat("{0} (Bản sao)",title),
      createdAt: updatedAt,
      isCustom: true
    });
  } else {
    nextQuizzes[quizIndex] = { ...nextQuizzes[quizIndex], ...changes };
  }
  if (!await saveQuizzes(nextQuizzes, nextQuizzes[saveAsCopy ? 0 : quizIndex], true)) return;
  renderDashboard();
  switchView("view-dashboard");
  showToast(saveAsCopy
    ? quizFormat("Đã tạo bản sao “{0}”.",nextQuizzes[0].title)
    : quizFormat("Đã cập nhật “{0}” ({1} câu).",title,questions.length), "success");
  playSound("complete");
}

function renderManualQuestions() {
  const container = document.getElementById("manual-questions-container");
  if (!container) return;

  if (manualQuestionsList.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 2rem; background: var(--bg-app); border-radius: var(--radius-md); border: 1px dashed var(--border-subtle);">
        <p style="color: var(--text-muted); margin-bottom: 0.75rem;">${quizText("Chưa có câu hỏi. Thêm câu đầu tiên để bắt đầu.")}</p>
        <button class="btn btn-secondary btn-sm" onclick="addManualQuestion()">${quizText("+ Thêm câu hỏi")}</button>
      </div>
    `;
    return;
  }

  container.innerHTML = manualQuestionsList.map((q, idx) => {
    return `
      <div class="preview-question-card" style="padding: 1.5rem;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
          <h4 style="font-size: 1rem; font-weight: 700; color: var(--primary);">${quizText("Câu hỏi ")}${idx + 1}</h4>
          <div style="display: flex; gap: 0.4rem; align-items: center;">
            <button type="button" class="btn btn-ghost btn-sm" onclick="fixSpellingManualQuestion(${idx})" title="${quizText("Sửa chính tả và khoảng cách, giữ nguyên đáp án")}" style="color: var(--success); font-size: 0.8rem; padding: 0.25rem 0.5rem;">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
              ${quizText("Sửa chính tả")}
            </button>
            <button class="btn btn-ghost btn-sm" onclick="removeManualQuestion(${idx})" style="color: var(--danger);">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
              ${quizText("Xóa")}
            </button>
          </div>
        </div>

        ${renderCreatorImages(q, idx, "manual")}

        <div class="form-group" style="margin-bottom: 1rem;">
          <label class="form-label">${quizText("Nội dung câu hỏi")}</label>
          <input type="text" class="form-input" value="${escapeHtml(q.text)}" oninput="updateManualQuestionText(${idx}, this.value)" placeholder="${quizText("Nhập câu hỏi…")}">
        </div>

        <div style="margin-bottom: 1rem;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.35rem;">
            <label class="form-label" style="margin-bottom: 0;">${quizText("Các phương án · Chọn đáp án đúng")}</label>
            <button type="button" class="btn btn-ghost btn-sm" onclick="addManualOption(${idx})" style="font-size: 0.78rem; padding: 0.2rem 0.5rem; color: var(--primary);">
              ${quizText("+ Thêm phương án")}
            </button>
          </div>
          <div style="display: flex; flex-direction: column; gap: 0.5rem; margin-top: 0.35rem;">
            ${q.options.map((opt, optIdx) => {
              const letter = String.fromCharCode(65 + optIdx);
              const isChecked = optIdx === q.correctIndex;
              return `
                <div style="display: flex; align-items: center; gap: 0.5rem;">
                  <input type="radio" name="manual-correct-${idx}" ${isChecked ? 'checked' : ''} onchange="setManualCorrect(${idx}, ${optIdx})" style="cursor: pointer; width: 18px; height: 18px;" title="${quizText("Chọn làm đáp án đúng")}">
                  <strong style="width: 24px; text-align: center;">${letter}.</strong>
                  <input type="text" class="form-input" value="${escapeHtml(opt)}" oninput="updateManualOptionText(${idx}, ${optIdx}, this.value)" placeholder="${quizText("Lựa chọn ")}${letter}..." style="flex: 1;">
                  ${q.options.length > 2 ? `
                    <button type="button" class="btn btn-ghost btn-sm" onclick="removeManualOption(${idx}, ${optIdx})" title="${quizText("Xóa phương án này")}" style="color: var(--danger); padding: 0.25rem 0.4rem;">
                      ✕
                    </button>
                  ` : ''}
                </div>
              `;
            }).join("")}
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">${quizText("Giải thích chi tiết (tùy chọn):")}</label>
          <input type="text" class="form-input" value="${escapeHtml(q.explanation || '')}" oninput="updateManualExplanation(${idx}, this.value)" placeholder="${quizText("Giải thích vì sao đáp án này đúng…")}">
        </div>
      </div>
    `;
  }).join("");
  bindImageRemoval(container, removeManualQuestionImage);
}

function addManualQuestion() {
  manualQuestionsList.push({
    id: `mq-${Date.now()}`,
    text: "",
    options: ["", "", "", ""],
    correctIndex: -1,
    explanation: ""
  });
  renderManualQuestions();
}

function removeManualQuestion(idx) {
  manualQuestionsList.splice(idx, 1);
  renderManualQuestions();
}

function addManualOption(qIdx) {
  if (manualQuestionsList[qIdx]) {
    manualQuestionsList[qIdx].options.push("");
    renderManualQuestions();
  }
}

function removeManualOption(qIdx, optIdx) {
  if (manualQuestionsList[qIdx] && manualQuestionsList[qIdx].options.length > 2) {
    const question = manualQuestionsList[qIdx];
    question.options.splice(optIdx, 1);
    if (question.correctIndex === optIdx) setManualCorrect(qIdx, -1);
    else if (question.correctIndex > optIdx) question.correctIndex--;
    renderManualQuestions();
  }
}

function removeManualQuestionImage(qIdx, imageIdx = 0) {
  if (!removeQuestionImage(manualQuestionsList[qIdx], imageIdx)) return;
  renderManualQuestions();
  showToast(quizFormat("Đã gỡ ảnh {0} của câu {1}.",imageIdx + 1,qIdx + 1), "info");
}

function updateManualQuestionText(idx, val) {
  if (manualQuestionsList[idx]) manualQuestionsList[idx].text = val;
}

function updateManualOptionText(qIdx, optIdx, val) {
  if (manualQuestionsList[qIdx]) manualQuestionsList[qIdx].options[optIdx] = val;
}

function setManualCorrect(qIdx, optIdx) {
  const q = manualQuestionsList[qIdx];
  if (!q) return;
  q.correctIndex = optIdx;
  q.hasValidAnswer = optIdx >= 0 && optIdx < q.options.length;
  q.hasConflictingAnswers = false;
}

function updateManualExplanation(idx, val) {
  if (manualQuestionsList[idx]) manualQuestionsList[idx].explanation = val;
}

function fixSpellingManualQuestion(idx) {
  if (idx < 0 || idx >= manualQuestionsList.length) return;
  const q = manualQuestionsList[idx];
  q.text = fixSpacedVietnamese(q.text || "");
  if (Array.isArray(q.options)) {
    q.options = q.options.map(opt => fixSpacedVietnamese(opt || ""));
  }
  if (q.explanation) {
    q.explanation = fixSpacedVietnamese(q.explanation);
  }
  renderManualQuestions();
  showToast(quizFormat("Đã sửa chính tả câu {0} và giữ nguyên đáp án.",idx + 1), "success");
}

function fixSpellingManualQuestionsAll() {
  if (manualQuestionsList.length === 0) {
    showToast(quizText("Chưa có câu hỏi để kiểm tra chính tả."), "warning");
    return;
  }
  manualQuestionsList.forEach(q => {
    q.text = fixSpacedVietnamese(q.text || "");
    if (Array.isArray(q.options)) {
      q.options = q.options.map(opt => fixSpacedVietnamese(opt || ""));
    }
    if (q.explanation) {
      q.explanation = fixSpacedVietnamese(q.explanation);
    }
  });
  renderManualQuestions();
  showToast(quizFormat("Đã sửa chính tả cho {0} câu và giữ nguyên đáp án.",manualQuestionsList.length), "success");
}
