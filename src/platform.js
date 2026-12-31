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
          showToast(quizText("Đang cài đặt PDC Quiz…"), "success");
        }
        AppState.deferredPrompt = null;
        btnInstall.style.display = "none";
      } else {
        showToast(quizText("Chọn Cài đặt trên thanh địa chỉ của trình duyệt."), "info");
      }
    });
  }

  window.addEventListener("appinstalled", () => {
    showToast(quizText("Đã cài đặt PDC Quiz."), "success");
    if (btnInstall) btnInstall.style.display = "none";
    AppState.deferredPrompt = null;
  });

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", () => {
      const version = document.querySelector('meta[name="application-version"]').content;
      navigator.serviceWorker.register("./sw.js?v=" + version)
        .catch(err => console.warn(quizText("Lỗi đăng ký Service Worker:"), err));
    });
  }
}

// --- LEARNING ANALYTICS & PROGRESS ENGINE ---

// Preserve the original bytes before replacing a partially readable list.
function decodeRecords(raw, validate) {
  if (raw === null) return { entries: [], damaged: false };
  let list;
  try {
    list = JSON.parse(raw);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  }
  if (!Array.isArray(list)) return { entries: [], damaged: true };
  const entries = list.filter(validate);
  return { entries, damaged: entries.length !== list.length };
}

function saveRecords(key, next, validate) {
  if (QuizCloud.active) return QuizCloud.records.set(key, next);
  const raw = localStorage.getItem(key);
  if (decodeRecords(raw, validate).damaged) {
    localStorage.setItem(key + "_recovery_" + Date.now(), raw);
    showToast(quizText("Đã sao lưu dữ liệu gốc có bản ghi không đọc được."), "warning");
  }
  localStorage.setItem(key, JSON.stringify(next));
}

function validHistoryEntry(item) {
  return !!item && typeof item === "object" && !Array.isArray(item) &&
    [item.percent, item.score10, item.score].some(Number.isFinite) &&
    ["score", "score10", "percent", "timeSpent", "correctCount", "total"].every(
      key => item[key] == null || Number.isFinite(item[key])
    );
}

function getQuizHistory() {
  if (QuizCloud.active) return QuizCloud.records.get(STORAGE_KEYS.HISTORY) || [];
  return decodeRecords(readPreference(STORAGE_KEYS.HISTORY), validHistoryEntry).entries;
}

function saveQuizHistory(record) {
  try {
    const history = getQuizHistory();
    history.unshift(record);
    saveRecords(STORAGE_KEYS.HISTORY, history.slice(0, 100), validHistoryEntry);
  } catch (e) {
    console.error(quizText("Lỗi lưu lịch sử"), e);
    showToast(quizText("Chưa lưu được kết quả vào lịch sử trên thiết bị."), "warning");
  }
}

function clearQuizHistory() {
  if (confirm(quizText("Bạn có chắc chắn muốn xóa toàn bộ lịch sử thi và thống kê không?"))) {
    try {
      saveRecords(STORAGE_KEYS.HISTORY, [], validHistoryEntry);
    } catch {
      showToast(quizText("Không thể cập nhật lịch sử trên thiết bị."), "warning");
      return;
    }
    renderAnalyticsModal();
    showToast(quizText("Đã xóa lịch sử làm bài."), "info");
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
    const score = Math.max(0, Math.min(10, item.score10 ?? item.score ?? item.percent / 10));
    const x = padLeft + (data.length === 1 ? 0.5 : idx / (data.length - 1)) * chartW;
    const y = padTop + chartH - (score / 10) * chartH;
    return { x, y, score, percent: item.percent, title: displayQuizTitle(item) };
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
  const history = getQuizHistory().map(item => ({
    ...item, percent: item.percent ?? Math.round((item.score10 ?? item.score) * 10)
  }));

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
    if (totalTimeEl) totalTimeEl.textContent = quizText("0 phút");
    if (historyListEl) {
      historyListEl.innerHTML = `
        <div style="text-align: center; padding: 2rem; color: var(--text-muted); font-size: 0.9rem;">
          ${quizText("Chưa có bài làm.")}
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
  if (totalTimeEl) totalTimeEl.textContent = `${totalMinutes}${quizText(" phút")}`;

  drawAnalyticsChart(history);

  if (historyListEl) {
    historyListEl.innerHTML = history.slice(0, 30).map(item => {
      const dateStr = item.timestamp ? new Date(item.timestamp).toLocaleString(QuizLocale.tag, {
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit"
      }) : quizText("Vừa xong");
      const isPass = (item.percent || 0) >= 50;
      const badgeClass = item.mode === "EXAM" ? "badge-warning" : "badge-primary";
      const modeLabel = item.mode === "EXAM" ? quizText("Thi thử") : (item.mode === "FLASHCARD" ? "Flashcard" : quizText("Ôn tập"));

      return `
        <div class="analytics-history-row" style="display: flex; justify-content: space-between; align-items: center; padding: 0.85rem 1rem; border-bottom: 1px solid var(--border-subtle); gap: 0.75rem;">
          <div style="flex: 1; min-width: 0;">
            <div style="display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.2rem;">
              <span class="badge ${badgeClass}" style="font-size: 0.7rem; padding: 0.15rem 0.45rem;">${modeLabel}</span>
              <strong style="font-size: 0.925rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(displayQuizTitle(item))}</strong>
            </div>
            <div style="font-size: 0.775rem; color: var(--text-muted);">
              ${dateStr} • ${quizText("Đúng")}: ${item.correctCount || 0}/${item.total || 0} • ${quizText("Thời gian")}: ${Math.floor((item.timeSpent || 0) / 60)}${quizText("p")}${(item.timeSpent || 0) % 60}s
            </div>
          </div>
          <div style="text-align: right; min-width: 75px;">
            <div style="font-weight: 800; font-size: 1.1rem; color: ${isPass ? 'var(--success)' : 'var(--danger)'};">
            ${item.score10 ?? item.score ?? (item.percent / 10).toFixed(1)}/10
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
