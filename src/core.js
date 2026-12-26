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
  AUTO_ADVANCE: "pdcquiz_auto_advance",
  GEMINI_KEY: "pdcquiz_gemini_api_key",
  GEMINI_KEY_LEGACY: "eduquiz_gemini_api_key",
  GEMINI_MODEL: "pdcquiz_active_gemini_model",
  GEMINI_MODEL_LEGACY: "eduquiz_active_gemini_model",
  GEMINI_CUSTOM_MODEL: "pdcquiz_custom_gemini_model",
  GEMINI_CUSTOM_MODEL_LEGACY: "eduquiz_custom_gemini_model",
  GEMINI_THINKING_LEVEL: "pdcquiz_gemini_thinking_level",
  GEMINI_DEFAULT_MIGRATION: "pdcquiz_gemini_model_default_v421",
  AI_PROVIDER: "pdcquiz_ai_provider",
  DEEPSEEK_KEY: "pdcquiz_deepseek_api_key",
  DEEPSEEK_MODEL: "pdcquiz_deepseek_model",
  DEEPSEEK_CUSTOM_MODEL: "pdcquiz_deepseek_custom_model",
  DEEPSEEK_THINKING_LEVEL: "pdcquiz_deepseek_thinking_level"
};

if (typeof pdcQuizFallbackKeys !== "undefined") {
  for (const [name, key] of Object.entries(STORAGE_KEYS)) {
    STORAGE_KEYS[name] = pdcQuizFallbackKeys.get(key) ?? key;
  }
}

// =============================================================================
// GEMINI API CONFIG (cập nhật theo tài liệu Gemini API tháng 12/2026)
// - API v1 là bản ổn định (từ 11/2026 các SDK mặc định dùng v1), v1beta dự phòng.
// - Gemini 4: gemini-4-hydrogen (miễn phí, khuyến nghị), gemini-4-neon, gemini-4-carbon.
// - Gemini 4 và Gemini 3.6+ bỏ qua temperature/topP/topK -> không gửi các tham số này.
// - thinkingLevel hỗ trợ: low/medium/high (Gemini 4 Carbon, 3.8 Flash) và thêm
//   xhigh (Gemini 4 Hydrogen/Neon); dòng Flash/Lite 3.x còn hỗ trợ minimal.
// =============================================================================
const GEMINI_API_BASE = "https://generativelanguage.googleapis.com";
const GEMINI_API_VERSIONS = ["v1", "v1beta"];
const GEMINI_DEFAULT_MODEL = "gemini-4-hydrogen";
const GEMINI_DEFAULT_THINKING_LEVEL = "low";
const GEMINI_DEFAULT_MAX_OUTPUT_TOKENS = 65536;
const GEMINI_THINKING_LEVEL_VALUES = ["minimal", "low", "medium", "high", "xhigh"];

// =============================================================================
// DEEPSEEK API CONFIG (cập nhật theo tài liệu DeepSeek API tháng 12/2026)
// - Endpoint OpenAI-compatible: https://api.deepseek.com/chat/completions
// - Model hiện hành: deepseek-flash (V4.1 Flash, hỗ trợ ảnh) và deepseek-v4-pro.
// - deepseek-chat/deepseek-reasoner đã ngừng từ 24/07/2026 -> chuyển sang deepseek-flash.
// - Thinking bật mặc định; điều khiển bằng thinking.type và reasoning_effort (low/high/max).
// =============================================================================
const DEEPSEEK_API_BASE = "https://api.deepseek.com";
const DEEPSEEK_DEFAULT_MODEL = "deepseek-flash";
const DEEPSEEK_FALLBACK_MODELS = ["deepseek-flash", "deepseek-v4-pro"];
const DEEPSEEK_DEFAULT_THINKING_LEVEL = "low";
const DEEPSEEK_THINKING_LEVEL_VALUES = ["auto", "none", "low", "high", "max"];
const DEEPSEEK_LEGACY_MODEL_REPLACEMENTS = {
  "deepseek-chat": "deepseek-flash",
  "deepseek-reasoner": "deepseek-flash",
  "deepseek-v4-flash": "deepseek-flash",
  "deepseek-v4-flash-vision-exp": "deepseek-flash"
};

// Các mã model đã ngừng hoặc không còn khả dụng -> tự chuyển sang model thay thế hiện hành.
// Lưu ý: chỉ những model đã bị shutdown/route tự động hoặc mã cũ không hề tồn tại trong
// danh sách trước đây; các model còn hoạt động (vd gemini-3.1-pro-preview) được giữ nguyên.
const GEMINI_RETIRED_MODEL_REPLACEMENTS = {
  "gemini-4-argon": "gemini-4-carbon",
  "gemini-3.7-flash": "gemini-3.8-flash",
  "gemini-3.5-flash": "gemini-3.6-flash",
  "gemini-2.5-pro": "gemini-3.8-flash",
  "gemini-2.5-flash": "gemini-3.5-flash-lite",
  "gemini-2.0-flash": "gemini-3.6-flash",
  "gemini-2.0-flash-lite": "gemini-3.5-flash-lite",
  "gemini-3-pro-preview": "gemini-3.1-pro-preview",
  "gemini-3.1-flash-lite-preview": "gemini-3.5-flash-lite",
  // Các mã không tồn tại trong danh sách phiên bản trước của ứng dụng
  "gemini-3.8-pro": "gemini-4-hydrogen",
  "gemini-3.5-pro": "gemini-4-hydrogen",
  "gemini-3.0-flash": "gemini-4-hydrogen"
};

function normalizeGeminiModelId(modelId) {
  const raw = String(modelId || "").trim().replace(/^models\//i, "");
  if (!raw || raw === "auto" || raw === "custom") return GEMINI_DEFAULT_MODEL;
  return GEMINI_RETIRED_MODEL_REPLACEMENTS[raw] || raw;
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

function getSavedGeminiKey() {
  return readPreference(STORAGE_KEYS.GEMINI_KEY) ?? readPreference(STORAGE_KEYS.GEMINI_KEY_LEGACY) ?? "";
}

function setSavedGeminiKey(val) {
  const cleanVal = (val || "").trim();
  writePreference(STORAGE_KEYS.GEMINI_KEY, cleanVal);
  writePreference(STORAGE_KEYS.GEMINI_KEY_LEGACY, cleanVal);
}

function getSavedGeminiModel() {
  const m = readPreference(STORAGE_KEYS.GEMINI_MODEL) || readPreference(STORAGE_KEYS.GEMINI_MODEL_LEGACY);
  if (!m || m.trim() === "" || m === "auto") return GEMINI_DEFAULT_MODEL;
  return normalizeGeminiModelId(m);
}

function setSavedGeminiModel(val) {
  const modelVal = normalizeGeminiModelId(val || GEMINI_DEFAULT_MODEL);
  writePreference(STORAGE_KEYS.GEMINI_MODEL, modelVal);
  writePreference(STORAGE_KEYS.GEMINI_MODEL_LEGACY, modelVal);
}

function getSavedGeminiCustomModel() {
  return readPreference(STORAGE_KEYS.GEMINI_CUSTOM_MODEL) || readPreference(STORAGE_KEYS.GEMINI_CUSTOM_MODEL_LEGACY) || "";
}

function setSavedGeminiCustomModel(val) {
  const cleanVal = (val || "").trim();
  writePreference(STORAGE_KEYS.GEMINI_CUSTOM_MODEL, cleanVal);
  writePreference(STORAGE_KEYS.GEMINI_CUSTOM_MODEL_LEGACY, cleanVal);
}

function getSavedGeminiThinkingLevel() {
  const saved = (readPreference(STORAGE_KEYS.GEMINI_THINKING_LEVEL) || "").trim().toLowerCase();
  if (saved === "auto" || GEMINI_THINKING_LEVEL_VALUES.includes(saved)) {
    return saved || GEMINI_DEFAULT_THINKING_LEVEL;
  }
  return GEMINI_DEFAULT_THINKING_LEVEL;
}

function setSavedGeminiThinkingLevel(val) {
  const clean = String(val || "").trim().toLowerCase();
  const safe = (clean === "auto" || GEMINI_THINKING_LEVEL_VALUES.includes(clean))
    ? clean
    : GEMINI_DEFAULT_THINKING_LEVEL;
  writePreference(STORAGE_KEYS.GEMINI_THINKING_LEVEL, safe);
  return safe;
}

// Keep a tab's selection stable even if another tab changes its own settings.
let aiProviderInTab = (readPreference(STORAGE_KEYS.AI_PROVIDER) || "").trim().toLowerCase();
function sharedAiConfig() {
  return typeof QuizCloud !== "undefined" ? QuizCloud.shared : null;
}

function getActiveAiProvider() {
  if (["shared","gemini","deepseek"].includes(aiProviderInTab)) return aiProviderInTab;
  if (sharedAiConfig() && !getSavedGeminiKey() && !getSavedDeepSeekKey()) return "shared";
  return "gemini";
}

function setActiveAiProvider(provider) {
  const safe = provider === "shared" || provider === "deepseek" ? provider : "gemini";
  aiProviderInTab = safe;
  writePreference(STORAGE_KEYS.AI_PROVIDER, safe);
  return safe;
}

function getAiProviderLabel(provider = getActiveAiProvider()) {
  if (provider === "shared") return sharedAiConfig()?.label || "AI chung";
  return provider === "deepseek" ? "DeepSeek" : "Google Gemini";
}

// --- Lưu trữ DeepSeek ---
function getSavedDeepSeekKey() {
  return readPreference(STORAGE_KEYS.DEEPSEEK_KEY) || "";
}

function setSavedDeepSeekKey(val) {
  writePreference(STORAGE_KEYS.DEEPSEEK_KEY, (val || "").trim());
}

function normalizeDeepSeekModelId(modelId) {
  const raw = String(modelId || "").trim();
  if (!raw || raw === "auto" || raw === "custom") return DEEPSEEK_DEFAULT_MODEL;
  return DEEPSEEK_LEGACY_MODEL_REPLACEMENTS[raw] || raw;
}

function getSavedDeepSeekModel() {
  const m = readPreference(STORAGE_KEYS.DEEPSEEK_MODEL);
  if (!m || m.trim() === "" || m === "auto") return DEEPSEEK_DEFAULT_MODEL;
  return normalizeDeepSeekModelId(m);
}

function setSavedDeepSeekModel(val) {
  const modelVal = normalizeDeepSeekModelId(val || DEEPSEEK_DEFAULT_MODEL);
  writePreference(STORAGE_KEYS.DEEPSEEK_MODEL, modelVal);
}

function getSavedDeepSeekCustomModel() {
  return readPreference(STORAGE_KEYS.DEEPSEEK_CUSTOM_MODEL) || "";
}

function setSavedDeepSeekCustomModel(val) {
  writePreference(STORAGE_KEYS.DEEPSEEK_CUSTOM_MODEL, (val || "").trim());
}

function getSavedDeepSeekThinkingLevel() {
  const raw = (readPreference(STORAGE_KEYS.DEEPSEEK_THINKING_LEVEL) || "").trim().toLowerCase();
  const mapped = ({ minimal: "low", medium: "high", xhigh: "high", ultra: "max", default: "auto" })[raw] || raw;
  if (DEEPSEEK_THINKING_LEVEL_VALUES.includes(mapped)) return mapped;
  return DEEPSEEK_DEFAULT_THINKING_LEVEL;
}

function setSavedDeepSeekThinkingLevel(val) {
  const raw = String(val || "").trim().toLowerCase();
  const mapped = ({ minimal: "low", medium: "high", xhigh: "high", ultra: "max", default: "auto" })[raw] || raw;
  const safe = DEEPSEEK_THINKING_LEVEL_VALUES.includes(mapped) ? mapped : DEEPSEEK_DEFAULT_THINKING_LEVEL;
  writePreference(STORAGE_KEYS.DEEPSEEK_THINKING_LEVEL, safe);
  return safe;
}

// --- Getters/Setters dùng chung theo nhà cung cấp ---
function getSavedAiKey(provider = getActiveAiProvider()) {
  if (provider === "shared") return "";
  return provider === "deepseek" ? getSavedDeepSeekKey() : getSavedGeminiKey();
}

function setSavedAiKey(val, provider = getActiveAiProvider()) {
  if (provider === "shared") return;
  if (provider === "deepseek") setSavedDeepSeekKey(val);
  else setSavedGeminiKey(val);
}

function getSavedAiModel(provider = getActiveAiProvider()) {
  if (provider === "shared") return sharedAiConfig()?.model || "";
  return provider === "deepseek" ? getSavedDeepSeekModel() : getSavedGeminiModel();
}

function getSavedAiCustomModel(provider = getActiveAiProvider()) {
  if (provider === "shared") return "";
  return provider === "deepseek" ? getSavedDeepSeekCustomModel() : getSavedGeminiCustomModel();
}

function setSavedAiCustomModel(val, provider = getActiveAiProvider()) {
  if (provider === "shared") return;
  if (provider === "deepseek") setSavedDeepSeekCustomModel(val);
  else setSavedGeminiCustomModel(val);
}

function getSavedAiThinkingLevel(provider = getActiveAiProvider()) {
  if (provider === "shared") return "auto";
  return provider === "deepseek" ? getSavedDeepSeekThinkingLevel() : getSavedGeminiThinkingLevel();
}

function setSavedAiThinkingLevel(val, provider = getActiveAiProvider()) {
  if (provider === "shared") return "auto";
  return provider === "deepseek" ? setSavedDeepSeekThinkingLevel(val) : setSavedGeminiThinkingLevel(val);
}

function getProviderDefaultModel(provider = getActiveAiProvider()) {
  if (provider === "shared") return getSavedAiModel(provider);
  return provider === "deepseek" ? DEEPSEEK_DEFAULT_MODEL : GEMINI_DEFAULT_MODEL;
}

function getProviderFallbackModels(provider = getActiveAiProvider()) {
  if (provider === "shared") return [];
  return provider === "deepseek" ? [...DEEPSEEK_FALLBACK_MODELS] : [...GEMINI_FALLBACK_MODELS];
}

function normalizeProviderModelId(provider, val) {
  if (provider === "shared") return getSavedAiModel(provider);
  return provider === "deepseek" ? normalizeDeepSeekModelId(val) : normalizeGeminiModelId(val);
}

// Di trú một lần (v4.2.1): người dùng cũ đang dùng model mặc định cũ Gemini 3.8 Flash
// được chuyển sang model mặc định mới Gemini 4 Hydrogen. Sau đó nếu người dùng chủ động
// chọn lại 3.8 Flash thì lựa chọn đó được giữ nguyên.
(function migrateLegacyGeminiDefaultModel() {
  const migrationFlag = STORAGE_KEYS.GEMINI_DEFAULT_MIGRATION;
  if (readPreference(migrationFlag)) return;
  const stored = readPreference(STORAGE_KEYS.GEMINI_MODEL) || readPreference(STORAGE_KEYS.GEMINI_MODEL_LEGACY);
  if (stored && stored.trim() === "gemini-3.8-flash") {
    writePreference(STORAGE_KEYS.GEMINI_MODEL, GEMINI_DEFAULT_MODEL);
    writePreference(STORAGE_KEYS.GEMINI_MODEL_LEGACY, GEMINI_DEFAULT_MODEL);
  }
  writePreference(migrationFlag, "1");
})();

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
  if (iconHeader) iconHeader.innerHTML = glyph(enabled ? "sound" : "muted");
  document.getElementById("btn-sound-toggle")?.setAttribute("aria-pressed", String(enabled));
}

function toggleSoundSetting() {
  const newState = !isSoundEnabled();
  writePreference(STORAGE_KEYS.SOUND, String(newState));
  updateSoundUI();
  showToast(newState ? "Đã bật âm thanh hiệu ứng" : "Đã tắt âm thanh hiệu ứng", "info");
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
    toast.style.opacity = "0";
    toast.style.transform = "translateY(10px)";
    toast.style.transition = "opacity var(--release), transform var(--release)";
    setTimeout(() => toast.remove(), 300);
  }, type === "danger" ? 6200 : 3200);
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
function normalizeQuizLibrary(quizzes, existing = []) {
  if (!Array.isArray(quizzes)) throw new Error("Thư viện đề không hợp lệ.");
  const ids = new Set(existing.map(q => String(q.id)));
  return quizzes.map(quiz => {
    if (!Array.isArray(quiz?.questions)) throw new Error("Đề thiếu danh sách câu hỏi.");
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
    button.title = active ? "Thoát toàn màn hình" : "Toàn màn hình";
    button.setAttribute("aria-label", button.title);
    button.innerHTML = glyph(active ? "restore" : "expand");
  };
  button.hidden = false;
  sync();
  document.addEventListener("fullscreenchange", sync);
  button.addEventListener("click", async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      showToast("Trình duyệt không cho phép chuyển chế độ toàn màn hình.", "warning");
    }
  });
}

// =============================================================================
// 5. VIEW NAVIGATION
// =============================================================================

function switchView(viewId) {
  const previousView = document.querySelector(".view.active");
  if (previousView && previousView.id !== viewId) cancelDraftTask();
  const previousY = window.scrollY;
  if (viewId !== "view-runner" && document.getElementById("view-runner")?.classList.contains("active")) {
    stopRunnerTimers();
    document.body.classList.remove("focus-mode");
    document.getElementById("btn-toggle-focus-mode")?.setAttribute("aria-pressed", "false");
    const focusText = document.getElementById("focus-mode-text");
    if (focusText) focusText.textContent = "Tập trung";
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

const cardsByQuiz = new WeakMap();

function foldQuery(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/đ/g, "d");
}

// Library updates replace changed quiz objects. Removed entries can be collected.
function cardForQuiz(quiz) {
  let record = cardsByQuiz.get(quiz);
  if (!record) {
    record = { search: [quiz.title, quiz.description, quiz.category].map(foldQuery) };
    cardsByQuiz.set(quiz, record);
  }
  return record;
}

function cardMarkup(quiz, guest = false) {
  const category = quiz.category || "Chung";
  const symbol = subjectIcon(category);
  const title = escapeHtml(quiz.title);
  return `
    <article class="quiz-card" ${guest ? 'data-public-key="' + escapeHtml(quiz.key) + '"' : 'data-id="' + escapeHtml(String(quiz.id)) + '"'}>
      <div class="quiz-top">
        <div class="subject subject-${symbol}">
          <span class="subject-icon">${glyph(symbol)}</span>
          <span title="${escapeHtml(category)}">${escapeHtml(category)}</span>
        </div>
        ${guest ? "" : `<button class="btn-tool-edit" data-action="edit" title="Chỉnh sửa đề" aria-label="Chỉnh sửa đề">${glyph("edit")}</button>
        <button aria-controls="quiz-menu" aria-expanded="false" title="Tùy chọn đề thi" aria-label="Tùy chọn đề thi">${glyph("more")}</button>`}
      </div>
      <h3 class="quiz-card-title" title="${title}">${title}</h3>
      <p class="quiz-card-desc">${escapeHtml(quiz.description || "")}</p>
      <div class="quiz-facts">
        ${guest ? "<strong>Công khai</strong>" : QuizCloud.active ? "<strong>" + (QuizCloud.link(quiz.id) ? "Công khai" : "Riêng tư") + "</strong>" : ""}
        <span>${glyph("list")}${guest ? quiz.count : quiz.questions.length} câu</span>
        ${guest && !quiz.timeLimit ? "" : `<span>${glyph("clock")}${quiz.timeLimit || 15} phút</span>`}
      </div>
      <div class="study-actions">
        ${guest ? `<button class="btn btn-primary" data-action="preview" aria-label="Xem đề: ${title}">${glyph("book")}Xem đề</button>` : `<button class="btn btn-secondary" data-mode="PRACTICE" title="Ôn tập có giải thích">${glyph("book")}Ôn tập</button>
        <button class="btn btn-primary" data-mode="EXAM" title="Thi thử tính giờ">${glyph("timer")}Thi thử</button>
        <button class="btn btn-secondary" data-mode="FLASHCARD" aria-label="Flashcard" title="Flashcard">${glyph("cards")}</button>
        <button class="btn btn-secondary" data-mode="SURVIVAL" aria-label="Sinh tồn" title="Sinh tồn">${glyph("bolt")}</button>`}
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
  const categories = new Set(combined.map(q => q.category || "Chung"));
  if (QuizCloud.pending && AppState.activeFilter.startsWith("subject:")) {
    categories.add(AppState.activeFilter.slice(8));
  }
  const choices = [["Tất cả môn", "ALL"]];
  if (AppState.quizzes.some(q => q.isCustom)) choices.push(["Đề tự tạo", "CUSTOM"]);
  for (const category of categories) choices.push([category, "subject:" + category]);
  if (!choices.some(([, value]) => value === AppState.activeFilter)) AppState.activeFilter = "ALL";
  if (selector.options.length !== choices.length || choices.some(([, value], i) => selector.options[i].value !== value)) {
    selector.replaceChildren(...choices.map(([label, value]) => new Option(label, value)));
  }
  if (selector.value !== AppState.activeFilter) selector.value = AppState.activeFilter;
  const title = selector.selectedOptions[0].textContent;
  if (selector.title !== title) selector.title = title;
  const filtered = combined.filter(q => {
    const cat = AppState.activeFilter;
    const matchCat = cat === "ALL" || (cat === "CUSTOM" ? q.isCustom : cat === "subject:" + (q.category || "Chung"));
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
      container.innerHTML = '<div class="library-empty"><h3>Chưa mở được thư viện</h3><p></p></div>';
      container.querySelector("p").textContent = storageReason(quizCollection.error);
      return;
    }
    const hasQuizzes = combined.length > 0;
    if (container.querySelector(hasQuizzes ? '[data-action="reset"]' : '[data-action="create"]')) return;
    container.innerHTML = `
      <div class="library-empty">
        ${hasQuizzes ? glyph("search") : '<img class="library-art" src="assets/empty-library.svg" alt="">'}
        <h3>${hasQuizzes ? "Không tìm thấy đề phù hợp" : "Chưa có đề thi"}</h3>
        <p>${hasQuizzes ? "Thử từ khóa khác hoặc chọn lại môn học." : "Tải tệp Word, PDF lên hoặc tự soạn câu hỏi để bắt đầu."}</p>
        <button class="btn btn-primary" data-action="${hasQuizzes ? "reset" : "create"}">
          ${hasQuizzes ? "Xóa bộ lọc" : glyph("plus") + "Soạn đề đầu tiên"}
        </button>
        ${hasQuizzes ? "" : '<button class="btn btn-ghost" data-action="restore">Khôi phục từ JSON</button>'}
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
  const layouts = document.querySelectorAll("[data-layout]");
  function setLayout(layout) {
    if (list.classList.contains("as-list") === (layout === "list") && [...layouts].some(b => b.dataset.layout === layout && b.getAttribute("aria-pressed") === "true")) return;
    const before = PdcUI.snapshot(list);
    list.classList.toggle("as-list", layout === "list");
    layouts.forEach(button => button.setAttribute("aria-pressed", button.dataset.layout === layout));
    PdcUI.rearrange(list, before);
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
    const height = menu.offsetHeight;
    menu.style.left = Math.max(10, Math.min(innerWidth - menu.offsetWidth - 10, rect.right - menu.offsetWidth)) + "px";
    const below = rect.bottom + 8;
    const top = below + height < innerHeight - 10 ? below : rect.top - height - 8;
    menu.style.top = Math.max(10, Math.min(top, innerHeight - height - 10)) + "px";
    PdcUI.reveal(menu, trigger);
    [...menu.querySelectorAll("button")].find(item => item.offsetHeight)?.focus({preventScroll: true});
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
    showToast("Không tìm thấy bộ đề thi cần xóa!", "warning");
    return;
  }

  targetDeleteQuizId = quizId;
  const modal = document.getElementById("modal-confirm-delete");
  const warnText = document.getElementById("delete-quiz-warning-text");
  if (warnText) {
    warnText.innerHTML = `Xóa đề <br><strong style="color: var(--text-main); font-size: 1.05rem;">"${escapeHtml(quiz.title)}"</strong>?`;
  }

  if (modal) {
    modal.classList.add("open");
  } else {
    // Dự phòng trường hợp modal DOM chưa sẵn sàng
    if (confirm(`Bạn có chắc chắn muốn xóa bộ đề: "${quiz.title}"?\nHành động này không thể hoàn tác.`)) {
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
  const title = quiz ? quiz.title : "Bộ đề";

  if (!await saveQuizzes(AppState.quizzes.filter(q => String(q.id) !== String(targetDeleteQuizId)))) return;
  closeDeleteQuizModal();
  renderDashboard();
  showToast(`Đã xóa “${title}”.`, "success");
  playSound("click");
}

// Giữ lại alias deleteQuiz để tương thích ngược
function deleteQuiz(quizId, event) {
  openDeleteQuizModal(quizId, event);
}

// Xóa tất cả đề thi trong danh sách
async function deleteAllQuizzes() {
  if (!AppState.quizzes || AppState.quizzes.length === 0) {
    showToast("Thư viện hiện tại chưa có đề thi nào để xóa!", "warning");
    return;
  }
  if (confirm("Xóa tất cả đề trong thư viện? Bạn không thể hoàn tác thao tác này.")) {
    if (!await saveQuizzes([])) return;
    renderDashboard();
    showToast("Đã xóa sạch tất cả đề thi trong thư viện!", "success");
  }
}

// Xóa trắng khung soạn thảo đề & đặt lại mọi trạng thái
function clearSmartTextInput() {
  const textarea = document.getElementById("smart-text-input");
  if (textarea && textarea.value.trim() && !confirm("Bạn có chắc muốn xóa trắng toàn bộ nội dung câu hỏi trong khung văn bản không?")) {
    return;
  }
  // Chỉ xóa nội dung câu hỏi, giữ tên đề, môn và thời gian đã nhập.
  wordParagraphDraft = false;
  if (textarea) textarea.value = "";
  manualQuestionsList = [];
  manualTextSnapshot = null;
  currentAiAuditChanges = [];
  lastAuditSnapshot = null;
  for (const id of ["ai-audit-diff-panel", "parse-stat-audited-container", "btn-toggle-audited-panel"]) {
    const panel = document.getElementById(id);
    if (panel) panel.style.display = "none";
  }
  updateSmartParsePreview();
  showToast("Đã làm sạch và xóa trắng khung soạn thảo!", "info");
}
