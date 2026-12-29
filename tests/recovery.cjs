"use strict";

const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");
const { site } = require("../tools/site.cjs");
const { serve } = require("../tools/serve.cjs");

// Temporary profile, loopback server, no account or external service.
async function run() {
  const browser = await chromium.launch({ channel: process.env.PDC_BROWSER || "chrome",
    args: ["--disable-background-networking", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"] });
  let server;
  try {
    server = await serve(site(false));
    const context = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block" });
    await context.route("https://**/*", route => route.abort());
    context.setDefaultTimeout(7000);
    const page = await context.newPage();
    const errors = [], dialogs = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("dialog", async dialog => { dialogs.push(dialog.type()); await dialog.accept(); });
    await page.goto(server.url);
    await page.evaluate(() => libraryReady);
    const image = await page.evaluate(async () => {
      setAutoAdvanceSetting("off");
      writePreference(STORAGE_KEYS.SOUND, "false");
      const image = document.createElement("canvas").toDataURL();
      const questions = Array.from({ length: 8 }, (_, i) => ({
        id: "q-" + i, text: "Sample " + i, options: ["A", "B", "A", "D"], correctIndex: i % 4,
        image, images: [image, image], explanation: "Test " + i
      }));
      if (!await saveQuizzes([{ id: "sample", title: "Đề mẫu", category: "Toán", questions, timeLimit: 1 }])) throw Error("fixture");
      renderDashboard();
      return image;
    });
    const read = () => page.evaluate(() => sessionStorage.getItem("pdcquiz_work_v1"));
    const reload = async expected => {
      await page.reload();
      await page.evaluate(() => libraryReady);
      assert.equal(await page.evaluate(() => document.querySelector(".view.active").id), "view-" + expected);
    };
    const start = async mode => {
      await page.evaluate(mode => {
        openSetupModal("sample", mode);
        document.getElementById("toggle-shuffle-options").checked = true;
        document.getElementById("toggle-shuffle-questions").checked = true;
        document.getElementById("select-question-limit").value = "5";
      }, mode);
      await page.click("#btn-start-quiz-now");
    };
    const runner = () => page.evaluate(() => {
      const s = AppState.session;
      return { mode: s.mode, index: s.currentIndex, flags: [...s.flags], answers: s.userAnswers, count: s.answeredCount,
        started: performance.timeOrigin + s.startedAt, order: s.questions.map(q => [q.id, q.options, q.correctIndex]) };
    });
    const triggerUnload = () => page.evaluate(() => !window.dispatchEvent(new Event("beforeunload", { cancelable: true })));
    assert.equal(await triggerUnload(), false);
    await start("EXAM");
    await page.evaluate(() => {
      AppState.session.startedAt -= 17005;
      selectOption(0, 1);
      selectOption(0, 2);
      loadQuestion(3);
      selectOption(3, 0);
      toggleFlagCurrentQuestion();
    });
    const initial = await runner();
    assert.equal(initial.order.length, 5);
    assert.deepEqual(initial.answers, { 0: 2, 3: 0 });
    assert.deepEqual(initial.flags, [3]);
    assert.equal((await read()).includes(image), false, "The runner must not duplicate images");
    const other = await context.newPage();
    await other.goto(server.url);
    await other.evaluate(() => libraryReady);
    assert.equal(await other.evaluate(() => sessionStorage.getItem("pdcquiz_work_v1")), null);
    await other.close();
    await reload("runner");
    assert.deepEqual(dialogs, ["beforeunload"]);
    assert.deepEqual(await runner(), initial);
    assert.equal(await page.innerText("#palette-progress-badge"), "2 / 5");
    assert.equal(await page.locator("#question-image-box img").count(), 2);
    assert.equal(await page.getAttribute("#btn-flag-question", "aria-pressed"), "true");
    assert.ok(await page.evaluate(() => AppState.session.timeRemaining <= 43 && AppState.session.timeRemaining > 0));
    // Move the stored origin at the next startup, after the old document is
    // gone. A live timeout would correctly submit during visibilitychange.
    await page.evaluate(() => sessionStorage.setItem("expire-once", "1"));
    await page.addInitScript(() => {
      if (!sessionStorage.getItem("expire-once")) return;
      sessionStorage.removeItem("expire-once");
      const data = JSON.parse(sessionStorage.getItem("pdcquiz_work_v1"));
      data.started = performance.timeOrigin - 61000;
      sessionStorage.setItem("pdcquiz_work_v1", JSON.stringify(data));
    });
    await reload("result");
    assert.equal(await read(), null);
    assert.equal(await triggerUnload(), false);
    await reload("dashboard");
    assert.deepEqual(await page.evaluate(() => getQuizHistory().map(h => [h.timeSpent, h.skippedCount])), [[60, 3]]);

    await start("PRACTICE");
    await page.evaluate(() => selectOption(0, AppState.session.questions[0].correctIndex));
    await reload("runner");
    assert.equal(await page.evaluate(() => AppState.session.practiceCorrect), 1);
    await page.click("#btn-quit-quiz");
    assert.equal(await read(), null);
    await reload("dashboard");
    await start("SURVIVAL");
    const deadline = await page.evaluate(() => AppState.session.survivalDeadline + performance.timeOrigin);
    await reload("runner");
    assert.equal(await page.evaluate(() => AppState.session.survivalDeadline + performance.timeOrigin), deadline);
    await page.evaluate(() => selectOption(0, AppState.session.questions[0].correctIndex));
    await reload("runner");
    await page.waitForFunction(() => AppState.session.currentIndex === 1);
    assert.deepEqual(await page.evaluate(() => [AppState.session.survivalScore, AppState.session.survivalQuestionLimit]), [100, 20]);
    await page.evaluate(() => endSurvivalGame());
    assert.equal(await read(), null);
    await reload("dashboard");

    await page.click("#btn-open-create");
    assert.equal(await triggerUnload(), false);
    await page.fill("#input-quiz-title", "Bản nháp");
    await page.fill("#input-quiz-desc", "Nội dung chưa xong");
    await page.fill("#smart-text-input", "Câu 1: Đang nhập");
    await reload("creator"); // User typing immediately followed by F5, before the debounce.
    assert.equal(await page.inputValue("#input-quiz-title"), "Bản nháp");
    assert.equal(await page.inputValue("#input-quiz-desc"), "Nội dung chưa xong");
    assert.equal(await page.inputValue("#smart-text-input"), "Câu 1: Đang nhập");
    await page.evaluate(image => replaceImportedDraft("Câu 1: Nháp\n[HINHANH:img]\n*A. 1\nB. 2", [["img", image]], true), image);
    await reload("creator");
    assert.deepEqual(await page.evaluate(() => [pdfImageRegistry.get("img"), wordParagraphDraft]), [image, true]);
    await page.click("#btn-back-from-creator");
    assert.equal(await triggerUnload(), false);
    await reload("dashboard");
    await page.click("#btn-open-create");
    await page.click('[data-tab="tab-manual-builder"]');
    await page.click("#btn-add-manual-q");
    const manualField = page.locator("#manual-questions-container input[type=text]").first();
    await manualField.fill("Chưa đủ phương án");
    await reload("creator");
    assert.equal(await manualField.inputValue(), "Chưa đủ phương án");
    await page.click("#btn-cancel-creator");
    await page.evaluate(() => openEditQuiz("sample"));
    assert.equal(await triggerUnload(), false);
    await page.click('[data-remove-image][data-question="0"][data-picture="0"]');
    await reload("edit-quiz");
    assert.equal(await page.evaluate(() => editQuizQuestionsList[0].images.length), 1);
    await page.click("#tab-btn-edit-text");
    await page.fill("#edit-quiz-raw-text", "Câu 1: Chưa đọc được");
    await reload("edit-quiz");
    assert.equal(await page.inputValue("#edit-quiz-raw-text"), "Câu 1: Chưa đọc được");
    assert.equal(await page.evaluate(() => AppState.quizzes[0].questions[0].images.length), 2);
    await page.click("#btn-back-from-edit-quiz");
    await page.evaluate(() => openEditQuiz("sample"));
    await page.fill("#edit-quiz-title", "Đã lưu");
    await page.click("#btn-edit-quiz-save-top");
    await page.waitForSelector("#view-dashboard.active");
    assert.equal(await read(), null);
    await reload("dashboard");
    assert.equal(await page.evaluate(() => AppState.quizzes[0].title), "Đã lưu");

    await page.click("#btn-open-create");
    await page.fill("#input-quiz-title", "Tạm");
    assert.equal(await triggerUnload(), true);
    assert.ok(await read());
    await page.evaluate(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function(...args) {
        if (this === sessionStorage) throw new DOMException("Sample", "QuotaExceededError");
        return original.apply(this, args);
      };
    });
    await page.fill("#input-quiz-title", "Mới nhất");
    assert.equal(await triggerUnload(), true);
    assert.equal(await read(), null, "Never restore an older draft after quota failure");
    assert.equal(await page.inputValue("#input-quiz-title"), "Mới nhất");
    await page.click("#btn-cancel-creator");
    await reload("dashboard");
    await page.evaluate(() => sessionStorage.setItem("pdcquiz_work_v1", "{broken"));
    await reload("dashboard");
    assert.equal(await read(), null);
    await page.evaluate(() => Object.defineProperty(QuizCloud, "active", { value: true }));
    await page.evaluate(() => openEditQuiz("sample"));
    await page.fill("#edit-quiz-title", "Nội dung tài khoản");
    assert.equal(await triggerUnload(), true);
    assert.equal(await read(), null);
    await page.click("#btn-back-from-edit-quiz");
    await start("EXAM");
    assert.equal(await triggerUnload(), true);
    assert.equal(await read(), null);
    await page.evaluate(() => QuizRecovery.accountReload());
    assert.equal(await triggerUnload(), false);
    assert.deepEqual(errors, []);
    console.log("Recovery OK · shuffled exam, timer, history, practice, survival, editor, images, storage and account isolation");
  } finally {
    await browser.close();
    await server?.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
