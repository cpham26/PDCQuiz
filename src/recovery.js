// Chỉ giữ phần việc chưa xong của thư viện máy trong thẻ hiện tại.
// Bài tài khoản và đề công khai vẫn chỉ ở bộ nhớ trang.
const QuizRecovery = (() => {
  const key = "pdcquiz_work_v1";
  const byId = id => document.getElementById(id);
  const fields = ["title", "category", "time", "desc"];
  const text = value => typeof value === "string";
  const indexOf = (n, list) => Number.isInteger(n) && n >= 0 && n < list.length;
  let owner = null, timer = null, queued = false, warned = false;

  function remove() {
    try { sessionStorage.removeItem(key); } catch { /* Có thể bị chặn. */ }
  }

  function clear() {
    clearTimeout(timer);
    timer = null;
    window.removeEventListener?.("beforeunload", protect);
    if (owner) remove();
    owner = null;
    warned = false;
  }

  function protect(event) {
    if (!owner) return;
    flush();
    event.preventDefault();
    event.returnValue = true;
  }

  function flush() {
    clearTimeout(timer);
    timer = null;
    if (!owner || QuizCloud.active) return;
    try {
      const data = owner === AppState.session ? runnerData(owner) : editorData(owner);
      if (!data) return remove();
      sessionStorage.setItem(key, JSON.stringify(data));
      warned = false;
    } catch {
      // Không khôi phục đáp án cũ khi bản mới vượt hạn mức.
      remove();
      if (!warned) showToast(quizText("Không thể lưu tạm trong thẻ này. Hãy lưu đề hoặc nộp bài trước khi tải lại trang."), "warning");
      warned = true;
    }
  }

  function startRunner(session) {
    clear();
    owner = session;
    window.addEventListener("beforeunload", protect);
    flush();
  }

  function runnerChanged() {
    if (owner !== AppState.session || queued) return;
    // Chốt sau khi đã cập nhật cả đáp án, cờ, điểm và hẹn giờ chuyển câu.
    const session = owner;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      if (owner === session) flush();
    });
  }

  function runnerData(session) {
    const { quizId, quizTitle, category, mode, durationMinutes, questions, currentIndex,
      startedAt, flags, userAnswers, isSubmitted } = session;
    if (isSubmitted || startedAt == null || quizId?.startsWith?.("public:")) return;
    const vault = quizId === "mistake_vault_quiz" && !AppState.quizzes.some(q => q.id === quizId);
    const source = vault ? getMistakeVault() : AppState.quizzes.find(q => q.id === quizId)?.questions;
    if (!source) return;
    const order = questions.map((q, i) => sessionOrder.get(q) ||
      (q === source[i] ? [i, q.options.map((_, j) => j)] : null));
    if (order.includes(null)) return;
    const data = { type: "runner", quizId, quizTitle, category, mode, durationMinutes, order, currentIndex,
      userAnswers, flags: [...flags], started: performance.timeOrigin + startedAt, vault,
      revision: vault ? mistakeCollection.revision : quizCollection.revision };
    if (mode === "FLASHCARD") data.flipped = byId("flashcard-element").classList.contains("flipped");
    if (mode === "SURVIVAL") {
      const { survivalDeadline, survivalAdvanceAt, survivalQuestionLimit, survivalNextTime } = session;
      data.until = performance.timeOrigin + (survivalDeadline ?? survivalAdvanceAt);
      data.limit = survivalQuestionLimit;
      data.bonus = survivalNextTime;
    }
    return data;
  }

  function check(ok) {
    if (!ok) throw new Error("Invalid draft");
  }

  function restoreRunner(data) {
    const { quizId, mode, durationMinutes, currentIndex, order, flags, userAnswers, started, vault } = data;
    check(text(quizId) && !quizId.startsWith("public:") && text(data.quizTitle));
    check(["PRACTICE", "EXAM", "FLASHCARD", "SURVIVAL"].includes(mode) &&
      Number.isFinite(durationMinutes) && durationMinutes > 0 && Number.isFinite(started) && started > 0);
    if (mode === "EXAM") check(Number.isInteger(durationMinutes) && durationMinutes <= 180);
    check(!vault || quizId === "mistake_vault_quiz");
    const source = vault ? getMistakeVault() : AppState.quizzes.find(q => q.id === quizId)?.questions;
    check(source && data.revision === (vault ? mistakeCollection.revision : quizCollection.revision));
    check(Array.isArray(order) && indexOf(currentIndex, order) && order.length <= source.length);
    const used = new Set();
    const questions = order.map(([index, options]) => {
      check(indexOf(index, source) && !used.has(index));
      used.add(index);
      const q = source[index];
      check(Array.isArray(options) && options.length === q.options.length && new Set(options).size === options.length &&
        options.every(i => indexOf(i, q.options)));
      return prepareSessionQuestion(q, index, options);
    });
    check(!validateQuizQuestions(questions) && Array.isArray(flags) && flags.every(i => indexOf(i, questions)));
    check(userAnswers && typeof userAnswers === "object" && !Array.isArray(userAnswers));
    const entries = Object.entries(userAnswers);
    const resume = { currentIndex, userAnswers, flags: new Set(flags), answeredCount: entries.length,
      practiceCorrect: 0, startedAt: Math.min(performance.now(), started - performance.timeOrigin) };
    let lives = 3, combo = 1, score = 0, maxCombo = 0, survived = 0;
    entries.forEach(([key, answer], offset) => {
      const i = Number(key);
      check(String(i) === key && indexOf(i, questions));
      const q = questions[i];
      check(indexOf(answer, q.options) || (answer === -1 && ["FLASHCARD", "SURVIVAL"].includes(mode)));
      const correct = answer === q.correctIndex;
      if (mode === "PRACTICE" && correct) resume.practiceCorrect++;
      if (mode !== "SURVIVAL") return;
      check(offset === i && i <= currentIndex && lives > 0);
      if (correct) {
        score += 100 * combo;
        maxCombo = Math.max(maxCombo, combo++);
        survived++;
      } else {
        lives--;
        combo = 1;
      }
    });
    if (mode === "SURVIVAL") {
      const pending = userAnswers[currentIndex] !== undefined;
      check(entries.length === currentIndex + Number(pending) && Number.isFinite(data.until) &&
        data.limit >= 15 && data.limit <= 25 && data.bonus >= 0 && data.bonus <= 25);
      const until = data.until - performance.timeOrigin;
      Object.assign(resume, { survivalLives: lives, survivalScore: score, survivalCombo: combo,
        survivalMaxCombo: maxCombo, survivalSurvived: survived, survivalQuestionLimit: data.limit,
        survivalNextTime: data.bonus, survivalAdvanceAt: pending ? until : null,
        survivalDeadline: pending ? null : until,
        survivalQuestionTimer: pending ? 0 : Math.max(0, Math.ceil((until - performance.now()) / 1000)) });
    }
    initRunnerSession({ quizId, quizTitle: data.quizTitle, category: data.category, mode, durationMinutes, questions }, resume);
    if (mode === "FLASHCARD" && data.flipped) {
      const card = byId("flashcard-element");
      card.classList.add("flipped");
      card.setAttribute("aria-pressed", "true");
      runnerChanged();
    }
    if (AppState.session.isSubmitted) remove();
    else showToast(quizText("Đã khôi phục bài làm trong thẻ này."), "info");
  }

  function editorChanged() {
    const editor = document.querySelector("#view-creator.active, #view-edit-quiz.active");
    if (!editor) return;
    owner = editor;
    window.addEventListener("beforeunload", protect);
    clearTimeout(timer);
    timer = setTimeout(flush, 300);
  }

  function editorData(editor) {
    if (!editor.classList.contains("active")) return;
    const editing = editor.id === "view-edit-quiz";
    const prefix = editing ? "edit-quiz-" : "input-quiz-";
    const values = fields.map(name => byId(prefix + name).value);
    if (editing) {
      return { type: "edit", id: AppState.currentEditingQuizId, revision: quizCollection.revision, values,
        questions: mapPictures({ questions: editQuizQuestionsList }, false).questions,
        raw: editRawSnapshot === null ? null : byId("edit-quiz-raw-text").value };
    }
    const raw = byId("smart-text-input").value;
    const manual = document.querySelector('[data-tab="tab-manual-builder"]').classList.contains("active");
    const keepCards = manual || manualTextSnapshot === raw;
    if (!raw && !manualQuestionsList.length && !values[0] && (!values[1] || values[1] === "Chung") && values[2] === "15" && !values[3]) return;
    return { type: "create", values, manual, raw: keepCards ? null : raw,
      questions: keepCards ? mapPictures({ questions: manualQuestionsList }, false).questions : [],
      pictures: keepCards ? [] : [...pdfImageRegistry], structured: wordParagraphDraft };
  }

  function restoreEditor(data) {
    const { values, raw, id } = data;
    check(Array.isArray(values) && values.length === fields.length && values.every(text));
    check((raw === null || text(raw)) && Array.isArray(data.questions));
    const { questions } = mapPictures(data, true);
    check(questions.every(q => text(q?.text) && Array.isArray(q.options) && q.options.every(text) && !quizImageError(q)));
    const editing = data.type === "edit";
    const current = editing && data.revision === quizCollection.revision && AppState.quizzes.some(q => q.id === id);
    if (current) {
      openEditQuiz(id);
      editQuizQuestionsList = questions;
      renderEditQuestionsList();
      if (raw !== null) {
        switchEditQuizTab("edit-tab-text");
        const input = byId("edit-quiz-raw-text");
        input.value = raw;
        renderParseIssues(input, parseRawQuestions(raw, false).issues);
      }
    } else {
      // Bảo toàn bản gốc nếu thư viện ở thẻ khác đã thay đổi.
      const pictures = new Map(data.pictures);
      for (const [name, src] of pictures) check(text(name) && isQuizImageUri(src));
      openCreator();
      if (raw === null) {
        document.querySelector('[data-tab="tab-manual-builder"]').click();
        manualQuestionsList = questions;
        renderManualQuestions();
        if (!editing && !data.manual) document.querySelector('[data-tab="tab-smart-paste"]').click();
      } else {
        for (const [name, src] of pictures) pdfImageRegistry.set(name, src);
        wordParagraphDraft = !!data.structured;
        byId("smart-text-input").value = raw;
        updateSmartParsePreview();
      }
    }
    const prefix = current ? "edit-quiz-" : "input-quiz-";
    fields.forEach((name, i) => { byId(prefix + name).value = values[i]; });
    editorChanged();
    if (editing && !current) showToast(quizText("Thư viện đã thay đổi. Bản nháp được mở thành đề mới để giữ nguyên đề gốc."), "warning");
    else showToast(quizText("Đã khôi phục bản nháp trong thẻ này."), "info");
  }

  function restore() {
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });
    let raw;
    try { raw = sessionStorage.getItem(key); } catch { return; }
    if (!raw || owner || QuizCloud.active) return;
    try {
      const data = JSON.parse(raw);
      if (data.type === "runner") restoreRunner(data);
      else if (data.type === "create" || data.type === "edit") restoreEditor(data);
      else check(false);
    } catch {
      remove();
      showToast(quizText("Không thể khôi phục phiên trước. Hãy kiểm tra lại đề trong thư viện."), "warning");
    }
  }

  function accountReload() {
    // Đăng xuất hoặc hết phiên ở thẻ khác không được chặn thao tác che trang riêng tư.
    window.removeEventListener("beforeunload", protect);
    flush();
  }
  return { restore, clear, editorChanged, startRunner, runnerChanged, accountReload,
    get edited() { return !!owner && owner !== AppState.session; } };
})();
