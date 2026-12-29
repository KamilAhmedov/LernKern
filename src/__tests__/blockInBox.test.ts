// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { LiveNoteEditor } from "../editor";

const emptyRect = { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON() {} };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(Range.prototype as any).getClientRects = () => [];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(Range.prototype as any).getBoundingClientRect = () => emptyRect;
const noop = () => {};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const callbacks: any = new Proxy({}, { get: () => noop });
let editors: LiveNoteEditor[] = [];
afterEach(() => {
  editors.forEach((e) => e.destroy());
  editors = [];
  document.body.innerHTML = "";
});

/** A callout with three Shift+Enter lines, the caret at the end of the middle one (or where asked). */
function boxWithCaret(where: "mid" | "start" | "end" = "mid"): LiveNoteEditor {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const ed = new LiveNoteEditor(host, "", callbacks);
  editors.push(ed);
  ed.editor.commands.setContent([
    {
      type: "calloutBlock",
      attrs: { variant: "info", cardStyle: "card" },
      content: [{ type: "text", text: "L1" }, { type: "hardBreak" }, { type: "text", text: "L2" }, { type: "hardBreak" }, { type: "text", text: "L3" }],
    },
    { type: "paragraph" },
  ]);
  let pos = 0;
  ed.editor.state.doc.descendants((n, p) => {
    if (n.isText && n.text === (where === "start" ? "L1" : where === "end" ? "L3" : "L2")) pos = where === "start" ? p : p + n.nodeSize;
  });
  ed.editor.commands.setTextSelection(pos);
  return ed;
}

/** Top-level blocks; a callout shows its lines, "BR" for a line break. */
function shape(ed: LiveNoteEditor): string[] {
  const out: string[] = [];
  ed.editor.state.doc.forEach((n) => {
    if (n.type.name !== "calloutBlock") return void out.push(n.type.name);
    const parts: string[] = [];
    n.forEach((c) => parts.push(c.isText ? c.text! : "BR"));
    out.push(`box[${parts.join("|")}]`);
  });
  return out;
}

describe("a block put between the lines of a callout", () => {
  it("splits the box exactly between the two lines (no empty first or last line left behind)", () => {
    const ed = boxWithCaret();
    ed.applyAction("chart");
    expect(shape(ed)).toEqual(["box[L1|BR|L2]", "chartBlock", "box[L3]", "paragraph"]);
  });

  it("a task list or code block picked inside the box is a new line, the box and its text stay", () => {
    for (const action of ["task", "codeblock", "h2"]) {
      const ed = boxWithCaret();
      ed.applyAction(action);
      const want = action === "task" ? "taskList" : action === "codeblock" ? "codeBlock" : "heading";
      expect(shape(ed)).toEqual(["box[L1|BR|L2]", want, "box[L3]", "paragraph"]);
      // the caret is on the new, empty line
      expect(ed.editor.state.selection.$from.parent.textContent).toBe("");
    }
  });

  it("at the start or the end of the box the new line goes before or after it, without an empty box", () => {
    const a = boxWithCaret("start");
    a.applyAction("task");
    expect(shape(a)).toEqual(["taskList", "box[L1|BR|L2|BR|L3]", "paragraph"]);
    const b = boxWithCaret("end");
    b.applyAction("task");
    expect(shape(b)).toEqual(["box[L1|BR|L2|BR|L3]", "taskList", "paragraph"]);
  });

  it("a paragraph with line breaks still turns into a code block with every line kept", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const ed = new LiveNoteEditor(host, "", callbacks);
    editors.push(ed);
    ed.editor.commands.setContent([
      { type: "paragraph", content: [{ type: "text", text: "A1" }, { type: "hardBreak" }, { type: "text", text: "A2" }, { type: "hardBreak" }, { type: "text", text: "A3" }] },
    ]);
    ed.editor.commands.setTextSelection(5); // end of "A2", right before a line break
    ed.applyAction("codeblock");
    expect(ed.editor.state.doc.firstChild?.type.name).toBe("codeBlock");
    expect(ed.editor.state.doc.firstChild?.textContent).toBe("A1\nA2\nA3");
  });
});

describe("a block moved with the handle", () => {
  it("gets the caret and the focus, so typing goes into the moved line, not into the one now in its old place", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const ed = new LiveNoteEditor(host, "", callbacks);
    editors.push(ed);
    ed.editor.commands.setContent([
      { type: "paragraph", content: [{ type: "text", text: "Bir" }] },
      { type: "paragraph", content: [{ type: "text", text: "Yeni" }] },
      { type: "paragraph", content: [{ type: "text", text: "Iki" }] },
      { type: "paragraph", content: [{ type: "text", text: "Uc" }] },
    ]);
    // the handle had the focus while dragging
    const handle = document.createElement("button");
    document.body.appendChild(handle);
    handle.focus();
    ed.reorderTopBlock(1, 3, true);
    expect(ed.editor.state.doc.child(3).textContent).toBe("Yeni");
    expect(ed.editor.state.selection.$from.parent.textContent).toBe("Yeni");
    expect(document.activeElement).toBe(ed.editor.view.dom);
  });
});
