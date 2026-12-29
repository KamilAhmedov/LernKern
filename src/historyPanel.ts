/* ============================================================================
 * "Yaptıklarım": what was done (and not done) in a note, week by week.
 * Lives in the right panel; a block's "Geçmiş" button opens it filtered to that block.
 * ============================================================================ */
import { api } from "./api";
import { icons } from "./icons";
import { buildLog, isoWeek, KIND_LABEL, LogEntry, parseEvents, pendingFor, weekMonday } from "./stats";
import { escapeHtml } from "./visualBlocks";
import { fmtDate, t, tn } from "./i18n";
import { foldCase } from "./textFold";

type Status = "all" | "done" | "miss";
type Range = "4w" | "3m" | "all";

interface PanelState {
  bid: string;
  status: Status;
  range: Range;
  q: string;
  open: Set<string>;
}

const states = new Map<string, PanelState>();
function stateFor(rel: string): PanelState {
  let s = states.get(rel);
  if (!s) {
    s = { bid: "", status: "all", range: "3m", q: "", open: new Set() };
    states.set(rel, s);
  }
  return s;
}

/** Filters the panel of a note to one block (from the block's "Geçmiş" button). */
export function focusBlockHistory(rel: string, bid: string) {
  stateFor(rel).bid = bid;
}

export interface DoneLogOpts {
  rel: string;
  content: string;
  onReveal?: (bid: string) => void;
}

const fmtDay = (key: string) => fmtDate(new Date(`${key}T12:00:00`), { weekday: "long", day: "numeric", month: "long" });
const fmtShort = (d: Date) => fmtDate(d, { day: "numeric", month: "short" });

function weekTitle(week: string, now: Date): string {
  const cur = isoWeek(now);
  const prev = new Date(now);
  prev.setDate(prev.getDate() - 7);
  const num = Number(week.slice(6));
  const kw = escapeHtml(t("stats.kw", { n: num }));
  if (week === cur) return `${t("doneLog.thisWeek")} <span class="dl-kw">${kw}</span>`;
  if (week === isoWeek(prev)) return `${t("doneLog.lastWeek")} <span class="dl-kw">${kw}</span>`;
  const mon = weekMonday(week);
  const sun = new Date(mon);
  sun.setDate(sun.getDate() + 6);
  return `${kw} <span class="dl-kw">${fmtShort(mon)} – ${fmtShort(sun)}${mon.getFullYear() !== now.getFullYear() ? ` ${mon.getFullYear()}` : ""}</span>`;
}

let renderSeq = 0;

export async function mountDoneLog(host: HTMLElement, opts: DoneLogOpts): Promise<void> {
  const seq = ++renderSeq;
  const st = stateFor(opts.rel);
  let text = "";
  try {
    text = await api.readStatEvents(opts.rel);
  } catch {
    text = "";
  }
  if (seq !== renderSeq || !host.isConnected) return;
  const now = new Date();
  const log = buildLog([...parseEvents(text), ...pendingFor(opts.rel)], opts.content, now);
  const blockName = new Map(log.blocks.map((b) => [b.key, b.title || KIND_LABEL[b.kind] || b.kind]));
  if (st.bid && !blockName.has(st.bid)) st.bid = "";

  const cutoff = new Date(now);
  if (st.range === "4w") cutoff.setDate(cutoff.getDate() - 28);
  else if (st.range === "3m") cutoff.setMonth(cutoff.getMonth() - 3);
  const cutKey = st.range === "all" ? "" : `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, "0")}-${String(cutoff.getDate()).padStart(2, "0")}`;
  const q = foldCase(st.q.trim());
  const list = log.entries.filter(
    (e) =>
      (!st.bid || e.b === st.bid) &&
      (st.status === "all" || e.st === st.status) &&
      (!cutKey || e.date >= cutKey) &&
      (!q || foldCase(e.x).includes(q) || foldCase((e.note || "")).includes(q))
  );

  const weeks = new Map<string, LogEntry[]>();
  for (const e of list) {
    const w = isoWeek(new Date(`${e.date}T12:00:00`));
    weeks.set(w, [...(weeks.get(w) || []), e]);
  }
  // habit summaries of weeks that have no other entries in the filter still count
  const weekKeys = [...weeks.keys()].sort().reverse();
  if (!st.open.size && weekKeys.length) weekKeys.slice(0, 2).forEach((w) => st.open.add(w));

  const totalDone = list.filter((e) => e.st === "done").length;
  const totalMiss = list.filter((e) => e.st === "miss").length;
  const blockOpts = log.blocks
    .filter((b) => b.key === "md" || log.entries.some((e) => e.b === b.key) || b.title)
    .map((b) => `<option value="${escapeHtml(b.key)}" ${b.key === st.bid ? "selected" : ""}>${escapeHtml(blockName.get(b.key) || "")}${b.title && b.kind !== "task" ? ` · ${escapeHtml(KIND_LABEL[b.kind] || "")}` : ""}</option>`)
    .join("");

  const row = (e: LogEntry) => {
    const icon = e.st === "done" ? icons.check : e.st === "miss" ? "×" : "•";
    const src = blockName.get(e.b) || KIND_LABEL[e.k] || "";
    const meta = [st.bid ? "" : src, e.time || "", e.st === "miss" ? t("doneLog.missed") : ""].filter(Boolean).join(" · ");
    return `<div class="dl-row ${e.st}">
      <span class="dl-ic">${icon}</span>
      <span class="dl-x">${escapeHtml(e.x)}${e.note ? ` <span class="dl-note">${escapeHtml(e.note)}</span>` : ""}</span>
      <span class="dl-meta" ${e.b !== "md" ? `data-reveal="${escapeHtml(e.b)}" title="${escapeHtml(t("doneLog.goTo"))}"` : ""}>${escapeHtml(meta)}</span>
    </div>`;
  };

  const weekHtml = weekKeys
    .map((w) => {
      const items = weeks.get(w)!;
      const done = items.filter((e) => e.st === "done").length;
      const miss = items.filter((e) => e.st === "miss").length;
      const open = st.open.has(w);
      const habitChips: string[] = [];
      for (const [b, habits] of log.habitWeeks.get(w) || []) {
        if (st.bid && b !== st.bid) continue;
        for (const [name, n] of habits) habitChips.push(`<span class="dl-chip" title="${escapeHtml(blockName.get(b) || "")}">${escapeHtml(name)} <b>${n}/7</b></span>`);
      }
      const days = new Map<string, LogEntry[]>();
      items.forEach((e) => days.set(e.date, [...(days.get(e.date) || []), e]));
      return `<section class="dl-week ${open ? "open" : ""}">
        <button type="button" class="dl-week-head" data-week="${w}">
          <span class="dl-caret"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 6 15 12 9 18"></polyline></svg></span>
          <span class="dl-week-title">${weekTitle(w, now)}</span>
          <span class="dl-week-count">${done ? `<span class="ok">${tn("stats.done", done)}</span>` : ""}${done && miss ? " · " : ""}${miss ? `<span class="no">${tn("stats.missed", miss)}</span>` : ""}${!done && !miss ? tn("doneLog.records", items.length) : ""}</span>
        </button>
        ${
          open
            ? `${habitChips.length ? `<div class="dl-chips">${habitChips.join("")}</div>` : ""}
               ${[...days.entries()].map(([d, es]) => `<div class="dl-day"><div class="dl-day-head">${escapeHtml(fmtDay(d))}</div>${es.map(row).join("")}</div>`).join("")}`
            : ""
        }
      </section>`;
    })
    .join("");

  host.innerHTML = `
    <div class="dl-root">
      <div class="dl-head">
        <div class="dl-title">${icons.check}<span>${t("doneLog.title")}</span></div>
        <div class="dl-sum">${tn("stats.done", totalDone)}${totalMiss ? ` · ${tn("stats.missed", totalMiss)}` : ""}</div>
      </div>
      <div class="dl-filters">
        <select class="dl-sel" data-f="bid"><option value="">${t("doneLog.allItems")}</option>${blockOpts}</select>
        <div class="dl-seg" role="group">
          ${(["all", "done", "miss"] as Status[]).map((s) => `<button type="button" data-status="${s}" class="${st.status === s ? "on" : ""}">${t(s === "all" ? "doneLog.all" : s === "done" ? "doneLog.done" : "doneLog.miss")}</button>`).join("")}
        </div>
        <div class="dl-row2">
          <input class="dl-q" placeholder="${escapeHtml(t("doneLog.search"))}" value="${escapeHtml(st.q)}" />
          <select class="dl-sel small" data-f="range">
            <option value="4w" ${st.range === "4w" ? "selected" : ""}>${t("doneLog.last4w")}</option>
            <option value="3m" ${st.range === "3m" ? "selected" : ""}>${t("doneLog.last3m")}</option>
            <option value="all" ${st.range === "all" ? "selected" : ""}>${t("doneLog.all")}</option>
          </select>
        </div>
      </div>
      <div class="dl-list">
        ${
          weekHtml ||
          `<div class="dl-empty">${
            log.entries.length
              ? escapeHtml(t("doneLog.noMatch"))
              : `${escapeHtml(t("doneLog.empty"))}<br/>${escapeHtml(t("doneLog.emptyHint"))}`
          }</div>`
        }
      </div>
    </div>`;

  const rerender = () => void mountDoneLog(host, opts);
  host.querySelector<HTMLSelectElement>('[data-f="bid"]')?.addEventListener("change", (e) => {
    st.bid = (e.target as HTMLSelectElement).value;
    rerender();
  });
  host.querySelector<HTMLSelectElement>('[data-f="range"]')?.addEventListener("change", (e) => {
    st.range = (e.target as HTMLSelectElement).value as Range;
    rerender();
  });
  host.querySelectorAll<HTMLElement>("[data-status]").forEach((b) =>
    b.addEventListener("click", () => {
      st.status = b.dataset.status as Status;
      rerender();
    })
  );
  const qIn = host.querySelector<HTMLInputElement>(".dl-q");
  let qTimer: number | undefined;
  qIn?.addEventListener("input", () => {
    window.clearTimeout(qTimer);
    qTimer = window.setTimeout(() => {
      st.q = qIn.value;
      void mountDoneLog(host, opts).then(() => {
        const again = host.querySelector<HTMLInputElement>(".dl-q");
        again?.focus();
        again?.setSelectionRange(again.value.length, again.value.length);
      });
    }, 200);
  });
  host.querySelectorAll<HTMLElement>("[data-week]").forEach((b) =>
    b.addEventListener("click", () => {
      const w = b.dataset.week!;
      if (st.open.has(w)) st.open.delete(w);
      else st.open.add(w);
      rerender();
    })
  );
  host.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el) => el.addEventListener("click", () => opts.onReveal?.(el.dataset.reveal!)));
}
