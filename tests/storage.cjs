"use strict";

const assert = require("node:assert/strict");

async function draft(page) {
  await page.click("#btn-open-create");
  await page.click('[data-tab="tab-manual-builder"]');
  await page.fill("#input-quiz-title","Đề ảnh lớn");
  return page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1280;
    const c = canvas.getContext("2d"), pixels = c.createImageData(1280,1280);
    for (let i = 0; i < pixels.data.length; i += 65536) crypto.getRandomValues(pixels.data.subarray(i,i+65536));
    c.putImageData(pixels,0,0);
    const image = canvas.toDataURL();
    manualQuestionsList = [{id:"large",text:"Chọn một",options:["A","B"],correctIndex:0,image}];
    renderManualQuestions();
    return image.length;
  });
}


async function checkStorage(page) {
  await page.reload();
  await page.evaluate(() => libraryReady);
  const context = page.context();
  const other = await context.newPage();
  await other.goto(page.url());
  await other.evaluate(() => libraryReady);
  const ids = p => p.evaluate(() => AppState.quizzes.map(q => q.id));
  const before = await ids(page);
  assert.ok(before.includes("smoke"));
  const length = await draft(page);
  assert.ok(length > 6000000);
  const digest = () => page.evaluate(async () => {
    const image = manualQuestionsList[0]?.image || AppState.quizzes[0].questions[0].image;
    return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(image))));
  });
  const original = await digest();
  await page.evaluate(() => {
    const button = document.getElementById("btn-save-quiz");
    button.addEventListener("click", () => saveCurrentQuiz(true), {once:true});
  });
  await page.click("#btn-save-quiz");
  await page.waitForSelector("#view-dashboard.active");
  const saved = await ids(page);
  assert.deepEqual(saved.slice(1), before);
  assert.equal(await other.evaluate(() => saveQuizzes([])), false, "Stale tab must not erase a newer revision");
  await other.close();
  const reopened = await context.newPage();
  await reopened.goto(page.url());
  await reopened.evaluate(() => libraryReady);
  assert.deepEqual(await ids(reopened), saved);
  await reopened.close();
  await page.reload();
  await page.evaluate(() => libraryReady);
  assert.deepEqual(await ids(page), saved);
  assert.deepEqual(await digest(), original);
  await page.locator('.quiz-card [data-mode="EXAM"]').first().click();
  await page.click("#btn-start-quiz-now");
  const img = page.locator("#question-image-box img").first();
  assert.equal(await img.evaluate(async el => { await el.decode(); return el.naturalWidth; }), 1280);
  const wrong = await page.evaluate(() => 1 - AppState.session.questions[0].correctIndex);
  await page.locator(".option-btn").nth(wrong).click();
  await page.click("#btn-finish-quiz");
  await page.click("#btn-confirm-submit");
  await page.waitForSelector("#view-result.active");
  await page.evaluate(() => vaultWrites);
  await page.reload();
  await page.evaluate(() => libraryReady);
  assert.ok(await page.evaluate(() => getMistakeVault().some(q => q.image === AppState.quizzes[0].questions[0].image)
    && getQuizHistory()[0].quizId === AppState.quizzes[0].id
    && getQuizHistory().some(h => h.score === 10)
    && !Object.values(localStorage).some(v => v.length > 5000000)));
  await draft(page);
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(...args) {
      if (this.name === "index") throw new DOMException("Test", "QuotaExceededError");
      return put.apply(this, args);
    };
  });
  await page.click("#btn-save-quiz");
  const dialog = page.locator("dialog.storage-warning");
  await dialog.waitFor();
  assert.match(await dialog.innerText(), /Không đủ dung lượng/);
  const download = page.waitForEvent("download");
  await dialog.locator("button").first().click();
  const file = await download;
  const json = JSON.parse(await require("node:fs/promises").readFile(await file.path(), "utf8"));
  await file.delete();
  assert.deepEqual(Array.from(require("node:crypto").createHash("sha256").update(json.questions[0].image).digest()), await digest());
  await dialog.locator("button").last().click();
  assert.equal(await page.inputValue("#input-quiz-title"),"Đề ảnh lớn");
  assert.deepEqual(await ids(page), saved);
  await page.reload();
  await page.evaluate(() => libraryReady);
  assert.deepEqual(await ids(page), saved);
  assert.deepEqual(await digest(), original);
  assert.ok(await page.evaluate(() => saveQuizzes([])));
  await page.evaluate(() => localStorage.setItem("pdcquiz_quizzes_v3",JSON.stringify([{id:"stale",questions:[]}])));
  await page.reload();
  await page.evaluate(() => libraryReady);
  assert.deepEqual(await ids(page), []);
  const blocked = await context.newPage();
  await blocked.addInitScript(() => {
    IDBFactory.prototype.open = () => { throw new DOMException("Test", "SecurityError"); };
  });
  await blocked.goto(page.url());
  await blocked.evaluate(() => libraryReady);
  await draft(blocked);
  await blocked.click("#btn-save-quiz");
  await blocked.waitForSelector("dialog.storage-warning");
  assert.match(await blocked.innerText("dialog.storage-warning"), /chặn lưu trữ/);
  await blocked.close();
  console.log("Storage OK", length, "characters · legacy, offline, images, conflict, abort, download, deletion, blocked");
}

module.exports = { checkStorage };
