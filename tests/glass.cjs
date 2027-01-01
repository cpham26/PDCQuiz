"use strict";

const assert = require("node:assert/strict");

// The same navigation serves an offline library and a signed-in session.
async function checkFloatingBar(page) {
  for (const width of [320, 390, 768, 960, 961, 1440]) {
    await page.setViewportSize({width, height: 800});
    await page.evaluate(async width => {
      const one = s => document.querySelector(s);
      const rect = s => one(s).getBoundingClientRect();
      const check = (ok, what) => { if (!ok) throw Error(what + " at " + width + "px"); };
      const next = () => new Promise(requestAnimationFrame);
      await document.fonts.ready;
      await next();
      await next();
      const bar = rect(".topbar"), nav = rect(".site-nav");
      const name = rect(".wordmark > span"), tools = rect(".top-actions");
      const selected = rect(".site-nav .chosen"), lens = rect(".site-nav .selection");
      check(name.width > 0 && name.right <= tools.left, "Wordmark covered");
      check(Math.abs((nav.left + nav.right - bar.left - bar.right) / 2) < 1, "Uncentered rail");
      check(width <= 960 ? nav.top >= tools.bottom : nav.left > name.right && nav.right < tools.left, "Overlapping navigation");
      check(Math.abs(lens.left - selected.left) < 1 && Math.abs(lens.top - selected.top) < 1, "Lens detached");
      check(one(".top-actions").childElementCount === 0 && one(".site-nav > #btn-palette-toggle:last-of-type"), "Settings must end the rail");
      check(rect("#btn-palette-toggle").width >= (width <= 560 ? 44 : 38), "Small Settings button");
      check(one(".welcome-actions > #btn-open-create") && rect("#btn-open-create").width > 0, "Missing Create quiz");
      check(one(".quiz-art").naturalWidth > 0, "Missing offline illustration");
      check(one(".app-container").scrollWidth <= one(".app-container").clientWidth + 1, "Content extends past page");
      for (const group of [".top-actions", ".site-nav", ".welcome-actions", ".quiz-card .study-actions"]) {
        const buttons = [...document.querySelectorAll(group + " > button")].filter(b => b.offsetWidth);
        check(new Set(buttons.map(b => b.offsetHeight)).size <= 1, "Unequal controls in " + group);
        for (const button of buttons) {
          const box = button.getBoundingClientRect();
          check(box.left >= 0 && box.right <= innerWidth, "Control outside viewport");
          if (width <= 560) check(box.width >= 44 && box.height >= 44, "Small touch target");
          if (!button.textContent.trim()) check(button.title && button.ariaLabel, "Missing icon label");
        }
      }
      const card = one(".quiz-card");
      if (card) check(getComputedStyle(card).backdropFilter === "none", "Live filter per card");
    },width);
  }
  console.log("Floating bar OK · 320/390/768/960/961/1440, labels, targets, lens, offline scene");
}

async function checkMenuPlacement(page) {
  // On a short screen both triggers start below the fold. Focusing scrolls synchronously,
  // but the browser delivers the scroll event after the click in the same task.
  await page.setViewportSize({ width: 390, height: 300 });
  const frames = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  for (const id of ["library-menu", "quiz-menu"]) {
    const button = page.locator('[aria-controls="' + id + '"]').first();
    const menu = page.locator("#" + id);
    const assertOpen = async () => {
      await frames();
      assert.equal(await button.getAttribute("aria-expanded"), "true", id);
      assert.ok(await menu.evaluate(m => !m.hidden && !m.inert && m.contains(document.activeElement)), id);
    };
    const assertClosed = async () => {
      await menu.waitFor({state: "hidden"});
      assert.equal(await button.getAttribute("aria-expanded"), "false");
      assert.ok(await button.evaluate(b => b === document.activeElement), id + " returns focus");
    };
    await page.evaluate(() => { document.activeElement.blur(); scrollTo(0, 0); });
    await frames();
    assert.ok(await button.evaluate(b => {
      const y = scrollY;
      b.focus();
      b.click();
      return scrollY !== y;
    }), id + " should have scrolled into view");
    await assertOpen();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Escape");
    await assertClosed();

    // Reverse an opening and deliver a late resize to the newly opened menu.
    await button.evaluate(b => {
      b.click();
      b.click();
      b.click();
      window.dispatchEvent(new Event("resize"));
    });
    await assertOpen();
    await page.evaluate(() => scrollBy(0, -24));
    await assertClosed();
    await page.keyboard.press("Enter");
    await assertOpen();
    await page.setViewportSize({width: 390, height: 320});
    await assertClosed();
    await page.keyboard.press("Enter");
    await assertOpen();
    await page.evaluate(() => document.body.click());
    await assertClosed();
    await page.setViewportSize({width: 390, height: 300});
  }
  await page.evaluate(() => scrollTo(0, 0));
  console.log("Menu placement OK · focus scroll, late resize, reversal, Escape, outside click, real scroll and resize");
}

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
  await checkMenuPlacement(page);
  await checkFloatingBar(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  const libraryButton = page.locator('[aria-controls="library-menu"]');
  const libraryMenu = page.locator("#library-menu");
  await libraryButton.focus();
  await page.keyboard.press("Enter");
  await libraryMenu.waitFor({ state: "visible" });
  const surface = await libraryMenu.evaluate(menu => {
    const css = getComputedStyle(menu);
    const ctx = document.createElement("canvas").getContext("2d");
    ctx.fillStyle = css.backgroundColor;
    ctx.fillRect(0, 0, 1, 1);
    return { blur: css.backdropFilter, alpha: ctx.getImageData(0, 0, 1, 1).data[3],
      focused: menu.contains(document.activeElement) };
  });
  assert.equal(surface.blur, "none");
  assert.ok(surface.alpha >= 247 && surface.focused, "Library menu must stay legible and receive focus");
  await page.keyboard.press("Escape");
  await libraryMenu.waitFor({ state: "hidden" });
  assert.equal(await libraryButton.getAttribute("aria-expanded"), "false");
  assert.ok(await libraryButton.evaluate(button => button === document.activeElement));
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
  const row = page.locator(".as-list .quiz-card[data-id]").first();
  const heights = await row.locator("button").evaluateAll(items => items.map(el => el.offsetHeight));
  assert.ok(heights.length >= 6 && heights.every(height => height === 42), "Even list actions");
  await page.click("#btn-palette-toggle");
  const panel = page.locator("#appearance-panel");
  await panel.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
  await page.check("#solid-controls");
  assert.equal(await panel.evaluate(el => getComputedStyle(el).backdropFilter), "none");
  assert.equal(await marker.evaluate(el => getComputedStyle(el).backdropFilter), "none");
  assert.ok(await page.evaluate(() => {
    const ctx = document.createElement("canvas").getContext("2d");
    return [".site-nav", ".search-field", ".quiz-card", ".settings-group", "#appearance-panel", "#library-menu"].every(selector => {
      const el = document.querySelector(selector);
      if (!el) return selector === ".quiz-card";
      const style = getComputedStyle(el);
      ctx.clearRect(0,0,1,1);
      ctx.fillStyle = style.backgroundColor;
      ctx.fillRect(0,0,1,1);
      return style.backdropFilter === "none" && ctx.getImageData(0,0,1,1).data[3] === 255;
    });
  }), "Solid surfaces must remain opaque");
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
