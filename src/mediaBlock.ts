/* ============================================================================
 * "Dizi & Film Rafı": the series and films you love, watch or plan to watch.
 * Search fills in the title, year, cast and poster (IMDb's search suggestions,
 * also found by Turkish titles); series get genres and a summary from TVmaze.
 * Neither needs an account.
 * Each poster is copied into Ekler once, so the shelf looks the same offline.
 * Five looks: shelf, cinema, list, cards and strip.
 * ============================================================================ */
import { api } from "./api";
import { attachmentObjectUrl, cachedObjectUrl } from "./attachments";
import { resolveBlockAccentColor } from "./colorStudio";
import { icons } from "./icons";
import { colorBtn, cycle, DEL_BTN, guardInput, hashHue, parseList, simpleBlock, wireColor, wireVariant } from "./moreBlocks";
import { escapeAttr, escapeHtml } from "./visualBlocks";
import { compareText, fmtNumber, t, tn } from "./i18n";

export type MediaKind = "movie" | "series";
export type MediaStatus = "plan" | "watching" | "done" | "dropped";

/** One title on the shelf. Short keys: the whole list lives in one attribute of the note. */
export interface MediaItem {
  id: string;
  k: MediaKind;
  /** title */
  t: string;
  /** year */
  y?: string;
  /** poster saved in Ekler (offline copy) */
  c?: string;
  /** poster on the web, downloaded again if the copy is missing */
  cu?: string;
  st: MediaStatus;
  /** my rating 0..10 (half stars) */
  r?: number;
  /** favourite */
  f?: boolean;
  /** genres */
  g?: string;
  /** my note */
  n?: string;
  /** series: season / episode reached */
  s?: number;
  e?: number;
  /** short summary */
  sum?: string;
  /** where the data came from, e.g. tvmaze:82 */
  src?: string;
  /** added / finished (yyyy-mm-dd) */
  d?: string;
  w?: string;
}

/** A search result */
export interface MediaHit {
  k: MediaKind;
  t: string;
  y: string;
  cu: string;
  g: string;
  sum: string;
  src: string;
}

export const STATUS = (): Record<MediaStatus, { label: string; color: string }> => ({
  watching: { label: t("media.stWatching"), color: "#e8790c" },
  plan: { label: t("media.stPlan"), color: "#2383e2" },
  done: { label: t("media.stDone"), color: "#0f9d58" },
  dropped: { label: t("media.stDropped"), color: "#8a8f98" },
});
const STATUS_ORDER: MediaStatus[] = ["watching", "plan", "done", "dropped"];
const KIND_LABEL = (): Record<MediaKind, string> => ({ movie: t("media.movie"), series: t("media.series") });

/* ---------- search ---------- */
export function stripHtml(s: string): string {
  return s
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

/* eslint-disable @typescript-eslint/no-explicit-any */
/** api.tvmaze.com/search/shows */
export function parseTvmaze(data: unknown): MediaHit[] {
  if (!Array.isArray(data)) return [];
  return data
    .map((r: any) => r?.show)
    .filter(Boolean)
    .map((sh: any) => ({
      k: "series" as const,
      t: String(sh.name || ""),
      y: String(sh.premiered || "").slice(0, 4),
      cu: String(sh.image?.original || sh.image?.medium || ""),
      g: (Array.isArray(sh.genres) ? sh.genres : []).join(", "),
      sum: clip(stripHtml(String(sh.summary || "")), 320),
      src: `tvmaze:${sh.id}`,
    }))
    .filter((h) => h.t);
}

/** IMDb poster address at 400 px wide (the API gives the full-size original) */
export function imdbPoster(url: string): string {
  return url ? url.replace(/\._V1_[^/]*\.(jpe?g|png)$/i, "._V1_QL80_UX400_.jpg") : "";
}

const IMDB_KIND: Record<string, MediaKind> = { movie: "movie", tvMovie: "movie", tvSeries: "series", tvMiniSeries: "series" };

/** v3.sg.media-imdb.com/suggestion: films and series (shorts, videos, games and people left out) */
export function parseImdb(data: unknown): MediaHit[] {
  const list = (data as { d?: unknown[] } | null)?.d;
  if (!Array.isArray(list)) return [];
  return list
    .filter((r: any) => r && typeof r.id === "string" && r.id.startsWith("tt") && IMDB_KIND[r.qid])
    .map((r: any) => ({
      k: IMDB_KIND[r.qid],
      t: String(r.l || ""),
      y: r.y ? String(r.y) : "",
      cu: imdbPoster(String(r.i?.imageUrl || "")),
      g: "",
      sum: r.s ? t("media.cast", { list: String(r.s) }) : "",
      src: `imdb:${r.id}`,
    }))
    .filter((h) => h.t);
}

/** Genres and summary of a series from TVmaze (api.tvmaze.com/lookup/shows?imdb=…) */
export function parseTvmazeShow(sh: any): { g: string; sum: string } {
  return {
    g: (Array.isArray(sh?.genres) ? sh.genres : []).join(", "),
    sum: clip(stripHtml(String(sh?.summary || "")), 320),
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** IMDb suggestion key: lower case, no accents, spaces as "_" (what imdb.com itself sends) */
export function imdbQuery(q: string): string {
  return encodeURIComponent(
    q
      .trim()
      .toLocaleLowerCase("tr")
      .replace(/ı/g, "i")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, "_")
      .slice(0, 60)
  );
}

export async function searchMedia(q: string, kind: "all" | MediaKind): Promise<MediaHit[]> {
  const only = (list: MediaHit[]) => (kind === "all" ? list : list.filter((h) => h.k === kind));
  try {
    return only(parseImdb(JSON.parse(await api.webGet(`https://v3.sg.media-imdb.com/suggestion/x/${imdbQuery(q)}.json`))));
  } catch (err) {
    // IMDb unreachable: series can still be found on TVmaze
    if (kind === "movie") throw err;
    return parseTvmaze(JSON.parse(await api.webGet(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q.trim())}`)));
  }
}

/** Fills in genres and summary of a series added from IMDb. */
async function seriesDetails(src: string): Promise<{ g: string; sum: string } | null> {
  const m = /^imdb:(tt\d+)$/.exec(src);
  if (!m) return null;
  return parseTvmazeShow(JSON.parse(await api.webGet(`https://api.tvmaze.com/lookup/shows?imdb=${m[1]}`)));
}

/* ---------- helpers ---------- */
const pad = (n: number) => String(n).padStart(2, "0");
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const trDate = (iso?: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  return m ? `${Number(m[3])}.${m[2]}.${m[1]}` : "";
};
export function slugify(s: string): string {
  const map: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", ä: "a", ß: "ss" };
  return (
    s
      .toLocaleLowerCase("tr")
      .replace(/[çğıöşüäß]/g, (c) => map[c] || c)
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "kapak"
  );
}
const initials = (t: string) =>
  t
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toLocaleUpperCase("tr") || "?";

export function validItems(raw: unknown): MediaItem[] {
  return parseList<MediaItem>(raw, []).filter((x) => x && typeof x.t === "string" && typeof x.id === "string");
}

export type MediaFilter = "all" | MediaStatus | "fav";
export type MediaSort = "added" | "rating" | "title" | "year";
export function filterAndSort(items: MediaItem[], filter: MediaFilter, sort: MediaSort): MediaItem[] {
  const list = items
    .map((it, i) => ({ it, i }))
    .filter(({ it }) => (filter === "all" ? true : filter === "fav" ? !!it.f : it.st === filter));
  list.sort((a, b) => {
    if (sort === "rating") return (b.it.r || 0) - (a.it.r || 0) || b.i - a.i;
    if (sort === "title") return compareText(a.it.t, b.it.t);
    if (sort === "year") return (Number(b.it.y) || 0) - (Number(a.it.y) || 0) || b.i - a.i;
    return (b.it.d || "").localeCompare(a.it.d || "") || b.i - a.i;
  });
  return list.map((x) => x.it);
}

/** Copies a poster from the web into Ekler and returns the saved file name. */
async function cacheCover(url: string, title: string): Promise<string> {
  const dataUrl = await api.webGet(url, true);
  if (!/^data:image\//.test(dataUrl)) throw new Error(t("media.coverFailed"));
  const ext = /^data:image\/(png|webp)/.exec(dataUrl)?.[1] || "jpg";
  return api.saveAttachment(`kapak_${slugify(title)}.${ext}`, dataUrl);
}
/** Posters being copied or that failed this session (no retry loop while offline) */
const coverJobs = new Set<string>();

function readFile(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(file);
  });
}

/* ---------- markup ---------- */
function coverHtml(it: Pick<MediaItem, "t" | "c" | "cu">, cls = "md-cover"): string {
  const img = it.c
    ? cachedObjectUrl(it.c)
      ? `<img alt="" draggable="false" src="${cachedObjectUrl(it.c)}" />`
      : `<img alt="" draggable="false" data-att="${escapeAttr(it.c)}" />`
    : it.cu
      ? `<img alt="" draggable="false" loading="lazy" referrerpolicy="no-referrer" src="${escapeAttr(it.cu)}" />`
      : "";
  return `<span class="${cls}" style="--h:${hashHue(it.t)}"><span class="md-ph">${escapeHtml(initials(it.t))}</span>${img}</span>`;
}

function starsHtml(r: number | undefined, edit = false): string {
  const pct = Math.max(0, Math.min(10, r || 0)) * 10;
  return `<span class="md-stars${edit ? " edit" : ""}"${edit ? ` data-rate title="${t("media.rateTip")}"` : ""}><span class="md-stars-bg">★★★★★</span><span class="md-stars-fg" style="width:${pct}%">★★★★★</span></span>`;
}

const progressText = (it: MediaItem) => (it.k === "series" && (it.s || it.e) ? `S${it.s || 1} · B${it.e || 0}` : "");
const metaText = (it: MediaItem) => [KIND_LABEL()[it.k], it.y, progressText(it)].filter(Boolean).join(" · ");
const badge = (it: MediaItem) => `<span class="md-badge" style="--c:${STATUS()[it.st].color}">${STATUS()[it.st].label}</span>`;
const favMark = (it: MediaItem) => (it.f ? `<span class="md-favmark" title="${t("media.fav")}">${icons.heart}</span>` : "");

function itemHtml(it: MediaItem, variant: string, flash: boolean): string {
  const cls = `md-it${flash ? " md-flash" : ""}`;
  const tip = escapeAttr([it.t, metaText(it), it.g].filter(Boolean).join(" · "));
  if (variant === "list")
    return `<button type="button" class="${cls}" data-open="${it.id}" title="${tip}">${coverHtml(it)}
      <span class="md-it-main"><span class="md-it-t">${escapeHtml(it.t)}${favMark(it)}</span><span class="md-it-m">${escapeHtml([metaText(it), it.g].filter(Boolean).join(" · "))}</span></span>
      ${badge(it)}${starsHtml(it.r)}</button>`;
  if (variant === "cards")
    return `<button type="button" class="${cls}" data-open="${it.id}" title="${tip}">${coverHtml(it)}
      <span class="md-it-main"><span class="md-it-t">${escapeHtml(it.t)}${favMark(it)}</span><span class="md-it-m">${escapeHtml(metaText(it))}</span>
      <span class="md-it-row">${badge(it)}${starsHtml(it.r)}</span>
      ${it.n || it.sum ? `<span class="md-it-txt">${escapeHtml(clip(it.n || it.sum || "", 180))}</span>` : ""}</span></button>`;
  // shelf, cinema, strip: posters
  return `<button type="button" class="${cls}" data-open="${it.id}" title="${tip}">
    <span class="md-poster">${coverHtml(it)}${badge(it)}${favMark(it)}${progressText(it) ? `<span class="md-prog">${progressText(it)}</span>` : ""}</span>
    <span class="md-it-t">${escapeHtml(it.t)}</span><span class="md-it-m">${it.r ? starsHtml(it.r) : escapeHtml([KIND_LABEL()[it.k], it.y].filter(Boolean).join(" · "))}</span></button>`;
}

function heroHtml(it: MediaItem): string {
  return `<button type="button" class="md-hero" data-open="${it.id}">
    ${coverHtml(it, "md-hero-bg")}
    <span class="md-hero-in">${coverHtml(it)}<span class="md-hero-txt">
      <span class="md-hero-k">${it.st === "watching" ? t("media.watchingNow") : t("media.lastAdded")}</span>
      <span class="md-hero-t">${escapeHtml(it.t)}</span>
      <span class="md-hero-m">${escapeHtml([metaText(it), it.g].filter(Boolean).join(" · "))}</span>
      ${it.r ? starsHtml(it.r) : ""}
    </span></span></button>`;
}

function detailHtml(it: MediaItem): string {
  return `<div class="md-detail" data-stop>
    <div class="md-d-side">
      ${coverHtml(it)}
      <div class="md-d-acts">
        <button type="button" class="md-btn" data-cover-file>${t("media.coverFromFile")}</button>
        ${it.c || it.cu ? `<button type="button" class="md-btn" data-cover-del>${t("media.removeCover")}</button>` : ""}
      </div>
      <input type="file" accept="image/*" hidden data-cover-inp />
    </div>
    <div class="md-d-main">
      <div class="md-d-top"><input class="md-d-title" data-f="t" data-keep="dt" value="${escapeAttr(it.t)}" placeholder="${t("media.name")}" /><button type="button" class="md-x" data-close title="${t("common.close")}">${icons.close}</button></div>
      <div class="md-d-meta">
        <select data-kind title="${t("media.kind")}">${(["movie", "series"] as MediaKind[]).map((k) => `<option value="${k}"${k === it.k ? " selected" : ""}>${KIND_LABEL()[k]}</option>`).join("")}</select>
        <input class="md-d-year" data-f="y" data-keep="dy" value="${escapeAttr(it.y || "")}" placeholder="${t("media.year")}" inputmode="numeric" />
        <input class="md-d-genre" data-f="g" data-keep="dg" value="${escapeAttr(it.g || "")}" placeholder="${t("media.genre")}" />
      </div>
      <div class="md-d-status">${STATUS_ORDER.map((s) => `<button type="button" class="md-chip${s === it.st ? " on" : ""}" style="--c:${STATUS()[s].color}" data-st="${s}">${STATUS()[s].label}</button>`).join("")}</div>
      <div class="md-d-rate">${starsHtml(it.r, true)}<span class="md-d-rv">${it.r ? `${fmtNumber(it.r / 2)} / 5` : t("media.noRating")}</span>
        <button type="button" class="md-chip md-fav${it.f ? " on" : ""}" style="--c:#e5484d" data-fav>${icons.heart} ${t("media.fav")}</button></div>
      ${it.k === "series" ? `<div class="md-d-prog">
        <span>${t("media.season")}</span><button type="button" class="md-step" data-step="s:-1">−</button><b>${it.s || 1}</b><button type="button" class="md-step" data-step="s:1">+</button>
        <span>${t("media.episode")}</span><button type="button" class="md-step" data-step="e:-1">−</button><b>${it.e || 0}</b><button type="button" class="md-step" data-step="e:1">+</button>
      </div>` : ""}
      ${it.sum ? `<p class="md-d-sum">${escapeHtml(it.sum)}</p>` : ""}
      <textarea class="md-d-note" data-f="n" data-keep="dn" rows="2" placeholder="${t("media.note")}">${escapeHtml(it.n || "")}</textarea>
      <div class="md-d-foot"><span>${[it.d ? t("media.addedOn", { d: trDate(it.d) }) : "", it.w ? t("media.watchedOn", { d: trDate(it.w) }) : ""].filter(Boolean).join(" · ")}</span>
        <button type="button" class="md-btn danger" data-remove>${t("media.removeFromShelf")}</button></div>
    </div>
  </div>`;
}

interface SearchState {
  q: string;
  kind: "all" | MediaKind;
  hits: MediaHit[];
  busy: boolean;
  msg: string;
  newSt: MediaStatus;
}
const searchStates = new WeakMap<HTMLElement, SearchState>();

function addPanelHtml(ss: SearchState, have: Set<string>): string {
  const seg = (["all", "movie", "series"] as const).map((k) => `<button type="button" class="md-kseg-b${ss.kind === k ? " on" : ""}" data-akind="${k}">${k === "all" ? t("media.all") : KIND_LABEL()[k]}</button>`).join("");
  return `<div class="md-add" data-stop>
    <div class="md-add-head">
      <b>${t("media.addToShelf")}</b>
      <span class="md-kseg">${seg}</span>
      <button type="button" class="md-x" data-add-close title="${t("common.close")}">${icons.close}</button>
    </div>
    <div class="md-add-row">
      <label class="md-sbox">${icons.search}<input class="md-search" data-keep="q" value="${escapeAttr(ss.q)}" placeholder="${t("media.searchPh")}" /></label>
      <button type="button" class="md-btn primary" data-go ${ss.busy ? "disabled" : ""}>${ss.busy ? `<i class="md-spin"></i>` : icons.search}<span>${t("common.search")}</span></button>
    </div>
    <div class="md-add-opts"><label>${t("media.whenAdded")} <select data-newst>${STATUS_ORDER.map((s) => `<option value="${s}"${s === ss.newSt ? " selected" : ""}>${STATUS()[s].label}</option>`).join("")}</select></label>
      <span class="md-add-msg">${escapeHtml(ss.busy ? t("wx.searching") : ss.msg)}</span></div>
    ${ss.busy && !ss.hits.length ? `<div class="md-results md-skel">${"<span><i></i><b></b><s></s></span>".repeat(4)}</div>` : ""}
    ${ss.hits.length ? `<div class="md-results">${ss.hits.map((h, i) => {
      const on = have.has(h.src);
      return `<button type="button" class="md-hit${on ? " have" : ""}" data-hit="${i}" title="${escapeAttr([h.t, h.y, h.g].filter(Boolean).join(" · "))}">
        <span class="md-poster">${coverHtml(h)}${on ? `<span class="md-hit-have">${icons.check} ${t("media.onShelf")}</span>` : ""}</span>
        <span class="md-it-t">${escapeHtml(h.t)}</span><span class="md-it-m">${escapeHtml([KIND_LABEL()[h.k], h.y].filter(Boolean).join(" · "))}</span></button>`;
    }).join("")}</div>` : ""}
    ${ss.q.trim() ? `<div class="md-manual">${t("media.notFoundQ")} <button type="button" class="md-link" data-manual="movie">${escapeHtml(t("media.addAsMovie", { q: clip(ss.q.trim(), 40) }))}</button> · <button type="button" class="md-link" data-manual="series">${t("media.addAsSeries")}</button></div>` : ""}
  </div>`;
}

const VARIANTS = ["shelf", "cinema", "list", "cards", "strip"] as const;
const VARIANT_LABELS = (): Record<(typeof VARIANTS)[number], string> => ({ shelf: t("media.shelf"), cinema: t("media.cinema"), list: t("mblk.list"), cards: t("mblk.cards"), strip: t("vblk.stripe") });
const FILTERS: MediaFilter[] = ["all", "watching", "plan", "done", "dropped", "fav"];
const SORTS = (): [MediaSort, string][] => [["added", t("media.lastAdded")], ["rating", t("media.rating")], ["title", t("media.name")], ["year", t("media.year")]];

export const MediaBlock = simpleBlock({
  name: "mediaBlock",
  marker: "data-media",
  // watch log: finished titles and every episode go to "Geçmiş" / Yaptıklarım (stats.ts diffMedia)
  track: "list",
  attrs: {
    title: ["data-title", () => t("media.shelfTitle")],
    variant: ["data-variant", "shelf"],
    color: ["data-color", "#e5484d"],
    items: ["data-items", "[]"],
    filter: ["data-filter", "all"],
    sort: ["data-sort", "added"],
  },
  render(dom, attrs, patch, ctx) {
    const accent = resolveBlockAccentColor(String(attrs.color || ""), "#e5484d");
    const variant = (VARIANTS as readonly string[]).includes(String(attrs.variant)) ? String(attrs.variant) : "shelf";
    const filter = (FILTERS as string[]).includes(String(attrs.filter)) ? (attrs.filter as MediaFilter) : "all";
    const sort = SORTS().some(([s]) => s === attrs.sort) ? (attrs.sort as MediaSort) : "added";
    const items = validItems(attrs.items);
    const [vLabel, vNext] = cycle([...VARIANTS], VARIANT_LABELS(), variant);
    const ss = searchStates.get(dom) || { q: "", kind: "all", hits: [], busy: false, msg: "", newSt: "plan" };
    searchStates.set(dom, ss);
    const adding = dom.dataset.adding === "1";
    const sel = items.find((x) => x.id === dom.dataset.sel);
    const flash = dom.dataset.flash || "";
    delete dom.dataset.flash;
    const anim = dom.dataset.anim || "";
    delete dom.dataset.anim;

    // keep the caret where it was across a redraw (a poster copied in the background redraws the block)
    const act = document.activeElement as HTMLInputElement | HTMLTextAreaElement | null;
    const keep = act && dom.contains(act) ? act.dataset.keep : undefined;
    const caret = keep ? act!.selectionStart : null;

    const count = (f: MediaFilter) => (f === "all" ? items.length : f === "fav" ? items.filter((x) => x.f).length : items.filter((x) => x.st === f).length);
    const rated = items.filter((x) => x.r);
    const avg = rated.length ? rated.reduce((a, x) => a + (x.r || 0), 0) / rated.length / 2 : 0;
    const shown = filterAndSort(items, filter, sort);
    const hero = variant === "cinema" ? shown.find((x) => x.st === "watching") || shown[0] : undefined;
    const tabLabel = (f: MediaFilter) => (f === "all" ? t("storage.fAll") : f === "fav" ? t("media.favs") : STATUS()[f].label);

    dom.className = `viz-block viz-media mdv-${variant}`;
    dom.style.setProperty("--blk-accent", accent);
    dom.innerHTML = `
      <div class="md-wrap">
        <div class="md-head">
          <span class="md-ico">${icons.film}</span>
          <input class="md-title" data-keep="title" value="${escapeAttr(String(attrs.title || ""))}" placeholder="${t("media.shelfTitle")}" />
          <span class="md-stats">${items.length ? `${tn("media.titles", items.length)} · ${t("media.watchedN", { n: count("done") })}${rated.length ? ` · ${t("media.avg")} <b>${fmtNumber(avg, { maximumFractionDigits: 1 })}</b>★` : ""}` : ""}</span>
        </div>
        <div class="md-bar">
          <div class="md-tabs">${FILTERS.filter((f) => f === "all" || f === filter || count(f)).map((f) => `<button type="button" class="md-tab${f === filter ? " on" : ""}${f === "fav" ? " fav" : ""}" data-filter="${f}"${f === "fav" ? ` title="${t("media.favs")}"` : ""}>${f === "fav" ? icons.heart : `<i style="--c:${f === "all" ? "var(--blk-accent)" : STATUS()[f].color}"></i>${tabLabel(f)}`}<span>${count(f)}</span></button>`).join("")}</div>
          <div class="md-bar-r">
            <select class="md-sort" data-sort title="${t("media.sort")}">${SORTS().map(([s, l]) => `<option value="${s}"${s === sort ? " selected" : ""}>${l}</option>`).join("")}</select>
            <button type="button" class="md-btn icon" data-random title="${t("media.randomTip")}">${icons.shuffle}</button>
            <button type="button" class="md-btn primary" data-open-add>${icons.plus}<span>${t("common.add")}</span></button>
          </div>
        </div>
        ${items.length ? `<div class="md-mix" title="${escapeAttr(STATUS_ORDER.filter((s) => count(s)).map((s) => `${STATUS()[s].label}: ${count(s)}`).join(" · "))}">${STATUS_ORDER.filter((s) => count(s)).map((s) => `<i style="flex:${count(s)};--c:${STATUS()[s].color}"></i>`).join("")}</div>` : ""}
        <div class="md-toast" hidden></div>
        ${adding ? addPanelHtml(ss, new Set(items.map((x) => x.src || "").filter(Boolean))) : ""}
        ${sel ? detailHtml(sel) : ""}
        ${hero ? heroHtml(hero) : ""}
        ${shown.length
          ? `<div class="md-items">${shown.filter((x) => x !== hero).map((it) => itemHtml(it, variant, it.id === flash)).join("")}</div>`
          : `<div class="md-empty">${items.length ? t("media.noneInFilter") : `${t("media.emptyShelf")} <button type="button" class="md-link" data-open-add>${t("media.addOne")}</button>: ${t("media.emptyHint")}`}</div>`}
      </div>
      <div class="vb-tools">
        <button type="button" class="blk-tool-pill" data-var title="${t("tblk.changeView")}">${vLabel}</button>
        ${colorBtn(accent)}${DEL_BTN}
      </div>`;

    /* --- wiring --- */
    const redraw = () => dom.dispatchEvent(new Event("lk-redraw"));
    const on = (s: string, fn: (el: HTMLElement, e: MouseEvent) => void) =>
      dom.querySelectorAll<HTMLElement>(s).forEach((el) =>
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          fn(el, e);
        })
      );
    /** The list as it is in the note now (async work must not save an old copy) */
    const fresh = (): MediaItem[] => {
      const p = ctx.getPos();
      const n = typeof p === "number" ? ctx.editor.state.doc.nodeAt(p) : null;
      return n && n.type.name === "mediaBlock" ? validItems(n.attrs.items) : items;
    };
    const save = (list: MediaItem[]) => patch({ items: JSON.stringify(list) });
    const update = (id: string, fn: (it: MediaItem) => MediaItem) => save(fresh().map((x) => (x.id === id ? fn({ ...x }) : x)));
    const toast = (msg: string) => {
      const t = dom.querySelector<HTMLElement>(".md-toast");
      if (!t) return;
      t.textContent = msg;
      t.hidden = false;
      window.setTimeout(() => (t.hidden = true), 2600);
    };

    wireVariant(dom, vNext, patch);
    wireColor(dom, t("media.shelfColor"), accent, patch);
    guardInput(dom.querySelector<HTMLInputElement>(".md-title")!, (v) => patch({ title: v }));
    on("[data-filter]", (b) => patch({ filter: b.dataset.filter }));
    const sortSel = dom.querySelector<HTMLSelectElement>("[data-sort]")!;
    sortSel.addEventListener("keydown", (e) => e.stopPropagation());
    sortSel.addEventListener("change", () => patch({ sort: sortSel.value }));
    /** Panels close with a short fade instead of vanishing */
    const closePanel = (selector: string, done: () => void) => {
      const p = dom.querySelector<HTMLElement>(selector);
      if (!p || matchMedia("(prefers-reduced-motion: reduce)").matches) return done();
      p.classList.add("md-out");
      window.setTimeout(done, 150);
    };
    const showDetail = () => requestAnimationFrame(() => dom.querySelector(".md-detail")?.scrollIntoView?.({ block: "nearest", behavior: "smooth" }));
    on("[data-open]", (b) => {
      if (dom.dataset.sel === b.dataset.open) return closePanel(".md-detail", () => ((dom.dataset.sel = ""), redraw()));
      dom.dataset.sel = b.dataset.open!;
      dom.dataset.anim = "detail";
      redraw();
      showDetail();
    });
    on("[data-open-add]", () => {
      if (adding) return closePanel(".md-add", () => ((dom.dataset.adding = ""), redraw()));
      dom.dataset.adding = "1";
      dom.dataset.anim = "add";
      redraw();
      requestAnimationFrame(() => dom.querySelector<HTMLInputElement>(".md-search")?.focus({ preventScroll: true }));
    });
    on("[data-random]", () => {
      const pool = fresh().filter((x) => x.st === "plan");
      if (!pool.length) return toast(t("media.planEmpty"));
      const pick = pool[Math.floor(Math.random() * pool.length)];
      dom.dataset.flash = pick.id;
      dom.dataset.sel = pick.id;
      dom.dataset.anim = "detail";
      if (filter !== "all" && filter !== "plan") patch({ filter: "all" });
      else redraw();
      showDetail();
    });

    /* add panel */
    if (adding) {
      const inp = dom.querySelector<HTMLInputElement>(".md-search")!;
      inp.addEventListener("input", () => (ss.q = inp.value));
      const run = async () => {
        const q = inp.value.trim();
        ss.q = inp.value;
        if (!q) return;
        ss.busy = true;
        ss.msg = "";
        redraw();
        try {
          ss.hits = await searchMedia(q, ss.kind);
          ss.msg = ss.hits.length ? t("media.clickCover") : t("media.noResults");
        } catch {
          ss.hits = [];
          ss.msg = t("media.offline");
        }
        ss.busy = false;
        if (dom.isConnected) redraw();
      };
      inp.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Enter") {
          e.preventDefault();
          void run();
        }
        if (e.key === "Escape") closePanel(".md-add", () => ((dom.dataset.adding = ""), redraw()));
      });
      on("[data-go]", () => void run());
      on("[data-akind]", (b) => {
        ss.kind = b.dataset.akind as SearchState["kind"];
        if (ss.q.trim()) void run();
        else redraw();
      });
      on("[data-add-close]", () => closePanel(".md-add", () => ((dom.dataset.adding = ""), redraw())));
      const ns = dom.querySelector<HTMLSelectElement>("[data-newst]")!;
      ns.addEventListener("change", () => (ss.newSt = ns.value as MediaStatus));
      on("[data-hit]", (b) => {
        const h = ss.hits[Number(b.dataset.hit)];
        if (!h) return;
        const list = fresh();
        if (list.some((x) => x.src === h.src)) return toast(t("media.already", { x: h.t }));
        const it: MediaItem = { id: newId(), k: h.k, t: h.t, y: h.y || undefined, cu: h.cu || undefined, g: h.g || undefined, sum: h.sum || undefined, src: h.src, st: ss.newSt, d: today() };
        if (it.st === "done") it.w = today();
        if (it.st === "watching" && it.k === "series") it.s = 1;
        save([...list, it]);
        toast(t("media.added", { x: h.t }));
        if (it.k === "series" && it.src)
          void seriesDetails(it.src)
            .then((det) => {
              if (!det || (!det.g && !det.sum)) return;
              const cur = fresh();
              if (!cur.some((x) => x.id === it.id)) return;
              save(cur.map((x) => (x.id === it.id ? { ...x, g: x.g || det.g || undefined, sum: det.sum || x.sum } : x)));
            })
            .catch(() => {
              /* no extra details offline */
            });
      });
      on("[data-manual]", (b) => {
        const t = ss.q.trim();
        if (!t) return;
        const it: MediaItem = { id: newId(), k: b.dataset.manual as MediaKind, t, st: ss.newSt, d: today() };
        if (it.st === "done") it.w = today();
        dom.dataset.sel = it.id;
        dom.dataset.adding = "";
        save([...fresh(), it]);
      });
    }

    /* detail panel */
    if (sel) {
      const id = sel.id;
      on("[data-close]", () => closePanel(".md-detail", () => ((dom.dataset.sel = ""), redraw())));
      dom.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("[data-f]").forEach((el) =>
        guardInput(el, (v) => {
          const key = el.dataset.f as "t" | "y" | "g" | "n";
          const val = key === "n" ? v.trim() : v.trim().replace(/\s+/g, " ");
          if (key === "t" && !val) return redraw();
          update(id, (it) => ({ ...it, [key]: val || undefined }));
        })
      );
      const kindSel = dom.querySelector<HTMLSelectElement>("[data-kind]")!;
      kindSel.addEventListener("keydown", (e) => e.stopPropagation());
      kindSel.addEventListener("change", () => update(id, (it) => ({ ...it, k: kindSel.value as MediaKind })));
      on("[data-st]", (b) =>
        update(id, (it) => {
          const st = b.dataset.st as MediaStatus;
          return { ...it, st, w: st === "done" ? it.w || today() : it.w, s: st === "watching" && it.k === "series" ? it.s || 1 : it.s };
        })
      );
      on("[data-fav]", () => update(id, (it) => ({ ...it, f: !it.f || undefined })));
      on("[data-rate]", (el, e) => {
        const r = el.getBoundingClientRect();
        const v = Math.min(10, Math.max(1, Math.ceil(((e.clientX - r.left) / r.width) * 10)));
        update(id, (it) => ({ ...it, r: it.r === v ? undefined : v }));
      });
      on("[data-step]", (b) => {
        const [key, d] = b.dataset.step!.split(":");
        update(id, (it) => {
          if (key === "s") return { ...it, s: Math.max(1, (it.s || 1) + Number(d)), e: Number(d) > 0 ? 0 : it.e };
          return { ...it, s: it.s || 1, e: Math.max(0, (it.e || 0) + Number(d)) };
        });
      });
      on("[data-remove]", () => {
        dom.dataset.sel = "";
        save(fresh().filter((x) => x.id !== id));
      });
      on("[data-cover-del]", () => update(id, (it) => ({ ...it, c: undefined, cu: undefined })));
      const fileInp = dom.querySelector<HTMLInputElement>("[data-cover-inp]")!;
      on("[data-cover-file]", () => fileInp.click());
      fileInp.addEventListener("change", async () => {
        const file = fileInp.files?.[0];
        if (!file) return;
        try {
          const saved = await api.saveAttachment(`kapak_${slugify(sel.t)}.${(/\.(\w+)$/.exec(file.name)?.[1] || "jpg").toLowerCase()}`, await readFile(file));
          update(id, (it) => ({ ...it, c: saved }));
        } catch (err) {
          toast(t("media.coverSaveFailed", { err: String(err) }));
        }
      });
    }

    /* posters: offline copies from Ekler; web posters are copied there in the background */
    dom.querySelectorAll<HTMLImageElement>("img").forEach((img) => {
      img.addEventListener("error", () => img.remove());
      const att = img.dataset.att;
      if (att) void attachmentObjectUrl(att).then((src) => (src ? (img.src = src) : img.remove()));
    });
    for (const it of items) {
      if (it.c || !it.cu || coverJobs.has(it.cu) || (typeof navigator !== "undefined" && navigator.onLine === false)) continue;
      coverJobs.add(it.cu);
      const url = it.cu;
      void cacheCover(url, it.t)
        .then((saved) => {
          const apply = () => {
            if (!dom.isConnected) return;
            // wait while the user types in this block: a redraw would interrupt
            if (dom.contains(document.activeElement)) return void window.setTimeout(apply, 1500);
            const cur = fresh();
            if (!cur.some((x) => x.cu === url && !x.c)) return;
            save(cur.map((x) => (x.cu === url && !x.c ? { ...x, c: saved } : x)));
          };
          apply();
        })
        .catch(() => {
          /* offline or blocked: the web address stays and is tried again next session */
        });
    }

    if (anim) dom.querySelector(anim === "add" ? ".md-add" : ".md-detail")?.classList.add("md-in");
    let ro: ResizeObserver | undefined;
    if (sel) {
      placeDetail(dom, sel.id, variant);
      const grid = dom.querySelector<HTMLElement>(".md-items");
      if (grid && typeof ResizeObserver !== "undefined") {
        let w = grid.clientWidth;
        ro = new ResizeObserver(() => {
          if (grid.clientWidth === w) return;
          w = grid.clientWidth;
          dom.querySelector(".md-detail")?.classList.remove("md-in");
          placeDetail(dom, sel.id, variant);
        });
        ro.observe(grid);
      }
    }

    if (keep) {
      const el = dom.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[data-keep="${keep}"]`);
      if (el) {
        el.focus();
        if (caret !== null) {
          try {
            el.setSelectionRange(caret, caret);
          } catch {
            /* not a text field */
          }
        }
      }
    }
    // A press on a poster, star or button must not start a text selection (double and
    // triple clicks painted the whole block blue). Fields keep their normal behaviour;
    // one that is being typed in is left first, so what was typed is saved.
    const noSelect = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select")) return;
      const act = document.activeElement as HTMLElement | null;
      if (act && act !== t && dom.contains(act) && act.matches("input, textarea")) act.blur();
      e.preventDefault();
    };
    dom.addEventListener("mousedown", noSelect);
    return () => {
      ro?.disconnect();
      dom.removeEventListener("mousedown", noSelect);
    };
  },
});

/**
 * The detail opens under the row of the poster it belongs to (not at the top of
 * the block), as wide as the grid, with a small pointer to that poster.
 */
function placeDetail(dom: HTMLElement, id: string, variant: string) {
  const det = dom.querySelector<HTMLElement>(".md-detail");
  if (!det) return;
  const grid = dom.querySelector<HTMLElement>(".md-items");
  const anchor = [...dom.querySelectorAll<HTMLElement>("[data-open]")].find((el) => el.dataset.open === id);
  det.classList.remove("md-arrow");
  if (!anchor) return; // filtered out: it stays above the shelf
  anchor.classList.add("md-sel");
  if (anchor.classList.contains("md-hero")) anchor.after(det);
  else if (variant === "strip" || !grid || anchor.parentElement !== grid) grid?.after(det);
  else {
    // take it out first: inside the grid it breaks the rows it is measured against
    if (det.parentElement === grid) grid.after(det);
    // last poster on the same row as the anchor
    let last: Element = anchor;
    for (let n = anchor.nextElementSibling; n; n = n.nextElementSibling) {
      if (Math.abs((n as HTMLElement).offsetTop - anchor.offsetTop) > 4) break;
      last = n;
    }
    if (last.nextElementSibling !== det) last.after(det);
  }
  if (variant === "list" || anchor.classList.contains("md-hero")) return;
  const a = anchor.getBoundingClientRect();
  const d = det.getBoundingClientRect();
  if (!d.width) return;
  det.style.setProperty("--ax", `${Math.round(Math.min(d.width - 24, Math.max(24, a.left + a.width / 2 - d.left)))}px`);
  det.classList.add("md-arrow");
}
