/* Small SVG charts for the statistics view and the statistics block. */
import { fmtDate, monthShort, t, tn, weekdayShort } from "./i18n";
import { DayCount, dayKey, mondayOf } from "./stats";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

/** Calendar heat map: one column per week, Monday on top. */
export function heatmapSvg(counts: Map<string, DayCount>, weeks: number, color: string, now = new Date()): string {
  const cell = 11;
  const gap = 3;
  const top = 14;
  const left = 22;
  const mon = mondayOf(now);
  mon.setDate(mon.getDate() - (weeks - 1) * 7);
  const max = Math.max(1, ...[...counts.values()].map((c) => c.done));
  let cells = "";
  let labels = "";
  let lastMonth = -1;
  const today = dayKey(now);
  for (let w = 0; w < weeks; w++) {
    for (let d = 0; d < 7; d++) {
      const day = new Date(mon);
      day.setDate(day.getDate() + w * 7 + d);
      const key = dayKey(day);
      if (key > today) continue;
      const c = counts.get(key);
      const x = left + w * (cell + gap);
      const y = top + d * (cell + gap);
      const level = c?.done ? 0.25 + 0.75 * (c.done / max) : 0;
      const fill = level ? `fill="${color}" fill-opacity="${level.toFixed(2)}"` : `class="hm-empty"`;
      const missRing = c?.miss ? ` stroke="var(--danger, #e03e3e)" stroke-width="1.2" stroke-opacity=".7"` : "";
      const tip = `${fmtDate(day, { day: "numeric", month: "long", weekday: "short" })}: ${tn("stats.done", c?.done || 0)}${c?.miss ? `, ${tn("stats.missed", c.miss)}` : ""}`;
      cells += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" ${fill}${missRing}><title>${esc(tip)}</title></rect>`;
      if (d === 0 && day.getMonth() !== lastMonth) {
        lastMonth = day.getMonth();
        labels += `<text x="${x}" y="9" class="hm-label">${esc(monthShort(lastMonth))}</text>`;
      }
    }
  }
  const dayLabels = [0, 2, 4].map((d) => `<text x="0" y="${top + d * (cell + gap) + 9}" class="hm-label">${esc(weekdayShort(d))}</text>`).join("");
  const width = left + weeks * (cell + gap);
  const height = top + 7 * (cell + gap);
  return `<svg class="st-heat" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(t("stats.heatAria"))}">${labels}${dayLabels}${cells}</svg>`;
}

/** Done (up) and missed (stacked, red) bars per week. */
export function weekBarsSvg(data: { week: string; done: number; miss: number }[], color: string, height = 120): string {
  const w = 22;
  const gap = 8;
  const left = 4;
  const bottom = 18;
  const max = Math.max(1, ...data.map((d) => d.done + d.miss));
  const inner = height - bottom - 12;
  const bars = data
    .map((d, i) => {
      const x = left + i * (w + gap);
      const hd = (d.done / max) * inner;
      const hm = (d.miss / max) * inner;
      const base = height - bottom;
      const kw = Number(d.week.slice(6));
      return `<g><title>${esc(t("stats.kw", { n: kw }))}: ${tn("stats.done", d.done)}${d.miss ? `, ${tn("stats.missed", d.miss)}` : ""}</title>
        <rect x="${x}" y="${base - hd}" width="${w}" height="${Math.max(hd, d.done ? 2 : 0)}" rx="3" fill="${color}"/>
        ${d.miss ? `<rect x="${x}" y="${base - hd - hm - 2}" width="${w}" height="${hm}" rx="3" fill="var(--danger, #e03e3e)" fill-opacity=".55"/>` : ""}
        ${d.done ? `<text x="${x + w / 2}" y="${base - hd - hm - (d.miss ? 6 : 4)}" class="wb-num">${d.done}</text>` : ""}
        <text x="${x + w / 2}" y="${height - 4}" class="wb-label">${kw}</text></g>`;
    })
    .join("");
  const width = left + data.length * (w + gap);
  return `<svg class="st-bars" viewBox="0 0 ${width} ${height}" width="100%" height="${height}" preserveAspectRatio="xMinYMid meet">${bars}</svg>`;
}

/** Simple bars for a histogram (weekday, hour). */
export function histSvg(values: number[], labels: string[], color: string, height = 70): string {
  const n = values.length;
  const w = n > 12 ? 9 : 22;
  const gap = n > 12 ? 3 : 6;
  const max = Math.max(1, ...values);
  const base = height - 14;
  const best = values.indexOf(Math.max(...values));
  const bars = values
    .map((v, i) => {
      const h = (v / max) * (base - 4);
      const x = i * (w + gap);
      return `<g><title>${esc(labels[i] || String(i))}: ${v}</title><rect x="${x}" y="${base - h}" width="${w}" height="${Math.max(h, v ? 2 : 0)}" rx="2" fill="${color}" fill-opacity="${i === best && v ? 1 : 0.45}"/>
        ${labels[i] && (n <= 12 || i % 3 === 0) ? `<text x="${x + w / 2}" y="${height - 2}" class="wb-label">${esc(labels[i])}</text>` : ""}</g>`;
    })
    .join("");
  const width = n * (w + gap);
  return `<svg class="st-hist" viewBox="0 0 ${width} ${height}" width="100%" height="${height}" preserveAspectRatio="xMinYMid meet">${bars}</svg>`;
}

/** Line of daily values (gaps where nothing was recorded). */
export function lineSvg(series: { name: string; values: (number | null)[]; color: string }[], height = 110): string {
  const days = Math.max(...series.map((s) => s.values.length), 2);
  const width = 300;
  const pad = 6;
  const all = series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  const max = Math.max(1, ...all);
  const min = Math.min(0, ...all);
  const x = (i: number) => pad + (i / (days - 1)) * (width - pad * 2);
  const y = (v: number) => height - 14 - ((v - min) / (max - min || 1)) * (height - 26);
  const paths = series
    .map((s) => {
      let d = "";
      let dots = "";
      s.values.forEach((v, i) => {
        if (v === null) return;
        d += `${d && s.values[i - 1] !== null ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)} `;
        dots += `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="2.2" fill="${s.color}"><title>${esc(s.name)}: ${v}</title></circle>`;
      });
      return `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>${dots}`;
    })
    .join("");
  return `<svg class="st-line" viewBox="0 0 ${width} ${height}" width="100%" height="${height}" preserveAspectRatio="none">
    <line x1="${pad}" x2="${width - pad}" y1="${height - 14}" y2="${height - 14}" class="ln-axis"/>
    <text x="${pad}" y="${height - 2}" class="wb-label" text-anchor="start">${esc(t("stats.daysAgo", { n: days }))}</text>
    <text x="${width - pad}" y="${height - 2}" class="wb-label" text-anchor="end">${esc(t("stats.today"))}</text>
    ${paths}</svg>`;
}

/** Tiny sparkline bars (note cards). */
export function sparkBars(values: number[], color: string): string {
  const max = Math.max(1, ...values);
  return `<svg class="st-spark" viewBox="0 0 ${values.length * 7} 24" width="${values.length * 7}" height="24">${values
    .map((v, i) => `<rect x="${i * 7}" y="${24 - (v / max) * 22 - (v ? 2 : 0)}" width="5" height="${(v / max) * 22 + (v ? 2 : 1)}" rx="1.5" fill="${color}" fill-opacity="${v ? 0.85 : 0.2}"/>`)
    .join("")}</svg>`;
}
