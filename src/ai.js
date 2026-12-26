function aiFeedback(error, fallback) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return "Đang ngoại tuyến. Hãy kết nối mạng và thử lại.";
  if (error?.sharedAi) return error.message;
  const info = error?.ai || error?.gemini || error?.deepseek;
  switch (info?.reasonCode) {
    case "INVALID_KEY": return "Khóa API không hợp lệ. Hãy kiểm tra lại khóa.";
    case "RATE_LIMIT": return "Đã hết hạn mức. Hãy thử lại sau hoặc chọn mô hình khác.";
    case "NO_BALANCE": return "Tài khoản không đủ số dư. Hãy kiểm tra tài khoản hoặc đổi nhà cung cấp.";
    case "SERVER": return "Máy chủ đang bận. Hãy thử lại sau.";
    default: return fallback;
  }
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

function setActiveModelForProvider(provider, modelVal) {
  if (provider === "shared") return getSavedAiModel(provider);
  if (provider === "deepseek") {
    activeDeepSeekModel = normalizeDeepSeekModelId(modelVal);
    setSavedDeepSeekModel(activeDeepSeekModel);
    return activeDeepSeekModel;
  }
  activeGeminiModel = normalizeGeminiModelId(modelVal);
  setSavedGeminiModel(activeGeminiModel);
  return activeGeminiModel;
}

// Helper gọi fetch có Timeout để không bao giờ bị treo hoặc đứng yên giao diện
async function fetchWithTimeout(url, options = {}, timeoutMs = 28000) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (options.signal?.aborted) cancel();
  else options.signal?.addEventListener("abort", cancel, { once: true });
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
    options.signal?.removeEventListener("abort", cancel);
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
    "gemini-4-hydrogen": "Gemini 4 Hydrogen (Mặc định)",
    "gemini-4-neon": "Gemini 4 Neon",
    "gemini-4-carbon": "Gemini 4 Carbon",
    "gemini-3.8-flash": "Gemini 3.8 Flash",
    "gemini-3.6-flash": "Gemini 3.6 Flash",
    "gemini-3.5-flash-lite": "Gemini 3.5 Flash-Lite",
    "gemini-3.1-pro-preview": "Gemini 3.1 Pro"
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
      signal: options.signal,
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
    "deepseek-flash": "DeepSeek Flash (Mặc định, hỗ trợ ảnh)",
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
      signal: options.signal,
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

function populateProviderModelDropdown(provider, selectId, customInputId, customContainerId, modelsList) {
  const select = document.getElementById(selectId);
  if (!select) return;

  const p = provider === "deepseek" ? "deepseek" : "gemini";
  const defaultModel = getProviderDefaultModel(p);
  const normalise = (val) => normalizeProviderModelId(p, val);
  const currentVal = normalise(getSavedAiModel(p) || select.value);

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

function populateAiModelDropdowns(provider, modelsList) {
  populateProviderModelDropdown(provider, "select-gemini-model", "input-custom-gemini-model", "container-custom-gemini-model", modelsList);
  populateProviderModelDropdown(provider, "ai-gen-model-select", "ai-gen-custom-model-input", "ai-gen-custom-model-box", modelsList);
}

// Các lựa chọn thinkingLevel hiển thị theo từng nhà cung cấp
const AI_THINKING_OPTIONS = {
  gemini: [
    { value: "low", label: "Thấp" },
    { value: "medium", label: "Trung bình" },
    { value: "high", label: "Cao" },
    { value: "xhigh", label: "Tối đa" },
    { value: "minimal", label: "Tối thiểu" },
    { value: "auto", label: "Mặc định của mô hình" }
  ],
  deepseek: [
    { value: "low", label: "Thấp" },
    { value: "high", label: "Cao" },
    { value: "max", label: "Tối đa" },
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

let shownAiProvider;
let keyTestEpoch = 0;
const editedAiKeys = new WeakSet();

// A sign-in response can arrive while a personal key is being entered.
function markPersonalAiKey(input) {
  if (!shownAiProvider || shownAiProvider === "shared") return;
  aiProviderInTab = shownAiProvider;
  editedAiKeys.add(input);
  keyTestEpoch++;
}

function refreshAiProviderUi(provider) {
  const p = provider === "shared" || provider === "deepseek" ? provider : "gemini";
  const shared = p === "shared";
  const cfg = sharedAiConfig();
  const changed = shownAiProvider !== p;
  if (changed) keyTestEpoch++;
  shownAiProvider = p;
  if (shared) aiProviderInTab = p;
  const providerLabel = getAiProviderLabel(p);

  for (const id of ["ai-shared-choice","ai-gen-shared-choice"]) {
    const choice = document.getElementById(id);
    if (!choice) continue;
    choice.hidden = !cfg && !shared;
    choice.disabled = !cfg;
    choice.textContent = cfg ? "AI chung · " + cfg.label : "AI chung chưa sẵn sàng";
  }
  ["select-ai-provider", "ai-gen-provider-select"].forEach(id => {
    const sel = document.getElementById(id);
    if (sel && Array.from(sel.options || []).some(o => o.value === p)) sel.value = p;
  });

  const hint = cfg
    ? `${cfg.label} · ${cfg.model} · ${cfg.perUser} lượt/ngày. ${cfg.vision ? "Có thể đọc ảnh." : "Chỉ nhận văn bản."}`
    : "Hãy đăng nhập và kiểm tra lại AI chung hoặc chọn nhà cung cấp để dùng khóa riêng.";
  const auditHint = document.getElementById("ai-provider-hint");
  if (auditHint) auditHint.textContent = shared ? hint : "Khóa API và mô hình được lưu riêng cho từng nhà cung cấp.";
  const genHint = document.getElementById("ai-gen-provider-hint");
  if (genHint) {
    genHint.hidden = !shared;
    genHint.textContent = shared ? hint : "";
  }
  for (const id of ["ai-personal-key","ai-personal-model","ai-gen-personal-model"]) {
    const field = document.getElementById(id);
    if (field) field.style.display = shared ? "none" : "";
  }
  if (!shared) {
    populateAiModelDropdowns(p);
    refreshThinkingSelectors(p);
  }

  ["input-gemini-api-key", "ai-gen-key-input"].forEach(id => {
    const input = document.getElementById(id);
    if (!input) return;
    if (changed || shared) editedAiKeys.delete(input);
    input.disabled = shared;
    if (!editedAiKeys.has(input)) input.value = getSavedAiKey(p);
  });

  const genKeyContainer = document.getElementById("ai-gen-key-container");
  if (genKeyContainer) genKeyContainer.style.display = shared || getSavedAiKey(p) ? "none" : "block";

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
  if (provider === "shared") return;
  const epoch = ++keyTestEpoch;
  const current = () => epoch === keyTestEpoch && provider === getActiveAiProvider();
  const providerLabel = getAiProviderLabel(provider);
  const isDeepSeek = provider === "deepseek";
  const normaliseModel = (val) => normalizeProviderModelId(provider, val);
  const fallbackList = getProviderFallbackModels(provider);
  const defaultModel = getProviderDefaultModel(provider);

  const cleanKey = (apiKey || "").trim();
  if (!cleanKey) {
    resultDiv.style.display = "block";
    resultDiv.style.background = "var(--danger-light)";
    resultDiv.style.color = "var(--danger)";
    resultDiv.innerHTML = `Nhập khóa API của ${providerLabel} để kiểm tra.`;
    return;
  }

  resultDiv.style.display = "block";
  resultDiv.style.background = "var(--bg-accent)";
  resultDiv.style.color = "var(--text-main)";
  resultDiv.innerHTML = `Đang kiểm tra kết nối với ${providerLabel}…`;

  try {
    let availableModels = [];
    try {
      availableModels = isDeepSeek
        ? await discoverDeepSeekModels(cleanKey)
        : await discoverGeminiModels(cleanKey);
    } catch (listErr) {
      if (!current()) return;
      const info = (listErr && (listErr.ai || listErr.deepseek || listErr.gemini)) || {};
      const reason = info.reasonCode;

      if (reason === "INVALID_KEY") {
        resultDiv.style.background = "var(--danger-light)";
        resultDiv.style.color = "var(--danger)";
        resultDiv.innerHTML = `Khóa API của ${providerLabel} không hợp lệ. Hãy kiểm tra lại hoặc tạo khóa mới.`;
        return;
      }
      if (reason === "PERMISSION") {
        resultDiv.style.background = "var(--danger-light)";
        resultDiv.style.color = "var(--danger)";
        resultDiv.innerHTML = `Khóa chưa có quyền dùng mô hình này. Hãy kiểm tra quyền trong tài khoản ${providerLabel}.`;
        return;
      }
      if (reason === "NO_BALANCE") {
        resultDiv.style.background = "var(--danger-light)";
        resultDiv.style.color = "var(--danger)";
        resultDiv.innerHTML = "Tài khoản DeepSeek không đủ số dư. Hãy kiểm tra tài khoản hoặc đổi nhà cung cấp.";
        return;
      }
      if (reason === "RATE_LIMIT") {
        resultDiv.style.background = "var(--danger-light)";
        resultDiv.style.color = "var(--danger)";
        resultDiv.innerHTML = "Đã hết hạn mức. Hãy thử lại sau hoặc đổi mô hình.";
        return;
      }
      if (reason === "SERVER" || reason === "TIMEOUT") {
        resultDiv.style.background = "var(--danger-light)";
        resultDiv.style.color = "var(--danger)";
        resultDiv.innerHTML = "Máy chủ đang bận. Hãy thử lại sau.";
        return;
      }
      availableModels = fallbackList.map(id => ({ id, displayName: id }));
    }

    if (!availableModels || availableModels.length === 0) {
      availableModels = fallbackList.map(id => ({ id, displayName: id }));
    }

    if (!current()) return;
    populateAiModelDropdowns(provider, availableModels);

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
        if (!current()) return;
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
        if (!current()) return;
        setSavedGeminiKey(cleanKey);
        activeGeminiModel = targetModel;
      }

      if (modelBadge) modelBadge.textContent = `Đang kết nối: ${targetModel}`;
      const genKeyContainer = document.getElementById("ai-gen-key-container");
      if (genKeyContainer) genKeyContainer.style.display = "none";
      resultDiv.style.background = "var(--success-light)";
      resultDiv.style.color = "var(--success)";
      resultDiv.innerHTML = `Đã kết nối <strong>${providerLabel}</strong> · ${escapeHtml(targetModel)}`;
      return;
    } catch (testErr) {
      if (!current()) return;
      const g = (testErr && (testErr.ai || testErr.deepseek || testErr.gemini)) || {};

      if (g.reasonCode === "INVALID_KEY") {
        resultDiv.style.background = "var(--danger-light)";
        resultDiv.style.color = "var(--danger)";
        resultDiv.innerHTML = `Khóa API của ${providerLabel} không hợp lệ. Hãy kiểm tra lại hoặc tạo khóa mới.`;
        return;
      }
      if (g.reasonCode === "NO_BALANCE") {
        resultDiv.style.background = "var(--danger-light)";
        resultDiv.style.color = "var(--danger)";
        resultDiv.innerHTML = "Tài khoản DeepSeek không đủ số dư. Hãy kiểm tra tài khoản hoặc đổi nhà cung cấp.";
        return;
      }
      if (g.reasonCode === "PERMISSION") {
        resultDiv.style.background = "var(--danger-light)";
        resultDiv.style.color = "var(--danger)";
        resultDiv.innerHTML = `Khóa chưa có quyền dùng mô hình này. Hãy kiểm tra quyền trong tài khoản ${providerLabel}.`;
        return;
      }
      if (g.reasonCode === "RATE_LIMIT") {
        resultDiv.style.background = "var(--danger-light)";
        resultDiv.style.color = "var(--danger)";
        resultDiv.innerHTML = "Đã hết hạn mức. Hãy thử lại sau hoặc đổi mô hình.";
        showToast(`Mô hình ${targetModel} đã chạm giới hạn (HTTP 429)!`, "warning");
        return;
      }
      if (g.reasonCode === "SERVER") {
        resultDiv.style.background = "var(--danger-light)";
        resultDiv.style.color = "var(--danger)";
        resultDiv.innerHTML = "Máy chủ đang bận. Hãy thử lại sau.";
        showToast(`Máy chủ ${providerLabel} đang quá tải — vui lòng thử lại sau!`, "warning");
        return;
      }

      resultDiv.style.background = "var(--danger-light)";
      resultDiv.style.color = "var(--danger)";
      resultDiv.innerHTML = "Chưa kết nối được. Hãy kiểm tra mã mô hình và thử lại.";
    }
  } catch (netErr) {
    if (!current()) return;
    resultDiv.style.background = "var(--danger-light)";
    resultDiv.style.color = "var(--danger)";
    resultDiv.innerHTML = "Chưa kết nối được. Hãy kiểm tra mạng và thử lại.";
  }
}

// Giữ tên cũ để tương thích với các nơi đang gọi testGeminiApiKey
function testGeminiApiKey(apiKey) {
  return testAiApiKey(apiKey);
}

// Bind the destination once for the entire task, including multi-part audits.
// A later menu change must never send a personal key to a different provider.
function aiRoute(kind, provider = getActiveAiProvider()) {
  if (provider === "shared") return {kind, provider, config: {...sharedAiConfig()}};
  const model = provider === "deepseek" ? activeDeepSeekModel : activeGeminiModel;
  return {kind, provider, model, thinkingLevel:getSavedAiThinkingLevel(provider)};
}

async function askSharedAi(route, parts, signal, onProgress) {
  const {kind, config} = route;
  const failed = message => Object.assign(new Error(message),{sharedAi:true});
  const check = () => {
    signal?.throwIfAborted();
    if (!config.revision || getActiveAiProvider() !== "shared" || sharedAiConfig()?.revision !== config.revision) {
      throw failed("AI chung đã thay đổi hoặc ngừng hoạt động. Hãy kiểm tra lại trước khi gửi.");
    }
  };
  check();
  if (kind === "ocr" && !config.vision) throw failed("AI chung hiện chỉ nhận văn bản. Hãy chọn mô hình đọc được ảnh.");
  if (parts.reduce((sum,p)=>sum+(p.text?.length || 0),0) > 48000) {
    throw failed("Nội dung quá dài cho một lượt AI chung. Hãy chia nhỏ nội dung rồi thử lại.");
  }
  if (kind === "ocr") {
    if (parts.length > 5) throw failed("AI chung đọc tối đa 4 ảnh mỗi lượt. Hãy chọn ít ảnh hơn.");
    const sizes = parts.filter(p=>p.inlineData).map(p=>p.inlineData.data.length);
    if (sizes.some(n=>n>3400000) || sizes.reduce((a,b)=>a+b,0)>3900000) {
      throw failed("Ảnh quá lớn cho một lượt AI chung. Hãy giảm kích thước ảnh hoặc gửi ít ảnh hơn.");
    }
  }
  if (!route.approved) {
    const subject = {quiz:"chủ đề và yêu cầu tạo đề", audit:"nội dung đề, đáp án và lời giải",
      tutor:"các câu sai, lựa chọn của bạn, đáp án và lời giải", ocr:"ảnh đề thi bạn đã chọn"}[kind];
    const count = route.batches || 1;
    if (count > config.perUser) throw failed(`Đề cần ${count} lượt, vượt giới hạn ${config.perUser} lượt/ngày. Hãy chia nhỏ đề.`);
    if (!confirm(`Gửi ${subject} qua PDC Quiz đến ${config.label} (${config.model})?\n\nTác vụ dùng ${count} lượt AI chung. Hạn mức của bạn là ${config.perUser} lượt/ngày.`)) {
      throw Object.assign(failed("Bạn đã hủy gửi."),{cancelled:true});
    }
    route.approved = true;
  }
  check();
  onProgress?.("Đang dùng AI chung…");
  try {
    const result = await QuizCloud.ask(kind,parts,signal,config.revision);
    check();
    return result;
  } catch (err) {
    signal?.throwIfAborted();
    throw failed(err.message || "Chưa dùng được AI chung. Hãy thử lại sau.");
  }
}

function executeSingleGeminiRequest(promptText, cleanKey, onProgress, signal, route = aiRoute("quiz")) {
  return executeGeminiMultimodalRequest([{text:promptText}],cleanKey,onProgress,signal,route);
}

async function executeGeminiMultimodalRequest(parts, cleanKey, onProgress, signal, route = aiRoute("ocr")) {
  if (route.provider === "shared") return askSharedAi(route,parts,signal,onProgress);
  const {provider,model,thinkingLevel} = route;
  const deepSeek = provider === "deepseek", image = route.kind === "ocr";
  if (image && deepSeek && !deepSeekModelSupportsVision(model)) {
    throw new Error(`Mô hình DeepSeek "${model}" không hỗ trợ đọc ảnh. Vui lòng chọn model "deepseek-flash" để dùng tính năng OCR/Vision.`);
  }
  onProgress?.(`Đang gửi yêu cầu tới ${getAiProviderLabel(provider)} (${model})…`);
  const execute = deepSeek ? executeDeepSeekChat : executeGeminiGenerateRequest;
  return execute(parts, cleanKey, {
    signal, model, thinkingLevel, temperature:image ? 0.1 : 0.25,
    maxOutputTokens:GEMINI_DEFAULT_MAX_OUTPUT_TOKENS,
    timeoutMs:deepSeek ? (image ? 120000 : 90000) : (image ? 50000 : 35000)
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
  const provider = getActiveAiProvider();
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
      cancelDraftTask();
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

  const images = AppState.ocrImages;
    for (const f of validFiles) {
      try {
        const item = await resizeImageIfNeeded(f, 2048, 0.85);
      if (images !== AppState.ocrImages) return;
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
  cancelDraftTask();
    AppState.ocrImages.splice(index, 1);
    renderOcrThumbnails();
  }
}

async function runAiImageOcr() {
  const route = aiRoute("ocr");
  const apiKey = getSavedAiKey(route.provider);
  if (!apiKey && route.provider !== "shared") {
    showToast(`Vui lòng nhập API Key ${getAiProviderLabel()} (hoặc đổi nhà cung cấp AI) để sử dụng tính năng nhận diện ảnh!`, "warning");
    openGeminiKeyModal();
    return;
  }

  if (!AppState.ocrImages || AppState.ocrImages.length === 0) {
    showToast("Vui lòng chọn hoặc kéo thả ít nhất 1 ảnh đề thi!", "warning");
    return;
  }

  const btnRun = document.getElementById("btn-run-ai-ocr");
  const task = beginDraftTask(() => {
    if (btnRun) {
      btnRun.disabled = false;
      btnRun.innerHTML = origBtnHtml;
    }
  });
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
      if (route.provider !== "shared") parts.push({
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
      if (btnRun && task.current()) {
        btnRun.textContent = statusMsg;
      }
    }, task.signal, route);
    if (!task.current()) return;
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
    if (!task.current()) return;
    if (err.cancelled) return;
    showToast(aiFeedback(err, "Không đọc được ảnh. Hãy chọn ảnh rõ hơn hoặc thử lại."), "danger");
  } finally {
    task.finish();
  }
}

// Hàm xử lý văn bản đề thi với Google Gemini, hỗ trợ soát lỗi, giải đề, và xử lý chia đợt thông minh cho đề dài
async function callGeminiAiEnhancer(rawText, apiKey, taskType = "audit-correct", signal) {
  const route = aiRoute(taskType === "tutor-custom" ? "tutor" : "audit");
  if (route.provider !== "shared" && !apiKey?.trim()) {
    throw new Error("Vui lòng nhập API Key của nhà cung cấp AI đang chọn!");
  }

  const cleanKey = route.provider === "shared" ? "" : apiKey.trim();
  const loadingTitle = document.getElementById("ai-loading-title");
  const loadingSub = document.getElementById("ai-loading-sub");

  // Nếu là task gọi tùy biến từ AI Tutor
  if (taskType === "tutor-custom") {
    return await executeSingleGeminiRequest(rawText, cleanKey, (statusMsg) => {
      const badge = document.getElementById("ai-tutor-model-badge");
      if (badge && !signal?.aborted) badge.textContent = statusMsg;
    }, signal, route);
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
    enhancedOutput = await executeSingleGeminiRequest(fullPrompt, cleanKey, (statusMsg) => {
      if (loadingSub) loadingSub.textContent = statusMsg;
    }, signal, route);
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
      const progressMsg = `Đang xử lý đợt ${b + 1}/${totalBatches} (Câu ${b * batchSize + 1} - ${Math.min((b + 1) * batchSize, blocks.length)})...`;

      if (loadingTitle) loadingTitle.textContent = "AI đang rà soát & giải đề thi...";
      if (loadingSub) loadingSub.textContent = progressMsg;

      const chunkPrompt = `${promptInstruction}\n\nNỘI DUNG ĐỀ THI (ĐỢT ${b + 1}/${totalBatches}):\n${chunkText}`;
      const resultChunk = await executeSingleGeminiRequest(chunkPrompt, cleanKey, (statusMsg) => {
        if (loadingSub) loadingSub.textContent = `${progressMsg} (${statusMsg})`;
      }, signal, route);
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
