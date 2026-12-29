/* ============================================================================
 * "Ekler" panel: every file in the vault's Ekler folder with its icon or
 * thumbnail, where it is used, and one click to put it back into the open note
 * or into a library block.
 * ============================================================================ */
import { api, type AttachmentInfo } from "./api";
import { resolveImageSrc } from "./attachments";
import { icons } from "./icons";
import { displayName, fileIcon, kindOf, type LibItem } from "./libraryBlock";
import { escapeAttr, escapeHtml } from "./visualBlocks";
import { compareText, fmtDate as fmtDateLoc, t, tn } from "./i18n";
import { foldCase } from "./textFold";

export interface AttachmentsPanelOptions {
  showToast: (msg: string) => void;
  /** title of the open note (null: no note open, inserting is off) */
  noteTitle: string | null;
  /** put the files into the note at the caret */
  insertIntoNote?: (picked: AttachmentInfo[]) => void;
  /** put the files into a library block (the open note's first one, or a new one) */
  addToLibrary?: (items: LibItem[]) => void;
  /** opened from a library block: picking adds straight to that block */
  libraryOnly?: boolean;
  /** a note path → its title, for "used in …" */
  titleOf?: (rel: string) => string;
}

type Filter = "all" | "img" | "pdf" | "doc" | "other" | "unused";
const FILTERS = (): [Filter, string][] => [
  ["all", t("storage.fAll")],
  ["img", t("attPanel.fImg")],
  ["pdf", "PDF"],
  ["doc", t("attPanel.fDoc")],
  ["other", t("attPanel.fOther")],
  ["unused", t("storage.fOrphan")],
];
const DOC_LABELS = new Set(["DOC", "XLS", "PPT", "CSV", "TXT", "EPUB"]);
const IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i;

export function filterKind(a: AttachmentInfo): Exclude<Filter, "all" | "unused"> {
  const label = kindOf({ f: a.name, n: "" }).label;
  if (label === "IMG") return "img";
  if (label === "PDF") return "pdf";
  if (DOC_LABELS.has(label)) return "doc";
  return "other";
}

const fmtBytes = (b: number) => (b < 1024 ? `${b} B` : b < 1024 * 1024 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1024 / 1024).toFixed(1).replace(".", ",")} MB`);
const fmtDate = (secs: number) => {
  if (!secs) return "";
  const d = new Date(secs * 1000);
  return fmtDateLoc(d, { day: "2-digit", month: "2-digit", year: "numeric" });
};
const noteName = (rel: string) => (rel.split("/").pop() || rel).replace(/\.md$/i, "");
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function usage(a: AttachmentInfo, titleOf: (rel: string) => string): { text: string; cls: string } {
  if (a.status === "used") return { text: a.notes.length === 1 ? titleOf(a.notes[0]) : tn("attPanel.inNotes", a.notes.length), cls: "used" };
  if (a.status === "canvas") return { text: t("storage.fCanvas"), cls: "used" };
  if (a.status === "trash") return { text: t("attPanel.onlyTrash"), cls: "warn" };
  if (a.status === "history") return { text: t("storage.fHistory"), cls: "warn" };
  return { text: t("storage.st.orphan"), cls: "none" };
}

export function toLibItem(a: AttachmentInfo): LibItem {
  return { f: a.name, n: displayName({ f: a.name, n: "" }), s: a.bytes, d: today() };
}

let open = false;

export async function openAttachmentsPanel(opts: AttachmentsPanelOptions) {
  if (open) return;
  open = true;
  const modal = document.createElement("div");
  modal.className = "modal-backdrop open att-panel-backdrop";
  modal.innerHTML = `
    <div class="modal-box att-panel" role="dialog" aria-modal="true" aria-label="${t("sidebar.attachments")}">
      <div class="modal-header">
        <span class="att-title">${icons.paperclip} ${t("sidebar.attachments")} <em class="att-count"></em></span>
        <button class="btn" data-att-close>${t("common.close")}</button>
      </div>
      <div class="att-tools">
        <label class="att-search">${icons.search}<input placeholder="${t("attPanel.search")}" /></label>
        <div class="att-filters">${FILTERS().map(([k, l]) => `<button type="button" data-f="${k}" class="${k === "all" ? "on" : ""}">${l}</button>`).join("")}</div>
      </div>
      <div class="att-grid"><div class="att-empty">${t("common.loading")}</div></div>
      <div class="att-bar">
        <span class="att-sel"></span>
        <span class="att-hint"></span>
        ${opts.libraryOnly ? "" : `<button type="button" class="btn" data-att-note>${icons.plus} ${t("attPanel.toNote")}</button>`}
        <button type="button" class="btn btn-primary" data-att-lib>${icons.book} ${t("attPanel.toLibrary")}</button>
      </div>
    </div>`;
  document.body.appendChild(modal);
  const box = modal.querySelector<HTMLElement>(".att-panel")!;
  const grid = box.querySelector<HTMLElement>(".att-grid")!;
  const input = box.querySelector<HTMLInputElement>(".att-search input")!;
  const selEl = box.querySelector<HTMLElement>(".att-sel")!;
  const hint = box.querySelector<HTMLElement>(".att-hint")!;
  const noteBtn = box.querySelector<HTMLButtonElement>("[data-att-note]");
  const libBtn = box.querySelector<HTMLButtonElement>("[data-att-lib]")!;
  let thumbs: IntersectionObserver | null = null;

  const close = () => {
    open = false;
    thumbs?.disconnect();
    modal.remove();
    document.removeEventListener("keydown", onKey, true);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };
  document.addEventListener("keydown", onKey, true);
  modal.addEventListener("mousedown", (e) => {
    if (e.target === modal) close();
  });
  box.querySelector("[data-att-close]")!.addEventListener("click", close);
  window.setTimeout(() => input.focus(), 30);

  let all: AttachmentInfo[] = [];
  try {
    all = (await api.storageReport()).attachments.slice().sort((a, b) => b.modified - a.modified || compareText(a.name, b.name));
  } catch (err) {
    grid.innerHTML = `<div class="att-empty">${escapeHtml(t("attPanel.readFailed", { err: String(err) }))}</div>`;
    return;
  }
  if (!modal.isConnected) return;
  box.querySelector(".att-count")!.textContent = `${tn("attPanel.files", all.length)} · ${fmtBytes(all.reduce((s, a) => s + a.bytes, 0))}`;

  const titleOf = opts.titleOf || noteName;
  let filter: Filter = "all";
  const picked = new Set<string>();

  const updateBar = () => {
    const n = picked.size;
    selEl.textContent = n ? tn("attPanel.selected", n) : t("attPanel.clickToPick");
    const noNote = opts.noteTitle === null;
    if (noteBtn) noteBtn.disabled = !n || noNote;
    libBtn.disabled = !n || (noNote && !opts.libraryOnly);
    hint.textContent = noNote && !opts.libraryOnly ? t("attPanel.openNoteFirst") : n && !opts.libraryOnly ? t("attPanel.intoNote", { title: opts.noteTitle || "" }) : "";
  };

  const draw = () => {
    const q = foldCase(input.value.trim());
    const list = all.filter((a) => {
      if (filter === "unused" ? a.status === "used" || a.status === "canvas" : filter !== "all" && filterKind(a) !== filter) return false;
      return !q || foldCase(a.name).includes(q) || a.notes.some((n) => foldCase(n).includes(q));
    });
    thumbs?.disconnect();
    if (!list.length) {
      grid.innerHTML = `<div class="att-empty">${all.length ? t("attPanel.noMatch") : t("attPanel.emptyFolder")}</div>`;
      return;
    }
    grid.innerHTML = list
      .map((a) => {
        const u = usage(a, titleOf);
        const name = displayName({ f: a.name, n: "" });
        const ext = (/\.([a-z0-9]+)$/i.exec(a.name)?.[1] || "").toLowerCase();
        const where = a.notes.length ? `\n${t("attPanel.usedIn", { list: a.notes.map(titleOf).join(", ") })}` : "";
        return `<div class="att-card ${picked.has(a.name) ? "on" : ""}" data-name="${escapeAttr(a.name)}" title="${escapeAttr(`${a.name}${where}\n${t("attPanel.dblOpen")}`)}">
          <span class="att-check">${icons.check}</span>
          <div class="att-thumb">${IMAGE_EXT.test(a.name) ? `<img alt="" data-thumb="${escapeAttr(a.name)}" />` : fileIcon({ f: a.name, n: "" })}</div>
          <div class="att-name">${escapeHtml(name)}${ext ? `<small>.${escapeHtml(ext)}</small>` : ""}</div>
          <div class="att-meta">${fmtBytes(a.bytes)}${a.modified ? ` · ${fmtDate(a.modified)}` : ""}</div>
          <div class="att-use ${u.cls}">${escapeHtml(u.text)}</div>
          <button type="button" class="att-open" data-open title="${t("attPanel.openExternal")}">${icons.arrowUpRight}</button>
        </div>`;
      })
      .join("");
    // pictures load when they scroll into view, so a big Ekler folder opens fast
    thumbs = new IntersectionObserver(
      (entries) =>
        entries.forEach((en) => {
          if (!en.isIntersecting) return;
          const img = en.target as HTMLImageElement;
          thumbs?.unobserve(img);
          void resolveImageSrc(`attachment://${img.dataset.thumb}`).then((src) => {
            if (src) img.src = src;
            else img.replaceWith(document.createRange().createContextualFragment(fileIcon({ f: img.dataset.thumb, n: "" })));
          });
        }),
      { root: grid, rootMargin: "120px" }
    );
    grid.querySelectorAll("img[data-thumb]").forEach((img) => thumbs!.observe(img));
  };

  grid.addEventListener("click", (e) => {
    const card = (e.target as HTMLElement).closest<HTMLElement>(".att-card");
    if (!card) return;
    const name = card.dataset.name!;
    if ((e.target as HTMLElement).closest("[data-open]")) {
      void api.openAttachment(name).catch((err) => opts.showToast(t("attPanel.openFailed", { err: String(err) })));
      return;
    }
    if (picked.has(name)) picked.delete(name);
    else picked.add(name);
    card.classList.toggle("on", picked.has(name));
    updateBar();
  });
  grid.addEventListener("dblclick", (e) => {
    const card = (e.target as HTMLElement).closest<HTMLElement>(".att-card");
    if (card) void api.openAttachment(card.dataset.name!).catch((err) => opts.showToast(t("attPanel.openFailed", { err: String(err) })));
  });
  box.querySelector(".att-filters")!.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-f]");
    if (!b) return;
    filter = b.dataset.f as Filter;
    box.querySelectorAll(".att-filters [data-f]").forEach((x) => x.classList.toggle("on", x === b));
    draw();
  });
  input.addEventListener("input", draw);
  input.addEventListener("keydown", (e) => e.stopPropagation());

  const pickedList = () => all.filter((a) => picked.has(a.name));
  noteBtn?.addEventListener("click", () => {
    const list = pickedList();
    if (!list.length || !opts.insertIntoNote) return;
    close();
    opts.insertIntoNote(list);
    opts.showToast(list.length === 1 ? t("attPanel.addedToNote", { name: displayName({ f: list[0].name, n: "" }) }) : tn("attPanel.addedManyToNote", list.length));
  });
  libBtn.addEventListener("click", () => {
    const list = pickedList();
    if (!list.length || !opts.addToLibrary) return;
    close();
    opts.addToLibrary(list.map(toLibItem));
    opts.showToast(tn("attPanel.addedToLibrary", list.length));
  });

  updateBar();
  draw();
}
