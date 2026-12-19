"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { root, read, inside, put, staging, removeBuildTree, sha256 } = require("./paths.cjs");
const { version, site } = require("./site.cjs");
const { tests } = require("./test.cjs");
const { writeBuild } = require("./build.cjs");
const { smoke } = require("./web.cjs");
const { folder, filename, checksum, pack, unpack, olderPackages, retire } = require("./package.cjs");

const zip = filename(version);
const receipt = zip + ".sha256";

async function deploy(base, dir, expected, check) {
  const created = new Map();
  try {
    for (const name of [zip, receipt]) {
      const relative = folder + "/" + name;
      const bytes = read(base, dir + "/" + name);
      if (fs.existsSync(inside(base, relative))) {
        if (!read(base, relative).equals(bytes)) throw Error("Release exists with different bytes: " + name);
      } else {
        fs.mkdirSync(inside(base, folder), { recursive: true });
        fs.copyFileSync(inside(base, dir + "/" + name), inside(base, relative), fs.constants.COPYFILE_EXCL);
        created.set(relative, bytes);
      }
    }
    const deployed = read(base, folder + "/" + zip);
    const signature = read(base, folder + "/" + receipt);
    assert.ok(signature.equals(checksum(deployed, zip)), "Deployed SHA-256 mismatch");
    await check(await unpack(deployed, expected));
    return sha256(deployed);
  } catch (err) {
    // Roll back only files created by this attempt. Never overwrite a previous release.
    for (const [relative, bytes] of created) {
      if (read(base, relative).equals(bytes)) fs.unlinkSync(inside(base, relative));
    }
    throw err;
  }
}

async function release({ base = root, compile = site, runTests = tests, check = smoke } = {}) {
  const dir = staging(base, "release");
  const owned = new Set([zip, receipt]);
  const lock = ".artifacts/release.lock";
  let locked = false;
  try {
    put(base, lock, String(process.pid));
    locked = true;
    const previous = await olderPackages(base);
    const files = compile();
    for (const name of files.keys()) owned.add("web/" + name);
    writeBuild(base, dir + "/web", files);
    await runTests();
    const staged = new Map();
    for (const name of files.keys()) staged.set(name, read(base, dir + "/web/" + name));
    put(base, dir + "/" + zip, await pack(staged));
    const bytes = read(base, dir + "/" + zip);
    await check(await unpack(bytes, files));
    put(base, dir + "/" + receipt, checksum(bytes, zip));
    const hash = await deploy(base, dir, files, check);
    if (base === root) console.log("Local release verified: " + folder + "/" + zip + "\nSHA-256 " + hash);
    await retire(base, previous);
    return hash;
  } finally {
    try {
      removeBuildTree(base, dir, owned);
    } finally {
      if (locked) fs.unlinkSync(inside(base, lock));
    }
  }
}

if (require.main === module) release().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
module.exports = { release };
