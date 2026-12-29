// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import type { NoteMeta } from "../api";
import { buildDailyNote, dailyRelPath, dailyTitle, openTasks, prepareDailyNote } from "../dailyNote";
import { LiveNoteEditor } from "../editor";
import { setLang } from "../i18n";

const emptyRect = { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON() {} };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(Range.prototype as any).getClientRects = () => [];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(Range.prototype as any).getBoundingClientRect = () => emptyRect;
const noop = () => {};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const callbacks: any = new Proxy({}, { get: () => noop });
let editors: LiveNoteEditor[] = [];
function load(md: string) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const ed = new LiveNoteEditor(host, md, callbacks);
  editors.push(ed);
  return { ed, host };
}
afterEach(async () => {
  editors.forEach((e) => e.destroy?.());
  editors = [];
  document.body.innerHTML = "";
  await setLang("tr", { remember: false });
});

const NOW = new Date(2026, 11, 16, 9);
const meta = (rel: string, title: string, extra: Partial<NoteMeta> = {}): NoteMeta =>
  ({ id: rel, rel_path: rel, title, folder: rel.split("/")[0], category: "", tags: [], links: [], pinned: false, updated_at: "", snippet: "", word_count: 0, ...extra }) as NoteMeta;

describe("daily note", () => {
  it("file name and title match what the backend writes", () => {
    expect(dailyRelPath(NOW)).toBe("Gunluk_Yasam/2026-12-16.md");
    expect(dailyTitle(NOW)).toBe("Günlük Not — 16.12.2026");
  });

  it("a first daily note is a full page that survives the editor", () => {
    const md = buildDailyNote({ now: NOW });
    expect(md.startsWith("# Günlük Not — 16.12.2026\n\n#gunluk\n")).toBe(true);
    for (const mk of ["data-banner", "data-cards", "data-schedule", "data-pomodoro", "data-counter", "data-weather", "data-mood"]) expect(md, mk).toContain(`${mk}="true"`);
    expect(md).toContain("## Yapılacaklar");
    expect(md).toContain("## Bugün öğrendiğim");
    expect(md).not.toContain("[["); // no previous note to link
    const first = load(md);
    const out1 = first.ed.getMarkdown();
    expect(load(out1).ed.getMarkdown()).toBe(out1);
    expect(out1).not.toContain("\\[ \\]");
    for (const mk of new Set([...md.matchAll(/<div (data-[a-z-]+)="/g)].map((m) => m[1]))) expect(out1, mk).toContain(`${mk}=`);
    const taskLines = md.split("\n").filter((l) => /^\s*- \[ \]/.test(l)).length;
    expect(first.host.querySelectorAll("li[data-checked]").length).toBe(taskLines);
  });

  it("carries open tasks over and keeps the blocks of the last daily note", () => {
    const prevContent = [
      "# Günlük Not — 15.12.2026",
      "",
      "- [x] Done already",
      "- [ ] Call the landlord [[Wohnung]]",
      "- [ ]  ",
      "- [ ] Call the landlord [[Wohnung]]",
      "```",
      "- [ ] inside code",
      "```",
      '<div data-schedule="true" data-title="Mein Tag" data-color="#111111" data-variant="list" data-items="[{&quot;s&quot;:&quot;07:00&quot;,&quot;e&quot;:&quot;08:00&quot;,&quot;t&quot;:&quot;Laufen&quot;,&quot;c&quot;:&quot;#0f7b6c&quot;,&quot;d&quot;:true}]"></div>',
      '<div data-counter="true" data-title="Zähler" data-color="#2383e2" data-variant="bars" data-items="[{&quot;l&quot;:&quot;Kaffee&quot;,&quot;n&quot;:3,&quot;g&quot;:2,&quot;s&quot;:1}]"></div>',
    ].join("\n");
    expect(openTasks(prevContent)).toEqual(["Call the landlord [[Wohnung]]"]);
    const md = buildDailyNote({ now: NOW, prev: { title: "Günlük Not — 15.12.2026", content: prevContent, date: new Date(2026, 11, 15) } });
    expect(md).toContain("#gunluk · ← [[Günlük Not — 15.12.2026]]");
    expect(md).toContain("15 Aralık notundan kalanlar");
    expect(md).toContain("- [ ] Call the landlord [[Wohnung]]");
    expect(md).not.toContain("inside code");
    // the schedule comes back with its own slots, unticked; the counter starts at zero
    expect(md).toContain('data-title="Mein Tag"');
    expect(md).toContain("Laufen");
    expect(md).not.toContain("&quot;d&quot;:true");
    expect(md).toContain("Kaffee");
    expect(md).toContain("&quot;n&quot;:0");
    // blocks the user removed from the last note stay away
    expect(md).not.toContain("data-pomodoro");
    expect(md).not.toContain("data-weather");
  });

  it("lists overdue, today's and coming dates once, with a link to their note", async () => {
    const notes = [
      meta("Gunluk_Yasam/2026-12-10.md", "Günlük Not — 10.12.2026"),
      meta("Gunluk_Yasam/2026-12-14.md", "Günlük Not — 14.12.2026"),
      meta("Gunluk_Yasam/2026-12-16.md", "Günlük Not — 16.12.2026"),
      meta("Ders/plan.md", "Plan"),
      meta("Gizli/kasa.md", "Kasa", { locked: true }),
    ];
    const files: Record<string, string> = {
      "Gunluk_Yasam/2026-12-10.md": "# old\n\n- [ ] very old task\n",
      "Gunluk_Yasam/2026-12-14.md": "# x\n\n- [ ] Report draft\n- [ ] Pay rent 2026-12-01\n",
      "Gunluk_Yasam/2026-12-16.md": "# today\n\n- [ ] should not be read\n",
      "Ders/plan.md":
        "# Plan\n\n- [ ] Pay rent 2026-12-01\n- [ ] Send the report 2026-12-16\n- [x] Old done 2026-12-02\n- [ ] Exam 2026-12-18\n- [ ] Far away 2027-02-01\nMeeting noted 2026-12-16\n",
      "Gizli/kasa.md": "- [ ] secret 2026-12-16",
    };
    const read = async (rel: string) => ({ content: files[rel] ?? "" });
    const md = await prepareDailyNote(notes, read, NOW);
    expect(md).toContain("← [[Günlük Not — 14.12.2026]]");
    expect(md).toContain("- [ ] Report draft");
    expect(md).not.toContain("very old task");
    expect(md).not.toContain("should not be read");
    expect(md).toContain("## Tarihi gelenler");
    expect(md).toContain("- **Bugün** · Send the report — [[Plan]]");
    expect(md).toMatch(/- \*\*Yaklaşıyor\*\* · Exam — \[\[Plan\]\] · 18 Ara/);
    expect(md).not.toContain("Far away");
    expect(md).not.toContain("Old done");
    expect(md).not.toContain("Meeting noted"); // a plain dated line is no task
    expect(md).not.toContain("secret");
    // carried over already ("Pay rent 2026-12-01" from the last daily note), so not listed again as overdue
    expect(md).toContain("- [ ] Pay rent 2026-12-01");
    expect(md.match(/Pay rent/g)).toHaveLength(1);
  });

  it("follows the app language", async () => {
    await setLang("de", { remember: false });
    const md = buildDailyNote({ now: NOW });
    expect(md.startsWith("# Tagesnotiz — 16.12.2026\n\n#tagesnotiz\n")).toBe(true);
    expect(md).toContain("## Heute gelernt");
    expect(md).toContain("Mittwoch, 16. Dezember");
    await setLang("az", { remember: false });
    expect(buildDailyNote({ now: NOW })).toContain("## Bu gün öyrəndiyim");
  });
});
