// This script loads before both the first paint and app.js. Only move keys owned by the previous release.
function migratePdcQuizStorage(storage) {
  const legacyPrefix = "novaquiz_";
  const suffixes = new Set([
    "theme_v3", "appearance_v1", "quizzes_v3", "samples_removed_v1", "history_v1",
    "mistake_vault_v3", "question_notes", "survival_highscores", "auto_advance",
    "sound_enabled", "shortcuts_enabled"
  ]);
  // Collect dated recovery copies before changing the storage index.
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key?.startsWith(legacyPrefix)) {
      const suffix = key.slice(legacyPrefix.length);
      if (/^quizzes_v3_recovery_\d+$/.test(suffix)) suffixes.add(suffix);
    }
  }
  const fallback = new Map();
  for (const suffix of suffixes) {
    const oldKey = legacyPrefix + suffix;
    const newKey = "pdcquiz_" + suffix;
    const value = storage.getItem(oldKey);
    if (value == null || storage.getItem(newKey) != null) continue;
    try {
      storage.setItem(newKey, value);
    } catch {
      // A large library can fit once but not twice. Keep using it in place until the next load.
      fallback.set(newKey, oldKey);
      continue;
    }
    if (storage.getItem(newKey) === value && storage.getItem(oldKey) === value) {
      storage.removeItem(oldKey);
    }
  }
  return fallback;
}

let pdcQuizFallbackKeys = new Map();
try {
  pdcQuizFallbackKeys = migratePdcQuizStorage(localStorage);
} catch { /* Storage may be disabled in this browser. */ }

// Apply saved colors before the first paint. Bind the controls after the page loads.
const Appearance = (() => {
  const root = document.documentElement;
  const themeKey = pdcQuizFallbackKeys.get("pdcquiz_theme_v3") ?? "pdcquiz_theme_v3";
  const settingsKey = pdcQuizFallbackKeys.get("pdcquiz_appearance_v1") ?? "pdcquiz_appearance_v1";
  const defaults = { palette: "color", accent: "#a66236", intensity: 50, transparency: 35, reduceMotion: false, solid: false };
  const swatches = [
    ["Nâu đồng", defaults.accent], ["Xanh lá", "#10865c"], ["Tím", "#8754ed"], ["Hồng", "#ea4b9b"],
    ["Đỏ", "#e23b4e"], ["Cam", "#f58025"], ["Vàng", "#e9af19"],
    ["Xanh lam", "#405df5"], ["Xanh ngọc", "#069fae"]
  ];
  const validHex = /^#[a-f0-9]{6}$/i;
  const settings = { ...defaults };
  const systemTheme = typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)");
  let theme = "system";
  try {
    const savedTheme = localStorage.getItem(themeKey) || localStorage.getItem("eduquiz_theme_v2");
    if (["light", "dark", "system"].includes(savedTheme)) theme = savedTheme;
    const saved = JSON.parse(localStorage.getItem(settingsKey)) || {};
    settings.reduceMotion = saved.reduceMotion === true;
    settings.solid = saved.solid === true;
    if (saved.palette === "mono") settings.palette = "mono";
    if (typeof saved.accent === "string" && validHex.test(saved.accent)) settings.accent = saved.accent.toLowerCase();
    for (const key of ["intensity", "transparency"]) {
      if (Number.isInteger(saved[key]) && saved[key] >= 0 && saved[key] <= 100) settings[key] = saved[key];
    }
  } catch { /* Invalid or unavailable storage should not prevent rendering. */ }

  function save(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      showToast(quizText("Không thể lưu giao diện trên trình duyệt này."), "warning");
    }
  }

  function mix(rgb, target, amount) {
    return rgb.map(value => Math.round(value + (target - value) * amount));
  }

  function luminance(rgb) {
    const [r, g, b] = rgb.map(value => {
      const c = value / 255;
      return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
    });
    return .2126 * r + .7152 * g + .0722 * b;
  }

  // Constrain foreground colors independently from the freely chosen background tint.
  function readableTone(rgb, light) {
    let tone = rgb;
    for (let step = 1; step <= 20; step++) {
      if (light ? luminance(tone) >= .52 : luminance(tone) <= .14) break;
      tone = mix(rgb, light ? 255 : 0, step / 20);
    }
    return "rgb(" + tone.join(" ") + ")";
  }

  function artworkFilter([r, g, b]) {
    const max = Math.max(r, g, b);
    const delta = max - Math.min(r, g, b);
    if (!delta) return "grayscale(1)";
    const hue = max === r ? (g - b) / delta : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
    return "hue-rotate(" + Math.round(hue * 60 - 24) + "deg) saturate(" + Math.min(1.2, delta / 150) + ")";
  }

  let colorFrame;
  let previousColor;
  function syncPalette(color) {
    if (previousColor && color !== previousColor && typeof requestAnimationFrame === "function") {
      root.toggleAttribute("data-color-update", true);
      cancelAnimationFrame(colorFrame);
      colorFrame = requestAnimationFrame(() => {
        colorFrame = requestAnimationFrame(() => root.toggleAttribute("data-color-update", false));
      });
    }
    previousColor = color;
  }

  const diffusion = value => "blur(" + (16 - value * .06).toFixed(1) + "px)";
  let glassPreview = [];
  function previewGlass() {
    if (!glassPreview.length) {
      glassPreview = Array.from(document.querySelectorAll(
        ".main-header, #appearance-panel, .view.active .segmented, .modal-backdrop.open"
      ));
    }
    for (const surface of glassPreview) {
      surface.classList.add("glass-preview");
      surface.style.setProperty("--preview-opacity", 100 - settings.transparency + "%");
      surface.style.setProperty("--preview-blur", diffusion(settings.transparency));
    }
  }

  function render() {
    for (const surface of glassPreview) {
      surface.classList.remove("glass-preview");
      surface.style.removeProperty("--preview-opacity");
      surface.style.removeProperty("--preview-blur");
    }
    glassPreview = [];
    const { palette, accent, intensity, transparency } = settings;
    const mono = palette === "mono";
    const dark = theme === "dark" || (theme === "system" && systemTheme.matches);
    const custom = !mono && accent !== defaults.accent;
    syncPalette([dark, palette, accent, intensity, transparency, settings.solid].join("/"));
    const mode = dark ? "dark" : "light";
    if (root.dataset.theme !== mode) root.dataset.theme = mode;
    root.toggleAttribute("data-reduce-motion", settings.reduceMotion);
    root.toggleAttribute("data-solid", settings.solid);
    if (root.dataset.palette !== palette) root.dataset.palette = palette;
    root.toggleAttribute("data-custom", custom);
    const style = root.style;
    style.setProperty("--glass-opacity", 100 - transparency + "%");
    style.setProperty("--glass-blur", diffusion(transparency));
    const offset = (intensity - 50) / 50;
    const shade = offset > 0 ? "0 0 0 / " + offset * .32 : "255 255 255 / " + -offset * .13;
    style.setProperty("--shade", "rgb(" + shade + ")");
    style.setProperty("--wash-contrast", 1 + offset * .32);
    style.setProperty("--wash", 4 + intensity * .16 + "%");
    if (!mono) {
      const rgb = accent.slice(1).match(/../g).map(hex => parseInt(hex, 16));
      const strength = intensity / 100;
      const tone = mix(rgb, 255, Math.max(0, .5 - strength) * .65);
      const deep = mix(tone, 0, Math.max(0, strength - .45) * .64);
      style.setProperty("--paint", "rgb(" + rgb.join(" ") + ")");
      style.setProperty("--paint-deep", readableTone(deep, false));
      const light = custom
        ? readableTone(mix(rgb, 255, .8 - strength * .56), true)
        : "rgb(" + mix([223, 171, 119], offset > 0 ? 0 : 255, Math.abs(offset) * (offset > 0 ? .14 : .6)).join(" ") + ")";
      style.setProperty("--paint-light", light);
      style.setProperty("--art-filter", custom ? artworkFilter(rgb) : "saturate(1)");
    }

    const mark = "assets/branding/PDC%20Quiz" + (mono ? "%20Mono" : "") + ".svg";
    const logo = document.querySelector(".wordmark img");
    if (logo && logo.getAttribute("src") !== mark) logo.src = mark;
    const icon = document.querySelector('link[rel="icon"]');
    if (icon.getAttribute("href") !== mark) icon.href = mark;
    document.querySelector('meta[name="theme-color"]').content = custom
      ? style.getPropertyValue(dark ? "--paint-deep" : "--paint-light")
      : dark ? (mono ? "#151515" : "#1a1816") : (mono ? "#f0f0f0" : "#faf8f5");
  }
  render();

  function toggleTheme() {
    theme = root.dataset.theme === "dark" ? "light" : "dark";
    render();
    save(themeKey, theme);
    if (document.querySelector("#modal-analytics.open")) drawAnalyticsChart(getQuizHistory());
  }

  let configure;
  function init() {
    const panel = document.getElementById("appearance-panel");
    const open = document.getElementById("btn-palette-toggle");
    const scroll = panel.querySelector(".settings-scroll");
    const picker = document.getElementById("accent-picker");
    const code = document.getElementById("accent-code");
    const colors = document.getElementById("accent-swatches");
    const themes = panel.querySelectorAll("[data-mode-theme]");
    const modes = panel.querySelectorAll("[data-mode-palette]");
    const ranges = {
      intensity: document.getElementById("accent-intensity"),
      transparency: document.getElementById("glass-transparency")
    };
    const reduce = document.getElementById("reduce-motion");
    const solid = document.getElementById("solid-controls");
    function syncControls() {
      reduce.checked = settings.reduceMotion;
      solid.checked = settings.solid;
      ranges.transparency.disabled = settings.solid;
      for (const button of themes) {
        button.setAttribute("aria-pressed", String(button.dataset.modeTheme === theme));
      }
      for (const mode of modes) {
        mode.setAttribute("aria-pressed", String(mode.dataset.modePalette === settings.palette));
      }
      document.getElementById("color-settings").hidden = settings.palette === "mono";
      for (const swatch of colors.children) {
        swatch.setAttribute("aria-pressed", String(swatch.value === settings.accent));
      }
      if (picker.value !== settings.accent) picker.value = settings.accent;
      if (document.activeElement !== code) code.value = settings.accent.toUpperCase();
      for (const [key, range] of Object.entries(ranges)) {
        const value = settings[key] + "%";
        range.value = settings[key];
        range.setAttribute("aria-valuetext", value);
        panel.querySelector('output[for="' + range.id + '"]').value = value;
      }
    }
    let rangeFrame = 0;
    function change(patch) {
      cancelAnimationFrame(rangeFrame);
      rangeFrame = 0;
      Object.assign(settings, patch);
      render();
      syncControls();
    }
    reduce.addEventListener("change", () => change({ reduceMotion: reduce.checked }));
    solid.addEventListener("change", () => change({ solid: solid.checked }));
    if (systemTheme) systemTheme.addEventListener?.("change", () => {
      if (theme === "system") render();
    });
    for (const [name, hex] of swatches) {
      const button = document.createElement("button");
      button.type = "button";
      const label=()=>{
        button.title = quizText(name);
        button.setAttribute("aria-label", button.title);
      };
      label();
      document.addEventListener("quiz-language",label);
      button.value = hex;
      button.style.setProperty("--swatch", hex);
      button.addEventListener("click", () => change({ accent: hex }));
      colors.appendChild(button);
    }
    for (const button of themes) {
      button.addEventListener("click", () => {
        if (theme === button.dataset.modeTheme) return;
        theme = button.dataset.modeTheme;
        render();
        syncControls();
      });
    }
    for (const mode of modes) {
      mode.addEventListener("click", () => change({ palette: mode.dataset.modePalette }));
    }
    for (const [key, range] of Object.entries(ranges)) {
      const output = panel.querySelector('output[for="' + range.id + '"]');
      range.addEventListener("change", () => {
        if (key === "transparency") {
          cancelAnimationFrame(rangeFrame);
          rangeFrame = 0;
          render();
        }
      });
      range.addEventListener("input", () => {
        settings[key] = range.valueAsNumber;
        const value = settings[key] + "%";
        range.setAttribute("aria-valuetext", value);
        output.value = value;
        if (!rangeFrame) rangeFrame = requestAnimationFrame(() => {
          rangeFrame = 0;
          if (key === "transparency") previewGlass();
          else render();
        });
      });
    }
    picker.addEventListener("input", () => change({ accent: picker.value }));
    code.addEventListener("focus", () => code.select());
    code.addEventListener("input", () => {
      const hex = "#" + code.value.trim().replace(/^#/, "");
      if (validHex.test(hex)) change({ accent: hex.toLowerCase() });
      code.setAttribute("aria-invalid", String(!validHex.test(hex)));
    });
    code.addEventListener("blur", () => {
      code.value = settings.accent.toUpperCase();
      code.removeAttribute("aria-invalid");
    });
    code.addEventListener("keydown", event => {
      if (event.key === "Enter") code.blur();
    });
    // Close before the next modal opens so the browser returns focus to Settings.
    panel.addEventListener("click", event => {
      if (panel.open && event.target.closest("#sync-avatar, #help-open, #guide-open")) PdcUI.closeSettings();
    }, true);
    open.addEventListener("click", () => {
      syncControls();
      if (!panel.open) {
        open.focus({preventScroll:true});
        panel.showModal();
        scroll.scrollTop = 0;
      }
      PdcUI.reveal(scroll, open);
    });
    document.getElementById("appearance-reset").addEventListener("click", () => {
      theme = "system";
      change(defaults);
    });
    for (const id of ["appearance-close", "appearance-done"]) {
      document.getElementById(id).addEventListener("click", () => PdcUI.dismiss(scroll, PdcUI.closeSettings));
    }
    panel.addEventListener("click", event => {
      if (event.target !== panel) return;
      const box = panel.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) PdcUI.dismiss(scroll, PdcUI.closeSettings);
    });
    panel.addEventListener("cancel", event => {
      event.preventDefault();
      PdcUI.dismiss(scroll, PdcUI.closeSettings);
    });
    const commit = () => {
      if (rangeFrame || glassPreview.length) {
        cancelAnimationFrame(rangeFrame);
        rangeFrame = 0;
        render();
      }
      save(themeKey, theme);
      save(settingsKey, JSON.stringify(settings));
    };
    // Reuse the normal render and persistence paths for validated assistant preferences.
    configure = options => {
      const next={};
      if (options.theme) theme=options.theme;
      if (options.color) next.accent=options.color.toLowerCase();
      if (options.palette || options.color || options.intensity!==undefined) next.palette=options.palette||"color";
      if (options.motion!==undefined) next.reduceMotion=!options.motion;
      if (options.solid!==undefined || options.transparency!==undefined) next.solid=options.solid??false;
      for (const key of ["intensity","transparency"]) if(options[key]!==undefined) next[key]=options[key];
      change(next);
      commit();
    };
    panel.addEventListener("close", commit);
    window.addEventListener("pagehide", () => { if (panel.open) commit(); });
    render();
  }
  return { init, toggleTheme, configure:options=>configure(options) };
})();
