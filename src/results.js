// =============================================================================
// 11. RESULTS & REVIEW ENGINE
// =============================================================================

function renderResultsScreen() {
  const questions = AppState.session.questions;
  const answers = AppState.session.userAnswers;
  const total = questions.length;

  let correctCount = 0;
  const wrongQuestions = [];
  let skippedCount = 0;

  questions.forEach((q, idx) => {
    const userChoice = answers[idx];
    if (userChoice === undefined) {
      skippedCount++;
    } else if (userChoice === q.correctIndex) {
      correctCount++;
    } else {
      wrongQuestions.push(q);
    }
  });

  const wrongCount = wrongQuestions.length;
  const score10 = ((correctCount / total) * 10).toFixed(1);
  const percent = Math.round((correctCount / total) * 100);

  // Update elements
  document.getElementById("result-score-10").textContent = score10;
  document.getElementById("result-score-percent").textContent = percent;
  document.getElementById("view-result")?.style.setProperty("--score-progress", `${percent}%`);
  document.getElementById("result-stat-correct").textContent = correctCount;
  document.getElementById("result-stat-wrong").textContent = wrongCount;
  document.getElementById("result-stat-skipped").textContent = skippedCount;

  // Format time spent
  const timeSec = AppState.session.timeSpent;
  const mins = Math.floor(timeSec / 60);
  const secs = timeSec % 60;
  document.getElementById("result-stat-time").textContent =
    `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  // Verdict evaluation
  const titleEl = document.getElementById("result-verdict-title");
  const descEl = document.getElementById("result-verdict-desc");

  titleEl.textContent = skippedCount ? quizFormat("Bạn còn {0} câu chưa làm",skippedCount)
    : wrongCount ? quizText("Bạn đã hoàn thành bài") : quizText("Bạn đã trả lời đúng tất cả các câu");
  descEl.textContent = wrongCount ? quizFormat("Xem lời giải hoặc ôn lại {0} câu sai.",wrongCount)
    : skippedCount ? quizText("Xem lại các câu đã bỏ trống bên dưới.") : quizText("Bạn có thể xem lại từng câu ở bên dưới.");

  // Completion feedback
  if (percent >= 75) {
    showCompletionEffect();
  }

  // Save attempt to Learning Analytics History
  if (!AppState.session.quizId?.startsWith?.("public:")) saveQuizHistory({
    id: `hist_${Date.now()}`,
    quizId: AppState.session.quizId,
    quizTitle: AppState.session.quizTitle || "Bài kiểm tra",
    category: AppState.session.category || "Chung",
    mode: AppState.session.mode,
    score10: parseFloat(score10),
    percent: percent,
    correctCount: correctCount,
    wrongCount: wrongCount,
    skippedCount: skippedCount,
    total: total,
    timeSpent: AppState.session.timeSpent,
    timestamp: new Date().toISOString()
  });

  // Flashcards are saved as soon as the user marks them for review.
  if (!AppState.session.quizId?.startsWith?.("public:") && wrongCount > 0 && AppState.session.mode !== "FLASHCARD") {
    addMistakesToVault(wrongQuestions, AppState.session.quizTitle || "Bài kiểm tra");
  }

  // Toggle retry wrongs button visibility
  const editBtn = document.getElementById("btn-edit-current-quiz-result");
  if (editBtn) editBtn.style.display = AppState.quizzes.some(q => q.id === AppState.session.quizId) ? "" : "none";
  const retryWrongsBtn = document.getElementById("btn-retry-wrongs");
  if (retryWrongsBtn) {
    retryWrongsBtn.style.display = wrongCount > 0 ? "inline-flex" : "none";
  }

  // Toggle AI Tutor buttons
  const aiTutorBtn = document.getElementById("btn-ai-tutor-wrongs");
  if (aiTutorBtn) {
    aiTutorBtn.style.display = wrongCount > 0 ? "inline-flex" : "none";
    aiTutorBtn.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>
      ${quizFormat("AI giải thích câu sai ({0})",wrongCount)}
    `;
  }
  const aiTutorSubBtn = document.getElementById("btn-ai-tutor-wrongs-sub");
  if (aiTutorSubBtn) {
    aiTutorSubBtn.style.display = wrongCount > 0 ? "inline-flex" : "none";
    aiTutorSubBtn.textContent = quizFormat("AI giải thích câu sai ({0})",wrongCount);
  }

  // Render question-by-question review
  document.querySelectorAll("#review-filters [data-review-filter]").forEach(chip => {
    chip.classList.toggle("active", chip.dataset.reviewFilter === "ALL");
  });
  renderReviewList("ALL");
}

function renderReviewList(filter = "ALL") {
  const container = document.getElementById("review-list-container");
  if (!container) return;

  const questions = AppState.session.questions;
  const answers = AppState.session.userAnswers;

  const items = questions.map((q, idx) => {
    const userChoice = answers[idx];
    const isAnswered = userChoice !== undefined;
    const isCorrect = userChoice === q.correctIndex;

    return {
      index: idx,
      question: q,
      userChoice,
      isAnswered,
      isCorrect
    };
  }).filter(item => {
    if (filter === "CORRECT") return item.isCorrect;
    if (filter === "WRONG") return item.isAnswered && !item.isCorrect;
    return true;
  });

  if (items.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 2rem; background: var(--bg-surface); border-radius: var(--radius-lg); border: 1px dashed var(--border-subtle);">
        <p style="color: var(--text-muted);">${quizText("Không có câu hỏi nào theo bộ lọc đã chọn.")}</p>
      </div>
    `;
    return;
  }

  container.innerHTML = items.map(item => {
    const q = item.question;
    const statusClass = item.isCorrect ? "review-correct" : item.isAnswered ? "review-wrong" : "";
    const statusBadge = item.isCorrect
      ? `<span class="badge badge-success">${quizText("Chính xác")}</span>`
      : (item.isAnswered ? `<span class="badge badge-danger">${quizText("Làm sai")}</span>` : `<span class="badge badge-muted">${quizText("Chưa làm")}</span>`);

    const diff = getQuestionDifficulty(q);
    const diffBadge = diff === "EASY"
      ? `<span class="badge badge-diff-easy">${quizText("Dễ")}</span>`
      : (diff === "HARD" ? `<span class="badge badge-diff-hard">${quizText("Khó")}</span>` : `<span class="badge badge-diff-medium">${quizText("Vừa")}</span>`);

    const personalNote = getQuestionNote(AppState.session.quizId, q.id, item.index);

    return `
      <div class="review-item ${statusClass}">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.85rem; flex-wrap: wrap; gap: 0.5rem;">
          <div style="display: flex; align-items: center; gap: 0.5rem;">
            <strong style="color: var(--primary);">${quizText("Câu hỏi ")}${item.index + 1}</strong>
            ${diffBadge}
          </div>
          ${statusBadge}
        </div>

        <h4 style="font-size: 1.05rem; font-weight: 600; line-height: 1.5; margin-bottom: 1rem;">
          ${escapeHtml(q.text)}
        </h4>

        ${getQuestionImages(q).map(src => `<div class="question-image-container"><img src="${escapeHtml(src)}" class="question-img" onclick="openImageZoom(this.src)" title="${quizText("Bấm để phóng to")}" alt="${quizText("Hình ảnh câu hỏi")}" /></div>`).join("")}

        <div style="display: flex; flex-direction: column; gap: 0.5rem; margin-bottom: 1rem;">
          ${q.options.map((opt, optIdx) => {
            const letter = String.fromCharCode(65 + optIdx);
            const isUserPick = item.userChoice === optIdx;
            const isAnswerKey = optIdx === q.correctIndex;

            let optStyle = "background: var(--bg-app); border: 1px solid var(--border-subtle);";
            if (isAnswerKey) {
              optStyle = "background: var(--success-light); border: 1.5px solid var(--success); color: var(--success); font-weight: 600;";
            } else if (isUserPick && !isAnswerKey) {
              optStyle = "background: var(--danger-light); border: 1.5px solid var(--danger); color: var(--danger); font-weight: 600;";
            }

            return `
              <div class="review-choice ${isAnswerKey ? 'is-correct' : isUserPick ? 'is-wrong' : ''}" style="display: flex; align-items: center; gap: 0.75rem; padding: 0.65rem 1rem; border-radius: var(--radius-md); ${optStyle}">
                <strong style="width: 24px;">${letter}.</strong>
                <span style="flex: 1;">${escapeHtml(opt)}</span>
                ${isAnswerKey ? `<span>${quizText("✔ Đáp án đúng")}</span>` : ''}
                ${isUserPick && !isAnswerKey ? `<span>${quizText("✖ Lựa chọn của bạn")}</span>` : ''}
              </div>
            `;
          }).join("")}
        </div>

        ${q.explanation ? `
          <div style="background: var(--bg-muted); padding: 0.85rem 1.25rem; border-radius: var(--radius-md); font-size: 0.875rem; border-left: 3px solid var(--primary);">
            <strong style="color: var(--primary);">${quizText("Giải thích:")}</strong> ${escapeHtml(q.explanation)}
          </div>
        ` : ''}

        ${personalNote ? `
          <div class="review-sticky-note-box" style="margin-top: 0.75rem;">
            <div style="font-weight: 600; color: var(--warning); margin-bottom: 0.35rem; display: flex; align-items: center; gap: 0.35rem;">
              ${quizText("Ghi chú của bạn")}
            </div>
            <div style="font-style: italic; color: var(--text-main); white-space: pre-wrap;">${escapeHtml(personalNote)}</div>
          </div>
        ` : ''}
      </div>
    `;
  }).join("");
  renderMathInElementSafe(container);
}

// Retry only incorrect questions
function retryWrongQuestions() {
  const questions = AppState.session.questions;
  const answers = AppState.session.userAnswers;

  const wrongQuestions = questions.filter((q, idx) => answers[idx] !== undefined && answers[idx] !== q.correctIndex);
  if (wrongQuestions.length === 0) {
    showToast(quizText("Không có câu sai để ôn lại."), "info");
    return;
  }

  initRunnerSession({
    quizId: AppState.session.quizId,
    quizTitle: AppState.session.quizTitle,
    retryMistakes: true,
    category: AppState.session.category,
    mode: "PRACTICE", // Practice mode is ideal for learning from mistakes
    questions: wrongQuestions,
    durationMinutes: Math.max(5, Math.ceil(wrongQuestions.length * 1.5))
  });
}

// Retry whole quiz with same setup
function retryAllQuestions() {
  const origQuiz = AppState.quizzes.find(q => q.id === AppState.session.quizId);
  if (origQuiz) {
    openSetupModal(origQuiz.id, AppState.session.mode);
  } else {
    // If ad-hoc, just re-run session questions
    initRunnerSession(AppState.session);
  }
}
