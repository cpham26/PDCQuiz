"use strict";

const { spawnSync } = require("node:child_process");
const { root } = require("./paths.cjs");

function tests() {
  for (const args of [
    ["--test", "tests/pdcquiz.test.js", "tests/release.test.js", "tests/runner-regression.cjs", "tests/import-draft.cjs", "tests/locale-keys.cjs"],
    ["tests/recovery.cjs"],
    ["tests/cloud.cjs"],
    ["tests/providers.cjs"],
    ["tests/gemini.test.js"],
    ["tests/deepseek.test.js"],
    ["tests/shared-client.cjs"],
    ["tests/management.cjs"],
    ["tests/chat.cjs"],
    ["tests/chat-actions.cjs"],
    ["tests/settings.cjs"],
    ["tests/language.cjs"],
    ["tests/privacy-language.cjs"]
  ]) {
    const result = spawnSync(process.execPath, args, { cwd: root, stdio: "inherit" });
    if (result.error) throw result.error;
    if (result.status !== 0) throw Error("Tests failed: " + args.join(" "));
  }
}

if (require.main === module) tests();
module.exports = { tests };
