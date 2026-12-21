"use strict";

const assert = require("node:assert/strict");

// Keep the optical workloads separate from large-library and exam measurements.
async function measureGlass(page, url, data, stats) {
  async function measure(action) {
    const before = await stats();
    const detail = await page.evaluate(async action => {
      const nav = document.querySelector(".site-nav");
      const marker = nav.querySelector(".selection");
      const buttons = nav.querySelectorAll("button");
      const menu = document.querySelector('[aria-controls="library-menu"]');
      const control = document.querySelector("#btn-open-create");
      const rect = control.getBoundingClientRect();
      const select = index => buttons.forEach((button, i) => {
        if (i === index) button.setAttribute("aria-current", "page");
        else button.removeAttribute("aria-current");
      });
      const send = (type, x, y) => control.dispatchEvent(new PointerEvent(type, {
        bubbles: true, isPrimary: true, pointerId: 1, pointerType: "mouse", button: 0,
        clientX: rect.x + x, clientY: rect.y + y
      }));
      const times = [], js = [];
      const next = () => new Promise(resolve => requestAnimationFrame(t => {
        times.push(t);
        resolve(t);
      }));
      const duration = { light: 3100, nav: 3200, menu: 3500 }[action];
      let count = 0, missing = 0;
      const start = await next();
      let clock = start;
      while (clock - start < duration) {
        const tick = performance.now(), t = clock - start;
        if (action === "nav") {
          // Change targets mid-spring, without opening the destination dialogs.
          const step = Math.floor(t / 160);
          if (step >= count) {
            select([2, 1, 0, 1][step % 4]);
            count = step + 1;
          }
        } else if (action === "light") {
          if (!count) send("pointerover", 5, 4);
          const x = rect.width * (.5 + .47 * Math.sin(t / 183));
          send("pointermove", x, 5);
          if (count % 24 === 0) send("pointerdown", x, 5);
          if (count % 24 === 7) send("pointerup", x, 5);
          count++;
        } else if (t >= count * 280) {
          menu.click();
          count++;
        }
        js.push(performance.now() - tick);
        clock = await next();
        if (action === "nav" && (!marker.style.transform || marker.style.transform.includes("NaN"))) missing++;
      }
      if (action === "nav") select(0);
      if (action === "light") {
        send("pointerup", 5, 5);
        send("pointerout", -1, -1);
      }
      if (action === "menu" && menu.getAttribute("aria-expanded") === "true") menu.click();
      const sorted = times.slice(1).map((v, i) => v - times[i]).sort((a, b) => a - b);
      const quant = (a, ps) => ps.map(p => +a[Math.ceil(p * a.length) - 1].toFixed(2));
      return {
        frames: sorted.length, fps: +(1000 * sorted.length / (clock - start)).toFixed(1),
        interval: quant(sorted, [.5, .95, .99, 1]),
        late: [16.67, 25, 50].map(limit => sorted.filter(v => v > limit).length),
        js: quant(js.sort((a, b) => a - b), [.5, .95, 1]), count, missing
      };
    }, action);
    const after = await stats();
    const diff = key => Math.round((after[key] - before[key]) * 1000);
    assert.equal(detail.missing, 0);
    console.log(action, JSON.stringify({
      ...detail, task: diff("TaskDuration"), renderer: diff("renderer"), gpuProcess: diff("gpu"),
      layout: after.LayoutCount - before.LayoutCount
    }));
    await page.waitForTimeout(450);
  }

  await page.goto(url);
  await page.evaluate(() => libraryReady);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.evaluate(data => localStorage.setItem("pdcquiz_quizzes_v3", JSON.stringify(data)), data);
  await page.reload();
  await page.evaluate(() => libraryReady);
  await page.waitForSelector(".site-nav .selection");
  await page.waitForTimeout(450);
  for (const action of ["nav", "light", "menu"]) await measure(action);
  const idle = await page.evaluate(() => ({
    animations: document.getAnimations().length, maps: document.querySelectorAll("feImage").length,
    lights: document.querySelectorAll(".surface-light").length, quality: document.documentElement.dataset.glass
  }));
  console.log("settled", JSON.stringify(idle));
  assert.equal(idle.animations + idle.lights, 0);
}

module.exports = { measureGlass };
