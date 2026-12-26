// =============================================================================
// AI TUTOR & WRONG QUESTIONS REVIEW ENGINE
// =============================================================================

let tutorRequest;
function closeTutor() {
  tutorRequest?.abort();
  tutorRequest = null;
  document.getElementById("modal-ai-tutor").classList.remove("open");
}

async function openAiTutorForWrongQuestions() {
  const modal = document.getElementById("modal-ai-tutor");
  const modalBody = document.getElementById("ai-tutor-modal-body");
  const modelBadge = document.getElementById("ai-tutor-model-badge");
  if (!modal || !modalBody) return;

  const questions = AppState.session.questions;
  const answers = AppState.session.userAnswers;
  const wrongItems = questions
    .map((q, idx) => ({ q, idx, userPick: answers[idx] }))
    .filter(item => item.userPick !== undefined && item.userPick !== item.q.correctIndex);

  if (wrongItems.length === 0) {
    showToast("Không có câu trả lời sai để phân tích.", "info");
    return;
  }

  tutorRequest?.abort();
  const session = AppState.session;
  modal.classList.add("open");
  const activeProvider = getActiveAiProvider();
  const savedKey = getSavedAiKey(activeProvider);
  const modelName = getSavedAiModel(activeProvider);
  const online = activeProvider === "shared" || !!savedKey;
  if (modelBadge) modelBadge.textContent = online ? `${getAiProviderLabel(activeProvider)} · ${modelName}` : "Lời giải có sẵn";

  modalBody.innerHTML = `
    <div style="text-align: center; padding: 2.5rem 1rem;">
      <div style="font-size: 2.2rem; margin-bottom: 0.75rem; animation: pulse 1s infinite;">✦</div>
      <div style="font-weight: 700; color: var(--primary); font-size: 1.1rem;">Gia Sư AI đang phân tích chi tiết ${wrongItems.length} câu bạn làm sai...</div>
      <div style="font-size: 0.85rem; color: var(--text-muted); margin-top: 0.35rem;">Đang tìm nguyên nhân bạn chọn nhầm, phân tích bẫy nhận thức và mẹo ghi nhớ.</div>
    </div>
  `;

  if (online) {
    const controller = new AbortController();
    tutorRequest = controller;
    const current = () => tutorRequest === controller && session === AppState.session && modal.classList.contains("open");
    try {
      const questionsPrompt = wrongItems.map((item, i) => {
        const q = item.q;
        const userChoiceLetter = item.userPick !== undefined ? String.fromCharCode(65 + item.userPick) : "Chưa chọn";
        const userChoiceText = item.userPick !== undefined ? q.options[item.userPick] : "Bỏ qua";
        const correctLetter = String.fromCharCode(65 + q.correctIndex);
        const correctText = q.options[q.correctIndex];
        return `[CÂU ${i + 1}] (Gốc Câu ${item.idx + 1}): ${q.text}
Các phương án:
${q.options.map((opt, oIdx) => `${String.fromCharCode(65 + oIdx)}. ${opt}`).join("\n")}
-> Học sinh đã chọn: ${userChoiceLetter}. ${userChoiceText} (SAI)
-> Đáp án đúng chuẩn: ${correctLetter}. ${correctText} (ĐÚNG)
${q.explanation ? `Giải thích có sẵn: ${q.explanation}` : ''}`;
      }).join("\n\n---\n\n");

      const tutorPrompt = `Bạn là gia sư sư phạm trắc nghiệm giỏi, tâm huyết và ân cần.
Học sinh vừa làm sai các câu hỏi sau trong bài thi. Hãy phân tích từng câu một cách ngắn gọn, súc tích và dễ nhớ:
1. Vì sao lựa chọn của học sinh bị sai / bẫy nhận thức phổ biến.
2. Vì sao đáp án đúng lại chính xác.
3. "Mẹo nhớ nhanh" (1 câu bí kíp) để lần sau không bao giờ làm sai câu tương tự.

DỮ LIỆU CÂU SAI:
${questionsPrompt}`;

      const aiResponse = await callGeminiAiEnhancer(tutorPrompt, savedKey, "tutor-custom", controller.signal);
      if (!current()) return;
      renderAiTutorAnalysis(wrongItems, aiResponse);
      return;
    } catch (err) {
      if (!current()) return;
      if (err.cancelled) return closeTutor();
      if (modelBadge) modelBadge.textContent = "Lời giải có sẵn";
      showToast(aiFeedback(err, "Không kết nối được với AI. Đang dùng lời giải có sẵn."), "info");
    } finally {
      if (tutorRequest === controller) tutorRequest = null;
    }
  }

  renderAiTutorLocalAnalysis(wrongItems);
}

function renderAiTutorAnalysis(wrongItems, aiText) {
  const modalBody = document.getElementById("ai-tutor-modal-body");
  if (!modalBody) return;

  const sections = aiText.split(/\[CÂU\s*\d+\]|(?=Câu\s*\d+\s*\(Gốc)/i).filter(s => s.trim().length > 0);

  modalBody.innerHTML = wrongItems.map((item, i) => {
    const q = item.q;
    const userLetter = item.userPick !== undefined ? String.fromCharCode(65 + item.userPick) : "Chưa chọn";
    const userPickText = item.userPick !== undefined ? q.options[item.userPick] : "Bỏ qua";
    const correctLetter = String.fromCharCode(65 + q.correctIndex);
    const correctPickText = q.options[q.correctIndex];
    const explanationText = sections[i] ? sections[i].trim() : (q.explanation || "Hãy xem lại lý thuyết nền tảng của câu hỏi này.");

    return `
      <div class="review-item review-wrong" style="border: 1px solid var(--border-strong); border-radius: var(--radius-lg); padding: 1.25rem; background: var(--bg-surface); box-shadow: 0 4px 15px rgba(0,0,0,0.05);">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.75rem;">
          <strong style="color: var(--danger); font-size: 1rem;">Câu hỏi ${item.idx + 1}</strong>
          <span class="badge badge-danger">Làm sai</span>
        </div>
        <h4 style="font-size: 1rem; font-weight: 600; line-height: 1.5; margin-bottom: 0.85rem;">
          ${escapeHtml(q.text)}
        </h4>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 0.6rem; margin-bottom: 0.85rem;">
          <div style="background: var(--danger-light); border: 1px solid var(--danger); padding: 0.5rem 0.75rem; border-radius: var(--radius-md); font-size: 0.85rem; color: var(--danger);">
            <strong>Lựa chọn của bạn:</strong> ${userLetter}. ${escapeHtml(userPickText)} ✖
          </div>
          <div style="background: var(--success-light); border: 1px solid var(--success); padding: 0.5rem 0.75rem; border-radius: var(--radius-md); font-size: 0.85rem; color: var(--success);">
            <strong>Đáp án chuẩn:</strong> ${correctLetter}. ${escapeHtml(correctPickText)} ✔
          </div>
        </div>
        <div style="background: var(--primary-light); border-left: 3px solid var(--primary); padding: 0.85rem 1rem; border-radius: var(--radius-md); font-size: 0.875rem; line-height: 1.5;">
          <div style="font-weight: 700; color: var(--primary); margin-bottom: 0.35rem; display: flex; align-items: center; gap: 0.4rem;">
            Phân tích chuyên sâu của AI
          </div>
          <div style="white-space: pre-line; color: var(--text-main);">${escapeHtml(explanationText)}</div>
        </div>
      </div>
    `;
  }).join("");
}

function renderAiTutorLocalAnalysis(wrongItems) {
  const modalBody = document.getElementById("ai-tutor-modal-body");
  if (!modalBody) return;

  modalBody.innerHTML = `
    <div style="background: var(--primary-light); padding: 0.75rem 1rem; border-radius: var(--radius-md); font-size: 0.85rem; margin-bottom: 0.75rem; display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; flex-wrap: wrap;">
      <span>Đang hiển thị lời giải cho các câu làm sai. Nhập API Key để nhận thêm phân tích từ AI.</span>
      <button class="btn btn-ai btn-sm" onclick="document.getElementById('modal-ai-tutor').classList.remove('open'); document.getElementById('modal-ai-gemini').classList.add('open');">Nhập Key</button>
    </div>
  ` + wrongItems.map(item => {
    const q = item.q;
    const userLetter = item.userPick !== undefined ? String.fromCharCode(65 + item.userPick) : "Chưa chọn";
    const userPickText = item.userPick !== undefined ? q.options[item.userPick] : "Bỏ qua";
    const correctLetter = String.fromCharCode(65 + q.correctIndex);
    const correctPickText = q.options[q.correctIndex];

    return `
      <div class="review-item review-wrong" style="border: 1px solid var(--border-strong); border-radius: var(--radius-lg); padding: 1.25rem; background: var(--bg-surface); box-shadow: 0 4px 15px rgba(0,0,0,0.05);">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.75rem;">
          <strong style="color: var(--danger); font-size: 1rem;">Câu hỏi ${item.idx + 1}</strong>
          <span class="badge badge-danger">Làm sai</span>
        </div>
        <h4 style="font-size: 1rem; font-weight: 600; line-height: 1.5; margin-bottom: 0.85rem;">
          ${escapeHtml(q.text)}
        </h4>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 0.6rem; margin-bottom: 0.85rem;">
          <div style="background: var(--danger-light); border: 1px solid var(--danger); padding: 0.5rem 0.75rem; border-radius: var(--radius-md); font-size: 0.85rem; color: var(--danger);">
            <strong>Lựa chọn của bạn:</strong> ${userLetter}. ${escapeHtml(userPickText)} ✖
          </div>
          <div style="background: var(--success-light); border: 1px solid var(--success); padding: 0.5rem 0.75rem; border-radius: var(--radius-md); font-size: 0.85rem; color: var(--success);">
            <strong>Đáp án đúng:</strong> ${correctLetter}. ${escapeHtml(correctPickText)} ✔
          </div>
        </div>
        ${q.explanation ? `
          <div style="background: var(--bg-muted); border-left: 3px solid var(--primary); padding: 0.85rem 1rem; border-radius: var(--radius-md); font-size: 0.875rem; line-height: 1.5;">
            <strong style="color: var(--primary);">Giải thích chi tiết:</strong> ${escapeHtml(q.explanation)}
          </div>
        ` : `
          <div style="background: var(--bg-muted); padding: 0.75rem 1rem; border-radius: var(--radius-md); font-size: 0.85rem; color: var(--text-muted);">
<em>Chưa có sẵn lời giải thích cho câu hỏi này. Hãy bấm "Nhập Key" để AI phân tích chi tiết.</em>
          </div>
        `}
      </div>
    `;
  }).join("");
}

// Expose core functions to window for HTML inline onclick handlers
window.openSetupModal = openSetupModal;
window.closeSetupModal = closeSetupModal;
window.startQuizSession = startQuizSession;
window.openCreator = openCreator;
window.exportSingleQuiz = exportSingleQuiz;
window.deleteQuiz = deleteQuiz;
window.openDeleteQuizModal = openDeleteQuizModal;
window.closeDeleteQuizModal = closeDeleteQuizModal;
window.confirmDeleteQuizAction = confirmDeleteQuizAction;
window.addManualQuestion = addManualQuestion;
window.removeManualQuestion = removeManualQuestion;
window.updateManualQuestionText = updateManualQuestionText;
window.updateManualOptionText = updateManualOptionText;
window.setManualCorrect = setManualCorrect;
window.updateManualExplanation = updateManualExplanation;
window.selectOption = selectOption;
window.loadQuestion = loadQuestion;
window.openImageZoom = openImageZoom;
window.closeImageZoom = closeImageZoom;
window.saveCurrentQuiz = saveCurrentQuiz;
window.deleteAllQuizzes = deleteAllQuizzes;
window.clearSmartTextInput = clearSmartTextInput;
window.testGeminiApiKey = testGeminiApiKey;
window.testAiApiKey = testAiApiKey;
window.openAiTutorForWrongQuestions = openAiTutorForWrongQuestions;

// =============================================================================
// VERSION 3.1 ENHANCEMENTS: MISTAKE VAULT, RESULTS, FOCUS & A4 PRINT
// =============================================================================

// --- 1. SỔ TAY CÂU HỎI SAI (MISTAKE VAULT) ---
function validMistake(item) {
  return typeof item?.text === "string" && Array.isArray(item.options) &&
    item.options.every(option => typeof option === "string") &&
    Number.isInteger(item.correctIndex) && item.correctIndex >= 0 && item.correctIndex < item.options.length &&
    (item.wrongCount == null || Number.isFinite(item.wrongCount));
}

let vaultWrites = Promise.resolve();

function getMistakeVault() {
  if (QuizCloud.active) return QuizCloud.records.get("mistakes") || [];
  return mistakeCollection.items || [];
}

// Derive each change from the last committed version, including rapid card flips.
function changeMistakes(change) {
  vaultWrites = vaultWrites.then(async () => {
    try {
      const next = change(getMistakeVault().slice());
      if (QuizCloud.active) QuizCloud.records.set("mistakes", next);
      else await commitCollection(mistakeCollection, next);
      updateMistakeVaultBadge();
      if (document.querySelector("#modal-mistake-vault.open")) renderMistakeVaultModal();
      return true;
    } catch (error) {
      showToast("Chưa lưu được sổ câu sai. " + storageReason(error), "warning");
      return false;
    }
  });
  return vaultWrites;
}

function updateMistakeVaultBadge() {
  const list = getMistakeVault();
  const countEl = document.getElementById("mistake-vault-count");
  const modalCountEl = document.getElementById("mistake-vault-modal-count");
  if (countEl) countEl.textContent = list.length || "";
  if (modalCountEl) modalCountEl.textContent = list.length;
}

function addMistakesToVault(wrongQuestions, sourceTitle = "") {
  if (!Array.isArray(wrongQuestions) || wrongQuestions.length === 0) return;
  return changeMistakes(current => {
    wrongQuestions.forEach(q => {
      // Cùng đề bài có thể có hình hoặc đáp án khác nhau. Thứ tự phương án có thể đã bị đảo.
      const images = getQuestionImages(q);
      const samePictures = item => {
        const stored = getQuestionImages(item);
        return stored.length === images.length && stored.every((src, i) => images[i] === src);
      };
      const existingIdx = current.findIndex(item =>
        item.text.trim() === q.text.trim() &&
        samePictures(item) &&
        item.options[item.correctIndex] === q.options[q.correctIndex] &&
        JSON.stringify([...item.options].sort()) === JSON.stringify([...q.options].sort())
      );
      if (existingIdx !== -1) {
        current[existingIdx] = { ...current[existingIdx] };
        current[existingIdx].wrongCount = (current[existingIdx].wrongCount || 1) + 1;
        current[existingIdx].lastWrongTime = Date.now();
        if (q.explanation && !current[existingIdx].explanation) {
          current[existingIdx].explanation = q.explanation;
        }
      } else {
        current.push({
          id: "mv_" + Date.now() + "_" + Math.random().toString(36).substr(2, 6),
          text: q.text,
          options: [...q.options],
          correctIndex: q.correctIndex,
          explanation: q.explanation || "",
          image: q.image || q.images?.[0] || null,
          images: q.images?.length > 1 ? q.images : undefined,
          sourceQuizTitle: sourceTitle,
          wrongCount: 1,
          lastWrongTime: Date.now()
        });
      }
    });

    return current;
  });
}

async function removeMistakeFromVault(itemId) {
  if (!await changeMistakes(list => list.filter(item => item.id !== itemId))) return;
  showToast("Đã gỡ câu hỏi khỏi sổ tay.", "info");
}

async function clearMistakeVault() {
  const current = getMistakeVault();
  if (current.length === 0) return;
  if (!confirm("Bạn có chắc chắn muốn xóa toàn bộ câu hỏi trong Sổ tay câu sai không?")) return;
  if (!await changeMistakes(() => [])) return;
  showToast("Đã xóa các câu trong sổ tay.", "info");
}

function renderMistakeVaultModal() {
  const list = getMistakeVault();
  const emptyEl = document.getElementById("mistake-vault-empty");
  const contentEl = document.getElementById("mistake-vault-content");
  const listContainer = document.getElementById("mistake-vault-list");
  const modalCountEl = document.getElementById("mistake-vault-modal-count");
  const countEl = document.getElementById("mistake-vault-count");

  if (countEl) countEl.textContent = list.length || "";
  if (modalCountEl) modalCountEl.textContent = list.length;

  if (list.length === 0) {
    if (emptyEl) emptyEl.style.display = "block";
    if (contentEl) contentEl.style.display = "none";
    return;
  }

  if (emptyEl) emptyEl.style.display = "none";
  if (contentEl) contentEl.style.display = "block";

  if (listContainer) {
    listContainer.innerHTML = list.map((item, idx) => `
      <div class="mistake-item-card">
        <div style="flex: 1;">
          <div style="font-weight: 700; font-size: 0.95rem; margin-bottom: 0.35rem; color: var(--text-main);">
            Câu ${idx + 1}: ${escapeHtml(item.text)}
          </div>
          <div style="font-size: 0.825rem; color: var(--success); font-weight: 600; margin-bottom: 0.25rem;">
            ✓ Đáp án đúng: ${String.fromCharCode(65 + item.correctIndex)}. ${escapeHtml(item.options[item.correctIndex] || "")}
          </div>
          ${item.explanation ? `<div style="font-size: 0.8rem; color: var(--text-muted); font-style: italic; margin-top: 0.2rem;">${escapeHtml(item.explanation)}</div>` : ''}
          <div style="font-size: 0.725rem; color: var(--text-muted); margin-top: 0.4rem; display: flex; gap: 0.85rem; flex-wrap: wrap;">
            <span>Đã làm sai: <strong style="color: var(--danger);">${item.wrongCount || 1}</strong> lần</span>
            ${item.sourceQuizTitle ? `<span>Nguồn: <em>${escapeHtml(item.sourceQuizTitle)}</em></span>` : ''}
          </div>
        </div>
        <button class="btn btn-ghost btn-sm" data-item-id="${escapeHtml(item.id)}" onclick="removeMistakeFromVault(this.dataset.itemId)" title="Xóa câu này khỏi sổ tay (Đã thành thạo)" style="color: var(--danger); padding: 0.25rem 0.5rem; border-radius: var(--radius-sm);">
          ✕
        </button>
      </div>
    `).join("");
  }
}

function startPracticeMistakeVault() {
  const list = getMistakeVault();
  if (list.length === 0) {
    showToast("Chưa có câu sai.", "warning");
    return;
  }
  const error = validateQuizQuestions(list);
  if (error) {
    showToast(error, "danger");
    return;
  }

  const modal = document.getElementById("modal-mistake-vault");
  if (modal) modal.classList.remove("open");

  initRunnerSession({
    quizId: "mistake_vault_quiz",
    quizTitle: "Sổ Tay Luyện Tập Các Câu Sai",
    category: "Luyện câu sai",
    mode: "PRACTICE",
    durationMinutes: Math.max(5, Math.ceil(list.length * 1.5)),
    questions: prepareSessionQuestions(list, true, false, 0)
  });

}

// Phản hồi ngắn ở vùng kết quả.
function showCompletionEffect() {
  const title = document.getElementById("result-verdict-title");
  if (!title?.offsetWidth || typeof PdcUI === "undefined" || !PdcUI.canMove()) return;
  title.animate([{ opacity: .55, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }],
    {duration: 260, easing: "ease-out"});
}

// --- 3. CHẾ ĐỘ TẬP TRUNG ---
function toggleFocusMode() {
  document.body.classList.toggle("focus-mode");
  const isFocus = document.body.classList.contains("focus-mode");
  const focusText = document.getElementById("focus-mode-text");
  if (focusText) focusText.textContent = isFocus ? "Thoát tập trung" : "Tập trung";
  document.getElementById("btn-toggle-focus-mode")?.setAttribute("aria-pressed", String(isFocus));
}

// --- 4. CÔNG THỨC TOÁN HỌC AN TOÀN (KATEX SAFE RENDERER) ---
function renderMathInElementSafe(el) {
  if (typeof renderMathInElement === "function" && el) {
    try {
      renderMathInElement(el, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "$", right: "$", display: false },
          { left: "\\(", right: "\\)", display: false },
          { left: "\\[", right: "\\]", display: true }
        ],
        trust: false, strict: "ignore", maxExpand: 500, maxSize: 30,
        errorCallback() {}, throwOnError: false
      });
    } catch (e) {
      console.warn("Không hiển thị được công thức.");
    }
  }
}

// --- 5. BẢN IN ĐỀ THI & XUẤT PDF CHUẨN A4 ---
function printQuizById(quizId) {
  const quiz = AppState.quizzes.find(q => String(q.id) === String(quizId));
  if (!quiz) {
    showToast("Không tìm thấy bộ đề thi để in!", "warning");
    return;
  }
  printQuizPaper(quiz, true);
}

async function printQuizPaper(quiz, includeAnswers = true) {
  if (includeAnswers && !checkQuizForOutput(quiz)) return;
  const printArea = document.getElementById("print-paper-area");
  if (!printArea) return;

  const questions = quiz.questions || [];
  const title = quiz.title || "Đề thi trắc nghiệm";
  const cat = quiz.category || "Tổng hợp";
  const time = quiz.timeLimit || 15;

  let questionsHtml = questions.map((q, idx) => {
    return `
      <div class="print-question-block">
        <div class="print-question-title">Câu ${idx + 1}: ${escapeHtml(q.text)}</div>
        ${getQuestionImages(q).map(src => `<img style="max-height: 8cm; max-width: 100%;" src="${escapeHtml(src)}" alt="Hình câu ${idx + 1}">`).join("")}
        <div class="print-options-grid">
          ${q.options.map((opt, oIdx) => `
            <div><strong>${String.fromCharCode(65 + oIdx)}.</strong> ${escapeHtml(opt)}</div>
          `).join("")}
        </div>
      </div>
    `;
  }).join("");

  let answerKeyHtml = "";
  if (includeAnswers && questions.length > 0) {
    const tableRows = [];
    const cols = 5;
    for (let i = 0; i < questions.length; i += cols) {
      const chunk = questions.slice(i, i + cols);
      const rowHeaders = chunk.map((_, cIdx) => `<th>Câu ${i + cIdx + 1}</th>`).join("");
      const rowData = chunk.map(q => `<td><strong>${String.fromCharCode(65 + q.correctIndex)}</strong></td>`).join("");
      tableRows.push(`<tr>${rowHeaders}</tr><tr>${rowData}</tr>`);
    }

    answerKeyHtml = `
      <div class="print-page-break">
        <h3 style="text-align: center; text-transform: uppercase; margin-bottom: 0.4rem; font-size: 13pt;">BẢNG ĐÁP ÁN & HƯỚNG DẪN GIẢI CHI TIẾT</h3>
        <p style="text-align: center; font-size: 10pt; margin-bottom: 1rem; color: #555;">(Dành cho giáo viên / người chấm thi)</p>
        <table class="print-answer-key-table">
          ${tableRows.join("")}
        </table>
        <div style="margin-top: 1.5rem;">
          <h4 style="font-size: 11pt; margin-bottom: 0.5rem; text-decoration: underline;">Giải thích chi tiết:</h4>
            ${questions.map((q, idx) => !q.explanation ? "" : `
            <div style="font-size: 10pt; margin-bottom: 0.5rem;">
              <strong>Câu ${idx + 1}:</strong> ${escapeHtml(q.explanation)}
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  printArea.innerHTML = `
    <div class="print-test-header">
      <div>
        <div style="font-weight: bold; font-size: 11pt; text-transform: uppercase;">KỲ THI TRẮC NGHIỆM ĐÁNH GIÁ NĂNG LỰC</div>
        <div style="font-size: 9.5pt;">Môn thi: <strong>${escapeHtml(cat)}</strong></div>
        <div style="font-size: 9.5pt;">Thời gian làm bài: <strong>${escapeHtml(String(time))} phút</strong></div>
      </div>
      <div style="text-align: right; font-size: 9.5pt; line-height: 1.6;">
        <div>Họ và tên: ..............................................................</div>
        <div>Số báo danh: ....................... Lớp: ...........................</div>
        <div>Mã đề thi: <strong>${escapeHtml(quiz.id || "101")}</strong></div>
      </div>
    </div>

    <div style="text-align: center; margin-bottom: 1.5rem;">
      <h2 style="font-size: 14pt; margin: 0.35rem 0; text-transform: uppercase;">${escapeHtml(title)}</h2>
      <div style="font-size: 9.5pt; font-style: italic;">(Đề thi gồm ${questions.length} câu hỏi trắc nghiệm)</div>
    </div>

    <div class="print-questions-list">
      ${questionsHtml}
    </div>

    ${answerKeyHtml}
  `;

  renderMathInElementSafe(printArea);
  const images = Array.from(printArea.querySelectorAll("img"));
  if (images.length) await Promise.allSettled(images.map(image => image.decode()));
  window.print();
}

function printCurrentResult() {
  if (!AppState.session || !AppState.session.questions || AppState.session.questions.length === 0) {
    showToast("Không có kết quả bài thi hiện tại để in!", "warning");
    return;
  }
  const currentQuiz = {
    id: AppState.session.quizId || "KQ",
    title: AppState.session.quizTitle || "Bảng Điểm & Đề Thi",
    category: AppState.session.category || "Tổng hợp",
    timeLimit: Math.ceil(AppState.session.timeSpent / 60) || 15,
    questions: AppState.session.questions
  };
  printQuizPaper(currentQuiz, true);
}

// --- 7. ĐĂNG KÝ CÁC EVENT LISTENERS CỦA BẢN V3.1 ---
document.addEventListener("DOMContentLoaded", () => {
  // Cập nhật huy hiệu Sổ tay câu sai khi khởi động
  updateMistakeVaultBadge();

  // Nút mở Sổ tay câu sai trên thanh Toolbar
  const btnOpenVault = document.getElementById("btn-open-mistake-vault");
  const modalVault = document.getElementById("modal-mistake-vault");
  if (btnOpenVault && modalVault) {
    btnOpenVault.addEventListener("click", () => {
      renderMistakeVaultModal();
      modalVault.classList.add("open");
    });
  }

  const btnCloseVault = document.getElementById("btn-close-mistake-vault");
  const btnCancelVault = document.getElementById("btn-cancel-mistake-vault");
  if (btnCloseVault && modalVault) btnCloseVault.addEventListener("click", () => modalVault.classList.remove("open"));
  if (btnCancelVault && modalVault) btnCancelVault.addEventListener("click", () => modalVault.classList.remove("open"));

  const btnClearVault = document.getElementById("btn-clear-mistake-vault");
  if (btnClearVault) btnClearVault.addEventListener("click", clearMistakeVault);

  const btnPracticeVault = document.getElementById("btn-practice-mistake-vault");
  if (btnPracticeVault) btnPracticeVault.addEventListener("click", startPracticeMistakeVault);

  // Nút Chế độ Tập Trung (Focus mode) trong phòng thi
  const btnFocusMode = document.getElementById("btn-toggle-focus-mode");
  if (btnFocusMode) btnFocusMode.addEventListener("click", toggleFocusMode);

  // Nút In đề / PDF ở màn hình kết quả
  const btnPrintRes = document.getElementById("btn-print-result");
  if (btnPrintRes) btnPrintRes.addEventListener("click", printCurrentResult);

  // Đăng ký bộ lắng nghe cho Mục riêng các câu hỏi AI vừa sửa
  setupAiAuditDiffListeners();

  // --- 8. ĐĂNG KÝ EVENT LISTENERS V3.3 ---
  // Sticky Notes
  const btnToggleNote = document.getElementById("btn-toggle-note");
  if (btnToggleNote) btnToggleNote.addEventListener("click", toggleStickyNoteDrawer);

  const btnCloseNote = document.getElementById("btn-close-note");
  if (btnCloseNote) {
    btnCloseNote.addEventListener("click", () => {
      const drawer = document.getElementById("sticky-note-drawer");
      if (drawer) drawer.style.display = "none";
    });
  }

  const stickyNoteInput = document.getElementById("sticky-note-input");
  if (stickyNoteInput) {
    stickyNoteInput.addEventListener("input", (e) => {
      if (!AppState.session || !AppState.session.questions) return;
      const q = AppState.session.questions[AppState.session.currentIndex];
      if (q) saveQuestionNote(AppState.session.quizId, q.id, AppState.session.currentIndex, e.target.value);
    });
  }

  document.querySelectorAll(".sticky-tag-chip").forEach(chip => {
    chip.addEventListener("click", () => {
      const tag = chip.getAttribute("data-tag");
      if (tag) appendQuickTagToNote(tag);
    });
  });

  // Multi-code generator modal
  const btnCloseMultiCode = document.getElementById("btn-close-multi-code");
  if (btnCloseMultiCode) btnCloseMultiCode.addEventListener("click", closeMultiCodeModal);

  const btnCancelMultiCode = document.getElementById("btn-cancel-multicode");
  if (btnCancelMultiCode) btnCancelMultiCode.addEventListener("click", closeMultiCodeModal);

  const selectMultiCount = document.getElementById("select-multicode-count");
  if (selectMultiCount) selectMultiCount.addEventListener("change", updateMultiCodePreviewBadges);

  const inputMultiStart = document.getElementById("input-multicode-start");
  if (inputMultiStart) inputMultiStart.addEventListener("input", updateMultiCodePreviewBadges);

  const btnSaveMultiLib = document.getElementById("btn-save-multicode-to-library");
  if (btnSaveMultiLib) btnSaveMultiLib.addEventListener("click", saveMultiCodeToLibrary);

  const btnExportMultiDocx = document.getElementById("btn-export-multicode-docx");
  if (btnExportMultiDocx) btnExportMultiDocx.addEventListener("click", exportMultiCodeDocx);

  // Survival Game Over modal
  const btnSurvivalRetry = document.getElementById("btn-survival-retry");
  if (btnSurvivalRetry) {
    btnSurvivalRetry.addEventListener("click", () => {
      const modal = document.getElementById("modal-survival-gameover");
      if (modal) modal.classList.remove("open");
      if (AppState.session.mode === "SURVIVAL" && AppState.session.questions.length) {
        initRunnerSession(AppState.session);
      }
    });
  }

  const btnSurvivalQuit = document.getElementById("btn-survival-quit");
  if (btnSurvivalQuit) {
    btnSurvivalQuit.addEventListener("click", () => {
      const modal = document.getElementById("modal-survival-gameover");
      if (modal) modal.classList.remove("open");
      switchView("view-dashboard");
    });
  }

  // --- Auto-Advance Controls (v3.3.2) ---
  initAutoAdvanceSetting();

  const btnToggleAutoAdvance = document.getElementById("btn-toggle-auto-advance");
  const autoAdvanceMenu = document.getElementById("auto-advance-menu");
  const closeAdvance = PdcUI.popup(btnToggleAutoAdvance, autoAdvanceMenu);

  document.querySelectorAll(".auto-advance-opt").forEach(opt => {
    opt.addEventListener("click", (e) => {
      e.stopPropagation();
      const speed = opt.getAttribute("data-speed");
      if (speed) setAutoAdvanceSetting(speed);
      closeAdvance();
    });
  });

  const setupAutoAdvanceSelect = document.getElementById("select-setup-auto-advance");
  if (setupAutoAdvanceSelect) {
    setupAutoAdvanceSelect.addEventListener("change", (e) => {
      setAutoAdvanceSetting(e.target.value);
    });
  }

  const btnCancelAutoAdvance = document.getElementById("btn-cancel-auto-advance");
  if (btnCancelAutoAdvance) {
    btnCancelAutoAdvance.addEventListener("click", () => {
      cancelAutoAdvance();
    });
  }

  // --- V4.0.0 FEATURES: AI EXAM GENERATOR, FLASHCARD, FOCUS ---
  initFlashcardSwipe();

  // AI Exam Generator Modal Setup
  const btnOpenAiGen = document.getElementById("btn-open-ai-generator");
  if (btnOpenAiGen) btnOpenAiGen.addEventListener("click", openAiGeneratorModal);

  const btnCloseAiGen = document.getElementById("btn-close-ai-generator");
  if (btnCloseAiGen) btnCloseAiGen.addEventListener("click", closeAiGeneratorModal);

  const btnCancelAiGen = document.getElementById("btn-cancel-ai-generator");
  if (btnCancelAiGen) btnCancelAiGen.addEventListener("click", closeAiGeneratorModal);

  const btnSubmitAiGen = document.getElementById("btn-submit-ai-generator");
  if (btnSubmitAiGen) btnSubmitAiGen.addEventListener("click", handleGenerateExamWithAi);

  const btnSubmitAiOffline = document.getElementById("btn-submit-ai-offline");
  if (btnSubmitAiOffline) btnSubmitAiOffline.addEventListener("click", handleGenerateExamOffline);

  document.querySelectorAll(".ai-gen-suggestion").forEach(btn => {
    btn.addEventListener("click", () => {
      const topicInput = document.getElementById("ai-gen-topic");
      const topic = btn.getAttribute("data-topic");
      if (topicInput && topic) {
        topicInput.value = topic;
        topicInput.focus();
      }
    });
  });

  const genModelSelect = document.getElementById("ai-gen-model-select");
  const genCustomBox = document.getElementById("ai-gen-custom-model-box");
  const genCustomInput = document.getElementById("ai-gen-custom-model-input");
  if (genModelSelect) {
    genModelSelect.addEventListener("change", () => {
      const provider = getActiveAiProvider();
      const defaultModel = getProviderDefaultModel(provider);
      const val = genModelSelect.value;
      if (val === "custom") {
        if (genCustomBox) genCustomBox.style.display = "block";
        if (genCustomInput) {
          genCustomInput.focus();
          const customVal = genCustomInput.value.trim() || getSavedAiCustomModel(provider) || defaultModel;
          genCustomInput.value = customVal;
          const active = setActiveModelForProvider(provider, customVal);
          const genBadge = document.getElementById("ai-gen-model-badge");
          if (genBadge) genBadge.textContent = `${getAiProviderLabel(provider)} · ${active}`;
        }
      } else {
        if (genCustomBox) genCustomBox.style.display = "none";
        const active = setActiveModelForProvider(provider, val || defaultModel);
        const genBadge = document.getElementById("ai-gen-model-badge");
        if (genBadge) genBadge.textContent = `${getAiProviderLabel(provider)} · ${active}`;
        const selectMainModel = document.getElementById("select-gemini-model");
        if (selectMainModel && Array.from(selectMainModel.options).some(o => o.value === active)) {
          selectMainModel.value = active;
          const mainBadge = document.getElementById("gemini-model-badge-info");
          if (mainBadge) mainBadge.textContent = `Đang chọn: ${active}`;
        }
      }
    });
  }
  if (genCustomInput) {
    genCustomInput.addEventListener("input", () => {
      const customVal = genCustomInput.value.trim();
      if (customVal) {
        const provider = getActiveAiProvider();
        const active = setActiveModelForProvider(provider, customVal);
        setSavedAiCustomModel(customVal, provider);
        const genBadge = document.getElementById("ai-gen-model-badge");
        if (genBadge) genBadge.textContent = `${getAiProviderLabel(provider)} · ${active}`;
      }
    });
  }

  const modalAiGen = document.getElementById("modal-ai-generator");
  if (modalAiGen) {
    modalAiGen.addEventListener("click", (e) => {
      if (e.target === modalAiGen) closeAiGeneratorModal();
    });
  }

  // Focus Ambient Audio Dropdown Setup
  const btnFocusAmbient = document.getElementById("btn-focus-ambient");
  const focusPopover = document.getElementById("focus-ambient-popover");
  const btnCloseFocusPopover = document.getElementById("btn-close-focus-popover");
  const closeAudio = PdcUI.popup(btnFocusAmbient, focusPopover);
  btnCloseFocusPopover.addEventListener("click", closeAudio);
  document.querySelectorAll(".focus-opt-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const soundType = btn.getAttribute("data-sound");
      setFocusAmbientSound(soundType);
    });
  });
  const focusVolSlider = document.getElementById("focus-volume-slider");
  if (focusVolSlider) {
    focusVolSlider.addEventListener("input", (e) => {
      setFocusAmbientVolume(e.target.value);
    });
  }

  // --- 9. EVENT LISTENERS: CHIA SẺ ĐỀ THI QUA LINK TRỰC TIẾP (FEATURE #4) ---
  const btnCloseShare = document.getElementById("btn-close-share-quiz");
  const btnCloseShareFooter = document.getElementById("btn-close-share-quiz-footer");
  const modalShare = document.getElementById("modal-share-quiz");
  if (btnCloseShare) btnCloseShare.addEventListener("click", closeShareQuizModal);
  if (btnCloseShareFooter) btnCloseShareFooter.addEventListener("click", closeShareQuizModal);
  if (modalShare) {
    modalShare.addEventListener("click", (e) => {
      if (e.target === modalShare) closeShareQuizModal();
    });
  }

  const btnCopyShareUrl = document.getElementById("btn-copy-share-quiz-url");
  if (btnCopyShareUrl) btnCopyShareUrl.addEventListener("click", copyShareUrlToClipboard);

  const btnNativeShare = document.getElementById("btn-native-share-quiz");
  if (btnNativeShare) btnNativeShare.addEventListener("click", triggerNativeShare);

  const btnShareModalExportJson = document.getElementById("btn-share-modal-export-json");
  if (btnShareModalExportJson) {
    btnShareModalExportJson.addEventListener("click", () => {
      if (currentShareQuiz) exportSingleQuiz(currentShareQuiz.id);
    });
  }

  const btnSetupShare = document.getElementById("btn-setup-share-quiz");
  if (btnSetupShare) {
    btnSetupShare.addEventListener("click", () => {
      if (targetQuizForSetup) {
        openShareQuizModal(targetQuizForSetup.id);
      }
    });
  }

  // Received Shared Quiz Modal listeners
  const btnCloseReceived = document.getElementById("btn-close-received-quiz");
  const modalReceived = document.getElementById("modal-received-quiz");
  if (btnCloseReceived) {
    btnCloseReceived.addEventListener("click", () => {
      if (modalReceived) modalReceived.classList.remove("open");
      history.replaceState(null, "", window.location.pathname + window.location.search);
    });
  }
  if (modalReceived) {
    modalReceived.addEventListener("click", (e) => {
      if (e.target === modalReceived) {
        modalReceived.classList.remove("open");
        history.replaceState(null, "", window.location.pathname + window.location.search);
      }
    });
  }

  const btnReceivedSaveOnly = document.getElementById("btn-received-save-only");
  if (btnReceivedSaveOnly) btnReceivedSaveOnly.addEventListener("click", saveReceivedQuizToLibrary);

  const btnReceivedStartPractice = document.getElementById("btn-received-start-practice");
  if (btnReceivedStartPractice) btnReceivedStartPractice.addEventListener("click", () => startReceivedQuiz("PRACTICE"));

  const btnReceivedStartExam = document.getElementById("btn-received-start-exam");
  if (btnReceivedStartExam) btnReceivedStartExam.addEventListener("click", () => startReceivedQuiz("EXAM"));

  // Check URL hash for shared quiz on startup
  libraryReady.then(checkSharedQuizFromUrl);

  window.addEventListener("hashchange", () => {
    if (window.location.hash.startsWith("#share=")) {
      checkSharedQuizFromUrl();
    }
  });

  // Khởi động PWA Service Worker & Install prompt
  initPwaInstall();
});
