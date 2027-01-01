"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { root, inside } = require("./paths.cjs");
const { site, version } = require("./site.cjs");
const { serve } = require("./serve.cjs");

// Each run uses an ephemeral profile. Never attach to a real browser session.
async function smoke(files, { direct = false } = {}) {
  // Prefer the locked project dependency. A bundled Node runtime may also ship Playwright.
  const browserLibrary = require.resolve("playwright-core", {
    paths: [__dirname, path.dirname(process.execPath)]
  });
  const { chromium } = require(browserLibrary);
  const context = await chromium.launchPersistentContext("", {
    channel: process.env.PDC_BROWSER || "chrome",
    headless: true,
    reducedMotion: "reduce",
    args: ["--disable-background-networking", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]
  });
  let server;
  try {
    await context.route("https://**/*", route => route.abort());
    context.setDefaultTimeout(10000);
    const errors = [];
    context.on("page", p => p.on("pageerror", err => errors.push(err.message)));
    if (direct) {
      const local = await context.newPage();
      await local.goto(pathToFileURL(inside(root, "index.html")).href);
      assert.equal((await local.locator(".wordmark").innerText()).trim(), "PDC Quiz");
      await local.locator(".wordmark img").evaluate(img => img.decode());
      assert.equal(await local.evaluate(() => typeof openCreator), "function");
      await local.click("#btn-palette-toggle");
      await local.click("#sync-avatar");
      await local.waitForSelector("#sync-retry");
      assert.match(await local.innerText("#sync-message"),/chưa bật/);
      await local.close();
    }
    const pdfPage = await context.newPage();
    await pdfPage.setContent("<p>Question 1: PDC Quiz PDF</p><p>A. One</p><p>B. Two</p>");
    const pdf = await pdfPage.pdf();
    await pdfPage.close();

    server = await serve(files);
    const url = server.url;
    const page = await context.newPage();
    page.on("response", res => {
      if (res.url().startsWith(url) && !res.ok() && !(res.url() === url + "api/sync" && res.status() === 404)) errors.push(res.status() + " " + res.url());
    });
    await page.goto(url);
    await page.evaluate(() => libraryReady);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    const session = await context.newCDPSession(page);
    const { installabilityErrors } = await session.send("Page.getInstallabilityErrors");
    assert.deepEqual(installabilityErrors, []);
    const manifest = await page.evaluate(async () => (await fetch("manifest.json")).json());
    assert.equal(manifest.version, version);
    assert.equal(manifest.name, "PDC Quiz");
    assert.equal((await page.locator(".wordmark").innerText()).trim(), manifest.name);
    assert.equal(await page.locator("#btn-install-pwa").textContent(), "Cài đặt PDC Quiz");
    assert.equal(manifest.start_url, "./index.html");
    assert.ok(await page.evaluate(async key => (await caches.keys()).includes(key), "pdcquiz-cache-v" + version));
    assert.equal(await page.locator(".quiz-card").count(), 0);
    await page.evaluate(() => {
      const quiz = { id: "smoke", title: "Đề kiểm tra", timeLimit: 15, category: "Toán",
        questions: [{ id: "x", text: "1 + 2 = ?", options: ["3", "4"], correctIndex: 0 }] };
      localStorage.setItem("pdcquiz_quizzes_v3", JSON.stringify([quiz]));
      localStorage.setItem("pdcquiz_history_v1", '[{"score":10}]');
      localStorage.setItem("pdcquiz_question_notes", '{"x":"ghi chú"}');
      localStorage.setItem("pdcquiz_theme_v3", "dark");
      localStorage.setItem("pdcquiz_appearance_v1", '{"palette":"mono"}');
    });

    await require("../tests/browser-quality.cjs").checkCache(page);

    // Stop the server, too: a passing reload must come from the service worker.
    await server.close();
    await context.setOffline(true);
    server = null;
    await page.goto(new URL(manifest.start_url, url).href);
    await page.evaluate(() => libraryReady);
    await page.locator(".quiz-card").waitFor();
    assert.ok(await page.evaluate(async () => {
      const src = new URL(document.querySelector('script[src*="appearance.js"]').src);
      src.searchParams.set("v", "previous");
      const response = await fetch(src);
      return response.ok && (await response.text()).includes("const Appearance");
    }), "Offline asset requested by a document from the previous version");
    assert.equal(await page.locator(".quiz-card").count(), 1);
    assert.deepEqual(await page.evaluate(() => [
      getQuizHistory()[0].score, JSON.parse(localStorage.pdcquiz_question_notes).x,
      document.documentElement.dataset.theme, document.documentElement.dataset.palette,
      document.querySelector(".wordmark img").naturalWidth > 0
    ]), [10, "ghi chú", "dark", "mono", true]);
    await page.evaluate(async () => {
      const links = ['link[rel="icon"]', 'link[rel="apple-touch-icon"]'];
      const icons = (await (await fetch("manifest.json")).json()).icons;
      for (const src of [...icons.map(i => i.src), ...links.map(s => document.querySelector(s).href)]) {
        const img = new Image();
        img.src = src;
        await img.decode();
        if (img.naturalWidth !== img.naturalHeight || !img.naturalWidth) throw Error(src);
      }
    });
    for (const width of [320, 375, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 810 });
      assert.ok(await page.evaluate(() => {
        const logo = document.querySelector(".wordmark").getBoundingClientRect();
        const actions = document.querySelector(".top-actions").getBoundingClientRect();
        const search = document.querySelector(".search-field").getBoundingClientRect();
        const filters = document.querySelector(".subject-picker").getBoundingClientRect();
        return logo.right <= actions.left && actions.right <= innerWidth &&
          search.right <= filters.left && document.documentElement.scrollWidth <= innerWidth;
      }), "Header width " + width);
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator("#search-input").fill("de kiem");
    assert.equal(await page.locator(".quiz-card").count(), 1);
    await page.locator("#search-input").fill("không khớp");
    await page.locator('[data-action="reset"]').click();
    await page.locator('[data-layout="list"]').click();
    await page.reload();
    await page.evaluate(() => libraryReady);
    await page.locator(".as-list .quiz-card").waitFor();
    await page.locator('[data-layout="grid"]').click();
    const menuButton = page.locator('[aria-controls="library-menu"]');
    await menuButton.click();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Escape");
    await page.locator("#library-menu").waitFor({ state: "hidden" });
    assert.ok(await menuButton.evaluate(button => document.activeElement === button));

    await page.locator("#btn-palette-toggle").click();
    await page.locator('[data-mode-theme="system"]').click();
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.locator('html[data-theme="light"][data-palette="mono"]').waitFor();
    await page.locator("#solid-controls").check();
    await page.keyboard.press("Escape");
    await page.reload();
    await page.evaluate(() => libraryReady);
    assert.ok(await page.evaluate(() => document.documentElement.hasAttribute("data-solid")));
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.locator('html[data-theme="dark"]').waitFor();

    await page.locator('.quiz-card [data-mode="EXAM"]').click();
    await page.locator("#btn-start-quiz-now").click();
    await page.locator("#btn-finish-quiz").click();
    assert.match(await page.locator("#submit-warning-text").innerText(), /1 câu chưa trả lời/);
    await page.locator("#btn-cancel-submit").click();
    await page.locator(".option-btn").first().click();
    assert.equal(await page.locator("#palette-progress-badge").innerText(), "1 / 1");
    await page.reload();
    await page.evaluate(() => libraryReady);
    assert.equal(await page.locator("#view-runner.active .option-btn.selected").count(), 1);
    assert.equal(await page.locator("#palette-progress-badge").innerText(), "1 / 1");
    page.once("dialog", d => d.accept());
    await page.click("#btn-quit-quiz");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.locator('.quiz-card [data-mode="FLASHCARD"]').click();
    await page.locator("#btn-start-quiz-now").click();
    await page.locator("#flashcard-element").click();
    await page.locator("#flashcard-element.flipped").waitFor();
    await page.reload();
    await page.evaluate(() => libraryReady);
    await page.locator("#view-runner.active #flashcard-element.flipped").waitFor();
    page.once("dialog", d => d.accept());
    await page.click("#btn-quit-quiz");
    const result = await page.evaluate(async bytes => {
      await parsePdfFile(Uint8Array.from(bytes).buffer, "PDC Quiz.pdf");
      const text = document.getElementById("smart-text-input").value;
      return [text.includes("PDC Quiz"), pdfjsLib.GlobalWorkerOptions.workerSrc, JSZip.version];
    }, Array.from(pdf));
    assert.deepEqual(result, [true, "vendor/pdf.worker.min.js", "3.10.2"]);
    await require("../tests/browser-quality.cjs").checkInteractions(page);
    await require("../tests/glass.cjs").checkGlass(page);
    await require("../tests/storage.cjs").checkStorage(page);
    await require("../tests/word-layout.cjs").checkWord(page);
    assert.deepEqual(errors, []);
    console.log("Browser OK · installability, offline restart, data, layout, search, keyboard, theme, exam, Flashcard, PDF and JSZip");
  } finally {
    if (server) await server.close();
    await context.close();
  }
}

if (require.main === module) smoke(site(false), { direct: true }).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
module.exports = { smoke };
