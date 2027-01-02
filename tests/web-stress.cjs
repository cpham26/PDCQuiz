"use strict";

// Optional, isolated measurements against the verified ZIP. No browser profile is reused.
const assert = require("node:assert/strict");
const path = require("node:path");
const { root, read } = require("../tools/paths.cjs");
const { version, site } = require("../tools/site.cjs");
const { folder, filename, unpack, olderPackages, checksum } = require("../tools/package.cjs");
const { serve } = require("../tools/serve.cjs");

function fixture(n, len) {
  const topics = ["Toán học", "Sinh học", "Lịch sử", "Tiếng Anh", "Tin học", "Địa lý"];
  const labels = ["Đại số và giải tích", "Sinh học tế bào", "Lịch sử Việt Nam",
    "Luyện đọc hiểu tiếng Anh B1", "Cấu trúc dữ liệu", "Địa lý tự nhiên"];
  return Array.from({length: n}, (_, i) => ({
    id: "test-" + i, title: labels[i % 6] + " – Đề luyện tập " + (i + 1),
    category: topics[i % 6], timeLimit: 15, isCustom: true,
    description: "Ôn tập và kiểm tra kiến thức học kỳ II.",
    questions: Array.from({length: i === 0 ? len : 4}, (_, j) => ({
      id: "q" + j, text: "Câu " + (j + 1) + ". Giá trị của biểu thức 3 × " + j + " + 1 bằng bao nhiêu?",
      options: [String(j * 3 + 1), String(j), String(j + 2), String(j * 3)], correctIndex: 0,
      explanation: "Kết quả là " + (j * 3 + 1) + "."
    }))
  }));
}

// Before publishing, measure the previous verified release with the same workload.
// Read its static files in memory without extracting any ZIP paths to disk.
async function loadRelease(target) {
  if (target === version) return unpack(read(root, folder + "/" + filename(version)), site(true));
  const previous = (await olderPackages(root)).find(p => p.name === filename(target));
  assert.ok(previous, "Expected a verified previous web package");
  const bytes = read(root, previous.relative);
  assert.ok(previous.signature.equals(checksum(bytes, previous.name)));
  const zip = await require("../vendor/jszip.min.js").loadAsync(bytes, {checkCRC32:true});
  const files = new Map();
  for (const entry of Object.values(zip.files)) files.set(entry.name, await entry.async("nodebuffer"));
  return files;
}

async function run() {
  const { chromium } = require(require.resolve("playwright-core", {
    paths: [__dirname, path.dirname(process.execPath)]
  }));
  const target = process.argv.find(arg=>arg.startsWith("--baseline="))?.slice(11) ?? version;
  const candidate = process.argv.includes("--candidate");
  if (candidate && target !== version) throw Error("Choose either --candidate or --baseline");
  const files = candidate ? site(true) : await loadRelease(target);
  const browser = await chromium.launch({
    channel: process.env.PDC_BROWSER || "chrome", headless: true,
    args: ["--disable-background-networking", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]
  });
  let server;
  try {
    server = await serve(files);
    const ctx = await browser.newContext({viewport: {width: 1360, height: 848},
      reducedMotion: "no-preference", colorScheme: "light"});
    await ctx.route("https://**/*", route => route.abort());
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    const cdp = await ctx.newCDPSession(page);
    const sys = await browser.newBrowserCDPSession();
    await cdp.send("Performance.enable");

    async function metrics() {
      const m = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics
        .map(({name, value}) => [name, value]));
      const list = (await sys.send("SystemInfo.getProcessInfo")).processInfo;
      for (const name of ["renderer", "gpu"]) {
        m[name] = list.filter(b => b.type.toLowerCase() === name).reduce((a, b) => a + b.cpuTime, 0);
      }
      return Object.assign(m, await cdp.send("Memory.getDOMCounters"));
    }
    async function log(name, a, detail = {}) {
      const b = await metrics();
      const delta = k => b[k] - a[k];
      const ms = k => Math.round(1000 * delta(k));
      console.log(name, JSON.stringify({
        ms: ms("Timestamp"), task: ms("TaskDuration"), renderer: ms("renderer"),
        gpuProcess: ms("gpu"), layout: delta("LayoutCount"), style: delta("RecalcStyleCount"),
        heapMiB: [a, b].map(m => +(m.JSHeapUsedSize / 1048576).toFixed(2)),
        listeners: b.jsEventListeners, nodes: b.nodes, ...detail
      }));
    }
    async function start() {
      await page.evaluate(() => {
        const q = AppState.quizzes[0];
        initRunnerSession({quizId: q.id, quizTitle: q.title, mode: "EXAM",
          category: q.category, questions: q.questions, durationMinutes: 15});
      });
      await page.waitForTimeout(400);
    }

    console.log(candidate ? "Candidate" : "Release", target, browser.version());
    if (process.argv.includes("--glass")) {
      await require("./glass-metrics.cjs").measureGlass(page, server.url, fixture(12, 15), metrics);
      assert.deepEqual(errors, []);
      return;
    }
    const begin = await metrics();
    await page.goto(server.url);
    await page.evaluate(() => libraryReady);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await log("start", begin);
    await page.evaluate(data => {
      localStorage.setItem("pdcquiz_quizzes_v3", JSON.stringify(data));
      localStorage.setItem("pdcquiz_sound_enabled", "false");
      localStorage.setItem("pdcquiz_auto_advance", "off");
    }, fixture(180, 300));
    await page.reload();
    await page.evaluate(() => libraryReady);
    await page.waitForTimeout(1800);
    const first = await metrics();
    await page.waitForTimeout(2300);
    await log("idle", first, {animations: await page.evaluate(() => document.getAnimations().length)});

    // Delays pace the synthetic input only. Actual elapsed frame intervals include stalls.
    async function measure(action, n, gap) {
      const a = await metrics();
      const detail = await page.evaluate(async ({action, n, gap}) => {
        const frames = [], times = [];
        let active = true, removed = 0;
        function frame(t) {
          frames.push(t);
          if (active) requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
        const field = document.querySelector("#search-input");
        const watch = new MutationObserver(changes => changes.forEach(m => removed += m.removedNodes.length));
        watch.observe(document.querySelector(action === "exam" ? "#options-container" : "#quiz-list-container"),
          {childList: true});
        for (let i = 0; i < n; i++) {
          const start = performance.now();
          if (action === "exam") {
            loadQuestion(i);
            selectOption(i, i % 4);
          } else if (action === "search") {
            field.value = ["Đ", "Đạ", "Đại", "Đại s", "Đại số", ""][i % 6];
            field.dispatchEvent(new Event("input"));
          } else document.querySelector(i % 2 ? "[data-layout=grid]" : "[data-layout=list]").click();
          times.push(performance.now() - start);
          await new Promise(r => setTimeout(r, gap));
        }
        await new Promise(r => setTimeout(r, 360));
        active = false;
        watch.disconnect();
        const intervals = frames.slice(1).map((t, i) => t - frames[i]).sort((a, b) => a - b);
        const q = (a, p) => +(a[Math.ceil(a.length * p) - 1] || 0).toFixed(2);
        times.sort((a, b) => a - b);
        return {
          frames: intervals.length, interval: [.5, .95, .99, 1].map(p => q(intervals, p)),
          late: [16.67, 25, 50].map(limit => intervals.filter(t => t > limit).length),
          js: [.5, .95, 1].map(p => q(times, p)), removed
        };
      }, {action, n, gap});
      await log(action, a, detail);
    }

    await measure("layout", 8, 310);
    await measure("search", 12, 95);
    await start();
    await measure("exam", 40, 72);
    assert.equal(await page.locator("#palette-progress-badge").textContent(), "40 / 300");
    assert.equal(await page.evaluate(() => Object.keys(AppState.session.userAnswers).length), 40);

    // Explicitly discard the exercise before measuring a fresh library.
    page.once("dialog", dialog => dialog.accept());
    await page.click("#btn-quit-quiz");
    await page.waitForSelector("#view-dashboard.active");
    await page.reload();
    await page.evaluate(() => libraryReady);
    const before = await metrics();
    const result = await page.evaluate(async () => {
      const find = selector => document.querySelector(selector);
      const frame = () => new Promise(requestAnimationFrame);
      const counts = {};
      async function repeat(name, count, step) {
        for (let i = 0; i < count; i++) {
          if (!step(i)) throw new Error(name + " at " + i);
          await frame();
        }
        counts[name] = count;
      }
      const trigger = find('[aria-controls="library-menu"]');
      await repeat("menuClicks", 200, i => {
        trigger.click();
        return trigger.getAttribute("aria-expanded") === String(i % 2 === 0);
      });
      await repeat("scroll", 161, i => {
        scrollTo(0, (1 - Math.abs(i % 80 - 40) / 40) * (document.documentElement.scrollHeight - innerHeight));
        return find("#quiz-list-container").children.length === 180;
      });
      find("#btn-palette-toggle").click();
      await repeat("toggle", 100, () => {
        const toggle = find("#solid-controls");
        toggle.click();
        return toggle.checked === document.documentElement.hasAttribute("data-solid");
      });
      await repeat("theme", 30, i => {
        const mode = i % 2 ? "light" : "dark";
        find("[data-mode-theme=" + mode + "]").click();
        return document.documentElement.dataset.theme === mode;
      });
      const slider = find("#glass-transparency");
      await repeat("slider", 100, i => {
        slider.value = i;
        slider.dispatchEvent(new Event("input", {bubbles: true}));
        return slider.getAttribute("aria-valuetext") === slider.value + "%";
      });
      slider.dispatchEvent(new Event("change", {bubbles: true}));
      const closing = performance.now();
      find("#appearance-done").click();
      while (!find("#appearance-panel").hidden) {
        if (performance.now() - closing > 5000) throw new Error("Panel did not close");
        await frame();
      }
      find("#btn-open-create").click();
      await repeat("tabs", 100, i => {
        const tab = find(i % 2 ? "[data-tab=tab-smart-paste]" : "[data-tab=tab-upload-file]");
        tab.click();
        return tab.classList.contains("active");
      });
      return counts;
    });
    await log("stress", before, result);
    await start();
    for (let i = 0; i < 20; i++) {
      await page.evaluate(() => {
        // Headless lifecycle changes may leave visibilityState unchanged.
        Object.defineProperty(document, "hidden", {configurable: true, value: true});
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await cdp.send("Page.setWebLifecycleState", {state: "frozen"});
      await page.waitForTimeout(105);
      await cdp.send("Page.setWebLifecycleState", {state: "active"});
      await page.bringToFront();
      await page.evaluate(() => {
        delete document.hidden;
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await page.setViewportSize({width: 320 + i * 70, height: i % 2 ? 390 : 844});
    }
    assert.ok(await page.evaluate(() => {
      const session = AppState.session;
      return Math.abs(session.timeSpent - (performance.now() - session.startedAt) / 1000) < 1.1;
    }), "Clock after simulated background cycles");
    for (let i = 0; i < 4; i++) {
      await ctx.setOffline(true);
      await page.goto(server.url + "?test=" + i);
      await page.evaluate(() => libraryReady);
      assert.equal(await page.locator(".quiz-card").count(), 180);
      await ctx.setOffline(false);
      await page.reload();
      await page.evaluate(() => libraryReady);
    }
    assert.equal(await page.locator(".quiz-card").count(), 180);
    console.log("Verified 20 simulated background cycles, resize and four reconnects");
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    if (server) await server.close();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
