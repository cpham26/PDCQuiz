"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { root, read, inside, put, sha256, inventory, removeBuildTree, staging } = require("./paths.cjs");
const { site, version } = require("./site.cjs");

const output = ".artifacts/web";
const receipt = ".artifacts/web.files.json";
const marker = "pdcquiz/web-build/1";

function writeBuild(base, dir, files) {
  for (const [name, bytes] of files) put(base, dir + "/" + name, bytes);
  const expected = [...files.keys()].map(name => dir + "/" + name).sort();
  assert.deepEqual(inventory(base, dir), expected);
  for (const [name, bytes] of files) {
    assert.ok(read(base, dir + "/" + name).equals(bytes), "Build mismatch: " + name);
  }
}

// A build is disposable only if every file still matches our receipt.
// This also protects a modified build or a file manually added after a build.
function inspectBuild(base) {
  const hasDir = fs.existsSync(inside(base, output));
  const hasReceipt = fs.existsSync(inside(base, receipt));
  if (!hasDir && !hasReceipt) return [];
  if (!hasDir || !hasReceipt) throw Error("Unmanaged web build. Inspect " + output);
  const recorded = JSON.parse(read(base, receipt));
  assert.ok(recorded.format === marker || recorded.format === "PDCQuiz/web-build/1");
  const names = Object.keys(recorded.files).sort();
  assert.deepEqual(inventory(base, output), names.map(name => output + "/" + name));
  for (const name of names) {
    const bytes = read(base, output + "/" + name);
    assert.equal(sha256(bytes), recorded.files[name], "Locally changed build: " + name);
  }
  return names;
}

function clean(base, apply = false) {
  const names = inspectBuild(base);
  if (!names.length) return [];
  if (apply) {
    removeBuildTree(base, output, new Set(names));
    fs.unlinkSync(inside(base, receipt));
  }
  return [...names.map(name => output + "/" + name), receipt];
}

function build(base = root) {
  const files = site();
  const dir = staging(base, "build");
  try {
    writeBuild(base, dir, files);
    const hashes = Object.fromEntries([...files].map(([name, content]) => [name, sha256(content)]));
    clean(base, true);
    // A Windows sync client may briefly hold a handle on the staged directory.
    // Only retry a sharing error while the destination is still absent.
    for (let attempt = 0; ; attempt++) {
      try {
        fs.renameSync(inside(base, dir), inside(base, output));
        break;
      } catch (error) {
        if (process.platform !== "win32" || !["EPERM", "EBUSY"].includes(error.code) ||
            attempt >= 6 || fs.lstatSync(inside(base, output), { throwIfNoEntry: false })) throw error;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50 * 2 ** attempt);
      }
    }
    put(base, receipt, JSON.stringify({ format: marker, version, files: hashes }, null, 2) + "\n");
    inspectBuild(base);
    if (base === root) console.log("PDC Quiz " + version + " · " + files.size + " files in " + output);
  } finally {
    removeBuildTree(base, dir, new Set(files.keys()));
  }
}

if (require.main === module) build();
module.exports = { writeBuild, build, clean };
