// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { LiveNoteEditor } from "../editor";
import { extractDatedItems } from "../studios";
import type { NoteMeta } from "../api";
import { monthMatrix, periodProgress, timeIn, zoneOffsetLabel } from "../timeBlocks";

const emptyRect = { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON() {} };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(Range.prototype as any).getClientRects = () => [];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(Range.prototype as any).getBoundingClientRect = () => emptyRect;

const noop = () => {};
const callbacks = {
  onChange: noop, onSlashTrigger: noop, onSelectionBubble: noop, onContextMenu: noop, onBlockHandleMenu: noop,
  onBlockPlusClick: noop, onWikiLinkClick: noop, onImageMakeFreeform: noop, onEditProgressLabel: noop, onEditToggleSummary: noop,
};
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
});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function find(json: any, type: string): any {
  if (json.type === type) return json;
  for (const c of json.content || []) {
    const f = find(c, type);
    if (f) return f;
  }
  return null;
}

const events = JSON.stringify([{ d: "2026-12-24", t: "Noel \"tatil\" & aile" }, { d: "2027-01-10", t: "Prüfung" }]);
const enc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

describe("clock and calendar blocks", () => {
  it("save and load stably, also inside columns", () => {
    const md = [
      "# Pano",
      '<div data-columns="2">',
      '<div data-column="true">',
      '<div data-clock="true" data-label="Ofis" data-tz="Europe/Berlin" data-variant="flip" data-color="#e03e3e" data-seconds="false" data-hour12="false"></div>',
      "</div>",
      '<div data-column="true">',
      `<div data-calendar="true" data-variant="mini" data-color="#0f7b6c" data-events="${enc(events)}" data-weeknums="true"></div>`,
      "</div>",
      "</div>",
      "Son.",
    ].join("\n\n");
    const first = load(md).getMarkdown();
    const ed2 = load(first);
    expect(ed2.getMarkdown()).toBe(first);
    const json = ed2.editor.getJSON();
    const cols = find(json, "columnsBlock");
    expect(cols.content).toHaveLength(2);
    expect(find(cols.content[0], "clockBlock").attrs).toMatchObject({ label: "Ofis", tz: "Europe/Berlin", variant: "flip", seconds: "false" });
    const cal = find(cols.content[1], "calendarBlock");
    expect(cal.attrs).toMatchObject({ variant: "mini", weeknums: "true" });
    expect(JSON.parse(cal.attrs.events)[0].t).toBe('Noel "tatil" & aile');
  });

  it("are inserted from the slash / dock actions", () => {
    const ed = load("# T\n\nx");
    ed.applyAction("clock");
    ed.applyAction("calendar");
    const types = (ed.editor.getJSON().content || []).map((n: { type: string }) => n.type);
    expect(types).toContain("clockBlock");
    expect(types).toContain("calendarBlock");
  });

  it("calendar events show up in the dated items list", () => {
    const meta = { id: "a.md", title: "A", folder: "X", category: "X", rel_path: "a.md", tags: [], links: [], pinned: false, updated_at: "", snippet: "", word_count: 0 } as NoteMeta;
    const items = extractDatedItems(meta, `<div data-calendar="true" data-variant="month" data-color="#2383e2" data-events="${enc(events)}" data-weeknums="false"></div>`);
    expect(items.map((i) => i.title)).toEqual(['Noel "tatil" & aile', "Prüfung"]);
    expect(items[0].kind).toBe("event");
  });

  it("dropping a top-level block into a column moves it there", () => {
    const ed = load('# T\n\n<div data-columns="2">\n\n<div data-column="true">\n\nSol\n\n</div>\n\n<div data-column="true">\n\nSağ\n\n</div>\n\n</div>\n\nTaşınacak');
    const doc = ed.editor.state.doc;
    const fromIdx = doc.childCount - 1;
    let rightPara = -1;
    doc.descendants((n, p) => {
      if (n.type.name === "paragraph" && n.textContent === "Sağ") rightPara = p;
    });
    ed.moveTopBlockInto(fromIdx, rightPara, true);
    const cols = find(ed.editor.getJSON(), "columnsBlock");
    const right = cols.content[1].content.map((n: { content?: { text: string }[] }) => n.content?.[0]?.text);
    expect(right).toEqual(["Sağ", "Taşınacak"]);
    const top: string[] = [];
    ed.editor.state.doc.forEach((n) => top.push(n.textContent));
    expect(top).not.toContain("Taşınacak");
  });
});

describe("time helpers", () => {
  it("reads the wall clock of another zone", () => {
    const now = new Date(Date.UTC(2026, 11, 6, 12, 30, 15));
    expect(timeIn("UTC", now)).toMatchObject({ y: 2026, mo: 11, d: 6, h: 12, m: 30, s: 15, wd: 0 });
    expect(timeIn("Asia/Tokyo", now)).toMatchObject({ h: 21, m: 30 });
    expect(timeIn("Asia/Kolkata", now)).toMatchObject({ h: 18, m: 0 });
    // unknown zone falls back to local time instead of throwing
    expect(timeIn("Mars/Olympus", now).m).toBe(now.getMinutes());
    expect(zoneOffsetLabel("")).toBe("");
  });

  it("builds Monday-first month grids", () => {
    const dec = monthMatrix(2026, 11); // December 2026 starts on a Tuesday
    expect(dec[0][0].getDate()).toBe(30); // Monday 30 November
    expect(dec[0][1].getDate()).toBe(1);
    expect(dec.length).toBe(5);
    expect(dec.flat().every((d, i, a) => i === 0 || d.getTime() > a[i - 1].getTime())).toBe(true);
    expect(monthMatrix(2021, 1).length).toBe(4); // February 2021: Monday 1st to Sunday 28th
  });

  it("measures how far the day, week, month and year have gone", () => {
    const [day, week, month, year] = periodProgress({ y: 2026, mo: 0, d: 1, wd: 4, h: 12, m: 0, s: 0 });
    expect(day).toBeCloseTo(0.5);
    expect(week).toBeCloseTo(3.5 / 7);
    expect(month).toBeCloseTo(0.5 / 31);
    expect(year).toBeCloseTo(0.5 / 365);
  });
});
