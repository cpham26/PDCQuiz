/**
 * NOVAQUIZ PRO - MAIN APPLICATION ENGINE v4.4
 * Modern Exam & Practice Web App (Client-Side Smart Docx/PDF Engine, Crystal Liquid Glass, Pure Vanilla JS)
 */

// =============================================================================
// 1. STATE & LOCAL STORAGE MANAGEMENT
// =============================================================================

const STORAGE_KEYS = {
  QUIZZES: "novaquiz_quizzes_v3",
  QUIZZES_LEGACY: "eduquiz_quizzes_v2",
  SAMPLES_REMOVED: "novaquiz_samples_removed_v1",
  MISTAKE_VAULT: "novaquiz_mistake_vault_v3",
  HISTORY: "novaquiz_history_v1",
  SOUND: "novaquiz_sound_enabled",
  SHORTCUTS: "novaquiz_shortcuts_enabled",
  SURVIVAL_HIGHSCORES: "novaquiz_survival_highscores",
  QUESTION_NOTES: "novaquiz_question_notes",
  AUTO_ADVANCE: "novaquiz_auto_advance",
  GEMINI_KEY: "novaquiz_gemini_api_key",
  GEMINI_KEY_LEGACY: "eduquiz_gemini_api_key",
  GEMINI_MODEL: "novaquiz_active_gemini_model",
  GEMINI_MODEL_LEGACY: "eduquiz_active_gemini_model",
  GEMINI_CUSTOM_MODEL: "novaquiz_custom_gemini_model",
  GEMINI_CUSTOM_MODEL_LEGACY: "eduquiz_custom_gemini_model",
  GEMINI_THINKING_LEVEL: "novaquiz_gemini_thinking_level",
  AI_PROVIDER: "novaquiz_ai_provider",
  DEEPSEEK_KEY: "novaquiz_deepseek_api_key",
  DEEPSEEK_MODEL: "novaquiz_deepseek_model",
  DEEPSEEK_CUSTOM_MODEL: "novaquiz_deepseek_custom_model",
  DEEPSEEK_THINKING_LEVEL: "novaquiz_deepseek_thinking_level"
};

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
const AI_PROVIDER_VALUES = ["gemini", "deepseek"];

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

function getSavedGeminiKey() {
  return localStorage.getItem(STORAGE_KEYS.GEMINI_KEY) || localStorage.getItem(STORAGE_KEYS.GEMINI_KEY_LEGACY) || "";
}

function setSavedGeminiKey(val) {
  const cleanVal = (val || "").trim();
  localStorage.setItem(STORAGE_KEYS.GEMINI_KEY, cleanVal);
  localStorage.setItem(STORAGE_KEYS.GEMINI_KEY_LEGACY, cleanVal);
}

function getSavedGeminiModel() {
  const m = localStorage.getItem(STORAGE_KEYS.GEMINI_MODEL) || localStorage.getItem(STORAGE_KEYS.GEMINI_MODEL_LEGACY);
  if (!m || m.trim() === "" || m === "auto") return GEMINI_DEFAULT_MODEL;
  return normalizeGeminiModelId(m);
}

function setSavedGeminiModel(val) {
  const modelVal = normalizeGeminiModelId(val || GEMINI_DEFAULT_MODEL);
  localStorage.setItem(STORAGE_KEYS.GEMINI_MODEL, modelVal);
  localStorage.setItem(STORAGE_KEYS.GEMINI_MODEL_LEGACY, modelVal);
}

function getSavedGeminiCustomModel() {
  return localStorage.getItem(STORAGE_KEYS.GEMINI_CUSTOM_MODEL) || localStorage.getItem(STORAGE_KEYS.GEMINI_CUSTOM_MODEL_LEGACY) || "";
}

function setSavedGeminiCustomModel(val) {
  const cleanVal = (val || "").trim();
  localStorage.setItem(STORAGE_KEYS.GEMINI_CUSTOM_MODEL, cleanVal);
  localStorage.setItem(STORAGE_KEYS.GEMINI_CUSTOM_MODEL_LEGACY, cleanVal);
}

function getSavedGeminiThinkingLevel() {
  const saved = (localStorage.getItem(STORAGE_KEYS.GEMINI_THINKING_LEVEL) || "").trim().toLowerCase();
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
  localStorage.setItem(STORAGE_KEYS.GEMINI_THINKING_LEVEL, safe);
  return safe;
}

// --- Nhà cung cấp AI đang hoạt động (Google Gemini / DeepSeek) ---
function getActiveAiProvider() {
  const saved = (localStorage.getItem(STORAGE_KEYS.AI_PROVIDER) || "").trim().toLowerCase();
  return saved === "deepseek" ? "deepseek" : "gemini";
}

function setActiveAiProvider(provider) {
  const safe = provider === "deepseek" ? "deepseek" : "gemini";
  localStorage.setItem(STORAGE_KEYS.AI_PROVIDER, safe);
  return safe;
}

function getAiProviderLabel(provider = getActiveAiProvider()) {
  return provider === "deepseek" ? "DeepSeek" : "Google Gemini";
}

// --- Lưu trữ DeepSeek ---
function getSavedDeepSeekKey() {
  return localStorage.getItem(STORAGE_KEYS.DEEPSEEK_KEY) || "";
}

function setSavedDeepSeekKey(val) {
  localStorage.setItem(STORAGE_KEYS.DEEPSEEK_KEY, (val || "").trim());
}

function normalizeDeepSeekModelId(modelId) {
  const raw = String(modelId || "").trim();
  if (!raw || raw === "auto" || raw === "custom") return DEEPSEEK_DEFAULT_MODEL;
  return DEEPSEEK_LEGACY_MODEL_REPLACEMENTS[raw] || raw;
}

function getSavedDeepSeekModel() {
  const m = localStorage.getItem(STORAGE_KEYS.DEEPSEEK_MODEL);
  if (!m || m.trim() === "" || m === "auto") return DEEPSEEK_DEFAULT_MODEL;
  return normalizeDeepSeekModelId(m);
}

function setSavedDeepSeekModel(val) {
  const modelVal = normalizeDeepSeekModelId(val || DEEPSEEK_DEFAULT_MODEL);
  localStorage.setItem(STORAGE_KEYS.DEEPSEEK_MODEL, modelVal);
}

function getSavedDeepSeekCustomModel() {
  return localStorage.getItem(STORAGE_KEYS.DEEPSEEK_CUSTOM_MODEL) || "";
}

function setSavedDeepSeekCustomModel(val) {
  localStorage.setItem(STORAGE_KEYS.DEEPSEEK_CUSTOM_MODEL, (val || "").trim());
}

function getSavedDeepSeekThinkingLevel() {
  const raw = (localStorage.getItem(STORAGE_KEYS.DEEPSEEK_THINKING_LEVEL) || "").trim().toLowerCase();
  const mapped = ({ minimal: "low", medium: "high", xhigh: "high", ultra: "max", default: "auto" })[raw] || raw;
  if (DEEPSEEK_THINKING_LEVEL_VALUES.includes(mapped)) return mapped;
  return DEEPSEEK_DEFAULT_THINKING_LEVEL;
}

function setSavedDeepSeekThinkingLevel(val) {
  const raw = String(val || "").trim().toLowerCase();
  const mapped = ({ minimal: "low", medium: "high", xhigh: "high", ultra: "max", default: "auto" })[raw] || raw;
  const safe = DEEPSEEK_THINKING_LEVEL_VALUES.includes(mapped) ? mapped : DEEPSEEK_DEFAULT_THINKING_LEVEL;
  localStorage.setItem(STORAGE_KEYS.DEEPSEEK_THINKING_LEVEL, safe);
  return safe;
}

// --- Getters/Setters dùng chung theo nhà cung cấp ---
function getSavedAiKey(provider = getActiveAiProvider()) {
  return provider === "deepseek" ? getSavedDeepSeekKey() : getSavedGeminiKey();
}

function setSavedAiKey(val, provider = getActiveAiProvider()) {
  if (provider === "deepseek") setSavedDeepSeekKey(val);
  else setSavedGeminiKey(val);
}

function getSavedAiModel(provider = getActiveAiProvider()) {
  return provider === "deepseek" ? getSavedDeepSeekModel() : getSavedGeminiModel();
}

function setSavedAiModel(val, provider = getActiveAiProvider()) {
  if (provider === "deepseek") setSavedDeepSeekModel(val);
  else setSavedGeminiModel(val);
}

function getSavedAiCustomModel(provider = getActiveAiProvider()) {
  return provider === "deepseek" ? getSavedDeepSeekCustomModel() : getSavedGeminiCustomModel();
}

function setSavedAiCustomModel(val, provider = getActiveAiProvider()) {
  if (provider === "deepseek") setSavedDeepSeekCustomModel(val);
  else setSavedGeminiCustomModel(val);
}

function getSavedAiThinkingLevel(provider = getActiveAiProvider()) {
  return provider === "deepseek" ? getSavedDeepSeekThinkingLevel() : getSavedGeminiThinkingLevel();
}

function setSavedAiThinkingLevel(val, provider = getActiveAiProvider()) {
  return provider === "deepseek" ? setSavedDeepSeekThinkingLevel(val) : setSavedGeminiThinkingLevel(val);
}

function getProviderDefaultModel(provider = getActiveAiProvider()) {
  return provider === "deepseek" ? DEEPSEEK_DEFAULT_MODEL : GEMINI_DEFAULT_MODEL;
}

function getProviderFallbackModels(provider = getActiveAiProvider()) {
  return provider === "deepseek" ? [...DEEPSEEK_FALLBACK_MODELS] : [...GEMINI_FALLBACK_MODELS];
}

function normalizeProviderModelId(provider, val) {
  return provider === "deepseek" ? normalizeDeepSeekModelId(val) : normalizeGeminiModelId(val);
}

// Di trú một lần (v4.2.1): người dùng cũ đang dùng model mặc định cũ Gemini 3.8 Flash
// được chuyển sang model mặc định mới Gemini 4 Hydrogen. Sau đó nếu người dùng chủ động
// chọn lại 3.8 Flash thì lựa chọn đó được giữ nguyên.
(function migrateLegacyGeminiDefaultModel() {
  try {
    const migrationFlag = "novaquiz_gemini_model_default_v421";
    if (localStorage.getItem(migrationFlag)) return;
    const stored = localStorage.getItem(STORAGE_KEYS.GEMINI_MODEL) || localStorage.getItem(STORAGE_KEYS.GEMINI_MODEL_LEGACY);
    if (stored && stored.trim() === "gemini-3.8-flash") {
      localStorage.setItem(STORAGE_KEYS.GEMINI_MODEL, GEMINI_DEFAULT_MODEL);
      localStorage.setItem(STORAGE_KEYS.GEMINI_MODEL_LEGACY, GEMINI_DEFAULT_MODEL);
    }
    localStorage.setItem(migrationFlag, "1");
  } catch (_) {
    // localStorage không khả dụng: bỏ qua, dùng giá trị mặc định
  }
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
  shortcutsEnabled: localStorage.getItem("novaquiz_shortcuts_enabled") !== "false",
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
  return localStorage.getItem(STORAGE_KEYS.SOUND) !== "false";
}

function updateSoundUI() {
  const enabled = isSoundEnabled();
  const iconHeader = document.getElementById("sound-toggle-icon");
  if (iconHeader) iconHeader.innerHTML = glyph(enabled ? "sound" : "muted");
  document.getElementById("btn-sound-toggle")?.setAttribute("aria-pressed", String(enabled));
}

function toggleSoundSetting() {
  const newState = !isSoundEnabled();
  localStorage.setItem(STORAGE_KEYS.SOUND, String(newState));
  updateSoundUI();
  showToast(newState ? "Đã bật âm thanh hiệu ứng" : "Đã tắt âm thanh hiệu ứng", "info");
}

function isShortcutsEnabled() {
  return AppState.shortcutsEnabled !== false;
}

function setShortcutsEnabled(enabled) {
  AppState.shortcutsEnabled = !!enabled;
  localStorage.setItem(STORAGE_KEYS.SHORTCUTS, String(enabled));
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

  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateY(10px)";
    toast.style.transition = "all 0.3s ease";
    setTimeout(() => toast.remove(), 300);
  }, 3200);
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

let unreadableLibrary = null;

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

function loadQuizzes() {
  let raw;
  try {
    raw = localStorage.getItem(STORAGE_KEYS.QUIZZES) ?? localStorage.getItem(STORAGE_KEYS.QUIZZES_LEGACY);
    const stored = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(stored)) throw new Error("Thư viện không đúng định dạng.");
    const readable = stored.filter(quiz => Array.isArray(quiz?.questions));
    if (readable.length !== stored.length) {
      unreadableLibrary = raw;
      showToast("Một số đề hỏng cấu trúc. Dữ liệu gốc sẽ được sao lưu khi ghi thư viện.", "warning");
    }
    // Chỉ dọn một lần để không xóa lại đề người dùng chủ động nhập sau này.
    const firstLoad = !localStorage.getItem(STORAGE_KEYS.SAMPLES_REMOVED);
    const kept = firstLoad ? readable.filter(quiz => !isLegacySample(quiz)) : readable;
    AppState.quizzes = normalizeQuizLibrary(kept);
    if (firstLoad && (kept.length === readable.length || saveQuizzes())) {
      try {
        localStorage.setItem(STORAGE_KEYS.SAMPLES_REMOVED, "1");
      } catch (err) {
        console.warn("Không thể lưu trạng thái dọn đề mẫu.", err);
      }
    }
  } catch (e) {
    console.error("Lỗi đọc dữ liệu từ localStorage", e);
    unreadableLibrary = raw;
    showToast("Không đọc được thư viện. Dữ liệu gốc sẽ được sao lưu trước khi ghi.", "warning");
    AppState.quizzes = [];
  }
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

// Chỉ thay dữ liệu đang hiển thị khi trình duyệt đã ghi thành công.
function saveQuizzes(nextQuizzes = AppState.quizzes) {
  try {
    if (unreadableLibrary) {
      localStorage.setItem(STORAGE_KEYS.QUIZZES + "_recovery_" + Date.now(), unreadableLibrary);
      unreadableLibrary = null;
    }
    localStorage.setItem(STORAGE_KEYS.QUIZZES, JSON.stringify(nextQuizzes));
    AppState.quizzes = nextQuizzes;
    return true;
  } catch (e) {
    console.error("Lỗi lưu localStorage", e);
    showToast("Chưa lưu được đề. Hãy kiểm tra dung lượng và quyền lưu trữ của trình duyệt.", "danger");
    return false;
  }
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
  if (viewId !== "view-runner" && document.getElementById("view-runner")?.classList.contains("active")) {
    stopRunnerTimers();
    document.body.classList.remove("zen-mode");
    const zenText = document.getElementById("zen-mode-text");
    if (zenText) zenText.textContent = "Tập trung";
    if (currentZenSoundType !== "off") setZenAmbientSound("off");
  }
  if (viewId !== "view-edit-quiz" && AppState.currentEditingQuizId != null) {
    resetEditQuiz();
  }
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  const target = document.getElementById(viewId);
  if (target) {
    target.classList.add("active");
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }
}

// =============================================================================
// 6. DASHBOARD RENDERING & FILTERING
// =============================================================================

function glyph(name) {
  return `<svg class="glyph" aria-hidden="true"><use href="#i-${name}"/></svg>`;
}

function subjectIcon(label) {
  if (/tin học|công nghệ|lập trình|máy tính/i.test(label)) return "monitor";
  if (/tiếng|ngoại ngữ|english|ngữ văn/i.test(label)) return "language";
  if (/địa lý|địa lí|kiến thức chung|lịch sử/i.test(label)) return "globe";
  return "book";
}

function renderDashboard() {
  const container = document.getElementById("quiz-list-container");
  if (!container) return;
  const query = AppState.searchQuery.trim().toLowerCase();
  const selector = document.getElementById("category-filters");
  const categories = new Set(AppState.quizzes.map(q => q.category || "Chung"));
  const choices = [new Option("Tất cả môn", "ALL")];
  if (AppState.quizzes.some(q => q.isCustom)) choices.push(new Option("Đề tự tạo", "CUSTOM"));
  for (const category of categories) choices.push(new Option(category, "subject:" + category));
  if (!choices.some(item => item.value === AppState.activeFilter)) AppState.activeFilter = "ALL";
  selector.replaceChildren(...choices);
  selector.value = AppState.activeFilter;
  selector.title = selector.selectedOptions[0].textContent;
  const filtered = AppState.quizzes.filter(q => {
    const cat = AppState.activeFilter;
    const matchCat = cat === "ALL" || (cat === "CUSTOM" ? q.isCustom : cat === "subject:" + (q.category || "Chung"));
    return matchCat && (!query || [q.title, q.description, q.category].some(field => field?.toLowerCase().includes(query)));
  });
  document.getElementById("quiz-count").textContent = filtered.length;
  if (!filtered.length) {
    const hasQuizzes = AppState.quizzes.length > 0;
    container.innerHTML = `
      <div class="library-empty">
        ${glyph(hasQuizzes ? "search" : "book")}
        <h3>${hasQuizzes ? "Không tìm thấy đề phù hợp" : "Thư viện của bạn đang trống"}</h3>
        <p>${hasQuizzes ? "Thử từ khóa khác hoặc chọn lại môn học." : "Tạo đề đầu tiên để bắt đầu ôn tập và thi thử."}</p>
        <button class="btn btn-primary" data-action="${hasQuizzes ? "reset" : "create"}">
          ${hasQuizzes ? "Xóa bộ lọc" : glyph("plus") + "Tạo đề đầu tiên"}
        </button>
      </div>`;
    return;
  }

  container.innerHTML = filtered.map(quiz => {
    const category = quiz.category || "Chung";
    const symbol = subjectIcon(category);
    const title = escapeHtml(quiz.title);
    return `
      <article class="quiz-card" data-id="${escapeHtml(String(quiz.id))}">
        <div class="quiz-top">
          <div class="subject subject-${symbol}">
            <span class="subject-icon">${glyph(symbol)}</span>
            <span title="${escapeHtml(category)}">${escapeHtml(category)}</span>
          </div>
          <button class="btn-tool-edit" data-action="edit" title="Chỉnh sửa đề" aria-label="Chỉnh sửa đề">${glyph("edit")}</button>
          <button aria-controls="quiz-menu" aria-expanded="false" title="Tùy chọn đề thi" aria-label="Tùy chọn đề thi">${glyph("more")}</button>
        </div>
        <h3 class="quiz-card-title" title="${title}">${title}</h3>
        <p class="quiz-card-desc">${escapeHtml(quiz.description || "Bộ đề luyện thi trắc nghiệm.")}</p>
        <div class="quiz-facts">
          <span>${glyph("list")}${quiz.questions.length} câu</span>
          <span>${glyph("clock")}${quiz.timeLimit || 15} phút</span>
        </div>
        <div class="study-actions">
          <button class="btn btn-secondary" data-mode="PRACTICE" title="Ôn tập có giải thích">${glyph("book")}Ôn tập</button>
          <button class="btn btn-primary" data-mode="EXAM" title="Thi thử tính giờ">${glyph("timer")}Thi thử</button>
          <button class="btn btn-secondary" data-mode="FLASHCARD" aria-label="Flashcard" title="Flashcard">${glyph("cards")}</button>
          <button class="btn btn-secondary" data-mode="SURVIVAL" aria-label="Sinh tồn" title="Sinh tồn">${glyph("bolt")}</button>
        </div>
      </article>`;
  }).join("");
}

// Both menus live outside the glass panels so backdrop filters never clip them.
function initLibraryControls() {
  let trigger;
  let menu;
  const close = () => {
    if (!menu) return;
    menu.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    menu = trigger = null;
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
    menu.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    const rect = trigger.getBoundingClientRect();
    menu.style.left = Math.max(10, Math.min(innerWidth - menu.offsetWidth - 10, rect.right - menu.offsetWidth)) + "px";
    const below = rect.bottom + 8;
    const top = below + menu.offsetHeight < innerHeight - 10 ? below : rect.top - menu.offsetHeight - 8;
    menu.style.top = Math.max(10, top) + "px";
    [...menu.querySelectorAll("button")].find(item => item.offsetHeight)?.focus({preventScroll: true});
  });
  document.getElementById("quiz-menu").addEventListener("click", event => {
    const action = event.target.closest("button")?.dataset.action;
    const id = trigger?.closest(".quiz-card")?.dataset.id;
    if (id && quizActions[action]) quizActions[action](id);
  });
  document.addEventListener("keydown", event => {
    if (!menu || event.key !== "Escape") return;
    trigger.focus({preventScroll: true});
    close();
  });
  document.addEventListener("focusin", event => {
    if (menu && !menu.contains(event.target) && trigger !== event.target) close();
  });
  window.addEventListener("resize", close);
  window.addEventListener("scroll", close, {passive: true});

  document.getElementById("category-filters").addEventListener("change", event => {
    AppState.activeFilter = event.target.value;
    renderDashboard();
  });
  document.getElementById("quiz-list-container").addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    const {action, mode} = button.dataset;
    const id = button.closest(".quiz-card")?.dataset.id;
    if (action === "edit") openEditQuiz(id);
    if (action === "create") openCreator();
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
    warnText.innerHTML = `Bạn có chắc chắn muốn xóa bộ đề: <br><strong style="color: var(--text-main); font-size: 1.05rem;">"${escapeHtml(quiz.title)}"</strong>?`;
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
function confirmDeleteQuizAction() {
  if (!targetDeleteQuizId) return;
  const quiz = AppState.quizzes.find(q => String(q.id) === String(targetDeleteQuizId));
  const title = quiz ? quiz.title : "Bộ đề";

  if (!saveQuizzes(AppState.quizzes.filter(q => String(q.id) !== String(targetDeleteQuizId)))) return;
  closeDeleteQuizModal();
  renderDashboard();
  showToast(`Đã xóa bộ đề "${title}" thành công!`, "success");
  playSound("click");
}

// Giữ lại alias deleteQuiz để tương thích ngược
function deleteQuiz(quizId, event) {
  openDeleteQuizModal(quizId, event);
}

// Xóa tất cả đề thi trong danh sách
function deleteAllQuizzes() {
  if (!AppState.quizzes || AppState.quizzes.length === 0) {
    showToast("Thư viện hiện tại chưa có đề thi nào để xóa!", "warning");
    return;
  }
  if (confirm("CẢNH BÁO NGUY HIỂM:\nBạn có chắc chắn muốn xóa TẤT CẢ các bộ đề thi trong thư viện không?\nDanh sách câu hỏi đã lưu sẽ bị xóa sạch.")) {
    if (!saveQuizzes([])) return;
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

// =============================================================================
// 7. SMART TEXT QUESTION PARSER (CHUẨN NOVAQUIZ & WORD / PDF COPY)
// =============================================================================

/**
 * Tự động sửa lỗi dãn chữ tiếng Việt (lỗi phổ biến khi copy văn bản từ file PDF hoặc OCR scan):
 * Ghép các âm tiết bị tách rời như "Khái ni ệ m" -> "Khái niệm", "m ạ ng" -> "mạng", "l ầ n" -> "lần", "đư ợ c" -> "được"
 */
/**
 * Kiểm tra xem một dòng văn bản lựa chọn có bị ngắt dở dang không (chưa đóng ngoặc, chưa đóng nháy kép, kết thúc bằng dấu phẩy...)
 */
function isUnfinishedLine(str) {
  if (!str) return false;
  const trimmed = str.trim();
  if (/[,\:\(\[\{\-\+]$/.test(trimmed)) return true;
  const openParens = (trimmed.match(/\(/g) || []).length;
  const closeParens = (trimmed.match(/\)/g) || []).length;
  if (openParens > closeParens) return true;
  const quoteCount = (trimmed.match(/\"/g) || []).length;
  if (quoteCount % 2 !== 0) return true;
  return false;
}

/**
 * Xử lý lỗi trôi dòng khi copy từ văn bản PDF/Word chia 2 cột phương án (A - B trên cùng 1 hàng, C - D trên cùng 1 hàng):
 * Khi phương án A bị dài và rớt xuống dòng thứ 2, dòng rớt đó thường nằm sau phương án B (ví dụ: Dictionary nằm sau B. Long...).
 * Tương tự với C và D. Hàm này tự động ghép các dòng rớt về đúng phương án A và C ban đầu.
 */
/**
 * Xử lý lỗi trôi dòng khi copy từ văn bản PDF/Word chia 2 cột phương án (A - B trên cùng 1 hàng, C - D trên cùng 1 hàng):
 * Khi phương án A bị dài và rớt xuống dòng thứ 2, dòng rớt đó thường nằm sau phương án B (ví dụ: Dictionary nằm sau B. Long...).
 * Tương tự với C và D. Hàm này tự động ghép các dòng rớt về đúng phương án A và C ban đầu.
 */
function fixTwoColumnWrappingInBlocks(rawText) {
  if (!rawText) return rawText;

  // Tách văn bản thành từng khối câu hỏi dựa trên tiêu đề câu hỏi hoặc 2 dòng trống
  const lines = rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const questionStartRegex = /^(?:Câu|Bài|Question|Part)\s*\d+[.):/\s-]|^\d+[\.\:\/]\s*[A-Za-zÀ-ỹ]|^\d+\s+[A-Za-zÀ-ỹ]{2,}/i;
  const rawBlocks = [];
  let curBlockLines = [];

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const trimmed = l.trim();
    if (questionStartRegex.test(trimmed) && curBlockLines.length > 0) {
      rawBlocks.push(curBlockLines.join("\n"));
      curBlockLines = [];
    }
    curBlockLines.push(l);
  }
  if (curBlockLines.length > 0) {
    rawBlocks.push(curBlockLines.join("\n"));
  }

  const fixedBlocks = rawBlocks.map(block => {
    let bLines = block.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    const optRegex = /^(\*|\+)?\s*([A-Ha-h])[\.\)\:\/]\s*(.*)$/;

    // Hàm nhận diện các dòng đáp án, giải thích, hình ảnh để TUYỆT ĐỐI KHÔNG gộp vào phương án lựa chọn
    const isNotOrphanLine = (l) => {
      const t = l.trim();
      if (!t) return false;
      if (optRegex.test(t)) return true;
      if (questionStartRegex.test(t)) return true;
      if (/^(?:\[HINHANH:[^\]]+\]|__IMG_TOKEN_\d+__)/i.test(t)) return true;
      if (/^[\*\#\-\–\—\>\s💡✍️⚡]*(?:(?:Đáp\s*án|Dap\s*an)(?:\s*(?:đúng|dung))?(?:\s*là)?|Đ\/?A|D\/?A|Key|Ans(?:wer)?|Câu\s*đúng|Chọn|Phương\s*án|Giải\s*thích(?:\s*chi\s*tiết)?|Lời\s*giải(?:\s*chi\s*tiết)?|Hướng\s*dẫn(?:\s*giải)?|Explanation|HD|HDG)[\s\:\-\.\*]/i.test(t)) return true;
      if (/^[\*\#\-\–\—\>\s💡✍️⚡]*(?:Lời\s*giải|Giải\s*thích|Hướng\s*dẫn|Explanation)\b/i.test(t)) return true;
      return false;
    };

    let idxA = -1, idxB = -1, idxC = -1, idxD = -1;
    bLines.forEach((l, idx) => {
      const m = l.match(optRegex);
      if (m) {
        const letter = m[2].toUpperCase();
        if (letter === 'A' && idxA === -1) idxA = idx;
        else if (letter === 'B' && idxB === -1) idxB = idx;
        else if (letter === 'C' && idxC === -1) idxC = idx;
        else if (letter === 'D' && idxD === -1) idxD = idx;
      }
    });

    // Các dòng giữa A và B
    if (idxA !== -1 && idxB !== -1 && idxB > idxA + 1) {
      const orphanLines = bLines.slice(idxA + 1, idxB).filter(l => !isNotOrphanLine(l));
      if (orphanLines.length > 0) {
        bLines[idxA] += ' ' + orphanLines.join(' ');
        bLines.splice(idxA + 1, orphanLines.length);
        idxB -= orphanLines.length;
        if (idxC !== -1) idxC -= orphanLines.length;
        if (idxD !== -1) idxD -= orphanLines.length;
      }
    }

    // Các dòng giữa B và C
    if (idxB !== -1 && idxC !== -1 && idxC > idxB + 1) {
      const orphanLines = bLines.slice(idxB + 1, idxC).filter(l => !isNotOrphanLine(l));
      if (orphanLines.length > 0) {
        const textA = idxA !== -1 ? bLines[idxA].replace(optRegex, '$3').trim() : '';
        const textB = bLines[idxB].replace(optRegex, '$3').trim();
        if (idxA !== -1 && isUnfinishedLine(textA) && !isUnfinishedLine(textB)) {
          bLines[idxA] += ' ' + orphanLines.join(' ');
        } else {
          bLines[idxB] += ' ' + orphanLines.join(' ');
        }
        bLines.splice(idxB + 1, orphanLines.length);
        idxC -= orphanLines.length;
        if (idxD !== -1) idxD -= orphanLines.length;
      }
    }

    // Các dòng giữa C và D
    if (idxC !== -1 && idxD !== -1 && idxD > idxC + 1) {
      const orphanLines = bLines.slice(idxC + 1, idxD).filter(l => !isNotOrphanLine(l));
      if (orphanLines.length > 0) {
        bLines[idxC] += ' ' + orphanLines.join(' ');
        bLines.splice(idxC + 1, orphanLines.length);
        idxD -= orphanLines.length;
      }
    }

    // Các dòng sau D (nhưng trước khi gặp câu hỏi mới hoặc giải thích/đáp án)
    if (idxD !== -1 && bLines.length > idxD + 1) {
      const orphanLines = [];
      for (const line of bLines.slice(idxD + 1)) {
        if (isNotOrphanLine(line) || line.endsWith("?")) break;
        orphanLines.push(line);
      }
      if (orphanLines.length > 0) {
        const textC = idxC !== -1 ? bLines[idxC].replace(optRegex, '$3').trim() : '';
        const textD = bLines[idxD].replace(optRegex, '$3').trim();
        if (idxC !== -1 && isUnfinishedLine(textC) && !isUnfinishedLine(textD)) {
          bLines[idxC] += ' ' + orphanLines.join(' ');
        } else {
          bLines[idxD] += ' ' + orphanLines.join(' ');
        }
        bLines.splice(idxD + 1, orphanLines.length);
      }
    }

    return bLines.join('\n');
  });

  return fixedBlocks.join('\n\n');
}

/**
 * Tách và định dạng các dòng code bị dính liền nhau do lỗi copy-paste/quét PDF:
 * 1. Dính đáp án vào ký tự trước: '}B. ' -> '}\nB. '
 * 2. Colon trước câu lệnh: def square(x):return -> def square(x):\n    return
 * 3. Statement keyword dính sau biểu thức: return x**2print(...) -> return x**2\nprint(...)
 * 4. Method call sau đóng ngoặc/nháy: } L.add(...) -> }\nL.add(...)
 * 5. for/while/if sau đóng ngoặc: print(...) for i in range... -> print(...)\nfor i in range...
 * 6. for i in range(...) s += i mà thiếu dấu hai chấm -> for i in range(...):\n    s += i
 * 7. Nhiều dấu nhắc >>> trên cùng một dòng -> tách xuống dòng
 */
function formatSquishedCode(text) {
  if (!text) return text;
  let s = text;

  // 1. Tách đáp án dính vào ký tự code trước (ngoặc, nháy): '}B. ' -> '}\nB. ' hoặc '10* B. ' -> '10\n* B. '
  // (Tránh ngắt dòng trong các cụm từ kích thước/công nghệ như 2D, 3D, 4D, 5D)
  s = s.replace(/([\}\"\'\]])\s*((\*|\+)?\s*[A-Ha-h][\.\)\:\/]\s+)/g, '$1\n$2');
  s = s.replace(/([0-9])\s*((\*|\+)\s*[A-Ha-h][\.\)\:\/]\s+)/g, '$1\n$2');
  s = s.replace(/(?<!\b[2345])([0-9])([A-Ha-h]\.\s+)/g, '$1\n$2');

  // 2. Colon trước câu lệnh: def square(x):return -> def square(x):\n    return
  s = s.replace(/(\:\s*)(return\b|print\b|for\b|while\b|if\b)/g, ':\n    $2');

  // 3. Statement keyword dính sau biểu thức (tránh ngắt dòng nếu đứng trước là từ mô tả tiếng Việt: "Lệnh print", "Biểu thức print")
  s = s.replace(/([0-9_\)\"]|\'|\]|\})\s*(print\(|print\s*[\'\"\(]|return\b)/g, (match, p1, p2, offset, fullStr) => {
    const before = fullStr.substring(Math.max(0, offset - 15), offset + p1.length);
    if (/(?:lệnh|thức|hàm|cho|biểu thức|dòng)\s*$/i.test(before)) {
      return match;
    }
    return `${p1}\n${p2}`;
  });

  // Sau phép gán: s += i print(s) -> s += i\nprint(s)
  s = s.replace(/([a-zA-Z_]\w*\s*[\+\-\*/]?=\s*[^;\n\(\)\"\']+?)\s+(print\(|print\s*[\'\"\(]|return\b)/g, '$1\n$2');

  // 4. Method call sau đóng ngoặc/nháy: } L.add(...) -> }\nL.add(...)
  s = s.replace(/(\})\s*([A-Za-z_]\w*\.(?:add|append|remove|clear|get|pop|update)\b)/g, '$1\n$2');

  // 5. for/while/if sau đóng ngoặc: print(...) for i in range... -> print(...)\nfor i in range...
  s = s.replace(/([\)\"]|\'|\]|\})\s*(for\s+[a-zA-Z_]\w*\s+in\b|while\b)/g, '$1\n$2');

  // 6. for i in range(...) s += i mà bị dính liền:
  s = s.replace(/(for\s+[a-zA-Z_]\w*\s+in\s+range\([^\)]+\):?)\s*([a-zA-Z_]\w*\s*[\+\-\*/]?=)/g, '$1\n$2');

  // 7. Nhiều dấu nhắc >>> trên cùng một dòng:
  s = s.replace(/(>>>[^\n]+?)\s*(>>>)/g, '$1\n$2');

  return s;
}

/**
 * Tự động sửa lỗi dãn chữ tiếng Việt và lỗi định dạng font khi copy từ PDF hoặc OCR scan:
 * 1. Ghép các dòng trôi từ chia 2 cột (Dictionary -> A, vào: "" -> A).
 * 2. Gỡ watermark nhúng vào từ (đư EDUQUIZợc -> được, s EDUQUIZố -> số, UIZ).
 * 3. Khử lặp lại tiêu đề câu hỏi (Kiểu String là:Kiểu String là: -> Kiểu String là:).
 * 4. Ghép các âm tiết bị tách rời (đ ây -> đây, đơ n -> đơn, tươ ng -> tương, đ ápán -> đáp án, đ úng -> đúng).
 * 5. Tách và chuẩn hóa các câu lệnh code bị dính liền nhau.
 */
function fixSpacedVietnamese(text) {
  if (!text) return text;

  // 0. Tách và bảo vệ tuyệt đối tất cả các thẻ hình ảnh [HINHANH:...]
  // để các biểu thức chính quy xử lý văn bản không bao giờ quét qua dữ liệu ảnh nặng (chống 100% treo trình duyệt / ReDoS)
  const imageMarkers = [];
  let s = text.replace(/\[HINHANH:[^\]]+\]/gi, match => {
    const placeholder = `__IMG_TOKEN_${imageMarkers.length}__`;
    imageMarkers.push({ placeholder, match });
    return placeholder;
  });

  s = s.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  // 1. Gỡ lỗi gói 2 cột trong PDF
  s = fixTwoColumnWrappingInBlocks(s);

  // 2. Gỡ bỏ watermark EDUQUIZ, UIZ, QUIZLET, AZOTA nhúng trong từ hoặc cuối dòng
  s = s.replace(/[ \t]*(?:EDUQUIZ(?:\s*UIZ)?|\bUIZ\b)[ \t]*/gi, '');

  // 3. Sửa lặp tiêu đề câu hỏi do lỗi OCR/PDF (giới hạn độ dài 4-80 ký tự để chống ReDoS)
  s = s.replace(/([^:\.\?\n]{4,80}[:\.\?])\s*\1/gi, '$1');

  // 4. Sửa dấu câu bị cách xa chữ: "đồ thị ?" -> "đồ thị?"
  s = s.replace(/([A-Za-zÀ-ỹ0-9])\s+([?!:;,])/g, '$1$2');

  // 5. Phụ âm đầu đơn lẻ bị cách rời (không dùng \b vì \b không khớp chữ đ/Đ tiếng Việt)
  s = s.replace(/(^|[\s\t\(\[\{\"\',;:])([đĐdDcCtTnNmMlLbBhHgGsSpPkKrRvVxX]|ch|th|kh|ph|tr|nh|ng|gi)[ \t]+([aàáảãạăằắẳẵặâầấẩẫậeèéẻẽẹêềếểễệiìíỉĩịoòóỏõọôồốổỗộơờớởỡợuùúủũụưừứửữựyỳýỷỹỵ][a-zA-ZÀ-ỹĐđ]{0,5})(?=[ \t\r\n.,!?:;)\/]|$)/gi, (match, prefix, cons, vowelPart) => {
    return prefix + cons + vowelPart;
  });

  // 6. Phụ âm cuối bị cách rời (coda): "đơ n" -> "đơn", "tươ ng" -> "tương", "lầ n" -> "lần", "mạ ng" -> "mạng", "họ c" -> "học", "mộ t" -> "một"
  s = s.replace(/([a-zA-ZÀ-ỹĐđ]*[aàáảãạăằắẳẵặâầấẩẫậeèéẻẽẹêềếểễệiìíỉĩịoòóỏõọôồốổỗộơờớởỡợuùúủũụưừứửữựyỳýỷỹỵ])[ \t]+(ng|nh|ch|[cmnpt])(?=[ \t\r\n.,!?:;)\/]|$)/gi, '$1$2');

  // 7. Bán nguyên âm đuôi bị cách rời: "củ a" -> "của", "tạ o" -> "tạo", "bở i" -> "bởi", "giớ i" -> "giới", "thiệ u" -> "thiệu"
  s = s.replace(/([a-zA-ZÀ-ỹĐđ]*[àáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộơờớởỡợùúủũụừứửữựỳýỷỹỵươ])[ \t]+([aouiyeê])(?=[ \t\r\n.,!?:;)\/]|$)/gi, '$1$2');

  // 8. Tách các cụm từ bị dính chùm
  s = s.replace(/(^|[\s\t\(\[\{\"\',;:])đápán(?=[ \t\r\n.,!?:;)\/]|$)/gi, '$1đáp án');
  s = s.replace(/(^|[\s\t\(\[\{\"\',;:])tựnhư(?=[ \t\r\n.,!?:;)\/]|$)/gi, '$1tự như');
  s = s.replace(/(^|[\s\t\(\[\{\"\',;:])thứtự(?=[ \t\r\n.,!?:;)\/]|$)/gi, '$1thứ tự');
  s = s.replace(/Tối[ \t]*ư[ \t]*u/g, 'Tối ưu');
  s = s.replace(/tối[ \t]*ư[ \t]*u/g, 'tối ưu');
  s = s.replace(/([a-zÀ-ỹ])(chủứng)/gi, '$1 chủ ứng');
  s = s.replace(/\bchủứng\b/gi, 'chủ ứng');

  // 9. Tách và chuẩn hóa các câu lệnh code bị dính liền nhau
  s = formatSquishedCode(s);

  // 10. Khôi phục lại toàn bộ thẻ hình ảnh nguyên vẹn
  imageMarkers.forEach(item => {
    s = s.replace(item.placeholder, item.match);
  });

  // 11. Lọc các dòng chỉ có khoảng trắng
  return s.split('\n').filter(l => l.trim().length > 0).join('\n');
}

function fixSpellingAndFormattingKeepAnswers(rawText) {
  if (!rawText || !rawText.trim()) return rawText;

  // 1. Tách và làm sạch tiêu đề mở đầu / watermark rác
  const headerInfo = extractAndCleanExamHeader(rawText);
  if (headerInfo.title) {
    maybeApplyExtractedQuizTitle(headerInfo.title);
  }

  // 2. Sửa toàn diện lỗi chính tả, dãn chữ, nối âm tiết, gỡ watermark, ghép 2 cột bị trôi dòng
  let fixedText = fixSpacedVietnamese(headerInfo.text);

  // 3. Chuẩn hóa format câu hỏi và đánh số thứ tự gọn gàng
  fixedText = smartPreprocessExamText(fixedText);

  return fixedText;
}

// Regex nhận diện dòng đáp án toàn diện (DA: C, ĐA: C, D/A: C, Key: C, Đáp án: C, Answer: C, Ans: C, Chọn: C, DA:3 a, DA:1)a...)
const ANSWER_LINE_REGEX = /^(?:[\(\[\{]\s*)?(?:(?:Đáp\s*án|Dap\s*an)(?:\s*(?:đúng|dung))?(?:\s*là)?|Đ\/?A|D\/?A|Key|Ans(?:wer)?|Câu\s*đúng|Chọn(?:\s*đáp\s*án)?|Phương\s*án(?:\s*đúng)?)\s*[:\-\.]*\s*(?:\d+[.):\s-]*)?([A-H])(?=$|[\s.,;:/&+)\]}-])/i;

// Regex kiểm tra xem dòng có phải là tiền tố đáp án hoặc giải thích hay không
const ANSWER_PREFIX_TEST_REGEX = /^(?:(?:Đáp\s*án|Dap\s*an)(?:\s*(?:đúng|dung))?(?:\s*là)?|Đ\/?A|D\/?A|Key|Ans(?:wer)?|Câu\s*đúng|Chọn|Phương\s*án|Giải\s*thích|Lời\s*giải|Hướng\s*dẫn)[\s\:\-\.]/i;

// Regex nhận diện đáp án được đóng ngoặc nhúng trong dòng câu hỏi: [DA: C], (ĐA: C), (Đáp án: C)...
const EMBEDDED_ANSWER_REGEX = /(?:\[|\()(?:\s*(?:(?:Đáp\s*án|Dap\s*an)(?:\s*(?:đúng|dung))?(?:\s*là)?|Đ\/?A|D\/?A|Key|Ans(?:wer)?)[\s\:\-\.]*([A-Ha-h]))(?:\s*\]|\))/i;

// Regex các watermark nền tảng thi trắc nghiệm phổ biến (EduQuiz, Quizlet, Azota, VietJack...)
const EXAM_NOISE_LINE_REGEX = /^(?:EDUQUIZ(?:\s+UIZ)?|QUIZLET|AZOTA|SUBALIVE|VIETJACK|LOIGIAIHAY|VNDOC|THUVIENHOCLIEU|HOC247|TUYENSINH247)\b/i;

// Các dòng thông số đề thi, trang, mã đề, thời gian, thông tin thí sinh
const EXAM_METADATA_LINE_REGEX = /^(?:Số\s+trang\s*[:\s]\s*\d+|Số\s+câu\s*hỏi\s*[:\s]\s*\d+|Mã\s+đề(?:\s+thi)?\s*[:\s]\s*\w+|Thời\s+gian(?:\s+làm\s+bài)?\s*[:\s]|Trang\s+\d+(?:\s*[\/\-]\s*\d+)?\b|Page\s+\d+(?:\s*(?:of|\/)\s*\d+)?\b|Họ\s+(?:và\s+)?tên\s*(?:thí\s+sinh)?\s*[:\s\.…_-]|Số\s+báo\s+danh\s*[:\s\.…_-]|Lớp\s*[:\s\.…_-]|MSSV\s*[:\s\.…_-]|Phòng\s+thi\s*[:\s\.…_-])/i;

// Các tiêu đề phân đoạn thi trắc nghiệm (Phần 1, Phần 2, Phần I, Chương 1...)
const EXAM_SECTION_LINE_REGEX = /^(?:PHẦN|CHƯƠNG|MỤC|PART|SECTION)\s+(?:\d+|[IVXLCDM]+|[A-Z])(?:\s*[:\.\-].*)?$/i;

// Các ghi chú chân trang đề thi
const EXAM_FOOTER_NOISE_REGEX = /^(?:---\s*(?:HẾT|HET)\s*---|Cán\s+bộ\s+coi\s+thi\s+không\s+giải\s+thích|Thí\s+sinh\s+không\s+được\s+sử\s+dụng\s+tài\s+liệu)/i;

/**
 * Loại bỏ các dòng watermark, thông số trang, mã đề, phân đoạn khỏi luồng câu hỏi
 */
function cleanExamNoiseLines(text) {
  if (!text) return text;
  return text.split("\n").filter(line => {
    const trimmed = line.trim();
    if (!trimmed) return true;
    if (EXAM_NOISE_LINE_REGEX.test(trimmed)) return false;
    if (EXAM_METADATA_LINE_REGEX.test(trimmed)) return false;
    if (EXAM_SECTION_LINE_REGEX.test(trimmed)) return false;
    if (EXAM_FOOTER_NOISE_REGEX.test(trimmed)) return false;
    return true;
  }).join("\n");
}

/**
 * Tách và làm sạch tiêu đề mở đầu đề thi (Document Header / Preamble)
 * Giúp tránh việc tiêu đề bài thi bị nhận diện nhầm thành câu hỏi đầu tiên.
 * Đồng thời tự động trích xuất tên đề thi (ví dụ: LẬP TRÌNH PYTHON HUBT (2TC) - 2026).
 */
function extractAndCleanExamHeader(rawText) {
  if (!rawText || !rawText.trim()) return { title: null, text: rawText };

  let normalizedRaw = rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  // Nếu câu hỏi đầu tiên bị dính tiền tố trò chuyện hoặc tiêu đề trên cùng 1 dòng (vd: "lỗi chữ bạn ơi Câu 1: ...")
  normalizedRaw = normalizedRaw.replace(/^([^\n]+?)[ \t]+((?:Câu|Bài|Question|Part)\s*1[\.\:\/\-][^\n]*)$/gim, (m, p1, p2) => p1 + '\n' + p2);

  const lines = normalizedRaw.split("\n");
  const questionStartRegex = /^(?:Câu|Bài|Question|Part)\s*\d+[.):/\s-]|^\d+[\.\:\/]\s*[A-Za-zÀ-ỹ]|^\d+\s+[A-Za-zÀ-ỹ]{2,}/i;

  let firstQIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (questionStartRegex.test(t)) {
      firstQIdx = i;
      break;
    }
  }

  // Nếu không có số thứ tự câu hỏi rõ ràng, tìm câu hỏi kết thúc bằng '?' có phương án A, B, C, D theo sau
  if (firstQIdx === -1) {
    for (let i = 0; i < lines.length; i++) {
      const t = lines[i].trim();
      if ((t.endsWith("?") || t.endsWith(":?")) && !t.startsWith("*") && !/^[A-Fa-f][\.\)\:\/]/.test(t)) {
        const nextLines = lines.slice(i + 1, i + 6);
        const hasOpts = nextLines.some(l => /^(\*|\+)?\s*[A-Fa-f][\.\)\:\/]/.test(l.trim()));
        if (hasOpts) {
          firstQIdx = i;
          break;
        }
      }
    }
  }

  if (firstQIdx <= 0) {
    return { title: null, text: cleanExamNoiseLines(rawText) };
  }

  // Ảnh ngay trước câu đầu tiên thuộc về câu hỏi, không phải tên đề.
  while (firstQIdx > 0 && (!lines[firstQIdx - 1].trim() || lines[firstQIdx - 1].trim().startsWith("[HINHANH:"))) {
    firstQIdx--;
  }
  const preambleLines = lines.slice(0, firstQIdx).map(l => l.trim()).filter(l => l.length > 0);
  const questionsPart = lines.slice(firstQIdx).join("\n");

  // Nếu trong phần trước câu hỏi có chứa phương án A, B, C, D thì không được xóa (vì có thể là câu hỏi trần đầu tiên)
  const hasOptionsInPreamble = preambleLines.some(l => /^(\*|\+)?\s*[A-Fa-f][\.\)\:\/]/.test(l));
  if (hasOptionsInPreamble) {
    return { title: null, text: cleanExamNoiseLines(rawText) };
  }

  let candidateTitle = null;
  for (const line of preambleLines) {
    if (EXAM_NOISE_LINE_REGEX.test(line)) continue;
    if (EXAM_METADATA_LINE_REGEX.test(line)) continue;
    if (EXAM_SECTION_LINE_REGEX.test(line)) continue;
    if (EXAM_FOOTER_NOISE_REGEX.test(line)) continue;
    if (/^(?:BỘ|SỞ|PHÒNG)\s+GD/i.test(line)) continue;
    if (/^TRƯỜNG\s+(?:ĐẠI\s+HỌC|CAO\s+ĐẲNG|THPT|THCS|TIỂU\s+HỌC)/i.test(line)) continue;
    if (/^(?:KHOA|BỘ\s+MÔN)\s+/i.test(line)) continue;
    if (/^--+/.test(line)) continue;
    // Bỏ qua các câu chào hỏi/trò chuyện hoặc thông báo lỗi
    if (/^(?:lỗi|bạn\s*ơi|ad\s*ơi|thầy\s*ơi|cô\s*ơi|giúp\s*(?:mình|em)|cho\s*(?:mình|em)\s*hỏi|chào|hello|hi\b)/i.test(line)) continue;

    if (line.length >= 4) {
      candidateTitle = line.replace(/^(?:Môn|Học\s+phần|Tên\s+học\s+phần|Đề\s+thi)\s*[:\-\.]\s*/i, "").trim();
      break;
    }
  }

  return {
    title: candidateTitle,
    text: cleanExamNoiseLines(questionsPart)
  };
}

/**
 * Gợi ý tự động điền tiêu đề đề thi vào ô input nếu ô input đang trống hoặc mặc định
 */
function maybeApplyExtractedQuizTitle(title) {
  if (!title) return;
  const titleInput = document.getElementById("input-quiz-title");
  if (titleInput && (!titleInput.value || titleInput.value.trim() === "" || titleInput.value.startsWith("Đề thi ") || titleInput.value === "Chưa đặt tên")) {
    titleInput.value = title;
  }
}

// Chỉ đọc các hàng đáp án ở cuối đề. Nội dung như "Câu 1: A bus ..." không phải bảng đáp án.
function splitAnswerKeySection(text) {
  const lines = text.trimEnd().split("\n");
  const header = /^(?:[-=*_]{3,}\s*)?(?:(?:BẢNG|PHIẾU|KEY)\s+ĐÁP\s+ÁN|ĐÁP\s+ÁN(?:\s+(?:THAM KHẢO|CHI TIẾT))?|HƯỚNG\s+DẪN\s+CHẤM|BẢNG\s+TRẢ\s+LỜI|ANSWER\s+KEY)\s*[:.\-]*\s*/i;
  const rows = [];
  let start = lines.length;
  let hasHeader = false;
  while (start > 0) {
    const line = lines[start - 1].trim().replace(/^\|\s*|\s*\|$|\.$/g, "");
    if (!rows.length && /^(?:[-–—\s]*HẾT[-–—\s]*|Trang\s+\d+(?:\s*\/\s*\d+)?)$/i.test(line)) {
      start--;
      continue;
    }
    const row = line.replace(header, "");
    const pairs = row.replace(/(?:^|[\s,;|])(?:(?:Câu|Q)\s*)?\d{1,4}[\s.:\-/)|]*[A-H](?=[\s,;|]|$)/gi, "");
    if (row && !/^[\s,;|]*$/.test(pairs) && !/^(?:\d{1,4}|[A-H])(?:[\s,;|]+(?:\d{1,4}|[A-H]))*$/i.test(row)) break;
    if (row) rows.unshift(row);
    start--;
    if (line !== row) {
      hasHeader = true;
      break;
    }
  }
  const answers = parseAnswerKeyText(rows.join("\n"));
  if (!answers.size || (!hasHeader && answers.size < 2)) return { text, answers: new Map() };
  return { text: lines.slice(0, start).join("\n").trimEnd(), answers };
}

function stripOptionBullet(text) {
  return text.replace(/^(?:[•●]\s*|[-o]\s+|\d+[.)]\s+)/, "").trim();
}

function hasValidQuizAnswer(q) {
  return q.hasValidAnswer !== false && !q.hasConflictingAnswers &&
    Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < q.options.length;
}

function validateQuizQuestions(questions) {
  if (!Array.isArray(questions) || !questions.length) return "Đề phải có ít nhất một câu hỏi.";
  for (const [i, q] of questions.entries()) {
    const label = "Câu " + (i + 1);
    if (typeof q?.text !== "string" || !q.text.trim()) return label + " thiếu nội dung câu hỏi.";
    if (!Array.isArray(q.options) || q.options.length < 2 ||
        q.options.some(o => typeof o !== "string" || !o.trim())) {
      return label + " cần ít nhất hai phương án và không được để trống phương án.";
    }
    if (q.hasConflictingAnswers) return label + " có nhiều đáp án khác nhau. Hãy chọn lại một đáp án.";
    if (!hasValidQuizAnswer(q)) return label + " chưa có đáp án hợp lệ. Hãy chọn đáp án trước khi tiếp tục.";
  }
  return "";
}

/**
 * Tiền xử lý thông minh để chuẩn hóa đề thi, khắc phục triệt để các lỗi nhận diện:
 * 1. Tách nhiều phương án trên cùng 1 dòng (A. ...  B. ...).
 * 2. Phát hiện câu hỏi bị gắn nhãn phương án (như "E. Cơ sở dữ liệu tập trung...?") và tách thành câu hỏi mới.
 * 3. Chuyển đổi các chữ cái bị nhảy (E, F, G, H...) về lại A, B, C, D tương ứng.
 * 4. Nhận diện các câu hỏi không có tiền tố "Câu X:" (câu hỏi trần kết thúc bằng dấu '?').
 * 5. Tự động đánh số liên tục Câu 1, Câu 2, Câu 3...
 */
function smartPreprocessExamText(rawText, applyTitle = true) {
  if (!rawText || !rawText.trim()) return "";

  // 1. Tách và làm sạch tiêu đề mở đầu / watermark đề thi
  const headerInfo = extractAndCleanExamHeader(rawText);
  if (applyTitle && headerInfo.title) {
    maybeApplyExtractedQuizTitle(headerInfo.title);
  }

  let normalized = fixSpacedVietnamese(headerInfo.text).replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  // 2. Tách nếu có nhiều đáp án trên 1 dòng: "A. xxx   B. yyy" hoặc "* A. xxx B. yyy"
  normalized = normalized.split("\n").map((line, index, lines) => {
    const matches = [...line.matchAll(/(?:^|[\s\t]+)(\*|\+)?\s*([A-Ha-h])[\.\)\:\/]\s*/g)];
    const firstOptionInQuestion = matches.length === 1 && matches[0].index > 0 &&
      matches[0][2].toUpperCase() === "A" && /^\s*[*+]?\s*B[.):/]/i.test(lines[index + 1] || "");
    const consecutiveOptions = matches.length > 1 &&
      matches[1][2].toUpperCase() === String.fromCharCode(matches[0][2].toUpperCase().charCodeAt(0) + 1);
    if (firstOptionInQuestion || consecutiveOptions) {
      const prefix = line.slice(0, matches[0].index).trim();
      const result = prefix ? [prefix] : [];
      for (let i = 0; i < matches.length; i++) {
        const start = matches[i].index;
        const end = (i + 1 < matches.length) ? matches[i + 1].index : line.length;
        result.push(line.slice(start, end).trim());
      }
      return result.join("\n");
    }
    return line;
  }).join("\n");

  const lines = normalized.split("\n").map(l => l.trim()).filter(l => l.length > 0);
  const processedLines = [];

  let currentOptionsCount = 0;
  let seenLetters = new Set();

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];

    // Dòng thẻ ảnh
    if (line.startsWith("[HINHANH:")) {
      let isForNextQuestion = false;
      for (let k = i + 1; k < lines.length; k++) {
        const nextT = lines[k].trim();
        if (!nextT || nextT.startsWith("[HINHANH:")) continue;
        const isNextQ = /^(?:Câu|Bài|Question|Part)\s*\d+[.):/\s-]/i.test(nextT) ||
                        /^\d+[\.\:\/\)]\s*[A-Za-zÀ-ỹ]/i.test(nextT) ||
                        /^\d+\s+[A-Za-zÀ-ỹ]{2,}/i.test(nextT) ||
                        nextT.endsWith(":?") ||
                        ((nextT.endsWith("?") || nextT.endsWith(":?")) && currentOptionsCount >= 2);
        if (isNextQ || (currentOptionsCount >= 2 && !/^(\*|\+)?\s*[A-Fa-f][\.\)\:\/]/.test(nextT))) {
          isForNextQuestion = true;
        }
        break;
      }

      if (isForNextQuestion && currentOptionsCount >= 2) {
        currentOptionsCount = 0;
        seenLetters.clear();
        processedLines.push(`\n${line}`);
      } else {
        processedLines.push(line);
      }
      continue;
    }

    // Nếu là câu hỏi trần đầu tiên không có tiền tố "Câu 1:" nhưng kết thúc bằng '?' hoặc có từ khóa câu hỏi và theo sau là các lựa chọn A, B, C, D
    const isExplicitQPrefixAtStart = /^(?:Câu|Bài|Question|Part)\s*\d+[.):/\s-]/i.test(line);
    if (i === 0 && !isExplicitQPrefixAtStart && !line.startsWith("Câu:") && (line.endsWith("?") || line.endsWith(":?") || /^(?:Chọn|Hãy\s+chọn|Tìm|Cho|Biết|Xét|Đâu\s+là|Trong\s+các)\b/i.test(line))) {
      const nextFew = lines.slice(1, 6);
      if (nextFew.some(l => /^(\*|\+)?\s*[A-Fa-f][\.\)\:\/]/.test(l.trim()))) {
        currentOptionsCount = 0;
        seenLetters.clear();
        processedLines.push(`Câu 1: ${line}`);
        continue;
      }
    }

    // Dòng bắt đầu câu hỏi rõ ràng:
    // Hỗ trợ "Câu 1:", "Bài 1.", "1. Nội dung", "76.Rút gọn" (không khoảng trắng), "83 Anh/chị" (thiếu dấu chấm)
    const methodCallRegex = /^[A-Za-z_]\w*\.[a-zA-Z_]\w*\s*\(/;
    const isNumberedCodeOrList = /^\d+[\.\:\/]\s*(?:[a-zA-Z_]\w*\s*[\=\+\-\*\/\%]|(?:def|class|import|from|for|while|if|return|print|console)\b|.*[\[\{\}\]\(\)\=\+\-\*\/;])/i;

    const isMethodCall = methodCallRegex.test(line);
    const isExplicitQPrefix = /^(?:Câu|Bài|Question|Part)\s*\d+[.):/\s-]/i.test(line);

    let isExplicitQ = false;
    if (isExplicitQPrefix) {
      isExplicitQ = true;
    } else if (!isMethodCall && !isNumberedCodeOrList.test(line)) {
      if (/^\d+[\.\:\/\)]\s*[A-Za-zÀ-ỹ]/i.test(line) || /^\d+\s+[A-Za-zÀ-ỹ]{2,}/i.test(line)) {
        if (currentOptionsCount >= 2 || processedLines.length === 0) {
          isExplicitQ = true;
        }
      }
    }

    if (isExplicitQ) {
      currentOptionsCount = 0;
      seenLetters.clear();
      line = line.replace(/^(?:Câu|Bài|Question|Part)?\s*(\d+)[.):/\s-]\s*/i, "Câu $1: ");
      const prevLine = processedLines.length > 0 ? processedLines[processedLines.length - 1].trim() : "";
      if (prevLine.startsWith("[HINHANH:")) {
        processedLines.push(line);
      } else {
        processedLines.push(`\n${line}`);
      }
      continue;
    }

    // Nhận diện câu hỏi không đánh số:
    // 1. Câu kết thúc bằng ":?" (như "Các phương pháp tối ưu cơ bản:?")
    // 2. Câu trần có đuôi '?' xuất hiện khi câu trước đã có >= 2 đáp án A, B, C, D
    const isUnnumberedQ = line.endsWith("?") && (line.endsWith(":?") || currentOptionsCount >= 2) &&
      !/^(?:Câu|Bài|Question|Part|\d+|(?:\*|\+)?\s*[A-H][.):/])/i.test(line) && !ANSWER_PREFIX_TEST_REGEX.test(line);

    if (isUnnumberedQ) {
      currentOptionsCount = 0;
      seenLetters.clear();
      processedLines.push(`\nCâu: ${line}`);
      continue;
    }

    // Kiểm tra dòng đáp án A, B, C, D, E, F... (hỗ trợ a:2000, 50a:, b Công nghệ...)
    const optMatch = !isMethodCall ? line.match(/^(\*+|\+|\([xX]\)|\[[xX]\])?\s*(?:\d+[\.\/\-]?\s*)?([A-Ha-h])(?:[\.\)\:\/\-]|(?=\s+[A-ZÀ-Ỹa-zà-ỹ]))\s*(.*)$/) : null;
    if (optMatch) {
      const isStar = !!optMatch[1];
      const letter = optMatch[2].toUpperCase();
      const content = optMatch[3].trim();

      // Kiểm tra xem dòng này có thực sự là câu hỏi bị gán nhãn phương án không:
      const isActuallyQuestion = (content.endsWith("?") || content.endsWith(":?") || /\b(?:là gì|như thế nào|sự gì)\s*[\?\:]?$/i.test(content)) &&
                                 currentOptionsCount >= 4 && letter >= "E";

      if (isActuallyQuestion) {
        currentOptionsCount = 0;
        seenLetters.clear();
        processedLines.push(`\nCâu: ${content}`);
        continue;
      }

      // Nếu gặp lại 'A.' khi đã có từ 2 đáp án trở lên -> Chắc chắn bắt đầu câu hỏi mới
      if (letter === 'A' && currentOptionsCount >= 2) {
        currentOptionsCount = 0;
        seenLetters.clear();
        processedLines.push(`\nCâu:`);
      }

      let adjustedLetter = letter;
      if (currentOptionsCount === 0 && letter !== 'A') {
        adjustedLetter = String.fromCharCode(65 + currentOptionsCount);
      } else if (currentOptionsCount > 0) {
        const expectedLetter = String.fromCharCode(65 + currentOptionsCount);
        if (letter > expectedLetter && (letter.charCodeAt(0) - 65) >= 4) {
          adjustedLetter = expectedLetter;
        }
      }

      currentOptionsCount++;
      seenLetters.add(adjustedLetter);
      processedLines.push(`${isStar ? '*' : ''}${adjustedLetter}. ${content}`);
      continue;
    }

    processedLines.push(line);
  }

  // Giữ nguyên số thứ tự câu hỏi gốc nếu đã có, chỉ đánh số lại nếu thiếu số
  let result = processedLines.join("\n");
  let qNum = 1;
  result = result.replace(/^Câu(?:\s*(\d+))?\s*[:\.]/gim, (match, existingNum) => {
    if (existingNum) {
      qNum = parseInt(existingNum) + 1;
      return `Câu ${existingNum}:`;
    }
    return `Câu ${qNum++}:`;
  });

  return result.trim();
}

/**
 * Tách danh sách các dòng văn bản thành các khối câu hỏi độc lập,
 * xử lý chính xác vị trí của hình ảnh (hình ảnh nằm trước câu hỏi sẽ được gán cho câu hỏi đó)
 */
function splitIntoQuestionBlocks(lines) {
  const questionBlocks = [];
  let currentBlockLines = [];
  const isNumberedCodeOrList = /^\d+[\.\:\/]\s*(?:[a-zA-Z_]\w*\s*[\=\+\-\*\/\%]|(?:def|class|import|from|for|while|if|return|print|console)\b|.*[\[\{\}\]\(\)\=\+\-\*\/;])/i;
  const isMethodCall = /^[A-Za-z_]\w*\.[a-zA-Z_]\w*\s*\(/;

  function isLineQuestionStart(t) {
    if (!t) return false;
    if (isMethodCall.test(t)) return false;
    if (isNumberedCodeOrList.test(t)) return false;
    if (/^(?:Câu|Bài|Question|Part)\s*\d+[.):/\s-]/i.test(t)) return true;
    if (/^(?:Câu|Bài|Question)\s*[:\.]/i.test(t)) return true;
    if (t.endsWith(":?")) return true;
    const currentHasOptions = currentBlockLines.some(l => /^(\*|\+)?\s*[A-Fa-f][\.\)\:\/]\s*/.test(l.trim()));
    if (/^\d+[\.\:\/]\s*[A-Za-zÀ-ỹ]/i.test(t) || /^\d+\s+[A-Za-zÀ-ỹ]{2,}/i.test(t)) {
      return currentHasOptions || currentBlockLines.length === 0;
    }
    return false;
  }

  function hasSubsequentQuestionStart(startIndex) {
    for (let k = startIndex; k < lines.length; k++) {
      const t = lines[k].trim();
      if (!t || t.startsWith("[HINHANH:")) continue;
      if (isLineQuestionStart(t)) return true;
      return false;
    }
    return false;
  }

  function currentBlockHasOnlyImagesOrEmpty() {
    return currentBlockLines.every(l => {
      const t = l.trim();
      return !t || t.startsWith("[HINHANH:");
    });
  }

  function isValidQuestionCandidateBlock(blockLines) {
    if (!blockLines || blockLines.length === 0) return false;
    const hasOptions = blockLines.some(l => /^(\*|\+)?\s*[A-Fa-f][\.\)\:\/]\s*/.test(l.trim()));
    const firstLine = blockLines.find(l => l.trim().length > 0 && !l.startsWith("[HINHANH:")) || "";
    const trimmedFirst = firstLine.trim();
    return hasOptions || isLineQuestionStart(trimmedFirst);
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Dòng thẻ hình ảnh
    if (trimmed.startsWith("[HINHANH:")) {
      if (hasSubsequentQuestionStart(i + 1) && !currentBlockHasOnlyImagesOrEmpty() && currentBlockLines.length > 0) {
        if (isValidQuestionCandidateBlock(currentBlockLines)) {
          questionBlocks.push(currentBlockLines.join("\n"));
        }
        currentBlockLines = [];
      }
      currentBlockLines.push(line);
      continue;
    }

    if (isLineQuestionStart(trimmed)) {
      if (!currentBlockHasOnlyImagesOrEmpty() && currentBlockLines.length > 0) {
        if (isValidQuestionCandidateBlock(currentBlockLines)) {
          questionBlocks.push(currentBlockLines.join("\n"));
        }
        currentBlockLines = [];
      }
      currentBlockLines.push(line);
      continue;
    }

    currentBlockLines.push(line);
  }

  if (currentBlockLines.length > 0 && !currentBlockHasOnlyImagesOrEmpty()) {
    if (isValidQuestionCandidateBlock(currentBlockLines)) {
      questionBlocks.push(currentBlockLines.join("\n"));
    }
  }

  return questionBlocks;
}

/**
 * Phân tích văn bản trắc nghiệm thông minh:
 * Nhận diện dạng:
 * Câu 1: [Nội dung]
 * A. ...
 * *B. ... (Đáp án đúng)
 * C. ...
 * D. ...
 * Hoặc:
 * Đáp án: B / ĐA: B / Key: B
 * Giải thích: ...
 */
function parseRawQuestions(rawText, applyTitle = true) {
  const issues = [];
  const questionNumbers = [];
  if (!rawText || !rawText.trim()) {
    return { questions: [], questionNumbers, issues, totalCount: 0, validCount: 0, invalidCount: 0, skippedCount: 0 };
  }

  // 1. Tách và làm sạch tiêu đề mở đầu / watermark đề thi
  const { text, answers } = splitAnswerKeySection(rawText);
  const headerInfo = extractAndCleanExamHeader(text);
  if (applyTitle && headerInfo.title) {
    maybeApplyExtractedQuizTitle(headerInfo.title);
  }

  // 2. Tiền xử lý thông minh để sửa lỗi nhận diện
  const preprocessed = smartPreprocessExamText(headerInfo.text, applyTitle);

  const normalized = preprocessed
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .trim();

  // Tách các câu hỏi bằng thuật toán thông minh, đảm bảo hình ảnh nằm đúng câu
  const lines = normalized.split("\n");
  let candidateBlocks = splitIntoQuestionBlocks(lines);

  // Nếu không nhận diện được tiền tố "Câu X:", thử chia theo 2 dòng trống liên tiếp
  if (candidateBlocks.length <= 1) {
    const doubleNewlineBlocks = normalized.split(/\n\s*\n+/);
    if (doubleNewlineBlocks.length > 1) {
      candidateBlocks = doubleNewlineBlocks;
    }
  }

  const parsedQuestions = [];
  let validCount = 0;
  let invalidCount = 0;
  let skippedCount = 0;

  candidateBlocks.forEach((block, bIdx) => {
    const bLines = block.split("\n").map(l => l.trim()).filter(l => l.length > 0);
    const numbered = block.match(/^(?:Câu|Bài|Question|Part)\s*(\d+)[.:/\s]/im);
    const number = numbered ? Number(numbered[1]) : bIdx + 1;
    const report = (reason, title) => {
      const excerpt = title || bLines.find(line => !line.startsWith("[HINHANH:")) || "";
      issues.push({ number, blockIndex: bIdx, excerpt: excerpt.slice(0, 160), reason });
    };

    // Trích xuất hình ảnh nếu có trong khối câu hỏi (hỗ trợ cả data:image/... và token pdf_img_...)
    let questionImage = null;
    let questionImages = [];
    const imgMatches = [...block.matchAll(/\[HINHANH:([^\]]+)\]/gi)];
    if (imgMatches.length > 0) {
      questionImages = imgMatches.map(m => {
        const rawKey = m[1].trim();
        return pdfImageRegistry.get(rawKey) || rawKey;
      });
      questionImage = questionImages[0];
    }

    let questionText = "";
    const options = [];
    const marked = new Set();
    const answerTexts = [];
    let explanation = "";

    // Regex nhận diện các lựa chọn: A. / A) / A: / [A] / *A. / **A. / +A. / 50a: / a:2000 / b Công nghệ (cho phép \s*)
    const optionRegex = /^(\*+|\[x\]|\(x\)|\+)?\s*(?:\d+[\.\/\-]?\s*)?([A-Ha-h])(?:[\.\)\:\/\-]|(?=\s+[A-ZÀ-Ỹa-zà-ỹ]))\s*(.*)$/;
    // Regex nhận diện giải thích (hỗ trợ cả markdown **Lời giải:**, Lời giải chi tiết:, Hướng dẫn giải:...)
    const explanationRegex = /^[\*\#\-\–\—\>\s💡✍️⚡]*(?:Giải\s*thích(?:\s*chi\s*tiết)?|Lời\s*giải(?:\s*chi\s*tiết)?|Hướng\s*dẫn(?:\s*giải)?|Explanation)[\s\:\-\.\*]+(.*)$/i;

    let readingQuestion = true;
    let readingExplanation = false;
    let questionTitleFound = false;
    const multiLineQuestionExtra = [];
    const plainCandidateOptionLines = [];

    for (let i = 0; i < bLines.length; i++) {
      let line = bLines[i];

      // Bỏ qua dòng thẻ ảnh khi đọc văn bản câu hỏi
      if (line.startsWith("[HINHANH:")) {
        continue;
      }

      // Kiểm tra dòng giải thích
      const explMatch = line.match(explanationRegex);
      if (explMatch) {
        readingExplanation = true;
        readingQuestion = false;
        explanation = explMatch[1] || "";
        continue;
      }
      // Kiểm tra dòng đáp án (hỗ trợ DA: C, ĐA: C, Key: C, Đáp án: C, Ans: C, Chọn: C...)
      const answerText = line.match(/^(?:Đáp\s*án|Dap\s*an|Đ\/?A|D\/?A|Key|Ans(?:wer)?)\s*:\s*(.+)$/i);
      const answerValue = answerText?.[1].trim().toLowerCase();
      const ansMatch = line.match(ANSWER_LINE_REGEX);
      if (answerValue && !/^[a-h]$/.test(answerValue) && options.some(o => o.toLowerCase() === answerValue)) {
        answerTexts.push(answerValue);
        continue;
      }
      if (ansMatch) {
        readingQuestion = false;
        marked.add(ansMatch[1].toUpperCase().charCodeAt(0) - 65);
        if (/^\s*[,;/&+]\s*[A-H]\b/i.test(line.slice(ansMatch[0].length))) marked.add(-1);
        continue;
      }
      if (readingExplanation) {
        explanation += " " + line;
        continue;
      }
      if (answerValue) {
        answerTexts.push(answerValue);
        continue;
      }

      // Kiểm tra dòng lựa chọn A, B, C, D
      const optMatch = line.match(optionRegex);
      if (optMatch) {
        readingQuestion = false;
        const isStar = !!optMatch[1];
        let text = optMatch[3].trim();
        const optionIdx = options.length;

        // Tách Lời giải / Giải thích nếu nó bị dính cùng dòng với phương án lựa chọn
        const inlineExplMatch = text.match(/(?:[\.\;\-\–\—\s]+|\s*[\(\[\{]\s*)(?:Lời\s*giải|Giải\s*thích|Hướng\s*dẫn|Explanation)[\s\:\-\.]+([^\)\]\}]+)[\)\]\}]?$/i);
        if (inlineExplMatch) {
          if (!explanation) {
            explanation = inlineExplMatch[1].trim();
          }
          text = text.slice(0, inlineExplMatch.index).trim();
        }

        // Làm sạch đuôi (đúng) hoặc * nếu có trong nội dung
        if (isStar || /(?:\((?:đúng|dung)\)|\*)$/i.test(text)) marked.add(optionIdx);
        const cleanedText = text.replace(/\s*\((?:đúng|dung)\)$/i, "").replace(/\*$/, "").trim();
        options.push(cleanedText);
        continue;
      }

      // Nếu đang ở phần câu hỏi
      if (readingQuestion) {
        if (!questionTitleFound) {
          const stripped = line.replace(/^(?:Câu|Bài|Question)?\s*\d+[\.\:\/]\s*/i, "");
          questionText = stripped;
          questionTitleFound = true;
        } else {
          multiLineQuestionExtra.push(line);
          plainCandidateOptionLines.push(line);
        }
      }
    }

    // Nếu đã có các phương án lựa chọn chính thức (A, B, C, D), thì các dòng văn bản phụ trước đó chính là phần mô tả của câu hỏi (giữ nguyên ngắt dòng để hiển thị khối code đẹp mắt)!
    if (options.length >= 2 && multiLineQuestionExtra.length > 0) {
      questionText += "\n" + multiLineQuestionExtra.join("\n");
    }

    // TỰ ĐỘNG THÊM A, B, C, D NẾU CÂU HỎI CHƯA CÓ TIỀN TỐ LỰA CHỌN
    const isExplicitQuestionStart = questionTitleFound && (
      /^(?:Câu|Bài|Question|Part)\s*\d+/i.test(bLines[0]) ||
      /^\d+[\.\:\)]/.test(bLines[0]) ||
      bLines[0].trim().endsWith("?") ||
      bLines[0].trim().endsWith(":?")
    );

    if (isExplicitQuestionStart && options.length === 0 && plainCandidateOptionLines.length >= 2) {
      plainCandidateOptionLines.forEach((pLine, pIdx) => {
        let cleanOpt = pLine;
        const isStar = cleanOpt.startsWith("*") || cleanOpt.startsWith("+") || cleanOpt.includes("(đúng)");
        cleanOpt = cleanOpt.replace(/^[\*\+]\s*/, "");
        cleanOpt = stripOptionBullet(cleanOpt);
        cleanOpt = cleanOpt.replace(/\s*\((?:đúng|dung)\)$/i, "").trim();

        if (isStar) {
          marked.add(pIdx);
        }
        options.push(cleanOpt);
      });
    }

    // Làm sạch thẻ hình ảnh còn sót lại trong questionText
    questionText = questionText.replace(/\[HINHANH:[^\]]+\]/gi, "").trim();

    // Các nguồn có thể lặp cùng một đáp án, nhưng không được ghi đè đáp án khác.
    questionText = questionText.replace(new RegExp(EMBEDDED_ANSWER_REGEX.source, "gi"), (_, letter) => {
      marked.add(letter.toUpperCase().charCodeAt(0) - 65);
      return "";
    }).trim();
    for (const answer of answerTexts) {
      const matches = options.map((o, i) => o.toLowerCase() === answer ? i : -1).filter(i => i >= 0);
      if (!matches.length) marked.add(-1);
      matches.forEach(i => marked.add(i));
    }
    for (const letter of answers.get(number) || []) marked.add(letter.charCodeAt(0) - 65);

    if (questionText && options.length >= 2) {
      const correctIndex = marked.size === 1 ? [...marked][0] : -1;
      const isValid = correctIndex >= 0 && correctIndex < options.length;
      const empty = options.findIndex(option => !option.trim());
      if (isValid && empty === -1) {
        validCount++;
      } else {
        invalidCount++;
        if (empty !== -1) {
          report("Phương án " + String.fromCharCode(65 + empty) + " đang để trống.", questionText);
        } else if (marked.size > 1) {
          report("Đáp án mâu thuẫn. Chỉ giữ một đáp án đúng.", questionText);
        } else if (marked.size) {
          report("Đáp án không khớp với các phương án của câu này.", questionText);
        } else {
          report("Chưa có đáp án. Thêm dấu * trước phương án đúng.", questionText);
        }
      }

      questionNumbers.push(number);
      parsedQuestions.push({
        id: `q-${Date.now()}-${bIdx}`,
        text: questionText.trim(),
        image: questionImage,
        images: questionImages,
        options: options,
        correctIndex: isValid ? correctIndex : -1,
        hasConflictingAnswers: marked.size > 1,
        hasValidAnswer: isValid,
        explanation: explanation.trim()
      });
    } else {
      skippedCount++;
      report(!questionText ? "Thiếu nội dung câu hỏi."
        : options.length === 1 ? "Chỉ đọc được một phương án. Cần ít nhất hai."
        : "Chưa đọc được phương án. Kiểm tra các dòng A., B., …", questionText);
    }
  });

  if (!candidateBlocks.length) {
    skippedCount++;
    issues.push({ number: null, excerpt: rawText.trim().replace(/\[HINHANH:[^\]]+\]/gi, "").slice(0, 160),
      reason: "Chưa tách được câu hỏi. Bắt đầu mỗi câu bằng “Câu 1:”, “Câu 2:”, …" });
  }
  if (issues.length) locateParseIssues(text, candidateBlocks, issues);
  return {
    questions: parsedQuestions,
    questionNumbers,
    issues,
    totalCount: parsedQuestions.length,
    validCount: validCount,
    invalidCount: invalidCount,
    skippedCount
  };
}

// Match the headings in the original textarea, before whitespace, images and inline options
// were normalized. Walk in source order so repeated numbers still point to different lines.
function locateParseIssues(text, blocks, issues) {
  const prefix = /^(?:(?:Câu|Bài|Question|Part)\s*)?(\d+)[.):/\s-]\s*/i;
  const key = line => line.replace(/^(?:Câu|Bài|Question)\s*[:.]\s*/i, "").replace(/\s+/g, "").toLowerCase().slice(0, 40);
  const lines = [];
  let lineNumber = 0;
  for (const match of text.matchAll(/([^\r\n]*)(?:\r\n?|\n|$)/g)) {
    lineNumber++;
    const line = match[1].trim();
    if (!line || line.startsWith("[HINHANH:")) continue;
    const start = match.index + match[1].indexOf(line);
    const marker = line.match(prefix);
    lines.push({ start, end: start + line.length, lineNumber, number: marker ? Number(marker[1]) : null,
      key: key(line.slice(marker?.[0].length || 0)) });
  }
  const byBlock = new Map(issues.map(issue => [issue.blockIndex, issue]));
  let cursor = 0;
  for (const [index, block] of blocks.entries()) {
    const content = block.split("\n").map(line => line.trim()).filter(line => line && !line.startsWith("[HINHANH:"));
    const first = content[0] || "";
    const marker = first.match(prefix);
    const title = key(first.slice(marker?.[0].length || 0));
    const number = marker ? Number(marker[1]) : null;
    // A repeated A. can start a question with no heading. Its number was synthesized.
    const firstOption = !title && content[1] ? key(content[1]) : "";
    for (let i = cursor; i < lines.length; i++) {
      const source = lines[i];
      const sameNumber = number !== null && source.number === number;
      const sameTitle = title && source.key.startsWith(title) && (source.number === null || number === null);
      const missingHeading = firstOption && source.key === firstOption;
      if (!sameNumber && !sameTitle && !missingHeading) continue;
      cursor = i + 1;
      const issue = byBlock.get(index);
      if (issue) {
        issue.start = source.start;
        issue.end = source.end;
        issue.lineNumber = source.lineNumber;
      }
      break;
    }
  }
  if (!blocks.length && lines.length) {
    const { start, end, lineNumber } = lines[0];
    Object.assign(issues[0], { start, end, lineNumber });
  }
}

// Debounce helper for fast typing without lag
function debounce(func, wait) {
  let timeout;
  return function(...args) {
    clearTimeout(timeout);
    timeout = setTimeout(() => func.apply(this, args), wait);
  };
}

// Measure wrapped lines with the same font and width, without rewriting the draft or its undo history.
function jumpToParseIssue(textarea, issue) {
  const mirror = textarea.cloneNode(false);
  mirror.removeAttribute("id");
  mirror.setAttribute("aria-hidden", "true");
  mirror.tabIndex = -1;
  mirror.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;height:0;min-height:0;overflow:hidden;";
  const style = getComputedStyle(textarea);
  mirror.style.font = style.font;
  mirror.style.lineHeight = style.lineHeight;
  mirror.style.padding = style.padding;
  mirror.style.border = "none";
  mirror.style.width = textarea.clientWidth + "px";
  mirror.value = textarea.value.slice(0, issue.start) + " ";
  textarea.after(mirror);
  const offset = mirror.scrollHeight - parseFloat(style.lineHeight);
  mirror.remove();
  textarea.focus({ preventScroll: true });
  textarea.setSelectionRange(issue.start, issue.end);
  textarea.scrollTop = Math.max(0, offset - textarea.clientHeight * .25);
  textarea.scrollIntoView({ block: "center" });
}

function renderParseIssues(textarea, issues) {
  const panel = document.getElementById(textarea.id === "edit-quiz-raw-text" ? "edit-parse-issues" : "parse-issues");
  if (!panel) return;
  panel.hidden = !issues.length;
  panel.onclick = null;
  if (!issues.length) {
    panel.innerHTML = "";
    return;
  }
  const snapshot = textarea.value;
  const rows = issues.map((issue, index) => {
    const label = issue.number === null ? "Văn bản" : "Câu " + issue.number;
    const canJump = Number.isInteger(issue.start);
    const line = canJump ? `<small>Dòng ${issue.lineNumber}</small>` : "";
    const title = issue.excerpt ? `<strong>${escapeHtml(issue.excerpt)}</strong>` : "";
    const detail = `<span class="issue-index">${label}${line}</span>
      <span class="issue-detail">${title}<span>${escapeHtml(issue.reason)}</span></span>`;
    return canJump
      ? `<li><button type="button" class="parse-issue" data-issue="${index}">${detail}
          <span class="issue-jump">${glyph("edit")} Sửa</span></button></li>`
      : `<li><div class="parse-issue">${detail}</div></li>`;
  });
  panel.innerHTML = `<h3>Cần kiểm tra (${issues.length})</h3><ul>${rows.join("")}</ul>`;
  panel.onclick = event => {
    const row = event.target.closest("button[data-issue]");
    if (!row) return;
    if (snapshot !== textarea.value) {
      renderParseIssues(textarea, parseRawQuestions(textarea.value, false).issues);
      return;
    }
    jumpToParseIssue(textarea, issues[Number(row.dataset.issue)]);
  };
}

function showParseIssues(panelId) {
  const panel = document.getElementById(panelId);
  if (!panel || panel.hidden) return;
  const first = panel.querySelector?.("button[data-issue]");
  if (first) first.closest("ul").scrollTop = 0;
  first?.focus({ preventScroll: true });
  panel.scrollIntoView?.({ block: "nearest" });
}

// Live preview & status bar update for Smart Paste
function refreshSmartParsePreview(result) {
  const textarea = document.getElementById("smart-text-input");
  if (!textarea) return;
  result = result || parseRawQuestions(textarea.value);

  const totalEl = document.getElementById("parse-stat-total");
  const validEl = document.getElementById("parse-stat-valid");
  const invalidEl = document.getElementById("parse-stat-invalid");
  const invalidContainer = document.getElementById("parse-stat-invalid-container");

  if (totalEl) totalEl.textContent = result.totalCount + result.skippedCount;
  if (validEl) validEl.textContent = result.validCount;
  if (invalidEl) invalidEl.textContent = result.issues.length;

  if (invalidContainer) {
    invalidContainer.style.display = result.issues.length ? "flex" : "none";
  }
  renderParseIssues(textarea, result.issues);

  // Render preview questions
  const previewContainer = document.getElementById("parsed-preview-container");
  if (previewContainer && previewContainer.style.display !== "none") {
    renderParsedQuestionsList(result);
  }
}
const updateSmartParsePreview = debounce(() => refreshSmartParsePreview(), 250);

function renderParsedQuestionsList({ questions, questionNumbers }) {
  const container = document.getElementById("parsed-preview-container");
  if (!container) return;

  if (questions.length === 0) {
    container.innerHTML = `<p style="color: var(--text-muted); font-size: 0.875rem;">Chưa có câu hỏi nào được nhận diện.</p>`;
    return;
  }

  container.innerHTML = questions.map((q, idx) => {
    return `
      <div class="preview-question-card">
        <div class="preview-question-header">
          <strong>Câu ${questionNumbers[idx]}: ${escapeHtml(q.text)}</strong>
          ${q.hasValidAnswer 
            ? `<span class="badge badge-success">Đã có đáp án</span>` 
            : `<span class="badge badge-danger">${q.hasConflictingAnswers ? "Đáp án mâu thuẫn" : "Chưa có đáp án"}</span>`}
        </div>
        ${q.image ? `<div style="margin: 0.5rem 0;"><img src="${escapeHtml(q.image)}" alt="Hình ảnh câu hỏi" style="max-height: 140px; max-width: 100%; border-radius: 8px; border: 1px solid var(--border-subtle); display: block;" /></div>` : ''}
        <div class="preview-options-list">
          ${q.options.map((opt, optIdx) => {
            const isCorrect = optIdx === q.correctIndex;
            const letter = String.fromCharCode(65 + optIdx);
            return `
              <div class="preview-option-item ${isCorrect ? 'correct' : ''}">
                <strong>${letter}.</strong>
                <span>${escapeHtml(opt)}</span>
                ${isCorrect ? `<span style="margin-left: auto;">✔ Đáp án đúng</span>` : ''}
              </div>
            `;
          }).join("")}
        </div>
        ${q.explanation ? `<div style="margin-top: 0.5rem; font-size: 0.8rem; color: var(--text-muted);"><em>Giải thích: ${escapeHtml(q.explanation)}</em></div>` : ''}
      </div>
    `;
  }).join("");
}

// =============================================================================
// 8. CREATOR TABS & MANUAL BUILDER
// =============================================================================

let manualQuestionsList = [];
let manualTextSnapshot = null;

// Đặt lại toàn bộ dữ liệu Creator về trạng thái ban đầu sạch sẽ như lúc vừa tải trang
function resetCreatorForm() {
  const titleInput = document.getElementById("input-quiz-title");
  const catInput = document.getElementById("input-quiz-category");
  const timeInput = document.getElementById("input-quiz-time");
  const descInput = document.getElementById("input-quiz-desc");
  const textarea = document.getElementById("smart-text-input");

  if (titleInput) titleInput.value = "";
  if (catInput) catInput.value = "Chung";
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
  if (window.uploadedOcrImages) window.uploadedOcrImages = [];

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
  if (diffBadge) diffBadge.textContent = "0 câu đã sửa";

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
  if (btnToggleParsed) btnToggleParsed.textContent = "Xem chi tiết các câu đã phân tích";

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
 * Chuyển đổi danh sách câu hỏi dạng Object sang chuỗi văn bản định dạng NovaQuiz Smart Text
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
    const images = getQuestionImages(q);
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
 * Cập nhật giao diện Creator giữa 2 chế độ: Tạo Đề Mới hoặc Đang Chỉnh Sửa Đề
 */
function updateCreatorEditModeUI(isEditing, quiz = null) {
  const titleEl = document.getElementById("creator-main-title");
  const descEl = document.getElementById("creator-main-desc");
  const badgeEl = document.getElementById("creator-edit-badge");
  const saveBtnText = document.getElementById("btn-save-quiz-text");
  const saveStartBtnText = document.getElementById("btn-save-and-start-quiz-text");
  const saveCopyBtn = document.getElementById("btn-save-as-copy-quiz");

  if (isEditing && quiz) {
    if (titleEl) titleEl.textContent = "Chỉnh Sửa Bộ Đề Thi";
    if (descEl) descEl.textContent = `Đang chỉnh sửa bộ đề: "${quiz.title}". Bạn có thể sửa câu hỏi, đáp án, thêm/bớt câu hỏi hoặc cập nhật thời gian.`;
    if (badgeEl) {
      badgeEl.style.display = "inline-flex";
      badgeEl.textContent = `Đang sửa: ${quiz.title}`;
    }
    if (saveBtnText) saveBtnText.textContent = "Cập Nhật Bộ Đề";
    if (saveStartBtnText) saveStartBtnText.textContent = "Cập Nhật & Làm Bài";
    if (saveCopyBtn) saveCopyBtn.style.display = "inline-flex";
  } else {
    if (titleEl) titleEl.textContent = "Tạo đề mới";
    if (descEl) descEl.textContent = "Chọn cách nhập câu hỏi và điền thông tin đề thi.";
    if (badgeEl) badgeEl.style.display = "none";
    if (saveBtnText) saveBtnText.textContent = "Lưu vào thư viện";
    if (saveStartBtnText) saveStartBtnText.textContent = "Lưu và làm bài";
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
    showToast("Không tìm thấy bộ đề thi để chỉnh sửa!", "danger");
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

function getQuestionImages(question) {
  const sources = Array.isArray(question.images) && question.images.length
    ? question.images
    : (question.image ? [question.image] : []);
  return sources.filter(src => typeof src === "string" && src.trim());
}

function renderEditQuestionsList() {
  const container = document.getElementById("edit-questions-container");
  const badgeCount = document.getElementById("edit-quiz-badge-count");
  const summaryText = document.getElementById("edit-questions-summary-text");

  if (badgeCount) badgeCount.textContent = `${editQuizQuestionsList.length} câu hỏi`;
  if (summaryText) summaryText.textContent = `Danh sách các câu hỏi trong đề (${editQuizQuestionsList.length} câu):`;

  if (!container) return;

  if (editQuizQuestionsList.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 2.5rem 1rem; color: var(--text-muted); background: var(--bg-muted); border-radius: var(--radius-lg); border: 2px dashed var(--border-subtle);">
        <div style="font-size: 2rem; margin-bottom: 0.5rem;">✎</div>
        <p style="font-weight: 600; margin-bottom: 0.75rem;">Chưa có câu hỏi nào trong đề thi này.</p>
        <button type="button" class="btn btn-secondary btn-sm" onclick="addNewEditQuestion()">
          + Thêm câu hỏi đầu tiên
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
          <label class="edit-opt-radio-label" title="Chọn ${letter} là đáp án đúng">
            <input type="radio" name="edit-correct-${idx}" value="${optIdx}" ${isCorrect ? 'checked' : ''} onchange="setEditQuestionCorrect(${idx}, ${optIdx})">
            <span>${letter}.</span>
          </label>
          <input type="text" class="form-input edit-opt-input" value="${escapeHtml(opt || '')}" placeholder="Nội dung phương án ${letter}..." oninput="updateEditOptionText(${idx}, ${optIdx}, this.value)">
        </div>
      `;
    }).join("");

    const imageHtml = getQuestionImages(q).map((src, imageIdx) => `
      <div style="margin: 0.65rem 0; display: flex; align-items: center; gap: 0.75rem;">
        <img src="${escapeHtml(src)}" alt="Hình ${imageIdx + 1} của câu ${idx + 1}" style="max-height: 80px; max-width: 140px; border-radius: var(--radius-sm); border: 1px solid var(--border-subtle); object-fit: contain;">
        <button type="button" class="btn btn-outline-danger btn-xs" onclick="removeEditQuestionImage(${idx}, ${imageIdx})">Gỡ ảnh</button>
      </div>
    `).join("");

    return `
      <div class="edit-question-card" id="edit-q-card-${idx}">
        <div class="edit-q-header">
          <div class="edit-q-number">
            <span>Câu ${idx + 1}</span>
          </div>
          <div class="edit-q-actions">
            ${idx > 0 ? `<button type="button" class="btn btn-ghost btn-sm" style="padding: 0.25rem 0.45rem;" onclick="moveEditQuestion(${idx}, -1)" title="Di chuyển lên trên">${glyph("up")}</button>` : ''}
            ${idx < editQuizQuestionsList.length - 1 ? `<button type="button" class="btn btn-ghost btn-sm" style="padding: 0.25rem 0.45rem;" onclick="moveEditQuestion(${idx}, 1)" title="Di chuyển xuống dưới">${glyph("down")}</button>` : ''}
            <button type="button" class="btn btn-ghost btn-sm" style="padding: 0.25rem 0.45rem;" onclick="duplicateEditQuestion(${idx})" title="Nhân bản câu này">${glyph("copy")}</button>
            <button type="button" class="btn btn-ghost btn-sm" style="padding: 0.25rem 0.45rem; color: var(--danger);" onclick="deleteEditQuestion(${idx})" title="Xóa câu hỏi này">${glyph("trash")}</button>
          </div>
        </div>

        <div style="margin-bottom: 0.65rem;">
          <textarea class="form-textarea edit-q-text" rows="2" placeholder="Nhập câu hỏi tại đây..." oninput="updateEditQuestionText(${idx}, this.value)" style="font-weight: 600; font-size: 0.925rem;">${escapeHtml(q.text || '')}</textarea>
        </div>

        ${imageHtml}

        ${!hasValidQuizAnswer(q) ? `
          <p id="edit-answer-warning-${idx}" style="color: var(--danger); font-size: 0.875rem;">
            ${q.hasConflictingAnswers ? 'Câu này có nhiều đáp án khác nhau. ' : ''}Hãy chọn một đáp án đúng bên dưới.
          </p>` : ''}
        <div class="edit-options-grid">
          ${optionsHtml}
        </div>

        <div style="margin-top: 0.75rem;">
          <input type="text" class="form-input edit-expl-input" value="${escapeHtml(q.explanation || '')}" placeholder="Lời giải thích / Hướng dẫn giải (tùy chọn)..." oninput="updateEditExplanation(${idx}, this.value)" style="font-size: 0.85rem; color: var(--text-muted);">
        </div>
      </div>
    `;
  }).join("");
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
  showToast(`Đã xóa câu hỏi #${idx + 1}`, "info");
}

function duplicateEditQuestion(idx) {
  if (idx < 0 || idx >= editQuizQuestionsList.length) return;
  const clone = JSON.parse(JSON.stringify(editQuizQuestionsList[idx]));
  clone.id = `q-edit-${Date.now()}-${editQuizQuestionsList.length}`;
  editQuizQuestionsList.splice(idx + 1, 0, clone);
  renderEditQuestionsList();
  showToast(`Đã nhân bản câu hỏi #${idx + 1}`, "success");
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
  const question = editQuizQuestionsList[qIdx];
  if (!question) return;
  question.images = getQuestionImages(question).filter((_, idx) => idx !== imageIdx);
  question.image = question.images[0] || null;
  renderEditQuestionsList();
}

// Nút lưu và thao tác chuyển tab cùng đọc từ bản nháp đang hiển thị.
function readEditedQuestions() {
  if (editRawSnapshot === null) return editQuizQuestionsList;
  const textarea = document.getElementById("edit-quiz-raw-text");
  if (textarea && textarea.value === editRawSnapshot) return editQuizQuestionsList;
  if (!textarea || !textarea.value.trim()) {
    showToast("Nội dung văn bản đang trống!", "warning");
    return null;
  }
  const { questions, skippedCount, issues } = parseRawQuestions(textarea.value, false);
  renderParseIssues(textarea, issues);
  if (skippedCount) {
    showParseIssues("edit-parse-issues");
    showToast(`Có ${skippedCount} câu chưa đọc được. Hãy kiểm tra nội dung và các phương án trước khi cập nhật.`, "warning");
    return null;
  }
  if (!questions.length) {
    showToast("Không nhận diện được câu hỏi nào từ văn bản!", "warning");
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
    showToast(`Đã cập nhật ${editQuizQuestionsList.length} câu hỏi vào danh sách.`, "success");
  }
}

function saveEditedQuiz(saveAsCopy = false) {
  const titleInput = document.getElementById("edit-quiz-title");
  const catInput = document.getElementById("edit-quiz-category");
  const timeInput = document.getElementById("edit-quiz-time");
  const descInput = document.getElementById("edit-quiz-desc");

  const title = titleInput ? titleInput.value.trim() : "";
  if (!title) {
    showToast("Vui lòng nhập tên bộ đề thi!", "warning");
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
    showToast("Thời gian làm bài phải là số nguyên từ 1 đến 180 phút.", "warning");
    timeInput?.focus();
    return;
  }
  const description = descInput ? descInput.value.trim() : "";

  const quizIndex = AppState.quizzes.findIndex(q => String(q.id) === String(AppState.currentEditingQuizId));
  if (AppState.currentEditingQuizId == null || quizIndex === -1) {
    showToast("Không tìm thấy bộ đề thi gốc để cập nhật!", "danger");
    return;
  }

  const updatedAt = new Date().toISOString();
  const changes = { title, category, timeLimit, description, questions, updatedAt };
  const nextQuizzes = [...AppState.quizzes];
  if (saveAsCopy) {
    nextQuizzes.unshift({
      ...changes,
      id: `quiz-${Date.now()}-${nextQuizzes.length}`,
      title: `${title} (Bản sao)`,
      createdAt: updatedAt,
      isCustom: true
    });
  } else {
    nextQuizzes[quizIndex] = { ...nextQuizzes[quizIndex], ...changes };
  }
  if (!saveQuizzes(nextQuizzes)) return;
  renderDashboard();
  switchView("view-dashboard");
  showToast(saveAsCopy
    ? `Đã tạo bản sao "${nextQuizzes[0].title}".`
    : `Đã cập nhật "${title}" (${questions.length} câu).`, "success");
  playSound("complete");
}

function renderManualQuestions() {
  const container = document.getElementById("manual-questions-container");
  if (!container) return;

  if (manualQuestionsList.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 2rem; background: var(--bg-app); border-radius: var(--radius-md); border: 1px dashed var(--border-subtle);">
        <p style="color: var(--text-muted); margin-bottom: 0.75rem;">Chưa có câu hỏi thủ công nào. Bấm nút bên dưới để thêm câu hỏi đầu tiên!</p>
        <button class="btn btn-secondary btn-sm" onclick="addManualQuestion()">+ Thêm Câu Hỏi</button>
      </div>
    `;
    return;
  }

  container.innerHTML = manualQuestionsList.map((q, idx) => {
    return `
      <div class="preview-question-card" style="padding: 1.5rem;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
          <h4 style="font-size: 1rem; font-weight: 700; color: var(--primary);">Câu hỏi ${idx + 1}</h4>
          <div style="display: flex; gap: 0.4rem; align-items: center;">
            <button type="button" class="btn btn-ghost btn-sm" onclick="fixSpellingManualQuestion(${idx})" title="Sửa lỗi chính tả & dãn chữ cho câu này (Giữ nguyên đáp án)" style="color: var(--success); font-size: 0.8rem; padding: 0.25rem 0.5rem;">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
              Sửa chính tả
            </button>
            <button class="btn btn-ghost btn-sm" onclick="removeManualQuestion(${idx})" style="color: var(--danger);">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
              Xóa
            </button>
          </div>
        </div>

        ${q.image ? `
          <div style="margin-bottom: 0.85rem; display: flex; align-items: center; gap: 0.75rem; background: var(--bg-app); padding: 0.5rem; border-radius: var(--radius-sm); border: 1px solid var(--border-subtle);">
            <img src="${escapeHtml(q.image)}" style="max-height: 90px; max-width: 160px; object-fit: contain; border-radius: 4px;" alt="Hình ảnh câu hỏi">
            <div style="display: flex; flex-direction: column; gap: 0.25rem;">
              <span style="font-size: 0.8rem; color: var(--text-muted);">Hình ảnh đính kèm câu hỏi</span>
              <button type="button" class="btn btn-outline-danger btn-sm" onclick="removeManualQuestionImage(${idx})" style="padding: 0.2rem 0.5rem; font-size: 0.75rem;">Xóa ảnh</button>
            </div>
          </div>
        ` : ''}

        <div class="form-group" style="margin-bottom: 1rem;">
          <label class="form-label">Nội dung câu hỏi:</label>
          <input type="text" class="form-input" value="${escapeHtml(q.text)}" oninput="updateManualQuestionText(${idx}, this.value)" placeholder="Nhập câu hỏi...">
        </div>

        <div style="margin-bottom: 1rem;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.35rem;">
            <label class="form-label" style="margin-bottom: 0;">Các lựa chọn (Tích chọn đáp án ĐÚNG):</label>
            <button type="button" class="btn btn-ghost btn-sm" onclick="addManualOption(${idx})" style="font-size: 0.78rem; padding: 0.2rem 0.5rem; color: var(--primary);">
              + Thêm phương án
            </button>
          </div>
          <div style="display: flex; flex-direction: column; gap: 0.5rem; margin-top: 0.35rem;">
            ${q.options.map((opt, optIdx) => {
              const letter = String.fromCharCode(65 + optIdx);
              const isChecked = optIdx === q.correctIndex;
              return `
                <div style="display: flex; align-items: center; gap: 0.5rem;">
                  <input type="radio" name="manual-correct-${idx}" ${isChecked ? 'checked' : ''} onchange="setManualCorrect(${idx}, ${optIdx})" style="cursor: pointer; width: 18px; height: 18px;" title="Tích chọn làm đáp án đúng">
                  <strong style="width: 24px; text-align: center;">${letter}.</strong>
                  <input type="text" class="form-input" value="${escapeHtml(opt)}" oninput="updateManualOptionText(${idx}, ${optIdx}, this.value)" placeholder="Lựa chọn ${letter}..." style="flex: 1;">
                  ${q.options.length > 2 ? `
                    <button type="button" class="btn btn-ghost btn-sm" onclick="removeManualOption(${idx}, ${optIdx})" title="Xóa phương án này" style="color: var(--danger); padding: 0.25rem 0.4rem;">
                      ✕
                    </button>
                  ` : ''}
                </div>
              `;
            }).join("")}
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">Giải thích chi tiết (tùy chọn):</label>
          <input type="text" class="form-input" value="${escapeHtml(q.explanation || '')}" oninput="updateManualExplanation(${idx}, this.value)" placeholder="Giải thích vì sao đáp án này đúng...">
        </div>
      </div>
    `;
  }).join("");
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

function removeManualQuestionImage(qIdx) {
  if (manualQuestionsList[qIdx]) {
    manualQuestionsList[qIdx].image = null;
    manualQuestionsList[qIdx].images = [];
    renderManualQuestions();
    showToast(`Đã xóa hình ảnh của Câu hỏi ${qIdx + 1}`, "info");
  }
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
  showToast(`✓ Đã sửa chính tả cho Câu ${idx + 1} (Giữ nguyên đáp án)!`, "success");
}

function fixSpellingManualQuestionsAll() {
  if (manualQuestionsList.length === 0) {
    showToast("Chưa có câu hỏi nào để sửa chính tả!", "warning");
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
  showToast(`✓ Đã sửa sạch chính tả cho toàn bộ ${manualQuestionsList.length} câu hỏi (Giữ nguyên đáp án)!`, "success");
}

// =============================================================================
// AI FILTER, CLEANER & GEMINI ENHANCER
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

// =============================================================================
// GEMINI AI INTEGRATION - DYNAMIC MODEL DISCOVERY & QUIZ AUDITOR
// =============================================================================

// Danh sách model văn bản Gemini hiện hành (12/2026) dùng khi không gọi được Models API.
// gemini-4-hydrogen: model đa dụng khuyến nghị, có bậc miễn phí.
const GEMINI_FALLBACK_MODELS = [
  "gemini-4-hydrogen",
  "gemini-4-neon",
  "gemini-4-carbon",
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-pro-preview"
];

// Thứ tự ưu tiên model mới & phổ biến nhất
const GEMINI_NEWEST_PRIORITY = [...GEMINI_FALLBACK_MODELS];

// Loại bỏ các model không phải chat văn bản khỏi danh sách tự động (Live, TTS, ảnh, embedding, agent...)
const GEMINI_NON_CHAT_MODEL_PATTERN = /(live|tts|transcribe|embedding|imagen|veo|lyria|whisper|aqa|sound|robotics|computer-use|deep-research|antigravity|learnlm|medlm|nano-banana|omni|-audio|audio-|-image|decision)/i;

let activeGeminiModel = getSavedGeminiModel();
let activeDeepSeekModel = getSavedDeepSeekModel();
let discoveredGeminiModelsCache = [];
let discoveredDeepSeekModelsCache = [];

// Helper gọi fetch có Timeout để không bao giờ bị treo hoặc đứng yên giao diện
async function fetchWithTimeout(url, options = {}, timeoutMs = 28000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      ...options,
      signal: controller.signal
    });
    return resp;
  } catch (err) {
    if (err.name === "AbortError" || controller.signal.aborted) {
      throw new Error(`Yêu cầu mạng bị quá thời gian chờ (${Math.round(timeoutMs / 1000)}s) không nhận được phản hồi.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// Trích xuất văn bản câu trả lời sạch từ generateContent, bỏ hoàn toàn các khối suy nghĩ nội bộ (thought: true)
function extractTextFromGeminiResponse(data) {
  if (!data || !Array.isArray(data.candidates) || !data.candidates[0]) return "";
  const candidate = data.candidates[0];
  const parts = candidate.content?.parts || [];
  if (!Array.isArray(parts) || parts.length === 0) return "";

  const textParts = [];
  for (const part of parts) {
    if (!part || part.thought === true) continue;
    if (typeof part.text === "string" && part.text.length > 0) {
      textParts.push(part.text);
    }
  }
  return textParts.join("\n").trim();
}

// Nhãn hiển thị thân thiện cho từng model hiện hành
function getGeminiModelLabel(id, displayName) {
  const labels = {
    "gemini-4-hydrogen": "Gemini 4 Hydrogen (Mặc định · Miễn phí · Nhanh & đa năng)",
    "gemini-4-neon": "Gemini 4 Neon (Đỉnh cao trí tuệ · Trả phí)",
    "gemini-4-carbon": "Gemini 4 Carbon (Suy luận chuyên sâu · Trả phí)",
    "gemini-3.8-flash": "Gemini 3.8 Flash (Ổn định · Cân bằng)",
    "gemini-3.6-flash": "Gemini 3.6 Flash (Nhanh & linh hoạt)",
    "gemini-3.5-flash-lite": "Gemini 3.5 Flash-Lite (Siêu nhanh · Tiết kiệm)",
    "gemini-3.1-pro-preview": "Gemini 3.1 Pro (Preview · Suy luận sâu)"
  };
  if (labels[id]) return labels[id];
  if (id === GEMINI_DEFAULT_MODEL) return `${displayName || id} (Mặc định)`;
  return `${displayName || id}`;
}

function parseGeminiModelVersion(id) {
  const m = String(id || "").match(/^gemini-(\d+)(?:\.(\d+))?/i);
  if (!m) return [0, 0];
  return [parseInt(m[1], 10) || 0, parseInt(m[2] || "0", 10) || 0];
}

// Các mức thinkingLevel mà từng model hiện hành hỗ trợ (theo tài liệu Gemini API 12/2026)
function getGeminiAllowedThinkingLevels(modelId) {
  const id = normalizeGeminiModelId(modelId);
  if (/^gemini-4-(neon|hydrogen)/i.test(id)) return ["low", "medium", "high", "xhigh"];
  if (/^gemini-4/i.test(id)) return ["low", "medium", "high"]; // Carbon/Argon
  if (/^gemini-3\.8/i.test(id)) return ["low", "medium", "high"];
  if (/^gemini-3\.(6|7)/i.test(id)) return ["minimal", "low", "medium", "high"];
  if (/^gemini-3\.5-flash-lite/i.test(id)) return ["minimal", "low", "medium", "high"];
  if (/^gemini-3\.1-flash-lite/i.test(id)) return ["minimal", "low", "medium", "high"];
  if (/^gemini-3\.1-pro/i.test(id)) return ["low", "medium", "high"];
  if (/^gemini-3-flash-preview/i.test(id)) return ["minimal", "low", "medium", "high"];
  return ["low", "medium", "high"];
}

// Hạ thinkingLevel về mức gần nhất được hỗ trợ; trả về null nếu người dùng chọn "auto"
function clampGeminiThinkingLevel(modelId, level) {
  const requested = String(level || "").trim().toLowerCase();
  if (!requested || requested === "auto" || requested === "default") return null;
  const allowed = getGeminiAllowedThinkingLevels(modelId);
  if (allowed.includes(requested)) return requested;
  const order = ["minimal", "low", "medium", "high", "xhigh"];
  const reqIdx = order.indexOf(requested);
  if (reqIdx === -1) return null;
  let pick = null;
  for (const lv of allowed) {
    if (order.indexOf(lv) <= reqIdx) pick = lv;
  }
  return pick || allowed[0];
}

// Gemini 4 và Gemini 3.6+ bỏ qua/không khuyến khích temperature, topP, topK
function geminiModelSupportsSampling(modelId) {
  const id = normalizeGeminiModelId(modelId);
  if (/^gemini-4/i.test(id)) return false;
  if (/^gemini-3\.(6|7|8)/i.test(id)) return false;
  return true;
}

function buildGeminiGenerationConfig(modelId, options = {}) {
  const cfg = {};
  if (options.sampling !== false && typeof options.temperature === "number" && geminiModelSupportsSampling(modelId)) {
    cfg.temperature = options.temperature;
  }
  if (typeof options.maxOutputTokens === "number" && options.maxOutputTokens > 0) {
    cfg.maxOutputTokens = options.maxOutputTokens;
  }
  const thinkingLevel = clampGeminiThinkingLevel(modelId, options.thinkingLevel);
  if (thinkingLevel) cfg.thinkingConfig = { thinkingLevel };
  return cfg;
}

// Sinh các biến thể payload từ đầy đủ -> tối giản để tự động tương thích khi API từ chối tham số
function buildGeminiPayloadVariants(modelId, parts, options = {}) {
  const contents = [{ role: "user", parts }];
  const fullCfg = buildGeminiGenerationConfig(modelId, options);
  const variants = [];
  const push = (payload) => {
    const key = JSON.stringify(payload);
    if (!variants.some(v => v.key === key)) variants.push({ key, payload });
  };

  if (Object.keys(fullCfg).length > 0) push({ contents, generationConfig: fullCfg });
  if (fullCfg.thinkingConfig) {
    const noThinking = { ...fullCfg };
    delete noThinking.thinkingConfig;
    push({ contents, generationConfig: noThinking });
  }
  if (fullCfg.temperature !== undefined) {
    const noTemp = { ...fullCfg };
    delete noTemp.temperature;
    push({ contents, generationConfig: noTemp });
  }
  push({ contents });
  return variants.map(v => v.payload);
}

function extractGeminiErrorDetails(errJson, status) {
  const error = (errJson && errJson.error) || {};
  let retryDelay = "";
  if (Array.isArray(error.details)) {
    const retryInfo = error.details.find(d => d && typeof d["@type"] === "string" && d["@type"].includes("RetryInfo"));
    if (retryInfo && retryInfo.retryDelay) retryDelay = String(retryInfo.retryDelay);
  }
  return {
    message: error.message || `HTTP ${status}`,
    statusText: error.status || "",
    retryDelay
  };
}

function buildGeminiApiError(status, errJson, model, apiVer) {
  const info = extractGeminiErrorDetails(errJson, status);
  const raw = info.message;
  const lower = raw.toLowerCase();
  let reasonCode = "UNKNOWN";
  let friendly = raw;

  if (status === 400 && (lower.includes("api key not valid") || lower.includes("api_key_invalid") || lower.includes("api key expired"))) {
    reasonCode = "INVALID_KEY";
    friendly = `Mã API Key không hợp lệ hoặc đã bị thu hồi! Vui lòng kiểm tra lại Key tại aistudio.google.com (${raw}).`;
  } else if (status === 401 || status === 403) {
    reasonCode = "PERMISSION";
    friendly = `API Key không có quyền truy cập mô hình "${model}" (HTTP ${status}). Hãy kiểm tra Generative Language API đã được bật và Key còn hiệu lực. (${raw})`;
  } else if (status === 429) {
    reasonCode = "RATE_LIMIT";
    const waitHint = info.retryDelay
      ? ` Vui lòng thử lại sau ${info.retryDelay}.`
      : " Vui lòng đợi ít phút hoặc kiểm tra quota API của bạn!";
    friendly = `Mô hình "${model}" tạm thời chạm giới hạn yêu cầu (HTTP 429 Quota Exceeded / Rate Limit).${waitHint} (${raw})`;
  } else if (status === 404 || lower.includes("is not found") || lower.includes("not found") || lower.includes("no longer available")) {
    reasonCode = "MODEL_NOT_FOUND";
    friendly = `Không tìm thấy mô hình "${model}" trên Gemini API (${apiVer}). Mô hình có thể đã bị ngừng hoặc không khả dụng với Key này — hãy chọn mô hình khác trong danh sách. (${raw})`;
  } else if (status >= 500) {
    reasonCode = "SERVER";
    friendly = `Máy chủ Gemini API đang gặp sự cố (HTTP ${status}). Vui lòng thử lại sau ít phút. (${raw})`;
  }

  const err = new Error(friendly);
  err.gemini = {
    status,
    statusText: info.statusText,
    apiVersion: apiVer,
    model,
    reasonCode,
    rawMessage: raw,
    retryDelay: info.retryDelay
  };
  err.ai = err.gemini;
  return err;
}

function describeGeminiEmptyResponse(data) {
  const candidate = data && data.candidates && data.candidates[0];
  const finish = candidate && candidate.finishReason;
  const blockReason = data && data.promptFeedback && data.promptFeedback.blockReason;
  if (blockReason) return `nội dung bị chặn bởi bộ lọc an toàn (blockReason: ${blockReason})`;
  if (finish) return `mô hình kết thúc mà không trả về văn bản (finishReason: ${finish})`;
  return "phản hồi rỗng";
}

// Chỉ thử payload tối giản khi lỗi 400 đến từ tham số generationConfig không được hỗ trợ
function isGeminiParamRetriableError(apiError) {
  if (!apiError || !apiError.gemini || apiError.gemini.status !== 400) return false;
  if (apiError.gemini.reasonCode === "INVALID_KEY" || apiError.gemini.reasonCode === "MODEL_NOT_FOUND") return false;
  const raw = (apiError.gemini.rawMessage || "").toLowerCase();
  return /(thinking|temperature|max[_\s]?output|maxoutput|unknown name|invalid json payload|generationconfig|unsupported|not supported)/.test(raw);
}

// Hàm dùng chung: gửi generateContent tới Gemini API (v1 trước, v1beta dự phòng),
// xác thực bằng header x-goog-api-key và tự động thử payload tối giản nếu tham số không được hỗ trợ.
async function executeGeminiGenerateRequest(parts, cleanKey, options = {}) {
  const key = (cleanKey || "").trim();
  if (!key) throw new Error("Vui lòng nhập Google Gemini API Key!");

  const modelToUse = normalizeGeminiModelId(
    options.model || activeGeminiModel || getSavedGeminiModel() || GEMINI_DEFAULT_MODEL
  );
  const variants = buildGeminiPayloadVariants(modelToUse, parts, {
    temperature: options.temperature,
    maxOutputTokens: options.maxOutputTokens || GEMINI_DEFAULT_MAX_OUTPUT_TOKENS,
    thinkingLevel: options.thinkingLevel || getSavedGeminiThinkingLevel()
  });
  const timeoutMs = options.timeoutMs || 35000;
  let lastError = null;

  for (const apiVer of GEMINI_API_VERSIONS) {
    const url = `${GEMINI_API_BASE}/${apiVer}/models/${encodeURIComponent(modelToUse)}:generateContent`;
    for (const payload of variants) {
      let resp;
      try {
        resp = await fetchWithTimeout(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": key
          },
          body: JSON.stringify(payload)
        }, timeoutMs);
      } catch (netErr) {
        throw netErr instanceof Error ? netErr : new Error(String(netErr));
      }

      if (resp.ok) {
        const data = await resp.json().catch(() => null);
        const textOutput = extractTextFromGeminiResponse(data);
        if (textOutput || options.allowEmpty) {
          activeGeminiModel = modelToUse;
          setSavedGeminiModel(modelToUse);
          return textOutput;
        }
        const emptyErr = new Error(`Mô hình "${modelToUse}" không trả về nội dung: ${describeGeminiEmptyResponse(data)}.`);
        emptyErr.gemini = { status: resp.status, apiVersion: apiVer, model: modelToUse, reasonCode: "EMPTY_RESPONSE" };
        emptyErr.ai = emptyErr.gemini;
        throw emptyErr;
      }

      const errJson = await resp.json().catch(() => null);
      const apiError = buildGeminiApiError(resp.status, errJson, modelToUse, apiVer);
      lastError = apiError;

      if (resp.status === 404 || apiError.gemini.reasonCode === "MODEL_NOT_FOUND") {
        break; // thử API version khác
      }
      if (isGeminiParamRetriableError(apiError)) {
        continue; // thử biến thể payload gọn hơn (bỏ thinkingConfig / temperature / maxOutputTokens)
      }
      throw apiError;
    }
  }

  if (!lastError) {
    lastError = new Error(`Không thể kết nối đến mô hình Google Gemini "${modelToUse}". Vui lòng kiểm tra lại mạng hoặc API Key!`);
  }
  throw lastError;
}

// Tự động khám phá danh sách model Gemini thực tế được cấp phép qua Models API
async function discoverGeminiModels(apiKey) {
  const cleanKey = (apiKey || "").trim();
  if (!cleanKey) return [];
  let lastError = null;

  for (const apiVer of GEMINI_API_VERSIONS) {
    try {
      const rawModels = [];
      let pageToken = "";
      for (let page = 0; page < 5; page++) {
        const params = new URLSearchParams({ pageSize: "200" });
        if (pageToken) params.set("pageToken", pageToken);
        const resp = await fetchWithTimeout(`${GEMINI_API_BASE}/${apiVer}/models?${params.toString()}`, {
          headers: { "x-goog-api-key": cleanKey }
        }, 12000);
        if (!resp.ok) {
          const errJson = await resp.json().catch(() => null);
          throw buildGeminiApiError(resp.status, errJson, "(danh sách mô hình)", apiVer);
        }
        const data = await resp.json();
        rawModels.push(...(data.models || []));
        pageToken = data.nextPageToken || "";
        if (!pageToken) break;
      }

      const seenIds = new Set();
      const validModels = rawModels
        .filter(m => {
          if (!m || typeof m.name !== "string") return false;
          if (!Array.isArray(m.supportedGenerationMethods) || !m.supportedGenerationMethods.includes("generateContent")) {
            return false;
          }
          const id = m.name.replace(/^models\//, "");
          if (!/^gemini-/i.test(id)) return false;
          if (GEMINI_RETIRED_MODEL_REPLACEMENTS[id]) return false;
          if (GEMINI_NON_CHAT_MODEL_PATTERN.test(id)) return false;
          if (Array.isArray(m.responseModalities) && m.responseModalities.length > 0) {
            const mods = m.responseModalities.map(x => String(x).toUpperCase());
            if (!mods.includes("TEXT")) return false;
          }
          return true;
        })
        .map(m => {
          const id = m.name.replace(/^models\//, "");
          return { id, name: m.name, displayName: m.displayName || id };
        });

      const uniqueModels = validModels.filter(m => {
        if (seenIds.has(m.id)) return false;
        seenIds.add(m.id);
        return true;
      });

      uniqueModels.sort((a, b) => {
        const idxA = GEMINI_NEWEST_PRIORITY.indexOf(a.id);
        const idxB = GEMINI_NEWEST_PRIORITY.indexOf(b.id);
        if (idxA !== -1 || idxB !== -1) {
          if (idxA === -1) return 1;
          if (idxB === -1) return -1;
          return idxA - idxB;
        }
        const va = parseGeminiModelVersion(a.id);
        const vb = parseGeminiModelVersion(b.id);
        if (va[0] !== vb[0]) return vb[0] - va[0];
        if (va[1] !== vb[1]) return vb[1] - va[1];
        return a.id.localeCompare(b.id);
      });

      discoveredGeminiModelsCache = uniqueModels;
      return uniqueModels;
    } catch (e) {
      lastError = e;
      const reason = e && e.gemini && e.gemini.reasonCode;
      if (reason === "INVALID_KEY" || reason === "PERMISSION" || reason === "RATE_LIMIT") {
        throw e;
      }
      // Lỗi khác (vd endpoint không tồn tại ở phiên bản này) -> thử API version kế tiếp
    }
  }

  console.warn("Could not list Gemini models dynamically:", lastError && lastError.message);
  throw lastError || new Error("Không thể lấy danh sách mô hình Gemini.");
}

// =============================================================================
// DEEPSEEK API INTEGRATION (OpenAI-compatible Chat Completions)
// =============================================================================

function getDeepSeekModelLabel(id, displayName) {
  const labels = {
    "deepseek-flash": "DeepSeek Flash (Mặc định · V4.1 Flash · Hỗ trợ ảnh · Nhanh & tiết kiệm)",
    "deepseek-v4-pro": "DeepSeek V4 Pro (Suy luận mạnh · Không hỗ trợ ảnh)"
  };
  if (labels[id]) return labels[id];
  return `${displayName || id}`;
}

function deepSeekModelSupportsVision(modelId) {
  const id = normalizeDeepSeekModelId(modelId);
  // Theo tài liệu DeepSeek 12/2026: deepseek-flash hỗ trợ ảnh; deepseek-v4-pro không hỗ trợ.
  // Model tùy chọn khác: để API tự quyết định.
  if (id === "deepseek-v4-pro") return false;
  return true;
}

// Chuyển các part theo định dạng Gemini (text / inlineData) sang content của DeepSeek (OpenAI)
function convertGeminiPartsToDeepSeekContent(parts) {
  const content = [];
  (parts || []).forEach(part => {
    if (!part) return;
    if (typeof part.text === "string" && part.text.length > 0) {
      content.push({ type: "text", text: part.text });
      return;
    }
    const inline = part.inlineData || part.inline_data;
    if (inline && inline.data) {
      const mimeType = inline.mimeType || inline.mime_type || "image/jpeg";
      content.push({
        type: "image_url",
        image_url: { url: `data:${mimeType};base64,${inline.data}` }
      });
    }
  });
  if (content.length === 0) return "";
  if (content.length === 1 && content[0].type === "text") return content[0].text;
  return content;
}

// Quy đổi mức suy nghĩ chung -> tham số thinking/reasoning_effort của DeepSeek.
// DeepSeek chấp nhận: none (tắt), low, high, max. Các giá trị minimal/medium/xhigh được
// DeepSeek tự quy đổi; ở đây ta chuẩn hóa luôn cho rõ ràng.
function buildDeepSeekThinkingParams(level) {
  const raw = String(level || "").trim().toLowerCase();
  const mapped = ({ minimal: "low", medium: "high", xhigh: "high", ultra: "max", default: "auto" })[raw] || raw;
  if (!mapped || mapped === "auto") return {};
  if (mapped === "none") return { thinking: { type: "disabled" } };
  if (mapped === "low" || mapped === "high" || mapped === "max") {
    return { thinking: { type: "enabled" }, reasoning_effort: mapped };
  }
  return {};
}

function buildDeepSeekPayload(modelId, parts, options = {}) {
  const payload = {
    model: normalizeDeepSeekModelId(modelId),
    messages: [{ role: "user", content: convertGeminiPartsToDeepSeekContent(parts) }],
    stream: false,
    max_tokens: options.maxOutputTokens || GEMINI_DEFAULT_MAX_OUTPUT_TOKENS
  };
  const thinkingParams = buildDeepSeekThinkingParams(options.thinkingLevel || getSavedDeepSeekThinkingLevel());
  Object.assign(payload, thinkingParams);
  // DeepSeek bỏ qua temperature khi bật thinking => chỉ gửi khi đã tắt thinking
  const thinkingDisabled = !!(thinkingParams.thinking && thinkingParams.thinking.type === "disabled");
  if (thinkingDisabled && typeof options.temperature === "number") {
    payload.temperature = options.temperature;
  }
  return payload;
}

function buildDeepSeekApiError(status, errJson, model) {
  const error = (errJson && errJson.error) || {};
  const raw = (typeof error === "string" ? error : (error.message || (errJson && errJson.message))) || `HTTP ${status}`;
  const lower = raw.toLowerCase();
  let reasonCode = "UNKNOWN";
  let friendly = raw;
  let retryDelay = "";
  if (Array.isArray(error.details)) {
    const retryInfo = error.details.find(d => d && typeof d["@type"] === "string" && d["@type"].includes("RetryInfo"));
    if (retryInfo && retryInfo.retryDelay) retryDelay = String(retryInfo.retryDelay);
  }

  if (status === 401 || status === 403) {
    reasonCode = "INVALID_KEY";
    friendly = `API Key DeepSeek không hợp lệ hoặc đã bị thu hồi! Vui lòng kiểm tra lại Key tại platform.deepseek.com (${raw}).`;
  } else if (status === 402) {
    reasonCode = "NO_BALANCE";
    friendly = `Tài khoản DeepSeek không đủ số dư để gọi mô hình "${model}". Vui lòng nạp thêm tại platform.deepseek.com (${raw}).`;
  } else if (status === 429) {
    reasonCode = "RATE_LIMIT";
    friendly = `DeepSeek tạm thời chạm giới hạn tốc độ/yêu cầu (HTTP 429).${retryDelay ? ` Vui lòng thử lại sau ${retryDelay}.` : " Vui lòng đợi ít phút rồi thử lại!"} (${raw})`;
  } else if (status === 404 || lower.includes("model not found") || lower.includes("model not exist") ||
             (lower.includes("model") && (lower.includes("not exist") || lower.includes("not found")))) {
    reasonCode = "MODEL_NOT_FOUND";
    friendly = `Không tìm thấy mô hình DeepSeek "${model}". Hãy chọn lại mô hình trong danh sách. (${raw})`;
  } else if (status === 408 || status === 504 || lower.includes("timeout")) {
    reasonCode = "TIMEOUT";
    friendly = `Yêu cầu tới DeepSeek bị quá thời gian (HTTP ${status}). Vui lòng thử lại hoặc giảm lượng nội dung. (${raw})`;
  } else if (status === 503 || status >= 500) {
    reasonCode = "SERVER";
    friendly = `Máy chủ DeepSeek đang quá tải hoặc gặp sự cố (HTTP ${status}). Vui lòng thử lại sau ít phút. (${raw})`;
  } else if (status === 400 || status === 422) {
    reasonCode = "INVALID_REQUEST";
  }

  const err = new Error(friendly);
  const info = { status, provider: "deepseek", model, reasonCode, rawMessage: raw, retryDelay };
  err.deepseek = info;
  err.ai = info;
  return err;
}

function extractTextFromDeepSeekResponse(data) {
  if (!data || data.error) return "";
  const choice = Array.isArray(data.choices) ? data.choices[0] : null;
  const content = choice && choice.message && typeof choice.message.content === "string"
    ? choice.message.content
    : "";
  return content.trim();
}

function describeDeepSeekEmptyResponse(data) {
  if (data && data.error && data.error.message) return data.error.message;
  const choice = data && Array.isArray(data.choices) ? data.choices[0] : null;
  const finish = choice && choice.finish_reason;
  if (finish === "length") return "phản hồi bị cắt do đạt giới hạn max_tokens (finish_reason: length)";
  if (finish === "insufficient_system_resource") {
    return "máy chủ DeepSeek tạm thời không đủ tài nguyên (finish_reason: insufficient_system_resource)";
  }
  if (finish === "content_filter") return "nội dung bị bộ lọc an toàn chặn (finish_reason: content_filter)";
  if (finish) return `mô hình kết thúc không có nội dung (finish_reason: ${finish})`;
  return "phản hồi rỗng";
}

// Hàm dùng chung: gửi chat completions tới DeepSeek API.
async function executeDeepSeekChat(parts, cleanKey, options = {}) {
  const key = (cleanKey || "").trim();
  if (!key) throw new Error("Vui lòng nhập DeepSeek API Key!");

  const modelToUse = normalizeDeepSeekModelId(
    options.model || activeDeepSeekModel || getSavedDeepSeekModel() || DEEPSEEK_DEFAULT_MODEL
  );
  const payload = buildDeepSeekPayload(modelToUse, parts, {
    temperature: options.temperature,
    maxOutputTokens: options.maxOutputTokens || GEMINI_DEFAULT_MAX_OUTPUT_TOKENS,
    thinkingLevel: options.thinkingLevel || getSavedDeepSeekThinkingLevel()
  });
  const timeoutMs = options.timeoutMs || 60000;

  let resp;
  try {
    resp = await fetchWithTimeout(`${DEEPSEEK_API_BASE}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${key}`
      },
      body: JSON.stringify(payload)
    }, timeoutMs);
  } catch (netErr) {
    throw netErr instanceof Error ? netErr : new Error(String(netErr));
  }

  const data = await resp.json().catch(() => null);
  if (!resp.ok) {
    throw buildDeepSeekApiError(resp.status, data, modelToUse);
  }

  const textOutput = extractTextFromDeepSeekResponse(data);
  if (textOutput || options.allowEmpty) {
    activeDeepSeekModel = modelToUse;
    setSavedDeepSeekModel(modelToUse);
    return textOutput;
  }

  const reason = describeDeepSeekEmptyResponse(data);
  const emptyErr = new Error(`Mô hình DeepSeek "${modelToUse}" không trả về nội dung: ${reason}.`);
  const info = { status: resp.status, provider: "deepseek", model: modelToUse, reasonCode: "EMPTY_RESPONSE", rawMessage: reason };
  emptyErr.deepseek = info;
  emptyErr.ai = info;
  throw emptyErr;
}

// Khám phá danh sách model DeepSeek qua GET /models (có metadata modality/context)
async function discoverDeepSeekModels(apiKey) {
  const key = (apiKey || "").trim();
  if (!key) return [];

  const resp = await fetchWithTimeout(`${DEEPSEEK_API_BASE}/models`, {
    method: "GET",
    headers: { "Authorization": `Bearer ${key}` }
  }, 12000);
  const data = await resp.json().catch(() => null);
  if (!resp.ok) throw buildDeepSeekApiError(resp.status, data, "(danh sách mô hình)");

  const raw = Array.isArray(data && data.data) ? data.data : [];
  const seenIds = new Set();
  const models = raw
    .filter(m => m && typeof m.id === "string")
    .filter(m => {
      if (Array.isArray(m.output_modalities) && m.output_modalities.length > 0) {
        return m.output_modalities.map(x => String(x).toLowerCase()).includes("text");
      }
      return true;
    })
    .map(m => ({
      id: m.id,
      displayName: m.name || m.id,
      inputModalities: Array.isArray(m.input_modalities) ? m.input_modalities : [],
      contextWindow: m.context_window || null,
      maxOutputTokens: m.max_output_tokens || null
    }))
    .filter(m => {
      if (seenIds.has(m.id)) return false;
      seenIds.add(m.id);
      return true;
    });

  models.sort((a, b) => {
    const ia = DEEPSEEK_FALLBACK_MODELS.indexOf(a.id);
    const ib = DEEPSEEK_FALLBACK_MODELS.indexOf(b.id);
    if (ia !== -1 || ib !== -1) {
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    }
    return a.id.localeCompare(b.id);
  });

  discoveredDeepSeekModelsCache = models;
  return models;
}

// Cập nhật danh sách model trong dropdown theo nhà cung cấp đang chọn
function getProviderModelCache(provider) {
  return provider === "deepseek" ? discoveredDeepSeekModelsCache : discoveredGeminiModelsCache;
}

function populateProviderModelDropdown(provider, selectId, customInputId, customContainerId, modelsList, preferredModel) {
  const select = document.getElementById(selectId);
  if (!select) return;

  const p = provider === "deepseek" ? "deepseek" : "gemini";
  const defaultModel = getProviderDefaultModel(p);
  const normalise = (val) => normalizeProviderModelId(p, val);
  const currentVal = normalise(preferredModel || getSavedAiModel(p) || select.value);

  select.innerHTML = "";

  const defaultOpt = document.createElement("option");
  defaultOpt.value = defaultModel;
  defaultOpt.textContent = p === "deepseek"
    ? getDeepSeekModelLabel(defaultModel, defaultModel)
    : getGeminiModelLabel(defaultModel, "Gemini 4 Hydrogen");
  select.appendChild(defaultOpt);

  const cache = getProviderModelCache(p);
  const list = (modelsList && modelsList.length > 0)
    ? modelsList
    : (cache.length > 0 ? cache : getProviderFallbackModels(p).map(id => ({ id, displayName: id })));

  list.forEach(m => {
    if (!m || !m.id) return;
    if (m.id === defaultModel || m.id === "custom") return;
    const opt = document.createElement("option");
    opt.value = m.id;
    opt.textContent = p === "deepseek"
      ? getDeepSeekModelLabel(m.id, m.displayName)
      : getGeminiModelLabel(m.id, m.displayName);
    select.appendChild(opt);
  });

  const customOpt = document.createElement("option");
  customOpt.value = "custom";
  customOpt.textContent = "Nhập mã mô hình tùy chọn khác...";
  select.appendChild(customOpt);

  const customInput = document.getElementById(customInputId);
  const customContainer = document.getElementById(customContainerId);
  if (Array.from(select.options).some(o => o.value === currentVal)) {
    select.value = currentVal;
    if (customContainer) customContainer.style.display = "none";
  } else {
    select.value = "custom";
    if (customInput) customInput.value = currentVal;
    if (customContainer) customContainer.style.display = "block";
  }
}

function populateGeminiModelDropdown(modelsList, preferredModel) {
  populateProviderModelDropdown("gemini", "select-gemini-model", "input-custom-gemini-model", "container-custom-gemini-model", modelsList, preferredModel);
}

function populateDeepSeekModelDropdown(modelsList, preferredModel) {
  populateProviderModelDropdown("deepseek", "select-gemini-model", "input-custom-gemini-model", "container-custom-gemini-model", modelsList, preferredModel);
}

function populateAiModelDropdown(modelsList, preferredModel) {
  populateProviderModelDropdown(getActiveAiProvider(), "select-gemini-model", "input-custom-gemini-model", "container-custom-gemini-model", modelsList, preferredModel);
}

function populateGeneratorModelDropdown(provider, modelsList, preferredModel) {
  populateProviderModelDropdown(provider, "ai-gen-model-select", "ai-gen-custom-model-input", "ai-gen-custom-model-box", modelsList, preferredModel);
}

// Các lựa chọn thinkingLevel hiển thị theo từng nhà cung cấp
const AI_THINKING_OPTIONS = {
  gemini: [
    { value: "low", label: "Thấp (low) — Nhanh, tiết kiệm token (khuyến nghị cho trắc nghiệm)" },
    { value: "medium", label: "Trung bình (medium)" },
    { value: "high", label: "Cao (high) — Suy luận sâu hơn" },
    { value: "xhigh", label: "Tối đa (xhigh) — Chỉ Gemini 4 Hydrogen / Neon" },
    { value: "minimal", label: "Tối thiểu (minimal) — Dòng Flash/Lite 3.x" },
    { value: "auto", label: "Mặc định của mô hình" }
  ],
  deepseek: [
    { value: "low", label: "Thấp (low) — Suy nghĩ nhẹ, nhanh & tiết kiệm (khuyến nghị)" },
    { value: "high", label: "Cao (high) — Suy luận sâu (mặc định DeepSeek)" },
    { value: "max", label: "Tối đa (max) — Suy luận sâu nhất" },
    { value: "none", label: "Tắt suy nghĩ — Nhanh nhất & rẻ nhất" },
    { value: "auto", label: "Mặc định của mô hình" }
  ]
};

function refreshThinkingSelect(selectEl, provider) {
  if (!selectEl) return;
  const p = provider === "deepseek" ? "deepseek" : "gemini";
  const options = AI_THINKING_OPTIONS[p];
  selectEl.innerHTML = "";
  options.forEach(o => {
    const opt = document.createElement("option");
    opt.value = o.value;
    opt.textContent = o.label;
    selectEl.appendChild(opt);
  });
  const saved = getSavedAiThinkingLevel(p);
  selectEl.value = options.some(o => o.value === saved) ? saved : options[0].value;
}

function refreshThinkingSelectors(provider) {
  refreshThinkingSelect(document.getElementById("select-gemini-thinking"), provider);
  refreshThinkingSelect(document.getElementById("ai-gen-thinking-level"), provider);
}

// Đồng bộ toàn bộ giao diện AI theo nhà cung cấp (provider select, model, thinking, key, nhãn)
function refreshAiProviderUi(provider) {
  const p = provider === "deepseek" ? "deepseek" : "gemini";
  const providerLabel = getAiProviderLabel(p);

  ["select-ai-provider", "ai-gen-provider-select"].forEach(id => {
    const sel = document.getElementById(id);
    if (sel && Array.from(sel.options || []).some(o => o.value === p)) sel.value = p;
  });

  populateProviderModelDropdown(p, "select-gemini-model", "input-custom-gemini-model", "container-custom-gemini-model", null, getSavedAiModel(p));
  populateGeneratorModelDropdown(p, null, getSavedAiModel(p));
  refreshThinkingSelectors(p);

  ["input-gemini-api-key", "ai-gen-key-input"].forEach(id => {
    const input = document.getElementById(id);
    if (input) input.value = getSavedAiKey(p);
  });

  const genKeyContainer = document.getElementById("ai-gen-key-container");
  if (genKeyContainer) genKeyContainer.style.display = getSavedAiKey(p) ? "none" : "block";

  const mainBadge = document.getElementById("gemini-model-badge-info");
  if (mainBadge) mainBadge.textContent = `${providerLabel} · ${getSavedAiModel(p)}`;

  const genBadge = document.getElementById("ai-gen-model-badge");
  if (genBadge) genBadge.textContent = `${providerLabel} · ${getSavedAiModel(p)}`;

  const keyLabel = document.getElementById("ai-key-label-text");
  if (keyLabel) keyLabel.textContent = p === "deepseek" ? "DeepSeek API Key:" : "Google Gemini API Key:";
}

// Hàm kiểm tra API Key trực tiếp với Google AI, kiểm tra đúng mô hình người dùng đã chọn
async function testAiApiKey(apiKey) {
  const resultDiv = document.getElementById("gemini-key-test-result");
  const modelBadge = document.getElementById("gemini-model-badge-info");
  const selectModel = document.getElementById("select-gemini-model");
  if (!resultDiv) return;

  const provider = getActiveAiProvider();
  const providerLabel = getAiProviderLabel(provider);
  const isDeepSeek = provider === "deepseek";
  const normaliseModel = (val) => normalizeProviderModelId(provider, val);
  const fallbackList = getProviderFallbackModels(provider);
  const defaultModel = getProviderDefaultModel(provider);
  const keyPageName = isDeepSeek ? "DeepSeek Platform" : "Google AI Studio";
  const keyPageUrl = isDeepSeek ? "https://platform.deepseek.com/api_keys" : "https://aistudio.google.com/app/apikey";

  const cleanKey = (apiKey || "").trim();
  if (!cleanKey) {
    resultDiv.style.display = "block";
    resultDiv.style.background = "var(--danger-light)";
    resultDiv.style.color = "var(--danger)";
    resultDiv.innerHTML = `× Vui lòng dán ${providerLabel} API Key vào ô trước khi kiểm tra!`;
    return;
  }

  resultDiv.style.display = "block";
  resultDiv.style.background = "var(--bg-accent)";
  resultDiv.style.color = "var(--text-main)";
  resultDiv.innerHTML = `Đang kết nối ${providerLabel} để xác thực API Key & khám phá mô hình...`;

  try {
    let availableModels = [];
    try {
      availableModels = isDeepSeek
        ? await discoverDeepSeekModels(cleanKey)
        : await discoverGeminiModels(cleanKey);
    } catch (listErr) {
      const info = (listErr && (listErr.ai || listErr.deepseek || listErr.gemini)) || {};
      const reason = info.reasonCode;
      const errMsg = info.rawMessage || (listErr && listErr.message) || "";

      if (reason === "INVALID_KEY") {
        resultDiv.style.background = "var(--danger-light)";
        resultDiv.style.color = "var(--danger)";
        resultDiv.innerHTML = `× <strong>${providerLabel} API Key không hợp lệ!</strong><br><small>${escapeHtml(errMsg)}</small><br>→ Vui lòng tạo hoặc copy lại Key mới tại <a href="${keyPageUrl}" target="_blank" rel="noopener" style="text-decoration: underline; font-weight: 600;">${keyPageName}</a>.`;
        return;
      }
      if (reason === "PERMISSION") {
        resultDiv.style.background = "var(--danger-light)";
        resultDiv.style.color = "var(--danger)";
        resultDiv.innerHTML = `× <strong>API Key bị hạn chế quyền (HTTP ${info.status || 403}):</strong><br><small>${escapeHtml(errMsg)}</small><br>→ Hãy kiểm tra quyền/cài đặt của Key (đảm bảo đã bật Generative Language API với Gemini).`;
        return;
      }
      if (reason === "NO_BALANCE") {
        resultDiv.style.background = "var(--danger-light)";
        resultDiv.style.color = "var(--danger)";
        resultDiv.innerHTML = `× <strong>Tài khoản DeepSeek không đủ số dư!</strong><br><small>${escapeHtml(errMsg)}</small><br>→ Nạp thêm tại <a href="https://platform.deepseek.com/top_up" target="_blank" rel="noopener" style="text-decoration: underline; font-weight: 600;">DeepSeek Platform</a>.`;
        return;
      }
      if (reason === "RATE_LIMIT") {
        resultDiv.style.background = "var(--danger-light)";
        resultDiv.style.color = "var(--danger)";
        resultDiv.innerHTML = `⚠︎ <strong>Danh sách mô hình của ${providerLabel} tạm chạm giới hạn (HTTP 429):</strong><br><small>${escapeHtml(listErr.message)}</small>`;
        return;
      }
      if (reason === "SERVER" || reason === "TIMEOUT") {
        resultDiv.style.background = "var(--danger-light)";
        resultDiv.style.color = "var(--danger)";
        resultDiv.innerHTML = `⚠︎ <strong>Máy chủ ${providerLabel} tạm thời gặp sự cố:</strong><br><small>${escapeHtml(listErr.message)}</small>`;
        return;
      }
      availableModels = fallbackList.map(id => ({ id, displayName: id }));
    }

    if (!availableModels || availableModels.length === 0) {
      availableModels = fallbackList.map(id => ({ id, displayName: id }));
    }

    // Cập nhật dropdown mô hình cho cả modal chính & modal sinh đề
    if (isDeepSeek) populateDeepSeekModelDropdown(availableModels, getSavedAiModel(provider));
    else populateGeminiModelDropdown(availableModels, getSavedAiModel(provider));
    populateGeneratorModelDropdown(provider, availableModels);

    // Xác định mô hình người dùng đang chọn để kiểm tra (không tự ý đổi)
    let targetModel = selectModel ? selectModel.value : defaultModel;
    const customInput = document.getElementById("input-custom-gemini-model");
    if (targetModel === "custom" && customInput && customInput.value.trim()) {
      targetModel = customInput.value.trim();
    } else if (!targetModel || targetModel === "auto") {
      targetModel = getSavedAiModel(provider) || defaultModel;
    }
    targetModel = normaliseModel(targetModel);

    try {
      if (isDeepSeek) {
        await executeDeepSeekChat([{ text: "Xin chào" }], cleanKey, {
          model: targetModel,
          maxOutputTokens: 512,
          temperature: 0,
          thinkingLevel: getSavedDeepSeekThinkingLevel(),
          allowEmpty: true,
          timeoutMs: 30000
        });
        setSavedDeepSeekKey(cleanKey);
        activeDeepSeekModel = targetModel;
      } else {
        await executeGeminiGenerateRequest([{ text: "Xin chào" }], cleanKey, {
          model: targetModel,
          maxOutputTokens: 2048,
          temperature: 0,
          thinkingLevel: getSavedGeminiThinkingLevel(),
          allowEmpty: true,
          timeoutMs: 15000
        });
        setSavedGeminiKey(cleanKey);
        activeGeminiModel = targetModel;
      }

      if (modelBadge) modelBadge.textContent = `Đang kết nối: ${targetModel}`;
      const genKeyContainer = document.getElementById("ai-gen-key-container");
      if (genKeyContainer) genKeyContainer.style.display = "none";
      const savedThinking = getSavedAiThinkingLevel(provider);
      resultDiv.style.background = "var(--success-light)";
      resultDiv.style.color = "var(--success)";
      resultDiv.innerHTML = `✓ <strong>API Key & mô hình hoạt động xuất sắc!</strong><br>Đã kết nối thành công nhà cung cấp <strong>${providerLabel}</strong> với mô hình: <code style="font-weight: 700; font-size: 0.95rem;">${escapeHtml(targetModel)}</code>.<br><small>Mức suy nghĩ đang đặt: <strong>${savedThinking === "auto" ? "mặc định của mô hình" : escapeHtml(savedThinking)}</strong>. Hệ thống giữ cố định mô hình đã chọn, sẵn sàng giải đề, rà soát và sinh đề thi!</small>`;
      showToast(`Đã kết nối thành công ${providerLabel} — mô hình: ${targetModel}!`, "success");
      return;
    } catch (testErr) {
      const g = (testErr && (testErr.ai || testErr.deepseek || testErr.gemini)) || {};
      const errMsg = g.rawMessage || (testErr && testErr.message) || "Lỗi không xác định";

      if (g.reasonCode === "INVALID_KEY") {
        resultDiv.style.background = "var(--danger-light)";
        resultDiv.style.color = "var(--danger)";
        resultDiv.innerHTML = `× <strong>${providerLabel} API Key không hợp lệ!</strong><br><small>${escapeHtml(errMsg)}</small><br>→ Vui lòng tạo hoặc copy lại Key mới tại ${keyPageName}.`;
        return;
      }
      if (g.reasonCode === "NO_BALANCE") {
        resultDiv.style.background = "var(--danger-light)";
        resultDiv.style.color = "var(--danger)";
        resultDiv.innerHTML = `× <strong>Tài khoản DeepSeek không đủ số dư!</strong><br><small>${escapeHtml(errMsg)}</small><br>→ Nạp thêm tại <a href="https://platform.deepseek.com/top_up" target="_blank" rel="noopener" style="text-decoration: underline; font-weight: 600;">DeepSeek Platform</a>.`;
        return;
      }
      if (g.reasonCode === "PERMISSION") {
        resultDiv.style.background = "var(--danger-light)";
        resultDiv.style.color = "var(--danger)";
        resultDiv.innerHTML = `× <strong>API Key bị hạn chế quyền (${g.status || 403}):</strong><br><small>${escapeHtml(errMsg)}</small><br>→ Hãy kiểm tra quyền/cài đặt của Key (đảm bảo đã bật Generative Language API với Gemini).`;
        return;
      }
      if (g.reasonCode === "RATE_LIMIT") {
        resultDiv.style.background = "var(--danger-light)";
        resultDiv.style.color = "var(--danger)";
        resultDiv.innerHTML = `⚠︎ <strong>Mô hình <code>${escapeHtml(targetModel)}</code> (${providerLabel}) đã chạm giới hạn (HTTP 429 Rate Limit / Quota Exceeded)!</strong><br><small>${escapeHtml(errMsg)}<br>Hệ thống <strong>giữ nguyên</strong> mô hình bạn chọn (không tự ý đổi). Bạn có thể đợi một chút rồi thử lại hoặc tự chọn mô hình khác trong danh sách.</small>`;
        showToast(`Mô hình ${targetModel} đã chạm giới hạn (HTTP 429)!`, "warning");
        return;
      }
      if (g.reasonCode === "SERVER") {
        resultDiv.style.background = "var(--danger-light)";
        resultDiv.style.color = "var(--danger)";
        resultDiv.innerHTML = `⚠︎ <strong>Máy chủ ${providerLabel} tạm thời quá tải hoặc gặp sự cố (HTTP ${g.status || 503}).</strong><br><small>${escapeHtml(errMsg)}<br>Đây là lỗi tạm thời phía nhà cung cấp, không phải do API Key. Hãy thử lại sau ít phút hoặc chọn mô hình/nhà cung cấp khác trong danh sách.</small>`;
        showToast(`Máy chủ ${providerLabel} đang quá tải — vui lòng thử lại sau!`, "warning");
        return;
      }

      resultDiv.style.background = "var(--danger-light)";
      resultDiv.style.color = "var(--danger)";
      resultDiv.innerHTML = `× <strong>Lỗi kết nối mô hình <code>${escapeHtml(targetModel)}</code> (${providerLabel}):</strong> ${escapeHtml(errMsg)}.<br><small>${g.reasonCode === "MODEL_NOT_FOUND" ? "Mô hình không khả dụng với API Key này — hãy chọn mô hình khác trong danh sách." : "Hệ thống không tự ý đổi mô hình. Vui lòng kiểm tra lại quyền truy cập hoặc đổi mô hình khác trong danh sách."}</small>`;
      showToast(`Lỗi mô hình ${targetModel}: ${errMsg}`, "danger");
    }
  } catch (netErr) {
    resultDiv.style.background = "var(--danger-light)";
    resultDiv.style.color = "var(--danger)";
    resultDiv.innerHTML = `× Lỗi mạng hoặc CORS kết nối: ${escapeHtml(netErr.message)}. Vui lòng kiểm tra đường truyền Internet.`;
  }
}

// Giữ tên cũ để tương thích với các nơi đang gọi testGeminiApiKey
function testGeminiApiKey(apiKey) {
  return testAiApiKey(apiKey);
}

// Thực hiện một lệnh gọi sinh nội dung đơn lẻ tới AI đang chọn (Google Gemini hoặc DeepSeek),
// giữ cố định mô hình đã chọn, không tự ý đổi mô hình.
async function executeSingleGeminiRequest(promptText, cleanKey, onProgress = null) {
  if (getActiveAiProvider() === "deepseek") {
    const modelToUse = normalizeDeepSeekModelId(activeDeepSeekModel || getSavedDeepSeekModel() || DEEPSEEK_DEFAULT_MODEL);
    if (onProgress) onProgress(`Đang gửi yêu cầu tới DeepSeek (${modelToUse})...`);
    return await executeDeepSeekChat([{ text: promptText }], cleanKey, {
      model: modelToUse,
      temperature: 0.25,
      maxOutputTokens: GEMINI_DEFAULT_MAX_OUTPUT_TOKENS,
      thinkingLevel: getSavedDeepSeekThinkingLevel(),
      timeoutMs: 90000
    });
  }

  const modelToUse = normalizeGeminiModelId(activeGeminiModel || getSavedGeminiModel() || GEMINI_DEFAULT_MODEL);
  if (onProgress) onProgress(`Đang gửi yêu cầu tới mô hình Google AI (${modelToUse})...`);

  return await executeGeminiGenerateRequest([{ text: promptText }], cleanKey, {
    model: modelToUse,
    temperature: 0.25,
    maxOutputTokens: GEMINI_DEFAULT_MAX_OUTPUT_TOKENS,
    thinkingLevel: getSavedGeminiThinkingLevel(),
    timeoutMs: 35000
  });
}

// Thực hiện một lệnh gọi đa phương tiện Multimodal (văn bản + nhiều hình ảnh) tới AI đang chọn
async function executeGeminiMultimodalRequest(parts, cleanKey, onProgress = null) {
  if (getActiveAiProvider() === "deepseek") {
    const modelToUse = normalizeDeepSeekModelId(activeDeepSeekModel || getSavedDeepSeekModel() || DEEPSEEK_DEFAULT_MODEL);
    if (!deepSeekModelSupportsVision(modelToUse)) {
      throw new Error(`Mô hình DeepSeek "${modelToUse}" không hỗ trợ đọc ảnh. Vui lòng chọn model "deepseek-flash" để dùng tính năng OCR/Vision.`);
    }
    if (onProgress) onProgress(`DeepSeek Vision (${modelToUse}) đang đọc & xử lý ảnh...`);
    return await executeDeepSeekChat(parts, cleanKey, {
      model: modelToUse,
      temperature: 0.1,
      maxOutputTokens: GEMINI_DEFAULT_MAX_OUTPUT_TOKENS,
      thinkingLevel: getSavedDeepSeekThinkingLevel(),
      timeoutMs: 120000
    });
  }

  const modelToUse = normalizeGeminiModelId(activeGeminiModel || getSavedGeminiModel() || GEMINI_DEFAULT_MODEL);
  if (onProgress) onProgress(`AI Vision đang đọc & xử lý ảnh qua mô hình ${modelToUse}...`);

  return await executeGeminiGenerateRequest(parts, cleanKey, {
    model: modelToUse,
    temperature: 0.1,
    maxOutputTokens: GEMINI_DEFAULT_MAX_OUTPUT_TOKENS,
    thinkingLevel: getSavedGeminiThinkingLevel(),
    timeoutMs: 50000
  });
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

function openGeminiKeyModal() {
  const modal = document.getElementById("modal-ai-gemini");
  const input = document.getElementById("input-gemini-api-key");
  const provider = getActiveAiProvider();
  if (input) input.value = getSavedAiKey(provider);
  refreshAiProviderUi(provider);
  if (modal) modal.classList.add("open");
}

// =============================================================================
// 8B. MULTI-IMAGE AI OCR ENGINE (NHẬN DIỆN ĐỀ THI NHIỀU ẢNH QUA GEMINI VISION)
// =============================================================================

function setupAiImageOcr() {
  const fileInput = document.getElementById("input-ai-ocr-files");
  const dropzone = document.getElementById("ocr-dropzone");
  const btnTrigger = document.getElementById("btn-trigger-ocr-file-select");
  const btnAddMore = document.getElementById("btn-ocr-add-more");
  const btnClearAll = document.getElementById("btn-ocr-clear-all");
  const btnKey = document.getElementById("btn-ocr-config-key");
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

  if (btnKey) {
    btnKey.addEventListener("click", openGeminiKeyModal);
  }

  if (btnClearAll) {
    btnClearAll.addEventListener("click", () => {
      AppState.ocrImages = [];
      renderOcrThumbnails();
      if (fileInput) fileInput.value = "";
      showToast("Đã xóa danh sách ảnh đã chọn", "info");
    });
  }

  if (btnRun) {
    btnRun.addEventListener("click", runAiImageOcr);
  }

  async function handleOcrFiles(files) {
    if (!files || files.length === 0) return;
    const validFiles = Array.from(files).filter(f => f.type.startsWith("image/") || /\.(png|jpe?g|webp|bmp)$/i.test(f.name));
    if (validFiles.length === 0) {
      showToast("Vui lòng chọn tệp hình ảnh hợp lệ (PNG, JPG, WEBP)!", "warning");
      return;
    }

    showToast(`Đang xử lý và tối ưu ${validFiles.length} ảnh đề thi...`, "info");

    for (const f of validFiles) {
      try {
        const item = await resizeImageIfNeeded(f, 2048, 0.85);
        item.name = f.name;
        item.size = f.size;
        AppState.ocrImages.push(item);
      } catch (err) {
        console.error("Error loading image file", f.name, err);
      }
    }

    renderOcrThumbnails();
    showToast(`Đã nạp thành công ảnh (Tổng cộng: ${AppState.ocrImages.length} ảnh)`, "success");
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
        <img src="${img.dataUrl}" alt="Trang ${idx + 1}" />
        <span class="ocr-thumb-badge">Trang ${idx + 1}</span>
        <button type="button" class="ocr-thumb-btn-remove" onclick="removeOcrImage(${idx})" title="Xóa ảnh này">×</button>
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
    AppState.ocrImages.splice(index, 1);
    renderOcrThumbnails();
  }
}

async function runAiImageOcr() {
  const apiKey = getSavedAiKey();
  if (!apiKey) {
    showToast(`Vui lòng nhập API Key ${getAiProviderLabel()} (hoặc đổi nhà cung cấp AI) để sử dụng tính năng nhận diện ảnh!`, "warning");
    openGeminiKeyModal();
    return;
  }

  if (!AppState.ocrImages || AppState.ocrImages.length === 0) {
    showToast("Vui lòng chọn hoặc kéo thả ít nhất 1 ảnh đề thi!", "warning");
    return;
  }

  const btnRun = document.getElementById("btn-run-ai-ocr");
  const origBtnHtml = btnRun ? btnRun.innerHTML : "";
  if (btnRun) {
    btnRun.disabled = true;
    btnRun.innerHTML = `<span class="spinner" style="display:inline-block; width:18px; height:18px; border:2px solid currentColor; border-top-color:transparent; border-radius:50%; animation:spin 0.8s linear infinite; margin-right:8px; vertical-align:middle;"></span> AI đang đọc & xử lý ${AppState.ocrImages.length} ảnh đề thi...`;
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
        text: `\n\n--- [HÌNH ẢNH TRANG ĐỀ THI SỐ ${i + 1} TRÊN TỔNG SỐ ${AppState.ocrImages.length} TRANG] ---`
      });
      parts.push({
        inlineData: {
          mimeType: imgItem.mimeType || "image/jpeg",
          data: imgItem.base64
        }
      });
    }

    const extractedText = await executeGeminiMultimodalRequest(parts, apiKey.trim(), (statusMsg) => {
      if (btnRun) {
        btnRun.innerHTML = `<span class="spinner" style="display:inline-block; width:18px; height:18px; border:2px solid currentColor; border-top-color:transparent; border-radius:50%; animation:spin 0.8s linear infinite; margin-right:8px; vertical-align:middle;"></span> ${statusMsg}`;
      }
    });
    if (!extractedText || !extractedText.trim()) {
      throw new Error("AI không nhận diện được nội dung từ các ảnh đã tải. Vui lòng kiểm tra lại độ rõ nét của ảnh!");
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
    if (titleInput && (!titleInput.value || titleInput.value.trim() === "Đề thi mới" || titleInput.value.includes("Đề thi quét"))) {
      titleInput.value = `Đề thi quét ảnh AI (${AppState.ocrImages.length} trang) - ${new Date().toLocaleDateString("vi-VN")}`;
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
    showToast(`Nhận diện thành công ${count} câu hỏi từ ${AppState.ocrImages.length} ảnh đề thi!`, "success");

  } catch (err) {
    console.error("[NovaQuiz AI OCR Error]", err);
    showToast(`Lỗi nhận diện ảnh: ${err.message}`, "danger");
  } finally {
    if (btnRun) {
      btnRun.disabled = false;
      btnRun.innerHTML = origBtnHtml;
    }
  }
}

// Hàm xử lý văn bản đề thi với Google Gemini, hỗ trợ soát lỗi, giải đề, và xử lý chia đợt thông minh cho đề dài
async function callGeminiAiEnhancer(rawText, apiKey, taskType = "audit-correct") {
  if (!apiKey || !apiKey.trim()) {
    throw new Error("Vui lòng nhập API Key của nhà cung cấp AI đang chọn!");
  }

  const cleanKey = apiKey.trim();
  const loadingTitle = document.getElementById("ai-loading-title");
  const loadingSub = document.getElementById("ai-loading-sub");

  // Nếu là task gọi tùy biến từ AI Tutor
  if (taskType === "tutor-custom") {
    return await executeSingleGeminiRequest(rawText, cleanKey, (statusMsg) => {
      const badge = document.getElementById("ai-tutor-model-badge");
      if (badge) badge.textContent = statusMsg;
    });
  }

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
   - Gỡ bỏ hoàn toàn mọi watermark rác lẫn vào câu chữ (như EDUQUIZ, QUIZLET, AZOTA, UIZ, số trang...).
   - Sửa các lỗi lặp từ/lặp tiêu đề (vd: "Kiểu String là:Kiểu String là:" -> "Kiểu String là:").
   - Chuẩn hóa khoảng trắng, dấu câu (., ?, :, !) sát chữ phía trước và cách chữ phía sau đúng chuẩn ngữ pháp tiếng Việt.
   - Chuẩn hóa cú pháp code nếu có dòng code bị lỗi ngắt dòng ngoặc kép do copy-paste.
3. BẢO TOÀN THẺ HÌNH ẢNH:
   - Giữ nguyên các thẻ [HINHANH_GOC_0], [HINHANH_GOC_1]... đúng vị trí.
4. ĐỊNH DẠNG ĐẦU RA (NovaQuiz):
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
4. ĐỊNH DẠNG ĐẦU RA (NovaQuiz):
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
Xuất định dạng chuẩn NovaQuiz:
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
    enhancedOutput = await executeSingleGeminiRequest(fullPrompt, cleanKey, (statusMsg) => {
      if (loadingSub) loadingSub.textContent = statusMsg;
    });
  } else {
    // Với đề thi dài (ví dụ 30, 50, 100 câu), xử lý chia đợt 12 câu để bảo toàn chất lượng và tránh quá tải token
    const batchSize = 12;
    const totalBatches = Math.ceil(blocks.length / batchSize);
    const enhancedChunks = [];

    for (let b = 0; b < totalBatches; b++) {
      const chunkBlocks = blocks.slice(b * batchSize, (b + 1) * batchSize);
      const chunkText = chunkBlocks.join("\n\n");
      const progressMsg = `Đang xử lý đợt ${b + 1}/${totalBatches} (Câu ${b * batchSize + 1} - ${Math.min((b + 1) * batchSize, blocks.length)})...`;

      if (loadingTitle) loadingTitle.textContent = "AI đang rà soát & giải đề thi...";
      if (loadingSub) loadingSub.textContent = progressMsg;

      const chunkPrompt = `${promptInstruction}\n\nNỘI DUNG ĐỀ THI (ĐỢT ${b + 1}/${totalBatches}):\n${chunkText}`;
      const resultChunk = await executeSingleGeminiRequest(chunkPrompt, cleanKey, (statusMsg) => {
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
      changeReason = newQ.hasConflictingAnswers ? "Có nhiều đáp án mâu thuẫn" : "Chưa có đáp án hợp lệ";
    }
    else if (oldHasValid && oldLetter !== newLetter) {
      isChanged = true;
      changeType = "ANSWER_CHANGED";
      changeReason = `Đổi đáp án từ ${oldLetter} sang ${newLetter}`;
    }
    // 2. Trước đó chưa có đáp án, AI đã bổ sung
    else if (!oldHasValid && newHasValid) {
      isChanged = true;
      changeType = "ANSWER_ADDED";
      changeReason = `Bổ sung đáp án đúng: ${newLetter}`;
    }
    // 3. Giải thích có đánh dấu đính chính từ AI
    else if (newQ.explanation && (newQ.explanation.includes("[ĐÃ ĐÍNH CHÍNH]") || newQ.explanation.includes("[ĐÃ SỬA]") || newQ.explanation.includes("[CẦN SOÁT ĐÁP ÁN]"))) {
      isChanged = true;
      changeType = "EXPLANATION_CORRECTED";
      changeReason = "Đính chính đáp án và giải thích chi tiết";
    }

    if (isChanged) {
      changes.push({
        questionIndex: idx,
        displayNumber: idx + 1,
        questionText: newQ.text,
        image: newQ.image || (oldQ ? oldQ.image : null),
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

  if (countBadge) countBadge.textContent = `${changes.length} câu`;
  if (statCount) statCount.textContent = changes.length;
  if (btnCount) btnCount.textContent = changes.length;

  if (!container) return;

  if (changes.length === 0) {
    container.innerHTML = `<p style="text-align: center; color: var(--text-muted); padding: 1.5rem 0;">Không có câu hỏi nào bị sửa đổi.</p>`;
    return;
  }

  const letters = ["A", "B", "C", "D", "E", "F"];

  container.innerHTML = changes.map(item => {
    const qNum = item.displayNumber;
    const oldLetterDisplay = item.oldLetter || "Chưa có";
    const newLetterDisplay = item.newLetter || "Chưa có";

    let badgeText = `Sửa: ${oldLetterDisplay} ➔ ${newLetterDisplay}`;
    let badgeClass = "badge-warning";
    if (item.changeType === "ANSWER_ADDED") {
      badgeText = `+ Bổ sung: ${newLetterDisplay}`;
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
            <span style="color: var(--primary);">Câu ${qNum}:</span> ${escapeHtml(item.questionText)}
          </div>
          <span class="badge ${badgeClass}" style="font-weight: 700; flex-shrink: 0;">${badgeText}</span>
        </div>

        ${item.image ? `<div style="margin: 0.25rem 0;"><img src="${escapeHtml(item.image)}" alt="Hình ảnh câu hỏi" style="max-height: 120px; max-width: 100%; border-radius: 6px; border: 1px solid var(--border-subtle);" /></div>` : ''}

        <div class="ai-audit-diff-comparison-grid">
          <!-- Cột Đáp Án Ban Đầu -->
          <div class="diff-box old-answer">
            <div class="diff-box-label">
              <span>Đáp án gốc:</span>
            </div>
            <div class="diff-box-content">
              ${item.oldLetter ? `<strong>${item.oldLetter}.</strong> ${escapeHtml(item.oldAnswerText)}` : (item.oldHasConflict ? "Các đáp án gốc mâu thuẫn nhau." : "Chưa có đáp án.")}
            </div>
            ${item.oldLetter ? `
              <div style="margin-top: 0.35rem;">
                <button type="button" class="btn btn-outline btn-xs" onclick="revertSingleAiQuestion(${item.questionIndex})" title="Bỏ qua sửa đổi của AI và giữ đáp án gốc">
                  ↩︎ Giữ lại đáp án gốc (${item.oldLetter})
                </button>
              </div>
            ` : ''}
          </div>

          <!-- Cột Đáp Án AI Đã Sửa -->
          <div class="diff-box new-answer">
            <div class="diff-box-label">
              <span>Đáp án sau khi rà soát</span>
              <span class="badge diff-selected-badge" style="font-size: 0.72rem;">${item.currentSelectedLetter ? `✓ Đang chọn (${item.currentSelectedLetter})` : "Chưa chọn"}</span>
            </div>
            <div class="diff-box-content">
              ${item.newLetter ? `<strong>${newLetterDisplay}.</strong> ${escapeHtml(item.newAnswerText)}` : availableOptions.map((opt, i) => `<div>${String.fromCharCode(65 + i)}. ${escapeHtml(opt)}</div>`).join("")}
            </div>
          </div>
        </div>

        ${item.explanation ? `
          <div class="diff-explanation-box">
            <strong>Giải thích:</strong> ${escapeHtml(item.explanation)}
          </div>
        ` : ''}

        <div class="diff-card-footer">
          <div style="font-size: 0.8rem; color: var(--text-muted); display: flex; align-items: center; gap: 0.35rem; flex-wrap: wrap;">
            <span>Chọn đáp án</span>
            <div class="diff-option-buttons">
              ${optionButtonsHtml}
            </div>
          </div>
          ${!item.oldLetter ? `
            <button type="button" class="btn btn-ghost btn-xs" style="color: var(--danger);" onclick="revertSingleAiQuestion(${item.questionIndex})">
              ↩︎ Bỏ chọn đáp án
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
    showToast("Nội dung đã thay đổi. Vui lòng rà soát lại trước khi chọn đáp án.", "warning");
    return;
  }

  const letter = targetLetter === null ? null : String(targetLetter).toUpperCase();
  const correctIndex = letter === null ? -1 : letter.charCodeAt(0) - 65;
  if (letter !== null && (!/^[A-H]$/.test(letter) || !question.options[correctIndex])) {
    showToast("Phương án bạn chọn không có trong câu hỏi.", "warning");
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
    showToast("Không thể cập nhật an toàn. Hãy kiểm tra lại câu hỏi và bảng đáp án trong đề.", "warning");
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
    if (badge) badge.textContent = letter ? `✓ Đang chọn (${letter})` : "Chưa chọn";
  }

  showToast(letter ? `Đã chọn đáp án ${letter} cho câu ${questionIndex + 1}` : `Đã bỏ chọn đáp án câu ${questionIndex + 1}`, "info");
}

function revertSingleAiQuestion(questionIndex) {
  const item = currentAiAuditChanges.find(c => c.questionIndex === questionIndex);
  if (!item) return;
  setAuditedQuestionAnswer(questionIndex, item.oldLetter);
}

function revertAllAiAudit() {
  if (!lastAuditSnapshot || !lastAuditSnapshot.beforeText) {
    showToast("Không tìm thấy dữ liệu trước khi AI sửa để hoàn tác!", "warning");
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
  showToast("↩︎ Đã hoàn tác toàn bộ đề thi về trước khi AI rà soát!", "info");
}

function acceptAllAiAudit() {
  const textarea = document.getElementById("smart-text-input");
  if (!textarea) return;
  const { questions, skippedCount } = parseRawQuestions(textarea.value);
  const error = validateQuizQuestions(questions);
  if (error || skippedCount) {
    showToast(error || `Còn ${skippedCount} câu chưa đọc được đầy đủ. Vui lòng kiểm tra lại.`, "warning");
    return;
  }
  const diffPanel = document.getElementById("ai-audit-diff-panel");
  if (diffPanel) diffPanel.style.display = "none";
  showToast("✓ Đã xác nhận các đáp án đang chọn.", "success");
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
      showToast(`Còn ${pending} câu thiếu đáp án hoặc có đáp án mâu thuẫn. Hãy chọn lại trong bảng duyệt.`, "warning");
    } else {
      showToast(`Đã rà soát xong. Có ${changes.length} câu thay đổi cần bạn duyệt lại.`, "info");
    }
  } else {
    if (diffPanel) diffPanel.style.display = "none";
    if (statusBadge) statusBadge.style.display = "none";
    if (statusBtn) statusBtn.style.display = "none";

    showToast("Không phát hiện thay đổi đáp án trong các câu đã đọc được.", "info");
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

// =============================================================================
// WORD (.DOCX) PARSER WITH IMAGES & COLORED QUESTION RECOGNITION
// =============================================================================

function readWordText(xml) {
  const parts = xml.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:(?:tab|br)\b[^>]*\/>/g);
  return Array.from(parts, part => part[1] ?? (part[0].startsWith("<w:br") ? "\n" : " ")).join("")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}

// Bảng ba cột trong đề Word xuất từ NovaQuiz có cả lời giải, không phải câu hỏi mới.
function extractWordAnswerTable(xml) {
  const entries = new Map();
  const body = xml.replace(/<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/g, table => {
    const rows = Array.from(table.matchAll(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g), row =>
      Array.from(row[0].matchAll(/<w:tc\b[^>]*>[\s\S]*?<\/w:tc>/g), cell => readWordText(cell[0]).trim()));
    const [header, ...data] = rows;
    if (!data.length || !/^Câu(?: hỏi)?$/i.test(header[0]) || !/^Đáp án$/i.test(header[1]) ||
        !data.every(([n, letter]) => /^\d+$/.test(n) && /^[A-H]$/i.test(letter))) return table;
    for (const [n, letter, explanation] of data) {
      const number = Number(n);
      if (!entries.has(number)) entries.set(number, []);
      entries.get(number).push("Đáp án: " + letter.toUpperCase());
      if (explanation && explanation !== "Đáp án chuẩn xác") entries.get(number).push("Giải thích: " + explanation);
    }
    return "";
  });
  return { body, entries };
}

async function parseDocxFile(fileOrBuffer, fileName = "de_thi.docx") {
  if (typeof JSZip === "undefined") {
    showToast("Thư viện JSZip chưa sẵn sàng! Vui lòng tải lại trang.", "danger");
    return;
  }

  showToast(`Đang đọc tệp Word "${fileName}", quét hình ảnh & định dạng màu sắc...`, "info");

  try {
    let zip;
    if (fileOrBuffer instanceof Blob || fileOrBuffer instanceof File) {
      const arrayBuffer = await fileOrBuffer.arrayBuffer();
      zip = await JSZip.loadAsync(arrayBuffer);
    } else {
      zip = await JSZip.loadAsync(fileOrBuffer);
    }

    const docXmlFile = zip.file("word/document.xml");
    if (!docXmlFile) {
      showToast("Tệp không đúng định dạng Word chuẩn (thiếu word/document.xml)!", "danger");
      return;
    }

    // 1. Trích xuất bản đồ hình ảnh đính kèm từ word/_rels/document.xml.rels
    const mediaMap = {};
    const relsFile = zip.file("word/_rels/document.xml.rels");
    if (relsFile) {
      const relsXml = await relsFile.async("text");
      const relRegex = /<Relationship\s+[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/gi;
      let rm;
      while ((rm = relRegex.exec(relsXml)) !== null) {
        let target = rm[2];
        if (!target.startsWith("word/")) {
          target = "word/" + target.replace(/^\.\.\//, "").replace(/^\//, "");
        }
        const mediaFile = zip.file(target);
        if (mediaFile) {
          const ext = target.split('.').pop().toLowerCase();
          let mime = "image/png";
          if (ext === "jpg" || ext === "jpeg") mime = "image/jpeg";
          else if (ext === "gif") mime = "image/gif";
          else if (ext === "svg") mime = "image/svg+xml";
          else if (ext === "webp") mime = "image/webp";
          const b64 = await mediaFile.async("base64");
          mediaMap[rm[1]] = `data:${mime};base64,${b64}`;
        }
      }
    }

    const { body: xmlText, entries } = extractWordAnswerTable(await docXmlFile.async("text"));

    // Lấy tùy chọn nhận diện định dạng từ giao diện
    const useColor = document.getElementById("docx-opt-color") ? document.getElementById("docx-opt-color").checked : true;
    const useUnderline = document.getElementById("docx-opt-underline") ? document.getElementById("docx-opt-underline").checked : true;
    const useBold = document.getElementById("docx-opt-bold") ? document.getElementById("docx-opt-bold").checked : true;

    // Phân tích các khối đoạn văn <w:p>
    const pRegex = /<w:p\b(?:[\s>][\s\S]*?<\/w:p>|\/>)/g;
    const rRegex = /<w:r\b(?:[\s>][\s\S]*?<\/w:r>|\/>)/g;
    const colorRegex = /<w:color\s+[^>]*w:val="([^"]+)"/i;
    const highlightRegex = /<w:highlight\s+[^>]*w:val="([^"]+)"/i;
    const uRegex = /<w:u\s+[^>]*w:val="([^"]+)"/i;
    const boldRegex = /<w:b\b(?![^>]*w:val="(?:false|0|off)")[^>]*>/i;

    const paragraphs = xmlText.match(pRegex) || [];
    const lines = [];
    let detectedColoredOptionsCount = 0;
    let detectedImagesCount = 0;
    let insideQuestion = false;
    let optionStyles = [];
    // Khi mọi nhãn đều đậm hoặc có màu, đó là định dạng chung của đề.
    function finishOptionGroup() {
      const uniform = optionStyles.length > 1 && optionStyles.every(option => option.marked);
      for (const { index, marked } of optionStyles) {
        if (!uniform && marked && !/^[*+]/.test(lines[index])) {
          lines[index] = "*" + lines[index];
          detectedColoredOptionsCount++;
        }
      }
      optionStyles = [];
    }

    for (const p of paragraphs) {
      // Kiểm tra xem đoạn văn này có chứa hình ảnh hay không
      const blipMatches = [...p.matchAll(/(?:r:embed|r:id)="([^"]+)"/gi)];
      for (const bm of blipMatches) {
        if (mediaMap[bm[1]]) {
          lines.push(`[HINHANH:${mediaMap[bm[1]]}]`);
          detectedImagesCount++;
        }
      }

      const runs = p.match(rRegex) || [];
      let pRuns = [];

      for (const r of runs) {
        let isColored = false;
        if (useColor) {
          const colorMatch = r.match(colorRegex);
          if (colorMatch) {
            const c = colorMatch[1].toUpperCase();
            if (!['AUTO', '000000', '00000000', 'WINDOWTEXT', 'INHERIT'].includes(c)) {
              isColored = true;
            }
          }

          const hMatch = r.match(highlightRegex);
          if (hMatch && hMatch[1].toLowerCase() !== 'none') {
            isColored = true;
          }
        }

        let isUnderlined = false;
        if (useUnderline) {
          const uMatch = r.match(uRegex);
          if (uMatch && uMatch[1].toLowerCase() !== 'none') {
            isUnderlined = true;
          }
        }

        let isBold = false;
        if (useBold && boldRegex.test(r)) {
          isBold = true;
        }

        const text = readWordText(r);

        if (text) {
          pRuns.push({
            text,
            isSpecial: isColored || isUnderlined || isBold
          });
        }
      }

      if (pRuns.length === 0) continue;

      let fullText = '';
      const charMeta = [];

      for (const run of pRuns) {
        for (let i = 0; i < run.text.length; i++) {
          charMeta.push(run.isSpecial);
        }
        fullText += run.text;
      }

      // Nhận diện xem trong dòng này có các lựa chọn A., B., C., D. hay không (hỗ trợ [A], (A), a., b..., 50a:, b Công nghệ)
      const optRegex = /(?:^|[\s\t]+)(?:\*|\+|\([xX]\)|\[[xX]\])?\s*(?:\d+[\.\/\-]?\s*)?(?:[\(\[]?([A-Ha-h])(?:[\.\)\:\/\]]|(?=\s+[A-ZÀ-Ỹa-zà-ỹ])))\s*/g;
      const optMatches = [...fullText.matchAll(optRegex)].filter(m =>
        m.index === 0 || /[.):/\]]\s*$/.test(m[0]));
      if (/^(?:Câu|Bài|Question|Part)\s*\d+[.):/\s-]/i.test(fullText.trim()) || ANSWER_PREFIX_TEST_REGEX.test(fullText.trim())) {
        finishOptionGroup();
      }
      if (entries.size && /^BẢNG ĐÁP ÁN(?:\s|$)/i.test(fullText.trim())) continue;

      // Word có thể đặt mỗi phương án trong một đoạn văn hoặc ô bảng riêng.
      const isValidOptionSequence = optMatches.length >= 2 ||
        (optMatches.length === 1 && !fullText.slice(0, optMatches[0].index).trim());

      if (optMatches.length > 0 && isValidOptionSequence) {
        const extractedOpts = [];
        for (let i = 0; i < optMatches.length; i++) {
          const curMatch = optMatches[i];
          const endIdx = (i + 1 < optMatches.length) ? optMatches[i + 1].index : fullText.length;
          const optChunk = fullText.slice(curMatch.index, endIdx).trim();

          let hasSpecialChar = false;
          for (let c = curMatch.index; c < endIdx; c++) {
            if (charMeta[c]) {
              hasSpecialChar = true;
              break;
            }
          }

          extractedOpts.push({
            optChunk,
            hasSpecialChar,
            letter: curMatch[1].toUpperCase()
          });
        }

        for (let i = 0; i < extractedOpts.length; i++) {
          const opt = extractedOpts[i];
          const curMatch = optMatches[i];
          if (opt.letter === "A") finishOptionGroup();
          if (i === 0 && curMatch.index > 0) {
            const preText = fullText.slice(0, curMatch.index).trim();
            if (preText) lines.push(preText);
          }
          optionStyles.push({ index: lines.length, marked: opt.hasSpecialChar });
          lines.push(opt.optChunk);
        }
      } else {
        // Dòng không có A., B., C., D. (có thể là câu hỏi hoặc phương án gạch đầu dòng)
        const trimmed = fullText.trim();
        const isQuestionLine = /^(?:Câu|Bài|Question|Part)\s*\d+[.):/\s-]/i.test(trimmed) ||
                               /^\d+[\.\:\)]\s*[A-Za-zÀ-ỹ]/.test(trimmed) ||
                               trimmed.endsWith("?") ||
                               trimmed.endsWith(":?");
        const isMetadata = ANSWER_PREFIX_TEST_REGEX.test(trimmed) || ANSWER_LINE_REGEX.test(trimmed);
        if (isQuestionLine) insideQuestion = true;
        if (isMetadata) insideQuestion = false;
        const hasSpecialChar = charMeta.some(Boolean);

        // Phương án tô nền trong đề không có nhãn.
        let prefix = '';
        if (hasSpecialChar && !isQuestionLine && insideQuestion && trimmed && !trimmed.startsWith("*")) {
          prefix = '*';
          detectedColoredOptionsCount++;
        }
        lines.push(`${prefix}${trimmed}`);
      }
    }

    finishOptionGroup();
    let extractedText = lines.join("\n");
    if (entries.size) {
      const blocks = splitIntoQuestionBlocks(smartPreprocessExamText(extractedText).split("\n"));
      if (blocks.length) {
        extractedText = blocks.map((block, i) => {
          const n = Number(block.match(/^Câu\s*(\d+)/im)?.[1] || i + 1);
          return [block.trimEnd(), ...(entries.get(n) || [])].join("\n");
        }).join("\n\n");
      }
    }

    // 1. Tự động kiểm tra xem có bảng đáp án riêng ở cuối file không
    const sepResult = autoDetectAndApplySeparateAnswers(extractedText);
    let sepApplied = false;
    if (sepResult.appliedCount > 0) {
      extractedText = sepResult.text;
      sepApplied = true;
    }

    // Tự động chạy bộ lọc AI làm sạch rác và gắn nhãn A, B, C, D cho các phương án chưa có nhãn
    extractedText = aiFilterAndCleanExam(extractedText);

    // Đưa kết quả vào smart-text-input
    const textarea = document.getElementById("smart-text-input");
    if (textarea) {
      textarea.value = extractedText;

      // Chuyển sang tab Dán văn bản nhanh để người dùng xem preview
      const tabBtn = document.querySelector('[data-tab="tab-smart-paste"]');
      if (tabBtn && typeof tabBtn.click === "function") tabBtn.click();

      // Gợi ý tên đề thi từ tên tệp (bỏ đuôi .docx)
      const titleInput = document.getElementById("input-quiz-title");
      if (titleInput && (!titleInput.value || titleInput.value.trim() === "")) {
        const cleanName = fileName.replace(/\.docx?$/i, '').replace(/[-_]/g, ' ');
        titleInput.value = cleanName.charAt(0).toUpperCase() + cleanName.slice(1);
      }

      updateSmartParsePreview();

      const parsed = parseRawQuestions(extractedText);
      let toastMsg = `Đã đọc file Word! Nhận diện ${parsed.totalCount} câu hỏi (${detectedImagesCount} hình ảnh, ${detectedColoredOptionsCount} đáp án tô màu).`;
      if (sepApplied) {
        toastMsg += ` Tự động ghép ${sepResult.appliedCount} đáp án từ bảng đáp án riêng!`;
      }
      showToast(toastMsg, "success");
    }
  } catch (error) {
    console.error("Lỗi đọc file Word:", error);
    showToast("Không thể đọc tệp Word. Vui lòng kiểm tra tệp .docx có bị hỏng không!", "danger");
  }
}

// =============================================================================
// SEPARATE ANSWER KEY ENGINE (GHÉP BẢNG ĐÁP ÁN RIÊNG)
// =============================================================================

// Phân tích và trích xuất danh sách cặp (Câu, Đáp án) từ văn bản bảng đáp án
function parseAnswerKeyText(text) {
  const answers = new Map();
  const add = (number, letter) => {
    const key = Number(number);
    if (!answers.has(key)) answers.set(key, new Set());
    answers.get(key).add(letter.toUpperCase());
  };
  const rows = text.split(/\r?\n/).map(row => row.trim()).filter(Boolean);
  for (let i = 0; i < rows.length; i++) {
    const numbers = rows[i].split(/[\s,;|]+/);
    const letters = (rows[i + 1] || "").split(/[\s,;|]+/);
    if (numbers.length === letters.length && numbers.every(n => /^\d+$/.test(n)) &&
        letters.every(l => /^[A-H]$/i.test(l))) {
      numbers.forEach((n, j) => add(n, letters[j]));
      i++;
      continue;
    }
    for (const match of rows[i].matchAll(/(?:^|[\s,;|])(?:(?:Câu|Q)\s*)?(\d{1,4})[\s.:\-/)|]*([A-H])(?=[\s,;|]|$)/gi)) {
      add(match[1], match[2]);
    }
  }
  return answers;
}

// Giữ các dấu đã có trong Word/PDF để trình phân tích phát hiện mâu thuẫn với bảng đáp án.
function autoDetectAndApplySeparateAnswers(text) {
  if (!text) return { text, appliedCount: 0 };
  const section = splitAnswerKeySection(text);
  if (!section.answers.size) return { text, appliedCount: 0 };
  const blocks = splitIntoQuestionBlocks(smartPreprocessExamText(section.text).split("\n"));
  let appliedCount = 0;
  const updated = blocks.map((block, idx) => {
    const number = block.match(/^(?:Câu|Bài|Question|Part)\s*(\d+)[.:/\s]/im);
    const letters = section.answers.get(number ? Number(number[1]) : idx + 1);
    if (!letters) return block;
    appliedCount++;
    return [block.trimEnd(), ...Array.from(letters, letter => "Đáp án: " + letter)].join("\n");
  });
  return { text: appliedCount ? updated.join("\n\n") : text, appliedCount };
}


// Dùng cùng kết quả với phần xem trước và chấm điểm, không suy đoán từ lời giải.
function autoDetectAndLinkAnswers() {
  const textarea = document.getElementById("smart-text-input");
  const beforeText = textarea?.value || "";
  const result = parseRawQuestions(beforeText);
  if (!result.totalCount || result.skippedCount) {
    showToast("Hãy kiểm tra các câu hỏi và phương án trước khi ghép đáp án.", "warning");
    return;
  }
  const conflicts = result.questions.some(q => q.hasConflictingAnswers);
  // Giữ lại các đánh dấu mâu thuẫn để người dùng đối chiếu.
  if (!conflicts) {
    textarea.value = convertQuestionsToSmartText(result.questions);
    updateSmartParsePreview();
  }
  processAndShowAiAuditDiff(beforeText, textarea.value);
  playSound("click");
  const summary = `Đã nhận diện ${result.validCount}/${result.totalCount} đáp án.`;
  showToast(result.invalidCount ? summary + " Kiểm tra các câu thiếu hoặc có nhiều đáp án." : summary,
    result.invalidCount ? "warning" : "success");
}

// =============================================================================
// PDF (.PDF) PARSER USING PDF.JS (CLIENT-SIDE OFFLINE CAPABLE)
// =============================================================================

/**
 * Chuyển đổi đối tượng hình ảnh từ PDF.js (imgObj / ImageBitmap / Uint8Array) thành Data URL PNG
 */
function convertPdfImageToDataUrl(imgObj) {
  if (!imgObj || !imgObj.width || !imgObj.height) return null;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = imgObj.width;
    canvas.height = imgObj.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    if (imgObj.bitmap) {
      ctx.drawImage(imgObj.bitmap, 0, 0);
    } else if ((typeof HTMLImageElement !== "undefined" && imgObj instanceof HTMLImageElement) || (typeof ImageBitmap !== "undefined" && imgObj instanceof ImageBitmap)) {
      ctx.drawImage(imgObj, 0, 0);
    } else if (imgObj.data) {
      const imgData = ctx.createImageData(imgObj.width, imgObj.height);
      const src = imgObj.data;
      const dst = imgData.data;
      const totalPixels = imgObj.width * imgObj.height;

      if (src.length === totalPixels * 3) {
        let s = 0, d = 0;
        for (let i = 0; i < totalPixels; i++) {
          dst[d++] = src[s++];
          dst[d++] = src[s++];
          dst[d++] = src[s++];
          dst[d++] = 255;
        }
      } else if (src.length === totalPixels * 4) {
        dst.set(src);
      } else if (src.length === totalPixels) {
        let s = 0, d = 0;
        for (let i = 0; i < totalPixels; i++) {
          const v = src[s++];
          dst[d++] = v;
          dst[d++] = v;
          dst[d++] = v;
          dst[d++] = 255;
        }
      } else {
        let s = 0, d = 0;
        for (let i = 0; i < totalPixels && s < src.length; i++) {
          dst[d++] = src[s++];
          dst[d++] = src[s++] || 0;
          dst[d++] = src[s++] || 0;
          dst[d++] = 255;
        }
      }
      ctx.putImageData(imgData, 0, 0);
    }
    return canvas.toDataURL("image/png");
  } catch (e) {
    console.warn("Không thể chuyển ảnh PDF sang DataURL:", e);
    return null;
  }
}

async function parsePdfFile(fileOrBuffer, fileName = "de_thi.pdf") {
  if (typeof pdfjsLib === "undefined") {
    showToast("Thư viện PDF.js chưa sẵn sàng! Vui lòng tải lại trang.", "danger");
    return;
  }

  showToast(`Đang đọc tệp PDF "${fileName}", trích xuất văn bản & cấu trúc...`, "info");

  try {
    if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = "pdf.worker.min.js";
    }
    let arrayBuffer;
    if (fileOrBuffer instanceof ArrayBuffer) {
      arrayBuffer = fileOrBuffer;
    } else if (fileOrBuffer && typeof fileOrBuffer.arrayBuffer === "function") {
      arrayBuffer = await fileOrBuffer.arrayBuffer();
    } else if (fileOrBuffer && fileOrBuffer.buffer instanceof ArrayBuffer) {
      arrayBuffer = fileOrBuffer.buffer;
    } else if (fileOrBuffer && fileOrBuffer.byteLength !== undefined) {
      arrayBuffer = fileOrBuffer;
    } else {
      throw new Error("Không thể đọc định dạng dữ liệu PDF");
    }

    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdfDoc = await loadingTask.promise;
    const numPages = pdfDoc.numPages;

    let fullText = "";
    const questionImageMap = new Map();

    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);

      const viewport = page.getViewport({ scale: 1.0 });
      const pageWidth = viewport.width;
      const pageHeight = viewport.height;

      // 1. Trích xuất văn bản từ trang
      const textContent = await page.getTextContent();
      const rawItems = textContent.items || [];

      // Lọc bỏ Header / Footer / Số trang ở mép trên và dưới trang
      const validItems = rawItems.filter(item => {
        const str = (item.str || "").trim();
        if (!str) return false;
        const curY = item.transform[5];
        const isEdge = (curY > pageHeight - 35 || curY < 35);
        if (isEdge && /^(?:Trang|Page|\d+\s*\/\s*\d+|\d+)$/i.test(str)) {
          return false;
        }
        return true;
      });

      // Nhận diện bố cục 2 cột (Two-Column Layout) trong đề thi:
      // Chỉ coi là 2 cột NẾU không có nhiều dòng vắt ngang (dưới 3 dòng) VÀ có các đầu mục độc lập ở cột 2
      let isTwoColumn = false;
      const midLeft = pageWidth * 0.42;
      const midRight = pageWidth * 0.55;

      const lineMap = new Map();
      for (const item of validItems) {
        const y = Math.round(item.transform[5] / 6) * 6;
        if (!lineMap.has(y)) lineMap.set(y, []);
        lineMap.get(y).push(item);
      }

      let spanningLinesCount = 0;
      let col2StartsCount = 0;

      for (const [y, rowItems] of lineMap.entries()) {
        rowItems.sort((a, b) => a.transform[4] - b.transform[4]);
        const minX = rowItems[0].transform[4];
        const lastItem = rowItems[rowItems.length - 1];
        const maxX = lastItem.transform[4] + (lastItem.width || 20);

        if (minX < midLeft && maxX > midRight) {
          spanningLinesCount++;
        }

        for (let idx = 0; idx < rowItems.length; idx++) {
          const it = rowItems[idx];
          if (it.transform[4] >= midLeft && it.transform[4] <= midRight + 50) {
            const str = (it.str || "").trim();
            if (/^(?:Câu|Bài|[A-Da-d][\.\)\:\/])/i.test(str)) {
              col2StartsCount++;
            }
          }
        }
      }

      if (spanningLinesCount < 3 && col2StartsCount >= 2) {
        isTwoColumn = true;
      }

      let sortedItems = [];
      if (isTwoColumn) {
        // Tách 2 cột: Cột 1 trước, Cột 2 sau
        const col1 = validItems.filter(item => item.transform[4] < pageWidth * 0.5);
        const col2 = validItems.filter(item => item.transform[4] >= pageWidth * 0.5);

        const sortCol = (list) => {
          list.sort((a, b) => {
            const yDiff = b.transform[5] - a.transform[5];
            if (Math.abs(yDiff) > 6) return yDiff;
            return a.transform[4] - b.transform[4];
          });
        };

        sortCol(col1);
        sortCol(col2);
        sortedItems = [...col1, ...col2];
      } else {
        // 1 cột tiêu chuẩn
        sortedItems = [...validItems];
        sortedItems.sort((a, b) => {
          const yDiff = b.transform[5] - a.transform[5];
          if (Math.abs(yDiff) > 6) return yDiff;
          return a.transform[4] - b.transform[4];
        });
      }

      let lastY = null;
      let pageText = "";

      for (const item of sortedItems) {
        const curY = item.transform[5];
        const str = item.str;
        const isBold = item.fontName && /(?:bold|black|heavy|mediumbld|w[6-9]|semibold)/i.test(item.fontName);

        let tokenText = str;
        if (isBold && /^\s*([A-Fa-f])[\.\)\:\/\-]\s*/.test(tokenText) && !tokenText.trim().startsWith('*')) {
          tokenText = '*' + tokenText.trim();
        }

        if (lastY === null) {
          pageText += tokenText;
        } else if (Math.abs(lastY - curY) > 6) {
          pageText += "\n" + tokenText;
        } else {
          if (!pageText.endsWith(" ") && !tokenText.startsWith(" ") && tokenText.length > 0) {
            pageText += " " + tokenText;
          } else {
            pageText += tokenText;
          }
        }
        lastY = curY;
      }

      // Tách nếu các phương án A., B., C., D. nằm cùng trên 1 dòng trong PDF
      pageText = pageText.split('\n').map(line => {
        const matches = [...line.matchAll(/(?:^|[\s\t]{2,}|\t+)(?:\*|\+)?\s*([A-Ha-h])[\.\)\:\/]\s*/g)];
        if (matches.length > 1) {
          const prefix = line.slice(0, matches[0].index).trim();
          const result = prefix ? [prefix] : [];
          for (let i = 0; i < matches.length; i++) {
            const start = matches[i].index;
            const end = (i + 1 < matches.length) ? matches[i + 1].index : line.length;
            result.push(line.slice(start, end).trim());
          }
          return result.join('\n');
        }
        return line;
      }).join('\n');

      fullText += pageText + "\n\n";

      // 2. Trích xuất hình ảnh (chụp màn hình code, sơ đồ) gắn theo từng câu hỏi
      try {
        const opList = await page.getOperatorList();
        let curQ = null;
        let pText = "";

        for (let i = 0; i < opList.fnArray.length; i++) {
          const fn = opList.fnArray[i];
          const args = opList.argsArray[i];

          if (fn === pdfjsLib.OPS.showText || fn === pdfjsLib.OPS.showSpacedText) {
            if (Array.isArray(args[0])) {
              for (const item of args[0]) {
                if (item && item.unicode) pText += item.unicode;
                else if (typeof item === "string") pText += item;
              }
              const m = pText.match(/(?:Câu|Bài)\s*(\d+)/gi);
              if (m) {
                const last = m[m.length - 1];
                const num = last.match(/\d+/);
                if (num) curQ = parseInt(num[0], 10);
              }
            }
          } else if (fn === pdfjsLib.OPS.paintImageXObject || fn === pdfjsLib.OPS.paintInlineImageXObject) {
            const imgName = args[0];
            // Bỏ qua logo trang 1 trước Câu 1
            if (pageNum === 1 && i < 100) continue;
            if (curQ !== null) {
              await new Promise(resolve => {
                let resolved = false;
                const timer = setTimeout(() => {
                  if (!resolved) {
                    resolved = true;
                    resolve();
                  }
                }, 300);

                try {
                  page.objs.get(imgName, imgObj => {
                    if (!resolved) {
                      resolved = true;
                      clearTimeout(timer);
                      if (imgObj && imgObj.width >= 50 && imgObj.height >= 50) {
                        const dataUrl = convertPdfImageToDataUrl(imgObj);
                        if (dataUrl) {
                          const imgToken = `pdf_img_q${curQ}_${questionImageMap.get(curQ)?.length || 0}`;
                          pdfImageRegistry.set(imgToken, dataUrl);
                          if (!questionImageMap.has(curQ)) {
                            questionImageMap.set(curQ, [imgToken]);
                          } else {
                            questionImageMap.get(curQ).push(imgToken);
                          }
                        }
                      }
                      resolve();
                    }
                  });
                } catch (e) {
                  if (!resolved) {
                    resolved = true;
                    clearTimeout(timer);
                    resolve();
                  }
                }
              });
            }
          }
        }
      } catch (errImg) {
        console.warn(`Lỗi trích xuất ảnh trang ${pageNum}:`, errImg);
      }

      // Nhường luồng cho giao diện trình duyệt để tránh lag/treo
      await new Promise(r => setTimeout(r, 0));
    }

    // Chèn các thẻ token [HINHANH:pdf_img_...] vào đúng vị trí câu hỏi (siêu nhẹ, không làm nặng DOM)
    for (const [qNum, tokens] of questionImageMap.entries()) {
      const qRegex = new RegExp(`((?:Câu|Bài)\\s*${qNum}[:\\.\\s][^\\n]*\\??)`, "i");
      if (qRegex.test(fullText)) {
        const imgTags = tokens.map(u => `\n[HINHANH:${u}]\n`).join("");
        fullText = fullText.replace(qRegex, `$1${imgTags}`);
      }
    }

    let extractedText = fullText;

    // 1. Kiểm tra xem có bảng đáp án riêng ở cuối không
    const sepResult = autoDetectAndApplySeparateAnswers(extractedText);
    let sepApplied = false;
    if (sepResult.appliedCount > 0) {
      extractedText = sepResult.text;
      sepApplied = true;
    }

    // 2. Chạy bộ lọc AI làm sạch rác và chuẩn hóa câu hỏi
    extractedText = aiFilterAndCleanExam(extractedText);

    // 3. Đưa vào textarea và cập nhật giao diện
    const textarea = document.getElementById("smart-text-input");
    if (textarea) {
      textarea.value = extractedText;

      const tabBtn = document.querySelector('[data-tab="tab-smart-paste"]');
      if (tabBtn && typeof tabBtn.click === "function") tabBtn.click();

      const titleInput = document.getElementById("input-quiz-title");
      if (titleInput && (!titleInput.value || titleInput.value.trim() === "")) {
        const cleanName = fileName.replace(/\.pdf$/i, '').replace(/[-_]/g, ' ');
        titleInput.value = cleanName.charAt(0).toUpperCase() + cleanName.slice(1);
      }

      updateSmartParsePreview();

      const parsed = parseRawQuestions(extractedText);
      let toastMsg = `Đã đọc thành công tệp PDF! Nhận diện ${parsed.totalCount} câu hỏi.`;
      if (questionImageMap.size > 0) {
        toastMsg += ` (Giữ nguyên ${questionImageMap.size} ảnh/code snippet minh họa!)`;
      }
      if (sepApplied) {
        toastMsg += ` (Tự động ghép ${sepResult.appliedCount} đáp án từ bảng đáp án riêng!)`;
      }
      showToast(toastMsg, "success");
    }
  } catch (err) {
    console.error("Lỗi đọc PDF:", err);
    showToast(`Không thể đọc tệp PDF: ${err.message}. Hãy đảm bảo tệp PDF chứa văn bản có thể bôi đen được!`, "danger");
  }
}

// File dropzone handler
function handleFileUpload(file) {
  if (!file) return;

  const fileName = file.name.toLowerCase();

  if (fileName.endsWith(".doc")) {
    showToast("Hãy mở tệp .doc trong Word và lưu thành .docx trước khi tải lên.", "warning");
    return;
  }
  if (fileName.endsWith(".docx")) {
    parseDocxFile(file, file.name);
    return;
  }

  // Kiểm tra nếu là file PDF (.pdf)
  if (fileName.endsWith(".pdf")) {
    parsePdfFile(file, file.name);
    return;
  }

  const reader = new FileReader();

  reader.onload = function(e) {
    const content = e.target.result;

    if (fileName.endsWith(".json")) {
      try {
        const parsed = JSON.parse(content);
        const incoming = normalizeQuizLibrary(Array.isArray(parsed) ? parsed : [parsed], AppState.quizzes);
        if (!incoming.length) throw new Error("Tệp trống.");
        // Cho phép khôi phục đề cũ thiếu đáp án để sửa, nhưng chặn làm bài đến khi sửa xong.
        const incomplete = incoming.filter(quiz => validateQuizQuestions(quiz.questions));
        if (!saveQuizzes([...incoming, ...AppState.quizzes])) return;
        if (incomplete.length) {
          showToast(`Đã nhập ${incoming.length} đề. Cần chỉnh sửa ${incomplete.length} đề chưa hợp lệ trước khi làm bài.`, "warning");
        } else {
          showToast(`Đã nhập thành công ${incoming.length} đề thi!`, "success");
        }
        renderDashboard();
        switchView("view-dashboard");
      } catch (err) {
        showToast("Tệp JSON không đúng cấu trúc!", "danger");
      }
    } else {
      // .txt or .csv text parsing
      const textarea = document.getElementById("smart-text-input");
      if (textarea) {
        textarea.value = content;
        // switch tab to smart paste
        const tabBtn = document.querySelector('[data-tab="tab-smart-paste"]');
        if (tabBtn) tabBtn.click();
        updateSmartParsePreview();
        showToast(`Đã tải nội dung từ tệp "${file.name}"!`, "success");
      }
    }
  };

  reader.readAsText(file, "UTF-8");
}

// Trình tạo đề luôn tạo bản ghi mới. Cập nhật đề cũ thuộc về saveEditedQuiz.
function saveCurrentQuiz(autoStart = false, saveAsCopy = false) {
  const title = (document.getElementById("input-quiz-title").value || "").trim();
  const category = (document.getElementById("input-quiz-category").value || "").trim() || "Chung";
  const timeLimit = Number(document.getElementById("input-quiz-time").value || 15);
  const description = (document.getElementById("input-quiz-desc").value || "").trim();

  if (!title) {
    showToast("Vui lòng nhập Tên bộ đề thi!", "danger");
    document.getElementById("input-quiz-title").focus();
    return null;
  }

  if (!Number.isInteger(timeLimit) || timeLimit < 1 || timeLimit > 180) {
    showToast("Thời gian làm bài phải là số nguyên từ 1 đến 180 phút.", "warning");
    return null;
  }
  const activeTab = document.querySelector(".creator-tab[data-tab].active")?.dataset.tab;
  let questions = manualQuestionsList;
  const input = document.getElementById("smart-text-input");
  if (activeTab !== "tab-manual-builder" && input.value !== manualTextSnapshot) {
    const parsed = parseRawQuestions(input.value);
    if (parsed.issues.length) {
      document.querySelector('[data-tab="tab-smart-paste"]')?.click();
      refreshSmartParsePreview(parsed);
      showParseIssues("parse-issues");
      showToast("Kiểm tra các câu được liệt kê trước khi lưu đề.", "warning");
      return null;
    }
    questions = parsed.questions;
  }
  const error = validateQuizQuestions(questions);
  if (error) {
    showToast(error, "warning");
    return null;
  }
  const targetQuizId = `quiz-${Date.now()}`;
  const newQuiz = {
    id: targetQuizId,
    title: saveAsCopy ? `${title} (Bản sao)` : title,
    category,
    timeLimit,
    description: description || `Bộ đề ${category} gồm ${questions.length} câu hỏi.`,
    createdAt: new Date().toISOString(),
    isCustom: true,
    questions
  };
  if (!saveQuizzes([newQuiz, ...AppState.quizzes])) return null;
  showToast(`Đã lưu "${newQuiz.title}" (${questions.length} câu).`, "success");

  // Đặt lại sạch sẽ form tạo đề như lúc reload trang web
  resetCreatorForm();

  renderDashboard();

  if (autoStart) {
    openSetupModal(targetQuizId, "PRACTICE");
  } else {
    switchView("view-dashboard");
  }

  return targetQuizId;
}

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

  if (title) title.textContent = `Cài đặt: ${quiz.title}`;
  if (subtitle) subtitle.textContent = `Đề thi có ${quiz.questions.length} câu hỏi • Mặc định ${quiz.timeLimit} phút`;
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
  const flashcardToggleBtn = document.getElementById("btn-toggle-flashcard-mode");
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
      modeBadge.textContent = "SINH TỒN";
      modeBadge.className = "badge btn-survival";
    } else if (config.mode === "FLASHCARD") {
      modeBadge.textContent = "THẺ FLASHCARD 3D";
      modeBadge.className = "badge badge-primary";
    } else if (config.mode === "PRACTICE") {
      modeBadge.textContent = "CHẾ ĐỘ ÔN TẬP";
      modeBadge.className = "badge badge-primary";
    } else {
      modeBadge.textContent = "CHẾ ĐỘ THI THỬ";
      modeBadge.className = "badge badge-warning";
    }
  }

  if (catBadge) catBadge.textContent = config.category || "Chung";
  if (titleEl) titleEl.textContent = config.quizTitle;
  if (finishBtnText) {
    if (isSurvival) finishBtnText.textContent = "Dừng lại";
    else finishBtnText.textContent = (config.mode === "PRACTICE" || config.mode === "FLASHCARD") ? "Kết thúc" : "Nộp bài";
  }

  // Ẩn nút lật thẻ flashcard trong chế độ ôn tập (chế độ flashcard đã có riêng ở menu chọn)
  if (flashcardToggleBtn) {
    flashcardToggleBtn.style.display = "none";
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
          ${showFeedback && optIdx === q.correctIndex ? `<span style="color: var(--success); font-weight: 700;">✔</span>` : ''}
          ${showFeedback && isSelected && optIdx !== q.correctIndex ? `<span style="color: var(--danger); font-weight: 700;">✖</span>` : ''}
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

function setAutoAdvanceSetting(val, showNotification = true) {
  AppState.autoAdvance = String(val);
  try {
    localStorage.setItem(STORAGE_KEYS.AUTO_ADVANCE, AppState.autoAdvance);
  } catch (e) {}

  updateAutoAdvanceUI(AppState.autoAdvance);
  cancelAutoAdvance();

  // Close dropdown menu if open
  const menu = document.getElementById("auto-advance-menu");
  if (menu) menu.classList.remove("open");

  if (showNotification) {
    let desc = "Tắt (Chuyển câu thủ công)";
    if (val === "0") desc = "Chuyển ngay tức thì (0s)";
    else if (val !== "off") desc = `Sau ${val} giây`;
    showToast(`Đã đặt tự chuyển câu: ${desc}`, "info");
  }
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
      return `<div class="palette-cell" id="palette-cell-${idx}" style="cursor: default;">${idx + 1}</div>`;
    }
    return `<div class="palette-cell" id="palette-cell-${idx}" onclick="loadQuestion(${idx})" title="Câu hỏi số ${idx + 1}" role="button" aria-label="Câu ${idx + 1}">${idx + 1}</div>`;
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

    // Check sticky note indicator
    const q = AppState.session.questions[i];
    const hasNote = !!getQuestionNote(AppState.session.quizId, q?.id, i);
    if (hasNote) {
      cell.classList.add("has-note");
    }
  }

  const progressBadge = document.getElementById("palette-progress-badge");
  if (progressBadge) {
    progressBadge.textContent = `${answeredCount} / ${total}`;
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
    if (typeof fireNeonConfetti === "function") fireNeonConfetti();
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

// Flashcard Mode Toggle
function toggleFlashcardMode() {
  AppState.session.isFlashcard = !AppState.session.isFlashcard;
  const standardView = document.getElementById("standard-question-view");
  const flashcardView = document.getElementById("flashcard-view");
  const toggleBtn = document.getElementById("btn-toggle-flashcard-mode");

  if (AppState.session.isFlashcard) {
    if (standardView) standardView.style.display = "none";
    if (flashcardView) flashcardView.style.display = "block";
    if (toggleBtn) {
      toggleBtn.innerHTML = `
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 14 14"></polyline></svg>
        Chuyển về Trắc nghiệm
      `;
    }
  } else {
    if (standardView) standardView.style.display = "block";
    if (flashcardView) flashcardView.style.display = "none";
    if (toggleBtn) {
      toggleBtn.innerHTML = `
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path></svg>
        Chế độ Thẻ ghi nhớ (Flashcard)
      `;
    }
  }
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

  if (cardEl) cardEl.classList.remove("flipped");
  if (frontText) frontText.textContent = q.text;

  renderQuestionImages(q, frontImgBox, frontImg);

  const correctLetter = String.fromCharCode(65 + q.correctIndex);
  const correctText = (q.options && q.options[q.correctIndex]) ? q.options[q.correctIndex] : "";

  if (backAnswer) backAnswer.textContent = `${correctLetter}. ${correctText}`;
  if (backExpl) backExpl.textContent = q.explanation || "Không có giải thích chi tiết cho câu hỏi này.";

  renderMathInElementSafe(document.getElementById("flashcard-view"));
}

function flipFlashcard() {
  const cardEl = document.getElementById("flashcard-element");
  if (cardEl) {
    cardEl.classList.toggle("flipped");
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

  if (AppState.session.mode === "SURVIVAL") {
    warningText.textContent = "Bạn có muốn dừng Sinh tồn và xem điểm hiện tại không?";
  } else if (AppState.session.mode === "EXAM") {
    if (unAnswered > 0) {
      warningText.innerHTML = `
        <div style="color: var(--danger); font-weight: 700; margin-bottom: 0.5rem;">Cảnh báo: Bạn còn ${unAnswered} câu chưa làm!</div>
        Bạn đã hoàn thành <strong>${answered}/${total}</strong> câu hỏi. Bạn có chắc chắn muốn nộp bài thi ngay không?
      `;
    } else {
      warningText.innerHTML = `
        Bạn đã hoàn thành toàn bộ <strong>${total}/${total}</strong> câu hỏi! Bạn có muốn nộp bài để xem kết quả đánh giá không?
      `;
    }
  } else {
    warningText.innerHTML = `Bạn có muốn kết thúc phiên ôn tập và xem bảng tổng kết đánh giá không?`;
  }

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

  if (wrongCount === 0 && skippedCount > 0) {
    titleEl.textContent = `Bạn còn ${skippedCount} câu chưa làm`;
    descEl.textContent = "Hãy xem lại những câu đã bỏ trống và thử làm lại đề.";
  } else if (percent >= 90) {
    titleEl.textContent = "Xuất sắc! Bạn nắm bài rất tốt";
    descEl.textContent = "Kiến thức của bạn rất vững chắc, phản xạ trả lời câu hỏi cực kỳ chính xác.";
  } else if (percent >= 75) {
    titleEl.textContent = "Rất tốt! Bạn đã đạt điểm cao";
    descEl.textContent = "Kết quả rất ấn tượng, chỉ cần chú ý một vài lỗi nhỏ để đạt điểm tuyệt đối.";
  } else if (percent >= 50) {
    titleEl.textContent = "Đạt yêu cầu! Cần luyện thêm";
    descEl.textContent = "Bạn đã nắm được phần lớn kiến thức cơ bản, hãy ôn lại các câu sai để cải thiện.";
  } else {
    titleEl.textContent = "Cùng ôn lại nhé";
    descEl.textContent = "Xem lời giải bên dưới và luyện lại những câu bạn chưa nắm vững.";
  }

  // Neon Confetti celebration for good score
  if (percent >= 75) {
    setTimeout(fireNeonConfetti, 300);
  }

  // Save attempt to Learning Analytics History
  saveQuizHistory({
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
  if (wrongCount > 0 && AppState.session.mode !== "FLASHCARD") {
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
      AI giải thích ${wrongCount} câu sai
    `;
  }
  const aiTutorSubBtn = document.getElementById("btn-ai-tutor-wrongs-sub");
  if (aiTutorSubBtn) {
    aiTutorSubBtn.style.display = wrongCount > 0 ? "inline-flex" : "none";
    aiTutorSubBtn.textContent = `AI chữa ${wrongCount} câu sai`;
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
        <p style="color: var(--text-muted);">Không có câu hỏi nào theo bộ lọc đã chọn.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = items.map(item => {
    const q = item.question;
    const statusClass = item.isCorrect ? "review-correct" : item.isAnswered ? "review-wrong" : "";
    const statusBadge = item.isCorrect 
      ? `<span class="badge badge-success">Chính xác</span>`
      : (item.isAnswered ? `<span class="badge badge-danger">Làm sai</span>` : `<span class="badge badge-muted">Chưa làm</span>`);

    const diff = getQuestionDifficulty(q);
    const diffBadge = diff === "EASY"
      ? `<span class="badge badge-diff-easy">Dễ</span>`
      : (diff === "HARD" ? `<span class="badge badge-diff-hard">Khó</span>` : `<span class="badge badge-diff-medium">Vừa</span>`);

    const personalNote = getQuestionNote(AppState.session.quizId, q.id, item.index);

    return `
      <div class="review-item ${statusClass}">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.85rem; flex-wrap: wrap; gap: 0.5rem;">
          <div style="display: flex; align-items: center; gap: 0.5rem;">
            <strong style="color: var(--primary);">Câu hỏi ${item.index + 1}</strong>
            ${diffBadge}
          </div>
          ${statusBadge}
        </div>

        <h4 style="font-size: 1.05rem; font-weight: 600; line-height: 1.5; margin-bottom: 1rem;">
          ${escapeHtml(q.text)}
        </h4>

        ${getQuestionImages(q).map(src => `<div class="question-image-container"><img src="${escapeHtml(src)}" class="question-img" onclick="openImageZoom(this.src)" title="Bấm để phóng to" alt="Hình ảnh câu hỏi" /></div>`).join("")}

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
                ${isAnswerKey ? `<span>✔ Đáp án đúng</span>` : ''}
                ${isUserPick && !isAnswerKey ? `<span>✖ Lựa chọn của bạn</span>` : ''}
              </div>
            `;
          }).join("")}
        </div>

        ${q.explanation ? `
          <div style="background: var(--bg-muted); padding: 0.85rem 1.25rem; border-radius: var(--radius-md); font-size: 0.875rem; border-left: 3px solid var(--primary);">
            <strong style="color: var(--primary);">Giải thích:</strong> ${escapeHtml(q.explanation)}
          </div>
        ` : ''}

        ${personalNote ? `
          <div class="review-sticky-note-box" style="margin-top: 0.75rem;">
            <div style="font-weight: 600; color: var(--warning); margin-bottom: 0.35rem; display: flex; align-items: center; gap: 0.35rem;">
              Ghi chú cá nhân của bạn:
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
    showToast("Không có câu sai để ôn lại.", "info");
    return;
  }

  initRunnerSession({
    quizId: AppState.session.quizId,
    quizTitle: `${AppState.session.quizTitle} (Ôn Lại Câu Sai)`,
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

// =============================================================================
// 12. EXPORT & IMPORT DATA
// =============================================================================

function exportAllQuizzes() {
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(AppState.quizzes, null, 2));
  const downloadAnchor = document.createElement("a");
  downloadAnchor.setAttribute("href", dataStr);
  downloadAnchor.setAttribute("download", `NovaQuiz_Backup_${new Date().toISOString().slice(0, 10)}.json`);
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
    else showToast("Đã xuất tệp Word (.docx) thành công!", "success");
  } catch (err) {
    console.error("Lỗi xuất Word:", err);
    showToast("Không thể tạo tệp Word: " + err.message, "danger");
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
    showToast("Không thể tạo tệp Word: " + err.message, "danger");
  }
}

// --- PWA INSTALLATION HELPER ---

function initPwaInstall() {
  const btnInstall = document.getElementById("btn-install-pwa");

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    AppState.deferredPrompt = e;
    if (btnInstall) {
      btnInstall.style.display = "inline-flex";
    }
  });

  if (btnInstall) {
    btnInstall.addEventListener("click", async () => {
      if (AppState.deferredPrompt) {
        AppState.deferredPrompt.prompt();
        const choice = await AppState.deferredPrompt.userChoice;
        if (choice && choice.outcome === "accepted") {
          showToast("Đang cài đặt ứng dụng NovaQuiz...", "success");
        }
        AppState.deferredPrompt = null;
        btnInstall.style.display = "none";
      } else {
        showToast("Để cài đặt trên Chrome/Edge: bấm vào biểu tượng Cài đặt trên thanh địa chỉ trình duyệt!", "info");
      }
    });
  }

  window.addEventListener("appinstalled", () => {
    showToast("NovaQuiz đã được cài đặt thành công!", "success");
    if (btnInstall) btnInstall.style.display = "none";
    AppState.deferredPrompt = null;
  });

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js?v=4.4.3")
        .then(reg => console.log("Service Worker đăng ký thành công:", reg.scope))
        .catch(err => console.log("Lỗi đăng ký Service Worker:", err));
    });
  }
}

// --- LEARNING ANALYTICS & PROGRESS ENGINE ---

function getQuizHistory() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.HISTORY);
    const entries = raw ? JSON.parse(raw) : [];
    return Array.isArray(entries) ? entries : [];
  } catch (e) {
    return [];
  }
}

function saveQuizHistory(record) {
  try {
    const history = getQuizHistory();
    history.unshift(record);
    if (history.length > 100) history.pop();
    localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(history));
  } catch (e) {
    console.error("Lỗi lưu lịch sử", e);
    showToast("Chưa lưu được kết quả vào lịch sử trên thiết bị.", "warning");
  }
}

function clearQuizHistory() {
  if (confirm("Bạn có chắc chắn muốn xóa toàn bộ lịch sử thi và thống kê không?")) {
    localStorage.removeItem(STORAGE_KEYS.HISTORY);
    renderAnalyticsModal();
    showToast("Đã xóa sạch lịch sử thi!", "info");
  }
}

function drawAnalyticsChart(history) {
  const canvas = document.getElementById("analytics-chart-canvas");
  const emptyNotice = document.getElementById("analytics-chart-empty");
  if (!canvas) return;

  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (!w || !h) return;
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);

  if (!history || history.length === 0) {
    if (emptyNotice) emptyNotice.style.display = "block";
    return;
  }
  if (emptyNotice) emptyNotice.style.display = "none";

  const data = [...history].slice(0, 12).reverse();

  const padLeft = w < 440 ? 32 : 45;
  const padRight = w < 440 ? 17 : 30;
  const padTop = 25;
  const padBottom = 28;
  const chartW = w - padLeft - padRight;
  const chartH = h - padTop - padBottom;

  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  const gridColor = isDark ? "rgba(255, 255, 255, 0.08)" : "rgba(0, 0, 0, 0.06)";
  const styles = getComputedStyle(document.documentElement);
  const textColor = styles.getPropertyValue("--text-muted").trim();
  const lineColor = styles.getPropertyValue("--primary").trim();

  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.font = "11px Inter, sans-serif";
  ctx.fillStyle = textColor;

  const ySteps = [0, 2.5, 5, 7.5, 10];
  ySteps.forEach(val => {
    const y = padTop + chartH - (val / 10) * chartH;
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(w - padRight, y);
    ctx.stroke();

    ctx.fillText(`${val}`, padLeft - 8, y);
  });

  const points = data.map((item, idx) => {
    const score = Math.max(0, Math.min(10, item.score10 !== undefined ? item.score10 : (item.percent / 10)));
    const x = padLeft + (data.length === 1 ? 0.5 : idx / (data.length - 1)) * chartW;
    const y = padTop + chartH - (score / 10) * chartH;
    return { x, y, score, percent: item.percent, title: item.quizTitle };
  });

  const grad = ctx.createLinearGradient(0, padTop, 0, padTop + chartH);
  grad.addColorStop(0, styles.getPropertyValue("--primary-glow").trim());
  grad.addColorStop(1, "transparent");

  ctx.beginPath();
  ctx.moveTo(points[0].x, padTop + chartH);
  points.forEach(p => ctx.lineTo(p.x, p.y));
  ctx.lineTo(points[points.length - 1].x, padTop + chartH);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.beginPath();
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  points.forEach((p, idx) => {
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.stroke();

  points.forEach((p, idx) => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
    ctx.fillStyle = styles.getPropertyValue("--bg-accent").trim();
    ctx.fill();
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fillStyle = lineColor;
    ctx.fill();

    ctx.fillStyle = styles.getPropertyValue("--text-main").trim();
    ctx.font = "bold 12px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    const roomForLabels = points.length < 2 || chartW / (points.length - 1) >= 26;
    if (roomForLabels || idx % 2 === (points.length - 1) % 2) ctx.fillText(`${p.score}`, p.x, p.y - 8);

    ctx.fillStyle = textColor;
    ctx.font = "10px Inter, sans-serif";
    ctx.textBaseline = "top";
    ctx.fillText(`#${idx + 1}`, p.x, padTop + chartH + 8);
  });
}

function renderAnalyticsModal() {
  const history = getQuizHistory();

  const totalTestsEl = document.getElementById("kpi-total-tests");
  const avgScoreEl = document.getElementById("kpi-avg-score");
  const bestScoreEl = document.getElementById("kpi-best-score");
  const totalTimeEl = document.getElementById("kpi-total-time");
  const historyListEl = document.getElementById("analytics-history-list");

  const totalCount = history.length;
  if (totalCount === 0) {
    if (totalTestsEl) totalTestsEl.textContent = "0";
    if (avgScoreEl) avgScoreEl.textContent = "0%";
    if (bestScoreEl) bestScoreEl.textContent = "0%";
    if (totalTimeEl) totalTimeEl.textContent = "0 phút";
    if (historyListEl) {
      historyListEl.innerHTML = `
        <div style="text-align: center; padding: 2rem; color: var(--text-muted); font-size: 0.9rem;">
          Chưa có lượt làm bài nào được lưu. Hãy thử làm một bài thi hoặc ôn tập để theo dõi tiến độ!
        </div>
      `;
    }
    drawAnalyticsChart([]);
    return;
  }

  const sumPercent = history.reduce((acc, h) => acc + (h.percent || 0), 0);
  const avgPercent = Math.round(sumPercent / totalCount);
  const bestPercent = Math.max(...history.map(h => h.percent || 0));
  const totalSeconds = history.reduce((acc, h) => acc + (h.timeSpent || 0), 0);
  const totalMinutes = Math.round(totalSeconds / 60);

  if (totalTestsEl) totalTestsEl.textContent = `${totalCount}`;
  if (avgScoreEl) avgScoreEl.textContent = `${avgPercent}%`;
  if (bestScoreEl) bestScoreEl.textContent = `${bestPercent}%`;
  if (totalTimeEl) totalTimeEl.textContent = `${totalMinutes} phút`;

  drawAnalyticsChart(history);

  if (historyListEl) {
    historyListEl.innerHTML = history.slice(0, 30).map(item => {
      const dateStr = item.timestamp ? new Date(item.timestamp).toLocaleString("vi-VN", {
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit"
      }) : "Vừa xong";
      const isPass = (item.percent || 0) >= 50;
      const badgeClass = item.mode === "EXAM" ? "badge-warning" : "badge-primary";
      const modeLabel = item.mode === "EXAM" ? "Thi thử" : (item.mode === "FLASHCARD" ? "Flashcard" : "Ôn tập");

      return `
        <div class="analytics-history-row" style="display: flex; justify-content: space-between; align-items: center; padding: 0.85rem 1rem; border-bottom: 1px solid var(--border-subtle); gap: 0.75rem;">
          <div style="flex: 1; min-width: 0;">
            <div style="display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.2rem;">
              <span class="badge ${badgeClass}" style="font-size: 0.7rem; padding: 0.15rem 0.45rem;">${modeLabel}</span>
              <strong style="font-size: 0.925rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(item.quizTitle)}</strong>
            </div>
            <div style="font-size: 0.775rem; color: var(--text-muted);">
              ${dateStr} • Đúng: ${item.correctCount || 0}/${item.total || 0} câu • Thời gian: ${Math.floor((item.timeSpent || 0) / 60)}p${(item.timeSpent || 0) % 60}s
            </div>
          </div>
          <div style="text-align: right; min-width: 75px;">
            <div style="font-weight: 800; font-size: 1.1rem; color: ${isPass ? 'var(--success)' : 'var(--danger)'};">
              ${item.score10 !== undefined ? item.score10 : ((item.percent / 10).toFixed(1))}/10
            </div>
            <div style="font-size: 0.75rem; color: var(--text-muted); font-weight: 600;">
              ${item.percent}%
            </div>
          </div>
        </div>
      `;
    }).join("");
  }
}

function openAnalyticsModal() {
  const modal = document.getElementById("modal-analytics");
  if (modal) modal.classList.add("open");
  renderAnalyticsModal();
}

function closeAnalyticsModal() {
  const modal = document.getElementById("modal-analytics");
  if (modal) modal.classList.remove("open");
}

function openShortcutsModal() {
  const modal = document.getElementById("modal-shortcuts");
  const toggle = document.getElementById("toggle-shortcuts-enabled");
  if (toggle) toggle.checked = isShortcutsEnabled();
  if (modal) modal.classList.add("open");
}

function closeShortcutsModal() {
  const modal = document.getElementById("modal-shortcuts");
  if (modal) modal.classList.remove("open");
}

// =============================================================================
// 12B. LIQUID GLASS 3.0 INTERACTIVE ENGINE (Spotlight & Liquid Ripple)
// =============================================================================

function initLiquidGlassInteractions() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  // 1. Dynamic Cursor Spotlight Lighting:
  // Tracks mouse position across glass cards and panels to cast specular light reflections
  document.addEventListener("mousemove", (e) => {
    const card = e.target.closest(
      ".quiz-card, .question-card-main, .option-btn, .mode-card, .creator-card, .upload-dropzone, .palette-sidebar, .result-card-header"
    );
    if (card) {
      const rect = card.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;
      card.style.setProperty("--mouse-x", `${x.toFixed(2)}%`);
      card.style.setProperty("--mouse-y", `${y.toFixed(2)}%`);
    }
  });

  // 2. Liquid Click Ripple & Radiant Flash:
  // Dynamically injects an expanding iridescent light wave upon clicking buttons and options
  document.addEventListener("click", (e) => {
    const target = e.target.closest(
      ".btn, .option-btn, .filter-chip, .palette-cell, .mode-card, .creator-tab, .btn-delete-card, .btn-flag"
    );
    if (!target || !e.detail) return;

    const rect = target.getBoundingClientRect();
    const ripple = document.createElement("span");
    ripple.className = "liquid-ripple";

    const size = Math.max(rect.width, rect.height) * 1.8;
    const x = e.clientX - rect.left - size / 2;
    const y = e.clientY - rect.top - size / 2;

    ripple.style.width = `${size}px`;
    ripple.style.height = `${size}px`;
    ripple.style.left = `${x}px`;
    ripple.style.top = `${y}px`;

    // Ensure parent has relative/absolute positioning
    const currentPos = window.getComputedStyle(target).position;
    if (currentPos === "static") {
      target.style.position = "relative";
    }

    target.appendChild(ripple);

    setTimeout(() => {
      ripple.remove();
    }, 600);
  });
}

// =============================================================================
// 13. GLOBAL EVENT LISTENERS & SETUP
// =============================================================================

document.addEventListener("DOMContentLoaded", () => {
  // 1. Initialize Theme, Liquid Glass Interactions & Load Quizzes
  Appearance.init();
  initFullscreen();
  initLiquidGlassInteractions();
  loadQuizzes();
  renderDashboard();
  setupAiImageOcr();

  // 2. Navigation & Theme
  document.getElementById("btn-nav-home").addEventListener("click", () => switchView("view-dashboard"));
  document.getElementById("btn-open-create").addEventListener("click", () => openCreator());
  document.getElementById("btn-nav-library").addEventListener("click", () => switchView("view-dashboard"));
  document.getElementById("btn-hero-create").addEventListener("click", () => {
    openCreator();
    document.querySelector('[data-tab="tab-upload-file"]').click();
  });
  document.getElementById("btn-hero-ai").addEventListener("click", () => {
    resetCreatorForm();
    openAiGeneratorModal();
  });
  document.getElementById("btn-back-from-creator").addEventListener("click", () => {
    resetCreatorForm();
    switchView("view-dashboard");
  });
  document.getElementById("btn-cancel-creator").addEventListener("click", () => {
    resetCreatorForm();
    switchView("view-dashboard");
  });
  document.getElementById("btn-result-to-home").addEventListener("click", () => switchView("view-dashboard"));

  // 3. Search & Category Filters
  const searchInput = document.getElementById("search-input");
  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      AppState.searchQuery = e.target.value;
      renderDashboard();
    });
  }

  initLibraryControls();
  const compactEditor = window.matchMedia("(max-width: 900px)");
  const guide = document.querySelector(".paste-workspace details");
  guide.open = !compactEditor.matches;
  compactEditor.addEventListener("change", () => { guide.open = !compactEditor.matches; });

  // 4. Backup & Restore JSON & Xóa tất cả đề
  document.getElementById("btn-export-all").addEventListener("click", exportAllQuizzes);
  const importInput = document.getElementById("input-import-json");
  document.getElementById("btn-import-all").addEventListener("click", () => {
    importInput.value = "";
    importInput.click();
  });
  importInput.addEventListener("change", (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFileUpload(e.target.files[0]);
    }
  });

  const btnDeleteAll = document.getElementById("btn-delete-all-quizzes");
  if (btnDeleteAll) {
    btnDeleteAll.addEventListener("click", deleteAllQuizzes);
  }

  // 5. Creator Tabs (Đồng bộ hai chiều giữa Dán văn bản nhanh và Soạn thủ công)
  document.querySelectorAll(".creator-tab[data-tab]").forEach(tab => {
    tab.addEventListener("click", () => {
      const prevActive = document.querySelector(".creator-tab[data-tab].active");
      const prevTabId = prevActive ? prevActive.getAttribute("data-tab") : null;
      const targetId = tab.getAttribute("data-tab");

      if (prevTabId === targetId) return;
      const input = document.getElementById("smart-text-input");
      // Giữ nguyên cả câu đang soạn dở nếu người dùng chỉ xem tab văn bản.
      if (targetId === "tab-manual-builder" && input.value !== manualTextSnapshot) {
        const parsed = parseRawQuestions(input.value);
        if (input.value.trim() && (!parsed.totalCount || parsed.skippedCount)) {
          refreshSmartParsePreview(parsed);
          showParseIssues("parse-issues");
          showToast("Hãy kiểm tra các câu chưa đọc được trước khi chuyển sang soạn thủ công.", "warning");
          return;
        }
        manualQuestionsList = parsed.questions;
        renderManualQuestions();
      } else if (prevTabId === "tab-manual-builder") {
        input.value = convertQuestionsToSmartText(manualQuestionsList);
        manualTextSnapshot = input.value;
        updateSmartParsePreview();
      }

      document.querySelectorAll(".creator-tab[data-tab]").forEach(t => t.classList.remove("active"));
      tab.classList.add("active");
      document.querySelectorAll(".tab-pane").forEach(p => p.style.display = "none");
      const targetPane = document.getElementById(targetId);
      if (targetPane) targetPane.style.display = "block";
    });
  });

  // Smart Paste input listener
  const smartTextarea = document.getElementById("smart-text-input");
  document.getElementById("parse-stat-invalid-container").addEventListener("click", () => showParseIssues("parse-issues"));
  const editTextarea = document.getElementById("edit-quiz-raw-text");
  editTextarea.addEventListener("input", debounce(() => {
    if (editRawSnapshot !== null) renderParseIssues(editTextarea, parseRawQuestions(editTextarea.value, false).issues);
  }, 250));
  if (smartTextarea) {
    smartTextarea.addEventListener("input", () => {
      manualTextSnapshot = null;
      updateSmartParsePreview();
    });
    smartTextarea.addEventListener("paste", () => setTimeout(updateSmartParsePreview, 50));
  }

  // Nút xóa trắng văn bản trong Creator
  const btnClearSmartText = document.getElementById("btn-clear-smart-text");
  if (btnClearSmartText) {
    btnClearSmartText.addEventListener("click", clearSmartTextInput);
  }

  // Toggle detail preview list
  const togglePreviewBtn = document.getElementById("btn-toggle-parsed-preview");
  if (togglePreviewBtn) {
    togglePreviewBtn.addEventListener("click", () => {
      const container = document.getElementById("parsed-preview-container");
      const isVisible = container.style.display !== "none";
      container.style.display = isVisible ? "none" : "block";
      togglePreviewBtn.textContent = isVisible 
        ? "Xem chi tiết các câu đã phân tích" 
        : "Ẩn danh sách câu phân tích";
      if (!isVisible) {
        const parsed = parseRawQuestions(smartTextarea.value);
        renderParsedQuestionsList(parsed);
      }
    });
  }

  // File dropzone in creator
  const dropzone = document.getElementById("upload-dropzone");
  const fileUploader = document.getElementById("file-uploader");
  if (dropzone && fileUploader) {
    dropzone.addEventListener("click", e => {
      if (e.target !== fileUploader) fileUploader.click();
    });
    fileUploader.addEventListener("change", (e) => {
      if (e.target.files && e.target.files[0]) {
        handleFileUpload(e.target.files[0]);
        fileUploader.value = "";
      }
    });
    dropzone.addEventListener("dragover", (e) => {
      e.preventDefault();
      dropzone.classList.add("dragover");
    });
    dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
    dropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      dropzone.classList.remove("dragover");
      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleFileUpload(e.dataTransfer.files[0]);
      }
    });
  }

  // Nút Sửa chính tả tất cả câu hỏi trong Tab Soạn Thảo Thủ Công (Tab 3)
  const btnFixSpellingManualAll = document.getElementById("btn-fix-spelling-manual-all");
  if (btnFixSpellingManualAll) {
    btnFixSpellingManualAll.addEventListener("click", fixSpellingManualQuestionsAll);
  }

  // Cấu hình mô hình AI (Google Gemini / DeepSeek)
  const providerSelect = document.getElementById("select-ai-provider");
  const selectModel = document.getElementById("select-gemini-model");
  const modelBadge = document.getElementById("gemini-model-badge-info");
  const containerCustomModel = document.getElementById("container-custom-gemini-model");
  const inputCustomModel = document.getElementById("input-custom-gemini-model");

  const setActiveModelForProvider = (provider, modelVal) => {
    if (provider === "deepseek") {
      activeDeepSeekModel = normalizeDeepSeekModelId(modelVal);
      setSavedDeepSeekModel(activeDeepSeekModel);
      return activeDeepSeekModel;
    }
    activeGeminiModel = normalizeGeminiModelId(modelVal);
    setSavedGeminiModel(activeGeminiModel);
    return activeGeminiModel;
  };

  if (selectModel) {
    selectModel.addEventListener("change", () => {
      const provider = getActiveAiProvider();
      const defaultModel = getProviderDefaultModel(provider);
      const val = selectModel.value;
      if (val === "custom") {
        if (containerCustomModel) containerCustomModel.style.display = "block";
        if (inputCustomModel) {
          const customVal = inputCustomModel.value.trim() || getSavedAiCustomModel(provider) || defaultModel;
          inputCustomModel.value = customVal;
          inputCustomModel.focus();
          const active = setActiveModelForProvider(provider, customVal);
          if (modelBadge) modelBadge.textContent = `Đang chọn: ${active}`;
        }
      } else {
        if (containerCustomModel) containerCustomModel.style.display = "none";
        const isExplicit = !!(val && val !== "auto");
        const active = setActiveModelForProvider(provider, isExplicit ? val : defaultModel);
        if (modelBadge) modelBadge.textContent = isExplicit ? `Đang chọn: ${active}` : `Mặc định: ${active}`;
        if (isExplicit) showToast(`Đã chuyển sang mô hình ${getAiProviderLabel(provider)}: ${active}`, "info");
      }
    });
  }

  if (inputCustomModel) {
    inputCustomModel.addEventListener("input", () => {
      const customVal = inputCustomModel.value.trim();
      if (!customVal) return;
      const provider = getActiveAiProvider();
      const active = setActiveModelForProvider(provider, customVal);
      setSavedAiCustomModel(customVal, provider);
      if (modelBadge) modelBadge.textContent = `Đang chọn: ${active}`;
    });
  }

  // Điều khiển mức suy nghĩ (thinkingLevel) cho cả 2 modal AI, theo nhà cung cấp đang chọn
  const selectThinking = document.getElementById("select-gemini-thinking");
  const genThinkingSelect = document.getElementById("ai-gen-thinking-level");
  refreshAiProviderUi(getActiveAiProvider());
  const syncThinkingSelectors = (value, except) => {
    [selectThinking, genThinkingSelect].forEach(sel => {
      if (sel && sel !== except && Array.from(sel.options).some(o => o.value === value)) {
        sel.value = value;
      }
    });
  };
  const handleThinkingChange = (sel) => {
    if (!sel) return;
    sel.addEventListener("change", () => {
      const provider = getActiveAiProvider();
      const saved = setSavedAiThinkingLevel(sel.value, provider);
      syncThinkingSelectors(saved, sel);
      showToast(`Đã đặt mức suy nghĩ AI (${getAiProviderLabel(provider)}): ${saved === "auto" ? "mặc định của mô hình" : saved}`, "info");
    });
  };
  handleThinkingChange(selectThinking);
  handleThinkingChange(genThinkingSelect);

  // Modal AI & Handler
  const btnOpenGemini = document.getElementById("btn-open-gemini-modal");
  const modalGemini = document.getElementById("modal-ai-gemini");
  const inputGeminiKey = document.getElementById("input-gemini-api-key");
  const testResultDiv = document.getElementById("gemini-key-test-result");

  const resetKeyTestResult = () => {
    if (testResultDiv) {
      testResultDiv.style.display = "none";
      testResultDiv.innerHTML = "";
    }
  };

  const switchAiProvider = (newProvider, sourceKeyInput) => {
    const previousProvider = getActiveAiProvider();
    const targetProvider = newProvider === "deepseek" ? "deepseek" : "gemini";
    if (targetProvider === previousProvider) {
      refreshAiProviderUi(targetProvider);
      return;
    }
    const typedKey = sourceKeyInput ? sourceKeyInput.value.trim() : "";
    if (typedKey) setSavedAiKey(typedKey, previousProvider);
    const provider = setActiveAiProvider(targetProvider);
    refreshAiProviderUi(provider);
    resetKeyTestResult();
    showToast(`Đã chuyển nhà cung cấp AI: ${getAiProviderLabel(provider)}`, "info");
  };

  if (providerSelect) {
    providerSelect.value = getActiveAiProvider();
    providerSelect.addEventListener("change", () => {
      switchAiProvider(providerSelect.value, inputGeminiKey);
    });
  }

  const genProviderSelect = document.getElementById("ai-gen-provider-select");
  if (genProviderSelect) {
    genProviderSelect.value = getActiveAiProvider();
    genProviderSelect.addEventListener("change", () => {
      switchAiProvider(genProviderSelect.value, document.getElementById("ai-gen-key-input"));
    });
  }

  if (btnOpenGemini && modalGemini) {
    btnOpenGemini.addEventListener("click", () => {
      refreshAiProviderUi(getActiveAiProvider());
      resetKeyTestResult();
      modalGemini.classList.add("open");
    });
  }

  const btnCloseGemini = document.getElementById("btn-close-gemini-modal");
  const btnCancelGemini = document.getElementById("btn-cancel-gemini");
  if (btnCloseGemini) btnCloseGemini.addEventListener("click", () => modalGemini.classList.remove("open"));
  if (btnCancelGemini) btnCancelGemini.addEventListener("click", () => modalGemini.classList.remove("open"));

  // Nút kiểm tra API Key
  const btnTestKey = document.getElementById("btn-test-gemini-key");
  if (btnTestKey) {
    btnTestKey.addEventListener("click", () => {
      testAiApiKey(inputGeminiKey ? inputGeminiKey.value : "");
    });
  }

  const btnUseOfflineAiModal = document.getElementById("btn-use-offline-ai-modal");
  if (btnUseOfflineAiModal) {
    btnUseOfflineAiModal.addEventListener("click", () => {
      const textarea = document.getElementById("smart-text-input");
      if (!textarea || !textarea.value.trim()) {
        showToast("Chưa có nội dung đề thi trong khung văn bản!", "warning");
        return;
      }
      const beforeText = textarea.value;
      const selectedTask = document.querySelector('input[name="ai-task"]:checked')?.value || "fix-spelling-only";

      if (selectedTask === "fix-spelling-only") {
        const cleaned = fixSpellingAndFormattingKeepAnswers(beforeText);
        textarea.value = cleaned;
        updateSmartParsePreview();
        modalGemini.classList.remove("open");
        showToast("✓ Đã sửa sạch toàn bộ lỗi chính tả & định dạng OCR mà không thay đổi bất kỳ đáp án nào!", "success");
      } else {
        const auditResult = offlineAuditAndFixExam(textarea.value);
        textarea.value = auditResult.cleanedText;
        updateSmartParsePreview();
        modalGemini.classList.remove("open");
        processAndShowAiAuditDiff(beforeText, auditResult.cleanedText);
      }
    });
  }

  const btnExecuteGemini = document.getElementById("btn-execute-gemini");
  if (btnExecuteGemini) {
    btnExecuteGemini.addEventListener("click", async () => {
      const textarea = document.getElementById("smart-text-input");
      if (!textarea || !textarea.value.trim()) {
        showToast("Chưa có nội dung đề thi trong khung văn bản!", "danger");
        return;
      }

      const beforeText = textarea.value;
      const key = inputGeminiKey ? inputGeminiKey.value.trim() : "";
      const selectedTask = document.querySelector('input[name="ai-task"]:checked')?.value || "fix-spelling-only";

      if (!key) {
        if (selectedTask === "fix-spelling-only") {
          showToast("Chưa có API Key! Hệ thống chuyển sang Sửa chính tả & OCR Offline siêu tốc...", "info");
          const cleaned = fixSpellingAndFormattingKeepAnswers(textarea.value);
          textarea.value = cleaned;
          updateSmartParsePreview();
          modalGemini.classList.remove("open");
          showToast("✓ Đã sửa sạch toàn bộ lỗi chính tả & định dạng OCR mà không thay đổi bất kỳ đáp án nào!", "success");
          return;
        } else {
          showToast("Bạn chưa nhập API Key! Hệ thống kích hoạt bộ lọc & rà soát AI Offline...", "warning");
          const auditResult = offlineAuditAndFixExam(textarea.value);
          textarea.value = auditResult.cleanedText;
          updateSmartParsePreview();
          modalGemini.classList.remove("open");
          processAndShowAiAuditDiff(beforeText, auditResult.cleanedText);
          return;
        }
      }
      const provider = getActiveAiProvider();
      setSavedAiKey(key, provider);

      if (selectThinking) setSavedAiThinkingLevel(selectThinking.value, provider);

      let modelChoice = selectModel ? selectModel.value : getProviderDefaultModel(provider);
      if (modelChoice === "custom") {
        modelChoice = (inputCustomModel ? inputCustomModel.value.trim() : "") || getProviderDefaultModel(provider);
      } else if (modelChoice === "auto") {
        modelChoice = getProviderDefaultModel(provider);
      }
      modelChoice = normalizeProviderModelId(provider, modelChoice);

      const activeModel = setActiveModelForProvider(provider, modelChoice);
      if (modelBadge) modelBadge.textContent = `Đang chọn: ${activeModel}`;

      const loadingEl = document.getElementById("ai-loading-indicator");
      if (loadingEl) loadingEl.style.display = "block";
      btnExecuteGemini.disabled = true;

      try {
        const enhancedText = await callGeminiAiEnhancer(textarea.value, key, selectedTask);
        textarea.value = enhancedText;
        updateSmartParsePreview();
        modalGemini.classList.remove("open");
        if (selectedTask === "audit-correct" || selectedTask === "full-solve") {
          processAndShowAiAuditDiff(beforeText, enhancedText);
        } else if (selectedTask === "fix-spelling-only") {
          showToast("✓ AI đã sửa sạch lỗi chính tả & làm đẹp đề thi mà vẫn giữ nguyên 100% đáp án!", "success");
        } else {
          showToast("AI đã hoàn tất xử lý đề thi!", "success");
        }
      } catch (err) {
        console.error("AI Error:", err);
        showToast(`Lỗi AI: ${err.message}`, "danger");
      } finally {
        if (loadingEl) loadingEl.style.display = "none";
        btnExecuteGemini.disabled = false;
      }
    });
  }

  // AI Tutor For Wrong Questions Listeners
  const btnAiTutor = document.getElementById("btn-ai-tutor-wrongs");
  const btnAiTutorSub = document.getElementById("btn-ai-tutor-wrongs-sub");
  if (btnAiTutor) btnAiTutor.addEventListener("click", openAiTutorForWrongQuestions);
  if (btnAiTutorSub) btnAiTutorSub.addEventListener("click", openAiTutorForWrongQuestions);

  const modalAiTutor = document.getElementById("modal-ai-tutor");
  const btnCloseAiTutor = document.getElementById("btn-close-ai-tutor");
  const btnCloseAiTutorFooter = document.getElementById("btn-close-ai-tutor-footer");
  if (btnCloseAiTutor && modalAiTutor) btnCloseAiTutor.addEventListener("click", () => modalAiTutor.classList.remove("open"));
  if (btnCloseAiTutorFooter && modalAiTutor) btnCloseAiTutorFooter.addEventListener("click", () => modalAiTutor.classList.remove("open"));


  // Image zoom lightbox handler
  const zoomOverlay = document.getElementById("image-zoom-overlay");
  if (zoomOverlay) {
    zoomOverlay.addEventListener("click", () => zoomOverlay.classList.remove("open"));
  }

  // Manual builder Add button
  document.getElementById("btn-add-manual-q").addEventListener("click", addManualQuestion);

  // Save Quiz button
  document.getElementById("btn-save-quiz").addEventListener("click", () => saveCurrentQuiz(false));

  // Save & Start Quiz immediately button
  const btnSaveAndStart = document.getElementById("btn-save-and-start-quiz");
  if (btnSaveAndStart) {
    btnSaveAndStart.addEventListener("click", () => saveCurrentQuiz(true));
  }

  // Save as copy button
  const btnSaveAsCopy = document.getElementById("btn-save-as-copy-quiz");
  if (btnSaveAsCopy) {
    btnSaveAsCopy.addEventListener("click", () => saveCurrentQuiz(false, true));
  }

  // Setup modal edit quiz button
  const btnSetupEditQuiz = document.getElementById("btn-setup-edit-quiz");
  if (btnSetupEditQuiz) {
    btnSetupEditQuiz.addEventListener("click", () => {
      if (targetQuizForSetup) {
        const qId = targetQuizForSetup.id;
        closeSetupModal();
        openEditQuiz(qId);
      }
    });
  }

  // Result view edit quiz button
  const btnEditCurrentResult = document.getElementById("btn-edit-current-quiz-result");
  if (btnEditCurrentResult) {
    btnEditCurrentResult.addEventListener("click", () => {
      if (AppState.session && AppState.session.quizId) {
        openEditQuiz(AppState.session.quizId);
      }
    });
  }

  // 5B. Dedicated Edit Quiz View Listeners
  const btnBackEditQuiz = document.getElementById("btn-back-from-edit-quiz");
  if (btnBackEditQuiz) btnBackEditQuiz.addEventListener("click", () => switchView("view-dashboard"));

  const btnCancelEditTop = document.getElementById("btn-edit-quiz-cancel-top");
  if (btnCancelEditTop) btnCancelEditTop.addEventListener("click", () => switchView("view-dashboard"));

  const btnCancelEditBottom = document.getElementById("btn-edit-quiz-cancel-bottom");
  if (btnCancelEditBottom) btnCancelEditBottom.addEventListener("click", () => switchView("view-dashboard"));

  const btnSaveEditTop = document.getElementById("btn-edit-quiz-save-top");
  if (btnSaveEditTop) btnSaveEditTop.addEventListener("click", () => saveEditedQuiz(false));

  const btnSaveEditBottom = document.getElementById("btn-edit-quiz-save-bottom");
  if (btnSaveEditBottom) btnSaveEditBottom.addEventListener("click", () => saveEditedQuiz(false));

  const btnSaveCopyTop = document.getElementById("btn-edit-quiz-save-copy-top");
  if (btnSaveCopyTop) btnSaveCopyTop.addEventListener("click", () => saveEditedQuiz(true));

  const btnSaveCopyBottom = document.getElementById("btn-edit-quiz-save-copy-bottom");
  if (btnSaveCopyBottom) btnSaveCopyBottom.addEventListener("click", () => saveEditedQuiz(true));

  const tabBtnEditCards = document.getElementById("tab-btn-edit-cards");
  if (tabBtnEditCards) tabBtnEditCards.addEventListener("click", () => switchEditQuizTab("edit-tab-cards"));

  const tabBtnEditText = document.getElementById("tab-btn-edit-text");
  if (tabBtnEditText) tabBtnEditText.addEventListener("click", () => switchEditQuizTab("edit-tab-text"));

  const btnAddQTop = document.getElementById("btn-edit-add-question-top");
  if (btnAddQTop) btnAddQTop.addEventListener("click", addNewEditQuestion);

  const btnAddQBottom = document.getElementById("btn-edit-add-question-bottom");
  if (btnAddQBottom) btnAddQBottom.addEventListener("click", addNewEditQuestion);

  const btnSyncFromText = document.getElementById("btn-edit-sync-from-text");
  if (btnSyncFromText) btnSyncFromText.addEventListener("click", syncEditQuestionsFromRawText);

  // 6. Setup Modal Listeners
  document.getElementById("btn-close-setup-modal").addEventListener("click", closeSetupModal);
  document.getElementById("btn-cancel-setup").addEventListener("click", closeSetupModal);
  document.getElementById("mode-card-practice").addEventListener("click", () => updateModeSelectionCards("PRACTICE"));
  document.getElementById("mode-card-exam").addEventListener("click", () => updateModeSelectionCards("EXAM"));
  const modeCardFlashcard = document.getElementById("mode-card-flashcard");
  if (modeCardFlashcard) {
    modeCardFlashcard.addEventListener("click", () => updateModeSelectionCards("FLASHCARD"));
  }
  const modeCardSurvival = document.getElementById("mode-card-survival");
  if (modeCardSurvival) {
    modeCardSurvival.addEventListener("click", () => updateModeSelectionCards("SURVIVAL"));
  }
  document.getElementById("btn-start-quiz-now").addEventListener("click", startQuizSession);

  // Click outside setup modal to close
  const setupModal = document.getElementById("modal-setup");
  if (setupModal) {
    setupModal.addEventListener("click", (e) => {
      if (e.target === setupModal) closeSetupModal();
    });
  }

  // 7. Runner Controls
  document.getElementById("btn-prev-question").addEventListener("click", () => {
    loadQuestion(AppState.session.currentIndex - 1);
  });
  document.getElementById("btn-next-question").addEventListener("click", () => {
    if (AppState.session.currentIndex === AppState.session.questions.length - 1) {
      handleFinishQuizRequest();
    } else {
      loadQuestion(AppState.session.currentIndex + 1);
    }
  });

  const mobilePaletteBtn = document.getElementById("btn-mobile-palette");
  if (mobilePaletteBtn) {
    mobilePaletteBtn.addEventListener("click", () => {
      const paletteEl = document.querySelector(".palette-sidebar");
      if (paletteEl) {
        paletteEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    });
  }

  document.getElementById("btn-flag-question").addEventListener("click", toggleFlagCurrentQuestion);
  const btnToggleFlashcard = document.getElementById("btn-toggle-flashcard-mode");
  if (btnToggleFlashcard) btnToggleFlashcard.addEventListener("click", toggleFlashcardMode);

  // Flashcard flip on click
  const flashcardEl = document.getElementById("flashcard-element");
  if (flashcardEl) {
    flashcardEl.addEventListener("click", () => {
      if (flashcardSwipeState.draggedDistance < 10) flipFlashcard();
    });
  }

  // Flashcard Action Buttons
  const btnFlashcardFlip = document.getElementById("btn-flashcard-flip-btn");
  if (btnFlashcardFlip) btnFlashcardFlip.addEventListener("click", flipFlashcard);

  const btnFlashcardMastered = document.getElementById("btn-flashcard-mastered");
  if (btnFlashcardMastered) btnFlashcardMastered.addEventListener("click", markFlashcardMastered);

  const btnFlashcardNeedReview = document.getElementById("btn-flashcard-need-review");
  if (btnFlashcardNeedReview) btnFlashcardNeedReview.addEventListener("click", markFlashcardNeedReview);

  // Sound toggle
  const btnSoundToggle = document.getElementById("btn-sound-toggle");
  if (btnSoundToggle) btnSoundToggle.addEventListener("click", toggleSoundSetting);

  // Analytics Modal buttons
  const btnOpenAnalytics = document.getElementById("btn-open-analytics");
  if (btnOpenAnalytics) btnOpenAnalytics.addEventListener("click", openAnalyticsModal);
  window.addEventListener("resize", () => {
    if (document.querySelector("#modal-analytics.open")) drawAnalyticsChart(getQuizHistory());
  });

  const btnCloseAnalytics = document.getElementById("btn-close-analytics");
  if (btnCloseAnalytics) btnCloseAnalytics.addEventListener("click", closeAnalyticsModal);

  const btnCloseAnalyticsFooter = document.getElementById("btn-close-analytics-footer");
  if (btnCloseAnalyticsFooter) btnCloseAnalyticsFooter.addEventListener("click", closeAnalyticsModal);

  const btnClearHistory = document.getElementById("btn-clear-test-history");
  if (btnClearHistory) btnClearHistory.addEventListener("click", clearQuizHistory);

  // Shortcuts Modal buttons
  const btnOpenShortcuts = document.getElementById("btn-open-shortcuts");
  if (btnOpenShortcuts) btnOpenShortcuts.addEventListener("click", openShortcutsModal);

  const btnCloseShortcuts = document.getElementById("btn-close-shortcuts");
  if (btnCloseShortcuts) btnCloseShortcuts.addEventListener("click", closeShortcutsModal);

  const btnCloseShortcutsFooter = document.getElementById("btn-close-shortcuts-footer");
  if (btnCloseShortcutsFooter) btnCloseShortcutsFooter.addEventListener("click", closeShortcutsModal);

  const toggleShortcutsModal = document.getElementById("toggle-shortcuts-enabled");
  if (toggleShortcutsModal) {
    toggleShortcutsModal.checked = isShortcutsEnabled();
    toggleShortcutsModal.addEventListener("change", (e) => {
      setShortcutsEnabled(e.target.checked);
      showToast(e.target.checked ? "Đã bật Bàn phím Pro" : "Đã tắt Bàn phím Pro", "info");
    });
  }

  const toggleSetupShortcuts = document.getElementById("toggle-setup-shortcuts");
  if (toggleSetupShortcuts) {
    toggleSetupShortcuts.addEventListener("change", (e) => {
      setShortcutsEnabled(e.target.checked);
    });
  }

  // Result Exports (Word .docx)
  const btnExportDocxRes = document.getElementById("btn-export-docx-result");
  if (btnExportDocxRes) btnExportDocxRes.addEventListener("click", exportCurrentResultDocx);

  // Update initial sound icons
  updateSoundUI();

  document.getElementById("btn-finish-quiz").addEventListener("click", handleFinishQuizRequest);
  document.getElementById("btn-cancel-submit").addEventListener("click", () => {
    document.getElementById("modal-confirm-submit").classList.remove("open");
  });
  document.getElementById("btn-confirm-submit").addEventListener("click", () => submitQuiz(false));

  // Modal xác nhận xóa đề thi
  const btnCloseDeleteModal = document.getElementById("btn-close-delete-modal");
  if (btnCloseDeleteModal) btnCloseDeleteModal.addEventListener("click", closeDeleteQuizModal);

  const btnCancelDelete = document.getElementById("btn-cancel-delete");
  if (btnCancelDelete) btnCancelDelete.addEventListener("click", closeDeleteQuizModal);

  const btnConfirmDelete = document.getElementById("btn-confirm-delete-action");
  if (btnConfirmDelete) btnConfirmDelete.addEventListener("click", confirmDeleteQuizAction);

  const modalDelete = document.getElementById("modal-confirm-delete");
  if (modalDelete) {
    modalDelete.addEventListener("click", (e) => {
      if (e.target === modalDelete) closeDeleteQuizModal();
    });
  }

  document.getElementById("btn-quit-quiz").addEventListener("click", () => {
    if (confirm("Bạn có chắc muốn thoát phiên làm bài này? Tiến độ chưa lưu sẽ bị mất.")) {
      switchView("view-dashboard");
    }
  });

  // Nút Làm Lại Từ Đầu trong lúc làm bài
  const btnRunnerRestart = document.getElementById("btn-runner-restart");
  if (btnRunnerRestart) btnRunnerRestart.addEventListener("click", restartCurrentQuizSession);

  // 8. Results screen actions
  document.getElementById("btn-retry-all").addEventListener("click", retryAllQuestions);
  document.getElementById("btn-retry-wrongs").addEventListener("click", retryWrongQuestions);

  const reviewFilters = document.getElementById("review-filters");
  if (reviewFilters) {
    reviewFilters.addEventListener("click", (e) => {
      const chip = e.target.closest(".filter-chip");
      if (!chip) return;
      reviewFilters.querySelectorAll(".filter-chip").forEach(c => c.classList.remove("active"));
      chip.classList.add("active");
      const filter = chip.getAttribute("data-review-filter") || "ALL";
      renderReviewList(filter);
    });
  }

  // 9. Keyboard Shortcuts for power users
  window.addEventListener("keydown", (e) => {
    if (document.getElementById("appearance-panel").open) return;
    // Ignore when typing in inputs/textareas/contenteditables
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.("input, textarea, select") || e.target.isContentEditable) return;

    // Global: Escape closes modals
    if (e.key === "Escape") {
      if (document.getElementById("modal-survival-gameover")?.classList.contains("open")) {
        document.getElementById("btn-survival-quit")?.click();
        return;
      }
      const openModals = document.querySelectorAll(".modal-backdrop.open");
      openModals.forEach(m => m.classList.remove("open"));
      const zoom = document.getElementById("image-zoom-overlay");
      if (zoom) zoom.classList.remove("open");
      return;
    }

    // Global: ? or Shift+/ opens shortcuts modal
    if (e.key === "?" || (e.shiftKey && e.key === "/")) {
      e.preventDefault();
      openShortcutsModal();
      return;
    }

    if (!isShortcutsEnabled()) return;
    if (e.key.toLowerCase() === "s") return toggleSoundSetting();
    if (e.key.toLowerCase() === "t") return Appearance.toggleTheme();

    // Only active in runner view for the rest
    const runnerView = document.getElementById("view-runner");
    if (!runnerView || !runnerView.classList.contains("active")) return;
    if (AppState.session.isSubmitted || document.querySelector(".modal-backdrop.open, #image-zoom-overlay.open")) return;

    const curIdx = AppState.session.currentIndex;
    const curQ = AppState.session.questions[curIdx];
    if (!curQ) return;

    const key = e.key.toUpperCase();

    // Arrow navigation or J/K vim style
    if (AppState.session.mode === "SURVIVAL" && ["ARROWLEFT", "ARROWRIGHT", "J", "K"].includes(key)) return;
    if (e.key === "ArrowLeft" || key === "J") {
      if (curIdx > 0) loadQuestion(curIdx - 1);
    } else if (e.key === "ArrowRight" || key === "K") {
      if (curIdx < AppState.session.questions.length - 1) {
        loadQuestion(curIdx + 1);
      } else {
        handleFinishQuizRequest();
      }
    }

    // Spacebar to flip flashcard
    if (e.key === " " && AppState.session.isFlashcard) {
      e.preventDefault();
      flipFlashcard();
      return;
    }

    // Flashcard action keys: 1 (Need Review) / 2 (Mastered)
    if (AppState.session.isFlashcard) {
      if (key === "1") {
        markFlashcardNeedReview();
        return;
      }
      if (key === "2") {
        markFlashcardMastered();
        return;
      }
    }

    // Flag toggle: F
    if (key === "F") {
      toggleFlagCurrentQuestion();
      return;
    }

    // Zen Mode toggle: Z
    if (key === "Z") {
      toggleZenMode();
      return;
    }

    // Multiple choice option keys A, B, C, D or 1, 2, 3, 4
    if (!AppState.session.isFlashcard) {
      let optionIdx = -1;
      if (key === "A" || key === "1") optionIdx = 0;
      else if (key === "B" || key === "2") optionIdx = 1;
      else if (key === "C" || key === "3") optionIdx = 2;
      else if (key === "D" || key === "4") optionIdx = 3;
      else if (key === "E" || key === "5") optionIdx = 4;

      if (optionIdx >= 0 && optionIdx < curQ.options.length) {
        selectOption(curIdx, optionIdx);
      }
    }
  });
});

// =============================================================================
// AI TUTOR & WRONG QUESTIONS REVIEW ENGINE
// =============================================================================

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

  modal.classList.add("open");
  const activeProvider = getActiveAiProvider();
  const savedKey = getSavedAiKey(activeProvider);
  const modelName = getSavedAiModel(activeProvider);
  if (modelBadge) modelBadge.textContent = savedKey ? `${getAiProviderLabel(activeProvider)} · ${modelName}` : "AI Gia Sư (Sư phạm)";

  modalBody.innerHTML = `
    <div style="text-align: center; padding: 2.5rem 1rem;">
      <div style="font-size: 2.2rem; margin-bottom: 0.75rem; animation: pulse 1s infinite;">✦</div>
      <div style="font-weight: 700; color: var(--primary); font-size: 1.1rem;">Gia Sư AI đang phân tích chi tiết ${wrongItems.length} câu bạn làm sai...</div>
      <div style="font-size: 0.85rem; color: var(--text-muted); margin-top: 0.35rem;">Đang tìm nguyên nhân bạn chọn nhầm, phân tích bẫy nhận thức và mẹo ghi nhớ.</div>
    </div>
  `;

  if (savedKey) {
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

      const aiResponse = await callGeminiAiEnhancer(tutorPrompt, savedKey, "tutor-custom");
      renderAiTutorAnalysis(wrongItems, aiResponse);
      return;
    } catch (err) {
      console.warn("AI Tutor call failed, falling back to local analysis:", err);
      showToast("Kết nối AI quá hạn hoặc lỗi mạng, đã chuyển sang lời giải kiến thức trọng tâm!", "info");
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
// VERSION 3.1 ENHANCEMENTS: MISTAKE VAULT, NEON CONFETTI, ZEN MODE & A4 PRINT
// =============================================================================

// --- 1. SỔ TAY CÂU HỎI SAI (MISTAKE VAULT) ---
function getMistakeVault() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.MISTAKE_VAULT);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return [];
  }
}

function saveMistakeVault(list) {
  try {
    localStorage.setItem(STORAGE_KEYS.MISTAKE_VAULT, JSON.stringify(list));
    updateMistakeVaultBadge();
    return true;
  } catch (e) {
    console.error("Lỗi khi lưu Sổ tay câu sai:", e);
    showToast("Chưa lưu được thay đổi trong sổ tay câu sai.", "warning");
    return false;
  }
}

function updateMistakeVaultBadge() {
  const list = getMistakeVault();
  const countEl = document.getElementById("mistake-vault-count");
  const modalCountEl = document.getElementById("mistake-vault-modal-count");
  if (countEl) countEl.textContent = list.length;
  if (modalCountEl) modalCountEl.textContent = list.length;
}

function addMistakesToVault(wrongQuestions, sourceTitle = "") {
  if (!Array.isArray(wrongQuestions) || wrongQuestions.length === 0) return;
  const current = getMistakeVault();

  wrongQuestions.forEach(q => {
    // Cùng đề bài có thể có hình hoặc đáp án khác nhau. Thứ tự phương án có thể đã bị đảo.
    const existingIdx = current.findIndex(item =>
      item.text.trim() === q.text.trim() &&
      JSON.stringify(getQuestionImages(item)) === JSON.stringify(getQuestionImages(q)) &&
      item.options[item.correctIndex] === q.options[q.correctIndex] &&
      JSON.stringify([...item.options].sort()) === JSON.stringify([...q.options].sort())
    );
    if (existingIdx !== -1) {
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
        image: q.image || null,
        images: q.images?.length > 1 ? q.images : undefined,
        sourceQuizTitle: sourceTitle,
        wrongCount: 1,
        lastWrongTime: Date.now()
      });
    }
  });

  saveMistakeVault(current);
}

function removeMistakeFromVault(itemId) {
  const current = getMistakeVault();
  const filtered = current.filter(item => item.id !== itemId);
  if (!saveMistakeVault(filtered)) return;
  renderMistakeVaultModal();
  showToast("Đã xóa câu hỏi khỏi sổ tay câu sai (Đã ghi nhớ)!", "info");
}

function clearMistakeVault() {
  const current = getMistakeVault();
  if (current.length === 0) return;
  if (!confirm("Bạn có chắc chắn muốn xóa toàn bộ câu hỏi trong Sổ tay câu sai không?")) return;
  if (!saveMistakeVault([])) return;
  renderMistakeVaultModal();
  showToast("Đã xóa sạch sổ tay câu sai!", "info");
}

function renderMistakeVaultModal() {
  const list = getMistakeVault();
  const emptyEl = document.getElementById("mistake-vault-empty");
  const contentEl = document.getElementById("mistake-vault-content");
  const listContainer = document.getElementById("mistake-vault-list");
  const modalCountEl = document.getElementById("mistake-vault-modal-count");
  const countEl = document.getElementById("mistake-vault-count");

  if (countEl) countEl.textContent = list.length;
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
    showToast("Sổ tay câu sai hiện đang trống!", "warning");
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

  showToast(`Đã mở phiên ôn luyện ${list.length} câu trong Sổ tay câu sai!`, "success");
}

// --- 2. HIỆU ỨNG PHÁO HOA DẠ QUANG (NEON CONFETTI CELEBRATION) ---
let confettiAnimFrame = null;
function fireNeonConfetti() {
  const canvas = document.getElementById("celebration-canvas");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  canvas.style.display = "block";

  const confettiColors = document.documentElement.dataset.palette === "mono"
    ? ["#111", "#444", "#777", "#aaa", "#ddd", "#fff"]
    : ["#10b981", "#06b6d4", "#6366f1", "#a855f7", "#ec4899", "#f59e0b", "#3b82f6"];
  const particles = [];
  const count = 130;

  for (let i = 0; i < count; i++) {
    particles.push({
      x: Math.random() * canvas.width,
      y: Math.random() * -canvas.height * 0.4,
      w: Math.random() * 8 + 4,
      h: Math.random() * 12 + 6,
      vx: (Math.random() - 0.5) * 4.5,
      vy: Math.random() * 3.5 + 2.5,
      rot: Math.random() * 360,
      vRot: (Math.random() - 0.5) * 8,
      color: confettiColors[Math.floor(Math.random() * confettiColors.length)],
      opacity: 1
    });
  }

  const startTime = Date.now();
  const duration = 3800; // 3.8s

  if (confettiAnimFrame) cancelAnimationFrame(confettiAnimFrame);

  function animate() {
    const elapsed = Date.now() - startTime;
    if (elapsed > duration) {
      canvas.style.display = "none";
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const fade = elapsed > duration - 1000 ? (duration - elapsed) / 1000 : 1;

    particles.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vRot;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate((p.rot * Math.PI) / 180);
      ctx.globalAlpha = p.opacity * Math.max(0, fade);
      ctx.fillStyle = p.color;
      ctx.shadowBlur = 8;
      ctx.shadowColor = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();

      if (p.y > canvas.height) {
        p.y = -15;
        p.x = Math.random() * canvas.width;
      }
    });

    confettiAnimFrame = requestAnimationFrame(animate);
  }

  confettiAnimFrame = requestAnimationFrame(animate);
}

// --- 3. CHẾ ĐỘ TẬP TRUNG CAO ĐỘ (ZEN / FOCUS MODE) ---
function toggleZenMode() {
  document.body.classList.toggle("zen-mode");
  const isZen = document.body.classList.contains("zen-mode");
  const zenText = document.getElementById("zen-mode-text");
  if (zenText) zenText.textContent = isZen ? "Thoát tập trung" : "Tập trung";

  if (isZen) {
    showToast("Đã bật chế độ tập trung và ẩn thanh điều hướng", "info");
  } else {
    showToast("Đã trở về giao diện tiêu chuẩn", "info");
  }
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
        throwOnError: false
      });
    } catch (e) {
      console.warn("KaTeX note:", e.message);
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
        <div style="font-size: 9.5pt;">Thời gian làm bài: <strong>${time} phút</strong></div>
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

  // Nút Chế độ Tập Trung (Zen Mode) trong phòng thi
  const btnZenMode = document.getElementById("btn-toggle-zen-mode");
  if (btnZenMode) btnZenMode.addEventListener("click", toggleZenMode);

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
  if (btnToggleAutoAdvance && autoAdvanceMenu) {
    btnToggleAutoAdvance.addEventListener("click", (e) => {
      e.stopPropagation();
      autoAdvanceMenu.classList.toggle("open");
    });
  }

  document.querySelectorAll(".auto-advance-opt").forEach(opt => {
    opt.addEventListener("click", (e) => {
      e.stopPropagation();
      const speed = opt.getAttribute("data-speed");
      if (speed) setAutoAdvanceSetting(speed);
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
      showToast("Đã dừng tự chuyển câu!");
    });
  }

  window.addEventListener("click", (e) => {
    const wrapper = document.getElementById("auto-advance-wrapper");
    const menu = document.getElementById("auto-advance-menu");
    if (menu && menu.classList.contains("open") && wrapper && !wrapper.contains(e.target)) {
      menu.classList.remove("open");
    }
  });

  // --- V4.0.0 FEATURES: AI EXAM GENERATOR, TINDER FLASHCARD, ZEN MODE 2.0 ---
  initFlashcardTinderSwipe();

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

  // Zen Ambient Audio Dropdown Setup
  const btnZenAmbient = document.getElementById("btn-zen-ambient");
  const zenPopover = document.getElementById("zen-ambient-popover");
  const btnCloseZenPopover = document.getElementById("btn-close-zen-popover");
  if (btnZenAmbient && zenPopover) {
    btnZenAmbient.addEventListener("click", (e) => {
      e.stopPropagation();
      zenPopover.style.display = zenPopover.style.display === "none" ? "block" : "none";
    });
  }
  if (btnCloseZenPopover && zenPopover) {
    btnCloseZenPopover.addEventListener("click", () => {
      zenPopover.style.display = "none";
    });
  }
  document.querySelectorAll(".zen-opt-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const soundType = btn.getAttribute("data-sound");
      setZenAmbientSound(soundType);
    });
  });
  const zenVolSlider = document.getElementById("zen-volume-slider");
  if (zenVolSlider) {
    zenVolSlider.addEventListener("input", (e) => {
      setZenAmbientVolume(e.target.value);
    });
  }
  window.addEventListener("click", (e) => {
    if (zenPopover && zenPopover.style.display !== "none" && !e.target.closest(".zen-ambient-wrapper")) {
      zenPopover.style.display = "none";
    }
  });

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
  checkSharedQuizFromUrl();

  window.addEventListener("hashchange", () => {
    if (window.location.hash.startsWith("#share=")) {
      checkSharedQuizFromUrl();
    }
  });

  // Khởi động PWA Service Worker & Install prompt
  initPwaInstall();
});

// =============================================================================
// AI EXAM GENERATOR FROM PROMPT / TOPIC (TẠO ĐỀ THEO CHỦ ĐỀ)
// =============================================================================
function openAiGeneratorModal() {
  const modal = document.getElementById("modal-ai-generator");
  if (!modal) return;
  modal.classList.add("open");

  const provider = getActiveAiProvider();
  refreshAiProviderUi(provider);

  const savedKey = getSavedAiKey(provider);
  const keyContainer = document.getElementById("ai-gen-key-container");
  const keyInput = document.getElementById("ai-gen-key-input");
  if (!savedKey) {
    if (keyContainer) keyContainer.style.display = "block";
    if (keyInput) keyInput.value = "";
  } else {
    if (keyContainer) keyContainer.style.display = "none";
    if (keyInput) keyInput.value = savedKey;
  }

  const progressBox = document.getElementById("ai-gen-progress-box");
  if (progressBox) progressBox.style.display = "none";

  const btnSubmit = document.getElementById("btn-submit-ai-generator");
  if (btnSubmit) {
    btnSubmit.disabled = false;
    btnSubmit.innerHTML = `
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>
      Tạo đề bằng AI
    `;
  }

  const topicInput = document.getElementById("ai-gen-topic");
  if (topicInput) setTimeout(() => topicInput.focus(), 150);
}

function closeAiGeneratorModal() {
  const modal = document.getElementById("modal-ai-generator");
  if (modal) modal.classList.remove("open");
}

// Hàm hậu xử lý và đưa bộ đề đã tạo vào giao diện Creator
function applyGeneratedQuizToCreator(topic, rawOutput, count, isAi = true) {
  if (!rawOutput || !rawOutput.trim()) {
    throw new Error("Dữ liệu đề thi tạo ra rỗng hoặc không hợp lệ!");
  }

  // 1. Làm sạch các thẻ markdown code fences như ```markdown ... ```
  let cleanedText = rawOutput
    .replace(/^```[a-zA-Z]*\r?\n?/gm, "")
    .replace(/```\s*$/gm, "")
    .trim();

  // Loại bỏ các đoạn văn chào đầu của AI nếu có trước Câu 1
  const firstQIdx = cleanedText.search(/^(Câu\s*\d+|1[\.\:\)])/im);
  if (firstQIdx > 0) {
    cleanedText = cleanedText.slice(firstQIdx).trim();
  }

  // Kiểm tra đầu ra trước khi thay thế nội dung người dùng đang soạn.
  const parsed = parseRawQuestions(cleanedText);
  if (!parsed.totalCount) {
    throw new Error("Không đọc được câu hỏi nào từ kết quả sinh đề. Vui lòng thử lại.");
  }

  // 2. Chuyển sang View Creator và kích hoạt Tab Dán Thông Minh
  switchView("view-creator");

  const tabPasteBtn = document.querySelector('.creator-tab[data-tab="tab-smart-paste"]');
  if (tabPasteBtn) {
    tabPasteBtn.click();
  } else {
    document.querySelectorAll(".creator-tab[data-tab]").forEach(t => t.classList.remove("active"));
    document.querySelectorAll(".tab-pane").forEach(p => p.style.display = "none");
    const panel = document.getElementById("tab-smart-paste");
    if (panel) panel.style.display = "block";
  }

  // 3. Đưa văn bản đề thi vào khung soạn thảo
  const textarea = document.getElementById("smart-text-input");
  if (textarea) {
    textarea.value = cleanedText;
  }

  // 4. Tự động thiết lập Tiêu đề đề thi
  const titleInput = document.getElementById("input-quiz-title");
  if (titleInput && (!titleInput.value.trim() || titleInput.value.startsWith("Đề thi"))) {
    let neatTitle = topic.length > 50 ? topic.substring(0, 50) + "..." : topic;
    titleInput.value = isAi ? `Đề thi AI: ${neatTitle}` : `Đề ôn tập: ${neatTitle}`;
  }

  // 5. Tự động nhận diện môn học / danh mục
  const catInput = document.getElementById("input-quiz-category");
  if (catInput && (!catInput.value.trim() || catInput.value === "Chung")) {
    const lowerT = topic.toLowerCase();
    if (lowerT.includes("sử") || lowerT.includes("lịch sử")) catInput.value = "Lịch sử";
    else if (lowerT.includes("địa") || lowerT.includes("địa lý")) catInput.value = "Địa lý";
    else if (lowerT.includes("anh") || lowerT.includes("english")) catInput.value = "Tiếng Anh";
    else if (lowerT.includes("toán") || lowerT.includes("math")) catInput.value = "Toán học";
    else if (lowerT.includes("tin") || lowerT.includes("it") || lowerT.includes("code") || lowerT.includes("lập trình") || lowerT.includes("office") || lowerT.includes("excel")) catInput.value = "Tin học";
    else if (lowerT.includes("sinh")) catInput.value = "Sinh học";
    else if (lowerT.includes("hóa")) catInput.value = "Hóa học";
    else if (lowerT.includes("lý") || lowerT.includes("vật lý")) catInput.value = "Vật lý";
    else if (lowerT.includes("luật") || lowerT.includes("pháp luật") || lowerT.includes("hiến pháp") || lowerT.includes("gdcd") || lowerT.includes("công dân")) catInput.value = "Pháp luật";
    else catInput.value = "Tổng hợp";
  }

  // 6. Cập nhật thời gian làm bài khuyến nghị (1.5 phút/câu)
  const timeInput = document.getElementById("input-quiz-time");
  if (timeInput) {
    const recTime = Math.max(5, Math.round(parsed.totalCount * 1.5));
    timeInput.value = recTime;
  }

  // 7. Cập nhật thống kê và tự động mở danh sách câu hỏi phân tích để người dùng thấy ngay
  updateSmartParsePreview();

  const previewContainer = document.getElementById("parsed-preview-container");
  const togglePreviewBtn = document.getElementById("btn-toggle-parsed-preview");
  if (previewContainer) {
    previewContainer.style.display = "block";
    if (togglePreviewBtn) togglePreviewBtn.textContent = "Ẩn danh sách câu phân tích";
    renderParsedQuestionsList(parsed);
  }

  // 8. Báo đúng số câu có thể đọc và nhắc kiểm tra các câu chưa hợp lệ.
  closeAiGeneratorModal();
  const error = validateQuizQuestions(parsed.questions);
  if (parsed.totalCount !== count || parsed.skippedCount || error) {
    const reason = error || (parsed.skippedCount
      ? `Có ${parsed.skippedCount} câu chưa đọc được đầy đủ.`
      : isAi ? `Số câu yêu cầu là ${count}.` : "Đây là toàn bộ câu hỏi phù hợp trong thư viện.");
    showToast(`Đã nhận diện ${parsed.totalCount} câu. ${reason}`, "warning");
    return;
  }

  fireNeonConfetti();
  const prefix = isAi ? "AI" : "Hệ thống";
  showToast(`${prefix} đã tạo thành công bộ đề thi với ${count} câu hỏi về "${topic}"!`, "success");
}

// Khi không dùng AI, chỉ lấy câu hợp lệ từ thư viện của người dùng.
function generateOfflineQuestions(topic, count, level, hasExpl = true) {
  const query = topic.trim().toLowerCase();
  const difficulty = level?.includes("Cơ bản") ? "EASY" : level?.includes("Nâng cao") ? "HARD" : null;
  const unique = new Map();
  for (const quiz of AppState.quizzes) {
    const match = !query || [quiz.title, quiz.category].some(text => text?.toLowerCase().includes(query));
    for (const q of quiz.questions) {
      if (validateQuizQuestions([q])) continue;
      if (!match && !q.text.toLowerCase().includes(query)) continue;
      if (difficulty && getQuestionDifficulty(q) !== difficulty) continue;
      const key = JSON.stringify([q.text.trim(), q.options, getQuestionImages(q)]);
      unique.set(key, hasExpl ? q : { ...q, explanation: "" });
    }
  }
  const chosen = shuffleArray([...unique.values()]).slice(0, count);
  return convertQuestionsToSmartText(chosen);
}

function handleGenerateExamOffline() {
  const topic = document.getElementById("ai-gen-topic").value.trim();
  const count = Number(document.getElementById("ai-gen-count").value) || 10;
  const level = document.getElementById("ai-gen-level").value;
  const hasExpl = document.getElementById("ai-gen-explanation").checked;
  try {
    const text = generateOfflineQuestions(topic, count, level, hasExpl);
    if (!text) {
      showToast(AppState.quizzes.length
        ? "Không có câu phù hợp. Thử đổi chủ đề hoặc mức độ."
        : "Thư viện đang trống. Hãy tạo hoặc tải đề lên trước khi trộn câu hỏi.", "info");
      return;
    }
    applyGeneratedQuizToCreator(topic || "Tổng hợp", text, count, false);
  } catch (err) {
    showToast(`Chưa trộn được đề. ${err.message || err}`, "danger");
  }
}

// Xử lý tạo đề thi bằng AI Google Gemini
async function handleGenerateExamWithAi() {
  const topicInput = document.getElementById("ai-gen-topic");
  const countSelect = document.getElementById("ai-gen-count");
  const levelSelect = document.getElementById("ai-gen-level");
  const explCheck = document.getElementById("ai-gen-explanation");
  const keyInput = document.getElementById("ai-gen-key-input");
  const progressBox = document.getElementById("ai-gen-progress-box");
  const btnSubmit = document.getElementById("btn-submit-ai-generator");
  const statusText = document.getElementById("ai-gen-status-text");

  const topic = (topicInput ? topicInput.value : "").trim();
  if (!topic) {
    showToast("Vui lòng nhập chủ đề hoặc yêu cầu đề thi cần tạo!", "warning");
    if (topicInput) topicInput.focus();
    return;
  }

  const provider = getActiveAiProvider();
  const providerLabel = getAiProviderLabel(provider);
  let apiKey = (keyInput && keyInput.value.trim()) || getSavedAiKey(provider);
  if (apiKey) setSavedAiKey(apiKey, provider);

  if (!apiKey) {
    const keyContainer = document.getElementById("ai-gen-key-container");
    if (keyContainer) {
      keyContainer.style.display = "block";
      keyContainer.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    showToast(`Nhập khóa API ${providerLabel} để tạo đề bằng AI.`, "warning");
    if (keyInput) keyInput.focus();
    return;
  }

  const count = parseInt(countSelect ? countSelect.value : 10) || 10;
  const level = levelSelect ? levelSelect.value : "Cân bằng mọi mức độ";
  const hasExpl = explCheck ? explCheck.checked : true;

  // Cập nhật model từ lựa chọn trong Modal AI Sinh Đề
  const genModelSelect = document.getElementById("ai-gen-model-select");
  const genCustomInput = document.getElementById("ai-gen-custom-model-input");
  let chosenModel = getSavedAiModel(provider);
  if (genModelSelect) {
    let chosen = genModelSelect.value;
    if (chosen === "custom" && genCustomInput && genCustomInput.value.trim()) {
      chosen = genCustomInput.value.trim();
    }
    if (chosen && chosen !== "custom") chosenModel = normalizeProviderModelId(provider, chosen);
  }
  chosenModel = normalizeProviderModelId(provider, chosenModel);
  if (provider === "deepseek") {
    activeDeepSeekModel = chosenModel;
    setSavedDeepSeekModel(chosenModel);
  } else {
    activeGeminiModel = chosenModel;
    setSavedGeminiModel(chosenModel);
  }

  const genThinking = document.getElementById("ai-gen-thinking-level");
  if (genThinking) setSavedAiThinkingLevel(genThinking.value, provider);

  const modelName = provider === "deepseek"
    ? (activeDeepSeekModel || getSavedDeepSeekModel())
    : (activeGeminiModel || getSavedGeminiModel());

  if (progressBox) progressBox.style.display = "block";
  if (btnSubmit) {
    btnSubmit.disabled = true;
    btnSubmit.innerHTML = `<span>Đang tạo đề…</span>`;
  }
  if (statusText) statusText.textContent = `${providerLabel} (${modelName}) đang tư duy và biên soạn ${count} câu hỏi trắc nghiệm...`;

  const promptText = `Bạn là một chuyên gia sư phạm và chuyên gia biên soạn đề thi trắc nghiệm học đường & kỳ thi chuẩn hóa.
Nhiệm vụ của bạn là: TẠO BỘ ĐỀ THI TRẮC NGHIỆM GỒM ĐÚNG ${count} CÂU HỎI CHẤT LƯỢNG CAO về chủ đề: "${topic}".
Mức độ phân hóa: ${level}.
${hasExpl ? "Yêu cầu: Có kèm theo phần giải thích chi tiết cho từng câu hỏi." : ""}

QUY TẮC ĐỊNH DẠNG BẮT BUỘC ĐỂ HỆ THỐNG TỰ ĐỘNG PARSE:
1. Mỗi câu hỏi bắt đầu bằng "Câu [Số]: [Nội dung câu hỏi]".
2. Mỗi câu hỏi BẮT BUỘC có đúng 4 lựa chọn: A. ..., B. ..., C. ..., D. ... nằm trên các dòng riêng biệt.
3. BẮT BUỘC đặt duy nhất một dấu sao (*) ngay sát trước chữ cái đáp án ĐÚNG (ví dụ: *A. [Nội dung] hoặc *B. [Nội dung] hoặc *C. [Nội dung] hoặc *D. [Nội dung]).
4. 3 phương án còn lại KHÔNG có dấu * (ví dụ: B. [Nội dung], C. [Nội dung], D. [Nội dung]).
5. ${hasExpl ? "Dưới 4 phương án là dòng 'Giải thích: [Lời giải chi tiết, rõ ràng, dễ hiểu]'" : ""}
6. Giữa các câu hỏi cách nhau bởi một dòng trống.

Ví dụ mẫu chuẩn:
Câu 1: Thủ đô của Việt Nam là thành phố nào?
*A. Hà Nội
B. Đà Nẵng
C. TP. Hồ Chí Minh
D. Cần Thơ
Giải thích: Hà Nội là thủ đô của nước Cộng hòa Xã hội Chủ nghĩa Việt Nam.

(TUYỆT ĐỐI CHỈ XUẤT NỘI DUNG ĐỀ THI THEO CẤU TRÚC TRÊN. Không xuất bất kỳ lời chào, lời mở đầu, kết luận hay chú thích nào khác).`;

  try {
    const rawAiOutput = await executeSingleGeminiRequest(promptText, apiKey, (statusMsg) => {
      if (statusText) statusText.textContent = statusMsg;
    });
    if (!rawAiOutput || !rawAiOutput.trim()) {
      throw new Error("Không nhận được phản hồi hợp lệ từ AI.");
    }

    applyGeneratedQuizToCreator(topic, rawAiOutput, count, true);
  } catch (err) {
    console.error("AI Exam Generator error:", err);
    const info = (err && (err.ai || err.deepseek || err.gemini)) || {};
    let userMsg = err.message || String(err);
    if (info.reasonCode === "INVALID_KEY" || userMsg.toLowerCase().includes("api key")) {
      const keyPage = provider === "deepseek" ? "platform.deepseek.com" : "aistudio.google.com";
      userMsg = `Mã ${providerLabel} API Key không hợp lệ hoặc đã bị thu hồi! Vui lòng kiểm tra lại Key tại ${keyPage}`;
      const keyContainer = document.getElementById("ai-gen-key-container");
      if (keyContainer) keyContainer.style.display = "block";
    } else if (info.reasonCode === "NO_BALANCE") {
      userMsg = "Tài khoản DeepSeek không đủ số dư. Vui lòng nạp thêm hoặc chọn nhà cung cấp AI khác.";
    } else if (info.reasonCode === "RATE_LIMIT" || userMsg.includes("429") || userMsg.toLowerCase().includes("quota") || userMsg.toLowerCase().includes("rate limit")) {
      userMsg = `${providerLabel} tạm hết hạn mức. Hãy thử lại sau hoặc trộn câu hỏi từ thư viện.`;
    } else if (info.reasonCode === "SERVER") {
      userMsg = `Máy chủ ${providerLabel} đang tạm quá tải. Vui lòng thử lại sau ít phút hoặc chọn nhà cung cấp AI khác.`;
    }
    showToast(userMsg, "danger", 6000);
  } finally {
    if (progressBox) progressBox.style.display = "none";
    if (btnSubmit) {
      btnSubmit.disabled = false;
      btnSubmit.innerHTML = `
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>
        Tạo đề bằng AI
      `;
    }
  }
}

// =============================================================================
// TINDER-STYLE FLASHCARD TOUCH / MOUSE SWIPE ENGINE
// =============================================================================
let flashcardSwipeState = {
  isDragging: false,
  startX: 0,
  startY: 0,
  currentX: 0,
  currentY: 0,
  draggedDistance: 0
};

function initFlashcardTinderSwipe() {
  const card = document.getElementById("flashcard-element");
  if (!card) return;

  const stampRight = document.getElementById("flashcard-stamp-right");
  const stampLeft = document.getElementById("flashcard-stamp-left");

  function onPointerDown(e) {
    if (e.target.closest("button") || e.target.closest(".flashcard-action-bar")) return;
    flashcardSwipeState.isDragging = true;
    flashcardSwipeState.startX = e.clientX || (e.touches && e.touches[0].clientX) || 0;
    flashcardSwipeState.startY = e.clientY || (e.touches && e.touches[0].clientY) || 0;
    flashcardSwipeState.currentX = flashcardSwipeState.startX;
    flashcardSwipeState.currentY = flashcardSwipeState.startY;
    flashcardSwipeState.draggedDistance = 0;

    card.classList.remove("flashcard-reset-pos", "flashcard-swiping-right", "flashcard-swiping-left");
  }

  function onPointerMove(e) {
    if (!flashcardSwipeState.isDragging) return;
    const clientX = e.clientX || (e.touches && e.touches[0].clientX) || 0;
    const clientY = e.clientY || (e.touches && e.touches[0].clientY) || 0;
    const dx = clientX - flashcardSwipeState.startX;
    const dy = clientY - flashcardSwipeState.startY;
    flashcardSwipeState.draggedDistance = Math.hypot(dx, dy);

    if (flashcardSwipeState.draggedDistance > 10 && e.cancelable && e.type.startsWith("touch")) {
      e.preventDefault();
    }

    const rotation = dx * 0.08;
    card.style.transform = `translate3d(${dx}px, ${dy * 0.25}px, 0) rotate(${rotation}deg)`;

    if (dx > 20) {
      const opacity = Math.min(1, (dx - 20) / 90);
      if (stampRight) stampRight.style.opacity = opacity;
      if (stampLeft) stampLeft.style.opacity = 0;
    } else if (dx < -20) {
      const opacity = Math.min(1, (-dx - 20) / 90);
      if (stampLeft) stampLeft.style.opacity = opacity;
      if (stampRight) stampRight.style.opacity = 0;
    } else {
      if (stampRight) stampRight.style.opacity = 0;
      if (stampLeft) stampLeft.style.opacity = 0;
    }
  }

  function onPointerUp(e) {
    if (!flashcardSwipeState.isDragging) return;
    flashcardSwipeState.isDragging = false;
    const dx = (e.clientX ?? e.changedTouches?.[0]?.clientX ?? flashcardSwipeState.currentX) - flashcardSwipeState.startX;

    if (stampRight) stampRight.style.opacity = 0;
    if (stampLeft) stampLeft.style.opacity = 0;

    const SWIPE_THRESHOLD = 95;
    if (Math.abs(dx) > SWIPE_THRESHOLD) {
      flashcardSwipeState.draggedDistance = Math.abs(dx);
      const animation = dx > 0 ? "flashcard-swiping-right" : "flashcard-swiping-left";
      card.classList.add(animation);
      if (dx > 0) markFlashcardMastered();
      else markFlashcardNeedReview();
      setTimeout(() => {
        card.style.transform = "";
        card.classList.remove(animation);
      }, 320);
    } else {
      card.classList.add("flashcard-reset-pos");
      card.style.transform = "";
    }
  }

  card.addEventListener("mousedown", onPointerDown);
  window.addEventListener("mousemove", onPointerMove);
  window.addEventListener("mouseup", onPointerUp);

  card.addEventListener("touchstart", onPointerDown, { passive: false });
  window.addEventListener("touchmove", onPointerMove, { passive: false });
  window.addEventListener("touchend", onPointerUp);
}

// =============================================================================
// ZEN MODE 2.0 OFFLINE AMBIENT SOUND SYNTHESIZER (WEB AUDIO API)
// =============================================================================
let zenAudioCtx = null;
let zenMasterGain = null;
let currentZenSoundType = "off";
let activeZenAudioNodes = [];

function initZenAudioContext() {
  if (!zenAudioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    zenAudioCtx = new AudioContextClass();
    zenMasterGain = zenAudioCtx.createGain();
    zenMasterGain.gain.setValueAtTime(0.5, zenAudioCtx.currentTime);
    zenMasterGain.connect(zenAudioCtx.destination);
  }
  if (zenAudioCtx.state === "suspended") {
    zenAudioCtx.resume();
  }
  return zenAudioCtx;
}

function stopCurrentZenSound() {
  if (activeZenAudioNodes && activeZenAudioNodes.length > 0) {
    activeZenAudioNodes.forEach(node => {
      try {
        if (node.stop) node.stop();
        if (node.disconnect) node.disconnect();
      } catch (e) {}
    });
    activeZenAudioNodes = [];
  }
  currentZenSoundType = "off";
  updateZenUi("off");
}

function setZenAmbientSound(type) {
  const ctx = initZenAudioContext();
  if (!ctx) return;

  stopCurrentZenSound();

  if (type === "off") {
    return;
  }

  currentZenSoundType = type;

  if (type === "rain") {
    const bufferSize = ctx.sampleRate * 4;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
      b6 = white * 0.115926;
    }

    const whiteNoise = ctx.createBufferSource();
    whiteNoise.buffer = noiseBuffer;
    whiteNoise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(900, ctx.currentTime);

    whiteNoise.connect(filter);
    filter.connect(zenMasterGain);
    whiteNoise.start(0);

    activeZenAudioNodes.push(whiteNoise, filter);
  } else if (type === "waves") {
    const bufferSize = ctx.sampleRate * 5;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    let lastOut = 0.0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      output[i] = (lastOut + (0.02 * white)) / 1.02;
      lastOut = output[i];
      output[i] *= 1.4;
    }

    const brownNoise = ctx.createBufferSource();
    brownNoise.buffer = noiseBuffer;
    brownNoise.loop = true;

    const waveFilter = ctx.createBiquadFilter();
    waveFilter.type = "lowpass";
    waveFilter.frequency.setValueAtTime(380, ctx.currentTime);

    const waveGain = ctx.createGain();
    waveGain.gain.setValueAtTime(0.4, ctx.currentTime);

    const lfo = ctx.createOscillator();
    lfo.frequency.setValueAtTime(0.13, ctx.currentTime);
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(0.35, ctx.currentTime);

    lfo.connect(lfoGain);
    lfoGain.connect(waveGain.gain);

    brownNoise.connect(waveFilter);
    waveFilter.connect(waveGain);
    waveGain.connect(zenMasterGain);

    brownNoise.start(0);
    lfo.start(0);

    activeZenAudioNodes.push(brownNoise, waveFilter, waveGain, lfo, lfoGain);
  } else if (type === "alpha") {
    const osc1 = ctx.createOscillator();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(432, ctx.currentTime);

    const osc2 = ctx.createOscillator();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(472, ctx.currentTime);

    const alphaGain = ctx.createGain();
    alphaGain.gain.setValueAtTime(0.12, ctx.currentTime);

    osc1.connect(alphaGain);
    osc2.connect(alphaGain);
    alphaGain.connect(zenMasterGain);

    osc1.start(0);
    osc2.start(0);

    activeZenAudioNodes.push(osc1, osc2, alphaGain);
  } else if (type === "whitenoise") {
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = (Math.random() * 2 - 1) * 0.08;
    }

    const whiteNoise = ctx.createBufferSource();
    whiteNoise.buffer = noiseBuffer;
    whiteNoise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1400, ctx.currentTime);

    whiteNoise.connect(filter);
    filter.connect(zenMasterGain);
    whiteNoise.start(0);

    activeZenAudioNodes.push(whiteNoise, filter);
  }

  updateZenUi(type);
  showToast(`♫ Đang phát âm thanh Zen Mode: ${getZenSoundTitle(type)}`, "info");
}

function getZenSoundTitle(type) {
  switch (type) {
    case "rain": return "Mưa rơi êm đềm";
    case "waves": return "Sóng biển dạt dào";
    case "alpha": return "Sóng não Alpha 40Hz";
    case "whitenoise": return "Tiếng ồn trắng tĩnh lặng";
    default: return "Tắt âm";
  }
}

function updateZenUi(type) {
  const label = document.getElementById("zen-ambient-label");
  const btnAmbient = document.getElementById("btn-zen-ambient");
  if (label) label.textContent = type === "off" ? "Âm thanh" : getZenSoundTitle(type);
  if (btnAmbient) btnAmbient.classList.toggle("active", type !== "off");

  document.querySelectorAll(".zen-opt-btn").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-sound") === type);
  });
}

function setZenAmbientVolume(volume) {
  if (zenMasterGain && zenAudioCtx) {
    const val = Math.max(0, Math.min(1, parseFloat(volume) || 0.5));
    zenMasterGain.gain.setValueAtTime(val, zenAudioCtx.currentTime);
  }
}

// Expose v3.1 functions to window
window.printQuizById = printQuizById;
window.printQuizPaper = printQuizPaper;
window.printCurrentResult = printCurrentResult;
window.toggleZenMode = toggleZenMode;
window.removeMistakeFromVault = removeMistakeFromVault;
window.clearMistakeVault = clearMistakeVault;
window.startPracticeMistakeVault = startPracticeMistakeVault;
window.fireNeonConfetti = fireNeonConfetti;

// Expose AI Audit Diff Review functions to window
window.setAuditedQuestionAnswer = setAuditedQuestionAnswer;
window.revertSingleAiQuestion = revertSingleAiQuestion;
window.revertAllAiAudit = revertAllAiAudit;
window.acceptAllAiAudit = acceptAllAiAudit;
window.processAndShowAiAuditDiff = processAndShowAiAuditDiff;

// Expose Export & Flashcard & Analytics functions to window
window.exportQuizDocxById = exportQuizDocxById;
window.exportCurrentResultDocx = exportCurrentResultDocx;
window.flipFlashcard = flipFlashcard;
window.markFlashcardMastered = markFlashcardMastered;
window.markFlashcardNeedReview = markFlashcardNeedReview;
window.toggleSoundSetting = toggleSoundSetting;
window.openAnalyticsModal = openAnalyticsModal;
window.closeAnalyticsModal = closeAnalyticsModal;
window.openShortcutsModal = openShortcutsModal;
window.closeShortcutsModal = closeShortcutsModal;

// Expose v3.3 functions to window
window.openMultiCodeModal = openMultiCodeModal;
window.closeMultiCodeModal = closeMultiCodeModal;
window.updateMultiCodePreviewBadges = updateMultiCodePreviewBadges;
window.saveMultiCodeToLibrary = saveMultiCodeToLibrary;
window.exportMultiCodeDocx = exportMultiCodeDocx;
window.toggleStickyNoteDrawer = toggleStickyNoteDrawer;
window.appendQuickTagToNote = appendQuickTagToNote;
window.getQuestionDifficulty = getQuestionDifficulty;
window.setAutoAdvanceSetting = setAutoAdvanceSetting;
window.cancelAutoAdvance = cancelAutoAdvance;
window.autoDetectAndLinkAnswers = autoDetectAndLinkAnswers;

// Expose v3.7 functions to window
window.isShortcutsEnabled = isShortcutsEnabled;
window.setShortcutsEnabled = setShortcutsEnabled;
window.openGeminiKeyModal = openGeminiKeyModal;
window.removeOcrImage = removeOcrImage;
window.runAiImageOcr = runAiImageOcr;
window.setupAiImageOcr = setupAiImageOcr;

// Expose v4.0 functions to window
window.resetCreatorForm = resetCreatorForm;
window.openAiGeneratorModal = openAiGeneratorModal;
window.closeAiGeneratorModal = closeAiGeneratorModal;
window.handleGenerateExamWithAi = handleGenerateExamWithAi;
window.handleGenerateExamOffline = handleGenerateExamOffline;
window.setZenAmbientSound = setZenAmbientSound;
window.setZenAmbientVolume = setZenAmbientVolume;

// =============================================================================
// TÍNH NĂNG #4: CHIA SẺ ĐỀ THI TRỰC TIẾP QUA URL LINK (DEFLATE / BASE64URL)
// =============================================================================

let currentShareQuiz = null;
let currentShareUrl = "";
let receivedSharedQuiz = null;

function bytesToBase64Url(bytes) {
  let bin = "";
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(base64url) {
  let base64 = base64url.replace(/-/g, "+").replace(/_/g, "/");
  while (base64.length % 4) base64 += "=";
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

async function compressQuizForShare(quiz) {
  const compact = {
    v: 1,
    t: quiz.title || "Đề thi trắc nghiệm",
    d: quiz.description || "",
    c: quiz.category || "Chung",
    m: Number(quiz.timeLimit) || 15,
    q: (quiz.questions || []).map(q => ({
      x: q.text || "",
      o: q.options || [],
      a: q.correctIndex,
      e: q.explanation || "",
      i: typeof q.image === "string" && !q.image.startsWith("data:") ? q.image : ""
    }))
  };
  const jsonStr = JSON.stringify(compact);

  try {
    if (typeof CompressionStream !== "undefined") {
      const stream = new Blob([jsonStr]).stream().pipeThrough(new CompressionStream("deflate"));
      const buffer = await new Response(stream).arrayBuffer();
      return "z." + bytesToBase64Url(new Uint8Array(buffer));
    }
  } catch (err) {
    console.warn("Deflate compression fallback:", err);
  }

  const utf8Bytes = new TextEncoder().encode(jsonStr);
  return "b." + bytesToBase64Url(utf8Bytes);
}

async function decompressQuizFromShare(payload) {
  if (!payload) throw new Error("Mã đề thi chia sẻ không hợp lệ hoặc đã bị cắt ngắn.");

  let jsonStr = "";
  if (payload.startsWith("z.")) {
    const raw = payload.slice(2);
    const bytes = base64UrlToBytes(raw);
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate"));
    jsonStr = await new Response(stream).text();
  } else if (payload.startsWith("b.")) {
    const raw = payload.slice(2);
    const bytes = base64UrlToBytes(raw);
    jsonStr = new TextDecoder().decode(bytes);
  } else {
    const bytes = base64UrlToBytes(payload);
    jsonStr = new TextDecoder().decode(bytes);
  }

  const compact = JSON.parse(jsonStr);
  return {
    id: "quiz_shared_" + Date.now() + "_" + Math.random().toString(36).substring(2, 7),
    title: compact.t || "Đề thi được chia sẻ",
    description: compact.d || "Được chia sẻ qua liên kết trực tiếp",
    category: compact.c || "Chung",
    timeLimit: Number(compact.m) || 15,
    questions: (compact.q || []).map((q, idx) => ({
      id: idx + 1,
      text: q.x || "",
      options: q.o || [],
      correctIndex: q.a ?? -1,
      explanation: q.e || "",
      image: q.i || ""
    }))
  };
}

async function openShareQuizModal(quizId, event) {
  if (event) {
    if (typeof event.stopPropagation === "function") event.stopPropagation();
    if (typeof event.preventDefault === "function") event.preventDefault();
  }
  const quiz = AppState.quizzes.find(q => String(q.id) === String(quizId));
  if (!quiz) {
    showToast("Không tìm thấy bộ đề thi!", "warning");
    return;
  }
  if (!checkQuizForOutput(quiz)) return;
  currentShareQuiz = quiz;
  currentShareUrl = "";

  const modal = document.getElementById("modal-share-quiz");
  if (!modal) return;

  // Set quiz info
  const titleEl = document.getElementById("share-modal-quiz-title");
  const badgeEl = document.getElementById("share-modal-badge");
  const countEl = document.getElementById("share-modal-q-count");
  const durEl = document.getElementById("share-modal-duration");
  const statusText = document.getElementById("share-copy-status-text");
  const urlInput = document.getElementById("input-share-quiz-url");
  const sizeBadge = document.getElementById("share-url-size-badge");

  if (titleEl) titleEl.textContent = quiz.title;
  if (badgeEl) badgeEl.textContent = quiz.category || "Chung";
  if (countEl) countEl.textContent = (quiz.questions || []).length;
  if (durEl) durEl.textContent = quiz.timeLimit || 15;
  if (statusText) statusText.style.display = "none";
  if (urlInput) urlInput.value = "Đang tạo liên kết chia sẻ...";

  modal.classList.add("open");

  try {
    const payload = await compressQuizForShare(quiz);
    if (currentShareQuiz !== quiz) return;
    // Nếu mở file cục bộ (file:///C:/Users...) hoặc localhost, dùng link online GitHub Pages để bạn bè mở được qua Internet
    let baseUrl = window.location.origin + window.location.pathname;
    const isLocalHostOrFile = !window.location.origin || 
                              window.location.origin === "null" || 
                              window.location.protocol === "file:" ||
                              window.location.hostname === "localhost" ||
                              window.location.hostname === "127.0.0.1" ||
                              window.location.hostname.startsWith("192.168.");
    if (isLocalHostOrFile) {
      baseUrl = "https://cpham26.github.io/web-thi-trac-nghiem/";
    }
    currentShareUrl = baseUrl + "#share=" + payload;
    if (urlInput) {
      urlInput.value = currentShareUrl;
      urlInput.focus();
      urlInput.select();
    }

    if (sizeBadge) {
      const kb = (currentShareUrl.length / 1024).toFixed(1);
      sizeBadge.textContent = `Độ dài URL: ${currentShareUrl.length} ký tự (~${kb} KB)`;
    }
  } catch (err) {
    console.error("Lỗi tạo link chia sẻ:", err);
    showToast("Không thể tạo liên kết chia sẻ cho bộ đề này.", "danger");
    if (urlInput) urlInput.value = "Lỗi khi tạo liên kết.";
  }
}

function closeShareQuizModal() {
  currentShareQuiz = null;
  currentShareUrl = "";
  const modal = document.getElementById("modal-share-quiz");
  if (modal) modal.classList.remove("open");
}

async function copyShareUrlToClipboard() {
  if (!currentShareUrl) return;
  try {
    await navigator.clipboard.writeText(currentShareUrl);
    showToast("Đã sao chép liên kết chia sẻ vào bộ nhớ đệm!", "success");
    const statusText = document.getElementById("share-copy-status-text");
    if (statusText) {
      statusText.style.display = "inline";
      setTimeout(() => { statusText.style.display = "none"; }, 3000);
    }
  } catch (err) {
    const input = document.getElementById("input-share-quiz-url");
    if (input) {
      input.focus();
      input.select();
      if (document.execCommand("copy")) {
        showToast("Đã sao chép liên kết vào bộ nhớ tạm!", "success");
      } else {
        showToast("Hãy sao chép đường dẫn đang được chọn.", "warning");
      }
    }
  }
}

async function triggerNativeShare() {
  if (!currentShareQuiz || !currentShareUrl) return;
  if (navigator.share) {
    try {
      await navigator.share({
        title: currentShareQuiz.title + " - NovaQuiz",
        text: `Mời bạn làm thử đề thi "${currentShareQuiz.title}" (${(currentShareQuiz.questions || []).length} câu - ${currentShareQuiz.timeLimit || 15} phút):`,
        url: currentShareUrl
      });
    } catch (err) {
      if (err.name !== "AbortError") {
        copyShareUrlToClipboard();
      }
    }
  } else {
    copyShareUrlToClipboard();
  }
}

async function checkSharedQuizFromUrl() {
  const hash = window.location.hash;
  if (!hash || !hash.startsWith("#share=")) return;

  const payload = hash.slice(7);
  if (!payload) return;

  try {
    const [quiz] = normalizeQuizLibrary([await decompressQuizFromShare(payload)]);
    if (!checkQuizForOutput(quiz)) return;
    receivedSharedQuiz = quiz;

    const modal = document.getElementById("modal-received-quiz");
    if (!modal) return;

    const titleEl = document.getElementById("received-modal-title");
    const descEl = document.getElementById("received-modal-desc");
    const catEl = document.getElementById("received-modal-category");
    const countEl = document.getElementById("received-modal-count");
    const timeEl = document.getElementById("received-modal-time");
    const previewList = document.getElementById("received-modal-preview-list");

    if (titleEl) titleEl.textContent = quiz.title;
    if (descEl) descEl.textContent = quiz.description || "Bộ đề được chia sẻ qua liên kết trực tiếp.";
    if (catEl) catEl.textContent = quiz.category || "Chung";
    if (countEl) countEl.textContent = `${(quiz.questions || []).length} câu`;
    if (timeEl) timeEl.textContent = `${quiz.timeLimit || 15} phút`;

    if (previewList) {
      const sample = (quiz.questions || []).slice(0, 3);
      previewList.innerHTML = sample.map((q, idx) => `
        <div style="background: var(--bg-card); padding: 0.6rem 0.85rem; border-radius: var(--radius-sm); border: 1px solid var(--border-subtle); font-size: 0.825rem; line-height: 1.4;">
          <strong style="color: var(--primary);">Câu ${idx + 1}:</strong> ${escapeHtml(q.text ? q.text.substring(0, 110) : "")}${q.text && q.text.length > 110 ? "..." : ""}
        </div>
      `).join("");
      if ((quiz.questions || []).length > 3) {
        previewList.innerHTML += `<div style="text-align: center; font-size: 0.78rem; color: var(--text-muted); font-style: italic; margin-top: 2px;">... và còn ${(quiz.questions || []).length - 3} câu hỏi khác</div>`;
      }
    }

    modal.classList.add("open");
  } catch (err) {
    console.error("Lỗi đọc đề thi từ liên kết:", err);
    showToast("Không thể tải đề thi từ liên kết chia sẻ. Đường dẫn có thể đã bị thiếu ký tự!", "danger");
  }
}

function saveReceivedQuizToLibrary() {
  if (!receivedSharedQuiz) return;
  const quiz = receivedSharedQuiz;
  // Hai đề có cùng tiêu đề và số câu vẫn có thể khác nội dung hoặc đáp án.
  const existing = AppState.quizzes.find(q =>
    q.title === quiz.title && q.category === quiz.category && q.timeLimit === quiz.timeLimit &&
    !validateQuizQuestions(q.questions) &&
    q.questions.length === quiz.questions.length && q.questions.every((item, i) => {
      const received = quiz.questions[i];
      return item.text === received.text && item.correctIndex === received.correctIndex &&
        (item.image || "") === received.image && (item.explanation || "") === received.explanation &&
        JSON.stringify(item.options) === JSON.stringify(received.options);
    }));
  if (!existing) {
    if (!saveQuizzes([quiz, ...AppState.quizzes])) return;
    renderDashboard();
    showToast(`Đã thêm bộ đề "${quiz.title}" vào thư viện.`, "success");
  } else {
    showToast(`Bộ đề "${quiz.title}" đã có sẵn trong thư viện.`, "info");
  }
  receivedSharedQuiz = null;
  history.replaceState(null, "", window.location.pathname + window.location.search);
  document.getElementById("modal-received-quiz")?.classList.remove("open");
  return existing?.id || quiz.id;
}

function startReceivedQuiz(mode = "EXAM") {
  const targetId = saveReceivedQuizToLibrary();
  if (targetId) openSetupModal(targetId, mode);
}

// Expose Feature #4 functions to window
window.openShareQuizModal = openShareQuizModal;
window.closeShareQuizModal = closeShareQuizModal;
window.copyShareUrlToClipboard = copyShareUrlToClipboard;
window.triggerNativeShare = triggerNativeShare;
window.checkSharedQuizFromUrl = checkSharedQuizFromUrl;
window.saveReceivedQuizToLibrary = saveReceivedQuizToLibrary;
window.startReceivedQuiz = startReceivedQuiz;
