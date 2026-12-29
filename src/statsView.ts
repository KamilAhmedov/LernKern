/* ============================================================================
 * Statistics view (left rail): all notes at a glance, then one note in detail.
 * Built from the history logs (.lernkern/stats) — nothing is stored twice.
 * ============================================================================ */
import { api, NoteMeta } from "./api";
import { mountDoneLog } from "./historyPanel";
import { icons } from "./icons";
import { buildLog, dayCounts, KIND_LABEL, LogResult, parseEvents, pendingFor, rhythm, StatEvent, streaks, valueSeries, VALUE_KINDS, weekSoFar, weekTotals } from "./stats";
import { heatmapSvg, histSvg, lineSvg, sparkBars, weekBarsSvg } from "./statsCharts";
import { escapeHtml } from "./visualBlocks";
import { fmtDate, t, tn, weekdayShort } from "./i18n";

type Range = 4 | 12 | 26 | 52;
const view = { range: 12 as Range, note: "" };

interface NoteData {
  rel: string;
  title: string;
  folder: string;
  events: StatEvent[];
  log: LogResult;
}

const ACCENT = "#0f7b6c";
const PALETTE = ["#2383e2", "#d9730d", "#6940a5", "#0f7b6c", "#e03e3e", "#dfab01", "#ad1a72"];
/** Monday-first short weekday names in the chosen language */
const wd = () => Array.from({ length: 7 }, (_, i) => weekdayShort(i));

export interface StatsViewCtx {
  notes: NoteMeta[];
  openNote: (rel: string) => void;
}

async function loadAll(ctx: StatsViewCtx): Promise<NoteData[]> {
  const store = await api.getStatsStorage().catch(() => null);
  const rels = new Set((store?.files || []).filter((f) => f.note_exists).map((f) => f.rel_path));
  // notes with weekly blocks or tasks but no log yet still show what they hold now
  for (const n of ctx.notes) if (pendingFor(n.rel_path).length) rels.add(n.rel_path);
  const out: NoteData[] = [];
  await Promise.all(
    [...rels].map(async (rel) => {
      const meta = ctx.notes.find((n) => n.rel_path === rel);
      if (!meta) return;
      const [text, detail] = await Promise.all([api.readStatEvents(rel).catch(() => ""), api.readNote(rel).catch(() => null)]);
      const events = [...parseEvents(text), ...pendingFor(rel)];
      out.push({ rel, title: meta.title, folder: meta.category, events, log: buildLog(events, detail?.content || "") });
    })
  );
  return out.sort((a, b) => lastTs(b) - lastTs(a));
}

const lastTs = (n: NoteData) => n.events.reduce((m, e) => Math.max(m, e.t), 0);

export async function mountStatsView(host: HTMLElement, ctx: StatsViewCtx): Promise<void> {
  host.innerHTML = `<div class="sd-root"><div class="sd-loading">${escapeHtml(t("stats.loading"))}</div></div>`;
  const data = await loadAll(ctx);
  if (!host.isConnected) return;
  if (view.note && data.some((n) => n.rel === view.note)) renderNote(host, ctx, data, data.find((n) => n.rel === view.note)!);
  else {
    view.note = "";
    renderDashboard(host, ctx, data);
  }
}

function rangeSelect(): string {
  const opts: [Range, string][] = [
    [4, t("stats.range4")],
    [12, t("stats.range12")],
    [26, t("stats.range26")],
    [52, t("stats.range52")],
  ];
  return `<select class="sd-select" id="sdRange">${opts.map(([v, l]) => `<option value="${v}" ${view.range === v ? "selected" : ""}>${l}</option>`).join("")}</select>`;
}

function kpis(entries: LogResult["entries"], events: StatEvent[], now = new Date()) {
  const counts = dayCounts(entries);
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() - view.range * 7);
  const inRange = entries.filter((e) => new Date(`${e.date}T12:00:00`) >= cutoff);
  const done = inRange.filter((e) => e.st === "done").length;
  const miss = inRange.filter((e) => e.st === "miss").length;
  const wk = weekSoFar(counts, now);
  const { current, best } = streaks(counts, now);
  const rh = rhythm(events.filter((e) => e.t * 1000 >= cutoff.getTime()));
  const bestDay = rh.weekday.some(Boolean) ? weekdayShort(rh.weekday.indexOf(Math.max(...rh.weekday))) : "—";
  const bestHour = rh.hour.some(Boolean) ? rh.hour.indexOf(Math.max(...rh.hour)) : -1;
  return { counts, done, miss, thisWeek: wk.current, lastWeek: wk.previous, current, best, rh, bestDay, bestHour, rate: done + miss ? Math.round((done / (done + miss)) * 100) : null };
}

function kpiHtml(k: ReturnType<typeof kpis>): string {
  const diff = k.thisWeek - k.lastWeek;
  return `<div class="sd-kpis">
    <div class="sd-kpi"><span>${t("stats.kpiThisWeek")}</span><b>${k.thisWeek}</b><em class="${diff > 0 ? "up" : diff < 0 ? "down" : ""}" title="${escapeHtml(t("stats.vsHint"))}">${diff === 0 ? t("stats.sameAsLastWeek") : t("stats.vsLastWeek", { diff: `${diff > 0 ? "+" : ""}${diff}` })}</em></div>
    <div class="sd-kpi"><span>${t("stats.kpiInRange")}</span><b>${k.done}</b><em>${k.miss ? tn("stats.missed", k.miss) : t("stats.noneMissed")}</em></div>
    <div class="sd-kpi"><span>${t("stats.kpiRate")}</span><b>${k.rate === null ? "—" : t("stats.percent", { n: k.rate })}</b><em>${t("stats.ofPlanned")}</em></div>
    <div class="sd-kpi"><span>${t("stats.kpiStreak")}</span><b>${tn("stats.days", k.current)}</b><em>${tn("stats.bestStreak", k.best)}</em></div>
    <div class="sd-kpi"><span>${t("stats.kpiBest")}</span><b>${escapeHtml(k.bestDay)}</b><em>${k.bestHour >= 0 ? t("stats.mostAround", { hour: String(k.bestHour).padStart(2, "0") }) : t("stats.noHours")}</em></div>
  </div>`;
}

function renderDashboard(host: HTMLElement, ctx: StatsViewCtx, data: NoteData[]) {
  const now = new Date();
  const allEntries = data.flatMap((n) => n.log.entries);
  const allEvents = data.flatMap((n) => n.events);
  const k = kpis(allEntries, allEvents, now);
  const weeks = weekTotals(k.counts, Math.min(view.range, 26), now);
  const cards = data
    .map((n) => {
      const c = dayCounts(n.log.entries);
      const wt = weekTotals(c, 8, now);
      const done = n.log.entries.filter((e) => e.st === "done").length;
      const miss = n.log.entries.filter((e) => e.st === "miss").length;
      const last = lastTs(n);
      return `<button type="button" class="sd-card" data-sd-note="${escapeHtml(n.rel)}">
        <span class="sd-card-head"><b>${escapeHtml(n.title)}</b><em>${escapeHtml(n.folder)}</em></span>
        <span class="sd-card-mid">${sparkBars(wt.map((w) => w.done), ACCENT)}<span class="sd-card-num"><b>${wt[7].done}</b> ${t("stats.thisWeek")}</span></span>
        <span class="sd-card-foot">${tn("stats.done", done)}${miss ? ` · ${tn("stats.missed", miss)}` : ""}${last ? ` · ${escapeHtml(t("stats.lastOn", { date: fmtDate(last * 1000, { day: "numeric", month: "short", ...(new Date(last * 1000).getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) }) }))}` : ""}</span>
      </button>`;
    })
    .join("");
  host.innerHTML = `<div class="sd-root">
    <div class="sd-head">
      <div class="sd-title">${icons.barChart}<span>${t("stats.title")}</span></div>
      <div class="sd-head-right">${rangeSelect()}</div>
    </div>
    ${
      data.length
        ? `${kpiHtml(k)}
      <div class="sd-grid">
        <section class="sd-panel wide"><h4>${t("stats.calendar")} <span>${t("stats.calendarHint")}</span></h4><div class="sd-scroll">${heatmapSvg(k.counts, Math.min(52, Math.max(view.range, 12)), ACCENT, now)}</div></section>
        <section class="sd-panel"><h4>${t("stats.weekly")} <span>${t("stats.weeklyHint")}</span></h4>${weekBarsSvg(weeks, ACCENT)}</section>
        <section class="sd-panel"><h4>${t("stats.rhythm")} <span>${t("stats.rhythmHint")}</span></h4>
          ${histSvg(k.rh.weekday, wd(), "#2383e2", 64)}
          <div class="sd-sub">${t("stats.hour")}</div>
          ${histSvg(k.rh.hour, Array.from({ length: 24 }, (_, i) => String(i)), "#6940a5", 56)}
        </section>
      </div>
      <h3 class="sd-h3">${t("stats.notes")} <span>${data.length}</span></h3>
      <div class="sd-cards">${cards}</div>`
        : `<div class="sd-empty">${icons.barChart}<b>${t("stats.emptyTitle")}</b><span>${t("stats.emptyText")}</span></div>`
    }
  </div>`;
  host.querySelector<HTMLSelectElement>("#sdRange")?.addEventListener("change", (e) => {
    view.range = Number((e.target as HTMLSelectElement).value) as Range;
    renderDashboard(host, ctx, data);
  });
  host.querySelectorAll<HTMLElement>("[data-sd-note]").forEach((b) =>
    b.addEventListener("click", () => {
      view.note = b.dataset.sdNote!;
      renderNote(host, ctx, data, data.find((n) => n.rel === view.note)!);
    })
  );
}

function renderNote(host: HTMLElement, ctx: StatsViewCtx, data: NoteData[], n: NoteData) {
  const now = new Date();
  const k = kpis(n.log.entries, n.events, now);
  const weeks = weekTotals(k.counts, Math.min(view.range, 26), now);
  // per block: ticks in range, or value lines
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() - view.range * 7);
  const cutKey = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, "0")}-${String(cutoff.getDate()).padStart(2, "0")}`;
  const blocks = n.log.blocks
    .map((b) => {
      const label = b.title || KIND_LABEL[b.kind] || b.kind;
      if (VALUE_KINDS.has(b.kind)) {
        const days = Math.min(view.range * 7, 90);
        const series = [...valueSeries(n.events, b.key, days, now).entries()].slice(0, 6).map(([name, values], i) => ({ name, values, color: PALETTE[i % PALETTE.length] }));
        if (!series.length) return "";
        return `<section class="sd-panel"><h4>${escapeHtml(label)} <span>${escapeHtml(KIND_LABEL[b.kind] || "")} · ${t("stats.lastDays", { n: days })}</span></h4>
          ${lineSvg(series)}
          <div class="sd-legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${escapeHtml(s.name)}</span>`).join("")}</div></section>`;
      }
      const es = n.log.entries.filter((e) => e.b === b.key && e.date >= cutKey);
      const done = es.filter((e) => e.st === "done").length;
      const miss = es.filter((e) => e.st === "miss").length;
      if (!done && !miss) return "";
      const top = new Map<string, number>();
      es.filter((e) => e.st === "done").forEach((e) => top.set(e.x, (top.get(e.x) || 0) + 1));
      const items = [...top.entries()].sort((p, q) => q[1] - p[1]).slice(0, 6);
      const maxItem = Math.max(1, ...items.map((i) => i[1]));
      return `<section class="sd-panel"><h4>${escapeHtml(label)} <span>${escapeHtml(KIND_LABEL[b.kind] || "")}</span></h4>
        <div class="sd-block-num">${tn("stats.done", done).replace(String(done), `<b>${done}</b>`)}${miss ? ` · <span class="no">${tn("stats.missed", miss)}</span>` : ""}${done + miss ? ` · ${t("stats.percent", { n: Math.round((done / (done + miss)) * 100) })}` : ""}</div>
        <div class="sd-items">${items.map(([x, c]) => `<div class="sd-item"><span>${escapeHtml(x)}</span><i style="width:${(c / maxItem) * 100}%"></i><b>${c}</b></div>`).join("")}</div></section>`;
    })
    .join("");
  host.innerHTML = `<div class="sd-root">
    <div class="sd-head">
      <button type="button" class="sd-back" id="sdBack">${icons.arrowLeft}<span>${t("stats.allNotes")}</span></button>
      <div class="sd-title"><span>${escapeHtml(n.title)}</span><em>${escapeHtml(n.folder)}</em></div>
      <div class="sd-head-right">${rangeSelect()}<button type="button" class="btn" id="sdOpen">${icons.fileText} ${t("stats.openNote")}</button></div>
    </div>
    ${kpiHtml(k)}
    <div class="sd-grid">
      <section class="sd-panel wide"><h4>${t("stats.calendar")}</h4><div class="sd-scroll">${heatmapSvg(k.counts, Math.min(52, Math.max(view.range, 12)), ACCENT, now)}</div></section>
      <section class="sd-panel"><h4>${t("stats.weekly")}</h4>${weekBarsSvg(weeks, ACCENT)}</section>
      <section class="sd-panel"><h4>${t("stats.rhythm")}</h4>${histSvg(k.rh.weekday, wd(), "#2383e2", 64)}<div class="sd-sub">${t("stats.hour")}</div>${histSvg(k.rh.hour, Array.from({ length: 24 }, (_, i) => String(i)), "#6940a5", 56)}</section>
      ${blocks}
    </div>
    <h3 class="sd-h3">${t("stats.logTitle")}</h3>
    <div class="sd-log" id="sdLog"></div>
  </div>`;
  host.querySelector("#sdBack")?.addEventListener("click", () => {
    view.note = "";
    renderDashboard(host, ctx, data);
  });
  host.querySelector("#sdOpen")?.addEventListener("click", () => ctx.openNote(n.rel));
  host.querySelector<HTMLSelectElement>("#sdRange")?.addEventListener("change", (e) => {
    view.range = Number((e.target as HTMLSelectElement).value) as Range;
    renderNote(host, ctx, data, n);
  });
  const logHost = host.querySelector<HTMLElement>("#sdLog");
  if (logHost) {
    void api.readNote(n.rel).then((d) => mountDoneLog(logHost, { rel: n.rel, content: d.content }));
  }
}

