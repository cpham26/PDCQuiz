const assert = require("node:assert/strict");

// Runs in the isolated browser used to check both source and packaged web files.
async function checkCache(page) {
  assert.equal(await page.evaluate(async () => {
    const cache = await caches.open((await caches.keys()).find(key => key.startsWith("pdcquiz-cache-")));
    const before = (await cache.keys()).length;
    for (const suffix of ["first", "second"]) await fetch("./index.html?test=" + suffix);
    return (await cache.keys()).length - before;
  }), 0, "Query strings must not create permanent cache entries");
}

async function checkInteractions(page) {
  await page.reload();
  await page.evaluate(() => libraryReady);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const result = await page.evaluate(async () => {
    const element = selector => document.querySelector(selector);
    const frame = () => new Promise(requestAnimationFrame);
    const quiz = AppState.quizzes[0];
    const questions = Array.from({length: 80}, (_, i) => ({
      ...quiz.questions[0], id: "q" + i, text: "Câu " + i, correctIndex: 0
    }));
    AppState.autoAdvance = "off";
    const start = mode => initRunnerSession({
      quizId: quiz.id, quizTitle: quiz.title, category: quiz.category, durationMinutes: 1, questions, mode
    });
    const verified = [];
    function check(condition, label) {
      if (!condition) throw new Error(label);
      verified.push(label);
    }

    const first = element(".quiz-card");
    AppState.searchQuery = "de kiem";
    renderDashboard();
    check(first === element(".quiz-card"), "Stable search result");

    const trigger = element('[aria-controls="library-menu"]');
    const menu = element("#library-menu");
    for (let i = 0; i < 8; i++) {
      trigger.click();
      await frame();
      trigger.click();
    }
    trigger.click();
    await Promise.all(menu.getAnimations().map(a => a.finished));
    check(!menu.hidden && !menu.inert && trigger.getAttribute("aria-expanded") === "true", "Menu reversal");
    trigger.click();
    await Promise.all(menu.getAnimations().map(a => a.finished));

    start("EXAM");
    const button = element(".option-btn");
    const question = element("#question-text-content").firstChild;
    button.focus();
    const get = Storage.prototype.getItem;
    let reads = 0;
    Storage.prototype.getItem = function (key) {
      if (key === STORAGE_KEYS.QUESTION_NOTES) reads++;
      return get.call(this, key);
    };
    try {
      button.click();
    } finally {
      Storage.prototype.getItem = get;
    }
    check(document.activeElement === button && question.isConnected && reads <= 1, "Answer focus and bounded reads");
    const marker = getComputedStyle(button, "::after");
    check(marker.width === "17px" && marker.height === "17px" &&
      marker.backgroundImage === "none" && marker.backgroundClip === "content-box",
      "First answer uses a fixed-size selection indicator");
    selectOption(0, 1);
    loadQuestion(1);
    selectOption(1, 0);
    check(element("#palette-progress-badge").textContent === "2 / 80", "Answer count after correction");
    const session = AppState.session;
    syncRunnerClock(session, session.startedAt + 4200);
    check(session.timeRemaining === 56 && session.timeSpent === 4, "Delayed timer");
    session.startedAt = performance.now() - 61000;
    selectOption(1, 1);
    check(session.isSubmitted && session.userAnswers[1] === 0 && session.timeSpent === 60 &&
      element("#result-stat-correct").textContent === "1" &&
      element("#result-stat-wrong").textContent === "1" &&
      element("#result-stat-skipped").textContent === "78", "Deadline and score");

    start("PRACTICE");
    selectOption(0, 1);
    selectOption(0, 0);
    check(AppState.session.userAnswers[0] === 1 && element(".correct-choice") &&
      element(".wrong-choice") && element("#practice-wrong-count").textContent === "1", "Practice lock");

    start("FLASHCARD");
    flipFlashcard();
    toggleFlagCurrentQuestion();
    check(element("#flashcard-element").classList.contains("flipped"), "Flag preserves card face");
    loadQuestion(1);
    await frame();
    check(getComputedStyle(element(".flashcard-inner")).transform === "none", "New card hides answer");

    start("SURVIVAL");
    const survival = AppState.session;
    loadQuestion(2);
    check(survival.currentIndex === 0, "Survival navigation");
    syncRunnerClock(survival, survival.survivalDeadline + 1);
    selectOption(0, 0);
    check(survival.userAnswers[0] === -1 && survival.survivalLives === 2 &&
      !survival.survivalScore, "Survival timeout");
    start("SURVIVAL");
    selectOption(0, 0);
    check(survival.survivalAdvanceTimer === null && AppState.session.survivalScore === 100 &&
      AppState.session.survivalNextTime === 20, "Session reset and bonus");
    openCreator();

    const input = element("#smart-text-input");
    const read = FileReader.prototype.readAsText;
    let reader;
    try {
      FileReader.prototype.readAsText = function () { reader = this; };
      handleFileUpload(new File(["Cũ"], "late.txt"));
      input.value = "Nội dung mới";
      input.dispatchEvent(new Event("input"));
      reader.onload({target: {result: "Cũ"}});
      check(input.value === "Nội dung mới" && !draftTask, "Late import");
    } finally {
      FileReader.prototype.readAsText = read;
    }

    const oldRequest = window.askSharedAi;
    const shared = Object.getOwnPropertyDescriptor(QuizCloud,"shared");
    let respond;
    try {
      Object.defineProperty(QuizCloud,"shared",{value:{provider:"gemini",label:"Google Gemini",model:"mock",revision:"r",perUser:5},configurable:true});
      window.askSharedAi = () => new Promise(resolve => { respond = resolve; });
      openAiGeneratorModal();
      element("#ai-gen-topic").value = "Toán";
      check(!element("#ai-gen-key-input"), "No personal API key");
      const request = handleGenerateExamWithAi();
      closeAiGeneratorModal();
      respond("Câu 1. 2+2?\n*A. 4\nB. 5");
      await request;
      check(input.value === "Nội dung mới" && !element("#btn-submit-ai-generator").disabled, "Cancelled generation");
    } finally {
      window.askSharedAi = oldRequest;
      Object.defineProperty(QuizCloud,"shared",shared);
    }
    return verified;
  });
  console.log("Browser regression checks · " + result.length);
}

module.exports = { checkCache, checkInteractions };
