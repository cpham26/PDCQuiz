"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { root, read, inside } = require("./paths.cjs");
const { version } = require("../package.json");
const semver = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
assert.match(version, semver);

// Classic scripts also work when index.html is opened via file://.
// Keep one load order for local development, the ZIP and Node tests.
const scripts = [
  "locale", "core", "sync-schema", "catalog", "access", "cloud", "storage", "parser", "creator", "ai", "import", "runner", "recovery", "results", "export",
  "platform", "optics", "motion", "app", "review", "generator", "interactions", "share", "guide", "chat-files", "chat-history", "chat-intents", "chat-language", "chat-actions", "chat-controls", "chat", "office"
].map(name => "src/" + name + ".js");
const styles = ["base", "glass", "creator", "runner", "dialogs", "appearance", "workspace", "material", "office"]
  .map(name => "src/styles/" + name + ".css");
const { icons } = require("./branding.cjs");
const shared = [
  "manifest.json", "privacy.html", ...icons, "assets/study-landscape.svg",
  "assets/empty-library.svg", "vendor/jszip.min.js", "vendor/pdf.min.js", "vendor/pdf.worker.min.js"
];
const text = name => read(root, name).toString("utf8").replace(/\r\n/g, "\n");
const bundle = () => scripts.map(text).join("\n");
const versioned = name => name + "?v=" + version;
const shipped = name => name.replace(/^src\//, "static/");
const scriptTag = name => '  <script src="' + versioned(name) + '"></script>';

function block(input, start, end, content) {
  const first = input.indexOf(start);
  const last = input.indexOf(end, first + start.length);
  if (first < 0 || last < 0) throw Error("Missing markers for " + start);
  return input.slice(0, first + start.length) + "\n" + content + "\n" + input.slice(last);
}

function runtime(packed) {
  const main = packed ? ["static/app.js"] : scripts;
  const styleFiles = packed ? styles.map(shipped) : styles;
  const early = packed ? "static/appearance.js" : "src/appearance.js";
  const manifest = JSON.parse(text("manifest.json"));
  manifest.version = version;
  const html = block(text("index.html"), "  <!-- scripts:start -->", "  <!-- scripts:end -->",
    main.map(scriptTag).join("\n"))
    .replace(/(name="application-version" content=")[^"]+"/, '$1' + version + '"')
    .replace(/((?:src|href)=")src\/([^"?]+)\?v=[^"]+"/g, (_, attr, name) =>
      attr + versioned((packed ? "static/" : "src/") + name) + '"');
  const precache = ["./", "./index.html",
    ...[early, ...styleFiles, ...main].map(name => "./" + versioned(name)),
    ...shared.map(name => "./" + encodeURI(name))];
  const sw = block(text("sw.js"), "// precache:start", "// precache:end",
    'const CACHE_NAME = CACHE_PREFIX + "v' + version + '";\n' +
    "const ASSETS_TO_CACHE = " + JSON.stringify(precache, null, 2) + ";");
  return {
    "index.html": html,
    "sw.js": sw,
    "manifest.json": JSON.stringify(manifest, null, 2) + "\n"
  };
}

function sync(write = false) {
  const targets = runtime(false);
  targets["README.md"] = text("README.md").replace(/^# PDC Quiz v[\d.]+/m, "# PDC Quiz v" + version);
  for (const [name, body] of Object.entries(targets)) {
    if (body === text(name)) continue;
    if (!write) throw Error(name + " is stale. Run npm run sync.");
    fs.writeFileSync(inside(root, name), body);
  }
  assert.ok(targets["index.html"].includes('name="application-version" content="' + version + '"'));
  assert.ok(targets["README.md"].startsWith("# PDC Quiz v" + version + "\n"));
  const lock = JSON.parse(text("package-lock.json"));
  assert.equal(lock.version, version, "Run npm install --package-lock-only");
  assert.equal(lock.packages[""].version, version);
}

// Only browser assets and end-user documentation can enter a web release.
function site(packed = true) {
  sync();
  const files = new Map();
  for (const [name, contents] of Object.entries(runtime(packed))) files.set(name, Buffer.from(contents));
  for (const name of shared) if (!files.has(name)) files.set(name, read(root, name));
  for (const name of [...styles, "src/appearance.js"]) files.set(packed ? shipped(name) : name, read(root, name));
  if (packed) {
    files.set("static/app.js", Buffer.from(bundle()));
    const guide = text("docs/usage.md").replace('src="../assets/', 'src="assets/');
    files.set("GUIDE.md", Buffer.from(guide));
    files.set("vendor/NOTICE.txt", read(root, "vendor/NOTICE.txt"));
  } else {
    for (const name of scripts) files.set(name, read(root, name));
  }
  verify(files, packed);
  return files;
}

function verify(files, packed = true) {
  const html = files.get("index.html").toString();
  const manifest = JSON.parse(files.get("manifest.json"));
  assert.equal(manifest.version, version);
  assert.equal(manifest.name, "PDC Quiz");
  assert.equal(manifest.short_name, manifest.name);
  assert.equal(manifest.start_url, "./index.html");
  const references = [];
  function local(raw, base = "index.html") {
    const url = new URL(raw, "https://localhost/pdcquiz/" + base);
    if (url.origin !== "https://localhost") return;
    assert.ok(url.pathname.startsWith("/pdcquiz/"), "Expected relative path: " + raw);
    const name = decodeURIComponent(url.pathname.slice("/pdcquiz/".length)) || "index.html";
    assert.ok(files.has(name), "Missing " + name + " referenced by " + base);
    references.push(encodeURI(name) + url.search);
  }
  local(manifest.start_url, "manifest.json");
  for (const icon of manifest.icons) local(icon.src, "manifest.json");
  for (const [, ref] of html.matchAll(/\b(?:src|href)="([^"]+)"/g)) local(ref);
  for (const [name, contents] of files) {
    assert.ok(contents.length, "Empty file: " + name);
    if (name.endsWith(".css")) {
      for (const [, ref] of contents.toString().matchAll(/url\(\s*["']?([^"')\s]+)["']?\s*\)/g)) local(ref, name);
    }
    if (name.endsWith(".js") && !name.startsWith("vendor/")) new vm.Script(contents.toString(), { filename: name });
  }
  const worker = files.get("sw.js").toString();
  const precache = JSON.parse(worker.match(/const ASSETS_TO_CACHE = (\[[\s\S]*?\]);/)[1]);
  for (const name of references) assert.ok(precache.includes("./" + name), "Uncached reference: " + name);
  assert.ok(precache.includes("./"));
  const cached = new Set(precache.map(p => decodeURIComponent(p.slice(2).split("?")[0])).filter(Boolean));
  assert.deepEqual(cached, new Set([...files.keys()].filter(k => !["sw.js", "GUIDE.md", "vendor/NOTICE.txt"].includes(k))));
  const actualOrder = [...html.matchAll(/<script src="((?:src|static)\/[^"]+)"><\/script>/g)].map(m => m[1]);
  assert.deepEqual(actualOrder, (packed ? ["static/appearance.js", "static/app.js"] : ["src/appearance.js", ...scripts]).map(versioned));
}

if (require.main === module) {
  sync(process.argv.includes("--write"));
  site(false);
  console.log("PDC Quiz " + version + " · HTML, manifest, scripts and cache verified");
}

module.exports = { version, semver, bundle, sync, site, verify };
