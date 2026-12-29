// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { keepEmptyTasks, LiveNoteEditor } from "../editor";
import { renderTemplate, suggestTemplate, TEMPLATES } from "../templates";

// jsdom has no layout: ProseMirror's scrollIntoView needs these
const emptyRect = { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON() {} };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(Range.prototype as any).getClientRects = () => [];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(Range.prototype as any).getBoundingClientRect = () => emptyRect;

const noop = () => {};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const callbacks: any = new Proxy({}, { get: () => noop });
let editors: LiveNoteEditor[] = [];
let hosts: HTMLElement[] = [];
function load(md: string) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const ed = new LiveNoteEditor(host, md, callbacks);
  editors.push(ed);
  hosts.push(host);
  return { ed, host };
}
afterEach(() => {
  editors.forEach((e) => e.destroy?.());
  hosts.forEach((h) => h.remove());
  editors = [];
  hosts = [];
});

const NOW = new Date(2026, 11, 5);

describe("note templates", () => {
  it("ids are unique and every template has a name and icon", () => {
    const ids = TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(33);
  });

  for (const tpl of TEMPLATES.filter((t) => t.id !== "empty")) {
    it(`${tpl.id}: opens in the editor and round-trips stably`, () => {
      const md = renderTemplate(tpl, "Test başlık", NOW);
      const first = load(md);
      const out1 = first.ed.getMarkdown();
      const out2 = load(out1).ed.getMarkdown();
      expect(out2).toBe(out1);
      // nothing fell back to escaped plain text
      expect(out1).not.toContain("\\[ \\]");
      // every block marker in the template survives the editor
      const markers = [...md.matchAll(/<div (data-[a-z-]+)="/g)].map((m) => m[1]);
      for (const mk of new Set(markers)) expect(out1, mk).toContain(`${mk}=`);
      // every "- [ ]" line became a real task item
      const taskLines = md.split("\n").filter((l) => /^\s*- \[ \]/.test(l)).length;
      expect(first.host.querySelectorAll("li[data-checked]").length).toBe(taskLines);
    });
  }

  it("suggests a template from words in the title", () => {
    expect(suggestTemplate("Mercimek çorbası tarifi")?.id).toBe("life-recipe");
    expect(suggestTemplate("Alışveriş cumartesi")?.id).toBe("life-shopping");
    expect(suggestTemplate("Anmeldung Bürgeramt")?.id).toBe("life-behoerde");
    expect(suggestTemplate("Akkusativ ve Dativ")?.id).toBe("de-grammar");
    expect(suggestTemplate("Berichtsheft KW 49")?.id).toBe("ab-bericht");
    expect(suggestTemplate("Telc B2 hazırlık")?.id).toBe("de-exam");
    expect(suggestTemplate("Kündigung Handy")?.id).toBe("life-contracts");
    expect(suggestTemplate("Doğum günü partisi")?.id).toBe("life-event");
    expect(suggestTemplate("Spor programı")?.id).toBe("life-workout");
    expect(suggestTemplate("Harcamalar Aralık")?.id).toBe("life-expenses");
    expect(suggestTemplate("Notlarım 2. dönem")?.id).toBe("ab-grades");
    expect(suggestTemplate("fahren fiili")?.id).toBe("de-verbs");
    expect(suggestTemplate("Ahtapot")).toBeNull();
  });

  it("fills dates from today", () => {
    const md = renderTemplate(TEMPLATES.find((t) => t.id === "de-exam")!, "B2", NOW);
    expect(md).toContain('data-date="2027-02-03"');
  });
});

describe("empty task items", () => {
  it("keep their checkbox after save and reload", () => {
    const md = keepEmptyTasks("# T\n\n- [ ] \n- [ ] a\n- [x]\n");
    const a = load(md);
    expect(a.host.querySelectorAll("li[data-checked]").length).toBe(3);
    const out = a.ed.getMarkdown();
    const b = load(out);
    expect(b.host.querySelectorAll("li[data-checked]").length).toBe(3);
    expect(b.ed.getMarkdown()).toBe(out);
  });
});
