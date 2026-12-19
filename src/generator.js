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
      Tạo đề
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

  showCompletionEffect();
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
    showToast("Chưa trộn được đề. Hãy kiểm tra thư viện và thử lại.", "danger");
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
  if (statusText) statusText.textContent = `Đang soạn ${count} câu hỏi…`;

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
    } else userMsg = aiFeedback(err, "Không tạo được đề. Hãy kiểm tra kết nối và thử lại.");
    showToast(userMsg, "danger");
  } finally {
    if (progressBox) progressBox.style.display = "none";
    if (btnSubmit) {
      btnSubmit.disabled = false;
      btnSubmit.innerHTML = `
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>
        Tạo đề
      `;
    }
  }
}
