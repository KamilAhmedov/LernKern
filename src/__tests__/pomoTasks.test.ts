// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { addSessions, markItemDone, MAX_SESSIONS, openTasks, parseSessions, sessionSummary, tickMarkdownTask } from "../pomoTasks";

const q = (v: unknown) => JSON.stringify(v).replace(/"/g, "&quot;");

describe("focus timer tasks", () => {
  it("lists open tasks of the note: task lines and unfinished block items", () => {
    const md = `# T

- [ ] Elektrik raporu
- [x] Bitmiş iş

<div data-checklist="true" data-title="Taşınma" data-groups="${q([{ n: "A", items: [{ t: "Anmeldung", d: false }, { t: "Bank", d: true }] }])}"></div>

<div data-vocab="true" data-words="${q([{ w: "der Hund" }])}"></div>
`;
    expect(openTasks(md).map((x) => [x.t, x.src])).toEqual([
      ["Elektrik raporu", "Görev"],
      ["Anmeldung", "Taşınma"],
    ]);
  });

  it("marks the item done in list blocks", () => {
    const ck = markItemDone("checklist", JSON.stringify([{ items: [{ t: "Anmeldung" }, { t: "Bank" }] }]), "Bank");
    expect(JSON.parse(ck!)[0].items[1].d).toBe(true);
    const kb = markItemDone("kanban", JSON.stringify([{ t: "Yapılacak", cards: ["Rapor", "Sunum"] }, { t: "Bitti", cards: [] }]), "Rapor");
    expect(JSON.parse(kb!)).toEqual([{ t: "Yapılacak", cards: ["Sunum"] }, { t: "Bitti", cards: ["Rapor"] }]);
    expect(markItemDone("matrix", JSON.stringify([[{ t: "x", done: true }], []]), "x")).toBeNull();
    expect(markItemDone("week", "bozuk", "x")).toBeNull();
  });

  it("ticks a task line in another note, skipping code blocks", () => {
    const md = "# N\n```\n- [ ] Rapor\n```\n- [x] Rapor\n  - [ ] Rapor\n";
    expect(tickMarkdownTask(md, "Rapor")).toBe("# N\n```\n- [ ] Rapor\n```\n- [x] Rapor\n  - [x] Rapor\n");
    expect(tickMarkdownTask(md, "Yok")).toBeNull();
  });

  it("keeps the log short and sums it by day, week and task", () => {
    const many = Array.from({ length: MAX_SESSIONS + 5 }, (_, i) => ({ s: `2026-01-01 10:${String(i % 60).padStart(2, "0")}`, m: 25, t: "" }));
    expect(parseSessions(addSessions("", many)).length).toBe(MAX_SESSIONS);
    const now = new Date(2026, 11, 5, 18, 0); // Saturday
    const log = parseSessions(
      JSON.stringify([
        { s: "2026-11-30 09:00", m: 50, t: "Rapor" }, // Monday this week
        { s: "2026-12-05 10:00", m: 25, t: "Rapor" },
        { s: "2026-12-05 11:00", m: 20, t: "", e: 1 },
        { s: "2026-11-29 09:00", m: 99, t: "Eski" }, // last week
        { bozuk: true },
      ])
    );
    expect(log.length).toBe(4);
    const sum = sessionSummary(log, now);
    expect(sum.today).toBe(45);
    expect(sum.week).toBe(95);
    expect(sum.perTask).toEqual([
      ["Rapor", 75],
      ["Genel odak", 20],
    ]);
  });
});
