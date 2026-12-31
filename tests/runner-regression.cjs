"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

// Only the application scripts run here. All storage, quizzes and clocks are synthetic.
const scripts = ["locale", "core", "platform", "runner", "results"].map(name => {
  const filename = path.join(__dirname, "..", "src", name + ".js");
  return new vm.Script(fs.readFileSync(filename, "utf8"), { filename });
});

function boot() {
  const data = new Map();
  const elements = new Map();
  const ctx = vm.createContext({
    QuizCloud: { active: false, records: new Map() },
    localStorage: {
      getItem: key => data.get(key) ?? null,
      setItem(key, value) {
        if (ctx.full) throw new Error("Quota exceeded");
        data.set(key, value);
      }
    },
    document: {
      addEventListener() {}, querySelectorAll: () => [],
      getElementById(id) {
        if (!elements.has(id)) elements.set(id, {
          classList: { toggle() {}, add() {}, remove() {} }, querySelector: () => null,
          style: { setProperty() {} }
        });
        return elements.get(id);
      }
    },
    performance: { now: () => 61000 }, clearTimeout() {}, clearInterval() {},
    getQuestionImages: () => [], addMistakesToVault() {}, showCompletionEffect() {}
  });
  for (const script of scripts) script.runInContext(ctx);
  const run = code => vm.runInContext(code, ctx);
  run("showToast = playSound = switchView = renderReviewList = () => {}");
  return { ctx, data, run, session: run("AppState.session"), keys: run("STORAGE_KEYS") };
}

const questions = Array.from({length: 7}, (_, i) => ({
  id: "q" + i, text: "Q" + i, options: ["A", "B"], correctIndex: i % 2
}));

test("A random subset still varies in original order when question shuffling is off", () => {
  const { ctx, run } = boot();
  const ids = list => Array.from(list, q => q.id);
  const draw = () => ids(ctx.prepareSessionQuestions(questions, false, false, 5));
  run("Math.random = () => 0");
  const first = draw();
  run("Math.random = () => 0.999");
  const second = draw();
  assert.notDeepEqual(first, second);
  for (const selection of [first, second]) {
    assert.equal(new Set(selection).size, 5);
    assert.deepEqual(selection, [...selection].sort());
  }
  assert.deepEqual(ids(ctx.prepareSessionQuestions(questions, false, false, 0)), ids(questions));
  run("Math.random = () => 0");
  const mixed = ctx.prepareSessionQuestions(questions, true, true, 5);
  assert.equal(mixed.length, 5);
  for (const item of mixed) {
    const original = questions.find(q => q.id === item.id);
    assert.equal(item.options[item.correctIndex], original.options[original.correctIndex]);
  }
});

test("A guest note cannot copy or discard a device note awaiting recovery", () => {
  const { ctx, data, session, keys } = boot();
  session.quizId = "local";
  ctx.full = true;
  data.set(keys.QUESTION_NOTES, "{damaged");
  ctx.saveQuestionNote("local", "q0", 0, "local draft");
  session.quizId = "public:sample";
  ctx.saveQuestionNote(session.quizId, "q0", 0, "guest draft");
  assert.equal(ctx.getQuestionNote("local", "q0", 0), "");
  assert.equal(ctx.getQuestionNote(session.quizId, "q0", 0), "guest draft");
  session.quizId = "local";
  ctx.QuizCloud.active = true;
  assert.equal(ctx.getQuestionNote("local", "q0", 0), "");
  ctx.saveQuestionNote("local", "q0", 0, "account draft");
  assert.equal(ctx.getQuestionNote("local", "q0", 0), "account draft");
  ctx.QuizCloud.active = false;
  assert.equal(ctx.getQuestionNote("local", "q0", 0), "local draft");
  ctx.full = false;
  ctx.saveQuestionNote("local", "q1", 1, "next draft");
  assert.deepEqual(JSON.parse(data.get(keys.QUESTION_NOTES)), {
    note_local_q0: "local draft", note_local_q1: "next draft"
  });
  const recovery = [...data.keys()].find(key => key.startsWith(keys.QUESTION_NOTES + "_recovery_"));
  assert.equal(data.get(recovery), "{damaged");
});

test("Survival records support quiz IDs that are also object property names", () => {
  const { ctx, data, session, keys } = boot();
  data.set(keys.SURVIVAL_HIGHSCORES, JSON.stringify({ original: "200" }));
  for (const quizId of ["constructor", "__proto__", "toString"]) {
    Object.assign(session, { mode: "SURVIVAL", quizId, isSubmitted: false, survivalScore: 100 });
    ctx.endSurvivalGame(true);
    const records = JSON.parse(data.get(keys.SURVIVAL_HIGHSCORES) || "{}");
    assert.equal(records[quizId], 100);
  }
  Object.assign(session, { quizId: "original", isSubmitted: false, survivalScore: 100 });
  ctx.endSurvivalGame(true);
  const scores = JSON.parse(data.get(keys.SURVIVAL_HIGHSCORES));
  assert.equal(Object.keys(scores).length, 4);
  assert.equal(scores.original, "200");
});

test("A late answer submits once, preserving the previous choice and skipped count", () => {
  const { ctx, session } = boot();
  Object.assign(session, { mode: "EXAM", questions: questions.slice(0, 3),
    durationMinutes: 1, startedAt: 0, userAnswers: { 0: 0, 1: 0 } });
  ctx.selectOption(0, 1);
  assert.equal(session.isSubmitted, true);
  ctx.submitQuiz();
  const history = ctx.getQuizHistory();
  assert.equal(history.length, 1);
  const { correctCount, wrongCount, skippedCount, timeSpent, score10 } = history[0];
  assert.deepEqual([correctCount, wrongCount, skippedCount, timeSpent, score10], [1, 1, 1, 60, 3.3]);
});
