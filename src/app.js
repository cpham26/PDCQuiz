// =============================================================================
// 13. GLOBAL EVENT LISTENERS & SETUP
// =============================================================================

document.addEventListener("DOMContentLoaded", () => {
  Appearance.init();
  initFullscreen();
  PdcUI.init();
  document.body.inert = true;
  libraryReady = loadQuizzes().finally(() => { document.body.inert = false; });
  libraryReady.then(QuizCloud.init);
  setupAiImageOcr();

  // 2. Navigation & Theme
  let edited = false;
  for (const editor of document.querySelectorAll("#view-creator, #view-edit-quiz")) {
    editor.addEventListener("input", () => { edited = true; });
    editor.addEventListener("change", () => { edited = true; });
    editor.addEventListener("click", event => {
      const button = event.target.closest("button");
      if (!button) return;
      if (/^(move|duplicate|delete|addNew|remove|set)EditQuestion/.test(button.getAttribute("onclick") || "") ||
          button.matches('[id*="add-edit"], [id*="edit-add"]')) edited = true;
    }, true);
    new MutationObserver(() => {
      if (!editor.classList.contains("active")) edited = false;
    }).observe(editor, {attributes:true, attributeFilter:["class"]});
  }
  function returnHome() {
    if (document.querySelector("#view-runner.active")) {
      document.getElementById("btn-quit-quiz").click();
      return;
    }
    const creating = document.querySelector("#view-creator.active");
    if (edited || (creating && (document.getElementById("smart-text-input").value.trim() || manualQuestionsList.length))) {
      if (!confirm("Bạn chưa lưu thay đổi. Bỏ thay đổi và về thư viện?")) return;
    }
    if (creating) resetCreatorForm();
    switchView("view-dashboard");
  }
  document.getElementById("btn-nav-home").addEventListener("click", returnHome);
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
  document.getElementById("btn-back-from-creator").addEventListener("click", returnHome);
  document.getElementById("btn-cancel-creator").addEventListener("click", returnHome);
  document.getElementById("btn-result-to-home").addEventListener("click", () => switchView("view-dashboard"));

  // 3. Search & Category Filters
  const searchInput = document.getElementById("search-input");
  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      AppState.searchQuery = e.target.value;
      renderDashboard();
      QuizCloud.catalog?.scan();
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
    smartTextarea.addEventListener("paste", () => {
      if (smartTextarea.selectionStart === 0 && smartTextarea.selectionEnd === smartTextarea.value.length) {
        wordParagraphDraft = false;
      }
    });
    smartTextarea.addEventListener("input", () => {
      cancelDraftTask();
      if (!smartTextarea.value.trim()) wordParagraphDraft = false;
      manualTextSnapshot = null;
      updateSmartParsePreview();
    });
  }

  // Nút xóa trắng văn bản trong Creator
  const btnClearSmartText = document.getElementById("btn-clear-smart-text");
  if (btnClearSmartText) {
    btnClearSmartText.addEventListener("click", () => {
      cancelDraftTask();
      clearSmartTextInput();
    });
  }

  // Toggle detail preview list
  const togglePreviewBtn = document.getElementById("btn-toggle-parsed-preview");
  if (togglePreviewBtn) {
    togglePreviewBtn.addEventListener("click", () => {
      const container = document.getElementById("parsed-preview-container");
      const isVisible = container.style.display !== "none";
      container.style.display = isVisible ? "none" : "block";
      togglePreviewBtn.textContent = isVisible
        ? "Xem trước câu hỏi"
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
  function closeEnhancer() {
    cancelDraftTask();
    modalGemini.classList.remove("open");
  }
  btnCloseGemini?.addEventListener("click", closeEnhancer);
  btnCancelGemini?.addEventListener("click", closeEnhancer);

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
      const task = beginDraftTask(() => {
        if (loadingEl) loadingEl.style.display = "none";
        btnExecuteGemini.disabled = false;
      }, modalGemini);
      if (loadingEl) loadingEl.style.display = "block";
      btnExecuteGemini.disabled = true;

      try {
        const enhancedText = await callGeminiAiEnhancer(textarea.value, key, selectedTask, task.signal);
        if (!task.current()) return;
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
        if (!task.current()) return;
        console.error("AI Error:", err);
        showToast(aiFeedback(err, "Không xử lý được đề. Hãy kiểm tra nội dung và thử lại."), "danger");
      } finally {
        task.finish();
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
  if (btnCloseAiTutor && modalAiTutor) btnCloseAiTutor.addEventListener("click", closeTutor);
  if (btnCloseAiTutorFooter && modalAiTutor) btnCloseAiTutorFooter.addEventListener("click", closeTutor);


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
  if (btnBackEditQuiz) btnBackEditQuiz.addEventListener("click", returnHome);

  const btnCancelEditTop = document.getElementById("btn-edit-quiz-cancel-top");
  if (btnCancelEditTop) btnCancelEditTop.addEventListener("click", returnHome);

  const btnCancelEditBottom = document.getElementById("btn-edit-quiz-cancel-bottom");
  if (btnCancelEditBottom) btnCancelEditBottom.addEventListener("click", returnHome);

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
        paletteEl.scrollIntoView({ behavior: PdcUI.canMove() ? "smooth" : "auto", block: "nearest" });
      }
    });
  }

  document.getElementById("btn-flag-question").addEventListener("click", toggleFlagCurrentQuestion);

  // Flashcard flip on click
  const flashcardEl = document.getElementById("flashcard-element");
  if (flashcardEl) {
    flashcardEl.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) flipFlashcard();
      }
    });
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
    if (confirm("Thoát bài làm? Tiến độ hiện tại sẽ bị mất.")) {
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
    if (document.body.inert || document.querySelector(".storage-warning[open], #sync-panel[open]") || document.getElementById("appearance-panel").open || document.querySelector(".modal-backdrop.open, .action-sheet:not([hidden]):not([inert]), #view-runner [aria-expanded=true][aria-controls]")) return;
    if (e.isComposing || (e.repeat && !["ArrowLeft", "ArrowRight"].includes(e.key))) return;
    // Ignore when typing in inputs/textareas/contenteditables
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.("input, textarea, select") || e.target.isContentEditable) return;

    if (e.key === "Escape") {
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
    if (e.key === " " && AppState.session.isFlashcard && !e.target.closest("button")) {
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

    // Focus mode toggle: Z
    if (key === "Z") {
      toggleFocusMode();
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
