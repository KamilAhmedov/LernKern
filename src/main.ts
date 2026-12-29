import "./style.css";
import "./style-fixes.css";
import "./notion.css";
import "./blocks.css";
import "./design.css";
import "./life.css";
import "./print.css";
import "./lock.css";
import "./time.css";
import "./media.css";
import "./weather.css";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { api, GlobalGraph, graphFromNotes, isTauri, NoteDetail, NoteMeta, setAttachmentEncryption, StorageStats, titleKey, TrashItem, winControls } from "./api";
import { clearAttachmentCache, saveImageAsRef } from "./attachments";
import { ensureUnlocked, lockNoteFlow, lockSettingsFlow, lockState, mountLockScreen, refreshLockStatus, setupFlow, startAutoLock, unlockFlow } from "./lockUi";
import { closeColorStudioPopover, getSavedPalette, mountColorStudio, openColorStudioPopover } from "./colorStudio";
import { BlockHitContext, LiveNoteEditor } from "./editor";
import { icons } from "./icons";
import { appLogo } from "./logo";
import { compareText, getLang, initI18n, LANGS, onLangChange, PICKER_LANGS, setLang, t, tn, type Lang } from "./i18n";
import { ContextAction, PageDesignController } from "./pageDesigner";
import { STICKER_MIME } from "./stickerMime";
import { cleanTag, removeTag } from "./tags";
import { markWords, words as wordsOf } from "./smartSearch";
/** The sticker panel and its pictures load the first time they are needed. */
const loadStickers = () => import("./stickers");
import { openDesktopConfirm, openDesktopPrompt } from "./ui";
import { openAttachmentsPanel } from "./attachmentsPanel";
import { MORE_BLOCK_TYPES, setExternalOpener } from "./moreBlocks";
import { LIFE_BLOCK_TYPES } from "./lifeBlocks";
import { flushStats, isoWeek, setActiveNoteProvider, staleWeeklyBlocks } from "./stats";
import { focusBlockHistory, mountDoneLog } from "./historyPanel";
import { initTour, maybeWelcome, resumeTour, startTour, tourInfo, type ChapterId } from "./tour";

const VISUAL_BLOCK_TYPES = ["chartBlock", "metricBlock", "stepsBlock", "compareBlock", "quoteBlock", ...MORE_BLOCK_TYPES, ...LIFE_BLOCK_TYPES];
import type { PickerResult } from "./templatePicker";

/* Views that are not needed to open the app load the first time they are used (and in the
 * background a few seconds after start-up), so the start reads less code. A loaded module is
 * kept: later uses are immediate. */
const lazy = <T>(load: () => Promise<T>) => {
  let mod: T | null = null;
  let p: Promise<T> | null = null;
  const get = () => (p ||= load().then((m) => (mod = m)).catch((e) => { p = null; throw e; }));
  return { get, now: () => mod };
};
const studiosMod = lazy(() => import("./studios"));
const canvasMod = lazy(() => import("./visualizer"));
const statsViewMod = lazy(() => import("./statsView"));
const storageViewMod = lazy(() => import("./storageView"));
const pickerMod = lazy(() => import("./templatePicker"));
const templatesMod = lazy(() => import("./templates"));
const dailyMod = lazy(() => import("./dailyNote"));
function preloadViews() {
  for (const m of [studiosMod, canvasMod, statsViewMod, storageViewMod, pickerMod, templatesMod, dailyMod]) void m.get().catch(() => undefined);
}

let folders: string[] = [];
let notes: NoteMeta[] = [];
let trashItems: TrashItem[] = [];
let openTabs: string[] = [];
let activeNote: NoteDetail | null = null;
let globalGraph: GlobalGraph | null = null;
let storageStats: StorageStats | null = null;
/** true until the notes are read at start-up: the page stays blank instead of "no notes yet" */
let booting = true;

type WorkspaceView = "document" | "gallery" | "timeline" | "kanban" | "canvas" | "mindmap" | "graph" | "stats";
let workspaceView: WorkspaceView = "document";
let insTab: "outline" | "graph" | "mindmap" | "links" | "done" = "outline";
let showSidebar = true;
let showInspector = true;
let showElementDock = false;
let sidebarWidth = 236;
let inspectorWidth = 272;
let editorFontSize = Number(localStorage.getItem("lernkern_font_size") || 16) || 16;
let collapsedFolders = new Set<string>();
let pageFullWidth = localStorage.getItem("lernkern_full_width") === "1";
// Back/forward history of opened notes (Alt+← / Alt+→, mouse side buttons)
let navBack: string[] = [];
let navFwd: string[] = [];
let navigatingHistory = false;
let activeTagFilter: string | null = null;
/** the sidebar shows every tag, not only the 14 most used */
let showAllTags = false;
setExternalOpener((url) => {
  api.openUrl(url).catch((err) => showToast(t("app.linkOpenFailed", { err: String(err) })));
});
/** save state as a text key: drawn in the current language (also after a language change) */
type SaveStatus = "status.ready" | "status.saved" | "status.saving" | "status.failed";
let saveStatus: SaveStatus = "status.ready";
let saveTimer: number | undefined;
let liveEditor: LiveNoteEditor | null = null;
let pageDesigner: PageDesignController | null = null;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

let toastTimer: number | undefined;
function showToast(msg: string) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove("show"), 2500);
}

function cancelPendingSave() {
  if (saveTimer !== undefined) {
    window.clearTimeout(saveTimer);
    saveTimer = undefined;
  }
}

function setSaveStatus(key: SaveStatus) {
  saveStatus = key;
  const lbl = document.getElementById("saveStatusLabel");
  if (lbl) lbl.textContent = t(key);
  const dot = document.getElementById("saveStatusDot");
  dot?.classList.toggle("saving", key === "status.saving");
  dot?.classList.toggle("error", key === "status.failed");
}

/**
 * A field inside a block of the page (a sticky note, a vocabulary row, a free note on the page …)
 * keeps what is typed until it loses focus. Before the note is written, closed or the window goes,
 * that text is handed to the note, so it cannot be lost.
 */
function commitFocusedField() {
  const el = document.activeElement;
  if (!(el instanceof HTMLElement) || el === document.body) return;
  if (el.closest(".ProseMirror") && el.matches("input, textarea, select")) el.blur();
  else if (el.closest("#freeformOverlayRoot") && el.isContentEditable) el.blur();
}

/** The tag pills above the page (a #tag in the text and a "+ Add Tag" tag look the same). */
function tagPillsHtml(tags: string[]): string {
  return tags
    .map((tag) => `<span class="doc-tag-pill">${icons.tag} ${escapeHtml(tag)} <button class="doc-tag-del" data-del-tag="${escapeHtml(tag)}" title="${t("doc.removeTag")}">×</button></span>`)
    .join("");
}

/** Puts the saved note's tags above the page: a #tag typed in the text shows there at once. */
function refreshTagPills(tags: string[]) {
  const row = document.querySelector<HTMLElement>(".doc-tags-row");
  if (!row) return;
  const shown = [...row.querySelectorAll<HTMLElement>(".doc-tag-pill [data-del-tag]")].map((b) => b.dataset.delTag);
  if (shown.join("\n") === tags.join("\n")) return;
  row.querySelectorAll(".doc-tag-pill").forEach((pill) => pill.remove());
  row.insertAdjacentHTML("afterbegin", tagPillsHtml(tags));
  bindTagDeleteButtons(row);
}

function bindTagDeleteButtons(root: ParentNode) {
  root.querySelectorAll<HTMLElement>("[data-del-tag]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      if (!activeNote) return;
      await flushPendingSave();
      const tag = btn.dataset.delTag!;
      const own = activeNote.meta.own_tags || [];
      if (own.some((x) => titleKey(x) === titleKey(tag))) {
        activeNote = await api.setNoteTags(activeNote.meta.rel_path, own.filter((x) => titleKey(x) !== titleKey(tag)));
      }
      // a #tag written in the text goes from there too (a tag in both would stay otherwise)
      const updated = removeTag(activeNote.content, tag);
      if (updated !== activeNote.content) activeNote = await api.saveNote(activeNote.meta.rel_path, updated);
      await refreshVaultData();
      renderApp();
    });
  });
}

/** Writes the editor's current markdown to disk immediately (used before any operation that re-reads or re-renders). */
async function flushPendingSave() {
  commitFocusedField();
  if (saveTimer !== undefined) {
    window.clearTimeout(saveTimer);
    saveTimer = undefined;
    if (activeNote && liveEditor) {
      const targetPath = activeNote.meta.rel_path;
      const md = liveEditor.getMarkdown();
      try {
        const saved = await api.saveNote(targetPath, md);
        if (activeNote?.meta.rel_path === targetPath) activeNote = saved;
        setSaveStatus("status.saved");
      } catch (err) {
        setSaveStatus("status.failed");
        showToast(t("app.saveError", { err: String(err) }));
      }
    }
  }
}

/** Light refresh used after autosave: only the note list (no disk-usage walk / graph rebuild). */
async function refreshNotesOnly() {
  notes = await api.listNotes();
}

/**
 * After a save only that note's list entry changed (its words, tags, links, time): it is put in
 * place instead of reading the whole list again. A new title can change the order (the list is
 * sorted by title), so then, or for a note not in the list yet, the list is read anew.
 */
async function updateSavedNoteMeta(relPath: string, meta: NoteMeta) {
  const i = notes.findIndex((n) => n.rel_path === relPath);
  if (i < 0 || notes[i].title !== meta.title || notes[i].pinned !== meta.pinned) {
    await refreshNotesOnly();
    return;
  }
  notes = notes.slice();
  notes[i] = meta;
}

async function refreshVaultData() {
  [folders, notes, trashItems] = await Promise.all([api.listFolders(), api.listNotes(), api.listTrash()]);
  globalGraph = graphFromNotes(notes);
  scheduleStorageStats();
}

/* The storage size walks the whole vault (backups, history, attachments) and is only shown in the
 * status bar and the settings menu: it is measured after the screen is drawn, once for a burst of
 * changes, and written into those two places when it arrives. */
let storageTimer: number | undefined;
let storageSeq = 0;
function scheduleStorageStats(delay = 600) {
  window.clearTimeout(storageTimer);
  storageTimer = window.setTimeout(() => {
    const seq = ++storageSeq;
    void api
      .getStorageStats()
      .then((st) => {
        if (seq === storageSeq) showStorageStats(st);
      })
      .catch(() => undefined);
  }, delay);
}
function showStorageStats(st: StorageStats) {
  storageStats = st;
  const size = formatBytes(st.total_bytes);
  const status = document.getElementById("statusStorageBtn");
  if (status) status.innerHTML = `${icons.db} ${size}`;
  const row = document.querySelector("#settingsStorageRow .set-val");
  if (row) row.innerHTML = `${size}${icons.chevRight}`;
}

async function openNoteByRelPath(relPath: string) {
  // Re-clicking the already open note must not rebuild the editor (would lose undo history & cursor)
  if (activeNote?.meta.rel_path === relPath && workspaceView === "document" && liveEditor) return;
  await flushPendingSave();
  void flushStats();
  if (!openTabs.includes(relPath)) openTabs.push(relPath);
  const prevPath = activeNote?.meta.rel_path;
  activeNote = await api.readNote(relPath);
  if (!navigatingHistory && prevPath && prevPath !== relPath) {
    navBack.push(prevPath);
    if (navBack.length > 50) navBack.shift();
    navFwd = [];
  }
  workspaceView = "document";
  saveStatus = "status.saved";
  renderApp();
}

async function closeTab(relPath: string) {
  await flushPendingSave();
  openTabs = openTabs.filter((p) => p !== relPath);
  if (activeNote?.meta.rel_path === relPath) {
    const next = openTabs[openTabs.length - 1];
    if (next) await openNoteByRelPath(next);
    else {
      activeNote = null;
      renderApp();
    }
  } else {
    renderApp();
  }
}

async function openNoteByTitleOrCreate(title: string) {
  const found = notes.find((n) => titleKey(n.title) === titleKey(title));
  if (found) {
    await openNoteByRelPath(found.rel_path);
    return;
  }
  // Attachment links (e.g. "20261201_120000_kira.pdf") open the file instead of creating a note with that name
  if (/^\d{8}_\d{6}_.+\.[a-z0-9]{2,5}$/i.test(title)) {
    try {
      await api.openAttachment(title);
    } catch (err) {
      showToast(t("app.attachOpenFailed", { err: String(err) }));
    }
    return;
  }
  const created = await api.createNote("Gunluk_Yasam", title);
  await refreshVaultData();
  await openNoteByRelPath(created.meta.rel_path);
  showToast(t("app.noteCreated", { title }));
}

function buildMiniGraphSvg(note: NoteDetail): string {
  const links = note.meta.links.slice(0, 4);
  const pos = [
    { x: 58, y: 45 },
    { x: 222, y: 48 },
    { x: 64, y: 158 },
    { x: 218, y: 158 },
  ];
  const lines = links.map((_, i) => `<line x1="140" y1="102" x2="${pos[i].x}" y2="${pos[i].y}" stroke="var(--border-strong)" stroke-width="1.4"/>`).join("");
  const nodes = links
    .map((l, i) => `<g style="cursor:pointer" data-link="${escapeHtml(l)}"><circle cx="${pos[i].x}" cy="${pos[i].y}" r="6.5" fill="var(--accent)"/><text x="${pos[i].x - 28}" y="${pos[i].y - 10}" fill="var(--text-secondary)" font-size="9.5">${escapeHtml(l.slice(0, 15))}</text></g>`)
    .join("");
  return `<svg viewBox="0 0 280 205">${lines}${nodes}<circle cx="140" cy="102" r="10" fill="var(--accent)"/><text x="108" y="128" fill="var(--text-primary)" font-size="10.5" font-weight="600">${escapeHtml(note.meta.title.slice(0, 16))}</text></svg>`;
}

function buildMiniMindSvg(note: NoteDetail): string {
  const headings = note.content
    .split("\n")
    .filter((l) => l.startsWith("## "))
    .map((l) => l.slice(3).trim())
    .slice(0, 4);
  const items = headings.length ? headings : [t("inspector.mainContent")];
  const step = 185 / (items.length + 1);
  const branches = items
    .map((h, i) => {
      const y = 12 + step * (i + 1);
      return `<path d="M 88 102 C 110 102, 114 ${y}, 134 ${y}" stroke="var(--accent)" fill="none" stroke-width="1.4"/><rect x="134" y="${y - 11}" width="132" height="22" rx="4" fill="var(--bg-surface)" stroke="var(--border-strong)"/><text x="142" y="${y + 4}" fill="var(--text-primary)" font-size="9.5">${escapeHtml(h.slice(0, 18))}</text>`;
    })
    .join("");
  return `<svg viewBox="0 0 280 205">${branches}<rect x="10" y="90" width="78" height="24" rx="5" fill="var(--accent)"/><text x="16" y="106" fill="#fff" font-size="9.5" font-weight="600">${escapeHtml(note.meta.title.slice(0, 11))}</text></svg>`;
}

/** Saves run one after another: two at once (language and tour, say) would each read the old file and the later one would drop the other change. */
let prefsQueue: Promise<void> = Promise.resolve();
function savePreferences(patch: { theme?: "light" | "dark"; fontSize?: number; lang?: string; tour?: unknown }): Promise<void> {
  prefsQueue = prefsQueue.then(async () => {
    try {
      const raw = await api.readPrefs();
      const cur = raw && raw.startsWith("{") ? JSON.parse(raw) : {};
      const next = { ...cur, ...patch };
      await api.savePrefs(JSON.stringify(next));
    } catch { /* ignore */ }
  });
  return prefsQueue;
}

function getOutlineHeadings(): { level: number; text: string; banner?: boolean }[] {
  if (liveEditor) return liveEditor.getHeadings();
  if (!activeNote) return [];
  let inFence = false;
  const out: { level: number; text: string; banner?: boolean }[] = [];
  for (const l of activeNote.content.split("\n")) {
    if (/^\s*(```|~~~)/.test(l)) inFence = !inFence;
    if (inFence) continue;
    if (/^#{1,3}\s+/.test(l)) {
      out.push({ level: l.startsWith("### ") ? 3 : l.startsWith("## ") ? 2 : 1, text: l.replace(/^#{1,3}\s+/, "").trim() });
    } else if (/^<div\s+data-banner="true"/.test(l)) {
      const dt = /\sdata-title="([^"]*)"/.exec(l)?.[1];
      const text = (dt ?? t("inspector.newSection")).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();
      if (text) out.push({ level: 1, text, banner: true });
    }
  }
  return out;
}

function inspectorBodyHtml(): string {
  const headings = getOutlineHeadings();
  return `
          ${
            insTab === "done"
              ? `<div id="doneLogHost" class="dl-host"></div>`
              : insTab === "outline"
              ? headings.length
                ? headings.map((h, i) => `<div class="outline-item lvl${h.level}${h.banner ? " is-banner" : ""}" data-h-idx="${i}"${h.banner ? ` title="${t("inspector.banner")}"` : ""}>${escapeHtml(h.text)}</div>`).join("")
                : `<div style="font-size:12px; color:var(--text-muted);">${t("inspector.noHeadings")}</div>`
              : insTab === "graph"
              ? `<div class="graph-box">${activeNote ? buildMiniGraphSvg(activeNote) : ""}</div>
                 <button class="btn" id="expandGraphBtn">${t("inspector.fullGraph")}</button>
                 ${
                   activeNote
                     ? `<div>
                         <div class="group-label" style="padding:6px 0;">${t("inspector.backlinks", { n: activeNote.backlinks.length })}</div>
                         ${
                           activeNote.backlinks.length
                             ? activeNote.backlinks
                                 .map(
                                   (b) => `<div class="ins-card" data-open-path="${escapeHtml(b.rel_path)}" style="margin-bottom:6px;">
                                     <div style="font-weight:600; color:var(--accent);">${escapeHtml(b.title)}</div>
                                     <div style="font-size:11px; color:var(--text-secondary);">${escapeHtml(b.snippet)}</div>
                                   </div>`
                                 )
                                 .join("")
                             : `<div style="font-size:11.5px; color:var(--text-muted);">${t("inspector.noBacklinks")}</div>`
                         }
                       </div>`
                     : ""
                 }`
              : insTab === "mindmap"
              ? `<div class="graph-box">${activeNote ? buildMiniMindSvg(activeNote) : ""}</div>
                 <button class="btn" id="expandMindBtn">${t("inspector.fullMind")}</button>`
              : activeNote
              ? `<div>
                  <div class="group-label" style="padding:0 0 6px;">${t("inspector.outgoing", { n: activeNote.meta.links.length })}</div>
                  ${activeNote.meta.links
                    .map(
                      (l) => `<div class="ins-card" data-link="${escapeHtml(l)}" style="margin-bottom:6px;">
                        <strong>${escapeHtml(l)}</strong>
                      </div>`
                    )
                    .join("")}
                </div>
                <div>
                  <div class="group-label" style="padding:8px 0 6px;">${t("inspector.suggested", { n: activeNote.suggestions.length })}</div>
                  ${
                    activeNote.suggestions.length
                      ? activeNote.suggestions
                          .map(
                            (s) => `<div class="ins-card" data-suggest-link="${escapeHtml(s.title)}" style="margin-bottom:6px;">
                              <div style="font-weight:600;">${escapeHtml(s.title)}</div>
                              <div style="font-size:11px; color:var(--sage);">${t("inspector.suggestHint")}</div>
                            </div>`
                          )
                          .join("")
                      : `<div style="font-size:11.5px; color:var(--text-muted);">${t("inspector.noSuggestions")}</div>`
                  }
                </div>`
              : ""
          }`;
}

/** Notes outside the listed folders (a .md file put straight into the notes folder by hand): one plain group, no folder menu. */
function looseGroup(list: NoteMeta[], row: (n: NoteMeta, pinned: boolean) => string): string {
  if (!list.length) return "";
  return `<div class="folder-group">
      <div class="folder-header loose">
        <span class="folder-left">${icons.chevDown} ${icons.folder}<span class="note-row-text">${escapeHtml(t("sidebar.noFolder"))}</span></span>
        <span class="folder-count">${list.length}</span>
      </div>
      <div class="folder-notes">${list.map((n) => row(n, false)).join("")}</div>
    </div>`;
}

/** Every tag once ("#Okul" and "#okul" are one), the most used first. */
function tagsByUse(): string[] {
  const count = new Map<string, { tag: string; n: number }>();
  for (const tag of notes.flatMap((n) => n.tags)) {
    const k = titleKey(tag);
    const e = count.get(k);
    if (e) e.n++;
    else count.set(k, { tag, n: 1 });
  }
  return [...count.values()].sort((a, b) => b.n - a.n || a.tag.localeCompare(b.tag)).map((e) => e.tag);
}

function sidebarScrollHtml(): string {
  const tags = tagsByUse();
  // the 14 most used; the rest behind "+N" (before, tags past the 14th were never shown)
  const allTags = showAllTags ? tags : tags.slice(0, 14);
  if (activeTagFilter && !allTags.includes(activeTagFilter)) allTags.push(activeTagFilter);
  const pinnedNotes = notes.filter((n) => n.pinned);
  const filterKey = activeTagFilter ? titleKey(activeTagFilter) : "";
  const filteredNotes = activeTagFilter ? notes.filter((n) => n.tags.some((x) => titleKey(x) === filterKey)) : notes;
  const row = (n: NoteMeta, pinned: boolean) => `<div class="note-row ${pinned ? "pinned" : ""} ${activeNote?.meta.rel_path === n.rel_path ? "active" : ""}" data-note-path="${escapeHtml(n.rel_path)}" draggable="true" title="${escapeHtml(n.title)}">
      <span class="note-row-title">${n.locked ? `<span class="note-lock-ico">${icons.lock}</span>` : pinned ? icons.pin : icons.file}<span class="note-row-text">${escapeHtml(n.title)}</span></span>
      <button class="note-row-more" data-note-menu="${escapeHtml(n.rel_path)}" title="${t("sidebar.options")}">${icons.dots}</button>
    </div>`;
  return `
    ${
      pinnedNotes.length
        ? `<div>
            <div class="group-label"><span>${t("sidebar.pinned")}</span><span>${pinnedNotes.length}</span></div>
            ${pinnedNotes.map((n) => row(n, true)).join("")}
          </div>`
        : ""
    }
    ${
      activeTagFilter
        ? `<div class="tag-filter-bar">
            <span>${escapeHtml(t("sidebar.filter", { tag: activeTagFilter }))}</span>
            <button class="btn" style="height:22px; padding:0 7px; font-size:10px;" id="clearTagFilterBtn">${t("sidebar.clear")}</button>
          </div>`
        : ""
    }
    <div>
      <div class="group-label"><span>${t("sidebar.folders")}</span><span>${filteredNotes.length}</span></div>
      ${folders
        .map((folder) => {
          const fNotes = filteredNotes.filter((n) => n.folder === folder);
          const isClosed = collapsedFolders.has(folder);
          return `
            <div class="folder-group ${isClosed ? "closed" : ""}">
              <div class="folder-header" data-folder="${escapeHtml(folder)}">
                <span class="folder-left">${isClosed ? icons.chevRight : icons.chevDown} ${icons.folder}<span class="note-row-text">${escapeHtml(folder.replace(/_/g, " "))}</span></span>
                <span class="folder-count">${fNotes.length}</span>
                <button class="folder-more" data-folder-menu title="${t("sidebar.folderOptions")}">${icons.dots}</button>
              </div>
              <div class="folder-notes">${isClosed ? "" : fNotes.map((n) => row(n, false)).join("")}</div>
            </div>`;
        })
        .join("")}
      ${looseGroup(filteredNotes.filter((n) => !folders.includes(n.folder)), row)}
    </div>
    <div>
      <div class="group-label"><span>${t("sidebar.tags")}</span></div>
      <div class="tag-cloud">
        ${allTags.map((t) => `<span class="tag-chip ${activeTagFilter === t ? "active" : ""}" data-tag="${escapeHtml(t)}">${escapeHtml(t)}</span>`).join("")}
        ${tags.length > 14 ? `<span class="tag-chip tag-more" id="moreTagsBtn">${showAllTags ? "−" : `+${tags.length - 14}`}</span>` : ""}
      </div>
    </div>`;
}

function tabBarHtml(): string {
  return openTabs
    .map((path) => {
      const meta = notes.find((n) => n.rel_path === path);
      const title = meta ? meta.title : path.split("/").pop() || t("sidebar.noteFallback");
      return `<div class="tab-item ${activeNote?.meta.rel_path === path ? "active" : ""}" data-tab-path="${escapeHtml(path)}" title="${escapeHtml(title)}">
        ${icons.file}
        <span class="tab-title">${escapeHtml(title)}</span>
        <button class="tab-close" data-close-tab="${escapeHtml(path)}" title="${t("common.close")}">×</button>
      </div>`;
    })
    .join("");
}

/* ---------- Partial renderers: update one region without rebuilding the editor ---------- */

/**
 * Last HTML written into the sidebar / tab bar. Autosave runs every ~0.5 s while typing and used to
 * rebuild both lists every time, which made the note titles flicker; now an identical list is left alone.
 */
let lastSidebarHtml = "";
let lastTabBarHtml = "";

function renderSidebar() {
  const el = document.getElementById("sidebarScroll");
  if (!el) return;
  const badge = document.getElementById("trashCountBadge");
  if (badge) badge.textContent = String(trashItems.length);
  const html = sidebarScrollHtml();
  if (html === lastSidebarHtml && el.childElementCount > 0) return;
  lastSidebarHtml = html;
  el.innerHTML = html;

  el.querySelectorAll<HTMLElement>(".folder-header[data-folder]").forEach((h) => {
    h.addEventListener("click", () => {
      const f = h.dataset.folder!;
      if (collapsedFolders.has(f)) collapsedFolders.delete(f);
      else collapsedFolders.add(f);
      renderSidebar();
    });
    h.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      showFolderContextMenu(e.clientX, e.clientY, h.dataset.folder!);
    });
    h.querySelector("[data-folder-menu]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      showFolderContextMenu(r.right, r.bottom, h.dataset.folder!);
    });
    // Drop target: drag a note row onto a folder to move it there
    h.addEventListener("dragover", (e) => {
      if (!draggedNotePath) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
      h.classList.add("drop-target");
    });
    h.addEventListener("dragleave", () => h.classList.remove("drop-target"));
    h.addEventListener("drop", (e) => {
      e.preventDefault();
      h.classList.remove("drop-target");
      const path = draggedNotePath;
      draggedNotePath = null;
      if (path) moveNoteFlow(path, h.dataset.folder!);
    });
  });
  el.querySelectorAll<HTMLElement>("[data-note-path]").forEach((row) => {
    const path = row.dataset.notePath!;
    row.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).closest("[data-note-menu]")) return;
      openNoteByRelPath(path);
    });
    row.addEventListener("contextmenu", (e) => { e.preventDefault(); showNoteContextMenu(e.clientX, e.clientY, path); });
    row.addEventListener("dragstart", (e) => {
      draggedNotePath = path;
      e.dataTransfer?.setData("text/plain", path);
      if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
      row.classList.add("dragging");
      el.classList.add("is-dragging-note");
    });
    row.addEventListener("dragend", () => {
      draggedNotePath = null;
      row.classList.remove("dragging");
      el.classList.remove("is-dragging-note");
      el.querySelectorAll(".drop-target").forEach((x) => x.classList.remove("drop-target"));
    });
  });
  el.querySelectorAll<HTMLElement>("[data-note-menu]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const rect = btn.getBoundingClientRect();
      showNoteContextMenu(rect.right, rect.bottom, btn.dataset.noteMenu!);
    });
  });
  el.querySelectorAll<HTMLElement>(".tag-chip[data-tag]").forEach((chip) => {
    chip.addEventListener("click", () => {
      activeTagFilter = activeTagFilter === chip.dataset.tag ? null : chip.dataset.tag!;
      renderSidebar();
    });
  });
  el.querySelector("#clearTagFilterBtn")?.addEventListener("click", () => { activeTagFilter = null; renderSidebar(); });
  el.querySelector("#moreTagsBtn")?.addEventListener("click", () => { showAllTags = !showAllTags; renderSidebar(); });
}

function renderTabBar() {
  const el = document.getElementById("tabBar");
  if (!el) return;
  persistSession();
  const html = tabBarHtml();
  if (html === lastTabBarHtml && el.childElementCount > 0) return;
  lastTabBarHtml = html;
  el.innerHTML = html;
  el.querySelectorAll<HTMLElement>("[data-tab-path]").forEach((tab) => {
    const path = tab.dataset.tabPath!;
    tab.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).closest("[data-close-tab]")) return;
      openNoteByRelPath(path);
    });
    tab.addEventListener("auxclick", (e) => { if (e.button === 1) closeTab(path); });
    tab.addEventListener("contextmenu", (e) => { e.preventDefault(); showNoteContextMenu(e.clientX, e.clientY, path); });
  });
  el.querySelectorAll<HTMLElement>("[data-close-tab]").forEach((btn) => {
    btn.addEventListener("click", (e) => { e.stopPropagation(); closeTab(btn.dataset.closeTab!); });
  });
}

function renderInspector() {
  const el = document.getElementById("inspectorBody");
  if (!el) return;
  el.innerHTML = inspectorBodyHtml();
  document.querySelectorAll<HTMLElement>(".ins-tab").forEach((t) => t.classList.toggle("active", t.dataset.ins === insTab));
  document.getElementById("doneLogBtn")?.classList.toggle("active", showInspector && insTab === "done");
  const doneHost = el.querySelector<HTMLElement>("#doneLogHost");
  if (doneHost && activeNote) {
    void mountDoneLog(doneHost, { rel: activeNote.meta.rel_path, content: activeNote.content, onReveal: (bid) => liveEditor?.revealBlock(bid) });
  }

  el.querySelectorAll<HTMLElement>("[data-h-idx]").forEach((item) => {
    item.addEventListener("click", () => liveEditor?.scrollToHeading(Number(item.dataset.hIdx)));
  });
  el.querySelector("#expandGraphBtn")?.addEventListener("click", async () => {
    await flushPendingSave();
    workspaceView = "graph";
    renderApp();
  });
  el.querySelector("#expandMindBtn")?.addEventListener("click", async () => {
    await flushPendingSave();
    workspaceView = "mindmap";
    renderApp();
  });
  el.querySelectorAll<HTMLElement>("[data-open-path]").forEach((card) => {
    card.addEventListener("click", () => openNoteByRelPath(card.dataset.openPath!));
  });
  el.querySelectorAll<Element>("[data-link]").forEach((card) => {
    card.addEventListener("click", () => openNoteByTitleOrCreate((card as HTMLElement).dataset.link || card.getAttribute("data-link") || ""));
  });
  el.querySelectorAll<HTMLElement>("[data-suggest-link]").forEach((card) => {
    card.addEventListener("click", () => {
      const target = card.dataset.suggestLink!;
      liveEditor?.applyAction("link", target);
      showToast(t("inspector.linked", { name: target }));
    });
  });
}

/** Opens "Yaptıklarım" in the right panel (optionally filtered to one block). */
function openDoneLog(bid?: string) {
  if (!activeNote) return;
  if (bid !== undefined) focusBlockHistory(activeNote.meta.rel_path, bid);
  insTab = "done";
  if (!showInspector) {
    showInspector = true;
    applyPanelVisibility();
  } else renderInspector();
}

let doneLogTimer: number | undefined;
function scheduleDoneLogRefresh() {
  if (!showInspector || insTab !== "done") return;
  window.clearTimeout(doneLogTimer);
  doneLogTimer = window.setTimeout(renderInspector, 400);
}

/** "Yeni hafta başladı": offers to archive weekly blocks that still hold an earlier week. */
function showNewWeekBanner() {
  document.getElementById("newWeekBanner")?.remove();
  if (!activeNote || !liveEditor) return;
  const rel = activeNote.meta.rel_path;
  const skipKey = `lernkern_nw_skip:${rel}:${isoWeek(new Date())}`;
  if (localStorage.getItem(skipKey)) return;
  const stale = staleWeeklyBlocks(activeNote.content);
  if (!stale.length) return;
  const mount = document.getElementById("tiptapMount");
  if (!mount?.parentElement) return;
  const names = stale.map((b) => b.title || (b.kind === "habit" ? t("newWeek.habits") : t("newWeek.weekPlan")));
  const bar = document.createElement("div");
  bar.id = "newWeekBanner";
  bar.className = "lk-newweek";
  bar.innerHTML = `
    <span class="nw-ic">${icons.history}</span>
    <div class="nw-text"><strong>${t("newWeek.title")}</strong><span>${escapeHtml(t("newWeek.text", { names: names.join(", ") }))}</span></div>
    <div class="nw-actions"><button type="button" class="btn btn-primary" data-nw="yes">${t("newWeek.archive")}</button><button type="button" class="btn" data-nw="no">${t("newWeek.notNow")}</button></div>`;
  mount.parentElement.insertBefore(bar, mount);
  bar.querySelector('[data-nw="yes"]')?.addEventListener("click", () => {
    const n = liveEditor?.archiveBlocks(stale.map((b) => b.attrs.bid)) || 0;
    bar.remove();
    if (n) showToast(t("newWeek.archived"));
  });
  bar.querySelector('[data-nw="no"]')?.addEventListener("click", () => {
    localStorage.setItem(skipKey, "1");
    bar.remove();
  });
}

let inspectorRefreshTimer: number | undefined;
/** Debounced outline refresh while typing */
function scheduleInspectorRefresh() {
  if (!showInspector || insTab !== "outline") return;
  window.clearTimeout(inspectorRefreshTimer);
  inspectorRefreshTimer = window.setTimeout(renderInspector, 300);
}

/* ---------- Slash ("/") command menu: filter while typing + keyboard navigation ---------- */
let slashQuery = "";
let slashIndex = 0;

function normalizeTr(s: string): string {
  return s
    .toLocaleLowerCase("tr-TR")
    .replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ş/g, "s").replace(/ü/g, "u");
}

function visibleSlashItems(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>("#slashMenu [data-slash]")).filter((el) => el.style.display !== "none");
}

/** Shows only items matching the typed query. Returns false when nothing matches. */
function filterSlashMenu(): boolean {
  const q = normalizeTr(slashQuery);
  const items = Array.from(document.querySelectorAll<HTMLElement>("#slashMenu [data-slash]"));
  items.forEach((el) => {
    const hay = normalizeTr(`${el.textContent || ""} ${el.dataset.slash} ${el.dataset.keywords || ""}`);
    el.style.display = !q || hay.includes(q) ? "" : "none";
  });
  // Hide section titles whose items are all filtered out
  document.querySelectorAll<HTMLElement>("#slashMenu .slash-sec").forEach((sec) => {
    let n = sec.nextElementSibling as HTMLElement | null;
    let any = false;
    while (n && !n.classList.contains("slash-sec")) {
      if (n.dataset.slash && n.style.display !== "none") any = true;
      n = n.nextElementSibling as HTMLElement | null;
    }
    sec.style.display = any ? "" : "none";
  });
  const vis = visibleSlashItems();
  if (!vis.length) return false;
  slashIndex = Math.max(0, Math.min(slashIndex, vis.length - 1));
  vis.forEach((el, i) => el.classList.toggle("active", i === slashIndex));
  vis[slashIndex]?.scrollIntoView({ block: "nearest" });
  return true;
}

/** Set while the menu was opened from the "+" button: no "/" text in the note, a search box instead. */
let slashPickerTopPos: number | null = null;

function closeSlashMenu() {
  const menu = document.getElementById("slashMenu");
  menu?.classList.remove("open", "picker");
  slashQuery = "";
  slashIndex = 0;
  slashPickerTopPos = null;
}

function openBlockPicker(anchor: DOMRect, topPos: number) {
  const menu = document.getElementById("slashMenu");
  const search = document.getElementById("slashSearch") as HTMLInputElement | null;
  if (!menu || !search) return;
  closeSlashMenu();
  slashPickerTopPos = topPos;
  menu.classList.add("picker");
  search.value = "";
  filterSlashMenu();
  menu.classList.add("open");
  menu.scrollTop = 0;
  const h = Math.min(380, menu.offsetHeight || 360);
  // Open below the "+" (Notion style); slide up only as much as needed to stay on screen
  const top = Math.max(8, Math.min(anchor.bottom + 6, window.innerHeight - h - 8));
  menu.style.top = `${top}px`;
  menu.style.left = `${Math.max(8, Math.min(anchor.right + 4, window.innerWidth - 310))}px`;
  search.focus({ preventScroll: true });
}

/** Insert actions that open a chooser or a page overlay instead of inserting a text block. */
const SPECIAL_ACTIONS = new Set(["notelink", "sticker", "annotation", "floatsticky", "design"]);

function runSpecialAction(act: string, anchor?: { top: number; left: number }) {
  if (act === "notelink") openNotePicker(anchor);
  else if (act === "sticker") openStickerPanel();
  else if (act === "design") openPageDesign();
  else if (act === "annotation") pageDesigner?.addAnnotation(...annotationSpawnPoint());
  else if (act === "floatsticky") pageDesigner?.addSticky(...annotationSpawnPoint());
}

/** Adds a sticker (by key) to the page layer; at the given client point or near the visible area. */
async function placeSticker(key: string, client?: { x: number; y: number }) {
  if (!pageDesigner || workspaceView !== "document") return showToast(t("app.stickerNeedsNote"));
  try {
    const pick = await (await loadStickers()).resolveStickerKey(key);
    const ref = await saveImageAsRef(pick.name, pick.dataUrl);
    const size = key.startsWith("label:") ? 150 : 112;
    let x: number;
    let y: number;
    const mount = document.getElementById("freeformOverlayRoot");
    if (client && mount) {
      const r = mount.getBoundingClientRect();
      // items keep their x from the text column, not from the overlay edge
      x = Math.round(pageDesigner.itemX(client.x - r.left - size / 2));
      y = Math.round(client.y - r.top - size / 2);
    } else {
      [x, y] = annotationSpawnPoint();
      x += Math.round(Math.random() * 60 - 30);
      y += Math.round(Math.random() * 40);
    }
    pageDesigner.addSticker(ref, Math.max(pageDesigner.itemX(0), x), Math.max(0, y), size);
  } catch (err) {
    showToast(t("edm.stickerFailed", { err: String(err) }));
  }
}

function openStickerPanel() {
  if (!activeNote || workspaceView !== "document") return;
  void loadStickers()
    .then((m) => m.openStickerPanel((key) => void placeSticker(key)))
    .catch((err) => showToast(String(err)));
}

function openPageDesign(anchor?: HTMLElement | null) {
  const r = (anchor ?? document.getElementById("stickerBtn"))?.getBoundingClientRect();
  pageDesigner?.openDesignPanel({ x: r ? r.right : window.innerWidth - 40, y: r ? r.bottom + 6 : 80 });
}

/**
 * A free spot near the visible part of the page for new overlay items, as the items store it
 * (x from the text column). Taken from the overlay edge, new notes and pictures landed one column
 * margin further right: off the page in a narrow window or with the right panel open.
 */
function annotationSpawnPoint(): [number, number] {
  const scroller = document.querySelector<HTMLElement>(".editor-scroll");
  const mount = document.getElementById("freeformOverlayRoot");
  if (!scroller || !mount) return [420, 120];
  const mr = mount.getBoundingClientRect();
  const sr = scroller.getBoundingClientRect();
  const x = Math.max(16, Math.min(mr.width - 260, sr.left + sr.width * 0.55 - mr.left));
  const y = Math.max(16, sr.top + 140 - mr.top);
  return [Math.round(pageDesigner ? pageDesigner.itemX(x) : x), Math.round(y)];
}

function runSlashItem(item: HTMLElement) {
  const act = item.dataset.slash!;
  if (slashPickerTopPos !== null) {
    const topPos = slashPickerTopPos;
    closeSlashMenu();
    if (SPECIAL_ACTIONS.has(act)) {
      if (act === "notelink") liveEditor?.insertBlockBelow(topPos, "paragraph");
      runSpecialAction(act);
      return;
    }
    liveEditor?.insertBlockBelow(topPos, act);
    return;
  }
  const qLen = slashQuery.length;
  closeSlashMenu();
  liveEditor?.removeSlashCommand(qLen);
  if (SPECIAL_ACTIONS.has(act)) {
    runSpecialAction(act);
    return;
  }
  liveEditor?.applyAction(act);
}

function handleSlashKey(e: KeyboardEvent): boolean {
  const menu = document.getElementById("slashMenu");
  if (!menu?.classList.contains("open")) return false;
  const vis = visibleSlashItems();
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    slashIndex = (slashIndex + (e.key === "ArrowDown" ? 1 : -1) + vis.length) % Math.max(1, vis.length);
    filterSlashMenu();
    return true;
  }
  if (e.key === "Enter" || e.key === "Tab") {
    const item = vis[slashIndex];
    if (item) runSlashItem(item);
    return true;
  }
  if (e.key === "Escape") {
    closeSlashMenu();
    return true;
  }
  return false;
}

/* ---------- "[[" note-link autocomplete ---------- */
let wikiQuery = "";
let wikiIndex = 0;
let wikiMatches: { title: string; folder: string }[] = [];

function wikiMenuEl(): HTMLElement {
  let el = document.getElementById("wikiMenu");
  if (!el) {
    el = document.createElement("div");
    el.id = "wikiMenu";
    el.className = "wiki-menu";
    document.body.appendChild(el);
  }
  return el;
}

function closeWikiMenu() {
  document.getElementById("wikiMenu")?.classList.remove("open");
  wikiMatches = [];
}

function updateWikiMenu(open: boolean, coords?: { top: number; left: number }, query?: string) {
  if (!open || !coords) return closeWikiMenu();
  const q = normalizeTr(query || "");
  if (q !== normalizeTr(wikiQuery)) wikiIndex = 0;
  wikiQuery = query || "";
  const current = activeNote?.meta.rel_path;
  const list = notes
    .filter((n) => n.rel_path !== current && (!q || normalizeTr(n.title).includes(q)))
    .sort((a, b) => Number(normalizeTr(b.title).startsWith(q)) - Number(normalizeTr(a.title).startsWith(q)))
    .slice(0, 8)
    .map((n) => ({ title: n.title, folder: n.folder.replace(/_/g, " ") }));
  const exact = list.some((m) => normalizeTr(m.title) === q);
  if (wikiQuery.trim() && !exact) list.push({ title: wikiQuery.trim(), folder: "" });
  wikiMatches = list;
  const el = wikiMenuEl();
  if (!list.length) {
    el.innerHTML = `<div class="wiki-empty">${t("edm.wikiTypeName")}</div>`;
  } else {
    wikiIndex = Math.min(wikiIndex, list.length - 1);
    el.innerHTML =
      `<div class="ctx-header">${t("edm.wikiHead")}</div>` +
      list
        .map(
          (m, i) => `<div class="ctx-item ${i === wikiIndex ? "active" : ""}" data-wi="${i}">
            <span class="ctx-left">${m.folder ? icons.file : icons.plus}<span class="wiki-title">${escapeHtml(m.folder ? m.title : t("edm.wikiCreate", { title: m.title }))}</span></span>
            ${m.folder ? `<span class="wiki-folder">${escapeHtml(m.folder)}</span>` : ""}
          </div>`
        )
        .join("");
    el.querySelectorAll<HTMLElement>("[data-wi]").forEach((row) => {
      row.addEventListener("mousedown", (e) => {
        e.preventDefault();
        pickWiki(Number(row.dataset.wi));
      });
    });
  }
  el.classList.add("open");
  const h = el.offsetHeight || 200;
  el.style.top = `${coords.top + h > window.innerHeight - 8 ? Math.max(8, coords.top - h - 28) : coords.top}px`;
  el.style.left = `${Math.min(coords.left, window.innerWidth - 290)}px`;
}

/* ---------- Note link picker: choose an existing note, no typing, no selected text needed ---------- */
let notePickerEl: HTMLDivElement | null = null;
let notePickerIndex = 0;
let notePickerList: { title: string; folder: string; create?: boolean }[] = [];

function closeNotePicker() {
  notePickerEl?.remove();
  notePickerEl = null;
}

function openNotePicker(at?: { top: number; left: number }) {
  if (!liveEditor) return;
  closeNotePicker();
  closeSlashMenu();
  closeWikiMenu();
  const pos = at ?? liveEditor.caretCoords();
  const el = document.createElement("div");
  el.className = "slash-menu picker note-picker open";
  el.innerHTML = `
    <div class="np-head">${icons.link}<span>${t("edm.pickerHead")}</span><kbd>Esc</kbd></div>
    <div class="np-search">${icons.search}<input type="text" placeholder="${t("edm.pickerSearch")}" spellcheck="false" /></div>
    <div class="np-list"></div>
    <div class="np-foot">${t("edm.pickerFoot")}</div>`;
  document.body.appendChild(el);
  notePickerEl = el;
  const input = el.querySelector("input")!;
  const listEl = el.querySelector<HTMLElement>(".np-list")!;
  const current = activeNote?.meta.rel_path;

  const draw = () => {
    const q = normalizeTr(input.value.trim());
    const pool = notes.filter((n) => n.rel_path !== current);
    const hit = (n: NoteMeta) => !q || normalizeTr(n.title).includes(q) || normalizeTr(n.folder).includes(q);
    notePickerList = pool
      .filter(hit)
      .sort((a, b) => Number(normalizeTr(b.title).startsWith(q)) - Number(normalizeTr(a.title).startsWith(q)) || compareText(a.folder, b.folder) || compareText(a.title, b.title))
      .slice(0, 60)
      .map((n) => ({ title: n.title, folder: n.folder.replace(/_/g, " ") }));
    const raw = input.value.trim();
    if (raw && !notePickerList.some((m) => normalizeTr(m.title) === q)) notePickerList.push({ title: raw, folder: "", create: true });
    notePickerIndex = Math.min(notePickerIndex, Math.max(0, notePickerList.length - 1));
    let lastFolder = "";
    listEl.innerHTML = notePickerList.length
      ? notePickerList
          .map((m, i) => {
            const head = !q && !m.create && m.folder !== lastFolder ? `<div class="np-group">${icons.folder}${escapeHtml(m.folder)}</div>` : "";
            lastFolder = m.folder;
            return `${head}<div class="ctx-item np-item ${i === notePickerIndex ? "active" : ""}" data-npi="${i}">
              <span class="ctx-left">${m.create ? icons.plus : icons.file}<span class="wiki-title">${escapeHtml(m.create ? t("edm.pickerCreate", { title: m.title }) : m.title)}</span></span>
              ${q && m.folder ? `<span class="wiki-folder">${escapeHtml(m.folder)}</span>` : ""}
            </div>`;
          })
          .join("")
      : `<div class="wiki-empty">${t("edm.noOtherNotes")}</div>`;
    listEl.querySelectorAll<HTMLElement>("[data-npi]").forEach((row) => {
      row.addEventListener("mousedown", (e) => {
        e.preventDefault();
        pick(Number(row.dataset.npi));
      });
      row.addEventListener("mousemove", () => {
        if (notePickerIndex === Number(row.dataset.npi)) return;
        notePickerIndex = Number(row.dataset.npi);
        listEl.querySelectorAll(".np-item").forEach((r, i) => r.classList.toggle("active", i === notePickerIndex));
      });
    });
  };
  const pick = (i: number) => {
    const m = notePickerList[i];
    closeNotePicker();
    if (m) {
      liveEditor?.insertWikiLinkAtCaret(m.title);
      showToast(m.create ? t("edm.linkAddedNew", { title: m.title }) : t("edm.linkAdded", { title: m.title }));
    }
  };
  input.addEventListener("input", () => {
    notePickerIndex = 0;
    draw();
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = notePickerList.length || 1;
      notePickerIndex = (notePickerIndex + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
      listEl.querySelectorAll(".np-item").forEach((r, i) => r.classList.toggle("active", i === notePickerIndex));
      listEl.querySelector(".np-item.active")?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      pick(notePickerIndex);
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeNotePicker();
      liveEditor?.editor.commands.focus();
    }
  });
  draw();
  const h = Math.min(420, el.offsetHeight || 380);
  el.style.top = `${Math.max(8, Math.min(pos.top, window.innerHeight - h - 8))}px`;
  el.style.left = `${Math.max(8, Math.min(pos.left, window.innerWidth - 330))}px`;
  input.focus({ preventScroll: true });
}

document.addEventListener(
  "mousedown",
  (e) => {
    if (notePickerEl && !notePickerEl.contains(e.target as Node)) closeNotePicker();
  },
  true,
);

function pickWiki(i: number) {
  const m = wikiMatches[i];
  if (!m) return;
  const qLen = wikiQuery.length;
  closeWikiMenu();
  liveEditor?.insertWikiLinkFromQuery(qLen, m.title);
}

function handleWikiKey(e: KeyboardEvent): boolean {
  if (!document.getElementById("wikiMenu")?.classList.contains("open") || !wikiMatches.length) return false;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    wikiIndex = (wikiIndex + (e.key === "ArrowDown" ? 1 : -1) + wikiMatches.length) % wikiMatches.length;
    document.querySelectorAll<HTMLElement>("#wikiMenu [data-wi]").forEach((r, i) => r.classList.toggle("active", i === wikiIndex));
    return true;
  }
  if (e.key === "Enter" || e.key === "Tab") {
    pickWiki(wikiIndex);
    return true;
  }
  if (e.key === "Escape") {
    closeWikiMenu();
    return true;
  }
  return false;
}

/** Applies sidebar / inspector visibility with a smooth CSS transition instead of a full re-render. */
function applyPanelVisibility() {
  document.querySelector(".sidebar")?.classList.toggle("hidden", !showSidebar);
  document.getElementById("leftSplitter")?.classList.toggle("hidden", !showSidebar);
  document.querySelector(".inspector")?.classList.toggle("hidden", !showInspector);
  document.getElementById("rightSplitter")?.classList.toggle("hidden", !showInspector);
  document.getElementById("toggleSidebarBtn")?.classList.toggle("active", showSidebar);
  document.getElementById("toggleInspectorBtn")?.classList.toggle("active", showInspector);
  document.getElementById("doneLogBtn")?.classList.toggle("active", showInspector && insTab === "done");
  document.getElementById("zenModeBtn")?.classList.toggle("active", !showSidebar && !showInspector);
  if (showInspector) renderInspector();
}

function applyDockVisibility() {
  document.getElementById("elementDock")?.classList.toggle("open", showElementDock);
  document.getElementById("toggleDockBtn")?.classList.toggle("active", showElementDock);
}

/** "12 kelime • 80 karakter • ~1 dk" in the chosen language */
function wordStats(words: number, chars: number, mins: number): string {
  return `${tn("doc.words", words)} • ${tn("doc.chars", chars)} • ${t("doc.readMins", { n: mins })}`;
}

/** Settings menu in the title bar: language, dark mode, storage, locked notes and the tour. */
function settingsMenuHtml(): string {
  const cur = getLang();
  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  const ti = tourInfo();
  const langs = PICKER_LANGS.map((code) => {
    const l = LANGS.find((x) => x.code === code)!;
    return `<button type="button" data-set-lang="${code}" class="${code === cur ? "on" : ""}" title="${escapeHtml(l.name)}" aria-pressed="${code === cur}">${code.toUpperCase()}</button>`;
  }).join("");
  return `<div class="tb-drop-wrap set-wrap">
    <button class="tb-btn set-btn ${ti.newCount ? "has-new" : ""}" id="settingsBtn" title="${escapeHtml(t("settings.tip"))}" aria-haspopup="menu">${icons.settings}</button>
    <div class="tb-drop-menu set-menu" id="settingsMenu" role="menu">
      <div class="set-row"><span class="set-label">${icons.globe}${t("settings.language")}</span><div class="set-seg">${langs}</div></div>
      <button type="button" class="set-row set-click" id="settingsThemeRow"><span class="set-label">${icons.moon}${t("settings.dark")}</span><span class="dm-switch ${isDark ? "on" : ""}" id="settingsThemeSwitch"></span></button>
      <div class="set-sep"></div>
      <button type="button" class="set-row set-click" id="settingsStorageRow"><span class="set-label">${icons.db}${t("settings.storage")}</span><span class="set-val">${storageStats ? formatBytes(storageStats.total_bytes) : ""}${icons.chevRight}</span></button>
      <button type="button" class="set-row set-click" id="settingsLockRow"><span class="set-label">${icons.lock}${t("settings.lock")}</span><span class="set-val">${lockState.configured ? t("settings.lockOn") : t("settings.lockOff")}${icons.chevRight}</span></button>
      <div class="set-sep"></div>
      <div id="settingsTour">${settingsTourHtml()}</div>
    </div>
  </div>`;
}

/** The tour part of the settings menu: drawn again each time the menu opens, so it shows where the tour stands. */
function settingsTourHtml(): string {
  const ti = tourInfo();
  const tourLabel = ti.paused ? t("settings.tourResume", { n: ti.index, total: ti.total }) : ti.done ? t("settings.tourAgain") : t("settings.tourStart");
  const chapters = ti.chapters
    .map((c, i) => `<button type="button" class="set-ch ${c.seen ? "seen" : ""}" data-set-chapter="${c.id}"><b>${i + 1}</b><span>${escapeHtml(c.name)}</span>${c.seen ? icons.check : ti.done ? `<em class="set-new">${t("settings.tourNew")}</em>` : ""}</button>`)
    .join("");
  return `<div class="set-sec">${t("settings.tour")}${ti.newCount ? `<em class="set-new">${t("settings.tourNew")}</em>` : ""}</div>
      <button type="button" class="set-row set-click" data-set-tour="${ti.paused ? "resume" : "start"}"><span class="set-label">${icons.graduation}${escapeHtml(tourLabel)}</span></button>
      ${ti.paused ? `<button type="button" class="set-row set-click" data-set-tour="restart"><span class="set-label">${icons.refresh}${t("settings.tourRestart")}</span></button>` : ""}
      <button type="button" class="set-row set-click" id="settingsChaptersRow" aria-expanded="false"><span class="set-label">${icons.listOrdered}${t("settings.tourChapters")}</span>${icons.chevDown}</button>
      <div class="set-chapters" id="settingsChapters" hidden>${chapters}</div>`;
}

function openSettingsMenu() {
  const menu = document.getElementById("settingsMenu");
  if (!menu || menu.classList.contains("open")) return;
  document.querySelectorAll(".tb-drop-menu.open").forEach((m) => m.classList.remove("open"));
  const tour = document.getElementById("settingsTour");
  if (tour) {
    tour.innerHTML = settingsTourHtml();
    bindSettingsTour();
  }
  menu.classList.add("open");
}
function closeSettingsMenu() {
  document.getElementById("settingsMenu")?.classList.remove("open");
}

function toggleTheme() {
  const html = document.documentElement;
  const next: "light" | "dark" = html.getAttribute("data-theme") === "dark" ? "light" : "dark";
  try { localStorage.setItem("lernkern_theme", next); } catch { /* ignore */ }
  void savePreferences({ theme: next });
  const applyTheme = () => {
    html.setAttribute("data-theme", next);
    document.getElementById("settingsThemeSwitch")?.classList.toggle("on", next === "dark");
    // Only re-render studio views that bake colors into SVG; the editor restyles itself through CSS variables
    if (workspaceView !== "document") renderApp();
  };
  const docWithVt = document as Document & { startViewTransition?: (cb: () => void) => void };
  if (typeof docWithVt.startViewTransition === "function") {
    docWithVt.startViewTransition(applyTheme);
  } else {
    html.classList.add("theme-transitioning");
    applyTheme();
    window.setTimeout(() => html.classList.remove("theme-transitioning"), 280);
  }
}

function bindSettingsMenu() {
  const menu = document.getElementById("settingsMenu");
  document.getElementById("settingsBtn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (menu?.classList.contains("open")) closeSettingsMenu();
    else openSettingsMenu();
  });
  menu?.addEventListener("click", (e) => e.stopPropagation());
  menu?.querySelectorAll<HTMLElement>("[data-set-lang]").forEach((b) =>
    b.addEventListener("click", async () => {
      const lang = b.dataset.setLang as Lang;
      if (lang === getLang()) return;
      closeSettingsMenu();
      await flushPendingSave();
      await setLang(lang);
    })
  );
  document.getElementById("settingsThemeRow")?.addEventListener("click", () => toggleTheme());
  document.getElementById("settingsStorageRow")?.addEventListener("click", () => {
    closeSettingsMenu();
    void openStorageModal();
  });
  document.getElementById("settingsLockRow")?.addEventListener("click", () => {
    closeSettingsMenu();
    // no password yet: set one up first (the lock settings only make sense with one)
    if (!lockState.configured) {
      void setupFlow().then(async (ok) => {
        if (ok) await refreshLockStatus().then(() => renderApp());
      });
    }
    else openLockSettings();
  });
  bindSettingsTour();
}

function bindSettingsTour() {
  const menu = document.getElementById("settingsMenu");
  document.getElementById("settingsChaptersRow")?.addEventListener("click", (e) => {
    const list = document.getElementById("settingsChapters");
    if (!list) return;
    list.hidden = !list.hidden;
    (e.currentTarget as HTMLElement).setAttribute("aria-expanded", String(!list.hidden));
  });
  menu?.querySelectorAll<HTMLElement>("[data-set-tour]").forEach((b) =>
    b.addEventListener("click", () => {
      closeSettingsMenu();
      const what = b.dataset.setTour;
      if (what === "resume") resumeTour();
      else startTour();
    })
  );
  menu?.querySelectorAll<HTMLElement>("[data-set-chapter]").forEach((b) =>
    b.addEventListener("click", () => {
      closeSettingsMenu();
      startTour(b.dataset.setChapter as ChapterId);
    })
  );
}

/** After a language change: redraw what is translated without rebuilding an open note. */
/** The whole shell is translated, so a language switch redraws it (after writing any pending edit to disk). */
async function applyLanguageToUi() {
  await flushPendingSave();
  renderApp();
}

function renderApp() {
  closeColorStudioPopover();
  if (liveEditor) {
    liveEditor.destroy();
    liveEditor = null;
  }

  const root = document.getElementById("app")!;
  const charCount = activeNote ? activeNote.content.length : 0;
  const wordCount = activeNote ? activeNote.meta.word_count : 0;
  const readMins = Math.max(1, Math.ceil(wordCount / 180));

  root.innerHTML = `
    <div class="titlebar">
      <div class="titlebar-left">
        <div class="app-brand">
          <div class="logo-mark">${appLogo}</div>
          <span>LernKern</span>
        </div>
        <button class="tb-btn ${showSidebar ? "active" : ""}" id="toggleSidebarBtn" title="${t("titlebar.sidebar")}">${icons.sidebarLeft}</button>
        <button class="tb-btn" id="dailyNoteBtn" title="${t("titlebar.dailyTip")}">${icons.calendar} ${t("titlebar.daily")}</button>
        <button class="tb-btn" id="newNoteBtn" title="${t("titlebar.newNoteTip")}">${icons.plus} ${t("titlebar.newNote")}</button>
      </div>

      <div class="titlebar-drag">
        <div class="tb-search" id="openSearchBtn">
          <span style="display:flex; align-items:center; gap:6px;">${icons.search} ${t("titlebar.search")}</span>
          <span class="kbd">Ctrl+K</span>
        </div>
      </div>

      <div class="titlebar-right">
        ${
          lockState.configured
            ? `<button class="tb-btn lock-tb-btn ${lockState.unlocked ? "is-open" : ""}" id="lockMenuBtn" title="${lockState.unlocked ? t("titlebar.lockedOpen") : t("titlebar.lockedClosed")}">${lockState.unlocked ? icons.unlock : icons.lock}</button>`
            : ""
        }
        ${settingsMenuHtml()}
        <button class="tb-btn ${showInspector ? "active" : ""}" id="toggleInspectorBtn" title="${t("titlebar.inspector")}">${icons.sidebarRight}</button>
        <div class="win-controls">
          <button class="win-btn" id="winMinBtn" title="${t("titlebar.minimize")}">${icons.min}</button>
          <button class="win-btn" id="winMaxBtn" title="${t("titlebar.maximize")}">${icons.max}</button>
          <button class="win-btn close" id="winCloseBtn" title="${t("common.close")}">${icons.close}</button>
        </div>
      </div>
    </div>

    <div class="desktop-body">
      <nav class="activity-rail">
        <div class="rail-group">
          <button class="rail-btn ${workspaceView === "document" ? "active" : ""}" data-view="document" title="${t("nav.document")}">${icons.fileText}</button>
          <button class="rail-btn ${workspaceView === "gallery" ? "active" : ""}" data-view="gallery" title="${t("nav.gallery")}">${icons.gallery}</button>
          <button class="rail-btn ${workspaceView === "timeline" ? "active" : ""}" data-view="timeline" title="${t("nav.timeline")}">${icons.timeline}</button>
          <button class="rail-btn ${workspaceView === "kanban" ? "active" : ""}" data-view="kanban" title="${t("nav.kanban")}">${icons.kanban}</button>
          <button class="rail-btn ${workspaceView === "canvas" ? "active" : ""}" data-view="canvas" title="${t("nav.canvas")}">${icons.canvas}</button>
          <button class="rail-btn ${workspaceView === "mindmap" ? "active" : ""}" data-view="mindmap" title="${escapeHtml(t("nav.mindmap"))}">${icons.mindmap}</button>
          <button class="rail-btn ${workspaceView === "graph" ? "active" : ""}" data-view="graph" title="${escapeHtml(t("nav.graph"))}">${icons.graph}</button>
          <button class="rail-btn ${workspaceView === "stats" ? "active" : ""}" data-view="stats" title="${escapeHtml(t("nav.stats"))}">${icons.barChart}</button>
        </div>
        <div class="rail-group">
          <button class="rail-btn ${!showSidebar && !showInspector ? "active" : ""}" id="zenModeBtn" title="${t("nav.zen")}">${icons.maximize}</button>
        </div>
      </nav>

      <aside class="sidebar ${showSidebar ? "" : "hidden"}" style="width:${sidebarWidth}px;">
        <div class="sidebar-toolbar">
          <span>${t("sidebar.title")}</span>
          <div class="sidebar-actions">
            <button class="icon-action" id="newFolderBtn" title="${t("sidebar.newFolder")}">${icons.folderPlus}</button>
            <button class="icon-action" id="sidebarNewNoteBtn" title="${t("titlebar.newNote")}">${icons.plus}</button>
          </div>
        </div>

        <div class="sidebar-scroll" id="sidebarScroll"></div>

        <div class="sidebar-footer">
          <div class="note-row pinned" id="openAttachmentsBtn">
            <span class="note-row-title">${icons.paperclip} ${t("sidebar.attachments")}</span>
          </div>
          <div class="note-row pinned" id="openTrashBtn">
            <span class="note-row-title">${icons.trash} ${t("sidebar.trash")}</span>
            <span class="kbd" id="trashCountBadge">${trashItems.length}</span>
          </div>
          <div class="note-row pinned" id="openVaultDirBtn" title="${t("sidebar.openFolderTip")}">
            <span class="note-row-title">${icons.folder} ${t("sidebar.openFolder")}</span>
          </div>
        </div>
      </aside>

      <div class="splitter ${showSidebar ? "" : "hidden"}" id="leftSplitter"></div>

      <main class="center-pane ${workspaceView === "document" && activeNote?.locked_out ? "lk-locked-out" : ""}">
        <div class="tab-bar" id="tabBar"></div>

        ${
          workspaceView === "document"
            ? activeNote
              ? `
                <div class="doc-topbar">
                  <div class="doc-topbar-left">
                    <div class="nav-arrows">
                      <button class="fmt-btn ghost icon-only" id="navBackBtn" title="${t("doc.back")}" ${navBack.length ? "" : "disabled"}>${icons.arrowLeft}</button>
                      <button class="fmt-btn ghost icon-only" id="navFwdBtn" title="${t("doc.forward")}" ${navFwd.length ? "" : "disabled"}>${icons.arrowRight}</button>
                    </div>
                    <span class="doc-crumb-pill"><span class="crumb-folder" id="docCrumbFolder" title="${t("doc.moveTo")}">${escapeHtml(activeNote.meta.category)}</span><span class="crumb-sep">/</span><strong id="docCrumbTitle">${escapeHtml(activeNote.meta.title)}</strong></span>
                  </div>

                  <div class="doc-topbar-right">
                    <span class="doc-edited-label" id="docEditedLabel">${escapeHtml(activeNote.meta.updated_at)}</span>
                    <button class="fmt-btn dock-toggle-btn ${showElementDock ? "active" : ""}" id="toggleDockBtn" title="${t("doc.dockTip")}">${icons.plus} ${t("doc.dock")}</button>
                    <button class="fmt-btn ghost ${showInspector && insTab === "done" ? "active" : ""}" id="doneLogBtn" title="${t("doc.doneTip")}">${icons.check} ${t("doneLog.title")}</button>
                    <button class="fmt-btn ghost" id="stickerBtn" title="${t("doc.stickerTip")}">${icons.star} ${t("doc.sticker")}</button>
                    <button class="fmt-btn ghost icon-only" id="pageDesignBtn" title="${t("doc.designTip")}">${icons.palette}</button>
                    <button class="fmt-btn ghost icon-only ${activeNote.meta.pinned ? "active" : ""}" id="pinActiveBtn" title="${t("doc.pinTip")}">${icons.pin}</button>
                    <div class="doc-more-wrap">
                      <button class="fmt-btn ghost icon-only" id="docMoreBtn" title="${t("doc.more")}">${icons.dots}</button>
                      <div class="doc-more-menu" id="docMoreMenu">
                        <button class="doc-more-item" id="toggleCoverBtn">${icons.layers}<span>${t("doc.cover")}</span></button>
                        <button class="doc-more-item" id="historyBtn">${icons.history}<span>${t("doc.history")}</span><span class="kbd">${activeNote.history_count}</span></button>
                        <button class="doc-more-item" id="exportPdfBtn">${icons.download}<span>${t("doc.exportPdf")}</span></button>
                        <button class="doc-more-item" id="exportMdBtn">${icons.download}<span>${t("doc.exportMd")}</span></button>
                        <div class="ctx-sep"></div>
                        <button class="doc-more-item" id="fullWidthBtn">${icons.maximize}<span>${t("doc.fullWidth")}</span><span class="dm-switch ${pageFullWidth ? "on" : ""}"></span></button>
                        <button class="doc-more-item lk-keep" id="moveNoteBtn">${icons.folder}<span>${t("doc.moveTo")}</span></button>
                        <button class="doc-more-item" id="copyLinkBtn">${icons.link}<span>${t("doc.copyLink")}</span></button>
                        <button class="doc-more-item" id="shortcutsBtn">${icons.zap}<span>${t("shortcuts.title")}</span><span class="kbd">Ctrl /</span></button>
                        <div class="ctx-sep"></div>
                        ${
                          activeNote.meta.locked
                            ? `<button class="doc-more-item lk-keep" id="lockTitleBtn">${icons.lock}<span>${t("doc.showTitle")}</span><span class="dm-switch ${activeNote.meta.title_shown ? "on" : ""}"></span></button>
                               <button class="doc-more-item" id="unlockNoteBtn">${icons.unlock}<span>${t("doc.unlock")}</span></button>`
                            : `<button class="doc-more-item" id="lockNoteBtn">${icons.lock}<span>${t("doc.lock")}</span></button>`
                        }
                        <div class="ctx-sep"></div>
                        <button class="doc-more-item danger lk-keep" id="deleteActiveBtn">${icons.trash}<span>${t("doc.trash")}</span></button>
                      </div>
                    </div>
                  </div>

                  <input type="file" id="hiddenFileInput" multiple style="display:none" />
                  <input type="file" id="freeformImgInput" accept="image/*" style="display:none" />
                </div>

                <div class="doc-workspace-split">
                  <!-- Ferah, İç Açıcı Tam Alan Notion Belge Kanvası -->
                  <div class="editor-scroll ${pageFullWidth ? "full-width" : ""}" id="editorDropZone" style="font-size:${editorFontSize}px;">
                    <div class="doc-sheet" id="pageLayer">
                      <div id="noteCoverHost"></div>
                      <div class="doc-inner">
                        <div class="doc-meta-header">
                          <div class="doc-tags-row">
                            ${tagPillsHtml(activeNote.meta.tags)}
                            <button class="doc-add-tag-btn" id="addTagInlineBtn">${icons.plus} ${t("doc.addTag")}</button>
                            <span class="doc-date-stamp" id="docDateStamp">${escapeHtml(activeNote.meta.updated_at)} • ${tn("doc.words", wordCount)}</span>
                          </div>
                        </div>
                        <div class="tiptap-host" id="tiptapMount"></div>
                      </div>
                      <div class="freeform-overlay-root" id="freeformOverlayRoot"></div>
                    </div>

                    <!-- Notion Kompakt & Animasyonlu Yüzen Seçim Araç Kutusu -->
                    <div class="bubble-menu" id="bubbleMenu">
                      <div class="bb-drop-wrap">
                        <button type="button" class="bb-btn bb-turn-trigger" id="bubbleTurnBtn">
                          <span id="bubbleTurnLabel">${t("bubble.text")}</span> ${icons.chevDown}
                        </button>
                        <div class="bb-popover bb-turn-pop" id="bubbleTurnMenu">
                          <div class="bb-pop-sec">${t("bubble.turnInto")}</div>
                          <button type="button" class="bb-pop-item" data-act="h1"><span>H1</span> ${t("bubble.h1")}</button>
                          <button type="button" class="bb-pop-item" data-act="h2"><span>H2</span> ${t("bubble.h2")}</button>
                          <button type="button" class="bb-pop-item" data-act="h3"><span>H3</span> ${t("bubble.h3")}</button>
                          <button type="button" class="bb-pop-item" data-act="bullet">${icons.listBullet} ${t("bubble.bullet")}</button>
                          <button type="button" class="bb-pop-item" data-act="ordered">${icons.listOrdered} ${t("bubble.ordered")}</button>
                          <button type="button" class="bb-pop-item" data-act="task">${icons.checkSquare} ${t("bubble.task")}</button>
                          <button type="button" class="bb-pop-item" data-act="quote">${icons.quote} ${t("bubble.quote")}</button>
                          <button type="button" class="bb-pop-item" data-act="codeblock">${icons.code} ${t("bubble.codeblock")}</button>
                          <button type="button" class="bb-pop-item" data-act="callout">${icons.info} ${t("bubble.callout")}</button>
                        </div>
                      </div>
                      <div class="bb-sep"></div>
                      <button type="button" class="bb-btn" data-act="bold" title="${t("bubble.bold")}"><strong>B</strong></button>
                      <button type="button" class="bb-btn" data-act="italic" title="${t("bubble.italic")}"><em>I</em></button>
                      <button type="button" class="bb-btn" data-act="underline" title="${t("bubble.underline")}"><u>U</u></button>
                      <button type="button" class="bb-btn" data-act="strike" title="${t("bubble.strike")}"><s>S</s></button>
                      <button type="button" class="bb-btn" data-act="code" title="${t("bubble.code")}">${icons.code}</button>
                      <div class="bb-sep"></div>
                      <button type="button" class="bb-btn" data-act="alignLeft" title="${t("bubble.alignLeft")}">${icons.alignLeft}</button>
                      <button type="button" class="bb-btn" data-act="alignCenter" title="${t("bubble.alignCenter")}">${icons.alignCenter}</button>
                      <button type="button" class="bb-btn" id="bubbleLinkBtn" title="${t("bubble.link")}">${icons.link}</button>
                      <div class="bb-sep"></div>
                      <div class="bb-drop-wrap">
                        <button type="button" class="bb-btn bb-color-trigger" id="bubbleColorBtn" title="${t("bubble.color")}">
                          <span class="bb-a-icon">A</span> ${icons.chevDown}
                        </button>
                        <div class="bb-popover bb-color-pop" id="bubbleColorMenu">
                          <div id="bubbleColorStudioHost"></div>
                        </div>
                      </div>
                    </div>

                    <!-- Caret Konumlu Slash Menüsü -->
                    <div class="slash-menu" id="slashMenu">
                      <div class="slash-search-wrap"><input id="slashSearch" class="slash-search" placeholder="${t("edm.slashSearch")}" autocomplete="off" spellcheck="false" /></div>
                      <div class="slash-sec">${t("edm.secBasic")}</div>
                      <div class="ctx-item" data-slash="paragraph" data-keywords="metin text paragraf duz"><span class="ctx-left">${icons.fileText} ${t("bubble.text")}</span></div>
                      <div class="ctx-item" data-slash="h1" data-keywords="baslik heading"><span class="ctx-left"><b class="slash-ico">H1</b> ${t("bubble.h1")}</span><span class="kbd">#</span></div>
                      <div class="ctx-item" data-slash="h2" data-keywords="baslik heading"><span class="ctx-left"><b class="slash-ico">H2</b> ${t("bubble.h2")}</span><span class="kbd">##</span></div>
                      <div class="ctx-item" data-slash="h3" data-keywords="baslik heading"><span class="ctx-left"><b class="slash-ico">H3</b> ${t("bubble.h3")}</span><span class="kbd">###</span></div>
                      <div class="ctx-item" data-slash="bullet" data-keywords="liste madde list"><span class="ctx-left">${icons.listBullet} ${t("bubble.bullet")}</span><span class="kbd">-</span></div>
                      <div class="ctx-item" data-slash="ordered" data-keywords="liste numara list"><span class="ctx-left">${icons.listOrdered} ${t("bubble.ordered")}</span><span class="kbd">1.</span></div>
                      <div class="ctx-item" data-slash="task" data-keywords="todo yapilacak checkbox"><span class="ctx-left">${icons.checkSquare} ${t("edm.taskBox")}</span><span class="kbd">[ ]</span></div>
                      <div class="ctx-item" data-slash="quote" data-keywords="alinti quote"><span class="ctx-left">${icons.quote} ${t("bubble.quote")}</span><span class="kbd">&gt;</span></div>
                      <div class="ctx-item" data-slash="hr" data-keywords="ayirici cizgi divider"><span class="ctx-left">${icons.minus} ${t("edm.divider")}</span><span class="kbd">---</span></div>
                      <div class="slash-sec">${t("edm.secAdvanced")}</div>
                      <div class="ctx-item" data-slash="chart"><span class="ctx-left">${icons.pieChart} ${t("edm.chart")}</span></div>
                      <div class="ctx-item" data-slash="metric"><span class="ctx-left">${icons.trendingUp} ${t("edm.kpis")}</span></div>
                      <div class="ctx-item" data-slash="steps"><span class="ctx-left">${icons.timeline} ${t("edm.timeline")}</span></div>
                      <div class="ctx-item" data-slash="progress"><span class="ctx-left">${icons.barChart} ${t("edm.progress")}</span></div>
                      <div class="ctx-item" data-slash="compare"><span class="ctx-left">${icons.columns} ${t("edm.compare")}</span></div>
                      <div class="ctx-item" data-slash="quotecard"><span class="ctx-left">${icons.quote} ${t("edm.quoteCard")}</span></div>
                      <div class="ctx-item" data-slash="toggle"><span class="ctx-left">${icons.chevDown} ${t("edm.toggle")}</span></div>
                      <div class="ctx-item" data-slash="table" data-keywords="tablo table"><span class="ctx-left">${icons.table} ${t("edm.table")}</span></div>
                      <div class="ctx-item" data-slash="columns" data-keywords="sutun kolon column yan yana"><span class="ctx-left">${icons.columns} ${t("edm.cols2")}</span></div>
                      <div class="ctx-item" data-slash="columns3" data-keywords="sutun kolon column yan yana"><span class="ctx-left">${icons.columns} ${t("edm.cols3")}</span></div>
                      <div class="ctx-item" data-slash="callout"><span class="ctx-left">${icons.info} ${t("bubble.callout")}</span></div>
                      <div class="ctx-item" data-slash="codeblock"><span class="ctx-left">${icons.code} ${t("bubble.codeblock")}</span></div>
                      <div class="ctx-item" data-slash="toc" data-keywords="icindekiler toc baslik liste contents"><span class="ctx-left">${icons.listOrdered} ${t("edm.toc")}</span></div>
                      <div class="ctx-item" data-slash="clock" data-keywords="saat clock analog dijital dunya saati zaman dilimi uhr"><span class="ctx-left">${icons.clock} ${t("edm.clock")}</span></div>
                      <div class="ctx-item" data-slash="calendar" data-keywords="takvim calendar ay ajanda etkinlik kalender yaprak"><span class="ctx-left">${icons.calendar} ${t("edm.calendar")}</span></div>
                      <div class="ctx-item" data-slash="media" data-keywords="dizi film raf izle izlenecek sinema movie series watchlist kapak imdb"><span class="ctx-left">${icons.film} ${t("edm.mediaShelf")}</span></div>
                      <div class="ctx-item" data-slash="weather" data-keywords="hava durumu hava weather sıcaklık sicaklik yağmur yagmur tahmin forecast"><span class="ctx-left">${icons.cloudSun} ${t("edm.weather")}</span></div>
                      <div class="ctx-item" data-slash="countdown" data-keywords="geri sayim tarih sinav countdown"><span class="ctx-left">${icons.clock} ${t("edm.countdown")}</span></div>
                      <div class="ctx-item" data-slash="annotation" data-keywords="ok ek not aciklama el yazisi annotation arrow"><span class="ctx-left">${icons.arrowUpRight} ${t("edm.annotation")}</span></div>
                      <div class="ctx-item" data-slash="floatsticky" data-keywords="serbest yapiskan not sticky postit surukle"><span class="ctx-left">${icons.sticky} ${t("edm.floatSticky")}</span></div>
                      <div class="ctx-item" data-slash="sticker" data-keywords="sticker cikartma etiket emoji"><span class="ctx-left">${icons.star} ${t("edm.sticker")}</span></div>
                      <div class="ctx-item" data-slash="notelink" data-keywords="not baglanti link wiki sayfa nota bagla"><span class="ctx-left">${icons.file} ${t("edm.noteLink")}</span></div>
                      <div class="ctx-item" data-slash="linkcard" data-keywords="baglanti link url yer imi bookmark"><span class="ctx-left">${icons.link} ${t("edm.linkCard")}</span></div>
                      <div class="ctx-item" data-slash="habits" data-keywords="aliskanlik takip habit hafta"><span class="ctx-left">${icons.checkSquare} ${t("edm.habits")}</span></div>
                      <div class="ctx-item" data-slash="kanban" data-keywords="kanban pano board gorev sutun"><span class="ctx-left">${icons.kanban} ${t("edm.kanbanBoard")}</span></div>
                      <div class="ctx-item" data-slash="cards" data-keywords="kart izgara grid bilgi ozellik"><span class="ctx-left">${icons.gallery} ${t("edm.cards")}</span></div>
                      <div class="ctx-item" data-slash="banner" data-keywords="bant banner baslik bolum kapak hero"><span class="ctx-left">${icons.layers} ${t("edm.banner")}</span></div>
                      <div class="ctx-item" data-slash="flashcards" data-keywords="ogrenme kart flashcard soru cevap ezber karteikarte"><span class="ctx-left">${icons.layers} ${t("edm.flashcards")}</span></div>
                      <div class="ctx-item" data-slash="timeline" data-keywords="zaman cizelgesi timeline tarih olay surec"><span class="ctx-left">${icons.timeline} ${t("edm.timeline")}</span></div>
                      <div class="ctx-item" data-slash="gauges" data-keywords="gosterge halka kadran hedef yuzde ilerleme gauge"><span class="ctx-left">${icons.target} ${t("edm.gauges")}</span></div>
                      <div class="ctx-item" data-slash="week" data-keywords="hafta plan haftalik takvim gun wochenplan"><span class="ctx-left">${icons.calendar} ${t("edm.week")}</span></div>
                      <div class="ctx-item" data-slash="pomodoro" data-keywords="pomodoro zamanlayici odak timer sayac mola calisma"><span class="ctx-left">${icons.timer} ${t("edm.pomodoro")}</span></div>
                      <div class="ctx-item" data-slash="matrix" data-keywords="oncelik matris eisenhower acil onemli gorev"><span class="ctx-left">${icons.grid4} ${t("edm.matrix")}</span></div>
                      <div class="ctx-item" data-slash="vocab" data-keywords="kelime sozluk vocab almanca artikel der die das wortschatz"><span class="ctx-left">${icons.book} ${t("edm.vocab")}</span></div>
                      <div class="ctx-item" data-slash="ingredients" data-keywords="malzeme tarif yemek porsiyon zutaten rezept olcek"><span class="ctx-left">${icons.listBullet} ${t("edm.ingredientsP")}</span></div>
                      <div class="ctx-item" data-slash="expenses" data-keywords="harcama gider butce para masraf ausgaben kategori"><span class="ctx-left">${icons.pieChart} ${t("edm.expensesTrack")}</span></div>
                      <div class="ctx-item" data-slash="conjugation" data-keywords="fiil cekim konjugation verb almanca prasens perfekt prateritum"><span class="ctx-left">${icons.table} ${t("edm.conjugation")}</span></div>
                      <div class="ctx-item" data-slash="checklist" data-keywords="kontrol listesi checklist evrak bavul packliste grup yapilacak"><span class="ctx-left">${icons.checkSquare} ${t("edm.checklistG")}</span></div>
                      <div class="ctx-item" data-slash="contact" data-keywords="irtibat kisi telefon adres email kurum kontakt behorde doktor"><span class="ctx-left">${icons.info} ${t("edm.contact")}</span></div>
                      <div class="ctx-item" data-slash="schedule" data-keywords="gun programi saat zaman dilimi takvim tagesplan schedule"><span class="ctx-left">${icons.clock} ${t("edm.schedule")}</span></div>
                      <div class="ctx-item" data-slash="grades" data-keywords="not ortalama karne zeugnis sinav puan grade"><span class="ctx-left">${icons.barChart} ${t("edm.grades")}</span></div>
                      <div class="ctx-item" data-slash="counter" data-keywords="sayac su sayfa tekrar counter hedef adim"><span class="ctx-left">${icons.plus} ${t("edm.counter")}</span></div>
                      <div class="ctx-item" data-slash="library" data-keywords="kutuphane kaynak pdf dosya belge raf kitap library ek dokuman"><span class="ctx-left">${icons.book} ${t("edm.libraryPdf")}</span></div>
                      <div class="ctx-item" data-slash="stats" data-keywords="istatistik grafik gecmis seri isi haritasi stats chart yaptiklarim"><span class="ctx-left">${icons.barChart} ${t("edm.stats")}</span></div>
                      <div class="ctx-item" data-slash="mood" data-keywords="ruh hali mood duygu enerji uyku sukur gunluk check-in"><span class="ctx-left">${icons.sun} ${t("edm.checkinDay")}</span></div>
                      <div class="ctx-item" data-slash="rating" data-keywords="puan yildiz seviye yetkinlik rating"><span class="ctx-left">${icons.star} ${t("edm.rating")}</span></div>
                      <div class="ctx-item" data-slash="sticky" data-keywords="yapiskan not kagidi sticky postit"><span class="ctx-left">${icons.sticky} ${t("edm.sticky")}</span></div>
                      <div class="ctx-item" data-slash="date"><span class="ctx-left">${icons.calendar} ${t("edm.todayDate")}</span></div>
                    </div>
                  </div>

                  <!-- Sağ Taraf Sürükle-Bırak Öğe & Görselleştirme Paneli -->
                  <aside class="element-dock ${showElementDock ? "open" : ""}" id="elementDock">
                    <div class="dock-head">
                      <span>${t("doc.dockTitle")}</span>
                      <button type="button" class="dock-close-btn" id="closeDockBtn" title="${t("common.close")}">${icons.close}</button>
                    </div>
                    <div class="dock-hint">${t("doc.dockHint")}</div>
                    <div class="dock-scroll">
                      <div class="dock-sec">${t("edm.secVisual")}</div>
                      <div class="dock-grid">
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="chart">${icons.pieChart}<span>${t("edm.chart")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="metric">${icons.trendingUp}<span>${t("edm.kpi")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="steps">${icons.timeline}<span>${t("edm.steps")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="progress">${icons.barChart}<span>${t("edm.progressPct")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="compare">${icons.columns}<span>${t("edm.compareShort")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="quotecard">${icons.quote}<span>${t("edm.quoteCardShort")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="clock">${icons.clock}<span>${t("edm.clock")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="calendar">${icons.calendar}<span>${t("edm.calendar")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="media">${icons.film}<span>${t("edm.mediaShort")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="weather">${icons.cloudSun}<span>${t("edm.weather")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="countdown">${icons.clock}<span>${t("edm.countdown")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="habits">${icons.checkSquare}<span>${t("edm.habit")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="sticky">${icons.sticky}<span>${t("edm.sticky")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="linkcard">${icons.link}<span>${t("edm.linkCard")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="toc">${icons.listOrdered}<span>${t("edm.toc")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="kanban">${icons.kanban}<span>${t("edm.kanban")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="cards">${icons.gallery}<span>${t("edm.cards")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="banner">${icons.layers}<span>${t("edm.banner")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="rating">${icons.star}<span>${t("edm.rating")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="flashcards">${icons.layers}<span>${t("edm.flashcard")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="timeline">${icons.timeline}<span>${t("edm.timeline")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="gauges">${icons.target}<span>${t("edm.gauges")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="week">${icons.calendar}<span>${t("edm.week")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="pomodoro">${icons.timer}<span>${t("edm.pomodoro")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="matrix">${icons.grid4}<span>${t("edm.matrix")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="vocab">${icons.book}<span>${t("edm.vocab")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="ingredients">${icons.listBullet}<span>${t("edm.ingredients")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="expenses">${icons.pieChart}<span>${t("edm.expenses")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="conjugation">${icons.table}<span>${t("edm.conjugation")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="checklist">${icons.checkSquare}<span>${t("edm.checklist")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="contact">${icons.info}<span>${t("edm.contact")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="schedule">${icons.clock}<span>${t("edm.schedule")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="grades">${icons.barChart}<span>${t("edm.grades")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="counter">${icons.plus}<span>${t("edm.counter")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="library">${icons.book}<span>${t("edm.library")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="stats">${icons.barChart}<span>${t("edm.stats")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="mood">${icons.sun}<span>${t("edm.checkin")}</span></button>
                      </div>

                      <div class="dock-sec">${t("edm.secStructure")}</div>
                      <div class="dock-grid">
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="toggle">${icons.chevDown}<span>${t("edm.toggle")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="table">${icons.table}<span>${t("edm.colorTable")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="columns">${icons.columns}<span>${t("edm.cols2")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="columns3">${icons.columns}<span>${t("edm.cols3")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="callout">${icons.info}<span>${t("bubble.callout")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="warning">${icons.alert}<span>${t("edm.warningBox")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="task">${icons.checkSquare}<span>${t("bubble.task")}</span></button>
                        <button type="button" class="dock-tile" draggable="true" data-dock-act="codeblock">${icons.code}<span>${t("bubble.codeblock")}</span></button>
                      </div>

                      <div class="dock-sec">${t("edm.secMedia")}</div>
                      <div class="dock-list">
                        <button type="button" class="dock-row" id="attachFileBtn">${icons.image}<span>${t("edm.attachFile")}</span></button>
                        <button type="button" class="dock-row" id="addFreeImgBtn">${icons.maximize}<span>${t("edm.freeImage")}</span></button>
                        <button type="button" class="dock-row" id="addFreeTextBtn">${icons.sticky}<span>${t("edm.freeCard")}</span></button>
                        <button type="button" class="dock-row" id="insertWikiLinkBtn">${icons.link}<span>${t("edm.linkFromList")}</span></button>
                        <button type="button" class="dock-row" data-dock-act="annotation">${icons.arrowUpRight}<span>${t("edm.annotationHand")}</span></button>
                        <button type="button" class="dock-row" data-dock-act="floatsticky">${icons.sticky}<span>${t("edm.floatStickyDrag")}</span></button>
                        <button type="button" class="dock-row" data-dock-act="sticker">${icons.star}<span>${t("edm.addSticker")}</span></button>
                        <button type="button" class="dock-row" data-dock-act="design">${icons.palette}<span>${t("edm.coverPattern")}</span></button>
                      </div>
                    </div>
                  </aside>
                </div>`
              : booting
              ? `<div class="editor-scroll"></div>`
              : `<div class="editor-scroll" style="display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px; color:var(--text-muted);">
                  <div>${t("doc.empty")}</div>
                  <div style="display:flex; gap:8px;">
                    <button class="btn btn-primary" id="emptyNewBtn">${icons.plus} ${t("titlebar.newNote")}</button>
                    <button class="btn" id="emptyDailyBtn">${icons.calendar} ${t("doc.dailyNote")}</button>
                  </div>
                </div>`
            : `<div id="studioMount" style="flex:1; display:flex; flex-direction:column; overflow:hidden;"></div>`
        }
      </main>

      <div class="splitter ${showInspector ? "" : "hidden"}" id="rightSplitter"></div>

      <aside class="inspector ${showInspector ? "" : "hidden"}" style="width:${inspectorWidth}px;">
        <div class="ins-tabs">
          <button class="ins-tab ${insTab === "outline" ? "active" : ""}" data-ins="outline" title="${t("inspector.outlineTip")}">${t("inspector.outline")}</button>
          <button class="ins-tab ${insTab === "graph" ? "active" : ""}" data-ins="graph" title="${t("inspector.graphTip")}">${t("inspector.graph")}</button>
          <button class="ins-tab ${insTab === "mindmap" ? "active" : ""}" data-ins="mindmap" title="${t("inspector.mindTip")}">${t("inspector.mind")}</button>
          <button class="ins-tab ${insTab === "links" ? "active" : ""}" data-ins="links" title="${t("inspector.linksTip")}">${t("inspector.links")}</button>
          <button class="ins-tab ${insTab === "done" ? "active" : ""}" data-ins="done" title="${t("inspector.doneTip")}">${t("inspector.done")}</button>
        </div>

        <div class="ins-body" id="inspectorBody"></div>
      </aside>
    </div>

    <footer class="statusbar">
      <div class="status-group">
        <span class="status-path">${activeNote ? `${icons.fileText} ${escapeHtml(activeNote.meta.rel_path)}` : t("status.noNote")}</span>
        <span class="status-save-pill"><span class="status-dot ${saveStatus === "status.saving" ? "saving" : saveStatus === "status.failed" ? "error" : ""}" id="saveStatusDot"></span><span id="saveStatusLabel">${t(saveStatus)}</span></span>
      </div>
      <div class="status-group">
        <span id="wordStatsLabel">${wordStats(wordCount, charCount, readMins)}</span>
        <span class="status-zoom">
          <span class="status-link" id="fontDecBtn" title="${t("status.fontSmaller")}">A-</span>
          <span class="status-zoom-val" id="fontSizeVal">${editorFontSize}px</span>
          <span class="status-link" id="fontIncBtn" title="${t("status.fontBigger")}">A+</span>
        </span>
        <span class="status-link status-storage" id="statusStorageBtn" title="${t("titlebar.storageTip")}">${icons.db} ${storageStats ? formatBytes(storageStats.total_bytes) : "..."}</span>
      </div>
    </footer>

    <div class="context-menu" id="contextMenu"></div>

    <div class="modal-backdrop" id="searchModal">
      <div class="modal-box">
        <input class="cmd-input" id="searchInput" placeholder="${t("search.placeholder")}" />
        <div class="cmd-results" id="searchResults"></div>
      </div>
    </div>

    <div class="modal-backdrop" id="newNoteModal">
      <div class="modal-box tp-box" id="newNoteBox"></div>
    </div>

    <div class="modal-backdrop" id="promptModal">
      <div class="modal-box" style="width:420px;">
        <div class="modal-header"><span id="promptTitle">${t("common.edit")}</span><button class="btn" data-close="promptModal">${t("common.close")}</button></div>
        <div class="modal-body">
          <input class="text-input" id="promptInput" />
          <div style="display:flex; justify-content:flex-end; margin-top:4px;">
            <button class="btn btn-primary" id="promptOkBtn">${t("common.confirm")}</button>
          </div>
        </div>
      </div>
    </div>

    <div class="modal-backdrop" id="historyModal">
      <div class="modal-box">
        <div class="modal-header"><span>${t("history.title")}</span><button class="btn" data-close="historyModal">${t("common.close")}</button></div>
        <div class="modal-body" id="historyList"></div>
      </div>
    </div>

    <div class="modal-backdrop" id="trashModal">
      <div class="modal-box">
        <div class="modal-header">
          <span id="trashModalTitle">${t("trash.title", { n: trashItems.length })}</span>
          <div style="display:flex; gap:6px;">
            <button class="btn btn-danger" id="emptyTrashBtn">${t("trash.emptyAll")}</button>
            <button class="btn" data-close="trashModal">${t("common.close")}</button>
          </div>
        </div>
        <div class="modal-body" id="trashList"></div>
      </div>
    </div>

    <div class="modal-backdrop" id="storageModal">
      <div class="modal-box sv-box">
        <div class="modal-header"><span>${t("storage.title")}</span><button class="btn" data-close="storageModal">${t("common.close")}</button></div>
        <div class="modal-body" id="storageModalBody"></div>
      </div>
    </div>

    <div class="toast" id="toast"></div>
  `;

  mountActiveWorkspaceView();
  bindEvents();
  renderSidebar();
  renderTabBar();
  renderInspector();
  document.querySelector(".tab-item.active")?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

const TEXT_BLOCK_TYPES = ["paragraph", "heading", "bulletList", "orderedList", "taskList", "blockquote"];

/** Duplicate / move items shared by the block menus. */
function blockOps(ctx: BlockHitContext): ContextAction[] {
  return [
    { icon: icons.layers, label: t("edm.duplicate"), action: () => liveEditor?.duplicateTopBlock(ctx.topPos) },
    { icon: icons.arrowUpRight, label: t("edm.moveUp"), action: () => liveEditor?.moveTopBlock(ctx.topIndex, -1) },
    { icon: icons.chevDown, label: t("edm.moveDown"), action: () => liveEditor?.moveTopBlock(ctx.topIndex, 1) },
  ];
}

/** Notion "⋮⋮" handle menu: turn into, color, duplicate, move, delete — always for the hovered block. */
function showBlockHandleMenu(x: number, y: number, ctx: BlockHitContext) {
  if (!liveEditor) return;
  if (!TEXT_BLOCK_TYPES.includes(ctx.topType)) {
    showBlockContextMenu(x, y, { ...ctx, targetType: ctx.topType, targetPos: ctx.topPos });
    return;
  }
  const turn = (action: string) => () => liveEditor?.turnBlockInto(ctx.topPos, action);
  const pickColor = (kind: "text" | "bg") => () =>
    openColorStudioPopover(
      { x, y },
      {
        title: kind === "text" ? t("bubble.textColor") : t("edm.bgColor"),
        onPick: (hex) => liveEditor?.setBlockColor(ctx.topPos, kind, hex),
      }
    );
  openContextMenu(x, y, [
    { header: true, label: t("edm.turnInto") },
    { icon: icons.fileText, label: t("bubble.text"), action: turn("paragraph") },
    { icon: `<b class="ctx-glyph">H1</b>`, label: t("bubble.h1"), action: turn("h1") },
    { icon: `<b class="ctx-glyph">H2</b>`, label: t("bubble.h2"), action: turn("h2") },
    { icon: `<b class="ctx-glyph">H3</b>`, label: t("bubble.h3"), action: turn("h3") },
    { icon: icons.listBullet, label: t("edm.bulletLower"), action: turn("bullet") },
    { icon: icons.listOrdered, label: t("edm.orderedLower"), action: turn("ordered") },
    { icon: icons.checkSquare, label: t("edm.taskLower"), action: turn("task") },
    { icon: icons.quote, label: t("bubble.quote"), action: turn("quote") },
    { icon: icons.info, label: t("edm.calloutLower"), action: turn("callout") },
    { sep: true, label: "" },
    { header: true, label: t("edm.color") },
    { icon: icons.palette, label: t("edm.textColorDots"), action: pickColor("text") },
    { icon: icons.highlighter, label: t("edm.bgColorDots"), action: pickColor("bg") },
    { sep: true, label: "" },
    { icon: icons.layers, label: t("edm.duplicate"), action: () => liveEditor?.duplicateTopBlock(ctx.topPos) },
    { icon: icons.arrowUpRight, label: t("edm.moveUp"), action: () => liveEditor?.moveTopBlock(ctx.topIndex, -1) },
    { icon: icons.chevDown, label: t("edm.moveDown"), action: () => liveEditor?.moveTopBlock(ctx.topIndex, 1) },
    { icon: icons.trash, label: t("common.delete"), danger: true, action: () => liveEditor?.deleteNodeAt(ctx.topPos) },
  ]);
}

function showBlockContextMenu(x: number, y: number, ctx: BlockHitContext | null) {
  if (!ctx || !liveEditor) {
    openContextMenu(x, y, [
      { label: t("edm.addChart"), action: () => liveEditor?.applyAction("chart") },
      { label: t("edm.addKpi"), action: () => liveEditor?.applyAction("metric") },
      { label: t("edm.addSteps"), action: () => liveEditor?.applyAction("steps") },
      { label: t("edm.addCompare"), action: () => liveEditor?.applyAction("compare") },
      { label: t("edm.addQuoteCard"), action: () => liveEditor?.applyAction("quotecard") },
      { label: t("edm.addTable"), action: () => liveEditor?.applyAction("table") },
      { label: t("edm.addProgress"), action: () => liveEditor?.applyAction("progress") },
      { label: t("edm.addCallout"), action: () => liveEditor?.applyAction("callout") },
      { label: t("edm.addToggle"), action: () => liveEditor?.applyAction("toggle") },
      { sep: true, label: "" },
      { label: t("edm.attachFile"), action: () => document.getElementById("hiddenFileInput")?.click() },
      { label: t("edm.addFreeImage"), action: () => document.getElementById("freeformImgInput")?.click() },
      {
        label: t("edm.addFreeCard"),
        action: () => openDesktopPrompt(t("edm.freeCardPrompt"), "", (txt) => pageDesigner?.addFloatingNoteBadge(txt, ...annotationSpawnPoint())),
      },
      { label: t("edm.changeCover"), action: () => pageDesigner?.cycleCover() },
    ]);
    return;
  }

  // Image specific menu
  if (ctx.targetType === "image") {
    const src = String(ctx.attrs.src || "");
    openContextMenu(x, y, [
      { label: t("edm.size50"), action: () => liveEditor?.updateNodeAttrsAt(ctx.targetPos, { width: "50%" }) },
      { label: t("edm.size100"), action: () => liveEditor?.updateNodeAttrsAt(ctx.targetPos, { width: "100%" }) },
      { label: t("bubble.alignCenter"), action: () => liveEditor?.updateNodeAttrsAt(ctx.targetPos, { align: "center" }) },
      { label: t("bubble.alignLeft"), action: () => liveEditor?.updateNodeAttrsAt(ctx.targetPos, { align: "left" }) },
      { sep: true, label: "" },
      {
        label: t("edm.imgFree"),
        action: async () => {
          liveEditor?.deleteNodeAt(ctx.targetPos);
          await pageDesigner?.addFreeformImage(src, 260, 190, ...annotationSpawnPoint());
        },
      },
      { sep: true, label: "" },
      { label: t("edm.imgDelete"), danger: true, action: () => liveEditor?.deleteNodeAt(ctx.targetPos) },
    ]);
    return;
  }

  // Table cell specific menu
  if (ctx.insideTable) {
    const saved = getSavedPalette().slice(0, 3);
    openContextMenu(x, y, [
      {
        label: t("edm.cellPick"),
        action: () =>
          openColorStudioPopover(
            { x, y },
            {
              title: t("edm.cellColor"),
              onPick: (hex) => liveEditor?.setCellBackground(hex),
            }
          ),
      },
      ...saved.map((hex) => ({
        label: t("edm.quickCell", { hex }),
        action: () => liveEditor?.setCellBackground(hex),
      })),
      { label: t("edm.cellClear"), action: () => liveEditor?.setCellBackground(null) },
      { sep: true, label: "" },
      { label: t("edm.tblClassic"), action: () => liveEditor?.setTableStyle("default") },
      { label: t("edm.tblZebra"), action: () => liveEditor?.setTableStyle("striped") },
      { label: t("edm.tblMinimal"), action: () => liveEditor?.setTableStyle("minimal") },
      { label: t("edm.tblHeader"), action: () => liveEditor?.setTableStyle("accent") },
      { sep: true, label: "" },
      { label: t("edm.rowBelow"), action: () => liveEditor?.applyAction("addRow") },
      { label: t("edm.colRight"), action: () => liveEditor?.applyAction("addCol") },
      { label: t("edm.merge"), action: () => liveEditor?.applyAction("mergeCells") },
      { label: t("edm.split"), action: () => liveEditor?.applyAction("splitCell") },
      { label: t("edm.delRow"), danger: true, action: () => liveEditor?.applyAction("delRow") },
      { label: t("edm.delCol"), danger: true, action: () => liveEditor?.applyAction("delCol") },
      { label: t("edm.delTable"), danger: true, action: () => liveEditor?.applyAction("delTable") },
    ]);
    return;
  }

  // Progress bar specific menu
  if (ctx.targetType === "progressBlock") {
    openContextMenu(x, y, [
      {
        label: t("edm.editTitle"),
        action: () =>
          openDesktopPrompt(t("edm.progressTitle"), String(ctx.attrs.label || ""), (val) => {
            liveEditor?.updateNodeAttrsAt(ctx.targetPos, { label: val });
          }),
      },
      {
        label: t("edm.customColor"),
        action: () =>
          openColorStudioPopover(
            { x, y },
            {
              title: t("edm.progressColor"),
              initialColor: String(ctx.attrs.color || "#3b5bdb"),
              onPick: (hex) => liveEditor?.updateNodeAttrsAt(ctx.targetPos, { color: hex || "#3b5bdb" }),
            }
          ),
      },
      { sep: true, label: "" },
      { label: t("edm.pClassic"), action: () => liveEditor?.updateNodeAttrsAt(ctx.targetPos, { variant: "classic" }) },
      { label: t("edm.pGradient"), action: () => liveEditor?.updateNodeAttrsAt(ctx.targetPos, { variant: "gradient" }) },
      { label: t("edm.pSegments"), action: () => liveEditor?.updateNodeAttrsAt(ctx.targetPos, { variant: "segmented" }) },
      { label: t("edm.pRing"), action: () => liveEditor?.updateNodeAttrsAt(ctx.targetPos, { variant: "radial" }) },
      { sep: true, label: "" },
      ...blockOps(ctx),
      { label: t("edm.delProgress"), danger: true, action: () => liveEditor?.deleteNodeAt(ctx.targetPos) },
    ]);
    return;
  }

  // Callout specific menu
  if (ctx.targetType === "calloutBlock") {
    openContextMenu(x, y, [
      { label: t("edm.cCard"), action: () => liveEditor?.updateNodeAttrsAt(ctx.targetPos, { cardStyle: "card" }) },
      { label: t("edm.cStripe"), action: () => liveEditor?.updateNodeAttrsAt(ctx.targetPos, { cardStyle: "stripe" }) },
      { label: t("edm.cBanner"), action: () => liveEditor?.updateNodeAttrsAt(ctx.targetPos, { cardStyle: "banner" }) },
      { label: t("edm.cOutline"), action: () => liveEditor?.updateNodeAttrsAt(ctx.targetPos, { cardStyle: "outline" }) },
      {
        label: t("edm.customColor"),
        action: () =>
          openColorStudioPopover(
            { x, y },
            {
              title: t("edm.calloutColor"),
              initialColor: String(ctx.attrs.color || "#2f49d1"),
              onPick: (hex) => liveEditor?.updateNodeAttrsAt(ctx.targetPos, { color: hex || "" }),
            }
          ),
      },
      { sep: true, label: "" },
      { label: t("edm.tInfo"), action: () => liveEditor?.updateNodeAttrsAt(ctx.targetPos, { variant: "info" }) },
      { label: t("edm.tTip"), action: () => liveEditor?.updateNodeAttrsAt(ctx.targetPos, { variant: "tip" }) },
      { label: t("edm.tWarn"), action: () => liveEditor?.updateNodeAttrsAt(ctx.targetPos, { variant: "warning" }) },
      { label: t("edm.tSuccess"), action: () => liveEditor?.updateNodeAttrsAt(ctx.targetPos, { variant: "target" }) },
      { sep: true, label: "" },
      ...blockOps(ctx),
      { label: t("edm.delCallout"), danger: true, action: () => liveEditor?.deleteNodeAt(ctx.targetPos) },
    ]);
    return;
  }

  // Toggle card specific menu
  if (ctx.targetType === "toggleCard") {
    openContextMenu(x, y, [
      {
        label: t("edm.editTitle"),
        action: () =>
          openDesktopPrompt(t("doc.togglePrompt"), String(ctx.attrs.summary || ""), (val) => {
            liveEditor?.updateNodeAttrsAt(ctx.targetPos, { summary: val });
          }),
      },
      {
        label: t("edm.customColor"),
        action: () =>
          openColorStudioPopover(
            { x, y },
            {
              title: t("edm.toggleColor"),
              initialColor: String(ctx.attrs.color || "#2f49d1"),
              onPick: (hex) => liveEditor?.updateNodeAttrsAt(ctx.targetPos, { color: hex || "" }),
            }
          ),
      },
      { sep: true, label: "" },
      { label: t("edm.gCard"), action: () => liveEditor?.updateNodeAttrsAt(ctx.targetPos, { cardStyle: "card" }) },
      { label: t("edm.gMinimal"), action: () => liveEditor?.updateNodeAttrsAt(ctx.targetPos, { cardStyle: "minimal" }) },
      { label: t("edm.cStripe"), action: () => liveEditor?.updateNodeAttrsAt(ctx.targetPos, { cardStyle: "accent" }) },
      { label: t("edm.gGlass"), action: () => liveEditor?.updateNodeAttrsAt(ctx.targetPos, { cardStyle: "glass" }) },
      { sep: true, label: "" },
      ...blockOps(ctx),
      { label: t("edm.delToggle"), danger: true, action: () => liveEditor?.deleteNodeAt(ctx.targetPos) },
    ]);
    return;
  }

  // Visualization block generic menu
  if (VISUAL_BLOCK_TYPES.includes(ctx.targetType)) {
    openContextMenu(x, y, [
      { label: t("edm.blockUp"), action: () => liveEditor?.moveTopBlock(ctx.topIndex, -1) },
      { label: t("edm.blockDown"), action: () => liveEditor?.moveTopBlock(ctx.topIndex, 1) },
      { label: t("edm.blockDup"), action: () => liveEditor?.duplicateTopBlock(ctx.topPos) },
      { sep: true, label: "" },
      { label: t("edm.delVisual"), danger: true, action: () => liveEditor?.deleteNodeAt(ctx.topPos) },
    ]);
    return;
  }

  // Code block specific menu
  if (ctx.targetType === "codeBlock") {
    openContextMenu(x, y, [
      {
        label: t("edm.copyCode"),
        action: async () => {
          await navigator.clipboard.writeText(ctx.textContent);
          showToast(t("edm.codeCopied"));
        },
      },
      ...blockOps(ctx),
      { label: t("edm.delCode"), danger: true, action: () => liveEditor?.deleteNodeAt(ctx.topPos) },
    ]);
    return;
  }

  // WikiLink specific menu
  if (ctx.targetType === "wikiLink") {
    const title = String(ctx.attrs.title || "");
    openContextMenu(x, y, [
      { label: t("edm.openLinked"), action: () => openNoteByTitleOrCreate(title) },
      {
        label: t("edm.renameLink"),
        action: () =>
          openDesktopPrompt(t("edm.linkTitle"), title, (val) => {
            liveEditor?.updateNodeAttrsAt(ctx.targetPos, { title: val });
          }),
      },
      { label: t("edm.removeLink"), danger: true, action: () => liveEditor?.deleteNodeAt(ctx.targetPos) },
    ]);
    return;
  }

  // General paragraph / heading / list block menu
  openContextMenu(x, y, [
    { label: t("edm.makeH1"), action: () => liveEditor?.applyAction("h1") },
    { label: t("edm.makeH2"), action: () => liveEditor?.applyAction("h2") },
    { label: t("edm.makeTask"), action: () => liveEditor?.applyAction("task") },
    { label: t("edm.yellowHl"), action: () => liveEditor?.applyAction("highlight", "#fef08a") },
    { sep: true, label: "" },
    { label: t("edm.blockUp"), action: () => liveEditor?.moveTopBlock(ctx.topIndex, -1) },
    { label: t("edm.blockDown"), action: () => liveEditor?.moveTopBlock(ctx.topIndex, 1) },
    { label: t("edm.blockDup"), action: () => liveEditor?.duplicateTopBlock(ctx.topPos) },
    { sep: true, label: "" },
    { label: t("edm.delBlock"), danger: true, action: () => liveEditor?.deleteNodeAt(ctx.topPos) },
  ]);
}

function mountActiveWorkspaceView() {
  if (workspaceView === "document") {
    const mountEl = document.getElementById("tiptapMount");
    const coverHost = document.getElementById("noteCoverHost");
    const overlayRoot = document.getElementById("freeformOverlayRoot");

    setAttachmentEncryption(!!activeNote?.meta.locked);
    if (activeNote?.locked_out) {
      pageDesigner?.dispose();
      pageDesigner = null;
      const sheet = document.getElementById("pageLayer");
      const note = activeNote;
      if (sheet)
        mountLockScreen(sheet, {
          title: note.meta.title,
          titleShown: !!note.meta.title_shown,
          onUnlocked: () => void afterUnlock(),
          onDelete: () =>
            openDesktopConfirm({
              title: t("lockMenu.trashTitle"),
              message: t("lockMenu.trashText"),
              confirmLabel: t("doc.trash"),
              danger: true,
              onConfirm: () => trashAndSwitch(note.meta.rel_path),
            }),
        });
      return;
    }
    if (mountEl && activeNote) {
      if (coverHost && overlayRoot) {
        pageDesigner?.dispose();
        pageDesigner = new PageDesignController(
          activeNote.meta.rel_path,
          coverHost,
          overlayRoot,
          showToast,
          (x, y, items) => openContextMenu(x, y, items)
        );
        pageDesigner.load();
      }

      liveEditor = new LiveNoteEditor(mountEl, activeNote.content, {
        onChange: (md) => {
          if (!activeNote) return;
          const targetPath = activeNote.meta.rel_path;
          activeNote.content = md;
          setSaveStatus("status.saving");

          const wcEl = document.getElementById("wordStatsLabel");
          if (wcEl) {
            const wc = md.trim().split(/\s+/).filter(Boolean).length;
            const rm = Math.max(1, Math.ceil(wc / 180));
            wcEl.textContent = wordStats(wc, md.length, rm);
            const stamp = document.getElementById("docDateStamp");
            if (stamp) stamp.textContent = `${t("doc.editing")} • ${tn("doc.words", wc)}`;
          }
          scheduleInspectorRefresh();

          window.clearTimeout(saveTimer);
          saveTimer = window.setTimeout(async () => {
            saveTimer = undefined;
            if (!activeNote || activeNote.meta.rel_path !== targetPath) return;
            try {
              const saved = await api.saveNote(targetPath, md);
              if (activeNote?.meta.rel_path === targetPath) {
                // keep the newest in-memory content (user may have typed during the save round-trip)
                activeNote = { ...saved, content: activeNote.content };
                const hBtn = document.getElementById("historyBtn");
                if (hBtn) hBtn.innerHTML = `${icons.history} ${saved.history_count}`;
                const crumb = document.getElementById("docCrumbTitle");
                if (crumb) crumb.textContent = saved.meta.title;
                refreshTagPills(saved.meta.tags);
              }
              scheduleDoneLogRefresh();
              await updateSavedNoteMeta(targetPath, saved.meta);
              renderSidebar();
              renderTabBar();
              if (saveTimer === undefined) setSaveStatus("status.saved");
            } catch (err) {
              setSaveStatus("status.failed");
              showToast(t("app.saveError", { err: String(err) }));
            }
          }, 450);
        },
        onSlashTrigger: (open, coords, query) => {
          const menu = document.getElementById("slashMenu");
          if (!menu) return;
          if (open && coords) {
            if (!menu.classList.contains("open") || slashQuery !== (query || "")) slashIndex = 0;
            slashQuery = query || "";
            if (!filterSlashMenu()) {
              closeSlashMenu();
              return;
            }
            const h = Math.min(340, menu.scrollHeight || 300);
            const top = coords.top + h > window.innerHeight - 8 ? Math.max(8, coords.top - h - 28) : coords.top;
            menu.style.top = `${top}px`;
            menu.style.left = `${Math.min(coords.left, window.innerWidth - 260)}px`;
            menu.classList.add("open");
          } else {
            closeSlashMenu();
          }
        },
        onKeyDown: (e) => handleWikiKey(e) || handleSlashKey(e),
        onSelectionBubble: (rect) => {
          const bubble = document.getElementById("bubbleMenu");
          if (!bubble) return;
          if (!rect) {
            if (document.activeElement?.closest("#bubbleColorMenu")) return;
            bubble.classList.remove("open");
            document.getElementById("bubbleTurnMenu")?.classList.remove("open");
            document.getElementById("bubbleColorMenu")?.classList.remove("open");
            return;
          }
          const lbl = document.getElementById("bubbleTurnLabel");
          if (lbl && liveEditor) lbl.textContent = liveEditor.getSelectionBlockLabel();
          bubble.style.left = `${Math.max(195, Math.min(window.innerWidth - 210, rect.left + rect.width / 2))}px`;
          bubble.style.top = `${Math.max(54, rect.top - 10)}px`;
          bubble.classList.add("open");
        },
        onContextMenu: (e, ctx) => showBlockContextMenu(e.clientX, e.clientY, ctx),
        onBlockHandleMenu: (rect, ctx) => showBlockHandleMenu(rect.left, rect.bottom + 4, ctx),
        // Notion: "+" opens the slash menu on a fresh line below the block
        onBlockPlusClick: (rect, ctx) => openBlockPicker(rect, ctx.topPos),
        onWikiTrigger: (open, coords, query) => updateWikiMenu(open, coords, query),
        onFiles: (files, pos) => void attachFiles(files, pos),
        onLinkClick: (href, e) => {
          if (href.startsWith("attachment://")) {
            void api.openAttachment(decodeURIComponent(href.slice("attachment://".length))).catch((err) => showToast(t("app.fileOpenFailed", { err: String(err) })));
          } else if (/^https?:\/\//i.test(href)) {
            if (e.ctrlKey || e.metaKey) void api.openUrl(href);
            else showToast(t("app.ctrlClick"));
          }
        },
        onWikiLinkClick: (title) => openNoteByTitleOrCreate(title),
        onImageMakeFreeform: (src, w, h, pos) => {
          liveEditor?.deleteNodeAt(pos);
          pageDesigner?.addFreeformImage(src, Math.max(120, Math.min(360, w)), Math.max(90, Math.min(320, h)), ...annotationSpawnPoint());
          showToast(t("doc.imageFloated"));
        },
        onEditProgressLabel: (pos, current) => {
          openDesktopPrompt(t("doc.progressPrompt"), current, (val) => {
            liveEditor?.updateNodeAttrsAt(pos, { label: val });
          });
        },
        onEditToggleSummary: (pos, current) => {
          openDesktopPrompt(t("doc.togglePrompt"), current, (val) => {
            liveEditor?.updateNodeAttrsAt(pos, { summary: val });
          });
        },
      });
      showNewWeekBanner();
    }
    return;
  }

  const studioEl = document.getElementById("studioMount");
  if (!studioEl) return;

  // a view whose code is not loaded yet is drawn once it is (unless another view was chosen meanwhile)
  const needs = workspaceView === "canvas" ? canvasMod : workspaceView === "stats" ? statsViewMod : studiosMod;
  if (!needs.now()) {
    const view = workspaceView;
    void needs.get().then(
      () => {
        if (workspaceView === view && studioEl.isConnected) mountStudio(studioEl);
      },
      () => showToast(t("app.loadFailed"))
    );
    return;
  }
  mountStudio(studioEl);
}

function mountStudio(studioEl: HTMLElement) {
  const st = studiosMod.now();
  if (workspaceView === "gallery") st?.mountGalleryStudio(studioEl, notes, openNoteByRelPath);
  else if (workspaceView === "timeline") st?.mountTimelineStudio(studioEl, notes, openNoteByRelPath, refreshVaultData);
  else if (workspaceView === "canvas") canvasMod.now()?.mountCanvasStudio(studioEl, notes, openNoteByRelPath, showToast);
  else if (workspaceView === "kanban") st?.mountKanbanStudio(studioEl, notes, activeNote, openNoteByRelPath, refreshVaultData, showToast);
  else if (workspaceView === "mindmap" && st) {
    st.mountMindMapStudio(
      studioEl,
      activeNote,
      notes,
      async (relPath) => {
        await flushPendingSave();
        activeNote = await api.readNote(relPath);
        if (!openTabs.includes(relPath)) openTabs.push(relPath);
        renderApp();
      },
      async (branchName) => {
        if (!activeNote) return;
        await flushPendingSave();
        activeNote = await api.saveNote(activeNote.meta.rel_path, activeNote.content.trimEnd() + `\n\n## ${branchName}\n- \n`);
        await refreshVaultData();
        showToast(t("mindmap.branchAdded", { name: branchName }));
        renderApp();
      },
      openNoteByRelPath,
      showToast
    );
  } else if (workspaceView === "graph" && globalGraph && st) {
    st.mountGraphStudio(studioEl, globalGraph, notes, activeNote?.meta.rel_path || null, openNoteByRelPath);
  } else if (workspaceView === "stats") {
    const sv = statsViewMod.now();
    void flushStats().then(() => sv?.mountStatsView(studioEl, { notes, openNote: (rel) => void openNoteByRelPath(rel) }));
  }
}

/**
 * Moving the window by the title bar. Tauri's own data-tauri-drag-region only reacts to a mousedown
 * whose click count (e.detail) is exactly 1 or 2; after a file was dragged in from Explorer WebView2 can
 * report another count, and the window then could not be moved at all. This handler does not depend on
 * it and also lets the empty parts of the whole bar (not only the middle) move the window.
 */
let titlebarDragBound = false;
function bindTitlebarDrag() {
  if (titlebarDragBound || !isTauri()) return;
  titlebarDragBound = true;
  document.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    const t = e.target as HTMLElement | null;
    if (!t?.closest(".titlebar")) return;
    // buttons, the search box and anything clickable keep working as they are
    if (t.closest("button, a, input, select, textarea, [role='button'], .tb-search, .win-controls, .app-brand .logo-mark, .tb-drop-menu")) return;
    e.preventDefault();
    const win = getCurrentWindow();
    if (e.detail === 2) void win.toggleMaximize().catch(() => {});
    else void win.startDragging().catch((err) => console.warn("startDragging", err));
  });
}

function bindEvents() {
  bindTitlebarDrag();
  document.getElementById("winMinBtn")?.addEventListener("click", () => winControls.minimize());
  document.getElementById("winMaxBtn")?.addEventListener("click", () => winControls.toggleMaximize());
  document.getElementById("winCloseBtn")?.addEventListener("click", async () => {
    await flushPendingSave();
    await winControls.close();
  });

  document.getElementById("toggleSidebarBtn")?.addEventListener("click", () => { showSidebar = !showSidebar; applyPanelVisibility(); });
  document.getElementById("toggleInspectorBtn")?.addEventListener("click", () => { showInspector = !showInspector; applyPanelVisibility(); });
  document.getElementById("zenModeBtn")?.addEventListener("click", () => {
    const anyOpen = showSidebar || showInspector;
    showSidebar = !anyOpen;
    showInspector = !anyOpen;
    applyPanelVisibility();
  });

  bindSettingsMenu();

  document.getElementById("toggleDockBtn")?.addEventListener("click", () => { showElementDock = !showElementDock; applyDockVisibility(); });
  document.getElementById("docCrumbFolder")?.addEventListener("click", (e) => {
    if (!activeNote) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    showMoveMenu(r.left, r.bottom + 4, activeNote.meta.rel_path);
  });
  const moreMenu = document.getElementById("docMoreMenu");
  document.getElementById("docMoreBtn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    moreMenu?.classList.toggle("open");
  });
  moreMenu?.addEventListener("click", (e) => {
    if ((e.target as HTMLElement).closest(".doc-more-item")) moreMenu.classList.remove("open");
    else e.stopPropagation();
  });
  document.getElementById("closeDockBtn")?.addEventListener("click", () => { showElementDock = false; applyDockVisibility(); });

  document.querySelectorAll<HTMLElement>("[data-dock-act]").forEach((tile) => {
    tile.addEventListener("click", () => {
      const act = tile.dataset.dockAct!;
      if (SPECIAL_ACTIONS.has(act)) runSpecialAction(act);
      else liveEditor?.applyAction(act);
    });
    tile.addEventListener("dragstart", (e) => {
      if (SPECIAL_ACTIONS.has(tile.dataset.dockAct!)) return e.preventDefault();
      e.dataTransfer?.setData("application/x-lernkern-block", tile.dataset.dockAct!);
    });
  });

  document.querySelectorAll<HTMLElement>("[data-view]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await flushPendingSave();
      const next = btn.dataset.view as WorkspaceView;
      if (next === workspaceView) return;
      workspaceView = next;
      // Studio views (kanban, mind map...) may have edited the note on disk: never reopen stale content
      if (next === "document" && activeNote) {
        try {
          activeNote = await api.readNote(activeNote.meta.rel_path);
        } catch { /* note may have been removed */ }
      }
      if (next === "graph" || next === "kanban" || next === "gallery" || next === "timeline") await refreshVaultData();
      renderApp();
    });
  });

  // Compact animated Selection Bubble dropdowns (preserve editor selection on click)
  const bubbleEl = document.getElementById("bubbleMenu");
  const hideBubble = () => {
    bubbleEl?.classList.remove("open");
    document.getElementById("bubbleTurnMenu")?.classList.remove("open");
    document.getElementById("bubbleColorMenu")?.classList.remove("open");
  };
  // A click anywhere outside the toolbar and the text closes it (sidebar, top bar, inspector,
  // or after typing into the colour picker, when the editor no longer has focus to report it).
  document.addEventListener(
    "mousedown",
    (e) => {
      if (!bubbleEl?.classList.contains("open")) return;
      const t = e.target as HTMLElement;
      if (t.closest("#bubbleMenu") || t.closest(".ProseMirror")) return;
      hideBubble();
    },
    true,
  );
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && bubbleEl?.classList.contains("open")) hideBubble();
  });
  window.addEventListener("blur", hideBubble);
  bubbleEl?.querySelectorAll<HTMLElement>("button:not(input)").forEach((b) => {
    b.addEventListener("mousedown", (e) => e.preventDefault());
  });
  document.getElementById("bubbleTurnBtn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    document.getElementById("bubbleColorMenu")?.classList.remove("open");
    document.getElementById("bubbleTurnMenu")?.classList.toggle("open");
  });
  document.getElementById("bubbleColorBtn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    document.getElementById("bubbleTurnMenu")?.classList.remove("open");
    document.getElementById("bubbleColorMenu")?.classList.toggle("open");
  });
  document.getElementById("bubbleLinkBtn")?.addEventListener("click", () => {
    bubbleEl?.classList.remove("open");
    openNotePicker();
  });

  const bubbleStudioHost = document.getElementById("bubbleColorStudioHost");
  if (bubbleStudioHost) {
    mountColorStudio(bubbleStudioHost, {
      modes: [
        { id: "highlight", label: t("bubble.highlight"), clearLabel: t("bubble.clearHighlight") },
        { id: "color", label: t("bubble.textColor"), clearLabel: t("bubble.clearText") },
        { id: "cellBg", label: t("bubble.cell"), clearLabel: t("bubble.clearCell") },
      ],
      onPick: (hex, mode) => {
        if (mode === "color") liveEditor?.applyAction("color", hex || undefined);
        else if (mode === "cellBg") liveEditor?.setCellBackground(hex);
        else if (hex) liveEditor?.applyAction("highlight", hex);
        else liveEditor?.applyAction("clearHighlight");
      },
    });
  }

  setupSplitter("leftSplitter", (dx) => {
    sidebarWidth = Math.max(180, Math.min(400, sidebarWidth + dx));
    const el = document.querySelector<HTMLElement>(".sidebar");
    if (el) el.style.width = `${sidebarWidth}px`;
  });
  setupSplitter("rightSplitter", (dx) => {
    inspectorWidth = Math.max(220, Math.min(440, inspectorWidth - dx));
    const el = document.querySelector<HTMLElement>(".inspector");
    if (el) el.style.width = `${inspectorWidth}px`;
  });

  document.querySelectorAll<HTMLElement>("[data-act]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tb-drop-menu.open").forEach((m) => m.classList.remove("open"));
      document.getElementById("bubbleTurnMenu")?.classList.remove("open");
      liveEditor?.applyAction(btn.dataset.act!);
    });
  });
  const slashSearch = document.getElementById("slashSearch") as HTMLInputElement | null;
  slashSearch?.addEventListener("input", () => {
    slashQuery = slashSearch.value;
    slashIndex = 0;
    const any = filterSlashMenu();
    document.getElementById("slashMenu")?.classList.toggle("no-results", !any);
  });
  slashSearch?.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (handleSlashKey(e)) e.preventDefault();
  });
  document.querySelectorAll<HTMLElement>("[data-slash]").forEach((item) => {
    // mousedown keeps the editor selection so the "/query" text can be removed precisely
    item.addEventListener("mousedown", (e) => e.preventDefault());
    item.addEventListener("click", () => runSlashItem(item));
  });
  document.getElementById("doneLogBtn")?.addEventListener("click", () => {
    if (showInspector && insTab === "done") {
      insTab = "outline";
      renderInspector();
    } else openDoneLog("");
  });
  document.querySelectorAll<HTMLElement>("[data-ins]").forEach((t) => {
    t.addEventListener("click", () => { insTab = t.dataset.ins as typeof insTab; renderInspector(); });
  });

  document.getElementById("addTagInlineBtn")?.addEventListener("click", () => {
    if (!activeNote) return;
    openDesktopPrompt(t("doc.addTagPrompt"), "", async (rawTag) => {
      if (!activeNote) return;
      await flushPendingSave();
      if (!rawTag.trim()) return;
      const clean = cleanTag(rawTag);
      if (!clean) {
        showToast(t("doc.tagInvalid"));
        return;
      }
      if (activeNote.meta.tags.some((x) => titleKey(x) === titleKey(clean))) {
        showToast(t("doc.tagExists"));
        return;
      }
      // kept beside the note: the text stays as it is
      activeNote = await api.setNoteTags(activeNote.meta.rel_path, [...(activeNote.meta.own_tags || []), clean]);
      await refreshVaultData();
      renderApp();
    });
  });

  bindTagDeleteButtons(document);

  document.getElementById("exportPdfBtn")?.addEventListener("click", () => {
    document.getElementById("docMoreMenu")?.classList.remove("open");
    void exportActivePdf();
  });

  document.getElementById("exportMdBtn")?.addEventListener("click", () => {
    if (!activeNote) return;
    const blob = new Blob([activeNote.content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeNote.meta.title}.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(t("doc.exportedMd"));
  });

  document.getElementById("insertWikiLinkBtn")?.addEventListener("click", () => openNotePicker());
  document.getElementById("toggleCoverBtn")?.addEventListener("click", () => {
    document.getElementById("docMoreMenu")?.classList.remove("open");
    openPageDesign(document.getElementById("docMoreBtn"));
  });
  document.getElementById("stickerBtn")?.addEventListener("click", () => openStickerPanel());
  document.getElementById("pageDesignBtn")?.addEventListener("click", (e) => openPageDesign(e.currentTarget as HTMLElement));
  document.getElementById("navBackBtn")?.addEventListener("click", () => navigateHistory(-1));
  document.getElementById("navFwdBtn")?.addEventListener("click", () => navigateHistory(1));
  document.getElementById("fullWidthBtn")?.addEventListener("click", () => {
    pageFullWidth = !pageFullWidth;
    localStorage.setItem("lernkern_full_width", pageFullWidth ? "1" : "0");
    document.getElementById("editorDropZone")?.classList.toggle("full-width", pageFullWidth);
    document.querySelector("#fullWidthBtn .dm-switch")?.classList.toggle("on", pageFullWidth);
  });
  document.getElementById("moveNoteBtn")?.addEventListener("click", () => {
    const r = document.getElementById("docMoreBtn")!.getBoundingClientRect();
    if (activeNote) showMoveMenu(r.right - 220, r.bottom + 4, activeNote.meta.rel_path);
  });
  document.getElementById("copyLinkBtn")?.addEventListener("click", async () => {
    if (!activeNote) return;
    try {
      await navigator.clipboard.writeText(`[[${activeNote.meta.title}]]`);
      showToast(t("doc.linkCopied"));
    } catch {
      showToast(t("doc.copyFailed"));
    }
  });
  document.getElementById("shortcutsBtn")?.addEventListener("click", openShortcutsModal);
  document.getElementById("addFreeTextBtn")?.addEventListener("click", () => {
    openDesktopPrompt(t("doc.floatNotePrompt"), "", (txt) => pageDesigner?.addFloatingNoteBadge(txt, ...annotationSpawnPoint()));
  });

  const freeformInput = document.getElementById("freeformImgInput") as HTMLInputElement | null;
  document.getElementById("addFreeImgBtn")?.addEventListener("click", () => freeformInput?.click());
  freeformInput?.addEventListener("change", () => {
    const file = freeformInput.files?.[0];
    freeformInput.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result as string;
      const img = new Image();
      img.onload = async () => {
        const w = Math.min(280, Math.max(120, img.width));
        const h = Math.round((w / Math.max(1, img.width)) * img.height);
        await pageDesigner?.addFreeformImage(url, w, h, ...annotationSpawnPoint());
        showToast(t("doc.imageAdded"));
      };
      img.src = url;
    };
    reader.readAsDataURL(file);
  });

  // Right-click on empty page background outside ProseMirror
  const dropZone = document.getElementById("editorDropZone");
  dropZone?.addEventListener("contextmenu", (e) => {
    if ((e.target as HTMLElement).closest(".ProseMirror") || (e.target as HTMLElement).closest(".ff-item")) return;
    e.preventDefault();
    showBlockContextMenu(e.clientX, e.clientY, null);
  });

  dropZone?.addEventListener("mousedown", (e) => {
    if (!(e.target as HTMLElement).closest(".ff-item")) pageDesigner?.deselect();
  });
  // The dashed "drop to attach" frame is only for files from outside the app. It used to appear for
  // every drag (block moves too) and stayed forever when the editor consumed the drop event.
  const isFileDrag = (e: DragEvent) => !!e.dataTransfer?.types?.includes("Files");
  const clearDropFrame = () => dropZone?.classList.remove("drag-over");
  dropZone?.addEventListener("dragover", (e) => {
    e.preventDefault();
    if (isFileDrag(e)) dropZone.classList.add("drag-over");
  });
  dropZone?.addEventListener("dragleave", (e) => {
    // dragleave also fires when moving between child elements: only clear when really leaving
    if (!dropZone.contains(e.relatedTarget as Node | null)) clearDropFrame();
  });
  // capture phase: runs even when an inner handler stops the drop/dragend from bubbling
  window.addEventListener("drop", clearDropFrame, true);
  window.addEventListener("dragend", clearDropFrame, true);
  window.addEventListener("blur", clearDropFrame);
  dropZone?.addEventListener("drop", async (e) => {
    const handledByEditor = e.defaultPrevented;
    e.preventDefault();
    clearDropFrame();
    const stickerKey = e.dataTransfer?.getData(STICKER_MIME);
    if (stickerKey) {
      await placeSticker(stickerKey, { x: e.clientX, y: e.clientY });
      return;
    }
    if (handledByEditor && (e.target as HTMLElement).closest?.(".ProseMirror")) return;
    const extAct = e.dataTransfer?.getData("application/x-lernkern-block");
    if (extAct) {
      liveEditor?.applyAction(extAct);
      return;
    }
    // Already handled by the editor (dropped onto the text, at the drop point)
    if (e.defaultPrevented && (e.target as HTMLElement).closest?.(".ProseMirror")) return;
    const files = Array.from(e.dataTransfer?.files ?? []);
    if (files.length) await attachFiles(files, -1);
  });

  const hiddenInput = document.getElementById("hiddenFileInput") as HTMLInputElement | null;
  document.getElementById("attachFileBtn")?.addEventListener("click", () => hiddenInput?.click());
  hiddenInput?.addEventListener("change", async () => {
    const files = Array.from(hiddenInput.files ?? []);
    hiddenInput.value = "";
    if (files.length) await attachFiles(files, null);
  });

  document.getElementById("dailyNoteBtn")?.addEventListener("click", handleDailyNote);
  document.getElementById("emptyDailyBtn")?.addEventListener("click", handleDailyNote);
  document.getElementById("newNoteBtn")?.addEventListener("click", () => openNewNoteModal());
  document.getElementById("sidebarNewNoteBtn")?.addEventListener("click", () => openNewNoteModal());
  document.getElementById("emptyNewBtn")?.addEventListener("click", () => openNewNoteModal());
  document.getElementById("newFolderBtn")?.addEventListener("click", openNewFolderPrompt);
  document.getElementById("openSearchBtn")?.addEventListener("click", () => openSearchModal());
  document.getElementById("statusStorageBtn")?.addEventListener("click", openStorageModal);
  document.getElementById("openTrashBtn")?.addEventListener("click", openTrashModal);
  document.getElementById("openAttachmentsBtn")?.addEventListener("click", () => void openAttachmentsBrowser());
  document.getElementById("openVaultDirBtn")?.addEventListener("click", () => api.openVaultFolder());
  document.getElementById("historyBtn")?.addEventListener("click", openHistoryModal);

  document.getElementById("pinActiveBtn")?.addEventListener("click", async () => {
    if (!activeNote) return;
    // Pinning only touches pins.json: keep the live editor (and unsaved typing) untouched
    const pinned = await api.togglePinNote(activeNote.meta.rel_path);
    activeNote.meta.pinned = pinned;
    await refreshNotesOnly();
    renderSidebar();
    document.getElementById("pinActiveBtn")?.classList.toggle("active", pinned);
    showToast(pinned ? t("doc.pinned") : t("doc.unpinned"));
  });
  document.getElementById("deleteActiveBtn")?.addEventListener("click", () => {
    if (activeNote) trashAndSwitch(activeNote.meta.rel_path);
  });

  document.getElementById("lockNoteBtn")?.addEventListener("click", () => void lockActiveNote());
  document.getElementById("unlockNoteBtn")?.addEventListener("click", () => void unlockActiveNote());
  document.getElementById("lockTitleBtn")?.addEventListener("click", () => void toggleLockedTitle());
  document.getElementById("lockMenuBtn")?.addEventListener("click", (e) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    openContextMenu(r.left, r.bottom + 4, [
      lockState.unlocked
        ? { label: t("lockMenu.lockNow"), icon: icons.lock, action: () => void lockAllNow() }
        : { label: t("lockMenu.unlock"), icon: icons.unlock, action: () => void unlockFlow().then((ok) => { if (ok) void afterUnlock(); }) },
      { label: t("lockMenu.settings"), icon: icons.sliders, action: () => openLockSettings() },
    ]);
  });

  document.getElementById("fontDecBtn")?.addEventListener("click", () => changeFontSize(-1));
  document.getElementById("fontIncBtn")?.addEventListener("click", () => changeFontSize(1));

;

  document.querySelectorAll<HTMLElement>("[data-close]").forEach((btn) => {
    btn.addEventListener("click", () => document.getElementById(btn.dataset.close!)?.classList.remove("open"));
  });
  document.querySelectorAll<HTMLElement>(".modal-backdrop").forEach((bg) => {
    bg.addEventListener("click", (e) => { if (e.target === bg) bg.classList.remove("open"); });
  });
}

function setupSplitter(id: string, onDrag: (dx: number) => void) {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener("mousedown", (e) => {
    e.preventDefault();
    el.classList.add("dragging");
    let lastX = e.clientX;
    const move = (me: MouseEvent) => { onDrag(me.clientX - lastX); lastX = me.clientX; };
    const up = () => {
      el.classList.remove("dragging");
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  });
}

/** The click that opened a menu must not close it again when it bubbles up to document. */
let menuOpeningEvent: Event | undefined;
function openContextMenu(x: number, y: number, items: ContextAction[]) {
  menuOpeningEvent = window.event;
  const menu = document.getElementById("contextMenu")!;
  menu.innerHTML = items
    .map((item, idx) =>
      item.sep
        ? `<div class="ctx-sep"></div>`
        : item.header
        ? `<div class="ctx-header">${escapeHtml(item.label)}</div>`
        : `<div class="ctx-item ${item.danger ? "danger" : ""}" data-ctx-idx="${idx}">
            <span class="ctx-left">${item.icon ? `<span class="ctx-ico">${item.icon}</span>` : ""}${escapeHtml(item.label)}</span>
            ${item.kbd ? `<span class="kbd">${item.kbd}</span>` : ""}
          </div>`
    )
    .join("");
  menu.classList.add("open");
  // Measure the real menu size so short menus open right at the cursor and long ones stay on screen
  const w = menu.offsetWidth || 230;
  const h = menu.offsetHeight || 300;
  menu.style.left = `${Math.max(6, Math.min(x, window.innerWidth - w - 6))}px`;
  menu.style.top = `${Math.max(6, y + h > window.innerHeight - 6 ? window.innerHeight - h - 6 : y)}px`;
  menu.querySelectorAll<HTMLElement>("[data-ctx-idx]").forEach((row) => {
    row.addEventListener("click", (e) => {
      e.stopPropagation();
      menu.classList.remove("open");
      items[Number(row.dataset.ctxIdx)]?.action?.();
    });
  });
}

function showNoteContextMenu(x: number, y: number, relPath: string) {
  const note = notes.find((n) => n.rel_path === relPath);
  if (!note) return;
  openContextMenu(x, y, [
    { label: t("noteMenu.open"), action: () => openNoteByRelPath(relPath) },
    {
      label: note.pinned ? t("noteMenu.unpin") : t("noteMenu.pin"),
      action: async () => {
        const pinned = await api.togglePinNote(relPath);
        if (activeNote?.meta.rel_path === relPath) {
          activeNote.meta.pinned = pinned;
          document.getElementById("pinActiveBtn")?.classList.toggle("active", pinned);
        }
        await refreshNotesOnly();
        renderSidebar();
      },
    },
    {
      label: t("noteMenu.rename"),
      kbd: "F2",
      action: () => renameNoteFlow(relPath, note.title),
    },
    {
      label: t("noteMenu.duplicate"),
      action: async () => {
        await flushPendingSave();
        const dup = await api.duplicateNote(relPath);
        await refreshVaultData();
        await openNoteByRelPath(dup.meta.rel_path);
        showToast(t("noteMenu.duplicated"));
      },
    },
    {
      label: t("noteMenu.move"),
      action: () => showMoveMenu(x, y, relPath),
    },
    { sep: true, label: "" },
    { label: t("doc.trash"), danger: true, action: () => trashAndSwitch(relPath) },
  ]);
}

let draggedNotePath: string | null = null;

function showMoveMenu(x: number, y: number, relPath: string) {
  const current = notes.find((n) => n.rel_path === relPath)?.folder ?? relPath.split("/")[0];
  openContextMenu(x, y, [
    { header: true, label: t("noteMenu.moveWhere") },
    ...folders
      .filter((f) => f !== current)
      .map((f) => ({ label: f.replace(/_/g, " "), icon: icons.folder, action: () => moveNoteFlow(relPath, f) })),
    { sep: true, label: "" },
    {
      label: t("noteMenu.toNewFolder"),
      icon: icons.folderPlus,
      action: () => openDesktopPrompt(t("noteMenu.newFolderName"), "", (name) => moveNoteFlow(relPath, name)),
    },
  ]);
}

async function navigateHistory(dir: -1 | 1) {
  const from = dir < 0 ? navBack : navFwd;
  const to = dir < 0 ? navFwd : navBack;
  // Skip notes that were deleted or moved meanwhile
  while (from.length && !notes.some((n) => n.rel_path === from[from.length - 1])) from.pop();
  const target = from.pop();
  if (!target) return;
  if (activeNote) to.push(activeNote.meta.rel_path);
  navigatingHistory = true;
  try {
    if (workspaceView !== "document") workspaceView = "document";
    await openNoteByRelPath(target);
  } finally {
    navigatingHistory = false;
  }
}

/** Each entry: alternative key combos (each combo = keys pressed together) + description. */
type ShortcutRow = [string[][], string];
/** Every keyboard shortcut of the app, grouped; shown with F1 / Ctrl+/ and the keyboard button. */
function shortcutGroups(): [string, ShortcutRow[]][] {
  const C = t("shortcuts.keys.ctrl");
  const sp = t("shortcuts.keys.space");
  const tx = t("shortcuts.keys.text");
  return [
    [t("shortcuts.groups.general"), [
      [[[C, "K"], [C, "F"]], t("shortcuts.rows.search")],
      [[[C, "N"]], t("shortcuts.rows.newNote")],
      [[[C, "D"]], t("shortcuts.rows.daily")],
      [[[C, "S"]], t("shortcuts.rows.save")],
      [[[C, "W"]], t("shortcuts.rows.closeTab")],
      [[["F2"]], t("shortcuts.rows.rename")],
      [[["Alt", "←"], ["Alt", "→"]], t("shortcuts.rows.prevNext")],
      [[[t("shortcuts.keys.mouseBack")], [t("shortcuts.keys.mouseFwd")]], t("shortcuts.rows.prevNextMouse")],
      [[[C, "\\"], [C, "Shift", "L"]], t("shortcuts.rows.sidebar")],
      [[[C, "+"], [C, "−"], [C, "0"]], t("shortcuts.rows.fontSize")],
      [[[C, t("shortcuts.keys.wheel")]], t("shortcuts.rows.fontWheel")],
      [[["F1"], [C, "/"]], t("shortcuts.rows.thisList")],
      [[["Esc"]], t("shortcuts.rows.closeAll")],
    ]],
    [t("shortcuts.groups.insert"), [
      [[["/"]], t("shortcuts.rows.slash")],
      [[[C, "Shift", "K"]], t("shortcuts.rows.linkPick")],
      [[["[["]], t("shortcuts.rows.linkType")],
      [[[C, "V"]], t("shortcuts.rows.paste")],
      [[[C, t("shortcuts.keys.click")]], t("shortcuts.rows.openWeb")],
    ]],
    [t("shortcuts.groups.format"), [
      [[[C, "B"]], t("bubble.bold")],
      [[[C, "I"]], t("bubble.italic")],
      [[[C, "U"]], t("bubble.underline")],
      [[[C, "Shift", "S"]], t("bubble.strike")],
      [[[C, "E"]], t("bubble.code")],
      [[[C, "Shift", "H"]], t("shortcuts.rows.highlight")],
      [[[C, "Shift", "E"], [C, "Shift", "R"], [C, "Shift", "J"]], t("shortcuts.rows.align")],
      [[[C, "Z"]], t("shortcuts.rows.undo")],
      [[[C, "Y"], [C, "Shift", "Z"]], t("shortcuts.rows.redo")],
    ]],
    [t("shortcuts.groups.blocks"), [
      [[[C, "Alt", "1"], [C, "Alt", "2"], [C, "Alt", "3"]], t("shortcuts.rows.headings")],
      [[[C, "Alt", "0"]], t("shortcuts.rows.plain")],
      [[[C, "Shift", "8"]], t("shortcuts.rows.bullet")],
      [[[C, "Shift", "7"]], t("shortcuts.rows.ordered")],
      [[[C, "Shift", "9"]], t("shortcuts.rows.todo")],
      [[[C, "Shift", "B"]], t("bubble.quote")],
      [[[C, "Alt", "C"]], t("bubble.codeblock")],
      [[["Tab"], ["Shift", "Tab"]], t("shortcuts.rows.indent")],
      [[["Shift", "Enter"]], t("shortcuts.rows.softBreak")],
      [[[C, "Shift", "↑"], [C, "Shift", "↓"]], t("shortcuts.rows.moveBlock")],
    ]],
    [t("shortcuts.groups.auto"), [
      [[["#", sp], ["##", sp], ["###", sp]], t("shortcuts.rows.headings")],
      [[["-", sp], ["*", sp]], t("shortcuts.rows.bullet")],
      [[["1.", sp]], t("shortcuts.rows.ordered")],
      [[["[ ]", sp]], t("shortcuts.rows.todoBox")],
      [[[">", sp]], t("bubble.quote")],
      [[["```"]], t("bubble.codeblock")],
      [[["---"]], t("shortcuts.rows.divider")],
      [[[`**${tx}**`], [`*${tx}*`]], t("shortcuts.rows.boldItalic")],
      [[[`\`${t("shortcuts.keys.code")}\``], [`~~${tx}~~`], [`==${tx}==`]], t("shortcuts.rows.codeStrikeMark")],
    ]],
    [t("shortcuts.groups.menus"), [
      [[["↑"], ["↓"]], t("shortcuts.rows.menuMove")],
      [[["Enter"], ["Tab"]], t("shortcuts.rows.menuApply")],
      [[["Esc"]], t("shortcuts.rows.menuClose")],
    ]],
    [t("shortcuts.groups.pageItems"), [
      [[[t("shortcuts.keys.dblclick")]], t("shortcuts.rows.editText")],
      [[["Esc"], [C, "Enter"]], t("shortcuts.rows.finishEdit")],
      [[["←"], ["→"], ["↑"], ["↓"]], t("shortcuts.rows.nudge1")],
      [[["Shift", t("shortcuts.keys.arrow")]], t("shortcuts.rows.nudge10")],
      [[["Shift", t("shortcuts.keys.rotating")]], t("shortcuts.rows.rotate15")],
      [[["Delete"], ["Backspace"]], t("shortcuts.rows.deleteItem")],
      [[["Esc"]], t("shortcuts.rows.deselect")],
    ]],
    [t("shortcuts.groups.fields"), [
      [[["Enter"]], t("shortcuts.rows.saveField")],
      [[["Shift", "Enter"]], t("shortcuts.rows.taskBreak")],
    ]],
  ];
}

function openShortcutsModal() {
  document.getElementById("shortcutsModal")?.remove();
  const modal = document.createElement("div");
  modal.className = "modal-backdrop open";
  modal.id = "shortcutsModal";
  const row = ([alts, d]: ShortcutRow) =>
    `<div class="sc-row" data-sc-text="${escapeHtml((d + " " + alts.flat().join(" ")).toLocaleLowerCase("tr"))}"><span class="sc-desc">${escapeHtml(d)}</span><span class="sc-keys">${alts
      .map((combo) => `<span class="sc-combo">${combo.map((k) => `<kbd>${escapeHtml(k)}</kbd>`).join("")}</span>`)
      .join(`<span class="sc-or">${t("shortcuts.or")}</span>`)}</span></div>`;
  modal.innerHTML = `
    <div class="modal-box shortcuts-box">
      <div class="modal-header"><span>${t("shortcuts.title")}</span><button class="btn" data-close-sc>${t("common.close")}</button></div>
      <div class="sc-search">${icons.search}<input type="text" placeholder="${t("shortcuts.search")}" spellcheck="false" /></div>
      <div class="modal-body shortcuts-grid">
        ${shortcutGroups().map(([title, rows]) => `<section class="sc-group"><div class="sc-group-title">${escapeHtml(title)}</div>${rows.map(row).join("")}</section>`).join("")}
        <div class="sc-empty" hidden>${t("shortcuts.none")}</div>
      </div>
    </div>`;
  document.body.appendChild(modal);
  const close = () => modal.remove();
  modal.addEventListener("mousedown", (e) => { if (e.target === modal) close(); });
  modal.querySelector("[data-close-sc]")?.addEventListener("click", close);
  const input = modal.querySelector<HTMLInputElement>(".sc-search input")!;
  input.addEventListener("input", () => {
    const q = input.value.trim().toLocaleLowerCase("tr").replace(/\+/g, " ");
    let any = false;
    modal.querySelectorAll<HTMLElement>(".sc-group").forEach((g) => {
      let shown = 0;
      g.querySelectorAll<HTMLElement>(".sc-row").forEach((r) => {
        const ok = !q || q.split(/\s+/).every((w) => r.dataset.scText!.includes(w));
        r.hidden = !ok;
        if (ok) shown++;
      });
      g.hidden = shown === 0;
      any ||= shown > 0;
    });
    modal.querySelector<HTMLElement>(".sc-empty")!.hidden = any;
  });
  input.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape") close();
  });
  setTimeout(() => input.focus(), 0);
}

/**
 * A note (or a folder of notes) got a new path: the open tabs and the back/forward history follow it.
 * Before, renaming left the history on the old path, and "back" then skipped the renamed note.
 */
function remapNotePaths(remap: (p: string) => string) {
  openTabs = openTabs.map(remap);
  navBack = navBack.map(remap);
  navFwd = navFwd.map(remap);
}

/** Moves a note into another folder, keeping open tabs and the active note pointing at the new path. */
async function moveNoteFlow(relPath: string, targetFolder: string) {
  const note = notes.find((n) => n.rel_path === relPath);
  if (note && note.folder === targetFolder) return;
  try {
    await flushPendingSave();
    const moved = await api.moveNote(relPath, targetFolder);
    const newPath = moved.meta.rel_path;
    remapNotePaths((p) => (p === relPath ? newPath : p));
    if (activeNote?.meta.rel_path === relPath) activeNote = moved;
    collapsedFolders.delete(moved.meta.folder);
    await refreshVaultData();
    showToast(t("noteMenu.moved", { folder: moved.meta.folder.replace(/_/g, " ") }));
    renderApp();
  } catch (err) {
    showToast(t("noteMenu.moveFailed", { err: String(err) }));
  }
}

function showFolderContextMenu(x: number, y: number, folder: string) {
  const count = notes.filter((n) => n.folder === folder).length;
  openContextMenu(x, y, [
    { label: t("folderMenu.newNote"), icon: icons.plus, action: () => openNewNoteModal(folder) },
    { label: t("folderMenu.newFolder"), icon: icons.folder, action: openNewFolderPrompt },
    { label: t("folderMenu.rename"), icon: icons.edit, action: () => renameFolderFlow(folder) },
    { sep: true, label: "" },
    { label: t("folderMenu.delete"), icon: icons.trash, danger: true, action: () => deleteFolderFlow(folder, count) },
  ]);
}

function renameFolderFlow(folder: string) {
  openDesktopPrompt(t("folderMenu.renamePrompt"), folder.replace(/_/g, " "), async (name) => {
    try {
      await flushPendingSave();
      const before = new Set(folders);
      const list = await api.renameFolder(folder, name);
      const newName = list.find((f) => !before.has(f)) || folder;
      const remap = (p: string) => (p.startsWith(folder + "/") ? newName + p.slice(folder.length) : p);
      remapNotePaths(remap);
      if (activeNote && activeNote.meta.folder === folder) activeNote = await api.readNote(remap(activeNote.meta.rel_path));
      await refreshVaultData();
      showToast(t("folderMenu.renamed"));
      renderApp();
    } catch (err) {
      showToast(t("app.renameFailed", { err: String(err) }));
    }
  });
}

function deleteFolderFlow(folder: string, count: number) {
  openDesktopConfirm({
    title: t("folderMenu.deleteTitle", { name: folder.replace(/_/g, " ") }),
    message: count
      ? tn("folderMenu.deleteWithNotes", count)
      : t("folderMenu.deleteEmpty"),
    confirmLabel: count ? tn("folderMenu.deleteAll", count) : t("folderMenu.delete"),
    danger: true,
    onConfirm: async () => {
      const inFolder = (p: string) => p.startsWith(folder + "/");
      if (activeNote && inFolder(activeNote.meta.rel_path)) cancelPendingSave();
      else await flushPendingSave();
      try {
        const n = await api.deleteFolder(folder);
        openTabs = openTabs.filter((p) => !inFolder(p));
        if (activeNote && inFolder(activeNote.meta.rel_path)) activeNote = null;
        collapsedFolders.delete(folder);
        await refreshVaultData();
        if (!activeNote && openTabs.length) activeNote = await api.readNote(openTabs[openTabs.length - 1]);
        showToast(n ? tn("folderMenu.deletedWithNotes", n) : t("folderMenu.deleted"));
        renderApp();
      } catch (err) {
        showToast(t("folderMenu.deleteFailed", { err: String(err) }));
      }
    },
  });
}

function renameNoteFlow(relPath: string, currentTitle: string) {
  openDesktopPrompt(t("noteMenu.renamePrompt"), currentTitle, async (val) => {
    try {
      await flushPendingSave();
      const renamed = await api.renameNote(relPath, val);
      remapNotePaths((p) => (p === relPath ? renamed.meta.rel_path : p));
      await refreshVaultData();
      if (activeNote) {
        // other notes' [[links]] were rewritten on disk too; reload whichever note is open
        activeNote = activeNote.meta.rel_path === relPath ? renamed : await api.readNote(activeNote.meta.rel_path);
      }
      showToast(t("noteMenu.renamed"));
      renderApp();
    } catch (err) {
      showToast(t("app.renameFailed", { err: String(err) }));
    }
  });
}

/* ---------------- locked notes ---------------- */

let lockingNow = false;

/** Locks every locked note again: the key is forgotten, open locked notes show the lock screen. */
async function lockAllNow(quiet = false) {
  if (lockingNow || !lockState.unlocked) return;
  lockingNow = true;
  try {
    await flushPendingSave(); // a locked note can only be saved while unlocked
    await api.lockNow();
    lockState.unlocked = false;
    clearAttachmentCache(); // decrypted pictures must not stay in memory
    await refreshVaultData();
    if (activeNote?.meta.locked) activeNote = await api.readNote(activeNote.meta.rel_path);
    renderApp();
    if (!quiet) showToast(t("lockMenu.lockedAll"));
  } catch (err) {
    showToast(t("lockMenu.lockFailed", { err: String(err) }));
  } finally {
    lockingNow = false;
  }
}

/** After the password: real titles in the list, and the open locked note becomes readable. */
async function afterUnlock() {
  await refreshLockStatus();
  await refreshVaultData();
  if (activeNote?.meta.locked) activeNote = await api.readNote(activeNote.meta.rel_path);
  renderApp();
  showToast(t("lockMenu.unlockedAll"));
}

async function lockActiveNote() {
  if (!activeNote) return;
  const rel = activeNote.meta.rel_path;
  const title = activeNote.meta.title;
  if (!(await ensureUnlocked())) return;
  const showTitle = await lockNoteFlow(title);
  if (showTitle === null) return;
  try {
    await flushPendingSave();
    const locked = await api.lockNote(rel, showTitle);
    await flushStats(rel);
    await api.deleteStatLog(rel).catch(() => undefined); // its edit history would give the text away
    if (activeNote?.meta.rel_path === rel) activeNote = locked;
    await refreshVaultData();
    renderApp();
    showToast(t("lockMenu.noteLocked"));
  } catch (err) {
    showToast(t("lockMenu.lockFailed", { err: String(err) }));
  }
}

async function unlockActiveNote() {
  if (!activeNote?.meta.locked) return;
  const rel = activeNote.meta.rel_path;
  if (!lockState.unlocked && !(await unlockFlow())) return;
  openDesktopConfirm({
    title: t("doc.unlock"),
    message: t("lockMenu.unlockText"),
    confirmLabel: t("doc.unlock"),
    onConfirm: async () => {
      try {
        await flushPendingSave();
        const open = await api.unlockNote(rel);
        if (activeNote?.meta.rel_path === rel) activeNote = open;
        await refreshVaultData();
        renderApp();
        showToast(t("lockMenu.unlocked"));
      } catch (err) {
        showToast(t("lockMenu.unlockFailed", { err: String(err) }));
      }
    },
  });
}

async function toggleLockedTitle() {
  if (!activeNote?.meta.locked) return;
  const rel = activeNote.meta.rel_path;
  if (!lockState.unlocked && !(await unlockFlow())) return;
  try {
    await flushPendingSave();
    const d = await api.lockNote(rel, !activeNote.meta.title_shown);
    if (activeNote?.meta.rel_path === rel) activeNote = d;
    await refreshVaultData();
    renderApp();
    showToast(d.meta.title_shown ? t("lockMenu.titleShown") : t("lockMenu.titleHidden"));
  } catch (err) {
    showToast(t("app.changeFailed", { err: String(err) }));
  }
}

function openLockSettings() {
  lockSettingsFlow({
    lockNow: () => void lockAllNow(),
    onChange: () => void refreshLockStatus().then(() => renderApp()),
  });
}

async function trashAndSwitch(relPath: string) {
  if (activeNote?.meta.rel_path === relPath) cancelPendingSave();
  else await flushPendingSave();
  try {
    await api.trashNote(relPath);
  } catch (err) {
    showToast(t("app.deleteFailed", { err: String(err) }));
    return;
  }
  openTabs = openTabs.filter((p) => p !== relPath);
  await refreshVaultData();
  if (activeNote?.meta.rel_path === relPath) {
    const next = openTabs[openTabs.length - 1] || notes[0]?.rel_path;
    if (next && !openTabs.includes(next)) openTabs.push(next);
    activeNote = next ? await api.readNote(next) : null;
  }
  showToast(t("app.trashed"));
  renderApp();
}

const IMAGE_EXT = /.(png|jpe?g|jfif|webp|gif|svg|bmp|avif|ico)$/i;
const isImageFile = (f: File) => f.type.startsWith("image/") || IMAGE_EXT.test(f.name);

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error(t("edm.readFailed")));
    reader.readAsDataURL(file);
  });
}

/** Pasted screenshots are all called "image.png": give them a readable, unique-ish name. */
function attachmentName(file: File): string {
  if (file.name && file.name !== "image.png") return file.name;
  const ext = (file.type.split("/")[1] || "png").replace("jpeg", "jpg").replace("svg+xml", "svg");
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `ekran-goruntusu-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.${ext}`;
}

/**
 * Saves files to the vault's Ekler folder and inserts them into the note: images as resizable
 * image blocks, other files as a clickable 📎 link. pos = drop position (null: at the caret,
 * -1: end of the note). Several files keep their order.
 */
async function attachFiles(files: File[], pos: number | null = null) {
  if (!activeNote || !liveEditor || !files.length) return;
  let at: number | null = pos === -1 ? liveEditor.editor.state.doc.content.size : pos;
  let added = 0;
  const failed: string[] = [];
  for (const file of files) {
    if (file.size > 50 * 1024 * 1024) {
      failed.push(`${file.name} (${t("files.tooBig")})`);
      continue;
    }
    if (file.size === 0 && !file.type) {
      failed.push(`${file.name} (${t("files.emptyOrFolder")})`);
      continue;
    }
    try {
      const name = attachmentName(file);
      const dataUrl = await readFileAsDataUrl(file);
      if (!liveEditor) return;
      if (isImageFile(file)) {
        // saveImageAsRef also caches the data URL, so the image shows instantly
        const ref = await saveImageAsRef(name, dataUrl);
        at = liveEditor.insertImageAt(ref, at, name.replace(/.[^.]+$/, ""));
      } else {
        const savedName = await api.saveAttachment(name, dataUrl);
        at = liveEditor.insertAttachmentLinkAt(savedName, name, at);
      }
      added++;
    } catch (err) {
      failed.push(`${file.name} (${err})`);
    }
  }
  if (added) showToast(added === 1 ? t("files.addedOne", { name: files[0].name || t("files.image") }) : tn("files.addedMany", added));
  if (failed.length) showToast(t("files.failed", { list: failed.join(", ") }));
}

/** Fixed page width the note is laid out at for the PDF; scaled to fit the A4 width. */
const PDF_PAGE_W = 820;
const A4_PRINTABLE_W = (8.27 - 0.6) * 96;
let exportingPdf = false;

/** "PDF olarak dışa aktar": the note exactly as it looks, cover, pattern, blocks and stickers included. */
async function exportActivePdf() {
  if (!activeNote || !liveEditor || workspaceView !== "document" || exportingPdf) return;
  exportingPdf = true;
  await flushPendingSave();
  const title = activeNote.meta.title;
  // no caret, selection or open menus in the picture
  liveEditor.editor.commands.blur();
  window.getSelection()?.removeAllRanges();
  document.querySelectorAll(".open").forEach((el) => {
    if (el.matches(".doc-more-menu, .bubble-menu, .slash-menu, .context-menu")) el.classList.remove("open");
  });
  const curtain = document.createElement("div");
  curtain.className = "lk-print-curtain";
  curtain.innerHTML = `<div><i></i>${t("doc.pdfPreparing")}</div>`;
  document.body.appendChild(curtain);
  const html = document.documentElement;
  html.classList.add("lk-printing");
  try {
    // let stickers follow the new column width and pictures finish loading
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    window.dispatchEvent(new Event("resize"));
    const sheet = document.getElementById("pageLayer");
    const imgs = sheet ? [...sheet.querySelectorAll("img")] : [];
    await Promise.all(
      imgs.map((img) =>
        img.complete
          ? null
          : new Promise((r) => {
              img.addEventListener("load", r, { once: true });
              img.addEventListener("error", r, { once: true });
              window.setTimeout(r, 4000);
            })
      )
    );
    await new Promise((r) => window.setTimeout(r, 120));
    const saved = await api.exportPdf(title, Math.min(1, A4_PRINTABLE_W / PDF_PAGE_W));
    if (saved) showToast(t("doc.pdfSaved", { path: saved }));
  } catch (err) {
    showToast(t("doc.pdfFailed", { err: String(err) }));
  } finally {
    html.classList.remove("lk-printing");
    curtain.remove();
    window.dispatchEvent(new Event("resize"));
    exportingPdf = false;
  }
}

/** The Ekler panel: every saved file, put back into the open note or its library with one click. */
async function openAttachmentsBrowser() {
  await flushPendingSave(); // the panel shows where files are used: count the latest text too
  const editable = !!(activeNote && liveEditor && workspaceView === "document");
  await openAttachmentsPanel({
    showToast,
    noteTitle: editable ? activeNote!.meta.title : null,
    titleOf: (rel) => notes.find((n) => n.rel_path === rel)?.title || rel.replace(/^.*\//, "").replace(/\.md$/, ""),
    insertIntoNote: (list) => {
      if (!liveEditor) return;
      let at: number | null = null;
      for (const a of list) {
        const label = a.name.replace(/^\d{8}_\d{6}_/, "");
        at = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i.test(a.name)
          ? liveEditor.insertImageAt(`attachment://${a.name}`, at, label.replace(/\.[^.]+$/, ""))
          : liveEditor.insertAttachmentLinkAt(a.name, label, at);
      }
    },
    addToLibrary: (items) => {
      liveEditor?.addToLibrary(items);
    },
  });
}

let dailyBusy = false;
async function handleDailyNote() {
  if (dailyBusy) return; // Ctrl+D held down or clicked twice while the page is built
  dailyBusy = true;
  try {
    await flushPendingSave();
    // a new day: build the page (open tasks of the last daily note, dates of the other notes)
    const daily = await dailyMod.get().catch(() => null);
    const fresh = !!daily && !notes.some((n) => n.rel_path === daily.dailyRelPath());
    const body = fresh && daily ? await daily.prepareDailyNote(notes, (rel) => api.readNote(rel)).catch(() => undefined) : undefined;
    await openDaily(body);
  } finally {
    dailyBusy = false;
  }
}
async function openDaily(body?: string) {
  const daily = await api.openDailyNote(body);
  await refreshVaultData();
  await openNoteByRelPath(daily.meta.rel_path);
}

function openNewNoteModal(defaultFolder?: string) {
  const box = document.getElementById("newNoteBox");
  if (!box) return;
  openModal("newNoteModal");
  void pickerMod.get().then(
    (m) => {
      if (box.isConnected) m.mountTemplatePicker(box, folders, defaultFolder, (r) => void createNoteFromTemplate(r), closeAllModals);
    },
    () => showToast(t("app.loadFailed"))
  );
}

/** Creates the note, writes the template page and its design, then opens it. */
async function createNoteFromTemplate({ template, folder, title }: PickerResult) {
  try {
    await flushPendingSave();
    if (!folders.includes(folder)) await api.createFolder(folder);
    const created = await api.createNote(folder, title, template.id === "empty" ? "empty" : "template");
    const rel = created.meta.rel_path;
    if (template.id !== "empty") await api.saveNote(rel, (await templatesMod.get()).renderTemplate(template, created.meta.title || title));
    else await api.saveNote(rel, `# ${created.meta.title || title}

`);
    if (template.design && (template.design.cover || template.design.pattern)) {
      await api.saveNoteDesign(rel, JSON.stringify({ cover: template.design.cover || "none", icon: "", items: [], pattern: template.design.pattern || "none" }));
    }
    (await pickerMod.get()).rememberTemplate(template.id);
    await refreshVaultData();
    closeAllModals();
    await openNoteByRelPath(rel);
    if (template.id !== "empty") showToast(t("app.templateReady", { name: template.name }));
  } catch (err) {
    showToast(t("app.createFailed", { err: String(err) }));
  }
}

function openNewFolderPrompt() {
  openDesktopPrompt(t("sidebar.newFolderPrompt"), "", async (name) => {
    await api.createFolder(name);
    await refreshVaultData();
    showToast(t("sidebar.folderCreated", { name }));
    renderApp();
  });
}

function openModal(id: string) { document.getElementById(id)?.classList.add("open"); }
function closeAllModals() { document.querySelectorAll(".modal-backdrop").forEach((m) => m.classList.remove("open")); }

let searchSeq = 0;
async function openSearchModal(initialQuery = "") {
  const modal = document.getElementById("searchModal");
  if (modal?.classList.contains("open")) {
    modal.classList.remove("open");
    return;
  }
  openModal("searchModal");
  const input = document.getElementById("searchInput") as HTMLInputElement;
  input.value = initialQuery;
  let selIdx = 0;
  let debounce: number | undefined;
  const box = document.getElementById("searchResults")!;
  const highlight = () => {
    const rows = Array.from(box.querySelectorAll<HTMLElement>("[data-hit]"));
    rows.forEach((r, i) => r.classList.toggle("active", i === selIdx));
    rows[selIdx]?.scrollIntoView({ block: "nearest" });
  };
  const run = async () => {
    const seq = ++searchSeq;
    const res = await api.searchNotes(input.value);
    if (seq !== searchSeq) return; // a newer query already finished
    selIdx = 0;
    const mark = (text: string, words: string[]) => markWords(text, words, escapeHtml);
    box.innerHTML =
      `<div class="cmd-meta">${tn("search.meta", res.hits.length, { ms: res.elapsed_ms })}</div>` +
      (res.hits.length
        ? res.hits
            .map((h) => {
              const words = h.words || [];
              // tags only when one of them matched
              const tags = (h.tags || []).filter((tag) => wordsOf(tag).some((w) => words.includes(w))).slice(0, 4);
              return `<div class="cmd-item" data-hit="${escapeHtml(h.rel_path)}">
            <div class="cmd-item-main"><span class="cmd-item-title">${mark(h.title, words)}</span>${h.snippet ? `<span class="cmd-item-snippet">${mark(h.snippet, words)}</span>` : ""}${tags.length ? `<span class="cmd-item-tags">${tags.map((tag) => `<span class="cmd-item-tag">${mark(tag, words)}</span>`).join("")}</span>` : ""}</div>
            <span class="kbd">${escapeHtml(h.category)}</span>
          </div>`;
            })
            .join("")
        : `<div class="cmd-empty">${t("search.empty")}</div>`);
    box.querySelectorAll<HTMLElement>("[data-hit]").forEach((row) => {
      row.addEventListener("click", () => { closeAllModals(); openNoteByRelPath(row.dataset.hit!); });
    });
    highlight();
  };
  input.oninput = () => {
    window.clearTimeout(debounce);
    debounce = window.setTimeout(run, 120);
  };
  input.onkeydown = (e) => {
    const rows = box.querySelectorAll<HTMLElement>("[data-hit]");
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!rows.length) return;
      selIdx = (selIdx + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length;
      highlight();
    } else if (e.key === "Enter") {
      e.preventDefault();
      const row = rows[selIdx];
      if (row) {
        closeAllModals();
        openNoteByRelPath(row.dataset.hit!);
      }
    }
  };
  await run();
  setTimeout(() => input.focus(), 40);
}

async function openHistoryModal() {
  if (!activeNote) return;
  await flushPendingSave();
  openModal("historyModal");
  const list = await api.listHistory(activeNote.meta.rel_path);
  const box = document.getElementById("historyList")!;
  box.innerHTML = list.length
    ? list
        .map(
          (s) => `<div class="setting-card setting-row">
            <div><strong>${escapeHtml(s.created_at)}</strong><div style="font-size:11px; color:var(--text-muted);">${formatBytes(s.size_bytes)}</div></div>
            <button class="btn" data-snap="${escapeHtml(s.name)}">${t("history.restore")}</button>
          </div>`
        )
        .join("")
    : `<div style="color:var(--text-muted);">${t("history.empty")}</div>`;

  box.querySelectorAll<HTMLElement>("[data-snap]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!activeNote) return;
      cancelPendingSave();
      activeNote = await api.restoreVersion(activeNote.meta.rel_path, btn.dataset.snap!);
      await refreshVaultData();
      closeAllModals();
      showToast(t("history.restored"));
      renderApp();
    });
  });
}

/** Two-step confirmation for irreversible actions: first click arms the button, second click runs it. */
function armConfirm(btn: HTMLElement, run: () => void) {
  if (btn.dataset.armed === "1") {
    btn.dataset.armed = "";
    run();
    return;
  }
  const original = btn.textContent;
  btn.dataset.armed = "1";
  btn.textContent = t("app.sure");
  btn.classList.add("armed");
  window.setTimeout(() => {
    btn.dataset.armed = "";
    btn.textContent = original;
    btn.classList.remove("armed");
  }, 3000);
}

/**
 * Deletes trash items for good. When some attachments are used by nothing but these notes,
 * asks whether they should go too (they would only be left over in Ekler).
 */
async function deleteTrashWithAttachments(names: string[] | undefined, del: () => Promise<void>, doneMsg: string) {
  let left: { names: string[]; bytes: number } = { names: [], bytes: 0 };
  try {
    left = await api.trashAttachments(names);
  } catch {
    /* the question is a bonus: deleting still works */
  }
  const run = async (withAttachments: boolean) => {
    try {
      await del();
      let freed = 0;
      if (withAttachments && left.names.length) {
        freed = await api.cleanupStorageSelected({ attachments: left.names, dead_sidecars: false, old_versions: false });
      }
      showToast(freed ? `${doneMsg} · ${tn("trash.attachmentsDeleted", left.names.length, { size: formatBytes(freed) })}` : doneMsg);
    } catch (err) {
      showToast(t("app.deleteFailed", { err: String(err) }));
    }
  };
  if (!left.names.length) return run(false);
  const shown = left.names.slice(0, 4).map((n) => n.replace(/^\d{8}_\d{6}_/, "")).join(", ");
  const more = left.names.length > 4 ? tn("trash.andMore", left.names.length - 4) : "";
  openDesktopConfirm({
    title: t("trash.attachTitle"),
    message: tn("trash.attachText", left.names.length, { size: formatBytes(left.bytes), list: `${shown}${more}` }),
    confirmLabel: t("trash.attachDelete"),
    danger: true,
    altLabel: t("trash.notesOnly"),
    onConfirm: () => run(true),
    onAlt: () => run(false),
  });
}

async function openTrashModal() {
  trashItems = await api.listTrash();
  openModal("trashModal");
  const titleEl = document.getElementById("trashModalTitle");
  if (titleEl) titleEl.textContent = t("trash.title", { n: trashItems.length });
  const badge = document.getElementById("trashCountBadge");
  if (badge) badge.textContent = String(trashItems.length);
  const box = document.getElementById("trashList")!;
  box.innerHTML = trashItems.length
    ? trashItems
        .map(
          (it) => `<div class="setting-card setting-row">
            <div><strong>${escapeHtml(it.title)}</strong><div style="font-size:11px; color:var(--text-muted);">${escapeHtml(it.original_rel_path)} • ${escapeHtml(it.deleted_at)}</div></div>
            <div style="display:flex; gap:6px;">
              <button class="btn" data-restore-trash="${escapeHtml(it.trash_name)}">${t("history.restore")}</button>
              <button class="btn btn-danger" data-kill-trash="${escapeHtml(it.trash_name)}">${t("trash.deleteForever")}</button>
            </div>
          </div>`
        )
        .join("")
    : `<div style="color:var(--text-muted);">${t("trash.empty")}</div>`;

  const emptyBtn = document.getElementById("emptyTrashBtn");
  if (emptyBtn) {
    (emptyBtn as HTMLButtonElement).disabled = trashItems.length === 0;
    // onclick (not addEventListener) so reopening the modal never stacks duplicate handlers
    emptyBtn.onclick = () =>
      armConfirm(emptyBtn, () =>
        deleteTrashWithAttachments(undefined, async () => {
          await api.emptyTrash();
          await refreshVaultData();
          renderSidebar();
          await openTrashModal();
        }, t("trash.emptied"))
      );
  }
  box.querySelectorAll<HTMLElement>("[data-restore-trash]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        const restored = await api.restoreFromTrash(btn.dataset.restoreTrash!);
        await refreshVaultData();
        closeAllModals();
        await openNoteByRelPath(restored.meta.rel_path);
        renderSidebar();
        showToast(t("trash.restored"));
      } catch (err) {
        showToast(t("trash.restoreFailed", { err: String(err) }));
      }
    });
  });
  box.querySelectorAll<HTMLElement>("[data-kill-trash]").forEach((btn) => {
    btn.addEventListener("click", () =>
      armConfirm(btn, () =>
        deleteTrashWithAttachments([btn.dataset.killTrash!], async () => {
          await api.deleteTrashPermanently(btn.dataset.killTrash!);
          await refreshVaultData();
          renderSidebar();
          await openTrashModal();
        }, t("trash.deleted"))
      )
    );
  });
}

async function openStorageModal() {
  openModal("storageModal");
  const body = document.getElementById("storageModalBody")!;
  await (await storageViewMod.get()).mountStorageView(body, {
    notes,
    showToast,
    openNote: (rel) => {
      closeAllModals();
      void openNoteByRelPath(rel);
    },
    flush: async () => {
      await flushPendingSave();
      await flushStats();
    },
    emptyTrash: async () => {
      await api.emptyTrash();
      trashItems = await api.listTrash();
      showToast(t("trash.emptiedShort"));
    },
    onChanged: (st) => {
      storageSeq++; // a measurement still on its way is older than this one
      showStorageStats(st);
    },
    restoreBackup: async (name) => {
      try {
        await flushPendingSave();
        await api.restoreBackup(name);
        openTabs = [];
        activeNote = null;
        await refreshVaultData();
        closeAllModals();
        if (notes.length > 0) await openNoteByRelPath(notes[0].rel_path);
        else renderApp();
        showToast(t("storage.restored"));
      } catch (err) {
        showToast(t("storage.restoreFailed", { err: String(err) }));
      }
    },
  });
}

/** Remembers open tabs + active note between launches (like Notion reopening the last page). */
function persistSession() {
  // the first frame at start-up has no tabs yet: writing it would forget the last session
  if (booting) return;
  try {
    localStorage.setItem("lernkern_session", JSON.stringify({ tabs: openTabs, active: activeNote?.meta.rel_path || null }));
  } catch { /* ignore */ }
}

function changeFontSize(delta: number) {
  editorFontSize = delta === 0 ? 16 : Math.max(11, Math.min(24, editorFontSize + delta));
  try { localStorage.setItem("lernkern_font_size", String(editorFontSize)); } catch { /* ignore */ }
  savePreferences({ fontSize: editorFontSize });
  const scroller = document.getElementById("editorDropZone");
  if (scroller) scroller.style.fontSize = `${editorFontSize}px`;
  const val = document.getElementById("fontSizeVal");
  if (val) val.textContent = `${editorFontSize}px`;
}

// Desktop-app feel: no browser context menu (Back / Refresh / Print…) outside text fields
document.addEventListener("contextmenu", (e) => {
  const t = e.target as HTMLElement;
  if (!t.closest(".ProseMirror, input, textarea")) e.preventDefault();
});

// Ctrl + mouse wheel scales the note text instead of zooming the whole window like a web page
document.addEventListener(
  "wheel",
  (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    changeFontSize(e.deltaY < 0 ? 1 : -1);
  },
  { passive: false }
);
// Clicking anywhere outside closes the block menu and the note-link menu
document.addEventListener("mousedown", (e) => {
  const t = e.target as HTMLElement;
  const menu = document.getElementById("slashMenu");
  if (menu?.classList.contains("open") && !menu.contains(t) && !t.closest?.(".block-plus-btn")) closeSlashMenu();
  const wiki = document.getElementById("wikiMenu");
  if (wiki?.classList.contains("open") && !wiki.contains(t)) closeWikiMenu();
});

document.addEventListener("click", (e) => {
  if (e === menuOpeningEvent) return;
  document.getElementById("contextMenu")?.classList.remove("open");
  document.getElementById("docMoreMenu")?.classList.remove("open");
  document.querySelectorAll(".dk-select-menu.open").forEach((m) => m.classList.remove("open"));
  document.querySelectorAll(".tb-drop-menu.open").forEach((m) => m.classList.remove("open"));
  document.getElementById("bubbleTurnMenu")?.classList.remove("open");
  document.getElementById("bubbleColorMenu")?.classList.remove("open");
});

// Mouse side buttons: back / forward between notes
window.addEventListener("mouseup", (e) => {
  if (e.button === 3 || e.button === 4) {
    e.preventDefault();
    navigateHistory(e.button === 3 ? -1 : 1);
  }
});

document.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  // Swallow browser accelerators (reload, print, page find, view source, caret browsing…)
  if (e.key === "F5" || e.key === "F3" || e.key === "F7" || (e.ctrlKey && ["r", "p", "g", "u", "j", "h", "o"].includes(key))) {
    e.preventDefault();
    return;
  }
  if (e.ctrlKey && !e.altKey && (key === "+" || key === "=" || key === "-" || key === "0" || e.code === "NumpadAdd" || e.code === "NumpadSubtract")) {
    e.preventDefault();
    changeFontSize(key === "-" || e.code === "NumpadSubtract" ? -1 : key === "0" ? 0 : 1);
    return;
  }
  if (e.ctrlKey && key === "f") { e.preventDefault(); openSearchModal(); return; }
  if (e.altKey && !e.ctrlKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
    e.preventDefault();
    navigateHistory(e.key === "ArrowLeft" ? -1 : 1);
    return;
  }
  if (e.ctrlKey && e.shiftKey && (e.key === "ArrowUp" || e.key === "ArrowDown") && liveEditor && (e.target as HTMLElement).closest?.(".ProseMirror")) {
    e.preventDefault();
    liveEditor.moveCaretBlock(e.key === "ArrowUp" ? -1 : 1);
    return;
  }
  if (e.key === "F1" || (e.ctrlKey && !e.shiftKey && !e.altKey && key === "/")) { e.preventDefault(); openShortcutsModal(); return; }
  if (e.ctrlKey && e.shiftKey && !e.altKey && e.code === "KeyK" && liveEditor && workspaceView === "document") {
    e.preventDefault();
    openNotePicker();
    return;
  }
  if (e.ctrlKey && e.shiftKey && !e.altKey && e.code === "KeyL") { e.preventDefault(); showSidebar = !showSidebar; applyPanelVisibility(); return; }
  if (e.ctrlKey && key === "k") { e.preventDefault(); openSearchModal(); }
  else if (e.ctrlKey && key === "n") { e.preventDefault(); openNewNoteModal(); }
  else if (e.ctrlKey && key === "d") { e.preventDefault(); handleDailyNote(); }
  else if (e.ctrlKey && key === "s") { e.preventDefault(); flushPendingSave(); }
  else if (e.ctrlKey && e.key === "\\") { e.preventDefault(); showSidebar = !showSidebar; applyPanelVisibility(); }
  else if (e.ctrlKey && key === "w" && activeNote) { e.preventDefault(); closeTab(activeNote.meta.rel_path); }
  else if (e.key === "F2" && activeNote) {
    e.preventDefault();
    renameNoteFlow(activeNote.meta.rel_path, activeNote.meta.title);
  } else if (e.key === "Escape") {
    closeAllModals();
    closeWikiMenu();
    document.getElementById("shortcutsModal")?.remove();
    closeColorStudioPopover();
    document.getElementById("contextMenu")?.classList.remove("open");
    closeSlashMenu();
    document.getElementById("bubbleTurnMenu")?.classList.remove("open");
    document.getElementById("bubbleColorMenu")?.classList.remove("open");
    document.querySelectorAll(".dk-select-menu.open").forEach((m) => m.classList.remove("open"));
    document.querySelectorAll(".tb-drop-menu.open").forEach((m) => m.classList.remove("open"));
  }
});

/** Hooks the guided tour uses to open its practice note and the settings menu. */
let tourReady = false;
function setupTour(saved: unknown) {
  tourReady = true;
  initTour(
    {
      save: (tour) => void savePreferences({ tour }),
      openPracticeNote: async () => {
        try {
          await flushPendingSave();
          const title = t("tour.practice.title");
          const folder = folders.includes("Gunluk_Yasam") ? "Gunluk_Yasam" : folders[0] || "Gunluk_Yasam";
          const d = await api.createNote(folder, title);
          // fill only a fresh note (just its heading): never write over what someone wrote in it
          if (d.content.trim() === `# ${title}` || !d.content.trim()) {
            const body = [`# ${title}`, "", t("tour.practice.p1"), "", t("tour.practice.p2"), "", `- [ ] ${t("tour.practice.task")}`, "", ""].join("\n");
            await api.saveNote(d.meta.rel_path, body);
          }
          await refreshVaultData();
          if (activeNote?.meta.rel_path === d.meta.rel_path) activeNote = null; // reopen with the new text
          await openNoteByRelPath(d.meta.rel_path);
          return d.meta.rel_path;
        } catch {
          return null;
        }
      },
      trashPracticeNote: (rel) => trashAndSwitch(rel),
      activeRel: () => (workspaceView === "document" && liveEditor ? activeNote?.meta.rel_path ?? null : null),
      focusNewLine: () => {
        const ed = liveEditor?.editor;
        if (!ed) return;
        const last = ed.state.doc.lastChild;
        if (last && last.type.name === "paragraph" && last.content.size === 0) ed.commands.focus("end");
        else ed.chain().insertContentAt(ed.state.doc.content.size, { type: "paragraph" }).focus("end").run();
      },
      openSettings: openSettingsMenu,
      closeSettings: closeSettingsMenu,
      toast: showToast,
    },
    saved
  );
}

/** The main window starts hidden (no white flash) and is shown once the frame is drawn; the
 * backend shows it anyway after a few seconds, so a failure here never leaves it invisible. */
function revealWindow() {
  if (!isTauri()) return;
  try {
    void getCurrentWindow().show().catch(() => undefined);
  } catch {
    /* the backend shows it */
  }
}

async function init() {
  performance.mark("lk:init");
  // the notes are asked for at once, while the preferences and the language load
  const lockP = refreshLockStatus().catch(() => undefined);
  const dataP = refreshVaultData();
  dataP.catch(() => undefined); // awaited below; this only keeps an early failure from being reported twice
  let savedLang: unknown;
  let savedTour: unknown;
  try {
    const rawPrefs = await api.readPrefs();
    const prefs = JSON.parse(rawPrefs || "{}");
    savedLang = prefs.lang;
    savedTour = prefs.tour;
    setupTour(savedTour);
    if (prefs.theme === "dark" || prefs.theme === "light") {
      document.documentElement.setAttribute("data-theme", prefs.theme);
      try { localStorage.setItem("lernkern_theme", prefs.theme); } catch { /* ignore */ }
    }
    if (typeof prefs.fontSize === "number" && prefs.fontSize >= 11 && prefs.fontSize <= 22) {
      editorFontSize = prefs.fontSize;
      try { localStorage.setItem("lernkern_font_size", String(prefs.fontSize)); } catch { /* ignore */ }
    }
  } catch { /* ignore */ }
  // Language: Turkish is built in; another language loads its dictionary before the first draw.
  // The language picker (later) calls setLang(); the choice goes to the preferences file.
  await initI18n(savedLang);
  onLangChange((lang) => {
    void savePreferences({ lang });
    applyLanguageToUi();
  });

  // Save pending edits when the window is closed with Alt+F4 / taskbar, not only via our own close button
  if (isTauri()) {
    try {
      await getCurrentWindow().onCloseRequested(async () => {
        await flushPendingSave();
        await pageDesigner?.flush();
        await flushStats();
      });
    } catch { /* ignore */ }
  }
  window.addEventListener("beforeunload", () => { void flushPendingSave().then(() => pageDesigner?.flush()).then(() => flushStats()); });
  setActiveNoteProvider(() => (activeNote && workspaceView === "document" ? { rel: activeNote.meta.rel_path, content: liveEditor?.getMarkdown() ?? activeNote.content } : null));
  window.addEventListener("lk-block-history", (e) => openDoneLog((e as CustomEvent<{ bid: string }>).detail?.bid || ""));
  // focus timer notice / pinned timer: open its note and scroll to it
  window.addEventListener("lk-reveal-block", (e) => {
    const { rel, bid } = (e as CustomEvent<{ rel: string; bid: string }>).detail || { rel: "", bid: "" };
    void (async () => {
      if (rel && notes.some((n) => n.rel_path === rel) && (activeNote?.meta.rel_path !== rel || workspaceView !== "document" || !liveEditor)) await openNoteByRelPath(rel);
      window.setTimeout(() => liveEditor?.revealBlock(bid), 160);
    })();
  });

  // the frame of the app (title bar, panels) is drawn now; the notes fill it when they arrive
  renderApp();
  performance.mark("lk:shell");
  revealWindow();
  await lockP;
  startAutoLock(() => void lockAllNow(true));
  // a failed first read is tried once more; the app then opens either way (empty, not blank)
  await dataP.catch(() => refreshVaultData().catch(() => undefined));
  booting = false;
  let restored = false;
  try {
    const sess = JSON.parse(localStorage.getItem("lernkern_session") || "null") as { tabs?: string[]; active?: string | null } | null;
    if (sess?.tabs?.length) {
      openTabs = sess.tabs.filter((t) => notes.some((n) => n.rel_path === t));
      const active = sess.active && openTabs.includes(sess.active) ? sess.active : openTabs[openTabs.length - 1];
      if (active) {
        await openNoteByRelPath(active);
        restored = true;
      }
    }
  } catch { /* ignore */ }
  if (!restored) {
    const showcase = notes.find((n) => n.rel_path.includes("ozellik-vitrini"));
    const initial = showcase || notes[0];
    if (initial) await openNoteByRelPath(initial.rel_path);
    else renderApp();
  }
  performance.mark("lk:ready");
  if (!tourReady) setupTour(savedTour); // prefs could not be read
  // the other views load quietly once the app is idle, so their first opening is immediate too
  window.setTimeout(preloadViews, 2500);
  // someone new: a small welcome card offers the tour (never forced, at most twice)
  window.setTimeout(() => maybeWelcome(), 900);
}

init();
