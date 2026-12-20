"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { root, inside, read } = require("./paths.cjs");

const prefix = "assets/branding/PDC Quiz";
const images = [
  { suffix: "", size: 1024 },
  { suffix: " 192", size: 192 },
  { suffix: " 512", size: 512 },
  { suffix: " Touch", size: 180, scale: 1 },
  { suffix: " Maskable", size: 512, scale: 0.84 }
];
const icons = [prefix + ".svg", prefix + " Mono.svg",
  ...images.filter(image => image.suffix).map(image => prefix + image.suffix + ".png")];

function mono(svg) {
  return svg.replace(/#[\da-f]{6}\b/gi, hex => {
    const [r, g, b] = Buffer.from(hex.slice(1), "hex");
    const value = Math.round(.2126 * r + .7152 * g + .0722 * b);
    return "#" + value.toString(16).padStart(2, "0").repeat(3);
  });
}

// A launcher supplies its own outline. Keep the maskable artwork inside the central circle.
function square(svg, scale) {
  const start = svg.indexOf('<g id="tile">');
  const cards = svg.indexOf('<g id="cards">');
  if (start < 0 || cards <= start) throw Error("Missing icon layers");
  const offset = 256 * (1 - scale);
  return svg.slice(0, start) + '<rect width="512" height="512" fill="url(#bronze)"/>' +
    svg.slice(cards).replace('<g id="cards">', '<g transform="translate(' + offset + ' ' + offset + ') scale(' + scale + ')">');
}

async function render() {
  const svg = read(root, prefix + ".svg").toString("utf8").replace(/\r\n/g, "\n");
  const { chromium } = require(require.resolve("playwright-core", { paths: [__dirname, path.dirname(process.execPath)] }));
  const browser = await chromium.launch({ channel: process.env.PDC_BROWSER || "chrome", headless: true });
  try {
    const page = await browser.newPage({ offline: true });
    const results = new Map([[prefix + " Mono.svg", mono(svg)]]);
    for (const { suffix, size, scale } of images) {
      const png = await page.evaluate(async ({ source, size }) => {
        const img = new Image();
        img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(source);
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        canvas.getContext("2d").drawImage(img, 0, 0, size, size);
        return canvas.toDataURL().split(",")[1];
      }, { source: scale ? square(svg, scale) : svg, size });
      results.set(prefix + suffix + ".png", Buffer.from(png, "base64"));
    }
    for (const [name, data] of results) fs.writeFileSync(inside(root, name), data);
    console.log("PDC Quiz · " + results.size + " icons");
  } finally {
    await browser.close();
  }
}

if (require.main === module) render().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

module.exports = { images, icons, mono, prefix };
