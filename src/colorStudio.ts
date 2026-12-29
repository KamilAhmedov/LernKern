import { icons } from "./icons";
import { t } from "./i18n";

const PALETTE_KEY = "lernkern_palette_v1";
const RECENT_KEY = "lernkern_recent_v1";

const DEFAULT_PALETTE = [
  "#2f49d1",
  "#1e7356",
  "#d97706",
  "#9333ea",
  "#dc2626",
  "#0284c7",
  "#ec4899",
  "#fef08a",
  "#bfdbfe",
  "#bbf7d0",
  "#fce7f3",
  "#e0e7ff",
];

const LEGACY_MAP: Record<string, string> = {
  blue: "#3b5bdb",
  green: "#1e7356",
  amber: "#d97706",
  purple: "#9333ea",
  red: "#dc2626",
  info: "#2f49d1",
  tip: "#1e7356",
  warning: "#d97706",
  success: "#1e7356",
};

export function resolveBlockAccentColor(raw?: string | null, fallback = "#3b5bdb"): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (LEGACY_MAP[trimmed]) return LEGACY_MAP[trimmed];
  return normalizeHex(trimmed) || fallback;
}

export function normalizeHex(raw: string): string | null {
  const s = raw.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  if (/^#[0-9a-f]{3}$/.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  }
  const rgbMatch = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (rgbMatch) {
    return rgbToHex(Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3]));
  }
  return null;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = (normalizeHex(hex) || "#3b5bdb").slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`;
}

export function rgbToHsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

export function hsvToRgb(h: number, s: number, v: number): { r: number; g: number; b: number } {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (h < 60) { rp = c; gp = x; }
  else if (h < 120) { rp = x; gp = c; }
  else if (h < 180) { gp = c; bp = x; }
  else if (h < 240) { gp = x; bp = c; }
  else if (h < 300) { rp = x; bp = c; }
  else { rp = c; bp = x; }
  return {
    r: Math.round((rp + m) * 255),
    g: Math.round((gp + m) * 255),
    b: Math.round((bp + m) * 255),
  };
}

export function isLightColor(hexOrRgb: string): boolean {
  const norm = normalizeHex(hexOrRgb);
  if (!norm) return true;
  const { r, g, b } = hexToRgb(norm);
  const perceived = (r * 299 + g * 587 + b * 114) / 1000;
  return perceived > 148;
}

export function getSavedPalette(): string[] {
  try {
    const raw = localStorage.getItem(PALETTE_KEY);
    if (!raw) return [...DEFAULT_PALETTE];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map((c) => normalizeHex(String(c))).filter((c): c is string => !!c).slice(0, 20);
    }
  } catch { /* ignore */ }
  return [...DEFAULT_PALETTE];
}

function setSavedPalette(list: string[]) {
  try {
    localStorage.setItem(PALETTE_KEY, JSON.stringify(list.slice(0, 20)));
  } catch { /* ignore */ }
}

export function saveColorToPalette(rawColor: string): string[] {
  const hex = normalizeHex(rawColor);
  if (!hex) return getSavedPalette();
  const current = getSavedPalette();
  if (!current.includes(hex)) {
    const next = [hex, ...current].slice(0, 20);
    setSavedPalette(next);
    return next;
  }
  return current;
}

export function removeColorFromPalette(rawColor: string): string[] {
  const hex = normalizeHex(rawColor);
  const next = getSavedPalette().filter((c) => c !== hex);
  setSavedPalette(next.length ? next : [...DEFAULT_PALETTE.slice(0, 6)]);
  return getSavedPalette();
}

export function getRecentColors(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map((c) => normalizeHex(String(c))).filter((c): c is string => !!c).slice(0, 8);
    }
  } catch { /* ignore */ }
  return [];
}

export function pushRecentColor(rawColor: string) {
  const hex = normalizeHex(rawColor);
  if (!hex) return;
  const next = [hex, ...getRecentColors().filter((c) => c !== hex)].slice(0, 8);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch { /* ignore */ }
}

export interface ColorStudioMode {
  id: string;
  label: string;
  clearLabel?: string;
}

export interface ColorStudioOptions {
  initialColor?: string;
  modes?: ColorStudioMode[];
  activeModeId?: string;
  showRecent?: boolean;
  onPick: (hex: string | null, modeId: string) => void;
  onPaletteChange?: () => void;
}

export function mountColorStudio(host: HTMLElement, opts: ColorStudioOptions) {
  const initHex = normalizeHex(opts.initialColor || "#3b5bdb") || "#3b5bdb";
  const initRgb = hexToRgb(initHex);
  let hsv = rgbToHsv(initRgb.r, initRgb.g, initRgb.b);
  let activeHex = initHex;
  let activeMode = opts.activeModeId || opts.modes?.[0]?.id || "default";

  host.classList.add("cs-root");
  host.innerHTML = `
    ${
      opts.modes && opts.modes.length > 0
        ? `<div class="cs-mode-tabs">
            ${opts.modes
              .map(
                (m) =>
                  `<button type="button" class="cs-mode-btn ${m.id === activeMode ? "active" : ""}" data-cs-mode="${m.id}">${m.label}</button>`
              )
              .join("")}
          </div>`
        : ""
    }
    <div class="cs-sv-wrap">
      <canvas class="cs-sv-canvas" width="224" height="118"></canvas>
      <div class="cs-sv-reticle"></div>
    </div>
    <div class="cs-hue-wrap">
      <canvas class="cs-hue-canvas" width="224" height="12"></canvas>
      <div class="cs-hue-thumb"></div>
    </div>
    <div class="cs-input-row">
      <span class="cs-live-chip" style="background:${activeHex};"></span>
      <input type="text" class="cs-hex-input" value="${activeHex}" maxlength="7" spellcheck="false" />
      <button type="button" class="cs-btn-mini" data-cs-pin title="${t("colors.pinTip")}">${icons.plus} ${t("colors.pin")}</button>
      <button type="button" class="cs-btn-apply" data-cs-apply>${t("colors.apply")}</button>
    </div>
    <div class="cs-section-head">
      <span>${t("colors.saved")}</span>
      <button type="button" class="cs-clear-link" data-cs-clear>${
        opts.modes?.find((m) => m.id === activeMode)?.clearLabel || t("colors.clear")
      }</button>
    </div>
    <div class="cs-swatch-grid" data-cs-palette></div>
    <div class="cs-recent-wrap" style="display:none;">
      <div class="cs-section-head" style="margin-top:6px;"><span>${t("colors.recent")}</span></div>
      <div class="cs-swatch-row" data-cs-recent></div>
    </div>
  `;

  host.addEventListener("click", (e) => e.stopPropagation());
  // v0.24.3: a press in the studio must not take the focus from the editor. Before, a press on the
  // colour pad or a saved colour blurred the editor, the selection toolbar (and this studio inside it)
  // closed under the mouse: the pick was lost, or a drag over the hidden pad gave black.
  // Only the hex field takes the focus, so it can be typed into.
  host.addEventListener("mousedown", (e) => {
    e.stopPropagation();
    if (!(e.target as HTMLElement).closest("input, textarea")) e.preventDefault();
  });

  const svCanvas = host.querySelector<HTMLCanvasElement>(".cs-sv-canvas")!;
  const svCtx = svCanvas.getContext("2d")!;
  const svReticle = host.querySelector<HTMLDivElement>(".cs-sv-reticle")!;
  const hueCanvas = host.querySelector<HTMLCanvasElement>(".cs-hue-canvas")!;
  const hueCtx = hueCanvas.getContext("2d")!;
  const hueThumb = host.querySelector<HTMLDivElement>(".cs-hue-thumb")!;
  const liveChip = host.querySelector<HTMLSpanElement>(".cs-live-chip")!;
  const hexInput = host.querySelector<HTMLInputElement>(".cs-hex-input")!;
  const clearBtn = host.querySelector<HTMLButtonElement>("[data-cs-clear]")!;

  const drawHueBar = () => {
    const grad = hueCtx.createLinearGradient(0, 0, hueCanvas.width, 0);
    grad.addColorStop(0, "#ff0000");
    grad.addColorStop(1 / 6, "#ffff00");
    grad.addColorStop(2 / 6, "#00ff00");
    grad.addColorStop(3 / 6, "#00ffff");
    grad.addColorStop(4 / 6, "#0000ff");
    grad.addColorStop(5 / 6, "#ff00ff");
    grad.addColorStop(1, "#ff0000");
    hueCtx.fillStyle = grad;
    hueCtx.fillRect(0, 0, hueCanvas.width, hueCanvas.height);
  };

  const drawSvPad = () => {
    const { r, g, b } = hsvToRgb(hsv.h, 1, 1);
    svCtx.fillStyle = `rgb(${r},${g},${b})`;
    svCtx.fillRect(0, 0, svCanvas.width, svCanvas.height);

    const whiteGrad = svCtx.createLinearGradient(0, 0, svCanvas.width, 0);
    whiteGrad.addColorStop(0, "rgba(255,255,255,1)");
    whiteGrad.addColorStop(1, "rgba(255,255,255,0)");
    svCtx.fillStyle = whiteGrad;
    svCtx.fillRect(0, 0, svCanvas.width, svCanvas.height);

    const blackGrad = svCtx.createLinearGradient(0, 0, 0, svCanvas.height);
    blackGrad.addColorStop(0, "rgba(0,0,0,0)");
    blackGrad.addColorStop(1, "rgba(0,0,0,1)");
    svCtx.fillStyle = blackGrad;
    svCtx.fillRect(0, 0, svCanvas.width, svCanvas.height);
  };

  const syncIndicators = () => {
    const { r, g, b } = hsvToRgb(hsv.h, hsv.s, hsv.v);
    activeHex = rgbToHex(r, g, b);
    liveChip.style.background = activeHex;
    if (document.activeElement !== hexInput) hexInput.value = activeHex;
    svReticle.style.left = `${Math.round(hsv.s * 100)}%`;
    svReticle.style.top = `${Math.round((1 - hsv.v) * 100)}%`;
    hueThumb.style.left = `${Math.round((hsv.h / 360) * 100)}%`;
  };

  const renderSwatches = () => {
    const palBox = host.querySelector<HTMLElement>("[data-cs-palette]")!;
    const pal = getSavedPalette();
    palBox.innerHTML = pal
      .map(
        (hex) => `
        <div class="cs-swatch-item ${hex === activeHex ? "active" : ""}" data-pick="${hex}" style="background:${hex};" title="${hex}">
          <span class="cs-swatch-del" data-del-sw="${hex}" title="${t("colors.unpin")}">×</span>
        </div>`
      )
      .join("");

    palBox.querySelectorAll<HTMLElement>("[data-pick]").forEach((sw) => {
      sw.addEventListener("click", (e) => {
        if ((e.target as HTMLElement).closest("[data-del-sw]")) return;
        const hex = sw.dataset.pick!;
        setHex(hex);
        applyColor(hex);
      });
    });

    palBox.querySelectorAll<HTMLElement>("[data-del-sw]").forEach((del) => {
      del.addEventListener("click", (e) => {
        e.stopPropagation();
        removeColorFromPalette(del.dataset.delSw!);
        renderSwatches();
        opts.onPaletteChange?.();
      });
    });

    const recentWrap = host.querySelector<HTMLElement>(".cs-recent-wrap")!;
    const recentBox = host.querySelector<HTMLElement>("[data-cs-recent]")!;
    const rec = getRecentColors();
    if (opts.showRecent !== false && rec.length > 0) {
      recentWrap.style.display = "block";
      recentBox.innerHTML = rec
        .map((hex) => `<button type="button" class="cs-swatch-item" data-rec-pick="${hex}" style="background:${hex};" title="${hex}"></button>`)
        .join("");
      recentBox.querySelectorAll<HTMLElement>("[data-rec-pick]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const hex = btn.dataset.recPick!;
          setHex(hex);
          applyColor(hex);
        });
      });
    } else {
      recentWrap.style.display = "none";
    }
  };

  const setHex = (hex: string) => {
    const norm = normalizeHex(hex);
    if (!norm) return;
    const { r, g, b } = hexToRgb(norm);
    hsv = rgbToHsv(r, g, b);
    drawSvPad();
    syncIndicators();
  };

  const applyColor = (hex: string | null) => {
    if (hex) {
      pushRecentColor(hex);
      renderSwatches();
    }
    opts.onPick(hex, activeMode);
  };

  /** The click that follows a drag released outside the studio would close the menus around it. */
  const swallowNextClick = () => {
    const stop = (ce: Event) => ce.stopPropagation();
    window.addEventListener("click", stop, { capture: true, once: true });
    window.setTimeout(() => window.removeEventListener("click", stop, { capture: true }), 0);
  };
  /** A drag over a pad that has been hidden reads a 0×0 box: every position would mean black. */
  const isShown = (el: HTMLElement) => el.getBoundingClientRect().width > 0;

  const handleSvDrag = (clientX: number, clientY: number) => {
    const rect = svCanvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    hsv.s = x;
    hsv.v = 1 - y;
    syncIndicators();
  };

  svCanvas.addEventListener("mousedown", (e) => {
    e.preventDefault(); // dragging over the pad must not select the texts around it
    handleSvDrag(e.clientX, e.clientY);
    const move = (me: MouseEvent) => handleSvDrag(me.clientX, me.clientY);
    const up = (ue: MouseEvent) => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      const out = !(ue.target instanceof globalThis.Node && host.contains(ue.target));
      if (out) swallowNextClick();
      if (isShown(svCanvas)) applyColor(activeHex); // live apply on release (no extra "Uygula" click needed)
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  });

  const handleHueDrag = (clientX: number) => {
    const rect = hueCanvas.getBoundingClientRect();
    if (rect.width === 0) return;
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    hsv.h = x * 360;
    drawSvPad();
    syncIndicators();
  };

  hueCanvas.addEventListener("mousedown", (e) => {
    e.preventDefault(); // dragging over the pad must not select the texts around it
    handleHueDrag(e.clientX);
    const move = (me: MouseEvent) => handleHueDrag(me.clientX);
    const up = (ue: MouseEvent) => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      const out = !(ue.target instanceof globalThis.Node && host.contains(ue.target));
      if (out) swallowNextClick();
      if (isShown(svCanvas)) applyColor(activeHex); // live apply on release (no extra "Uygula" click needed)
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  });

  hexInput.addEventListener("input", () => {
    const norm = normalizeHex(hexInput.value);
    if (norm) setHex(norm);
  });
  hexInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      applyColor(activeHex);
    }
  });

  host.querySelector("[data-cs-pin]")?.addEventListener("click", () => {
    saveColorToPalette(activeHex);
    renderSwatches();
    opts.onPaletteChange?.();
  });

  host.querySelector("[data-cs-apply]")?.addEventListener("click", () => {
    applyColor(activeHex);
  });

  clearBtn.addEventListener("click", () => {
    applyColor(null);
  });

  host.querySelectorAll<HTMLElement>("[data-cs-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeMode = btn.dataset.csMode!;
      host.querySelectorAll("[data-cs-mode]").forEach((b) => b.classList.toggle("active", b === btn));
      const modeDef = opts.modes?.find((m) => m.id === activeMode);
      clearBtn.textContent = modeDef?.clearLabel || t("colors.clear");
    });
  });

  drawHueBar();
  drawSvPad();
  syncIndicators();
  renderSwatches();
}

let activePopoverEl: HTMLElement | null = null;
let outsideCleanup: (() => void) | null = null;

export function closeColorStudioPopover() {
  activePopoverEl?.remove();
  activePopoverEl = null;
  outsideCleanup?.();
  outsideCleanup = null;
}

export function openColorStudioPopover(
  pos: { x: number; y: number },
  opts: {
    title?: string;
    initialColor?: string;
    closeOnPick?: boolean;
    onPick: (hex: string | null) => void;
  }
) {
  closeColorStudioPopover();
  const pop = document.createElement("div");
  pop.className = "cs-popover";
  pop.innerHTML = `
    <div class="cs-popover-head">
      <span>${opts.title || t("colors.title")}</span>
      <button type="button" class="cs-pop-close" title="${t("common.close")}">${icons.close}</button>
    </div>
    <div class="cs-popover-body"></div>
  `;
  const left = Math.max(12, Math.min(window.innerWidth - 268, pos.x));
  const top = Math.max(44, Math.min(window.innerHeight - 360, pos.y));
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
  document.body.appendChild(pop);
  // CSS only shows .cs-popover.open — without this class no block color picker ever appeared
  pop.classList.add("open");
  activePopoverEl = pop;

  pop.querySelector(".cs-pop-close")?.addEventListener("click", () => closeColorStudioPopover());

  const body = pop.querySelector<HTMLElement>(".cs-popover-body")!;
  mountColorStudio(body, {
    initialColor: opts.initialColor,
    onPick: (hex) => {
      opts.onPick(hex);
      if (opts.closeOnPick) closeColorStudioPopover();
    },
  });

  const onDown = (e: MouseEvent) => {
    if (!pop.contains(e.target as Node)) closeColorStudioPopover();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") closeColorStudioPopover();
  };
  setTimeout(() => {
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
  }, 10);
  outsideCleanup = () => {
    document.removeEventListener("mousedown", onDown);
    document.removeEventListener("keydown", onKey);
  };
}
