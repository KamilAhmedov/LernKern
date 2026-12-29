// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { LiveNoteEditor } from "../editor";
import { filterAndSort, imdbPoster, imdbQuery, parseImdb, parseTvmaze, parseTvmazeShow, slugify, stripHtml, validItems, type MediaItem } from "../mediaBlock";

const emptyRect = { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON() {} };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(Range.prototype as any).getClientRects = () => [];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(Range.prototype as any).getBoundingClientRect = () => emptyRect;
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

const IMDB = {
  d: [
    { i: { imageUrl: "https://m.media-amazon.com/images/M/MV5Babc@._V1_.jpg" }, id: "tt1375666", l: "Inception", q: "feature", qid: "movie", s: "Leonardo DiCaprio, Joseph Gordon-Levitt", y: 2010 },
    { i: { imageUrl: "https://m.media-amazon.com/images/M/MV5Bdef@._V1_.jpg" }, id: "tt5753856", l: "Dark", q: "TV series", qid: "tvSeries", s: "Louis Hofmann", y: 2017 },
    { id: "tt1790736", l: "Inception: The Cobol Job", qid: "video", y: 2010 },
    { id: "nm0634240", l: "Christopher Nolan", s: "Director" },
    { id: "tt0000001", l: "Ohne Bild", qid: "tvMiniSeries" },
  ],
};

describe("series & film search", () => {
  it("reads IMDb suggestions: films and series only, posters at 400 px", () => {
    const hits = parseImdb(IMDB);
    expect(hits.map((h) => [h.t, h.k, h.y])).toEqual([["Inception", "movie", "2010"], ["Dark", "series", "2017"], ["Ohne Bild", "series", ""]]);
    expect(hits[0].cu).toBe("https://m.media-amazon.com/images/M/MV5Babc@._V1_QL80_UX400_.jpg");
    expect(hits[0].sum).toBe("Oyuncular: Leonardo DiCaprio, Joseph Gordon-Levitt");
    expect(hits[0].src).toBe("imdb:tt1375666");
    expect(hits[2].cu).toBe("");
    expect(parseImdb(null)).toEqual([]);
    expect(parseImdb({ d: "x" })).toEqual([]);
  });

  it("builds the IMDb query like imdb.com (Turkish letters too)", () => {
    expect(imdbQuery("Esaretin Bedeli")).toBe("esaretin_bedeli");
    expect(imdbQuery("  Yüzüklerin  Efendisi ")).toBe("yuzuklerin_efendisi");
    expect(imdbQuery("Ağır Roman")).toBe("agir_roman");
    expect(imdbQuery("Amélie & co")).toBe("amelie_%26_co");
    expect(imdbPoster("https://m.media-amazon.com/images/M/x._V1_UX67_CR0,0,67,98_AL_.jpg")).toBe("https://m.media-amazon.com/images/M/x._V1_QL80_UX400_.jpg");
  });

  it("reads TVmaze series and strips their HTML summaries", () => {
    const hits = parseTvmaze([{ score: 1, show: { id: 17861, name: "Dark", premiered: "2017-12-01", genres: ["Drama", "Science-Fiction"], image: { medium: "m.jpg", original: "o.jpg" }, summary: "<p><b>Dark</b> is a family saga &amp; more.</p>" } }]);
    expect(hits[0]).toMatchObject({ k: "series", t: "Dark", y: "2017", cu: "o.jpg", g: "Drama, Science-Fiction", sum: "Dark is a family saga & more.", src: "tvmaze:17861" });
    expect(parseTvmazeShow({ genres: ["Crime"], summary: "<p>x</p>" })).toEqual({ g: "Crime", sum: "x" });
    expect(stripHtml("<p>a&nbsp;b</p>")).toBe("a b");
  });
});

describe("shelf helpers", () => {
  const items: MediaItem[] = [
    { id: "a", k: "movie", t: "Zodiac", y: "2007", st: "done", r: 8, d: "2026-12-01" },
    { id: "b", k: "series", t: "Dark", y: "2017", st: "watching", r: 10, f: true, d: "2026-12-03" },
    { id: "c", k: "movie", t: "Amélie", y: "2001", st: "plan", d: "2026-12-02" },
  ];
  it("filters and sorts", () => {
    expect(filterAndSort(items, "all", "added").map((x) => x.id)).toEqual(["b", "c", "a"]);
    expect(filterAndSort(items, "all", "rating").map((x) => x.id)).toEqual(["b", "a", "c"]);
    expect(filterAndSort(items, "all", "title").map((x) => x.id)).toEqual(["c", "b", "a"]);
    expect(filterAndSort(items, "all", "year").map((x) => x.id)).toEqual(["b", "a", "c"]);
    expect(filterAndSort(items, "fav", "added").map((x) => x.id)).toEqual(["b"]);
    expect(filterAndSort(items, "plan", "added").map((x) => x.id)).toEqual(["c"]);
  });
  it("drops broken entries and makes safe file names", () => {
    expect(validItems(JSON.stringify([...items, { t: 3 }, null, "x"])).length).toBe(3);
    expect(validItems("not json")).toEqual([]);
    expect(slugify("Şahsiyet: Bölüm 1 / Özel")).toBe("sahsiyet-bolum-1-ozel");
    expect(slugify("???")).toBe("kapak");
  });
});

describe("series & film shelf block", () => {
  const list = [
    { id: "a1", k: "series", t: "Dark \"Netflix\" & co", y: "2017", st: "watching", s: 2, e: 5, r: 9, f: true, cu: "https://m.media-amazon.com/images/M/x._V1_QL80_UX400_.jpg", d: "2026-12-06" },
    { id: "b2", k: "movie", t: "Inception", y: "2010", st: "plan", c: "kapak_inception.jpg", d: "2026-12-05" },
  ];
  const md = `# Raf\n\n<div data-media="true" data-title="İzleme listem" data-variant="cinema" data-color="#e5484d" data-items="${JSON.stringify(list).replace(/&/g, "&amp;").replace(/"/g, "&quot;")}" data-filter="all" data-sort="added"></div>\n\nSon.`;

  it("saves and loads stably and draws every look", () => {
    const first = load(md).getMarkdown();
    const ed = load(first);
    expect(ed.getMarkdown()).toBe(first);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const node = (ed.editor.getJSON().content || []).find((n: any) => n.type === "mediaBlock") as any;
    expect(node.attrs.title).toBe("İzleme listem");
    expect(validItems(node.attrs.items)[0].t).toBe('Dark "Netflix" & co');
    const dom = document.querySelector(".viz-media")!;
    expect(dom.classList.contains("mdv-cinema")).toBe(true);
    expect(dom.querySelector(".md-hero .md-hero-t")?.textContent).toBe('Dark "Netflix" & co');
    expect(dom.querySelector(".md-prog")).toBeNull(); // the watched series is the hero, not a poster
    expect(dom.querySelectorAll(".md-items .md-it").length).toBe(1);
    expect(dom.querySelector(".md-tab.on")?.textContent).toContain("Tümü");
  });

  it("opens a title's details and changes its status", () => {
    const ed = load(md);
    const dom = document.querySelector<HTMLElement>(".viz-media")!;
    dom.querySelector<HTMLElement>('[data-open="b2"]')!.click();
    expect(dom.querySelector(".md-detail .md-d-title")).toBeTruthy();
    dom.querySelector<HTMLElement>('.md-detail [data-st="done"]')!.click();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const node = (ed.editor.getJSON().content || []).find((n: any) => n.type === "mediaBlock") as any;
    const it = validItems(node.attrs.items).find((x) => x.id === "b2")!;
    expect(it.st).toBe("done");
    expect(it.w).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("v0.24: the detail opens under its poster's row, marks the poster and animates once", () => {
    load(md);
    const dom = document.querySelector<HTMLElement>(".viz-media")!;
    dom.querySelector<HTMLElement>('[data-open="b2"]')!.click();
    const det = dom.querySelector<HTMLElement>(".md-detail")!;
    // jsdom has no layout: every poster is on "one row", so it goes after the last one, inside the grid
    expect(det.parentElement!.classList.contains("md-items")).toBe(true);
    expect(det.previousElementSibling).toBe(dom.querySelector(".md-items > .md-it:last-of-type"));
    expect(dom.querySelector('[data-open="b2"]')!.classList.contains("md-sel")).toBe(true);
    expect(det.classList.contains("md-in")).toBe(true);
    // a change inside the detail redraws without replaying the opening motion
    dom.querySelector<HTMLElement>('.md-detail [data-fav]')!.click();
    expect(dom.querySelector(".md-detail")!.classList.contains("md-in")).toBe(false);
  });

  it("v0.24: a press on a poster or star does not start a text selection, fields still do", () => {
    load(md);
    const dom = document.querySelector<HTMLElement>(".viz-media")!;
    const press = (el: Element) => {
      const e = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
      el.dispatchEvent(e);
      return e.defaultPrevented;
    };
    expect(press(dom.querySelector(".md-it")!)).toBe(true);
    dom.querySelector<HTMLElement>('[data-open="b2"]')!.click();
    expect(press(dom.querySelector(".md-detail .md-stars")!)).toBe(true);
    expect(press(dom.querySelector(".md-detail .md-d-note")!)).toBe(false);
  });

  it("is inserted from the slash / dock action", () => {
    const ed = load("# T\n\nx");
    ed.applyAction("media");
    expect((ed.editor.getJSON().content || []).map((n: { type: string }) => n.type)).toContain("mediaBlock");
  });
});
