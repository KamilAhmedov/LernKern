// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { LiveNoteEditor } from "../editor";

const noop = () => {};
// jsdom has no layout: give ranges an empty rect so selection updates do not throw
if (!Range.prototype.getBoundingClientRect) {
  Range.prototype.getBoundingClientRect = () => new DOMRect(0, 0, 0, 0);
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
}
let editors: LiveNoteEditor[] = [];
let lastChange = "";
function load(md: string): LiveNoteEditor {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const ed = new LiveNoteEditor(host, md, {
    onChange: (m) => { lastChange = m; },
    onSlashTrigger: noop,
    onSelectionBubble: noop,
    onContextMenu: noop,
    onBlockHandleMenu: noop,
    onBlockPlusClick: noop,
    onWikiLinkClick: noop,
    onImageMakeFreeform: noop,
    onEditProgressLabel: noop,
    onEditToggleSummary: noop,
  });
  editors.push(ed);
  return ed;
}
afterEach(() => {
  editors.forEach((e) => e.destroy());
  editors = [];
  lastChange = "";
  document.body.innerHTML = "";
});

/** Puts the caret at the end of the last text block. */
function caretToEnd(ed: LiveNoteEditor) {
  ed.editor.commands.setTextSelection(ed.editor.state.doc.content.size - 1);
}

describe("editor helpers", () => {
  it("detects slash commands only at word start and outside code", () => {
    const ed = load("Merhaba /tab");
    caretToEnd(ed);
    expect(ed.getSlashQuery()).toBe("tab");

    const ed2 = load("tarih 12/05");
    caretToEnd(ed2);
    expect(ed2.getSlashQuery()).toBeNull();

    const ed3 = load("```\n/kod\n```");
    caretToEnd(ed3);
    expect(ed3.getSlashQuery()).toBeNull();
  });

  it("removes the typed /query when a command runs", () => {
    const ed = load("Başla /bas");
    caretToEnd(ed);
    ed.removeSlashCommand(3);
    expect(ed.getMarkdown().trim()).toBe("Başla");
  });

  it("builds the outline from real headings only", () => {
    const ed = load("# Ana\n\n```bash\n# yorum\n```\n\n## Alt\n\n### Derin\n\n## \n");
    expect(ed.getHeadings()).toEqual([
      { level: 1, text: "Ana" },
      { level: 2, text: "Alt" },
      { level: 3, text: "Derin" },
    ]);
  });

  it("inserts visual blocks through applyAction and serializes them", () => {
    const ed = load("Metin");
    caretToEnd(ed);
    for (const act of ["chart", "metric", "steps", "compare", "quotecard", "progress", "callout", "toggle", "table"]) {
      ed.applyAction(act);
    }
    const md = ed.getMarkdown();
    for (const marker of [
      "data-chart-block",
      "data-metric-block",
      "data-steps-block",
      "data-compare-block",
      "data-quote-block",
      "data-progress-bar",
      "data-callout",
      "data-toggle-card",
    ]) {
      expect(md).toContain(marker);
    }
    expect(lastChange).toBe(md);
  });

  it("reorders top-level blocks", () => {
    const ed = load("Bir\n\nİki\n\nÜç");
    ed.reorderTopBlock(0, 2);
    expect(ed.getMarkdown().split(/\n+/)).toEqual(["İki", "Üç", "Bir"]);
  });

  it("moves a block in every direction, one undo step each", () => {
    const ed = load("A\n\nB\n\nC\n\nD");
    ed.reorderTopBlock(3, 0);
    expect(ed.getMarkdown().split(/\n+/)).toEqual(["D", "A", "B", "C"]);
    ed.reorderTopBlock(0, 3);
    expect(ed.getMarkdown().split(/\n+/)).toEqual(["A", "B", "C", "D"]);
    ed.reorderTopBlock(1, 2);
    expect(ed.getMarkdown().split(/\n+/)).toEqual(["A", "C", "B", "D"]);
    // out-of-range moves are ignored
    ed.reorderTopBlock(0, 9);
    expect(ed.getMarkdown().split(/\n+/)).toEqual(["A", "C", "B", "D"]);
    // one Ctrl+Z undoes one move
    ed.editor.commands.undo();
    expect(ed.getMarkdown().split(/\n+/)).toEqual(["A", "B", "C", "D"]);
  });

  it("moves the caret's block, including a selected visual block", async () => {
    const ed = load("Bir\n\nİki\n\nÜç");
    ed.editor.commands.setTextSelection(2); // inside "Bir"
    ed.moveCaretBlock(1);
    expect(ed.getMarkdown().split(/\n+/)).toEqual(["İki", "Bir", "Üç"]);
    expect(ed.editor.state.selection.$from.parent.textContent).toBe("Bir");

    const ed2 = load("Bir");
    caretToEnd(ed2);
    ed2.applyAction("chart");
    const { NodeSelection } = await import("@tiptap/pm/state");
    let chartPos = -1;
    ed2.editor.state.doc.forEach((n, p) => {
      if (n.type.name === "chartBlock") chartPos = p;
    });
    ed2.editor.view.dispatch(ed2.editor.state.tr.setSelection(NodeSelection.create(ed2.editor.state.doc, chartPos)));
    ed2.moveCaretBlock(-1);
    expect(ed2.editor.state.doc.child(0).type.name).toBe("chartBlock");
    expect(ed2.editor.state.selection instanceof NodeSelection).toBe(true);
  });
});
