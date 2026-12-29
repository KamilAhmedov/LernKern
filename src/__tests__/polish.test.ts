// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { attachmentObjectUrl, cachedObjectUrl } from "../attachments";
import { LiveNoteEditor } from "../editor";
import { atMidnight, greeting, onSecond, untilMidnight, whenVisible } from "../timeBlocks";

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
  vi.useRealTimers();
});

describe("clock helpers", () => {
  it("greets by the hour and counts down to midnight", () => {
    expect([5, 10, 11, 16, 17, 21, 22, 3].map(greeting)).toEqual(["Günaydın", "Günaydın", "İyi günler", "İyi günler", "İyi akşamlar", "İyi akşamlar", "İyi geceler", "İyi geceler"]);
    const t = { y: 2026, mo: 11, d: 6, wd: 0, h: 20, m: 55, s: 0 };
    expect(untilMidnight(t)).toBe("3 sa 05 dk");
    expect(untilMidnight({ ...t, h: 23, m: 30, s: 10 })).toBe("29 dk");
  });

  it("fires the midnight timer once per night instead of every second", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 6, 23, 59, 0));
    const fn = vi.fn();
    const stop = atMidnight(fn);
    vi.advanceTimersByTime(59_000);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(3_000);
    expect(fn).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(24 * 3600 * 1000);
    expect(fn).toHaveBeenCalledTimes(2);
    stop();
    vi.advanceTimersByTime(24 * 3600 * 1000);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("stops ticking while the window is hidden and catches up when shown", () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const stop = onSecond(fn);
    vi.advanceTimersByTime(2100);
    const seen = fn.mock.calls.length;
    expect(seen).toBeGreaterThanOrEqual(2);
    const vis = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    vi.advanceTimersByTime(5000);
    expect(fn.mock.calls.length).toBeLessThanOrEqual(seen + 1);
    vis.mockReturnValue("visible");
    document.dispatchEvent(new Event("visibilitychange"));
    expect(fn.mock.calls.length).toBeGreaterThan(seen);
    vis.mockRestore();
    stop();
    vi.advanceTimersByTime(1100); // the shared timer ends by itself once nobody listens
  });

  it("treats everything as visible without IntersectionObserver", () => {
    const cb = vi.fn();
    whenVisible(document.createElement("div"), cb)();
    expect(cb).toHaveBeenCalledWith(true);
  });
});

describe("clock and calendar looks", () => {
  it("draws the dial with all numerals and a date window, the digital weekday row and split-flap tiles", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 6, 20, 59, 58));
    load(`# S\n\n<div data-clock="true" data-variant="analog"></div>\n\n<div data-clock="true" data-variant="digital"></div>\n\n<div data-clock="true" data-variant="flip"></div>\n\n<div data-clock="true" data-variant="minimal"></div>\n\n<div data-clock="true" data-variant="day"></div>\n`);
    const [an, dg, fl, mi, dy] = Array.from(document.querySelectorAll<HTMLElement>(".viz-clock"));
    expect(an.querySelectorAll(".ck-num").length).toBe(12);
    expect(an.querySelector("[data-date]")?.textContent).toBe("PAZ 6");
    expect(an.querySelector(".ck-dt")?.textContent).toBe("20:59");
    expect(dg.querySelector(".ck-wdays .on")?.textContent).toBe("PAZ");
    expect(mi.querySelector(".ck-greet")?.textContent).toBe("İyi akşamlar");
    expect(dy.querySelector(".ck-left")?.textContent).toBe("Gün bitimine 3 sa 00 dk");
    const digits = () => Array.from(fl.querySelectorAll(".ck-cur")).map((b) => b.textContent).join("");
    expect(digits()).toBe("205958");
    expect(fl.querySelector(".ck-fold")).toBeNull(); // no flap on the first draw
    vi.advanceTimersByTime(2100); // 21:00:00
    expect(digits()).toBe("210000");
    // a flap with the old digit folds down on each changed tile
    const folds = Array.from(fl.querySelectorAll(".ck-fold")).map((f) => f.textContent);
    expect(folds).toEqual(expect.arrayContaining(["0", "9", "5"]));
    expect(fl.querySelectorAll(".ck-tile .ck-fold").length).toBeLessThanOrEqual(6);
  });

  it("puts the arrows around the month name and shows 'Bugün' only away from today", () => {
    load(`# T\n\n<div data-calendar="true" data-variant="mini"></div>\n`);
    const dom = () => document.querySelector<HTMLElement>(".viz-calendar")!;
    const head = dom().querySelector(".cal-head")!;
    expect(Array.from(head.children).map((c) => c.className.split(" ").pop())).toEqual(["cal-arrow", "cal-title", "cal-arrow"]);
    expect(dom().querySelector("[data-today]")).toBeNull();
    dom().querySelector<HTMLElement>('[data-nav="1"]')!.click();
    expect(dom().querySelector("[data-today]")).toBeTruthy();
    dom().querySelector<HTMLElement>("[data-today]")!.click();
    expect(dom().querySelector("[data-today]")).toBeNull();
  });
});

describe("shelf, covers and map", () => {
  it("shows the status mix and a heart-only favourites tab", () => {
    const items = [
      { id: "a", k: "movie", t: "Her", st: "done", f: true, d: "2026-12-01" },
      { id: "b", k: "movie", t: "Up", st: "plan", d: "2026-12-02" },
      { id: "c", k: "movie", t: "Alien", st: "plan", d: "2026-12-03" },
    ];
    load(`# R\n\n<div data-media="true" data-items="${JSON.stringify(items).replace(/"/g, "&quot;")}"></div>\n`);
    const dom = document.querySelector<HTMLElement>(".viz-media")!;
    const mix = Array.from(dom.querySelectorAll<HTMLElement>(".md-mix i")).map((i) => i.style.flex.split(" ")[0]);
    expect(mix).toEqual(["2", "1"]); // İzlenecek 2, İzlendi 1
    const fav = dom.querySelector<HTMLElement>(".md-tab.fav")!;
    expect(fav.title).toBe("Favoriler");
    expect(fav.textContent).toBe("1");
  });

  it("falls back to the data URL where blob URLs are not available", async () => {
    expect(cachedObjectUrl("nothing.jpg")).toBeUndefined();
    expect(await attachmentObjectUrl("nothing.jpg")).toBe("");
  });

});

describe("v0.23-24: shelf add panel; wheel and travel map removed", () => {
  it("the shelf's add panel has its own class names (the mood block's .md-seg squeezed it)", () => {
    load(`# R\n\n<div data-media="true"></div>\n`);
    const dom = document.querySelector<HTMLElement>(".viz-media")!;
    dom.querySelector<HTMLElement>("[data-open-add]")!.click();
    const add = document.querySelector<HTMLElement>(".viz-media .md-add")!;
    expect(add.querySelector(".md-seg, .md-seg-b")).toBeNull();
    expect(add.querySelectorAll(".md-kseg-b").length).toBe(3);
    expect(add.querySelector(".md-sbox .md-search")).toBeTruthy();
  });

  it("has no film night wheel and no travel map any more", () => {
    const ed = load("# T\n\nx");
    ed.applyAction("wheel");
    ed.applyAction("travel");
    const types = (ed.editor.getJSON().content || []).map((n: { type: string }) => n.type);
    expect(types).not.toContain("wheelBlock");
    expect(types).not.toContain("travelBlock");
  });
});
