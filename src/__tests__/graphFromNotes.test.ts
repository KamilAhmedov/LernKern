import { describe, expect, it } from "vitest";
import { graphFromNotes, type NoteMeta } from "../api";

const meta = (rel: string, title: string, links: string[] = []): NoteMeta =>
  ({ id: rel, rel_path: rel, title, folder: rel.split("/")[0], category: "", tags: [], links, pinned: false, updated_at: "", snippet: "", word_count: 0 }) as NoteMeta;

describe("graph from the note list (same result as the backend's get_global_graph)", () => {
  it("links by title, case ignored, to the first note with that title", () => {
    const notes = [
      meta("A/alpha.md", "Alpha", ["beta", "Gamma", "Nowhere"]),
      meta("A/beta.md", "Beta", ["ALPHA"]),
      meta("B/beta.md", "Beta"), // same title: links go to the first one, like the backend
      meta("C/gamma.md", "Gamma"),
      meta("C/kilit.md", "Kilitli not"), // a locked note while locked has no links
    ];
    const g = graphFromNotes(notes);
    expect(g.nodes).toEqual(notes.map((n) => ({ id: n.rel_path, title: n.title, folder: n.folder })));
    expect(g.edges).toEqual([
      { from: "A/alpha.md", to: "A/beta.md" },
      { from: "A/alpha.md", to: "C/gamma.md" },
      { from: "A/beta.md", to: "A/alpha.md" },
    ]);
  });

  it("an empty vault gives an empty graph", () => {
    expect(graphFromNotes([])).toEqual({ nodes: [], edges: [] });
  });
});
