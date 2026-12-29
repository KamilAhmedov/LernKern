// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { allKeys, getLang, leafOf, PICKER_LANGS, setLang } from "../i18n";
import de from "../i18n/locales/de";
import az from "../i18n/locales/az";
import tr from "../i18n/locales/tr";
import { KIND_LABEL } from "../stats";
import { heatmapSvg, lineSvg, weekBarsSvg } from "../statsCharts";
import { mountGraphStudio, mountMindMapStudio } from "../studios";
import type { GlobalGraph, NoteDetail, NoteMeta } from "../api";

// jsdom has no canvas: the mind map measures text with it
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(HTMLCanvasElement.prototype as any).getContext = () => ({ measureText: (s: string) => ({ width: s.length * 7 }), font: "" });

afterEach(async () => {
  await setLang("tr", { remember: false });
  document.body.innerHTML = "";
});

const note = (rel: string, title: string, extra: Partial<NoteMeta> = {}): NoteMeta =>
  ({ rel_path: rel, title, folder: "Ders", category: "Ders", tags: [], links: [], snippet: "", updated_at: "", word_count: 0, ...extra }) as unknown as NoteMeta;

describe("v0.25 German: statistics, knowledge graph, mind map", () => {
  it("German covers every text of the three pages and the picker", () => {
    const groups = ["langPicker", "nav", "kinds", "stats", "doneLog", "graph", "mindmap"];
    const keys = allKeys(tr).filter((k) => groups.includes(k.split(".")[0]));
    expect(keys.length).toBeGreaterThan(120);
    expect(keys.filter((k) => leafOf(de, k) === undefined)).toEqual([]);
    expect(PICKER_LANGS).toEqual(["tr", "de", "en", "az"]);
  });

  it("chart labels, dates and plurals follow the language", async () => {
    const now = new Date(2026, 11, 8, 12);
    const counts = new Map([["2026-12-07", { done: 1, miss: 2 }]]);
    const trHeat = heatmapSvg(counts, 8, "#000", now);
    expect(trHeat).toContain(">Pzt<");
    expect(trHeat).toContain("1 yapıldı, 2 yapılmadı");
    await setLang("de", { remember: false });
    expect(getLang()).toBe("de");
    const deHeat = heatmapSvg(counts, 8, "#000", now);
    expect(deHeat).toMatch(/>Mo\.?</);
    expect(deHeat).toContain("1 erledigt, 2 nicht erledigt");
    expect(deHeat).toContain('aria-label="Kalender-Heatmap"');
    expect(weekBarsSvg([{ week: "2026-W50", done: 2, miss: 0 }], "#000")).toContain("KW 50: 2 erledigt");
    const line = lineSvg([{ name: "x", values: [1, 2], color: "#000" }]);
    expect(line).toContain("vor 2 Tagen");
    expect(line).toContain(">heute<");
    expect(KIND_LABEL.habit).toBe("Gewohnheit");
    expect(KIND_LABEL.nope).toBeUndefined();
  });

  it("an untranslated text falls back to Turkish", async () => {
    // every language is complete now: a dictionary without the key stands in for a half-done one
    await setLang("az", { remember: false });
    expect(leafOf(az, "setup.install")).toBe("Quraşdır");
    const { t, addDict } = await import("../i18n");
    addDict("az", { common: { save: "Yadda saxla" } });
    expect(t("common.save")).toBe("Yadda saxla");
    expect(t("setup.install")).toBe("Kur");
    addDict("az", az);
  });

  it("the knowledge graph is drawn in German", async () => {
    await setLang("de", { remember: false });
    const notes = [note("a.md", "Alpha", { links: ["Beta", "Gamma"] }), note("b.md", "Beta")];
    const graph = { nodes: [{ id: "a.md", title: "Alpha", folder: "Ders" }, { id: "b.md", title: "Beta", folder: "Ders" }], edges: [{ from: "a.md", to: "b.md" }] } as unknown as GlobalGraph;
    const host = document.createElement("div");
    document.body.appendChild(host);
    mountGraphStudio(host, graph, notes, null, () => {});
    expect(host.querySelector(".stx-title")?.textContent).toBe("Wissensgraph");
    expect(host.querySelector<HTMLInputElement>(".stx-search input")?.placeholder).toBe("Notiz finden…");
    expect(host.querySelector(".grx-count")?.textContent).toBe("2 Notizen · 1 Verbindung");
    expect(host.querySelector(".grx-node title")?.textContent).toContain("1 Verknüpfung");
    expect(host.textContent).not.toMatch(/Bağlantı|Etiketler|Klasörler/);
  });

  it("the mind map is drawn in German, the note's own text stays as it is", async () => {
    await setLang("de", { remember: false });
    const detail = { meta: note("a.md", "Lernplan"), content: "# Lernplan\n\n## Montag\n- a\n- b\n- c\n- d\n- e\n- f\n- g\n" } as unknown as NoteDetail;
    const host = document.createElement("div");
    document.body.appendChild(host);
    mountMindMapStudio(host, detail, [detail.meta], () => {}, async () => {}, () => {}, () => {});
    expect(host.querySelector(".stx-title")?.textContent).toBe("Mindmap");
    expect(host.querySelector("[data-mm-add]")?.textContent?.trim()).toBe("Ast hinzufügen");
    expect(host.textContent).toContain("+1 weitere");
    expect(host.textContent).toContain("Montag");
    expect(host.textContent).not.toMatch(/Dal ekle|Notu aç|Renkli/);
  });
});
