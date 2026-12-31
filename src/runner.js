// =============================================================================
// 9. QUIZ SETUP MODAL & RANDOMIZATION (XÁO TRỘN CÂU HỎI & ĐÁP ÁN)
// =============================================================================

let targetQuizForSetup = null;
let currentSetupMode = "PRACTICE"; // PRACTICE or EXAM

function openSetupModal(quizId, defaultMode = "PRACTICE", guestQuiz = null) {
  const quiz = guestQuiz || AppState.quizzes.find(q => q.id === quizId);
  if (!quiz) {
    showToast(quizText("Không tìm thấy đề đã chọn."), "danger");
    return;
  }

  const edit = document.getElementById("btn-setup-edit-quiz");
  if (edit) edit.style.display = guestQuiz ? "none" : "";
  targetQuizForSetup = quiz;
  currentSetupMode = defaultMode;

  const modal = document.getElementById("modal-setup");
  const title = document.getElementById("setup-modal-title");
  const timeInput = document.getElementById("input-custom-duration");
  const limitSelect = document.getElementById("select-question-limit");

  if (title) { title.textContent = quiz.title; title.title = quiz.title; }
  if (timeInput) timeInput.value = quiz.timeLimit || 15;

  // Build question limit dropdown options
  if (limitSelect) {
    const total = quiz.questions.length;
    let optionsHtml = `<option value="ALL">${quizText("Làm toàn bộ (")}${quizCount(total)})</option>`;
    [5, 10, 15, 20, 30, 40, 50].forEach(num => {
      if (num < total) {
        optionsHtml += `<option value="${num}">${quizText("Chọn ngẫu nhiên ")}${quizCount(num)}</option>`;
      }
    });
    limitSelect.innerHTML = optionsHtml;
  }

  // Update mode selection UI
  updateModeSelectionCards(defaultMode);

  // Sync Bàn phím Pro setting
  const shortcutsEl = document.getElementById("toggle-setup-shortcuts");
  if (shortcutsEl) shortcutsEl.checked = isShortcutsEnabled();

  modal.classList.add("open");
}

function closeSetupModal() {
  const modal = document.getElementById("modal-setup");
  if (modal) modal.classList.remove("open");
  targetQuizForSetup = null;
}

function refreshSetupSummary() {
  const quiz = targetQuizForSetup;
  const subtitle = document.getElementById("setup-modal-subtitle");
  if (!quiz || !subtitle) return;
  const limit = document.getElementById("select-question-limit")?.value;
  const count = Number(limit) || quiz.questions.length;
  const minutes = currentSetupMode === "EXAM"
    ? Number(document.getElementById("input-custom-duration")?.value)
    : quiz.timeLimit || 15;
  subtitle.textContent = quizCount(count) + (minutes > 0 ? " · " + minutes + quizText(" phút") : "");
}

function updateModeSelectionCards(mode) {
  currentSetupMode = mode;
  refreshSetupSummary();
  const customTimeGroup = document.getElementById("group-custom-time");

  document.querySelectorAll("#modal-setup .mode-card").forEach(card => {
    const selected = card.dataset.mode === mode;
    card.classList.toggle("selected", selected);
    card.setAttribute("aria-pressed", String(selected));
  });

  // Chỉ hiện chọn thời gian thi ở chế độ Thi thử (EXAM). Ôn tập, Flashcard và Sinh tồn đều không giới hạn thời gian thi.
  if (customTimeGroup) {
    customTimeGroup.style.display = (mode === "EXAM") ? "block" : "none";
  }
}

// Fisher-Yates array shuffle algorithm
function shuffleArray(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Nhận diện độ khó của câu hỏi tự động hoặc theo tag
function getQuestionDifficulty(q) {
  if (q.difficulty) return q.difficulty;
  const text = (q.text || "") + " " + (q.explanation || "");
  if (/\[\s*(?:Khó|Hard|KHO|KHÓ)\s*\]/i.test(text) || /#kho\b/i.test(text)) return "HARD";
  if (/\[\s*(?:Dễ|Easy|DE|DỄ)\s*\]/i.test(text) || /#de\b/i.test(text)) return "EASY";
  if (/\[\s*(?:Vừa|Trung bình|Medium|TB)\s*\]/i.test(text) || /#vua\b/i.test(text)) return "MEDIUM";

  // Đánh giá dựa trên độ dài và độ phức tạp phương án
  if (text.length > 220 || (q.options && q.options.some(o => o && o.length > 75)) || /[\\\$]|\b(chọn phát biểu sai|không đúng)\b/i.test(text)) {
    return "HARD";
  }
  if (text.length < 80 && q.options && q.options.every(o => o && o.length < 32)) {
    return "EASY";
  }
  return "MEDIUM";
}

// Tách các hashtag chủ đề nếu có trong câu hỏi
function extractQuestionTags(text) {
  if (!text) return [];
  const matches = text.match(/#([a-zA-Z0-9_\u00C0-\u1EF9]+)/g);
  return matches ? matches.map(m => m.substring(1)) : [];
}

/**
 * Chuẩn bị câu hỏi với tùy chọn XÁO TRỘN CÂU HỎI & XÁO TRỘN ĐÁP ÁN:
 * Khi đảo đáp án, chúng ta bảo đảm ánh xạ chính xác vị trí đáp án đúng mới!
 */
// Giữ thứ tự theo vị trí gốc, kể cả khi hai phương án trùng chữ.
// Nháp chỉ cần các chỉ số này để đọc lại đề và ảnh từ thư viện.
const sessionOrder = new WeakMap();
function prepareSessionQuestion(q, index, order) {
  const images = getQuestionImages(q);
  const question = {
    id: q.id || `q_${index}`,
    text: q.text || "",
    image: images[0] || null,
    images,
    options: order.map(i => q.options[i]),
    correctIndex: order.indexOf(q.correctIndex),
    explanation: q.explanation || "",
    difficulty: getQuestionDifficulty(q),
    tags: extractQuestionTags(q.text)
  };
  sessionOrder.set(question, [index, order]);
  return question;
}

function prepareSessionQuestions(rawQuestions, shuffleQuestions, shuffleOptions, limitCount) {
  if (!Array.isArray(rawQuestions)) return [];

  const processed = rawQuestions.map((q, index) => {
    const order = Array.isArray(q.options) ? q.options.map((_, i) => i) : [];
    return prepareSessionQuestion(q, index, shuffleOptions ? shuffleArray(order) : order);
  });

  // Chọn ngẫu nhiên cả khi người học muốn giữ thứ tự gốc của các câu đã chọn.
  const limited = limitCount > 0 && limitCount < processed.length;
  if (!shuffleQuestions && !limited) return processed;
  const shuffled = shuffleArray(processed);
  if (!limited) return shuffled;
  const chosen = shuffled.slice(0, limitCount);
  if (shuffleQuestions) return chosen;
  const selected = new Set(chosen);
  return processed.filter(q => selected.has(q));
}

// Bắt đầu làm bài từ Modal Setup
function startQuizSession() {
  if (!targetQuizForSetup) {
    showToast(quizText("Không tìm thấy đề để bắt đầu."), "danger");
    return;
  }

  // Lưu tham chiếu đề thi và chế độ TRƯỚC KHI gọi closeSetupModal()
  const currentQuiz = targetQuizForSetup;
  const currentMode = currentSetupMode || "PRACTICE";
  const error = validateQuizQuestions(currentQuiz.questions);
  if (error) {
    showToast(error, "danger");
    return;
  }

  const shuffleQ = document.getElementById("toggle-shuffle-questions") ? document.getElementById("toggle-shuffle-questions").checked : true;
  const shuffleOpts = document.getElementById("toggle-shuffle-options") ? document.getElementById("toggle-shuffle-options").checked : true;
  const limitVal = document.getElementById("select-question-limit") ? document.getElementById("select-question-limit").value : "ALL";
  const customTime = Number(document.getElementById("input-custom-duration")?.value ?? currentQuiz.timeLimit ?? 15);
  if (currentMode === "EXAM" && (!Number.isInteger(customTime) || customTime < 1 || customTime > 180)) {
    showToast(quizText("Thời gian thi phải là số nguyên từ 1 đến 180 phút."), "warning");
    return;
  }

  const shortcutsEl = document.getElementById("toggle-setup-shortcuts");
  if (shortcutsEl) {
    setShortcutsEnabled(shortcutsEl.checked);
  }

  const limitCount = limitVal === "ALL" ? 0 : parseInt(limitVal);

  const preparedQuestions = prepareSessionQuestions(
    currentQuiz.questions,
    shuffleQ,
    shuffleOpts,
    limitCount
  );

  if (!preparedQuestions || preparedQuestions.length === 0) {
    showToast(quizText("Đề này chưa có câu hỏi."), "danger");
    return;
  }

  // Đóng modal cài đặt an toàn
  closeSetupModal();

  // Khởi động phiên làm bài
  initRunnerSession({
    quizId: currentQuiz.id,
    quizTitle: currentQuiz.title,
    category: currentQuiz.category,
    mode: currentMode,
    questions: preparedQuestions,
    durationMinutes: currentMode === "EXAM" ? customTime : currentQuiz.timeLimit || 15
  });
}

// =============================================================================
// 10. QUIZ RUNNER ENGINE (ÔN TẬP & THI THỬ)
// =============================================================================

function stopRunnerTimers() {
  const session = AppState.session;
  clearTimeout(session.timerInterval);
  session.startedAt = session.survivalDeadline = null;
  if (session.feedbackFrame) cancelAnimationFrame(session.feedbackFrame);
  clearInterval(session.survivalTimerInterval);
  clearTimeout(session.survivalAdvanceTimer);
  session.timerInterval = null;
  session.survivalTimerInterval = null;
  session.survivalAdvanceTimer = null;
  cancelAutoAdvance();
}

function initRunnerSession(config, resume = null) {
  stopRunnerTimers();

  const isFlashcard = config.mode === "FLASHCARD";
  const isSurvival = config.mode === "SURVIVAL";

  AppState.session = {
    mode: config.mode,
    quizId: config.quizId,
    quizTitle: config.quizTitle,
    category: config.category,
    questions: config.questions,
    userAnswers: {},
    answeredCount: 0,
    practiceCorrect: 0,
    flags: new Set(),
    currentIndex: 0,
    durationMinutes: config.durationMinutes,
    timeRemaining: config.durationMinutes * 60,
    timeSpent: 0,
    timerInterval: null,
    isFlashcard: isFlashcard,
    isSubmitted: false,
    // Survival Mode Attributes
    survivalLives: 3,
    survivalScore: 0,
    survivalCombo: 1,
    survivalMaxCombo: 0,
    survivalSurvived: 0,
    survivalQuestionTimer: 15,
    survivalTimerInterval: null
  };
  if (resume) Object.assign(AppState.session, resume);

  // Setup UI elements
  const modeBadge = document.getElementById("runner-mode-badge");
  const catBadge = document.getElementById("runner-category-badge");
  const titleEl = document.getElementById("runner-quiz-title");
  const finishBtnText = document.getElementById("btn-finish-quiz-text");
  const standardView = document.getElementById("standard-question-view");
  const flashcardView = document.getElementById("flashcard-view");
  const hudContainer = document.getElementById("survival-hud-container");
  const timerContainer = document.getElementById("quiz-timer-container");
  const noteDrawer = document.getElementById("sticky-note-drawer");
  if (noteDrawer) noteDrawer.style.display = "none";

  if (hudContainer) {
    hudContainer.style.display = isSurvival ? "flex" : "none";
  }

  if (timerContainer) {
    timerContainer.style.display = isSurvival ? "none" : "flex";
    timerContainer.classList.remove("timer-warning");
  }

  if (modeBadge) {
    if (config.mode === "SURVIVAL") {
      modeBadge.textContent = quizText("Sinh tồn");
      modeBadge.className = "badge btn-survival";
    } else if (config.mode === "FLASHCARD") {
      modeBadge.textContent = "Flashcard";
      modeBadge.className = "badge badge-primary";
    } else if (config.mode === "PRACTICE") {
      modeBadge.textContent = quizText("Ôn tập");
      modeBadge.className = "badge badge-primary";
    } else {
      modeBadge.textContent = quizText("Thi thử");
      modeBadge.className = "badge badge-warning";
    }
  }

  if (catBadge) catBadge.textContent = config.quizId==="mistake_vault_quiz" ? quizText("Luyện câu sai") : config.category || quizText("Chưa phân môn");
  if (titleEl) {
    titleEl.textContent = displayQuizTitle(config) + (config.retryMistakes ? " · " + quizText("Ôn lại câu sai") : "");
    titleEl.title = titleEl.textContent;
  }
  if (finishBtnText) {
    if (isSurvival) finishBtnText.textContent = quizText("Dừng lại");
    else finishBtnText.textContent = (config.mode === "PRACTICE" || config.mode === "FLASHCARD") ? quizText("Kết thúc") : quizText("Nộp bài");
  }

  // Hiển thị thống kê câu đúng / sai tức thì trong chế độ Ôn tập
  const practiceStatsEl = document.getElementById("practice-score-stats");
  if (practiceStatsEl) {
    practiceStatsEl.style.display = (config.mode === "PRACTICE") ? "inline-flex" : "none";
  }
  updatePracticeStats();

  if (standardView && flashcardView) {
    if (isFlashcard) {
      standardView.style.display = "none";
      flashcardView.style.display = "block";
    } else {
      standardView.style.display = "block";
      flashcardView.style.display = "none";
    }
  }

  // Dynamic legend updating for Practice vs Exam vs Survival
  const isPracticeMode = config.mode === "PRACTICE" || config.mode === "FLASHCARD" || isSurvival;
  const legendDotStatus = document.getElementById("legend-dot-status");
  const legendTextStatus = document.getElementById("legend-text-status");
  const legendItemWrong = document.getElementById("legend-item-wrong");

  if (legendDotStatus && legendTextStatus) {
    if (isPracticeMode) {
      legendDotStatus.className = "legend-dot dot-correct";
      legendTextStatus.textContent = quizText("Đúng / Thuộc");
      if (legendItemWrong) legendItemWrong.style.display = "flex";
    } else {
      legendDotStatus.className = "legend-dot dot-answered";
      legendTextStatus.textContent = quizText("Đã làm");
      if (legendItemWrong) legendItemWrong.style.display = "none";
    }
  }

  if (isSurvival) {
    updateSurvivalHUD();
  }

  // Switch to Runner View
  switchView("view-runner");

  // Render question palette sidebar
  renderPalette();

  const session = AppState.session;
  loadQuestion(session.currentIndex);
  if (resume?.survivalAdvanceAt != null) scheduleSurvivalAdvance(session, resume.survivalAdvanceAt);
  startTimer();
  if (!session.isSubmitted) QuizRecovery.startRunner(session);
}

// Các callback nền có thể bị trì hoãn. Đồng hồ luôn tính lại từ mốc của phiên.
function syncRunnerClock(session = AppState.session, now = performance.now()) {
  if (session !== AppState.session || session.startedAt == null || session.isSubmitted) return false;
  const elapsed = Math.max(0, Math.floor((now - session.startedAt) / 1000));
  const exam = session.mode === "EXAM";
  const duration = session.durationMinutes * 60;
  session.timeSpent = exam ? Math.min(duration, elapsed) : elapsed;
  if (exam) session.timeRemaining = Math.max(0, duration - elapsed);
  const seconds = exam ? session.timeRemaining : elapsed;
  if (session.mode !== "SURVIVAL" && !document.hidden && seconds !== session.displayedSeconds) {
    session.displayedSeconds = seconds;
    const display = document.getElementById("quiz-timer-display");
    const minutes = String(Math.floor(seconds / 60)).padStart(2, "0");
    if (display) display.textContent = minutes + ":" + String(seconds % 60).padStart(2, "0");
    document.getElementById("quiz-timer-container")?.classList.toggle("timer-warning", exam && seconds <= 180 && seconds > 0);
  }
  if (exam && !seconds) {
    showToast(quizText("Hết giờ. Bài đã được nộp tự động."), "warning");
    submitQuiz(true);
    return false;
  }
  if (session.survivalDeadline != null) {
    const remaining = Math.max(0, Math.ceil((session.survivalDeadline - now) / 1000));
    if (remaining !== session.survivalQuestionTimer) {
      session.survivalQuestionTimer = remaining;
      if (!document.hidden) updateSurvivalHUD(true);
    }
    if (remaining === 0) {
      session.survivalDeadline = null;
      handleSurvivalTimeout();
      return false;
    }
  }
  return true;
}

function scheduleRunnerClock(session) {
  clearTimeout(session.timerInterval);
  session.timerInterval = null;
  if (session.startedAt == null || session.isSubmitted || session !== AppState.session) return;
  const now = performance.now();
  if (!syncRunnerClock(session, now)) return;
  let next;
  if (session.mode === "SURVIVAL") {
    if (session.survivalDeadline == null) return;
    next = session.survivalDeadline - (document.hidden ? 0 : (session.survivalQuestionTimer - 1) * 1000);
  } else if (document.hidden) {
    if (session.mode !== "EXAM") return;
    next = session.startedAt + session.durationMinutes * 60000;
  } else next = session.startedAt + (session.timeSpent + 1) * 1000;
  session.timerInterval = setTimeout(() => scheduleRunnerClock(session), Math.max(1, Math.ceil(next - now)));
}

function startTimer() {
  const session = AppState.session;
  session.startedAt ??= performance.now();
  scheduleRunnerClock(session);
}

document.addEventListener("visibilitychange", () => {
  const session = AppState.session;
  if (session.startedAt == null) return;
  scheduleRunnerClock(session);
  if (!document.hidden && session.survivalDeadline != null) updateSurvivalHUD(true);
});

function loadQuestion(index, advanceSurvival = false) {
  const questions = AppState.session.questions;
  if (AppState.session.isSubmitted || index < 0 || index >= questions.length) return;
  // Sinh tồn chỉ chuyển câu sau khi trả lời hoặc hết thời gian.
  if (AppState.session.mode === "SURVIVAL" && index !== AppState.session.currentIndex && !advanceSurvival) return;
  if (AppState.session.displayedIndex === index) return;
  AppState.session.displayedIndex = index;
  cancelAutoAdvance();

  const previous = AppState.session.currentIndex;
  AppState.session.currentIndex = index;
  const q = questions[index];
  const isSurvival = AppState.session.mode === "SURVIVAL";
  const hasAnswered = AppState.session.userAnswers[index] !== undefined;

  // Update counters
  const curIdxEl = document.getElementById("current-question-index");
  const totalCountEl = document.getElementById("total-questions-count");
  if (curIdxEl) curIdxEl.textContent = index + 1;
  if (totalCountEl) totalCountEl.textContent = questions.length;
  const mCurIdx = document.getElementById("mobile-nav-current-q");
  const mTotal = document.getElementById("mobile-nav-total-q");
  if (mCurIdx) mCurIdx.textContent = index + 1;
  if (mTotal) mTotal.textContent = questions.length;

  // Difficulty badge
  const diffBadgeEl = document.getElementById("question-difficulty-badge");
  if (diffBadgeEl) {
    const diff = q.difficulty || getQuestionDifficulty(q);
    if (diff === "EASY") {
      diffBadgeEl.innerHTML = `<span class="badge-diff-easy">${quizText("Dễ")}</span>`;
    } else if (diff === "HARD") {
      diffBadgeEl.innerHTML = `<span class="badge-diff-hard">${quizText("Khó")}</span>`;
    } else {
      diffBadgeEl.innerHTML = `<span class="badge-diff-medium">${quizText("Vừa")}</span>`;
    }
  }

  updateFlagButton(index);

  // Sticky Note for current question
  const noteBtn = document.getElementById("btn-toggle-note");
  const noteInput = document.getElementById("sticky-note-input");
  const notes = readQuestionNotes();
  const currentNote = getQuestionNote(AppState.session.quizId, q.id, index, notes);
  if (noteInput) noteInput.value = currentNote;
  if (noteBtn) noteBtn.classList.toggle("has-note", !!currentNote);

  // Navigation Prev/Next button states
  const prevBtn = document.getElementById("btn-prev-question");
  const nextBtn = document.getElementById("btn-next-question");
  if (prevBtn) prevBtn.disabled = isSurvival || index === 0;
  if (nextBtn) {
    nextBtn.disabled = isSurvival;
    if (index === questions.length - 1) {
      nextBtn.innerHTML = `${quizText("Hoàn thành")} <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
    } else {
      nextBtn.innerHTML = `${quizText("Câu sau")} <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"></polyline></svg>`;
    }
  }

  if (AppState.session.isFlashcard) {
    updateFlashcardContent(q);
  } else {
    const textEl = document.getElementById("question-text-content");
    textEl.textContent = q.text;
    renderQuestionImages(q, document.getElementById("question-image-box"), document.getElementById("question-img-el"));
    const container = document.getElementById("options-container");
    // Giữ nguyên nút, tiêu điểm và vùng bấm khi chỉ đổi nội dung câu.
    while (container.children.length > q.options.length) container.lastElementChild.remove();
    q.options.forEach((option, i) => {
      let button = container.children[i];
      if (!button) {
        button = document.createElement("button");
        button.type = "button";
        button.className = "option-btn";
        const letter = document.createElement("div");
        letter.className = "option-letter";
        letter.textContent = String.fromCharCode(65 + i);
        const label = document.createElement("div");
        label.style.flex = "1";
        button.append(letter, label);
        button.addEventListener("click", () => selectOption(AppState.session.currentIndex, i));
        container.append(button);
      }
      button.children[1].textContent = option;
    });
    renderMathInElementSafe(textEl);
    renderMathInElementSafe(container);
    updateAnswerFeedback(true);
  }
  updatePaletteCellStatus(previous, notes);
  if (isSurvival && !hasAnswered && AppState.session.survivalDeadline == null) startSurvivalQuestionTimer();
  if (AppState.session.startedAt != null) QuizRecovery.runnerChanged();
  if (typeof PdcUI !== "undefined") PdcUI.question(index, previous);
}

function updateAnswerFeedback(changedQuestion = false) {
  const {mode, questions, currentIndex, userAnswers} = AppState.session;
  const q = questions[currentIndex];
  const choice = userAnswers[currentIndex];
  const locked = mode !== "EXAM" && choice !== undefined;
  const options = document.getElementById("options-container");
  const session = AppState.session;
  if (session.feedbackFrame) cancelAnimationFrame(session.feedbackFrame);
  options.classList.toggle("changing-question", changedQuestion);
  if (changedQuestion) {
    session.feedbackFrame = requestAnimationFrame(() => {
      session.feedbackFrame = requestAnimationFrame(() => {
        session.feedbackFrame = null;
        options.classList.remove("changing-question");
      });
    });
  }
  Array.from(options.children).forEach((button, i) => {
    const selected = i === choice;
    const correct = locked && i === q.correctIndex;
    const wrong = locked && selected && !correct;
    button.classList.toggle("selected", selected);
    button.classList.toggle("locked", locked);
    button.classList.toggle("correct-choice", correct);
    button.classList.toggle("wrong-choice", wrong);
    button.setAttribute("aria-pressed", String(selected));
    button.setAttribute("aria-disabled", String(locked));
    button.children[2]?.remove();
    if (correct || wrong) {
      const icon = document.createElement("span");
      icon.setAttribute("role", "img");
      icon.setAttribute("aria-label", correct ? quizText("Đáp án đúng") : quizText("Trả lời sai"));
      icon.style.color = correct ? "var(--success)" : "var(--danger)";
      icon.innerHTML = '<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="' +
        (correct ? "m5 12 4 4L19 6" : "m6 6 12 12M18 6 6 18") + '"/></svg>';
      button.append(icon);
    }
  });
  const explanation = document.getElementById("explanation-container");
  const show = mode === "PRACTICE" && locked && q.explanation;
  explanation.style.display = show ? "block" : "none";
  if (show) {
    const text = document.getElementById("explanation-text-content");
    text.textContent = q.explanation;
    renderMathInElementSafe(text);
  }
}

function selectOption(qIndex, optionIndex) {
  const q = AppState.session.questions[qIndex];
  if (AppState.session.isSubmitted || qIndex !== AppState.session.currentIndex || !q ||
      !Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= q.options.length) return;
  if (AppState.session.startedAt != null && !syncRunnerClock()) return;
  if (AppState.session.userAnswers[qIndex] === optionIndex) return;
  const isPractice = AppState.session.mode === "PRACTICE";
  const isSurvival = AppState.session.mode === "SURVIVAL";
  const hasAnswered = AppState.session.userAnswers[qIndex] !== undefined;

  // In practice or survival mode, once answered, lock option clicks
  if ((isPractice || isSurvival) && hasAnswered) return;

  recordAnswer(qIndex, optionIndex);

  const isCorrect = optionIndex === q.correctIndex;

  if (isSurvival) {
    handleSurvivalAnswer(qIndex, isCorrect);
    return;
  }

  if (isPractice) {
    if (isCorrect) {
      AppState.session.practiceCorrect++;
      playSound("correct");
    } else {
      playSound("wrong");
    }
  } else {
    playSound("click");
  }

  updateAnswerFeedback();
  updatePaletteCellStatus();

  // Cập nhật thống kê đúng / sai tức thì cho chế độ Ôn tập
  if (isPractice) {
    updatePracticeStats();
  }

  // Trigger auto-advance if enabled
  triggerAutoAdvance(qIndex);
}

function updatePracticeStats() {
  const practiceStatsEl = document.getElementById("practice-score-stats");
  if (!practiceStatsEl) return;
  if (!AppState.session || AppState.session.mode !== "PRACTICE") {
    practiceStatsEl.style.display = "none";
    return;
  }
  practiceStatsEl.style.display = "inline-flex";

  const correct = AppState.session.practiceCorrect;
  const wrong = AppState.session.answeredCount - correct;

  const cEl = document.getElementById("practice-correct-count");
  const wEl = document.getElementById("practice-wrong-count");
  if (cEl) cEl.textContent = correct;
  if (wEl) wEl.textContent = wrong;
}

function restartCurrentQuizSession() {
  if (!AppState.session || !AppState.session.questions || AppState.session.questions.length === 0) return;

  if (!confirm(quizText("Bạn có muốn làm lại từ đầu bộ đề thi này không? Tất cả các câu trả lời hiện tại sẽ được làm mới."))) {
    return;
  }

  initRunnerSession(AppState.session);
  showToast(quizText("Đã bắt đầu lại từ câu đầu tiên."), "info");
}

// =============================================================================
// AUTO-ADVANCE QUESTION ENGINE (v3.3.2)
// =============================================================================

function initAutoAdvanceSetting() {
  const saved = readPreference(STORAGE_KEYS.AUTO_ADVANCE);
  AppState.autoAdvance = ["off", "0", "0.5", "1", "1.5", "2", "3", "5"].includes(saved) ? saved : "1.5";
  updateAutoAdvanceUI(AppState.autoAdvance);
}

function setAutoAdvanceSetting(val) {
  AppState.autoAdvance = String(val);
  writePreference(STORAGE_KEYS.AUTO_ADVANCE, AppState.autoAdvance);

  updateAutoAdvanceUI(AppState.autoAdvance);
  cancelAutoAdvance();

}

function updateAutoAdvanceUI(val) {
  const labelEl = document.getElementById("auto-advance-display-text");
  const btnEl = document.getElementById("btn-toggle-auto-advance");
  const setupSelect = document.getElementById("select-setup-auto-advance");

  if (labelEl && btnEl) {
    if (val === "off") {
      labelEl.textContent = quizText("Tự chuyển: Tắt");
      btnEl.classList.add("is-off");
    } else if (val === "0") {
      labelEl.textContent = quizText("Tự chuyển: 0s (Ngay)");
      btnEl.classList.remove("is-off");
    } else {
      labelEl.textContent = `${quizText("Tự chuyển: ")}${val}s`;
      btnEl.classList.remove("is-off");
    }
  }

  // Update active state in runner dropdown
  document.querySelectorAll(".auto-advance-opt").forEach(opt => {
    if (opt.getAttribute("data-speed") === val) {
      opt.classList.add("active");
    } else {
      opt.classList.remove("active");
    }
  });

  // Sync setup modal select
  if (setupSelect && setupSelect.value !== val) {
    setupSelect.value = val;
  }
}

function triggerAutoAdvance(qIndex) {
  cancelAutoAdvance();

  const val = AppState.autoAdvance;
  if (!val || val === "off") return;
  if (!AppState.session || !AppState.session.questions) return;
  if (AppState.session.mode === "FLASHCARD") return;

  const nextIndex = qIndex + 1;
  const questions = AppState.session.questions;
  if (nextIndex >= questions.length) {
    // Reached the last question
    return;
  }

  if (val === "0") {
    // Instant advance
    loadQuestion(nextIndex);
    return;
  }

  const delaySec = parseFloat(val) || 1.5;
  const indicator = document.getElementById("auto-advance-indicator");
  const textEl = document.getElementById("auto-advance-toast-text");
  const progressLine = document.getElementById("auto-advance-progress-line");

  if (indicator && textEl) {
    textEl.textContent = `${quizText("Tự động chuyển câu sau ")}${delaySec}s...`;
    indicator.style.display = "flex";
  }

  if (progressLine && PdcUI.canMove()) {
    AppState.session.progressAnimation = progressLine.animate(
      [{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }],
      { duration: delaySec * 1000, fill: "forwards" }
    );
  }

  AppState.session.autoAdvanceTimer = setTimeout(() => {
    cancelAutoAdvance();
    loadQuestion(nextIndex);
  }, delaySec * 1000);
}

function cancelAutoAdvance() {
  if (AppState.session && AppState.session.autoAdvanceTimer) {
    clearTimeout(AppState.session.autoAdvanceTimer);
    AppState.session.autoAdvanceTimer = null;
  }
  const indicator = document.getElementById("auto-advance-indicator");
  if (indicator) indicator.style.display = "none";
  if (AppState.session?.progressAnimation) {
    AppState.session.progressAnimation.cancel();
    AppState.session.progressAnimation = null;
  }
}

function updateFlagButton(index) {
  const flagged = AppState.session.flags.has(index);
  const btn = document.getElementById("btn-flag-question");
  btn.classList.toggle("flagged", flagged);
  btn.setAttribute("aria-pressed", String(flagged));
  document.getElementById("flag-btn-text").textContent = flagged ? quizText("Đã cắm cờ") : quizText("Đặt cờ");
}

function toggleFlagCurrentQuestion() {
  const idx = AppState.session.currentIndex;
  if (AppState.session.flags.has(idx)) {
    AppState.session.flags.delete(idx);
    showToast(quizFormat("Đã bỏ cờ ở câu {0}.",idx + 1));
  } else {
    AppState.session.flags.add(idx);
    showToast(quizFormat("Đã đánh dấu câu {0} để xem lại.",idx + 1));
  }
  updateFlagButton(idx);
  updatePaletteCellStatus();
  QuizRecovery.runnerChanged();
}

// Palette Sidebar
function renderPalette() {
  const container = document.getElementById("palette-grid-container");
  const progressBadge = document.getElementById("palette-progress-badge");
  if (!container) return;

  const total = AppState.session.questions.length;
  if (progressBadge) progressBadge.textContent = `0 / ${total}`;

  container.onclick = event => {
    const cell = event.target.closest("button[data-index]");
    if (cell && !cell.disabled) loadQuestion(Number(cell.dataset.index));
  };
  container.innerHTML = AppState.session.questions.map((_, idx) => {
    if (AppState.session.mode === "SURVIVAL") {
      return `<button type="button" disabled class="palette-cell" id="palette-cell-${idx}" style="cursor: default;">${idx + 1}</button>`;
    }
    return `<button type="button" class="palette-cell" id="palette-cell-${idx}" data-index="${idx}" title="${quizText("Câu ")}${idx + 1}" aria-label="${quizText("Câu ")}${idx + 1}">${idx + 1}</button>`;
  }).join("");

  const notes = readQuestionNotes();
  AppState.session.questions.forEach((_, index) => updatePaletteCell(index, notes));
  updateProgress();
}

function updatePaletteCell(i, notes) {
  const cell = document.getElementById("palette-cell-" + i);
  const { questions, quizId, currentIndex, userAnswers, flags, mode } = AppState.session;
  const q = questions[i];
  if (!cell || !q) return;

  const current = i === currentIndex;
  cell.classList.toggle("current", current);
  if (current) cell.setAttribute("aria-current", "step");
  else cell.removeAttribute("aria-current");

  const answered = userAnswers[i] !== undefined;
  const feedback = mode !== "EXAM" && answered;
  const correct = userAnswers[i] === q.correctIndex;
  const hasNote = !!notes[getQuestionNoteKey(quizId, q.id, i)];
  cell.classList.toggle("answered", answered && !feedback);
  cell.classList.toggle("correct", feedback && correct);
  cell.classList.toggle("wrong", feedback && !correct);
  cell.classList.toggle("flagged", flags.has(i));
  cell.classList.toggle("has-note", hasNote);
  const state = !answered ? quizText("Chưa làm") : !feedback ? quizText("Đã làm") : correct ? quizText("Đúng") : "Sai";
  cell.setAttribute("aria-label", quizText("Câu ") + (i + 1) + ", " + state + (flags.has(i) ? quizText(", đặt cờ") : "") + (hasNote ? quizText(", có ghi chú") : ""));
}

function updatePaletteCellStatus(previous, notes = readQuestionNotes()) {
  const i = AppState.session.currentIndex;
  if (previous != null && previous !== i) updatePaletteCell(previous, notes);
  updatePaletteCell(i, notes);
  updateProgress();
}

function updateProgress() {
  const { questions, answeredCount } = AppState.session;
  const total = questions.length;
  const badge = document.getElementById("palette-progress-badge");
  const text = answeredCount + " / " + total;
  if (badge && badge.textContent === text && AppState.session.progressDrawn) return;
  if (badge) badge.textContent = text;
  const fill = document.getElementById("answer-progress");
  if (fill) fill.style.transform = "scaleX(" + (total ? answeredCount / total : 0) + ")";
  AppState.session.progressDrawn = true;
}

function recordAnswer(index, choice) {
  const session = AppState.session;
  if (session.userAnswers[index] === undefined) session.answeredCount++;
  session.userAnswers[index] = choice;
  if (typeof QuizRecovery !== "undefined") QuizRecovery.runnerChanged();
}

// =============================================================================
// SURVIVAL MODE ENGINE (15s/CÂU, 3 MẠNG, COMBO ĐIỂM)
// =============================================================================

function startSurvivalQuestionTimer() {
  const session = AppState.session;
  if (session.mode !== "SURVIVAL") return;
  session.survivalQuestionTimer = session.survivalNextTime || 15;
  session.survivalQuestionLimit = session.survivalQuestionTimer;
  session.survivalNextTime = 0;
  session.survivalDeadline = performance.now() + session.survivalQuestionLimit * 1000;
  updateSurvivalHUD();
  if (session.startedAt != null) scheduleRunnerClock(session);
}

function handleSurvivalTimeout() {
  const index = AppState.session.currentIndex;
  recordAnswer(index, -1);
  handleSurvivalAnswer(index, false, true);
}

function handleSurvivalAnswer(qIndex, isCorrect, timedOut = false) {
  clearTimeout(AppState.session.timerInterval);
  AppState.session.timerInterval = null;
  AppState.session.survivalDeadline = null;
  updateAnswerFeedback();
  updatePaletteCellStatus();

  if (isCorrect) {
    playSound("correct");
    const points = 100 * AppState.session.survivalCombo;
    AppState.session.survivalScore += points;
    if (AppState.session.survivalCombo > AppState.session.survivalMaxCombo) {
      AppState.session.survivalMaxCombo = AppState.session.survivalCombo;
    }
    AppState.session.survivalCombo++;
    AppState.session.survivalSurvived++;

    // Giữ phần thưởng cho câu sau, tối đa 25 giây.
    AppState.session.survivalNextTime = Math.min(25, Math.max(15, AppState.session.survivalQuestionTimer) + 5);
    updateSurvivalHUD();
    showToast(quizFormat("+{0} điểm! Combo ×{1} (+5 giây)",points,AppState.session.survivalCombo - 1), "success");
  } else {
    playSound("wrong");
    const card = document.querySelector(".question-card-main");
    if (card) {
      card.classList.add("shake-screen");
      setTimeout(() => card.classList.remove("shake-screen"), 400);
    }

    AppState.session.survivalLives--;
    AppState.session.survivalCombo = 1;
    updateSurvivalHUD();

    if (AppState.session.survivalLives > 0) {
      showToast(quizFormat("{0}Mất 1 mạng. Số mạng còn lại: {1}.",timedOut ? quizText("Hết giờ! ") : "",AppState.session.survivalLives), "danger");
    }
  }

  const session = AppState.session;
  scheduleSurvivalAdvance(session, performance.now() + (isCorrect ? 600 : 800));
}

function scheduleSurvivalAdvance(session, at) {
  const qIndex = session.currentIndex;
  session.survivalAdvanceAt = at;
  session.survivalAdvanceTimer = setTimeout(() => {
    if (session !== AppState.session || session.isSubmitted || session.currentIndex !== qIndex) return;
    session.survivalAdvanceAt = null;
    if (session.survivalLives <= 0) return endSurvivalGame(false);
    if (qIndex + 1 >= session.questions.length) return endSurvivalGame(true);
    loadQuestion(qIndex + 1, true);
  }, Math.max(0, at - performance.now()));
}

function updateSurvivalHUD(timerOnly = false) {
  const container = document.getElementById("survival-hud-container");
  if (!container || AppState.session.mode !== "SURVIVAL") return;

  if (!timerOnly) {
    const lives = AppState.session.survivalLives;
    for (let i = 1; i <= 3; i++) {
      const heart = document.getElementById(`heart-${i}`);
      if (heart) {
        heart.textContent = i <= lives ? "♥︎" : "♡";
        heart.classList.toggle("lost", i > lives);
      }
    }

    const comboEl = document.getElementById("survival-combo-text");
    if (comboEl) comboEl.textContent = `Combo x${AppState.session.survivalCombo}`;

    const scoreEl = document.getElementById("survival-score-val");
    if (scoreEl) scoreEl.textContent = AppState.session.survivalScore;
  }

  const timeNum = document.getElementById("survival-time-num");
  const timeBar = document.getElementById("survival-timer-bar-el");
  const t = Math.max(0, AppState.session.survivalQuestionTimer);
  if (timeNum) timeNum.textContent = `${t}s`;
  if (timeBar) {
    const pct = Math.min(100, Math.max(0, (t / (AppState.session.survivalQuestionLimit || 15)) * 100));
    timeBar.style.transform = "scaleX(" + pct / 100 + ")";
    timeBar.classList.toggle("danger", t <= 5);
  }
}

function endSurvivalGame(completedAll = false) {
  if (AppState.session.isSubmitted) return;
  stopRunnerTimers();
  AppState.session.isSubmitted = true;
  if (typeof QuizRecovery !== "undefined") QuizRecovery.clear();
  document.getElementById("modal-confirm-submit")?.classList.remove("open");

  const finalScore = AppState.session.survivalScore || 0;
  const maxCombo = AppState.session.survivalMaxCombo;
  const survived = AppState.session.survivalSurvived || 0;

  const highScores = readRunnerRecords(STORAGE_KEYS.SURVIVAL_HIGHSCORES) || {};

  const quizKey = AppState.session.quizId || "default";
  const previous = highScores[quizKey];
  const score = typeof previous === "string" ? Number(previous) : previous;
  const oldHigh = Number.isFinite(score) && score > 0 ? score : 0;
  const isNewRecord = finalScore > oldHigh;
  if (isNewRecord) {
    const updated = { ...highScores, [quizKey]: finalScore };
    if (!writeRunnerRecords(STORAGE_KEYS.SURVIVAL_HIGHSCORES, updated)) {
      showToast(quizText("Không lưu được kỷ lục Sinh tồn trên thiết bị."), "warning");
    }
    if (typeof showCompletionEffect === "function") showCompletionEffect();
  }

  const modal = document.getElementById("modal-survival-gameover");
  const title = modal?.querySelector("h3");
  if (title) {
    const ranOut = AppState.session.survivalLives <= 0;
    title.textContent = completedAll ? quizText("Đã hoàn thành tất cả câu hỏi!") : ranOut ? quizText("Hết mạng!") : quizText("Đã dừng Sinh tồn");
    title.style.color = completedAll ? "var(--success)" : ranOut ? "var(--danger)" : "var(--primary)";
  }
  const scoreVal = document.getElementById("survival-final-score");
  const comboVal = document.getElementById("survival-max-combo");
  const survivedVal = document.getElementById("survival-survived-count");
  const highVal = document.getElementById("survival-high-score");

  if (scoreVal) scoreVal.textContent = finalScore;
  if (comboVal) comboVal.textContent = `x${maxCombo}`;
  if (survivedVal) survivedVal.textContent = quizCount(survived);
  if (highVal) highVal.textContent = isNewRecord ? quizFormat("{0} (Kỷ lục mới!)",finalScore) : `${oldHigh}`;

  if (modal) modal.classList.add("open");
}

// =============================================================================
// STICKY NOTES ENGINE (GHI CHÚ CÁ NHÂN TRÊN CÂU HỎI)
// =============================================================================

function getQuestionNoteKey(quizId, qId, qIndex) {
  return `note_${quizId || 'quiz'}_${qId || qIndex}`;
}

// Những bản ghi hỏng được sao lưu trước khi ghi bản thay thế.
const guestRecords = new Map();
function runnerMemoryRecords() {
  if (AppState.session?.quizId?.startsWith?.("public:")) return guestRecords;
  return QuizCloud.active ? QuizCloud.records : null;
}

function readRunnerRecords(key) {
  const memory = runnerMemoryRecords();
  if (memory) return { ...memory.get(key) };
  const raw = readPreference(key);
  if (raw === null) return {};
  try {
    const data = JSON.parse(raw);
    if (data && typeof data === "object" && !Array.isArray(data)) return data;
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  }
  return null;
}

function writeRunnerRecords(key, records) {
  const memory = runnerMemoryRecords();
  if (memory) { memory.set(key, records); return true; }
  if (!readRunnerRecords(key)) {
    const raw = readPreference(key);
    if (!writePreference(key + "_recovery_" + Date.now(), raw)) return false;
  }
  return writePreference(key, JSON.stringify(records));
}

// Chỉ bản nháp trên máy cần chờ ghi lại khi hết dung lượng.
const pendingNotes = new Map();
function readQuestionNotes(drafts = runnerMemoryRecords() ? [] : pendingNotes) {
  const notes = readRunnerRecords(STORAGE_KEYS.QUESTION_NOTES) || {};
  for (const [key, value] of drafts) {
    if (value) notes[key] = value;
    else delete notes[key];
  }
  return notes;
}

function getQuestionNote(quizId, qId, qIndex, notes = readQuestionNotes()) {
  const value = notes[getQuestionNoteKey(quizId, qId, qIndex)];
  return typeof value === "string" ? value : "";
}

function saveQuestionNote(quizId, qId, qIndex, text) {
  const key = getQuestionNoteKey(quizId, qId, qIndex);
  const drafts = runnerMemoryRecords() ? new Map() : pendingNotes;
  const warn = !drafts.size;
  drafts.set(key, text.trim());
  const notes = readQuestionNotes(drafts);
  if (writeRunnerRecords(STORAGE_KEYS.QUESTION_NOTES, notes)) drafts.clear();
  else if (warn) showToast(quizText("Không lưu được ghi chú trên thiết bị. Hãy sao chép trước khi đóng trang."), "warning");
  document.getElementById("btn-toggle-note")?.classList.toggle("has-note", !!notes[key]);
  updatePaletteCell(qIndex, notes);
}

function toggleStickyNoteDrawer() {
  const drawer = document.getElementById("sticky-note-drawer");
  if (!drawer) return;
  const isHidden = drawer.style.display === "none";
  drawer.style.display = isHidden ? "block" : "none";
  if (isHidden) {
    const input = document.getElementById("sticky-note-input");
    if (input) input.focus();
  }
}

function appendQuickTagToNote(tag) {
  const input = document.getElementById("sticky-note-input");
  if (!input) return;
  const curVal = input.value.trim();
  input.value = curVal ? `${curVal}\n${tag} ` : `${tag} `;
  input.focus();
  const qIndex = AppState.session.currentIndex;
  const q = AppState.session.questions[qIndex];
  saveQuestionNote(AppState.session.quizId, q?.id, qIndex, input.value);
}

function renderQuestionImages(question, container, firstImage) {
  if (!container || !firstImage) return;
  const images = getQuestionImages(question);
  if (!images.length && !firstImage.hasAttribute("src") && container.children.length === 1) {
    container.style.display = "none";
    return;
  }
  container.replaceChildren(firstImage);
  container.style.display = images.length ? "inline-block" : "none";
  if (!images.length) {
    firstImage.removeAttribute("src");
    firstImage.onclick = null;
  }
  images.forEach((src, index) => {
    const image = index === 0 ? firstImage : firstImage.cloneNode(false);
    if (index > 0) {
      image.removeAttribute("id");
      container.appendChild(image);
    }
    if (image.getAttribute("src") !== src) image.src = src;
    image.onclick = event => {
      event.stopPropagation();
      openImageZoom(src);
    };
  });
}

function updateFlashcardContent(q) {
  const cardEl = document.getElementById("flashcard-element");
  const frontText = document.getElementById("flashcard-front-text");
  const frontImgBox = document.getElementById("flashcard-front-img-box");
  const frontImg = document.getElementById("flashcard-front-img");
  const backAnswer = document.getElementById("flashcard-back-answer");
  const backExpl = document.getElementById("flashcard-back-explanation");

  if (cardEl) {
    flashcardSwipeState.reset?.();
    cardEl.classList.add("reset-face");
    cardEl.classList.remove("flipped");
    cardEl.setAttribute("aria-pressed", "false");
  }
  if (frontText) frontText.textContent = q.text;

  renderQuestionImages(q, frontImgBox, frontImg);

  const correctLetter = String.fromCharCode(65 + q.correctIndex);
  const correctText = (q.options && q.options[q.correctIndex]) ? q.options[q.correctIndex] : "";

  if (backAnswer) backAnswer.textContent = `${correctLetter}. ${correctText}`;
  if (backExpl) backExpl.textContent = q.explanation || quizText("Chưa có lời giải.");

  renderMathInElementSafe(document.getElementById("flashcard-view"));
}

function flipFlashcard() {
  const cardEl = document.getElementById("flashcard-element");
  if (cardEl) {
    cardEl.classList.remove("reset-face");
    cardEl.setAttribute("aria-pressed", String(cardEl.classList.toggle("flipped")));
    QuizRecovery.runnerChanged();
    playSound("flip");
  }
}

function markFlashcardMastered() {
  const curIdx = AppState.session.currentIndex;
  const q = AppState.session.questions[curIdx];
  if (!q || !AppState.session.isFlashcard || AppState.session.isSubmitted) return;

  cancelAutoAdvance();
  if (AppState.session.userAnswers[curIdx] === -1) AppState.session.flags.delete(curIdx);
  recordAnswer(curIdx, q.correctIndex);
  playSound("correct");
  updateFlagButton(curIdx);
  updatePaletteCellStatus();
  showToast(quizFormat("Đã thuộc câu {0}.",curIdx + 1), "success");

  if (curIdx < AppState.session.questions.length - 1) {
    AppState.session.autoAdvanceTimer = setTimeout(() => loadQuestion(curIdx + 1), 350);
  } else {
    showToast(quizText("Bạn đã xem hết các thẻ."), "info");
  }
}

function markFlashcardNeedReview() {
  const curIdx = AppState.session.currentIndex;
  const q = AppState.session.questions[curIdx];
  if (!q || !AppState.session.isFlashcard || AppState.session.isSubmitted) return;

  cancelAutoAdvance();
  if (AppState.session.userAnswers[curIdx] !== -1) {
    const session = AppState.session;
    if (!session.quizId?.startsWith?.("public:")) addMistakesToVault([q], session.quizTitle || "Flashcard").then(saved => {
      if (saved && AppState.session === session) showToast(quizText("Đã lưu câu ") + (curIdx + 1) + quizText(" vào sổ câu sai."), "info");
    });
  }
  recordAnswer(curIdx, -1);
  AppState.session.flags.add(curIdx);
  playSound("wrong");
  updateFlagButton(curIdx);
  updatePaletteCellStatus();

  if (curIdx < AppState.session.questions.length - 1) {
    AppState.session.autoAdvanceTimer = setTimeout(() => loadQuestion(curIdx + 1), 350);
  }
}

// Finish / Submit confirmation
function handleFinishQuizRequest() {
  if (AppState.session.isSubmitted) return;
  cancelAutoAdvance();
  const total = AppState.session.questions.length;
  const answered = Object.keys(AppState.session.userAnswers).length;
  const unAnswered = total - answered;

  const modal = document.getElementById("modal-confirm-submit");
  const warningText = document.getElementById("submit-warning-text");
  const survival = AppState.session.mode === "SURVIVAL";
  warningText.textContent = survival ? quizText("Dừng lượt chơi và xem điểm hiện tại?")
    : unAnswered > 0 ? quizFormat("Bạn còn {0} câu chưa trả lời. Nộp bài ngay?",unAnswered)
    : quizText("Bạn đã trả lời hết các câu. Nộp bài để xem kết quả?");
  const heading = modal.querySelector?.(".modal-title");
  if (heading) heading.textContent = survival ? quizText("Dừng lượt chơi?") : quizText("Nộp bài?");
  const submit = document.getElementById("btn-confirm-submit");
  if (submit) submit.textContent = survival ? quizText("Xem điểm") : quizText("Nộp bài");
  modal.classList.add("open");
}

function submitQuiz(force = false) {
  if (AppState.session.isSubmitted || !AppState.session.questions.length) return;
  if (!force && AppState.session.startedAt != null && !syncRunnerClock()) return;
  if (AppState.session.mode === "SURVIVAL") {
    endSurvivalGame(false);
    return;
  }
  stopRunnerTimers();

  const modal = document.getElementById("modal-confirm-submit");
  if (modal) modal.classList.remove("open");

  AppState.session.isSubmitted = true;
  playSound("complete");

  renderResultsScreen();
  switchView("view-result");
}
