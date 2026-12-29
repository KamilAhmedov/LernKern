import { describe, expect, it } from "vitest";
import { canvasToSvg, CanvasItem, CanvasState, contentBounds, edgeGeometry, parseCanvas, strokeDistance, wrapLines } from "../visualizer";

const sample = (): CanvasState => ({ items: [{ id: "s", kind: "sticky", x: 0, y: 0, w: 10, h: 10, text: "x", color: "#fff" }], edges: [], strokes: [] });
const card = (id: string, x: number, y: number, w = 100, h = 60): CanvasItem => ({ id, kind: "rect", x, y, w, h, text: id, color: "#fff" });

describe("canvas: loading", () => {
  it("shows the sample cards only on a board that was never saved", () => {
    expect(parseCanvas('{"items":[],"edges":[],"strokes":[]}', sample).items).toHaveLength(1);
    expect(parseCanvas("", sample).items).toHaveLength(1);
    // emptied by the user and saved by this version: stays empty
    expect(parseCanvas('{"v":2,"items":[],"edges":[],"strokes":[]}', sample).items).toHaveLength(0);
  });
  it("keeps old saves and drops broken entries", () => {
    const s = parseCanvas(JSON.stringify({ items: [card("a", 0, 0), null], edges: [{ id: "e", from: "a" }], strokes: [{ points: [] }, {}] }), sample);
    expect(s.items.map((i) => i.id)).toEqual(["a"]);
    expect(s.edges).toHaveLength(0);
    expect(s.strokes).toHaveLength(1);
    expect(s.v).toBe(2);
  });
});

describe("canvas: geometry", () => {
  it("arrows leave and enter on the facing sides", () => {
    const side = edgeGeometry(card("a", 0, 0), card("b", 300, 0));
    expect(side.d.startsWith("M 100 30")).toBe(true);
    expect(side.d.endsWith("300 30")).toBe(true);
    const below = edgeGeometry(card("a", 0, 0), card("b", 0, 300));
    expect(below.d.startsWith("M 50 60")).toBe(true);
    expect(below.d.endsWith("50 300")).toBe(true);
  });
  it("bounds cover cards and drawings", () => {
    const s: CanvasState = { items: [card("a", 10, 20)], edges: [], strokes: [{ points: [{ x: 300, y: 5 }, { x: 320, y: 400 }], color: "#000", width: 2 }] };
    expect(contentBounds(s)).toEqual({ x: 10, y: 5, w: 310, h: 395 });
    expect(contentBounds({ items: [], edges: [], strokes: [] })).toBeNull();
  });
  it("eraser distance is measured to the line, not only to its points", () => {
    const s = { points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], color: "#000", width: 2 };
    expect(strokeDistance(s, 50, 3)).toBeCloseTo(3);
    expect(strokeDistance(s, 150, 0)).toBeCloseTo(50);
  });
});

describe("canvas: export", () => {
  it("wraps text by words and keeps line breaks", () => {
    expect(wrapLines("eins zwei drei vier", 9)).toEqual(["eins zwei", "drei vier"]);
    expect(wrapLines("a\n\nb", 10)).toEqual(["a", "", "b"]);
  });
  it("the SVG holds cards, arrows, labels and drawings and escapes text", () => {
    const s: CanvasState = {
      items: [card("a", 0, 0), { ...card("b", 300, 0, 260), kind: "diamond", text: "<ja & nein>" }],
      edges: [{ id: "e", from: "a", to: "b", label: "weiter" }],
      strokes: [{ points: [{ x: 0, y: 200 }, { x: 50, y: 220 }], color: "var(--accent)", width: 2.5 }],
    };
    const svg = canvasToSvg(s, "#123456");
    expect(svg).toContain("<polygon");
    expect(svg).toContain("&lt;ja &amp; nein&gt;");
    expect(svg).toContain(">weiter</text>");
    expect(svg).toContain('stroke="#123456" stroke-width="2.5"');
    expect(svg).not.toContain("var(--");
  });
});
