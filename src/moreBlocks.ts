/* ============================================================================
 * Extra visual blocks: table of contents, countdown, link card, habit tracker,
 * sticky note, kanban board, card grid, banner and rating. All are atom blocks
 * saved as a single self-describing <div data-*> line in the markdown file.
 * ============================================================================ */
import { Node } from "@tiptap/core";
import type { Editor } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { openColorStudioPopover, resolveBlockAccentColor } from "./colorStudio";
import { icons } from "./icons";
import { escapeAttr, escapeHtml } from "./visualBlocks";
import { activeNoteInfo, archivedAttrs, dayKey, isoWeek, newBid, newPeriod, periodWeek, weekMonday } from "./stats";
import { PomoView, syncAlarmToasts, syncPinned } from "./pomoFloat";
import { getCurrentWindow, UserAttentionType } from "@tauri-apps/api/window";
import { isTauri } from "./api";
import { addSessions, completeTask, openSessionLog, openTaskPicker, parseSessions, sessionSummary, stamp, type PomoSession } from "./pomoTasks";
import { fmtDate, monthShort, t, tn, weekdayShort } from "./i18n";

export type Attrs = Record<string, unknown>;
export type Patch = (p: Attrs) => void;
type MdState = { write: (s: string) => void; closeBlock: (n: unknown) => void };

interface RenderCtx {
  editor: Editor;
  getPos: () => number | undefined;
  /** Removes the whole block from the note. */
  remove: () => void;
}

interface SimpleBlockSpec {
  name: string;
  /** data attribute that marks the block, e.g. "data-countdown" */
  marker: string;
  /** attribute name -> [data attribute, default value] */
  attrs: Record<string, [string, string | (() => string)]>;
  /** History tracking: the block gets an id (data-bid), a period and a "Geçmiş" button. */
  track?: "weekly" | "list";
  /** Draws the block; called again on every attrs change. Returns an optional cleanup. */
  render: (dom: HTMLElement, attrs: Attrs, patch: Patch, ctx: RenderCtx) => void | (() => void);
}

function patchAttrs(editor: Editor, getPos: () => number | undefined, current: Attrs, patch: Attrs) {
  const pos = getPos();
  if (typeof pos !== "number") return;
  const { state, view } = editor;
  view.dispatch(state.tr.setNodeMarkup(pos, undefined, { ...current, ...patch }));
}

/** Attributes left out of the file while empty */
const OPTIONAL = new Set(["bid", "period", "task", "taskNote", "log"]);
/** Block ids in use per editor: a copy of a block gets a fresh id. */
const claimedBids = new WeakMap<Editor, Map<string, object>>();

function sameAttrs(a: Attrs, b: Attrs): boolean {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
}

export function simpleBlock(spec: SimpleBlockSpec) {
  if (spec.track) spec = { ...spec, attrs: { ...spec.attrs, bid: ["data-bid", ""], period: ["data-period", ""] } };
  return Node.create({
    name: spec.name,
    group: "block",
    atom: true,
    draggable: false,
    addAttributes() {
      const out: Record<string, { default: string; parseHTML: (el: HTMLElement) => string }> = {};
      for (const [key, [dataAttr, raw]] of Object.entries(spec.attrs)) {
        // a function default is read when the editor is built, so new blocks get texts in the chosen language
        const def = typeof raw === "function" ? raw() : raw;
        out[key] = { default: def, parseHTML: (el) => el.getAttribute(dataAttr) ?? def };
      }
      return out;
    },
    parseHTML() {
      return [{ tag: `div[${spec.marker}]` }];
    },
    renderHTML({ node }) {
      const html: Record<string, string> = { [spec.marker]: "true", class: "viz-block" };
      for (const [key, [dataAttr]] of Object.entries(spec.attrs)) {
        const v = String(node.attrs[key] ?? "");
        if (v || !OPTIONAL.has(key)) html[dataAttr] = v;
      }
      return ["div", html];
    },
    addNodeView() {
      return ({ node, getPos, editor }) => {
        const dom = document.createElement("div");
        dom.contentEditable = "false";
        let current: PMNode = node;
        let cleanup: void | (() => void);
        const pos = () => (typeof getPos === "function" ? getPos() : undefined);
        const remove = () => {
          const p = pos();
          if (typeof p !== "number") return;
          const n = editor.state.doc.nodeAt(p);
          if (n && n.type.name === spec.name) editor.view.dispatch(editor.state.tr.delete(p, p + n.nodeSize));
          editor.view.focus();
        };
        const draw = () => {
          cleanup?.();
          cleanup = spec.render(dom, current.attrs, (p) => patchAttrs(editor, pos, current.attrs, p), { editor, getPos: pos, remove });
          if (spec.track) addHistoryButton(dom, String(current.attrs.bid || ""));
          // Every block gets a delete button in its hover toolbar
          dom.querySelectorAll<HTMLElement>("[data-del-block]:not([data-wired])").forEach((b) => {
            b.dataset.wired = "1";
            b.addEventListener("click", (e) => {
              e.stopPropagation();
              remove();
            });
          });
        };
        draw();
        // Tracked blocks need a unique id (and weekly ones the week they belong to)
        const owner = {};
        let ownBid = "";
        if (spec.track) {
          const claimed = claimedBids.get(editor) || new Map<string, object>();
          claimedBids.set(editor, claimed);
          const bid = String(node.attrs.bid || "");
          const fix: Attrs = {};
          if (!bid || claimed.has(bid)) fix.bid = newBid();
          if (spec.track === "weekly" && !node.attrs.period) fix.period = isoWeek(new Date());
          ownBid = String(fix.bid || bid);
          claimed.set(ownBid, owner);
          if (Object.keys(fix).length) {
            setTimeout(() => {
              const p = pos();
              if (editor.isDestroyed || typeof p !== "number") return;
              const n = editor.state.doc.nodeAt(p);
              if (!n || n.type.name !== spec.name) return;
              editor.view.dispatch(editor.state.tr.setNodeMarkup(p, undefined, { ...n.attrs, ...fix }).setMeta("addToHistory", false));
            }, 0);
          }
        }
        // Blocks can ask for a redraw without changing attrs (e.g. toggling edit mode)
        dom.addEventListener("lk-redraw", draw);
        // A double or triple click on a label of the block must not paint its words blue (fields keep it)
        dom.addEventListener("mousedown", (e) => {
          if (e.detail > 1 && !(e.target as HTMLElement).closest("input, textarea, select, [contenteditable='true']")) e.preventDefault();
        });
        return {
          dom,
          stopEvent: (e) => {
            if (e.type === "contextmenu") return false;
            const t = e.target as HTMLElement | null;
            if (e.type.startsWith("drag")) return !!t?.closest("[data-own-drag]");
            // a press on a task / card that can be dragged inside the block belongs to the block:
            // the editor would select the whole block (all its text painted blue) while it is dragged
            if (e.type === "mousedown") {
              const d = t?.closest<HTMLElement>('[draggable="true"]');
              if (d && d !== dom && dom.contains(d)) return true;
            }
            return !!t?.closest("input, textarea, button, select, a, [data-stop]");
          },
          ignoreMutation: () => true,
          update(updated) {
            if (updated.type.name !== spec.name) return false;
            const changed = !sameAttrs(updated.attrs, current.attrs);
            if (spec.track && updated.attrs.bid && updated.attrs.bid !== ownBid) {
              const claimed = claimedBids.get(editor);
              if (claimed?.get(ownBid) === owner) claimed.delete(ownBid);
              ownBid = String(updated.attrs.bid);
              claimed?.set(ownBid, owner);
            }
            current = updated;
            if (changed) draw();
            return true;
          },
          destroy() {
            cleanup?.();
            const claimed = claimedBids.get(editor);
            if (claimed?.get(ownBid) === owner) claimed.delete(ownBid);
          },
        };
      };
    },
    addStorage() {
      return {
        markdown: {
          serialize(state: MdState, node: { attrs: Attrs }) {
            const parts = Object.entries(spec.attrs)
              .filter(([key]) => !OPTIONAL.has(key) || String(node.attrs[key] ?? ""))
              .map(([key, [dataAttr]]) => `${dataAttr}="${escapeAttr(String(node.attrs[key] ?? ""))}"`)
              .join(" ");
            state.write(`<div ${spec.marker}="true" ${parts}></div>`);
            state.closeBlock(node);
          },
          parse: {},
        },
      };
    },
  });
}

/** "Geçmiş" in the hover toolbar of tracked blocks: opens what was done with this block. */
function addHistoryButton(dom: HTMLElement, bid: string) {
  const tools = dom.querySelector<HTMLElement>(".vb-tools");
  if (!tools || tools.querySelector("[data-hist]")) return;
  const b = document.createElement("button");
  b.type = "button";
  b.className = "blk-tool-icon";
  b.dataset.hist = "";
  b.title = t("mblk.historyTip");
  b.innerHTML = icons.history;
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    window.dispatchEvent(new CustomEvent("lk-block-history", { detail: { bid } }));
  });
  tools.insertBefore(b, tools.querySelector("[data-col], [data-del-block]"));
}

/** Text inputs inside blocks must not trigger editor shortcuts. */
export function guardInput(el: HTMLInputElement | HTMLTextAreaElement, onCommit: (v: string) => void) {
  (el as HTMLElement).addEventListener("keydown", (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === "Enter" && el instanceof HTMLInputElement) el.blur();
  });
  el.addEventListener("change", () => onCommit(el.value));
}

function pickColor(btn: HTMLElement, title: string, initial: string, onPick: (hex: string) => void) {
  const r = btn.getBoundingClientRect();
  openColorStudioPopover({ x: r.left - 180, y: r.bottom + 6 }, { title, initialColor: initial, onPick: (hex) => onPick(hex || initial) });
}

/** Grows a one-line textarea with its text (wrapped tasks instead of clipped ones). */
export function fitTextarea(el: HTMLTextAreaElement) {
  if ((typeof CSS !== "undefined" && CSS.supports?.("field-sizing", "content")) || !el.isConnected) return; // the browser sizes it itself
  el.style.height = "auto";
  if (el.scrollHeight) el.style.height = `${el.scrollHeight}px`;
}

export function parseList<T>(raw: unknown, fallback: T[]): T[] {
  try {
    const v = JSON.parse(String(raw || ""));
    return Array.isArray(v) ? v : fallback;
  } catch {
    return fallback;
  }
}

/** Cycles through a list of variants: returns [current label, next value]. */
export function cycle<T extends string>(order: T[], labels: Record<T, string>, current: unknown): [string, T] {
  const i = Math.max(0, order.indexOf(current as T));
  return [labels[order[i]], order[(i + 1) % order.length]];
}

/** Delete button of a block; built when used, so its tip follows the chosen language. */
export const DEL_BTN = { toString: () => `<button type="button" class="blk-tool-icon danger" data-del-block title="${t("mblk.delBlock")}">${icons.trash}</button>` } as unknown as string;
export const colorBtn = (c: string, title = t("edm.color")) => `<button type="button" class="blk-tool-color" data-col style="background:${c};" title="${title}"></button>`;

export function wireColor(dom: HTMLElement, title: string, current: string, patch: Patch, key = "color") {
  dom.querySelector<HTMLElement>("[data-col]")?.addEventListener("click", (e) => {
    e.stopPropagation();
    pickColor(e.currentTarget as HTMLElement, title, current, (hex) => patch({ [key]: hex }));
  });
}

export function wireVariant(dom: HTMLElement, next: string, patch: Patch, key = "variant") {
  dom.querySelector<HTMLElement>("[data-var]")?.addEventListener("click", (e) => {
    e.stopPropagation();
    patch({ [key]: next });
  });
}

export function hashHue(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h % 360;
}

/* ---------- 1. Table of contents ---------- */
export const TocBlock = simpleBlock({
  name: "tocBlock",
  marker: "data-toc",
  attrs: {
    title: ["data-title", () => t("edm.toc")],
    variant: ["data-variant", "plain"],
  },
  render(dom, attrs, patch, { editor, remove }) {
    const [label, next] = cycle(["plain", "card", "numbered"], { plain: t("mblk.plain"), card: t("vblk.card"), numbered: t("mblk.numbered") }, attrs.variant);
    dom.className = `viz-block viz-toc toc-${attrs.variant || "plain"}`;
    const draw = () => {
      const heads: { level: number; text: string; pos: number; banner?: boolean }[] = [];
      editor.state.doc.descendants((n, p) => {
        if (n.type.name === "heading" && n.textContent.trim()) heads.push({ level: n.attrs.level, text: n.textContent.trim(), pos: p });
        // A banner is a section heading too
        if (n.type.name === "bannerBlock" && String(n.attrs.title || "").trim()) heads.push({ level: 1, text: String(n.attrs.title).trim(), pos: p, banner: true });
        return n.type.name !== "heading";
      });
      // The first H1 is the page title; leave it out of the list
      if (heads[0]?.level === 1 && !heads[0].banner) heads.shift();
      const min = Math.min(...heads.map((h) => h.level), 3);
      let n1 = 0;
      dom.innerHTML = `
        <div class="toc-head">
          <input class="toc-title" value="${escapeAttr(String(attrs.title || ""))}" placeholder="${t("edm.toc")}" />
          <div class="vb-tools"><button type="button" class="blk-tool-pill" data-var>${label}</button>${DEL_BTN}</div>
        </div>
        ${
          heads.length
            ? `<div class="toc-list">${heads
                .map((h) => {
                  const lvl = h.level - min + 1;
                  if (lvl === 1) n1++;
                  return `<a class="toc-item toc-l${lvl}" data-pos="${h.pos}">${lvl === 1 ? `<span class="toc-num">${n1}</span>` : ""}<span>${escapeHtml(h.text)}</span></a>`;
                })
                .join("")}</div>`
            : `<div class="toc-empty">${t("mblk.tocEmpty")}</div>`
        }`;
      guardInput(dom.querySelector(".toc-title")!, (v) => patch({ title: v }));
      wireVariant(dom, next, patch);
      dom.querySelectorAll<HTMLElement>(".toc-item").forEach((a) =>
        a.addEventListener("click", (e) => {
          e.preventDefault();
          const el = editor.view.nodeDOM(Number(a.dataset.pos));
          if (el instanceof HTMLElement) {
            el.scrollIntoView({ behavior: "smooth", block: "start" });
            el.classList.add("lk-flash");
            window.setTimeout(() => el.classList.remove("lk-flash"), 1200);
          }
        })
      );
      const del = dom.querySelector<HTMLElement>("[data-del-block]");
      if (del) {
        del.dataset.wired = "1";
        del.addEventListener("click", (e) => {
          e.stopPropagation();
          remove();
        });
      }
    };
    draw();
    let timer = 0;
    const onUpdate = () => {
      if (dom.contains(document.activeElement)) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(draw, 250);
    };
    editor.on("update", onUpdate);
    return () => {
      window.clearTimeout(timer);
      editor.off("update", onUpdate);
    };
  },
});

/* ---------- 2. Countdown ---------- */
function daysUntil(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const target = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

function isoInDays(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function trDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? fmtDate(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12), { day: "numeric", month: "long", year: "numeric" }) : iso;
}

export const CountdownBlock = simpleBlock({
  name: "countdownBlock",
  marker: "data-countdown",
  attrs: {
    title: ["data-title", () => t("mblk.examDay")],
    date: ["data-date", ""],
    color: ["data-color", "#2383e2"],
    variant: ["data-variant", "card"],
  },
  render(dom, attrs, patch) {
    const accent = resolveBlockAccentColor(String(attrs.color || ""), "#2383e2");
    const date = String(attrs.date || "") || isoInDays(30);
    const days = daysUntil(date);
    const variant = String(attrs.variant || "card");
    const [label, next] = cycle(["card", "hero", "minimal"], { card: t("vblk.card"), hero: t("mblk.big"), minimal: t("mblk.plain") }, variant);
    dom.className = `viz-block viz-countdown cd-${variant}`;
    dom.style.setProperty("--blk-accent", accent);
    const big = days === null ? "–" : String(Math.abs(days));
    const sub = days === null ? t("mblk.pickDate") : days === 0 ? t("mblk.todayBang") : days > 0 ? t("mblk.daysLeft") : t("mblk.daysAgo");
    const weeks = days !== null && Math.abs(days) >= 14 ? `≈ ${tn("mblk.weeks", Math.round(Math.abs(days) / 7))}` : "";
    dom.innerHTML = `
      <div class="cd-num ${days === 0 ? "today" : days !== null && days < 0 ? "past" : ""}">${days === 0 ? icons.star : big}<small>${days === 0 ? "" : sub}</small></div>
      <div class="cd-main">
        <input class="cd-title" value="${escapeAttr(String(attrs.title || ""))}" placeholder="${t("mblk.whenPh")}" />
        <div class="cd-sub">${[variant === "hero" ? "" : `<span class="cd-label">${sub}</span>`, weeks ? `<span>${weeks}</span>` : "", `<span>${escapeHtml(trDate(date))}</span>`]
          .filter(Boolean)
          .join(`<span class="cd-dot">·</span>`)}</div>
      </div>
      <div class="vb-tools">
        <input type="date" class="cd-date" value="${escapeAttr(date)}" title="${t("mblk.date")}" />
        <button type="button" class="blk-tool-pill" data-var>${label}</button>
        ${colorBtn(accent)}${DEL_BTN}
      </div>`;
    if (!attrs.date) queueMicrotask(() => patch({ date }));
    guardInput(dom.querySelector(".cd-title")!, (v) => patch({ title: v }));
    const di = dom.querySelector<HTMLInputElement>(".cd-date")!;
    di.addEventListener("keydown", (e) => e.stopPropagation());
    di.addEventListener("change", () => di.value && patch({ date: di.value }));
    wireVariant(dom, next, patch);
    wireColor(dom, t("mblk.cdColor"), accent, patch);
  },
});

/* ---------- 3. Link card (bookmark) ---------- */
export function normalizeUrl(raw: string): string {
  const t = raw.trim();
  if (!t) return "";
  if (/^https?:\/\//i.test(t)) return t;
  if (/^[\w-]+(\.[\w-]+)+/.test(t)) return `https://${t}`;
  return "";
}

let openExternal: (url: string) => void = (url) => window.open(url, "_blank", "noopener");
/** The app injects the Tauri opener here; the browser demo falls back to window.open. */
export function setExternalOpener(fn: (url: string) => void) {
  openExternal = fn;
}
export function openExternalUrl(url: string) {
  openExternal(url);
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export const LinkCardBlock = simpleBlock({
  name: "linkCardBlock",
  marker: "data-linkcard",
  attrs: {
    url: ["data-url", ""],
    title: ["data-title", ""],
    desc: ["data-desc", ""],
    variant: ["data-variant", "card"],
  },
  render(dom, attrs, patch, { remove }) {
    const url = String(attrs.url || "");
    const variant = String(attrs.variant || "card");
    const editing = dom.dataset.editing === "1" || !url;

    if (editing) {
      dom.className = "viz-block viz-linkcard lc-editing";
      dom.innerHTML = `
        <div class="lc-edit-row">
          <span class="lc-ico">${icons.link}</span>
          <input class="lc-url-inp" value="${escapeAttr(url)}" placeholder="${t("mblk.pasteLink")}" />
        </div>
        ${
          url
            ? `<input class="lc-title-inp" value="${escapeAttr(String(attrs.title || ""))}" placeholder="${t("mblk.title")}" />
               <input class="lc-desc-inp" value="${escapeAttr(String(attrs.desc || ""))}" placeholder="${t("mblk.shortDesc")}" />
               <div class="lc-edit-actions"><button type="button" class="btn btn-primary lc-done">${t("mblk.done")}</button></div>`
            : `<div class="lc-hint">${t("mblk.lcHint")}</div>`
        }
        <div class="vb-tools">${DEL_BTN}</div>`;
      const inp = dom.querySelector<HTMLInputElement>(".lc-url-inp")!;
      const ti = dom.querySelector<HTMLInputElement>(".lc-title-inp");
      const de = dom.querySelector<HTMLInputElement>(".lc-desc-inp");
      const save = () => {
        const u = normalizeUrl(inp.value);
        if (!u) {
          inp.classList.add("invalid");
          inp.focus();
          return;
        }
        dom.dataset.editing = "";
        const title = ti?.value.trim() || (u === url ? String(attrs.title || "") : "") || hostOf(u);
        const p: Attrs = { url: u, title, desc: de ? de.value : String(attrs.desc || "") };
        if (sameAttrs({ ...attrs, ...p }, attrs)) {
          // nothing changed: just leave edit mode
          dom.dispatchEvent(new CustomEvent("lk-redraw"));
          return;
        }
        patch(p);
      };
      for (const el of [inp, ti, de]) {
        el?.addEventListener("keydown", (e) => {
          e.stopPropagation();
          if (e.key === "Enter") {
            e.preventDefault();
            save();
          } else if (e.key === "Escape" && url) {
            dom.dataset.editing = "";
            dom.dispatchEvent(new CustomEvent("lk-redraw"));
          } else if (e.key === "Backspace" && el === inp && !inp.value && !url) {
            e.preventDefault();
            remove();
          }
        });
      }
      dom.querySelector(".lc-done")?.addEventListener("click", (e) => {
        e.stopPropagation();
        save();
      });
      // Focus only when the user is inserting the card (empty), never while just opening the note
      if (!url && document.activeElement?.closest(".ProseMirror, .slash-menu, .element-dock")) setTimeout(() => inp.focus(), 30);
      return;
    }

    const host = hostOf(url);
    const hue = hashHue(host);
    const letter = (host.replace(/[^a-z0-9]/gi, "")[0] || "?").toUpperCase();
    const [vLabel, vNext] = cycle(["card", "compact", "cover"], { card: t("vblk.card"), compact: t("mblk.oneLine"), cover: t("mblk.withCover") }, variant);
    dom.className = `viz-block viz-linkcard lc-${variant}`;
    dom.style.setProperty("--lc-hue", String(hue));
    const fav = `<span class="lc-fav"><img src="https://${escapeAttr(host)}/favicon.ico" alt="" loading="lazy" referrerpolicy="no-referrer" /><b>${escapeHtml(letter)}</b></span>`;
    dom.innerHTML = `
      <div class="lc-link" data-stop role="link" tabindex="0" title="${escapeAttr(t("mblk.openInBrowser", { url }))}">
        <div class="lc-body">
          <div class="lc-title">${escapeHtml(String(attrs.title || host))}</div>
          ${attrs.desc && variant !== "compact" ? `<div class="lc-desc">${escapeHtml(String(attrs.desc))}</div>` : ""}
          <div class="lc-url">${fav}<span class="lc-host">${escapeHtml(host)}</span><span class="lc-path">${escapeHtml(url.replace(/^https?:\/\/(www\.)?[^/]+/, ""))}</span></div>
        </div>
        ${variant === "compact" ? `<span class="lc-arrow">${icons.arrowUpRight}</span>` : `<div class="lc-thumb"><span class="lc-thumb-letter">${escapeHtml(letter)}</span><span class="lc-thumb-host">${escapeHtml(host)}</span></div>`}
      </div>
      <div class="vb-tools">
        <button type="button" class="blk-tool-pill" data-var>${vLabel}</button>
        <button type="button" class="blk-tool-icon" data-edit title="${t("common.edit")}">${icons.edit}</button>
        ${DEL_BTN}
      </div>`;
    dom.querySelectorAll<HTMLImageElement>(".lc-fav img").forEach((img) => {
      img.addEventListener("load", () => img.parentElement?.classList.add("has-img"));
      img.addEventListener("error", () => img.remove());
    });
    const link = dom.querySelector<HTMLElement>(".lc-link")!;
    const open = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      openExternal(url);
    };
    link.addEventListener("click", open);
    link.addEventListener("keydown", (e) => {
      if (e.key === "Enter") open(e);
    });
    wireVariant(dom, vNext, patch);
    dom.querySelector("[data-edit]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      dom.dataset.editing = "1";
      dom.dispatchEvent(new CustomEvent("lk-redraw"));
    });
  },
});

/* ---------- 4. Habit tracker (one week) ---------- */
interface Habit { name: string; days: boolean[] }
const WEEK = () => Array.from({ length: 7 }, (_, i) => weekdayShort(i));
const DEFAULT_HABITS = (): Habit[] => [
  { name: t("mblk.hb1"), days: [true, true, false, false, false, false, false] },
  { name: t("mblk.hb2"), days: [true, false, false, false, false, false, false] },
  { name: t("mblk.hb3"), days: [false, false, false, false, false, false, false] },
];

export function parseHabits(raw: string): Habit[] {
  return parseList<Habit>(raw, DEFAULT_HABITS()).map((h) => ({
    name: String(h?.name ?? ""),
    days: Array.from({ length: 7 }, (_, i) => !!h?.days?.[i]),
  }));
}

export const HabitBlock = simpleBlock({
  name: "habitBlock",
  marker: "data-habits",
  track: "weekly",
  attrs: {
    title: ["data-title", () => t("mblk.habitsTitle")],
    items: ["data-items", () => JSON.stringify(DEFAULT_HABITS())],
    color: ["data-color", "#0f7b6c"],
    variant: ["data-variant", "check"],
  },
  render(dom, attrs, patch) {
    const accent = resolveBlockAccentColor(String(attrs.color || ""), "#0f7b6c");
    const habits = parseHabits(String(attrs.items || ""));
    const save = (list: Habit[]) => patch({ items: JSON.stringify(list) });
    const variant = String(attrs.variant || "check");
    const [vLabel, vNext] = cycle(["check", "dots", "heat"], { check: t("mblk.boxes"), dots: t("mblk.dots"), heat: t("mblk.heat") }, variant);
    const hpw = periodWeek(String(attrs.period || ""));
    const todayIdx = !hpw || hpw === isoWeek(new Date()) ? (new Date().getDay() + 6) % 7 : -1;
    const total = habits.length * 7;
    const done = habits.reduce((s, h) => s + h.days.filter(Boolean).length, 0);
    const pct = total ? Math.round((done / total) * 100) : 0;
    dom.className = `viz-block viz-habit hb-${variant}`;
    dom.style.setProperty("--blk-accent", accent);
    dom.innerHTML = `
      <div class="hb-head">
        <input class="hb-title" value="${escapeAttr(String(attrs.title || ""))}" placeholder="${t("mblk.title")}" />
        <span class="hb-score" title="${t("mblk.doneThisWeek")}">${done}/${total} · ${t("stats.percent", { n: pct })}</span>
      </div>
      <div class="hb-grid">
        <div></div>${WEEK().map((d, i) => `<div class="hb-day ${i === todayIdx ? "today" : ""}">${d}</div>`).join("")}<div class="hb-streak-h">${t("mblk.streak")}</div><div></div>
        ${habits
          .map((h, r) => {
            const count = h.days.filter(Boolean).length;
            return `
          <input class="hb-name" data-r="${r}" value="${escapeAttr(h.name)}" placeholder="${t("edm.habit")}" />
          ${h.days
            .map((on, c) => `<button type="button" class="hb-cell ${on ? "on" : ""} ${c === todayIdx ? "today" : ""}" data-r="${r}" data-c="${c}" aria-pressed="${on}">${on && variant === "check" ? icons.check : ""}</button>`)
            .join("")}
          <span class="hb-count">${count}/7</span>
          <button type="button" class="hb-del" data-del="${r}" title="${t("mblk.delRow")}">×</button>`;
          })
          .join("")}
      </div>
      <div class="hb-bar"><div style="width:${pct}%"></div></div>
      <div class="hb-foot">
        <button type="button" class="hb-add">${t("mblk.addHabit")}</button>
      </div>
      <div class="vb-tools">
        <button type="button" class="blk-tool-pill" data-var>${vLabel}</button>
        <button type="button" class="blk-tool-pill" data-reset title="${t("mblk.archiveTip")}">${t("mblk.archiveReset")}</button>
        ${colorBtn(accent)}${DEL_BTN}
      </div>`;
    guardInput(dom.querySelector(".hb-title")!, (v) => patch({ title: v }));
    dom.querySelectorAll<HTMLInputElement>(".hb-name").forEach((inp) =>
      guardInput(inp, (v) => {
        habits[Number(inp.dataset.r)].name = v;
        save(habits);
      })
    );
    dom.querySelectorAll<HTMLElement>(".hb-cell").forEach((b) =>
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        const r = Number(b.dataset.r), c = Number(b.dataset.c);
        habits[r].days[c] = !habits[r].days[c];
        save(habits);
      })
    );
    dom.querySelectorAll<HTMLElement>("[data-del]").forEach((b) =>
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        habits.splice(Number(b.dataset.del), 1);
        save(habits);
      })
    );
    dom.querySelector(".hb-add")!.addEventListener("click", (e) => {
      e.stopPropagation();
      save([...habits, { name: "", days: Array(7).fill(false) }]);
      requestAnimationFrame(() => {
        const names = dom.querySelectorAll<HTMLInputElement>(".hb-name");
        names[names.length - 1]?.focus();
      });
    });
    dom.querySelector("[data-reset]")!.addEventListener("click", (e) => {
      e.stopPropagation();
      patch(archivedAttrs("habit", attrs));
    });
    wireVariant(dom, vNext, patch);
    wireColor(dom, t("mblk.habitColor"), accent, patch);
  },
});

/* ---------- 5. Sticky note ---------- */
const STICKY_COLORS = ["#fbf3db", "#e8f3ec", "#e7f0fb", "#f9e8f0", "#f1ecfa", "#fbecdd"];

export const StickyBlock = simpleBlock({
  name: "stickyBlock",
  marker: "data-sticky",
  attrs: {
    text: ["data-text", ""],
    color: ["data-color", "#fbf3db"],
    tilt: ["data-tilt", "left"],
  },
  render(dom, attrs, patch) {
    const bg = resolveBlockAccentColor(String(attrs.color || ""), "#fbf3db");
    const tilt = attrs.tilt === "right" ? "right" : attrs.tilt === "none" ? "none" : "left";
    dom.className = `viz-block viz-sticky tilt-${tilt}`;
    dom.style.setProperty("--sticky-bg", bg);
    dom.innerHTML = `
      <span class="st-pin"></span>
      <textarea class="st-text" rows="3" placeholder="${t("mblk.quickNote")}">${escapeHtml(String(attrs.text || ""))}</textarea>
      <div class="vb-tools">
        ${STICKY_COLORS.map((c) => `<button type="button" class="st-swatch ${c === bg ? "on" : ""}" data-sw="${c}" style="background:${c}"></button>`).join("")}
        ${colorBtn(bg, t("mblk.customColor"))}
        <button type="button" class="blk-tool-pill" data-tilt>${tilt === "left" ? t("mblk.tiltLeft") : tilt === "right" ? t("mblk.tiltRight") : t("mblk.straight")}</button>
        ${DEL_BTN}
      </div>`;
    const ta = dom.querySelector<HTMLTextAreaElement>(".st-text")!;
    const fit = () => {
      ta.style.height = "auto";
      ta.style.height = `${ta.scrollHeight}px`;
    };
    requestAnimationFrame(fit);
    ta.addEventListener("input", fit);
    guardInput(ta, (v) => patch({ text: v }));
    dom.querySelectorAll<HTMLElement>("[data-sw]").forEach((b) =>
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        patch({ color: b.dataset.sw! });
      })
    );
    wireColor(dom, t("mblk.paperColor"), bg, patch);
    dom.querySelector("[data-tilt]")!.addEventListener("click", (e) => {
      e.stopPropagation();
      const order = ["left", "right", "none"];
      patch({ tilt: order[(order.indexOf(tilt) + 1) % order.length] });
    });
  },
});

/* ---------- 6. Kanban board ---------- */
interface KanbanCol { title: string; color: string; cards: string[] }
const DEFAULT_KANBAN = (): KanbanCol[] => [
  { title: t("mblk.kTodo"), color: "#9b9a97", cards: [t("mblk.kReport"), t("mblk.kSlides")] },
  { title: t("mblk.kDoing"), color: "#2383e2", cards: [t("mblk.kCircuit")] },
  { title: t("mblk.done"), color: "#0f7b6c", cards: [t("mblk.kMaterials")] },
];

export const KanbanBlock = simpleBlock({
  name: "kanbanBlock",
  marker: "data-kanban",
  track: "list",
  attrs: {
    title: ["data-title", () => t("mblk.kanbanTitle")],
    items: ["data-items", () => JSON.stringify(DEFAULT_KANBAN())],
    variant: ["data-variant", "soft"],
  },
  render(dom, attrs, patch) {
    const cols = parseList<KanbanCol>(attrs.items, DEFAULT_KANBAN()).map((c) => ({
      title: String(c?.title ?? ""),
      color: resolveBlockAccentColor(String(c?.color || ""), "#9b9a97"),
      cards: Array.isArray(c?.cards) ? c.cards.map(String) : [],
    }));
    const save = () => patch({ items: JSON.stringify(cols) });
    const variant = String(attrs.variant || "soft");
    const [vLabel, vNext] = cycle(["soft", "lined", "dark"], { soft: t("mblk.soft"), lined: t("mblk.striped"), dark: t("mblk.darkCard") }, variant);
    const total = cols.reduce((s, c) => s + c.cards.length, 0);
    const doneCount = cols.length ? cols[cols.length - 1].cards.length : 0;
    dom.className = `viz-block viz-kanban kb-${variant}`;
    dom.innerHTML = `
      <div class="kb-head">
        <input class="kb-title" value="${escapeAttr(String(attrs.title || ""))}" placeholder="${t("mblk.boardName")}" />
        <span class="kb-meta">${t("mblk.doneOf", { done: doneCount, total })}</span>
      </div>
      <div class="kb-cols" style="--kb-n:${cols.length}">
        ${cols
          .map(
            (c, ci) => `
          <div class="kb-col" data-ci="${ci}" data-own-drag style="--kb-col:${c.color}">
            <div class="kb-col-head">
              <button type="button" class="kb-dot" data-colc="${ci}" title="${t("mblk.colColor")}"></button>
              <input class="kb-col-title" data-ci="${ci}" value="${escapeAttr(c.title)}" />
              <span class="kb-count">${c.cards.length}</span>
              ${cols.length > 1 ? `<button type="button" class="kb-col-del" data-coldel="${ci}" title="${t("mblk.delCol")}">×</button>` : ""}
            </div>
            <div class="kb-cards">
              ${c.cards
                .map(
                  (card, ki) => `<div class="kb-card" draggable="true" data-own-drag data-ci="${ci}" data-ki="${ki}">
                    <input class="kb-card-inp" data-ci="${ci}" data-ki="${ki}" value="${escapeAttr(card)}" />
                    <div class="kb-card-acts">
                      ${ci > 0 ? `<button type="button" data-mv="${ci}:${ki}:-1" title="${t("mblk.moveLeft")}">${icons.arrowLeft}</button>` : ""}
                      ${ci < cols.length - 1 ? `<button type="button" data-mv="${ci}:${ki}:1" title="${t("mblk.moveRight")}">${icons.arrowRight}</button>` : ""}
                      <button type="button" data-kdel="${ci}:${ki}" title="${t("mblk.delCard")}">×</button>
                    </div>
                  </div>`
                )
                .join("")}
            </div>
            <button type="button" class="kb-add" data-add="${ci}">+ ${t("vblk.card")}</button>
          </div>`
          )
          .join("")}
      </div>
      <div class="vb-tools">
        <button type="button" class="blk-tool-pill" data-addcol>${t("mblk.addCol")}</button>
        <button type="button" class="blk-tool-pill" data-var>${vLabel}</button>
        ${DEL_BTN}
      </div>`;
    guardInput(dom.querySelector(".kb-title")!, (v) => patch({ title: v }));
    dom.querySelectorAll<HTMLInputElement>(".kb-col-title").forEach((i) =>
      guardInput(i, (v) => {
        cols[Number(i.dataset.ci)].title = v;
        save();
      })
    );
    dom.querySelectorAll<HTMLInputElement>(".kb-card-inp").forEach((i) =>
      guardInput(i, (v) => {
        const ci = Number(i.dataset.ci), ki = Number(i.dataset.ki);
        if (v.trim()) cols[ci].cards[ki] = v;
        else cols[ci].cards.splice(ki, 1);
        save();
      })
    );
    const on = (sel: string, fn: (el: HTMLElement) => void) =>
      dom.querySelectorAll<HTMLElement>(sel).forEach((el) =>
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          fn(el);
        })
      );
    on("[data-add]", (el) => {
      const ci = Number(el.dataset.add);
      cols[ci].cards.push(t("mblk.newCard"));
      save();
      requestAnimationFrame(() => {
        const inputs = dom.querySelectorAll<HTMLInputElement>(`.kb-card-inp[data-ci="${ci}"]`);
        const last = inputs[inputs.length - 1];
        last?.focus();
        last?.select();
      });
    });
    on("[data-mv]", (el) => {
      const [ci, ki, d] = el.dataset.mv!.split(":").map(Number);
      const [card] = cols[ci].cards.splice(ki, 1);
      cols[ci + d].cards.push(card);
      save();
    });
    on("[data-kdel]", (el) => {
      const [ci, ki] = el.dataset.kdel!.split(":").map(Number);
      cols[ci].cards.splice(ki, 1);
      save();
    });
    on("[data-coldel]", (el) => {
      cols.splice(Number(el.dataset.coldel), 1);
      save();
    });
    on("[data-addcol]", () => {
      if (cols.length >= 5) return;
      cols.push({ title: t("mblk.newCol"), color: "#9065b0", cards: [] });
      save();
    });
    on("[data-colc]", (el) => {
      const ci = Number(el.dataset.colc);
      pickColor(el, t("mblk.colColor"), cols[ci].color, (hex) => {
        cols[ci].color = hex;
        save();
      });
    });
    wireVariant(dom, vNext, patch);
    // Drag cards between columns (and reorder inside a column): drop on a card = place it before
    // that card, drop on the empty part of a column = append. Custom MIME type so ProseMirror
    // never pastes the payload as text when the card is dropped elsewhere on the page.
    let drag: { ci: number; ki: number } | null = null;
    const clearMarks = () =>
      dom.querySelectorAll(".kb-col.drop, .kb-card.drop-before").forEach((el) => el.classList.remove("drop", "drop-before"));
    dom.querySelectorAll<HTMLElement>(".kb-card").forEach((card) => {
      card.addEventListener("dragstart", (e) => {
        e.stopPropagation();
        drag = { ci: Number(card.dataset.ci), ki: Number(card.dataset.ki) };
        e.dataTransfer?.setData("application/x-lernkern-kanban", `${drag.ci}:${drag.ki}`);
        if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
        card.classList.add("dragging");
      });
      card.addEventListener("dragend", () => {
        card.classList.remove("dragging");
        clearMarks();
        drag = null;
      });
    });
    dom.querySelectorAll<HTMLElement>(".kb-col").forEach((col) => {
      col.addEventListener("dragover", (e) => {
        if (!drag) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
        clearMarks();
        col.classList.add("drop");
        const over = (e.target as HTMLElement).closest<HTMLElement>(".kb-card");
        if (over && !over.classList.contains("dragging")) over.classList.add("drop-before");
      });
      col.addEventListener("dragleave", (e) => {
        if (!col.contains(e.relatedTarget as globalThis.Node)) col.classList.remove("drop");
      });
      col.addEventListener("drop", (e) => {
        e.preventDefault();
        e.stopPropagation();
        clearMarks();
        if (!drag) return;
        const to = Number(col.dataset.ci);
        const over = (e.target as HTMLElement).closest<HTMLElement>(".kb-card");
        let at = over ? Number(over.dataset.ki) : cols[to].cards.length;
        const { ci, ki } = drag;
        drag = null;
        if (!cols[ci]?.cards[ki]) return;
        if (ci === to && ki < at) at -= 1; // removing the card shifts later cards up
        if (ci === to && ki === at) return;
        const [moved] = cols[ci].cards.splice(ki, 1);
        cols[to].cards.splice(Math.min(at, cols[to].cards.length), 0, moved);
        save();
      });
    });
  },
});

/* ---------- 7. Card grid (feature / info cards) ---------- */
interface InfoCard { icon: string; title: string; text: string; color: string }
const CARD_ICONS = ["zap", "target", "star", "info", "calendar", "clock", "trendingUp", "code", "db", "layers", "check", "alert", "link", "pen"] as const;
const DEFAULT_CARDS = (): InfoCard[] => [
  { icon: "zap", title: t("mblk.c1"), text: t("mblk.c1t"), color: "#2383e2" },
  { icon: "target", title: t("vblk.target"), text: t("mblk.c2t"), color: "#d9730d" },
  { icon: "check", title: t("mblk.c3"), text: t("mblk.c3t"), color: "#0f7b6c" },
];

export const CardsBlock = simpleBlock({
  name: "cardsBlock",
  marker: "data-cards",
  attrs: {
    items: ["data-items", () => JSON.stringify(DEFAULT_CARDS())],
    variant: ["data-variant", "soft"],
  },
  render(dom, attrs, patch) {
    const cards = parseList<InfoCard>(attrs.items, DEFAULT_CARDS()).map((c) => ({
      icon: CARD_ICONS.includes(c?.icon as (typeof CARD_ICONS)[number]) ? c.icon : "zap",
      title: String(c?.title ?? ""),
      text: String(c?.text ?? ""),
      color: resolveBlockAccentColor(String(c?.color || ""), "#2383e2"),
    }));
    const save = () => patch({ items: JSON.stringify(cards) });
    const variant = String(attrs.variant || "soft");
    const [vLabel, vNext] = cycle(["soft", "outline", "solid", "glass"], { soft: t("mblk.soft"), outline: t("vblk.frame"), solid: t("mblk.filled"), glass: t("vblk.glass") }, variant);
    dom.className = `viz-block viz-cards cg-${variant}`;
    dom.innerHTML = `
      <div class="cg-grid">
        ${cards
          .map(
            (c, i) => `
          <div class="cg-card" style="--cg:${c.color}">
            <button type="button" class="cg-icon" data-ico="${i}" title="${t("mblk.changeIcon")}">${(icons as Record<string, string>)[c.icon] || icons.zap}</button>
            <input class="cg-title" data-i="${i}" value="${escapeAttr(c.title)}" placeholder="${t("mblk.title")}" />
            <textarea class="cg-text" data-i="${i}" rows="2" placeholder="${t("mblk.desc")}">${escapeHtml(c.text)}</textarea>
            <div class="cg-acts">
              <button type="button" class="cg-color" data-cc="${i}" style="background:${c.color}" title="${t("mblk.cardColor")}"></button>
              ${cards.length > 1 ? `<button type="button" class="cg-del" data-cdel="${i}" title="${t("mblk.delCard")}">×</button>` : ""}
            </div>
          </div>`
          )
          .join("")}
      </div>
      <div class="vb-tools">${cards.length < 6 ? `<button type="button" class="blk-tool-pill" data-cadd>+ ${t("vblk.card")}</button>` : ""}<button type="button" class="blk-tool-pill" data-var>${vLabel}</button>${DEL_BTN}</div>`;
    dom.querySelectorAll<HTMLInputElement>(".cg-title").forEach((i) => guardInput(i, (v) => { cards[Number(i.dataset.i)].title = v; save(); }));
    dom.querySelectorAll<HTMLTextAreaElement>(".cg-text").forEach((t) => {
      const fit = () => { t.style.height = "auto"; t.style.height = `${t.scrollHeight}px`; };
      requestAnimationFrame(fit);
      t.addEventListener("input", fit);
      guardInput(t, (v) => { cards[Number(t.dataset.i)].text = v; save(); });
    });
    dom.querySelectorAll<HTMLElement>("[data-ico]").forEach((b) =>
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        const c = cards[Number(b.dataset.ico)];
        c.icon = CARD_ICONS[(CARD_ICONS.indexOf(c.icon as (typeof CARD_ICONS)[number]) + 1) % CARD_ICONS.length];
        save();
      })
    );
    dom.querySelectorAll<HTMLElement>("[data-cc]").forEach((b) =>
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        const c = cards[Number(b.dataset.cc)];
        pickColor(b, t("mblk.cardColor"), c.color, (hex) => { c.color = hex; save(); });
      })
    );
    dom.querySelectorAll<HTMLElement>("[data-cdel]").forEach((b) =>
      b.addEventListener("click", (e) => { e.stopPropagation(); cards.splice(Number(b.dataset.cdel), 1); save(); })
    );
    dom.querySelector("[data-cadd]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      cards.push({ icon: CARD_ICONS[cards.length % CARD_ICONS.length], title: t("mblk.newCard"), text: "", color: ["#2383e2", "#d9730d", "#0f7b6c", "#9065b0", "#e03e3e", "#dfab01"][cards.length % 6] });
      save();
    });
    wireVariant(dom, vNext, patch);
  },
});

/* ---------- 8. Banner (section header) ---------- */
export const BANNER_PRESETS = [
  ["#2383e2", "#9065b0"],
  ["#0f7b6c", "#2383e2"],
  ["#d9730d", "#e03e3e"],
  ["#9065b0", "#e255a1"],
  ["#37352f", "#6b6b6b"],
  ["#dfab01", "#d9730d"],
  ["#0ea5e9", "#22d3ee"],
  ["#16a34a", "#84cc16"],
  ["#be123c", "#f97316"],
  ["#4338ca", "#0ea5e9"],
  ["#0f172a", "#334155"],
  ["#c026d3", "#7c3aed"],
  ["#0d9488", "#a3e635"],
  ["#db2777", "#f59e0b"],
  ["#1e3a8a", "#d4a017"],
  ["#7c2d12", "#ea580c"],
  ["#06b6d4", "#8b5cf6"],
  ["#f43f5e", "#fb7185"],
];

/** Banner looks, in the order the picker shows them */
const BANNER_VARIANTS = (): [string, string][] => [
  ["gradient", t("mblk.bnGradient")],
  ["mesh", t("mblk.bnMesh")],
  ["soft", t("mblk.bnSoft")],
  ["line", t("vblk.line")],
  ["stripes", t("mblk.bnStripes")],
  ["grid", t("mblk.bnGrid")],
  ["waves", t("mblk.bnWaves")],
  ["topo", t("mblk.bnTopo")],
  ["geo", t("mblk.bnGeo")],
  ["polka", t("mblk.bnPolka")],
  ["rings", t("mblk.bnRings")],
  ["glow", t("mblk.bnGlow")],
  ["split", t("mblk.bnSplit")],
  ["frame", t("vblk.frame")],
  ["peaks", t("mblk.bnPeaks")],
  ["layers", t("mblk.bnLayers")],
  ["stars", t("mblk.bnStars")],
  ["sunburst", t("mblk.bnSunburst")],
  ["memphis", t("mblk.bnMemphis")],
  ["blobs", t("mblk.bnBlobs")],
  ["washi", t("mblk.bnWashi")],
  ["neon", t("mblk.bnNeon")],
  ["chevron", t("mblk.bnChevron")],
  ["confetti", t("mblk.bnConfetti")],
];

/** Small picker under the "Desen" button: looks and colour palettes. Lives on <body> so the band does not clip it. */
function openBannerPicker(btn: HTMLElement, current: { variant: string; preset: number; custom: string }, patch: Patch) {
  const old = document.getElementById("bnPicker");
  old?.remove();
  if (old?.dataset.for === btn.dataset.uid) return; // second click closes
  const pop = document.createElement("div");
  pop.id = "bnPicker";
  pop.className = "bn-picker";
  pop.dataset.for = btn.dataset.uid || "";
  const [c1, c2] = current.custom ? [current.custom, `color-mix(in srgb, ${current.custom} 55%, #000)`] : BANNER_PRESETS[current.preset];
  pop.innerHTML = `
    <div class="bn-pk-sec">${t("mblk.pattern")}</div>
    <div class="bn-pk-grid">${BANNER_VARIANTS().map(([k, label]) => `<button type="button" class="${k === current.variant ? "on" : ""}" data-bnv="${k}" title="${label}"><i class="bn-sw bn-${k}" style="--bn1:${c1};--bn2:${c2}"></i><span>${label}</span></button>`).join("")}</div>
    <div class="bn-pk-sec">${t("mblk.palette")}</div>
    <div class="bn-pk-pal">${BANNER_PRESETS.map(([a, b], i) => `<button type="button" class="${!current.custom && i === current.preset ? "on" : ""}" data-bnp="${i}" style="background:linear-gradient(120deg, ${a}, ${b})" title="${t("mblk.paletteN", { n: i + 1 })}"></button>`).join("")}</div>`;
  document.body.appendChild(pop);
  const r = btn.getBoundingClientRect();
  const w = pop.offsetWidth;
  pop.style.left = `${Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8))}px`;
  const below = r.bottom + 6;
  pop.style.top = `${below + pop.offsetHeight > window.innerHeight - 8 ? Math.max(8, r.top - pop.offsetHeight - 6) : below}px`;
  const close = () => {
    pop.remove();
    document.removeEventListener("pointerdown", outside, true);
    document.removeEventListener("keydown", onKey, true);
  };
  const outside = (e: Event) => {
    if (!pop.contains(e.target as globalThis.Node) && e.target !== btn) close();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") close();
  };
  window.setTimeout(() => document.addEventListener("pointerdown", outside, true));
  document.addEventListener("keydown", onKey, true);
  pop.addEventListener("mousedown", (e) => e.preventDefault());
  pop.querySelectorAll<HTMLElement>("[data-bnv]").forEach((b) =>
    b.addEventListener("click", () => {
      close();
      patch({ variant: b.dataset.bnv! });
    })
  );
  pop.querySelectorAll<HTMLElement>("[data-bnp]").forEach((b) =>
    b.addEventListener("click", () => {
      close();
      patch({ preset: b.dataset.bnp!, color: "" });
    })
  );
}

let bannerUid = 0;
export const BannerBlock = simpleBlock({
  name: "bannerBlock",
  marker: "data-banner",
  attrs: {
    title: ["data-title", () => t("mblk.newSection")],
    subtitle: ["data-subtitle", () => t("mblk.shortDescWrite")],
    preset: ["data-preset", "0"],
    color: ["data-color", ""],
    variant: ["data-variant", "gradient"],
  },
  render(dom, attrs, patch) {
    const idx = Math.abs(Number(attrs.preset) || 0) % BANNER_PRESETS.length;
    const custom = String(attrs.color || "");
    const [c1, c2] = custom ? [custom, `color-mix(in srgb, ${custom} 55%, #000)`] : BANNER_PRESETS[idx];
    const known = BANNER_VARIANTS().find(([k]) => k === String(attrs.variant));
    const [variant, vLabel] = known || BANNER_VARIANTS()[0];
    dom.className = `viz-block viz-banner bn-${variant}`;
    dom.style.setProperty("--bn1", c1);
    dom.style.setProperty("--bn2", c2);
    dom.innerHTML = `
      <input class="bn-title" value="${escapeAttr(String(attrs.title || ""))}" placeholder="${t("mblk.title")}" />
      <input class="bn-sub" value="${escapeAttr(String(attrs.subtitle || ""))}" placeholder="${t("mblk.subtitle")}" />
      <div class="vb-tools">
        <button type="button" class="blk-tool-pill" data-bnpick data-uid="bn${++bannerUid}" title="${t("mblk.patternPalette")}">${vLabel} ▾</button>
        ${colorBtn(custom || c1, t("mblk.customColor"))}${DEL_BTN}
      </div>`;
    guardInput(dom.querySelector(".bn-title")!, (v) => patch({ title: v }));
    guardInput(dom.querySelector(".bn-sub")!, (v) => patch({ subtitle: v }));
    wireColor(dom, t("mblk.bandColor"), custom || c1, patch);
    dom.querySelector<HTMLElement>("[data-bnpick]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      openBannerPicker(e.currentTarget as HTMLElement, { variant, preset: idx, custom }, patch);
    });
  },
});

/* ---------- 9. Rating / skill levels ---------- */
interface RatingItem { label: string; value: number }
const DEFAULT_RATINGS = (): RatingItem[] => [
  { label: t("mblk.r1"), value: 4 },
  { label: t("mblk.r2"), value: 3 },
  { label: t("mblk.r3"), value: 2 },
];

export const RatingBlock = simpleBlock({
  name: "ratingBlock",
  marker: "data-rating",
  track: "list",
  attrs: {
    title: ["data-title", () => t("mblk.ratingTitle")],
    items: ["data-items", () => JSON.stringify(DEFAULT_RATINGS())],
    color: ["data-color", "#dfab01"],
    variant: ["data-variant", "stars"],
  },
  render(dom, attrs, patch) {
    const accent = resolveBlockAccentColor(String(attrs.color || ""), "#dfab01");
    const items = parseList<RatingItem>(attrs.items, DEFAULT_RATINGS()).map((r) => ({
      label: String(r?.label ?? ""),
      value: Math.max(0, Math.min(5, Math.round(Number(r?.value) || 0))),
    }));
    const save = () => patch({ items: JSON.stringify(items) });
    const variant = String(attrs.variant || "stars");
    const [vLabel, vNext] = cycle(["stars", "bars", "dots"], { stars: t("mblk.star"), bars: t("mblk.bar"), dots: t("mblk.dots") }, variant);
    const avg = items.length ? items.reduce((s, r) => s + r.value, 0) / items.length : 0;
    dom.className = `viz-block viz-rating rt-${variant}`;
    dom.style.setProperty("--blk-accent", accent);
    const mark = (v: number, i: number) =>
      variant === "stars"
        ? `<button type="button" class="rt-mark ${i < v ? "on" : ""}" data-v="${i + 1}">${icons.star}</button>`
        : `<button type="button" class="rt-mark ${i < v ? "on" : ""}" data-v="${i + 1}"></button>`;
    dom.innerHTML = `
      <div class="rt-head">
        <input class="rt-title" value="${escapeAttr(String(attrs.title || ""))}" placeholder="${t("mblk.title")}" />
        <span class="rt-avg">${icons.star}<b>${avg.toFixed(1)}</b>/5</span>
      </div>
      <div class="rt-list">
        ${items
          .map(
            (r, ri) => `
          <div class="rt-row" data-ri="${ri}">
            <input class="rt-label" data-ri="${ri}" value="${escapeAttr(r.label)}" placeholder="${t("mblk.topic")}" />
            <div class="rt-marks" data-ri="${ri}">${Array.from({ length: 5 }, (_, i) => mark(r.value, i)).join("")}</div>
            <button type="button" class="rt-del" data-rdel="${ri}" title="${t("mblk.delRow")}">×</button>
          </div>`
          )
          .join("")}
      </div>
      <button type="button" class="rt-add">${t("mblk.addRow")}</button>
      <div class="vb-tools"><button type="button" class="blk-tool-pill" data-var>${vLabel}</button>${colorBtn(accent)}${DEL_BTN}</div>`;
    guardInput(dom.querySelector(".rt-title")!, (v) => patch({ title: v }));
    dom.querySelectorAll<HTMLInputElement>(".rt-label").forEach((i) => guardInput(i, (v) => { items[Number(i.dataset.ri)].label = v; save(); }));
    dom.querySelectorAll<HTMLElement>(".rt-marks").forEach((wrap) => {
      const ri = Number(wrap.dataset.ri);
      wrap.querySelectorAll<HTMLElement>(".rt-mark").forEach((m) =>
        m.addEventListener("click", (e) => {
          e.stopPropagation();
          const v = Number(m.dataset.v);
          items[ri].value = items[ri].value === v ? v - 1 : v;
          save();
        })
      );
    });
    dom.querySelectorAll<HTMLElement>("[data-rdel]").forEach((b) =>
      b.addEventListener("click", (e) => { e.stopPropagation(); items.splice(Number(b.dataset.rdel), 1); save(); })
    );
    dom.querySelector(".rt-add")?.addEventListener("click", (e) => {
      e.stopPropagation();
      items.push({ label: "", value: 3 });
      save();
      requestAnimationFrame(() => {
        const l = dom.querySelectorAll<HTMLInputElement>(".rt-label");
        l[l.length - 1]?.focus();
      });
    });
    wireVariant(dom, vNext, patch);
    wireColor(dom, t("mblk.ratingColor"), accent, patch);
  },
});

const PALETTE = ["#2383e2", "#6940a5", "#0f7b6c", "#d9730d", "#e03e3e", "#dfab01", "#ad1a72", "#64748b"];

/* ---------- 10. Flashcards (learning cards that flip) ---------- */
interface Flash { q: string; a: string; known?: boolean }
const DEFAULT_FLASH = (): Flash[] => [
  { q: "Ohmsches Gesetz?", a: "U = R · I" },
  { q: t("mblk.f2q"), a: t("mblk.f2a") },
  { q: t("mblk.f3q"), a: "32 bit (4 × 8)" },
];

export const FlashcardBlock = simpleBlock({
  name: "flashcardBlock",
  marker: "data-flashcards",
  attrs: {
    title: ["data-title", () => t("mblk.flashTitle")],
    cards: ["data-deck", () => JSON.stringify(DEFAULT_FLASH())],
    color: ["data-color", "#6940a5"],
    variant: ["data-variant", "flip"],
    index: ["data-index", "0"],
  },
  render(dom, attrs, patch) {
    const accent = resolveBlockAccentColor(String(attrs.color || ""), "#6940a5");
    const cards = parseList<Flash>(attrs.cards, DEFAULT_FLASH()).map((c) => ({ q: String(c?.q ?? ""), a: String(c?.a ?? ""), known: !!c?.known }));
    const save = () => patch({ cards: JSON.stringify(cards) });
    const variant = String(attrs.variant || "flip");
    const [vLabel, vNext] = cycle(["flip", "grid", "list"], { flip: t("mblk.single"), grid: t("mblk.grid"), list: t("mblk.list") }, variant);
    const idx = Math.max(0, Math.min(cards.length - 1, Number(attrs.index) || 0));
    const known = cards.filter((c) => c.known).length;
    dom.className = `viz-block viz-flash fcv-${variant}`;
    dom.style.setProperty("--blk-accent", accent);
    const face = (c: Flash, i: number) => `
      <div class="fc-card ${c.known ? "known" : ""}" data-ci="${i}" data-stop>
        <div class="fc-inner">
          <div class="fc-face fc-front"><span class="fc-tag">${t("mblk.questionN", { n: i + 1 })}</span><textarea class="fc-q" data-ci="${i}" rows="2" placeholder="${t("mblk.questionConcept")}">${escapeHtml(c.q)}</textarea><span class="fc-hint">${t("mblk.flipHint")}</span></div>
          <div class="fc-face fc-back"><span class="fc-tag">${t("mblk.answer")}</span><textarea class="fc-a" data-ci="${i}" rows="3" placeholder="${t("mblk.answer")}">${escapeHtml(c.a)}</textarea>
            <div class="fc-back-acts"><button type="button" class="fc-known" data-known="${i}">${c.known ? t("mblk.knownCheck") : t("mblk.known")}</button><button type="button" class="fc-del" data-cdel="${i}" title="${t("mblk.delCard")}">×</button></div></div>
        </div>
      </div>`;
    let bodyHtml = "";
    if (variant === "flip") {
      bodyHtml = cards.length
        ? `<div class="fc-stage">${face(cards[idx], idx)}</div>
           <div class="fc-nav"><button type="button" class="fc-prev" ${idx === 0 ? "disabled" : ""}>←</button><span>${idx + 1} / ${cards.length}</span><button type="button" class="fc-next" ${idx >= cards.length - 1 ? "disabled" : ""}>→</button><button type="button" class="fc-shuffle" title="${t("mblk.shuffle")}">⤨</button></div>`
        : "";
    } else if (variant === "grid") {
      bodyHtml = `<div class="fc-grid">${cards.map((c, i) => face(c, i)).join("")}</div>`;
    } else {
      bodyHtml = `<div class="fc-list">${cards
        .map(
          (c, i) => `<div class="fc-row ${c.known ? "known" : ""}"><span class="fc-n">${i + 1}</span><textarea class="fc-q" data-ci="${i}" rows="1" placeholder="${t("mblk.question")}">${escapeHtml(c.q)}</textarea><details class="fc-ans" data-stop><summary>${t("mblk.answer")}</summary><textarea class="fc-a" data-ci="${i}" rows="2" placeholder="${t("mblk.answer")}">${escapeHtml(c.a)}</textarea></details><button type="button" class="fc-known sm" data-known="${i}" title="${t("mblk.known")}">${c.known ? "✓" : "?"}</button><button type="button" class="fc-del" data-cdel="${i}">×</button></div>`
        )
        .join("")}</div>`;
    }
    dom.innerHTML = `
      <div class="fc-head">
        <input class="fc-title" value="${escapeAttr(String(attrs.title || ""))}" placeholder="${t("mblk.title")}" />
        <span class="fc-score"><b>${known}</b>/${cards.length} ${t("mblk.knownLow")}</span>
      </div>
      <div class="fc-bar"><span style="width:${cards.length ? (known / cards.length) * 100 : 0}%"></span></div>
      ${bodyHtml}
      <button type="button" class="fc-add">${t("mblk.addCardBtn")}</button>
      <div class="vb-tools"><button type="button" class="blk-tool-pill" data-var>${vLabel}</button>${colorBtn(accent)}${DEL_BTN}</div>`;
    guardInput(dom.querySelector(".fc-title")!, (v) => patch({ title: v }));
    dom.querySelectorAll<HTMLTextAreaElement>(".fc-q").forEach((t) => guardInput(t, (v) => { cards[Number(t.dataset.ci)].q = v; save(); }));
    dom.querySelectorAll<HTMLTextAreaElement>(".fc-a").forEach((t) => guardInput(t, (v) => { cards[Number(t.dataset.ci)].a = v; save(); }));
    // a click on the card itself (not on its fields or buttons) flips it
    dom.querySelectorAll<HTMLElement>(".fc-card").forEach((card) =>
      card.addEventListener("click", (e) => {
        if ((e.target as HTMLElement).closest("textarea, button")) return;
        card.classList.toggle("flipped");
      })
    );
    dom.querySelectorAll<HTMLElement>("[data-known]").forEach((b) =>
      b.addEventListener("click", (e) => { e.stopPropagation(); const c = cards[Number(b.dataset.known)]; c.known = !c.known; save(); })
    );
    dom.querySelectorAll<HTMLElement>("[data-cdel]").forEach((b) =>
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        cards.splice(Number(b.dataset.cdel), 1);
        patch({ cards: JSON.stringify(cards), index: String(Math.max(0, Math.min(idx, cards.length - 1))) });
      })
    );
    dom.querySelector(".fc-prev")?.addEventListener("click", (e) => { e.stopPropagation(); patch({ index: String(idx - 1) }); });
    dom.querySelector(".fc-next")?.addEventListener("click", (e) => { e.stopPropagation(); patch({ index: String(idx + 1) }); });
    dom.querySelector(".fc-shuffle")?.addEventListener("click", (e) => {
      e.stopPropagation();
      for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [cards[i], cards[j]] = [cards[j], cards[i]];
      }
      patch({ cards: JSON.stringify(cards), index: "0" });
    });
    dom.querySelector(".fc-add")?.addEventListener("click", (e) => {
      e.stopPropagation();
      cards.push({ q: "", a: "", known: false });
      patch({ cards: JSON.stringify(cards), index: String(cards.length - 1) });
      setTimeout(() => {
        const qs = dom.querySelectorAll<HTMLTextAreaElement>(".fc-q");
        qs[qs.length - 1]?.focus();
      }, 0);
    });
    wireVariant(dom, vNext, patch);
    wireColor(dom, t("mblk.cardColor"), accent, patch);
  },
});

/* ---------- 11. Timeline (dated events) ---------- */
interface TEvent { date: string; title: string; text: string; done?: boolean }
const DEFAULT_EVENTS = (): TEvent[] => [
  { date: "2026-09-01", title: t("mblk.e1"), text: t("mblk.e1t"), done: true },
  { date: "2027-03-16", title: "Zwischenprüfung", text: t("mblk.e2t"), done: false },
  { date: "2029-06-30", title: "Abschlussprüfung", text: t("mblk.e3t"), done: false },
];

export const TimelineBlock = simpleBlock({
  name: "timelineBlock",
  marker: "data-timeline",
  track: "list",
  attrs: {
    title: ["data-title", () => t("mblk.timelineTitle")],
    events: ["data-events", () => JSON.stringify(DEFAULT_EVENTS())],
    color: ["data-color", "#0b6e99"],
    variant: ["data-variant", "line"],
  },
  render(dom, attrs, patch) {
    const accent = resolveBlockAccentColor(String(attrs.color || ""), "#0b6e99");
    const events = parseList<TEvent>(attrs.events, DEFAULT_EVENTS()).map((e) => ({ date: String(e?.date ?? ""), title: String(e?.title ?? ""), text: String(e?.text ?? ""), done: !!e?.done }));
    const save = () => patch({ events: JSON.stringify(events) });
    const variant = String(attrs.variant || "line");
    const [vLabel, vNext] = cycle(["line", "cards", "alt", "horizontal"], { line: t("vblk.line"), cards: t("mblk.cards"), alt: t("mblk.zigzag"), horizontal: t("vblk.horizontal") }, variant);
    const today = dayKey(new Date()); // the user's local day, not the UTC one
    const order = events.map((e, i) => ({ e, i })).sort((a, b) => (a.e.date || "9999").localeCompare(b.e.date || "9999"));
    const nextIdx = order.find(({ e }) => !e.done && e.date >= today)?.i ?? -1;
    const fmt = (d: string) => {
      const dt = new Date(d + "T00:00:00");
      return isNaN(dt.getTime()) ? d : fmtDate(dt, { day: "numeric", month: "short", year: "numeric" });
    };
    dom.className = `viz-block viz-timeline tl-${variant}`;
    dom.style.setProperty("--blk-accent", accent);
    dom.innerHTML = `
      <input class="tl-title" value="${escapeAttr(String(attrs.title || ""))}" placeholder="${t("mblk.title")}" />
      <div class="tl-track">
        ${order
          .map(
            ({ e, i }, k) => `
          <div class="tl-item ${e.done ? "done" : ""} ${i === nextIdx ? "next" : ""} ${k % 2 ? "odd" : "even"}">
            <button type="button" class="tl-dot" data-tdone="${i}" title="${e.done ? t("mblk.tlDone") : t("mblk.tlMarkDone")}">${e.done ? icons.check : ""}</button>
            <div class="tl-card">
              <div class="tl-date-row"><span class="tl-date-txt">${escapeHtml(fmt(e.date))}</span><input type="date" class="tl-date" data-ti="${i}" value="${escapeAttr(e.date)}" title="${t("mblk.changeDate")}" />${i === nextIdx ? `<span class="tl-next">${t("mblk.upNext")}</span>` : ""}</div>
              <input class="tl-name" data-ti="${i}" value="${escapeAttr(e.title)}" placeholder="${t("mblk.event")}" />
              <textarea class="tl-text" data-ti="${i}" rows="1" placeholder="${t("mblk.desc")}">${escapeHtml(e.text)}</textarea>
              <button type="button" class="tl-del" data-tdel="${i}" title="${t("common.delete")}">×</button>
            </div>
          </div>`
          )
          .join("")}
      </div>
      <button type="button" class="tl-add">${t("mblk.addEventBtn")}</button>
      <div class="vb-tools"><button type="button" class="blk-tool-pill" data-var>${vLabel}</button>${colorBtn(accent)}${DEL_BTN}</div>`;
    guardInput(dom.querySelector(".tl-title")!, (v) => patch({ title: v }));
    dom.querySelectorAll<HTMLInputElement>(".tl-date").forEach((i) => i.addEventListener("change", () => { events[Number(i.dataset.ti)].date = i.value; save(); }));
    dom.querySelectorAll<HTMLInputElement>(".tl-name").forEach((i) => guardInput(i, (v) => { events[Number(i.dataset.ti)].title = v; save(); }));
    dom.querySelectorAll<HTMLTextAreaElement>(".tl-text").forEach((i) => guardInput(i, (v) => { events[Number(i.dataset.ti)].text = v; save(); }));
    dom.querySelectorAll<HTMLElement>("[data-tdone]").forEach((b) =>
      b.addEventListener("click", (e) => { e.stopPropagation(); const ev = events[Number(b.dataset.tdone)]; ev.done = !ev.done; save(); })
    );
    dom.querySelectorAll<HTMLElement>("[data-tdel]").forEach((b) =>
      b.addEventListener("click", (e) => { e.stopPropagation(); events.splice(Number(b.dataset.tdel), 1); save(); })
    );
    dom.querySelector(".tl-add")?.addEventListener("click", (e) => {
      e.stopPropagation();
      events.push({ date: today, title: "", text: "", done: false });
      save();
    });
    wireVariant(dom, vNext, patch);
    wireColor(dom, t("mblk.tlColor"), accent, patch);
  },
});

/* ---------- 12. Gauges (ring / dial / bar / filled meters) ---------- */
interface Gauge { label: string; value: number; max: number; color: string }
const DEFAULT_GAUGES = (): Gauge[] => [
  { label: t("mblk.g1"), value: 72, max: 100, color: "#2383e2" },
  { label: "SPS", value: 54, max: 100, color: "#6940a5" },
  { label: t("mblk.g3"), value: 88, max: 100, color: "#0f7b6c" },
  { label: t("mblk.g4"), value: 61, max: 100, color: "#d9730d" },
];

export const GaugeBlock = simpleBlock({
  name: "gaugeBlock",
  marker: "data-gauges",
  track: "list",
  attrs: {
    title: ["data-title", () => t("mblk.gaugesTitle")],
    items: ["data-items", () => JSON.stringify(DEFAULT_GAUGES())],
    variant: ["data-variant", "ring"],
    unit: ["data-unit", "%"],
  },
  render(dom, attrs, patch) {
    const items = parseList<Gauge>(attrs.items, DEFAULT_GAUGES()).map((g, i) => ({
      label: String(g?.label ?? ""),
      value: Number(g?.value) || 0,
      max: Number(g?.max) || 100,
      color: String(g?.color || PALETTE[i % PALETTE.length]),
    }));
    const save = () => patch({ items: JSON.stringify(items) });
    const variant = String(attrs.variant || "ring");
    const unit = String(attrs.unit ?? "%");
    const [vLabel, vNext] = cycle(["ring", "half", "bar", "donut"], { ring: t("vblk.ring"), half: t("mblk.dial"), bar: t("mblk.bar"), donut: t("mblk.fill") }, variant);
    dom.className = `viz-block viz-gauges ggv-${variant}`;
    const pct = (g: Gauge) => Math.max(0, Math.min(1, g.value / (g.max || 1)));
    const shown = (g: Gauge) => (unit === "%" ? t("stats.percent", { n: Math.round(pct(g) * 100) }) : `${g.value}${unit ? " " + unit : ""}`);
    const meter = (g: Gauge) => {
      const p = pct(g);
      if (variant === "bar") return `<div class="gg-bar"><span style="width:${p * 100}%; background:${g.color}"></span></div>`;
      if (variant === "half") {
        const r = 46;
        const c = Math.PI * r;
        const nx = 60 - Math.cos(Math.PI * p) * 32;
        const ny = 62 - Math.sin(Math.PI * p) * 32;
        return `<svg viewBox="0 0 120 70" class="gg-svg"><path d="M 14 62 A ${r} ${r} 0 0 1 106 62" fill="none" stroke="var(--border)" stroke-width="10" stroke-linecap="round"/><path d="M 14 62 A ${r} ${r} 0 0 1 106 62" fill="none" stroke="${g.color}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${(c * p).toFixed(1)} ${c.toFixed(1)}"/><line x1="60" y1="62" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="var(--text-primary)" stroke-width="2.5" stroke-linecap="round"/><circle cx="60" cy="62" r="4" fill="var(--text-primary)"/></svg>`;
      }
      if (variant === "donut") return `<div class="gg-pie" style="background:conic-gradient(${g.color} ${p * 360}deg, var(--bg-hover) 0)"><span>${escapeHtml(shown(g))}</span></div>`;
      const r = 40;
      const c = 2 * Math.PI * r;
      return `<svg viewBox="0 0 100 100" class="gg-svg"><circle cx="50" cy="50" r="${r}" fill="none" stroke="var(--border)" stroke-width="9"/><circle cx="50" cy="50" r="${r}" fill="none" stroke="${g.color}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${(c * p).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 50 50)"/><text x="50" y="50" text-anchor="middle" dominant-baseline="central" class="gg-val">${escapeHtml(shown(g))}</text></svg>`;
    };
    dom.innerHTML = `
      <input class="gg-title" value="${escapeAttr(String(attrs.title || ""))}" placeholder="${t("mblk.title")}" />
      <div class="gg-grid">
        ${items
          .map(
            (g, i) => `
          <div class="gg-item" style="--gg:${g.color}">
            ${meter(g)}
            ${variant === "half" || variant === "bar" ? `<div class="gg-num">${escapeHtml(shown(g))}</div>` : ""}
            <input class="gg-label" data-gi="${i}" value="${escapeAttr(g.label)}" placeholder="${t("mblk.label")}" />
            <div class="gg-edit"><input type="number" class="gg-v" data-gi="${i}" value="${g.value}" title="${t("mblk.value")}" /><span>/</span><input type="number" class="gg-m" data-gi="${i}" value="${g.max}" title="${t("vblk.target")}" /><button type="button" class="gg-col" data-gcol="${i}" style="background:${g.color}" title="${t("edm.color")}"></button><button type="button" class="gg-del" data-gdel="${i}" title="${t("common.delete")}">×</button></div>
          </div>`
          )
          .join("")}
        </div>
      ${items.length < 8 ? `<button type="button" class="gg-add">${t("mblk.addGauge")}</button>` : ""}
      <div class="vb-tools"><button type="button" class="blk-tool-pill" data-var>${vLabel}</button><button type="button" class="blk-tool-pill" data-unit>${t("mblk.unit")} ${escapeHtml(unit || t("mblk.unitNone"))}</button>${DEL_BTN}</div>`;
    guardInput(dom.querySelector(".gg-title")!, (v) => patch({ title: v }));
    dom.querySelectorAll<HTMLInputElement>(".gg-label").forEach((i) => guardInput(i, (v) => { items[Number(i.dataset.gi)].label = v; save(); }));
    dom.querySelectorAll<HTMLInputElement>(".gg-v").forEach((i) => guardInput(i, (v) => { items[Number(i.dataset.gi)].value = Number(v) || 0; save(); }));
    dom.querySelectorAll<HTMLInputElement>(".gg-m").forEach((i) => guardInput(i, (v) => { items[Number(i.dataset.gi)].max = Math.max(1, Number(v) || 100); save(); }));
    dom.querySelectorAll<HTMLElement>("[data-gcol]").forEach((b) =>
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        const g = items[Number(b.dataset.gcol)];
        pickColor(b, t("mblk.gaugeColor"), g.color, (hex) => { g.color = hex; save(); });
      })
    );
    dom.querySelectorAll<HTMLElement>("[data-gdel]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); items.splice(Number(b.dataset.gdel), 1); save(); }));
    dom.querySelector(".gg-add")?.addEventListener("click", (e) => {
      e.stopPropagation();
      items.push({ label: t("mblk.newShort"), value: 50, max: 100, color: PALETTE[items.length % PALETTE.length] });
      save();
    });
    dom.querySelector("[data-unit]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      const units = ["%", "", t("mblk.uHours"), t("mblk.uPoints"), "€", t("mblk.uPages")];
      patch({ unit: units[(units.indexOf(unit) + 1) % units.length] });
    });
    wireVariant(dom, vNext, patch);
  },
});

/* ---------- 13. Week planner ---------- */
interface DayPlan { items: { t: string; done?: boolean }[]; tag?: string }
const DEFAULT_WEEK = (): DayPlan[] => [
  { tag: "Betrieb", items: [{ t: "Schaltschrank verdrahten" }] },
  { tag: "Betrieb", items: [{ t: t("mblk.w2") }] },
  { tag: "Schule", items: [{ t: "LF 3: Steuerungen", done: true }] },
  { tag: "Schule", items: [{ t: "Mathe Test" }] },
  { tag: "Betrieb", items: [{ t: t("mblk.w5") }] },
  { items: [] },
  { items: [] },
];

const WEEK_MIME = "application/x-lernkern-week";

export const WeekBlock = simpleBlock({
  name: "weekBlock",
  marker: "data-week",
  track: "weekly",
  attrs: {
    title: ["data-title", () => t("mblk.weekTitle")],
    days: ["data-days", () => JSON.stringify(DEFAULT_WEEK())],
    weekend: ["data-weekend", "false"],
    color: ["data-color", "#0f7b6c"],
    variant: ["data-variant", "columns"],
    dates: ["data-dates", "true"],
  },
  render(dom, attrs, patch) {
    const accent = resolveBlockAccentColor(String(attrs.color || ""), "#0f7b6c");
    const days = parseList<DayPlan>(attrs.days, DEFAULT_WEEK()).map((d) => ({
      tag: String(d?.tag ?? ""),
      items: Array.isArray(d?.items) ? d.items.map((x) => ({ t: String(x?.t ?? ""), done: !!x?.done })) : [],
    }));
    while (days.length < 7) days.push({ tag: "", items: [] });
    const save = () => patch({ days: JSON.stringify(days) });
    const weekend = String(attrs.weekend) === "true";
    const showDates = true; // dates are always shown (the old "Tarihler" toggle is gone)
    const variant = ["columns", "rows", "list"].includes(String(attrs.variant)) ? String(attrs.variant) : "columns";
    const [vLabel, vNext] = cycle(["columns", "rows", "list"], { columns: t("mblk.viewCols"), rows: t("mblk.viewRows"), list: t("mblk.viewList") }, variant);
    const now = new Date();
    // the plan shows the week it belongs to (an unarchived old week keeps its own dates)
    const pw = periodWeek(String(attrs.period || ""));
    const thisWeek = !pw || pw === isoWeek(now);
    const todayIdx = thisWeek ? (now.getDay() + 6) % 7 : -1;
    const monday = thisWeek ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)) : weekMonday(pw);
    const dateOf = (i: number) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const count = weekend ? 7 : 5;
    const shownDays = days.slice(0, count);
    const total = shownDays.reduce((n, d) => n + d.items.length, 0);
    const done = shownDays.reduce((n, d) => n + d.items.filter((x) => x.done).length, 0);
    const first = dateOf(0);
    const last = dateOf(count - 1);
    const range = first.getMonth() === last.getMonth()
      ? `${first.getDate()}–${last.getDate()} ${monthShort(last.getMonth())}`
      : `${first.getDate()} ${monthShort(first.getMonth())} – ${last.getDate()} ${monthShort(last.getMonth())}`;
    dom.className = `viz-block viz-week wkv-${variant}`;
    dom.style.setProperty("--blk-accent", accent);
    dom.style.setProperty("--wk-cols", String(count));
    const tagStyle = (t: string) => (t ? `style="--wk-tag:hsl(${hashHue(t.toLowerCase())} 62% 44%)"` : "");
    dom.innerHTML = `
      <div class="wk2-head">
        <input class="wk2-title" value="${escapeAttr(String(attrs.title || ""))}" placeholder="${t("mblk.title")}" />
        ${showDates ? `<span class="wk2-range">${range}</span>` : ""}
        <span class="wk2-sum"><span class="wk2-bar"><i style="width:${total ? Math.round((done / total) * 100) : 0}%"></i></span>${done}/${total}</span>
      </div>
      <div class="wk2-grid">
        ${shownDays
          .map((d, di) => {
            const dn = d.items.filter((x) => x.done).length;
            return `
          <div class="wk2-day ${di === todayIdx ? "today" : ""} ${di >= 5 ? "weekend" : ""}" data-di="${di}" data-own-drag>
            <div class="wk2-dhead">
              <b>${weekdayShort(di)}</b>${showDates ? `<span class="wk2-date">${dateOf(di).getDate()}</span>` : ""}
              ${di === todayIdx ? `<span class="wk2-today">${t("common.today")}</span>` : ""}
              ${d.items.length ? `<span class="wk2-dcount ${dn === d.items.length ? "all" : ""}">${dn}/${d.items.length}</span>` : ""}
            </div>
            <input class="wk2-tag ${d.tag ? "has" : ""}" data-di="${di}" value="${escapeAttr(d.tag)}" placeholder="${t("mblk.tagPh")}" size="${Math.max(6, [...d.tag].length + 1)}" ${tagStyle(d.tag)} title="${t("mblk.dayTag")}" />
            <div class="wk2-list">
              ${d.items
                .map(
                  (it, ii) => `<div class="wk2-it ${it.done ? "done" : ""}" draggable="true" data-own-drag data-di="${di}" data-ii="${ii}">
                    <button type="button" class="wk2-chk" data-di="${di}" data-ii="${ii}" title="${t("mblk.tlDone")}">${it.done ? icons.check : ""}</button>
                    <textarea class="wk2-txt" data-di="${di}" data-ii="${ii}" rows="1" placeholder="${t("mblk.task")}">${escapeHtml(it.t)}</textarea>
                    <button type="button" class="wk2-del" data-di="${di}" data-ii="${ii}" title="${t("common.delete")}">×</button>
                  </div>`
                )
                .join("")}
            </div>
            <input class="wk2-new" data-di="${di}" placeholder="${t("mblk.addTask")}" title="${t("mblk.typeEnter")}" />
          </div>`;
          })
          .join("")}
      </div>
      <div class="vb-tools">
        <button type="button" class="blk-tool-pill" data-var>${vLabel}</button>
        <button type="button" class="blk-tool-pill ${weekend ? "on" : ""}" data-wkend>${t("mblk.weekendBtn")}</button>
        <span class="wk-menu-wrap">
          <button type="button" class="blk-tool-pill" data-wkmenu title="${t("mblk.weekOps")}">${t("tblk.bWeek")} ▾</button>
          <span class="wk-menu" data-stop>
            <button type="button" data-wkarchive><b>${t("mblk.archiveNew")}</b><span>${t("mblk.archiveNewTip")}</span></button>
            <button type="button" data-wkreset><b>${t("mblk.resetMarks")}</b><span>${t("mblk.resetMarksTip")}</span></button>
            <button type="button" data-wkclean><b>${t("mblk.doneClear")}</b><span>${t("mblk.clearDoneTip")}</span></button>
          </span>
        </span>
        ${colorBtn(accent)}${DEL_BTN}
      </div>`;

    const item = (el: HTMLElement) => days[Number(el.dataset.di)].items[Number(el.dataset.ii)];
    guardInput(dom.querySelector(".wk2-title")!, (v) => patch({ title: v }));
    dom.querySelectorAll<HTMLInputElement>(".wk2-tag").forEach((i) => {
      i.addEventListener("input", () => (i.size = Math.max(6, [...i.value].length + 1)));
      guardInput(i, (v) => { days[Number(i.dataset.di)].tag = v.trim(); save(); });
    });
    dom.querySelectorAll<HTMLTextAreaElement>(".wk2-txt").forEach((i) => {
      setTimeout(() => fitTextarea(i), 0);
      i.addEventListener("input", () => fitTextarea(i));
      i.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); i.blur(); } });
      guardInput(i, (v) => {
        const t = v.trim();
        if (!t) days[Number(i.dataset.di)].items.splice(Number(i.dataset.ii), 1); // emptied task disappears
        else item(i).t = t;
        save();
      });
    });
    dom.querySelectorAll<HTMLElement>(".wk2-chk").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); item(b).done = !item(b).done; save(); }));
    dom.querySelectorAll<HTMLElement>(".wk2-del").forEach((b) =>
      b.addEventListener("click", (e) => { e.stopPropagation(); days[Number(b.dataset.di)].items.splice(Number(b.dataset.ii), 1); save(); })
    );
    // quick add: type, Enter, keep typing the next task
    dom.querySelectorAll<HTMLInputElement>(".wk2-new").forEach((i) =>
      i.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Escape") { i.value = ""; i.blur(); return; }
        if (e.key !== "Enter") return;
        e.preventDefault();
        const t = i.value.trim();
        if (!t) return;
        const di = Number(i.dataset.di);
        days[di].items.push({ t, done: false });
        save();
        setTimeout(() => dom.querySelector<HTMLInputElement>(`.wk2-new[data-di="${di}"]`)?.focus(), 0);
      })
    );
    // drag tasks to another day
    dom.querySelectorAll<HTMLElement>(".wk2-it").forEach((el) => {
      el.addEventListener("dragstart", (e) => {
        if ((e.target as HTMLElement).closest("textarea")) return e.preventDefault();
        e.dataTransfer?.setData(WEEK_MIME, `${el.dataset.di}:${el.dataset.ii}`);
        if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
        el.classList.add("dragging");
      });
      el.addEventListener("dragend", () => {
        el.classList.remove("dragging");
        dom.querySelectorAll(".wk2-day.over").forEach((d) => d.classList.remove("over"));
      });
    });
    dom.querySelectorAll<HTMLElement>(".wk2-day").forEach((dayEl) => {
      dayEl.addEventListener("dragover", (e) => {
        if (!e.dataTransfer?.types.includes(WEEK_MIME)) return;
        e.preventDefault();
        e.stopPropagation();
        dayEl.classList.add("over");
      });
      dayEl.addEventListener("dragleave", (e) => { if (!dayEl.contains(e.relatedTarget as globalThis.Node)) dayEl.classList.remove("over"); });
      dayEl.addEventListener("drop", (e) => {
        const data = e.dataTransfer?.getData(WEEK_MIME);
        dayEl.classList.remove("over");
        if (!data) return;
        e.preventDefault();
        e.stopPropagation();
        const [fd, fi] = data.split(":").map(Number);
        const to = Number(dayEl.dataset.di);
        const task = days[fd]?.items[fi];
        if (!task || fd === to) return;
        days[fd].items.splice(fi, 1);
        days[to].items.push(task);
        save();
      });
    });
    dom.querySelector("[data-wkend]")?.addEventListener("click", (e) => { e.stopPropagation(); patch({ weekend: weekend ? "false" : "true" }); });
    dom.querySelector("[data-wkclean]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      days.forEach((d) => (d.items = d.items.filter((x) => !x.done)));
      save();
    });
    dom.querySelector("[data-wkreset]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      days.forEach((d) => d.items.forEach((x) => (x.done = false)));
      patch({ days: JSON.stringify(days), period: newPeriod() });
    });
    const wkMenu = dom.querySelector<HTMLElement>(".wk-menu");
    dom.querySelector("[data-wkmenu]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      wkMenu?.classList.toggle("open");
    });
    dom.querySelector(".vb-tools")?.addEventListener("mouseleave", () => wkMenu?.classList.remove("open"));
    dom.querySelector("[data-wkarchive]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      patch(archivedAttrs("week", attrs));
    });
    wireVariant(dom, vNext, patch);
    wireColor(dom, t("mblk.planColor"), accent, patch);
  },
});

/* ---------------- v0.10.1: Pomodoro focus timer ---------------- */

/** Running timers live outside the document (no autosave every second). */
interface PomoRun {
  bid: string;
  /** note the timer is in, its title and colour: for the notice and the pinned timer */
  rel: string;
  noteTitle: string;
  title: string;
  accent: string;
  work: number;
  brk: number;
  mode: "work" | "break";
  endAt: number | null;
  left: number;
  /** latest draw's tick: the ticker always drives the block that is on screen now */
  onTick?: () => void;
  dom?: HTMLElement;
  /** alarm ringing after a finished period, until stopped */
  alarm?: number;
  alarmUntil?: number;
  /** focus periods finished while the note was closed: added to the count when it opens again */
  pendingDone: number;
  /** shown as a small floating timer while you browse other notes */
  pinned: boolean;
  /** the task worked on ("" = general focus) and its note when it is another note */
  task: string;
  taskNote: string;
  /** finished focus sessions not yet written into the block (note was closed) */
  pendingLog: PomoSession[];
  /** after a focus period with a task: ask whether the task is done */
  ask?: { t: string; n: string };
}
/** Runs are kept by block id, so a redraw or closing the note never loses a running or paused timer. */
const POMO_BY_BID = new Map<string, PomoRun>();
const POMO_BY_DOM = new WeakMap<HTMLElement, PomoRun>();
/** Runs that are running, ringing or pinned: the ticker drives these even when their note is closed. */
const POMO_LIVE = new Set<PomoRun>();
const ALARM_EVERY = 4000;
const ALARM_MAX = 10 * 60 * 1000;

let audioCtx: AudioContext | null = null;
/** Three short tones made in the app itself (Web Audio): no sound file, no internet. */
function pomoBeep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audioCtx = audioCtx && audioCtx.state !== "closed" ? audioCtx : new Ctx();
    const ctx = audioCtx;
    if (ctx.state === "suspended") void ctx.resume();
    [0, 0.28, 0.56].forEach((t) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.22);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.25);
    });
  } catch {
    /* no audio */
  }
}

const pomoTotal = (r: PomoRun) => (r.mode === "work" ? r.work : r.brk) * 60;
const pomoRemaining = (r: PomoRun) => (r.endAt === null ? r.left : Math.max(0, Math.round((r.endAt - Date.now()) / 1000)));
const pomoRedraw = (r: PomoRun) => {
  if (r.dom?.isConnected) r.dom.dispatchEvent(new Event("lk-redraw"));
};

/**
 * While an alarm rings and the window is minimised or behind others, its taskbar button flashes:
 * the sound can always be traced to LernKern (the notice card inside the window is not visible then).
 */
function flagWindow(on: boolean) {
  if (!isTauri()) return;
  if (on && document.hasFocus()) return;
  void getCurrentWindow()
    .requestUserAttention(on ? UserAttentionType.Critical : null)
    .catch(() => undefined);
}

function stopAlarm(r: PomoRun) {
  const was = r.alarm !== undefined;
  window.clearInterval(r.alarm);
  r.alarm = undefined;
  r.alarmUntil = undefined;
  if (was && ![...POMO_LIVE].some((x) => x !== r && x.alarm !== undefined)) flagWindow(false);
}

function startAlarm(r: PomoRun) {
  stopAlarm(r);
  pomoBeep();
  flagWindow(true);
  r.alarmUntil = Date.now() + ALARM_MAX;
  r.alarm = window.setInterval(() => {
    if (!r.alarmUntil || Date.now() > r.alarmUntil) {
      stopAlarm(r);
      pomoRedraw(r);
      pomoSync();
      return;
    }
    pomoBeep();
  }, ALARM_EVERY);
  POMO_LIVE.add(r);
  pomoEnsureTicker();
}

/** Ends the current period (finished = the time ran out) and prepares the next one. True when a focus period was completed. */
function pomoAdvance(r: PomoRun, finished: boolean): boolean {
  const wasWork = r.mode === "work";
  // a period that ended long ago (computer was asleep) switches quietly
  const late = finished && r.endAt !== null && Date.now() - r.endAt > 60_000;
  if (wasWork) {
    // the log: a finished focus period, or one ended early after at least a minute
    const end = finished && r.endAt !== null ? Math.min(r.endAt, Date.now()) : Date.now();
    const secs = finished ? r.work * 60 : pomoTotal(r) - pomoRemaining(r);
    if (secs >= 60) {
      r.pendingLog.push({ s: stamp(new Date(end - secs * 1000)), m: Math.round(secs / 60), t: r.task, ...(r.task && r.taskNote ? { n: r.taskNote } : {}), ...(finished ? {} : { e: 1 as const }) });
      if (finished && r.task) r.ask = { t: r.task, n: r.taskNote };
    }
  }
  r.mode = wasWork ? "break" : "work";
  r.endAt = null;
  r.left = pomoTotal(r);
  stopAlarm(r);
  if (finished && !late) startAlarm(r);
  return finished && wasWork;
}

/** Start or pause. Returns whether the alarm was ringing. */
function pomoToggle(r: PomoRun): boolean {
  const wasRinging = r.alarm !== undefined;
  stopAlarm(r);
  if (r.endAt === null) {
    r.endAt = Date.now() + r.left * 1000;
    POMO_LIVE.add(r);
    pomoEnsureTicker();
  } else {
    r.left = pomoRemaining(r);
    r.endAt = null;
  }
  return wasRinging;
}

function pomoView(r: PomoRun): PomoView {
  return {
    key: r.bid,
    rel: r.rel,
    noteTitle: r.noteTitle,
    title: r.title,
    task: r.task,
    accent: r.accent,
    mode: r.mode,
    remaining: pomoRemaining(r),
    total: pomoTotal(r),
    running: r.endAt !== null,
    ringing: r.alarm !== undefined,
    pinned: r.pinned,
    toggle: () => { pomoToggle(r); pomoRedraw(r); pomoSync(); },
    skip: () => {
      if (r.dom?.isConnected) {
        r.dom.querySelector<HTMLElement>("[data-pomo-skip]")?.click();
        return;
      }
      pomoAdvance(r, false);
      pomoSync();
    },
    silence: () => { stopAlarm(r); pomoRedraw(r); pomoSync(); },
    unpin: () => { r.pinned = false; pomoRedraw(r); pomoSync(); },
  };
}

/** Redraws the alarm notices and pinned timers. */
function pomoSync() {
  const views = [...POMO_LIVE].filter((r) => r.bid && (r.pinned || r.alarm !== undefined)).map(pomoView);
  syncAlarmToasts(views);
  syncPinned(views);
}

let pomoTicker: number | undefined;
function pomoEnsureTicker() {
  if (pomoTicker === undefined) pomoTicker = window.setInterval(pomoTick, 500);
}
function pomoTick() {
  for (const r of POMO_LIVE) {
    if (r.endAt !== null) {
      if (r.dom?.isConnected && r.onTick) r.onTick(); // the block on screen paints and finishes itself
      else if (pomoRemaining(r) <= 0 && pomoAdvance(r, true)) r.pendingDone++; // note closed: keep going without it
    }
    if (r.endAt === null && r.alarm === undefined && !r.pinned) POMO_LIVE.delete(r);
  }
  pomoSync();
  if (!POMO_LIVE.size) {
    window.clearInterval(pomoTicker);
    pomoTicker = undefined;
  }
}

const POMO_MAX_WORK = 600;
const durLabel = (m: number) => (m < 60 ? `${m} ${t("mblk.min")}` : m % 60 ? `${Math.floor(m / 60)} ${t("mblk.hours")} ${m % 60} ${t("mblk.min")}` : `${m / 60} ${t("mblk.hours")}`);
const POMO_MAX_BREAK = 240;

/** Small box under a duration chip: type any number of minutes, or pick a common one. */
function openDurationPicker(btn: HTMLElement, label: string, current: number, presets: number[], max: number, onPick: (min: number) => void) {
  const old = document.getElementById("pomoDurPicker");
  old?.remove();
  if (old && old.dataset.label === label) return; // second click on the same chip closes
  const pop = document.createElement("div");
  pop.id = "pomoDurPicker";
  pop.className = "pomo-dur";
  pop.dataset.label = label;
  pop.innerHTML = `
    <div class="pd-head">${label}</div>
    <div class="pd-row">
      <button type="button" class="pd-step" data-d="-1" title="${t("mblk.minus1")}">−</button>
      <input type="number" min="1" max="${max}" step="1" value="${current}" />
      <span class="pd-unit">${t("mblk.min")}</span>
      <button type="button" class="pd-step" data-d="1" title="${t("mblk.plus1")}">+</button>
      <button type="button" class="pd-ok">${t("common.ok")}</button>
    </div>
    <div class="pd-presets">${presets.map((p) => `<button type="button" class="${p === current ? "on" : ""}" data-p="${p}">${p >= 60 && p % 60 === 0 ? `${p / 60} ${t("mblk.hours")}` : `${p} ${t("mblk.min")}`}</button>`).join("")}</div>
    <div class="pd-hint">${t("mblk.minutesRange", { max })}</div>`;
  document.body.appendChild(pop);
  const r = btn.getBoundingClientRect();
  const w = pop.offsetWidth;
  pop.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - w - 8))}px`;
  const below = r.bottom + 6;
  pop.style.top = `${below + pop.offsetHeight > window.innerHeight - 8 ? Math.max(8, r.top - pop.offsetHeight - 6) : below}px`;
  const input = pop.querySelector<HTMLInputElement>("input")!;
  input.focus();
  input.select();
  const close = () => {
    pop.remove();
    document.removeEventListener("pointerdown", outside, true);
  };
  const outside = (e: Event) => {
    if (!pop.contains(e.target as globalThis.Node) && e.target !== btn) close();
  };
  window.setTimeout(() => document.addEventListener("pointerdown", outside, true));
  const commit = (v: number) => {
    const n = Math.round(v);
    if (!Number.isFinite(n) || n < 1) {
      input.classList.add("bad");
      input.focus();
      return;
    }
    close();
    if (Math.min(max, n) !== current) onPick(Math.min(max, n));
  };
  input.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") commit(Number(input.value.replace(",", ".")));
    if (e.key === "Escape") close();
  });
  input.addEventListener("input", () => input.classList.remove("bad"));
  pop.querySelector(".pd-ok")!.addEventListener("click", () => commit(Number(input.value.replace(",", "."))));
  pop.querySelectorAll<HTMLElement>(".pd-step").forEach((b) =>
    b.addEventListener("click", () => {
      const v = Math.max(1, Math.min(max, (Math.round(Number(input.value)) || current) + Number(b.dataset.d)));
      input.value = String(v);
      input.focus();
    })
  );
  pop.querySelectorAll<HTMLElement>("[data-p]").forEach((b) => b.addEventListener("click", () => commit(Number(b.dataset.p))));
}

export const PomodoroBlock = simpleBlock({
  name: "pomodoroBlock",
  marker: "data-pomodoro",
  track: "list",
  attrs: {
    title: ["data-title", () => t("mblk.pomoTitle")],
    task: ["data-task", ""],
    taskNote: ["data-task-note", ""],
    log: ["data-log", ""],
    work: ["data-work", "25"],
    brk: ["data-break", "5"],
    done: ["data-done", "0"],
    goal: ["data-goal", "4"],
    color: ["data-color", "#e03e3e"],
    variant: ["data-variant", "ring"],
  },
  render(dom, attrs, patch, { editor }) {
    const accent = resolveBlockAccentColor(String(attrs.color || ""), "#e03e3e");
    const work = Math.max(1, Math.min(POMO_MAX_WORK, Math.round(Number(attrs.work)) || 25));
    const brk = Math.max(1, Math.min(POMO_MAX_BREAK, Math.round(Number(attrs.brk)) || 5));
    const done = Math.max(0, Number(attrs.done) || 0);
    const goal = Math.max(1, Math.min(12, Number(attrs.goal) || 4));
    const variant = String(attrs.variant || "ring");
    const [vLabel, vNext] = cycle(["ring", "minimal"], { ring: t("vblk.ring"), minimal: t("mblk.plain") }, variant);
    const bid = String(attrs.bid || "");
    let run = (bid && POMO_BY_BID.get(bid)) || POMO_BY_DOM.get(dom);
    if (!run) run = { bid, rel: "", noteTitle: "", title: "", accent, work, brk, mode: "work", endAt: null, left: work * 60, pendingDone: 0, pinned: false, task: "", taskNote: "", pendingLog: [] };
    if (bid) {
      run.bid = bid;
      POMO_BY_BID.set(bid, run);
    }
    POMO_BY_DOM.set(dom, run);
    const r = run;
    r.dom = dom;
    const info = activeNoteInfo();
    if (info) {
      r.rel = info.rel;
      r.noteTitle = /^#\s+(.+)$/m.exec(info.content)?.[1]?.trim() || "";
    }
    r.title = String(attrs.title || "");
    r.task = String(attrs.task || "");
    r.taskNote = r.task ? String(attrs.taskNote || "") : "";
    r.accent = accent;
    r.work = work;
    r.brk = brk;
    const total = () => pomoTotal(r);
    if (r.endAt === null && r.left > total()) r.left = total(); // duration shortened while paused
    if (r.pendingDone > 0 || r.pendingLog.length) {
      // focus periods that ended while the note was closed
      const n = r.pendingDone;
      const logged = r.pendingLog;
      r.pendingDone = 0;
      r.pendingLog = [];
      queueMicrotask(() => patch({ done: String(done + n), ...(logged.length ? { log: addSessions(attrs.log, logged) } : {}) }));
    }
    const sessions = parseSessions(attrs.log);
    const todayMin = sessionSummary(sessions).today;
    const ringing = r.alarm !== undefined;
    dom.className = `viz-block viz-pomo pomo-${variant} ${r.mode === "break" ? "is-break" : ""} ${ringing ? "ringing" : ""}`;
    dom.style.setProperty("--blk-accent", r.mode === "break" ? "#0f7b6c" : accent);
    const C = 2 * Math.PI * 52;
    dom.innerHTML = `
      <div class="pomo-head"><input class="pomo-title" value="${escapeAttr(String(attrs.title || ""))}" placeholder="${t("mblk.title")}" />
        <span class="pomo-mode">${r.mode === "work" ? t("mblk.focus") : t("mblk.break")}</span></div>
      ${
        ringing
          ? `<div class="pomo-alarm" data-stop>
              <span class="pomo-bell">${icons.clock}</span>
              <span>${r.mode === "break" ? t("mblk.focusOver") : t("mblk.breakOver")}</span>
              <button type="button" class="pomo-alarm-stop" data-pomo-silence>${t("mblk.stopAlarm")}</button>
            </div>`
          : ""
      }
      ${
        r.ask
          ? `<div class="pomo-ask" data-stop><span>${icons.check}</span><span class="pa-q">${escapeHtml(t("mblk.askDone", { x: r.ask.t }))}</span>
              <button type="button" class="pa-yes" data-pomo-ask-yes>${t("mblk.doneMark")}</button><button type="button" class="pa-no" data-pomo-ask-no>${t("mblk.notYet")}</button></div>`
          : ""
      }
      <button type="button" class="pomo-task ${r.task ? "set" : ""}" data-pomo-task title="${t("mblk.taskTip")}">
        <span class="pt-ico">${icons.target}</span><span class="pt-label">${r.task ? escapeHtml(r.task) : t("mblk.pickTask")}</span>${r.task && r.taskNote ? `<span class="pt-note">${escapeHtml(r.taskNote.replace(/^.*\//, "").replace(/\.md$/, ""))}</span>` : ""}<span class="pt-caret">▾</span>
      </button>
      <div class="pomo-body">
        <div class="pomo-dial">
          ${variant === "ring" ? `<svg viewBox="0 0 120 120" class="pomo-svg"><circle cx="60" cy="60" r="52" class="pomo-track"/><circle cx="60" cy="60" r="52" class="pomo-prog" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="0" transform="rotate(-90 60 60)"/></svg>` : ""}
          <div class="pomo-time">--:--</div>
        </div>
        <div class="pomo-side">
          <div class="pomo-btns">
            <button type="button" class="pomo-main" data-pomo-toggle>${icons.play}<span>${t("mblk.start")}</span></button>
            <button type="button" class="pomo-sec" data-pomo-reset title="${t("mblk.restart")}">${icons.rotateCw}</button>
            <button type="button" class="pomo-sec" data-pomo-skip title="${r.mode === "work" ? t("mblk.toBreak") : t("mblk.toFocus")}">${icons.arrowRight}</button>
            <button type="button" class="pomo-sec ${r.pinned ? "on" : ""}" data-pomo-pin title="${r.pinned ? t("mblk.unpin") : t("mblk.pinTip")}">${icons.pin}</button>
          </div>
          <div class="pomo-set">
            <button type="button" class="pomo-chip" data-pomo-work title="${t("mblk.setFocus")}">${t("mblk.focus")} ${durLabel(work)}</button>
            <button type="button" class="pomo-chip" data-pomo-brk title="${t("mblk.setBreak")}">${t("mblk.break")} ${durLabel(brk)}</button>
            <button type="button" class="pomo-chip pomo-logbtn" data-pomo-log title="${t("mblk.logTip")}">${icons.history} ${todayMin ? `${t("common.today")} ${durLabel(todayMin)}` : t("mblk.sessions")}</button>
          </div>
          <div class="pomo-dots" title="${tn("mblk.goalSessions", goal)}">
            ${Array.from({ length: Math.max(goal, done) }, (_, i) => `<span class="${i < done ? "on" : ""}"></span>`).join("")}
            <button type="button" class="pomo-goal" data-pomo-goal title="${t("mblk.changeGoal")}">${done}/${goal}</button>
          </div>
        </div>
      </div>
      <div class="vb-tools"><button type="button" class="blk-tool-pill" data-var>${vLabel}</button><button type="button" class="blk-tool-pill" data-pomo-clear>${t("mblk.resetSessions")}</button>${colorBtn(accent)}${DEL_BTN}</div>`;
    const timeEl = dom.querySelector<HTMLElement>(".pomo-time")!;
    const prog = dom.querySelector<SVGCircleElement>(".pomo-prog");
    const toggle = dom.querySelector<HTMLElement>("[data-pomo-toggle]")!;
    const redraw = () => pomoRedraw(r);
    const remaining = () => pomoRemaining(r);
    const paint = () => {
      const left = remaining();
      timeEl.textContent = `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`;
      if (prog) prog.setAttribute("stroke-dashoffset", String((C * (1 - left / total())).toFixed(1)));
      const startLabel = left < total() ? t("mblk.resume") : r.alarm !== undefined ? (r.mode === "break" ? t("mblk.startBreak") : t("mblk.startFocus")) : t("mblk.start");
      toggle.innerHTML = r.endAt === null ? `${icons.play}<span>${startLabel}</span>` : `${icons.pause}<span>${t("mblk.pause")}</span>`;
      dom.classList.toggle("running", r.endAt !== null);
    };
    const switchMode = (finished: boolean) => {
      const completed = pomoAdvance(r, finished);
      pomoSync();
      const logged = r.pendingLog;
      r.pendingLog = [];
      if (completed || logged.length) patch({ ...(completed ? { done: String(done + 1) } : {}), ...(logged.length ? { log: addSessions(attrs.log, logged) } : {}) });
      else redraw();
    };
    const tick = () => {
      paint();
      if (r.endAt !== null && remaining() <= 0) switchMode(true);
    };
    r.onTick = tick;
    if (r.endAt !== null || r.pinned || ringing) {
      POMO_LIVE.add(r);
      pomoEnsureTicker();
    }
    paint();
    if (r.endAt !== null && remaining() <= 0) queueMicrotask(tick);
    toggle.addEventListener("click", (e) => {
      e.stopPropagation();
      const wasRinging = pomoToggle(r);
      pomoSync();
      if (wasRinging) redraw();
      else paint();
    });
    dom.querySelector("[data-pomo-silence]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      stopAlarm(r);
      pomoSync();
      redraw();
    });
    dom.querySelector("[data-pomo-reset]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      stopAlarm(r);
      r.endAt = null;
      r.left = total();
      pomoSync();
      redraw();
    });
    dom.querySelector("[data-pomo-skip]")?.addEventListener("click", (e) => { e.stopPropagation(); switchMode(false); });
    dom.querySelector("[data-pomo-pin]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!r.bid) return; // the id arrives right after the first draw
      r.pinned = !r.pinned;
      if (r.pinned) {
        POMO_LIVE.add(r);
        pomoEnsureTicker();
      }
      pomoSync();
      redraw();
    });
    dom.querySelector("[data-pomo-work]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      openDurationPicker(e.currentTarget as HTMLElement, t("mblk.focusLen"), work, [15, 25, 30, 45, 50, 60, 90, 120], POMO_MAX_WORK, (next) => {
        if (r.mode === "work" && r.endAt === null) r.left = next * 60;
        patch({ work: String(next) });
      });
    });
    dom.querySelector("[data-pomo-brk]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      openDurationPicker(e.currentTarget as HTMLElement, t("mblk.breakLen"), brk, [3, 5, 10, 15, 20, 30], POMO_MAX_BREAK, (next) => {
        if (r.mode === "break" && r.endAt === null) r.left = next * 60;
        patch({ brk: String(next) });
      });
    });
    dom.querySelector("[data-pomo-task]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      openTaskPicker(e.currentTarget as HTMLElement, r.task, (t, n) => {
        r.ask = undefined;
        patch({ task: t, taskNote: t ? n : "" });
      });
    });
    dom.querySelector("[data-pomo-log]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      openSessionLog(e.currentTarget as HTMLElement, String(attrs.title || ""), attrs.log, accent, () => patch({ log: "" }));
    });
    dom.querySelector("[data-pomo-ask-no]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      r.ask = undefined;
      redraw();
    });
    dom.querySelector("[data-pomo-ask-yes]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      const ask = r.ask;
      r.ask = undefined;
      if (!ask) return redraw();
      void completeTask(editor, ask.t, ask.n).then((ok) => {
        if (ok && r.task === ask.t) patch({ task: "", taskNote: "" });
        else redraw();
        if (!ok) window.setTimeout(() => dom.querySelector<HTMLElement>(".pomo-task .pt-label")?.replaceChildren(t("mblk.taskGone")), 30);
      });
    });
    dom.querySelector("[data-pomo-goal]")?.addEventListener("click", (e) => { e.stopPropagation(); patch({ goal: String(goal >= 8 ? 2 : goal + 1) }); });
    dom.querySelector("[data-pomo-clear]")?.addEventListener("click", (e) => { e.stopPropagation(); patch({ done: "0" }); });
    guardInput(dom.querySelector(".pomo-title")!, (v) => patch({ title: v }));
    wireVariant(dom, vNext, patch);
    wireColor(dom, t("mblk.timerColor"), accent, patch);
  },
});

/* ---------------- v0.10.1: Eisenhower priority matrix ---------------- */

interface MatrixTask { t: string; done?: boolean }
const MATRIX_QUADS = () => [
  { key: "do", title: t("mblk.qDo"), sub: t("mblk.qDoSub"), color: "#e03e3e" },
  { key: "plan", title: t("mblk.qPlan"), sub: t("mblk.qPlanSub"), color: "#2383e2" },
  { key: "delegate", title: t("mblk.qDelegate"), sub: t("mblk.qDelegateSub"), color: "#d9730d" },
  { key: "drop", title: t("mblk.qDrop"), sub: t("mblk.qDropSub"), color: "#9b9a97" },
];
const DEFAULT_MATRIX = (): MatrixTask[][] => [
  [{ t: t("mblk.m1") }, { t: t("mblk.m2") }],
  [{ t: t("mblk.m3") }, { t: t("mblk.m4") }],
  [{ t: t("mblk.m5") }],
  [{ t: t("mblk.m6") }],
];
const MATRIX_MIME = "application/x-lernkern-matrix";

export const MatrixBlock = simpleBlock({
  name: "matrixBlock",
  marker: "data-matrix",
  track: "list",
  attrs: {
    title: ["data-title", () => t("mblk.matrixTitle")],
    quads: ["data-quads", () => JSON.stringify(DEFAULT_MATRIX())],
    variant: ["data-variant", "soft"],
  },
  render(dom, attrs, patch) {
    const raw = parseList<MatrixTask[]>(attrs.quads, DEFAULT_MATRIX());
    const quads: MatrixTask[][] = [0, 1, 2, 3].map((i) => (Array.isArray(raw[i]) ? raw[i].map((x) => ({ t: String(x?.t ?? ""), done: !!x?.done })) : []));
    const save = () => patch({ quads: JSON.stringify(quads) });
    const variant = String(attrs.variant || "soft");
    const [vLabel, vNext] = cycle(["soft", "bold", "lined"], { soft: t("mblk.soft"), bold: t("mblk.colorful"), lined: t("mblk.striped") }, variant);
    dom.className = `viz-block viz-matrix mxv-${variant}`;
    dom.innerHTML = `
      <div class="mx-head"><input class="mx-title" value="${escapeAttr(String(attrs.title || ""))}" placeholder="${t("mblk.title")}" /></div>
      <div class="mx-axes"><span>${t("mblk.urgent")}</span><span>${t("mblk.notUrgent")}</span></div>
      <div class="mx-grid">
        ${MATRIX_QUADS().map(
          (q, qi) => `
          <div class="mx-quad" data-qi="${qi}" style="--mx:${q.color}" data-own-drag>
            <div class="mx-qhead"><b>${q.title}</b><small>${q.sub}</small><span class="mx-count">${quads[qi].filter((t) => !t.done).length}</span></div>
            <div class="mx-list">
              ${quads[qi]
                .map(
                  (task, ti) => `<div class="mx-task ${task.done ? "done" : ""}" draggable="true" data-own-drag data-qi="${qi}" data-ti="${ti}">
                    <button type="button" class="mx-chk" data-qi="${qi}" data-ti="${ti}">${task.done ? icons.check : ""}</button>
                    <input class="mx-txt" data-qi="${qi}" data-ti="${ti}" value="${escapeAttr(task.t)}" placeholder="${t("mblk.task")}" />
                    <button type="button" class="mx-del" data-qi="${qi}" data-ti="${ti}" title="${t("common.delete")}">×</button></div>`
                )
                .join("")}
            </div>
            <button type="button" class="mx-add" data-qi="${qi}">+ ${t("common.add")}</button>
          </div>`
        ).join("")}
      </div>
      <div class="mx-yaxis"><span>${t("mblk.important")}</span><span>${t("mblk.notImportant")}</span></div>
      <div class="vb-tools"><button type="button" class="blk-tool-pill" data-var>${vLabel}</button><button type="button" class="blk-tool-pill" data-mx-clean>${t("mblk.doneClear")}</button>${DEL_BTN}</div>`;
    guardInput(dom.querySelector(".mx-title")!, (v) => patch({ title: v }));
    const at = (el: HTMLElement) => quads[Number(el.dataset.qi)][Number(el.dataset.ti)];
    dom.querySelectorAll<HTMLInputElement>(".mx-txt").forEach((i) => guardInput(i, (v) => { at(i).t = v; save(); }));
    dom.querySelectorAll<HTMLElement>(".mx-chk").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); at(b).done = !at(b).done; save(); }));
    dom.querySelectorAll<HTMLElement>(".mx-del").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); quads[Number(b.dataset.qi)].splice(Number(b.dataset.ti), 1); save(); }));
    dom.querySelectorAll<HTMLElement>(".mx-add").forEach((b) =>
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        const qi = Number(b.dataset.qi);
        quads[qi].push({ t: "", done: false });
        save();
        setTimeout(() => {
          const ins = dom.querySelectorAll<HTMLElement>(".mx-quad")[qi]?.querySelectorAll<HTMLInputElement>(".mx-txt");
          ins?.[ins.length - 1]?.focus();
        }, 0);
      })
    );
    dom.querySelector("[data-mx-clean]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      quads.forEach((q, i) => (quads[i] = q.filter((t) => !t.done)));
      save();
    });
    // drag tasks between quadrants
    dom.querySelectorAll<HTMLElement>(".mx-task").forEach((el) => {
      el.addEventListener("dragstart", (e) => {
        if ((e.target as HTMLElement).closest("input")) return e.preventDefault();
        e.dataTransfer?.setData(MATRIX_MIME, `${el.dataset.qi}:${el.dataset.ti}`);
        if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
        el.classList.add("dragging");
      });
      el.addEventListener("dragend", () => {
        el.classList.remove("dragging");
        dom.querySelectorAll(".mx-quad.over").forEach((q) => q.classList.remove("over"));
      });
    });
    dom.querySelectorAll<HTMLElement>(".mx-quad").forEach((q) => {
      q.addEventListener("dragover", (e) => {
        if (!e.dataTransfer?.types.includes(MATRIX_MIME)) return;
        e.preventDefault();
        e.stopPropagation();
        q.classList.add("over");
      });
      q.addEventListener("dragleave", (e) => { if (!q.contains(e.relatedTarget as globalThis.Node)) q.classList.remove("over"); });
      q.addEventListener("drop", (e) => {
        const data = e.dataTransfer?.getData(MATRIX_MIME);
        q.classList.remove("over");
        if (!data) return;
        e.preventDefault();
        e.stopPropagation();
        const [fq, ft] = data.split(":").map(Number);
        const to = Number(q.dataset.qi);
        const task = quads[fq]?.[ft];
        if (!task || fq === to) return;
        quads[fq].splice(ft, 1);
        quads[to].push(task);
        save();
      });
    });
    wireVariant(dom, vNext, patch);
  },
});

/* ---------------- v0.10.1: vocabulary list (German articles coloured) ---------------- */

interface VocabWord { w: string; art?: string; m: string; ex?: string; ok?: boolean }
const ARTICLES = ["", "der", "die", "das"];
const DEFAULT_VOCAB = (): VocabWord[] => [
  { art: "der", w: "Schaltschrank", m: t("mblk.v1"), ex: "Der Schaltschrank ist verdrahtet." },
  { art: "die", w: "Steuerung", m: t("mblk.v2"), ex: "Die Steuerung läuft mit SPS." },
  { art: "das", w: "Werkzeug", m: t("mblk.v3"), ex: "Das Werkzeug liegt im Koffer." },
  { art: "", w: "prüfen", m: t("mblk.v4"), ex: "Wir prüfen die Spannung." },
];

export const VocabBlock = simpleBlock({
  name: "vocabBlock",
  marker: "data-vocab",
  track: "list",
  attrs: {
    title: ["data-title", () => t("mblk.vocabTitle")],
    words: ["data-words", () => JSON.stringify(DEFAULT_VOCAB())],
    variant: ["data-variant", "table"],
    quiz: ["data-quiz", "false"],
  },
  render(dom, attrs, patch) {
    const words = parseList<VocabWord>(attrs.words, DEFAULT_VOCAB()).map((x) => ({
      w: String(x?.w ?? ""),
      art: ARTICLES.includes(String(x?.art ?? "")) ? String(x?.art ?? "") : "",
      m: String(x?.m ?? ""),
      ex: String(x?.ex ?? ""),
      ok: !!x?.ok,
    }));
    const save = () => patch({ words: JSON.stringify(words) });
    const variant = String(attrs.variant || "table");
    const quiz = String(attrs.quiz) === "true";
    const [vLabel, vNext] = cycle(["table", "cards"], { table: t("edm.table"), cards: t("mblk.cards") }, variant);
    const known = words.filter((x) => x.ok).length;
    dom.className = `viz-block viz-vocab vocv-${variant} ${quiz ? "quiz" : ""}`;
    const row = (x: VocabWord, i: number) => `
      <div class="voc-row ${x.ok ? "ok" : ""}">
        <button type="button" class="voc-art art-${x.art || "none"}" data-art="${i}" title="${t("mblk.article")}">${x.art || "–"}</button>
        <input class="voc-w" data-i="${i}" value="${escapeAttr(x.w)}" placeholder="${t("mblk.word")}" />
        <input class="voc-m" data-i="${i}" value="${escapeAttr(x.m)}" placeholder="${t("mblk.meaning")}" />
        <input class="voc-ex" data-i="${i}" value="${escapeAttr(x.ex || "")}" placeholder="${t("mblk.example")}" />
        <button type="button" class="voc-ok" data-ok="${i}" title="${t("mblk.learned")}">${x.ok ? icons.check : ""}</button>
        <button type="button" class="voc-del" data-del="${i}" title="${t("common.delete")}">×</button>
      </div>`;
    dom.innerHTML = `
      <div class="voc-head"><input class="voc-title" value="${escapeAttr(String(attrs.title || ""))}" placeholder="${t("mblk.title")}" />
        <span class="voc-sum">${t("mblk.learnedOf", { known, total: words.length })}</span></div>
      <div class="voc-legend"><span class="art-der">der</span><span class="art-die">die</span><span class="art-das">das</span>${quiz ? `<em>${t("mblk.testHover")}</em>` : ""}</div>
      <div class="voc-list">${words.map(row).join("")}</div>
      <button type="button" class="voc-add">${t("mblk.addWordBtn")}</button>
      <div class="vb-tools"><button type="button" class="blk-tool-pill" data-var>${vLabel}</button><button type="button" class="blk-tool-pill ${quiz ? "on" : ""}" data-vc-quiz>${quiz ? t("mblk.testOn") : t("mblk.test")}</button>${DEL_BTN}</div>`;
    guardInput(dom.querySelector(".voc-title")!, (v) => patch({ title: v }));
    const field = (cls: string, key: "w" | "m" | "ex") =>
      dom.querySelectorAll<HTMLInputElement>(cls).forEach((inp) => guardInput(inp, (v) => { words[Number(inp.dataset.i)][key] = v; save(); }));
    field(".voc-w", "w");
    field(".voc-m", "m");
    field(".voc-ex", "ex");
    dom.querySelectorAll<HTMLElement>("[data-art]").forEach((b) =>
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        const x = words[Number(b.dataset.art)];
        x.art = ARTICLES[(ARTICLES.indexOf(x.art || "") + 1) % ARTICLES.length];
        save();
      })
    );
    dom.querySelectorAll<HTMLElement>("[data-ok]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); const x = words[Number(b.dataset.ok)]; x.ok = !x.ok; save(); }));
    dom.querySelectorAll<HTMLElement>("[data-del]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); words.splice(Number(b.dataset.del), 1); save(); }));
    dom.querySelector(".voc-add")?.addEventListener("click", (e) => {
      e.stopPropagation();
      words.push({ w: "", art: "", m: "", ex: "", ok: false });
      save();
      setTimeout(() => {
        const ins = dom.querySelectorAll<HTMLInputElement>(".voc-w");
        ins[ins.length - 1]?.focus();
      }, 0);
    });
    dom.querySelector("[data-vc-quiz]")?.addEventListener("click", (e) => { e.stopPropagation(); patch({ quiz: quiz ? "false" : "true" }); });
    wireVariant(dom, vNext, patch);
  },
});

export const MORE_BLOCKS = [TocBlock, CountdownBlock, LinkCardBlock, HabitBlock, StickyBlock, KanbanBlock, CardsBlock, BannerBlock, RatingBlock, FlashcardBlock, TimelineBlock, GaugeBlock, WeekBlock, PomodoroBlock, MatrixBlock, VocabBlock];
export const MORE_BLOCK_TYPES = MORE_BLOCKS.map((b) => b.name);
