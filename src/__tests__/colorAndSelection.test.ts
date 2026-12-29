// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { TextSelection } from "@tiptap/pm/state";
import { collapseSelectionUnderPress, LiveNoteEditor } from "../editor";
import { mountColorStudio } from "../colorStudio";

const emptyRect = { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON() {} };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(Range.prototype as any).getClientRects = () => [];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(Range.prototype as any).getBoundingClientRect = () => emptyRect;
// jsdom has no canvas: a stub 2D context is enough for the studio to draw nothing
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(HTMLCanvasElement.prototype as any).getContext = () => new Proxy({}, { get: () => () => ({ addColorStop() {} }) });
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
});
const press = (el: Element, init: MouseEventInit = {}) => {
  const e = new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0, detail: 1, ...init });
  el.dispatchEvent(e);
  return e;
};

describe("v0.24.3 colour studio", () => {
  it("a press on the pad or a saved colour keeps the editor focus, the hex field still takes it", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    mountColorStudio(host, { onPick: noop });
    expect(press(host.querySelector(".cs-sv-canvas")!).defaultPrevented).toBe(true);
    expect(press(host.querySelector("[data-pick]")!).defaultPrevented).toBe(true);
    expect(press(host.querySelector(".cs-hex-input")!).defaultPrevented).toBe(false);
  });

  it("a saved colour is applied on click; a drag over a hidden pad applies nothing (no black)", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const picks: (string | null)[] = [];
    mountColorStudio(host, { onPick: (hex) => picks.push(hex) });
    const sw = host.querySelector<HTMLElement>("[data-pick]")!;
    sw.click();
    expect(picks).toEqual([sw.dataset.pick]);
    // jsdom boxes are 0×0, like a pad whose toolbar was closed under the mouse
    const pad = host.querySelector(".cs-sv-canvas")!;
    press(pad, { clientX: 300, clientY: 300 });
    window.dispatchEvent(new MouseEvent("mousemove", { clientX: 400, clientY: 400 }));
    window.dispatchEvent(new MouseEvent("mouseup", { clientX: 400, clientY: 400 }));
    expect(picks.length).toBe(1);
    expect(host.querySelector<HTMLInputElement>(".cs-hex-input")!.value).toBe(sw.dataset.pick);
  });
});

describe("v0.24.3 text colours", () => {
  const marksOf = (ed: LiveNoteEditor) => JSON.stringify(ed.editor.getJSON());

  it("picking the same highlight twice keeps it (it used to switch it off)", () => {
    const ed = load("Merhaba dünya");
    ed.editor.commands.setTextSelection({ from: 1, to: 8 });
    ed.applyAction("highlight", "#fef08a");
    ed.applyAction("highlight", "#fef08a");
    expect(marksOf(ed)).toContain("#fef08a");
    ed.applyAction("highlight", "#bbf7d0");
    expect(marksOf(ed)).toContain("#bbf7d0");
    expect(marksOf(ed)).not.toContain("#fef08a");
  });

  it("text colour is set and cleared", () => {
    const ed = load("Merhaba dünya");
    ed.editor.commands.setTextSelection({ from: 1, to: 8 });
    ed.applyAction("color", "#dc2626");
    expect(marksOf(ed)).toContain("#dc2626");
    ed.applyAction("color");
    expect(marksOf(ed)).not.toContain("#dc2626");
  });
});

describe("v0.24.3 selecting inside a selection", () => {
  it("a plain press inside selected text collapses it there, so a drag starts a new selection", () => {
    const ed = load("Merhaba dünya ve herkes");
    const view = ed.editor.view;
    view.posAtCoords = () => ({ pos: 5, inside: -1, affinity: 0 as const });
    ed.editor.commands.setTextSelection({ from: 1, to: 14 });
    const ev = (init: MouseEventInit = {}) => new MouseEvent("mousedown", { button: 0, detail: 1, ...init });
    // a double click (word select) and shift+click (extend) are left to the browser
    expect(collapseSelectionUnderPress(view, ev({ detail: 2 }))).toBe(false);
    expect(collapseSelectionUnderPress(view, ev({ shiftKey: true }))).toBe(false);
    expect(view.state.selection.empty).toBe(false);
    expect(collapseSelectionUnderPress(view, ev())).toBe(true);
    expect(view.state.selection).toBeInstanceOf(TextSelection);
    expect([view.state.selection.from, view.state.selection.to]).toEqual([5, 5]);
  });

  it("a press outside the selection is left alone", () => {
    const ed = load("Merhaba dünya ve herkes");
    const view = ed.editor.view;
    view.posAtCoords = () => ({ pos: 20, inside: -1, affinity: 0 as const });
    ed.editor.commands.setTextSelection({ from: 1, to: 8 });
    expect(collapseSelectionUnderPress(view, new MouseEvent("mousedown", { button: 0, detail: 1 }))).toBe(false);
    expect([view.state.selection.from, view.state.selection.to]).toEqual([1, 8]);
  });
});
