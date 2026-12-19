const vm = require("node:vm");
const code = require("../tools/site.cjs").bundle();

const store = new Map();
const localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear()
};

function makeEl() {
  return {
    value: "",
    textContent: "",
    innerHTML: "",
    style: {},
    options: [],
    classList: { add() {}, remove() {}, contains() { return false; }, toggle() {} },
    addEventListener() {},
    appendChild() {},
    setAttribute() {},
    getAttribute() { return null; },
    focus() {},
    querySelectorAll() { return []; }
  };
}

const elements = {};
const document = {
  addEventListener() {},
  getElementById(id) {
    return elements[id] || (elements[id] = makeEl());
  },
  querySelector() { return null; },
  querySelectorAll() { return []; },
  createElement() { return makeEl(); },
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
  if (cond) {
    passed++;
    console.log("  PASS:", msg);
  } else {
    failed++;
    console.log("  FAIL:", msg);
  }
}

function assertEq(actual, expected, msg) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  assert(ok, `${msg} (got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)})`);
}

(async () => {
  console.log("\n== 1. Model defaults + migration ==");
  assertEq(run("getSavedGeminiModel()"), "gemini-4-hydrogen", "default model is gemini-4-hydrogen");
  run('setSavedGeminiModel("gemini-4-argon")');
  assertEq(run("getSavedGeminiModel()"), "gemini-4-carbon", "gemini-4-argon -> gemini-4-carbon");
  run('setSavedGeminiModel("gemini-3.5-flash")');
  assertEq(run("getSavedGeminiModel()"), "gemini-3.6-flash", "gemini-3.5-flash -> gemini-3.6-flash");
  run('setSavedGeminiModel("gemini-3.8-pro")');
  assertEq(run("getSavedGeminiModel()"), "gemini-4-hydrogen", "nonexistent gemini-3.8-pro -> gemini-4-hydrogen");
  run('setSavedGeminiModel("gemini-3.8-flash")');
  assertEq(run("getSavedGeminiModel()"), "gemini-3.8-flash", "valid saved model preserved");

  console.log("\n== 2. Thinking levels ==");
  assertEq(run('clampGeminiThinkingLevel("gemini-4-hydrogen", "xhigh")'), "xhigh", "hydrogen supports xhigh");
  assertEq(run('clampGeminiThinkingLevel("gemini-4-carbon", "xhigh")'), "high", "carbon clamps xhigh -> high");
  assertEq(run('clampGeminiThinkingLevel("gemini-3.8-flash", "minimal")'), "low", "3.8-flash clamps minimal -> low");
  assertEq(run('clampGeminiThinkingLevel("gemini-3.5-flash-lite", "minimal")'), "minimal", "3.5-flash-lite supports minimal");
  assertEq(run('clampGeminiThinkingLevel("gemini-4-hydrogen", "auto")'), null, "auto omits thinking level");
  assertEq(run('getGeminiAllowedThinkingLevels("gemini-4-neon")'), ["low", "medium", "high", "xhigh"], "neon levels");

  console.log("\n== 3. Sampling params ==");
  assertEq(run('geminiModelSupportsSampling("gemini-4-hydrogen")'), false, "Gemini 4 has no temperature");
  assertEq(run('geminiModelSupportsSampling("gemini-3.8-flash")'), false, "3.8 Flash has no temperature");
  assertEq(run('geminiModelSupportsSampling("gemini-3.5-flash-lite")'), true, "3.5 Flash-Lite keeps temperature");

  console.log("\n== 4. Payload variants ==");
  const variants = JSON.parse(run(`JSON.stringify(buildGeminiPayloadVariants("gemini-4-hydrogen", [{text:"hi"}], {temperature:0.25, maxOutputTokens: 65536, thinkingLevel: "low"}))`));
  const first = variants[0];
  assertEq(first.generationConfig.thinkingConfig, { thinkingLevel: "low" }, "first variant includes thinkingConfig");
  assert("maxOutputTokens" in first.generationConfig, "first variant keeps maxOutputTokens 65536");
  assert(!("temperature" in first.generationConfig), "Gemini 4 first variant has no temperature");
  const last = variants[variants.length - 1];
  assertEq(Object.keys(last), ["contents"], "last variant is contents-only");

  console.log("\n== 5. executeGeminiGenerateRequest: v1 + headers + thought filtering ==");
  let calls = [];
  sandbox.fetch = async (url, options = {}) => {
    calls.push({ url, options });
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{
          content: {
            parts: [
              { thought: true, text: "internal reasoning that should be hidden" },
              { text: '{"answer": 1}' }
            ]
          },
          finishReason: "STOP"
        }]
      })
    };
  };
  run('activeGeminiModel = "gemini-4-hydrogen"');
  const out = await run('executeGeminiGenerateRequest([{text:"hello"}], "SECRET_KEY", {model:"gemini-4-hydrogen", temperature:0.25, thinkingLevel:"low"})');
  assertEq(out, '{"answer": 1}', "thought parts filtered, text returned");
  assertEq(calls.length, 1, "one request on success");
  assert(calls[0].url.includes("/v1/models/gemini-4-hydrogen:generateContent"), "uses v1 generateContent");
  assert(!calls[0].url.includes("key="), "API key not in URL");
  assertEq(calls[0].options.headers["x-goog-api-key"], "SECRET_KEY", "API key sent via x-goog-api-key header");
  const body = JSON.parse(calls[0].options.body);
  assert(!("temperature" in body.generationConfig), "body omits temperature for Gemini 4");
  assertEq(body.generationConfig.maxOutputTokens, 65536, "body uses 64K max output tokens");
  assertEq(body.generationConfig.thinkingConfig, { thinkingLevel: "low" }, "body sends thinkingConfig.thinkingLevel");

  console.log("\n== 6. 400 thinkingConfig rejection -> payload fallback ==");
  calls = [];
  let attempt = 0;
  sandbox.fetch = async (url, options = {}) => {
    calls.push({ url, options });
    attempt++;
    if (attempt === 1) {
      return {
        ok: false,
        status: 400,
        json: async () => ({ error: { code: 400, message: "Invalid JSON payload received. Unknown name \"thinkingConfig\".", status: "INVALID_ARGUMENT" } })
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ candidates: [{ content: { parts: [{ text: "ok" }] }, finishReason: "STOP" }] })
    };
  };
  const out2 = await run('executeGeminiGenerateRequest([{text:"hello"}], "KEY", {model:"gemini-4-hydrogen", temperature:0.25, thinkingLevel:"low"})');
  assertEq(out2, "ok", "fallback variant succeeds");
  assertEq(calls.length, 2, "retried once with reduced payload");
  const body2 = JSON.parse(calls[1].options.body);
  assert(!("thinkingConfig" in body2.generationConfig), "second attempt drops thinkingConfig");

  console.log("\n== 7. 404 on v1 -> retry v1beta ==");
  calls = [];
  sandbox.fetch = async (url, options = {}) => {
    calls.push({ url, options });
    if (url.includes("/v1/")) {
      return {
        ok: false,
        status: 404,
        json: async () => ({ error: { code: 404, message: "models/gemini-4-hydrogen is not found for API version v1", status: "NOT_FOUND" } })
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ candidates: [{ content: { parts: [{ text: "beta-ok" }] }, finishReason: "STOP" }] })
    };
  };
  const out3 = await run('executeGeminiGenerateRequest([{text:"hello"}], "KEY", {model:"gemini-4-hydrogen", thinkingLevel:"low"})');
  assertEq(out3, "beta-ok", "v1beta fallback works");
  assertEq(calls.length, 2, "tried v1 then v1beta");
  assert(calls[1].url.includes("/v1beta/models/gemini-4-hydrogen:generateContent"), "retried on v1beta");

  console.log("\n== 8. 429 rate limit error ==");
  calls = [];
  sandbox.fetch = async (url, options = {}) => {
    calls.push({ url, options });
    return {
      ok: false,
      status: 429,
      json: async () => ({
        error: {
          code: 429,
          message: "Resource has been exhausted (e.g. check quota).",
          status: "RESOURCE_EXHAUSTED",
          details: [{ "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "35s" }]
        }
      })
    };
  };
  let rateErr = null;
  try {
    await run('executeGeminiGenerateRequest([{text:"hello"}], "KEY", {model:"gemini-4-hydrogen", thinkingLevel:"low"})');
  } catch (e) {
    rateErr = e;
  }
  assert(rateErr && rateErr.gemini && rateErr.gemini.reasonCode === "RATE_LIMIT", "429 classified as RATE_LIMIT");
  assert(rateErr.message.includes("35s"), "retry delay included in message");
  assertEq(calls.length, 1, "429 not retried");

  console.log("\n== 9. Empty/blocked response ==");
  sandbox.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      candidates: [{ finishReason: "SAFETY", content: { parts: [] } }],
      promptFeedback: { blockReason: "SAFETY" }
    })
  });
  let emptyErr = null;
  try {
    await run('executeGeminiGenerateRequest([{text:"hello"}], "KEY", {model:"gemini-4-hydrogen", thinkingLevel:"low"})');
  } catch (e) {
    emptyErr = e;
  }
  assert(emptyErr && emptyErr.gemini && emptyErr.gemini.reasonCode === "EMPTY_RESPONSE", "empty response throws EMPTY_RESPONSE");
  assert(emptyErr.message.includes("SAFETY"), "block/finish reason in message");

  console.log("\n== 10. model discovery & filtering ==");
  calls = [];
  sandbox.fetch = async (url, options = {}) => {
    calls.push({ url, options });
    return {
      ok: true,
      status: 200,
      json: async () => ({
        models: [
          { name: "models/gemini-4-argon", displayName: "Argon", supportedGenerationMethods: ["generateContent"] },
          { name: "models/gemini-4-live", displayName: "Live", supportedGenerationMethods: ["generateContent"] },
          { name: "models/gemini-3.5-flash", displayName: "3.5 Flash", supportedGenerationMethods: ["generateContent"] },
          { name: "models/gemini-3.8-flash", displayName: "3.8 Flash", supportedGenerationMethods: ["generateContent"] },
          { name: "models/gemini-4-hydrogen", displayName: "Hydrogen", supportedGenerationMethods: ["generateContent"] },
          { name: "models/gemini-4-neon", displayName: "Neon", supportedGenerationMethods: ["generateContent"] },
          { name: "models/gemini-embedding-2", displayName: "Embedding", supportedGenerationMethods: ["embedContent"] },
          { name: "models/gemini-4-carbon", displayName: "Carbon", supportedGenerationMethods: ["generateContent"], responseModalities: ["TEXT"] }
        ]
      })
    };
  };
  const models = JSON.parse(run('discoverGeminiModels("KEY").then(m => JSON.stringify(m.map(x => x.id)))') ? "[]" : "[]");
  // run() doesn't await promises; use await directly
  const modelsJson = await run('(async () => JSON.stringify((await discoverGeminiModels("KEY")).map(m => m.id)))()');
  const ids = JSON.parse(modelsJson);
  assertEq(ids, ["gemini-4-hydrogen", "gemini-4-neon", "gemini-4-carbon", "gemini-3.8-flash"], "discovery keeps current models, drops retired/non-chat, priority order");
  assert(calls[0].url.includes("/v1/models"), "discovery uses v1");
  assertEq(calls[0].options.headers["x-goog-api-key"], "KEY", "discovery uses header auth");
  assert(calls[0].url.includes("pageSize=200"), "discovery requests pageSize");

  console.log("\n== 11. label helper ==");
  assert(run('getGeminiModelLabel("gemini-4-hydrogen", "Gemini 4 Hydrogen")').includes("Mặc định"), "default label mentions default");
  assert(run('getGeminiModelLabel("gemini-4-neon", "Neon")').includes("Neon"), "known label");

  console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
})().catch((e) => {
  console.error("TEST CRASH:", e);
  process.exit(1);
});
