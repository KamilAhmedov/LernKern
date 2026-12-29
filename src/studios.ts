/* Workspace views of the activity rail: gallery, timeline and knowledge graph (v0.11). */
import { api, GlobalGraph, NoteDetail, NoteMeta, titleKey } from "./api";
import { resolveImageSrc } from "./attachments";
import { icons } from "./icons";
import { COVERS } from "./pageDesigner";
import { mountDesktopSelect, openDesktopPrompt } from "./ui";
import { compareText, fmtDate, getLang, monthShort, t, tn } from "./i18n";
import { foldCase } from "./textFold";

/* ---------------- shared helpers ---------------- */
const esc = (t: string) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** "12 Ara" / "12. Dez." in the chosen language; the year only when it is not this year */
const shortDay = (d: Date) => fmtDate(d, { day: "numeric", month: "short", ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) });
const longDay = (d: Date) => fmtDate(d, { day: "numeric", month: "long", ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) });
const weekdayOf = (d: Date, style: "long" | "short") => fmtDate(d, { weekday: style });
const monthYear = (d: Date) => fmtDate(d, { month: "long", year: "numeric" });
const DAY_MS = 86_400_000;

function hue(s: string): number {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % 360;
}
/** Folder colour, readable in both themes. */
export const folderColor = (folder: string) => `hsl(${hue(folder)} 58% 48%)`;
/** "" is a note straight in the notes folder */
const folderLabel = (folder: string) => (folder ? folder.replace(/_/g, " ") : t("sidebar.noFolder"));

/** "05.12.2026 14:30" (backend mtime format) → Date */
function parseStamp(s: string): Date | null {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/.exec(s || "");
  if (!m) return null;
  return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4] || 0), Number(m[5] || 0));
}
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const dayDiff = (d: Date) => Math.round((startOfDay(d).getTime() - startOfDay(new Date()).getTime()) / DAY_MS);
const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function ago(d: Date | null): string {
  if (!d) return "";
  const min = Math.round((Date.now() - d.getTime()) / 60000);
  if (min < 1) return t("studio.justNow");
  if (min < 60) return t("wx.minAgo", { n: min });
  const diff = dayDiff(d);
  if (diff === 0) return t("wx.hoursAgo", { n: Math.floor(min / 60) });
  if (diff === -1) return t("studio.yesterdayLow");
  if (diff > -7) return t("stats.daysAgo", { n: -diff });
  return shortDay(d);
}

function dayTitle(d: Date): string {
  const diff = dayDiff(d);
  const base = longDay(d);
  if (diff === 0) return `${t("common.today")} · ${base}`;
  if (diff === -1) return `${t("pomo.yesterday")} · ${base}`;
  if (diff === 1) return `${t("tblk.tomorrow")} · ${base}`;
  return `${base} · ${weekdayOf(d, "long")}`;
}

function untilLabel(d: Date): string {
  const diff = dayDiff(d);
  if (diff === 0) return t("common.today");
  if (diff === 1) return t("tblk.tomorrow");
  if (diff === -1) return t("pomo.yesterday");
  return diff > 0 ? tn("studio.daysLeft", diff) : t("stats.daysAgo", { n: -diff });
}

function decodeAttr(s: string): string {
  return s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}
function attrsOf(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/data-([a-z-]+)="([^"]*)"/g)) out[m[1]] = decodeAttr(m[2]);
  return out;
}

/** The first picture in a note (an <img> or a markdown image) */
function firstImage(content: string): string {
  const m = /<img[^>]*\ssrc="([^"]+)"/i.exec(content) || /!\[[^\]]*\]\(([^)\s]+)\)/.exec(content);
  return m ? decodeAttr(m[1]) : "";
}

/** Plain-text one-liner for previews */
function plain(s: string): string {
  return s
    .replace(/<[^>]*>/g, " ")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/[*_`~=]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Readable preview text from the note body (no headings, blocks, tables, tag lines). */
export function noteSnippet(content: string, max = 180): string {
  const out: string[] = [];
  let fence = false;
  for (const line of content.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) { fence = !fence; continue; }
    const t = line.trim();
    if (fence || !t || /^[#<|>]/.test(t)) continue;
    const p = plain(t.replace(/^[-*]\s+(\[[ xX]\]\s+)?|^\d+\.\s+/, ""))
      .replace(/(?:^|\s)#[\wçğıöşüäß-]+/gi, " ")
      .replace(/(\s*·\s*)+$/, "")
      .trim();
    if (p) out.push(p);
    if (out.join(" ").length > max) break;
  }
  const text = out.join(" ").replace(/\s+/g, " ").replace(/\s+([.,;:!?])/g, "$1");
  return text.length > max ? text.slice(0, max - 1).trimEnd() + "…" : text;
}

const BANNER_PRESETS = [["#2383e2", "#9065b0"], ["#0f7b6c", "#2383e2"], ["#d9730d", "#e03e3e"], ["#9065b0", "#e255a1"], ["#37352f", "#6b6b6b"], ["#dfab01", "#d9730d"], ["#0ea5e9", "#22d3ee"], ["#16a34a", "#84cc16"], ["#be123c", "#f97316"], ["#4338ca", "#0ea5e9"], ["#0f172a", "#334155"], ["#c026d3", "#7c3aed"]]; // same as moreBlocks
/** The colours of the note's first banner block, as a cover gradient */
function bannerCover(content: string): string {
  const m = /<div\s+data-banner="true"[^>]*>/.exec(content);
  if (!m) return "";
  const a = attrsOf(m[0]);
  if (a.color && /^#[0-9a-f]{3,8}$/i.test(a.color)) return `linear-gradient(120deg, ${a.color}, color-mix(in srgb, ${a.color} 55%, #000))`;
  const [c1, c2] = BANNER_PRESETS[Math.abs(Number(a.preset) || 0) % BANNER_PRESETS.length];
  return `linear-gradient(120deg, ${c1}, ${c2})`;
}

/** Title and subtitle of the note's first banner block (placeholders left as they are count as empty). */
export function bannerText(content: string): { title: string; subtitle: string } {
  const m = /<div\s+data-banner="true"[^>]*>/.exec(content);
  if (!m) return { title: "", subtitle: "" };
  const a = attrsOf(m[0]);
  const title = (a.title ?? "").trim();
  const subtitle = (a.subtitle ?? "").trim();
  const blankTitle = ["Yeni bölüm", "Neuer Abschnitt", "New section"], blankSub = ["Kısa bir açıklama yaz", "Schreib eine kurze Beschreibung", "Write a short description"];
  return { title: blankTitle.includes(title) ? "" : title, subtitle: blankSub.includes(subtitle) ? "" : subtitle };
}

function loadPrefs<T extends object>(key: string, def: T): T {
  try {
    return { ...def, ...JSON.parse(localStorage.getItem(key) || "{}") };
  } catch {
    return { ...def };
  }
}
const savePrefs = (key: string, v: object) => {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch { /* quota */ }
};

const taskStats = (content: string) => {
  const total = (content.match(/^\s*[-*]\s+\[[ xX]\]/gm) || []).length;
  const done = (content.match(/^\s*[-*]\s+\[[xX]\]/gm) || []).length;
  return { total, done };
};

function backlinkCounts(notes: NoteMeta[]): Map<string, number> {
  const byTitle = new Map(notes.map((n) => [titleKey(n.title), n.rel_path]));
  const counts = new Map<string, number>();
  for (const n of notes)
    for (const l of new Set(n.links.map(titleKey))) {
      const t = byTitle.get(l);
      if (t && t !== n.rel_path) counts.set(t, (counts.get(t) || 0) + 1);
    }
  return counts;
}

function hydrateImages(root: HTMLElement) {
  root.querySelectorAll<HTMLImageElement>("img[data-src]").forEach((img) => {
    const src = img.dataset.src!;
    img.removeAttribute("data-src");
    resolveImageSrc(src).then((url) => {
      if (url) img.src = url;
      else img.closest(".gx-cover, .tx-thumb")?.classList.add("no-img");
    });
    img.addEventListener("error", () => img.closest(".gx-cover, .tx-thumb")?.classList.add("no-img"));
  });
}

function folderChips(notes: NoteMeta[], active: string, attr: string): string {
  const folders = new Map<string, number>();
  notes.forEach((n) => folders.set(n.folder, (folders.get(n.folder) || 0) + 1));
  return `<button type="button" class="stx-chip ${active ? "" : "on"}" ${attr}="">${t("storage.fAll")} <b>${notes.length}</b></button>${[...folders.entries()]
    .sort((a, b) => compareText(a[0], b[0]))
    .map(
      ([f, c]) =>
        `<button type="button" class="stx-chip ${active === f ? "on" : ""}" ${attr}="${esc(f)}"><i style="background:${folderColor(f)}"></i>${esc(folderLabel(f))} <b>${c}</b></button>`
    )
    .join("")}`;
}

/* ===================== GALLERY ===================== */
interface GalleryPrefs {
  q: string;
  folder: string;
  tag: string;
  sort: "updated" | "title" | "words" | "links";
  size: "s" | "m" | "l";
  group: boolean;
  covers: boolean;
}
const GAL_KEY = "lernkern_gallery_prefs";

export async function mountGalleryStudio(container: HTMLElement, notes: NoteMeta[], onOpenNote: (relPath: string) => void) {
  container.innerHTML = `<div class="studio-wrap"><div class="stx-loading">${t("studio.galLoading")}</div></div>`;
  const prefs = loadPrefs<GalleryPrefs>(GAL_KEY, { q: "", folder: "", tag: "", sort: "updated", size: "m", group: false, covers: true });
  const [details, designs] = await Promise.all([
    Promise.all(notes.map((n) => api.readNote(n.rel_path).catch(() => null))),
    Promise.all(notes.map((n) => api.readNoteDesign(n.rel_path).catch(() => "{}"))),
  ]);
  const backlinks = backlinkCounts(notes);
  type Card = { meta: NoteMeta; content: string; name: string; band: string; snippet: string; image: string; cover: string; date: Date | null; links: number; back: number; tasks: { total: number; done: number } };
  const cards: Card[] = notes.map((meta, i) => {
    const content = (details[i] as NoteDetail | null)?.content || "";
    let cover = "";
    try {
      const key = JSON.parse(designs[i] || "{}").cover as keyof typeof COVERS;
      if (key && key !== "none" && COVERS[key]) cover = COVERS[key].css;
    } catch { /* no design */ }
    if (!cover) cover = bannerCover(content);
    // A banner counts as a heading: with no "# " title it names the card, otherwise it is shown under the name
    const bn = bannerText(content);
    const hasH1 = /^#\s+\S/m.test(content);
    const name = !hasH1 && bn.title ? bn.title : meta.title;
    const band = bn.title && foldCase(bn.title) !== foldCase(name) ? bn.title : "";
    const body = noteSnippet(content, 200);
    return {
      meta,
      content,
      name,
      band,
      snippet: bn.subtitle ? (body ? `${bn.subtitle} · ${body}` : bn.subtitle).slice(0, 220) : body,
      image: firstImage(content),
      cover,
      date: parseStamp(meta.updated_at),
      links: new Set(meta.links).size,
      back: backlinks.get(meta.rel_path) || 0,
      tasks: taskStats(content),
    };
  });
  const tagCounts = new Map<string, number>();
  notes.forEach((n) => n.tags.forEach((t) => tagCounts.set(t, (tagCounts.get(t) || 0) + 1)));
  const topTags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1] || compareText(a[0], b[0])).slice(0, 14);

  container.innerHTML = `
    <div class="studio-wrap gx-wrap">
      <div class="studio-toolbar">
        <div class="toolbar-group">
          ${icons.gallery}<strong class="stx-title">${t("studio.gallery")}</strong>
          <span class="stx-hint">${t("studio.galHint")}</span>
        </div>
        <div class="toolbar-group">
          <label class="stx-search">${icons.search}<input type="text" placeholder="${t("studio.galSearch")}" value="${esc(prefs.q)}" spellcheck="false" /></label>
          <div id="gxSort" class="compact"></div>
          <div class="stx-seg" title="${t("studio.cardSize")}">
            ${(["s", "m", "l"] as const).map((s) => `<button type="button" data-gx-size="${s}" class="${prefs.size === s ? "on" : ""}">${{ s: "S", m: "M", l: "L" }[s]}</button>`).join("")}
          </div>
          <button type="button" class="fmt-btn ${prefs.group ? "active-tool" : ""}" data-gx-group title="${t("studio.groupTip")}">${icons.folder} ${t("studio.group")}</button>
          <button type="button" class="fmt-btn ${prefs.covers ? "active-tool" : ""}" data-gx-covers title="${t("studio.coversTip")}">${icons.image} ${t("studio.cover")}</button>
        </div>
      </div>
      <div class="stx-filters">
        <div class="stx-chips" data-gx-folders></div>
        ${topTags.length ? `<div class="stx-chips stx-tags">${icons.tag}${topTags.map(([t, c]) => `<button type="button" class="stx-chip tag ${prefs.tag === t ? "on" : ""}" data-gx-tag="${esc(t)}">${esc(t)} <b>${c}</b></button>`).join("")}</div>` : ""}
      </div>
      <div class="gx-scroll"><div class="gx-body"></div></div>
    </div>`;

  const body = container.querySelector<HTMLElement>(".gx-body")!;
  const persist = () => savePrefs(GAL_KEY, prefs);

  const cardHtml = (c: Card) => {
    const { meta } = c;
    const pct = c.tasks.total ? Math.round((c.tasks.done / c.tasks.total) * 100) : 0;
    const coverBg = c.cover || `linear-gradient(135deg, hsl(${hue(meta.folder)} 55% 46%), hsl(${(hue(meta.folder) + 40) % 360} 60% 62%))`;
    const showImg = prefs.covers && c.image;
    return `<article class="gx-card" data-gx-open="${esc(meta.rel_path)}" tabindex="0">
      ${
        prefs.covers
          ? `<div class="gx-cover ${showImg ? "has-img" : ""}" style="background:${esc(coverBg)}">
              ${showImg ? `<img alt="" data-src="${esc(c.image)}" />` : `<span class="gx-initial">${esc([...c.name.trim()][0] || "?")}</span>`}
              <span class="gx-folder"><i style="background:${folderColor(meta.folder)}"></i>${esc(folderLabel(meta.folder))}</span>
              ${meta.pinned ? `<span class="gx-pin" title="${t("studio.pinned")}">${icons.pin}</span>` : ""}
            </div>`
          : ""
      }
      <div class="gx-info">
        <div class="gx-name">${esc(c.name)}</div>
        ${c.band ? `<div class="gx-band" title="${t("studio.band")}"><span>${esc(c.band)}</span></div>` : ""}
        ${prefs.size !== "s" ? `<div class="gx-snip">${esc(c.snippet || t("studio.emptyNote"))}</div>` : ""}
        ${meta.tags.length && prefs.size !== "s" ? `<div class="gx-tags">${meta.tags.slice(0, 3).map((t) => `<span>${esc(t)}</span>`).join("")}${meta.tags.length > 3 ? `<span>+${meta.tags.length - 3}</span>` : ""}</div>` : ""}
        ${
          c.tasks.total
            ? `<div class="gx-prog" title="${t("studio.tasksDone", { done: c.tasks.done, total: c.tasks.total })}"><div class="gx-bar"><i style="width:${pct}%"></i></div><span>${c.tasks.done}/${c.tasks.total}</span></div>`
            : ""
        }
        <div class="gx-foot">
          <span title="${t("studio.lastEdit", { d: esc(meta.updated_at) })}">${icons.clock}${esc(ago(c.date) || meta.updated_at)}</span>
          ${c.links ? `<span title="${tn("studio.linksFrom", c.links)}">${icons.link}${c.links}</span>` : ""}
          ${c.back ? `<span title="${tn("studio.backlinks", c.back)}">${icons.arrowLeft}${c.back}</span>` : ""}
          <span title="${t("studio.wordCount")}">${meta.word_count} ${t("studio.wordsShort")}</span>
        </div>
      </div>
    </article>`;
  };

  const renderBody = () => {
    const q = foldCase(prefs.q.trim());
    let list = cards.filter(
      (c) =>
        (!prefs.folder || c.meta.folder === prefs.folder) &&
        (!prefs.tag || c.meta.tags.includes(prefs.tag)) &&
        (!q || foldCase(`${c.meta.title} ${c.meta.snippet} ${c.meta.tags.join(" ")} ${c.content}`).includes(q))
    );
    const by = {
      updated: (a: Card, b: Card) => (b.date?.getTime() || 0) - (a.date?.getTime() || 0),
      title: (a: Card, b: Card) => compareText(a.meta.title, b.meta.title),
      words: (a: Card, b: Card) => b.meta.word_count - a.meta.word_count,
      links: (a: Card, b: Card) => b.links + b.back - (a.links + a.back),
    }[prefs.sort];
    list = [...list].sort((a, b) => Number(b.meta.pinned) - Number(a.meta.pinned) || by(a, b));
    const grid = (items: Card[]) => `<div class="gx-grid size-${prefs.size} ${prefs.covers ? "" : "no-covers"}">${items.map(cardHtml).join("")}</div>`;
    if (!list.length) {
      body.innerHTML = `<div class="stx-empty">${icons.search}<b>${t("studio.noMatch")}</b><span>${t("studio.clearHint")}</span><button type="button" class="btn" data-gx-reset>${t("studio.clearFilters")}</button></div>`;
    } else if (prefs.group) {
      const groups = new Map<string, Card[]>();
      list.forEach((c) => groups.set(c.meta.folder, [...(groups.get(c.meta.folder) || []), c]));
      body.innerHTML = [...groups.entries()]
        .sort((a, b) => compareText(a[0], b[0]))
        .map(([f, items]) => `<section class="gx-group"><h3><i style="background:${folderColor(f)}"></i>${esc(folderLabel(f))}<span>${items.length}</span></h3>${grid(items)}</section>`)
        .join("");
    } else {
      body.innerHTML = grid(list);
    }
    container.querySelector<HTMLElement>("[data-gx-folders]")!.innerHTML = folderChips(notes, prefs.folder, "data-gx-folder");
    hydrateImages(body);
  };

  mountDesktopSelect(
    container.querySelector<HTMLElement>("#gxSort")!,
    [
      { value: "updated", label: t("studio.sUpdated") },
      { value: "title", label: t("studio.sTitle") },
      { value: "words", label: t("studio.sWords") },
      { value: "links", label: t("studio.sLinks") },
    ],
    prefs.sort,
    (v) => { prefs.sort = v as GalleryPrefs["sort"]; persist(); renderBody(); }
  );
  const search = container.querySelector<HTMLInputElement>(".stx-search input")!;
  search.addEventListener("input", () => { prefs.q = search.value; persist(); renderBody(); });
  search.addEventListener("keydown", (e) => { if (e.key === "Escape") { search.value = ""; prefs.q = ""; persist(); renderBody(); } });

  container.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    const folderBtn = t.closest<HTMLElement>("[data-gx-folder]");
    if (folderBtn) { prefs.folder = folderBtn.dataset.gxFolder || ""; persist(); renderBody(); return; }
    const tagBtn = t.closest<HTMLElement>("[data-gx-tag]");
    if (tagBtn) {
      prefs.tag = prefs.tag === tagBtn.dataset.gxTag ? "" : tagBtn.dataset.gxTag!;
      container.querySelectorAll("[data-gx-tag]").forEach((b) => b.classList.toggle("on", (b as HTMLElement).dataset.gxTag === prefs.tag));
      persist(); renderBody(); return;
    }
    const sizeBtn = t.closest<HTMLElement>("[data-gx-size]");
    if (sizeBtn) {
      prefs.size = sizeBtn.dataset.gxSize as GalleryPrefs["size"];
      container.querySelectorAll("[data-gx-size]").forEach((b) => b.classList.toggle("on", b === sizeBtn));
      persist(); renderBody(); return;
    }
    if (t.closest("[data-gx-group]")) { prefs.group = !prefs.group; t.closest("[data-gx-group]")!.classList.toggle("active-tool", prefs.group); persist(); renderBody(); return; }
    if (t.closest("[data-gx-covers]")) { prefs.covers = !prefs.covers; t.closest("[data-gx-covers]")!.classList.toggle("active-tool", prefs.covers); persist(); renderBody(); return; }
    if (t.closest("[data-gx-reset]")) {
      Object.assign(prefs, { q: "", folder: "", tag: "" });
      search.value = "";
      container.querySelectorAll("[data-gx-tag]").forEach((b) => b.classList.remove("on"));
      persist(); renderBody(); return;
    }
    const card = t.closest<HTMLElement>("[data-gx-open]");
    if (card) onOpenNote(card.dataset.gxOpen!);
  });
  container.addEventListener("keydown", (e) => {
    const card = (e.target as HTMLElement).closest<HTMLElement>("[data-gx-open]");
    if (card && e.key === "Enter") onOpenNote(card.dataset.gxOpen!);
  });
  renderBody();
}

/* ===================== TIMELINE ===================== */
interface DatedItem {
  date: Date;
  title: string;
  detail: string;
  kind: "countdown" | "event" | "task" | "mention";
  done: boolean;
  note: NoteMeta;
  line?: number;
}
const KIND_ORDER: Record<DatedItem["kind"], number> = { countdown: 0, event: 1, task: 2, mention: 3 };
const KIND_LABEL = (): Record<DatedItem["kind"], string> => ({ countdown: t("studio.kCountdown"), event: t("studio.kEvent"), task: t("mblk.task"), mention: t("studio.kMention") });

function parseDateText(s: string): { date: Date; match: string } | null {
  const iso = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(s);
  if (iso) {
    const d = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    if (!isNaN(d.getTime()) && d.getMonth() === Number(iso[2]) - 1) return { date: d, match: iso[0] };
  }
  const de = /\b(\d{1,2})\.(\d{1,2})\.(\d{4})\b/.exec(s);
  if (de) {
    const d = new Date(Number(de[3]), Number(de[2]) - 1, Number(de[1]));
    if (!isNaN(d.getTime()) && d.getMonth() === Number(de[2]) - 1) return { date: d, match: de[0] };
  }
  return null;
}

/** Every date written in a note: countdown and timeline blocks, dated tasks and dated lines. */
export function extractDatedItems(note: NoteMeta, content: string): DatedItem[] {
  const out: DatedItem[] = [];
  for (const m of content.matchAll(/<div\s+data-countdown="true"[^>]*>/g)) {
    const a = attrsOf(m[0]);
    const p = parseDateText(a.date || "");
    if (p) out.push({ date: p.date, title: a.title || t("studio.kCountdown"), detail: "", kind: "countdown", done: false, note });
  }
  for (const m of content.matchAll(/<div\s+data-timeline="true"[^>]*>/g)) {
    const a = attrsOf(m[0]);
    try {
      const events = JSON.parse(a.events || "[]") as Array<{ date?: string; title?: string; text?: string; done?: boolean }>;
      for (const ev of events) {
        const p = parseDateText(String(ev.date || ""));
        if (p) out.push({ date: p.date, title: String(ev.title || t("studio.event")), detail: [a.title, ev.text].filter(Boolean).join(" · "), kind: "event", done: !!ev.done, note });
      }
    } catch { /* broken JSON */ }
  }
  for (const m of content.matchAll(/<div\s+data-calendar="true"[^>]*>/g)) {
    const a = attrsOf(m[0]);
    try {
      const events = JSON.parse(a.events || "[]") as Array<{ d?: string; t?: string }>;
      for (const ev of events) {
        const p = parseDateText(String(ev.d || ""));
        if (p && ev.t) out.push({ date: p.date, title: String(ev.t), detail: t("stats.calendar"), kind: "event", done: false, note });
      }
    } catch { /* broken JSON */ }
  }
  let fence = false;
  content.split("\n").forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    if (fence || /^\s*</.test(line) || /^\s*#/.test(line)) return;
    const p = parseDateText(line);
    if (!p) return;
    const task = /^\s*[-*]\s+\[([ xX])\]\s+(.*)$/.exec(line);
    const text = plain((task ? task[2] : line.replace(/^\s*([-*>|]|\d+\.)\s*/, "")).replace(p.match, "").replace(/\(\s*\)|\[\s*\]/g, "").replace(/\|/g, " · "))
      .replace(/^[\s·:–-]+|[\s·:–-]+$/g, "");
    if (!text) return;
    out.push({
      date: p.date,
      title: text.length > 110 ? text.slice(0, 108) + "…" : text,
      detail: "",
      kind: task ? "task" : "mention",
      done: task ? task[1].toLowerCase() === "x" : false,
      note,
      line: task ? i : undefined,
    });
  });
  // the same date written twice in one note (a countdown and a timeline event, say) is listed once
  const seen = new Set<string>();
  return out.filter((it) => {
    const key = `${dayKey(it.date)}|${foldCase(it.title).replace(/\s+/g, " ")}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

interface TimelinePrefs { mode: "agenda" | "activity"; folder: string; range: "7" | "30" | "all"; q: string; past: boolean }
const TL_KEY = "lernkern_timeline_prefs";

export async function mountTimelineStudio(
  container: HTMLElement,
  notes: NoteMeta[],
  onOpenNote: (relPath: string) => void,
  onChanged?: () => Promise<void>
) {
  container.innerHTML = `<div class="studio-wrap"><div class="stx-loading">${t("studio.tlLoading")}</div></div>`;
  const prefs = loadPrefs<TimelinePrefs>(TL_KEY, { mode: "agenda", folder: "", range: "30", q: "", past: false });
  const details = await Promise.all(notes.map((n) => api.readNote(n.rel_path).catch(() => null)));
  const contents = new Map(notes.map((n, i) => [n.rel_path, (details[i] as NoteDetail | null)?.content || ""]));
  const dated = notes.flatMap((n) => extractDatedItems(n, contents.get(n.rel_path) || ""));
  const persist = () => savePrefs(TL_KEY, prefs);

  container.innerHTML = `
    <div class="studio-wrap tx-wrap">
      <div class="studio-toolbar">
        <div class="toolbar-group">
          ${icons.timeline}<strong class="stx-title">${t("studio.timeline")}</strong>
          <div class="stx-seg tx-modes">
            <button type="button" data-tx-mode="agenda" class="${prefs.mode === "agenda" ? "on" : ""}">${icons.calendar} ${t("studio.dates")}</button>
            <button type="button" data-tx-mode="activity" class="${prefs.mode === "activity" ? "on" : ""}">${icons.history} ${t("studio.flow")}</button>
          </div>
          <span class="stx-hint" data-tx-hint></span>
        </div>
        <div class="toolbar-group">
          <label class="stx-search">${icons.search}<input type="text" placeholder="${t("studio.search")}" value="${esc(prefs.q)}" spellcheck="false" /></label>
          <div class="stx-seg" data-tx-ranges></div>
        </div>
      </div>
      <div class="stx-filters"><div class="stx-chips" data-tx-folders></div></div>
      <div class="tx-scroll"><div class="tx-body"></div></div>
    </div>`;
  const body = container.querySelector<HTMLElement>(".tx-body")!;

  const itemHtml = (it: DatedItem) => {
    const diff = dayDiff(it.date);
    const state = it.done ? "done" : diff < 0 ? (it.kind === "task" || it.kind === "event" ? "late" : "past") : diff === 0 ? "today" : "";
    return `<div class="tx-item ${state}">
      <div class="tx-date"><b>${it.date.getDate()}</b><span>${monthShort(it.date.getMonth())}</span><em>${weekdayOf(it.date, "short")}</em></div>
      <div class="tx-main">
        <div class="tx-row">
          ${it.kind === "task" && it.line !== undefined ? `<button type="button" class="tx-check ${it.done ? "on" : ""}" data-tx-toggle="${esc(it.note.rel_path)}:${it.line}" title="${t("studio.markDone")}">${it.done ? icons.check : ""}</button>` : `<span class="tx-kind k-${it.kind}">${{ countdown: icons.clock, event: icons.timeline, task: icons.checkSquare, mention: icons.calendar }[it.kind]}</span>`}
          <span class="tx-name">${esc(it.title)}</span>
          <span class="tx-when">${it.done ? t("studio.done") : untilLabel(it.date)}</span>
        </div>
        <div class="tx-meta">
          <span class="tx-badge">${KIND_LABEL()[it.kind]}</span>
          ${it.detail ? `<span class="tx-detail">${esc(it.detail)}</span>` : ""}
          <button type="button" class="tx-src" data-tx-open="${esc(it.note.rel_path)}"><i style="background:${folderColor(it.note.folder)}"></i>${esc(it.note.title)}</button>
        </div>
      </div>
    </div>`;
  };

  const renderAgenda = (q: string) => {
    const list = dated
      .filter((it) => (!prefs.folder || it.note.folder === prefs.folder) && (!q || foldCase(`${it.title} ${it.detail} ${it.note.title}`).includes(q)))
      .sort((a, b) => a.date.getTime() - b.date.getTime() || KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || compareText(a.title, b.title));
    const limit = prefs.range === "all" ? Infinity : Number(prefs.range);
    const late = list.filter((it) => dayDiff(it.date) < 0 && !it.done && (it.kind === "task" || it.kind === "event"));
    const past = list.filter((it) => dayDiff(it.date) < 0 && !late.includes(it));
    const upcoming = list.filter((it) => dayDiff(it.date) >= 0 && dayDiff(it.date) <= limit);
    const later = list.filter((it) => dayDiff(it.date) > limit);
    const next = upcoming.find((it) => !it.done);
    const buckets: Array<[string, DatedItem[]]> = [];
    const lateTitle = t("studio.overdue");
    if (late.length) buckets.push([lateTitle, late]);
    const byBucket = new Map<string, DatedItem[]>();
    for (const it of upcoming) {
      const d = dayDiff(it.date);
      const key = d === 0 ? t("common.today") : d <= 7 ? t("studio.next7") : monthYear(it.date);
      byBucket.set(key, [...(byBucket.get(key) || []), it]);
    }
    buckets.push(...byBucket.entries());
    const head = `<div class="tx-summary">
        <div class="tx-stat"><b>${upcoming.filter((i) => !i.done).length}</b><span>${t("studio.upcoming")}</span></div>
        <div class="tx-stat ${late.length ? "warn" : ""}"><b>${late.length}</b><span>${t("studio.overdueLow")}</span></div>
        <div class="tx-stat"><b>${new Set(list.map((i) => i.note.rel_path)).size}</b><span>${t("studio.notLow")}</span></div>
        ${next ? `<div class="tx-next"><span>${t("studio.nextUp")}</span><b>${esc(next.title)}</b><em>${untilLabel(next.date)} · ${fmtDate(next.date, { day: "numeric", month: "long" })}</em></div>` : ""}
      </div>`;
    if (!list.length) {
      body.innerHTML = `${head}<div class="stx-empty">${icons.calendar}<b>${t("studio.noDates")}</b><span>${t("studio.noDatesHint")} <code>${t("studio.noDatesEx")}</code></span></div>`;
      return;
    }
    body.innerHTML = `${head}
      ${buckets.map(([title, items]) => `<section class="tx-bucket ${title === lateTitle ? "late" : ""}"><h3>${esc(title)}<span>${items.length}</span></h3>${items.map(itemHtml).join("")}</section>`).join("")}
      ${later.length ? `<section class="tx-bucket muted"><h3>${t("studio.later")}<span>${later.length}</span></h3>${later.map(itemHtml).join("")}</section>` : ""}
      ${!upcoming.length && !late.length && !later.length ? `<div class="stx-empty small">${t("studio.noneInRange")}</div>` : ""}
      ${past.length ? `<button type="button" class="tx-past-toggle" data-tx-past>${prefs.past ? t("studio.hidePast") : t("studio.showPast", { n: past.length })}</button>
        ${prefs.past ? `<section class="tx-bucket muted">${[...past].reverse().map(itemHtml).join("")}</section>` : ""}` : ""}`;
  };

  const renderActivity = (q: string) => {
    const limit = prefs.range === "all" ? Infinity : Number(prefs.range);
    const items = notes
      .map((n) => ({ n, d: parseStamp(n.updated_at) }))
      .filter(({ n, d }) => (!prefs.folder || n.folder === prefs.folder) && (!q || foldCase(`${n.title} ${n.snippet} ${n.tags.join(" ")}`).includes(q)) && (!d || -dayDiff(d) < limit))
      .sort((a, b) => (b.d?.getTime() || 0) - (a.d?.getTime() || 0));
    // last 14 days activity bars
    const counts = new Map<string, number>();
    notes.forEach((n) => { const d = parseStamp(n.updated_at); if (d) counts.set(dayKey(d), (counts.get(dayKey(d)) || 0) + 1); });
    const now14 = new Date();
    const days = Array.from({ length: 14 }, (_, i) => new Date(now14.getFullYear(), now14.getMonth(), now14.getDate() - (13 - i), 12));
    const max = Math.max(1, ...days.map((d) => counts.get(dayKey(d)) || 0));
    const spark = `<div class="tx-spark" title="${t("studio.sparkTip")}">${days
      .map((d) => { const c = counts.get(dayKey(d)) || 0; return `<i style="height:${c ? 18 + (c / max) * 82 : 6}%" class="${c ? "" : "zero"} ${dayDiff(d) === 0 ? "today" : ""}" title="${shortDay(d)}: ${tn("studio.notesN", c)}"></i>`; })
      .join("")}</div>`;
    const week = notes.filter((n) => { const d = parseStamp(n.updated_at); return d && -dayDiff(d) < 7; }).length;
    const head = `<div class="tx-summary"><div class="tx-stat"><b>${week}</b><span>${t("studio.editedWeek")}</span></div><div class="tx-stat"><b>${notes.length}</b><span>${t("studio.totalNotes")}</span></div>${spark}</div>`;
    if (!items.length) {
      body.innerHTML = `${head}<div class="stx-empty small">${t("studio.noEdits")}</div>`;
      return;
    }
    const groups = new Map<string, typeof items>();
    items.forEach((it) => { const k = it.d ? dayKey(it.d) : "?"; groups.set(k, [...(groups.get(k) || []), it]); });
    body.innerHTML = `${head}${[...groups.entries()]
      .map(([, list]) => {
        const d = list[0].d;
        return `<section class="tx-day"><h3>${d ? esc(dayTitle(d)) : t("studio.unknownDate")}<span>${list.length}</span></h3><div class="tx-rail">${list
          .map(({ n, d: nd }) => {
            const image = firstImage(contents.get(n.rel_path) || "");
            const tasks = taskStats(contents.get(n.rel_path) || "");
            return `<div class="tx-note" data-tx-open="${esc(n.rel_path)}" tabindex="0">
              <span class="tx-dot" style="background:${folderColor(n.folder)}"></span>
              <div class="tx-note-main">
                <div class="tx-row"><span class="tx-time">${nd ? `${pad(nd.getHours())}:${pad(nd.getMinutes())}` : ""}</span><span class="tx-name">${esc(n.title)}</span></div>
                <div class="tx-snip">${esc(noteSnippet(contents.get(n.rel_path) || "", 200) || t("studio.emptyNote"))}</div>
                <div class="tx-meta">
                  <span class="tx-badge"><i style="background:${folderColor(n.folder)}"></i>${esc(folderLabel(n.folder))}</span>
                  ${n.tags.slice(0, 3).map((t) => `<span class="tx-tag">${esc(t)}</span>`).join("")}
                  ${tasks.total ? `<span class="tx-tag">${icons.checkSquare}${tasks.done}/${tasks.total}</span>` : ""}
                  <span class="tx-tag">${tn("studio.words", n.word_count)}</span>
                </div>
              </div>
              ${image ? `<div class="tx-thumb"><img alt="" data-src="${esc(image)}" /></div>` : ""}
            </div>`;
          })
          .join("")}</div></section>`;
      })
      .join("")}`;
    hydrateImages(body);
  };

  const render = () => {
    const q = foldCase(prefs.q.trim());
    container.querySelector<HTMLElement>("[data-tx-hint]")!.textContent =
      prefs.mode === "agenda" ? t("studio.agendaHint") : t("studio.flowHint");
    container.querySelector<HTMLElement>("[data-tx-ranges]")!.innerHTML = (["7", "30", "all"] as const)
      .map((r) => `<button type="button" data-tx-range="${r}" class="${prefs.range === r ? "on" : ""}">${r === "all" ? t("storage.fAll") : tn("studio.daysN", Number(r))}</button>`)
      .join("");
    container.querySelector<HTMLElement>("[data-tx-folders]")!.innerHTML = folderChips(notes, prefs.folder, "data-tx-folder");
    if (prefs.mode === "agenda") renderAgenda(q);
    else renderActivity(q);
  };

  const search = container.querySelector<HTMLInputElement>(".stx-search input")!;
  search.addEventListener("input", () => { prefs.q = search.value; persist(); render(); });
  container.addEventListener("click", async (e) => {
    const t = e.target as HTMLElement;
    const mode = t.closest<HTMLElement>("[data-tx-mode]");
    if (mode) {
      prefs.mode = mode.dataset.txMode as TimelinePrefs["mode"];
      container.querySelectorAll("[data-tx-mode]").forEach((b) => b.classList.toggle("on", b === mode));
      persist(); render(); return;
    }
    const range = t.closest<HTMLElement>("[data-tx-range]");
    if (range) { prefs.range = range.dataset.txRange as TimelinePrefs["range"]; persist(); render(); return; }
    const folder = t.closest<HTMLElement>("[data-tx-folder]");
    if (folder) { prefs.folder = folder.dataset.txFolder || ""; persist(); render(); return; }
    if (t.closest("[data-tx-past]")) { prefs.past = !prefs.past; persist(); render(); return; }
    const toggle = t.closest<HTMLElement>("[data-tx-toggle]");
    if (toggle) {
      const raw = toggle.dataset.txToggle!;
      const cut = raw.lastIndexOf(":");
      const rel = raw.slice(0, cut);
      const line = Number(raw.slice(cut + 1));
      const fresh = await api.readNote(rel);
      const lines = fresh.content.split("\n");
      const m = /^(\s*[-*]\s+\[)([ xX])(\].*)$/.exec(lines[line] || "");
      if (!m) return;
      lines[line] = `${m[1]}${m[2] === " " ? "x" : " "}${m[3]}`;
      await api.saveNote(rel, lines.join("\n"));
      contents.set(rel, lines.join("\n"));
      const note = notes.find((n) => n.rel_path === rel)!;
      const rest = dated.filter((d) => d.note.rel_path !== rel);
      dated.length = 0;
      dated.push(...rest, ...extractDatedItems(note, lines.join("\n")));
      await onChanged?.();
      render();
      return;
    }
    const open = t.closest<HTMLElement>("[data-tx-open]");
    if (open) onOpenNote(open.dataset.txOpen!);
  });
  container.addEventListener("keydown", (e) => {
    const n = (e.target as HTMLElement).closest<HTMLElement>(".tx-note[data-tx-open]");
    if (n && e.key === "Enter") onOpenNote(n.dataset.txOpen!);
  });
  render();
}

/* ===================== KNOWLEDGE GRAPH ===================== */
interface GraphPrefs { tags: boolean; orphans: boolean; labels: boolean; hidden: string[] }
const GR_KEY = "lernkern_graph_prefs";
type GNode = { id: string; title: string; folder: string; kind: "note" | "tag"; x: number; y: number; vx: number; vy: number; deg: number; fixed?: boolean };

function layout(nodes: GNode[], edges: Array<[number, number]>, seed: number) {
  const n = nodes.length;
  if (!n) return;
  let s = seed || 1;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const folders = [...new Set(nodes.map((x) => x.folder))];
  nodes.forEach((node) => {
    const fi = folders.indexOf(node.folder);
    const a = (fi / Math.max(1, folders.length)) * Math.PI * 2;
    node.x = Math.cos(a) * 160 + (rnd() - 0.5) * 160;
    node.y = Math.sin(a) * 160 + (rnd() - 0.5) * 160;
  });
  const k = Math.max(90, Math.min(150, Math.sqrt((900 * 650) / n) * 0.36));
  const iters = n > 250 ? 160 : 320;
  let temp = 60;
  for (let it = 0; it < iters; it++) {
    const dx = new Float64Array(n);
    const dy = new Float64Array(n);
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        let ex = nodes[i].x - nodes[j].x;
        let ey = nodes[i].y - nodes[j].y;
        let d2 = ex * ex + ey * ey;
        if (d2 < 0.01) { ex = rnd() - 0.5; ey = rnd() - 0.5; d2 = 0.5; }
        const f = (k * k) / d2;
        dx[i] += ex * f; dy[i] += ey * f; dx[j] -= ex * f; dy[j] -= ey * f;
      }
    for (const [a, b] of edges) {
      const ex = nodes[a].x - nodes[b].x;
      const ey = nodes[a].y - nodes[b].y;
      const d = Math.sqrt(ex * ex + ey * ey) || 0.1;
      const f = d / k;
      dx[a] -= ex * f; dy[a] -= ey * f; dx[b] += ex * f; dy[b] += ey * f;
    }
    for (let i = 0; i < n; i++) {
      // gravity keeps unlinked notes in a ring around the linked cluster instead of drifting away
      const g = nodes[i].deg ? 0.09 : 0.16;
      dx[i] -= nodes[i].x * g * k * 0.05;
      dy[i] -= nodes[i].y * g * k * 0.05;
      const d = Math.sqrt(dx[i] * dx[i] + dy[i] * dy[i]) || 1;
      nodes[i].x += (dx[i] / d) * Math.min(d, temp);
      nodes[i].y += (dy[i] / d) * Math.min(d, temp);
    }
    temp = Math.max(1.5, temp * 0.97);
  }
}

export function mountGraphStudio(
  container: HTMLElement,
  graph: GlobalGraph,
  notes: NoteMeta[],
  activeRelPath: string | null,
  onOpenNote: (relPath: string) => void
) {
  const prefs = loadPrefs<GraphPrefs>(GR_KEY, { tags: false, orphans: true, labels: true, hidden: [] });
  const persist = () => savePrefs(GR_KEY, prefs);
  const metaById = new Map(notes.map((n) => [n.rel_path, n]));
  const allFolders = [...new Set(graph.nodes.map((n) => n.folder))].sort(compareText);
  let seed = 7;
  let selected: string | null = null;
  let view = { x: 0, y: 0, k: 1 };
  let nodes: GNode[] = [];
  let edges: Array<[number, number]> = [];
  let query = "";

  const build = () => {
    const hidden = new Set(prefs.hidden);
    const noteNodes = graph.nodes.filter((n) => !hidden.has(n.folder));
    const idx = new Map<string, number>();
    nodes = noteNodes.map((n, i) => (idx.set(n.id, i), { id: n.id, title: n.title, folder: n.folder, kind: "note" as const, x: 0, y: 0, vx: 0, vy: 0, deg: 0 }));
    const seen = new Set<string>();
    edges = [];
    for (const e of graph.edges) {
      const a = idx.get(e.from);
      const b = idx.get(e.to);
      if (a === undefined || b === undefined || a === b) continue;
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push([a, b]);
    }
    if (prefs.tags) {
      const tagIdx = new Map<string, number>();
      noteNodes.forEach((n) => {
        for (const t of metaById.get(n.id)?.tags || []) {
          if (!tagIdx.has(t)) { tagIdx.set(t, nodes.length); nodes.push({ id: "tag:" + t, title: t, folder: "#", kind: "tag", x: 0, y: 0, vx: 0, vy: 0, deg: 0 }); }
          edges.push([idx.get(n.id)!, tagIdx.get(t)!]);
        }
      });
    }
    edges.forEach(([a, b]) => { nodes[a].deg++; nodes[b].deg++; });
    if (!prefs.orphans) {
      const keep = nodes.map((n) => n.deg > 0);
      const remap = new Map<number, number>();
      const next: GNode[] = [];
      nodes.forEach((n, i) => { if (keep[i]) { remap.set(i, next.length); next.push(n); } });
      edges = edges.map(([a, b]) => [remap.get(a)!, remap.get(b)!] as [number, number]);
      nodes = next;
    }
    layout(nodes, edges, seed);
  };

  const radius = (n: GNode) => (n.kind === "tag" ? 4.5 : 6 + Math.min(12, Math.sqrt(n.deg) * 3.2));
  const color = (n: GNode) => (n.kind === "tag" ? "var(--text-muted)" : folderColor(n.folder));

  container.innerHTML = `
    <div class="studio-wrap grx-wrap">
      <div class="studio-toolbar">
        <div class="toolbar-group">
          ${icons.graph}<strong class="stx-title">${esc(t("graph.title"))}</strong>
          <span class="stx-hint">${esc(t("graph.hint"))}</span>
        </div>
        <div class="toolbar-group">
          <label class="stx-search">${icons.search}<input type="text" placeholder="${esc(t("graph.find"))}" spellcheck="false" /></label>
          <button type="button" class="fmt-btn ${prefs.tags ? "active-tool" : ""}" data-gr-opt="tags" title="${esc(t("graph.tagsTip"))}">${icons.tag} ${esc(t("graph.tags"))}</button>
          <button type="button" class="fmt-btn ${prefs.orphans ? "" : "active-tool"}" data-gr-opt="orphans" title="${esc(t("graph.linkedOnlyTip"))}">${icons.link} ${esc(t("graph.linkedOnly"))}</button>
          <button type="button" class="fmt-btn ${prefs.labels ? "active-tool" : ""}" data-gr-opt="labels" title="${esc(t("graph.labelsTip"))}">${icons.fileText} ${esc(t("graph.labels"))}</button>
          <div class="fmt-sep"></div>
          <button type="button" class="fmt-btn" data-gr-relayout title="${esc(t("graph.relayout"))}">${icons.rotateCw}</button>
          <button type="button" class="fmt-btn" data-gr-zoom="-1">−</button>
          <span class="stx-zoom" data-gr-zoomval>100%</span>
          <button type="button" class="fmt-btn" data-gr-zoom="1">+</button>
          <button type="button" class="fmt-btn" data-gr-fit title="${esc(t("graph.fit"))}">${icons.maximize}</button>
        </div>
      </div>
      <div class="grx-stage">
        <svg class="grx-svg"><g class="grx-world"><g class="grx-edges"></g><g class="grx-nodes"></g></g></svg>
        <div class="grx-legend"></div>
        <aside class="grx-panel" hidden></aside>
        <div class="grx-help">${esc(t("graph.help"))}</div>
      </div>
    </div>`;

  const stage = container.querySelector<HTMLElement>(".grx-stage")!;
  const svg = container.querySelector<SVGSVGElement>(".grx-svg")!;
  const world = container.querySelector<SVGGElement>(".grx-world")!;
  const edgeLayer = container.querySelector<SVGGElement>(".grx-edges")!;
  const nodeLayer = container.querySelector<SVGGElement>(".grx-nodes")!;
  const panel = container.querySelector<HTMLElement>(".grx-panel")!;

  const applyView = () => {
    world.setAttribute("transform", `translate(${view.x} ${view.y}) scale(${view.k})`);
    container.querySelector<HTMLElement>("[data-gr-zoomval]")!.textContent = `${Math.round(view.k * 100)}%`;
    svg.classList.toggle("far", view.k < 0.45);
    // labels keep the same size on screen at every zoom level
    svg.style.setProperty("--lbl", String(Math.max(0.75, Math.min(1.8, 1 / view.k))));
  };
  const fit = () => {
    const w = stage.clientWidth || 900;
    const h = stage.clientHeight || 600;
    if (!nodes.length) { view = { x: w / 2, y: h / 2, k: 1 }; applyView(); return; }
    const xs = nodes.map((n) => n.x);
    const ys = nodes.map((n) => n.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    // room for the labels left/right and for the legend at the bottom
    const k = Math.max(0.3, Math.min(1.4, Math.min((w - 220) / Math.max(1, x1 - x0), (h - 170) / Math.max(1, y1 - y0))));
    view = { k, x: w / 2 - ((x0 + x1) / 2) * k, y: (h - 60) / 2 - ((y0 + y1) / 2) * k };
    applyView();
  };

  const neighbors = (i: number) => {
    const s = new Set<number>([i]);
    edges.forEach(([a, b]) => { if (a === i) s.add(b); if (b === i) s.add(a); });
    return s;
  };

  const drawEdges = () => {
    edgeLayer.innerHTML = edges
      .map(([a, b], ei) => `<line data-e="${ei}" class="${nodes[a].kind === "tag" || nodes[b].kind === "tag" ? "tag" : ""}" x1="${nodes[a].x}" y1="${nodes[a].y}" x2="${nodes[b].x}" y2="${nodes[b].y}" />`)
      .join("");
  };
  const draw = () => {
    drawEdges();
    nodeLayer.innerHTML = nodes
      .map((n, i) => {
        const r = radius(n);
        const label = n.kind === "tag" ? n.title : n.title.length > 28 ? n.title.slice(0, 27) + "…" : n.title;
        return `<g class="grx-node ${n.kind} ${n.id === selected ? "sel" : ""} ${n.id === activeRelPath ? "active" : ""} ${prefs.labels || n.deg >= 3 || n.id === selected ? "lbl" : ""}" data-i="${i}" transform="translate(${n.x} ${n.y})">
          <circle r="${r + 5}" class="halo"></circle>
          <circle r="${r}" style="fill:${color(n)}"></circle>
          <text y="${r + 4}">${esc(label)}</text>
          <title>${esc(n.kind === "tag" ? t("graph.tagTip", { name: n.title }) : t("graph.nodeTip", { title: n.title, folder: folderLabel(n.folder), links: tn("graph.links", n.deg) }))}</title>
        </g>`;
      })
      .join("");
    highlight(null);
    renderLegend();
    renderPanel();
  };

  const highlight = (i: number | null) => {
    const sel = selected ? nodes.findIndex((n) => n.id === selected) : -1;
    const focus = i ?? (sel >= 0 ? sel : null);
    const q = foldCase(query.trim());
    const matches = new Set<number>();
    if (q) nodes.forEach((n, ni) => { if (foldCase(n.title).includes(q)) matches.add(ni); });
    const near = focus !== null ? neighbors(focus) : null;
    svg.classList.toggle("dim", near !== null || matches.size > 0);
    nodeLayer.querySelectorAll<SVGGElement>(".grx-node").forEach((g) => {
      const ni = Number(g.dataset.i);
      g.classList.toggle("near", (near?.has(ni) ?? false) || matches.has(ni));
      g.classList.toggle("match", matches.has(ni));
    });
    edgeLayer.querySelectorAll<SVGLineElement>("line").forEach((l) => {
      const [a, b] = edges[Number(l.dataset.e)];
      l.classList.toggle("near", focus !== null && (a === focus || b === focus));
    });
  };

  const renderLegend = () => {
    const legend = container.querySelector<HTMLElement>(".grx-legend")!;
    legend.innerHTML = `<b>${esc(t("graph.folders"))}</b>${allFolders
      .map((f) => `<button type="button" class="${prefs.hidden.includes(f) ? "off" : ""}" data-gr-folder="${esc(f)}" title="${esc(t("graph.toggle"))}"><i style="background:${folderColor(f)}"></i>${esc(folderLabel(f))}</button>`)
      .join("")}<span class="grx-count">${esc(tn("common.notes", nodes.filter((n) => n.kind === "note").length))} · ${esc(tn("graph.edges", edges.length))}</span>`;
  };

  const renderPanel = () => {
    const meta = selected ? metaById.get(selected) : undefined;
    const node = nodes.find((n) => n.id === selected);
    if (!node) { panel.hidden = true; return; }
    if (node.kind === "tag") {
      const tagged = notes.filter((n) => n.tags.includes(node.title));
      panel.hidden = false;
      panel.innerHTML = `<button type="button" class="grx-x" data-gr-close>${icons.close}</button>
        <div class="grx-p-kind">${icons.tag} ${esc(t("graph.tag"))}</div><h4>${esc(node.title)}</h4>
        <div class="grx-p-sec">${esc(tn("common.notes", tagged.length))}</div>${tagged.map((n) => `<button type="button" class="grx-p-link" data-gr-open="${esc(n.rel_path)}"><i style="background:${folderColor(n.folder)}"></i>${esc(n.title)}</button>`).join("")}`;
      return;
    }
    const titleOf = new Map(notes.map((n) => [titleKey(n.title), n]));
    const outs = [...new Set(meta?.links || [])].map((l) => titleOf.get(titleKey(l))).filter(Boolean) as NoteMeta[];
    const ins = notes.filter((n) => n.rel_path !== node.id && n.links.some((l) => titleKey(l) === titleKey(node.title)));
    const missing = [...new Set(meta?.links || [])].filter((l) => !titleOf.has(titleKey(l)));
    const link = (n: NoteMeta) => `<button type="button" class="grx-p-link" data-gr-open="${esc(n.rel_path)}" data-gr-focus="${esc(n.rel_path)}"><i style="background:${folderColor(n.folder)}"></i>${esc(n.title)}</button>`;
    panel.hidden = false;
    panel.innerHTML = `<button type="button" class="grx-x" data-gr-close title="${esc(t("common.close"))}">${icons.close}</button>
      <div class="grx-p-kind"><i style="background:${folderColor(node.folder)}"></i>${esc(folderLabel(node.folder))}</div>
      <h4>${esc(node.title)}</h4>
      ${meta?.snippet ? `<p>${esc(meta.snippet)}</p>` : ""}
      ${meta?.tags.length ? `<div class="grx-p-tags">${meta.tags.map((t) => `<span>${esc(t)}</span>`).join("")}</div>` : ""}
      <div class="grx-p-sec">${esc(t("graph.outgoing", { n: outs.length }))}</div>${outs.map(link).join("") || `<div class="grx-p-none">${esc(t("graph.none"))}</div>`}
      <div class="grx-p-sec">${esc(t("graph.incoming", { n: ins.length }))}</div>${ins.map(link).join("") || `<div class="grx-p-none">${esc(t("graph.none"))}</div>`}
      ${missing.length ? `<div class="grx-p-sec">${esc(t("graph.missing"))}</div>${missing.map((m) => `<div class="grx-p-none">[[${esc(m)}]]</div>`).join("")}` : ""}
      <button type="button" class="btn btn-primary grx-open" data-gr-open="${esc(node.id)}">${icons.fileText} ${esc(t("graph.open"))}</button>`;
  };

  const focusNode = (id: string) => {
    const n = nodes.find((x) => x.id === id);
    if (!n) return;
    selected = id;
    const w = stage.clientWidth || 900;
    const h = stage.clientHeight || 600;
    view.x = w / 2 - n.x * view.k - (panel.hidden ? 0 : 120);
    view.y = h / 2 - n.y * view.k;
    applyView();
    draw();
  };

  // ---- interaction: pan, zoom, drag nodes ----
  let drag: { kind: "pan" | "node"; i?: number; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null = null;
  svg.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    const g = (e.target as Element).closest<SVGGElement>(".grx-node");
    if (g) {
      const i = Number(g.dataset.i);
      drag = { kind: "node", i, sx: e.clientX, sy: e.clientY, ox: nodes[i].x, oy: nodes[i].y, moved: false };
    } else drag = { kind: "pan", sx: e.clientX, sy: e.clientY, ox: view.x, oy: view.y, moved: false };
    e.preventDefault();
  });
  const onMove = (e: MouseEvent) => {
    if (!drag) {
      const g = (e.target as Element)?.closest?.(".grx-node") as SVGGElement | null;
      if (svg.contains(e.target as Node)) highlight(g ? Number(g.dataset.i) : null);
      return;
    }
    const dx = e.clientX - drag.sx;
    const dy = e.clientY - drag.sy;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    if (drag.kind === "pan") { view.x = drag.ox + dx; view.y = drag.oy + dy; applyView(); return; }
    const n = nodes[drag.i!];
    n.x = drag.ox + dx / view.k;
    n.y = drag.oy + dy / view.k;
    nodeLayer.querySelector(`[data-i="${drag.i}"]`)?.setAttribute("transform", `translate(${n.x} ${n.y})`);
    edgeLayer.querySelectorAll<SVGLineElement>("line").forEach((l) => {
      const [a, b] = edges[Number(l.dataset.e)];
      if (a === drag!.i) { l.setAttribute("x1", String(n.x)); l.setAttribute("y1", String(n.y)); }
      if (b === drag!.i) { l.setAttribute("x2", String(n.x)); l.setAttribute("y2", String(n.y)); }
    });
  };
  const onUp = () => {
    if (drag && !drag.moved) {
      if (drag.kind === "node") { selected = nodes[drag.i!].id; draw(); }
      else if (selected) { selected = null; draw(); }
    }
    drag = null;
  };
  window.addEventListener("mousemove", onMove);
  window.addEventListener("mouseup", onUp);
  // the studio is rebuilt with innerHTML: drop the window listeners once the svg is gone
  const cleanup = new MutationObserver(() => {
    if (!document.body.contains(svg)) { window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp); cleanup.disconnect(); }
  });
  cleanup.observe(document.body, { childList: true, subtree: true });

  svg.addEventListener("dblclick", (e) => {
    const g = (e.target as Element).closest<SVGGElement>(".grx-node");
    if (g && nodes[Number(g.dataset.i)].kind === "note") onOpenNote(nodes[Number(g.dataset.i)].id);
  });
  svg.addEventListener("wheel", (e) => {
    e.preventDefault();
    const r = svg.getBoundingClientRect();
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    const k = Math.max(0.25, Math.min(3, view.k * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
    view.x = mx - ((mx - view.x) * k) / view.k;
    view.y = my - ((my - view.y) * k) / view.k;
    view.k = k;
    applyView();
  }, { passive: false });

  container.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    const opt = t.closest<HTMLElement>("[data-gr-opt]");
    if (opt) {
      const key = opt.dataset.grOpt as "tags" | "orphans" | "labels";
      prefs[key] = !prefs[key];
      opt.classList.toggle("active-tool", key === "orphans" ? !prefs.orphans : prefs[key]);
      persist();
      if (key !== "labels") { build(); fit(); }
      draw();
      return;
    }
    const folder = t.closest<HTMLElement>("[data-gr-folder]");
    if (folder) {
      const f = folder.dataset.grFolder!;
      prefs.hidden = prefs.hidden.includes(f) ? prefs.hidden.filter((x) => x !== f) : [...prefs.hidden, f];
      persist(); build(); fit(); draw(); return;
    }
    if (t.closest("[data-gr-relayout]")) { seed = (seed * 48271) % 2147483647; build(); fit(); draw(); return; }
    const z = t.closest<HTMLElement>("[data-gr-zoom]");
    if (z) {
      const w = stage.clientWidth / 2, h = stage.clientHeight / 2;
      const k = Math.max(0.25, Math.min(3, view.k * (Number(z.dataset.grZoom) > 0 ? 1.2 : 1 / 1.2)));
      view.x = w - ((w - view.x) * k) / view.k; view.y = h - ((h - view.y) * k) / view.k; view.k = k;
      applyView(); return;
    }
    if (t.closest("[data-gr-fit]")) { fit(); return; }
    if (t.closest("[data-gr-close]")) { selected = null; draw(); return; }
    const open = t.closest<HTMLElement>("[data-gr-open]");
    if (open) {
      // a linked note in the panel moves the focus there (when it is on the graph); the big button opens the note
      const target = open.dataset.grFocus;
      if (target && nodes.some((n) => n.id === target)) { focusNode(target); return; }
      onOpenNote(open.dataset.grOpen!);
    }
  });
  const search = container.querySelector<HTMLInputElement>(".stx-search input")!;
  search.addEventListener("input", () => { query = search.value; highlight(null); });
  search.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { search.value = ""; query = ""; highlight(null); }
    if (e.key !== "Enter") return;
    const q = foldCase(query.trim());
    const hit = nodes.find((n) => foldCase(n.title).includes(q));
    if (hit) focusNode(hit.id);
  });

  build();
  draw();
  fit();
  // the stage may get its size a moment later (first paint)
  setTimeout(fit, 0);
}

/* ===================== KANBAN ===================== */
interface KanbanCard { notePath: string; note: NoteMeta; line: number; text: string; status: "todo" | "doing" | "done"; date: Date | null }
interface KanbanPrefs { scope: string; q: string; hideDone: boolean }
const KB_KEY = "lernkern_kanban_prefs";

export async function mountKanbanStudio(
  container: HTMLElement,
  notes: NoteMeta[],
  activeNote: NoteDetail | null,
  onOpenNote: (relPath: string) => void,
  onRefreshNote: () => Promise<void>,
  onToast: (msg: string) => void
) {
  const prefs = loadPrefs<KanbanPrefs>(KB_KEY, { scope: "all", q: "", hideDone: false });
  const persist = () => savePrefs(KB_KEY, prefs);
  const details = await Promise.all(notes.map((n) => api.readNote(n.rel_path).catch(() => null)));
  const cards: KanbanCard[] = [];
  details.forEach((d, ni) => {
    if (!d) return;
    let fence = false;
    d.content.split("\n").forEach((line, idx) => {
      if (/^\s*(```|~~~)/.test(line)) fence = !fence;
      const m = !fence && /^\s*[-*]\s+\[([ xX])\]\s+(.*)$/.exec(line);
      if (!m) return;
      const raw = m[2];
      const doing = /#(devam|doing)\b/i.test(raw);
      cards.push({
        notePath: d.meta.rel_path,
        note: notes[ni],
        line: idx,
        text: raw.replace(/\s*#(devam|doing)\b/gi, "").trim(),
        status: m[1].toLowerCase() === "x" ? "done" : doing ? "doing" : "todo",
        date: parseDateText(raw)?.date || null,
      });
    });
  });

  const reload = async () => mountKanbanStudio(container, await api.listNotes(), activeNote, onOpenNote, onRefreshNote, onToast);
  const moveCard = async (card: KanbanCard, target: KanbanCard["status"]) => {
    if (card.status === target) return;
    const note = await api.readNote(card.notePath);
    const lines = note.content.split("\n");
    const m = /^(\s*[-*]\s+)\[[ xX]\]\s+(.*)$/.exec(lines[card.line] ?? "");
    if (!m) { onToast(t("studio.lineChanged")); return reload(); }
    const clean = m[2].replace(/\s*#(devam|doing)\b/gi, "").trim();
    const doingTag = getLang() === "tr" ? "#devam" : "#doing";
    lines[card.line] = target === "done" ? `${m[1]}[x] ${clean}` : target === "doing" ? `${m[1]}[ ] ${clean} ${doingTag}` : `${m[1]}[ ] ${clean}`;
    await api.saveNote(card.notePath, lines.join("\n"));
    await onRefreshNote();
    return reload();
  };

  const folders = [...new Set(notes.map((n) => n.folder))].sort((a, b) => compareText(a, b));
  const COLS: Array<[KanbanCard["status"], string, string]> = [
    ["todo", t("studio.todo"), "var(--accent)"],
    ["doing", t("studio.doing"), "var(--amber)"],
    ["done", t("studio.done"), "var(--sage)"],
  ];
  container.innerHTML = `
    <div class="studio-wrap kbx-wrap">
      <div class="studio-toolbar">
        <div class="toolbar-group">
          ${icons.kanban}<strong class="stx-title">${t("studio.kanban")}</strong>
          <span class="stx-hint">${t("studio.kbHint1")} <code>- [ ]</code> ${t("studio.kbHint2")}</span>
        </div>
        <div class="toolbar-group">
          <label class="stx-search">${icons.search}<input type="text" placeholder="${t("studio.kbSearch")}" value="${esc(prefs.q)}" spellcheck="false" /></label>
          <div id="kbxScope" class="compact"></div>
          <button type="button" class="fmt-btn ${prefs.hideDone ? "active-tool" : ""}" data-kb-hidedone title="${t("studio.collapseTip")}">${icons.check} ${t("studio.collapse")}</button>
        </div>
      </div>
      <div class="kbx-add">
        <input class="text-input" placeholder="${activeNote ? esc(t("studio.newTaskIn", { note: activeNote.meta.title })) : t("studio.openNoteFirst")}" ${activeNote ? "" : "disabled"} />
        <button type="button" class="btn btn-primary" data-kb-add ${activeNote ? "" : "disabled"}>${icons.plus} ${t("mblk.task")}</button>
      </div>
      <div class="kanban-board kbx-board ${prefs.hideDone ? "hide-done" : ""}"></div>
    </div>`;
  const board = container.querySelector<HTMLElement>(".kbx-board")!;

  const visible = () => {
    const q = foldCase(prefs.q.trim());
    return cards.filter((c) => {
      if (prefs.scope === "active" && c.notePath !== activeNote?.meta.rel_path) return false;
      if (prefs.scope.startsWith("folder:") && c.note.folder !== prefs.scope.slice(7)) return false;
      return !q || foldCase(`${c.text} ${c.note.title}`).includes(q);
    });
  };
  const cardHtml = (c: KanbanCard) => {
    const i = cards.indexOf(c);
    const tags = (c.text.match(/(?:^|\s)#[\wçğıöşüäß-]+/gi) || []).map((t) => t.trim());
    const dateText = parseDateText(c.text)?.match;
    // the date is shown as a chip, so it leaves the title (with its brackets)
    const title = plain((dateText ? c.text.replace(dateText, "") : c.text).replace(/(?:^|\s)#[\wçğıöşüäß-]+/gi, " "))
      .replace(/\(\s*\)|\[\s*\]/g, "")
      .replace(/[\s·:–-]+$/, "");
    const diff = c.date ? dayDiff(c.date) : null;
    return `<div class="kanban-card kbx-card" draggable="true" data-kb-idx="${i}">
      <div class="kb-card-title">${esc(title || c.text)}</div>
      ${tags.length || c.date ? `<div class="kbx-chips">${c.date ? `<span class="kbx-date ${c.status !== "done" && diff! < 0 ? "late" : diff === 0 ? "today" : ""}">${icons.calendar}${shortDay(c.date)} · ${untilLabel(c.date)}</span>` : ""}${tags.map((t) => `<span>${esc(t)}</span>`).join("")}</div>` : ""}
      <div class="kb-card-foot">
        <button type="button" class="kbx-src" data-kb-open="${esc(c.notePath)}" title="${t("studio.openNote")}"><i style="background:${folderColor(c.note.folder)}"></i>${esc(c.note.title)}</button>
        <div class="kbx-moves">
          ${c.status !== "todo" ? `<button type="button" class="kb-mv" data-kb-mv="${i}:todo" title="${t("studio.toTodo")}">${icons.arrowLeft}</button>` : ""}
          ${c.status !== "doing" ? `<button type="button" class="kb-mv" data-kb-mv="${i}:doing" title="${t("studio.doing")}">${icons.arrowRight}</button>` : ""}
          ${c.status !== "done" ? `<button type="button" class="kb-mv" data-kb-mv="${i}:done" title="${t("studio.done")}">${icons.check}</button>` : ""}
        </div>
      </div>
    </div>`;
  };
  const render = () => {
    const list = visible();
    board.innerHTML = COLS.map(([st, title, dot]) => {
      const col = list.filter((c) => c.status === st).sort((a, b) => (a.date?.getTime() ?? Infinity) - (b.date?.getTime() ?? Infinity));
      return `<div class="kanban-col" data-kb-col="${st}">
        <div class="kanban-col-head"><span class="kbx-col-title"><span class="kb-dot" style="background:${dot}"></span>${title}</span><span class="kbd">${col.length}</span></div>
        <div class="kanban-list">${col.map(cardHtml).join("") || `<div class="kbx-empty">${st === "doing" ? t("studio.dragHere") : st === "done" ? t("studio.noneDone") : t("studio.noneTodo")}</div>`}</div>
      </div>`;
    }).join("");
  };

  mountDesktopSelect(
    container.querySelector<HTMLElement>("#kbxScope")!,
    [
      { value: "all", label: t("studio.allNotes") },
      ...(activeNote ? [{ value: "active", label: t("studio.activeOnly") }] : []),
      ...folders.map((f) => ({ value: `folder:${f}`, label: t("studio.folderIs", { f: folderLabel(f) }) })),
    ],
    prefs.scope === "active" && !activeNote ? "all" : prefs.scope,
    (v) => { prefs.scope = v; persist(); render(); }
  );
  const search = container.querySelector<HTMLInputElement>(".stx-search input")!;
  search.addEventListener("input", () => { prefs.q = search.value; persist(); render(); });
  const addInput = container.querySelector<HTMLInputElement>(".kbx-add input")!;
  const addTask = async () => {
    const val = addInput.value.trim();
    if (!val || !activeNote) return;
    const latest = await api.readNote(activeNote.meta.rel_path);
    await api.saveNote(latest.meta.rel_path, latest.content.trimEnd() + `\n- [ ] ${val}\n`);
    await onRefreshNote();
    onToast(t("studio.taskAdded"));
    await reload();
    container.querySelector<HTMLInputElement>(".kbx-add input")?.focus();
  };
  addInput.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") addTask(); });

  container.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    if (t.closest("[data-kb-add]")) return void addTask();
    if (t.closest("[data-kb-hidedone]")) {
      prefs.hideDone = !prefs.hideDone; persist();
      t.closest("[data-kb-hidedone]")!.classList.toggle("active-tool", prefs.hideDone);
      board.classList.toggle("hide-done", prefs.hideDone);
      return;
    }
    const mv = t.closest<HTMLElement>("[data-kb-mv]");
    if (mv) { const [i, st] = mv.dataset.kbMv!.split(":"); return void moveCard(cards[Number(i)], st as KanbanCard["status"]); }
    const open = t.closest<HTMLElement>("[data-kb-open]");
    if (open) onOpenNote(open.dataset.kbOpen!);
  });
  let dragged: number | null = null;
  board.addEventListener("dragstart", (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-kb-idx]");
    if (!el) return;
    dragged = Number(el.dataset.kbIdx);
    e.dataTransfer?.setData("text/plain", "kanban");
    el.classList.add("dragging");
  });
  board.addEventListener("dragend", () => { board.querySelectorAll(".dragging, .over").forEach((x) => x.classList.remove("dragging", "over")); });
  board.addEventListener("dragover", (e) => {
    const col = (e.target as HTMLElement).closest<HTMLElement>("[data-kb-col]");
    if (!col || dragged === null) return;
    e.preventDefault();
    board.querySelectorAll(".kanban-col.over").forEach((x) => x !== col && x.classList.remove("over"));
    col.classList.add("over");
  });
  board.addEventListener("drop", (e) => {
    const col = (e.target as HTMLElement).closest<HTMLElement>("[data-kb-col]");
    if (!col || dragged === null) return;
    e.preventDefault();
    const card = cards[dragged];
    dragged = null;
    void moveCard(card, col.dataset.kbCol as KanbanCard["status"]);
  });
  render();
}

/* ===================== MIND MAP ===================== */
let measureCtx: CanvasRenderingContext2D | null = null;
function textWidth(text: string, font: string): number {
  measureCtx ||= document.createElement("canvas").getContext("2d");
  if (!measureCtx) return text.length * 7;
  measureCtx.font = font;
  return measureCtx.measureText(text).width;
}
function fitText(text: string, font: string, max: number): string {
  if (textWidth(text, font) <= max) return text;
  let t = text;
  while (t.length > 1 && textWidth(t + "…", font) > max) t = t.slice(0, -1);
  return t.trimEnd() + "…";
}

export function mountMindMapStudio(
  container: HTMLElement,
  note: NoteDetail | null,
  notes: NoteMeta[],
  onPickNote: (relPath: string) => void,
  onAddBranch: (headingTitle: string) => Promise<void>,
  onOpenNote: (relPath: string) => void,
  onToast: (msg: string) => void
) {
  // null = fit the whole map into the view; +/- switch to a fixed zoom
  let zoom: number | null = null;
  let colorful = localStorage.getItem("lernkern_mm_plain") !== "1";
  let fitZoom = 1;
  const palette = ["#2383e2", "#0f7b6c", "#d9730d", "#9065b0", "#0b6e99", "#e03e3e", "#dfab01", "#e255a1"];

  type Branch = { title: string; children: string[]; more: number };
  const BLOCK_NAMES: Record<string, string> = { "metric-block": t("mindmap.blockMetrics"), cards: t("mindmap.blockCards"), sticky: t("mindmap.blockSticky"), "quote-block": t("mindmap.blockQuote"), linkcard: t("mindmap.blockLink"), "chart-block": t("mindmap.blockChart") };
  const branches: Branch[] = [];
  if (note) {
    const lines = note.content.split("\n");
    const hasH2 = lines.some((l) => /^##\s+/.test(l));
    let cur: Branch | null = null;
    let fence = false;
    for (const line of lines) {
      if (/^\s*(```|~~~)/.test(line)) { fence = !fence; continue; }
      if (fence) continue;
      const t = line.trim();
      if (t.startsWith("<")) {
        // a visual block becomes a leaf too, named by its title
        const tag = /^<div\s+data-([a-z-]+)="[^"]*"[^>]*>/.exec(t);
        if (!cur || !tag || ["toc", "column", "columns", "callout", "banner"].includes(tag[1])) continue;
        const a = attrsOf(tag[0]);
        const name = tag[1] === "compare-block" ? `${a.lt} / ${a.rt}` : a.title || a.summary || a.label || BLOCK_NAMES[tag[1]] || "";
        if (!name) continue;
        if (cur.children.length < 6) cur.children.push(plain(name));
        else cur.more++;
        continue;
      }
      const isBranch = hasH2 ? /^##\s+/.test(t) : /^###\s+/.test(t);
      if (isBranch) { cur = { title: plain(t.replace(/^#+\s+/, "")), children: [], more: 0 }; branches.push(cur); continue; }
      if (!cur) continue;
      const child = /^###\s+(.*)/.exec(t) || /^[-*]\s+(?:\[[ xX]\]\s+)?(.*)/.exec(t) || /^\d+\.\s+(.*)/.exec(t);
      if (!child) continue;
      const clean = plain(child[1]);
      if (!clean) continue;
      if (cur.children.length < 6) cur.children.push(clean);
      else cur.more++;
    }
  }

  const render = () => {
    const ROOT_FONT = "700 14px 'Segoe UI', system-ui, sans-serif";
    const B_FONT = "600 12.5px 'Segoe UI', system-ui, sans-serif";
    const C_FONT = "400 11.5px 'Segoe UI', system-ui, sans-serif";
    const CHILD_H = 26;
    const GAP = 18;
    const blockH = (b: Branch) => Math.max(40, (b.children.length + (b.more ? 1 : 0)) * CHILD_H);
    const left: Branch[] = [];
    const right: Branch[] = [];
    // balance both sides by height
    let lh = 0, rh = 0;
    branches.forEach((b) => { if (rh <= lh) { right.push(b); rh += blockH(b) + GAP; } else { left.push(b); lh += blockH(b) + GAP; } });
    const H = Math.max(260, Math.max(lh, rh) + 40);
    const cx = 0;
    const cy = H / 2;
    // real drawing bounds, so the svg is exactly as wide as the map
    let minX = -190, maxX = 190;
    const grow = (x0: number, x1: number) => { minX = Math.min(minX, x0); maxX = Math.max(maxX, x1); };
    const rootTitle = note ? fitText(note.meta.title, ROOT_FONT, 230) : "";
    const rootW = Math.max(120, textWidth(rootTitle, ROOT_FONT) + 36);
    grow(cx - rootW / 2, cx + rootW / 2);

    const side = (list: Branch[], dir: 1 | -1, startIdx: number) => {
      const total = list.reduce((s, b) => s + blockH(b) + GAP, -GAP);
      let y = cy - total / 2;
      return list
        .map((b, k) => {
          const idx = startIdx + k * 2;
          const col = colorful ? palette[idx % palette.length] : "var(--accent)";
          const h = blockH(b);
          const by = y + h / 2;
          y += h + GAP;
          const bt = fitText(b.title, B_FONT, 190);
          const bw = textWidth(bt, B_FONT) + 26;
          const bx = dir === 1 ? cx + rootW / 2 + 70 : cx - rootW / 2 - 70 - bw;
          const rootEdge = cx + (dir * rootW) / 2;
          const bEdge = dir === 1 ? bx : bx + bw;
          grow(bx, bx + bw);
          const kids = [...b.children, ...(b.more ? [t("mindmap.more", { n: b.more })] : [])];
          const kidsSvg = kids
            .map((ch, ci) => {
              const ky = by + (ci - (kids.length - 1) / 2) * CHILD_H;
              const kt = fitText(ch, C_FONT, 210);
              const kw = textWidth(kt, C_FONT) + 20;
              const startX = dir === 1 ? bx + bw : bx;
              const kx = dir === 1 ? startX + 46 : startX - 46 - kw;
              const endX = dir === 1 ? kx : kx + kw;
              grow(kx, kx + kw);
              const isMore = b.more && ci === kids.length - 1;
              return `<path d="M ${startX} ${by} C ${startX + dir * 26} ${by}, ${endX - dir * 26} ${ky}, ${endX} ${ky}" stroke="${col}" stroke-opacity=".55" stroke-width="1.5" fill="none"/>
                <g class="mmx-child ${isMore ? "more" : ""}"><rect x="${kx}" y="${ky - 11}" width="${kw}" height="22" rx="11" style="stroke:${col}"/>
                <text x="${kx + 10}" y="${ky + 4}">${esc(kt)}</text><title>${esc(ch)}</title></g>`;
            })
            .join("");
          return `<path d="M ${rootEdge} ${cy} C ${rootEdge + dir * 40} ${cy}, ${bEdge - dir * 40} ${by}, ${bEdge} ${by}" stroke="${col}" stroke-width="2.4" fill="none" stroke-linecap="round"/>
            <g class="mmx-branch"><rect x="${bx}" y="${by - 16}" width="${bw}" height="32" rx="8" style="stroke:${col}; fill:color-mix(in srgb, ${col} 12%, var(--bg-surface))"/>
            <text x="${bx + 13}" y="${by + 4.5}">${esc(bt)}</text><title>${esc(b.title)}</title></g>${kidsSvg}`;
        })
        .join("");
    };

    const mapBody = note ? side(right, 1, 0) + side(left, -1, 1) : "";
    const vx = minX - 24;
    const vw = maxX - minX + 48;
    container.innerHTML = `
      <div class="studio-wrap mmx-wrap">
        <div class="studio-toolbar">
          <div class="toolbar-group">
            ${icons.mindmap}<strong class="stx-title">${esc(t("mindmap.title"))}</strong>
            <div id="mmxPick" class="compact mmx-pick"></div>
            <span class="stx-hint">${esc(t("mindmap.hint"))}</span>
          </div>
          <div class="toolbar-group">
            <button type="button" class="btn btn-primary" data-mm-add ${note ? "" : "disabled"} style="height:26px;">${icons.plus} ${esc(t("mindmap.addBranch"))}</button>
            <button type="button" class="fmt-btn" data-mm-color>${icons.palette} ${esc(t(colorful ? "mindmap.colorful" : "mindmap.plain"))}</button>
            <button type="button" class="fmt-btn" data-mm-open ${note ? "" : "disabled"}>${icons.fileText} ${esc(t("mindmap.open"))}</button>
            <div class="fmt-sep"></div>
            <button type="button" class="fmt-btn" data-mm-zoom="-1">−</button>
            <span class="stx-zoom" data-mm-zoomval></span>
            <button type="button" class="fmt-btn" data-mm-zoom="1">+</button>
            <button type="button" class="fmt-btn" data-mm-fit title="${esc(t("mindmap.fit"))}">${icons.maximize}</button>
            <button type="button" class="fmt-btn" data-mm-svg ${note ? "" : "disabled"}>${icons.download} SVG</button>
          </div>
        </div>
        <div class="canvas-stage mmx-stage">
          ${
            !note
              ? `<div class="stx-empty">${icons.mindmap}<b>${esc(t("mindmap.emptyTitle"))}</b><span>${esc(t("mindmap.emptyText"))}</span></div>`
              : `<svg class="mmx-svg" xmlns="http://www.w3.org/2000/svg" data-w="${vw}" data-h="${H + 40}" viewBox="${vx} -20 ${vw} ${H + 40}">
                  ${mapBody}
                  <g class="mmx-root"><rect x="${cx - rootW / 2}" y="${cy - 24}" width="${rootW}" height="48" rx="12"/>
                  <text x="${cx}" y="${cy + 5}" text-anchor="middle">${esc(rootTitle)}</text></g>
                  ${!branches.length ? `<text x="${cx}" y="${cy + 60}" text-anchor="middle" class="mmx-tip">${esc(t("mindmap.noBranches"))}</text>` : ""}
                </svg>`
          }
        </div>
      </div>`;

    const svgEl = container.querySelector<SVGSVGElement>(".mmx-svg");
    const stageEl = container.querySelector<HTMLElement>(".mmx-stage")!;
    const applyZoom = () => {
      if (!svgEl) return;
      const w = Number(svgEl.dataset.w), h = Number(svgEl.dataset.h);
      fitZoom = Math.max(0.4, Math.min(1.3, Math.min((stageEl.clientWidth - 24) / w, (stageEl.clientHeight - 24) / h))) || 1;
      const z = zoom ?? fitZoom;
      svgEl.setAttribute("width", String(w * z));
      svgEl.setAttribute("height", String(h * z));
      container.querySelector<HTMLElement>("[data-mm-zoomval]")!.textContent = `${Math.round(z * 100)}%`;
    };
    applyZoom();
    setTimeout(applyZoom, 0);
    container.querySelector("[data-mm-fit]")?.addEventListener("click", () => { zoom = null; applyZoom(); });

    mountDesktopSelect(
      container.querySelector<HTMLElement>("#mmxPick")!,
      [...notes].sort((a, b) => compareText(a.title, b.title)).map((n) => ({ value: n.rel_path, label: n.title })),
      note?.meta.rel_path || "",
      (v) => onPickNote(v),
      t("mindmap.pick")
    );
    container.querySelector("[data-mm-add]")?.addEventListener("click", () => {
      openDesktopPrompt(t("mindmap.prompt"), "", async (name) => { if (name.trim()) await onAddBranch(name.trim()); });
    });
    container.querySelector("[data-mm-color]")?.addEventListener("click", () => {
      colorful = !colorful;
      localStorage.setItem("lernkern_mm_plain", colorful ? "0" : "1");
      render();
    });
    container.querySelector("[data-mm-open]")?.addEventListener("click", () => note && onOpenNote(note.meta.rel_path));
    container.querySelectorAll<HTMLElement>("[data-mm-zoom]").forEach((b) =>
      b.addEventListener("click", () => {
        zoom = Math.max(0.4, Math.min(2, (zoom ?? fitZoom) + Number(b.dataset.mmZoom) * 0.15));
        render();
      })
    );
    container.querySelector("[data-mm-svg]")?.addEventListener("click", () => {
      const el = container.querySelector<SVGSVGElement>(".mmx-svg");
      if (!el) return;
      // inline the theme colours so the file looks the same outside the app
      const clone = el.cloneNode(true) as SVGSVGElement;
      const cs = getComputedStyle(document.documentElement);
      clone.innerHTML = clone.innerHTML.replace(/var\((--[a-z-]+)\)/g, (_, v) => cs.getPropertyValue(v).trim() || "#888");
      clone.insertAdjacentHTML("afterbegin", `<style>text{font-family:'Segoe UI',sans-serif}.mmx-root rect{fill:${cs.getPropertyValue("--accent")}}.mmx-root text{fill:#fff;font-weight:700;font-size:14px}.mmx-branch text{font-weight:600;font-size:12.5px;fill:${cs.getPropertyValue("--text-primary")}}.mmx-child rect{fill:${cs.getPropertyValue("--bg-surface")};stroke-opacity:.5}.mmx-child text{font-size:11.5px;fill:${cs.getPropertyValue("--text-secondary")}}</style>`);
      const blob = new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${(note?.meta.title || t("mindmap.fileName")).replace(/[\\/:*?"<>|]+/g, "-")}.svg`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      onToast(t("mindmap.downloaded"));
    });
  };
  render();
}
