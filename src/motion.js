/* PDC motion and focus. Each moving surface owns a single, interruptible animation. */
const PdcUI = (() => {
  const root = document.documentElement;
  const frames = new WeakMap();
  const moving = new Set();
  const cardMotion = new Map();
  let pageAnimation, questionAnimation, questionOffset = 0, pendingCards;
  const stack = [];
  const segments = new Map();
  const focusable = 'button:enabled, a[href], input:enabled, select:enabled, textarea:enabled, [tabindex="0"]';
  const canMove = () => !root.matches("[data-reduce-motion], [data-system-reduce], [data-economy]") && !document.hidden;
  let timing, lastSource;
  let savedScroll = 0;

  function settle(panel, state) {
    if (frames.get(panel) !== state || !state.animation) return;
    const animation = state.animation;
    state.animation = null;
    animation.onfinish = null;
    moving.delete(panel);
    animation.cancel();
    if (state.close) {
      frames.delete(panel);
      state.close();
    }
  }

  function reveal(panel, source, close, geometry) {
    const previous = frames.get(panel);
    if (previous?.animation && previous.source === source && canMove()) {
      const animation = previous.animation;
      previous.close = close;
      if (animation.playState === "running") {
        if (close && !animation.currentTime) return settle(panel, previous);
        const speed = close ? -1.4 : 1;
        if (animation.playbackRate !== speed) animation.playbackRate = speed;
        return;
      }
      if ((animation.playbackRate < 0) === !!close) return settle(panel, previous);
    }
    if (previous?.animation) {
      previous.animation.onfinish = null;
      previous.animation.cancel();
      moving.delete(panel);
    }
    if (!canMove() || !panel.animate) {
      frames.delete(panel);
      return close?.();
    }

    const rect = geometry?.rect ?? panel.getBoundingClientRect();
    const origin = geometry?.origin ?? source?.getBoundingClientRect?.();
    const anchored = origin?.width && origin.bottom > 0 && origin.top < innerHeight;
    const w = Math.min(rect.width, anchored ? origin.width : rect.width * .92);
    const h = Math.min(rect.height, anchored ? origin.height : rect.height * .92);
    const x = anchored ? origin.left + origin.width / 2 - rect.left - w / 2 : (rect.width - w) / 2;
    const y = anchored ? origin.top + origin.height / 2 - rect.top - h / 2 : (rect.height - h) / 2 + 12;
    const left = Math.max(0, Math.min(x, rect.width - w));
    const top = Math.max(0, Math.min(y, rect.height - h));
    const menu = panel.matches(".action-sheet,dialog,.auto-advance-menu,.focus-ambient-popover");
    const from = {
      clipPath: `inset(${top}px ${rect.width - w - left}px ${rect.height - h - top}px ${left}px round 12px)`,
      transform: `translate3d(${x - left}px,${y - top}px,0)`,
      opacity: 0
    };
    // Leave room for the contact shadow before clearing the final clip.
    const to = { clipPath: "inset(-32px -32px -48px -32px round " + (geometry?.radius ?? getComputedStyle(panel).borderRadius) + ")",
      transform: "translate3d(0,0,0)", opacity: 1 };
    const animation = panel.animate([from, to], {
      duration: menu ? timing.menu : timing.dialog, easing: timing.ease, fill: "both"
    });
    const state = { source, animation, close };
    frames.set(panel, state);
    moving.add(panel);
    animation.onfinish = () => settle(panel, state);
    if (close) {
      animation.currentTime = animation.effect.getTiming().duration;
      animation.playbackRate = -1.4;
    }
  }

  function dismiss(panel, done = () => panel.close()) {
    reveal(panel, frames.get(panel)?.source, done);
  }

  // Damped spring. New targets change the force without resetting position or speed.
  function segment(group) {
    const buttons = Array.from(group.querySelectorAll(":scope > button"));
    if (!buttons.length) return;
    const shape = group.matches(".site-nav") ? "pill" : group.matches(".library-layout") ? "compact" : "rounded";
    const marker = document.createElement("i");
    marker.className = "selection";
    marker.setAttribute("aria-hidden", "true");
    group.append(marker);
    group.classList.add("segmented");
    let x, y, goal, row, width, targetWidth, basis, height, last = 0;
    let vx = 0, vy = 0, vw = 0, running = false;
    let pointer, nearest, start, grab, rail, centers, dragging = false;
    const paint = () => {
      const stretch = Math.min(.06, Math.abs(vx) / 20000);
      const ratio = width / basis;
      marker.style.transform = "translate3d(" + (x + (width - basis) / 2) +
        "px," + y + "px,0) scale(" + ratio * (1 + stretch) + "," + (1 - stretch * .48) + ")";
    };
    function stop() {
      PdcGlass.stop(advance);
      running = false;
      vx = vy = vw = 0;
    }
    function advance(now) {
      const elapsed = Math.min(48, Math.max(0, now - last));
      last = now;
      // Substeps keep the solution stable at irregular refresh rates.
      for (let ms = 0; ms < elapsed; ms += 4) {
        const dt = Math.min(4, elapsed - ms) / 1000;
        vx += (820 * (goal - x) - 44 * vx) * dt;
        vy += (820 * (row - y) - 44 * vy) * dt;
        vw += (820 * (targetWidth - width) - 44 * vw) * dt;
        x += vx * dt;
        y += vy * dt;
        width += vw * dt;
      }
      if (!canMove() || (Math.abs(goal - x) + Math.abs(row - y) + Math.abs(targetWidth - width) < .12 &&
          Math.abs(vx) + Math.abs(vy) + Math.abs(vw) < 5)) {
        x = goal;
        y = row;
        width = targetWidth;
        vx = vy = vw = 0;
        running = false;
      }
      paint();
      return running;
    }
    function track(instant = false) {
      const active = buttons.find(b => group.matches(".creator-tabs") ? b.classList.contains("active")
        : b.matches('[aria-pressed="true"], [aria-current="page"]')) || buttons[0];
      if (instant && pointer != null) {
        if (group.hasPointerCapture(pointer)) group.releasePointerCapture(pointer);
        pointer = undefined;
        dragging = false;
      }
      if (dragging) return;
      const newWidth = active.offsetWidth;
      if (!newWidth) {
        stop();
        x = undefined;
        return;
      }
      const next = active.offsetLeft, top = active.offsetTop, h = active.offsetHeight;
      const current = buttons.find(b => b.classList.contains("chosen"));
      if (current !== active) {
        current?.classList.remove("chosen");
        active.classList.add("chosen");
      }
      const jump = instant || x == null || !canMove();
      goal = next;
      row = top;
      targetWidth = newWidth;
      // Keep the nav lens and its SVG displacement field at a stable size while
      // switching tabs. paint() already scales to the animated width around
      // the center, including after a resize or a change of language.
      const refitWidth = shape !== "pill" || basis == null;
      if ((refitWidth && basis !== targetWidth) || height !== h) {
        basis = targetWidth;
        height = h;
        marker.style.width = basis + "px";
        marker.style.height = height + "px";
        PdcGlass.fit(marker, shape, basis, height);
        // Rebase the transform in this paint, before the next spring sample.
        if (!jump) paint();
      }
      if (jump) {
        stop();
        x = goal;
        y = row;
        width = targetWidth;
        paint();
      } else if (!running && (x !== goal || y !== row || width !== targetWidth)) {
        last = performance.now();
        running = true;
        PdcGlass.schedule(advance);
      }
    }
    segments.set(group, track);
    const creator = group.matches(".creator-tabs");
    const observer = new MutationObserver(() => track());
    const resize = new ResizeObserver(() => track(true));
    for (const button of buttons) {
      observer.observe(button, {attributes: true, attributeFilter: creator ? ["class"] : ["aria-pressed", "aria-current"]});
      resize.observe(button);
    }
    resize.observe(group);
    track(true);

    if (creator) {
      const sync = () => buttons.forEach(b => {
        const value = String(b.classList.contains("active"));
        if (b.getAttribute("aria-pressed") !== value) b.setAttribute("aria-pressed", value);
      });
      const state = new MutationObserver(sync);
      buttons.forEach(b => state.observe(b, {attributes: true, attributeFilter: ["class"]}));
      sync();
    }
    if (!group.matches(".palette-modes, .library-layout, .site-nav")) return;
    let suppressClick = false;
    group.addEventListener("click", e => {
      // The pointer release can also produce a native click after capture.
      // Keyboard and intentional .click() activation have detail zero.
      if (suppressClick && e.detail) {
        suppressClick = false;
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, true);
    group.addEventListener("pointerdown", e => {
      if (!e.isPrimary || e.button !== 0 || !e.target.closest("button")) return;
      suppressClick = false;
      pointer = e.pointerId;
      start = e.clientX;
      if (running) stop();
      rail = group.getBoundingClientRect();
      centers = buttons.map(b => b.offsetLeft + b.offsetWidth / 2);
      const offset = start - rail.left - x;
      grab = offset >= 0 && offset <= width ? offset : width / 2;
    });
    group.addEventListener("pointermove", e => {
      if (pointer !== e.pointerId || (!dragging && Math.abs(e.clientX - start) < 7)) return;
      if (!dragging) {
        suppressClick = true;
        group.setPointerCapture(pointer);
        dragging = true;
        stop();
      }
      const pos = e.clientX - rail.left;
      x = Math.max(4, Math.min(rail.width - width - 4, pos - grab));
      const center = shape === "pill" ? pos : x + width / 2;
      let best = 0;
      for (let i = 1; i < centers.length; i++) {
        if (Math.abs(centers[i] - center) < Math.abs(centers[best] - center)) best = i;
      }
      nearest = buttons[best];
      paint();
    });
    function end(e) {
      if (pointer !== e.pointerId) return;
      pointer = undefined;
      const commit = dragging && e.type === "pointerup" &&
        e.clientY >= rail.top - 24 && e.clientY <= rail.bottom + 24;
      dragging = false;
      if (commit && !nearest.classList.contains("chosen")) nearest.click();
      track();
    }
    group.addEventListener("pointerup", end);
    group.addEventListener("pointercancel", end);
    // Touch capture transfers from the pressed child to the rail on first drag.
    group.addEventListener("lostpointercapture", e => {
      if (e.target === group) end(e);
    });
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    window.addEventListener("keydown", e => {
      if (e.key !== "Escape" || pointer == null || !dragging) return;
      e.preventDefault();
      e.stopPropagation();
      end({pointerId:pointer});
    }, true);
    window.addEventListener("blur", () => {
      if (pointer != null) end({pointerId: pointer});
    });
  }

  const navDialogs = "#modal-mistake-vault, #modal-analytics";
  function navPanel() {
    const top = stack.at(-1);
    return top?.matches(navDialogs) && document.querySelector("#view-dashboard.active") ? top : null;
  }

  // The native dialog makes everything outside it inert. Keep the same
  // rail, drag handlers and focus targets available inside Settings.
  function syncNav() {
    const nav = document.querySelector(".site-nav");
    const settings = document.getElementById("appearance-panel");
    const actions = document.querySelector(".top-actions");
    const home = !!document.querySelector("#view-dashboard.active");
    const gear = document.getElementById("btn-palette-toggle");
    const active = home && settings.open;
    if (active && !settings.contains(nav)) settings.prepend(nav);
    if (!active && settings.contains(nav)) actions.before(nav);
    if (home !== nav.contains(gear)) {
      gear.classList.toggle("icon-control", !home);
      if (home) nav.insertBefore(gear, nav.querySelector(".selection"));
      else actions.append(gear);
    }
    const top = navPanel();
    nav.classList.toggle("over-panel", !!top || active);
    if (top) {
      top.querySelector(".modal-dialog").setAttribute("aria-owns", nav.id);
      nav.style.zIndex = +top.style.zIndex + 1;
    } else nav.style.removeProperty("z-index");
    const target = [...stack].reverse().find(m => m.id === "modal-mistake-vault" || m.id === "modal-analytics");
    const id = active ? gear.id : !target ? "btn-nav-library" : target.id.replace("modal-", "btn-open-");
    for (const button of nav.querySelectorAll("button")) {
      if (button.id === id) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    }
  }

  function closeSettings() {
    const panel = document.getElementById("appearance-panel");
    if (!panel.open) return;
    // Put the opener back before closing so the browser can restore focus
    // before a second dialog (account, assistant or help) takes it.
    const rail = panel.querySelector(".site-nav");
    if (rail) document.querySelector(".top-actions").before(rail);
    panel.close();
    document.getElementById("btn-palette-toggle").focus({preventScroll:true});
    syncNav();
  }

  function observeDialog(backdrop) {
    const panel = backdrop.querySelector(".modal-dialog");
    if (!panel) return;
    const title = panel.querySelector(".modal-title, h2, h3");
    if (title) {
      if (!title.id) title.id = backdrop.id + "-heading";
      panel.setAttribute("aria-labelledby", title.id);
    }
    panel.tabIndex = -1;
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    let opener;
    new MutationObserver(() => {
      const visible = backdrop.classList.contains("open");
      if (visible === stack.includes(backdrop)) return;
      if (visible) {
        stack.push(backdrop);
        opener = lastSource || document.activeElement;
        backdrop.classList.remove("closing");
        backdrop.inert = false;
        backdrop.style.zIndex = 600 + stack.length;
        reveal(panel, opener);
        if (!panel.contains(document.activeElement)) {
          (panel.querySelector("#btn-cancel-submit, #btn-cancel-delete, #ai-gen-topic") || panel).focus({ preventScroll: true });
        }
      } else {
        stack.splice(stack.indexOf(backdrop), 1);
        panel.removeAttribute("aria-owns");
        backdrop.inert = true;
        backdrop.classList.add("closing");
        dismiss(panel, () => backdrop.classList.remove("closing"));
        // Switching between the two panels may notify the new observer first.
        if (backdrop.matches(navDialogs) && document.querySelector("#modal-analytics.open, #modal-mistake-vault.open")) {
          syncNav();
          return;
        }
        if (backdrop.matches(navDialogs) && lastSource?.id === "btn-nav-library") opener = lastSource;
        if (opener?.isConnected && opener.offsetWidth && !opener.closest(".modal-backdrop:not(.open)")) {
          opener.focus({preventScroll: true});
        } else stack.at(-1)?.querySelector(".modal-dialog")?.focus({preventScroll: true});
      }
      syncNav();
    }).observe(backdrop, {attributes: true, attributeFilter: ["class"]});
    let outside = false;
    backdrop.addEventListener("pointerdown", e => { outside = e.target === backdrop; });
    backdrop.addEventListener("click", e => {
      if (e.target !== backdrop) return;
      e.stopImmediatePropagation();
      if (outside && backdrop.id !== "modal-survival-gameover") closeTop();
    }, true);
  }

  function closeTop() {
    const top = stack.at(-1);
    if (!top) return;
    const button = top.querySelector("#btn-cancel-submit, #btn-survival-quit, .modal-header button[id*='close'], .modal-footer button[id*='close']");
    if (button) button.click();
    else top.classList.remove("open");
  }

  function keydown(e) {
    if (document.querySelector("dialog[open], #image-zoom-overlay.open")) return;
    const top = stack.at(-1);
    if (!top) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeTop();
    } else if (e.key === "Tab") {
      const buttons = [...top.querySelectorAll(focusable)].filter(b => b.getClientRects().length);
      if (navPanel()) {
        buttons.push(...document.querySelectorAll(".site-nav button:enabled"));
        const at = buttons.indexOf(document.activeElement);
        e.preventDefault();
        buttons[at < 0 ? (e.shiftKey ? buttons.length - 1 : 0) :
          (at + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus({preventScroll:true});
        return;
      }
      const current = buttons.indexOf(document.activeElement);
      if (current < 0 || (e.shiftKey ? current === 0 : current === buttons.length - 1)) {
        e.preventDefault();
        buttons.at(e.shiftKey ? -1 : 0)?.focus();
      }
    }
  }

  function enter(view, previous, previousY) {
    if (previous?.id === "view-dashboard") savedScroll = previousY;
    const home = view.id === "view-dashboard";
    window.scrollTo(0, home ? savedScroll : 0);
    if (view === previous) return;
    pageAnimation?.cancel();
    questionAnimation?.cancel();
    if (canMove()) pageAnimation = view.animate(
      [{ opacity: .65, transform: "translateY(7px)" }, { opacity: 1, transform: "none" }],
      { duration: timing.page, easing: timing.ease }
    );
  }

  function question(index, previous) {
    if (previous === index || AppState.session.isFlashcard) return;
    const content = document.getElementById("standard-question-view");
    // Read the animated distance from the timeline without forcing layout of the new question.
    const progress = questionAnimation?.effect.getComputedTiming().progress;
    questionOffset = progress == null ? (index > previous ? 14 : -14) : questionOffset * (1 - progress);
    questionAnimation?.cancel();
    if (!canMove() || Math.abs(questionOffset) < .1) return;
    questionAnimation = content.animate([{ transform: "translateX(" + questionOffset + "px)" }, { transform: "none" }],
      { id: "question", easing: timing.ease, duration: timing.release });
  }

  function snapshot(container) {
    const positions = new Map();
    if (!canMove() || !container.offsetWidth) return positions;
    for (const card of container.children) {
      const box = card.getBoundingClientRect();
      if (box.top > innerHeight) break;
      if (box.bottom >= 0 && card.dataset.id) positions.set(card.dataset.id, {box, card});
    }
    return positions;
  }
  function stopCards() {
    pendingCards?.disconnect();
    pendingCards = undefined;
    for (const animation of cardMotion.values()) animation.cancel();
    cardMotion.clear();
  }
  function rearrange(container, before, defer = false) {
    // Sample the old visual position first, then read all final positions without transforms.
    stopCards();
    if (!before?.size || !canMove()) return;
    if (defer && window.ResizeObserver) {
      // A new observer's first delivery runs after layout but before paint.
      // Do not synchronously reflow hundreds of cards inside a layout click.
      pendingCards = new ResizeObserver((entries, observer) => {
        observer.disconnect();
        if (pendingCards !== observer) return;
        pendingCards = undefined;
        if (canMove() && container.isConnected) animateCards(container, before);
      });
      pendingCards.observe(container);
      return;
    }
    animateCards(container, before);
  }
  function animateCards(container, before) {
    for (const [id, {box, card}] of snapshot(container)) {
      const old = before.get(id)?.box;
      if (!old) continue;
      const dx = old.left - box.left, dy = old.top - box.top;
      if (!dx && !dy) continue;
      const animation = card.animate([{ transform: `translate(${dx}px,${dy}px)` }, {transform: "none"}],
        {id: "reorder", duration: timing.tab, easing: timing.ease});
      cardMotion.set(card, animation);
      animation.onfinish = () => {
        if (cardMotion.get(card) === animation) cardMotion.delete(card);
      };
    }
  }

  function popup(button, panel) {
    const open = () => button.getAttribute("aria-expanded") === "true";
    function hide() {
      if (!open()) return;
      button.setAttribute("aria-expanded", "false");
      if (panel.contains(document.activeElement)) button.focus({preventScroll:true});
      panel.inert = true;
      dismiss(panel, () => {
        panel.classList.remove("open");
        panel.style.display = "none";
      });
    }
    button.addEventListener("click", () => {
      if (open()) return hide();
      button.setAttribute("aria-expanded", "true");
      panel.inert = false;
      panel.classList.add("open");
      panel.style.display = panel.id === "auto-advance-menu" ? "flex" : "block";
      if (!moving.has(panel)) {
        panel.style.translate = "";
        const box = panel.getBoundingClientRect();
        const anchor = button.getBoundingClientRect();
        const left = Math.min(innerWidth - box.width - 12, Math.max(12, anchor.right - box.width));
        const below = anchor.bottom + 8;
        const top = below + box.height <= innerHeight - 12 ? below :
          Math.max(12, anchor.top - box.height - 8);
        panel.style.translate = (left - box.left) + "px " + (top - box.top) + "px";
      }
      reveal(panel, button);
      panel.querySelector("button.active, button[aria-pressed=true]")?.focus({preventScroll:true});
    });
    document.addEventListener("click", e => {
      if (!button.contains(e.target) && !panel.contains(e.target)) hide();
    }, true);
    document.addEventListener("focusin", e => {
      if (e.target !== button && !panel.contains(e.target)) hide();
    });
    document.addEventListener("keydown", e => {
      if (open() && e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        hide();
      }
    }, true);
    window.addEventListener("resize", hide);
    window.addEventListener("scroll", hide, {passive: true});
    return hide;
  }

  function init() {
    const style = getComputedStyle(root);
    const time = name => parseFloat(style.getPropertyValue("--" + name));
    timing = { ease: style.getPropertyValue("--ease"), tab: time("tab-time"), menu: time("menu-time"),
      dialog: time("dialog-time"), release: time("release"), page: time("page-time") };
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const solid = matchMedia("(prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)");
    const preferences = () => {
      root.toggleAttribute("data-system-reduce", reduce.matches);
      root.toggleAttribute("data-system-solid", solid.matches);
    };
    for (const setting of [reduce, solid]) setting.addEventListener?.("change", preferences);
    preferences();
    root.toggleAttribute("data-economy", navigator.hardwareConcurrency <= 2 || navigator.deviceMemory <= 2 ||
      !window.ResizeObserver || !Element.prototype.animate);
    PdcGlass.init(canMove);
    for (const button of document.querySelectorAll("button[aria-label], button[title]")) {
      if (button.textContent.trim()) continue;
      if (!button.hasAttribute("aria-label")) button.setAttribute("aria-label", button.title);
      if (!button.title) button.title = button.getAttribute("aria-label");
    }
    document.querySelectorAll(".modal-backdrop").forEach(observeDialog);
    if (window.ResizeObserver) document.querySelectorAll(".creator-tabs, .palette-modes, .site-nav, .library-layout").forEach(segment);
    const nav = document.querySelector(".site-nav");
    const settings = document.getElementById("appearance-panel");
    const navigation = new MutationObserver(syncNav);
    navigation.observe(settings, {attributes:true, attributeFilter:["open"]});
    navigation.observe(document.getElementById("view-dashboard"), {attributes:true, attributeFilter:["class"]});
    nav.addEventListener("click", e => {
      const button = e.target.closest("button");
      if (button && settings.open) {
        if (button.id === "btn-palette-toggle") {
          e.stopPropagation();
          document.getElementById("appearance-close").focus();
          return;
        }
        closeSettings();
      }
      const current = navPanel();
      if (!button || !current) return;
      if (button.hasAttribute("aria-current")) {
        e.stopPropagation();
        current.querySelector(".modal-dialog").focus({preventScroll:true});
        return;
      }
      current.classList.remove("open");
    }, true);
    let clearSource;
    document.addEventListener("click", e => {
      const origin = e.target.closest("button, [role=button]");
      lastSource = origin?.closest(".action-sheet") ? document.querySelector('.quiz-top [aria-expanded="true"], .library-controls [aria-expanded="true"]') : origin;
      clearTimeout(clearSource);
      clearSource = setTimeout(() => { lastSource = null; }, 0);
    }, true);
    document.addEventListener("keydown", keydown, true);
    const updateNetwork = () => {
      document.getElementById("connection-hint").hidden = navigator.onLine !== false;
    };
    updateNetwork();
    window.addEventListener("online", updateNetwork);
    window.addEventListener("offline", updateNetwork);
    const compactDate = matchMedia("(max-width: 480px)");
    const updateDate = () => {
      const date = document.getElementById("local-date");
      const now = new Date();
      date.dateTime = new Intl.DateTimeFormat("sv-SE").format(now);
      const label = new Intl.DateTimeFormat(QuizLocale.tag, {weekday:compactDate.matches?"short":"long", day:"numeric", month:compactDate.matches?"short":"long", year:"numeric"}).format(now);
      date.textContent = label[0].toUpperCase() + label.slice(1);
    };
    updateDate();
    document.addEventListener("quiz-language",updateDate);
    compactDate.addEventListener("change",updateDate);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) updateDate();
      else finishMotion();
    });
    function finishMotion() {
      segments.forEach(track => track(true));
      for (const panel of moving) settle(panel, frames.get(panel));
      pageAnimation?.cancel();
      questionAnimation?.cancel();
      stopCards();
    }
    new MutationObserver(() => {
      if (!canMove()) finishMotion();
    }).observe(root, { attributes: true, attributeFilter: ["data-reduce-motion", "data-system-reduce"] });
  }
  return { init, reveal, dismiss, closeSettings, popup, enter, question, canMove, rearrange, snapshot };
})();
