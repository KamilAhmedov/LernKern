// @vitest-environment jsdom
// v0.25.1: history logic fixes (renames, series setup, plan day grace, overlapping saves) and local dates
import { describe, expect, it } from "vitest";
import { api } from "../api";
import { buildLog, dayCounts, dayKey, pendingFor, StatEvent, valueSeries } from "../stats";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function div(marker: string, attrs: Record<string, unknown>): string {
  const parts = Object.entries(attrs).map(([k, v]) => `data-${k}="${esc(typeof v === "string" ? v : JSON.stringify(v))}"`);
  return `<div data-${marker}="true" ${parts.join(" ")}></div>`;
}
const ts = (y: number, mo: number, d: number, h = 12, mi = 0) => Math.floor(new Date(y, mo - 1, d, h, mi).getTime() / 1000);

describe("history log fixes", () => {
  it("keeps one name for a renamed habit, also in earlier weeks", () => {
    const evs: StatEvent[] = [
      { t: ts(2026, 12, 6, 17), b: "h1", k: "habit", a: "done", x: "Almanca söz", d: 6 }, // Sunday of W49
      { t: ts(2026, 12, 7, 20), b: "h1", k: "habit", a: "done", x: "Almanca söz", d: 0 }, // Monday of W50
      { t: ts(2026, 12, 8, 17), b: "h1", k: "habit", a: "ren", o: "Almanca söz", x: "Neue Wörter" },
      { t: ts(2026, 12, 9, 17), b: "h1", k: "habit", a: "done", x: "Neue Wörter", d: 2 },
    ];
    const md = div("habits", { bid: "h1", period: "2026-W50~x", items: [{ name: "Neue Wörter", days: [true, false, true, false, false, false, false] }] });
    const log = buildLog(evs, md, new Date(2026, 11, 10, 12));
    const names = new Set(log.entries.filter((e) => e.k === "habit").map((e) => e.x));
    expect([...names]).toEqual(["Neue Wörter"]);
    expect(log.entries.filter((e) => e.k === "habit")).toHaveLength(3);
  });

  it("does not count the episodes entered right after adding a series as watched", () => {
    const t0 = ts(2026, 12, 7, 20, 40);
    const evs: StatEvent[] = [
      { t: t0, b: "m1", k: "media", a: "add", x: "Dark" },
      { t: t0 + 50, b: "m1", k: "media", a: "done", x: "Dark · S1 B1" },
      { t: t0 + 51, b: "m1", k: "media", a: "done", x: "Dark · S1 B2" },
      // a real evening of watching, later
      { t: t0 + 3 * 3600, b: "m1", k: "media", a: "done", x: "Dark · S1 B3" },
    ];
    const log = buildLog(evs, "", new Date(2026, 11, 8, 12));
    expect(log.entries.map((e) => e.x)).toEqual(["Dark · S1 B3"]);
  });

  it("keeps a plan day open until 06:00: a late fix or move is not a missed item", () => {
    const wk = (items: string[]) => div("week", { bid: "w1", period: "2026-W50", days: [{ items: [] }, { items: [] }, { items: [] }, { items: [] }, { items: items.map((t) => ({ t })) }] });
    const evs: StatEvent[] = [
      { t: ts(2026, 12, 11, 18), b: "w1", k: "week", a: "add", x: "Schadowing", d: 4 },
      { t: ts(2026, 12, 11, 18), b: "w1", k: "week", a: "add", x: "Lesen", d: 4 },
      // typo removed three minutes after midnight
      { t: ts(2026, 12, 12, 0, 3), b: "w1", k: "week", a: "del", x: "Schadowing", d: 4 },
    ];
    // at 02:00 the Friday is still open: "Lesen" can still be ticked
    let log = buildLog(evs, wk(["Lesen"]), new Date(2026, 11, 12, 2));
    expect(log.entries.filter((e) => e.st === "miss")).toHaveLength(0);
    // after 06:00 the unticked item is missed, the removed typo is not
    log = buildLog(evs, wk(["Lesen"]), new Date(2026, 11, 12, 9));
    expect(log.entries.filter((e) => e.st === "miss").map((e) => e.x)).toEqual(["Lesen"]);
    // removed late the next day: it was skipped
    const late = [...evs.slice(0, 2), { t: ts(2026, 12, 12, 14), b: "w1", k: "week", a: "del", x: "Schadowing", d: 4 } as StatEvent];
    log = buildLog(late, wk(["Lesen"]), new Date(2026, 11, 12, 15));
    expect(log.entries.filter((e) => e.st === "miss").map((e) => e.x).sort()).toEqual(["Lesen", "Schadowing"]);
    expect(dayCounts(log.entries).get("2026-12-11")).toEqual({ done: 0, miss: 2 });
  });

  it("does not count a step twice when two saves overlap", async () => {
    const counter = (n: number) => `# T\n\n${div("counter", { bid: "c9", items: [{ l: "Su", n, g: 8 }] })}\n`;
    const created = await api.createNote("Test", "overlap");
    const path = created.meta.rel_path;
    await api.saveNote(path, counter(0));
    // the second save starts before the first one has finished: 0 → 1 → 2 is +2, not +3
    await Promise.all([api.saveNote(path, counter(1)), api.saveNote(path, counter(2))]);
    const steps = pendingFor(path).filter((e) => e.a === "val");
    expect(steps.reduce((s, e) => s + (e.v || 0), 0)).toBe(2);
  });
});

describe("local dates", () => {
  it("puts values on the right day around a summer-time switch", () => {
    // 29 Mar 2026: clocks in Germany go forward; jsdom runs in the machine's zone, so build the days locally
    const now = new Date(2026, 2, 31, 10);
    const evs: StatEvent[] = [
      { t: ts(2026, 3, 29, 9), b: "c1", k: "counter", a: "val", x: "Su", v: 2 },
      { t: ts(2026, 3, 30, 9), b: "c1", k: "counter", a: "val", x: "Su", v: 3 },
      { t: ts(2026, 3, 31, 9), b: "c1", k: "counter", a: "val", x: "Su", v: 4 },
    ];
    expect(valueSeries(evs, "c1", 3, now).get("Su")).toEqual([2, 3, 4]);
  });

  it("names days by the local calendar", () => {
    expect(dayKey(new Date(2026, 11, 12, 0, 30))).toBe("2026-12-12");
    expect(dayKey(new Date(2026, 11, 11, 23, 59))).toBe("2026-12-11");
  });
});
