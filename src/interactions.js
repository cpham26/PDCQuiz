// =============================================================================
//  FLASHCARD TOUCH / MOUSE SWIPE ENGINE
// =============================================================================
let flashcardSwipeState = {
  isDragging: false,
  startX: 0,
  startY: 0,
  pointerId: null,
  draggedDistance: 0
};

function initFlashcardSwipe() {
  const card = document.getElementById("flashcard-element");
  if (!card) return;

  const stampRight = document.getElementById("flashcard-stamp-right");
  const stampLeft = document.getElementById("flashcard-stamp-left");

  function onPointerDown(e) {
    if (!e.isPrimary || e.button !== 0 || e.target.closest("img")) return;
    clearTimeout(flashcardSwipeState.cleanup);
    if (e.target.closest("button") || e.target.closest(".flashcard-action-bar")) return;
    if (!e.isPrimary || e.button !== 0) return;
    flashcardSwipeState.isDragging = true;
    flashcardSwipeState.startX = e.clientX;
    flashcardSwipeState.startY = e.clientY;
    flashcardSwipeState.pointerId = e.pointerId;
    flashcardSwipeState.draggedDistance = 0;

    card.classList.remove("flashcard-reset-pos", "flashcard-swiping-right", "flashcard-swiping-left");
  }

  function onPointerMove(e) {
    if (!flashcardSwipeState.isDragging || flashcardSwipeState.pointerId !== e.pointerId) return;
    const clientX = e.clientX;
    const clientY = e.clientY;
    const dx = clientX - flashcardSwipeState.startX;
    const dy = clientY - flashcardSwipeState.startY;
    flashcardSwipeState.draggedDistance = Math.hypot(dx, dy);

    if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 10) {
      resetDrag();
      return;
    }
    const rotation = PdcUI.canMove() ? dx * 0.06 : 0;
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
    if (!flashcardSwipeState.isDragging || flashcardSwipeState.pointerId !== e.pointerId) return;
    flashcardSwipeState.isDragging = false;
    const dx = e.clientX - flashcardSwipeState.startX;

    if (stampRight) stampRight.style.opacity = 0;
    if (stampLeft) stampLeft.style.opacity = 0;

    const SWIPE_THRESHOLD = 95;
    if (Math.abs(dx) > SWIPE_THRESHOLD) {
      flashcardSwipeState.draggedDistance = Math.abs(dx);
      const animation = dx > 0 ? "flashcard-swiping-right" : "flashcard-swiping-left";
      card.classList.add(animation);
      if (dx > 0) markFlashcardMastered();
      else markFlashcardNeedReview();
      if (AppState.session.currentIndex === AppState.session.questions.length - 1) {
        flashcardSwipeState.cleanup = setTimeout(() => flashcardSwipeState.reset(), 350);
      }
    } else {
      card.classList.add("flashcard-reset-pos");
      card.style.transform = "";
    }
  }

  function resetDrag() {
    if (!flashcardSwipeState.isDragging) return;
    flashcardSwipeState.isDragging = false;
    card.classList.add("flashcard-reset-pos");
    card.style.transform = "";
    if (stampRight) stampRight.style.opacity = 0;
    if (stampLeft) stampLeft.style.opacity = 0;
  }

  flashcardSwipeState.reset = () => {
    clearTimeout(flashcardSwipeState.cleanup);
    resetDrag();
    card.style.transform = "";
    card.classList.remove("flashcard-reset-pos", "flashcard-swiping-right", "flashcard-swiping-left");
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) resetDrag();
  });
  card.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", resetDrag);
  window.addEventListener("blur", resetDrag);
}

// =============================================================================
// FOCUS OFFLINE AMBIENT SOUND SYNTHESIZER (WEB AUDIO API)
// =============================================================================
let focusAudioCtx = null;
let focusMasterGain = null;
let currentFocusSoundType = "off";
let activeFocusAudioNodes = [];

function initFocusAudioContext() {
  if (!focusAudioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    focusAudioCtx = new AudioContextClass();
    focusMasterGain = focusAudioCtx.createGain();
    focusMasterGain.gain.setValueAtTime(0.5, focusAudioCtx.currentTime);
    focusMasterGain.connect(focusAudioCtx.destination);
  }
  if (focusAudioCtx.state === "suspended") {
    focusAudioCtx.resume();
  }
  return focusAudioCtx;
}

function stopCurrentFocusSound() {
  if (activeFocusAudioNodes && activeFocusAudioNodes.length > 0) {
    activeFocusAudioNodes.forEach(node => {
      try {
        if (node.stop) node.stop();
        if (node.disconnect) node.disconnect();
      } catch (e) {}
    });
    activeFocusAudioNodes = [];
  }
  currentFocusSoundType = "off";
  updateFocusUi("off");
}

function setFocusAmbientSound(type) {
  const ctx = initFocusAudioContext();
  if (!ctx) return;

  stopCurrentFocusSound();

  if (type === "off") {
    return;
  }

  currentFocusSoundType = type;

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
    filter.connect(focusMasterGain);
    whiteNoise.start(0);

    activeFocusAudioNodes.push(whiteNoise, filter);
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
    waveGain.connect(focusMasterGain);

    brownNoise.start(0);
    lfo.start(0);

    activeFocusAudioNodes.push(brownNoise, waveFilter, waveGain, lfo, lfoGain);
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
    alphaGain.connect(focusMasterGain);

    osc1.start(0);
    osc2.start(0);

    activeFocusAudioNodes.push(osc1, osc2, alphaGain);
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
    filter.connect(focusMasterGain);
    whiteNoise.start(0);

    activeFocusAudioNodes.push(whiteNoise, filter);
  }

  updateFocusUi(type);
}

function getFocusSoundTitle(type) {
  switch (type) {
    case "rain": return "Mưa rơi êm đềm";
    case "waves": return "Sóng biển dạt dào";
    case "alpha": return "Sóng não Alpha 40Hz";
    case "whitenoise": return "Tiếng ồn trắng tĩnh lặng";
    default: return "Tắt âm";
  }
}

function updateFocusUi(type) {
  const label = document.getElementById("focus-ambient-label");
  const btnAmbient = document.getElementById("btn-focus-ambient");
  if (label) label.textContent = type === "off" ? "Âm thanh" : getFocusSoundTitle(type);
  if (btnAmbient) btnAmbient.classList.toggle("active", type !== "off");

  document.querySelectorAll(".focus-opt-btn").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-sound") === type);
  });
}

function setFocusAmbientVolume(volume) {
  if (focusMasterGain && focusAudioCtx) {
    const val = Math.max(0, Math.min(1, parseFloat(volume) || 0.5));
    focusMasterGain.gain.setValueAtTime(val, focusAudioCtx.currentTime);
  }
}

// Expose v3.1 functions to window
window.printQuizById = printQuizById;
window.printQuizPaper = printQuizPaper;
window.printCurrentResult = printCurrentResult;
window.toggleFocusMode = toggleFocusMode;
window.removeMistakeFromVault = removeMistakeFromVault;
window.clearMistakeVault = clearMistakeVault;
window.startPracticeMistakeVault = startPracticeMistakeVault;
window.showCompletionEffect = showCompletionEffect;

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
window.setFocusAmbientSound = setFocusAmbientSound;
window.setFocusAmbientVolume = setFocusAmbientVolume;
