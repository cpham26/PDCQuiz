/* Only the backdrop is displaced. Text and glyphs live above the material. */
const PdcGlass = (() => {
  const optical = {
    rim: .17, displacement: .074, maxShift: 3.4, response: 43,
    // Each profile has a fixed, small normal map, independent of device scale.
    pill: [120, 40, 20], rounded: [120, 40, 11], compact: [36, 32, 8]
  };
  const budget = { frames: 48, slow: 12, interval: 25, windows: 2 };
  const maps = new Map();
  const surfaces = new WeakMap();
  const steps = new Set();
  const ns = "http://www.w3.org/2000/svg";
  let root, defs, serial = 0, frame = 0, previous = 0;
  let samples = 0, slow = 0, pressure = 0, downgrade = false;
  let light, motionAllowed;

  // Count only consecutive rendered frames, never a pause between gestures.
  function tick(now) {
    frame = 0;
    if (previous && now > previous && now - previous < 150) {
      if (now - previous > budget.interval) slow++;
      if (++samples >= budget.frames) {
        pressure = slow >= budget.slow ? pressure + 1 : 0;
        if (pressure >= budget.windows) {
          downgrade = true;
          pressure = 0;
        }
        slow = samples = 0;
      }
    }
    const dt = previous ? Math.max(0, Math.min(48, now - previous)) : 0;
    previous = now;
    for (const step of steps) if (!step(now, dt)) steps.delete(step);
    if (steps.size && !document.hidden) frame = requestAnimationFrame(tick);
    else {
      previous = 0;
      // Only reduce work between gestures. Re-evaluate device capability on the next load.
      if (downgrade && !document.hidden) {
        const level = root.dataset.glass;
        if (level !== "light") root.dataset.glass = level === "high" ? "balanced" : "light";
        downgrade = false;
      }
    }
  }

  function schedule(step) {
    steps.add(step);
    if (!frame && !document.hidden) frame = requestAnimationFrame(tick);
  }

  function stop(step) {
    steps.delete(step);
    if (!steps.size && frame) {
      cancelAnimationFrame(frame);
      frame = previous = 0;
    }
  }

  // Distance to a rounded box gives the inward sample direction. The flat center
  // is neutral (128,128), with a slight reverse slope just inside the bevel.
  function lensMap(width, height, radius, rim) {
    const field = new ImageData(width, height);
    const data = field.data;
    const halfW = width / 2, halfH = height / 2;
    const band = Math.min(width, height) * rim;
    for (let j = 0, i = 0; j < height; j++) {
      const y = j + .5 - halfH;
      const dy = Math.abs(y) - halfH + radius;
      for (let k = 0; k < width; k++, i += 4) {
        const x = k + .5 - halfW;
        const dx = Math.abs(x) - halfW + radius;
        const u = Math.max(0, dx), v = Math.max(0, dy);
        const length = Math.sqrt(u * u + v * v);
        const depth = radius - length - Math.min(0, Math.max(dx, dy));
        const t = Math.min(1, Math.max(0, depth / band));
        const slope = t === 1 ? 0 : (1 - t) * (1 - t) * (1 + 2 * t) - .09 * Math.sin(Math.PI * t);
        const nx = length ? u / length : Number(dx > dy);
        const ny = length ? v / length : Number(dy > dx);
        data[i] = 128 - Math.sign(x) * nx * slope * 126;
        data[i + 1] = 128 - Math.sign(y) * ny * slope * 126;
        data[i + 3] = 255;
      }
    }
    return field;
  }

  function profile(name) {
    if (maps.has(name)) return maps.get(name);
    const [w, h, r] = optical[name];
    const bitmap = new Promise((resolve, reject) => {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      context.putImageData(lensMap(w, h, r, optical.rim), 0, 0);
      canvas.toBlob(blob => {
        if (!blob) return reject();
        const reader = new FileReader();
        reader.onerror = reader.onabort = reject;
        reader.onload = () => resolve(reader.result);
        reader.readAsDataURL(blob);
      });
    }).then(async src => {
      const image = new Image();
      image.src = src;
      await image.decode();
      return src;
    }).catch(() => null);
    maps.set(name, bitmap);
    return bitmap;
  }

  function svg(tag, attrs) {
    const el = document.createElementNS(ns, tag);
    for (const key in attrs) el.setAttribute(key, attrs[key]);
    return el;
  }

  function fit(el, shape, w, h) {
    if (!defs || !w || !h || root.dataset.glass === "light") return;
    let surface = surfaces.get(el);
    if (!surface) {
      const id = "pdc-lens-" + (++serial);
      const filter = svg("filter", { id, x: 0, y: 0, width: "100%", height: "100%",
        "color-interpolation-filters": "sRGB" });
      const image = svg("feImage", { preserveAspectRatio: "none", result: "field" });
      const bend = svg("feDisplacementMap", { in: "SourceGraphic", in2: "field",
        xChannelSelector: "R", yChannelSelector: "G" });
      filter.append(image, bend);
      surface = { image, bend };
      surfaces.set(el, surface);
      profile(shape).then(src => {
        if (!src || !el.isConnected || surfaces.get(el) !== surface || root.dataset.glass === "light") return;
        image.setAttribute("href", src);
        defs.append(filter);
        el.style.setProperty("--lens", "url(#" + id + ")");
      });
    }
    if (surface.w === w && surface.h === h) return;
    surface.w = w;
    surface.h = h;
    // SVG percentage sizes would resolve against the viewport in a backdrop filter.
    surface.image.setAttribute("width", w);
    surface.image.setAttribute("height", h);
    surface.bend.setAttribute("scale", 2 * Math.min(optical.maxShift, Math.min(w, h) * optical.displacement));
  }

  // A single one-pixel highlight travels along the upper edge of the active control.
  let sheen;
  function releaseLight() {
    if (!light) return;
    sheen.remove();
    light = null;
    stop(illuminate);
  }

  function illuminate(now, dt) {
    if (!light || !motionAllowed() || !sheen.isConnected || root.dataset.glass === "light" ||
        root.matches("[data-solid],[data-system-solid]")) {
      releaseLight();
      return false;
    }
    const s = light;
    const done = Math.abs(s.tx - s.x) + Math.abs(s.ty - s.y) < .002;
    if (done && s.returning) {
      releaseLight();
      return false;
    }
    const t = done ? 1 : 1 - Math.exp(-dt / optical.response);
    s.x += (s.tx - s.x) * t;
    s.y += (s.ty - s.y) * t;
    sheen.style.transform = "translate3d(" + (100 * s.x).toFixed(1) + "%," +
      (s.y * .65).toFixed(2) + "px,0)";
    return !done;
  }

  function fade() {
    if (!light || light.returning) return;
    light.tx = .24;
    light.ty = 0;
    light.returning = true;
    schedule(illuminate);
  }

  function point(event) {
    const host = event.target.closest?.(".segmented, .optical-control");
    if (!host && !light) return;
    if (!event.isPrimary || !motionAllowed() || root.dataset.glass === "light" ||
        root.matches("[data-solid],[data-system-solid]")) return;
    if (!host || host.disabled || host.inert) return fade();
    const el = host.matches(".segmented") ? host.querySelector(".selection") : host;
    if (!el) return;
    if (light?.el !== el || sheen.parentNode !== el) {
      const box = host.getBoundingClientRect();
      releaseLight();
      if (!box.width || !box.height) return;
      light = { el, host, box, x: .24, y: 0 };
      sheen.style.transform = "translate3d(24%,0,0)";
      el.append(sheen);
    }
    const rect = light.box;
    const tx = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const ty = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    if (light.tx === tx && light.ty === ty && !light.returning) return;
    light.tx = tx;
    light.ty = ty;
    light.returning = false;
    schedule(illuminate);
  }

  function init(canMove) {
    root = document.documentElement;
    motionAllowed = canMove;
    const capable = typeof CSS !== "undefined" && CSS.supports("backdrop-filter", "url(#lens)") &&
      typeof SVGFEDisplacementMapElement !== "undefined" && typeof ImageData !== "undefined";
    const modest = navigator.hardwareConcurrency <= 4 || navigator.deviceMemory <= 4 || navigator.connection?.saveData;
    root.dataset.glass = !capable || root.hasAttribute("data-economy") ? "light" : modest ? "balanced" : "high";
    const controls = document.querySelectorAll(".top-actions button, .welcome-actions button, .appearance-footer .btn, " +
      ".library-controls .icon-control, .creator-header .btn, .modal-footer .btn, #btn-next-question, #btn-finish-quiz");
    for (const el of controls) el.classList.add("optical-control");
    if (root.dataset.glass === "light") return;
    defs = svg("svg", { width: 0, height: 0, "aria-hidden": "true", focusable: "false" });
    defs.style.position = "absolute";
    defs.style.pointerEvents = "none";
    document.body.append(defs);
    sheen = document.createElement("i");
    sheen.className = "surface-light";
    sheen.setAttribute("aria-hidden", "true");
    if (root.dataset.glass === "high") {
      const sizes = new ResizeObserver(entries => {
        const rects = entries.map(({ target }) => [target, target.offsetWidth, target.offsetHeight]);
        for (const [el, width, height] of rects) fit(el, "rounded", width, height);
      });
      document.querySelectorAll(".welcome-actions .btn").forEach(el => sizes.observe(el));
    }
    new MutationObserver(() => {
      if (!motionAllowed() || root.matches("[data-solid],[data-system-solid]")) releaseLight();
    }).observe(root, { attributes: true, attributeFilter: [
      "data-solid", "data-system-solid", "data-reduce-motion", "data-system-reduce"
    ] });
    for (const name of ["pointerover", "pointermove", "pointerdown"]) {
      document.addEventListener(name, point, { passive: true });
    }
    document.addEventListener("pointerout", e => {
      if (light && (!(e.relatedTarget instanceof Node) || !light.host.contains(e.relatedTarget))) fade();
    }, { passive: true });
    document.addEventListener("pointerup", e => { if (e.pointerType !== "mouse") fade(); }, { passive: true });
    document.addEventListener("pointercancel", fade);
    window.addEventListener("blur", releaseLight);
    window.addEventListener("resize", releaseLight);
    window.addEventListener("scroll", releaseLight, { passive: true, capture: true });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        releaseLight();
        cancelAnimationFrame(frame);
        frame = previous = 0;
      }
    });
  }

  return { init, fit, schedule, stop };
})();
