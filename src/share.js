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
  if (!payload) throw new Error(quizText("Mã đề thi chia sẻ không hợp lệ hoặc đã bị cắt ngắn."));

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
  if (String(quizId).startsWith("public:")) return QuizCloud.copy(String(quizId).slice(7));
  if (QuizCloud.active) return QuizCloud.manage(quizId);
  if (event) {
    if (typeof event.stopPropagation === "function") event.stopPropagation();
    if (typeof event.preventDefault === "function") event.preventDefault();
  }
  const quiz = AppState.quizzes.find(q => String(q.id) === String(quizId));
  if (!quiz) {
    showToast(quizText("Không tìm thấy đề."), "warning");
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
  if (urlInput) urlInput.value = quizText("Đang tạo liên kết…");

  modal.classList.add("open");

  try {
    const payload = await compressQuizForShare(quiz);
    if (currentShareQuiz !== quiz) return;
    // Dùng địa chỉ công khai khi mở từ máy hoặc tên miền cũ. Giữ đường dẫn của bản tự triển khai.
    const { origin, protocol, hostname, pathname } = window.location;
    const isLocal = !origin || origin === "null" || protocol === "file:" ||
      hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]" ||
      hostname.startsWith("192.168.");
    const baseUrl = isLocal || hostname === "web-thi-trac-nghiem-omega.vercel.app"
      ? "https://pdcquiz.vercel.app/"
      : origin + pathname;
    currentShareUrl = baseUrl + "#share=" + payload;
    if (urlInput) {
      urlInput.value = currentShareUrl;
      urlInput.focus();
      urlInput.select();
    }

    if (sizeBadge) {
      const kb = (currentShareUrl.length / 1024).toFixed(1);
      sizeBadge.textContent = quizFormat("Liên kết dài {0} ký tự (khoảng {1} KB)",currentShareUrl.length,kb);
    }
  } catch (err) {
    console.error("Lỗi tạo link chia sẻ:", err);
    showToast(quizText("Không thể tạo liên kết chia sẻ cho bộ đề này."), "danger");
    if (urlInput) urlInput.value = quizText("Lỗi khi tạo liên kết.");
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
    showToast(quizText("Đã sao chép liên kết."), "success");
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
        showToast(quizText("Đã sao chép liên kết."), "success");
      } else {
        showToast(quizText("Hãy sao chép đường dẫn đang được chọn."), "warning");
      }
    }
  }
}

async function triggerNativeShare() {
  if (!currentShareQuiz || !currentShareUrl) return;
  if (navigator.share) {
    try {
      await navigator.share({
        title: currentShareQuiz.title + " - PDC Quiz",
        text: quizFormat("Mời bạn làm thử đề “{0}” ({1} câu, {2} phút).",currentShareQuiz.title,(currentShareQuiz.questions || []).length,currentShareQuiz.timeLimit || 15),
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
    if (descEl) descEl.textContent = quiz.description || quizText("Bộ đề được chia sẻ qua liên kết trực tiếp.");
    if (catEl) catEl.textContent = quiz.category || "Chung";
    if (countEl) countEl.textContent = quizCount((quiz.questions || []).length);
    if (timeEl) timeEl.textContent = (quiz.timeLimit || 15)+quizText(" phút");

    if (previewList) {
      const sample = (quiz.questions || []).slice(0, 3);
      previewList.innerHTML = sample.map((q, idx) => `
        <div style="background: var(--bg-card); padding: 0.6rem 0.85rem; border-radius: var(--radius-sm); border: 1px solid var(--border-subtle); font-size: 0.825rem; line-height: 1.4;">
          <strong style="color: var(--primary);">${quizText("Câu ")}${idx + 1}:</strong> ${escapeHtml(q.text ? q.text.substring(0, 110) : "")}${q.text && q.text.length > 110 ? "..." : ""}
        </div>
      `).join("");
      if ((quiz.questions || []).length > 3) {
        previewList.innerHTML += `<div style="text-align: center; font-size: 0.78rem; color: var(--text-muted); font-style: italic; margin-top: 2px;">${quizFormat("… và {0} câu khác",(quiz.questions || []).length - 3)}</div>`;
      }
    }

    modal.classList.add("open");
  } catch (err) {
    console.error("Lỗi đọc đề thi từ liên kết:", err);
    showToast(quizText("Không mở được đề. Hãy kiểm tra xem liên kết có đầy đủ không."), "danger");
  }
}

async function saveReceivedQuizToLibrary() {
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
    if (!await saveQuizzes([quiz, ...AppState.quizzes], quiz)) return;
    renderDashboard();
    showToast(quizFormat("Đã thêm “{0}” vào thư viện.",quiz.title), "success");
  } else {
    showToast(quizFormat("“{0}” đã có trong thư viện.",quiz.title), "info");
  }
  receivedSharedQuiz = null;
  history.replaceState(null, "", window.location.pathname + window.location.search);
  document.getElementById("modal-received-quiz")?.classList.remove("open");
  return existing?.id || quiz.id;
}

async function startReceivedQuiz(mode = "EXAM") {
  const targetId = await saveReceivedQuizToLibrary();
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
