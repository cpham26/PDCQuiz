"use strict";
const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");
const { site } = require("../tools/site.cjs");
const { serve } = require("../tools/serve.cjs");

(async () => {
  const host = await serve(site(true));
  let browser;
  try {
    browser = await chromium.launch({
      channel: process.env.PDC_BROWSER || "chrome",
      args: ["--disable-background-networking", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]
    });
    const page = await browser.newPage({viewport: {width: 320, height: 844}, reducedMotion: "reduce"});
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.setDefaultTimeout(10000);
    await page.route("**/*", r => r.request().url().startsWith(host.url) ? r.continue() : r.abort());
    await page.goto(host.url);
    await page.evaluate(async () => { await libraryReady; await navigator.serviceWorker.ready; });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.context().setOffline(true);

    const gear = page.locator("#btn-palette-toggle");
    const panel = page.locator("#appearance-panel");
    const opens = ["#sync-avatar", "#help-open", "#guide-open"];
    const focus = () => page.evaluate(() => document.activeElement.id);
    for (const [width, height, english] of [[320,844,false], [844,390,true], [1280,842,false]]) {
      await page.setViewportSize({width,height});
      assert.deepEqual(await page.locator(".site-nav button").evaluateAll(list => list.map(b => b.id)),
        ["btn-nav-library","btn-open-mistake-vault","btn-open-analytics","btn-palette-toggle"]);
      assert(await page.isVisible(".wordmark > span"));
      assert(await page.isVisible(".welcome-actions #btn-open-create"));
      await gear.press("Enter");
      if (english !== (await page.getAttribute("html","lang") === "en")) await page.click("#language-switch");
      assert.equal(await gear.getAttribute("aria-label"), english ? "Settings" : "Cài đặt");
      const buttons = panel.locator(".settings-group .btn:visible");
      assert(await buttons.count() >= 4);
      assert(await buttons.evaluateAll(list => list.every(b =>
        b.offsetWidth >= 44 && b.offsetHeight >= 44 && b.scrollWidth <= b.clientWidth + 1)));
      assert.equal(await gear.getAttribute("aria-current"), "page");
      assert.equal(await panel.locator(".settings-group").count(),4);
      assert(await panel.locator(".settings-scroll").evaluate(el => {
        const groups = [...el.querySelectorAll(".settings-group")].map(g=>g.getBoundingClientRect());
        return el.scrollWidth <= el.clientWidth + 1 && groups.every((g,i)=>!i ||
          (g.left === groups[0].left && g.top - groups[i-1].bottom === 16)) &&
          [...el.querySelectorAll(".appearance-row, .palette-modes button")].every(row=>row.scrollWidth<=row.clientWidth+1);
      }));
      const sound = page.locator("#btn-sound-toggle");
      assert.equal(await sound.getAttribute("aria-pressed"),"true");
      await sound.press("Space");
      assert.equal(await sound.getAttribute("aria-pressed"),"false");
      assert.equal(await page.textContent("#sound-toggle-value"), english ? "Off" : "Tắt");
      await page.keyboard.press("Escape");
      await panel.waitFor({state:"hidden"});
      assert.equal(await focus(), "btn-palette-toggle");
      await page.keyboard.press("s");
      assert.equal(await sound.getAttribute("aria-pressed"),"true");
      for (const selector of opens) {
        await gear.click();
        await page.click(selector);
        const destination = selector === "#guide-open" ? "guide-panel" : "sync-panel";
        await page.waitForSelector("#"+destination+"[open]");
        assert.deepEqual(await page.locator("dialog[open]").evaluateAll(list => list.map(d => d.id)), [destination]);
        await page.keyboard.press("Escape");
        await page.waitForSelector("#"+destination,{state:"hidden"});
        assert.equal(await focus(), "btn-palette-toggle");
      }
      await gear.click();
      await page.click("#appearance-done");
      await panel.waitFor({state:"hidden"});
      console.log("Settings OK",width,height,english?"EN":"VI");
    }
    await gear.click();
    if (await page.evaluate(() => document.fullscreenEnabled)) {
      await page.click("#btn-fullscreen");
      await page.waitForFunction(() => !!document.fullscreenElement);
      await page.waitForSelector('#btn-fullscreen[aria-label="Thoát toàn màn hình"]');
      assert.equal(await page.textContent("#btn-fullscreen"),"Thoát toàn màn hình");
      await page.click("#btn-fullscreen");
      await page.waitForFunction(() => !document.fullscreenElement);
      await page.waitForSelector('#btn-fullscreen[aria-label="Toàn màn hình"]');
      assert.equal(await page.textContent("#btn-fullscreen"),"Toàn màn hình");
      console.log("Full screen OK");
    }
    await page.mouse.click(1,1);
    assert(await panel.isVisible());
    await page.click("#btn-nav-library");
    await panel.waitFor({state:"hidden"});
    await page.emulateMedia({reducedMotion:"no-preference"});
    for(let i=0; i<3; i++) {
      await gear.click();
      await page.click("#guide-open");
      await page.click("#guide-close");
      assert.equal(await focus(), "btn-palette-toggle");
    }
    await page.click("#btn-open-create");
    await page.waitForSelector("#view-creator.active");
    assert(await page.isHidden(".site-nav"));
    assert(await gear.isVisible());
    const input=page.locator("#smart-text-input");
    await input.evaluate(el=>{ el.value="Draft text"; el.dispatchEvent(new Event("input",{bubbles:true})); });
    await gear.click();
    assert(await page.isHidden("#view-creator"));
    assert.equal(await page.locator("dialog[open]").count(),0);
    await page.keyboard.press("Escape");
    await panel.waitFor({state:"hidden"});
    assert.equal(await focus(), "btn-palette-toggle");
    assert(await page.isVisible("#view-creator"));
    assert.equal(await input.inputValue(),"Draft text");
    page.once("dialog",dialog=>dialog.accept());
    await page.click("#btn-back-from-creator");
    await page.waitForSelector("#view-dashboard.active");
    assert(await page.isVisible(".site-nav"));
    assert.deepEqual(errors,[]);
  } finally {
    await browser?.close();
    await host.close();
  }
})().catch(error=>{console.error(error); process.exitCode=1;});
