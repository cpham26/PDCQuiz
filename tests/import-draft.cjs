"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const JSZip = require("../vendor/jszip.min.js");

function draft() {
  const original = "Câu 1: Cũ?\n[HINHANH:word_img_0]\n*A. Một\nB. Hai";
  const input = { value: original };
  const notices = [];
  const ctx = vm.createContext({
    JSZip, Blob, File, AbortController, setTimeout, clearTimeout,
    pdfImageRegistry: new Map([["word_img_0", "sample"]]),
    showToast(message, level) { notices.push(level); },
    document: {
      getElementById: id => id === "smart-text-input" ? input : null,
      querySelector: () => null
    },
    FileReader: class {
      readAsText(file) {
        this.onload({ target: { result: file.text } });
        this.onloadend();
      }
    }
  });
  const run = code => vm.runInContext(code, ctx);
  for (const name of ["locale", "sync-schema", "creator", "import", "parser", "ai", "export"]) {
    run(readFileSync(path.resolve(__dirname, "../src", name + ".js"), "utf8"));
  }
  run("wordParagraphDraft = true; manualTextSnapshot = 'manual'");
  const check = () => {
    assert.equal(input.value, original);
    assert.equal(ctx.pdfImageRegistry.get("word_img_0"), "sample");
    assert.equal(run("wordParagraphDraft"), true);
    assert.equal(run("manualTextSnapshot"), "manual");
    assert.equal(run("draftTask"), null);
    assert.equal(notices.at(-1), "warning");
  };
  return { ctx, check, run, notices, input };
}

test("An empty DOCX and a PDF without text preserve the draft and release the PDF", async () => {
  const { ctx, check } = draft();
  const zip = new JSZip();
  zip.file("word/document.xml", "<w:document><w:body><w:p/></w:body></w:document>");
  await ctx.parseDocxFile(await zip.generateAsync({ type: "nodebuffer" }));
  check();
  let destroyed = 0;
  const page = {
    getViewport: () => ({ width: 600, height: 900 }),
    getTextContent: async () => ({ items: [] }),
    getOperatorList: async () => ({ fnArray: [] }),
    cleanup() {}
  };
  ctx.pdfjsLib = {
    GlobalWorkerOptions: {},
    getDocument: () => ({
      promise: Promise.resolve({ numPages: 1, getPage: async () => page }),
      destroy: async () => { destroyed++; }
    })
  };
  await ctx.parsePdfFile(new Blob(["pdf"]));
  check();
  assert.equal(destroyed, 1);
});

test("Dropped binary files and blank text never replace an illustrated draft", () => {
  const { ctx, check } = draft();
  for (const [name, text] of [["a.png", "PNG"], ["b.txt", " \n"], ["c.csv", ""], ["d.txt", "x\0y"]]) {
    ctx.handleFileUpload({ name, text });
    check();
  }
});

test("A superseded Word load cannot report a late error over the new file", async () => {
  const { ctx, input, notices, run } = draft();
  const bytes = await new JSZip().generateAsync({ type: "nodebuffer" });
  let finish;
  ctx.JSZip = { loadAsync: () => new Promise(resolve => { finish = resolve; }) };
  const first = ctx.parseDocxFile(bytes);
  const text = "Câu 2: Mới?\nA. Một\n*B. Hai";
  ctx.document.querySelector = () => ({ click() { input.value = "manual"; } });
  ctx.handleFileUpload({ name: "new.TXT", text });
  finish(await JSZip.loadAsync(bytes));
  await first;
  assert.equal(input.value, text);
  assert.equal(ctx.pdfImageRegistry.size, 0);
  assert.equal(run("wordParagraphDraft"), false);
  assert.equal(run("manualTextSnapshot"), null);
  assert.equal(run("draftTask"), null);
  assert.deepEqual(notices, ["info", "success"]);
});

test("Missing, repeated or misplaced labels cannot shift a key to the wrong answer", () => {
  const { ctx } = draft();
  const parse = body => ctx.parseRawQuestions("Câu 1: Chọn?\n" + body);
  for (const options of ["A. Một\nC. Ba\nD. Bốn", "A. Một\nB. Hai\nB. Lặp\nC. Ba",
    "B. Lặp\nB. Hai\nC. Ba", "A. Một\nB. Hai\nE. Năm", "E. Một\nE. Lặp\nF. Hai",
    "A. Một\nB. Hai\nD. Bốn\nC. Ba"]) {
    for (const key of ["Đáp án: C", "BẢNG ĐÁP ÁN\n1-C"]) {
      const result = parse(options + "\n" + key);
      assert.equal(result.validCount, 0);
      assert.match(result.issues[0].reason, /thứ tự/);
      assert.equal(result.questions[0].correctIndex, -1);
      assert.ok(ctx.validateQuizQuestions(result.questions));
    }
  }
  const result = parse("A. Một\nB. Hai\nC. Ba\nD. Bốn\nĐáp án: C");
  assert.equal(result.validCount, 1);
  assert.equal(result.questions[0].correctIndex, 2);
  const shifted = parse("E. Một\n*F. Hai\nG. Ba\nH. Bốn\nCâu 2: Khác?\n*A. Có\nB. Không");
  assert.deepEqual(Array.from(shifted.questions, q => q.correctIndex), [1, 0]);
});

test("Linking a separate answer key preserves the text when labels are missing", () => {
  const { ctx, input, run } = draft();
  run("wordParagraphDraft = false");
  const source = "Câu 1: Chọn?\nA. Một\nC. Ba\nD. Bốn\nBẢNG ĐÁP ÁN\n1-C";
  input.value = source;
  ctx.processAndShowAiAuditDiff = ctx.playSound = () => {};
  ctx.autoDetectAndLinkAnswers();
  assert.equal(input.value, source);
  assert.equal(ctx.parseRawQuestions(input.value).validCount, 0);
});

test("DOCX round trip keeps literal option labels and stars separate from answer marks", async () => {
  const { ctx, input } = draft();
  const questions = ["Mẫu B. ví dụ", "A. B. Carter", "SELECT *"].map((option, i) => ({
    text: "Chọn mục " + (i + 1) + "?", options: [option, "Khác", "Cuối"],
    correctIndex: 1, explanation: "Giữ nguyên A. và B."
  }));
  let output;
  ctx.downloadBlob = blob => { output = blob; };
  await ctx.exportQuizToDocx({ title: "Mẫu", questions });
  assert.ok(output);
  await ctx.parseDocxFile(output);
  const result = ctx.parseRawQuestions(input.value);
  assert.equal(result.validCount, 3);
  for (const [i, q] of result.questions.entries()) {
    assert.deepEqual(Array.from(q.options), questions[i].options);
    assert.equal(q.correctIndex, 1);
    assert.equal(q.explanation, questions[i].explanation);
  }
});
