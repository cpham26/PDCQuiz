// =============================================================================
// AI EXAM GENERATOR FROM PROMPT / TOPIC (TẠO ĐỀ THEO CHỦ ĐỀ)
// =============================================================================
function openAiGeneratorModal() {
  const modal = document.getElementById("modal-ai-generator");
  if (!modal) return;
  modal.classList.add("open");

  refreshAiProviderUi();

  const progressBox = document.getElementById("ai-gen-progress-box");
  if (progressBox) progressBox.style.display = "none";

  const btnSubmit = document.getElementById("btn-submit-ai-generator");
  if (btnSubmit) {
    btnSubmit.disabled = false;
    btnSubmit.innerHTML = `
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>${quizText("Tạo đề")}    `;
  }

}

function closeAiGeneratorModal() {
  cancelDraftTask();
  const modal = document.getElementById("modal-ai-generator");
  if (modal) modal.classList.remove("open");
}

// Hàm hậu xử lý và đưa bộ đề đã tạo vào giao diện Creator
function applyGeneratedQuizToCreator(topic, rawOutput, count, isAi = true) {
  if (!rawOutput || !rawOutput.trim()) {
    throw new Error(quizText("Đề vừa tạo trống hoặc không hợp lệ. Hãy thử lại."));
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
  const parsed = parseRawQuestions(cleanedText, false);
  if (!parsed.totalCount) {
    throw new Error(quizText("Không đọc được câu hỏi nào từ kết quả sinh đề. Vui lòng thử lại."));
  }

  const hasDraft = document.getElementById("smart-text-input")?.value.trim() ||
    manualQuestionsList.length || pdfImageRegistry.size;
  if (hasDraft && !confirm(quizText("Thay các câu và ảnh đang soạn bằng đề vừa tạo? Hủy để giữ nguyên bản nháp."))) return;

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
    wordParagraphDraft = false;
    manualTextSnapshot = null;
    manualQuestionsList = [];
    pdfImageRegistry.clear();
    textarea.value = cleanedText;
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
  }

  // 4. Tự động thiết lập Tiêu đề đề thi
  const titleInput = document.getElementById("input-quiz-title");
  if (titleInput && !titleInput.value.trim()) {
    let neatTitle = topic.length > 50 ? topic.substring(0, 50) + "..." : topic;
    titleInput.value = isAi ? quizFormat("Đề thi AI: {0}",neatTitle) : quizFormat("Đề ôn tập: {0}",neatTitle);
  }

  // 5. Tự động nhận diện môn học / danh mục
  const catInput = document.getElementById("input-quiz-category");
  if (catInput && (!catInput.value.trim() || (!QuizLocale.en && catInput.value === "Chung"))) {
    const lowerT = topic.toLowerCase();
    if (lowerT.includes("sử") || lowerT.includes("lịch sử")) catInput.value = quizText("Lịch sử");
    else if (lowerT.includes("địa") || lowerT.includes("địa lý")) catInput.value = quizText("Địa lý");
    else if (lowerT.includes("anh") || lowerT.includes("english")) catInput.value = quizText("Tiếng Anh");
    else if (lowerT.includes("toán") || lowerT.includes("math")) catInput.value = quizText("Toán học");
    else if (lowerT.includes("tin") || lowerT.includes("it") || lowerT.includes("code") || lowerT.includes("lập trình") || lowerT.includes("office") || lowerT.includes("excel")) catInput.value = quizText("Tin học");
    else if (lowerT.includes("sinh")) catInput.value = quizText("Sinh học");
    else if (lowerT.includes("hóa")) catInput.value = quizText("Hóa học");
    else if (lowerT.includes("lý") || lowerT.includes("vật lý")) catInput.value = quizText("Vật lý");
    else if (lowerT.includes("luật") || lowerT.includes("pháp luật") || lowerT.includes("hiến pháp") || lowerT.includes("gdcd") || lowerT.includes("công dân")) catInput.value = quizText("Pháp luật");
    else catInput.value = quizText("Tổng hợp");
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
    if (togglePreviewBtn) togglePreviewBtn.textContent = quizText("Ẩn danh sách câu phân tích");
    renderParsedQuestionsList(parsed);
  }

  // 8. Báo đúng số câu có thể đọc và nhắc kiểm tra các câu chưa hợp lệ.
  closeAiGeneratorModal();
  const error = validateQuizQuestions(parsed.questions);
  if (parsed.totalCount !== count || parsed.skippedCount || error) {
    const reason = error || (parsed.skippedCount
      ? quizFormat("Chưa đọc được đầy đủ {0} câu.",parsed.skippedCount)
      : isAi ? quizFormat("Bạn đã yêu cầu {0} câu.",count) : quizText("Đây là toàn bộ câu hỏi phù hợp trong thư viện."));
    showToast(quizFormat("Đã nhận diện {0} câu. {1}",parsed.totalCount,reason), "warning");
    return;
  }

  showCompletionEffect();
  const prefix = isAi ? "AI" : quizText("Hệ thống");
  showToast(quizFormat("{0} đã tạo đề gồm {1} câu về “{2}”.",prefix,count,topic), "success");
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
        ? quizText("Không có câu phù hợp. Thử đổi chủ đề hoặc mức độ.")
        : quizText("Thư viện đang trống. Hãy tạo hoặc tải đề lên trước khi trộn câu hỏi."), "info");
      return;
    }
    applyGeneratedQuizToCreator(topic || "Tổng hợp", text, count, false);
  } catch (err) {
    showToast(quizText("Chưa trộn được đề. Hãy kiểm tra thư viện và thử lại."), "danger");
  }
}

// Tạo đề bằng AI chung
async function handleGenerateExamWithAi() {
  const topicInput = document.getElementById("ai-gen-topic");
  const countSelect = document.getElementById("ai-gen-count");
  const levelSelect = document.getElementById("ai-gen-level");
  const explCheck = document.getElementById("ai-gen-explanation");
  const progressBox = document.getElementById("ai-gen-progress-box");
  const btnSubmit = document.getElementById("btn-submit-ai-generator");
  const statusText = document.getElementById("ai-gen-status-text");

  const topic = (topicInput ? topicInput.value : "").trim();
  if (!topic) {
    showToast(quizText("Nhập chủ đề hoặc yêu cầu cho đề cần tạo."), "warning");
    if (topicInput) topicInput.focus();
    return;
  }

  const route = aiRoute("quiz");
  if (!route.config.revision) {
    showToast(aiUnavailableMessage() + quizText(" Bạn vẫn có thể trộn câu từ thư viện."), "warning");
    return;
  }

  const count = parseInt(countSelect ? countSelect.value : 10) || 10;
  const level = levelSelect ? levelSelect.value : "Cân bằng mọi mức độ";
  const hasExpl = explCheck ? explCheck.checked : true;

  const label = btnSubmit?.innerHTML;
  const task = beginDraftTask(() => {
    if (progressBox) progressBox.style.display = "none";
    if (btnSubmit) {
      btnSubmit.disabled = false;
      btnSubmit.innerHTML = label;
    }
  }, document.getElementById("modal-ai-generator"));
  if (progressBox) progressBox.style.display = "block";
  if (btnSubmit) {
    btnSubmit.disabled = true;
    btnSubmit.innerHTML = `<span>${quizText("Đang tạo đề…")}</span>`;
  }
  if (statusText) statusText.textContent = quizFormat("Đang soạn {0} câu hỏi…",count);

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
    const rawAiOutput = await askSharedAi(route, [{text:promptText}], task.signal, (statusMsg) => {
      if (task.current() && statusText) statusText.textContent = statusMsg;
    });
    if (!task.current()) return;
    if (!rawAiOutput || !rawAiOutput.trim()) {
      throw new Error(quizText("Không nhận được phản hồi hợp lệ từ AI."));
    }

    applyGeneratedQuizToCreator(topic, rawAiOutput, count, true);
  } catch (err) {
    if (!task.current()) return;
    if (err.cancelled) return;
    showToast(aiFeedback(err, quizText("Không tạo được đề bằng AI chung.")), "danger");
  } finally {
    task.finish();
  }
}
