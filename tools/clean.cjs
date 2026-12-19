"use strict";

const { root } = require("./paths.cjs");
const { clean } = require("./build.cjs");

const args = process.argv.slice(2);
if (args.length > 1 || args.some(arg => !["--apply", "--dry-run"].includes(arg))) {
  throw Error("Usage: npm run clean [-- --apply | --dry-run]");
}
const apply = args.includes("--apply");
const names = clean(root, apply);
console.log(apply ? "Removed" : "Preview (no changes)", names.length, "generated files");
for (const name of names) console.log("  " + name);
