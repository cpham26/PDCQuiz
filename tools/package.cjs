"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const JSZip = require("../vendor/jszip.min.js");
const { root, inside, read, sha256 } = require("./paths.cjs");
const { version, semver, verify } = require("./site.cjs");

const folder = "releases/web";
const { icons } = require("./branding.cjs");
const product = "PDC Quiz";
const filename = v => product + " " + v + " Web.zip";
const marker = (v, label = product) => label + " web release / 1 / " + v;
// The previous ZIP format is recognized only for verified retirement.
const legacyName = /^PDCQuiz-([0-9.]+)-web\.zip$/;
const currentName = /^PDC Quiz ([0-9.]+) Web\.zip$/;
const checksum = (bytes, name) => Buffer.from(sha256(bytes) + "  " + name + "\n");

async function pack(files, v = version) {
  assert.match(v, semver);
  const zip = new JSZip();
  // Stable ZIP bytes on repeat builds, independent of local modification times.
  const date = new Date("2000-01-01T00:00:00Z");
  for (const name of [...files.keys()].sort()) {
    zip.file(name, files.get(name), { date, createFolders: false });
  }
  return zip.generateAsync({
    type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 6 }, comment: marker(v)
  });
}

// Compare unpacked bytes to the exact build. No ZIP-supplied path is extracted to disk.
async function unpack(bytes, expected) {
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  assert.equal(zip.comment, marker(version));
  assert.deepEqual(Object.keys(zip.files).sort(), [...expected.keys()].sort());
  const files = new Map();
  for (const [name, data] of expected) {
    const file = zip.file(name);
    assert.ok(file && file.unsafeOriginalName === name, "Unexpected ZIP entry " + name);
    const bytes = await file.async("nodebuffer");
    assert.ok(data.equals(bytes), "ZIP differs from build: " + name);
    files.set(name, bytes);
  }
  verify(files);
  return files;
}

function compare(a, b) {
  const left = a.split(".").map(BigInt);
  const right = b.split(".").map(BigInt);
  for (let i = 0; i < 3; i++) {
    if (left[i] !== right[i]) return left[i] < right[i] ? -1 : 1;
  }
  return 0;
}

// A matching filename alone is never enough to authorize deletion.
async function identify(base, name) {
  const legacy = legacyName.exec(name);
  const v = (legacy || currentName.exec(name))?.[1];
  if (!v || !semver.test(v) || v === version) return null;
  const label = legacy ? "PDCQuiz" : product;
  const relative = folder + "/" + name;
  try {
    const signature = read(base, relative + ".sha256");
    const bytes = read(base, relative);
    if (!signature.equals(checksum(bytes, name))) return null;
    const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
    if (zip.comment !== marker(v, label) || !zip.file("index.html") || !zip.file("sw.js") ||
        !zip.file("static/app.js") || !zip.file("manifest.json")) return null;
    const webPath = /^(?:index\.html|privacy\.html|sw\.js|manifest\.json|GUIDE\.md|assets\/[\w-]+\.svg|static\/(?:app|appearance)\.js|static\/styles\/[\w-]+\.css|vendor\/(?:NOTICE\.txt|(?:jszip|pdf|pdf\.worker)\.min\.js))$/;
    if (Object.entries(zip.files).some(([key, file]) =>
        key !== file.unsafeOriginalName || (!webPath.test(key) && (legacy || !icons.includes(key))))) return null;
    const meta = JSON.parse(await zip.file("manifest.json").async("string"));
    if (meta.version !== v || meta.name !== label) return null;
    return { relative, name, version: v, signature };
  } catch {
    // Unknown archives, links and locked files must be preserved.
    return null;
  }
}

function precedesCurrent(pkg) {
  // PDCApp's coordinated version reset applies only to the verified 4.20.0
  // release, including its checksum. A different higher version still blocks.
  return compare(pkg.version, version) < 0 ||
    (version === "1.0.0" && pkg.name === filename("4.20.0") &&
      pkg.signature.equals(Buffer.from("70a0f40cd2b98d9b2644d11f6e19cf4e162d06cf4f3d73cabe58abf47e58e8e2  "+pkg.name+"\n")));
}

async function olderPackages(base) {
  const dir = inside(base, folder);
  if (!fs.existsSync(dir)) return [];
  const older = [];
  for (const name of fs.readdirSync(dir)) {
    const pkg = await identify(base, name);
    if (!pkg) {
      if (base === root && name !== filename(version) && (legacyName.test(name) || currentName.test(name))) {
        console.warn("Kept unverified or locked file: " + name);
      }
      continue;
    }
    if (!precedesCurrent(pkg)) throw Error("Newer release present: " + name);
    older.push(pkg);
  }
  return older;
}

async function retire(base, packages) {
  for (const previous of packages) {
    const pkg = await identify(base, previous.name);
    if (!pkg || !pkg.signature.equals(previous.signature) || !precedesCurrent(pkg)) {
      throw Error("Old package changed or locked. Kept " + previous.name);
    }
    fs.unlinkSync(inside(base, pkg.relative));
    fs.unlinkSync(inside(base, pkg.relative + ".sha256"));
    if (base === root) console.log("Removed verified earlier web package: " + pkg.name);
  }
}

module.exports = { folder, filename, checksum, pack, unpack, olderPackages, retire };
