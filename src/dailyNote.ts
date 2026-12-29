/* The daily note (Ctrl+D): a ready page for the day instead of three empty headings.
 * - a band with the date and a short line for the day,
 * - three priorities, today's tasks with the open ones of the last daily note carried over,
 * - what is overdue, due today or due soon in the other notes (dated tasks, countdowns, events),
 * - the day schedule, focus timer, counters and weather, taken over from the last daily note
 *   (so a block the user removed stays removed, and settings like the weather place stay),
 * - notes of the day, something learned, an evening check-in and tasks for tomorrow.
 * All texts follow the app language. */
import type { NoteMeta } from "./api";
import { fmtDate, t, type TKey } from "./i18n";
import { extractDatedItems } from "./studios";

export const DAILY_DIR = "Gunluk_Yasam";

const pad = (n: number) => String(n).padStart(2, "0");
const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const NBSP = String.fromCharCode(0xa0);
const esc = (s: string) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const unesc = (s: string) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const blk = (marker: string, attrs: Record<string, unknown>) =>
  `<div ${marker}="true"${Object.entries(attrs)
    .map(([k, v]) => ` data-${k}="${esc(typeof v === "string" ? v : JSON.stringify(v))}"`)
    .join("")}></div>`;
const cols = (...c: string[]) => `<div data-columns="${c.length}">\n\n${c.map((x) => `<div data-column="true">\n\n${x}\n\n</div>`).join("\n\n")}\n\n</div>`;
const task = (s = "") => `- [ ] ${s || NBSP}`;

/** File of the daily note of a day (the backend uses the same name). */
export const dailyRelPath = (d = new Date()) => `${DAILY_DIR}/${isoDay(d)}.md`;
/** "Günlük Not — 16.12.2026": the same text the backend writes. */
export const dailyTitle = (d = new Date()) => t("err.dailyTitle", { d: `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}` });
const isDailyPath = (rel: string) => new RegExp(`^${DAILY_DIR}/\\d{4}-\\d{2}-\\d{2}\\.md$`).test(rel);

/* ---------- reading the last daily note ---------- */
interface BlockTag { attrs: Record<string, string> }
function blocksOf(content: string, marker: string): BlockTag[] {
  const out: BlockTag[] = [];
  for (const m of content.matchAll(new RegExp(`<div\\s+${marker}="true"[^>]*>`, "g"))) {
    const attrs: Record<string, string> = {};
    for (const a of m[0].matchAll(/data-([\w-]+)="([^"]*)"/g)) attrs[a[1]] = unesc(a[2]);
    out.push({ attrs });
  }
  return out;
}
const json = <T>(s: string | undefined, def: T): T => {
  try {
    const v = JSON.parse(s || "");
    return v ?? def;
  } catch {
    return def;
  }
};

/** Open tasks of a note (outside code), without empty ones; wiki links stay as they are. */
export function openTasks(content: string, max = 15): string[] {
  const out: string[] = [];
  let fence = false;
  for (const line of content.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    if (fence) continue;
    const m = /^\s*[-*]\s+\[ \]\s+(.*)$/.exec(line);
    const text = m ? m[1].replace(new RegExp(NBSP, "g"), " ").trim() : "";
    if (text && !out.includes(text)) out.push(text);
    if (out.length >= max) break;
  }
  return out;
}

export interface AgendaItem { title: string; note: string; date: Date }
export interface DailyInput {
  now: Date;
  /** the most recent earlier daily note */
  prev?: { title: string; content: string; date: Date } | null;
  agenda?: { overdue: AgendaItem[]; today: AgendaItem[]; soon: AgendaItem[] };
}

const BAND_LOOKS = ["sunburst", "peaks", "layers", "waves", "blobs", "stars", "confetti"];
const QUOTES = 10;

/* ---------- the page ---------- */
export function buildDailyNote({ now, prev, agenda }: DailyInput): string {
  const dayOfYear = Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(now.getFullYear(), 0, 0)) / 86_400_000);
  const k = (key: string) => t(`daily.${key}` as TKey);
  // a previous note with blocks is a page of this kind: its blocks decide which ones come again
  const prevC = prev?.content || "";
  const fresh = !/<div\s+data-[\w-]+="/.test(prevC);
  const parts: string[] = [];

  parts.push(`# ${dailyTitle(now)}`);
  parts.push(`${k("tag")}${prev ? ` · ← [[${prev.title}]]` : ""}`);
  parts.push(
    blk("data-banner", {
      title: fmtDate(now, { weekday: "long", day: "numeric", month: "long" }),
      subtitle: t(`daily.q${(dayOfYear % QUOTES) + 1}` as TKey),
      preset: String(now.getDay() % 6),
      color: "",
      variant: BAND_LOOKS[now.getDay()],
    }),
  );
  parts.push(
    blk("data-cards", {
      variant: "soft",
      items: [
        { icon: "target", title: t("daily.prio", { n: 1 }), text: "", color: "#e03e3e" },
        { icon: "target", title: t("daily.prio", { n: 2 }), text: "", color: "#d9730d" },
        { icon: "target", title: t("daily.prio", { n: 3 }), text: "", color: "#2383e2" },
      ],
    }),
  );

  // tasks: carried over ones first, then a few empty rows
  const carried = prev ? openTasks(prevC) : [];
  parts.push(`## ${k("tasks")}`);
  if (carried.length) parts.push(`*${t("daily.carried", { d: fmtDate(prev!.date, { day: "numeric", month: "long" }) })}*\n\n${carried.map(task).join("\n")}`);
  parts.push([task(), task(), task()].join("\n"));

  // dates from the other notes
  // a carried task that is also a dated task elsewhere is listed once (the dates are left out of the comparison)
  const keyOf = (s: string) => s.replace(/\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}\.\d{1,2}\.\d{4}\b/g, "").replace(/\s+/g, " ").trim().toLocaleLowerCase();
  const seen = new Set(carried.map(keyOf));
  const line = (it: AgendaItem, label: string) =>
    `- **${label}** · ${it.title} — [[${it.note}]]${label === k("today") ? "" : ` · ${fmtDate(it.date, { day: "numeric", month: "short" })}`}`;
  const rows: string[] = [];
  const add = (list: AgendaItem[] | undefined, label: string) => {
    for (const it of list || []) {
      const key = keyOf(it.title);
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push(line(it, label));
    }
  };
  add(agenda?.overdue, k("overdue"));
  add(agenda?.today, k("today"));
  add(agenda?.soon, k("soon"));
  if (rows.length) parts.push(`## ${k("agenda")}\n\n${rows.join("\n")}`);

  // schedule, focus, counters, weather: as on the last daily note
  const sched = blocksOf(prevC, "data-schedule")[0];
  if (sched || fresh) {
    const items = sched
      ? json<Array<Record<string, unknown>>>(sched.attrs.items, []).map((x) => ({ ...x, d: false }))
      : [
          { s: "08:00", e: "09:00", t: "", c: "#dfab01", d: false },
          { s: "09:00", e: "12:00", t: "", c: "#2383e2", d: false },
          { s: "12:00", e: "13:00", t: k("lunch"), c: "#0f7b6c", d: false },
          { s: "13:00", e: "17:00", t: "", c: "#2383e2", d: false },
          { s: "18:00", e: "19:00", t: "", c: "#9065b0", d: false },
        ];
    const a = sched?.attrs || {};
    parts.push(`## ${k("schedule")}`);
    parts.push(blk("data-schedule", { title: a.title || k("flow"), color: a.color || "#d9730d", variant: a.variant || "timeline", items }));
  }
  const pomo = blocksOf(prevC, "data-pomodoro")[0];
  const count = blocksOf(prevC, "data-counter")[0];
  const side: string[] = [];
  if (pomo || fresh) {
    const a = pomo?.attrs || {};
    side.push(blk("data-pomodoro", { title: a.title || k("focus"), work: a.work || "25", break: a.break || "5", done: "0", goal: a.goal || "4", color: a.color || "#d9730d", variant: a.variant || "minimal" }));
  }
  if (count || fresh) {
    const a = count?.attrs || {};
    const items = count
      ? json<Array<Record<string, unknown>>>(a.items, []).map((x) => ({ ...x, n: 0 }))
      : [
          { l: k("water"), n: 0, g: 8, s: 1 },
          { l: k("learn"), n: 0, g: 30, s: 5 },
        ];
    side.push(blk("data-counter", { title: a.title || k("counters"), color: a.color || "#2383e2", variant: a.variant || "dots", items }));
  }
  if (side.length) parts.push(side.length > 1 ? cols(...side) : side[0]);
  const wx = blocksOf(prevC, "data-weather")[0];
  if (wx || fresh) {
    const a = wx?.attrs || {};
    parts.push(blk("data-weather", { place: a.place || "", lat: a.lat || "", lon: a.lon || "", variant: a.variant || "sky", unit: a.unit || "c", color: a.color || "#3b82f6" }));
  }

  parts.push(`## ${k("notes")}\n\n- `);
  parts.push(`## ${k("learned")}\n\n- `);
  parts.push(`## ${k("evening")}`);
  parts.push(blk("data-mood", { title: k("mood"), "mood-v": "0", energy: "0", sleep: "", grat: ["", "", ""], note: "", color: "#e255a1", variant: "card" }));
  parts.push(`## ${k("tomorrow")}\n\n${task()}`);
  return parts.join("\n\n") + "\n";
}

/* ---------- gathering the input ---------- */
type Reader = (relPath: string) => Promise<{ content: string } | null>;

/** Reads the last daily note and the dates of every note, then builds today's page. */
export async function prepareDailyNote(notes: NoteMeta[], read: Reader, now = new Date()): Promise<string> {
  const today = isoDay(now);
  const prevMeta = notes
    .filter((n) => isDailyPath(n.rel_path) && n.rel_path.slice(DAILY_DIR.length + 1, -3) < today && !n.locked)
    .sort((a, b) => b.rel_path.localeCompare(a.rel_path))[0];
  let prev: DailyInput["prev"] = null;
  if (prevMeta) {
    const d = await read(prevMeta.rel_path).catch(() => null);
    const [y, m, dd] = prevMeta.rel_path.slice(DAILY_DIR.length + 1, -3).split("-").map(Number);
    if (d) prev = { title: prevMeta.title, content: d.content || "", date: new Date(y, m - 1, dd) };
  }

  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const soonEnd = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 4);
  const agenda = { overdue: [] as AgendaItem[], today: [] as AgendaItem[], soon: [] as AgendaItem[] };
  const others = notes.filter((n) => !n.locked && !isDailyPath(n.rel_path));
  const details = await Promise.all(others.map((n) => read(n.rel_path).catch(() => null)));
  others.forEach((n, i) => {
    const c = details[i]?.content;
    if (!c) return;
    for (const it of extractDatedItems(n, c)) {
      if (it.done || it.kind === "mention") continue;
      const item = { title: it.title, note: n.title, date: it.date };
      if (it.date < start) {
        if (it.kind === "task") agenda.overdue.push(item); // a past countdown or event is simply over
      } else if (it.date.getTime() === start.getTime()) agenda.today.push(item);
      else if (it.date < soonEnd) agenda.soon.push(item);
    }
  });
  const byDate = (a: AgendaItem, b: AgendaItem) => a.date.getTime() - b.date.getTime();
  agenda.overdue.sort(byDate).splice(8);
  agenda.today.splice(10);
  agenda.soon.sort(byDate).splice(8);
  return buildDailyNote({ now, prev, agenda });
}
