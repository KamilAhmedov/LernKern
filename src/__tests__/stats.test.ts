import { describe, expect, it } from "vitest";
import { archivedAttrs, buildLog, coalesce, diffNotes, isoWeek, newPeriod, StatEvent, staleWeeklyBlocks, weekMonday } from "../stats";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function div(marker: string, attrs: Record<string, unknown>): string {
  const parts = Object.entries(attrs).map(([k, v]) => `data-${k}="${esc(typeof v === "string" ? v : JSON.stringify(v))}"`);
  return `<div data-${marker}="true" ${parts.join(" ")}></div>`;
}
const habits = (days: boolean[][], names = ["Spor", "Almanca"], period = "2026-W49") =>
  div("habits", { title: "Alışkanlıklar", bid: "h1", period, items: names.map((name, i) => ({ name, days: days[i] })) });
const off = () => Array(7).fill(false);
// Saturday 5 Dec 2026, 19:40
const SAT = new Date(2026, 11, 5, 19, 40);

describe("dates", () => {
  it("knows ISO weeks", () => {
    expect(isoWeek(SAT)).toBe("2026-W49");
    expect(isoWeek(new Date(2027, 0, 1))).toBe("2026-W53");
    expect(isoWeek(new Date(2027, 0, 4))).toBe("2027-W01");
    const mon = weekMonday("2026-W49");
    expect([mon.getFullYear(), mon.getMonth(), mon.getDate()]).toEqual([2026, 10, 30]);
  });
});

describe("diffNotes", () => {
  it("records habit ticks per day, renames and new rows", () => {
    const a = habits([off(), off()]);
    const fri = off();
    fri[4] = true;
    const b = habits([fri, off()], ["Spor", "Almanca 20 dk"]);
    const ev = diffNotes(a, b, SAT);
    expect(ev).toContainEqual(expect.objectContaining({ b: "h1", k: "habit", a: "done", x: "Spor", d: 4 }));
    expect(ev).toContainEqual(expect.objectContaining({ a: "ren", o: "Almanca", x: "Almanca 20 dk" }));
    expect(ev.length).toBe(2);
  });

  it("records week plan items, ticks and deletions", () => {
    const wk = (days: unknown) => div("week", { bid: "w1", period: "2026-W49", days });
    const a = wk([{ items: [{ t: "Mathe" }] }, { items: [] }]);
    const b = wk([{ items: [{ t: "Mathe", done: true }] }, { items: [{ t: "Rapor" }] }]);
    const ev = diffNotes(a, b, SAT);
    expect(ev.map((e) => [e.a, e.x, e.d])).toEqual([
      ["done", "Mathe", 0],
      ["add", "Rapor", 1],
    ]);
    const c = wk([{ items: [] }, { items: [{ t: "Rapor" }] }]);
    expect(diffNotes(b, c, SAT).map((e) => e.a)).toEqual(["del"]);
  });

  it("closes a period on reset instead of logging every untick", () => {
    const fri = off();
    fri[4] = true;
    const a = habits([fri, off()]);
    const reset = archivedAttrs("habit", { items: JSON.stringify([{ name: "Spor", days: fri }, { name: "Almanca", days: off() }]) }, SAT);
    const b = div("habits", { title: "Alışkanlıklar", bid: "h1", period: reset.period, items: JSON.parse(String(reset.items)) });
    const ev = diffNotes(a, b, SAT);
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ a: "close", k: "habit", p: "2026-W49", s: [["Spor", 16], ["Almanca", 0]] });
  });

  it("counts counter steps and ignores colours and titles", () => {
    const c = (n: number, color = "#000") => div("counter", { bid: "c1", color, items: [{ l: "Su", n, g: 8, s: 1 }] });
    expect(diffNotes(c(3), c(5), SAT)).toEqual([expect.objectContaining({ a: "val", x: "Su", v: 2 })]);
    expect(diffNotes(c(3), c(3, "#fff"), SAT)).toEqual([]);
  });

  it("matches a block that just got its id with its old self", () => {
    const old = div("checklist", { groups: [{ n: "A", items: [{ t: "Pasaport" }] }] });
    const now = div("checklist", { bid: "k1", groups: [{ n: "A", items: [{ t: "Pasaport" }] }] });
    expect(diffNotes(old, now, SAT)).toEqual([]);
    const ticked = div("checklist", { bid: "k1", groups: [{ n: "A", items: [{ t: "Pasaport", d: true }] }] });
    expect(diffNotes(now, ticked, SAT)).toEqual([expect.objectContaining({ b: "k1", a: "done", x: "Pasaport" })]);
  });

  it("does not count the sample content of a newly inserted block", () => {
    expect(diffNotes("# T\n", `# T\n\n${habits([[true, true, false, false, false, false, false], off()])}\n`, SAT)).toEqual([]);
  });

  it("tracks plain markdown tasks", () => {
    const ev = diffNotes("- [ ] Rapor\n- [ ] Mail\n", "- [x] Rapor\n- [ ] Mail\n- [ ] Yeni\n", SAT);
    expect(ev.map((e) => [e.b, e.a, e.x])).toEqual([
      ["md", "done", "Rapor"],
      ["md", "add", "Yeni"],
    ]);
  });

  it("logs expenses as amounts", () => {
    const e = (items: unknown) => div("expenses", { bid: "e1", items });
    const ev = diffNotes(e([]), e([{ d: "2026-12-05", t: "Market", c: "Gıda", a: "12,50" }]), SAT);
    expect(ev).toEqual([expect.objectContaining({ a: "add", x: "Market", v: 12.5, c: "Gıda" })]);
  });
});

describe("coalesce", () => {
  const base = { t: 1, b: "h1", k: "habit", x: "Spor", d: 4 };
  it("cancels a tick that was taken back", () => {
    const buf: StatEvent[] = [];
    coalesce(buf, { ...base, a: "done" });
    coalesce(buf, { ...base, a: "undo" });
    expect(buf).toEqual([]);
    coalesce(buf, { ...base, a: "done" });
    coalesce(buf, { ...base, a: "done" });
    expect(buf).toHaveLength(1);
  });
  it("sums counter steps and follows renames of new items", () => {
    const buf: StatEvent[] = [];
    coalesce(buf, { t: 1, b: "c", k: "counter", a: "val", x: "Su", v: 1 });
    coalesce(buf, { t: 2, b: "c", k: "counter", a: "val", x: "Su", v: 1 });
    coalesce(buf, { t: 1, b: "md", k: "task", a: "add", x: "Rap" });
    coalesce(buf, { t: 2, b: "md", k: "task", a: "ren", o: "Rap", x: "Rapor" });
    expect(buf).toEqual([expect.objectContaining({ v: 2 }), expect.objectContaining({ a: "add", x: "Rapor" })]);
  });
  it("drops an item added and removed again", () => {
    const buf: StatEvent[] = [];
    coalesce(buf, { t: 1, b: "md", k: "task", a: "add", x: "x" });
    coalesce(buf, { t: 2, b: "md", k: "task", a: "done", x: "x" });
    coalesce(buf, { t: 3, b: "md", k: "task", a: "del", x: "x" });
    expect(buf).toEqual([]);
  });
});

describe("buildLog", () => {
  const ts = (d: Date) => Math.floor(d.getTime() / 1000);
  it("lists done items by date with their time and missed week items", () => {
    const tue = new Date(2026, 11, 1, 9, 0);
    const events: StatEvent[] = [
      { t: ts(tue), b: "w1", k: "week", a: "add", x: "Mathe tekrar", d: 3 },
      { t: ts(tue), b: "w1", k: "week", a: "add", x: "Rapor", d: 5 },
      { t: ts(SAT) - 3600, b: "w1", k: "week", a: "done", x: "Rapor", d: 5 },
      { t: ts(SAT), b: "h1", k: "habit", a: "done", x: "Spor", d: 5 },
      { t: ts(SAT), b: "c1", k: "counter", a: "val", x: "Su", v: 2 },
      { t: ts(SAT) + 60, b: "c1", k: "counter", a: "val", x: "Su", v: 4 },
    ];
    const md = div("week", { bid: "w1", title: "Plan", period: "2026-W49", days: [{ items: [] }, { items: [] }, { items: [] }, { items: [{ t: "Mathe tekrar" }] }, { items: [] }, { items: [{ t: "Rapor", done: true }] }] });
    const log = buildLog(events, md, SAT);
    const sat = log.entries.filter((e) => e.date === "2026-12-05");
    expect(sat.map((e) => [e.st, e.x, e.time ?? "", e.note ?? ""])).toEqual(
      expect.arrayContaining([
        ["done", "Rapor", "18:40", ""],
        ["done", "Spor", "19:40", ""],
        ["info", "Su", "19:41", "+6"],
      ])
    );
    expect(log.entries).toContainEqual(expect.objectContaining({ date: "2026-12-03", st: "miss", x: "Mathe tekrar" }));
    expect(log.habitWeeks.get("2026-W49")?.get("h1")?.get("Spor")).toBe(1);
    expect(log.blocks.find((b) => b.key === "w1")?.title).toBe("Plan");
  });

  it("keeps an archived week readable: done marks and misses from the close summary", () => {
    const next = new Date(2026, 11, 8, 8, 0);
    const events: StatEvent[] = [
      { t: ts(next), b: "w1", k: "week", a: "close", p: "2026-W49~x", s: [["Rapor", 4, 1], ["Mathe", 3, 0]] },
      { t: ts(next), b: "h1", k: "habit", a: "close", p: "2026-W49", s: [["Spor", 0b10001]] },
    ];
    const log = buildLog(events, "", next);
    expect(log.entries).toContainEqual(expect.objectContaining({ date: "2026-12-04", st: "done", x: "Rapor" }));
    expect(log.entries).toContainEqual(expect.objectContaining({ date: "2026-12-03", st: "miss", x: "Mathe" }));
    expect(log.entries.filter((e) => e.x === "Spor").map((e) => e.date).sort()).toEqual(["2026-11-30", "2026-12-04"]);
    expect(log.habitWeeks.get("2026-W49")?.get("h1")?.get("Spor")).toBe(2);
  });

  it("an untick removes the earlier tick", () => {
    const events: StatEvent[] = [
      { t: ts(SAT) - 7200, b: "md", k: "task", a: "done", x: "Mail" },
      { t: ts(SAT), b: "md", k: "task", a: "undo", x: "Mail" },
    ];
    expect(buildLog(events, "", SAT).entries).toEqual([]);
  });
});

describe("new week", () => {
  it("finds weekly blocks that still hold last week", () => {
    const mon = off();
    mon[0] = true;
    const md = habits([mon, off()], ["Spor", "Almanca"], "2026-W48");
    expect(staleWeeklyBlocks(md, SAT).map((b) => b.key)).toEqual(["h1"]);
    expect(staleWeeklyBlocks(habits([mon, off()]), SAT)).toEqual([]);
    expect(staleWeeklyBlocks(habits([off(), off()], ["Spor", "Almanca"], "2026-W48"), SAT)).toEqual([]);
  });
  it("archive clears marks and starts a fresh period", () => {
    const a = archivedAttrs("week", { days: JSON.stringify([{ tag: "Okul", items: [{ t: "x" }] }]) }, SAT);
    expect(JSON.parse(String(a.days))).toEqual([{ tag: "Okul", items: [] }]);
    expect(String(a.period)).toMatch(/^2026-W49~/);
    expect(newPeriod(SAT)).not.toBe(newPeriod(new Date(SAT.getTime() + 1000)));
  });
});

describe("archive and replay edge cases", () => {
  const ts = (d: Date) => Math.floor(d.getTime() / 1000);
  it("archiving mid-week does not mark later days as missed", () => {
    const wed = new Date(2026, 11, 2, 10, 0);
    const events: StatEvent[] = [
      { t: ts(new Date(2026, 11, 1, 9)), b: "w1", k: "week", a: "add", x: "Pazartesi işi", d: 0 },
      { t: ts(new Date(2026, 11, 1, 9)), b: "w1", k: "week", a: "add", x: "Cuma işi", d: 4 },
      { t: ts(wed), b: "w1", k: "week", a: "close", p: "2026-W49", s: [["Pazartesi işi", 0, 0], ["Cuma işi", 4, 0]] },
    ];
    const log = buildLog(events, "", new Date(2026, 11, 8));
    expect(log.entries.map((e) => [e.st, e.x])).toEqual([["miss", "Pazartesi işi"]]);
  });
  it("a planned item that is still in the plan is due again even after an earlier archive", () => {
    const events: StatEvent[] = [
      { t: ts(new Date(2026, 11, 1, 9)), b: "w1", k: "week", a: "add", x: "Cuma işi", d: 4 },
      { t: ts(new Date(2026, 11, 2, 9)), b: "w1", k: "week", a: "close", p: "2026-W49", s: [["Cuma işi", 4, 0]] },
    ];
    const md = div("week", { bid: "w1", period: "2026-W49~x", days: [{ items: [] }, { items: [] }, { items: [] }, { items: [] }, { items: [{ t: "Cuma işi" }] }] });
    expect(buildLog(events, md, new Date(2026, 11, 8)).entries.map((e) => [e.st, e.date])).toEqual([["miss", "2026-12-04"]]);
  });
  it("renaming a habit keeps its ticks undoable", () => {
    const events: StatEvent[] = [
      { t: ts(SAT) - 100, b: "h1", k: "habit", a: "done", x: "Spor", d: 5 },
      { t: ts(SAT) - 50, b: "h1", k: "habit", a: "ren", o: "Spor", x: "Koşu" },
      { t: ts(SAT), b: "h1", k: "habit", a: "undo", x: "Koşu", d: 5 },
    ];
    expect(buildLog(events, "", SAT).entries).toEqual([]);
  });
  it("a tick on another day than planned shows that day with the time", () => {
    const events: StatEvent[] = [{ t: ts(SAT), b: "w1", k: "week", a: "done", x: "Rapor", d: 4 }];
    const [e] = buildLog(events, "", SAT).entries;
    expect([e.date, e.time]).toEqual(["2026-12-04", "Cmt 19:40"]);
  });
});

describe("numbers for charts", () => {
  it("counts days, streaks and weeks", async () => {
    const { dayCounts, streaks, weekTotals, valueSeries } = await import("../stats");
    const mk = (date: string, st: "done" | "miss") => ({ date, ts: 0, st, x: "a", b: "b", k: "task" });
    const c = dayCounts([mk("2026-12-03", "done"), mk("2026-12-04", "done"), mk("2026-12-05", "done"), mk("2026-12-05", "miss"), mk("2026-11-20", "done")]);
    expect(c.get("2026-12-05")).toEqual({ done: 1, miss: 1 });
    expect(streaks(c, SAT)).toEqual({ current: 3, best: 3 });
    const w = weekTotals(c, 3, SAT);
    expect(w.map((x) => [x.week, x.done, x.miss])).toEqual([["2026-W47", 1, 0], ["2026-W48", 0, 0], ["2026-W49", 3, 1]]);
    const t = Math.floor(SAT.getTime() / 1000);
    const vs = valueSeries([
      { t: t - 86400, b: "c1", k: "counter", a: "val", x: "Su", v: 3 },
      { t, b: "c1", k: "counter", a: "val", x: "Su", v: 2 },
      { t: t + 10, b: "c1", k: "counter", a: "val", x: "Su", v: 1 },
    ], "c1", 3, SAT);
    expect(vs.get("Su")).toEqual([null, 3, 3]);
  });
});

describe("weekSoFar", () => {
  it("compares this week with last week only up to the same weekday", async () => {
    const { weekSoFar } = await import("../stats");
    const c = (done: number) => ({ done, miss: 0 });
    // Wednesday 9 Dec 2026: this week Mon-Wed, last week Mon-Wed (Thu-Sun of last week must not count)
    const counts = new Map([
      ["2026-12-07", c(2)], ["2026-12-09", c(1)], ["2026-12-10", c(9)],
      ["2026-11-30", c(1)], ["2026-12-02", c(1)], ["2026-12-03", c(5)], ["2026-12-06", c(5)],
    ]);
    expect(weekSoFar(counts, new Date(2026, 11, 9, 20))).toEqual({ current: 3, previous: 2 });
    // Monday: only the Mondays count
    expect(weekSoFar(counts, new Date(2026, 11, 7, 8))).toEqual({ current: 2, previous: 1 });
  });
});
