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
  await checkStyledWord(page);
}

// A paragraph per option, with punctuation and words that also look like labels.
async function styledFixture(count = 402, missing = 0, pictures = {}) {
  const JSZip = require("../vendor/jszip.min.js");
  const zip = new JSZip();
  const paragraphs = [], relationships = [], expected = [];
  const escape = s => s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
  function p(style, text, drawing = "") {
    const runs = [text.slice(0,1),text.slice(1)].map(s =>
      '<w:r><w:t xml:space="preserve">' + escape(s).replaceAll("\n","</w:t><w:br/><w:t>") + '</w:t></w:r>').join("");
    paragraphs.push('<w:p><w:pPr><w:pStyle w:val="'+style+'"/></w:pPr>'+runs+drawing+'</w:p>');
  }
  p("Title","Bộ câu hỏi minh họa");
  const samples = ["A. B. Carter", "Save As / Ctrl + A", "1. Open & Close", "12/03/2028", "A file in C:/tmp", "B. C. D.", "10:30", "x * y = ?", "Key: D", "Click File > Open", "Select All", "A + B", "*.txt", "SELECT *", "105h.", "Mẫu C.", "6 cụm (A, B, C, D).", "b/ Mở", "Ký hiệu ,", "Ký hiệu :", "10h", "Bắt đầu\nA: Nhóm nhỏ"];
  for (let n=1;n<=count;n++) {
    if ([1,135,269].includes(n)) p("Heading1","Phần "+(1+Math.floor((n-1)/134)));
    let text = "Chọn mục "+n+" trong "+samples[(n+4)%samples.length]+"?";
    if(n===8) text+="\n1. Xem\n2. Đánh số\n3. Chuyển bước";
    if(n===13) text+="\nA: Trái\nB: Phải\nC: Ghép cặp";
    p("Cauhoi","Câu "+n+": "+text);
    if(n%17===0) {
      const detail="Chú ý "+n+" — A. B. dùng lúc 11h.";
      p("Chuthich",detail);
      text+="\n"+detail;
    }
    const illustrated = n<=368 && n%2===0;
    if (illustrated) {
      const target="media/draw"+n+".png";
      const id="rId"+n;
      relationships.push('<Relationship Id="'+id+'" Target="'+target+'"/>');
      zip.file("word/"+target,pictures[n] || Buffer.from("test-image-"+n));
      p("Anhminhhoa","",'<w:r><w:drawing><a:blip r:embed="'+id+'"/></w:drawing></w:r>');
    }
    const size=n<=3?5:n<=5?2:4;
    const correctIndex=n===missing ? -1 : n===3 ? 4 : n%size;
    const options=[];
    for(let i=0;i<size;i++) {
      const value=samples[(n*3+i)%samples.length];
      options.push(value);
      const good=correctIndex===i;
      p(good?"Dapandung":"Phuongan",(good?"*":"")+"ABCDE"[i]+". "+value);
    }
    const explanation=n%7===0?"Ghi chú "+n+" • A. B. • Key: C":"";
    if(explanation) p("Chuthich",explanation);
    expected.push({text,options,correctIndex,explanation,illustrated,section:"Phần "+(1+Math.floor((n-1)/134))});
  }
  zip.file("word/document.xml","<w:document><w:body>"+paragraphs.join("")+"</w:body></w:document>");
  zip.file("word/_rels/document.xml.rels","<Relationships>"+relationships.join("")+"</Relationships>");
  return {buffer:await zip.generateAsync({type:"nodebuffer"}),expected};
}

async function checkStyledWord(page) {
  const pngs = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 2;
    const ctx = canvas.getContext("2d"), pngs = {};
    for (let n=2;n<=368;n+=2) {
      ctx.fillStyle = "rgb("+n%256+","+Math.floor(n/256)+",68)";
      ctx.fillRect(0,0,2,2);
      pngs[n] = canvas.toDataURL();
    }
    return pngs;
  });
  const pictures = Object.fromEntries(Object.entries(pngs).map(([key,value])=>[key,Buffer.from(value.split(",")[1],"base64")]));
  const {buffer,expected} = await styledFixture(402,0,pictures);
  await page.click("#btn-hero-create");
  await page.setInputFiles("#file-uploader", {
    name:"Kiem-tra-doan.docx", mimeType:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",buffer
  });
  await page.waitForFunction(()=>!draftTask && document.querySelector("#smart-text-input").value.includes("Câu 402:"));
  assert.equal(await page.innerText("#parse-stat-total"),"402");
  assert.equal(await page.innerText("#parse-stat-valid"),"402");
  assert.equal(await page.inputValue("#input-quiz-title"),"Bộ câu hỏi minh họa");
  const draft = await page.inputValue("#smart-text-input");
  assert.equal(draft.match(/^\*[A-E]\./gm).length,402);
  await page.click("#btn-save-quiz");
  await page.waitForSelector("#view-dashboard.active");
  await page.reload();
  await page.evaluate(()=>libraryReady);
  const rows = await page.evaluate(()=>AppState.quizzes[0].questions.map(q=>({
    text:q.text,options:q.options,correctIndex:q.correctIndex,explanation:q.explanation,section:q.section,images:q.images
  })));
  assert.equal(rows.length,402);
  assert.equal(rows.reduce((sum,row)=>sum+row.options.length,0),1607);
  assert.equal(rows.reduce((sum,row)=>sum+row.images.length,0),184);
  for (const [i,{illustrated,...question}] of expected.entries()) {
    assert.deepEqual(rows[i],{...question,images:illustrated?[pngs[i+1]]:[]},"Word paragraph "+(i+1));
  }
  console.log("Styled DOCX OK · 402 questions, 1607 options, 402 answers and 184 PNGs after save and reload");
}

module.exports = { checkWord, wordFixture, styledFixture };
