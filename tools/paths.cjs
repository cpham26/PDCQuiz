"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");

const root = fs.realpathSync.native(path.resolve(__dirname, ".."));
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");

// Every path component is checked, including the final entry and dangling links.
// Use with the actual project root, or an isolated directory in the tests.
function inside(base, relative) {
  const parts = relative.split("/");
  if (!path.isAbsolute(base) || parts.some(p => !p || p === "." || p === ".." || /[\\:]/.test(p))) {
    throw Error("Unsafe relative path: " + relative);
  }
  let current = base;
  for (const part of parts) {
    current = path.resolve(current, part);
    if (path.relative(base, current).split(path.sep)[0] === "..") throw Error("Outside " + base);
    const entry = fs.lstatSync(current, { throwIfNoEntry: false });
    if (entry && (entry.isSymbolicLink() || fs.realpathSync.native(current) !== current ||
        (!entry.isDirectory() && (!entry.isFile() || entry.nlink !== 1)))) {
      throw Error("Refusing link, alias or special file: " + current);
    }
  }
  return current;
}

function read(base, name) {
  return fs.readFileSync(inside(base, name));
}

function put(base, name, data) {
  const target = inside(base, name);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, data, { flag: "wx" });
}

function inventory(base, dir) {
  const names = [];
  for (const child of fs.readdirSync(inside(base, dir))) {
    const name = dir + "/" + child;
    const file = inside(base, name);
    if (fs.lstatSync(file).isDirectory()) names.push(...inventory(base, name));
    else names.push(name);
  }
  return names.sort();
}

// Never recursively remove a project or release directory. A caller must own
// this particular staging folder and declare every allowed file.
function removeBuildTree(base, dir, allowed) {
  if (!/^\.artifacts\/(?:web|(?:build|release)-[a-zA-Z0-9]{6})$/.test(dir)) {
    throw Error("Unexpected build directory: " + dir);
  }
  if (!fs.existsSync(inside(base, dir))) return;
  const files = inventory(base, dir);
  const dirs = new Set([dir]);
  for (const name of files) {
    if (!allowed.has(name.slice(dir.length + 1))) throw Error("Unexpected file: " + name);
    for (let d = path.posix.dirname(name); d !== dir; d = path.posix.dirname(d)) dirs.add(d);
  }
  for (const name of files) fs.unlinkSync(inside(base, name));
  for (const name of [...dirs].sort((a, b) => b.length - a.length)) fs.rmdirSync(inside(base, name));
}

function staging(base, kind) {
  if (!["build", "release"].includes(kind)) throw Error("Unknown stage");
  const folder = inside(base, ".artifacts");
  fs.mkdirSync(folder, { recursive: true });
  const dir = fs.mkdtempSync(path.join(folder, kind + "-"));
  return ".artifacts/" + path.basename(dir);
}

module.exports = { root, sha256, inside, read, put, inventory, removeBuildTree, staging };
