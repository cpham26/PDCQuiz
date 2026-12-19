const vm = require("node:vm");
const code = require("../tools/site.cjs").bundle();

const store = new Map();
const localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear()
};

function makeEl(tag) {
  const el = {
    tagName: String(tag || "div").toUpperCase(),
    value: "",
    textContent: "",
    style: {},
    options: [],
    children: [],
    classList: { add() {}, remove() {}, contains() { return false; }, toggle() {} },
    addEventListener() {},
    appendChild(child) {
      this.children.push(child);
      if (this.tagName === "SELECT" && child && child.tagName === "OPTION") {
        this.options.push(child);
      }
      return child;
    },
    setAttribute() {},
    getAttribute() { return null; },
    focus() {},
    remove() {},
    querySelectorAll() { return []; }
  };
  let html = "";
  Object.defineProperty(el, "innerHTML", {
    get() { return html; },
    set(v) {
      html = String(v);
      if (html === "") {
        el.children = [];
        el.options = [];
      }
    }
  });
  return el;
}

const elements = {};
const document = {
  addEventListener() {},
  getElementById(id) {
    if (!elements[id]) {
      const isSelect = /select|thinking|provider/i.test(id);
      elements[id] = makeEl(isSelect ? "select" : "div");
    }
    return elements[id];
  },
  querySelector() { return null; },
  querySelectorAll() { return []; },
  createElement(tag) { return makeEl(tag); },
  documentElement: { getAttribute() { return null; }, setAttribute() {} },
  body: { classList: { add() {}, remove() {} } },
  head: { appendChild() {} }
};

const sandbox = {
  console,
  setTimeout,
  clearTimeout,
  URLSearchParams,
  URL,
  AbortController,
  TextEncoder,
  TextDecoder,
  Blob,
  atob: (s) => Buffer.from(s, "base64").toString("binary"),
  btoa: (s) => Buffer.from(s, "binary").toString("base64"),
  localStorage,
  document,
  navigator: { onLine: true, userAgent: "node", clipboard: { writeText: async () => {} } },
  location: { href: "http://localhost/", pathname: "/", search: "", hash: "" },
  history: { replaceState() {}, pushState() {} },
  fetch: async () => { throw new Error("fetch not mocked"); }
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
sandbox.self = sandbox;
sandbox.addEventListener = function () {};
sandbox.removeEventListener = function () {};
sandbox.matchMedia = () => ({ matches: false, addEventListener() {} });
sandbox.IntersectionObserver = class { observe() {} disconnect() {} };
sandbox.ResizeObserver = class { observe() {} disconnect() {} };

const context = vm.createContext(sandbox);
vm.runInContext(code, context, { filename: "app.js" });
const run = (expr) => vm.runInContext(expr, context);

let passed = 0;
let failed = 0;
function assert(cond, msg) {
  if (cond) { passed++; console.log("  PASS:", msg); }
  else { failed++; console.log("  FAIL:", msg); }
}
function assertEq(actual, expected, msg) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  assert(ok, `${msg} (got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)})`);
}

function makeSuccessResponse(content = "Kết quả") {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      choices: [{
        message: { role: "assistant", content, reasoning_content: "nội bộ" },
        finish_reason: "stop"
      }]
    })
  };
}

(async () => {
  console.log("\n== D1. Provider + DeepSeek storage ==");
  assertEq(run("getActiveAiProvider()"), "gemini", "default provider is gemini");
  run('setActiveAiProvider("deepseek")');
  assertEq(run("getActiveAiProvider()"), "deepseek", "can select deepseek");
  assertEq(run("getSavedDeepSeekModel()"), "deepseek-flash", "DeepSeek default model");
  run('setSavedDeepSeekModel("deepseek-reasoner")');
  assertEq(run("getSavedDeepSeekModel()"), "deepseek-flash", "legacy deepseek-reasoner -> deepseek-flash");
  run('setSavedDeepSeekModel("deepseek-v4-pro")');
  assertEq(run("getSavedDeepSeekModel()"), "deepseek-v4-pro", "deepseek-v4-pro saved");
  run('setSavedDeepSeekKey("DS_KEY")');
  assertEq(run("getSavedDeepSeekKey()"), "DS_KEY", "DeepSeek key saved separately");
  assertEq(run("getSavedGeminiKey()"), "", "Gemini key unaffected by DeepSeek key");
  run('setSavedDeepSeekThinkingLevel("xhigh")');
  assertEq(run("getSavedDeepSeekThinkingLevel()"), "high", "xhigh maps to high for DeepSeek");
  run('setSavedDeepSeekThinkingLevel("none")');
  assertEq(run("getSavedDeepSeekThinkingLevel()"), "none", "none disables thinking");

  console.log("\n== D2. Thinking params ==");
  assertEq(JSON.parse(run('JSON.stringify(buildDeepSeekThinkingParams("none"))')), { thinking: { type: "disabled" } }, "none -> thinking disabled");
  assertEq(JSON.parse(run('JSON.stringify(buildDeepSeekThinkingParams("low"))')), { thinking: { type: "enabled" }, reasoning_effort: "low" }, "low -> enabled + reasoning_effort low");
  assertEq(JSON.parse(run('JSON.stringify(buildDeepSeekThinkingParams("max"))')), { thinking: { type: "enabled" }, reasoning_effort: "max" }, "max -> enabled + reasoning_effort max");
  assertEq(JSON.parse(run('JSON.stringify(buildDeepSeekThinkingParams("medium"))')), { thinking: { type: "enabled" }, reasoning_effort: "high" }, "medium mapped to high");
  assertEq(JSON.parse(run('JSON.stringify(buildDeepSeekThinkingParams("auto"))')), {}, "auto sends no thinking params");

  console.log("\n== D3. Parts conversion (text + image) ==");
  const converted = JSON.parse(run(`JSON.stringify(convertGeminiPartsToDeepSeekContent([
    {text:"Đọc đề"},
    {inlineData:{mimeType:"image/png", data:"AAAA"}}
  ]))`));
  assertEq(converted[0], { type: "text", text: "Đọc đề" }, "text part converted");
  assertEq(converted[1], { type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } }, "inlineData converted to image_url");

  console.log("\n== D4. executeDeepSeekChat success + request body ==");
  let calls = [];
  sandbox.fetch = async (url, options = {}) => {
    calls.push({ url, options });
    return makeSuccessResponse("Xin chào từ DeepSeek");
  };
  const out = await run('executeDeepSeekChat([{text:"Xin chào"}], "DS_KEY", {model:"deepseek-flash", temperature:0.2, thinkingLevel:"low"})');
  assertEq(out, "Xin chào từ DeepSeek", "DeepSeek content extracted");
  assertEq(calls.length, 1, "one DeepSeek request");
  assertEq(calls[0].url, "https://api.deepseek.com/chat/completions", "DeepSeek chat endpoint");
  assertEq(calls[0].options.method, "POST", "POST method");
  assertEq(calls[0].options.headers.Authorization, "Bearer DS_KEY", "Bearer auth header");
  const dsBody = JSON.parse(calls[0].options.body);
  assertEq(dsBody.model, "deepseek-flash", "model in body");
  assertEq(dsBody.messages[0].content, "Xin chào", "single text part becomes string content");
  assertEq(dsBody.thinking, { type: "enabled" }, "thinking enabled in body");
  assertEq(dsBody.reasoning_effort, "low", "reasoning_effort in body");
  assertEq(dsBody.max_tokens, 65536, "max_tokens sent");
  assert(!("temperature" in dsBody), "temperature omitted while thinking is enabled");
  assertEq(run("activeDeepSeekModel"), "deepseek-flash", "activeDeepSeekModel updated");
  assertEq(run('localStorage.getItem("pdcquiz_deepseek_model")'), "deepseek-flash", "DeepSeek model persisted");

  console.log("\n== D5. Vision request (thinking disabled) ==");
  calls = [];
  sandbox.fetch = async (url, options = {}) => {
    calls.push({ url, options });
    return makeSuccessResponse("đề từ ảnh");
  };
  const outVision = await run(`executeDeepSeekChat([
    {text:"Đọc ảnh"},
    {inlineData:{mimeType:"image/png", data:"AAAA"}}
  ], "DS_KEY", {model:"deepseek-flash", temperature:0.1, thinkingLevel:"none"})`);
  assertEq(outVision, "đề từ ảnh", "vision request succeeds");
  const visionBody = JSON.parse(calls[0].options.body);
  assert(Array.isArray(visionBody.messages[0].content), "vision content is array");
  assertEq(visionBody.messages[0].content[1].type, "image_url", "image block sent");
  assertEq(visionBody.thinking, { type: "disabled" }, "thinking disabled in body");
  assertEq(visionBody.temperature, 0.1, "temperature sent when thinking disabled");
  assert(!("reasoning_effort" in visionBody), "no reasoning_effort when disabled");

  console.log("\n== D6. Error mapping ==");
  async function getDeepSeekError(status, errorBody, model = "deepseek-flash") {
    sandbox.fetch = async () => ({
      ok: false,
      status,
      json: async () => errorBody
    });
    try {
      await run(`executeDeepSeekChat([{text:"hi"}], "DS_KEY", {model:"${model}", thinkingLevel:"low"})`);
      return null;
    } catch (e) {
      return e;
    }
  }
  const e401 = await getDeepSeekError(401, { error: { message: "Authentication Fails" } });
  assert(e401 && e401.ai && e401.ai.reasonCode === "INVALID_KEY", "401 -> INVALID_KEY");
  const e402 = await getDeepSeekError(402, { error: { message: "Insufficient Balance" } });
  assert(e402 && e402.ai && e402.ai.reasonCode === "NO_BALANCE", "402 -> NO_BALANCE");
  const e429 = await getDeepSeekError(429, { error: { message: "Rate Limit Reached" } });
  assert(e429 && e429.ai && e429.ai.reasonCode === "RATE_LIMIT", "429 -> RATE_LIMIT");
  const e503 = await getDeepSeekError(503, { error: { message: "Server Overloaded" } });
  assert(e503 && e503.ai && e503.ai.reasonCode === "SERVER", "503 -> SERVER");
  const eModel = await getDeepSeekError(400, { error: { message: "Model Not Exist" } });
  assert(eModel && eModel.ai && eModel.ai.reasonCode === "MODEL_NOT_FOUND", "400 Model Not Exist -> MODEL_NOT_FOUND");

  console.log("\n== D7. DeepSeek empty/blocked response ==");
  sandbox.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ choices: [{ message: { content: null, reasoning_content: "thought" }, finish_reason: "length" }] })
  });
  let emptyErr = null;
  try {
    await run('executeDeepSeekChat([{text:"hi"}], "DS_KEY", {model:"deepseek-flash", thinkingLevel:"low"})');
  } catch (e) { emptyErr = e; }
  assert(emptyErr && emptyErr.ai && emptyErr.ai.reasonCode === "EMPTY_RESPONSE", "empty DeepSeek response throws EMPTY_RESPONSE");
  assert(emptyErr.message.includes("length"), "finish_reason length included");

  console.log("\n== D8. DeepSeek model discovery ==");
  calls = [];
  sandbox.fetch = async (url, options = {}) => {
    calls.push({ url, options });
    return {
      ok: true,
      status: 200,
      json: async () => ({
        object: "list",
        data: [
          { id: "deepseek-v4-pro", name: "DeepSeek V4 Pro", output_modalities: ["text"], input_modalities: ["text"] },
          { id: "deepseek-flash", name: "DeepSeek Flash", output_modalities: ["text"], input_modalities: ["text", "image"] },
          { id: "deepseek-image-only", name: "Image", output_modalities: ["image"] }
        ]
      })
    };
  };
  const dsModelsJson = await run('(async () => JSON.stringify((await discoverDeepSeekModels("DS_KEY")).map(m => m.id)))()');
  assertEq(JSON.parse(dsModelsJson), ["deepseek-flash", "deepseek-v4-pro"], "discovery keeps text models in priority order");
  assertEq(calls[0].url, "https://api.deepseek.com/models", "DeepSeek models endpoint");
  assertEq(calls[0].options.headers.Authorization, "Bearer DS_KEY", "models endpoint uses Bearer auth");
  assertEq(run('JSON.stringify(discoveredDeepSeekModelsCache.map(m => m.id))'), JSON.stringify(["deepseek-flash", "deepseek-v4-pro"]), "DeepSeek discovery cached");

  console.log("\n== D9. Wrapper dispatch by provider ==");
  calls = [];
  sandbox.fetch = async (url, options = {}) => {
    calls.push({ url, options });
    return makeSuccessResponse("từ wrapper");
  };
  run('setActiveAiProvider("deepseek")');
  run('setSavedDeepSeekModel("deepseek-flash")');
  run('activeDeepSeekModel = "deepseek-flash"');
  const wrapperOut = await run('executeSingleGeminiRequest("Xin chào", "DS_KEY")');
  assertEq(wrapperOut, "từ wrapper", "executeSingleGeminiRequest dispatches to DeepSeek");
  assert(calls[0].url.startsWith("https://api.deepseek.com/"), "wrapper called DeepSeek endpoint");

  calls = [];
  run('setActiveAiProvider("deepseek")');
  run('activeDeepSeekModel = "deepseek-v4-pro"');
  let visionErr = null;
  try {
    await run('executeGeminiMultimodalRequest([{text:"x"},{inlineData:{mimeType:"image/png",data:"AAAA"}}], "DS_KEY")');
  } catch (e) { visionErr = e; }
  assert(visionErr && visionErr.message.includes("không hỗ trợ đọc ảnh"), "deepseek-v4-pro blocks vision with clear error");
  assertEq(calls.length, 0, "no request sent for unsupported DeepSeek vision");

  calls = [];
  sandbox.fetch = async (url, options = {}) => {
    calls.push({ url, options });
    return {
      ok: true,
      status: 200,
      json: async () => ({ candidates: [{ content: { parts: [{ text: "từ gemini" }] }, finishReason: "STOP" }] })
    };
  };
  run('setActiveAiProvider("gemini")');
  run('setSavedGeminiModel("gemini-4-hydrogen")');
  run('activeGeminiModel = "gemini-4-hydrogen"');
  const geminiWrapperOut = await run('executeSingleGeminiRequest("Xin chào", "GEM_KEY")');
  assertEq(geminiWrapperOut, "từ gemini", "executeSingleGeminiRequest dispatches to Gemini");
  assert(calls[0].url.includes("generativelanguage.googleapis.com/v1/models/gemini-4-hydrogen:generateContent"), "wrapper called Gemini v1 endpoint");

  console.log("\n== D10. Provider-aware UI refresh ==");
  ["select-ai-provider", "ai-gen-provider-select"].forEach((id) => {
    const el = document.getElementById(id);
    el.innerHTML = "";
    ["gemini", "deepseek"].forEach((value) => {
      const opt = makeEl("option");
      opt.value = value;
      el.appendChild(opt);
    });
  });
  run('setSavedDeepSeekKey("DS_KEY_UI")');
  run('setSavedDeepSeekModel("deepseek-v4-pro")');
  run('setSavedDeepSeekThinkingLevel("none")');
  run('setSavedGeminiKey("GEM_KEY_UI")');
  run('setSavedGeminiModel("gemini-4-hydrogen")');
  run('setActiveAiProvider("deepseek")');
  run('refreshAiProviderUi("deepseek")');
  const mainOpts = elements["select-gemini-model"].options.map(o => o.value);
  assert(mainOpts.includes("deepseek-flash") && mainOpts.includes("deepseek-v4-pro"), "main dropdown populated with DeepSeek models");
  assert(!mainOpts.some(v => v.startsWith("gemini-")), "main dropdown has no Gemini models for DeepSeek");
  assertEq(elements["select-gemini-model"].value, "deepseek-v4-pro", "main dropdown selects saved DeepSeek model");
  assertEq(elements["input-gemini-api-key"].value, "DS_KEY_UI", "main key input loads DeepSeek key");
  assertEq(elements["select-ai-provider"].value, "deepseek", "provider select synced");
  const dsThinkingOpts = elements["select-gemini-thinking"].options.map(o => o.value);
  assertEq(dsThinkingOpts, ["low", "high", "max", "none", "auto"], "DeepSeek thinking options rendered");
  assertEq(elements["select-gemini-thinking"].value, "none", "DeepSeek thinking value restored");
  assertEq(elements["ai-key-label-text"].textContent, "DeepSeek API Key:", "key label updated for DeepSeek");
  assert(elements["gemini-model-badge-info"].textContent.includes("DeepSeek"), "badge shows DeepSeek");
  const genOpts = elements["ai-gen-model-select"].options.map(o => o.value);
  assert(genOpts.includes("deepseek-flash") && genOpts.includes("deepseek-v4-pro"), "generator dropdown populated for DeepSeek");

  run('setActiveAiProvider("gemini")');
  run('refreshAiProviderUi("gemini")');
  const gemOpts = elements["select-gemini-model"].options.map(o => o.value);
  assert(gemOpts.includes("gemini-4-hydrogen"), "Gemini dropdown includes gemini-4-hydrogen");
  assert(!gemOpts.some(v => v.startsWith("deepseek-")), "Gemini dropdown has no DeepSeek models");
  assertEq(elements["input-gemini-api-key"].value, "GEM_KEY_UI", "main key input loads Gemini key");
  const gemThinkingOpts = elements["select-gemini-thinking"].options.map(o => o.value);
  assert(gemThinkingOpts.includes("xhigh") && gemThinkingOpts.includes("minimal"), "Gemini thinking options rendered");
  assertEq(elements["ai-key-label-text"].textContent, "Google Gemini API Key:", "key label updated for Gemini");

  console.log("\n== D11. testAiApiKey with DeepSeek ==");
  run('setActiveAiProvider("deepseek")');
  run('setSavedDeepSeekKey("")');
  run('setSavedDeepSeekModel("deepseek-flash")');
  run('setSavedDeepSeekThinkingLevel("low")');
  elements["ai-gen-key-container"].style.display = "block";
  let testCalls = [];
  sandbox.fetch = async (url, options = {}) => {
    testCalls.push({ url, options });
    if (url.endsWith("/models")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: [
            { id: "deepseek-flash", name: "DeepSeek Flash", output_modalities: ["text"], input_modalities: ["text", "image"] },
            { id: "deepseek-v4-pro", name: "DeepSeek V4 Pro", output_modalities: ["text"], input_modalities: ["text"] }
          ]
        })
      };
    }
    return makeSuccessResponse("Xin chào");
  };
  await run('testAiApiKey("DS_TEST_KEY")');
  assertEq(run('getSavedDeepSeekKey()'), "DS_TEST_KEY", "testAiApiKey saves DeepSeek key on success");
  assert(elements["gemini-key-test-result"].innerHTML.includes("Đã kết nối"), "test result shows success");
  assert(elements["gemini-key-test-result"].innerHTML.includes("DeepSeek"), "test result mentions DeepSeek");
  assertEq(elements["ai-gen-key-container"].style.display, "none", "generator key container hidden after key saved");
  const chatCalls = testCalls.filter(c => c.url.endsWith("/chat/completions"));
  assertEq(chatCalls.length, 1, "one DeepSeek chat test request");
  assertEq(JSON.parse(chatCalls[0].options.body).model, "deepseek-flash", "test request uses selected DeepSeek model");

  console.log("\n== D12. testAiApiKey with invalid DeepSeek key ==");
  run('setSavedDeepSeekKey("")');
  let invalidCalls = [];
  sandbox.fetch = async (url, options = {}) => {
    invalidCalls.push({ url, options });
    return {
      ok: false,
      status: 401,
      json: async () => ({ error: { message: "Authentication Fails" } })
    };
  };
  await run('testAiApiKey("BAD_KEY")');
  assert(elements["gemini-key-test-result"].innerHTML.includes("không hợp lệ"), "invalid DeepSeek key message shown");
  assert(!elements["gemini-key-test-result"].innerHTML.includes("Đã kết nối"), "invalid key not reported as success");
  assertEq(invalidCalls.length, 1, "invalid key fails at discovery without chat call");
  assertEq(run('getSavedDeepSeekKey()'), "", "invalid key is not saved");

  console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
})().catch((e) => {
  console.error("TEST CRASH:", e);
  process.exit(1);
});
