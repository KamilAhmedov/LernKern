/* ============================================================================
 * v0.19 blocks: clock and calendar. Each has several looks and adapts to its
 * own width with container queries (time.css), so it fits a whole page as
 * well as a narrow column next to another block.
 * ============================================================================ */
import { resolveBlockAccentColor } from "./colorStudio";
import { icons } from "./icons";
import { colorBtn, cycle, DEL_BTN, guardInput, parseList, simpleBlock, wireColor, wireVariant, type Patch } from "./moreBlocks";
import { escapeAttr, escapeHtml } from "./visualBlocks";
import { isoWeek } from "./stats";
import { fmtDate, fmtDateRange, fmtNumber, monthShort, t, tn, weekdayShort } from "./i18n";

/* ---------- shared helpers ---------- */
const pad = (n: number) => String(n).padStart(2, "0");
/** Month and weekday names in the chosen language (Intl). Weekday: 0 = Sunday, like Date.getDay(). */
const monthLong = (m: number) => fmtDate(new Date(2026, m, 15, 12), { month: "long" });
const dayLong = (wd: number) => fmtDate(new Date(2026, 0, 4 + wd, 12), { weekday: "long" });
/** "12 Aralık" / "12. Dezember" */
const dayMonth = (d: Date) => fmtDate(d, { day: "numeric", month: "long" });
const dayMonthShort = (d: Date) => fmtDate(d, { day: "numeric", month: "short" });

/**
 * One timer for every clock on the page, fired just after each full second.
 * Nothing runs while the window is hidden or minimised; clocks scrolled out of
 * sight skip their update (see `whenVisible`) and catch up when they come back.
 */
const tickers = new Set<() => void>();
let tickTimer = 0;
const nextDelay = () => 1000 - (Date.now() % 1000) + 8;
const pageHidden = () => typeof document !== "undefined" && document.visibilityState === "hidden";
function runTicks() {
  tickTimer = 0;
  if (!tickers.size || pageHidden()) return; // restarted by visibilitychange
  tickers.forEach((fn) => {
    try {
      fn();
    } catch {
      /* one broken block must not stop the others */
    }
  });
  tickTimer = window.setTimeout(runTicks, nextDelay());
}
let visHooked = false;
export function onSecond(fn: () => void): () => void {
  tickers.add(fn);
  if (!visHooked && typeof document !== "undefined") {
    visHooked = true;
    document.addEventListener("visibilitychange", () => {
      if (!pageHidden() && !tickTimer && tickers.size) runTicks();
    });
  }
  if (!tickTimer && !pageHidden()) tickTimer = window.setTimeout(runTicks, nextDelay());
  return () => {
    tickers.delete(fn);
  };
}

/**
 * Tells whether `el` is on screen (with a margin), using one shared observer.
 * Without IntersectionObserver (tests) everything counts as visible.
 */
const visCallbacks = new WeakMap<Element, (v: boolean) => void>();
let visObserver: IntersectionObserver | null | undefined;
export function whenVisible(el: Element, cb: (visible: boolean) => void): () => void {
  if (visObserver === undefined)
    visObserver =
      typeof IntersectionObserver === "function"
        ? new IntersectionObserver((entries) => entries.forEach((e) => visCallbacks.get(e.target)?.(e.isIntersecting)), { rootMargin: "120px" })
        : null;
  if (!visObserver) {
    cb(true);
    return () => {};
  }
  visCallbacks.set(el, cb);
  visObserver.observe(el);
  return () => {
    visCallbacks.delete(el);
    visObserver?.unobserve(el);
  };
}

/** Runs `fn` once just after the next midnight (and again every midnight after), instead of polling every second. */
export function atMidnight(fn: () => void): () => void {
  let t = 0;
  const arm = () => {
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 2);
    t = window.setTimeout(() => {
      fn();
      arm();
    }, Math.min(next.getTime() - now.getTime(), 2147483000));
  };
  arm();
  return () => window.clearTimeout(t);
}

let svgSeq = 0;

/* ============================================================================
 * Clock
 * ============================================================================ */
export const ZONES = (): [string, string][] => [
  ["", t("tblk.zLocal")],
  ["Europe/Istanbul", t("tblk.zIstanbul")],
  ["Europe/Berlin", "Berlin"],
  ["Europe/Vienna", t("tblk.zVienna")],
  ["Europe/Zurich", t("tblk.zZurich")],
  ["Europe/London", t("tblk.zLondon")],
  ["Europe/Paris", "Paris"],
  ["Europe/Moscow", t("tblk.zMoscow")],
  ["Asia/Baku", t("tblk.zBaku")],
  ["Asia/Dubai", "Dubai"],
  ["Asia/Kolkata", "Delhi"],
  ["Asia/Shanghai", t("tblk.zBeijing")],
  ["Asia/Tokyo", "Tokyo"],
  ["Australia/Sydney", t("tblk.zSydney")],
  ["America/New_York", "New York"],
  ["America/Chicago", "Chicago"],
  ["America/Los_Angeles", "Los Angeles"],
  ["America/Sao_Paulo", "São Paulo"],
  ["UTC", "UTC"],
];

export interface TimeParts { y: number; mo: number; d: number; wd: number; h: number; m: number; s: number }
const fmtCache = new Map<string, Intl.DateTimeFormat>();
const EN_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Wall-clock time in a time zone ("" = this computer's zone). An unknown zone falls back to local time. */
export function timeIn(tz: string, now = new Date()): TimeParts {
  const local = { y: now.getFullYear(), mo: now.getMonth(), d: now.getDate(), wd: now.getDay(), h: now.getHours(), m: now.getMinutes(), s: now.getSeconds() };
  if (!tz) return local;
  try {
    let f = fmtCache.get(tz);
    if (!f) {
      f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric", weekday: "short" });
      fmtCache.set(tz, f);
    }
    const p: Record<string, string> = {};
    for (const x of f.formatToParts(now)) p[x.type] = x.value;
    const wd = EN_DAYS.indexOf(p.weekday);
    return { y: +p.year, mo: +p.month - 1, d: +p.day, wd: wd < 0 ? local.wd : wd, h: +p.hour % 24, m: +p.minute, s: +p.second };
  } catch {
    return local;
  }
}

/** "+2 sa" / "−5,5 sa" / "aynı saat" compared with this computer's clock. */
export function zoneOffsetLabel(tz: string, now = new Date()): string {
  if (!tz) return "";
  const a = timeIn(tz, now);
  const diff = Math.round((Date.UTC(a.y, a.mo, a.d, a.h, a.m) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes())) / 900000) / 4;
  if (!diff) return t("tblk.sameTime");
  return `${diff > 0 ? "+" : "−"}${fmtNumber(Math.abs(diff))} ${t("mblk.hours")}`;
}

const CLOCK_ORDER = ["analog", "digital", "minimal", "flip", "rings", "day"] as const;
type ClockVariant = (typeof CLOCK_ORDER)[number];
const CLOCK_LABELS = (): Record<ClockVariant, string> => ({ analog: "Analog", digital: t("tblk.digital"), minimal: t("mblk.plain"), flip: t("mblk.cards"), rings: t("tblk.bn"), day: t("tblk.dayBar") });

/** Watch-like dial: soft gradient face, all twelve numerals, tapered hands, date window. */
function analogSvg(sec: boolean): string {
  const id = `ckf${(++svgSeq).toString(36)}`;
  let ticks = "";
  for (let i = 0; i < 60; i++) {
    if (i % 5 === 0) continue;
    const a = (i * Math.PI) / 30;
    ticks += `<circle cx="${(100 + 87 * Math.sin(a)).toFixed(2)}" cy="${(100 - 87 * Math.cos(a)).toFixed(2)}" r=".9" class="ck-tk"/>`;
  }
  for (let h = 0; h < 12; h++) {
    const a = (h * Math.PI) / 6;
    const r1 = 90, r2 = h % 3 === 0 ? 79 : 83;
    ticks += `<line x1="${(100 + r1 * Math.sin(a)).toFixed(2)}" y1="${(100 - r1 * Math.cos(a)).toFixed(2)}" x2="${(100 + r2 * Math.sin(a)).toFixed(2)}" y2="${(100 - r2 * Math.cos(a)).toFixed(2)}" class="ck-tk big${h % 3 === 0 ? " q" : ""}"/>`;
  }
  const nums = Array.from({ length: 12 }, (_, i) => {
    const n = i || 12;
    const a = (i * Math.PI) / 6;
    const r = 67;
    return `<text x="${(100 + r * Math.sin(a)).toFixed(1)}" y="${(100 - r * Math.cos(a)).toFixed(1)}" text-anchor="middle" dominant-baseline="central" class="ck-num${i % 3 === 0 ? " q" : ""}">${n}</text>`;
  }).join("");
  return `<svg class="ck-svg" viewBox="0 0 200 200" aria-hidden="true">
    <defs><radialGradient id="${id}" cx="50%" cy="36%" r="72%"><stop offset="0" class="ck-f0"/><stop offset="1" class="ck-f1"/></radialGradient></defs>
    <circle cx="100" cy="100" r="98" class="ck-bezel"/>
    <circle cx="100" cy="100" r="94" fill="url(#${id})" class="ck-dial"/>
    <circle cx="100" cy="100" r="76" class="ck-inner"/>
    ${ticks}${nums}
    <g class="ck-date"><rect x="79" y="124" width="42" height="15" rx="4"/><text x="100" y="131.8" text-anchor="middle" dominant-baseline="central" data-date></text></g>
    <path d="M96.6 112 L98.4 56 Q100 50 101.6 56 L103.4 112 Q100 115 96.6 112 Z" class="ck-hh" data-hh/>
    <path d="M97.6 114 L99.1 30 Q100 26 100.9 30 L102.4 114 Q100 117 97.6 114 Z" class="ck-mh" data-mh/>
    ${sec ? `<g class="ck-sh" data-sh><line x1="100" y1="128" x2="100" y2="22"/><circle cx="100" cy="122" r="3.4"/></g>` : ""}
    <circle cx="100" cy="100" r="5.2" class="ck-pin"/><circle cx="100" cy="100" r="1.8" class="ck-pin-in"/></svg>`;
}

const timeText = (sec: boolean) =>
  `<span class="ck-time"><span class="ck-hm" data-hm></span>${sec ? `<span class="ck-sec" data-s></span>` : ""}<span class="ck-ap" data-ap></span></span>`;

function ringsSvg(sec: boolean): string {
  const ring = (r: number, key: string) =>
    `<circle cx="100" cy="100" r="${r}" class="ck-ring-bg"/><circle cx="100" cy="100" r="${r}" class="ck-ring ck-ring-${key}" pathLength="100" stroke-dasharray="0 100" transform="rotate(-90 100 100)" data-ring="${key}"/>`;
  return `<div class="ck-rings"><svg viewBox="0 0 200 200" aria-hidden="true">${ring(90, "h")}${ring(72, "m")}${sec ? ring(54, "s") : ""}</svg><div class="ck-ring-center">${timeText(false)}<small class="ck-ring-d" data-date></small></div></div>
    <div class="ck-legend"><span><i class="h"></i>${t("edm.clock")}</span><span><i class="m"></i>${t("tblk.minute")}</span>${sec ? `<span><i class="s"></i>${t("tblk.second")}</span>` : ""}</div>`;
}

/** Split-flap tiles: the new digit sits under a flap showing the old one, which folds down. */
function flipTiles(sec: boolean): string {
  const tile = (i: number) => `<span class="ck-tile" data-fd="${i}"><b class="ck-cur"></b></span>`;
  const pair = (a: number, cls = "") => `<span class="ck-pair${cls}">${tile(a)}${tile(a + 1)}</span>`;
  return `<div class="ck-flipwrap">${pair(0)}<span class="ck-colon"><i></i><i></i></span>${pair(2)}${sec ? `${pair(4, " sec")}` : ""}<span class="ck-ap" data-ap></span></div>`;
}

/** Short weekday in capitals, Monday = 0 ("PZT" / "MO") */
const dayShortUpper = (i: number) => weekdayShort(i).replace(/\.$/, "").toLocaleUpperCase();
const digitalPanel = (sec: boolean) =>
  `<div class="ck-panel"><div class="ck-wdays">${Array.from({ length: 7 }, (_, i) => `<span data-wd="${(i + 1) % 7}">${dayShortUpper(i)}</span>`).join("")}</div>${timeText(sec)}${sec ? `<div class="ck-secbar"><i data-secbar></i></div>` : ""}</div>`;

/** Friendly line for the minimal look. */
export function greeting(h: number): string {
  if (h >= 5 && h < 11) return t("tblk.morning");
  if (h >= 11 && h < 17) return t("tblk.day");
  if (h >= 17 && h < 22) return t("tblk.evening");
  return t("tblk.night");
}

const BAR_LABELS = () => [t("tblk.bDay"), t("tblk.bWeek"), t("tblk.bMonth"), t("tblk.bYear")];
const dayBars = () =>
  `<div class="ck-bars">${BAR_LABELS().map(
    (l, i) => `<div class="ck-bar b${i}"><span class="ck-bar-l">${l}</span><span class="ck-bar-track"><span class="ck-bar-fill" data-bar="${i}"></span></span><span class="ck-bar-v" data-barv="${i}"></span></div>`
  ).join("")}<div class="ck-left" data-left></div></div>`;

/** "3 sa 05 dk" until midnight. */
export function untilMidnight(tp: TimeParts): string {
  const left = 24 * 60 - (tp.h * 60 + tp.m) - (tp.s ? 1 : 0);
  const h = Math.floor(left / 60), m = left % 60;
  return h ? `${h} ${t("mblk.hours")} ${pad(m)} ${t("mblk.min")}` : `${m} ${t("mblk.min")}`;
}

/** How far the day, week, month and year have gone, 0..1 each. */
export function periodProgress(t: TimeParts): number[] {
  const secs = t.h * 3600 + t.m * 60 + t.s;
  const dayF = secs / 86400;
  const dim = new Date(t.y, t.mo + 1, 0).getDate();
  const start = Date.UTC(t.y, 0, 1);
  const doy = Math.round((Date.UTC(t.y, t.mo, t.d) - start) / 86400000);
  const diy = Math.round((Date.UTC(t.y + 1, 0, 1) - start) / 86400000);
  return [dayF, (((t.wd + 6) % 7) + dayF) / 7, (t.d - 1 + dayF) / dim, (doy + dayF) / diy];
}

function clockDisplay(v: ClockVariant, sec: boolean): string {
  switch (v) {
    case "analog": return `<div class="ck-face">${analogSvg(sec)}</div>`;
    case "digital": return digitalPanel(sec);
    case "flip": return flipTiles(sec);
    case "rings": return ringsSvg(sec);
    case "day": return `<div class="ck-day-top"><span class="ck-dayico" data-dayico></span>${timeText(sec)}</div>${dayBars()}`;
    default: return `<div class="ck-greet" data-greet></div>${timeText(sec)}${sec ? `<div class="ck-minline"><i data-secbar></i></div>` : ""}`;
  }
}

export const ClockBlock = simpleBlock({
  name: "clockBlock",
  marker: "data-clock",
  attrs: {
    label: ["data-label", ""],
    tz: ["data-tz", ""],
    variant: ["data-variant", "analog"],
    color: ["data-color", "#2383e2"],
    seconds: ["data-seconds", "true"],
    hour12: ["data-hour12", "false"],
  },
  render(dom, attrs, patch) {
    const accent = resolveBlockAccentColor(String(attrs.color || ""), "#2383e2");
    const variant: ClockVariant = (CLOCK_ORDER as readonly string[]).includes(String(attrs.variant)) ? (attrs.variant as ClockVariant) : "analog";
    const tz = String(attrs.tz || "");
    const sec = attrs.seconds !== "false";
    const h12 = attrs.hour12 === "true";
    const label = String(attrs.label || "");
    const zoneName = ZONES().find((z) => z[0] === tz)?.[1] ?? tz;
    const title = label || (tz ? zoneName : "");
    const settings = dom.dataset.settings === "1";
    const [vLabel, vNext] = cycle([...CLOCK_ORDER], CLOCK_LABELS(), variant);
    dom.className = `viz-block viz-clock clk-${variant}`;
    dom.style.setProperty("--blk-accent", accent);
    dom.innerHTML = `
      <div class="ck-wrap">
        <div class="ck-display">${clockDisplay(variant, sec)}</div>
        <div class="ck-meta">${title ? `<div class="ck-title">${escapeHtml(title)}</div>` : ""}${variant === "analog" ? `<div class="ck-dt" data-hm></div>` : ""}<div class="ck-sub" data-sub></div></div>
        ${settings ? clockSettings(variant, tz, label, zoneName, sec, h12) : ""}
      </div>
      <div class="vb-tools">
        <button type="button" class="blk-tool-pill" data-var title="${t("tblk.changeView")}">${vLabel}</button>
        <button type="button" class="blk-tool-icon${settings ? " on" : ""}" data-set title="${t("tblk.clockSettings")}">${icons.sliders}</button>
        ${colorBtn(accent)}${DEL_BTN}
      </div>`;
    wireVariant(dom, vNext, patch);
    wireColor(dom, t("tblk.clockColor"), accent, patch);
    wireSettingsToggle(dom);
    if (settings) wireClockSettings(dom, patch);

    const hm = dom.querySelector<HTMLElement>("[data-hm]"), s = dom.querySelector<HTMLElement>("[data-s]");
    const ap = dom.querySelector<HTMLElement>("[data-ap]"), sub = dom.querySelector<HTMLElement>("[data-sub]");
    const hh = dom.querySelector<SVGElement>("[data-hh]"), mh = dom.querySelector<SVGElement>("[data-mh]"), sh = dom.querySelector<SVGElement>("[data-sh]");
    const rings = Array.from(dom.querySelectorAll<SVGCircleElement>("[data-ring]"));
    const tiles = Array.from(dom.querySelectorAll<HTMLElement>("[data-fd]"));
    const bars = Array.from(dom.querySelectorAll<HTMLElement>("[data-bar]"));
    const barVals = Array.from(dom.querySelectorAll<HTMLElement>("[data-barv]"));
    const wdays = Array.from(dom.querySelectorAll<HTMLElement>("[data-wd]"));
    const secbar = dom.querySelector<HTMLElement>("[data-secbar]");
    const dateEl = dom.querySelector<SVGTextElement | HTMLElement>("[data-date]");
    const greet = dom.querySelector<HTMLElement>("[data-greet]"), left = dom.querySelector<HTMLElement>("[data-left]");
    const dayIco = dom.querySelector<HTMLElement>("[data-dayico]");
    // only what changed is written: most seconds touch two or three nodes
    const last: Record<string, string> = {};
    const put = (key: string, el: Element | null | undefined, v: string) => {
      if (!el || last[key] === v) return;
      last[key] = v;
      el.textContent = v;
    };
    let first = true;

    const tick = () => {
      const tm = timeIn(tz);
      const hour = h12 ? tm.h % 12 || 12 : tm.h;
      put("hm", hm, `${pad(hour)}:${pad(tm.m)}`);
      put("s", s, pad(tm.s));
      put("ap", ap, h12 ? (tm.h < 12 ? t("tblk.am") : t("tblk.pm")) : "");
      const rot = (el: SVGElement | null, deg: number) => el?.setAttribute("transform", `rotate(${deg.toFixed(2)} 100 100)`);
      rot(hh, ((tm.h % 12) + tm.m / 60) * 30);
      rot(mh, (tm.m + tm.s / 60) * 6);
      rot(sh, tm.s * 6);
      for (const r of rings) {
        const k = r.dataset.ring;
        const f = k === "h" ? ((tm.h % 12) + tm.m / 60) / 12 : k === "m" ? (tm.m + tm.s / 60) / 60 : tm.s / 60;
        r.setAttribute("stroke-dasharray", `${(f * 100).toFixed(2)} 100`);
      }
      if (tiles.length) {
        const digits = `${pad(hour)}${pad(tm.m)}${pad(tm.s)}`;
        tiles.forEach((tile) => {
          const ch = digits[Number(tile.dataset.fd)] ?? "";
          const cur = tile.querySelector<HTMLElement>(".ck-cur")!;
          const old = cur.textContent || "";
          if (old === ch) return;
          cur.textContent = ch;
          if (first) return;
          // a fresh flap element starts its fold animation by itself (no forced layout)
          const flap = document.createElement("b");
          flap.className = "ck-fold";
          flap.textContent = old;
          tile.querySelector(".ck-fold")?.remove();
          tile.appendChild(flap);
        });
      }
      if (bars.length) {
        periodProgress(tm).forEach((f, i) => {
          const pct = Math.min(100, Math.max(0, f * 100));
          if (bars[i]) bars[i].style.width = `${pct.toFixed(2)}%`;
          put(`bv${i}`, barVals[i], t("stats.percent", { n: Math.floor(pct) }));
        });
        put("left", left, t("tblk.untilMidnight", { d: untilMidnight(tm) }));
      }
      if (dayIco) {
        const night = tm.h < 6 || tm.h >= 20;
        if (last.ico !== String(night)) {
          last.ico = String(night);
          dayIco.innerHTML = night ? icons.moon : icons.sun;
          dayIco.classList.toggle("night", night);
        }
      }
      if (secbar) {
        // fills smoothly over each second; jumps back (no transition) at :00
        secbar.style.transition = tm.s === 0 || first ? "none" : "";
        secbar.style.transform = `scaleX(${((tm.s + 1) / 60).toFixed(4)})`;
      }
      if (wdays.length && last.wd !== String(tm.wd)) {
        last.wd = String(tm.wd);
        wdays.forEach((w) => w.classList.toggle("on", Number(w.dataset.wd) === tm.wd));
      }
      put("date", dateEl, variant === "analog" ? `${dayShortUpper((tm.wd + 6) % 7)} ${tm.d}` : dayMonthShort(new Date(tm.y, tm.mo, tm.d, 12)));
      put("greet", greet, greeting(tm.h));
      put("sub", sub, [fmtDate(new Date(tm.y, tm.mo, tm.d, 12), { weekday: "long", day: "numeric", month: "long" }), zoneOffsetLabel(tz)].filter(Boolean).join(" · "));
      first = false;
    };
    tick();
    // off screen: no work; back on screen: catch up at once
    let visible = true;
    const stopVis = whenVisible(dom, (v) => {
      visible = v;
      if (v && dom.isConnected) tick();
    });
    const stopTick = onSecond(() => {
      if (visible && dom.isConnected) tick();
    });
    return () => {
      stopVis();
      stopTick();
    };
  },
});

function clockSettings(variant: ClockVariant, tz: string, label: string, zoneName: string, sec: boolean, h12: boolean): string {
  const known = ZONES().some((z) => z[0] === tz);
  return `<div class="blk-settings" data-stop>
    <div class="bs-row">
      <label class="bs-field"><span>${t("tblk.timezone")}</span><select data-tz>${(known ? ZONES() : [...ZONES(), [tz, tz] as [string, string]])
        .map(([v, n]) => `<option value="${escapeAttr(v)}"${v === tz ? " selected" : ""}>${escapeHtml(n)}</option>`)
        .join("")}</select></label>
      <label class="bs-field"><span>${t("mblk.title")}</span><input type="text" data-label value="${escapeAttr(label)}" placeholder="${escapeAttr(tz ? zoneName : t("tblk.titleEx"))}" /></label>
    </div>
    <div class="bs-row">
      <label class="bs-check"><input type="checkbox" data-sec${sec ? " checked" : ""} /> Saniyeler</label>
      <label class="bs-check"><input type="checkbox" data-h12${h12 ? " checked" : ""} /> ${t("tblk.h12")}</label>
    </div>
    <div class="bs-styles">${CLOCK_ORDER.map((v) => `<button type="button" class="bs-style${v === variant ? " on" : ""}" data-style="${v}">${CLOCK_LABELS()[v]}</button>`).join("")}</div>
  </div>`;
}

function wireSettingsToggle(dom: HTMLElement) {
  dom.querySelector<HTMLElement>("[data-set]")?.addEventListener("click", (e) => {
    e.stopPropagation();
    dom.dataset.settings = dom.dataset.settings === "1" ? "" : "1";
    dom.dispatchEvent(new Event("lk-redraw"));
  });
}

function wireStyleChips(dom: HTMLElement, patch: Patch) {
  dom.querySelectorAll<HTMLElement>("[data-style]").forEach((b) =>
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      patch({ variant: b.dataset.style });
    })
  );
}

function wireClockSettings(dom: HTMLElement, patch: Patch) {
  const tzSel = dom.querySelector<HTMLSelectElement>("[data-tz]");
  tzSel?.addEventListener("keydown", (e) => e.stopPropagation());
  tzSel?.addEventListener("change", () => patch({ tz: tzSel.value }));
  const lab = dom.querySelector<HTMLInputElement>("[data-label]");
  if (lab) guardInput(lab, (v) => patch({ label: v.trim() }));
  const secBox = dom.querySelector<HTMLInputElement>("[data-sec]");
  secBox?.addEventListener("change", () => patch({ seconds: secBox.checked ? "true" : "false" }));
  const h12Box = dom.querySelector<HTMLInputElement>("[data-h12]");
  h12Box?.addEventListener("change", () => patch({ hour12: h12Box.checked ? "true" : "false" }));
  wireStyleChips(dom, patch);
}

/* ============================================================================
 * Calendar
 * ============================================================================ */
export interface CalEvent { d: string; t: string }

export const isoOf = (dt: Date) => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
export function parseIso(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
  if (!m) return null;
  const dt = new Date(+m[1], +m[2] - 1, +m[3]);
  return dt.getMonth() === +m[2] - 1 ? dt : null;
}
const addDays = (dt: Date, n: number) => new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + n);
const weekNum = (dt: Date) => Number(isoWeek(dt).slice(-2));
const dayOfYear = (dt: Date) => Math.round((Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()) - Date.UTC(dt.getFullYear(), 0, 1)) / 86400000) + 1;

/** The 6x7 (or 5x7, 4x7) day matrix of a month, Monday first. */
export function monthMatrix(year: number, month: number): Date[][] {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  const dim = new Date(year, month + 1, 0).getDate();
  const rows = Math.ceil((lead + dim) / 7);
  return Array.from({ length: rows }, (_, r) => Array.from({ length: 7 }, (_, c) => addDays(first, r * 7 + c - lead)));
}

function relLabel(days: number): string {
  if (days === 0) return t("common.today");
  if (days === 1) return t("tblk.tomorrow");
  if (days < 7) return tn("tblk.inDays", days);
  if (days < 14) return t("tblk.nextWeek");
  return tn("tblk.inWeeks", Math.round(days / 7));
}

const CAL_ORDER = ["month", "mini", "tearoff", "week", "agenda"] as const;
type CalVariant = (typeof CAL_ORDER)[number];
const CAL_LABELS = (): Record<CalVariant, string> => ({ month: t("tblk.bMonth"), mini: t("tblk.mini"), tearoff: t("tblk.tearoff"), week: t("tblk.bWeek"), agenda: t("tblk.agenda") });

type DayEvents = Map<string, { e: CalEvent; i: number }[]>;
const chevL = `<span class="cal-chev-l">${icons.chevRight}</span>`;

/** Title between its arrows ("‹ Aralık 2026 ›"), so the right side stays free for the hover toolbar; "Bugün" only when away from today. */
function calHead(title: string, sub: string, awayFromToday: boolean): string {
  return `<div class="cal-head">
    <button type="button" class="cal-btn cal-arrow" data-nav="-1" title="${t("tblk.prev")}">${chevL}</button>
    <div class="cal-title">${title}</div>
    <button type="button" class="cal-btn cal-arrow" data-nav="1" title="${t("tblk.next")}">${icons.chevRight}</button>
    ${sub ? `<span class="cal-hsub">${sub}</span>` : ""}
    ${awayFromToday ? `<button type="button" class="cal-btn cal-txt" data-today title="${t("tblk.backToday")}">${t("common.today")}</button>` : ""}
  </div>`;
}

function chips(list: { e: CalEvent }[], max: number): string {
  if (!list.length) return "";
  return `<span class="cal-chips">${list.slice(0, max).map((x) => `<span class="cal-chip">${escapeHtml(x.e.t)}</span>`).join("")}${list.length > max ? `<span class="cal-more">+${list.length - max}</span>` : ""}</span><span class="cal-dots">${"<i></i>".repeat(Math.min(3, list.length))}</span>`;
}

function monthGrid(anchor: Date, todayIso: string, sel: string, byDay: DayEvents, weeknums: boolean): string {
  const rows = monthMatrix(anchor.getFullYear(), anchor.getMonth());
  let html = `<div class="cal-grid${weeknums ? " has-wk" : ""}">`;
  if (weeknums) html += `<span class="cal-wh cal-wkh" title="${t("tblk.calWeek")}">KW</span>`;
  html += Array.from({ length: 7 }, (_, i) => weekdayShort(i)).map((d, i) => `<span class="cal-wh${i > 4 ? " we" : ""}">${d}</span>`).join("");
  for (const row of rows) {
    if (weeknums) html += `<span class="cal-wk">${weekNum(row[0])}</span>`;
    row.forEach((dt, c) => {
      const key = isoOf(dt);
      const evs = byDay.get(key) || [];
      const cls = [
        "cal-day",
        dt.getMonth() !== anchor.getMonth() ? "out" : "",
        key === todayIso ? "today" : "",
        key === sel ? "sel" : "",
        c > 4 ? "we" : "",
        evs.length ? "has-ev" : "",
      ].filter(Boolean).join(" ");
      const tip = `${dayMonth(dt)}${evs.length ? ": " + evs.map((x) => x.e.t).join(" · ") : ""}`;
      html += `<button type="button" class="${cls}" data-day="${key}" title="${escapeAttr(tip)}"><span class="cal-n">${dt.getDate()}</span>${chips(evs, 2)}</button>`;
    });
  }
  return html + `</div>`;
}

function dayPanel(key: string, list: { e: CalEvent; i: number }[], closable: boolean): string {
  const dt = parseIso(key)!;
  return `<div class="cal-panel" data-stop>
    <div class="cal-panel-head"><span>${dayMonth(dt)} <small>${dayLong(dt.getDay())}</small></span>${closable ? `<button type="button" class="cal-x" data-close title="${t("common.close")}">${icons.close}</button>` : ""}</div>
    ${list.map((x) => `<div class="cal-ev"><i></i><input class="cal-ev-inp" data-ev="${x.i}" value="${escapeAttr(x.e.t)}" /><button type="button" class="cal-x" data-del-ev="${x.i}" title="${t("common.delete")}">${icons.close}</button></div>`).join("")}
    <input class="cal-add" data-add="${key}" placeholder="${t("tblk.addEvent")}" />
  </div>`;
}

export const CalendarBlock = simpleBlock({
  name: "calendarBlock",
  marker: "data-calendar",
  attrs: {
    variant: ["data-variant", "month"],
    color: ["data-color", "#2383e2"],
    events: ["data-events", "[]"],
    weeknums: ["data-weeknums", "false"],
  },
  render(dom, attrs, patch) {
    const accent = resolveBlockAccentColor(String(attrs.color || ""), "#2383e2");
    const variant: CalVariant = (CAL_ORDER as readonly string[]).includes(String(attrs.variant)) ? (attrs.variant as CalVariant) : "month";
    const weeknums = attrs.weeknums === "true";
    const events = parseList<CalEvent>(attrs.events, []).filter((e) => e && typeof e.t === "string" && parseIso(String(e.d)));
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayIso = isoOf(today);
    const anchor = parseIso(dom.dataset.anchor || "") || today;
    // the leaf calendar always shows its own day; the others only after a click
    const sel = variant === "tearoff" ? isoOf(anchor) : dom.dataset.sel || "";
    const byDay: DayEvents = new Map();
    events.forEach((e, i) => {
      const l = byDay.get(e.d) || [];
      l.push({ e, i });
      byDay.set(e.d, l);
    });
    const [vLabel, vNext] = cycle([...CAL_ORDER], CAL_LABELS(), variant);
    const settings = dom.dataset.settings === "1";
    dom.className = `viz-block viz-calendar calv-${variant}`;
    dom.style.setProperty("--blk-accent", accent);

    let body = "";
    if (variant === "month" || variant === "mini") {
      const away = anchor.getMonth() !== today.getMonth() || anchor.getFullYear() !== today.getFullYear();
      body = calHead(`<span class="cal-m">${monthLong(anchor.getMonth())}</span><span class="cal-y">${anchor.getFullYear()}</span>`, "", away)
        + monthGrid(anchor, todayIso, sel, byDay, weeknums)
        + (sel ? dayPanel(sel, byDay.get(sel) || [], true) : "");
    } else if (variant === "week") {
      const mon = addDays(anchor, -((anchor.getDay() + 6) % 7));
      const sun = addDays(mon, 6);
      const range = mon.getMonth() === sun.getMonth()
        ? fmtDateRange(mon, sun, { day: "numeric", month: "long" })
        : fmtDateRange(mon, sun, { day: "numeric", month: "short" });
      body = calHead(`<span class="cal-m">${range}</span>`, `KW ${weekNum(mon)}`, !(today >= mon && today <= sun))
        + `<div class="cal-week">${Array.from({ length: 7 }, (_, i) => {
          const dt = addDays(mon, i);
          const key = isoOf(dt);
          const evs = byDay.get(key) || [];
          const cls = ["cal-wcol", key === todayIso ? "today" : "", key === sel ? "sel" : "", i > 4 ? "we" : ""].filter(Boolean).join(" ");
          return `<button type="button" class="${cls}" data-day="${key}"><span class="cal-wd">${weekdayShort(i)}</span><span class="cal-wn">${dt.getDate()}</span><span class="cal-wevs">${evs.map((x) => `<span class="cal-chip">${escapeHtml(x.e.t)}</span>`).join("")}</span></button>`;
        }).join("")}</div>`
        + (sel ? dayPanel(sel, byDay.get(sel) || [], true) : "");
    } else if (variant === "tearoff") {
      const isToday = isoOf(anchor) === todayIso;
      body = `<div class="cal-tear">
          <div class="cal-tear-top"><span class="cal-tear-rings"><i></i><i></i></span>${monthLong(anchor.getMonth())} ${anchor.getFullYear()}${isToday ? `<span class="cal-tear-flag">${t("common.today")}</span>` : ""}</div>
          <div class="cal-tear-body">
            <button type="button" class="cal-btn" data-nav="-1" title="${t("tblk.prevDay")}">${chevL}</button>
            <div class="cal-tear-mid">
              <div class="cal-tear-n${isToday ? "" : " other"}">${anchor.getDate()}</div>
              <div class="cal-tear-wd">${dayLong(anchor.getDay())}</div>
              <div class="cal-tear-meta">${t("tblk.kwDay", { kw: weekNum(anchor), n: dayOfYear(anchor) })}${isToday ? "" : ` · <button type="button" class="cal-link" data-today>${t("common.today")}</button>`}</div>
            </div>
            <button type="button" class="cal-btn" data-nav="1" title="${t("tblk.nextDay")}">${icons.chevRight}</button>
          </div>
          ${dayPanel(sel, byDay.get(sel) || [], false)}
        </div>`;
    } else {
      const upcoming = events
        .map((e, i) => ({ e, i, dt: parseIso(e.d)! }))
        .filter((x) => x.dt >= today)
        .sort((a, b) => a.dt.getTime() - b.dt.getTime() || a.i - b.i)
        .slice(0, 8);
      const past = events.length - events.filter((e) => parseIso(e.d)! >= today).length;
      body = `<div class="cal-agenda">
          <div class="cal-today"><span class="cal-today-wd">${dayLong(today.getDay())}</span><span class="cal-today-n">${today.getDate()}</span><span class="cal-today-m">${monthLong(today.getMonth())} ${today.getFullYear()}</span></div>
          <div class="cal-ag-main">
            <div class="cal-ag-head">${t("tblk.upcoming")}${past ? `<span class="cal-ag-past" title="${t("tblk.pastTip")}">${past} ${t("tblk.past")}</span>` : ""}</div>
            <div class="cal-ag-list">${upcoming.length ? upcoming.map((x) => {
              const days = Math.round((x.dt.getTime() - today.getTime()) / 86400000);
              return `<div class="cal-ag-row${days === 0 ? " now" : days < 7 ? " soon" : ""}"><span class="cal-ag-date"><b>${x.dt.getDate()}</b><small>${monthShort(x.dt.getMonth())}</small></span><span class="cal-ag-t" title="${escapeAttr(x.e.t)}">${escapeHtml(x.e.t)}</span><span class="cal-ag-rel">${relLabel(days)}</span><button type="button" class="cal-x" data-del-ev="${x.i}" title="${t("common.delete")}">${icons.close}</button></div>`;
            }).join("") : `<div class="cal-empty">${t("tblk.noUpcoming")}</div>`}</div>
            <div class="cal-ag-add" data-stop><input type="date" class="cal-ag-date-inp" value="${todayIso}" title="${t("mblk.date")}" /><input class="cal-add" data-add-dated placeholder="${t("tblk.addEvent")}" /></div>
          </div>
        </div>`;
    }

    dom.innerHTML = `
      <div class="cal-wrap">${body}
        ${settings ? `<div class="blk-settings" data-stop>
          <div class="bs-row"><label class="bs-check"><input type="checkbox" data-wkn${weeknums ? " checked" : ""} /> ${t("tblk.weekNums")}</label></div>
          <div class="bs-styles">${CAL_ORDER.map((v) => `<button type="button" class="bs-style${v === variant ? " on" : ""}" data-style="${v}">${CAL_LABELS()[v]}</button>`).join("")}</div>
        </div>` : ""}
      </div>
      <div class="vb-tools">
        <button type="button" class="blk-tool-pill" data-var title="${t("tblk.changeView")}">${vLabel}</button>
        <button type="button" class="blk-tool-icon${settings ? " on" : ""}" data-set title="${t("tblk.calSettings")}">${icons.sliders}</button>
        ${colorBtn(accent)}${DEL_BTN}
      </div>`;

    const redraw = () => dom.dispatchEvent(new Event("lk-redraw"));
    const save = (list: CalEvent[]) => {
      const sorted = list.map((e, i) => ({ e, i })).sort((a, b) => a.e.d.localeCompare(b.e.d) || a.i - b.i).map((x) => x.e);
      patch({ events: JSON.stringify(sorted) });
    };
    const on = (sel: string, fn: (el: HTMLElement) => void) =>
      dom.querySelectorAll<HTMLElement>(sel).forEach((el) =>
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          fn(el);
        })
      );

    wireVariant(dom, vNext, patch);
    wireColor(dom, t("tblk.calColor"), accent, patch);
    wireSettingsToggle(dom);
    wireStyleChips(dom, patch);
    const wkn = dom.querySelector<HTMLInputElement>("[data-wkn]");
    wkn?.addEventListener("change", () => patch({ weeknums: wkn.checked ? "true" : "false" }));

    on("[data-nav]", (b) => {
      const n = Number(b.dataset.nav);
      const next = variant === "tearoff" ? addDays(anchor, n) : variant === "week" ? addDays(anchor, 7 * n) : new Date(anchor.getFullYear(), anchor.getMonth() + n, 1);
      dom.dataset.anchor = isoOf(next);
      redraw();
    });
    on("[data-today]", () => {
      dom.dataset.anchor = "";
      dom.dataset.sel = variant === "tearoff" ? "" : todayIso;
      redraw();
    });
    on("[data-day]", (b) => {
      const key = b.dataset.day!;
      dom.dataset.sel = key === sel ? "" : key;
      const dt = parseIso(key)!;
      if ((variant === "month" || variant === "mini") && dt.getMonth() !== anchor.getMonth()) dom.dataset.anchor = key;
      redraw();
      if (key !== sel) requestAnimationFrame(() => dom.querySelector<HTMLInputElement>(".cal-add")?.focus());
    });
    on("[data-close]", () => {
      dom.dataset.sel = "";
      redraw();
    });
    on("[data-del-ev]", (b) => save(events.filter((_, i) => i !== Number(b.dataset.delEv))));
    dom.querySelectorAll<HTMLInputElement>("[data-ev]").forEach((inp) =>
      guardInput(inp, (v) => {
        const i = Number(inp.dataset.ev);
        const t = v.trim();
        save(t ? events.map((e, j) => (j === i ? { ...e, t } : e)) : events.filter((_, j) => j !== i));
      })
    );
    const add = dom.querySelector<HTMLInputElement>(".cal-add");
    if (add) {
      const dateInp = dom.querySelector<HTMLInputElement>(".cal-ag-date-inp");
      dateInp?.addEventListener("keydown", (e) => e.stopPropagation());
      // keep typing after Enter; a click elsewhere must not pull the focus back
      add.addEventListener("keydown", (e) => {
        if (e.key === "Enter") dom.dataset.refocus = "1";
      });
      guardInput(add, (v) => {
        const t = v.trim();
        const d = add.dataset.add || dateInp?.value || "";
        if (!t || !parseIso(d)) {
          delete dom.dataset.refocus;
          return;
        }
        save([...events, { d, t }]);
      });
      if (dom.dataset.refocus === "1") {
        delete dom.dataset.refocus;
        requestAnimationFrame(() => add.focus());
      }
    }

    // after midnight "today" moves on (one timer to midnight instead of a check every second)
    return atMidnight(() => {
      if (dom.isConnected) redraw();
    });
  },
});

export const TIME_BLOCKS = [ClockBlock, CalendarBlock];
