// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { NoteMeta } from "../api";
import { bannerText, extractDatedItems, noteSnippet } from "../studios";

const meta: NoteMeta = { id: "a.md", title: "A", folder: "X", category: "X", rel_path: "a.md", tags: [], links: [], pinned: false, updated_at: "01.12.2026 10:00", snippet: "", word_count: 0 };

describe("timeline date extraction", () => {
  it("finds countdowns, timeline events, dated tasks and dated lines", () => {
    const md = [
      "# A",
      '<div data-countdown="true" data-title="Sınav" data-date="2027-03-16" data-color="#2383e2" data-variant="card"></div>',
      '<div data-timeline="true" data-title="Plan" data-events="[{&quot;date&quot;:&quot;2026-12-12&quot;,&quot;title&quot;:&quot;Akvaryum&quot;,&quot;text&quot;:&quot;gözlem&quot;,&quot;done&quot;:true}]" data-color="#0b6e99" data-variant="line"></div>',
      "- [ ] Rapor teslimi (2026-12-20)",
      "- [x] Bitti 05.12.2026",
      "Toplantı 24.12.2026 saat 10'da",
      "```",
      "- [ ] kod içinde 2026-01-01 sayılmaz",
      "```",
    ].join("\n");
    const items = extractDatedItems(meta, md);
    const by = (t: string) => items.find((i) => i.title.startsWith(t))!;
    expect(items).toHaveLength(5);
    expect(by("Sınav").kind).toBe("countdown");
    expect(by("Akvaryum")).toMatchObject({ kind: "event", done: true });
    expect(by("Rapor teslimi")).toMatchObject({ kind: "task", done: false, line: 3 });
    expect(by("Rapor teslimi").title).toBe("Rapor teslimi");
    expect(by("Bitti")).toMatchObject({ kind: "task", done: true });
    expect(by("Toplantı").kind).toBe("mention");
    expect(by("Toplantı").date.getMonth()).toBe(11);
  });

  it("lists the same date and title once and ignores impossible dates", () => {
    const md = [
      '<div data-countdown="true" data-title="Akvaryum ziyareti" data-date="2026-12-12"></div>',
      '<div data-timeline="true" data-events="[{&quot;date&quot;:&quot;2026-12-12&quot;,&quot;title&quot;:&quot;Akvaryum ziyareti&quot;}]"></div>',
      "- [ ] Olmayan gün 2026-02-31",
    ].join("\n");
    const items = extractDatedItems(meta, md);
    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe("countdown");
  });
});

describe("note snippet", () => {
  it("skips headings, blocks, tag lines and markup", () => {
    const md = '# Başlık\n\n#etiket #iki\n\n<div data-banner="true"></div>\n\nBu bir **kalın** ve [[Bağlantı]] cümlesi. #tag\n\n| a | b |\n\n- [ ] görev';
    expect(noteSnippet(md)).toBe("Bu bir kalın ve Bağlantı cümlesi. görev");
  });
});

describe("banner as heading", () => {
  it("reads the first banner's title and subtitle, ignoring the placeholders", () => {
    expect(bannerText('# A\n\n<div data-banner="true" data-title="Gezi &amp; plan" data-subtitle="Mart 2027"></div>')).toEqual({ title: "Gezi & plan", subtitle: "Mart 2027" });
    expect(bannerText('<div data-banner="true" data-title="Yeni bölüm" data-subtitle="Kısa bir açıklama yaz"></div>')).toEqual({ title: "", subtitle: "" });
    expect(bannerText("# A\n\nmetin")).toEqual({ title: "", subtitle: "" });
  });
});
