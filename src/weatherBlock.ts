/* ============================================================================
 * Weather block. Forecast from Open-Meteo (no account or key). The note only
 * stores the place and the settings; the forecast is cached on this computer
 * (localStorage, per place), so the block still shows the last forecast offline
 * and refreshes at most every 30 minutes when online. Five looks.
 * ============================================================================ */
import { api } from "./api";
import { resolveBlockAccentColor } from "./colorStudio";
import { icons } from "./icons";
import { colorBtn, cycle, DEL_BTN, simpleBlock, wireColor, wireVariant } from "./moreBlocks";
import { whenVisible } from "./timeBlocks";
import { escapeAttr, escapeHtml } from "./visualBlocks";
import { wmo, wxIcon, type WxKind } from "./weatherIcons";
import { fmtDate, getLang, t } from "./i18n";

export interface Forecast {
  /** when it was fetched (ms) */
  at: number;
  /** seconds east of UTC at the place */
  off: number;
  cur: { t: number; f: number; h: number; w: number; c: number; day: boolean; time: string };
  hourly: { time: string[]; t: number[]; c: number[]; p: number[]; day: number[] };
  daily: { time: string[]; c: number[]; max: number[]; min: number[]; p: number[]; rise: string[]; set: string[]; uv: number[] };
}
export interface Place {
  name: string;
  lat: number;
  lon: number;
  sub: string;
}

export const STALE_MS = 30 * 60 * 1000;
const CACHE_PREFIX = "lk-wx:";
export const cacheKey = (lat: number, lon: number) => `${CACHE_PREFIX}${lat.toFixed(2)},${lon.toFixed(2)}`;

export function forecastUrl(lat: number, lon: number): string {
  const q = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,is_day,weather_code,wind_speed_10m",
    hourly: "temperature_2m,weather_code,precipitation_probability,is_day",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,uv_index_max",
    timezone: "auto",
    forecast_days: "7",
  });
  return `https://api.open-meteo.com/v1/forecast?${q}`;
}

const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const nums = (v: unknown) => (Array.isArray(v) ? v.map((x) => num(x)) : []);
const strs = (v: unknown) => (Array.isArray(v) ? v.map((x) => String(x ?? "")) : []);

/** Open-Meteo answer → the compact form kept in the cache. Throws when it is not a forecast. */
export function parseForecast(j: any, at = Date.now()): Forecast {
  if (!j || !j.current || !j.hourly || !j.daily) throw new Error(t("wx.failed"));
  const c = j.current, h = j.hourly, d = j.daily;
  return {
    at,
    off: num(j.utc_offset_seconds),
    cur: { t: num(c.temperature_2m), f: num(c.apparent_temperature), h: num(c.relative_humidity_2m), w: num(c.wind_speed_10m), c: num(c.weather_code), day: num(c.is_day, 1) === 1, time: String(c.time || "") },
    hourly: { time: strs(h.time), t: nums(h.temperature_2m), c: nums(h.weather_code), p: nums(h.precipitation_probability), day: nums(h.is_day) },
    daily: { time: strs(d.time), c: nums(d.weather_code), max: nums(d.temperature_2m_max), min: nums(d.temperature_2m_min), p: nums(d.precipitation_probability_max), rise: strs(d.sunrise), set: strs(d.sunset), uv: nums(d.uv_index_max) },
  };
}

/** Geocoding answer → places (Turkish names when known). */
export function parsePlaces(j: any): Place[] {
  const rows = Array.isArray(j?.results) ? j.results : [];
  return rows
    .filter((r: any) => typeof r?.latitude === "number" && typeof r?.longitude === "number" && r?.name)
    .slice(0, 6)
    .map((r: any) => ({ name: String(r.name), lat: r.latitude, lon: r.longitude, sub: [r.admin1, r.country].filter(Boolean).join(", ") }));
}

/** "YYYY-MM-DDTHH" of `now` at the place (utc offset in seconds). */
export function localHourKey(now: number, off: number): string {
  return new Date(now + off * 1000).toISOString().slice(0, 13);
}

/**
 * What to show as "now": the measured values while fresh (< 1 h), otherwise
 * the hourly forecast for the current hour at the place (offline, old cache).
 */
export function nowView(fc: Forecast, now = Date.now()): { t: number; c: number; day: boolean; idx: number; live: boolean } {
  const key = localHourKey(now, fc.off);
  let idx = fc.hourly.time.findIndex((t) => t.slice(0, 13) === key);
  if (idx < 0) idx = Math.max(0, fc.hourly.time.findIndex((t) => t.slice(0, 13) === fc.cur.time.slice(0, 13)));
  const live = now - fc.at < 60 * 60 * 1000;
  if (live || idx < 0 || fc.hourly.t[idx] === undefined) return { t: fc.cur.t, c: fc.cur.c, day: fc.cur.day, idx, live };
  return { t: fc.hourly.t[idx], c: fc.hourly.c[idx], day: fc.hourly.day[idx] === 1, idx, live };
}

export const toUnit = (c: number, unit: string) => Math.round(unit === "f" ? c * 1.8 + 32 : c);

/* ---------- cache + fetching (one request per place at a time) ---------- */
const inflight = new Map<string, Promise<Forecast>>();
export function readCache(lat: number, lon: number): Forecast | null {
  try {
    const raw = localStorage.getItem(cacheKey(lat, lon));
    return raw ? (JSON.parse(raw) as Forecast) : null;
  } catch {
    return null;
  }
}
export function ensureForecast(lat: number, lon: number, force = false): Promise<Forecast> | null {
  const key = cacheKey(lat, lon);
  const cached = readCache(lat, lon);
  if (!force && cached && Date.now() - cached.at < STALE_MS) return null;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return null;
  const running = inflight.get(key);
  if (running) return running;
  const p = api
    .webGet(forecastUrl(lat, lon))
    .then((txt) => {
      const fc = parseForecast(JSON.parse(txt));
      try {
        localStorage.setItem(key, JSON.stringify(fc));
      } catch {
        /* storage full: still shown this time */
      }
      window.dispatchEvent(new CustomEvent("lk-wx", { detail: key }));
      return fc;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}
export async function searchPlaces(q: string): Promise<Place[]> {
  const u = `https://geocoding-api.open-meteo.com/v1/search?${new URLSearchParams({ name: q.trim(), count: "6", language: getLang(), format: "json" })}`;
  return parsePlaces(JSON.parse(await api.webGet(u)));
}

/* ---------- markup helpers ---------- */
const dayName = (iso: string, i: number, long = false) =>
  i === 0 ? t("common.today") : fmtDate(new Date(`${iso}T12:00:00Z`), { weekday: long ? "long" : "short", timeZone: "UTC" });
const hm = (iso: string) => iso.slice(11, 16);

const CUTE_LINES = (): Record<WxKind, [string, string]> => ({
  clear: [t("wx.l1"), t("wx.l2")],
  partly: [t("wx.l3"), t("wx.l4")],
  cloudy: [t("wx.l5"), t("wx.l6")],
  fog: [t("wx.l7"), t("wx.l8")],
  drizzle: [t("wx.l9"), t("wx.l10")],
  rain: [t("wx.l11"), t("wx.l12")],
  showers: [t("wx.l13"), t("wx.l14")],
  sleet: [t("wx.l15"), t("wx.l16")],
  snow: [t("wx.l17"), t("wx.l18")],
  thunder: [t("wx.l19"), t("wx.l20")],
});

/** Background tone of the "Gökyüzü" look. */
function skyTone(kind: WxKind, day: boolean): string {
  if (!day) return kind === "clear" || kind === "partly" ? "night" : kind === "thunder" ? "storm" : "night-cloud";
  return ({ clear: "clear", partly: "clear", cloudy: "cloud", fog: "fog", drizzle: "rain", rain: "rain", showers: "rain", sleet: "snow", snow: "snow", thunder: "storm" } as Record<WxKind, string>)[kind];
}

const VARIANTS = ["sky", "cute", "minimal", "week", "widget"] as const;
type Variant = (typeof VARIANTS)[number];
const VARIANT_LABELS = (): Record<Variant, string> => ({ sky: t("wx.sky"), cute: t("wx.cute"), minimal: t("mblk.plain"), week: t("wx.weekly"), widget: t("tblk.mini") });

function ago(ms: number): string {
  const m = Math.round(ms / 60000);
  if (m < 2) return t("wx.justNow");
  if (m < 60) return t("wx.minAgo", { n: m });
  const h = Math.round(m / 60);
  return h < 48 ? t("wx.hoursAgo", { n: h }) : t("wx.daysAgo", { n: Math.round(h / 24) });
}

export const WeatherBlock = simpleBlock({
  name: "weatherBlock",
  marker: "data-weather",
  attrs: {
    place: ["data-place", ""],
    lat: ["data-lat", ""],
    lon: ["data-lon", ""],
    variant: ["data-variant", "sky"],
    unit: ["data-unit", "c"],
    color: ["data-color", "#3b82f6"],
  },
  render(dom, attrs, patch) {
    const accent = resolveBlockAccentColor(String(attrs.color || ""), "#3b82f6");
    const variant: Variant = (VARIANTS as readonly string[]).includes(String(attrs.variant)) ? (attrs.variant as Variant) : "sky";
    const unit = attrs.unit === "f" ? "f" : "c";
    const lat = parseFloat(String(attrs.lat)), lon = parseFloat(String(attrs.lon));
    const hasPlace = Number.isFinite(lat) && Number.isFinite(lon);
    const fc = hasPlace ? readCache(lat, lon) : null;
    const searching = !hasPlace || dom.dataset.search === "1";
    const [vLabel, vNext] = cycle([...VARIANTS], VARIANT_LABELS(), variant);
    const deg = (c: number) => `${toUnit(c, unit)}°`;
    const placeName = escapeHtml(String(attrs.place || t("wx.place")));

    let main = "";
    let tone = "clear";
    if (!searching && fc) {
      const nv = nowView(fc);
      const { kind, tr } = wmo(nv.c);
      tone = skyTone(kind, nv.day);
      const cute = variant === "cute";
      const big = wxIcon(kind, { night: !nv.day, cute });
      const d0 = { max: fc.daily.max[0], min: fc.daily.min[0] };
      const stale = Date.now() - fc.at > STALE_MS;
      const foot = `<div class="wx-foot">${stale ? `<span title="${t("wx.staleTip")}">${icons.clock} ${ago(Date.now() - fc.at)}</span>` : ""}<span class="wx-credit">Open-Meteo</span></div>`;
      const hours = (n: number, cls = "") => {
        const from = Math.max(0, nv.idx);
        const cells = [];
        for (let i = from; i < Math.min(fc.hourly.time.length, from + n); i++) {
          const w = wmo(fc.hourly.c[i]);
          cells.push(`<div class="wx-h ${cls}"><small>${i === from ? t("lblk.now") : hm(fc.hourly.time[i])}</small>${wxIcon(w.kind, { night: fc.hourly.day[i] === 0, cute, still: true })}<b>${deg(fc.hourly.t[i])}</b>${fc.hourly.p[i] >= 30 ? `<em>${t("stats.percent", { n: fc.hourly.p[i] })}</em>` : ""}</div>`);
        }
        return `<div class="wx-hours">${cells.join("")}</div>`;
      };
      const loAll = Math.min(...fc.daily.min), hiAll = Math.max(...fc.daily.max);
      const days = (n: number, long = false) =>
        fc.daily.time.slice(0, n).map((day, i) => {
          const w = wmo(fc.daily.c[i]);
          const l = ((fc.daily.min[i] - loAll) / Math.max(1, hiAll - loAll)) * 100, r = ((fc.daily.max[i] - loAll) / Math.max(1, hiAll - loAll)) * 100;
          return `<div class="wx-d"><span class="wx-dn">${dayName(day, i, long)}</span>${wxIcon(w.kind, { cute, still: true })}<em>${fc.daily.p[i] >= 30 ? t("stats.percent", { n: fc.daily.p[i] }) : ""}</em><span class="wx-lo">${deg(fc.daily.min[i])}</span><span class="wx-range"><i style="left:${l.toFixed(0)}%;right:${(100 - r).toFixed(0)}%"></i></span><span class="wx-hi">${deg(fc.daily.max[i])}</span></div>`;
        }).join("");
      const stats = `<div class="wx-stats">
          <span title="${t("wx.feels")}">${icons.thermo}<b>${deg(fc.cur.f)}</b><small>${t("wx.feels")}</small></span>
          <span title="${t("wx.humidity")}">${icons.droplet}<b>${t("stats.percent", { n: Math.round(fc.cur.h) })}</b><small>${t("wx.humidity")}</small></span>
          <span title="${t("wx.wind")}">${icons.wind}<b>${Math.round(fc.cur.w)}</b><small>${t("wx.kmh")}</small></span>
          <span title="${t("wx.sun")}">${icons.sunrise}<b>${hm(fc.daily.rise[0] || "")}</b><small>${hm(fc.daily.set[0] || "")}</small></span>
        </div>`;
      const head = `<button type="button" class="wx-place" data-place title="${t("wx.changePlace")}">${icons.pin2}<span>${placeName}</span></button>`;
      if (variant === "sky")
        main = `${head}<div class="wx-now"><div class="wx-big">${big}</div><div class="wx-temp"><b>${deg(nv.t)}</b><span>${tr}</span><small>${t("wx.highLow", { hi: deg(d0.max), lo: deg(d0.min) })}</small></div></div>${hours(8)}${stats}${foot}`;
      else if (variant === "cute")
        main = `${head}<div class="wx-now"><div class="wx-big">${big}</div><div class="wx-temp"><b>${deg(nv.t)}</b><span>${tr}</span><small>${deg(d0.max)} / ${deg(d0.min)}</small></div></div><div class="wx-bubble">${CUTE_LINES()[kind][nv.day ? 0 : 1]}</div><div class="wx-cards">${fc.daily.time.slice(1, 4).map((t, j) => { const i = j + 1; const w = wmo(fc.daily.c[i]); return `<div class="wx-card"><small>${dayName(t, i)}</small>${wxIcon(w.kind, { cute: true, still: true })}<b>${deg(fc.daily.max[i])}</b><span>${deg(fc.daily.min[i])}</span></div>`; }).join("")}</div>${foot}`;
      else if (variant === "minimal")
        main = `${head}<div class="wx-now"><div class="wx-big">${big}</div><div class="wx-temp"><b>${deg(nv.t)}</b><span>${tr} · ${deg(d0.max)} / ${deg(d0.min)}</span></div></div>${stats}${foot}`;
      else if (variant === "week")
        main = `<div class="wx-wk-head">${head}<span class="wx-wk-now">${wxIcon(kind, { night: !nv.day, still: true })}<b>${deg(nv.t)}</b><small>${tr}</small></span></div><div class="wx-days">${days(7, true)}</div>${foot}`;
      else
        main = `${head}<div class="wx-mini">${big}<b>${deg(nv.t)}</b></div><small class="wx-mini-sub">${tr}</small><small class="wx-mini-sub">${deg(d0.max)} / ${deg(d0.min)}</small>`;
    } else if (!searching) {
      main = `<button type="button" class="wx-place" data-place>${icons.pin2}<span>${placeName}</span></button><div class="wx-wait">${wxIcon("partly", { cute: variant === "cute" })}<span class="wx-msg">${t("wx.loading")}</span></div>`;
    }

    const search = searching
      ? `<div class="wx-search" data-stop>
          <div class="wx-s-title">${icons.pin2}<b>${hasPlace ? t("wx.changePlace") : t("wx.pickCity")}</b></div>
          <div class="wx-s-row"><input class="wx-s-input" placeholder="${t("wx.searchCity")}" value="${escapeAttr(dom.dataset.q || "")}" />${hasPlace ? `<button type="button" class="wx-s-btn" data-cancel>${t("common.cancel")}</button>` : ""}</div>
          <div class="wx-s-res"></div>
        </div>`
      : "";

    dom.className = `viz-block viz-weather wxv-${variant} wx-tone-${tone}${searching ? " wx-searching" : ""}`;
    dom.style.setProperty("--blk-accent", accent);
    dom.innerHTML = `<div class="wx-wrap">${search}${main}</div>
      <div class="vb-tools">
        <button type="button" class="blk-tool-pill" data-var title="${t("tblk.changeView")}">${vLabel}</button>
        <button type="button" class="blk-tool-pill" data-unit title="${t("wx.unit")}">${unit === "f" ? "°F" : "°C"}</button>
        ${hasPlace ? `<button type="button" class="blk-tool-icon" data-refresh title="${t("wx.refresh")}">${icons.refresh}</button>` : ""}
        ${colorBtn(accent)}${DEL_BTN}
      </div>`;

    const redraw = () => dom.dispatchEvent(new Event("lk-redraw"));
    wireVariant(dom, vNext, patch);
    wireColor(dom, t("wx.wxColor"), accent, patch);
    const click = (sel: string, fn: () => void) =>
      dom.querySelector<HTMLElement>(sel)?.addEventListener("click", (e) => {
        e.stopPropagation();
        fn();
      });
    click("[data-unit]", () => patch({ unit: unit === "f" ? "c" : "f" }));
    click("[data-place]", () => {
      dom.dataset.search = "1";
      redraw();
    });
    click("[data-cancel]", () => {
      dom.dataset.search = "";
      dom.dataset.q = "";
      redraw();
    });

    const setMsg = (txt: string) => {
      const m = dom.querySelector<HTMLElement>(".wx-msg");
      if (m) m.textContent = txt;
    };
    const load = (force = false) => {
      if (!hasPlace) return;
      const p = ensureForecast(lat, lon, force);
      if (!p) {
        if (!fc) setMsg(navigator.onLine === false ? t("wx.offline") : t("wx.loading"));
        return;
      }
      dom.querySelector("[data-refresh]")?.classList.add("spin");
      p.catch((err) => {
        dom.querySelector("[data-refresh]")?.classList.remove("spin");
        if (!fc) setMsg(`${t("wx.failedDot")} ${err?.message || err || ""}`.trim());
      });
    };
    click("[data-refresh]", () => load(true));

    /* place search */
    const input = dom.querySelector<HTMLInputElement>(".wx-s-input");
    if (input) {
      const res = dom.querySelector<HTMLElement>(".wx-s-res")!;
      let timer = 0, ticket = 0;
      const run = () => {
        const q = input.value.trim();
        dom.dataset.q = input.value;
        if (q.length < 2) {
          res.innerHTML = "";
          return;
        }
        const my = ++ticket;
        res.innerHTML = `<div class="wx-s-note">${t("wx.searching")}</div>`;
        searchPlaces(q)
          .then((list) => {
            if (my !== ticket) return;
            res.innerHTML = list.length
              ? list.map((p, i) => `<button type="button" class="wx-s-item" data-i="${i}"><b>${escapeHtml(p.name)}</b><small>${escapeHtml(p.sub)}</small></button>`).join("")
              : `<div class="wx-s-note">${escapeHtml(t("wx.notFound", { q }))}</div>`;
            res.querySelectorAll<HTMLElement>("[data-i]").forEach((b) =>
              b.addEventListener("click", (e) => {
                e.stopPropagation();
                const p = list[Number(b.dataset.i)];
                dom.dataset.search = "";
                dom.dataset.q = "";
                patch({ place: p.name, lat: p.lat.toFixed(4), lon: p.lon.toFixed(4) });
              })
            );
          })
          .catch(() => {
            if (my === ticket) res.innerHTML = `<div class="wx-s-note">${t("wx.searchFailed")}</div>`;
          });
      };
      input.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Enter") {
          window.clearTimeout(timer);
          run();
        } else if (e.key === "Escape" && hasPlace) {
          dom.dataset.search = "";
          redraw();
        }
      });
      input.addEventListener("input", () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(run, 350);
      });
      ["mousedown", "paste", "keyup", "keypress"].forEach((ev) => input.addEventListener(ev, (e) => e.stopPropagation()));
      if (dom.dataset.search === "1" || dom.dataset.q) requestAnimationFrame(() => input.focus());
      if (input.value.trim().length >= 2) run();
    }

    /* updates: another block (or this one) fetched this place; refresh every 15 minutes; back online */
    const key = hasPlace ? cacheKey(lat, lon) : "";
    const onWx = (e: Event) => {
      if ((e as CustomEvent).detail === key && !searching) redraw();
    };
    const onOnline = () => load();
    window.addEventListener("lk-wx", onWx);
    window.addEventListener("online", onOnline);
    const timer = window.setInterval(() => (fc && Date.now() - fc.at > STALE_MS ? load() : redraw()), 15 * 60 * 1000);
    if (!searching) load();
    // icon motion only while the block is on screen
    const stopVis = whenVisible(dom, (v) => dom.classList.toggle("wx-paused", !v));
    return () => {
      stopVis();
      window.removeEventListener("lk-wx", onWx);
      window.removeEventListener("online", onOnline);
      window.clearInterval(timer);
    };
  },
});
