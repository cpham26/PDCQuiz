"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { root, sha256, inside, read, put } = require("../tools/paths.cjs");
const { version, site } = require("../tools/site.cjs");
const { serve } = require("../tools/serve.cjs");
const { build, clean } = require("../tools/build.cjs");
const { folder, filename, pack, checksum, unpack } = require("../tools/package.cjs");
const { release } = require("../tools/release.cjs");

const current = folder + "/" + filename(version);
const oldVersion = "0.9.10";
const old = folder + "/" + filename(oldVersion);
const noop = () => {};
function sandbox(t) {
  const parent = inside(root, ".artifacts");
  fs.mkdirSync(parent, { recursive: true });
  const base = fs.mkdtempSync(path.join(parent, "test-Đề PDC Quiz-"));
  t.after(() => {
    assert.equal(path.dirname(base), inside(root, ".artifacts"));
    assert.match(path.basename(base), /^test-Đề PDC Quiz-[a-zA-Z0-9]{6}$/);
    assert.equal(fs.realpathSync.native(base), base);
    fs.rmSync(base, { recursive: true });
  });
  return { base, check: noop, runTests: noop };
}

async function seed(base, v = oldVersion, extra = []) {
  const data = new Map([
    ["index.html", Buffer.from("PDC Quiz")], ["sw.js", Buffer.from("// fixture")],
    ["static/app.js", Buffer.from("// application")],
    ["manifest.json", Buffer.from(JSON.stringify({ name: "PDC Quiz", version: v }))], ...extra
  ]);
  const archive = await pack(data, v);
  const name = filename(v);
  put(base, folder + "/" + name, archive);
  put(base, folder + "/" + name + ".sha256", checksum(archive, name));
  return archive;
}

function untouched(base, bytes) {
  assert.ok(read(base, old).equals(bytes));
  assert.ok(read(base, old + ".sha256").equals(checksum(bytes, filename(oldVersion))));
  assert.equal(fs.existsSync(inside(base, current)), false);
  assert.equal(fs.existsSync(inside(base, current + ".sha256")), false);
  assert.deepEqual(fs.readdirSync(inside(base, ".artifacts")), []);
}

test("Only browser files, usage guide and license notices reach the local web server or ZIP", async () => {
  const files = site();
  assert.equal(filename(version), "PDC Quiz " + version + " Web.zip");
  const privacy = files.get("privacy.html").toString();
  assert.match(privacy, /<h1>Quyền riêng tư<\/h1>/);
  assert.doesNotMatch(privacy, /<(script|iframe|form)\b/i);
  assert.equal(files.get("index.html").toString().split('href="./privacy.html"').length, 3);
  const src = files.get("GUIDE.md").toString().match(/<img src="([^"]+)"/)[1];
  assert.ok(files.has(decodeURIComponent(src)));
  const { icons } = require("../tools/branding.cjs");
  for (const key of files.keys()) {
    if (icons.includes(key)) continue;
    assert.match(key, /^(?:index\.html|privacy\.html|manifest\.json|sw\.js|GUIDE\.md|vendor\/(?:[a-z.]+\.js|NOTICE\.txt)|static\/(?:styles\/[a-z]+\.css|(?:app|appearance)\.js)|assets\/[a-z-]+\.svg)$/);
  }
  const s = await serve(files);
  try {
    for (const file of files.keys()) {
      const res = await fetch(s.url + encodeURI(file));
      if (file.endsWith(".png")) assert.equal(res.headers.get("content-type"), "image/png");
      assert.ok(res.ok, file);
      assert.ok(Buffer.from(await res.arrayBuffer()).equals(files.get(file)));
    }
    assert.equal((await fetch(s.url + "assets/branding/%ZZ")).status, 400);
    assert.equal((await fetch(s.url + "assets/branding/PDC%2520Quiz.svg")).status, 404);
    for (const file of ["tools/release.cjs", ".git/config", "tests/pdcquiz.test.js", ".env", "src/core.js"]) {
      assert.equal((await fetch(s.url + file)).status, 404);
    }
  } finally {
    await s.close();
  }
});

test("Previous ZIP naming requires a matching marker, manifest and checksum", async t => {
  const { base } = sandbox(t);
  const JSZip = require("../vendor/jszip.min.js");
  for (const [v, product] of [["0.8.1", "PDCQuiz"], ["0.8.2", "PDC Quiz"]]) {
    const zip = new JSZip();
    for (const key of ["index.html", "sw.js", "static/app.js"]) zip.file(key, "fixture", { createFolders: false });
    zip.file("manifest.json", JSON.stringify({ name: product, version: v }));
    const bytes = await zip.generateAsync({ type: "nodebuffer", comment: "PDCQuiz web release / 1 / " + v });
    const name = "PDCQuiz-" + v + "-web.zip";
    put(base, folder + "/" + name, bytes);
    put(base, folder + "/" + name + ".sha256", checksum(bytes, name));
  }
  const { olderPackages } = require("../tools/package.cjs");
  assert.deepEqual((await olderPackages(base)).map(p => p.version), ["0.8.1"]);
});

test("A release retires only verified older web ZIPs after both smoke checks and is repeatable", async t => {
  const options = sandbox(t);
  const { base } = options;
  const bytes = await seed(base);
  await seed(base, "0.10.1");
  const unknown = await seed(base, "0.10.2", [["saves/keep.json", Buffer.from("{}")]]);
  const extra = [
    "releases/windows-x64/PDC Quiz 0.9.10 Windows x64.zip", "releases/mobile/quiz.ipa",
    "releases/source/PDC Quiz 0.9.10 Source.zip", "releases/web/Other 0.9.10 Web.zip",
    "releases/web/PDC Quiz 0.5.0 Web.zip", "releases/web/notes.txt", "UserData/history.json"
  ];
  for (const name of extra) put(base, name, "unrelated");
  put(base, "releases/web/PDC Quiz 0.5.0 Web.zip.sha256", "unverified");
  let checks = 0;
  const hash = await release({ ...options, check: files => {
    assert.ok(files.has("static/app.js"));
    assert.ok(read(base, old).equals(bytes));
    assert.equal(fs.existsSync(inside(base, current)), checks === 1);
    checks++;
  } });
  assert.equal(checks, 2);
  assert.ok(read(base, folder + "/" + filename("0.10.2")).equals(unknown));
  assert.equal(hash, sha256(read(base, current)));
  assert.equal(await release(options), hash);
  for (const archive of [old, folder + "/" + filename("0.10.1")]) {
    for (const suffix of ["", ".sha256"]) assert.equal(fs.existsSync(inside(base, archive + suffix)), false);
  }
  for (const name of extra) assert.equal(read(base, name).toString(), "unrelated");
  assert.deepEqual(fs.readdirSync(inside(base, ".artifacts")), []);
});

test("Build, tests, package, browser and post-deployment failures leave the last good pair intact", async t => {
  const options = sandbox(t);
  const bytes = await seed(options.base);
  const fail = () => { throw Error("Injected failure"); };
  let count = 0;
  for (const scenario of [
    { compile: fail }, { runTests: fail },
    { compile: () => { const result = site(); result.delete("manifest.json"); return result; } },
    { check: fail }, { check: () => { if (++count === 2) fail(); } }
  ]) {
    await assert.rejects(release({ ...options, ...scenario }));
    untouched(options.base, bytes);
  }
  assert.equal(count, 2);
  await assert.rejects(unpack(Buffer.from("not a ZIP"), site()));
});

test("The version reset never retires a different build named 4.20.0", async t => {
  if (version !== "1.0.0") return;
  const options = sandbox(t);
  const data = await seed(options.base, "4.20.0");
  await assert.rejects(release(options), /Newer release/);
  assert.ok(read(options.base,folder+"/"+filename("4.20.0")).equals(data));
});

test("Never overwrite an unknown or newer release, or another release lock", async t => {
  const options = sandbox(t);
  const { base } = options;
  put(base, current, "manual");
  await assert.rejects(release(options), /different bytes/);
  assert.equal(read(base, current).toString(), "manual");
  await seed(base, "99999.1.2");
  await assert.rejects(release(options), /Newer release/);
  put(base, ".artifacts/release.lock", "busy");
  await assert.rejects(release(options), { code: "EEXIST" });
  assert.equal(read(base, ".artifacts/release.lock").toString(), "busy");
});

test("Clean previews first and refuses modified or unrecognized content", t => {
  const { base } = sandbox(t);
  build(base);
  const list = clean(base);
  assert.ok(list.includes(".artifacts/web/index.html"));
  assert.ok(read(base, ".artifacts/web/index.html").length);
  assert.deepEqual(clean(base, true), list);
  assert.deepEqual(clean(base), []);
  build(base);
  fs.appendFileSync(inside(base, ".artifacts/web/index.html"), "changed");
  assert.throws(() => clean(base, true), /changed/);
  put(base, ".artifacts/web/private.json", "keep");
  assert.throws(() => clean(base, true));
  assert.equal(read(base, ".artifacts/web/private.json").toString(), "keep");
});

test("Release refuses directory links, including Windows junctions", async t => {
  const options = sandbox(t);
  const neighbor = sandbox(t).base;
  put(neighbor, "keep", "no changes");
  const link = inside(options.base, "releases");
  fs.symlinkSync(neighbor, link, process.platform === "win32" ? "junction" : "dir");
  try {
    await assert.rejects(release(options), /Refusing link/);
    assert.deepEqual(fs.readdirSync(neighbor), ["keep"]);
    assert.throws(() => inside(options.base, "../outside"));
  } finally {
    fs.unlinkSync(link);
  }
});

// Use inert files only. Never start an executable or touch an installed app.
test("Windows locked EXE stays untouched and a locked destination cannot replace a release", {
  skip: process.platform !== "win32", timeout: 30000
}, async t => {
  const options = sandbox(t);
  const { base } = options;
  const bytes = await seed(base);
  const exe = "releases/windows-x64/PDC Quiz.exe";
  put(base, exe, "inert fixture");
  put(base, current, "locked fixture");
  const command = [
    "$ErrorActionPreference='Stop'",
    "$exe=[IO.File]::Open($env:TEST_EXE,'Open','Read','None')",
    "$zip=[IO.File]::Open($env:TEST_ZIP,'Open','Read','None')",
    "[Console]::WriteLine('locked')",
    "try { [Console]::ReadLine() | Out-Null } finally { $zip.Dispose(); $exe.Dispose() }"
  ].join("\n");
  const child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", command], {
    windowsHide: true, env: { ...process.env, TEST_EXE: inside(base, exe), TEST_ZIP: inside(base, current) },
    stdio: ["pipe", "pipe", "inherit"]
  });
  const exit = once(child, "exit");
  try {
    const data = await Promise.race([once(child.stdout, "data"), exit.then(() => [])]);
    assert.match(String(data[0]), /locked/);
    assert.throws(() => read(base, exe));
    await assert.rejects(release(options), /busy|locked|denied|EPERM|EACCES/i);
    assert.ok(read(base, old).equals(bytes));
  } finally {
    child.stdin.end("\n");
    await exit;
  }
  assert.equal(read(base, exe).toString(), "inert fixture");
  assert.equal(read(base, current).toString(), "locked fixture");
  assert.ok(read(base, old).equals(bytes));
});
