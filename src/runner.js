// =============================================================================
// 9. QUIZ SETUP MODAL & RANDOMIZATION (XÁO TRỘN CÂU HỎI & ĐÁP ÁN)
// =============================================================================

let targetQuizForSetup = null;
let currentSetupMode = "PRACTICE"; // PRACTICE or EXAM

function openSetupModal(quizId, defaultMode = "PRACTICE") {
  const quiz = AppState.quizzes.find(q => q.id === quizId);
  if (!quiz) {
    showToast("Không tìm thấy đề thi được chọn!", "danger");
    return;
  }

  targetQuizForSetup = quiz;
  currentSetupMode = defaultMode;

  const modal = document.getElementById("modal-setup");
  const title = document.getElementById("setup-modal-title");
  const subtitle = document.getElementById("setup-modal-subtitle");
  const timeInput = document.getElementById("input-custom-duration");
  const limitSelect = document.getElementById("select-question-limit");

  if (title) { title.textContent = quiz.title; title.title = quiz.title; }
  if (subtitle) subtitle.textContent = `${quiz.questions.length} câu · ${quiz.timeLimit || 15} phút`;
  if (timeInput) timeInput.value = quiz.timeLimit || 15;

  // Build question limit dropdown options
  if (limitSelect) {
    const total = quiz.questions.length;
    let optionsHtml = `<option value="ALL">Làm toàn bộ (${total} câu)</option>`;
    [5, 10, 15, 20, 30, 40, 50].forEach(num => {
      if (num < total) {
        optionsHtml += `<option value="${num}">Chọn ngẫu nhiên ${num} câu</option>`;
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

function updateModeSelectionCards(mode) {
  currentSetupMode = mode;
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
function prepareSessionQuestions(rawQuestions, shuffleQuestions, shuffleOptions, limitCount) {
  if (!Array.isArray(rawQuestions)) return [];

  let processed = rawQuestions.map((q, index) => {
    let options = Array.isArray(q.options) ? [...q.options] : [];
    let correctIndex = q.correctIndex;
    const diff = getQuestionDifficulty(q);

    if (shuffleOptions && options.length > 1) {
      // Tạo danh sách cặp { text, isCorrect }
      let pairs = options.map((opt, idx) => ({
        text: opt,
        isCorrect: idx === correctIndex
      }));

      // Đảo ngẫu nhiên các phương án
      pairs = shuffleArray(pairs);

      options = pairs.map(p => p.text);
      correctIndex = pairs.findIndex(p => p.isCorrect);
    }

    const images = getQuestionImages(q);
    return {
      id: q.id || `q_${index}`,
      text: q.text || "",
      image: images[0] || null,
      images,
      options: options,
      correctIndex: correctIndex,
      explanation: q.explanation || "",
      difficulty: diff,
      tags: extractQuestionTags(q.text)
    };
  });

  // Xáo trộn thứ tự các câu hỏi nếu được chọn
  if (shuffleQuestions) {
    processed = shuffleArray(processed);
  }

  // Giới hạn số câu nếu người dùng chọn
  if (limitCount && limitCount > 0 && limitCount < processed.length) {
    processed = processed.slice(0, limitCount);
  }

  return processed;
}

// Bắt đầu làm bài từ Modal Setup
function startQuizSession() {
  if (!targetQuizForSetup) {
    showToast("Không tìm thấy đề thi để bắt đầu!", "danger");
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
    showToast("Thời gian thi phải là số nguyên từ 1 đến 180 phút.", "warning");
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
    showToast("Đề thi này không có câu hỏi nào để bắt đầu!", "danger");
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
  clearInterval(session.timerInterval);
  clearInterval(session.survivalTimerInterval);
  clearTimeout(session.survivalAdvanceTimer);
  session.timerInterval = null;
  session.survivalTimerInterval = null;
  session.survivalAdvanceTimer = null;
  cancelAutoAdvance();
}

function initRunnerSession(config) {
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
      modeBadge.textContent = "Sinh tồn";
      modeBadge.className = "badge btn-survival";
    } else if (config.mode === "FLASHCARD") {
      modeBadge.textContent = "Flashcard";
      modeBadge.className = "badge badge-primary";
    } else if (config.mode === "PRACTICE") {
      modeBadge.textContent = "Ôn tập";
      modeBadge.className = "badge badge-primary";
    } else {
      modeBadge.textContent = "Thi thử";
      modeBadge.className = "badge badge-warning";
    }
  }

  if (catBadge) catBadge.textContent = config.category || "Chung";
  if (titleEl) {
    titleEl.textContent = config.quizTitle;
    titleEl.title = config.quizTitle;
  }
  if (finishBtnText) {
    if (isSurvival) finishBtnText.textContent = "Dừng lại";
    else finishBtnText.textContent = (config.mode === "PRACTICE" || config.mode === "FLASHCARD") ? "Kết thúc" : "Nộp bài";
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
      legendTextStatus.textContent = "Đúng / Thuộc";
      if (legendItemWrong) legendItemWrong.style.display = "flex";
    } else {
      legendDotStatus.className = "legend-dot dot-answered";
      legendTextStatus.textContent = "Đã làm";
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

  // Load first question
  loadQuestion(0);

  // Start global timer
  startTimer();
}

function startTimer() {
  const timerDisplay = document.getElementById("quiz-timer-display");
  const timerBox = document.getElementById("quiz-timer-container");

  function updateDisplay() {
    let displaySec = 0;
    if (AppState.session.mode === "EXAM") {
      displaySec = Math.max(0, AppState.session.timeRemaining);
      // Warning if < 3 minutes
      if (displaySec <= 180 && displaySec > 0) {
        timerBox.classList.add("timer-warning");
      } else {
        timerBox.classList.remove("timer-warning");
      }
    } else {
      displaySec = AppState.session.timeSpent;
    }

    const mins = Math.floor(displaySec / 60);
    const secs = displaySec % 60;
    timerDisplay.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  updateDisplay();

  AppState.session.timerInterval = setInterval(() => {
    AppState.session.timeSpent++;

    if (AppState.session.mode === "EXAM") {
      AppState.session.timeRemaining--;
      updateDisplay();

      if (AppState.session.timeRemaining <= 0) {
        clearInterval(AppState.session.timerInterval);
        showToast("Hết giờ làm bài! Hệ thống tự động nộp bài thi.", "danger");
        submitQuiz(true);
      }
    } else {
      updateDisplay();
    }
  }, 1000);
}

function loadQuestion(index) {
  const questions = AppState.session.questions;
  if (AppState.session.isSubmitted || index < 0 || index >= questions.length) return;
  // Sinh tồn chỉ chuyển câu sau khi trả lời hoặc hết thời gian.
  if (AppState.session.mode === "SURVIVAL" && index !== AppState.session.currentIndex) return;
  cancelAutoAdvance();

  const previous = AppState.session.currentIndex;
  AppState.session.currentIndex = index;
  const q = questions[index];
  const isPractice = AppState.session.mode === "PRACTICE";
  const isSurvival = AppState.session.mode === "SURVIVAL";
  const hasAnswered = AppState.session.userAnswers[index] !== undefined;
  const userAnswer = AppState.session.userAnswers[index];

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
      diffBadgeEl.innerHTML = `<span class="badge-diff-easy">Dễ</span>`;
    } else if (diff === "HARD") {
      diffBadgeEl.innerHTML = `<span class="badge-diff-hard">Khó</span>`;
    } else {
      diffBadgeEl.innerHTML = `<span class="badge-diff-medium">Vừa</span>`;
    }
  }

  // Flag button state
  const flagBtn = document.getElementById("btn-flag-question");
  const flagText = document.getElementById("flag-btn-text");
  const isFlagged = AppState.session.flags.has(index);
  if (flagBtn) {
    flagBtn.classList.toggle("flagged", isFlagged);
    flagText.textContent = isFlagged ? "Đã cắm cờ" : "Đặt cờ";
  }

  // Sticky Note for current question
  const noteBtn = document.getElementById("btn-toggle-note");
  const noteInput = document.getElementById("sticky-note-input");
  const currentNote = getQuestionNote(AppState.session.quizId, q.id, index);
  if (noteInput) noteInput.value = currentNote;
  if (noteBtn) noteBtn.classList.toggle("has-note", !!currentNote);

  // Navigation Prev/Next button states
  const prevBtn = document.getElementById("btn-prev-question");
  const nextBtn = document.getElementById("btn-next-question");
  if (prevBtn) prevBtn.disabled = isSurvival || index === 0;
  if (nextBtn) {
    nextBtn.disabled = isSurvival;
    if (index === questions.length - 1) {
      nextBtn.innerHTML = `Hoàn thành <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
    } else {
      nextBtn.innerHTML = `Câu sau <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"></polyline></svg>`;
    }
  }

  // Render question text
  const textEl = document.getElementById("question-text-content");
  if (textEl) textEl.textContent = q.text;

  // Render question image if present
  const imgBox = document.getElementById("question-image-box");
  const imgEl = document.getElementById("question-img-el");
  renderQuestionImages(q, imgBox, imgEl);

  // Render options
  const optionsContainer = document.getElementById("options-container");
  if (optionsContainer) {
    const showFeedback = (isPractice || isSurvival) && hasAnswered;
    optionsContainer.innerHTML = q.options.map((opt, optIdx) => {
      const letter = String.fromCharCode(65 + optIdx);
      const isSelected = userAnswer === optIdx;

      let extraClasses = "";
      if (isSelected) extraClasses += " selected";

      if (showFeedback) {
        extraClasses += " locked";
        if (optIdx === q.correctIndex) {
          extraClasses += " correct-choice";
        } else if (isSelected && optIdx !== q.correctIndex) {
          extraClasses += " wrong-choice";
        }
      }

      return `
        <button class="option-btn ${extraClasses}" aria-pressed="${isSelected}" onclick="selectOption(${index}, ${optIdx})">
          <div class="option-letter">${letter}</div>
          <div style="flex: 1;">${escapeHtml(opt)}</div>
          ${showFeedback && optIdx === q.correctIndex ? `<span role="img" aria-label="Đáp án đúng" style="color: var(--success);"><svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg></span>` : ''}
          ${showFeedback && isSelected && optIdx !== q.correctIndex ? `<span role="img" aria-label="Trả lời sai" style="color: var(--danger);"><svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></span>` : ''}
        </button>
      `;
    }).join("");
  }

  // Explanation box (Practice mode)
  const explContainer = document.getElementById("explanation-container");
  const explText = document.getElementById("explanation-text-content");
  if (explContainer) {
    if (isPractice && hasAnswered && q.explanation) {
      explContainer.style.display = "block";
      explText.textContent = q.explanation;
    } else {
      explContainer.style.display = "none";
    }
  }

  // Ensure current mode view is active
  const standardView = document.getElementById("standard-question-view");
  const flashcardView = document.getElementById("flashcard-view");
  if (standardView && flashcardView) {
    if (AppState.session.isFlashcard) {
      standardView.style.display = "none";
      flashcardView.style.display = "block";
    } else {
      standardView.style.display = "block";
      flashcardView.style.display = "none";
    }
  }

  // Update Flashcard content
  updateFlashcardContent(q);

  // Update palette highlight
  updatePaletteCellStatus();

  // Survival question countdown
  if (isSurvival && !hasAnswered && !AppState.session.survivalTimerInterval) {
    startSurvivalQuestionTimer();
  }

  // Render Math / Chemistry formulas if KaTeX is present
  renderMathInElementSafe(document.querySelector('.question-card-main'));
  if (typeof PdcUI !== 'undefined') PdcUI.question(index, previous);
}

function selectOption(qIndex, optionIndex) {
  const q = AppState.session.questions[qIndex];
  if (AppState.session.isSubmitted || qIndex !== AppState.session.currentIndex || !q ||
      !Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= q.options.length) return;
  const isPractice = AppState.session.mode === "PRACTICE";
  const isSurvival = AppState.session.mode === "SURVIVAL";
  const hasAnswered = AppState.session.userAnswers[qIndex] !== undefined;

  // In practice or survival mode, once answered, lock option clicks
  if ((isPractice || isSurvival) && hasAnswered) return;

  AppState.session.userAnswers[qIndex] = optionIndex;

  const isCorrect = optionIndex === q.correctIndex;

  if (isSurvival) {
    handleSurvivalAnswer(qIndex, isCorrect);
    return;
  }

  if (isPractice) {
    if (isCorrect) {
      playSound("correct");
    } else {
      playSound("wrong");
    }
  } else {
    playSound("click");
  }

  // Re-render current question view
  loadQuestion(qIndex);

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

  let correct = 0;
  let wrong = 0;
  const questions = AppState.session.questions || [];
  for (let i = 0; i < questions.length; i++) {
    const ans = AppState.session.userAnswers[i];
    if (ans !== undefined) {
      if (ans === questions[i].correctIndex) {
        correct++;
      } else {
        wrong++;
      }
    }
  }

  const cEl = document.getElementById("practice-correct-count");
  const wEl = document.getElementById("practice-wrong-count");
  if (cEl) cEl.textContent = correct;
  if (wEl) wEl.textContent = wrong;
}

function restartCurrentQuizSession() {
  if (!AppState.session || !AppState.session.questions || AppState.session.questions.length === 0) return;

  if (!confirm("Bạn có muốn làm lại từ đầu bộ đề thi này không? Tất cả các câu trả lời hiện tại sẽ được làm mới.")) {
    return;
  }

  initRunnerSession(AppState.session);
  showToast("Đã làm mới bài thi, bắt đầu lại từ câu số 1!", "info");
}

// =============================================================================
// AUTO-ADVANCE QUESTION ENGINE (v3.3.2)
// =============================================================================

function initAutoAdvanceSetting() {
  const saved = localStorage.getItem(STORAGE_KEYS.AUTO_ADVANCE);
  AppState.autoAdvance = saved !== null ? saved : "1.5";
  updateAutoAdvanceUI(AppState.autoAdvance);
}

function setAutoAdvanceSetting(val) {
  AppState.autoAdvance = String(val);
  try {
    localStorage.setItem(STORAGE_KEYS.AUTO_ADVANCE, AppState.autoAdvance);
  } catch (e) {}

  updateAutoAdvanceUI(AppState.autoAdvance);
  cancelAutoAdvance();

}

function updateAutoAdvanceUI(val) {
  const labelEl = document.getElementById("auto-advance-display-text");
  const btnEl = document.getElementById("btn-toggle-auto-advance");
  const setupSelect = document.getElementById("select-setup-auto-advance");

  if (labelEl && btnEl) {
    if (val === "off") {
      labelEl.textContent = "Tự chuyển: Tắt";
      btnEl.classList.add("is-off");
    } else if (val === "0") {
      labelEl.textContent = "Tự chuyển: 0s (Ngay)";
      btnEl.classList.remove("is-off");
    } else {
      labelEl.textContent = `Tự chuyển: ${val}s`;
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
    textEl.textContent = `Tự động chuyển câu sau ${delaySec}s...`;
    indicator.style.display = "flex";
  }

  if (progressLine) {
    progressLine.style.animation = "none";
    void progressLine.offsetWidth; // Force reflow to restart animation
    progressLine.style.animation = `advanceProgressLine ${delaySec}s linear forwards`;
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
  const progressLine = document.getElementById("auto-advance-progress-line");
  if (progressLine) {
    progressLine.style.animation = "none";
  }
}

function toggleFlagCurrentQuestion() {
  const idx = AppState.session.currentIndex;
  if (AppState.session.flags.has(idx)) {
    AppState.session.flags.delete(idx);
    showToast(`Đã bỏ cắm cờ câu ${idx + 1}`);
  } else {
    AppState.session.flags.add(idx);
    showToast(`Đã cắm cờ câu ${idx + 1} để xem lại sau!`);
  }
  loadQuestion(idx);
}

// Palette Sidebar
function renderPalette() {
  const container = document.getElementById("palette-grid-container");
  const progressBadge = document.getElementById("palette-progress-badge");
  if (!container) return;

  const total = AppState.session.questions.length;
  if (progressBadge) progressBadge.textContent = `0 / ${total}`;

  container.innerHTML = AppState.session.questions.map((_, idx) => {
    if (AppState.session.mode === "SURVIVAL") {
      return `<button type="button" disabled class="palette-cell" id="palette-cell-${idx}" style="cursor: default;">${idx + 1}</button>`;
    }
    return `<button type="button" class="palette-cell" id="palette-cell-${idx}" onclick="loadQuestion(${idx})" title="Câu ${idx + 1}" aria-label="Câu ${idx + 1}">${idx + 1}</button>`;
  }).join("");

  updatePaletteCellStatus();
}

function updatePaletteCellStatus() {
  const total = AppState.session.questions.length;
  let answeredCount = 0;
  const isPractice = AppState.session.mode !== "EXAM";

  for (let i = 0; i < total; i++) {
    const cell = document.getElementById(`palette-cell-${i}`);
    if (!cell) continue;

    cell.className = "palette-cell";

    if (i === AppState.session.currentIndex) {
      cell.classList.add("current");
      cell.setAttribute("aria-current", "step");
    } else {
      cell.removeAttribute("aria-current");
    }

    const hasAnswered = AppState.session.userAnswers[i] !== undefined;
    if (hasAnswered) {
      answeredCount++;
      if (isPractice) {
        const isCorrect = AppState.session.userAnswers[i] === AppState.session.questions[i].correctIndex;
        cell.classList.add(isCorrect ? "correct" : "wrong");
      } else {
        cell.classList.add("answered");
      }
    }

    if (AppState.session.flags.has(i)) {
      cell.classList.add("flagged");
    }

    // Ghi chú và trạng thái cho trình đọc màn hình.
    const q = AppState.session.questions[i];
    const hasNote = !!getQuestionNote(AppState.session.quizId, q?.id, i);
    if (hasNote) {
      cell.classList.add("has-note");
    }
    const state = !hasAnswered ? "Chưa làm" : !isPractice ? "Đã làm" : cell.classList.contains("correct") ? "Đúng" : "Sai";
    cell.setAttribute("aria-label", "Câu " + (i + 1) + ", " + state + (AppState.session.flags.has(i) ? ", đặt cờ" : "") + (hasNote ? ", có ghi chú" : ""));
  }

  const progressBadge = document.getElementById("palette-progress-badge");
  if (progressBadge) {
    progressBadge.textContent = `${answeredCount} / ${total}`;
    const fill = document.getElementById("answer-progress");
    if (fill) fill.style.transform = "scaleX(" + (total ? answeredCount / total : 0) + ")";
  }
}

// =============================================================================
// SURVIVAL MODE ENGINE (15s/CÂU, 3 MẠNG, COMBO ĐIỂM)
// =============================================================================

function startSurvivalQuestionTimer() {
  if (AppState.session.mode !== "SURVIVAL") return;
  clearInterval(AppState.session.survivalTimerInterval);

  AppState.session.survivalQuestionTimer = AppState.session.survivalNextTime || 15;
  AppState.session.survivalQuestionLimit = AppState.session.survivalQuestionTimer;
  AppState.session.survivalNextTime = 0;
  updateSurvivalHUD();

  AppState.session.survivalTimerInterval = setInterval(() => {
    AppState.session.survivalQuestionTimer--;
    updateSurvivalHUD();

    if (AppState.session.survivalQuestionTimer <= 0) {
      clearInterval(AppState.session.survivalTimerInterval);
      handleSurvivalTimeout();
    }
  }, 1000);
}

function handleSurvivalTimeout() {
  const index = AppState.session.currentIndex;
  AppState.session.userAnswers[index] = -1;
  handleSurvivalAnswer(index, false, true);
}

function handleSurvivalAnswer(qIndex, isCorrect, timedOut = false) {
  loadQuestion(qIndex);
  clearInterval(AppState.session.survivalTimerInterval);
  AppState.session.survivalTimerInterval = null;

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
    showToast(`+${points} điểm! Combo x${AppState.session.survivalCombo - 1} (+5s thưởng)`, "success");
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
      showToast(`${timedOut ? "Hết giờ! " : ""}Mất 1 mạng! Còn ${AppState.session.survivalLives} mạng`, "danger");
    }
  }

  const session = AppState.session;
  session.survivalAdvanceTimer = setTimeout(() => {
    if (session.survivalLives <= 0) return endSurvivalGame(false);
    if (qIndex + 1 >= session.questions.length) return endSurvivalGame(true);
    session.currentIndex = qIndex + 1;
    loadQuestion(session.currentIndex);
  }, isCorrect ? 600 : 800);
}

function updateSurvivalHUD() {
  const container = document.getElementById("survival-hud-container");
  if (!container || AppState.session.mode !== "SURVIVAL") return;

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

  const timeNum = document.getElementById("survival-time-num");
  const timeBar = document.getElementById("survival-timer-bar-el");
  const t = Math.max(0, AppState.session.survivalQuestionTimer);
  if (timeNum) timeNum.textContent = `${t}s`;
  if (timeBar) {
    const pct = Math.min(100, Math.max(0, (t / (AppState.session.survivalQuestionLimit || 15)) * 100));
    timeBar.style.width = `${pct}%`;
    timeBar.classList.toggle("danger", t <= 5);
  }
}

function endSurvivalGame(completedAll = false) {
  if (AppState.session.isSubmitted) return;
  stopRunnerTimers();
  AppState.session.isSubmitted = true;
  document.getElementById("modal-confirm-submit")?.classList.remove("open");

  const finalScore = AppState.session.survivalScore || 0;
  const maxCombo = AppState.session.survivalMaxCombo;
  const survived = AppState.session.survivalSurvived || 0;

  let highScores = {};
  try {
    highScores = JSON.parse(localStorage.getItem(STORAGE_KEYS.SURVIVAL_HIGHSCORES) || "{}");
  } catch (e) { highScores = {}; }

  const quizKey = AppState.session.quizId || "default";
  const oldHigh = highScores[quizKey] || 0;
  const isNewRecord = finalScore > oldHigh;
  if (isNewRecord) {
    highScores[quizKey] = finalScore;
    try {
      localStorage.setItem(STORAGE_KEYS.SURVIVAL_HIGHSCORES, JSON.stringify(highScores));
    } catch (e) {
      showToast("Không lưu được kỷ lục Sinh tồn trên thiết bị.", "warning");
    }
    if (typeof showCompletionEffect === "function") showCompletionEffect();
  }

  const modal = document.getElementById("modal-survival-gameover");
  const title = modal?.querySelector("h3");
  if (title) {
    const ranOut = AppState.session.survivalLives <= 0;
    title.textContent = completedAll ? "Đã hoàn thành tất cả câu hỏi!" : ranOut ? "Hết mạng!" : "Đã dừng Sinh tồn";
    title.style.color = completedAll ? "var(--success)" : ranOut ? "var(--danger)" : "var(--primary)";
  }
  const scoreVal = document.getElementById("survival-final-score");
  const comboVal = document.getElementById("survival-max-combo");
  const survivedVal = document.getElementById("survival-survived-count");
  const highVal = document.getElementById("survival-high-score");

  if (scoreVal) scoreVal.textContent = finalScore;
  if (comboVal) comboVal.textContent = `x${maxCombo}`;
  if (survivedVal) survivedVal.textContent = `${survived} câu`;
  if (highVal) highVal.textContent = isNewRecord ? `${finalScore} (Kỷ lục mới!)` : `${oldHigh}`;

  if (modal) modal.classList.add("open");
}

// =============================================================================
// STICKY NOTES ENGINE (GHI CHÚ CÁ NHÂN TRÊN CÂU HỎI)
// =============================================================================

function getQuestionNoteKey(quizId, qId, qIndex) {
  return `note_${quizId || 'quiz'}_${qId || qIndex}`;
}

function getQuestionNote(quizId, qId, qIndex) {
  try {
    const notes = JSON.parse(localStorage.getItem(STORAGE_KEYS.QUESTION_NOTES) || "{}");
    return notes[getQuestionNoteKey(quizId, qId, qIndex)] || "";
  } catch (e) {
    return "";
  }
}

function saveQuestionNote(quizId, qId, qIndex, text) {
  try {
    const notes = JSON.parse(localStorage.getItem(STORAGE_KEYS.QUESTION_NOTES) || "{}");
    const key = getQuestionNoteKey(quizId, qId, qIndex);
    if (text && text.trim()) {
      notes[key] = text.trim();
    } else {
      delete notes[key];
    }
    localStorage.setItem(STORAGE_KEYS.QUESTION_NOTES, JSON.stringify(notes));

    // Update note button status
    const btn = document.getElementById("btn-toggle-note");
    if (btn) btn.classList.toggle("has-note", !!(text && text.trim()));

    // Update palette dot
    const cell = document.getElementById(`palette-cell-${qIndex}`);
    if (cell) cell.classList.toggle("has-note", !!(text && text.trim()));
  } catch (e) {
    console.error("Lỗi lưu ghi chú:", e);
  }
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
  container.replaceChildren(firstImage);
  container.style.display = images.length ? "inline-block" : "none";
  if (!images.length) firstImage.removeAttribute("src");
  images.forEach((src, index) => {
    const image = index === 0 ? firstImage : firstImage.cloneNode(false);
    if (index > 0) {
      image.removeAttribute("id");
      container.appendChild(image);
    }
    image.src = src;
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
    cardEl.classList.remove("flipped");
    cardEl.setAttribute("aria-pressed", "false");
  }
  if (frontText) frontText.textContent = q.text;

  renderQuestionImages(q, frontImgBox, frontImg);

  const correctLetter = String.fromCharCode(65 + q.correctIndex);
  const correctText = (q.options && q.options[q.correctIndex]) ? q.options[q.correctIndex] : "";

  if (backAnswer) backAnswer.textContent = `${correctLetter}. ${correctText}`;
  if (backExpl) backExpl.textContent = q.explanation || "Chưa có lời giải.";

  renderMathInElementSafe(document.getElementById("flashcard-view"));
}

function flipFlashcard() {
  const cardEl = document.getElementById("flashcard-element");
  if (cardEl) {
    cardEl.setAttribute("aria-pressed", String(cardEl.classList.toggle("flipped")));
    playSound("flip");
  }
}

function markFlashcardMastered() {
  const curIdx = AppState.session.currentIndex;
  const q = AppState.session.questions[curIdx];
  if (!q || !AppState.session.isFlashcard || AppState.session.isSubmitted) return;

  cancelAutoAdvance();
  if (AppState.session.userAnswers[curIdx] === -1) AppState.session.flags.delete(curIdx);
  AppState.session.userAnswers[curIdx] = q.correctIndex;
  playSound("correct");
  updatePaletteCellStatus();
  showToast(`Đã thuộc câu ${curIdx + 1}!`, "success");

  if (curIdx < AppState.session.questions.length - 1) {
    AppState.session.autoAdvanceTimer = setTimeout(() => loadQuestion(curIdx + 1), 350);
  } else {
    showToast("Bạn đã xem hết tất cả câu hỏi flashcard!", "info");
  }
}

function markFlashcardNeedReview() {
  const curIdx = AppState.session.currentIndex;
  const q = AppState.session.questions[curIdx];
  if (!q || !AppState.session.isFlashcard || AppState.session.isSubmitted) return;

  cancelAutoAdvance();
  if (AppState.session.userAnswers[curIdx] !== -1) {
    addMistakesToVault([q], AppState.session.quizTitle || "Flashcard");
  }
  AppState.session.userAnswers[curIdx] = -1;
  AppState.session.flags.add(curIdx);
  playSound("wrong");
  updatePaletteCellStatus();
  showToast(`Đã lưu câu ${curIdx + 1} vào sổ tay cần ôn lại!`, "warning");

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
  warningText.textContent = survival ? "Dừng lượt chơi và xem điểm hiện tại?"
    : unAnswered > 0 ? `Bạn còn ${unAnswered} câu chưa trả lời. Nộp bài luôn?`
    : "Bạn đã trả lời hết các câu. Nộp bài để xem kết quả?";
  const heading = modal.querySelector?.(".modal-title");
  if (heading) heading.textContent = survival ? "Dừng lượt chơi?" : "Nộp bài?";
  const submit = document.getElementById("btn-confirm-submit");
  if (submit) submit.textContent = survival ? "Xem điểm" : "Nộp bài";
  modal.classList.add("open");
}

function submitQuiz(force = false) {
  if (AppState.session.isSubmitted || !AppState.session.questions.length) return;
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
