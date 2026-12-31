"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const src = path.resolve(__dirname, "../src");
const read = file => fs.readFileSync(path.join(src, file), "utf8");
const script = read("locale.js");
const labels = new Map();
// Read each quoted key before JavaScript can silently replace a duplicate.
const pair = /^\s*("(?:[^"\\]|\\.)*")\s*:\s*("(?:[^"\\]|\\.)*")\s*,?\s*$/gm;
const fields = value => (value.match(/\{\d+\}/g) || []).sort();
for (const [, key, value] of script.matchAll(pair)) {
  const vi = JSON.parse(key);
  assert(!labels.has(vi), "Duplicate translation key " + vi);
  labels.set(vi, JSON.parse(value));
}
function language(code) {
  const ctx = vm.createContext({ localStorage: { getItem: () => code } });
  vm.runInContext(script, ctx, { filename: "locale.js" });
  return ctx;
}

test("Both languages preserve all numbered placeholders and literal values", () => {
  assert(labels.size > 0);
  const vi = language(null);
  const en = language("en");
  for (const [key, value] of labels) {
    assert(value.trim(), key);
    assert.deepEqual(fields(value), fields(key), key);
    assert.equal(vi.quizText(key), key);
    assert.equal(en.quizText(key), value);
  }
  for (const lang of [vi, en]) {
    assert.equal(lang.quizFormat("{0} / {1}", "Thư viện", "A $& {0}"), "Thư viện / A $& {0}");
  }
});

test("Vietnamese literals passed to quizText and quizFormat have a translation", () => {
  const missing = [];
  for (const file of fs.readdirSync(src).filter(name => name.endsWith(".js"))) {
    for (const [, raw] of read(file).matchAll(/\bquiz(?:Text|Format)\(\s*("(?:[^"\\]|\\.)*")\s*[,)]/g)) {
      const key = JSON.parse(raw);
      if (/[À-ÖØ-öø-žƠơƯưẠ-ỹ]/u.test(key) && !labels.has(key)) missing.push([file, key]);
    }
  }
  assert.deepEqual(missing, []);
});
