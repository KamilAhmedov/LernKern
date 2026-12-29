// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { LiveNoteEditor } from "../editor";

const emptyRect = { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON() {} };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(Range.prototype as any).getClientRects = () => [];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(Range.prototype as any).getBoundingClientRect = () => emptyRect;
const noop = () => {};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const callbacks: any = new Proxy({}, { get: () => noop });

describe("banner in the outline", () => {
  it("lists a banner's title among the headings, in document order", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const md = '# Not\n\n<div data-banner="true" data-title="Bölüm bir" data-subtitle="x" data-preset="1" data-variant="topo"></div>\n\n## Alt başlık\n\nmetin\n';
    const ed = new LiveNoteEditor(host, md, callbacks);
    expect(ed.getHeadings()).toEqual([
      { level: 1, text: "Not" },
      { level: 1, text: "Bölüm bir", banner: true },
      { level: 2, text: "Alt başlık" },
    ]);
    // the new look survives a save
    expect(ed.getMarkdown()).toContain('data-variant="topo"');
    host.remove();
  });
});
