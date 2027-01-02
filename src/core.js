// PDC Quiz · Dữ liệu, thư viện và điều hướng.

// =============================================================================
// 1. STATE & LOCAL STORAGE MANAGEMENT
// =============================================================================

const STORAGE_KEYS = {
  QUIZZES: "pdcquiz_quizzes_v3",
  QUIZZES_LEGACY: "eduquiz_quizzes_v2",
  SAMPLES_REMOVED: "pdcquiz_samples_removed_v1",
  MISTAKE_VAULT: "pdcquiz_mistake_vault_v3",
  HISTORY: "pdcquiz_history_v1",
  SOUND: "pdcquiz_sound_enabled",
  SHORTCUTS: "pdcquiz_shortcuts_enabled",
  SURVIVAL_HIGHSCORES: "pdcquiz_survival_highscores",
  QUESTION_NOTES: "pdcquiz_question_notes",
  AUTO_ADVANCE: "pdcquiz_auto_advance"
};

if (typeof pdcQuizFallbackKeys !== "undefined") {
  for (const [name, key] of Object.entries(STORAGE_KEYS)) {
    STORAGE_KEYS[name] = pdcQuizFallbackKeys.get(key) ?? key;
  }
}

// Cài đặt vẫn hoạt động trong phiên khi trình duyệt chặn lưu trữ.
const temporaryPreferences = new Map();

function readPreference(key) {
  if (temporaryPreferences.has(key)) return temporaryPreferences.get(key);
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writePreference(key, value) {
  try {
    localStorage.setItem(key, value);
    temporaryPreferences.delete(key);
    return true;
  } catch {
    if (Object.values(STORAGE_KEYS).includes(key)) temporaryPreferences.set(key, value);
    return false;
  }
}

// Bộ nhớ đệm lưu trữ hình ảnh trích xuất từ PDF để chống nghẽn bộ nhớ / ReDoS
if (typeof window !== "undefined" && !window.pdfImageRegistry) {
  window.pdfImageRegistry = new Map();
}
const pdfImageRegistry = (typeof window !== "undefined" && window.pdfImageRegistry) ? window.pdfImageRegistry : new Map();

const AppState = {
  quizzes: [],
  selectedQuiz: null,
  currentEditingQuizId: null,
  activeFilter: "ALL",
  searchQuery: "",
  autoAdvance: "1.5",
  shortcutsEnabled: readPreference(STORAGE_KEYS.SHORTCUTS) !== "false",
  ocrImages: [],

  // Current active runner session
  session: {
    mode: "PRACTICE", // "PRACTICE", "EXAM", "FLASHCARD", or "SURVIVAL"
    quizId: null,
    quizTitle: "",
    category: "",
    questions: [],
    userAnswers: {},   // questionIndex -> selectedOptionIndex
    flags: new Set(),  // Set of flagged question indices
    currentIndex: 0,
    timeRemaining: 0,  // seconds
    timeSpent: 0,
    timerInterval: null,
    isFlashcard: false,
    isSubmitted: false,
    // Survival Mode Attributes
    survivalLives: 3,
    survivalScore: 0,
    survivalCombo: 1,
    survivalMaxCombo: 1,
    survivalSurvived: 0,
    survivalQuestionTimer: 15,
    survivalTimerInterval: null
  },

  // Audio synthesizer context for feedback sounds
  audioCtx: null
};

// =============================================================================
// 2. SOUND EFFECTS & TEXT-TO-SPEECH (Web Audio API & Web Speech API)
// =============================================================================

function isSoundEnabled() {
  return readPreference(STORAGE_KEYS.SOUND) !== "false";
}

function updateSoundUI() {
  const enabled = isSoundEnabled();
  const iconHeader = document.getElementById("sound-toggle-icon");
  const value = document.getElementById("sound-toggle-value");
  if (value) value.textContent = enabled ? quizText("Bật") : quizText("Tắt");
  if (iconHeader) iconHeader.innerHTML = glyph(enabled ? "sound" : "muted");
  document.getElementById("btn-sound-toggle")?.setAttribute("aria-pressed", String(enabled));
}

function toggleSoundSetting() {
  const newState = !isSoundEnabled();
  writePreference(STORAGE_KEYS.SOUND, String(newState));
  updateSoundUI();
  showToast(newState ? quizText("Đã bật âm thanh hiệu ứng") : quizText("Đã tắt âm thanh hiệu ứng"), "info");
}

function isShortcutsEnabled() {
  return AppState.shortcutsEnabled !== false;
}

function setShortcutsEnabled(enabled) {
  AppState.shortcutsEnabled = !!enabled;
  writePreference(STORAGE_KEYS.SHORTCUTS, String(enabled));
  const t1 = document.getElementById("toggle-shortcuts-enabled");
  if (t1) t1.checked = !!enabled;
  const t2 = document.getElementById("toggle-setup-shortcuts");
  if (t2) t2.checked = !!enabled;
}

function playSound(type) {
  if (!isSoundEnabled()) return;

  try {
    if (!AppState.audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) AppState.audioCtx = new AudioContext();
    }
    if (!AppState.audioCtx) return;
    if (AppState.audioCtx.state === 'suspended') {
      AppState.audioCtx.resume();
    }

    const ctx = AppState.audioCtx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;

    if (type === "correct") {
      // Pleasant high double beep
      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33, now); // D5
      osc.frequency.setValueAtTime(880, now + 0.08); // A5
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.start(now);
      osc.stop(now + 0.3);
    } else if (type === "wrong") {
      // Low buzz
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(220, now); // A3
      osc.frequency.setValueAtTime(164.81, now + 0.1); // E3
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.28);
    } else if (type === "click") {
      // Subtle click
      osc.type = "triangle";
      osc.frequency.setValueAtTime(540, now);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.start(now);
      osc.stop(now + 0.06);
    } else if (type === "flip") {
      // Soft woosh for flashcard flip
      osc.type = "sine";
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(480, now + 0.1);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (type === "complete") {
      // Fanfare chord
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.connect(g);
        g.connect(ctx.destination);
        o.type = "triangle";
        o.frequency.setValueAtTime(freq, now + i * 0.08);
        g.gain.setValueAtTime(0.1, now + i * 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
        o.start(now + i * 0.08);
        o.stop(now + 0.8);
      });
    }
  } catch (e) {
    // Ignore audio errors if blocked by browser policy
  }
}


// =============================================================================
// 3. TOAST NOTIFICATIONS
// =============================================================================

function showToast(message, type = "info") {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = "toast";
  toast.setAttribute("data-type", type);

  toast.innerHTML = `
    <span aria-hidden="true"></span>
    <span style="flex:1;">${escapeHtml(message)}</span>
  `;

  while (container.childElementCount >= 3) container.firstElementChild.remove();
  container.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, ["warning","danger","error"].includes(type) ? 6000 : 3600);
}

function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// =============================================================================
// 4. STORAGE & INITIALIZATION
// =============================================================================

// Dấu vân tay FNV-1a 64 bit của JSON gốc (UTF-16) trong bản 4.3.
// Đề đã sửa vẫn có thể mang ID cũ, nên phải so sánh cả nội dung.
const legacySamples = new Map([
  ["quiz-tinhoc-01", "e094ff3588d2ff16"],
  ["quiz-tienganh-01", "f14f98af94a78753"],
  ["quiz-dialy-01", "876a6450ee82e7a4"]
]);

function legacyQuizFingerprint(quiz) {
  const json = JSON.stringify(quiz);
  let hash = 0xcbf29ce484222325n;
  for (let i = 0; i < json.length; i++) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(json.charCodeAt(i))) * 0x100000001b3n);
  }
  return hash.toString(16);
}

function isLegacySample(quiz) {
  const expected = legacySamples.get(quiz.id);
  return !!expected && !quiz.isCustom && !quiz.updatedAt && legacyQuizFingerprint(quiz) === expected;
}

// Nhập từng bộ đề với ID riêng để các nút sửa/xóa luôn trỏ đúng bản ghi.
class QuizImageError extends Error {}

function normalizeQuizLibrary(quizzes, existing = [], { fromStorage = false } = {}) {
  if (!Array.isArray(quizzes)) throw new Error(quizText("Thư viện đề không hợp lệ."));
  const ids = new Set(existing.map(q => String(q.id)));
  return quizzes.map(quiz => {
    if (!Array.isArray(quiz?.questions)) throw new Error(quizText("Đề thiếu danh sách câu hỏi."));
    // Giữ nguyên dữ liệu đã lưu để người dùng có thể sao lưu hoặc sửa ảnh cũ.
    if (!fromStorage) {
      for (const [index, question] of quiz.questions.entries()) {
        const reason = quizImageError(question);
        if (reason) throw new QuizImageError(quizText("Câu ") + (index + 1) + " " + quizText(reason));
      }
    }
    let id = String(quiz.id ?? "");
    if (!/^[\w-]+$/.test(id) || ids.has(id)) {
      id = `quiz_${Date.now()}_${ids.size}_${Math.random().toString(36).slice(2, 9)}`;
    }
    ids.add(id);
    return {
      ...quiz, id,
      title: typeof quiz.title === "string" && quiz.title.trim() ? quiz.title : "Đề chưa đặt tên",
      category: typeof quiz.category === "string" ? quiz.category : "Chung",
      description: typeof quiz.description === "string" ? quiz.description : "",
      timeLimit: Number(quiz.timeLimit) > 0 ? Number(quiz.timeLimit) : 15
    };
  });
}

function initFullscreen() {
  const button = document.getElementById("btn-fullscreen");
  if (!button || !document.fullscreenEnabled) return;
  const sync = () => {
    const active = !!document.fullscreenElement;
    button.title = active ? quizText("Thoát toàn màn hình") : quizText("Toàn màn hình");
    button.setAttribute("aria-label", button.title);
    button.innerHTML = glyph(active ? "restore" : "expand");
    button.append(button.title);
  };
  button.hidden = false;
  sync();
  document.addEventListener("fullscreenchange", sync);
  document.addEventListener("quiz-language", sync);
  button.addEventListener("click", async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      showToast(quizText("Trình duyệt không cho phép chuyển chế độ toàn màn hình."), "warning");
    }
  });
}

// =============================================================================
// 5. VIEW NAVIGATION
// =============================================================================

function switchView(viewId) {
  if (typeof PdcUI !== "undefined" && document.querySelector(".nav-page.open")) PdcUI.showPage(null, false);
  const previousView = document.querySelector(".view.active");
  if (previousView && previousView.id !== viewId) {
    cancelDraftTask();
    QuizRecovery.clear();
  }
  const previousY = window.scrollY;
  if (viewId !== "view-runner" && document.getElementById("view-runner")?.classList.contains("active")) {
    stopRunnerTimers();
    document.body.classList.remove("focus-mode");
    document.getElementById("btn-toggle-focus-mode")?.setAttribute("aria-pressed", "false");
    const focusText = document.getElementById("focus-mode-text");
    if (focusText) focusText.textContent = quizText("Tập trung");
    if (currentFocusSoundType !== "off") setFocusAmbientSound("off");
  }
  if (viewId !== "view-edit-quiz" && AppState.currentEditingQuizId != null) {
    resetEditQuiz();
  }
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  const target = document.getElementById(viewId);
  if (target) {
    target.classList.add("active");
    if (viewId === "view-dashboard") QuizCloud.catalog?.refreshIfNeeded();
    if (typeof PdcUI !== "undefined") PdcUI.enter(target, previousView, previousY);
    else window.scrollTo(0, 0);
  }
}

// =============================================================================
// 6. DASHBOARD RENDERING & FILTERING
// =============================================================================

function glyph(name) {
  return `<svg class="glyph" aria-hidden="true"><use href="#i-${name}"/></svg>`;
}

function subjectIcon(label) {
  if (/toán|đại số|hình học|vật lý/i.test(label)) return "calc";
  if (/sinh học|tự nhiên|sinh thái/i.test(label)) return "leaf";
  if (/tin học|công nghệ|lập trình|máy tính/i.test(label)) return "monitor";
  if (/tiếng|ngoại ngữ|english|ngữ văn/i.test(label)) return "language";
  if (/địa lý|địa lí|kiến thức chung|lịch sử/i.test(label)) return "globe";
  return "book";
}

let cardsByQuiz = new WeakMap();

function foldQuery(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/đ/g, "d");
}

// Library updates replace changed quiz objects. Removed entries can be collected.
function cardForQuiz(quiz) {
  let record = cardsByQuiz.get(quiz);
  if (!record) {
    record = { search: [quiz.title, quiz.description, quiz.category || quizText("Chưa phân môn")].map(foldQuery) };
    cardsByQuiz.set(quiz, record);
  }
  return record;
}

function cardMarkup(quiz, guest = false) {
  const category = quiz.category || quizText("Chưa phân môn");
  const symbol = subjectIcon(category);
  const title = escapeHtml(quiz.title);
  return `
    <article class="quiz-card" ${guest ? 'data-public-key="' + escapeHtml(quiz.key) + '"' : 'data-id="' + escapeHtml(String(quiz.id)) + '"'}>
      <div class="quiz-top">
        <div class="subject subject-${symbol}">
          <span class="subject-icon">${glyph(symbol)}</span>
          <span title="${escapeHtml(category)}">${escapeHtml(category)}</span>
        </div>
        ${guest ? "" : `<button class="btn-tool-edit" data-action="edit" title="${quizText("Chỉnh sửa đề")}" aria-label="${quizText("Chỉnh sửa đề")}">${glyph("edit")}</button>
        <button aria-controls="quiz-menu" aria-expanded="false" title="${quizText("Tùy chọn đề thi")}" aria-label="${quizText("Tùy chọn đề thi")}">${glyph("more")}</button>`}
      </div>
      <h3 class="quiz-card-title" title="${title}">${title}</h3>
      <p class="quiz-card-desc">${escapeHtml(quiz.description || "")}</p>
      <div class="quiz-facts">
        ${guest ? "<strong>"+quizText("Công khai")+"</strong>" : QuizCloud.active ? "<strong>" + (QuizCloud.link(quiz.id) ? quizText("Công khai") : quizText("Riêng tư")) + "</strong>" : ""}
        <span>${glyph("list")}${quizCount(guest ? quiz.count : quiz.questions.length)}</span>
        ${guest && !quiz.timeLimit ? "" : `<span>${glyph("clock")}${quiz.timeLimit || 15}${quizText(" phút")}</span>`}
      </div>
      <div class="study-actions">
        ${guest ? `<button class="btn btn-primary" data-action="preview" aria-label="${quizText("Xem đề")}: ${title}">${glyph("book")}${quizText("Xem đề")}</button>` : `<button class="btn btn-secondary" data-mode="PRACTICE" title="${quizText("Ôn tập có giải thích")}">${glyph("book")}${quizText("Ôn tập")}</button>
        <button class="btn btn-primary" data-mode="EXAM" title="${quizText("Thi thử tính giờ")}">${glyph("timer")}${quizText("Thi thử")}</button>
        <button class="btn btn-secondary" data-mode="FLASHCARD" aria-label="Flashcard" title="Flashcard">${glyph("cards")}</button>
        <button class="btn btn-secondary" data-mode="SURVIVAL" aria-label="${quizText("Sinh tồn")}" title="${quizText("Sinh tồn")}">${glyph("bolt")}</button>`}
      </div>
    </article>`;
}

function renderDashboard() {
  const container = document.getElementById("quiz-list-container");
  if (!container) return;
  const query = foldQuery(AppState.searchQuery.trim());
  const selector = document.getElementById("category-filters");
  const catalog = QuizCloud.catalog;
  const publicRows = new Set(catalog?.entries);
  const combined = publicRows.size ? [...AppState.quizzes,...publicRows] : AppState.quizzes;
  const categories = new Set(combined.map(q => q.category || ""));
  if (QuizCloud.pending && AppState.activeFilter.startsWith("subject:")) {
    categories.add(AppState.activeFilter.slice(8));
  }
  const choices = [[quizText("Tất cả môn"), "ALL"]];
  if (AppState.quizzes.some(q => q.isCustom)) choices.push([quizText("Đề tự tạo"), "CUSTOM"]);
  for (const category of categories) choices.push([category || quizText("Chưa phân môn"), "subject:" + category]);
  if (!choices.some(([, value]) => value === AppState.activeFilter)) AppState.activeFilter = "ALL";
  if (selector.options.length !== choices.length || choices.some(([, value], i) => selector.options[i].value !== value)) {
    selector.replaceChildren(...choices.map(([label, value]) => new Option(label, value)));
  }
  if (selector.value !== AppState.activeFilter) selector.value = AppState.activeFilter;
  const title = selector.selectedOptions[0].textContent;
  if (selector.title !== title) selector.title = title;
  const filtered = combined.filter(q => {
    const cat = AppState.activeFilter;
    const matchCat = cat === "ALL" || (cat === "CUSTOM" ? q.isCustom : cat === "subject:" + (q.category || ""));
    return matchCat && (!query || cardForQuiz(q).search.some(field => field.includes(query)));
  });
  const total = document.getElementById("quiz-count");
  if (total.textContent !== String(filtered.length)) total.textContent = filtered.length;
  if (!filtered.length) {
    if (QuizCloud.pending && AppState.activeFilter !== "CUSTOM") {
      container.replaceChildren();
      return;
    }
    if (!QuizCloud.active && !quizCollection.items && quizCollection.error) {
      total.textContent = "–";
      container.innerHTML = '<div class="library-empty"><h3>' + quizText('Chưa mở được thư viện') + '</h3><p></p></div>';
      container.querySelector("p").textContent = storageReason(quizCollection.error);
      return;
    }
    const hasQuizzes = combined.length > 0;
    if (container.querySelector(hasQuizzes ? '[data-action="reset"]' : '[data-action="create"]')) return;
    container.innerHTML = `
      <div class="library-empty">
        ${hasQuizzes ? glyph("search") : '<img class="library-art" src="assets/empty-library.svg" alt="">'}
        <h3>${hasQuizzes ? quizText("Không tìm thấy đề phù hợp") : quizText("Chưa có đề thi")}</h3>
        <p>${hasQuizzes ? quizText("Thử từ khóa khác hoặc chọn lại môn học.") : quizText("Tải tệp Word, PDF lên hoặc tự soạn câu hỏi để bắt đầu.")}</p>
        <button class="btn btn-primary" data-action="${hasQuizzes ? "reset" : "create"}">
          ${hasQuizzes ? quizText("Xóa bộ lọc") : glyph("plus") + quizText("Soạn đề đầu tiên")}
        </button>
        ${hasQuizzes ? "" : '<button class="btn btn-ghost" data-action="restore">' + quizText('Khôi phục từ JSON') + '</button>'}
      </div>`;
    return;
  }

  const records = filtered.map(cardForQuiz);
  const old = Array.from(container.children);
  if (old.length === records.length && records.every((item, i) => old[i] === item.card)) return;
  const before = PdcUI.snapshot(container);
  const missing = filtered.filter((_, i) => !records[i].card);
  if (missing.length) {
    const template = document.createElement("template");
    template.innerHTML = missing.map(quiz=>cardMarkup(quiz,publicRows.has(quiz))).join("");
    const cards = Array.from(template.content.children);
    missing.forEach((quiz, i) => { cardForQuiz(quiz).card = cards[i]; });
  }
  container.classList.toggle("large-library", combined.length > 40);
  const keep = new Set(records.map(item => item.card));
  for (const card of old) if (!keep.has(card)) card.remove();
  let cursor = container.firstElementChild;
  for (const {card} of records) {
    if (card === cursor) cursor = cursor.nextElementSibling;
    else container.insertBefore(card, cursor);
  }
  PdcUI.rearrange(container, before);
}

// Both menus live outside the glass panels so backdrop filters never clip them.
function initLibraryControls() {
  const list = document.getElementById("quiz-list-container");
  document.addEventListener("quiz-language",()=>{
    cardsByQuiz=new WeakMap();
    document.getElementById("category-filters").replaceChildren();
    list.querySelector(".library-empty")?.remove();
    renderDashboard();
  });
  const layouts = document.querySelectorAll("[data-layout]");
  function setLayout(layout) {
    if (list.classList.contains("as-list") === (layout === "list") && [...layouts].some(b => b.dataset.layout === layout && b.getAttribute("aria-pressed") === "true")) return;
    const before = PdcUI.snapshot(list);
    list.classList.toggle("as-list", layout === "list");
    layouts.forEach(button => button.setAttribute("aria-pressed", button.dataset.layout === layout));
    PdcUI.rearrange(list, before, list.classList.contains("large-library"));
  }
  try { setLayout(localStorage.getItem("pdcquiz_layout") === "list" ? "list" : "grid"); }
  catch { setLayout("grid"); }
  for (const button of layouts) button.addEventListener("click", () => {
    setLayout(button.dataset.layout);
    try { localStorage.setItem("pdcquiz_layout", button.dataset.layout); }
    catch { /* The selection still works in this window. */ }
  });
  let trigger;
  let menu;
  let placement;
  const close = () => {
    if (!menu) return;
    const current = menu;
    if (current.contains(document.activeElement)) trigger.focus({preventScroll: true});
    current.inert = true;
    PdcUI.dismiss(current, () => { current.hidden = true; });
    trigger.setAttribute("aria-expanded", "false");
    menu = trigger = placement = null;
  };
  const quizActions = {
    share: openShareQuizModal, shuffle: openMultiCodeModal, word: exportQuizDocxById,
    print: printQuizById, backup: exportSingleQuiz, delete: openDeleteQuizModal
  };
  document.addEventListener("click", event => {
    const button = event.target.closest('button[aria-controls="quiz-menu"], button[aria-controls="library-menu"]');
    const previous = trigger;
    close();
    if (!button || previous === button) return;
    trigger = button;
    menu = document.getElementById(button.getAttribute("aria-controls"));
    menu.inert = false;
    menu.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    const rect = trigger.getBoundingClientRect();
    placement = { x: scrollX, y: scrollY, width: innerWidth, height: innerHeight };
    // Batch all geometry reads before positioning the menu. Do not read the
    // transformed rectangle again when immediately reversing an animation.
    const height = menu.offsetHeight, width = menu.offsetWidth;
    const radius = getComputedStyle(menu).borderRadius;
    const first = [...menu.querySelectorAll("button:enabled")].find(item => item.offsetHeight);
    const left = Math.max(10, Math.min(innerWidth - width - 10, rect.right - width));
    const below = rect.bottom + 8;
    const top = below + height < innerHeight - 10 ? below : rect.top - height - 8;
    const y = Math.max(10, Math.min(top, innerHeight - height - 10));
    menu.style.translate = left + "px " + y + "px";
    PdcUI.reveal(menu, trigger, undefined, {rect:{left,top:y,width,height},origin:rect,radius});
    first?.focus({preventScroll: true});
  });
  document.getElementById("quiz-menu").addEventListener("click", event => {
    const action = event.target.closest("button")?.dataset.action;
    const id = trigger?.closest(".quiz-card")?.dataset.id;
    if (id && quizActions[action]) quizActions[action](id);
  });
  document.addEventListener("keydown", event => {
    if (!menu) return;
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      const items = [...menu.querySelectorAll("button:enabled")].filter(b => b.offsetHeight);
      const i = items.indexOf(document.activeElement);
      items[(i + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
      return;
    }
    if (event.key !== "Escape") return;
    trigger.focus({preventScroll: true});
    close();
  });
  document.addEventListener("focusin", event => {
    if (menu && !menu.contains(event.target) && trigger !== event.target) close();
  });
  // Focus can scroll the page before opening, with the event delivered after placement.
  const closeIfMoved = () => {
    if (!placement) return;
    if (scrollX !== placement.x || scrollY !== placement.y ||
        innerWidth !== placement.width || innerHeight !== placement.height) close();
  };
  window.addEventListener("resize", closeIfMoved);
  window.addEventListener("scroll", closeIfMoved, {passive: true});

  document.getElementById("category-filters").addEventListener("change", event => {
    AppState.activeFilter = event.target.value;
    renderDashboard();
    QuizCloud.catalog?.scan();
  });
  document.getElementById("quiz-list-container").addEventListener("click", event => {
    const publicCard = event.target.closest(".quiz-card[data-public-key]");
    if (publicCard) return QuizCloud.catalog?.open(publicCard.dataset.publicKey);
    const button = event.target.closest("button");
    if (!button) return;
    const {action, mode} = button.dataset;
    const id = button.closest(".quiz-card")?.dataset.id;
    if (action === "edit") openEditQuiz(id);
    if (action === "create") openCreator();
    if (action === "restore") document.getElementById("btn-import-all").click();
    if (action === "reset") {
      AppState.searchQuery = document.getElementById("search-input").value = "";
      AppState.activeFilter = "ALL";
      renderDashboard();
    }
    if (mode) openSetupModal(id, mode);
  });
}

// =============================================================================
// QUẢN LÝ XÓA BỘ ĐỀ THI AN TOÀN & CHUẨN XÁC
// =============================================================================

let targetDeleteQuizId = null;

// Mở modal xác nhận xóa bộ đề thi
function openDeleteQuizModal(quizId, event) {
  if (event) {
    if (typeof event.stopPropagation === "function") event.stopPropagation();
    if (typeof event.preventDefault === "function") event.preventDefault();
  }
  const quiz = AppState.quizzes.find(q => String(q.id) === String(quizId));
  if (!quiz) {
    showToast(quizText("Không tìm thấy đề cần xóa."), "warning");
    return;
  }

  targetDeleteQuizId = quizId;
  const modal = document.getElementById("modal-confirm-delete");
  const warnText = document.getElementById("delete-quiz-warning-text");
  if (warnText) {
    warnText.innerHTML = `${quizText("Xóa đề ")}<br><strong style="color: var(--text-main); font-size: 1.05rem;">"${escapeHtml(quiz.title)}"</strong>?`;
  }

  if (modal) {
    modal.classList.add("open");
  } else {
    // Dự phòng trường hợp modal DOM chưa sẵn sàng
    if (confirm(quizFormat('Xóa đề “{0}”? Bạn không thể hoàn tác thao tác này.',quiz.title))) {
      confirmDeleteQuizAction();
    }
  }
}

// Đóng modal xác nhận xóa
function closeDeleteQuizModal() {
  const modal = document.getElementById("modal-confirm-delete");
  if (modal) modal.classList.remove("open");
  targetDeleteQuizId = null;
}

// Thực hiện xóa bộ đề thi khi người dùng bấm xác nhận
async function confirmDeleteQuizAction() {
  if (!targetDeleteQuizId) return;
  const quiz = AppState.quizzes.find(q => String(q.id) === String(targetDeleteQuizId));
  const title = quiz ? quiz.title : quizText("Bộ đề");

  if (!await saveQuizzes(AppState.quizzes.filter(q => String(q.id) !== String(targetDeleteQuizId)))) return;
  closeDeleteQuizModal();
  renderDashboard();
  showToast(quizFormat("Đã xóa “{0}”.",title), "success");
  playSound("click");
}

// Giữ lại alias deleteQuiz để tương thích ngược
function deleteQuiz(quizId, event) {
  openDeleteQuizModal(quizId, event);
}

// Xóa tất cả đề thi trong danh sách
async function deleteAllQuizzes() {
  if (!AppState.quizzes || AppState.quizzes.length === 0) {
    showToast(quizText("Thư viện này chưa có đề nào để xóa."), "warning");
    return;
  }
  if (confirm(quizText("Xóa tất cả đề trong thư viện? Bạn không thể hoàn tác thao tác này."))) {
    if (!await saveQuizzes([])) return;
    renderDashboard();
    showToast(quizText("Đã xóa tất cả đề trong thư viện."), "success");
  }
}

// Xóa trắng khung soạn thảo đề & đặt lại mọi trạng thái
function clearSmartTextInput() {
  const textarea = document.getElementById("smart-text-input");
  if (textarea && textarea.value.trim() && !confirm(quizText("Xóa toàn bộ nội dung trong khung soạn đề?"))) {
    return;
  }
  // Chỉ xóa nội dung câu hỏi, giữ tên đề, môn và thời gian đã nhập.
  wordParagraphDraft = false;
  if (textarea) textarea.value = "";
  pdfImageRegistry.clear();
  manualQuestionsList = [];
  manualTextSnapshot = null;
  currentAiAuditChanges = [];
  lastAuditSnapshot = null;
  for (const id of ["ai-audit-diff-panel", "parse-stat-audited-container", "btn-toggle-audited-panel"]) {
    const panel = document.getElementById(id);
    if (panel) panel.style.display = "none";
  }
  updateSmartParsePreview();
  showToast(quizText("Đã xóa nội dung trong khung soạn đề."), "info");
}
