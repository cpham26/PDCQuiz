"use strict";

const assert = require("node:assert/strict");

async function wordFixture(missing = 0, pictures = []) {
  const JSZip = require("../vendor/jszip.min.js");
  const zip = new JSZip();
  const paragraphs = [], relationships = [];
  const p = (text, drawing = "", style = "") => paragraphs.push(
    '<w:p><w:r>' + style + '<w:t xml:space="preserve">' + text + '</w:t>' + drawing + '</w:r></w:p>');
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
  for (let i = 1; i <= 94; i++) {
    p("Câu " + i + (i === 84 ? " (1.2đ) :" : ""), "", '<w:rPr><w:b/><w:color w:val="0000FF"/></w:rPr>');
    const illustrated = i % 5 < 2 || i === 84;
    const draw = illustrated ? '<w:drawing><a:blip r:embed="rId' + i + '"/></w:drawing>' : "";
    if (illustrated) {
      const path = "media/image" + i + ".png";
      relationships.push('<Relationship Id="rId' + i + '" Target="' + path + '"/>');
      zip.file("word/" + path, pictures[i] || png);
    }
    p("Hình số " + i + " có tên gì?", i % 2 ? draw : "");
    if (draw && i % 2 === 0) p("", draw);
    for (let j = 0; j < 4; j++) {
      const mark = i !== missing && i % 4 === j ? "X" : " ";
      p(" \u00a0 " + mark + "\u00a0  " + "ABCD"[j] + ". Lựa chọn " + (j + 1));
    }
  }
  zip.file("word/document.xml", "<w:document><w:body>" + paragraphs.join("") + "</w:body></w:document>");
  zip.file("word/_rels/document.xml.rels", "<Relationships>" + relationships.join("") + "</Relationships>");
  return zip.generateAsync({ type: "nodebuffer" });
}


async function checkWord(page) {
  // One distinct PNG per illustrated question, with enough data to exceed localStorage.
  const pictures = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 192;
    const ctx = canvas.getContext("2d");
    const output = {};
    for (let i = 1; i <= 94; i++) {
      if (i % 5 >= 2 && i !== 84) continue;
      const pixels = ctx.createImageData(192, 192);
      for (let j = 0; j < pixels.data.length; j += 65536) crypto.getRandomValues(pixels.data.subarray(j, j + 65536));
      ctx.putImageData(pixels, 0, 0);
      output[i] = canvas.toDataURL().split(",")[1];
    }
    return output;
  });
  const files = Object.fromEntries(Object.entries(pictures).map(([i, data]) => [i, Buffer.from(data, "base64")]));
  const imageHashes = Object.fromEntries(Object.entries(files).map(([i, bytes]) =>
    [i, require("node:crypto").createHash("sha256").update(bytes).digest("hex")]));
  const originalCount = await page.locator(".quiz-card").count();
  for (const missing of [84, 0]) {
    await page.click("#btn-hero-create");
    const buffer = await wordFixture(missing, files);
    await page.setInputFiles("#file-uploader", {
      name: "Kiemtra" + missing + ".docx",
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      buffer
    });
    await page.waitForFunction(() => !draftTask && document.querySelector("#smart-text-input").value.includes("Câu 94:"));
    const stats = await page.evaluate(() => {
      const result = parseRawQuestions(document.querySelector("#smart-text-input").value);
      return [result.questions.length, result.validCount, result.issues.map(issue => issue.number)];
    });
    assert.deepEqual(stats, [94, missing ? 93 : 94, missing ? [missing] : []]);
    if (missing) {
      await page.click("#btn-save-quiz");
      assert.equal(await page.locator("#view-creator.active").count(), 1);
      const field = page.locator("#smart-text-input");
      const text = await field.inputValue();
      const pos = text.indexOf("A. Lựa chọn 1", text.indexOf("Câu 84:"));
      assert.ok(pos > 0);
      await field.fill(text.slice(0,pos) + "*" + text.slice(pos));
    }
    await page.click("#btn-save-quiz");
    await page.waitForSelector("#view-dashboard.active");
    await page.reload();
    await page.evaluate(() => libraryReady);
    const result = await page.evaluate(async () => {
      const hashes = {};
      const questions = AppState.quizzes[0].questions;
      for (const [index, q] of questions.entries()) {
        if (q.image) {
          const bytes = Uint8Array.from(atob(q.image.split(",")[1]), ch => ch.charCodeAt(0));
          const hash = await crypto.subtle.digest("SHA-256", bytes);
          hashes[index + 1] = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2,"0")).join("");
        }
      }
      return { hashes, rows: questions.map(q => [q.text, q.options, q.correctIndex]) };
    });
    assert.deepEqual(result.hashes, imageHashes);
    assert.equal(result.rows.length, 94);
    result.rows.forEach((row, j) => assert.deepEqual(row, ["Hình số " + (j+1) + " có tên gì?",
      ["Lựa chọn 1","Lựa chọn 2","Lựa chọn 3","Lựa chọn 4"], (j+1)%4]));
    console.log("DOCX OK", buffer.length, "bytes", stats, "38 exact PNGs after reload");
  }
  assert.equal(await page.locator(".quiz-card").count(),originalCount+2);
}

module.exports = { checkWord, wordFixture };
