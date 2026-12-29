/* ============================================================================
 * Focus timer ↔ tasks: pick what you work on, keep a log of finished focus
 * sessions in the block, show that log, and tick the task when it is done.
 * ============================================================================ */
import type { Editor } from "@tiptap/core";
import { api } from "./api";
import { icons } from "./icons";
import { activeNoteInfo, listItems, parseBlocks, parseTasks } from "./stats";
import { escapeAttr, escapeHtml } from "./visualBlocks";
import { fmtDate, t } from "./i18n";
import { foldCase } from "./textFold";

/** One focus session: s = start "YYYY-MM-DD HH:MM", m = minutes, t = task ("" = general), n = note of the task when it is another note, e = ended early */
export interface PomoSession {
  s: string;
  m: number;
  t: string;
  n?: string;
  e?: 1;
}
export const MAX_SESSIONS = 300;
export const GENERAL = () => t("pomo.general");

const pad = (n: number) => String(n).padStart(2, "0");
export const stamp = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

export function parseSessions(raw: unknown): PomoSession[] {
  try {
    const v = JSON.parse(String(raw || "[]"));
    if (!Array.isArray(v)) return [];
    return v
      .filter((x) => x && typeof x.s === "string" && Number(x.m) > 0)
      .map((x) => ({ s: String(x.s), m: Math.round(Number(x.m)), t: String(x.t ?? ""), ...(x.n ? { n: String(x.n) } : {}), ...(x.e ? { e: 1 as const } : {}) }));
  } catch {
    return [];
  }
}

export function addSessions(raw: unknown, add: PomoSession[]): string {
  return JSON.stringify([...parseSessions(raw), ...add].slice(-MAX_SESSIONS));
}

/* ---------------- which tasks can be picked ---------------- */

/** Block kinds whose items are things to do */
const TASK_KINDS = new Set(["checklist", "week", "matrix", "timeline", "schedule", "kanban"]);

export interface TaskOption {
  t: string;
  /** where it comes from, shown small next to it */
  src: string;
  /** note of the task when it is not the open note */
  n?: string;
}

/** Open tasks of a note: "- [ ]" lines and unfinished items of list blocks */
export function openTasks(md: string): TaskOption[] {
  const seen = new Set<string>();
  const out: TaskOption[] = [];
  const push = (t: string, src: string) => {
    if (!t || seen.has(t)) return;
    seen.add(t);
    out.push({ t, src });
  };
  parseTasks(md).filter((x) => !x.ok).forEach((x) => push(x.x, t("mblk.task")));
  for (const b of parseBlocks(md)) {
    if (!TASK_KINDS.has(b.kind)) continue;
    listItems(b.kind, b.attrs).filter((x) => !x.ok).forEach((x) => push(x.x, b.title || b.kind));
  }
  return out;
}

let otherCache: { at: number; list: Promise<TaskOption[]> } | null = null;
/** "- [ ]" tasks of all other notes (read once, kept for a minute) */
function otherTasks(exceptRel: string): Promise<TaskOption[]> {
  if (!otherCache || Date.now() - otherCache.at > 60_000) {
    otherCache = {
      at: Date.now(),
      list: (async () => {
        const notes = await api.listNotes();
        const details = await Promise.all(notes.map((n) => api.readNote(n.rel_path).catch(() => null)));
        const out: TaskOption[] = [];
        details.forEach((d) => {
          if (!d) return;
          parseTasks(d.content)
            .filter((x) => !x.ok && x.x)
            .forEach((x) => out.push({ t: x.x, src: d.meta.title, n: d.meta.rel_path }));
        });
        return out;
      })(),
    };
  }
  return otherCache.list.then((l) => l.filter((x) => x.n !== exceptRel));
}

/* ---------------- popovers ---------------- */

function placePopover(pop: HTMLElement, btn: HTMLElement) {
  document.body.appendChild(pop);
  const r = btn.getBoundingClientRect();
  const w = pop.offsetWidth;
  pop.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - w - 8))}px`;
  const below = r.bottom + 6;
  pop.style.top = `${below + pop.offsetHeight > window.innerHeight - 8 ? Math.max(8, r.top - pop.offsetHeight - 6) : below}px`;
  const close = () => {
    pop.remove();
    document.removeEventListener("pointerdown", outside, true);
    document.removeEventListener("keydown", onKey, true);
  };
  const outside = (e: Event) => {
    if (!pop.contains(e.target as globalThis.Node) && !btn.contains(e.target as globalThis.Node)) close();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
    }
  };
  window.setTimeout(() => document.addEventListener("pointerdown", outside, true));
  document.addEventListener("keydown", onKey, true);
  return close;
}

/** Picks the task for the timer: tasks of this note, a search in other notes, own text, or none. */
export function openTaskPicker(btn: HTMLElement, current: string, onPick: (task: string, note: string) => void) {
  const old = document.getElementById("pomoTaskPicker");
  old?.remove();
  if (old) return; // second click closes
  const info = activeNoteInfo();
  const mine = info ? openTasks(info.content) : [];
  const pop = document.createElement("div");
  pop.id = "pomoTaskPicker";
  pop.className = "pomo-task-pick";
  const row = (o: TaskOption) =>
    `<button type="button" class="ptp-item ${o.t === current ? "on" : ""}" data-t="${escapeAttr(o.t)}" data-n="${escapeAttr(o.n || "")}">
      <span class="ptp-box"></span><span class="ptp-t">${escapeHtml(o.t)}</span><span class="ptp-src">${escapeHtml(o.src)}</span></button>`;
  pop.innerHTML = `
    <div class="ptp-head">${t("pomo.whatOn")}</div>
    <input class="ptp-input" placeholder="${t("pomo.searchPh")}" />
    <div class="ptp-list">
      <div class="ptp-sec">${t("pomo.inNote")}</div>
      <div class="ptp-mine">${mine.length ? mine.map(row).join("") : `<div class="ptp-empty">${t("pomo.noneInNote")}</div>`}</div>
      <div class="ptp-sec">${t("pomo.otherNotes")}</div>
      <div class="ptp-other"><div class="ptp-empty">${t("common.loading")}</div></div>
    </div>
    <div class="ptp-foot">
      <button type="button" class="ptp-none ${current ? "" : "on"}" data-none>${icons.clock} ${t("pomo.noTask", { g: GENERAL() })}</button>
    </div>`;
  const close = placePopover(pop, btn);
  const input = pop.querySelector<HTMLInputElement>(".ptp-input")!;
  input.focus();
  const pick = (t: string, n: string) => {
    close();
    onPick(t, n && n !== info?.rel ? n : "");
  };
  pop.addEventListener("mousedown", (e) => {
    if (e.target !== input) e.preventDefault();
  });
  pop.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-t]");
    if (b) pick(b.dataset.t || "", b.dataset.n || "");
    else if ((e.target as HTMLElement).closest("[data-none]")) pick("", "");
  });
  let others: TaskOption[] = [];
  const otherHost = pop.querySelector<HTMLElement>(".ptp-other")!;
  const filter = () => {
    const q = foldCase(input.value.trim());
    const hit = (o: TaskOption) => !q || foldCase(o.t).includes(q) || foldCase(o.src).includes(q);
    pop.querySelectorAll<HTMLElement>(".ptp-mine [data-t]").forEach((el) => (el.hidden = !hit({ t: el.dataset.t || "", src: el.querySelector(".ptp-src")?.textContent || "" })));
    const list = others.filter(hit).slice(0, 40);
    otherHost.innerHTML = list.length ? list.map(row).join("") : `<div class="ptp-empty">${q ? t("pomo.noMatch") : t("pomo.noneOther")}</div>`;
  };
  input.addEventListener("input", filter);
  input.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key !== "Enter") return;
    const v = input.value.trim();
    if (!v) return;
    const first = pop.querySelector<HTMLElement>(".ptp-list [data-t]:not([hidden])");
    // Enter picks the only match, or takes the typed text as the task
    if (first && foldCase(first.dataset.t || "") === foldCase(v)) pick(first.dataset.t || "", first.dataset.n || "");
    else pick(v, "");
  });
  void otherTasks(info?.rel || "").then((l) => {
    others = l;
    if (pop.isConnected) filter();
  });
}

const fmtMin = (m: number) => {
  const mi = t("mblk.min"), h = t("mblk.hours");
  return m < 60 ? `${m} ${mi}` : m % 60 ? `${Math.floor(m / 60)} ${h} ${m % 60} ${mi}` : `${m / 60} ${h}`;
};
function dayLabel(day: string, now = new Date()): string {
  const today = stamp(now).slice(0, 10);
  const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (day === today) return t("common.today");
  if (day === stamp(y).slice(0, 10)) return t("pomo.yesterday");
  const d = new Date(`${day}T12:00:00`);
  return `${fmtDate(d, { day: "2-digit", month: "2-digit", year: "numeric" })} ${fmtDate(d, { weekday: "long" })}`;
}

/** Totals for the log: today, this week (from Monday) and per task this week */
export function sessionSummary(list: PomoSession[], now = new Date()) {
  const today = stamp(now).slice(0, 10);
  const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const weekStart = stamp(mon).slice(0, 10);
  const week = list.filter((x) => x.s.slice(0, 10) >= weekStart);
  const perTask = new Map<string, number>();
  week.forEach((x) => perTask.set(x.t || GENERAL(), (perTask.get(x.t || GENERAL()) || 0) + x.m));
  return {
    today: list.filter((x) => x.s.startsWith(today)).reduce((a, x) => a + x.m, 0),
    week: week.reduce((a, x) => a + x.m, 0),
    perTask: [...perTask.entries()].sort((a, b) => b[1] - a[1]),
  };
}

/** The log of finished focus sessions, newest first, grouped by day. */
export function openSessionLog(btn: HTMLElement, title: string, raw: unknown, accent: string, onClear: () => void) {
  const old = document.getElementById("pomoLog");
  old?.remove();
  if (old) return;
  const list = parseSessions(raw);
  const sum = sessionSummary(list);
  const max = Math.max(1, ...sum.perTask.map((x) => x[1]));
  const days = new Map<string, PomoSession[]>();
  [...list].reverse().forEach((x) => {
    const d = x.s.slice(0, 10);
    days.set(d, [...(days.get(d) || []), x]);
  });
  const pop = document.createElement("div");
  pop.id = "pomoLog";
  pop.className = "pomo-log";
  pop.style.setProperty("--blk-accent", accent);
  pop.innerHTML = `
    <div class="pl-head"><b>${escapeHtml(title || t("mblk.pomoTitle"))}</b><span>${t("pomo.history")}</span></div>
    ${
      list.length
        ? `<div class="pl-kpis"><div><b>${fmtMin(sum.today)}</b><span>${t("pomo.today")}</span></div><div><b>${fmtMin(sum.week)}</b><span>${t("stats.thisWeek")}</span></div><div><b>${list.length}</b><span>${t("pomo.sessionsLow")}</span></div></div>
      ${sum.perTask.length ? `<div class="pl-sec">${t("pomo.byTask")}</div><div class="pl-bars">${sum.perTask.slice(0, 6).map(([t, m]) => `<div><span title="${escapeAttr(t)}">${escapeHtml(t)}</span><i style="width:${(m / max) * 100}%"></i><b>${fmtMin(m)}</b></div>`).join("")}</div>` : ""}
      <div class="pl-days">${[...days.entries()]
        .slice(0, 30)
        .map(
          ([d, xs]) => `<div class="pl-day"><div class="pl-day-h"><span>${dayLabel(d)}</span><b>${fmtMin(xs.reduce((a, x) => a + x.m, 0))}</b></div>
          ${xs.map((x) => `<div class="pl-row ${x.t ? "" : "gen"}"><time>${x.s.slice(11)}</time><span class="pl-t">${escapeHtml(x.t || GENERAL())}${x.n ? `<small>${escapeHtml(x.n.replace(/^.*\//, "").replace(/\.md$/, ""))}</small>` : ""}</span><b>${x.m} ${t("mblk.min")}${x.e ? ` <em title="${t("pomo.early")}">erken</em>` : ""}</b></div>`).join("")}</div>`
        )
        .join("")}</div>
      <div class="pl-foot"><button type="button" data-plclear>${t("pomo.clear")}</button></div>`
        : `<div class="pl-empty">${t("pomo.empty")}</div>`
    }`;
  const close = placePopover(pop, btn);
  pop.querySelector("[data-plclear]")?.addEventListener("click", () => {
    const b = pop.querySelector<HTMLButtonElement>("[data-plclear]")!;
    if (b.dataset.sure) {
      close();
      onClear();
    } else {
      b.dataset.sure = "1";
      b.textContent = t("app.sure");
    }
  });
}

/* ---------------- ticking the task when it is done ---------------- */

const BLOCK_KIND: Record<string, string> = {
  checklistBlock: "checklist",
  weekBlock: "week",
  matrixBlock: "matrix",
  timelineBlock: "timeline",
  scheduleBlock: "schedule",
  kanbanBlock: "kanban",
};
const LIST_ATTR: Record<string, string> = { checklist: "groups", week: "days", matrix: "quads", timeline: "events", schedule: "items", kanban: "items" };
const same = (a: unknown, t: string) => String(a ?? "").replace(/ /g, " ").trim() === t;

/** The block's list with the first unfinished item named `t` marked done, or null when it has none. */
export function markItemDone(kind: string, raw: string, t: string): string | null {
  let v: unknown;
  try {
    v = JSON.parse(raw || "[]");
  } catch {
    return null;
  }
  if (!Array.isArray(v)) return null;
  let hit = false;
  type Obj = Record<string, unknown>;
  const mark = (it: Obj, key: string, flag: string) => {
    if (!hit && it && same(it[key], t) && !it[flag]) {
      it[flag] = true;
      hit = true;
    }
  };
  if (kind === "checklist") v.forEach((g: Obj) => ((g?.items as Obj[]) || []).forEach((it) => mark(it, "t", "d")));
  else if (kind === "week") v.forEach((d: Obj) => ((d?.items as Obj[]) || []).forEach((it) => mark(it, "t", "done")));
  else if (kind === "matrix") v.forEach((q) => (Array.isArray(q) ? q : []).forEach((it: Obj) => mark(it, "t", "done")));
  else if (kind === "timeline") v.forEach((e: Obj) => mark(e, "title", "done"));
  else if (kind === "schedule")
    v.forEach((s: Obj) => {
      if (!hit && s && !s.d && (same(s.t, t) || same(`${s.s ?? ""} ${s.t ?? ""}`, t))) {
        s.d = true;
        hit = true;
      }
    });
  else if (kind === "kanban") {
    const cols = v as { cards?: string[] }[];
    if (cols.length < 2) return null;
    for (let ci = 0; ci < cols.length - 1 && !hit; ci++) {
      const cards = cols[ci]?.cards || [];
      const i = cards.findIndex((c) => same(c, t));
      if (i >= 0) {
        const [card] = cards.splice(i, 1);
        cols[cols.length - 1].cards = [...(cols[cols.length - 1].cards || []), card];
        hit = true;
      }
    }
  }
  return hit ? JSON.stringify(v) : null;
}

/** "- [ ] t" → "- [x] t" in a markdown text (first unfinished match). */
export function tickMarkdownTask(md: string, t: string): string | null {
  const lines = md.split("\n");
  let fence = false;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*(```|~~~)/.test(lines[i])) fence = !fence;
    if (fence) continue;
    const m = /^(\s*[-*+] )\[ \](\s?)(.*)$/.exec(lines[i]);
    if (m && same(m[3], t)) {
      lines[i] = `${m[1]}[x]${m[2]}${m[3]}`;
      return lines.join("\n");
    }
  }
  return null;
}

/** Marks the task done: in the open note (task list item or a list block), or in another note's file. */
export async function completeTask(editor: Editor, t: string, noteRel: string): Promise<boolean> {
  if (!t) return false;
  if (noteRel) {
    try {
      const d = await api.readNote(noteRel);
      const next = tickMarkdownTask(d.content, t);
      if (next === null) return false;
      await api.saveNote(noteRel, next);
      return true;
    } catch {
      return false;
    }
  }
  const { state } = editor;
  let tr = null as ReturnType<typeof state.tr.setNodeMarkup> | null;
  state.doc.descendants((node, pos) => {
    if (tr) return false;
    if (node.type.name === "taskItem" && !node.attrs.checked && same(node.textContent, t)) {
      tr = state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, checked: true });
      return false;
    }
    const kind = BLOCK_KIND[node.type.name];
    if (kind) {
      const key = LIST_ATTR[kind];
      const next = markItemDone(kind, String(node.attrs[key] ?? ""), t);
      if (next !== null) tr = state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, [key]: next });
      return false;
    }
    return true;
  });
  if (!tr) return false;
  editor.view.dispatch(tr);
  return true;
}
