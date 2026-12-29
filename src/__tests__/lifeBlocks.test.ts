// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../api";
import { LiveNoteEditor } from "../editor";
import { displayName, kindOf } from "../libraryBlock";
import { LIFE_BLOCKS, normTime } from "../lifeBlocks";

const emptyRect = { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON() {} };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(Range.prototype as any).getClientRects = () => [];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(Range.prototype as any).getBoundingClientRect = () => emptyRect;
const noop = () => {};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const callbacks: any = new Proxy({}, { get: () => noop });
let hosts: HTMLElement[] = [];
const load = (md: string) => {
  const host = document.createElement("div");
  document.body.appendChild(host);
  hosts.push(host);
  return { ed: new LiveNoteEditor(host, md, callbacks), host };
};
afterEach(() => { hosts.forEach((h) => h.remove()); hosts = []; });

const MARKERS = ["data-ingredients", "data-expenses", "data-conjugation", "data-checklist", "data-contact", "data-schedule", "data-grades", "data-counter", "data-mood"];

describe("everyday blocks", () => {
  it("there is one block per marker (plus the statistics, library, clock, calendar, film shelf and weather blocks)", () => expect(LIFE_BLOCKS.length).toBe(MARKERS.length + 6));

  it("statistics block round-trips and waits for an open note", () => {
    const md = `# T

<div data-stats="true" data-title="Spor grafiği" data-source="h1" data-variant="heat" data-range="4" data-color="#0f7b6c"></div>
`;
    const a = load(md);
    expect(a.host.querySelector(".viz-stats .stb-wait")?.textContent).toContain("Not açıkken");
    const out1 = a.ed.getMarkdown();
    expect(out1).toContain('data-source="h1"');
    expect(load(out1).ed.getMarkdown()).toBe(out1);
  });

  it("library block lists files and links, keeps them on save", () => {
    const items = JSON.stringify([{ f: "20261205_101500_Kira sözleşmesi.pdf", n: "Kira sözleşmesi", s: 245760, d: "2026-12-05" }, { f: "20261205_101501_tablo.xlsx", n: "" }, { u: "https://example.org/doc", n: "example.org" }]).replace(/"/g, "&quot;");
    const md = `# T\n\n<div data-library="true" data-title="Kaynaklar" data-items="${items}" data-variant="cards" data-color="#8b5e34"></div>\n`;
    const a = load(md);
    const names = [...a.host.querySelectorAll(".viz-library .lib-name")].map((e) => e.textContent);
    expect(names).toEqual(["Kira sözleşmesi", "tablo", "example.org"]);
    expect(a.host.querySelector(".lib-meta")!.textContent).toBe("PDF · 240 KB · 05.12.2026");
    const out = a.ed.getMarkdown();
    expect(out).toContain("Kira sözleşmesi.pdf");
    expect(load(out).ed.getMarkdown()).toBe(out);
  });

  it("library block can gather the note's attachment links", () => {
    const a = load('# T\n\n<div data-library="true"></div>\n\n[📎 rapor.pdf](attachment://20261205_090000_rapor.pdf)\n');
    const btn = a.host.querySelector<HTMLElement>("[data-lgather]");
    expect(btn?.textContent).toContain("(1)");
    btn!.click();
    const out = a.ed.getMarkdown();
    expect(out).toContain("20261205_090000_rapor.pdf");
    expect(out).not.toContain("attachment://");
  });

  it("library keeps earlier files when more are dropped later", async () => {
    const saved = vi.spyOn(api, "saveAttachment");
    const a = load('# T\n\n<div data-library="true"></div>\n');
    const drop = (...names: string[]) => {
      const ev = new Event("drop", { bubbles: true, cancelable: true });
      const files = names.map((n) => new File(["x"], n, { type: "application/octet-stream" }));
      Object.defineProperty(ev, "dataTransfer", { value: { types: ["Files"], files, getData: () => "" } });
      a.host.querySelector(".viz-library")!.dispatchEvent(ev);
    };
    const count = () => (a.ed.getMarkdown().match(/&quot;f&quot;/g) || []).length;
    const until = async (n: number) => {
      for (let i = 0; i < 100 && count() !== n; i++) await new Promise((r) => setTimeout(r, 5));
    };
    drop("odev.docx", "rapor.docx");
    await until(2);
    drop("kaynak.pdf");
    await until(3);
    await new Promise((r) => setTimeout(r, 50));
    const names = [...a.host.querySelectorAll(".viz-library .lib-spine")].map((e) => e.textContent);
    expect(names).toEqual(["odev", "rapor", "kaynak"]);
    // each file is saved once, not once per earlier draw of the block
    expect(saved).toHaveBeenCalledTimes(3);
    saved.mockRestore();
  });

  it("library file types and names", () => {
    expect(kindOf({ f: "a.PDF", n: "" }).label).toBe("PDF");
    expect(kindOf({ f: "a.docx", n: "" }).label).toBe("DOC");
    expect(kindOf({ u: "https://x.de", n: "" }).label).toBe("WEB");
    expect(kindOf({ f: "a.xyz", n: "" }).label).toBe("XYZ");
    expect(displayName({ f: "20261205_101500_Ders notu.pdf", n: "" })).toBe("Ders notu");
  });

  for (const mk of MARKERS) {
    it(`${mk}: draws its default content and round-trips stably`, () => {
      const a = load(`# T\n\n<div ${mk}="true"></div>\n`);
      expect(a.host.querySelector(".viz-life"), mk).not.toBeNull();
      const out1 = a.ed.getMarkdown();
      expect(out1).toContain(`<div ${mk}="true"`);
      const out2 = load(out1).ed.getMarkdown();
      expect(out2).toBe(out1);
    });
  }

  it("ingredients scale with the servings", () => {
    const items = JSON.stringify([{ q: "250", u: "g", n: "Mercimek" }, { q: "1,5", u: "L", n: "Su" }, { q: "", u: "", n: "Tuz" }]).replace(/"/g, "&quot;");
    const { host } = load(`<div data-ingredients="true" data-items="${items}" data-base="4" data-serv="6"></div>`);
    const q = [...host.querySelectorAll<HTMLInputElement>(".ing-q")].map((i) => i.value);
    expect(q).toEqual(["375", "2,25", ""]);
  });

  it("expenses add up per category and against the budget", () => {
    const items = JSON.stringify([{ d: "2026-12-01", t: "a", c: "Market", a: "40" }, { d: "2026-12-02", t: "b", c: "Market", a: "10.5" }, { d: "2026-12-02", t: "c", c: "Kira", a: "500" }]).replace(/"/g, "&quot;");
    const { host } = load(`<div data-expenses="true" data-items="${items}" data-budget="500" data-cur="€"></div>`);
    const text = host.querySelector(".exp-stats")!.textContent!.replace(/\s+/g, " ");
    expect(text).toContain("550,50 €");
    expect(text).toContain("Aşıldı");
    expect(host.querySelectorAll(".exp-cat").length).toBe(2);
  });

  it("grade average is weighted", () => {
    const items = JSON.stringify([{ n: "A", g: "2", w: "1" }, { n: "B", g: "3", w: "2" }]).replace(/"/g, "&quot;");
    const { host } = load(`<div data-grades="true" data-items="${items}" data-scale="de" data-target="2"></div>`);
    expect(host.querySelector(".gr-avg b")!.textContent).toBe("2,67");
  });

  it("time fields accept short forms in 24-hour format", () => {
    expect(normTime("7")).toBe("07:00");
    expect(normTime("830")).toBe("08:30");
    expect(normTime("8.30")).toBe("08:30");
    expect(normTime("18:05")).toBe("18:05");
    expect(normTime("25:00")).toBe("");
    expect(normTime("abc")).toBe("");
  });
});
