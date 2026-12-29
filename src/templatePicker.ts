/* New-note picker (v0.12): category rail, search, template cards with a contents preview,
   folder + title fields; typing a title suggests a matching template. */
import { icons } from "./icons";
import { mountDesktopSelect } from "./ui";
import { t as tr_ } from "./i18n";
import { tplText } from "./i18n/templateText";
import { TEMPLATES, TPL_CATEGORIES, makeCtx, suggestTemplate, templateById, type NoteTemplate, type TplCategory } from "./templates";
import { foldCase } from "./textFold";

export interface PickerResult { template: NoteTemplate; folder: string; title: string }

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const LAST_KEY = "lernkern_last_template";
const RECENT_KEY = "lernkern_recent_templates";

function recent(): string[] {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]").filter((id: string) => TEMPLATES.some((t) => t.id === id)); } catch { return []; }
}
export function rememberTemplate(id: string) {
  const list = [id, ...recent().filter((x) => x !== id)].slice(0, 4);
  localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  localStorage.setItem(LAST_KEY, id);
}

/** Renders the picker into `box`; calls onCreate when the user confirms. */
export function mountTemplatePicker(
  host: HTMLElement,
  folders: string[],
  defaultFolder: string | undefined,
  onCreate: (r: PickerResult) => void,
  onClose: () => void
) {
  let cat: TplCategory | "all" | "recent" = recent().length ? "recent" : "all";
  let query = "";
  let selected: NoteTemplate = templateById("empty");
  let folder = defaultFolder || "";
  let folderTouched = !!defaultFolder;
  let suggestedBy = false; // selection came from the title suggestion
  let manualPick = false; // user clicked a card: title no longer overrides it

  // A fresh element per opening, so listeners of an earlier opening never fire again.
  const box = document.createElement("div");
  box.className = "tp-root";
  host.replaceChildren(box);
  box.innerHTML = `
    <div class="modal-header tp-head">
      <span>${tr_("tplPicker.title")}</span>
      <div class="tp-search"><span class="tp-search-ic">${icons.search}</span><input id="tpSearch" placeholder="${tr_("tplPicker.search")}" /></div>
      <button class="btn" id="tpClose">${tr_("common.close")}</button>
    </div>
    <div class="tp-main">
      <nav class="tp-cats" id="tpCats"></nav>
      <div class="tp-grid" id="tpGrid"></div>
      <aside class="tp-side">
        <div class="tp-prev" id="tpPrev"></div>
        <div class="tp-form">
          <label>${tr_("tplPicker.titleLabel")}</label>
          <input class="text-input" id="newNoteTitle" placeholder="${tr_("tplPicker.titlePh")}" autocomplete="off" />
          <div class="tp-hint" id="tpHint"></div>
          <label>${tr_("tplPicker.folder")}</label>
          <div id="tpFolderHost"></div>
          <button class="btn btn-primary tp-create" id="confirmNewNoteBtn">${tr_("tplPicker.create")} <kbd>Enter</kbd></button>
        </div>
      </aside>
    </div>`;

  const $ = (id: string) => box.querySelector<HTMLElement>(`#${id}`)!;
  const titleInput = $("newNoteTitle") as HTMLInputElement;
  const searchInput = $("tpSearch") as HTMLInputElement;

  const folderOptions = () => {
    const set = new Set(folders);
    if (folder) set.add(folder);
    return [...set].map((f) => ({ value: f, label: f.replace(/_/g, " "), iconSvg: icons.folder, hint: folders.includes(f) ? "" : tr_("tplPicker.newFolder") }));
  };
  const renderFolder = () => {
    mountDesktopSelect($("tpFolderHost"), folderOptions(), folder, (v) => { folder = v; folderTouched = true; });
  };
  const applyFolderFor = (tpl: NoteTemplate) => {
    if (folderTouched) return;
    folder = tpl.folder || (folders.includes("Gunluk_Yasam") ? "Gunluk_Yasam" : folders[0] || "Notlar");
    renderFolder();
  };

  const visible = (): NoteTemplate[] => {
    const q = foldCase(query.trim());
    if (q) return TEMPLATES.filter((t) => { const x = tplText(t); return foldCase([t.name, t.desc, x.name, x.desc, ...t.keywords, ...t.parts, ...x.parts].join(" ")).includes(q); });
    if (cat === "recent") return recent().map(templateById);
    if (cat === "all") return TEMPLATES;
    return TEMPLATES.filter((t) => t.category === cat || t.id === "empty");
  };

  const renderCats = () => {
    const cats: Array<[string, string]> = [...(recent().length ? [["recent", tr_("tplPicker.recent")] as [string, string]] : []), ...TPL_CATEGORIES.map(([k]) => [k, tr_(`tplPicker.cat.${k}` as Parameters<typeof tr_>[0])] as [string, string])];
    $("tpCats").innerHTML = cats
      .map(([k, label]) => {
        const n = k === "all" ? TEMPLATES.length : k === "recent" ? recent().length : TEMPLATES.filter((t) => t.category === k).length;
        return `<button class="tp-cat ${!query && cat === k ? "on" : ""}" data-cat="${k}"><span>${label}</span><em>${n}</em></button>`;
      })
      .join("");
  };

  const renderGrid = () => {
    const list = visible();
    $("tpGrid").innerHTML = list.length
      ? list
          .map(
            (t) => `<button class="tp-card ${t.id === selected.id ? "on" : ""}" data-id="${t.id}" style="--tc:${t.color}">
              <span class="tp-ic">${icons[t.icon] || icons.file}</span>
              <span class="tp-txt"><b>${esc(tplText(t).name)}</b><small>${esc(tplText(t).desc)}</small></span>
              ${t.id === selected.id && suggestedBy ? `<span class="tp-badge">${tr_("tplPicker.suggested")}</span>` : ""}
            </button>`
          )
          .join("")
      : `<div class="tp-empty">${esc(tr_("tplPicker.none", { q: query }))}</div>`;
  };

  const renderPreview = () => {
    const t = selected;
    const ctx = makeCtx(titleInput.value.trim() || t.title(makeCtx("")));
    const folderLabel = (t.folder || "").replace(/_/g, " ");
    $("tpPrev").innerHTML = `
      <div class="tp-prev-cover ${t.design?.cover ? "has" : ""}" style="--tc:${t.color}">
        <span class="tp-prev-ic">${icons[t.icon] || icons.file}</span>
      </div>
      <div class="tp-prev-body">
        <b>${esc(tplText(t).name)}</b>
        <p>${esc(tplText(t).desc)}</p>
        ${t.parts.length ? `<div class="tp-parts">${tplText(t).parts.map((p) => `<span>${esc(p)}</span>`).join("")}</div>` : `<p class="tp-muted">${tr_("tplPicker.emptyPage")}</p>`}
        <div class="tp-meta">
          ${folderLabel ? `<span>${icons.folder} ${esc(folderLabel)}</span>` : ""}
          ${t.tags ? `<span>${esc(t.tags)}</span>` : ""}
        </div>
        <div class="tp-muted tp-sample">${tr_("tplPicker.sample")} ${esc(t.title(ctx))}</div>
      </div>`;
    titleInput.placeholder = t.title(makeCtx(""));
  };

  const select = (t: NoteTemplate, opts: { fromTitle?: boolean } = {}) => {
    selected = t;
    suggestedBy = !!opts.fromTitle;
    applyFolderFor(t);
    renderGrid();
    renderPreview();
    if (opts.fromTitle) box.querySelector(".tp-card.on")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };

  const updateHint = () => {
    const hint = $("tpHint");
    const s = suggestTemplate(titleInput.value);
    if (s && s.id !== selected.id && manualPick) {
      hint.innerHTML = tr_("tplPicker.better", { tpl: `<button class="tp-link" data-sug="${s.id}">${esc(tplText(s).name)}</button>` });
    } else if (!titleInput.value.trim()) {
      hint.textContent = tr_("tplPicker.hint");
    } else hint.textContent = "";
  };

  box.addEventListener("click", (e) => {
    const el = e.target as HTMLElement;
    const card = el.closest<HTMLElement>(".tp-card");
    if (card) {
      manualPick = true;
      select(templateById(card.dataset.id!));
      updateHint();
      if ((e as MouseEvent).detail === 2) create();
      return;
    }
    const c = el.closest<HTMLElement>(".tp-cat");
    if (c) {
      cat = c.dataset.cat as typeof cat;
      query = "";
      searchInput.value = "";
      renderCats();
      renderGrid();
      return;
    }
    const sug = el.closest<HTMLElement>("[data-sug]");
    if (sug) {
      select(templateById(sug.dataset.sug!), { fromTitle: true });
      updateHint();
      return;
    }
    if (el.closest("#tpClose")) onClose();
    if (el.closest("#confirmNewNoteBtn")) create();
  });

  searchInput.addEventListener("input", () => {
    query = searchInput.value;
    renderCats();
    renderGrid();
    const first = visible()[0];
    if (query.trim() && first) select(first);
  });
  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); titleInput.focus(); }
  });

  titleInput.addEventListener("input", () => {
    const s = suggestTemplate(titleInput.value);
    if (s && !manualPick && s.id !== selected.id) {
      if (cat !== "all" && cat !== s.category) { cat = "all"; renderCats(); }
      select(s, { fromTitle: true });
    } else renderPreview();
    updateHint();
  });
  titleInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); create(); }
  });

  // Arrow keys move through cards from anywhere in the picker.
  box.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    if (document.activeElement === titleInput && titleInput.value) return;
    const list = visible();
    const i = list.findIndex((t) => t.id === selected.id);
    const next = list[Math.max(0, Math.min(list.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))];
    if (next) {
      e.preventDefault();
      manualPick = true;
      select(next);
      box.querySelector(".tp-card.on")?.scrollIntoView({ block: "nearest" });
    }
  });

  function create() {
    const title = titleInput.value.trim() || selected.title(makeCtx(""));
    onCreate({ template: selected, folder: folder || "Notlar", title });
  }

  // initial state: last used template preselected
  const last = localStorage.getItem(LAST_KEY);
  selected = last ? templateById(last) : templateById("empty");
  if (defaultFolder) folder = defaultFolder;
  else applyFolderFor(selected);
  renderCats();
  renderFolder();
  renderGrid();
  renderPreview();
  updateHint();
  setTimeout(() => titleInput.focus(), 40);
}
