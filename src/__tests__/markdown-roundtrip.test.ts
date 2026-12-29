// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { LiveNoteEditor } from "../editor";
import animalHub from "../../src-tauri/src/seed/hayvanlar/hayvanlar-alemi.md?raw";
import animalBear from "../../src-tauri/src/seed/hayvanlar/kutup-ayisi.md?raw";
import animalOcto from "../../src-tauri/src/seed/hayvanlar/ahtapot.md?raw";

// jsdom has no layout: ProseMirror's scrollIntoView needs these
const emptyRect = { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON() {} };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(Range.prototype as any).getClientRects = () => [];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(Range.prototype as any).getBoundingClientRect = () => emptyRect;

const noop = () => {};
const callbacks = {
  onChange: noop,
  onSlashTrigger: noop,
  onSelectionBubble: noop,
  onContextMenu: noop,
  onBlockHandleMenu: noop,
  onBlockPlusClick: noop,
  onWikiLinkClick: noop,
  onImageMakeFreeform: noop,
  onEditProgressLabel: noop,
  onEditToggleSummary: noop,
};

let editors: LiveNoteEditor[] = [];
function load(md: string): LiveNoteEditor {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const ed = new LiveNoteEditor(host, md, callbacks);
  editors.push(ed);
  return ed;
}
/** markdown -> editor -> markdown -> editor -> markdown must be stable */
function roundtrip(md: string) {
  const first = load(md).getMarkdown();
  const second = load(first).getMarkdown();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { first, second, json: editors[editors.length - 1].editor.getJSON() as any };
}

afterEach(() => {
  editors.forEach((e) => e.destroy());
  editors = [];
  document.body.innerHTML = "";
});

function findNode(json: any, type: string): any {
  if (json.type === type) return json;
  for (const c of json.content || []) {
    const f = findNode(c, type);
    if (f) return f;
  }
  return null;
}

describe("markdown roundtrip", () => {
  it("keeps headings, lists, tasks and code", () => {
    const md = "# Başlık\n\nMetin **kalın** ve *italik*.\n\n- a\n- b\n\nGörevler:\n\n- [x] bitti\n- [ ] yapılacak\n\n```ts\nconst x = 1;\n```";
    const { first, second } = roundtrip(md);
    expect(second).toBe(first);
    expect(first).toContain("# Başlık");
    expect(first).toContain("**kalın**");
    expect(first).toContain("- [x] bitti");
    expect(first).toContain("```ts");
  });

  it("keeps wikilinks as [[...]]", () => {
    const { first, second, json } = roundtrip("Bak: [[Ağ Temelleri & Protokoller]] notu.");
    expect(first).toContain("[[Ağ Temelleri & Protokoller]]");
    expect(second).toBe(first);
    expect(findNode(json, "wikiLink")?.attrs.title).toBe("Ağ Temelleri & Protokoller");
  });

  it("keeps toggle card style, color and rich inner content", () => {
    const md =
      '<div data-toggle-card="true" data-summary="Detaylar" data-style="glass" data-color="#9333ea"><ul><li><p><strong>Kalın</strong> madde</p></li></ul><p>İkinci paragraf</p></div>';
    const { first, second, json } = roundtrip(md);
    expect(second).toBe(first);
    const tc = findNode(json, "toggleCard");
    expect(tc).toBeTruthy();
    expect(tc.attrs.summary).toBe("Detaylar");
    expect(tc.attrs.cardStyle).toBe("glass");
    expect(tc.attrs.color).toBe("#9333ea");
    expect(findNode(tc, "bulletList")).toBeTruthy();
    expect(JSON.stringify(tc)).toContain("İkinci paragraf");
    expect(JSON.stringify(tc)).toContain('"bold"');
  });

  it("migrates legacy <details> toggle cards", () => {
    const md = '<details data-toggle-card="true" data-summary="Eski"><summary>Eski</summary>gizli metin</details>';
    const { json } = roundtrip(md);
    const tc = findNode(json, "toggleCard");
    expect(tc?.attrs.summary).toBe("Eski");
    expect(JSON.stringify(tc)).toContain("gizli metin");
    expect(JSON.stringify(tc)).not.toContain('"text":"Eski"');
  });

  it("keeps formatting inside callouts", () => {
    const md = '<div data-callout="tip" data-style="stripe" data-color="#1e7356"><b>Önemli:</b> metin</div>';
    const { first, second, json } = roundtrip(md);
    expect(second).toBe(first);
    const c = findNode(json, "calloutBlock");
    expect(c.attrs.variant).toBe("tip");
    expect(c.attrs.cardStyle).toBe("stripe");
    expect(JSON.stringify(c)).toContain('"bold"');
    expect(JSON.stringify(c)).toContain("Önemli:");
  });

  it("converts GitHub style > [!TIP] alerts into callouts", () => {
    const { json, first } = roundtrip("> [!TIP]\n> Kısa ipucu metni.");
    const c = findNode(json, "calloutBlock");
    expect(c?.attrs.variant).toBe("tip");
    expect(JSON.stringify(c)).toContain("Kısa ipucu metni.");
    expect(first).not.toContain("[!TIP]");
  });

  it("keeps visual blocks and their attributes", () => {
    const md = [
      '<div data-progress-bar="true" data-label="PLC" data-value="70" data-color="#1e7356" data-variant="radial" data-current="14" data-target="20"></div>',
      '<div data-chart-block="true" data-title="Grafik" data-chart-type="line" data-variant="glass" data-items="[{&quot;label&quot;:&quot;A&quot;,&quot;value&quot;:3,&quot;color&quot;:&quot;#111111&quot;}]"></div>',
      '<div data-metric-block="true" data-variant="pill" data-items="[{&quot;label&quot;:&quot;K&quot;,&quot;value&quot;:&quot;1&quot;,&quot;delta&quot;:&quot;+1&quot;,&quot;trend&quot;:&quot;up&quot;,&quot;color&quot;:&quot;#222222&quot;}]"></div>',
      '<div data-quote-block="true" data-text="Söz &amp; anlam" data-author="Yazar" data-variant="editorial" data-color="#2f49d1"></div>',
      '<div data-steps-block="true" data-title="Yol" data-variant="horizontal" data-color="#2f49d1" data-items="[{&quot;title&quot;:&quot;S1&quot;,&quot;subtitle&quot;:&quot;x&quot;,&quot;state&quot;:&quot;done&quot;}]"></div>',
      '<div data-compare-block="true" data-lt="Artı" data-rt="Eksi" data-lc="#1e7356" data-rc="#dc2626" data-variant="split" data-li="[&quot;a &amp; b&quot;]" data-ri="[&quot;c&quot;]"></div>',
    ].join("\n\n");
    const { first, second, json } = roundtrip(md);
    expect(second).toBe(first);
    const p = findNode(json, "progressBlock");
    expect(p.attrs).toMatchObject({ label: "PLC", value: 70, variant: "radial", current: "14", target: "20" });
    const ch = findNode(json, "chartBlock");
    expect(ch.attrs.chartType).toBe("line");
    expect(JSON.parse(ch.attrs.items)[0].label).toBe("A");
    expect(findNode(json, "metricBlock").attrs.variant).toBe("pill");
    expect(findNode(json, "quoteBlock").attrs.text).toBe("Söz & anlam");
    expect(JSON.parse(findNode(json, "stepsBlock").attrs.items)[0].state).toBe("done");
    const cmp = findNode(json, "compareBlock");
    expect(cmp.attrs.leftTitle).toBe("Artı");
    expect(JSON.parse(cmp.attrs.leftItems)).toEqual(["a & b"]);
  });

  it("keeps colored tables", () => {
    const md =
      '<table data-tstyle="accent">\n  <tr>\n    <th data-bg="#e0e7ff">A</th>\n    <th>B</th>\n  </tr>\n  <tr>\n    <td>1</td>\n    <td data-bg="#dcfce7">2</td>\n  </tr>\n</table>';
    const { first, second, json } = roundtrip(md);
    expect(second).toBe(first);
    const t = findNode(json, "table");
    expect(t.attrs.tableStyle).toBe("accent");
    expect(JSON.stringify(t)).toContain("#dcfce7");
  });

  it("keeps plain markdown tables as markdown", () => {
    const md = "| Konu | Durum |\n| --- | --- |\n| Ağ | Hazır |";
    const { first, second } = roundtrip(md);
    expect(second).toBe(first);
    expect(first).toContain("| Konu | Durum |");
  });

  it("keeps text color and highlight marks", () => {
    const md =
      'A <span data-text-color="#2f49d1" style="--tcol:#2f49d1;color:#2f49d1">renkli</span> ve <mark data-color="#fef08a" style="background-color:#fef08a">vurgu</mark>.';
    const { first, second, json } = roundtrip(md);
    expect(second).toBe(first);
    const s = JSON.stringify(json);
    expect(s).toContain("textColor");
    expect(s).toContain("highlight");
  });

  it("keeps images with width and alignment", () => {
    const md = '<img src="attachment://foto.png" alt="x" data-width="45%" data-align="center" />';
    const { first, second, json } = roundtrip(md);
    expect(second).toBe(first);
    const img = findNode(json, "image");
    expect(img.attrs).toMatchObject({ src: "attachment://foto.png", width: "45%", align: "center" });
  });
});

describe("columns & tables", () => {
  it("keeps real columns with rich content", () => {
    const md = [
      '<div data-columns="2">',
      "",
      '<div data-column="true">',
      "",
      "### Sol",
      "",
      "- **madde** bir",
      "- madde iki",
      "",
      "</div>",
      "",
      '<div data-column="true">',
      "",
      "Sağ *metin*",
      "",
      "</div>",
      "",
      "</div>",
      "",
      "Sonraki paragraf",
    ].join("\n");
    const { first, second, json } = roundtrip(md);
    expect(second).toBe(first);
    const cols = findNode(json, "columnsBlock");
    expect(cols.content).toHaveLength(2);
    expect(cols.content[0].content[0].type).toBe("heading");
    expect(cols.content[0].content[1].type).toBe("bulletList");
    expect(first).toContain("- **madde** bir");
    expect(first).toContain("Sağ *metin*");
    expect(json.content[json.content.length - 1].content[0].text).toBe("Sonraki paragraf");
  });

  it("inserts columns from the action", () => {
    const ed = load("x");
    ed.editor.commands.setTextSelection(2);
    ed.applyAction("columns");
    const md = ed.getMarkdown();
    expect(md).toContain('data-columns="2"');
    const again = load(md).editor.getJSON();
    expect(findNode(again, "columnsBlock").content).toHaveLength(2);
  });

  it("keeps every paragraph of a table cell and formatting in colored tables", () => {
    const ed = load("| A | B |\n| --- | --- |\n| bir | iki |");
    const json: any = ed.editor.getJSON(); // eslint-disable-line @typescript-eslint/no-explicit-any
    // Add a second paragraph to the first body cell
    const cell = json.content![0].content![1].content![0];
    cell.content!.push({ type: "paragraph", content: [{ type: "text", text: "ikinci satır" }] });
    ed.editor.commands.setContent(json);
    const md = ed.getMarkdown();
    expect(md).toContain("bir<br>ikinci satır");
    expect(load(md).getMarkdown()).toBe(md);
    expect(load(md).editor.getJSON().content![0].content).toHaveLength(2);

    const colored = [
      '<table data-tstyle="striped">',
      "  <tr>",
      "    <th>Başlık</th>",
      "  </tr>",
      "  <tr>",
      '    <td data-bg="#fef08a" style="background-color:#fef08a"><strong>kalın</strong> ve <em>italik</em></td>',
      "  </tr>",
      "</table>",
    ].join("\n");
    const { first, second } = roundtrip(colored);
    expect(second).toBe(first);
    expect(first).toContain("<strong>kalın</strong>");
    expect(first).not.toContain("**");
  });

  it("adds rows and columns from the table edge buttons", () => {
    const ed = load("| A | B |\n| --- | --- |\n| 1 | 2 |");
    ed.addTableEdge(0, "row");
    ed.addTableEdge(0, "col");
    const table: any = ed.editor.getJSON().content![0]; // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(table.content).toHaveLength(3);
    expect(table.content![0].content).toHaveLength(3);
  });
});

describe("block handle actions", () => {
  it("turns the hovered block into a heading even when the caret is elsewhere", () => {
    const ed = load("Birinci\n\nİkinci");
    ed.editor.commands.setTextSelection(2); // caret in first paragraph
    const secondPos = ed.editor.state.doc.child(0).nodeSize;
    ed.turnBlockInto(secondPos, "h2");
    expect(ed.getMarkdown()).toBe("Birinci\n\n## İkinci");
  });

  it("opens an empty line with / below a block", () => {
    const ed = load("Bir\n\nİki");
    ed.startSlashBelow(0);
    expect(ed.getSlashQuery()).toBe("");
    expect(ed.editor.state.doc.child(1).textContent).toBe("/");
  });

  it("colors a whole block", () => {
    const ed = load("Renkli satır");
    ed.setBlockColor(0, "text", "#dc2626");
    expect(ed.getMarkdown()).toContain("#dc2626");
  });

  it("keeps the v0.8 blocks (toc, countdown, link card, habits, sticky)", () => {
    const habits = JSON.stringify([{ name: "Spor \"sabah\"", days: [true, false, false, false, false, false, true] }]);
    const md = [
      "# Sayfa",
      "<div data-toc=\"true\" data-title=\"Konular\"></div>",
      "## Bölüm A",
      "<div data-countdown=\"true\" data-title=\"Prüfung\" data-date=\"2027-05-20\" data-color=\"#e03e3e\"></div>",
      "<div data-linkcard=\"true\" data-url=\"https://example.com/a?b=1&c=2\" data-title=\"Örnek\" data-desc=\"Açıklama <b>\"></div>",
      `<div data-habits="true" data-title="Hafta" data-items="${habits.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}" data-color="#0f7b6c"></div>`,
      "<div data-sticky=\"true\" data-text=\"Unutma: kira\" data-color=\"#e8f3ec\" data-tilt=\"right\"></div>",
      "Son paragraf.",
    ].join("\n\n");
    const { first, second, json } = roundtrip(md);
    expect(second).toBe(first);
    expect(findNode(json, "tocBlock").attrs.title).toBe("Konular");
    expect(findNode(json, "countdownBlock").attrs).toMatchObject({ title: "Prüfung", date: "2027-05-20", color: "#e03e3e" });
    expect(findNode(json, "linkCardBlock").attrs).toMatchObject({ url: "https://example.com/a?b=1&c=2", title: "Örnek", desc: "Açıklama <b>" });
    expect(JSON.parse(findNode(json, "habitBlock").attrs.items)[0]).toEqual(JSON.parse(habits)[0]);
    expect(findNode(json, "stickyBlock").attrs).toMatchObject({ text: "Unutma: kira", tilt: "right" });
    expect(first).toContain("Son paragraf.");
    expect(first).toContain("## Bölüm A");
  });

  it("inserts the new blocks from actions without replacing each other", () => {
    const ed = load("# T\n\nx");
    for (const a of ["toc", "countdown", "linkcard", "habits", "sticky"]) ed.applyAction(a);
    const types = (ed.editor.getJSON().content || []).map((n: any) => n.type);
    for (const t of ["tocBlock", "countdownBlock", "linkCardBlock", "habitBlock", "stickyBlock"]) expect(types).toContain(t);
  });

  it("showcase note uses every visual block and saves stably", async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const fs: any = await import(/* @vite-ignore */ "node:fs" as string);
    const path = "src-tauri/src/seed/gorsel-ogeler-vitrini.md";
    const md = fs.readFileSync(path, "utf8");
    const { first, second, json } = roundtrip(md);
    expect(second).toBe(first);
    const types = new Set<string>();
    const walk = (n: any) => { types.add(n.type); (n.content || []).forEach(walk); };
    walk(json);
    for (const t of ["bannerBlock", "tocBlock", "metricBlock", "cardsBlock", "countdownBlock", "progressBlock", "ratingBlock",
      "kanbanBlock", "stepsBlock", "taskList", "habitBlock", "chartBlock", "columnsBlock", "table", "compareBlock", "calloutBlock",
      "toggleCard", "codeBlock", "stickyBlock", "linkCardBlock", "quoteBlock", "wikiLink"]) expect(types, t).toContain(t);
    if ((globalThis as any).process?.env?.WRITE_SHOWCASE) fs.writeFileSync(path, first.endsWith("\n") ? first : first + "\n");
  });

  it("+ picker inserts the chosen block below the hovered block without any '/' text", () => {
    const ed = load("# T\n\nBirinci\n\nİkinci");
    const doc = ed.editor.state.doc;
    const firstPos = doc.child(0).nodeSize; // position of "Birinci"
    ed.insertBlockBelow(firstPos, "kanban");
    const types = (ed.editor.getJSON().content || []).map((n: any) => n.type);
    expect(types.slice(0, 4)).toEqual(["heading", "paragraph", "kanbanBlock", "paragraph"]);
    expect(ed.editor.getText()).not.toContain("/");
    ed.insertBlockBelow(firstPos, "h2");
    expect((ed.editor.getJSON().content || [])[2].type).toBe("heading");
  });

  it("[[ autocomplete turns the typed query into a note link", () => {
    const ed = load("Bak: ");
    ed.editor.commands.focus("end");
    ed.editor.commands.insertContent("[[Ağ Tem");
    expect(ed.getWikiQuery()).toBe("Ağ Tem");
    ed.insertWikiLinkFromQuery(6, "Ağ Temelleri & Protokoller");
    expect(ed.getMarkdown()).toContain("[[Ağ Temelleri & Protokoller]]");
    expect(ed.getWikiQuery()).toBeNull();
  });

  it("keeps kanban, card grid, banner and rating blocks", () => {
    const ed = load("x");
    for (const a of ["kanban", "cards", "banner", "rating"]) ed.applyAction(a);
    const md = ed.getMarkdown();
    const { second, json } = roundtrip(md);
    expect(second).toBe(roundtrip(md).first);
    for (const t of ["kanbanBlock", "cardsBlock", "bannerBlock", "ratingBlock"]) expect(findNode(json, t), t).toBeTruthy();
    expect(JSON.parse(findNode(json, "kanbanBlock").attrs.items)[0].title).toBe("Yapılacak");
  });

  it("keeps flashcards, timeline, gauges and week plan blocks", () => {
    const ed = load("x");
    for (const a of ["flashcards", "timeline", "gauges", "week"]) ed.applyAction(a);
    const md = ed.getMarkdown();
    const { second, json } = roundtrip(md);
    expect(second).toBe(roundtrip(md).first);
    for (const t of ["flashcardBlock", "timelineBlock", "gaugeBlock", "weekBlock"]) expect(findNode(json, t), t).toBeTruthy();
    expect(JSON.parse(findNode(json, "flashcardBlock").attrs.cards)[0].a).toBe("U = R · I");
    expect(JSON.parse(findNode(json, "weekBlock").attrs.days)).toHaveLength(7);
  });

  it("keeps pomodoro, priority matrix and vocabulary blocks", () => {
    const ed = load("x");
    for (const a of ["pomodoro", "matrix", "vocab", "flashcards", "cards"]) ed.applyAction(a);
    const md = ed.getMarkdown();
    const { second, json } = roundtrip(md);
    expect(second).toBe(roundtrip(md).first);
    for (const t of ["pomodoroBlock", "matrixBlock", "vocabBlock", "flashcardBlock", "cardsBlock"]) expect(findNode(json, t), t).toBeTruthy();
    expect(findNode(json, "pomodoroBlock").attrs.work).toBe("25");
    expect(JSON.parse(findNode(json, "matrixBlock").attrs.quads)).toHaveLength(4);
    expect(JSON.parse(findNode(json, "vocabBlock").attrs.words)[0].art).toBe("der");
  });

  it("inserts images, file links and note links without touching the text", () => {
    const ed = load("Birinci satır\n\nİkinci satır");
    ed.editor.commands.setTextSelection(3);
    const after = ed.insertImageAt("attachment://a.png", null, "a");
    ed.insertAttachmentLinkAt("20261205_rapor.pdf", "rapor.pdf", after);
    let md = ed.getMarkdown();
    expect(md.indexOf("Birinci")).toBeLessThan(md.indexOf("attachment://a.png"));
    expect(md.indexOf("attachment://a.png")).toBeLessThan(md.indexOf("[📎 rapor.pdf](attachment://20261205_rapor.pdf)"));
    expect(md.indexOf("rapor.pdf")).toBeLessThan(md.indexOf("İkinci"));
    // an explicit drop position (top of the note)
    ed.insertImageAt("attachment://b.png", 0, "b");
    md = ed.getMarkdown();
    expect(md.indexOf("attachment://b.png")).toBeLessThan(md.indexOf("Birinci"));
    // note link at the caret keeps the selected text
    ed.editor.commands.setTextSelection({ from: md.length > 0 ? 1 : 0, to: 1 });
    const pos = ed.editor.state.doc.content.size - 1;
    ed.editor.commands.setTextSelection(pos);
    ed.insertWikiLinkAtCaret("Ağ Temelleri");
    expect(ed.getMarkdown()).toContain("[[Ağ Temelleri]]");
    expect(ed.getMarkdown()).toContain("İkinci satır");
    const again = roundtrip(ed.getMarkdown());
    expect(again.second).toBe(again.first);
  });
});

describe("sample animal notes", () => {
  const samples = { hub: animalHub, bear: animalBear, octo: animalOcto };
  for (const [name, md] of Object.entries(samples)) {
    it(`${name}: loads every block and round-trips stably`, () => {
      const { first, second, json } = roundtrip(md);
      expect(second).toBe(first);
      expect(findNode(json, "image")?.attrs.src).toMatch(/^attachment:\/\/lk-ornek-/);
      expect(findNode(json, "wikiLink")).toBeTruthy();
      // nothing fell back to plain text: no raw block markup left in paragraphs
      expect(JSON.stringify(json)).not.toContain("data-items=");
    });
  }
  it("links the three notes to each other", () => {
    expect(animalHub).toContain("[[Kutup Ayısı]]");
    expect(animalHub).toContain("[[Ahtapot]]");
    expect(animalBear).toContain("[[Hayvanlar Alemi — Keşif Defteri]]");
    expect(animalOcto).toContain("[[Kutup Ayısı]]");
  });
});
