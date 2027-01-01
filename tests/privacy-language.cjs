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
    const page = await browser.newPage({ reducedMotion: "reduce" });
    page.setDefaultTimeout(6000);
    await page.route("**/*", r => r.request().url().startsWith(host.url) ? r.continue() : r.abort());
    await page.goto(host.url);
    await page.evaluate(async () => { await libraryReady; await navigator.serviceWorker.ready; });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    const links = () => page.locator("a.privacy-link").evaluateAll(nodes => nodes.map(n => n.getAttribute("href")));
    assert.deepEqual(await links(), ["./privacy.html", "./privacy.html"]);
    await page.click("#btn-palette-toggle");
    await page.click("#appearance-panel #language-switch");
    await page.click("#appearance-done");
    await page.waitForSelector("#appearance-panel",{state:"hidden"});
    assert.deepEqual(await links(), ["./privacy.html#en", "./privacy.html#en"]);
    await page.context().setOffline(true);
    await page.goto(new URL((await links())[0], page.url()).href);
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      for (const heading of ["Privacy", "Quyền riêng tư"]) {
        assert.equal(await page.getByRole("heading", { level: 1 }).innerText(), heading);
        assert.equal(await page.getByRole("heading", { level: 2 }).count(), 8);
        assert.equal(await page.locator("script,iframe,form").count(), 0);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        await page.getByRole("link", { name: heading === "Privacy" ? "Tiếng Việt" : "English" }).click();
      }
    }
    await page.getByRole("link", { name: "Back to library" }).click();
    await page.waitForSelector("html[lang=en] #btn-palette-toggle");
    console.log("Privacy OK · VI/EN links, 8 sections, script-free, offline, 320/390/1280 px");
  } finally {
    await browser?.close();
    await host.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
