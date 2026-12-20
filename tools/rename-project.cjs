"use strict";

// Run from PDCApp after closing programs that keep the project directory open.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { root, inside, read } = require("./paths.cjs");

const parent = path.dirname(root);
const next = path.join(parent, "PDC Quiz");
const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", windowsHide: true }).trim();

function verify(dir) {
  assert.equal(fs.realpathSync.native(dir), dir);
  assert.ok(fs.statSync(inside(dir, ".git")).isDirectory());
  assert.equal(path.resolve(git(dir, "rev-parse", "--show-toplevel")), dir);
  assert.equal(JSON.parse(read(dir, "package.json")).name, "pdcquiz");
  assert.equal(JSON.parse(read(dir, "manifest.json")).name, "PDC Quiz");
  return git(dir, "status", "--porcelain=v1", "--branch", "--untracked-files=all");
}

function rename() {
  assert.equal(path.basename(parent), "PDCApp");
  assert.equal(fs.realpathSync.native(process.cwd()), parent, "Hãy chạy lệnh từ thư mục PDCApp.");
  assert.equal(path.resolve(__dirname, ".."), root);
  const before = verify(root);
  if (root === next) return console.log(next);
  assert.equal(root, path.join(parent, "PDCQuiz"));
  assert.ok(!git(root, "config", "--local", "--list").match(/^core\.worktree=/mi));
  for (const lock of [".git/index.lock", ".artifacts/release.lock"]) {
    if (fs.existsSync(inside(root, lock))) throw Error("Dự án đang bận. Hãy thử lại sau.");
  }
  if (fs.lstatSync(next, { throwIfNoEntry: false })) throw Error("Đích đã tồn tại. Dừng để tránh ghi đè.");
  fs.renameSync(root, next);
  assert.equal(verify(next), before, "Kiểm tra lại trạng thái Git trong thư mục mới.");
  console.log(next);
}

if (require.main === module) {
  try {
    rename();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
