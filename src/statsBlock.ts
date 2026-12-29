/* ============================================================================
 * "İstatistik" block: a live chart of this note's history, for the whole note
 * or one block (habits, week plan, counter ...). Reads .lernkern/stats; stores
 * only its settings in the note.
 * ============================================================================ */
import { api } from "./api";
import { resolveBlockAccentColor } from "./colorStudio";
import { icons } from "./icons";
import { colorBtn, cycle, DEL_BTN, guardInput, simpleBlock, wireColor, wireVariant } from "./moreBlocks";
import { activeNoteInfo, buildLog, dayCounts, KIND_LABEL, parseBlocks, parseEvents, parseTasks, pendingFor, StatEvent, streaks, valueSeries, VALUE_KINDS, weekTotals } from "./stats";
import { heatmapSvg, lineSvg, weekBarsSvg } from "./statsCharts";
import { escapeAttr, escapeHtml } from "./visualBlocks";
import { t } from "./i18n";

const PALETTE = ["#2383e2", "#d9730d", "#6940a5", "#0f7b6c", "#e03e3e", "#dfab01"];

/** One read per note at a time; the block redraws often while you tick things. */
const cache = new Map<string, { at: number; text: Promise<string> }>();
function readEvents(rel: string): Promise<StatEvent[]> {
  let c = cache.get(rel);
  if (!c || Date.now() - c.at > 3000) {
    c = { at: Date.now(), text: api.readStatEvents(rel).catch(() => "") };
    cache.set(rel, c);
  }
  return c.text.then((t) => [...parseEvents(t), ...pendingFor(rel)]);
}

const RANGES = ["4", "12", "26"] as const;
const RANGE_LABEL = (): Record<string, string> => ({ "4": t("stb.w4"), "12": t("stb.w12"), "26": t("stb.m6") });

export const StatsBlock = simpleBlock({
  name: "statsBlock",
  marker: "data-stats",
  attrs: {
    title: ["data-title", () => t("stb.defTitle")],
    source: ["data-source", "note"],
    variant: ["data-variant", "bars"],
    range: ["data-range", "12"],
    color: ["data-color", "#0f7b6c"],
  },
  render(dom, attrs, patch) {
    const accent = resolveBlockAccentColor(String(attrs.color || ""), "#0f7b6c");
    const variant = String(attrs.variant || "bars");
    const [vLabel, vNext] = cycle(["bars", "heat", "cards", "line"], { bars: t("mblk.viewCols"), heat: t("stb.viewHeat"), cards: t("stb.viewSum"), line: t("stb.viewLine") }, variant);
    const range = RANGES.includes(String(attrs.range) as (typeof RANGES)[number]) ? String(attrs.range) : "12";
    const nextRange = RANGES[(RANGES.indexOf(range as (typeof RANGES)[number]) + 1) % RANGES.length];
    const source = String(attrs.source || "note");
    const info = activeNoteInfo();
    const blocks = info ? parseBlocks(info.content) : [];
    const hasTasks = info ? parseTasks(info.content).length > 0 : false;
    const srcName = (key: string) => {
      if (key === "note") return t("stb.wholeNote");
      if (key === "md") return t("stats.tasks");
      const b = blocks.find((x) => x.key === key);
      return b ? b.title || KIND_LABEL[b.kind] || b.kind : t("stb.deleted");
    };
    dom.className = `viz-block viz-stats stb-${variant}`;
    dom.style.setProperty("--blk-accent", accent);
    dom.innerHTML = `
      <div class="stb-head">
        <input class="stb-title" value="${escapeAttr(String(attrs.title || ""))}" placeholder="${t("mblk.title")}" />
        <span class="stb-src" title="${t("stb.source")}">${icons.barChart}${escapeHtml(srcName(source))} · ${RANGE_LABEL()[range]}</span>
      </div>
      <div class="stb-body"><div class="stb-wait">${t("common.loading")}</div></div>
      <div class="vb-tools">
        <select class="blk-tool-select" data-stb-src title="${t("stb.srcTip")}">
          <option value="note" ${source === "note" ? "selected" : ""}>${t("stb.srcNote")}</option>
          ${hasTasks ? `<option value="md" ${source === "md" ? "selected" : ""}>${t("stats.tasks")}</option>` : ""}
          ${blocks.map((b) => `<option value="${escapeAttr(b.key)}" ${source === b.key ? "selected" : ""}>${escapeHtml(b.title || KIND_LABEL[b.kind] || b.kind)} · ${escapeHtml(KIND_LABEL[b.kind] || "")}</option>`).join("")}
        </select>
        <button type="button" class="blk-tool-pill" data-var>${vLabel}</button>
        <button type="button" class="blk-tool-pill" data-stb-range>${RANGE_LABEL()[range]}</button>
        ${colorBtn(accent)}${DEL_BTN}
      </div>`;
    guardInput(dom.querySelector(".stb-title")!, (v) => patch({ title: v }));
    dom.querySelector<HTMLSelectElement>("[data-stb-src]")?.addEventListener("change", (e) => patch({ source: (e.target as HTMLSelectElement).value }));
    dom.querySelector("[data-stb-range]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      patch({ range: nextRange });
    });
    wireVariant(dom, vNext, patch);
    wireColor(dom, t("stb.statColor"), accent, patch);

    const body = dom.querySelector<HTMLElement>(".stb-body")!;
    let seq = 0;
    const draw = async () => {
      const my = ++seq;
      const cur = activeNoteInfo();
      if (!cur) {
        body.innerHTML = `<div class="stb-wait">${t("stb.openNote")}</div>`;
        return;
      }
      const events = await readEvents(cur.rel);
      if (my !== seq || !dom.isConnected) return;
      const log = buildLog(events, cur.content);
      const entries = source === "note" ? log.entries : log.entries.filter((e) => e.b === source);
      const weeks = Number(range);
      const counts = dayCounts(entries);
      const srcBlock = blocks.find((b) => b.key === source);
      const now = new Date();
      if (variant === "line" || (srcBlock && VALUE_KINDS.has(srcBlock.kind) && variant !== "cards")) {
        const days = Math.min(weeks * 7, 90);
        let series: { name: string; values: (number | null)[]; color: string }[];
        if (srcBlock && VALUE_KINDS.has(srcBlock.kind)) {
          series = [...valueSeries(events, source, days, now).entries()].slice(0, 6).map(([name, values], i) => ({ name, values, color: PALETTE[i % PALETTE.length] }));
        } else {
          const values: (number | null)[] = [];
          for (let i = days - 1; i >= 0; i--) {
            const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
            const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
            values.push(counts.get(key)?.done ?? 0);
          }
          series = [{ name: t("doneLog.done"), values, color: accent }];
        }
        body.innerHTML = series.length && series.some((s) => s.values.some((v) => v !== null && v !== 0))
          ? `${lineSvg(series, 120)}${series.length > 1 ? `<div class="stb-legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${escapeHtml(s.name)}</span>`).join("")}</div>` : ""}`
          : empty();
        return;
      }
      if (!entries.length) {
        body.innerHTML = empty();
        return;
      }
      if (variant === "heat") {
        body.innerHTML = `<div class="stb-scroll">${heatmapSvg(counts, Math.max(weeks, 8), accent, now)}</div>`;
      } else if (variant === "cards") {
        const cut = new Date(now);
        cut.setDate(cut.getDate() - weeks * 7);
        const inRange = entries.filter((e) => new Date(`${e.date}T12:00:00`) >= cut);
        const done = inRange.filter((e) => e.st === "done").length;
        const miss = inRange.filter((e) => e.st === "miss").length;
        const wk = weekTotals(counts, 1, now)[0].done;
        const { current, best } = streaks(counts, now);
        const top = new Map<string, number>();
        inRange.filter((e) => e.st === "done").forEach((e) => top.set(e.x, (top.get(e.x) || 0) + 1));
        const items = [...top.entries()].sort((p, q) => q[1] - p[1]).slice(0, 5);
        const max = Math.max(1, ...items.map((i) => i[1]));
        body.innerHTML = `<div class="stb-kpis">
            <div><b>${wk}</b><span>${t("stats.thisWeek")}</span></div>
            <div><b>${done}</b><span>${RANGE_LABEL()[range]}</span></div>
            <div><b>${done + miss ? t("stats.percent", { n: Math.round((done / (done + miss)) * 100) }) : "—"}</b><span>${t("stb.completion")}</span></div>
            <div><b>${current}</b><span>${t("stb.streak", { best })}</span></div>
          </div>
          ${items.length ? `<div class="stb-items">${items.map(([x, c]) => `<div><span>${escapeHtml(x)}</span><i style="width:${(c / max) * 100}%"></i><b>${c}</b></div>`).join("")}</div>` : ""}`;
      } else {
        body.innerHTML = weekBarsSvg(weekTotals(counts, Math.min(weeks, 26), now), accent, 130);
      }
    };
    const empty = () => `<div class="stb-wait">${source === "note" ? t("stb.emptyNote") : t("stb.emptyItem")}</div>`;
    void draw();
    let timer: number | undefined;
    const onChange = (e: Event) => {
      const rel = (e as CustomEvent<{ rel: string }>).detail?.rel;
      if (rel && rel !== activeNoteInfo()?.rel) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void draw(), 700);
    };
    window.addEventListener("lk-stats-changed", onChange);
    return () => {
      window.removeEventListener("lk-stats-changed", onChange);
      window.clearTimeout(timer);
    };
  },
});
