/* ============================================================================
 * "Kütüphane" block: a shelf of files (PDFs, documents, pictures …) and web
 * links. Files dropped on it are saved to Ekler like any attachment, shown with
 * a type icon and open with the default app on click. Five looks: shelf,
 * tiles, cards, list and chips. Only names and a little metadata live in the
 * note; the files stay in the Ekler folder.
 * ============================================================================ */
import { api } from "./api";
import { resolveImageSrc } from "./attachments";
import { openAttachmentsPanel } from "./attachmentsPanel";
import { resolveBlockAccentColor } from "./colorStudio";
import { icons } from "./icons";
import { colorBtn, DEL_BTN, guardInput, hashHue, openExternalUrl, parseList, simpleBlock, wireColor } from "./moreBlocks";
import { escapeAttr, escapeHtml } from "./visualBlocks";
import { fmtNumber, t, tn } from "./i18n";

/** f = saved file name in Ekler, u = web address (one of the two); n = shown name; s = bytes; d = date added */
export interface LibItem {
  f?: string;
  u?: string;
  n: string;
  s?: number;
  d?: string;
}

export const LIB_MIME = "application/x-lernkern-library";
const MAX_BYTES = 50 * 1024 * 1024;

type Kind = { label: string; color: string };
const KINDS: [RegExp, Kind][] = [
  [/^pdf$/, { label: "PDF", color: "#e5484d" }],
  [/^(docx?|odt|rtf|pages)$/, { label: "DOC", color: "#2f6fde" }],
  [/^(xlsx?|ods|numbers)$/, { label: "XLS", color: "#1f9d55" }],
  [/^csv$/, { label: "CSV", color: "#1f9d55" }],
  [/^(pptx?|odp|key)$/, { label: "PPT", color: "#e8790c" }],
  [/^(png|jpe?g|gif|webp|svg|bmp|heic|avif)$/, { label: "IMG", color: "#8b5cf6" }],
  [/^(mp3|wav|m4a|ogg|flac|aac)$/, { label: "SES", color: "#db2777" }],
  [/^(mp4|mov|mkv|avi|webm)$/, { label: "VİD", color: "#0ea5e9" }],
  [/^(zip|rar|7z|tar|gz)$/, { label: "ZIP", color: "#a16207" }],
  [/^(epub|mobi|azw3?)$/, { label: "EPUB", color: "#0f766e" }],
  [/^(md|txt|log)$/, { label: "TXT", color: "#64748b" }],
];
const IMAGE_EXT = /^(png|jpe?g|gif|webp|svg|bmp|avif)$/;

const extOf = (it: LibItem) => (it.u ? "url" : (/\.([a-z0-9]+)$/i.exec(it.f || it.n)?.[1] || "").toLowerCase());
export function kindOf(it: LibItem): Kind {
  const ext = extOf(it);
  if (ext === "url") return { label: "WEB", color: "#2383e2" };
  const hit = KINDS.find(([re]) => re.test(ext));
  if (hit) return hit[1].label === "SES" ? { ...hit[1], label: t("lib.kAudio") } : hit[1].label === "VİD" ? { ...hit[1], label: t("lib.kVideo") } : hit[1];
  return { label: (ext || t("lib.fileUpper")).toLocaleUpperCase().slice(0, 4), color: "#64748b" };
}

/** Shown name: without the time stamp Ekler puts in front and without the extension */
export function displayName(it: LibItem): string {
  if (it.n) return it.n;
  const base = (it.f || it.u || "").replace(/^\d{8}_\d{6}_/, "");
  return base.replace(/\.[a-z0-9]{1,5}$/i, "") || t("lib.file");
}

const fmtBytes = (b?: number) => {
  if (!b) return "";
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${fmtNumber(b / 1024 / 1024, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;
};
const shortDate = (d?: string) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}` : "");
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const hostOf = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
};

/** A page with a folded corner and a coloured type label */
export function fileIcon(it: LibItem): string {
  const k = kindOf(it);
  if (it.u) {
    return `<svg class="lib-ico" viewBox="0 0 40 48" aria-hidden="true"><rect x="3" y="5" width="34" height="38" rx="7" fill="${k.color}"/><circle cx="20" cy="24" r="10" fill="none" stroke="#fff" stroke-width="1.8"/><path d="M10 24h20M20 14c-4 5-4 15 0 20M20 14c4 5 4 15 0 20" fill="none" stroke="#fff" stroke-width="1.5"/></svg>`;
  }
  const fs = k.label.length > 3 ? 6.6 : 8;
  return `<svg class="lib-ico" viewBox="0 0 40 48" aria-hidden="true">
    <path d="M7 1.5h19l11 11V44a2.5 2.5 0 0 1-2.5 2.5h-27A2.5 2.5 0 0 1 5 44V4a2.5 2.5 0 0 1 2-2.5z" class="lib-page" style="stroke:${k.color}"/>
    <path d="M26 1.5V10a2.5 2.5 0 0 0 2.5 2.5H37" fill="none" style="stroke:${k.color}" stroke-width="1.4"/>
    <path d="M11 17h16M11 21h12" style="stroke:${k.color}" stroke-opacity=".35" stroke-width="1.6" stroke-linecap="round"/>
    <rect x="1" y="26" width="30" height="13" rx="3" fill="${k.color}"/>
    <text x="16" y="35.4" text-anchor="middle" font-size="${fs}" font-weight="700" fill="#fff" font-family="Segoe UI, sans-serif">${k.label}</text>
  </svg>`;
}

function readDataUrl(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error ?? new Error(t("lib.unreadable")));
    r.readAsDataURL(file);
  });
}

/** Saves the files to Ekler; returns the new items and the names that failed */
export async function filesToItems(files: File[]): Promise<{ items: LibItem[]; failed: string[] }> {
  const items: LibItem[] = [];
  const failed: string[] = [];
  for (const file of files) {
    if (file.size > MAX_BYTES) {
      failed.push(`${file.name} (${t("lib.tooBig")})`);
      continue;
    }
    if (file.size === 0 && !file.type) {
      failed.push(`${file.name} (${t("lib.folderOrEmpty")})`);
      continue;
    }
    try {
      const saved = await api.saveAttachment(file.name || "dosya", await readDataUrl(file));
      items.push({ f: saved, n: file.name.replace(/\.[a-z0-9]{1,5}$/i, ""), s: file.size, d: today() });
    } catch (err) {
      failed.push(`${file.name} (${err})`);
    }
  }
  return { items, failed };
}

const readItems = (raw: unknown): LibItem[] =>
  parseList<LibItem>(raw, [])
    .filter((x) => x && (x.f || x.u))
    .map((x) => ({ f: x.f ? String(x.f) : undefined, u: x.u ? String(x.u) : undefined, n: String(x.n ?? ""), s: Number(x.s) || undefined, d: x.d ? String(x.d) : undefined }));

const VARIANTS = (): [string, string][] => [
  ["shelf", t("lib.shelf")],
  ["tiles", t("lib.tiles")],
  ["cards", t("mblk.cards")],
  ["list", t("mblk.list")],
  ["chips", t("lib.chips")],
];

export const LibraryBlock = simpleBlock({
  name: "libraryBlock",
  marker: "data-library",
  attrs: {
    title: ["data-title", () => t("lib.defTitle")],
    items: ["data-items", "[]"],
    variant: ["data-variant", "shelf"],
    color: ["data-color", "#8b5e34"],
  },
  render(dom, attrs, patch, { editor, getPos }) {
    const accent = resolveBlockAccentColor(String(attrs.color || ""), "#8b5e34");
    const items = readItems(attrs.items);
    /** The list as it is in the note right now (an upload may finish after other changes) */
    const latestItems = () => {
      const p = getPos();
      const node = typeof p === "number" ? editor.state.doc.nodeAt(p) : null;
      return node?.type.name === "libraryBlock" ? readItems(node.attrs.items) : items;
    };
    // listeners on the block element itself must go away on the next draw, or every old draw would add the files again
    const off = new AbortController();
    const { signal } = off;
    const save = (list: LibItem[]) => patch({ items: JSON.stringify(list.map((x) => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined && v !== "")))) });
    const variant = VARIANTS().some(([k]) => k === attrs.variant) ? String(attrs.variant) : "shelf";
    const vi = VARIANTS().findIndex(([k]) => k === variant);
    const [, vLabel] = VARIANTS()[vi];
    const vNext = VARIANTS()[(vi + 1) % VARIANTS().length][0];

    // 📎 attachment links elsewhere in the note, to gather into the shelf
    const loose: { pos: number; size: number; f: string; n: string }[] = [];
    editor.state.doc.forEach((node, pos) => {
      if (node.type.name !== "paragraph" || node.childCount !== 1) return;
      const t = node.firstChild!;
      const href = String(t.marks.find((m) => m.type.name === "link")?.attrs.href || "");
      if (!href.startsWith("attachment://")) return;
      const f = decodeURIComponent(href.slice("attachment://".length));
      loose.push({ pos, size: node.nodeSize, f, n: t.text!.replace(/^📎\s*/, "").replace(/\.[a-z0-9]{1,5}$/i, "") });
    });

    dom.className = `viz-block viz-library lib-${variant}`;
    dom.style.setProperty("--blk-accent", accent);
    dom.setAttribute("data-own-drag", "");

    const actions = (i: number) => `<span class="lib-acts" data-stop>
        <button type="button" data-lren="${i}" title="${t("lib.rename")}">${icons.edit}</button>
        <button type="button" data-ldel="${i}" title="${t("lib.remove")}">${icons.close}</button>
      </span>`;
    const meta = (it: LibItem) => [kindOf(it).label, it.u ? hostOf(it.u) : fmtBytes(it.s), shortDate(it.d)].filter(Boolean).join(" · ");
    const isImg = (it: LibItem) => !!it.f && IMAGE_EXT.test(extOf(it));

    const itemHtml = (it: LibItem, i: number) => {
      const name = escapeHtml(displayName(it));
      const k = kindOf(it);
      const tip = escapeAttr(`${displayName(it)} — ${it.u ? t("lib.openBrowser") : t("lib.open")}`);
      const common = `class="lib-item" data-li="${i}" draggable="true" title="${tip}" style="--lib-k:${k.color}"`;
      if (variant === "shelf") {
        const h = 112 + (hashHue(it.f || it.u || name) % 30);
        const w = 34 + (hashHue(name) % 12);
        return `<div ${common}><div class="lib-book" style="height:${h}px;width:${w}px">
            <span class="lib-spine">${name}</span><span class="lib-badge">${k.label}</span></div>${actions(i)}</div>`;
      }
      if (variant === "tiles") {
        return `<div ${common}><div class="lib-thumb">${isImg(it) ? `<img alt="" data-lib-img="${escapeAttr(it.f!)}" />` : fileIcon(it)}</div><span class="lib-name">${name}</span>${actions(i)}</div>`;
      }
      if (variant === "cards") {
        return `<div ${common}><div class="lib-thumb">${isImg(it) ? `<img alt="" data-lib-img="${escapeAttr(it.f!)}" />` : fileIcon(it)}</div>
            <div class="lib-text"><span class="lib-name">${name}</span><span class="lib-meta">${escapeHtml(meta(it))}</span></div>${actions(i)}</div>`;
      }
      if (variant === "list") {
        return `<div ${common}>${fileIcon(it)}<span class="lib-name">${name}</span><span class="lib-type">${k.label}</span>
            <span class="lib-meta">${escapeHtml(it.u ? hostOf(it.u) : fmtBytes(it.s))}</span><span class="lib-date">${shortDate(it.d)}</span>${actions(i)}</div>`;
      }
      return `<div ${common}>${fileIcon(it)}<span class="lib-name">${name}</span>${actions(i)}</div>`;
    };

    dom.innerHTML = `
      <div class="lib-head">
        <span class="lib-head-ico">${icons.book}</span>
        <input class="lib-title" value="${escapeAttr(String(attrs.title || ""))}" placeholder="${t("lib.library")}" />
        <span class="lib-count">${items.length ? tn("lib.items", items.length) : ""}</span>
      </div>
      <div class="lib-body">
        ${
          items.length
            ? `<div class="lib-items">${items.map(itemHtml).join("")}</div>`
            : `<div class="lib-empty" data-stop>${icons.book}<b>${t("lib.dropHere")}</b><span>${t("lib.dropSub")}</span></div>`
        }
        <div class="lib-drop-hint">${t("lib.dropHint")}</div>
      </div>
      <div class="lib-foot" data-stop>
        <button type="button" class="lib-add" data-ladd>${icons.plus} ${t("lib.addFile")}</button>
        <button type="button" class="lib-add" data-lurl>${icons.link} ${t("lib.link")}</button>
        <button type="button" class="lib-add" data-lfrom title="${t("lib.pickPrev")}">${icons.paperclip} ${t("lib.fromAttachments")}</button>
        ${loose.length ? `<button type="button" class="lib-add lib-gather" data-lgather title="${t("lib.gatherTip")}">${icons.paperclip} ${t("lib.gather", { n: loose.length })}</button>` : ""}
        <span class="lib-status" aria-live="polite"></span>
        <input type="file" multiple hidden data-lfile />
      </div>
      <div class="vb-tools"><button type="button" class="blk-tool-pill" data-lvar title="${t("lib.view")}">${vLabel} ▸</button>${colorBtn(accent)}${DEL_BTN}</div>`;

    const status = dom.querySelector<HTMLElement>(".lib-status")!;
    const say = (t: string) => {
      status.textContent = t;
      window.setTimeout(() => {
        if (status.textContent === t) status.textContent = "";
      }, 4000);
    };
    guardInput(dom.querySelector(".lib-title")!, (v) => patch({ title: v }));
    wireColor(dom, t("lib.libColor"), accent, patch);
    dom.querySelector("[data-lvar]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      patch({ variant: vNext });
    });

    // pictures: real thumbnails
    dom.querySelectorAll<HTMLImageElement>("img[data-lib-img]").forEach((img) =>
      void resolveImageSrc(`attachment://${img.dataset.libImg}`).then((src) => {
        if (src) img.src = src;
        else {
          // the picture is gone: show its type icon instead
          const it = items[Number(img.closest<HTMLElement>(".lib-item")?.dataset.li)];
          if (it) img.outerHTML = fileIcon(it);
          else img.remove();
        }
      })
    );

    const add = async (files: File[]) => {
      if (!files.length) return;
      say(files.length === 1 ? t("lib.adding") : t("lib.addingN", { n: files.length }));
      const { items: got, failed } = await filesToItems(files);
      if (got.length) save([...latestItems(), ...got]);
      if (failed.length) window.setTimeout(() => say(t("lib.addFailed", { list: failed.join(", ") })), 50);
    };

    // open on click
    dom.querySelectorAll<HTMLElement>(".lib-item").forEach((el) =>
      el.addEventListener("click", (e) => {
        if ((e.target as HTMLElement).closest(".lib-acts, input")) return;
        e.stopPropagation();
        const it = items[Number(el.dataset.li)];
        if (!it) return;
        if (it.u) openExternalUrl(it.u);
        else void api.openAttachment(it.f!).catch((err) => say(t("lib.openFailed", { err: String(err) })));
      })
    );
    dom.querySelectorAll<HTMLElement>("[data-ldel]").forEach((b) =>
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        save(items.filter((_, i) => i !== Number(b.dataset.ldel)));
      })
    );
    dom.querySelectorAll<HTMLElement>("[data-lren]").forEach((b) =>
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        const i = Number(b.dataset.lren);
        const el = b.closest<HTMLElement>(".lib-item")!;
        const nameEl = el.querySelector<HTMLElement>(".lib-name, .lib-spine");
        if (!nameEl) return;
        const input = document.createElement("input");
        input.className = "lib-rename";
        input.value = displayName(items[i]);
        nameEl.replaceWith(input);
        el.draggable = false;
        input.focus();
        input.select();
        let done = false;
        const commit = (ok: boolean) => {
          if (done) return;
          done = true;
          const v = input.value.trim();
          if (ok && v && v !== displayName(items[i])) save(items.map((x, j) => (j === i ? { ...x, n: v } : x)));
          else dom.dispatchEvent(new Event("lk-redraw"));
        };
        input.addEventListener("keydown", (ev) => {
          ev.stopPropagation();
          if (ev.key === "Enter") commit(true);
          if (ev.key === "Escape") commit(false);
        });
        input.addEventListener("blur", () => commit(true));
        input.addEventListener("click", (ev) => ev.stopPropagation());
      })
    );

    // add buttons
    const picker = dom.querySelector<HTMLInputElement>("[data-lfile]")!;
    dom.querySelector("[data-ladd]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      picker.click();
    });
    picker.addEventListener("change", () => void add(Array.from(picker.files || [])));
    dom.querySelector("[data-lurl]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      const foot = dom.querySelector<HTMLElement>(".lib-foot")!;
      if (foot.querySelector(".lib-url")) return;
      const input = document.createElement("input");
      input.className = "lib-url";
      input.placeholder = t("lib.urlPh");
      foot.insertBefore(input, foot.firstChild);
      input.focus();
      input.addEventListener("keydown", (ev) => {
        ev.stopPropagation();
        if (ev.key === "Escape") input.remove();
        if (ev.key !== "Enter") return;
        let u = input.value.trim();
        if (!u) return;
        if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
        save([...items, { u, n: hostOf(u), d: today() }]);
      });
    });
    dom.querySelector("[data-lfrom]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      void openAttachmentsPanel({
        showToast: say,
        noteTitle: "",
        libraryOnly: true,
        addToLibrary: (got) => {
          const now = latestItems();
          const have = new Set(now.map((x) => x.f || x.u));
          save([...now, ...got.filter((x) => !have.has(x.f))]);
        },
      });
    });
    dom.querySelector("[data-lgather]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      const have = new Set(items.map((x) => x.f));
      const got = loose.filter((l) => !have.has(l.f)).map((l) => ({ f: l.f, n: l.n }));
      save([...items, ...got]);
      // then take the loose link paragraphs out of the note (from the end, so positions stay valid)
      let tr = editor.state.tr;
      [...loose].sort((a, b) => b.pos - a.pos).forEach((l) => {
        const node = tr.doc.nodeAt(l.pos);
        if (node && node.nodeSize === l.size && node.type.name === "paragraph") tr = tr.delete(l.pos, l.pos + l.size);
      });
      if (tr.docChanged) editor.view.dispatch(tr);
    });

    // drop files from the computer, or reorder items by dragging
    let dragFrom = -1;
    dom.querySelectorAll<HTMLElement>(".lib-item").forEach((el) => {
      el.addEventListener("dragstart", (e) => {
        dragFrom = Number(el.dataset.li);
        e.dataTransfer?.setData(LIB_MIME, String(dragFrom));
        if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
        el.classList.add("dragging");
      });
      el.addEventListener("dragend", () => {
        el.classList.remove("dragging");
        dragFrom = -1;
      });
    });
    const isFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");
    const isOwn = (e: DragEvent) => !!e.dataTransfer?.types.includes(LIB_MIME);
    dom.addEventListener("dragover", (e) => {
      if (!isFiles(e) && !isOwn(e)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer) e.dataTransfer.dropEffect = isOwn(e) ? "move" : "copy";
      dom.classList.toggle("lib-dropping", isFiles(e));
      dom.querySelectorAll(".lib-item.drop-before").forEach((x) => x.classList.remove("drop-before"));
      if (isOwn(e)) (e.target as HTMLElement).closest(".lib-item")?.classList.add("drop-before");
    }, { signal });
    dom.addEventListener("dragleave", (e) => {
      if (!dom.contains(e.relatedTarget as globalThis.Node)) {
        dom.classList.remove("lib-dropping");
        dom.querySelectorAll(".lib-item.drop-before").forEach((x) => x.classList.remove("drop-before"));
      }
    }, { signal });
    dom.addEventListener("drop", (e) => {
      if (!isFiles(e) && !isOwn(e)) return;
      e.preventDefault();
      e.stopPropagation();
      dom.classList.remove("lib-dropping");
      if (isOwn(e)) {
        const from = Number(e.dataTransfer!.getData(LIB_MIME));
        const over = (e.target as HTMLElement).closest<HTMLElement>(".lib-item");
        const to = over ? Number(over.dataset.li) : items.length;
        if (from >= 0 && from !== to && from < items.length) {
          const list = [...items];
          const [moved] = list.splice(from, 1);
          list.splice(from < to ? to - 1 : to, 0, moved);
          save(list);
        } else dom.dispatchEvent(new Event("lk-redraw"));
        return;
      }
      void add(Array.from(e.dataTransfer?.files ?? []));
    }, { signal });
    return () => off.abort();
  },
});
