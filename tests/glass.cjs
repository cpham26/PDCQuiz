"use strict";

const assert = require("node:assert/strict");

// Operate the real controls in the smoke test's disposable offline profile.
async function checkGlass(page) {
  await page.evaluate(() => {
    localStorage.setItem("pdcquiz_appearance_v1", JSON.stringify({ accent: "#a66236", transparency: 57 }));
    localStorage.setItem("pdcquiz_theme_v3", "light");
  });
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.reload();
  await page.evaluate(() => libraryReady);
  const nav = page.locator(".site-nav");
  const marker = nav.locator(".selection");
  await marker.waitFor();
  const level = await page.evaluate(() => document.documentElement.dataset.glass);
  assert.ok(["high", "balanced", "light"].includes(level));
  if (level !== "light") {
    await page.waitForFunction(() => getComputedStyle(document.querySelector(".site-nav .selection"))
      .backdropFilter.includes("pdc-lens"));
  }
  const getBox = b => b.boundingBox();
  const label = nav.locator("button").first();
  const bounds = await getBox(label);
  const at = await getBox(marker);
  const x = at.x + at.width - 9, y = at.y + at.height / 2;
  await page.mouse.move(x, y);
  if (level !== "light") {
    const light = nav.locator(".surface-light");
    await light.waitFor({state:"attached"});
    const size = await light.evaluate(el => [el.childElementCount, el.offsetHeight, getComputedStyle(el).pointerEvents]);
    assert.deepEqual(size, [0, 1, "none"], "One thin highlight, independent of pointer capture");
  }
  await page.mouse.down();
  await page.mouse.move(x + 9, y);
  const dragged = await getBox(marker);
  assert.ok(Math.abs(dragged.x + dragged.width / 2 - at.x - at.width / 2 - 9) < 1.1, "Drag follows the grab point");
  assert.deepEqual(await getBox(label), bounds, "Labels stay still");
  await page.mouse.move(x + 37, y);
  await page.mouse.move(x + 4, y);
  await page.mouse.up();
  await page.waitForFunction(() => {
    const group = document.querySelector(".site-nav");
    return Math.abs(group.querySelector(".selection").getBoundingClientRect().left -
      group.querySelector("button").getBoundingClientRect().left) < 1;
  });
  await page.mouse.move(3, 3);
  await page.waitForFunction(() => !document.querySelector(".surface-light"));
  // The initial implicit capture belongs to a child, then transfers to the rail.
  const session = await page.context().newCDPSession(page);
  try {
    await session.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
    const points = await page.locator(".library-layout button").evaluateAll(buttons => buttons.map(btn => {
      const rect = btn.getBoundingClientRect();
      return { x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2) };
    }));
    const touch = (type, index) => session.send("Input.dispatchTouchEvent", {
      type, touchPoints: index == null ? [] : [points[index]]
    });
    await page.locator('[data-layout="grid"]').click();
    await touch("touchStart", 0);
    for (const index of [1, 0, 1]) await touch("touchMove", index);
    await touch("touchEnd");
    assert.equal(await page.locator('[data-layout="list"]').getAttribute("aria-pressed"), "true");
    await touch("touchStart", 1);
    await touch("touchMove", 0);
    await touch("touchCancel");
    assert.equal(await page.locator('[data-layout="list"]').getAttribute("aria-pressed"), "true");
  } finally {
    await session.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await session.detach();
  }
  await page.click("#btn-palette-toggle");
  const panel = page.locator("#appearance-panel");
  await panel.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
  await page.check("#solid-controls");
  assert.equal(await panel.evaluate(el => getComputedStyle(el).backdropFilter), "none");
  assert.equal(await marker.evaluate(el => getComputedStyle(el).backdropFilter), "none");
  await page.uncheck("#solid-controls");
  await page.check("#reduce-motion");
  await page.click('[data-mode-theme="dark"]');
  const stationary = await page.evaluate(() => {
    const b = document.querySelector('[data-mode-theme="dark"]');
    const lens = b.parentElement.querySelector(".selection");
    return Math.abs(b.getBoundingClientRect().left - lens.getBoundingClientRect().left) < 1;
  });
  assert.ok(stationary, "Reduced motion settles on the selected button immediately");
  await page.click('[data-mode-palette="mono"]');
  assert.equal(await panel.evaluate(el => getComputedStyle(el).getPropertyValue("--edge-spectrum").trim()), "transparent");
  await page.keyboard.press("Escape");
  await panel.waitFor({state: "hidden"});
  await page.emulateMedia({ forcedColors: "active" });
  await page.locator("html[data-system-solid]").waitFor({state: "attached"});
  assert.equal(await marker.evaluate(el => getComputedStyle(el).backdropFilter), "none");
  await page.emulateMedia({ forcedColors: "none" });
  await page.reload();
  await page.evaluate(() => libraryReady);
  assert.deepEqual(await page.evaluate(() => {
    const root = document.documentElement;
    return [root.dataset.theme, root.dataset.palette, root.hasAttribute("data-reduce-motion"),
      root.style.getPropertyValue("--glass-opacity")];
  }), ["dark", "mono", true, "43%"]);
  console.log("Glass OK · mouse, touch, reversal, cancellation, labels, solid, reduced motion, contrast, offline preferences");
}

module.exports = { checkGlass };
