// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { LiveNoteEditor } from "../editor";
import { diffNotes, episodeLabel } from "../stats";
import { cacheKey, forecastUrl, localHourKey, nowView, parseForecast, parsePlaces, readCache, toUnit } from "../weatherBlock";
import { wmo, wxIcon } from "../weatherIcons";

const emptyRect = { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON() {} };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(Range.prototype as any).getClientRects = () => [];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(Range.prototype as any).getBoundingClientRect = () => emptyRect;
const noop = () => {};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const callbacks: any = new Proxy({}, { get: () => noop });
let editors: LiveNoteEditor[] = [];
function load(md: string): LiveNoteEditor {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const ed = new LiveNoteEditor(host, md, callbacks);
  editors.push(ed);
  return ed;
}
afterEach(() => {
  editors.forEach((e) => e.destroy());
  editors = [];
  document.body.innerHTML = "";
  localStorage.clear();
});
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function div(marker: string, attrs: Record<string, unknown>): string {
  const parts = Object.entries(attrs).map(([k, v]) => `data-${k}="${esc(typeof v === "string" ? v : JSON.stringify(v))}"`);
  return `<div data-${marker}="true" ${parts.join(" ")}></div>`;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const nodeOf = (ed: LiveNoteEditor, type: string): any => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let found: any;
  ed.editor.state.doc.descendants((n) => {
    if (n.type.name === type) found ??= n;
    return true;
  });
  return found;
};
const SAT = new Date(2026, 11, 5, 19, 40);

/* ------------------------------------------------------------------ watch log */
describe("watch log (series & film shelf history)", () => {
  const shelf = (items: unknown[]) => div("media", { bid: "m1", items });
  it("logs finished films, every episode stepped forward and steps back", () => {
    const a = shelf([{ id: "1", k: "series", t: "Dark", st: "watching", s: 2, e: 4 }, { id: "2", k: "movie", t: "Zodiac", st: "plan" }]);
    const b = shelf([{ id: "1", k: "series", t: "Dark", st: "watching", s: 2, e: 6 }, { id: "2", k: "movie", t: "Zodiac", st: "done" }]);
    const ev = diffNotes(a, b, SAT);
    expect(ev.map((e) => [e.k, e.a, e.x])).toEqual([
      ["media", "done", "Dark · S2 B5"],
      ["media", "done", "Dark · S2 B6"],
      ["media", "done", "Zodiac"],
    ]);
    expect(diffNotes(b, a, SAT).map((e) => [e.a, e.x])).toEqual([
      ["undo", "Dark · S2 B6"],
      ["undo", "Dark · S2 B5"],
      ["undo", "Zodiac"],
    ]);
  });
  it("logs a new season from episode 1, new and removed titles, and caps typos", () => {
    const a = shelf([{ id: "1", k: "series", t: "Dark", st: "watching", s: 1, e: 10 }, { id: "3", k: "movie", t: "Her", st: "plan" }]);
    const b = shelf([{ id: "1", k: "series", t: "Dark", st: "watching", s: 2, e: 2 }, { id: "4", k: "movie", t: "Up", st: "done" }]);
    expect(diffNotes(a, b, SAT).map((e) => [e.a, e.x])).toEqual([
      ["done", episodeLabel("Dark", 2, 1)],
      ["done", "Dark · S2 B2"],
      ["add", "Up"],
      ["done", "Up"],
      ["del", "Her"],
    ]);
    const c = shelf([{ id: "1", k: "series", t: "Dark", st: "watching", s: 2, e: 900 }]);
    const flood = diffNotes(shelf([{ id: "1", k: "series", t: "Dark", st: "watching", s: 2, e: 2 }]), c, SAT);
    expect(flood.length).toBe(30);
  });
  it("ignores edits that are not watching (rating, note)", () => {
    const a = shelf([{ id: "1", k: "movie", t: "Her", st: "plan", r: 6 }]);
    const b = shelf([{ id: "1", k: "movie", t: "Her", st: "plan", r: 9, n: "çok iyi" }]);
    expect(diffNotes(a, b, SAT)).toEqual([]);
  });
});

/* ------------------------------------------------------------------ weather */
const OM = {
  utc_offset_seconds: 10800,
  current: { time: "2026-12-06T14:00", temperature_2m: 11.6, apparent_temperature: 9.2, relative_humidity_2m: 71, is_day: 1, weather_code: 61, wind_speed_10m: 14.3 },
  hourly: {
    time: Array.from({ length: 48 }, (_, i) => `2026-12-${String(6 + Math.floor(i / 24)).padStart(2, "0")}T${String(i % 24).padStart(2, "0")}:00`),
    temperature_2m: Array.from({ length: 48 }, (_, i) => i / 2),
    weather_code: Array.from({ length: 48 }, (_, i) => (i < 20 ? 3 : 0)),
    precipitation_probability: Array.from({ length: 48 }, () => 40),
    is_day: Array.from({ length: 48 }, (_, i) => (i % 24 >= 7 && i % 24 < 17 ? 1 : 0)),
  },
  daily: {
    time: ["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"],
    weather_code: [61, 3, 0, 71, 95, 45, 2],
    temperature_2m_max: [13, 12, 10, 4, 9, 8, 11],
    temperature_2m_min: [7, 6, 3, -2, 4, 3, 5],
    precipitation_probability_max: [80, 20, 0, 60, 90, 10, 0],
    sunrise: Array(7).fill("2026-12-06T07:58"),
    sunset: Array(7).fill("2026-12-06T17:36"),
    uv_index_max: Array(7).fill(1.5),
  },
};

describe("weather", () => {
  it("reads the Open-Meteo forecast and places", () => {
    const fc = parseForecast(OM, 1000);
    expect(fc.cur).toMatchObject({ t: 11.6, c: 61, day: true });
    expect(fc.daily.max.length).toBe(7);
    expect(() => parseForecast({})).toThrow();
    expect(parsePlaces({ results: [{ name: "İzmir", latitude: 38.4, longitude: 27.1, admin1: "İzmir", country: "Türkiye" }, { name: "x" }] })).toEqual([
      { name: "İzmir", lat: 38.4, lon: 27.1, sub: "İzmir, Türkiye" },
    ]);
    expect(parsePlaces(null)).toEqual([]);
    expect(forecastUrl(41.0082, 28.9784)).toContain("https://api.open-meteo.com/v1/forecast?latitude=41.0082&longitude=28.9784");
  });
  it("maps every WMO code and converts units", () => {
    for (const c of [0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99]) expect(wmo(c).tr).not.toBe("Bilinmiyor");
    expect(wmo(61).kind).toBe("rain");
    expect(toUnit(0, "f")).toBe(32);
    expect(toUnit(-0.4, "c")).toBe(-0);
    expect(toUnit(21.5, "c")).toBe(22);
  });
  it("shows the hourly forecast for 'now' when the cache is old (offline)", () => {
    const fc = parseForecast(OM, Date.UTC(2026, 11, 6, 11, 0)); // 14:00 at UTC+3
    expect(localHourKey(Date.UTC(2026, 11, 6, 11, 30), 10800)).toBe("2026-12-06T14");
    const fresh = nowView(fc, Date.UTC(2026, 11, 6, 11, 30));
    expect(fresh).toMatchObject({ live: true, t: 11.6, c: 61, idx: 14 });
    const later = nowView(fc, Date.UTC(2026, 11, 6, 19, 10)); // 22:10 there, 8 h later
    expect(later).toMatchObject({ live: false, idx: 22, t: 11, c: 0, day: false });
  });
  it("icons: one per kind, own gradient ids, faces only when cute", () => {
    const kinds = ["clear", "partly", "cloudy", "fog", "drizzle", "rain", "sleet", "snow", "showers", "thunder"] as const;
    const ids = new Set<string>();
    for (const k of kinds) {
      const svg = wxIcon(k, { cute: true });
      expect(svg).toMatch(/^<svg class="wx-icon/);
      expect(svg).toContain("wx-face");
      for (const m of svg.matchAll(/id="([^"]+)"/g)) {
        expect(ids.has(m[1])).toBe(false);
        ids.add(m[1]);
      }
      expect(wxIcon(k)).not.toContain("wx-face");
      // every url(#…) points at an id in the same icon
      for (const m of svg.matchAll(/url\(#([^)]+)\)/g)) expect(svg).toContain(`id="${m[1]}"`);
    }
    expect(wxIcon("clear", { night: true })).toContain("mask=");
  });

  it("draws from the cache without a network call, in every look", () => {
    localStorage.setItem(cacheKey(41, 29), JSON.stringify(parseForecast(OM, Date.now())));
    expect(readCache(41, 29)?.cur.t).toBe(11.6);
    for (const variant of ["sky", "cute", "minimal", "week", "widget"]) {
      document.body.innerHTML = "";
      const ed = load(`# H\n\n${div("weather", { place: "İstanbul", lat: "41", lon: "29", variant, unit: "c" })}\n`);
      const dom = document.querySelector<HTMLElement>(".viz-weather")!;
      expect(dom.classList.contains(`wxv-${variant}`)).toBe(true);
      expect(dom.querySelector(".wx-place span")?.textContent).toBe("İstanbul");
      expect(dom.querySelector(".wx-icon")).toBeTruthy();
      if (variant === "week") expect(dom.querySelectorAll(".wx-d").length).toBe(7);
      if (variant === "cute") expect(dom.querySelector(".wx-face")).toBeTruthy();
      ed.destroy();
      editors = editors.filter((e) => e !== ed);
    }
  });
  it("switches °C / °F and asks for a place when there is none", () => {
    localStorage.setItem(cacheKey(41, 29), JSON.stringify(parseForecast(OM, Date.now())));
    const ed = load(`# H\n\n${div("weather", { place: "İstanbul", lat: "41", lon: "29", variant: "minimal", unit: "c" })}\n`);
    document.querySelector<HTMLElement>(".viz-weather [data-unit]")!.click();
    expect(nodeOf(ed, "weatherBlock").attrs.unit).toBe("f");
    expect(document.querySelector(".viz-weather .wx-temp b")?.textContent).toBe("53°");
    const ed2 = load(`# H\n\n${div("weather", {})}\n`);
    expect(nodeOf(ed2, "weatherBlock").attrs.place).toBe("");
    expect(document.querySelectorAll(".viz-weather")[1].querySelector(".wx-s-input")).toBeTruthy();
  });
});

/* ------------------------------------------------------------------ insert */
describe("insert", () => {
  it("weather is inserted from the slash / dock action; the travel map is gone", () => {
    const ed = load("# T\n\nx");
    for (const a of ["weather", "travel"]) ed.applyAction(a);
    const types = (ed.editor.getJSON().content || []).map((n: { type: string }) => n.type);
    expect(types).toContain("weatherBlock");
    expect(types).not.toContain("travelBlock");
  });
});

