const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const JSZip = require("../vendor/jszip.min.js");

const read = name => fs.readFileSync(path.resolve(__dirname, "..", name));
const app = new vm.Script(require("../tools/site.cjs").bundle(), { filename: "app.js" });
const quizKey = "pdcquiz_quizzes_v3";
const legacyPrefix = "novaquiz_";
const testLibrary = Array.from({length: 3}, (_, i) => ({
  id: "test-" + i, title: "Test " + i, category: "Toán", isCustom: true, timeLimit: 15, description: "",
  questions: Array.from({length: 4}, (_, j) => ({
    id: "q" + j, text: `${i} + ${j} = ?`, options: ["0", "1", "2", "3"].map(x => String(i + Number(x))),
    correctIndex: j, explanation: String(i + j)
  }))
}));

// Each test uses its own browser state. No real storage, timers or API calls.
function mockStorage(data) {
  return {
    get length() { return data.size; },
    key: index => Array.from(data.keys())[index] ?? null,
    getItem: key => data.get(key) ?? null,
    setItem(key, value) { data.set(key, String(value)); },
    removeItem(key) { data.delete(key); }
  };
}

test("PDF EduQuiz giữ dấu sao theo cột, ghép chữ và tách lời giải khỏi phương án", () => {
  const { ctx } = boot();
  const run = (str,x,y,height=12) => ({str,width:str.length*5,transform:[1,0,0,1,x,y],height});
  const rows = ctx.readEduQuizPage([
    run("Câu 1:",42,700),run("M",80,700),run("ạ",85,700),run("ng?",90,700),
    run("A.",57,680),run("Một",72,680),run("*",310,680),run("B.",318,680),run("Hai",333,680),
    run("HƯỚNG DẪN GIẢI CHI TIẾT:",86,656,10),run("A. là ví dụ",86,639,11),
    run("Trang 1 / 2",520,16),run("Câu 2: Chọn",42,610),
    run("*",57,590),run("A. Ví dụ",66,590),run("*",310,590),run("B. Khác",319,590),
    run("Câu 3: Kiểm tra",42,560),run("A. Có",57,540),run("B. Không",310,540),
    run("*",57,520),run("Bổ sung • Kiểm tra lại",66,520,10),
    run("- - - - H Ế T - - - -",200,490),run("Cuối trang",40,455)
  ],842);
  const draft = ctx.formatEduQuiz(rows);
  const result = ctx.parseWordParagraphs(draft);
  assert.equal(result.questions[0].text,"Mạng?");
  assert.equal(result.questions[0].correctIndex,1);
  assert.equal(result.questions[0].explanation,"A. là ví dụ");
  assert.deepEqual(Array.from(result.issues,i=>i.number),[2,3]);
  assert.doesNotMatch(draft,/Trang 1|Cuối trang/);
});

function boot(library = testLibrary, data = new Map(), ctx = vm.createContext({})) {
  if (library) data.set(quizKey, JSON.stringify(library));
  const elements = new Map();
  function element(id) {
    if (!elements.has(id)) {
      elements.set(id, {
        value: "", checked: true, style: { setProperty(key, value) { this[key] = value; } },
        classList: { add() {}, remove() {}, contains() { return false; } }
      });
    }
    return elements.get(id);
  }
  Object.assign(ctx, {
    crypto: require("node:crypto").webcrypto, window: {}, document: {
      body: { setAttribute() {}, removeAttribute() {} },
      addEventListener() {}, getElementById: element, querySelectorAll: () => [],
      querySelector: () => null
    },
    localStorage: ctx.localStorage ?? mockStorage(data),
    setTimeout() {}, clearTimeout() {}, setInterval() {}, clearInterval() {},
    JSZip, Blob, File: require("node:buffer").File, console: { error() {}, warn() {}, log() {} }
  });
  app.runInContext(ctx);
  const run = code => vm.runInContext(code, ctx);
  // Model the transaction boundary here. Browser tests cover the real IndexedDB requests.
  const stores = new Map();
  const store = name => {
    if (!stores.has(name)) stores.set(name, new Map());
    const values = stores.get(name);
    return {
      put(value, key) { values.set(key, structuredClone(value)); },
      add(value, key) { assert.ok(!values.has(key)); values.set(key, value); },
      getAll() { return { result: Array.from(values.values(), value => structuredClone(value)) }; },
      delete(key) { values.delete(key); },
      count() { return { result: values.size }; }
    };
  };
  ctx.transaction = async (_, name, mode, start) => {
    if (ctx.failWrite && mode === "readwrite") throw new Error("quota");
    return start(stores.get("index")?.get(name), store(name), store("index"), store("recovery"));
  };
  run(`
    showToast = playSound = renderDashboard = switchView = renderReviewList = offerDraftDownload = () => {};
    libraryTransaction = transaction;
    openLibraryDatabase = async () => ({});
    for (const collection of [quizCollection, mistakeCollection]) {
      const legacy = readLegacyCollection(collection);
      Object.assign(collection, {db: {}, legacy, items: legacy.items});
    }
    AppState.quizzes = quizCollection.items;
  `);
  return { ctx, data, run, element, state: run("AppState") };
}

const question = "Câu 1: 2 + 2 = ?\nA. 3\nB. 4";
const correct = question.replace("B.", "*B.");

// The appearance script runs in the head, before the dashboard exists.
function loadAppearance(preferences, theme = "light") {
  const store = new Map([["pdcquiz_theme_v3", theme], ["pdcquiz_appearance_v1", preferences]]);
  return { store, ...runAppearance(mockStorage(store)) };
}

function runAppearance(localStorage) {
  const root = {
    dataset: {},
    style: {
      setProperty(key, value) { this[key] = String(value); },
      getPropertyValue(key) { return this[key]; }
    },
    toggleAttribute(key, value) { this[key] = value; }
  };
  const icon = { getAttribute() { return this.href; } };
  const ctx = vm.createContext({
    document: {
      documentElement: root,
      querySelector(selector) {
        if (selector === 'link[rel="icon"]') return icon;
        if (selector === 'meta[name="theme-color"]') return {};
        return null;
      }
    },
    localStorage,
    showToast() {}
  });
  vm.runInContext(read("src/appearance.js").toString(), ctx);
  return { ctx, root, icon, toggle: () => vm.runInContext("Appearance.toggleTheme()", ctx) };
}

test("PDC Quiz uses the same name in the browser, installer and offline release", () => {
  const pkg = JSON.parse(read("package.json"));
  const manifest = JSON.parse(read("manifest.json"));
  const html = read("index.html").toString();
  const worker = read("sw.js").toString();
  assert.equal(pkg.name, "pdcquiz");
  assert.equal(manifest.name, "PDC Quiz");
  assert.equal(manifest.short_name, "PDC Quiz");
  assert.match(html, /<title>PDC Quiz\b/);
  assert.match(html, /Cài đặt PDC Quiz/);
  assert.ok(html.includes("app.js?v=" + pkg.version));
  assert.ok(worker.includes("app.js?v=" + pkg.version));
  assert.equal(manifest.version, pkg.version);
  assert.ok(html.includes(`name="application-version" content="${pkg.version}"`));
  assert.ok(read("src/platform.js").includes('"./sw.js?v=" + version'));
  require("../tools/site.cjs").sync();
});

test("Brand icons match the vector, installation metadata and offline cache", () => {
  const { images, icons, mono, prefix } = require("../tools/branding.cjs");
  const svg = read(prefix + ".svg").toString().replace(/\r\n/g, "\n");
  assert.equal(read(prefix + " Mono.svg").toString().replace(/\r\n/g, "\n"), mono(svg));
  for (const hex of ["#DFAB77", "#A66236", "#62351E", "#F5DCA8", "#FFFCF7", "#FFFFFF"]) {
    assert.ok(svg.includes(hex), hex);
  }
  for (const { suffix, size } of images) {
    const png = read(prefix + suffix + ".png");
    assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert.equal(png.readUInt32BE(16), size);
    assert.equal(png.readUInt32BE(20), size);
  }
  const html = read("index.html").toString();
  for (const key of ["application-name", "apple-mobile-web-app-title"]) {
    assert.ok(html.includes('name="' + key + '" content="PDC Quiz"'));
  }
  assert.ok(html.includes('rel="apple-touch-icon" sizes="180x180" href="assets/branding/PDC%20Quiz%20Touch.png"'));
  const manifest = JSON.parse(read("manifest.json"));
  for (const [size, purpose] of [["192x192", "any"], ["512x512", "any"], ["512x512", "maskable"]]) {
    const icon = manifest.icons.find(i => i.sizes === size && i.purpose === purpose);
    assert.equal(icon.type, "image/png");
    assert.ok(icons.includes(decodeURIComponent(icon.src)));
  }
  const worker = read("sw.js").toString();
  for (const icon of icons) assert.ok(worker.includes("./" + encodeURI(icon)));
});

test("Bronze is the initial color, while a saved green accent survives upgrades", () => {
  const initial = loadAppearance(null);
  assert.equal(initial.root.style["--paint"], "rgb(166 98 54)");
  assert.equal(initial.icon.href, "assets/branding/PDC%20Quiz.svg");
  const pref = JSON.stringify({ accent: "#10865c", intensity: 50, transparency: 35 });
  const { root, store } = loadAppearance(pref);
  assert.equal(root.style["--paint"], "rgb(16 134 92)");
  assert.equal(store.get("pdcquiz_appearance_v1"), pref);
});

test("Local and legacy links share via PDC Quiz while self-hosted links keep their path", async () => {
  const { ctx, element } = boot();
  Object.assign(ctx, { TextEncoder, TextDecoder, btoa, atob });
  const input = element("input-share-quiz-url");
  Object.assign(input, { focus() {}, select() {} });
  const publicUrl = "https://pdcquiz.vercel.app/";
  for (const [from, expected] of [
    ["file:///C:/PDC%20Quiz/index.html", publicUrl],
    ["http://localhost:3000/", publicUrl],
    ["http://192.168.1.2:3000/", publicUrl],
    ["https://web-thi-trac-nghiem-omega.vercel.app/", publicUrl],
    [publicUrl, publicUrl],
    ["https://example.org/quiz/?page=1", "https://example.org/quiz/"]
  ]) {
    ctx.window.location = new URL(from);
    input.value = "";
    await ctx.openShareQuizModal("test-0");
    const [base, payload] = input.value.split("#share=");
    assert.equal(base, expected, from);
    assert.equal((await ctx.decompressQuizFromShare(payload)).title, testLibrary[0].title);
  }
});

test("PDC Quiz migrates saved data before the first render and library load", () => {
  const values = {
    theme_v3: "dark", appearance_v1: '{"palette":"mono","transparency":80}',
    quizzes_v3: JSON.stringify(testLibrary),
    quizzes_v3_recovery_1735000000000: "[broken", quizzes_v3_recovery_1735000000001: "missing]",
    samples_removed_v1: "1", mistake_vault_v3: "[]", history_v1: '[{"score":8}]',
    sound_enabled: "true", shortcuts_enabled: "false", survival_highscores: '{"math":3}',
    question_notes: '{"q1":"Ghi chú"}', auto_advance: "1.5", ai_provider: "deepseek",
    gemini_api_key: "test-key", active_gemini_model: "gemini-3.8-flash",
    custom_gemini_model: "", gemini_thinking_level: "low", gemini_model_default_v421: "1",
    deepseek_api_key: "other-test-key", deepseek_model: "deepseek-flash",
    deepseek_custom_model: "", deepseek_thinking_level: "high"
  };
  const data = new Map(Object.entries(values).map(([key, value]) => [legacyPrefix + key, value]));
  const { root, ctx } = runAppearance(mockStorage(data));
  assert.deepEqual(root.dataset, { theme: "dark", palette: "mono" });
  assert.equal(root.style["--glass-opacity"], "20%");
  for (const [key, value] of Object.entries(values)) {
    if (/^(ai_provider|gemini_|active_gemini_|custom_gemini_|deepseek_)/.test(key)) {
      assert.equal(data.has("pdcquiz_"+key),false,key);
      assert.equal(data.get(legacyPrefix+key),value,key);
      continue;
    }
    assert.equal(data.get("pdcquiz_" + key), value, key);
    assert.equal(data.has(legacyPrefix + key), false, key);
  }
  const { state } = boot(null, data, ctx);
  assert.equal(state.shortcutsEnabled, false);
  assert.equal(data.has("pdcquiz_active_gemini_model"), false);
  assert.equal(state.quizzes.length, testLibrary.length);
  assert.equal(state.quizzes[0].title, testLibrary[0].title);
});

test("Migration preserves existing PDC Quiz values and ignores unrelated storage on every load", () => {
  const data = new Map([
    [legacyPrefix + "quizzes_v3", JSON.stringify(testLibrary)], [quizKey, "[]"],
    [legacyPrefix + "gemini_api_key", "old-key"], ["pdcquiz_gemini_api_key", ""],
    [legacyPrefix + "unknown", "other"], [legacyPrefix + "quizzes_v3_recovery_unknown", "other"],
    [legacyPrefix + "theme_v3", "dark"], ["eduquiz_theme_v2", "light"]
  ]);
  runAppearance(mockStorage(data));
  assert.equal(data.get(quizKey), "[]");
  assert.equal(data.get("pdcquiz_gemini_api_key"), "");
  assert.equal(data.get("pdcquiz_theme_v3"), "dark");
  for (const suffix of ["unknown", "quizzes_v3_recovery_unknown"]) {
    assert.equal(data.get(legacyPrefix + suffix), "other");
    assert.equal(data.has("pdcquiz_" + suffix), false);
  }
  assert.equal(data.get("eduquiz_theme_v2"), "light");
  const afterMigration = new Map(data);
  runAppearance(mockStorage(data));
  assert.deepEqual(data, afterMigration);
});

test("A failed migration keeps the original library and retries on the next load", () => {
  const oldKey = legacyPrefix + "quizzes_v3";
  const saved = JSON.stringify(testLibrary);
  const data = new Map([[oldKey, saved], [legacyPrefix + "theme_v3", "dark"]]);
  const blocked = mockStorage(data);
  blocked.setItem = () => { throw new Error("quota"); };
  const { ctx, root } = runAppearance(blocked);
  assert.equal(root.dataset.theme, "dark");
  assert.equal(boot(null, data, ctx).state.quizzes.length, testLibrary.length);
  assert.equal(data.get(oldKey), saved);
  assert.equal(data.has(quizKey), false);
  runAppearance(mockStorage(data));
  assert.equal(data.get(quizKey), saved);
  assert.equal(data.has(oldKey), false);
});

test("Switching light and dark keeps monochrome, custom color and glass settings", () => {
  const saved = JSON.stringify({ palette: "mono", accent: "#16a263", intensity: 70, transparency: 80 });
  const { root, icon, store, toggle } = loadAppearance(saved, "dark");
  assert.equal(icon.href, "assets/branding/PDC%20Quiz%20Mono.svg");
  assert.equal(root.dataset.theme, "dark");
  toggle();
  assert.equal(root.dataset.theme, "light");
  assert.equal(root.dataset.palette, "mono");
  assert.equal(root["data-custom"], false);
  assert.equal(root.style["--glass-opacity"], "20%");
  assert.equal(store.get("pdcquiz_appearance_v1"), saved);
});

test("Custom colors and glass support both endpoints and ignore invalid saved values", () => {
  for (const value of [0, 100]) {
    const { root } = loadAppearance(JSON.stringify({ accent: "#16a263", intensity: value, transparency: value }));
    assert.equal(root["data-custom"], true);
    assert.equal(root.style["--paint"], "rgb(22 162 99)");
    assert.equal(root.style["--glass-opacity"], (100 - value) + "%");
  }
  for (const bad of ["broken", '{"palette":"unknown","accent":"#oops","transparency":110}']) {
    const { root } = loadAppearance(bad, "sepia");
    assert.deepEqual(root.dataset, { theme: "light", palette: "color" });
    assert.equal(root["data-custom"], false);
    assert.equal(root.style["--glass-opacity"], "65%");
  }
});

test("First launch and unreadable storage never create example quizzes", async () => {
  const {ctx, state, data} = boot(null);
  assert.equal(state.quizzes.length, 0);
  data.set(quizKey, "broken");
  await ctx.loadQuizzes();
  assert.equal(state.quizzes.length, 0);
  assert.equal(data.get(quizKey), "broken");
});

test("Cleanup matches full content, preserves edits, and runs only once", async () => {
  const old = {...testLibrary[0], id: "quiz-tinhoc-01", isCustom: false};
  const {ctx, state, data, run} = boot([old]);
  assert.equal(state.quizzes.length, 1);
  // Stand in for a removed default without shipping the old question bank.
  run('legacySamples.set("quiz-tinhoc-01", legacyQuizFingerprint(AppState.quizzes[0]))');
  data.delete("pdcquiz_samples_removed_v1");
  data.set(quizKey, JSON.stringify([old, {...old, title: "Edited"}, testLibrary[1]]));
  await ctx.loadQuizzes();
  assert.deepEqual(Array.from(state.quizzes, q => q.title), ["Edited", "Test 1"]);
  assert.ok(await ctx.saveQuizzes([old]));
  await ctx.loadQuizzes();
  assert.equal(state.quizzes.length, 1);

});

test("Missing and contradictory keys cannot become A or be saved as correct", async () => {
  const { ctx, element, state } = boot();
  const rawInputs = [question, question + "\nGiải thích: 3", correct + "\nĐáp án: A",
    correct.replace("A.", "*A."), question + "\nĐáp án: A, B", question + "\nĐáp án: D"];
  element("input-quiz-title").value = "Kiểm thử";
  for (const raw of rawInputs) {
    const { questions: [q] } = ctx.parseRawQuestions(raw);
    assert.equal(q.correctIndex, -1);
    assert.equal(q.hasValidAnswer, false);
    assert.ok(ctx.validateQuizQuestions([q]));
    assert.doesNotMatch(ctx.convertQuestionsToSmartText([q]), /\*[A-H]\./);
    element("smart-text-input").value = raw;
    assert.equal(await ctx.saveCurrentQuiz(), null);
  }
  assert.equal(state.quizzes.length, 3);
  assert.ok(ctx.validateQuizQuestions([{ text: "?", options: ["a", "b"], correctIndex: 0, hasValidAnswer: false }]));
  assert.equal(ctx.parseRawQuestions(correct + "\nĐáp án: B").validCount, 1);
  assert.equal(ctx.parseRawQuestions(correct + "\nCâu 2: Chưa xong\nA. 3").skippedCount, 1);
});

test("Review list keeps skipped blocks, source numbering and original line offsets", () => {
  const { ctx } = boot();
  const lines = [
    "Đề kiểm tra", "", "Câu 3: Một cộng hai? *A. 3  B. 4",
    "Câu 8) Chưa đủ phương án?", "A. 1", "", "[HINHANH:pdf_img_3]",
    "Câu 10: Thiếu đáp án?", "A. 4", "B. 5",
    "Câu 12: Thiếu hết", "Câu 17: Hai dấu sao?", "*A. 34", "*B. 77",
    "Câu 21: Hoàn thành", "A. 6", "*B. 8"
  ];
  for (const newline of ["\n", "\r\n"]) {
    const source = lines.join(newline);
    const parsed = ctx.parseRawQuestions(source);
    assert.deepEqual([...parsed.questionNumbers], [3, 10, 17, 21]);
    assert.deepEqual([parsed.validCount, parsed.invalidCount, parsed.skippedCount], [2, 2, 2]);
    assert.deepEqual(Array.from(parsed.issues, i => i.number), [8, 10, 12, 17]);
    assert.deepEqual(Array.from(parsed.issues, i => i.lineNumber), [4, 8, 11, 12]);
    for (const issue of parsed.issues) {
      assert.equal(source.slice(issue.start, issue.end), lines[issue.lineNumber - 1]);
      assert.ok(issue.reason && issue.excerpt);
      assert.doesNotMatch(issue.excerpt, /HINHANH/);
    }
  }
});

test("Review links distinguish repeated headings, missing options and unmatched keys", () => {
  const { ctx } = boot();
  const repeated = correct + "\n" + question;
  const [issue] = ctx.parseRawQuestions(repeated).issues;
  assert.equal(issue.start, repeated.lastIndexOf("Câu 1:"));
  assert.match(issue.reason, /Chưa có đáp án/);
  assert.match(ctx.parseRawQuestions(question + "\nĐáp án: D").issues[0].reason, /không khớp/);
  assert.match(ctx.parseRawQuestions("Câu 1: Chọn?\n*A.\nB. 2").issues[0].reason, /để trống/);
  const unknown = ctx.parseRawQuestions("Văn bản chưa định dạng");
  assert.equal(unknown.issues.length, 1);
  assert.equal(unknown.issues[0].start, 0);
  assert.equal(ctx.parseRawQuestions(correct).issues.length, 0);
  assert.equal(ctx.parseRawQuestions("").issues.length, 0);
});

test("Text keys, inline options, numeric answers and separate answer tables", () => {
  const { ctx } = boot();
  const parse = raw => ctx.parseRawQuestions(raw).questions;
  assert.equal(parse("Câu 1: Chọn tỉnh?\nA. Hà Nội\nB. TP. HCM\nC. Bắc Ninh\nĐáp án: Bắc Ninh")[0].correctIndex, 2);
  assert.equal(parse("Câu 1: A bus stops here?\nA. Yes\nB. No")[0].correctIndex, -1);
  assert.equal(parse("Câu 1: 2 + 2 = ? A. 3 *B. 4")[0].text, "2 + 2 = ?");
  assert.deepEqual(Array.from(parse("Câu 1: Chọn số âm?\n*-3\n0\n10")[0].options), ["-3", "0", "10"]);
  const two = question + "\nCâu 7: 1 + 1 = ?\nA. 2\nB. 3\n";
  for (const key of ["1-B 7-A.", "1B 7A\nHẾT", "BẢNG ĐÁP ÁN\n| 1 | 7 |\n| B | A |"]) {
    assert.deepEqual(Array.from(parse(two + key), q => q.correctIndex), [1, 0]);
  }
  assert.equal(parse(two.replace("A. 3", "*A. 3") + "1B 7A")[0].hasConflictingAnswers, true);
});

test("Failed migration preserves source bytes and retries without resurrecting deleted rows", async () => {
  const {ctx, state, data} = boot();
  const initial = data.get(quizKey);
  ctx.failWrite = true;
  await ctx.loadQuizzes();
  assert.equal(data.get(quizKey), initial);
  assert.equal(state.quizzes.length, 3);
  assert.equal(await ctx.saveQuizzes([]), false);
  assert.equal(state.quizzes.length, 3);
  ctx.failWrite = false;
  await ctx.loadQuizzes();
  assert.equal(data.get(quizKey), "[]");
  assert.ok(await ctx.saveQuizzes([]));
  data.set(quizKey, initial);
  await ctx.loadQuizzes();
  assert.equal(state.quizzes.length, 0);
});

test("Local imports and sync check both image fields while legacy data remains recoverable", async () => {
  const remote = "https://outside.invalid/quiz.png";
  const make = fields => [{id:"local", title:"Mẫu", questions:[{
    text:"Chọn?", options:["A","B"], correctIndex:0, ...fields
  }]}];
  const {ctx, state, run, element} = boot(make({image:remote}));
  await ctx.loadQuizzes();
  assert.equal(state.quizzes[0].questions[0].image, remote);
  assert.equal(ctx.getQuestionImages(state.quizzes[0].questions[0]).length, 0);
  ctx.openEditQuiz("local");
  assert.doesNotMatch(element("edit-questions-container").innerHTML, /outside\.invalid/);
  ctx.removeEditQuestionImage(0,0);
  assert.equal(run("editQuizQuestionsList[0].image"), null);
  assert.equal(state.quizzes[0].questions[0].image, remote);

  const png = "data:image/png;base64,AQID";
  for (const fields of [{image:remote}, {image:"data:image/svg+xml;base64,AQID"}, {images:[png, "blob:test"]},
    {image:remote, images:[png]}, {images:[null]}, {images:png}, {images:Array(65).fill(png)},
    {image:"data:image/png;base64,broken!"}, {image:"data:image/png;base64,AA==="}]) {
    assert.throws(() => ctx.normalizeQuizLibrary(make(fields)), /ảnh/);
    assert.throws(() => ctx.syncQuizzes(make(fields)));
  }
  const images = ["png","jpg","jpeg","gif","webp","bmp","avif"].map(type => "data:image/"+type+";base64,AQID");
  const [accepted] = ctx.normalizeQuizLibrary(make({images}));
  assert.deepEqual(Array.from(ctx.getQuestionImages(accepted.questions[0])), images);
  assert.deepEqual(Array.from(ctx.syncQuizzes([accepted])[0].questions[0].images), images);
});

test("Manual and smart previews preserve ordered images and remove only the selected picture", () => {
  const {ctx, element, run} = boot();
  const images = ["AA==","AQ==","Ag=="].map(data => "data:image/png;base64,"+data);
  const question = {text:"Hình nào?", options:["Có","Không"], correctIndex:0, images};
  const parsed = ctx.parseRawQuestions(ctx.convertQuestionsToSmartText([question]));
  ctx.renderParsedQuestionsList(parsed);
  ctx.questions = parsed.questions;
  run("manualQuestionsList = questions; renderManualQuestions()");
  for (const id of ["parsed-preview-container","manual-questions-container"]) {
    const html = element(id).innerHTML;
    assert.deepEqual([...html.matchAll(/<img [^>]*src="([^"]+)"/g)].map(m => m[1]), images);
  }
  const q = parsed.questions[0];
  ctx.removeManualQuestionImage(0,1);
  assert.deepEqual(Array.from(q.images),[images[0],images[2]]);
  assert.equal(q.image, images[0]);
  ctx.removeManualQuestionImage(0,0);
  assert.equal(q.image, images[2]);
  ctx.removeManualQuestionImage(0,0);
  assert.equal(q.image,null);
  assert.equal(q.images.length,0);
  const unsafe = ctx.parseRawQuestions("Câu 1: Chọn?\n[HINHANH:https://outside.invalid/x]\n*A. Có\nB. Không");
  ctx.renderParsedQuestionsList(unsafe);
  assert.doesNotMatch(element("parsed-preview-container").innerHTML,/outside\.invalid/);
  assert.match(ctx.validateQuizQuestions(unsafe.questions),/ảnh/);
});

test("DOCX keeps supported media and warns before importing without unsupported pictures", async () => {
  const {ctx, element, run} = boot();
  const zip = new JSZip();
  const media = ["png","svg","BMP","tif","tiff","emf","wmf","avif","jpg"];
  const tags = media.map((ext,i) => {
    zip.file("word/media/draw"+i+"."+ext, Buffer.from("sample-"+i));
    return '<Relationship Id="r'+i+'" Target="media/draw'+i+'.'+ext+'"/>';
  });
  zip.file("word/_rels/document.xml.rels","<Relationships>"+tags.join("")+"</Relationships>");
  const p = (style,text,extra="") => '<w:p><w:pPr><w:pStyle w:val="'+style+'"/></w:pPr><w:r><w:t>'+text+'</w:t>'+extra+'</w:r></w:p>';
  zip.file("word/document.xml","<w:document><w:body>"+p("Cauhoi","Câu 1: Chọn?",
    '<a:blip r:embed="r0"><asvg:svgBlip r:embed="r1"/></a:blip>'+
    media.slice(2).map((_,i)=>'<a:blip r:embed="r'+(i+2)+'"/>').join(""))+
    p("Dapandung","*A. Có")+p("Phuongan","B. Không")+"</w:body></w:document>");
  const bytes = await zip.generateAsync({type:"nodebuffer"});
  const field = element("smart-text-input");
  field.value = "Bản nháp cũ";
  const messages = [];
  ctx.confirm = message => { messages.push(message); return false; };
  await ctx.parseDocxFile(bytes);
  assert.equal(field.value, "Bản nháp cũ");
  assert.match(messages[0],/4 ảnh/); // SVG nằm trong hình PNG dự phòng không bị đếm thêm.
  assert.equal(run("draftTask"), null);
  ctx.confirm = () => true;
  await ctx.parseDocxFile(bytes);
  const {questions} = ctx.parseRawQuestions(field.value);
  assert.equal(questions.length,1);
  assert.deepEqual(Array.from(questions[0].images, src => src.split(";")[0]),
    ["data:image/png","data:image/bmp","data:image/avif","data:image/jpeg"]);
  assert.doesNotThrow(() => ctx.syncQuizzes([{id:"word", title:"Mẫu", questions}]));

  const xml = await zip.file("word/document.xml").async("text");
  zip.file("word/document.xml", xml.replace(/<a:blip r:embed="r[3-6]"\/>/g, ""));
  ctx.confirm = message => { messages.push(message); return false; };
  field.value = "";
  await ctx.parseDocxFile(await zip.generateAsync({type:"nodebuffer"}));
  assert.equal(messages.length,1);
  assert.equal(ctx.parseRawQuestions(field.value).questions[0].images.length,4);
});

test("Styled Word paragraphs keep the original runs, labels, notes and pictures",async()=>{
  const {ctx,element} = boot();
  const {styledFixture} = require("./word-layout.cjs");
  for(const [count,missing] of [[402,0],[21,13]]) {
    const {buffer,expected} = await styledFixture(count,missing);
    await ctx.parseDocxFile(buffer);
    const field = element("smart-text-input");
    const parsed=ctx.parseRawQuestions(field.value);
    assert.equal(parsed.totalCount,count);
    assert.equal(parsed.validCount,count-(missing?1:0));
    assert.deepEqual(Array.from(parsed.issues,issue=>issue.number),missing?[missing]:[]);
    for(const [i,q] of parsed.questions.entries()) {
      const {illustrated,...question}=expected[i];
      const actual={text:q.text,options:Array.from(q.options),correctIndex:q.correctIndex,explanation:q.explanation,section:q.section};
      assert.deepEqual(actual,question);
      assert.equal(q.image,illustrated?"data:image/png;base64,"+Buffer.from("test-image-"+(i+1)).toString("base64"):null);
    }
    if(missing) {
      const mark=field.value.indexOf("\nB. ",field.value.indexOf("Câu "+missing+":"))+1;
      assert.ok(mark>0);
      field.value=field.value.slice(0,mark)+"*"+field.value.slice(mark);
      assert.equal(ctx.parseRawQuestions(field.value).validCount,count);
      field.value=field.value.replace("\nA. ","\n*A. ");
      assert.ok(ctx.parseRawQuestions(field.value).issues.length>0);
    }
  }
});

test("Word paragraph styles also work with highlighted labels, X and mixed heading styles", async () => {
  const {ctx,element} = boot();
  const paragraph = (style, text, formatting = "") =>
    '<w:p><w:pPr><w:pStyle w:val="' + style + '"/></w:pPr><w:r>' +
    formatting + "<w:t>" + text + "</w:t></w:r></w:p>";
  for (const mark of ["*", "X ", "color", "bold", "underline"]) {
    const format = {color:'<w:color w:val="FF0000"/>', bold:"<w:b/>", underline:'<w:u w:val="single"/>'}[mark];
    const zip = new JSZip();
    let body = "";
    for (const n of [1,2,3]) {
      body += paragraph(n === 2 ? "Normal" : "Cauhoi", "Câu " + n + ": Mẫu " + n + "?");
      for (const [i,letter] of Array.from("ABCD").entries()) {
        const prefix = i === n && !format ? mark : "";
        body += paragraph("Phuongan", prefix + letter + ". Lựa chọn " + (i+1),
          i === n && format ? "<w:rPr>" + format + "</w:rPr>" : "");
      }
    }
    zip.file("word/document.xml", "<w:document><w:body>" + body + "</w:body></w:document>");
    await ctx.parseDocxFile(await zip.generateAsync({type:"nodebuffer"}));
    const parsed = ctx.parseRawQuestions(element("smart-text-input").value);
    assert.equal(parsed.validCount, 3, mark);
    assert.deepEqual(Array.from(parsed.questions, q => q.correctIndex), [1,2,3], mark);
  }
});

test("Word headings and X marks preserve only explicitly answered rows", async () => {
  const {ctx, element} = boot();
  const {wordFixture} = require("./word-layout.cjs");
  for (const missing of [0, 1, 46, 84, 94]) {
    await ctx.parseDocxFile(await wordFixture(missing));
    const result = ctx.parseRawQuestions(element("smart-text-input").value);
    assert.equal(result.questions.length, 94);
    assert.equal(result.questions.filter(q => q.image).length, 38);
    assert.deepEqual(Array.from(result.issues, item => item.number), missing ? [missing] : []);
    result.questions.forEach((q,i) => assert.equal(q.correctIndex, i+1 === missing ? -1 : (i+1)%4));
  }
});

test("Real DOCX fixture keeps image and marked answers with and without labels", async () => {
  const { ctx, element } = boot();
  const file = read("tests/word-import.fixture.docx");
  await ctx.parseDocxFile(file);
  const { questions } = ctx.parseRawQuestions(element("smart-text-input").value);
  assert.deepEqual(Array.from(questions, q => q.correctIndex), [1, 2, 1]);
  assert.match(questions[0].image, /^data:image\/png;base64,/);
  assert.equal(ctx.validateQuizQuestions(questions), "");
});

test("DOCX export and reimport preserve questions, explanations and embedded images", async () => {
  const { ctx, state, run, element } = boot();
  run("downloadBlob = blob => { outputDocx = blob }");
  await ctx.parseDocxFile(read("tests/word-import.fixture.docx"));
  const getQuestions = () => ctx.parseRawQuestions(element("smart-text-input").value).questions;
  const fixture = { title: "Ảnh & đáp án", questions: getQuestions() };
  const content = qs => JSON.stringify(qs.map(q =>
    [q.text, q.options, q.correctIndex, q.explanation, ctx.getQuestionImages(q)]));
  for (const quiz of [...state.quizzes, fixture]) {
    await ctx.exportQuizToDocx(quiz);
    await ctx.parseDocxFile(ctx.outputDocx);
    assert.equal(content(getQuestions()), content(quiz.questions));
  }
});

test("Shuffling preserves answer text and invalid starting codes are rejected", () => {
  const { ctx, state, element } = boot();
  const quiz = state.quizzes[0];
  const variants = ctx.generateMultiCodeVariants(quiz, 4, 101, true, true);
  for (const variant of variants) {
    for (const q of variant.questions) {
      const original = quiz.questions[q.originalIndex];
      assert.equal(q.options[q.correctIndex], original.options[original.correctIndex]);
    }
  }
  element("select-multicode-count").value = "4";
  for (const value of ["", "-5", "1.7", "1000"]) {
    element("input-multicode-start").value = value;
    assert.equal(ctx.readMultiCodeSettings(), null);
  }
});

test("Editing and copying survive reload, quota failure keeps the original", async () => {
  const { ctx, state, run, element } = boot();
  const original = state.quizzes[0];
  run("AppState.currentEditingQuizId = AppState.quizzes[0].id; editQuizQuestionsList = AppState.quizzes[0].questions");
  element("edit-quiz-title").value = "Revised";
  element("edit-quiz-time").value = "20";
  await ctx.saveEditedQuiz(false);
  await ctx.loadQuizzes();
  assert.equal(state.quizzes[0].title, "Revised");
  await ctx.saveEditedQuiz(true);
  await ctx.loadQuizzes();
  assert.equal(state.quizzes.length, 4);
  assert.notEqual(state.quizzes[0].id, original.id);
  assert.equal(state.quizzes[1].id, original.id);
  element("edit-quiz-title").value = "Not saved";
  ctx.failWrite = true;
  await ctx.saveEditedQuiz(false);
  await ctx.saveEditedQuiz(true);
  assert.equal(state.quizzes[1].title, "Revised");
  assert.equal(state.quizzes.length, 4);
});

test("Loading old backups keeps good quizzes and resolves repeated IDs", async () => {
  const { ctx, state, data } = boot();
  const quiz = state.quizzes[0];
  data.set(quizKey, JSON.stringify([quiz, null, { ...quiz, title: "" }]));
  await ctx.loadQuizzes();
  assert.equal(state.quizzes[0].title, quiz.title);
  assert.notEqual(state.quizzes[1].id, quiz.id);
  assert.ok(await ctx.saveQuizzes(state.quizzes));
  assert.equal(JSON.parse(data.get(quizKey))[1], null);
  await ctx.loadQuizzes();
  assert.equal(state.quizzes.length, 2);
});

test("Scoring, retry and vault distinguish wrong from unanswered", async () => {
  const { ctx, state, run } = boot();
  const questions = state.quizzes[0].questions.slice(0, 3);
  state.session.questions = questions;
  state.session.userAnswers = { 0: questions[0].correctIndex, 1: (questions[1].correctIndex + 1) % 4 };
  ctx.submitQuiz();
  ctx.submitQuiz();
  assert.equal(ctx.getQuizHistory().length, 1);
  const [result] = ctx.getQuizHistory();
  assert.deepEqual([result.correctCount, result.wrongCount, result.skippedCount, result.score10], [1, 1, 1, 3.3]);
  assert.equal(ctx.document.getElementById("view-result").style["--score-progress"], "33%");
  await run("vaultWrites");
  assert.equal(ctx.getMistakeVault().length, 1);
  run("initRunnerSession = config => { AppState.session = config; }");
  ctx.retryWrongQuestions();
  assert.equal(state.session.questions.length, 1);
  ctx.startPracticeMistakeVault();
  assert.equal(state.session.mode, "PRACTICE");
  assert.equal(state.session.questions[0].text, questions[1].text);
});

test("No default key during offline review or option deletion", () => {
  const { ctx, run } = boot();
  const result = ctx.offlineAuditAndFixExam(question);
  assert.equal(ctx.parseRawQuestions(result.cleanedText).questions[0].correctIndex, -1);
  run("renderManualQuestions = () => {}; addManualQuestion()");
  assert.equal(run("manualQuestionsList[0].correctIndex"), -1);
  ctx.setManualCorrect(0, 2);
  ctx.removeManualOption(0, 0);
  assert.equal(run("manualQuestionsList[0].correctIndex"), 1);
  ctx.removeManualOption(0, 1);
  assert.equal(run("manualQuestionsList[0].correctIndex"), -1);
});

test("Round trip sample questions through text without changing answer positions", () => {
  const { ctx, state } = boot();
  for (const { questions } of state.quizzes) {
    const parsed = ctx.parseRawQuestions(ctx.convertQuestionsToSmartText(questions));
    const content = qs => JSON.stringify(qs.map(q => [q.text, q.options, q.correctIndex, q.explanation]));
    assert.equal(content(parsed.questions), content(questions));
  }
});

test("Stopping Survival cancels both timers and does not record a mock exam", () => {
  const { ctx, state, element } = boot();
  const title = { style: {} };
  element("modal-survival-gameover").querySelector = () => title;
  Object.assign(state.session, {
    mode: "SURVIVAL", questions: state.quizzes[0].questions,
    survivalLives: 2, timerInterval: 1, survivalTimerInterval: 2, survivalAdvanceTimer: 3
  });
  ctx.submitQuiz();
  assert.equal(title.textContent, "Đã dừng Sinh tồn");
  assert.equal(state.session.timerInterval, null);
  assert.equal(state.session.survivalTimerInterval, null);
  assert.equal(state.session.survivalAdvanceTimer, null);
  assert.equal(ctx.getQuizHistory().length, 0);
});

test("Offline mixing uses only matching questions from the user's library", () => {
  const {ctx, state} = boot();
  assert.equal(ctx.generateOfflineQuestions("Tin học", 5), "");
  state.quizzes.push(state.quizzes[0]);
  const raw = ctx.generateOfflineQuestions("Toán", 30);
  const {questions, skippedCount} = ctx.parseRawQuestions(raw);
  assert.equal(skippedCount, 0);
  assert.equal(ctx.validateQuizQuestions(questions), "");
  assert.equal(new Set(questions.map(q => q.text)).size, 12);
  assert.equal(questions.length, 12);
  assert.equal(boot(null).ctx.generateOfflineQuestions("", 5), "");
});

test("Malformed history and vault rows are isolated and backed up before replacement", async () => {
  const {ctx, data} = boot();
  const history = "pdcquiz_history_v1", vault = "pdcquiz_mistake_vault_v3";
  data.set(history, '[null,{"score":8},false]');
  data.set(vault, '[null,{"text":"x"}]');
  assert.equal(ctx.getQuizHistory().length, 1);
  await ctx.loadQuizzes();
  assert.equal(ctx.getMistakeVault().length, 0);
  ctx.saveQuizHistory({score10: 7, percent: 70});
  assert.ok(await ctx.changeMistakes(() => []));
  assert.equal(ctx.getQuizHistory().length, 2);
  assert.equal(data.get(vault), '[null,{"text":"x"}]');
  const backup = [...data.keys()].find(k => k.startsWith(history + "_recovery_"));
  assert.equal(data.get(backup), '[null,{"score":8},false]');
});

test("Storage errors keep the original records, including when there is no room for a backup", () => {
  const {ctx, data} = boot();
  const key = "pdcquiz_history_v1";
  data.set(key, "broken");
  ctx.localStorage.setItem = () => { throw new Error("quota"); };
  ctx.saveQuizHistory({score10: 9});
  assert.equal(data.get(key), "broken");
  ctx.localStorage.getItem = () => { throw new Error("denied"); };
  assert.equal(ctx.readPreference(key), null);
  assert.equal(ctx.getQuizHistory().length, 0);
});
