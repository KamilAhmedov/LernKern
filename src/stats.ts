/* ============================================================================
 * History of what was done in a note ("Yaptıklarım").
 *
 * Every save is compared with the previous version of the note: the visual
 * blocks (habits, week plan, checklists, counters ...) and the plain markdown
 * tasks are turned into small events (done / undo / add / value / close). The
 * events are buffered for a few seconds, merged (a box ticked and unticked
 * again leaves nothing) and appended to `.lernkern/stats/<note>.jsonl`.
 * `buildLog` replays them into a day-by-day list of done and missed items.
 * ============================================================================ */
import { fmtNumber, t, type TKey, weekdayShort } from "./i18n";
import tr from "./i18n/locales/tr";

export interface StatEvent {
  /** unix seconds */
  t: number;
  /** block id (data-bid) or "md" for plain tasks */
  b: string;
  /** block kind (habit, week, checklist, task ...) */
  k: string;
  /** add | del | ren | done | undo | val (delta) | set (absolute) | close */
  a: string;
  /** item text */
  x?: string;
  /** old text (ren) */
  o?: string;
  /** value: delta for val, new value for set */
  v?: number;
  /** old value (set) */
  ov?: number;
  /** weekday 0-6 in weekly blocks */
  d?: number;
  /** ISO week the weekly block belongs to, only when it differs from the week of t */
  w?: string;
  /** closed period (close) */
  p?: string;
  /** state of the closed period (close) */
  s?: unknown[];
  /** category (expenses) */
  c?: string;
}

/* ---------- dates ---------- */

const pad = (n: number) => String(n).padStart(2, "0");
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** ISO week "2026-W49" of a date (local time). */
export function isoWeek(date: Date): string {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const wd = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - wd + 3); // Thursday of this week decides the year
  const firstThu = new Date(d.getFullYear(), 0, 4);
  const week = 1 + Math.round(((d.getTime() - firstThu.getTime()) / 86400000 - 3 + ((firstThu.getDay() + 6) % 7)) / 7);
  return `${d.getFullYear()}-W${pad(week)}`;
}

/** Monday of an ISO week string. */
export function weekMonday(week: string): Date {
  const m = /^(\d{4})-W(\d{2})/.exec(week);
  if (!m) return mondayOf(new Date());
  const jan4 = new Date(Number(m[1]), 0, 4);
  const mon = mondayOf(jan4);
  mon.setDate(mon.getDate() + (Number(m[2]) - 1) * 7);
  return mon;
}

export function mondayOf(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

/** A fresh period token: the current ISO week plus a stamp, so every reset is a new period. */
export function newPeriod(now = new Date()): string {
  return `${isoWeek(now)}~${Math.floor(now.getTime() / 1000).toString(36)}`;
}
export const periodWeek = (p: string) => (/^\d{4}-W\d{2}/.exec(p || "") || [""])[0];

export function newBid(): string {
  return Math.random().toString(36).slice(2, 7) + Date.now().toString(36).slice(-3);
}

/* ---------- reading blocks out of markdown ---------- */

export const TRACKED: Record<string, string> = {
  habits: "habit",
  week: "week",
  checklist: "checklist",
  kanban: "kanban",
  matrix: "matrix",
  timeline: "timeline",
  vocab: "vocab",
  schedule: "schedule",
  counter: "counter",
  pomodoro: "pomodoro",
  rating: "rating",
  gauges: "gauge",
  "progress-bar": "progress",
  grades: "grades",
  mood: "mood",
  expenses: "expenses",
  media: "media",
};

/** Kind names in the chosen language (i18n group "kinds"); unknown kinds give undefined */
export const KIND_LABEL: Record<string, string> = new Proxy({} as Record<string, string>, {
  get: (_, k) => (typeof k === "string" && k in tr.kinds ? t(`kinds.${k}` as TKey) : undefined),
  has: (_, k) => typeof k === "string" && k in tr.kinds,
});

export const WEEKLY = new Set(["habit", "week"]);

export interface BlockSnap {
  /** data-bid, or marker#n for blocks without one */
  key: string;
  kind: string;
  title: string;
  attrs: Record<string, string>;
}

function decodeAttr(s: string): string {
  return s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

export function parseBlocks(md: string): BlockSnap[] {
  const out: BlockSnap[] = [];
  const seen: Record<string, number> = {};
  for (const m of md.matchAll(/<div data-([a-z-]+)="true"([^>]*)>/g)) {
    const kind = TRACKED[m[1]];
    if (!kind) continue;
    const attrs: Record<string, string> = {};
    for (const a of m[2].matchAll(/data-([a-z-]+)="([^"]*)"/g)) attrs[a[1]] = decodeAttr(a[2]);
    const n = (seen[m[1]] = (seen[m[1]] ?? -1) + 1);
    out.push({ key: attrs.bid || `${m[1]}#${n}`, kind, title: attrs.title || attrs.label || "", attrs });
  }
  return out;
}

function json<T>(raw: string | undefined, fb: T): T {
  try {
    const v = JSON.parse(raw || "");
    return v ?? fb;
  } catch {
    return fb;
  }
}
const arr = <T>(raw: string | undefined) => {
  const v = json<unknown>(raw, []);
  return (Array.isArray(v) ? v : []) as T[];
};
const clean = (s: unknown) => String(s ?? "").replace(/ /g, " ").trim();
export function num(s: unknown): number {
  const t = String(s ?? "").trim().replace(/\s/g, "");
  if (!t) return NaN;
  const n = /,\d{1,2}$/.test(t) ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  return parseFloat(n);
}

/** Plain "- [ ] text" tasks outside the block lines. */
export function parseTasks(md: string): ListItem[] {
  const out: ListItem[] = [];
  let fence = false;
  for (const line of md.split("\n")) {
    if (/^\s*```/.test(line)) fence = !fence;
    if (fence) continue;
    const m = /^\s*[-*+] \[([ xX])\]\s?(.*)$/.exec(line);
    if (m) out.push({ x: clean(m[2]), ok: m[1] !== " " });
  }
  return out;
}

/* ---------- lists ---------- */

export interface ListItem {
  x: string;
  ok: boolean;
  d?: number;
}

export function listItems(kind: string, a: Record<string, string>): ListItem[] {
  switch (kind) {
    case "week":
      return arr<{ items?: { t: string; done?: boolean }[] }>(a.days).flatMap((day, d) =>
        (day?.items || []).map((it) => ({ x: clean(it?.t), ok: !!it?.done, d }))
      );
    case "checklist":
      return arr<{ items?: { t: string; d?: boolean }[] }>(a.groups).flatMap((g) => (g?.items || []).map((it) => ({ x: clean(it?.t), ok: !!it?.d })));
    case "kanban": {
      const cols = arr<{ cards?: string[] }>(a.items);
      return cols.flatMap((c, ci) => (c?.cards || []).map((t) => ({ x: clean(t), ok: cols.length > 1 && ci === cols.length - 1 })));
    }
    case "matrix":
      return arr<{ t: string; done?: boolean }[]>(a.quads).flatMap((q) => (Array.isArray(q) ? q : []).map((it) => ({ x: clean(it?.t), ok: !!it?.done })));
    case "timeline":
      return arr<{ title: string; done?: boolean }>(a.events).map((e) => ({ x: clean(e?.title), ok: !!e?.done }));
    case "vocab":
      return arr<{ w: string; ok?: boolean }>(a.words).map((w) => ({ x: clean(w?.w), ok: !!w?.ok }));
    case "schedule":
      return arr<{ s?: string; t: string; d?: boolean }>(a.items).map((s) => ({ x: clean(s?.s ? `${s.s} ${s.t ?? ""}` : s?.t), ok: !!s?.d }));
    case "media":
      return medias(a).map((m) => ({ x: clean(m.t), ok: m.st === "done" }));
    default:
      return [];
  }
}

interface Pairing<T> {
  pairs: [T, T][];
  added: T[];
  removed: T[];
}

/**
 * Matches two lists by text (per weekday). Items that only changed their text keep
 * their place, so when as many items left as came, they are paired in order as renames.
 */
export function pairLists<T extends { x: string; d?: number }>(oldL: T[], newL: T[]): Pairing<T> {
  const res: Pairing<T> = { pairs: [], added: [], removed: [] };
  const groups = new Set([...oldL, ...newL].map((i) => i.d ?? -1));
  for (const g of groups) {
    const o = oldL.filter((i) => (i.d ?? -1) === g && i.x);
    const n = newL.filter((i) => (i.d ?? -1) === g && i.x);
    const pool = new Map<string, T[]>();
    o.forEach((i) => pool.set(i.x, [...(pool.get(i.x) || []), i]));
    const added: T[] = [];
    for (const i of n) {
      const hit = pool.get(i.x)?.shift();
      if (hit) res.pairs.push([hit, i]);
      else added.push(i);
    }
    const removed = [...pool.values()].flat();
    if (removed.length && removed.length === added.length) {
      // keep the order of the old list for the renames
      removed.sort((p, q) => o.indexOf(p) - o.indexOf(q));
      removed.forEach((r, k) => res.pairs.push([r, added[k]]));
    } else {
      res.added.push(...added);
      res.removed.push(...removed);
    }
  }
  return res;
}

/* ---------- diff ---------- */

type Emit = (e: Omit<StatEvent, "t" | "b" | "k">) => void;

function diffList(oldL: ListItem[], newL: ListItem[], emit: Emit) {
  const { pairs, added, removed } = pairLists(oldL, newL);
  for (const [o, n] of pairs) {
    if (o.x !== n.x) emit({ a: "ren", o: o.x, x: n.x, d: n.d });
    if (o.ok !== n.ok) emit({ a: n.ok ? "done" : "undo", x: n.x, d: n.d });
  }
  for (const r of removed) emit({ a: "del", x: r.x, d: r.d });
  for (const n of added) {
    emit({ a: "add", x: n.x, d: n.d });
    if (n.ok) emit({ a: "done", x: n.x, d: n.d });
  }
}

interface Habit {
  x: string;
  days: boolean[];
}
const habits = (a: Record<string, string>): Habit[] =>
  arr<{ name: string; days?: boolean[] }>(a.items).map((h) => ({ x: clean(h?.name), days: Array.from({ length: 7 }, (_, i) => !!h?.days?.[i]) }));

function diffHabits(oldA: Record<string, string>, newA: Record<string, string>, emit: Emit) {
  const { pairs, added, removed } = pairLists(habits(oldA), habits(newA));
  for (const [o, n] of pairs) {
    if (o.x !== n.x) emit({ a: "ren", o: o.x, x: n.x });
    n.days.forEach((on, d) => {
      if (on !== o.days[d]) emit({ a: on ? "done" : "undo", x: n.x, d });
    });
  }
  for (const r of removed) emit({ a: "del", x: r.x });
  for (const n of added) {
    emit({ a: "add", x: n.x });
    n.days.forEach((on, d) => on && emit({ a: "done", x: n.x, d }));
  }
}

/** Label → number for blocks that hold values. */
function values(kind: string, a: Record<string, string>): [string, number][] {
  switch (kind) {
    case "counter":
      return arr<{ l: string; n: number }>(a.items).map((c) => [clean(c?.l), Number(c?.n) || 0]);
    case "rating":
      return arr<{ label: string; value: number }>(a.items).map((r) => [clean(r?.label), Number(r?.value) || 0]);
    case "gauge":
      return arr<{ label: string; value: number }>(a.items).map((g) => [clean(g?.label), Number(g?.value) || 0]);
    case "grades":
      return arr<{ n: string; g: string }>(a.items).map((g) => [clean(g?.n), num(g?.g)]);
    case "progress":
      return [[clean(a.label) || t("kinds.progress"), Number(a.value) || 0]];
    case "pomodoro":
      return [[clean(a.title) || t("stats.focus"), Number(a.done) || 0]];
    case "mood":
      return [
        [t("stats.moodV"), Number(a["mood-v"]) || 0],
        [t("lblk.energy"), Number(a.energy) || 0],
        [t("lblk.sleep"), num(a.sleep)],
      ];
    default:
      return [];
  }
}

function diffValues(kind: string, oldA: Record<string, string>, newA: Record<string, string>, emit: Emit) {
  const o = values(kind, oldA);
  const n = values(kind, newA);
  const old = new Map(o);
  // a renamed label keeps its place: no event for the rename itself
  n.forEach(([label, v], i) => {
    if (!label) return;
    const prev = old.has(label) ? old.get(label)! : o.length === n.length ? o[i][1] : kind === "counter" || kind === "pomodoro" ? 0 : NaN;
    if (Number.isNaN(v) || v === prev) return;
    if (kind === "counter") emit({ a: "val", x: label, v: v - (prev || 0) });
    else if (kind === "pomodoro") {
      if (v > (prev || 0)) emit({ a: "val", x: label, v: v - (prev || 0) });
    } else if (kind === "mood" && !v) return;
    else emit({ a: "set", x: label, v, ...(Number.isNaN(prev) ? {} : { ov: prev }) });
  });
}

interface Exp {
  d: string;
  t: string;
  c: string;
  a: string;
}
function diffExpenses(oldA: Record<string, string>, newA: Record<string, string>, emit: Emit) {
  const key = (e: Exp) => `${clean(e.t)}|${num(e.a)}|${e.d}`;
  const pool = new Map<string, number>();
  arr<Exp>(oldA.items).forEach((e) => pool.set(key(e), (pool.get(key(e)) || 0) + 1));
  const added: Exp[] = [];
  for (const e of arr<Exp>(newA.items)) {
    const k = key(e);
    if (pool.get(k)) pool.set(k, pool.get(k)! - 1);
    else added.push(e);
  }
  for (const e of added) {
    const v = num(e.a);
    if (clean(e.t) && !Number.isNaN(v) && v) emit({ a: "add", x: clean(e.t), v, c: clean(e.c) || undefined, ...(e.d ? { o: e.d } : {}) });
  }
  for (const [k, n] of pool) for (let i = 0; i < n; i++) {
    const [t, v] = k.split("|");
    if (t && Number(v)) emit({ a: "del", x: t, v: Number(v) });
  }
}

/* ---------- series & film shelf: the watch log ---------- */
interface Med {
  id: string;
  t: string;
  st?: string;
  k?: string;
  s?: number;
  e?: number;
}
function medias(a: Record<string, string>): Med[] {
  return arr<Med>(a.items).filter((m) => m && typeof m.id === "string" && clean(m.t));
}
/** One watched episode as a log line, e.g. "Dark · S2 B6" */
export const episodeLabel = (title: string, s: number, e: number) => `${clean(title)} · S${s} B${e}`;
/** At most this many episodes are logged from one save (a typo like 1 → 100 must not flood the log) */
const MAX_EPISODES_PER_SAVE = 30;

/**
 * Finished films/series and every episode stepped forward become "done" lines
 * (stepping back undoes them); titles added to or removed from the shelf are add/del.
 */
function diffMedia(oldA: Record<string, string>, newA: Record<string, string>, emit: Emit) {
  const old = new Map(medias(oldA).map((m) => [m.id, m]));
  for (const n of medias(newA)) {
    const o = old.get(n.id);
    old.delete(n.id);
    const x = clean(n.t);
    if (!o) {
      emit({ a: "add", x });
      if (n.st === "done") emit({ a: "done", x });
      continue;
    }
    if (clean(o.t) !== x) emit({ a: "ren", o: clean(o.t), x });
    if ((o.st === "done") !== (n.st === "done")) emit({ a: n.st === "done" ? "done" : "undo", x });
    if (n.k !== "series") continue;
    const os = Math.max(1, Number(o.s) || 1), oe = Math.max(0, Number(o.e) || 0);
    const ns = Math.max(1, Number(n.s) || 1), ne = Math.max(0, Number(n.e) || 0);
    if (ns === os) {
      for (let e = oe + 1; e <= Math.min(ne, oe + MAX_EPISODES_PER_SAVE); e++) emit({ a: "done", x: episodeLabel(x, ns, e) });
      for (let e = oe; e > Math.max(ne, oe - MAX_EPISODES_PER_SAVE); e--) emit({ a: "undo", x: episodeLabel(x, ns, e) });
    } else if (ns > os) {
      for (let e = 1; e <= Math.min(ne, MAX_EPISODES_PER_SAVE); e++) emit({ a: "done", x: episodeLabel(x, ns, e) });
    }
  }
  for (const r of old.values()) emit({ a: "del", x: clean(r.t) });
}

/** What a period looked like when it was closed (archive / reset). */
function closeSummary(kind: string, a: Record<string, string>): unknown[] {
  switch (kind) {
    case "habit":
      return habits(a).filter((h) => h.x).map((h) => [h.x, h.days.reduce((m, on, i) => (on ? m | (1 << i) : m), 0)]);
    case "week":
      return listItems(kind, a).filter((i) => i.x).map((i) => [i.x, i.d, i.ok ? 1 : 0]);
    case "counter":
      return arr<{ l: string; n: number; g: number }>(a.items).map((c) => [clean(c?.l), Number(c?.n) || 0, Number(c?.g) || 0]);
    default:
      return listItems(kind, a).filter((i) => i.x).map((i) => [i.x, i.ok ? 1 : 0]);
  }
}

function diffBlock(kind: string, oldA: Record<string, string>, newA: Record<string, string>, emit: Emit) {
  if (kind === "habit") diffHabits(oldA, newA, emit);
  else if (kind === "expenses") diffExpenses(oldA, newA, emit);
  else if (kind === "media") diffMedia(oldA, newA, emit);
  else if (["counter", "rating", "gauge", "grades", "progress", "pomodoro", "mood"].includes(kind)) diffValues(kind, oldA, newA, emit);
  else diffList(listItems(kind, oldA), listItems(kind, newA), emit);
}

/** Events that turn the old note into the new one. */
export function diffNotes(oldMd: string, newMd: string, now = new Date()): StatEvent[] {
  const t = Math.floor(now.getTime() / 1000);
  const curWeek = isoWeek(now);
  const out: StatEvent[] = [];
  const oldB = parseBlocks(oldMd);
  const newB = parseBlocks(newMd);
  // match by id, then blocks that had no id yet with the new ones of the same kind, in order
  const byKey = new Map(oldB.map((b) => [b.key, b]));
  const used = new Set<BlockSnap>();
  const matched: [BlockSnap | undefined, BlockSnap][] = newB.map((nb) => {
    const o = byKey.get(nb.key);
    if (o && !used.has(o)) {
      used.add(o);
      return [o, nb];
    }
    return [undefined, nb];
  });
  for (const m of matched) {
    if (m[0]) continue;
    const o = oldB.find((b) => !used.has(b) && b.kind === m[1].kind && !b.attrs.bid);
    if (o) {
      used.add(o);
      m[0] = o;
    }
  }
  for (const [ob, nb] of matched) {
    const emitFor = (attrs: Record<string, string>): Emit => (e) => {
      const ev: StatEvent = { t, b: nb.key, k: nb.kind, ...e };
      for (const k of Object.keys(ev) as (keyof StatEvent)[]) if (ev[k] === undefined) delete ev[k];
      const pw = periodWeek(attrs.period || "");
      if (WEEKLY.has(nb.kind) && ev.d !== undefined && pw && pw !== curWeek) ev.w = pw;
      out.push(ev);
    };
    // a new block (inserted or from a template): its sample content is no achievement
    if (!ob) continue;
    // a reset / archive writes a new period token ("2026-W49~stamp")
    const np = nb.attrs.period || "";
    if (np.includes("~") && np !== (ob.attrs.period || "")) {
      const s = closeSummary(nb.kind, ob.attrs);
      if (s.length) out.push({ t, b: nb.key, k: nb.kind, a: "close", p: ob.attrs.period, s });
      continue;
    }
    diffBlock(nb.kind, ob.attrs, nb.attrs, emitFor(nb.attrs));
  }
  // plain tasks
  diffList(parseTasks(oldMd), parseTasks(newMd), (e) => {
    const ev: StatEvent = { t, b: "md", k: "task", ...e };
    delete ev.d;
    out.push(ev);
  });
  return out;
}

/* ---------- merging events before they are written ---------- */

const same = (p: StatEvent, q: StatEvent) => p.b === q.b && p.x === q.x && (p.d ?? -1) === (q.d ?? -1) && (p.w ?? "") === (q.w ?? "");

/** Adds an event to a pending buffer, cancelling and merging where the end result is the same. */
export function coalesce(buf: StatEvent[], ev: StatEvent): void {
  const find = (pred: (e: StatEvent) => boolean) => {
    for (let i = buf.length - 1; i >= 0; i--) if (pred(buf[i])) return i;
    return -1;
  };
  if (ev.a === "done" || ev.a === "undo") {
    const i = find((e) => (e.a === "done" || e.a === "undo") && same(e, ev));
    if (i >= 0) {
      if (buf[i].a !== ev.a) buf.splice(i, 1);
      return;
    }
  } else if (ev.a === "val") {
    const i = find((e) => e.a === "val" && same(e, ev));
    if (i >= 0) {
      buf[i].v = (buf[i].v || 0) + (ev.v || 0);
      if (!buf[i].v) buf.splice(i, 1);
      return;
    }
  } else if (ev.a === "set") {
    const i = find((e) => e.a === "set" && same(e, ev));
    if (i >= 0) {
      buf[i].v = ev.v;
      if (buf[i].ov === ev.v) buf.splice(i, 1);
      return;
    }
  } else if (ev.a === "del" && ev.k !== "expenses") {
    const i = find((e) => e.a === "add" && same(e, ev));
    if (i >= 0) {
      for (let j = buf.length - 1; j >= 0; j--) if (same(buf[j], ev) && buf[j].t >= buf[i].t) buf.splice(j, 1);
      return;
    }
  } else if (ev.a === "ren") {
    const oldKey = { ...ev, x: ev.o };
    const i = find((e) => (e.a === "add" || e.a === "ren") && same(e, oldKey));
    for (const e of buf) if ((e.a === "done" || e.a === "undo") && same(e, oldKey)) e.x = ev.x;
    if (i >= 0) {
      buf[i].x = ev.x;
      if (buf[i].a === "ren" && buf[i].o === buf[i].x) buf.splice(i, 1);
      return;
    }
  }
  buf.push(ev);
}

/* ---------- recorder: cache of the last saved content + buffered writes ---------- */

type Sink = (rel: string, lines: string) => Promise<unknown>;
let sink: Sink | null = null;
const lastContent = new Map<string, string>();
const pending = new Map<string, StatEvent[]>();
let flushTimer: number | undefined;
let firstPending = 0;
const DEBOUNCE = 5000;
const MAX_WAIT = 30000;

type ActiveNote = () => { rel: string; content: string } | null;
let activeNoteFn: ActiveNote = () => null;
/** The note open in the editor (the statistics block reads its history). */
export function setActiveNoteProvider(fn: ActiveNote) {
  activeNoteFn = fn;
}
export function activeNoteInfo() {
  return activeNoteFn();
}

export function setStatsSink(fn: Sink) {
  sink = fn;
}

/** The note as it is on disk (after reading or saving it). */
export function knownContent(rel: string): string | undefined {
  return lastContent.get(rel);
}

export function rememberContent(rel: string, content: string) {
  lastContent.set(rel, content);
}

/** Compares a save with the last known content and queues the events. */
export function trackSave(rel: string, content: string, now = new Date(), prev = lastContent.get(rel)) {
  lastContent.set(rel, content);
  trackDiff(rel, prev, content, now);
}

/**
 * Queues the events between two versions without touching the cache. The save
 * wrapper claims the new content before writing, so a second save that starts
 * while the first is still on its way diffs from the first one's content and
 * the same tick is never counted twice.
 */
export function trackDiff(rel: string, prev: string | undefined, content: string, now = new Date()) {
  if (prev === undefined || prev === content) return;
  const evs = diffNotes(prev, content, now);
  if (!evs.length) return;
  const buf = pending.get(rel) || [];
  evs.forEach((e) => coalesce(buf, e));
  pending.set(rel, buf);
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("lk-stats-changed", { detail: { rel } }));
  if (!firstPending) firstPending = Date.now();
  window.clearTimeout(flushTimer);
  const wait = Math.max(0, Math.min(DEBOUNCE, firstPending + MAX_WAIT - Date.now()));
  flushTimer = window.setTimeout(() => void flushStats(), wait);
}

/** Writes all buffered events (or those of one note). */
export async function flushStats(rel?: string): Promise<void> {
  const rels = rel ? [rel] : [...pending.keys()];
  if (!rel) {
    window.clearTimeout(flushTimer);
    flushTimer = undefined;
    firstPending = 0;
  }
  for (const r of rels) {
    const buf = pending.get(r);
    pending.delete(r);
    if (!buf?.length || !sink) continue;
    try {
      await sink(r, buf.map((e) => JSON.stringify(e)).join("\n"));
    } catch (err) {
      console.warn("stats write failed", err);
    }
  }
  if (!pending.size) firstPending = 0;
}

/** A note moved: carry its cache and buffer along. */
export function renameTracked(from: string, to: string) {
  if (lastContent.has(from)) lastContent.set(to, lastContent.get(from)!);
  lastContent.delete(from);
  if (pending.has(from)) pending.set(to, [...(pending.get(to) || []), ...pending.get(from)!]);
  pending.delete(from);
}

export function forgetTracked(rel: string) {
  lastContent.delete(rel);
  pending.delete(rel);
}

export function pendingFor(rel: string): StatEvent[] {
  return [...(pending.get(rel) || [])];
}

export function parseEvents(text: string): StatEvent[] {
  const out: StatEvent[] = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    try {
      const e = JSON.parse(line);
      if (e && typeof e.t === "number" && typeof e.a === "string") out.push(e);
    } catch {
      /* broken line: skip */
    }
  }
  return out;
}

/* ---------- replay into a readable log ---------- */

export interface LogEntry {
  date: string;
  /** "HH:MM" when the action happened that day */
  time?: string;
  ts: number;
  st: "done" | "miss" | "info";
  x: string;
  /** extra text shown after the item (value, sum) */
  note?: string;
  b: string;
  k: string;
  d?: number;
}

export interface BlockInfo {
  key: string;
  kind: string;
  title: string;
}

export interface LogResult {
  entries: LogEntry[];
  /** week → block → habit → days done */
  habitWeeks: Map<string, Map<string, Map<string, number>>>;
  blocks: BlockInfo[];
}

const fmtNum = (v: number) => fmtNumber(Math.round(v * 100) / 100);
/** A week plan day counts as over at 06:00 the next morning (local time). */
export const PLAN_GRACE_HOURS = 6;
/** Episodes stepped forward this soon after a series was put on the shelf are its setup. */
export const MEDIA_SETUP_SECONDS = 10 * 60;

/**
 * Turns events (plus what the note shows now) into dated entries. Items of a week
 * plan whose day has passed without a tick show up as missed.
 */
export function buildLog(events: StatEvent[], currentMd: string, now = new Date()): LogResult {
  const evs = [...events].sort((p, q) => p.t - q.t);
  const entries = new Map<string, LogEntry>();
  const habitWeeks: LogResult["habitWeeks"] = new Map();
  const blocks = new Map<string, BlockInfo>();
  parseBlocks(currentMd).forEach((b) => blocks.set(b.key, { key: b.key, kind: b.kind, title: b.title }));
  const hasTasks = parseTasks(currentMd).length > 0 || evs.some((e) => e.b === "md");
  if (hasTasks) blocks.set("md", { key: "md", kind: "task", title: t("stats.tasks") });

  const at = (t: number) => new Date(t * 1000);
  const hhmm = (t: number) => {
    const d = at(t);
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  const weekOf = (e: StatEvent) => e.w || isoWeek(at(e.t));
  const weeklyDate = (week: string, d: number) => {
    const m = weekMonday(week);
    m.setDate(m.getDate() + d);
    return dayKey(m);
  };
  /** latest done entry per item (to undo it later) */
  const lastDone = new Map<string, string>();
  /** planned week items: key → entry template */
  const planned = new Map<string, { date: string; x: string; b: string; d: number; ts: number; delAt?: number }>();
  const lastActivity = new Map<string, number>();
  const valSum = new Map<string, number>();
  const setFrom = new Map<string, number | undefined>();
  /** series / film → when it was put on the shelf */
  const mediaAdded = new Map<string, number>();

  const itemKey = (e: { b: string; x?: string; d?: number }, week?: string) => `${e.b}|${week ?? ""}|${e.d ?? ""}|${e.x}`;
  const put = (key: string, entry: LogEntry) => entries.set(key, entry);

  const markDone = (e: StatEvent, x = e.x || "", noTime = false) => {
    const weekly = WEEKLY.has(e.k) && e.d !== undefined;
    const week = weekly ? weekOf(e) : undefined;
    const date = weekly ? weeklyDate(week!, e.d!) : dayKey(at(e.t));
    const k = `done|${itemKey({ ...e, x }, week)}|${weekly ? "" : date}`;
    const time = noTime ? undefined : dayKey(at(e.t)) === date ? hhmm(e.t) : `${weekdayShort((at(e.t).getDay() + 6) % 7)} ${hhmm(e.t)}`;
    put(k, { date, time, ts: e.t, st: "done", x, b: e.b, k: e.k, d: e.d });
    lastDone.set(itemKey({ ...e, x }, week), k);
  };

  for (const e of evs) {
    lastActivity.set(e.b, e.t);
    if (!blocks.has(e.b)) blocks.set(e.b, { key: e.b, kind: e.k, title: "" });
    const weekly = WEEKLY.has(e.k) && e.d !== undefined;
    const week = weekly ? weekOf(e) : undefined;
    switch (e.a) {
      case "done":
        // episodes entered while setting up a series that was just added: not watched now
        if (e.k === "media" && e.x) {
          const sep = e.x.lastIndexOf(" · S");
          const added = sep > 0 ? mediaAdded.get(`${e.b}|${e.x.slice(0, sep)}`) : undefined;
          if (added !== undefined && e.t - added <= MEDIA_SETUP_SECONDS) break;
        }
        markDone(e);
        break;
      case "undo": {
        const k = lastDone.get(itemKey(e, week));
        if (k) entries.delete(k);
        lastDone.delete(itemKey(e, week));
        break;
      }
      case "add":
        if (e.k === "media" && e.x) mediaAdded.set(`${e.b}|${e.x}`, e.t);
        if (e.k === "week" && e.d !== undefined) {
          planned.set(itemKey(e, week), { date: weeklyDate(week!, e.d), x: e.x || "", b: e.b, d: e.d, ts: e.t });
        } else if (e.k === "expenses") {
          const date = /^\d{4}-\d{2}-\d{2}$/.test(e.o || "") ? e.o! : dayKey(at(e.t));
          put(`exp|${e.t}|${e.x}|${e.v}|${entries.size}`, { date, ts: e.t, st: "info", x: e.x || "", note: `${fmtNum(e.v || 0)}${e.c ? ` · ${e.c}` : ""}`, b: e.b, k: e.k });
        }
        break;
      case "del":
        if (e.k === "week") {
          const p = planned.get(itemKey(e, week));
          if (p) p.delAt = e.t;
        } else if (e.k === "expenses") {
          for (const [k, en] of entries) if (k.startsWith("exp|") && en.b === e.b && en.x === e.x && en.note?.startsWith(fmtNum(e.v || 0))) {
            entries.delete(k);
            break;
          }
        }
        break;
      case "ren": {
        // a habit row has no day: its rename applies to all seven days of that week
        const days = e.k === "habit" && e.d === undefined ? [0, 1, 2, 3, 4, 5, 6] : [e.d];
        const wk = e.k === "habit" && e.d === undefined ? e.w || isoWeek(at(e.t)) : week;
        // the history keeps one name: earlier entries of this item take the new one
        // (a habit row: every week; a list item: the same day of the same week, or the same block)
        for (const en of entries.values()) {
          if (en.b !== e.b || en.x !== e.o) continue;
          if (e.k !== "habit" && weekly && (en.d !== e.d || isoWeek(new Date(`${en.date}T12:00:00`)) !== week)) continue;
          en.x = e.x || "";
        }
        if (e.k === "habit" && e.d === undefined) {
          for (const k of [...lastDone.keys()]) {
            const parts = k.split("|");
            const [b, w, d] = parts;
            const x = parts.slice(3).join("|");
            if (b === e.b && x === e.o && w !== wk) {
              lastDone.set(`${b}|${w}|${d}|${e.x}`, lastDone.get(k)!);
              lastDone.delete(k);
            }
          }
        }
        for (const d of days) {
          const ok = itemKey({ ...e, x: e.o, d }, wk);
          const nk = itemKey({ ...e, d }, wk);
          const p = planned.get(ok);
          if (p) {
            planned.delete(ok);
            planned.set(nk, { ...p, x: e.x || "" });
          }
          const dk = lastDone.get(ok);
          if (dk) {
            lastDone.delete(ok);
            lastDone.set(nk, dk);
          }
        }
        break;
      }
      case "val":
      case "set": {
        const date = dayKey(at(e.t));
        const k = `v|${e.b}|${e.x}|${date}`;
        if (e.a === "val") {
          const sum = (valSum.get(k) || 0) + (e.v || 0);
          valSum.set(k, sum);
          if (!sum) entries.delete(k);
          else put(k, { date, time: hhmm(e.t), ts: e.t, st: "info", x: e.x || "", note: `${sum > 0 ? "+" : ""}${fmtNum(sum)}`, b: e.b, k: e.k });
        } else {
          if (!setFrom.has(k)) setFrom.set(k, e.ov);
          const from = setFrom.get(k);
          const v = e.v || 0;
          put(k, { date, time: hhmm(e.t), ts: e.t, st: "info", x: e.x || "", note: from !== undefined && from !== v ? `${fmtNum(from)} → ${fmtNum(v)}` : fmtNum(v), b: e.b, k: e.k });
        }
        break;
      }
      case "close": {
        const pw = periodWeek(e.p || "") || isoWeek(at(e.t));
        const s = (e.s || []) as unknown[][];
        if (e.k === "habit") {
          for (const [x, mask] of s as [string, number][]) {
            for (let d = 0; d < 7; d++) {
              if (!(mask & (1 << d))) continue;
              const k = itemKey({ b: e.b, x, d }, pw);
              if (!lastDone.has(k)) markDone({ ...e, a: "done", d, w: pw }, x, true);
            }
          }
        } else if (e.k === "week") {
          // archived before their day came: those items were never due, so they are not "missed"
          const closeDay = dayKey(at(e.t));
          for (const [k, p] of planned) if (p.b === e.b && p.date > closeDay && k.includes(`|${pw}|`) && p.delAt === undefined) p.delAt = e.t;
          for (const [x, d, ok] of s as [string, number, number][]) {
            const k = itemKey({ b: e.b, x, d }, pw);
            if (ok) {
              if (!lastDone.has(k)) {
                const date = weeklyDate(pw, d);
                const dk = `done|${k}|`;
                put(dk, { date, ts: e.t, st: "done", x, b: e.b, k: e.k, d });
                lastDone.set(k, dk);
              }
            } else if (!planned.has(k) && weeklyDate(pw, d) <= closeDay) planned.set(k, { date: weeklyDate(pw, d), x, b: e.b, d, ts: e.t });
          }
        } else if (e.k === "counter") {
          const date = dayKey(at(e.t));
          const txt = (s as [string, number, number][]).filter((c) => c[0]).map(([l, n, g]) => `${l} ${n}${g ? `/${g}` : ""}`).join(" · ");
          if (txt) put(`close|${e.b}|${e.t}`, { date, time: hhmm(e.t), ts: e.t, st: "info", x: t("stats.reset"), note: txt, b: e.b, k: e.k });
        } else {
          const last = lastActivity.get(`${e.b}|prev`) ?? e.t;
          const date = dayKey(at(last));
          for (const [x, ok] of s as [string, number][]) {
            if (ok) continue;
            put(`miss|${e.b}|${e.t}|${x}`, { date, ts: e.t, st: "miss", x, b: e.b, k: e.k });
          }
        }
        break;
      }
    }
    if (e.a !== "close") lastActivity.set(`${e.b}|prev`, e.t);
  }

  // what the note shows now: ticks made before tracking began, and the current week's plan
  const curWeek = isoWeek(now);
  for (const b of parseBlocks(currentMd)) {
    const pw = periodWeek(b.attrs.period || "") || curWeek;
    if (b.kind === "week") {
      for (const it of listItems("week", b.attrs)) {
        if (!it.x) continue;
        const k = itemKey({ b: b.key, x: it.x, d: it.d }, pw);
        if (it.ok) {
          if (!lastDone.has(k)) put(`done|${k}|`, { date: weeklyDate(pw, it.d!), ts: 0, st: "done", x: it.x, b: b.key, k: "week", d: it.d });
        } else {
          const p = planned.get(k);
          if (!p) planned.set(k, { date: weeklyDate(pw, it.d!), x: it.x, b: b.key, d: it.d!, ts: 0 });
          else p.delAt = undefined; // still in the plan
        }
      }
    } else if (b.kind === "habit") {
      for (const h of habits(b.attrs)) {
        if (!h.x) continue;
        h.days.forEach((on, d) => {
          const k = itemKey({ b: b.key, x: h.x, d }, pw);
          if (on && !lastDone.has(k)) {
            const dk = `done|${k}|`;
            put(dk, { date: weeklyDate(pw, d), ts: 0, st: "done", x: h.x, b: b.key, k: "habit", d });
            lastDone.set(k, dk);
          }
        });
      }
    }
  }

  // planned week items whose day is over and that never got a tick. A plan day stays open
  // until 06:00 the next morning: a late tick, a typo fix or moving it to another day
  // just after midnight is not a missed item.
  const graceDay = dayKey(new Date(now.getTime() - PLAN_GRACE_HOURS * 3600_000));
  for (const [k, p] of planned) {
    if (lastDone.has(k) || p.date >= graceDay) continue;
    const [y, mo, d] = p.date.split("-").map(Number);
    const end = new Date(y, mo - 1, d + 1, PLAN_GRACE_HOURS).getTime() / 1000;
    if (p.delAt !== undefined && p.delAt <= end) continue;
    put(`miss|${k}`, { date: p.date, ts: p.ts, st: "miss", x: p.x, b: p.b, k: "week", d: p.d });
  }

  const list = [...entries.values()];
  for (const en of list) {
    if (en.k !== "habit" || en.st !== "done") continue;
    const wk = isoWeek(new Date(`${en.date}T12:00:00`));
    const byBlock = habitWeeks.get(wk) || new Map();
    const byHabit = byBlock.get(en.b) || new Map();
    byHabit.set(en.x, (byHabit.get(en.x) || 0) + 1);
    byBlock.set(en.b, byHabit);
    habitWeeks.set(wk, byBlock);
  }
  list.sort((p, q) => (p.date === q.date ? q.ts - p.ts : p.date < q.date ? 1 : -1));
  return { entries: list, habitWeeks, blocks: [...blocks.values()] };
}

/* ---------- weekly archive ---------- */

/** Attributes of a weekly block after "Arşivle ve sıfırla". */
export function archivedAttrs(kind: string, attrs: Record<string, unknown>, now = new Date()): Record<string, unknown> {
  const period = newPeriod(now);
  if (kind === "habit") {
    const list = arr<{ name: string; days?: boolean[] }>(String(attrs.items || ""));
    return { ...attrs, items: JSON.stringify(list.map((h) => ({ ...h, days: Array(7).fill(false) }))), period };
  }
  if (kind === "week") {
    const days = arr<{ items?: unknown[]; tag?: string }>(String(attrs.days || ""));
    return { ...attrs, days: JSON.stringify(days.map((d) => ({ ...d, items: [] }))), period };
  }
  return { ...attrs, period };
}

/** Weekly blocks of a note that still hold an earlier week. */
export function staleWeeklyBlocks(md: string, now = new Date()): BlockSnap[] {
  const cur = isoWeek(now);
  return parseBlocks(md).filter((b) => {
    if (!WEEKLY.has(b.kind) || !b.attrs.bid) return false;
    const pw = periodWeek(b.attrs.period || "");
    if (!pw || pw >= cur) return false;
    if (b.kind === "habit") return habits(b.attrs).some((h) => h.days.some(Boolean));
    return listItems("week", b.attrs).some((i) => i.x);
  });
}

/* ---------- numbers for the statistics view and block ---------- */

export interface DayCount {
  done: number;
  miss: number;
}

/** done / missed per day (only entries that are ticks or misses). */
export function dayCounts(entries: LogEntry[]): Map<string, DayCount> {
  const m = new Map<string, DayCount>();
  for (const e of entries) {
    if (e.st === "info") continue;
    const c = m.get(e.date) || { done: 0, miss: 0 };
    if (e.st === "done") c.done++;
    else c.miss++;
    m.set(e.date, c);
  }
  return m;
}

/** Days in a row with at least one tick: the current run (today or up to yesterday) and the best. */
export function streaks(counts: Map<string, DayCount>, now = new Date()): { current: number; best: number } {
  const days = [...counts.entries()].filter(([, c]) => c.done > 0).map(([d]) => d).sort();
  let best = 0;
  let run = 0;
  let prev = "";
  for (const d of days) {
    const p = new Date(`${d}T12:00:00`);
    p.setDate(p.getDate() - 1);
    run = prev === dayKey(p) ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  const set = new Set(days);
  const cur = new Date(now);
  if (!set.has(dayKey(cur))) cur.setDate(cur.getDate() - 1);
  let current = 0;
  while (set.has(dayKey(cur))) {
    current++;
    cur.setDate(cur.getDate() - 1);
  }
  return { current, best };
}

/** Ticks per weekday (Mon=0) and per hour, from events that carry a real time. */
export function rhythm(events: StatEvent[]): { weekday: number[]; hour: number[] } {
  const weekday = Array(7).fill(0);
  const hour = Array(24).fill(0);
  for (const e of events) {
    if (e.a !== "done") continue;
    const d = new Date(e.t * 1000);
    weekday[(d.getDay() + 6) % 7]++;
    hour[d.getHours()]++;
  }
  return { weekday, hour };
}

/** Totals per ISO week for the last n weeks (oldest first). */
export function weekTotals(counts: Map<string, DayCount>, n: number, now = new Date()): { week: string; done: number; miss: number }[] {
  const out: { week: string; done: number; miss: number }[] = [];
  const mon = mondayOf(now);
  for (let i = n - 1; i >= 0; i--) {
    const m = new Date(mon);
    m.setDate(m.getDate() - i * 7);
    let done = 0;
    let miss = 0;
    for (let d = 0; d < 7; d++) {
      const day = new Date(m);
      day.setDate(day.getDate() + d);
      const c = counts.get(dayKey(day));
      if (c) {
        done += c.done;
        miss += c.miss;
      }
    }
    out.push({ week: isoWeek(m), done, miss });
  }
  return out;
}

/** Ticks this week so far and in last week up to the same weekday, so a half-finished week is compared fairly. */
export function weekSoFar(counts: Map<string, DayCount>, now = new Date()): { current: number; previous: number } {
  const mon = mondayOf(now);
  const span = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - mon.getTime()) / 86400000);
  let current = 0;
  let previous = 0;
  for (let d = 0; d <= span; d++) {
    const day = new Date(mon);
    day.setDate(day.getDate() + d);
    current += counts.get(dayKey(day))?.done || 0;
    const prev = new Date(mon);
    prev.setDate(prev.getDate() + d - 7);
    previous += counts.get(dayKey(prev))?.done || 0;
  }
  return { current, previous };
}

/** Daily value per item of a value block (counter steps summed, set values: last of the day). */
export function valueSeries(events: StatEvent[], bid: string, days: number, now = new Date()): Map<string, (number | null)[]> {
  const out = new Map<string, (number | null)[]>();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1);
  // round, not floor: a day with a summer-time switch has 23 or 25 hours
  const idx = (t: number) => Math.round((new Date(new Date(t * 1000).toDateString()).getTime() - start.getTime()) / 86400000);
  for (const e of [...events].sort((p, q) => p.t - q.t)) {
    if (e.b !== bid || (e.a !== "val" && e.a !== "set") || !e.x) continue;
    const i = idx(e.t);
    if (i < 0 || i >= days) continue;
    const row = out.get(e.x) || Array(days).fill(null);
    row[i] = e.a === "val" ? (row[i] || 0) + (e.v || 0) : e.v ?? null;
    out.set(e.x, row);
  }
  return out;
}

export const VALUE_KINDS = new Set(["counter", "pomodoro", "rating", "gauge", "progress", "grades", "mood"]);
