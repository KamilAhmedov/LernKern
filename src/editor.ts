import { Editor, InputRule, Mark, Node, mergeAttributes } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Highlight from "@tiptap/extension-highlight";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import { Table, TableRow, TableCell, TableHeader } from "@tiptap/extension-table";
import Image from "@tiptap/extension-image";
import TextAlign from "@tiptap/extension-text-align";
import Placeholder from "@tiptap/extension-placeholder";
import { Markdown } from "tiptap-markdown";
import { DOMSerializer } from "@tiptap/pm/model";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { TableMap } from "@tiptap/pm/tables";
import type { EditorView } from "@tiptap/pm/view";
import { resolveImageSrc } from "./attachments";
import { isLightColor, normalizeHex } from "./colorStudio";
import { icons } from "./icons";
import {
  CalloutBlock,
  ChartBlock,
  ColumnBlock,
  ColumnsBlock,
  CompareBlock,
  MetricBlock,
  QuoteBlock,
  StepsBlock,
  createProgressBlockExtension,
  createToggleCardExtension,
  escapeAttr,
} from "./visualBlocks";
import { MORE_BLOCKS, MORE_BLOCK_TYPES } from "./moreBlocks";
import { LIFE_ACTIONS, LIFE_BLOCKS, LIFE_BLOCK_TYPES } from "./lifeBlocks";
import { archivedAttrs } from "./stats";
import { fmtDate, t } from "./i18n";

/**
 * Inline text color mark with dark-mode luminance harmony via CSS --tcol.
 */
const TextColorMark = Mark.create({
  name: "textColor",
  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-text-color") || el.style.color || null,
        renderHTML: (attrs) =>
          attrs.color
            ? {
                style: `--tcol: ${attrs.color}; color: ${attrs.color}`,
                "data-text-color": attrs.color,
              }
            : {},
      },
    };
  },
  parseHTML() {
    return [{ tag: "span[data-text-color]" }, { style: "color" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", HTMLAttributes, 0];
  },
  addStorage() {
    return {
      markdown: {
        serialize: {
          open: (_state: unknown, mark: { attrs: { color?: string } }) =>
            mark.attrs.color
              ? `<span data-text-color="${escapeAttr(mark.attrs.color)}" style="--tcol:${escapeAttr(mark.attrs.color)};color:${escapeAttr(mark.attrs.color)}">`
              : "",
          close: (_state: unknown, mark: { attrs: { color?: string } }) => (mark.attrs.color ? `</span>` : ""),
          mixable: true,
          expelEnclosingWhitespace: true,
        },
        parse: {},
      },
    };
  },
});

/**
 * Highlight mark storing --hl-bg and adaptive ink hint for conflict-free light/dark transitions.
 */
const SmartHighlight = Highlight.extend({
  renderHTML({ HTMLAttributes }) {
    const col = String(HTMLAttributes["data-color"] || HTMLAttributes.style?.match(/background-color:\s*([^;]+)/i)?.[1] || "");
    if (!col) return ["mark", HTMLAttributes, 0];
    const norm = normalizeHex(col) || col;
    const ink = isLightColor(norm) ? "dark" : "light";
    return [
      "mark",
      {
        ...HTMLAttributes,
        "data-color": norm,
        "data-ink": ink,
        style: `--hl-bg: ${norm}; background-color: ${norm};`,
      },
      0,
    ];
  },
});

function buildCellBgAttrs(background: string | null) {
  if (!background) return {};
  const norm = normalizeHex(background) || background;
  return {
    "data-bg": norm,
    "data-ink": isLightColor(norm) ? "dark" : "light",
    style: `--cell-bg: ${norm}; background-color: ${norm};`,
  };
}

/**
 * TableCell & TableHeader extended with custom unlimited background color & dark-mode harmony.
 */
const ColoredTableCell = TableCell.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      background: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-bg") || el.style.backgroundColor || null,
        renderHTML: (attrs) => buildCellBgAttrs(attrs.background),
      },
    };
  },
});

const ColoredTableHeader = TableHeader.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      background: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-bg") || el.style.backgroundColor || null,
        renderHTML: (attrs) => buildCellBgAttrs(attrs.background),
      },
    };
  },
});

/**
 * Custom Table extension with visual styles (default, striped, minimal, accent) & colored/merged HTML serialization.
 */
const RichTable = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      tableStyle: {
        default: "default",
        parseHTML: (el) => el.getAttribute("data-tstyle") || "default",
        renderHTML: (attrs) => ({
          "data-tstyle": attrs.tableStyle || "default",
          class: `lk-table lt-style-${attrs.tableStyle || "default"}`,
        }),
      },
    };
  },
  addStorage() {
    return {
      markdown: {
        serialize(
          state: { write: (s: string) => void; renderInline: (n: unknown) => void; closeBlock: (n: unknown) => void },
          node: {
            attrs: { tableStyle?: string };
            content: {
              content: Array<{
                content: {
                  content: Array<{
                    type: { name: string };
                    attrs: { background?: string; colspan?: number; rowspan?: number };
                    content: { content: unknown[] };
                    textContent: string;
                  }>;
                };
              }>;
            };
          }
        ) {
          const rows = node.content.content;
          const tStyle = node.attrs.tableStyle || "default";
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const pmNode = node as any;
          const cellBlocks = (cell: { content: { content: unknown[] } }) => cell.content.content;
          /** Inline HTML of every paragraph in a cell, joined with <br> (only the first one used to be saved). */
          const cellHtml = (cell: { content: { content: unknown[] } }) => {
            const ser = DOMSerializer.fromSchema(pmNode.type.schema);
            return cellBlocks(cell)
              .map((b) => {
                const box = document.createElement("div");
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                box.appendChild(ser.serializeFragment((b as any).content));
                return box.innerHTML;
              })
              .join("<br>");
          };
          const firstRowIsHeader = rows[0]?.content.content.every((c) => c.type.name === "tableHeader");
          // Line breaks / several paragraphs cannot live in a markdown table row → use HTML
          const hasHardBreak = (cell: unknown) => {
            let found = false;
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (cell as any).descendants((n: { type: { name: string } }) => {
              if (n.type.name === "hardBreak") found = true;
              return !found;
            });
            return found;
          };
          const hasMultiline = rows.some((r) => r.content.content.some((c) => cellBlocks(c).length > 1 || hasHardBreak(c)));
          const hasRichCell =
            hasMultiline ||
            !firstRowIsHeader ||
            tStyle !== "default" ||
            rows.some((r) =>
              r.content.content.some(
                (c) => Boolean(c.attrs.background) || (c.attrs.colspan && c.attrs.colspan > 1) || (c.attrs.rowspan && c.attrs.rowspan > 1)
              )
            );

          if (!hasRichCell && rows.length > 0) {
            rows.forEach((row, rIdx) => {
              state.write("| ");
              row.content.content.forEach((cell, cIdx) => {
                if (cIdx > 0) state.write(" | ");
                const firstBlock = cellBlocks(cell)[0];
                if (firstBlock) state.renderInline(firstBlock);
              });
              state.write(" |\n");
              if (rIdx === 0) {
                state.write("|");
                row.content.content.forEach(() => state.write(" --- |"));
                state.write("\n");
              }
            });
            state.closeBlock(node);
            return;
          }

          state.write(`<table data-tstyle="${escapeAttr(tStyle)}">\n`);
          rows.forEach((row) => {
            state.write("  <tr>\n");
            row.content.content.forEach((cell) => {
              const tag = cell.type.name === "tableHeader" ? "th" : "td";
              const norm = cell.attrs.background ? normalizeHex(cell.attrs.background) || cell.attrs.background : "";
              const bgAttr = norm
                ? ` data-bg="${escapeAttr(norm)}" data-ink="${isLightColor(norm) ? "dark" : "light"}" style="--cell-bg:${escapeAttr(norm)};background-color:${escapeAttr(norm)}"`
                : "";
              const csAttr = cell.attrs.colspan && cell.attrs.colspan > 1 ? ` colspan="${cell.attrs.colspan}"` : "";
              const rsAttr = cell.attrs.rowspan && cell.attrs.rowspan > 1 ? ` rowspan="${cell.attrs.rowspan}"` : "";
              // Raw HTML block: markdown would not be parsed here, so write the inline content as HTML
              state.write(`    <${tag}${bgAttr}${csAttr}${rsAttr}>${cellHtml(cell)}</${tag}>\n`);
            });
            state.write("  </tr>\n");
          });
          state.write("</table>");
          state.closeBlock(node);
        },
        parse: {},
      },
    };
  },
});

/**
 * Bracket-free WikiLink pill node.
 */
const WikiLinkPill = Node.create({
  name: "wikiLink",
  group: "inline",
  inline: true,
  atom: true,

  addAttributes() {
    return {
      title: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-wikilink") || el.textContent || "",
      },
    };
  },
  parseHTML() {
    return [{ tag: "span[data-wikilink]" }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        "data-wikilink": node.attrs.title,
        class: "wikilink-pill",
        contenteditable: "false",
      }),
      node.attrs.title,
    ];
  },
  addInputRules() {
    return [
      new InputRule({
        find: /\[\[([^\]]+)\]\]$/,
        handler: ({ state, range, match }) => {
          const title = (match[1] || "").trim();
          if (!title) return;
          state.tr.replaceWith(range.from, range.to, this.type.create({ title }));
        },
      }),
    ];
  },
  addStorage() {
    return {
      markdown: {
        serialize(state: { write: (s: string) => void }, node: { attrs: { title: string } }) {
          state.write(`[[${node.attrs.title}]]`);
        },
        parse: {
          updateDOM(element: HTMLElement) {
            const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
            const targets: globalThis.Node[] = [];
            let cur: globalThis.Node | null;
            while ((cur = walker.nextNode())) {
              if (cur.nodeValue && /\[\[([^\]]+)\]\]/.test(cur.nodeValue)) targets.push(cur);
            }
            for (const textNode of targets) {
              const parent = textNode.parentElement;
              if (!parent || parent.closest("pre, code")) continue;
              const val = textNode.nodeValue || "";
              const frag = document.createDocumentFragment();
              let lastIdx = 0;
              for (const m of val.matchAll(/\[\[([^\]]+)\]\]/g)) {
                const start = m.index || 0;
                if (start > lastIdx) frag.appendChild(document.createTextNode(val.slice(lastIdx, start)));
                const span = document.createElement("span");
                span.setAttribute("data-wikilink", m[1].trim());
                span.textContent = m[1].trim();
                frag.appendChild(span);
                lastIdx = start + m[0].length;
              }
              if (lastIdx < val.length) frag.appendChild(document.createTextNode(val.slice(lastIdx)));
              parent.replaceChild(frag, textNode);
            }
          },
        },
      },
    };
  },
});

/**
 * Resizable, alignable, removable Inline Image NodeView.
 */
function createResizableImageExtension(handlers: {
  onMakeFreeform: (src: string, widthPx: number, heightPx: number, pos: number) => void;
}) {
  return Image.extend({
    addAttributes() {
      return {
        ...this.parent?.(),
        width: {
          default: "360px",
          parseHTML: (el) => el.getAttribute("data-width") || el.style.width || "360px",
        },
        align: {
          default: "left",
          parseHTML: (el) => el.getAttribute("data-align") || "left",
        },
      };
    },

    addNodeView() {
      return ({ node, getPos, editor }) => {
        const wrap = document.createElement("div");
        wrap.className = `inline-img-wrap align-${node.attrs.align || "left"}`;
        wrap.contentEditable = "false";

        const box = document.createElement("div");
        box.className = "inline-img-box";
        box.style.width = node.attrs.width || "360px";

        const img = document.createElement("img");
        img.alt = node.attrs.alt || "";
        img.draggable = false;

        const broken = document.createElement("div");
        broken.className = "inline-img-broken";
        broken.innerHTML = `${icons.image}<span>${t("ed.imgMissing")}</span>`;

        let srcToken = 0;
        const loadSrc = (src: string) => {
          const token = ++srcToken;
          box.classList.add("loading");
          resolveImageSrc(src).then((url) => {
            if (token !== srcToken) return; // a newer src won the race
            box.classList.remove("loading");
            if (url) {
              box.classList.remove("is-broken");
              if (img.src !== url) img.src = url;
            } else {
              box.classList.add("is-broken");
            }
          });
        };
        img.addEventListener("error", () => box.classList.add("is-broken"));
        img.addEventListener("load", () => box.classList.remove("is-broken"));
        loadSrc(node.attrs.src);

        const bar = document.createElement("div");
        bar.className = "inline-img-bar";
        bar.innerHTML = `
          <button type="button" class="iib" data-ia="left" title="${t("ed.alignLeft")}">${icons.alignLeft}</button>
          <button type="button" class="iib" data-ia="center" title="${t("bubble.alignCenter")}">${icons.alignCenter}</button>
          <button type="button" class="iib" data-ia="right" title="${t("ed.alignRight")}">${icons.alignRight}</button>
          <span class="iib-sep"></span>
          <button type="button" class="iib iib-txt" data-iw="33%" title="${t("ed.sizeS")}">S</button>
          <button type="button" class="iib iib-txt" data-iw="50%" title="${t("ed.sizeM")}">M</button>
          <button type="button" class="iib iib-txt" data-iw="75%" title="${t("ed.sizeL")}">L</button>
          <button type="button" class="iib iib-txt" data-iw="100%" title="${t("doc.fullWidth")}">${t("ed.full")}</button>
          <span class="iib-sep"></span>
          <button type="button" class="iib iib-txt" data-iff="1" title="${t("ed.freeTip")}">${t("ed.free")}</button>
          <button type="button" class="iib danger" data-idel="1" title="${t("ed.removeImg")}">${icons.trash}</button>
        `;

        // Side handles like Notion (left/right edge) + a corner handle
        const mkHandle = (side: "l" | "r" | "c") => {
          const h = document.createElement("div");
          h.className = `inline-img-resize iir-${side}`;
          h.title = t("ed.dragResize");
          h.dataset.side = side;
          return h;
        };
        const handles = [mkHandle("l"), mkHandle("r"), mkHandle("c")];
        const badge = document.createElement("div");
        badge.className = "inline-img-size";

        box.append(img, broken, bar, ...handles, badge);
        wrap.appendChild(box);

        const posOf = () => {
          const p = typeof getPos === "function" ? getPos() : null;
          return typeof p === "number" ? p : null;
        };
        const setAttrs = (attrs: Record<string, unknown>) => {
          const pos = posOf();
          if (pos === null) return;
          const cur = editor.view.state.doc.nodeAt(pos);
          if (!cur || cur.type.name !== "image") return;
          editor.view.dispatch(editor.view.state.tr.setNodeMarkup(pos, undefined, { ...cur.attrs, ...attrs }));
        };
        const markActive = () => {
          bar.querySelectorAll<HTMLElement>("[data-ia]").forEach((b) => b.classList.toggle("on", b.dataset.ia === (node.attrs.align || "left")));
          bar.querySelectorAll<HTMLElement>("[data-iw]").forEach((b) => b.classList.toggle("on", b.dataset.iw === node.attrs.width));
        };
        markActive();

        // Keep the editor selection/focus when pressing toolbar buttons
        bar.addEventListener("mousedown", (e) => e.preventDefault());
        bar.querySelectorAll<HTMLElement>("[data-ia]").forEach((b) =>
          b.addEventListener("click", (e) => {
            e.stopPropagation();
            setAttrs({ align: b.dataset.ia });
          }),
        );
        bar.querySelectorAll<HTMLElement>("[data-iw]").forEach((b) =>
          b.addEventListener("click", (e) => {
            e.stopPropagation();
            setAttrs({ width: b.dataset.iw });
          }),
        );
        bar.querySelector("[data-iff]")?.addEventListener("click", (e) => {
          e.stopPropagation();
          const pos = posOf();
          if (pos === null) return;
          const rect = img.getBoundingClientRect();
          handlers.onMakeFreeform(String(node.attrs.src || img.src), Math.round(rect.width || 240), Math.round(rect.height || 180), pos);
        });
        bar.querySelector("[data-idel]")?.addEventListener("click", (e) => {
          e.stopPropagation();
          const pos = posOf();
          if (pos === null) return;
          const cur = editor.view.state.doc.nodeAt(pos);
          if (cur?.type.name === "image") editor.view.dispatch(editor.view.state.tr.delete(pos, pos + cur.nodeSize));
        });

        let stopResize: (() => void) | null = null;
        const startResize = (e: PointerEvent, side: string) => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation();
          const startX = e.clientX;
          const startW = box.getBoundingClientRect().width;
          const maxW = Math.max(80, (wrap.parentElement as HTMLElement | null)?.clientWidth || wrap.clientWidth);
          // A centred image grows on both sides, so the pointer has to move half as far
          const k = (node.attrs.align || "left") === "center" ? 2 : 1;
          const dir = side === "l" ? -1 : 1;
          let latestW = startW;
          box.classList.add("resizing");
          const move = (me: PointerEvent) => {
            latestW = Math.round(Math.max(60, Math.min(maxW, startW + dir * k * (me.clientX - startX))));
            box.style.width = `${latestW}px`;
            badge.textContent = `${latestW} px · ${t("stats.percent", { n: Math.round((latestW / maxW) * 100) })}`;
          };
          const up = () => {
            stopResize?.();
            if (Math.abs(latestW - startW) >= 1) setAttrs({ width: `${latestW}px` });
          };
          stopResize = () => {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", up);
            window.removeEventListener("pointercancel", up);
            box.classList.remove("resizing");
            stopResize = null;
          };
          move(e);
          window.addEventListener("pointermove", move);
          window.addEventListener("pointerup", up);
          window.addEventListener("pointercancel", up);
        };
        handles.forEach((h) => h.addEventListener("pointerdown", (e) => startResize(e, h.dataset.side!)));

        return {
          dom: wrap,
          // Toolbar buttons and resize handles are ours; ProseMirror must not turn them into selections/drags
          stopEvent: (e: Event) => {
            const t = e.target as HTMLElement | null;
            return !!t?.closest?.(".inline-img-bar, .inline-img-resize");
          },
          ignoreMutation: () => true,
          selectNode() {
            wrap.classList.add("ProseMirror-selectednode");
          },
          deselectNode() {
            wrap.classList.remove("ProseMirror-selectednode");
          },
          update(updated) {
            if (updated.type.name !== "image") return false;
            const srcChanged = updated.attrs.src !== node.attrs.src;
            node = updated;
            wrap.className = `inline-img-wrap align-${updated.attrs.align || "left"}${wrap.classList.contains("ProseMirror-selectednode") ? " ProseMirror-selectednode" : ""}`;
            if (!stopResize) box.style.width = updated.attrs.width || "360px";
            img.alt = updated.attrs.alt || "";
            if (srcChanged) loadSrc(updated.attrs.src);
            markActive();
            return true;
          },
          destroy() {
            stopResize?.();
            srcToken++;
          },
        };
      };
    },

    addStorage() {
      return {
        markdown: {
          serialize(
            state: { write: (s: string) => void; closeBlock: (n: unknown) => void },
            node: { attrs: { src: string; alt?: string; width?: string; align?: string } }
          ) {
            const w = node.attrs.width || "360px";
            const a = node.attrs.align || "left";
            state.write(
              `<img src="${escapeAttr(node.attrs.src)}" alt="${escapeAttr(node.attrs.alt || "")}" data-width="${escapeAttr(w)}" data-align="${escapeAttr(a)}" />`
            );
            state.closeBlock(node);
          },
          parse: {},
        },
      };
    },
  });
}

export interface BlockHitContext {
  topIndex: number;
  topPos: number;
  topType: string;
  targetType: string;
  targetPos: number;
  attrs: Record<string, unknown>;
  textContent: string;
  insideTable: boolean;
}

export interface LiveEditorCallbacks {
  onChange: (markdown: string) => void;
  onSlashTrigger: (open: boolean, coords?: { top: number; left: number }, query?: string) => void;
  /** "[[" note-link autocomplete: open with the text typed after "[[", or close. */
  onWikiTrigger?: (open: boolean, coords?: { top: number; left: number }, query?: string) => void;
  /** Return true to consume the key before ProseMirror handles it (used by the slash menu). */
  onKeyDown?: (e: KeyboardEvent) => boolean;
  onSelectionBubble: (rect: DOMRect | null) => void;
  onContextMenu: (e: MouseEvent, ctx: BlockHitContext | null) => void;
  onBlockHandleMenu: (rect: DOMRect, ctx: BlockHitContext) => void;
  onBlockPlusClick: (rect: DOMRect, ctx: BlockHitContext) => void;
  onWikiLinkClick: (title: string) => void;
  onImageMakeFreeform: (src: string, w: number, h: number, pos: number) => void;
  onEditProgressLabel: (pos: number, current: string) => void;
  onEditToggleSummary: (pos: number, current: string) => void;
  /**
   * Files pasted (Ctrl+V screenshot) or dropped from outside the app. pos is the top-level position
   * to insert at (drop point), or null for "at the caret".
   */
  onFiles?: (files: File[], pos: number | null) => void;
  /** Click on a link inside the text (attachment:// opens the file, http(s) opens with Ctrl+click). */
  onLinkClick?: (href: string, e: MouseEvent) => void;
}

/** dataTransfer types of LernKern's own drags (handled by our code, never pasted as text). */
export const BLOCK_MOVE_MIME = "application/x-lernkern-move";
export const DOCK_BLOCK_MIME = "application/x-lernkern-block";
export const KANBAN_MIME = "application/x-lernkern-kanban";
function isLernkernDrag(e: DragEvent): boolean {
  const types = e.dataTransfer?.types ?? [];
  return [BLOCK_MOVE_MIME, DOCK_BLOCK_MIME, KANBAN_MIME, "application/x-lernkern-sticker", "application/x-lernkern-matrix", "application/x-lernkern-week", "application/x-lernkern-library"].some((t) => types.includes(t));
}
function topPosOf(doc: import("@tiptap/pm/model").Node, index: number): number {
  let pos = 0;
  for (let i = 0; i < index && i < doc.childCount; i++) pos += doc.child(i).nodeSize;
  return pos;
}

/** "- [ ]" with nothing after it is not a task for markdown-it: give it a non-breaking space. */
export function keepEmptyTasks(md: string): string {
  return md.replace(/^(\s*[-*+] \[[ xX]\])[ \t]*$/gm, "$1 " + String.fromCharCode(0xa0));
}

/** Outline text of a heading or a banner block (its title); null for other nodes. */
function headingText(node: { type: { name: string }; textContent: string; attrs: Record<string, unknown> }): string | null {
  if (node.type.name === "heading") return node.textContent.trim();
  if (node.type.name === "bannerBlock") return String(node.attrs.title || "").trim();
  return null;
}

/**
 * A plain left press (no modifier, not a double click) inside a non-empty text selection collapses
 * it to the pressed position before the browser handles the press. Chromium would otherwise start
 * dragging the selected text, and a drag meant to select only moved a drop caret. Presses on
 * non-editable parts (block widgets) and outside the selection are left alone. Returns true when it collapsed.
 */
export function collapseSelectionUnderPress(view: EditorView, event: MouseEvent): boolean {
  if (event.button !== 0 || event.detail > 1 || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return false;
  const sel = view.state.selection;
  if (sel.empty || !(sel instanceof TextSelection)) return false;
  const target = event.target as HTMLElement | null;
  if (target?.closest?.("[contenteditable=\"false\"]")) return false;
  let hit: { pos: number } | null = null;
  try {
    hit = view.posAtCoords({ left: event.clientX, top: event.clientY });
  } catch {
    return false;
  }
  if (!hit || hit.pos < sel.from || hit.pos > sel.to) return false;
  view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(hit.pos))));
  return true;
}

export class LiveNoteEditor {
  public editor: Editor;
  private gutterWrap: HTMLDivElement;
  private dropIndicator: HTMLDivElement;
  private hoveredCtx: BlockHitContext | null = null;
  private hoverCleanup: (() => void) | null = null;
  private draggingTopIndex: number | null = null;
  private dropTargetInfo: { topIndex: number; topPos: number; after: boolean } | null = null;

  private bubbleCb: LiveEditorCallbacks["onSelectionBubble"];

  /**
   * Shows the text toolbar only for a real, visible text selection inside the focused editor.
   * Atom blocks (NodeSelection), collapsed carets and an unfocused editor hide it.
   */
  public refreshBubble() {
    const { state, view } = this.editor;
    const sel = state.selection;
    const domSel = window.getSelection();
    const textSel = !sel.empty && !(sel instanceof NodeSelection) && sel.content().size > 0;
    if (!textSel || !view.hasFocus() || !domSel || domSel.rangeCount === 0 || domSel.isCollapsed) {
      this.bubbleCb(null);
      return;
    }
    const rect = domSel.getRangeAt(0).getBoundingClientRect();
    const host = (view.dom.closest(".editor-scroll") as HTMLElement | null)?.getBoundingClientRect();
    // Hide instead of floating over the top bar when the selection is scrolled out of view
    const visible = rect.width > 4 && (!host || (rect.bottom > host.top && rect.top < host.bottom));
    this.bubbleCb(visible ? rect : null);
  }

  constructor(mountEl: HTMLElement, initialMarkdown: string, cb: LiveEditorCallbacks) {
    this.bubbleCb = cb.onSelectionBubble;
    const ResizableImg = createResizableImageExtension({
      onMakeFreeform: cb.onImageMakeFreeform,
    });
    const ProgressExt = createProgressBlockExtension(cb.onEditProgressLabel);
    const ToggleExt = createToggleCardExtension(cb.onEditToggleSummary);

    this.editor = new Editor({
      element: mountEl,
      extensions: [
        // StarterKit v3 already bundles Underline + Link; adding them again triggers duplicate-name warnings
        StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: { openOnClick: false, protocols: ["attachment"], isAllowedUri: (url, ctx) => url.startsWith("attachment://") || ctx.defaultValidate(url) }, dropcursor: { class: "lk-dropcursor", width: 2, color: "#2383e2" } }),
        TextColorMark,
        SmartHighlight.configure({ multicolor: true }),
        TaskList,
        TaskItem.configure({ nested: true }),
        RichTable.configure({ resizable: true }),
        TableRow,
        ColoredTableHeader,
        ColoredTableCell,
        ResizableImg.configure({ inline: false, allowBase64: true }),
        // Ctrl+Shift+L belongs to the sidebar toggle; align-left stays in the toolbar
        TextAlign.extend({
          addKeyboardShortcuts() {
            const keys = { ...(this.parent?.() ?? {}) } as Record<string, () => boolean>;
            delete keys["Mod-Shift-l"];
            return keys;
          },
        }).configure({ types: ["heading", "paragraph"] }),
        Placeholder.configure({
          placeholder: t("ed.placeholder"),
        }),
        WikiLinkPill,
        CalloutBlock,
        ProgressExt,
        ToggleExt,
        ChartBlock,
        MetricBlock,
        StepsBlock,
        CompareBlock,
        QuoteBlock,
        ColumnsBlock,
        ColumnBlock,
        ...MORE_BLOCKS,
        ...LIFE_BLOCKS,
        Markdown.configure({
          html: true,
          bulletListMarker: "-",
          tightLists: true,
          transformPastedText: true,
        }),
      ],
      content: keepEmptyTasks(initialMarkdown),
      editorProps: {
        handleKeyDown: (_view, event) => (cb.onKeyDown ? cb.onKeyDown(event) : false),
        handleDOMEvents: {
          // v0.24.3: pressing inside already selected text and dragging made the browser drag that
          // text (only a moving caret was seen) instead of starting a new selection: it took a second
          // try. Collapse the selection under the pointer first, so the press always starts a new one.
          mousedown: (view, event) => {
            collapseSelectionUnderPress(view, event);
            return false;
          },
        },
        // Our own drags (block handle, dock tiles, kanban cards) are handled by LernKern itself:
        // without this ProseMirror would also paste their text/plain payload at the drop point.
        handleDrop: (view, event) => {
          const de = event as DragEvent;
          if (this.draggingTopIndex !== null || isLernkernDrag(de)) return true;
          const files = Array.from(de.dataTransfer?.files ?? []);
          if (files.length && cb.onFiles) {
            cb.onFiles(files, this.dropPosAtY(de.clientY));
            return true;
          }
          void view;
          return false;
        },
        handlePaste: (_view, event) => {
          const items = Array.from(event.clipboardData?.items ?? []);
          const files = items
            .filter((it) => it.kind === "file")
            .map((it) => it.getAsFile())
            .filter((x): x is File => !!x);
          // Copying an image from a web page also puts HTML on the clipboard: prefer the real file
          if (files.length && cb.onFiles) {
            cb.onFiles(files, null);
            return true;
          }
          return false;
        },
      },
      onUpdate: ({ editor }) => {
        cb.onChange(this.getMarkdown());
        const slash = this.getSlashQuery();
        if (slash !== null) {
          const coords = editor.view.coordsAtPos(editor.state.selection.from);
          cb.onSlashTrigger(true, { top: coords.bottom + 6, left: coords.left }, slash);
        } else {
          cb.onSlashTrigger(false);
        }
        const wiki = this.getWikiQuery();
        if (wiki !== null) {
          const coords = editor.view.coordsAtPos(editor.state.selection.from);
          cb.onWikiTrigger?.(true, { top: coords.bottom + 6, left: coords.left }, wiki);
        } else {
          cb.onWikiTrigger?.(false);
        }
      },
      onSelectionUpdate: () => this.refreshBubble(),
      onBlur: ({ event }) => {
        // Keep the toolbar while the user works inside it (colour picker inputs, dropdowns)
        const to = (event as FocusEvent).relatedTarget as HTMLElement | null;
        if (to?.closest?.("#bubbleMenu")) return;
        cb.onSelectionBubble(null);
      },
      onFocus: () => this.refreshBubble(),
    });

    // Notion-style left gutter (+ add & drag handle) + blue drop guideline
    this.gutterWrap = document.createElement("div");
    this.gutterWrap.className = "block-gutter-wrap";
    this.gutterWrap.innerHTML = `
      <button type="button" class="block-gutter-btn block-plus-btn" title="${t("ed.addBelow")}">${icons.plus}</button>
      <button type="button" class="block-gutter-btn block-drag-btn" draggable="true" title="${t("ed.dragOrMenu")}">${icons.dots}</button>
    `;
    mountEl.style.position = "relative";
    mountEl.appendChild(this.gutterWrap);

    this.dropIndicator = document.createElement("div");
    this.dropIndicator.className = "block-drop-indicator";
    mountEl.appendChild(this.dropIndicator);

    const plusBtn = this.gutterWrap.querySelector<HTMLButtonElement>(".block-plus-btn")!;
    const dragBtn = this.gutterWrap.querySelector<HTMLButtonElement>(".block-drag-btn")!;

    plusBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (this.hoveredCtx) {
        cb.onBlockPlusClick(plusBtn.getBoundingClientRect(), this.hoveredCtx);
      }
    });

    dragBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (this.hoveredCtx) {
        cb.onBlockHandleMenu(dragBtn.getBoundingClientRect(), this.hoveredCtx);
      }
    });

    let draggedEl: HTMLElement | null = null;
    const endBlockDrag = () => {
      this.draggingTopIndex = null;
      this.dropTargetInfo = null;
      this.dropIndicator.classList.remove("visible");
      draggedEl?.classList.remove("lk-block-dragging");
      draggedEl = null;
      mountEl.classList.remove("lk-dragging-block");
      stopAutoScroll();
    };

    // The block under the handle when it is pressed. A fast pull can cross the next line before the
    // browser starts the drag, and the handle would then follow the pointer to that block.
    let pressedCtx: BlockHitContext | null = null;
    dragBtn.addEventListener("mousedown", () => {
      pressedCtx = this.hoveredCtx;
    });
    const clearPressed = () => {
      pressedCtx = null;
    };
    window.addEventListener("mouseup", clearPressed);

    dragBtn.addEventListener("dragstart", (e) => {
      // The handle belongs to the hovered block; refuse a stale context (doc edited since hovering)
      const ctx = pressedCtx ?? this.hoveredCtx;
      pressedCtx = null;
      const doc = this.editor.state.doc;
      const stale =
        !ctx ||
        ctx.topIndex >= doc.childCount ||
        topPosOf(doc, ctx.topIndex) !== ctx.topPos ||
        doc.child(ctx.topIndex).type.name !== ctx.topType;
      if (stale || !ctx || !e.dataTransfer) {
        e.preventDefault();
        return;
      }
      this.draggingTopIndex = ctx.topIndex;
      // Custom type only: a text/plain payload would be pasted by any editor it is dropped on
      e.dataTransfer.setData(BLOCK_MOVE_MIME, String(ctx.topIndex));
      e.dataTransfer.effectAllowed = "move";
      const el = this.editor.view.nodeDOM(ctx.topPos);
      if (el instanceof HTMLElement) {
        draggedEl = el;
        const r = el.getBoundingClientRect();
        e.dataTransfer.setDragImage(el, Math.min(24, r.width / 2), Math.min(16, r.height / 2));
        // Dim the original only after the browser has captured the drag image
        requestAnimationFrame(() => draggedEl?.classList.add("lk-block-dragging"));
      }
      mountEl.classList.add("lk-dragging-block");
      this.bubbleCb(null);
    });

    dragBtn.addEventListener("dragend", endBlockDrag);

    /** Gap between two top-level blocks nearest to the pointer: insert index + guide line position. */
    const computeDropTarget = (clientY: number) => {
      const { doc } = this.editor.state;
      const hostRect = mountEl.getBoundingClientRect();
      let best: { topIndex: number; topPos: number; after: boolean; dist: number; lineY: number } | null = null;
      doc.forEach((_child, pos, i) => {
        const domNode = this.editor.view.nodeDOM(pos);
        if (!(domNode instanceof HTMLElement)) return;
        const r = domNode.getBoundingClientRect();
        if (!r.height) return;
        // Distance to the block itself (0 when the pointer is inside it), so tall blocks win over
        // small neighbours whose middle happens to be closer.
        const dist = clientY < r.top ? r.top - clientY : clientY > r.bottom ? clientY - r.bottom : 0;
        if (!best || dist < best.dist) {
          const after = clientY >= (r.top + r.bottom) / 2;
          best = { topIndex: i, topPos: pos, after, dist, lineY: (after ? r.bottom + 3 : r.top - 3) - hostRect.top };
        }
      });
      return best as { topIndex: number; topPos: number; after: boolean; dist: number; lineY: number } | null;
    };

    // Auto-scroll the page while dragging near its top/bottom edge
    const scroller = (mountEl.closest(".editor-scroll") as HTMLElement | null) ?? mountEl;
    let scrollSpeed = 0;
    let scrollRaf = 0;
    const scrollTick = () => {
      if (!scrollSpeed) {
        scrollRaf = 0;
        return;
      }
      scroller.scrollTop += scrollSpeed;
      scrollRaf = requestAnimationFrame(scrollTick);
    };
    const updateAutoScroll = (clientY: number) => {
      const r = scroller.getBoundingClientRect();
      const zone = 60;
      if (clientY < r.top + zone) scrollSpeed = -Math.ceil(((r.top + zone - clientY) / zone) * 14);
      else if (clientY > r.bottom - zone) scrollSpeed = Math.ceil(((clientY - (r.bottom - zone)) / zone) * 14);
      else scrollSpeed = 0;
      if (scrollSpeed && !scrollRaf) scrollRaf = requestAnimationFrame(scrollTick);
    };
    function stopAutoScroll() {
      scrollSpeed = 0;
      if (scrollRaf) cancelAnimationFrame(scrollRaf);
      scrollRaf = 0;
    }

    /**
     * Pointer over a column (2/3-column block): the drop goes inside that column, between its blocks.
     * `pos` is the absolute position of the column child the line is drawn at.
     */
    const columnDropTarget = (e: DragEvent) => {
      const hit = e.target instanceof Element ? e.target.closest(".lk-column") : null;
      if (!(hit instanceof HTMLElement) || !mountEl.contains(hit)) return null;
      const view = this.editor.view;
      let inner: number;
      try {
        inner = view.posAtDOM(hit, 0);
      } catch {
        return null;
      }
      const doc = view.state.doc;
      const col = doc.nodeAt(inner - 1);
      if (!col || col.type.name !== "columnBlock") return null;
      // a columns block cannot go into one of its own columns
      if (this.draggingTopIndex !== null) {
        const from = topPosOf(doc, this.draggingTopIndex);
        const moving = doc.child(this.draggingTopIndex);
        if (inner > from && inner < from + moving.nodeSize) return null;
      }
      const hostRect = mountEl.getBoundingClientRect();
      const colRect = hit.getBoundingClientRect();
      let best: { pos: number; after: boolean; dist: number; lineY: number } | null = null;
      col.forEach((_child, off) => {
        const pos = inner + off;
        const d = view.nodeDOM(pos);
        if (!(d instanceof HTMLElement)) return;
        const r = d.getBoundingClientRect();
        if (!r.height) return;
        const dist = e.clientY < r.top ? r.top - e.clientY : e.clientY > r.bottom ? e.clientY - r.bottom : 0;
        if (!best || dist < best.dist) {
          const after = e.clientY >= (r.top + r.bottom) / 2;
          best = { pos, after, dist, lineY: (after ? r.bottom + 3 : r.top - 3) - hostRect.top };
        }
      });
      const b = best as { pos: number; after: boolean; dist: number; lineY: number } | null;
      return b ? { ...b, left: colRect.left - hostRect.left, width: colRect.width } : null;
    };
    const resetIndicatorWidth = () => {
      this.dropIndicator.style.left = "";
      this.dropIndicator.style.width = "";
    };

    const handleDragOver = (e: DragEvent) => {
      const types = e.dataTransfer?.types ?? [];
      const isBlockMove = this.draggingTopIndex !== null;
      if (!isBlockMove && !types.includes(DOCK_BLOCK_MIME)) return;
      e.preventDefault();
      // a block from the right panel: only our blue guide line, not ProseMirror's text cursor too
      mountEl.classList.add("lk-dragging-block");
      if (e.dataTransfer) e.dataTransfer.dropEffect = isBlockMove ? "move" : "copy";
      updateAutoScroll(e.clientY);
      const colTarget = columnDropTarget(e);
      if (colTarget) {
        this.dropIndicator.style.top = `${Math.max(0, colTarget.lineY)}px`;
        this.dropIndicator.style.left = `${colTarget.left}px`;
        this.dropIndicator.style.width = `${colTarget.width}px`;
        this.dropIndicator.classList.add("visible");
        return;
      }
      resetIndicatorWidth();
      const target = computeDropTarget(e.clientY);
      if (!target) return;
      this.dropTargetInfo = { topIndex: target.topIndex, topPos: target.topPos, after: target.after };
      // No guide line where dropping would change nothing (directly above/below the dragged block)
      const insertAt = target.topIndex + (target.after ? 1 : 0);
      const noop = isBlockMove && (insertAt === this.draggingTopIndex || insertAt === this.draggingTopIndex! + 1);
      this.dropIndicator.style.top = `${Math.max(0, target.lineY)}px`;
      this.dropIndicator.classList.toggle("visible", !noop);
    };

    const handleDrop = (e: DragEvent) => {
      const extAction = e.dataTransfer?.getData(DOCK_BLOCK_MIME);
      if (this.draggingTopIndex === null && !extAction) return;
      e.preventDefault();
      e.stopPropagation();
      const colTarget = columnDropTarget(e);
      const target = computeDropTarget(e.clientY) || this.dropTargetInfo;
      const fromIdx = this.draggingTopIndex;
      endBlockDrag();
      resetIndicatorWidth();

      if (colTarget) {
        if (fromIdx !== null) this.moveTopBlockInto(fromIdx, colTarget.pos, colTarget.after);
        else if (extAction) this.insertBlockAtTopPos(extAction, colTarget.pos, colTarget.after);
      } else if (fromIdx !== null) {
        if (target) {
          const insertAt = target.topIndex + (target.after ? 1 : 0);
          // Removing the block first shifts every later index up by one
          const dest = fromIdx < insertAt ? insertAt - 1 : insertAt;
          if (dest !== fromIdx) this.reorderTopBlock(fromIdx, dest, true);
        }
      } else if (extAction) {
        if (target) this.insertBlockAtTopPos(extAction, target.topPos, target.after);
        else this.applyAction(extAction);
      }
      this.gutterWrap.classList.remove("visible");
      this.hoveredCtx = null;
    };

    mountEl.addEventListener("dragover", handleDragOver);
    mountEl.addEventListener("drop", handleDrop);
    mountEl.addEventListener("dragleave", (e) => {
      if (!mountEl.contains(e.relatedTarget as globalThis.Node)) {
        this.dropIndicator.classList.remove("visible");
        if (this.draggingTopIndex === null) mountEl.classList.remove("lk-dragging-block");
        stopAutoScroll();
      }
    });
    // A block dropped outside the page (sidebar, another window) must not leave a stale drag state
    const onWindowDrop = () => {
      if (this.draggingTopIndex !== null) endBlockDrag();
      else mountEl.classList.remove("lk-dragging-block");
    };
    window.addEventListener("drop", onWindowDrop);
    // a dock tile drag cancelled with Esc or dropped elsewhere
    window.addEventListener("dragend", onWindowDrop);

    const dom = this.editor.view.dom;

    // Notion-style table edge buttons: "+" bar under the table (new row) and right of it (new column).
    // (The old CSS `tr:hover::before` "+" became an extra table cell and shifted the columns on hover.)
    const rowBar = document.createElement("button");
    rowBar.type = "button";
    rowBar.className = "tbl-edge-btn tbl-edge-row";
    rowBar.title = t("ed.addRow");
    rowBar.innerHTML = icons.plus;
    const colBar = document.createElement("button");
    colBar.type = "button";
    colBar.className = "tbl-edge-btn tbl-edge-col";
    colBar.title = t("ed.addCol");
    colBar.innerHTML = icons.plus;
    mountEl.appendChild(rowBar);
    mountEl.appendChild(colBar);
    let hoveredTable: HTMLTableElement | null = null;
    let hideTimer: number | undefined;
    const placeTableBars = (table: HTMLTableElement) => {
      const host = mountEl.getBoundingClientRect();
      const r = table.getBoundingClientRect();
      const scroller = table.closest<HTMLElement>(".tableWrapper") || table;
      const visibleRight = Math.min(r.right, scroller.getBoundingClientRect().right);
      rowBar.style.cssText = `left:${r.left - host.left}px; top:${r.bottom - host.top + 3}px; width:${visibleRight - r.left}px;`;
      colBar.style.cssText = `left:${visibleRight - host.left + 3}px; top:${r.top - host.top}px; height:${r.height}px;`;
    };
    const showTableBars = (table: HTMLTableElement) => {
      window.clearTimeout(hideTimer);
      hoveredTable = table;
      placeTableBars(table);
      rowBar.classList.add("visible");
      colBar.classList.add("visible");
    };
    const hideTableBars = () => {
      window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(() => {
        rowBar.classList.remove("visible");
        colBar.classList.remove("visible");
        hoveredTable = null;
      }, 220);
    };
    [rowBar, colBar].forEach((b) => {
      b.addEventListener("mouseenter", () => window.clearTimeout(hideTimer));
      b.addEventListener("mouseleave", hideTableBars);
      b.addEventListener("mousedown", (e) => e.preventDefault());
    });
    const tablePosOf = (table: HTMLTableElement): number | null => {
      const inner = this.editor.view.posAtDOM(table, 0);
      const $p = this.editor.state.doc.resolve(inner);
      for (let d = $p.depth; d >= 0; d--) {
        if ($p.node(d).type.name === "table") return d === 0 ? 0 : $p.before(d);
      }
      return null;
    };
    rowBar.addEventListener("click", () => {
      if (!hoveredTable) return;
      const pos = tablePosOf(hoveredTable);
      if (pos !== null) this.addTableEdge(pos, "row");
      requestAnimationFrame(() => hoveredTable && placeTableBars(hoveredTable));
    });
    colBar.addEventListener("click", () => {
      if (!hoveredTable) return;
      const pos = tablePosOf(hoveredTable);
      if (pos !== null) this.addTableEdge(pos, "col");
      requestAnimationFrame(() => hoveredTable && placeTableBars(hoveredTable));
    });

    dom.addEventListener("mousemove", (e) => {
      const table = (e.target as HTMLElement).closest?.("table") as HTMLTableElement | null;
      if (table) showTableBars(table);
      else if (hoveredTable) hideTableBars();
    });

    // The handle follows the mouse anywhere over the page (margins and gaps between blocks
    // included), like Notion: the block is picked by the pointer's height, not by exact hit.
    const hoverHost = (mountEl.closest(".editor-scroll") as HTMLElement | null) ?? mountEl;
    const onHostMove = (e: MouseEvent) => {
      if (this.draggingTopIndex !== null) return;
      // the handle is held down: keep it on its block until the drag starts
      if (pressedCtx && e.buttons & 1) return;
      if (this.gutterWrap.contains(e.target as globalThis.Node)) return;
      const ctx = this.blockCtxAtY(e.clientY);
      if (!ctx) {
        this.gutterWrap.classList.remove("visible");
        return;
      }
      this.hoveredCtx = ctx;
      const topDom = this.editor.view.nodeDOM(ctx.topPos);
      if (topDom instanceof HTMLElement) {
        const hostRect = mountEl.getBoundingClientRect();
        const blockRect = topDom.getBoundingClientRect();
        // Center the handle on the block's first line (headings are taller than body text)
        const cs = getComputedStyle(topDom);
        const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.5 || 24;
        const firstLine = Math.min(blockRect.height, lh);
        const offset = (parseFloat(cs.paddingTop) || 0) + Math.max(0, firstLine / 2 - 12);
        this.gutterWrap.style.top = `${Math.max(0, blockRect.top - hostRect.top + offset)}px`;
        this.gutterWrap.classList.add("visible");
      }
    };
    const onHostLeave = (e: MouseEvent) => {
      const to = e.relatedTarget as HTMLElement | null;
      if (to && (this.gutterWrap.contains(to) || to.closest?.(".tbl-edge-btn"))) return;
      this.gutterWrap.classList.remove("visible");
      hideTableBars();
    };
    hoverHost.addEventListener("mousemove", onHostMove);
    // The toolbar is position:fixed: follow the selection while the page scrolls
    // (only when it is open: a single rect read per scroll event, no layout writes)
    const onHostScroll = () => {
      if (this.editor.isDestroyed || this.editor.state.selection.empty) return;
      this.refreshBubble();
    };
    hoverHost.addEventListener("scroll", onHostScroll, { passive: true });
    hoverHost.addEventListener("mouseleave", onHostLeave);
    this.hoverCleanup = () => {
      window.removeEventListener("mouseup", clearPressed);
      window.removeEventListener("drop", onWindowDrop);
      window.removeEventListener("dragend", onWindowDrop);
      stopAutoScroll();
      hoverHost.removeEventListener("mousemove", onHostMove);
      hoverHost.removeEventListener("scroll", onHostScroll);
      this.bubbleCb(null);
      hoverHost.removeEventListener("mouseleave", onHostLeave);
    };
    dom.addEventListener("mouseleave", (e) => {
      const to = e.relatedTarget as HTMLElement | null;
      if (to?.closest?.(".tbl-edge-btn")) return;
      if (hoveredTable) hideTableBars();
    });

    dom.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const ctx = this.inspectTarget(e);
      cb.onContextMenu(e, ctx);
    });

    dom.addEventListener("click", (e) => {
      const target = e.target as HTMLElement;
      const pill = target.closest<HTMLElement>("[data-wikilink]");
      if (pill) {
        e.preventDefault();
        const title = pill.getAttribute("data-wikilink");
        if (title) cb.onWikiLinkClick(title);
        return;
      }
      const a = target.closest<HTMLAnchorElement>("a[href]");
      if (a && dom.contains(a)) {
        e.preventDefault();
        cb.onLinkClick?.(a.getAttribute("href") || "", e);
      }
    });
  }

  private inspectTarget(e: MouseEvent): BlockHitContext | null {
    const target = e.target as HTMLElement;
    const imgWrap = target.closest<HTMLElement>(".inline-img-wrap");
    if (imgWrap) {
      const pos = this.editor.view.posAtDOM(imgWrap, 0);
      const node = this.editor.state.doc.nodeAt(pos) || this.editor.state.doc.resolve(pos).nodeAfter;
      if (node && node.type.name === "image") {
        const $p = this.editor.state.doc.resolve(pos);
        return {
          topIndex: $p.index(0),
          topPos: $p.depth >= 1 ? $p.before(1) : pos,
          topType: "image",
          targetType: "image",
          targetPos: pos,
          attrs: { ...node.attrs },
          textContent: "",
          insideTable: false,
        };
      }
    }
    // Atom blocks (cards full of inputs): find the block from the DOM, never from coordinates,
    // which can resolve to the neighbouring block and make "Sil" delete the wrong thing.
    const topAtom = this.topAtomFromDom(target);
    if (topAtom) return topAtom;
    return this.inspectAtCoords(e.clientX, e.clientY);
  }

  private topAtomFromDom(target: HTMLElement | null): BlockHitContext | null {
    const { state, view } = this.editor;
    let el: HTMLElement | null = target;
    while (el && el.parentElement !== view.dom) el = el.parentElement;
    if (!el) return null;
    let found: BlockHitContext | null = null;
    state.doc.forEach((node, pos, index) => {
      if (found || !node.isAtom || view.nodeDOM(pos) !== el) return;
      found = {
        topIndex: index,
        topPos: pos,
        topType: node.type.name,
        targetType: node.type.name,
        targetPos: pos,
        attrs: { ...node.attrs },
        textContent: node.textContent,
        insideTable: false,
      };
    });
    return found;
  }

  /** Top-level block nearest to the pointer's height (null when far below the last block). */
  private blockCtxAtY(y: number): BlockHitContext | null {
    const { state, view } = this.editor;
    let best: { node: import("@tiptap/pm/model").Node; pos: number; index: number } | null = null;
    let bestDist = Infinity;
    let lastBottom = -Infinity;
    state.doc.forEach((node, pos, index) => {
      const el = view.nodeDOM(pos);
      if (!(el instanceof HTMLElement)) return;
      const r = el.getBoundingClientRect();
      if (!r.height) return;
      lastBottom = Math.max(lastBottom, r.bottom);
      const d = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
      if (d < bestDist) {
        bestDist = d;
        best = { node, pos, index };
      }
    });
    if (!best || y > lastBottom + 48) return null;
    const { node, pos, index } = best as { node: import("@tiptap/pm/model").Node; pos: number; index: number };
    return {
      topIndex: index,
      topPos: pos,
      topType: node.type.name,
      targetType: node.type.name,
      targetPos: pos,
      attrs: { ...node.attrs },
      textContent: node.textContent,
      insideTable: node.type.name === "table",
    };
  }

  private inspectAtCoords(x: number, y: number): BlockHitContext | null {
    const hit = this.editor.view.posAtCoords({ left: x, top: y });
    if (!hit) return null;
    const doc = this.editor.state.doc;
    const $pos = doc.resolve(hit.pos);
    if ($pos.depth === 0) {
      const after = $pos.nodeAfter;
      if (!after) return null;
      return {
        topIndex: $pos.index(0),
        topPos: hit.pos,
        topType: after.type.name,
        targetType: after.type.name,
        targetPos: hit.pos,
        attrs: { ...after.attrs },
        textContent: after.textContent,
        insideTable: after.type.name === "table",
      };
    }

    const topPos = $pos.before(1);
    const topNode = doc.nodeAt(topPos);
    if (!topNode) return null;

    let insideTable = topNode.type.name === "table";
    let targetType = topNode.type.name;
    let targetPos = topPos;
    let attrs: Record<string, unknown> = { ...topNode.attrs };
    let textContent = topNode.textContent;

    for (let d = $pos.depth; d >= 1; d--) {
      const n = $pos.node(d);
      if (
        [
          "wikiLink",
          "progressBlock",
          "calloutBlock",
          "toggleCard",
          "chartBlock",
          "metricBlock",
          "stepsBlock",
          "compareBlock",
          "quoteBlock",
          ...MORE_BLOCK_TYPES,
          ...LIFE_BLOCK_TYPES,
          "codeBlock",
          "image",
        ].includes(n.type.name)
      ) {
        targetType = n.type.name;
        targetPos = $pos.before(d);
        attrs = { ...n.attrs };
        textContent = n.textContent;
        break;
      }
      if (n.type.name === "table") insideTable = true;
    }

    return {
      topIndex: $pos.index(0),
      topPos,
      topType: topNode.type.name,
      targetType,
      targetPos,
      attrs,
      textContent,
      insideTable,
    };
  }

  public deleteNodeAt(pos: number) {
    const node = this.editor.state.doc.nodeAt(pos);
    if (!node) return;
    this.editor.view.dispatch(this.editor.state.tr.delete(pos, pos + node.nodeSize));
  }

  public updateNodeAttrsAt(pos: number, attrs: Record<string, unknown>) {
    const node = this.editor.state.doc.nodeAt(pos);
    if (!node) return;
    this.editor.view.dispatch(this.editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...attrs }));
  }

  public duplicateTopBlock(topPos: number) {
    const node = this.editor.state.doc.nodeAt(topPos);
    if (!node) return;
    this.editor.view.dispatch(this.editor.state.tr.insert(topPos + node.nodeSize, node.copy(node.content)));
  }

  public moveTopBlock(topIndex: number, dir: -1 | 1) {
    this.reorderTopBlock(topIndex, topIndex + dir, true);
  }

  /** Ctrl+Shift+↑/↓: moves the block holding the caret up/down and keeps the caret inside it. */
  public moveCaretBlock(dir: -1 | 1): boolean {
    const { state } = this.editor;
    const sel = state.selection;
    const { $from } = sel;
    if (sel instanceof NodeSelection && $from.depth === 0) {
      // A selected atom block (chart, kanban, ...) moves as a whole and stays selected
      const from = $from.index(0);
      const to = from + dir;
      if (to < 0 || to >= state.doc.childCount) return true;
      this.reorderTopBlock(from, to, true);
      return true;
    }
    if ($from.depth < 1) return false;
    const from = $from.index(0);
    const to = from + dir;
    if (to < 0 || to >= state.doc.childCount) return true;
    const offsetInBlock = $from.pos - $from.before(1);
    this.reorderTopBlock(from, to);
    const doc = this.editor.state.doc;
    let start = 0;
    for (let i = 0; i < to; i++) start += doc.child(i).nodeSize;
    const pos = Math.min(start + offsetInBlock, start + doc.child(to).nodeSize - 1);
    try {
      this.editor.view.dispatch(this.editor.state.tr.setSelection(TextSelection.near(doc.resolve(pos))).scrollIntoView());
    } catch {
      /* atom block: leave the selection where ProseMirror put it */
    }
    this.editor.view.focus();
    return true;
  }

  /** Top-level insert position for the gap nearest to a pointer height (drops from outside the app). */
  public dropPosAtY(clientY: number): number {
    const { doc } = this.editor.state;
    let best = doc.content.size;
    let bestDist = Infinity;
    doc.forEach((node, pos) => {
      const el = this.editor.view.nodeDOM(pos);
      if (!(el instanceof HTMLElement)) return;
      const r = el.getBoundingClientRect();
      if (!r.height) return;
      const dist = clientY < r.top ? r.top - clientY : clientY > r.bottom ? clientY - r.bottom : 0;
      if (dist < bestDist) {
        bestDist = dist;
        best = clientY >= (r.top + r.bottom) / 2 ? pos + node.nodeSize : pos;
      }
    });
    return best;
  }

  /** Where a new block goes when no position is given: an empty caret line is reused, else below the caret's block. */
  private caretInsertPos(): { pos: number; replaceEmpty: boolean } {
    const { selection, doc } = this.editor.state;
    if (selection instanceof NodeSelection && selection.$from.depth === 0) {
      return { pos: selection.to, replaceEmpty: false };
    }
    const $f = selection.$from;
    if ($f.depth === 0) return { pos: Math.min($f.pos, doc.content.size), replaceEmpty: false };
    const top = $f.node(1);
    const topPos = $f.before(1);
    if (top.type.name === "paragraph" && top.content.size === 0) return { pos: topPos, replaceEmpty: true };
    return { pos: topPos + top.nodeSize, replaceEmpty: false };
  }

  /**
   * Inserts block nodes (images, file links) at a top-level position, or at the caret when pos is null.
   * Returns the position right after them, so several files land in order.
   */
  private insertTopNodes(nodes: import("@tiptap/pm/model").Node[], pos: number | null): number {
    const { state } = this.editor;
    let at = pos;
    let replaceTo: number | null = null;
    if (at === null) {
      const c = this.caretInsertPos();
      at = c.pos;
      if (c.replaceEmpty) replaceTo = at + 2;
    }
    at = Math.max(0, Math.min(at, state.doc.content.size));
    const tr = replaceTo !== null ? state.tr.replaceWith(at, replaceTo, nodes) : state.tr.insert(at, nodes);
    const end = at + nodes.reduce((n, x) => n + x.nodeSize, 0);
    // Leave an editable line after the inserted content when it is the last thing on the page
    if (end >= tr.doc.content.size) tr.insert(end, state.schema.nodes.paragraph.create());
    try {
      tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(end + 1, tr.doc.content.size))));
    } catch {
      /* keep mapped selection */
    }
    this.editor.view.dispatch(tr.scrollIntoView());
    return end;
  }

  public insertImageAt(src: string, pos: number | null, alt = "", width?: string): number {
    const { schema } = this.editor.state;
    const node = schema.nodes.image.create({ src, alt, ...(width ? { width } : {}) });
    return this.insertTopNodes([node], pos);
  }

  /**
   * Adds files to the note's first library block (skipping ones already on it), or puts a new
   * library block at the caret when the note has none. Returns how many were added.
   */
  public addToLibrary(items: { f?: string; u?: string; n: string; s?: number; d?: string }[]): number {
    const { state } = this.editor;
    let found: { pos: number; attrs: Record<string, unknown> } | null = null;
    state.doc.descendants((node, pos) => {
      if (found) return false;
      if (node.type.name === "libraryBlock") {
        found = { pos, attrs: node.attrs };
        return false;
      }
      return true;
    });
    if (found) {
      const { pos, attrs } = found as { pos: number; attrs: Record<string, unknown> };
      let list: { f?: string; u?: string }[] = [];
      try {
        const v = JSON.parse(String(attrs.items || "[]"));
        if (Array.isArray(v)) list = v;
      } catch {
        /* broken list: start fresh */
      }
      const have = new Set(list.map((x) => x.f || x.u));
      const add = items.filter((x) => !have.has(x.f || x.u));
      if (!add.length) return 0;
      this.editor.view.dispatch(state.tr.setNodeMarkup(pos, undefined, { ...attrs, items: JSON.stringify([...list, ...add]) }));
      return add.length;
    }
    const type = state.schema.nodes.libraryBlock;
    if (!type) return 0;
    this.insertTopNodes([type.create({ items: JSON.stringify(items) })], null);
    return items.length;
  }

  /** A paragraph with a clickable "📎 name" link to a file stored in the vault's Ekler folder. */
  public insertAttachmentLinkAt(savedName: string, label: string, pos: number | null): number {
    const { schema } = this.editor.state;
    const link = schema.marks.link.create({ href: `attachment://${savedName}` });
    const para = schema.nodes.paragraph.create(null, [schema.text(`📎 ${label}`, [link])]);
    return this.insertTopNodes([para], pos);
  }

  /**
   * Moves top-level block fromIdx so it ends up at index toIdx. Uses one delete+insert step
   * (not a whole-document replace), so the other blocks keep their DOM, scroll position and state,
   * and a single Ctrl+Z undoes the move.
   */
  public reorderTopBlock(fromIdx: number, toIdx: number, selectMoved = false) {
    const { state } = this.editor;
    const doc = state.doc;
    if (fromIdx < 0 || toIdx < 0 || fromIdx >= doc.childCount || toIdx >= doc.childCount || fromIdx === toIdx) return;
    const node = doc.child(fromIdx);
    const fromPos = topPosOf(doc, fromIdx);
    const tr = state.tr.delete(fromPos, fromPos + node.nodeSize);
    const insertPos = topPosOf(tr.doc, toIdx);
    tr.insert(insertPos, node);
    if (selectMoved) {
      try {
        tr.setSelection(
          node.isAtom || !node.isTextblock
            ? NodeSelection.create(tr.doc, insertPos)
            : TextSelection.create(tr.doc, insertPos + node.nodeSize - 1),
        );
      } catch {
        /* keep the mapped selection */
      }
    }
    this.editor.view.dispatch(tr.scrollIntoView());
    if (selectMoved) this.focusAfterMove();
  }

  /**
   * After a block is moved with the mouse, the focus is on the handle or a menu. The browser's own
   * caret still sat where the moved line used to be, and the next click on the moved line could leave
   * it there: typing then went into the line that took its old place. Focusing the editor writes the
   * caret into the moved block.
   */
  private focusAfterMove() {
    if (this.editor.isDestroyed) return;
    this.editor.view.focus();
  }

  /** Moves a top-level block into a column, before or after the column child at `childPos`. */
  public moveTopBlockInto(fromIdx: number, childPos: number, after: boolean) {
    const { state } = this.editor;
    const doc = state.doc;
    if (fromIdx < 0 || fromIdx >= doc.childCount) return;
    const node = doc.child(fromIdx);
    const fromPos = topPosOf(doc, fromIdx);
    const target = doc.nodeAt(childPos);
    if (!target || (childPos >= fromPos && childPos < fromPos + node.nodeSize)) return;
    const insertAt = after ? childPos + target.nodeSize : childPos;
    const tr = state.tr.delete(fromPos, fromPos + node.nodeSize);
    const at = tr.mapping.map(insertAt);
    tr.insert(at, node);
    try {
      tr.setSelection(node.isTextblock ? TextSelection.create(tr.doc, at + node.nodeSize - 1) : NodeSelection.create(tr.doc, at));
    } catch {
      /* keep the mapped selection */
    }
    this.editor.view.dispatch(tr.scrollIntoView());
    this.focusAfterMove();
  }

  /**
   * Notion "+" button: open the slash menu on an empty line below the block
   * (or on the block itself when it is an empty paragraph).
   */
  public startSlashBelow(topPos: number) {
    const { doc } = this.editor.state;
    const node = doc.nodeAt(topPos);
    if (!node) return;
    if (node.type.name === "paragraph" && node.content.size === 0) {
      this.editor.chain().focus().setTextSelection(topPos + 1).insertContent("/").run();
      return;
    }
    const after = topPos + node.nodeSize;
    this.editor
      .chain()
      .focus()
      .insertContentAt(after, { type: "paragraph", content: [{ type: "text", text: "/" }] })
      .setTextSelection(after + 2)
      .run();
  }

  /** Selects the whole text of a top-level block, so block-menu actions apply to that block, not to the caret. */
  public selectBlock(topPos: number): boolean {
    const { doc } = this.editor.state;
    const node = doc.nodeAt(topPos);
    if (!node) return false;
    if (node.isAtom || !node.isBlock || node.content.size === 0) {
      if (node.type.name === "paragraph") this.editor.commands.setTextSelection(topPos + 1);
      return node.type.name === "paragraph";
    }
    const sel = TextSelection.between(doc.resolve(topPos + 1), doc.resolve(topPos + node.nodeSize - 1));
    this.editor.view.dispatch(this.editor.state.tr.setSelection(sel));
    this.editor.view.focus();
    return true;
  }

  /** "Turn into" from the block handle menu. */
  public turnBlockInto(topPos: number, action: string) {
    const node = this.editor.state.doc.nodeAt(topPos);
    if (!node) return;
    // Put the caret inside the block first; toggling a heading/list works on the caret's block
    const inner = Math.min(topPos + 1, this.editor.state.doc.content.size);
    this.editor.commands.setTextSelection(inner);
    if (action === "callout") {
      const text = node.textContent;
      const json = { type: "calloutBlock", attrs: { variant: "info", cardStyle: "card" }, content: text ? [{ type: "text", text }] : [] };
      this.editor.chain().focus().insertContentAt({ from: topPos, to: topPos + node.nodeSize }, json).run();
      return;
    }
    if (["h1", "h2", "h3"].includes(action)) {
      const level = Number(action[1]) as 1 | 2 | 3;
      this.editor.chain().focus().clearNodes().setHeading({ level }).run();
      return;
    }
    if (action === "paragraph") {
      this.editor.chain().focus().clearNodes().run();
      return;
    }
    this.editor.chain().focus().clearNodes().run();
    this.applyAction(action);
  }

  /** Text color / background of a whole block (handle menu → Renk). */
  public setBlockColor(topPos: number, kind: "text" | "bg", hex: string | null) {
    if (!this.selectBlock(topPos)) return;
    if (kind === "text") this.applyAction("color", hex || "");
    else if (hex) this.applyAction("highlight", hex);
    else this.applyAction("clearHighlight");
  }

  /** Adds a row at the bottom / a column at the right edge of the table at `tablePos`. */
  public addTableEdge(tablePos: number, kind: "row" | "col") {
    const { doc } = this.editor.state;
    const table = doc.nodeAt(tablePos);
    if (!table || table.type.name !== "table") return;
    const map = TableMap.get(table);
    const cellIndex = kind === "row" ? (map.height - 1) * map.width : map.width - 1;
    const cellPos = tablePos + 1 + map.map[cellIndex];
    this.editor.commands.setTextSelection(cellPos + 2);
    if (kind === "row") this.editor.chain().focus().addRowAfter().run();
    else this.editor.chain().focus().addColumnAfter().run();
  }

  public replaceImageAt(pos: number, newSrc: string) {
    this.updateNodeAttrsAt(pos, { src: newSrc });
  }

  public setCellBackground(color: string | null) {
    this.editor.chain().focus().setCellAttribute("background", color).run();
  }

  public setTableStyle(style: "default" | "striped" | "minimal" | "accent") {
    this.editor.chain().focus().updateAttributes("table", { tableStyle: style }).run();
  }

  /** Archives the weekly blocks with these ids: the old week goes to the history, the block starts empty. */
  public archiveBlocks(bids: string[]): number {
    const kinds: Record<string, string> = { habitBlock: "habit", weekBlock: "week" };
    const tr = this.editor.state.tr;
    let n = 0;
    this.editor.state.doc.descendants((node, pos) => {
      const kind = kinds[node.type.name];
      if (kind && bids.includes(String(node.attrs.bid || ""))) {
        tr.setNodeMarkup(pos, undefined, archivedAttrs(kind, node.attrs));
        n++;
      }
      return true;
    });
    if (n) this.editor.view.dispatch(tr);
    return n;
  }

  /** Scrolls a block into view and flashes it. */
  public revealBlock(bid: string) {
    let found = -1;
    this.editor.state.doc.descendants((node, pos) => {
      if (found < 0 && node.attrs?.bid === bid) found = pos;
      return found < 0;
    });
    if (found < 0) return;
    const dom = this.editor.view.nodeDOM(found) as HTMLElement | null;
    dom?.scrollIntoView({ behavior: "smooth", block: "center" });
    dom?.classList.add("lk-flash");
    setTimeout(() => dom?.classList.remove("lk-flash"), 1400);
  }

  public getMarkdown(): string {
    const storage = this.editor.storage as unknown as { markdown?: { getMarkdown: () => string } };
    return storage.markdown ? storage.markdown.getMarkdown() : this.editor.getText();
  }

  private static readonly INSERT_ACTIONS = new Set([
    "quotecard", "codeblock", "table", "callout", "warning", "progress", "toggle",
    "chart", "metric", "steps", "compare", "columns", "columns3", "hr", "divider", "image",
    "toc", "countdown", "linkcard", "habits", "sticky", "kanban", "cards", "banner", "rating", "flashcards", "timeline", "gauges", "week", "pomodoro", "matrix", "vocab",
    ...Object.keys(LIFE_ACTIONS),
  ]);

  /**
   * A block put between two lines of a text box (a callout, a paragraph with Shift+Enter lines)
   * splits that box at the caret. The line break next to the caret would stay behind as an empty
   * first or last line of one half, so it goes: the box splits exactly between the two lines.
   */
  /** Actions that change the caret's own line into another kind of line. */
  private static readonly LINE_ACTIONS = new Set(["h1", "h2", "h3", "bullet", "ordered", "task", "quote", "codeblock"]);

  private caretInBox(): boolean {
    const { selection } = this.editor.state;
    return selection.empty && selection.$from.parent.type.name === "calloutBlock";
  }

  /** Splits the callout at the caret and puts the caret on a new empty line between the two halves. */
  private openLineOutOfBox() {
    const { state } = this.editor;
    const $from = state.selection.$from;
    const box = $from.parent;
    const para = state.schema.nodes.paragraph.create();
    const tr = state.tr;
    let at: number;
    if ($from.parentOffset === 0) at = $from.before();
    else if ($from.parentOffset === box.content.size) at = $from.after();
    else {
      tr.split($from.pos);
      at = $from.pos + 1;
    }
    tr.insert(at, para);
    tr.setSelection(TextSelection.create(tr.doc, at + 1));
    this.editor.view.dispatch(tr.scrollIntoView());
  }

  private dropBreakAtCaret() {
    const { selection } = this.editor.state;
    const $from = selection.$from;
    if (!selection.empty || !$from.parent.isTextblock || $from.parent.type.name === "codeBlock") return;
    const tr = this.editor.state.tr;
    if ($from.nodeAfter?.type.name === "hardBreak") tr.delete($from.pos, $from.pos + 1);
    if ($from.nodeBefore?.type.name === "hardBreak") tr.delete($from.pos - 1, $from.pos);
    if (tr.docChanged) this.editor.view.dispatch(tr);
  }

  public applyAction(action: string, payload?: string) {
    // A freshly inserted atom block stays node-selected; inserting the next block
    // would replace it. For insert actions, move the caret just past the selected node.
    const sel = this.editor.state.selection as { node?: unknown; to: number };
    if (sel.node && LiveNoteEditor.INSERT_ACTIONS.has(action)) {
      this.editor.commands.setTextSelection(sel.to);
    }
    if (LiveNoteEditor.LINE_ACTIONS.has(action) && this.caretInBox()) {
      // a heading / list / code picked inside a callout: a new line under the caret, not the whole box turned into it
      this.dropBreakAtCaret();
      this.openLineOutOfBox();
    } else if (LiveNoteEditor.INSERT_ACTIONS.has(action) && action !== "codeblock") {
      this.dropBreakAtCaret();
    }
    const c = this.editor.chain().focus();
    if (LIFE_ACTIONS[action]) {
      c.insertContent({ type: LIFE_ACTIONS[action] }).run();
      return;
    }
    switch (action) {
      case "h1": c.toggleHeading({ level: 1 }).run(); break;
      case "h2": c.toggleHeading({ level: 2 }).run(); break;
      case "h3": c.toggleHeading({ level: 3 }).run(); break;
      case "bold": c.toggleBold().run(); break;
      case "italic": c.toggleItalic().run(); break;
      case "underline": c.toggleUnderline().run(); break;
      case "strike": c.toggleStrike().run(); break;
      case "code": c.toggleCode().run(); break;
      case "color":
        if (payload) c.setMark("textColor", { color: payload }).run();
        else c.unsetMark("textColor").run();
        break;
      // set, not toggle: a second pick of the same colour (live apply on release, then "Uygula")
      // used to remove the highlight again
      case "highlight": c.setHighlight({ color: payload || "#fef08a" }).run(); break;
      case "clearHighlight": c.unsetHighlight().run(); break;
      case "bullet": c.toggleBulletList().run(); break;
      case "ordered": c.toggleOrderedList().run(); break;
      case "task": c.toggleTaskList().run(); break;
      case "quote": c.toggleBlockquote().run(); break;
      case "quotecard":
        this.editor.chain().focus().insertContent({ type: "quoteBlock", attrs: { variant: "editorial", color: "#3b5bdb" } }).run();
        break;
      case "codeblock": c.toggleCodeBlock().run(); break;
      case "hr": c.setHorizontalRule().run(); break;
      case "alignLeft": c.setTextAlign("left").run(); break;
      case "alignCenter": c.setTextAlign("center").run(); break;
      case "alignRight": c.setTextAlign("right").run(); break;
      case "table": c.insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(); break;
      case "tableStyle":
        this.setTableStyle((payload as "default" | "striped" | "minimal" | "accent") || "default");
        break;
      case "addRow": c.addRowAfter().run(); break;
      case "addRowBefore": c.addRowBefore().run(); break;
      case "addCol": c.addColumnAfter().run(); break;
      case "addColBefore": c.addColumnBefore().run(); break;
      case "delRow": c.deleteRow().run(); break;
      case "delCol": c.deleteColumn().run(); break;
      case "mergeCells": c.mergeCells().run(); break;
      case "splitCell": c.splitCell().run(); break;
      case "delTable": c.deleteTable().run(); break;
      case "cellBg": c.setCellAttribute("background", payload || null).run(); break;
      case "callout":
        this.editor.chain().focus().insertContent({ type: "calloutBlock", attrs: { variant: "tip", cardStyle: "card" }, content: [{ type: "text", text: payload || t("ed.calloutText") }] }).run();
        break;
      case "warning":
        this.editor.chain().focus().insertContent({ type: "calloutBlock", attrs: { variant: "warning", cardStyle: "stripe" }, content: [{ type: "text", text: payload || t("ed.warningText") }] }).run();
        break;
      case "progress":
        this.editor.chain().focus().insertContent({ type: "progressBlock", attrs: { label: payload || t("ed.progressLabel"), value: 65, color: "#3b5bdb", variant: "classic" } }).run();
        break;
      case "toggle":
        this.editor.chain().focus().insertContent({
          type: "toggleCard",
          attrs: { summary: payload || t("ed.toggleSummary"), cardStyle: "card" },
          content: [{ type: "paragraph", content: [{ type: "text", text: t("ed.toggleBody") }] }],
        }).run();
        break;
      case "chart":
        this.editor.chain().focus().insertContent({ type: "chartBlock" }).run();
        break;
      case "metric":
        this.editor.chain().focus().insertContent({ type: "metricBlock" }).run();
        break;
      case "steps":
        this.editor.chain().focus().insertContent({ type: "stepsBlock" }).run();
        break;
      case "compare":
        this.editor.chain().focus().insertContent({ type: "compareBlock" }).run();
        break;
      case "columns": {
        // Real side-by-side columns (used to be a 1-row table that became a header row after saving)
        const count = Math.max(2, Math.min(4, Number(payload) || 2));
        this.editor
          .chain()
          .focus()
          .insertContent({
            type: "columnsBlock",
            attrs: { count },
            content: Array.from({ length: count }, () => ({ type: "columnBlock", content: [{ type: "paragraph" }] })),
          })
          .run();
        // Caret lands in the last column after insertContent; move it to the first one (like Notion)
        {
          const $p = this.editor.state.selection.$from;
          for (let d = $p.depth; d > 0; d--) {
            if ($p.node(d).type.name === "columnsBlock") {
              this.editor.commands.setTextSelection($p.before(d) + 3);
              break;
            }
          }
        }
        break;
      }
      case "columns3": this.applyAction("columns", "3"); break;
      case "toc": this.editor.chain().focus().insertContent({ type: "tocBlock" }).run(); break;
      case "countdown": this.editor.chain().focus().insertContent({ type: "countdownBlock" }).run(); break;
      case "linkcard": this.editor.chain().focus().insertContent({ type: "linkCardBlock", attrs: payload ? { url: payload } : {} }).run(); break;
      case "habits": this.editor.chain().focus().insertContent({ type: "habitBlock" }).run(); break;
      case "sticky": this.editor.chain().focus().insertContent({ type: "stickyBlock" }).run(); break;
      case "kanban": this.editor.chain().focus().insertContent({ type: "kanbanBlock" }).run(); break;
      case "cards": this.editor.chain().focus().insertContent({ type: "cardsBlock" }).run(); break;
      case "banner": this.editor.chain().focus().insertContent({ type: "bannerBlock" }).run(); break;
      case "rating": this.editor.chain().focus().insertContent({ type: "ratingBlock" }).run(); break;
      case "flashcards": this.editor.chain().focus().insertContent({ type: "flashcardBlock" }).run(); break;
      case "timeline": this.editor.chain().focus().insertContent({ type: "timelineBlock" }).run(); break;
      case "gauges": this.editor.chain().focus().insertContent({ type: "gaugeBlock" }).run(); break;
      case "week": this.editor.chain().focus().insertContent({ type: "weekBlock" }).run(); break;
      case "pomodoro": this.editor.chain().focus().insertContent({ type: "pomodoroBlock" }).run(); break;
      case "matrix": this.editor.chain().focus().insertContent({ type: "matrixBlock" }).run(); break;
      case "vocab": this.editor.chain().focus().insertContent({ type: "vocabBlock" }).run(); break;
      case "paragraph": c.clearNodes().run(); break;
      case "link":
        this.editor.chain().focus().insertContent([{ type: "wikiLink", attrs: { title: payload || t("ed.newLink") } }, { type: "text", text: " " }]).run();
        break;
      case "date":
        this.editor.chain().focus().insertContent(fmtDate(new Date(), { day: "2-digit", month: "2-digit", year: "numeric" })).run();
        break;
      case "image":
        if (payload) c.setImage({ src: payload }).run();
        break;
      case "undo": c.undo().run(); break;
      case "redo": c.redo().run(); break;
    }
  }

  public insertBlockAtTopPos(action: string, topPos: number, after = true) {
    const node = this.editor.state.doc.nodeAt(topPos);
    if (!node) {
      this.applyAction(action);
      return;
    }
    const targetPos = after ? topPos + node.nodeSize : topPos;
    const p = this.editor.state.schema.nodes.paragraph.create();
    const tr = this.editor.state.tr.insert(targetPos, p);
    this.editor.view.dispatch(tr);
    this.editor.chain().setTextSelection(Math.min(this.editor.state.doc.content.size, targetPos + 1)).run();
    this.applyAction(action);
  }

  public getSelectionBlockLabel(): string {
    if (this.editor.isActive("heading", { level: 1 })) return t("bubble.h1");
    if (this.editor.isActive("heading", { level: 2 })) return t("bubble.h2");
    if (this.editor.isActive("heading", { level: 3 })) return t("bubble.h3");
    if (this.editor.isActive("bulletList")) return t("ed.list");
    if (this.editor.isActive("orderedList")) return t("ed.numbered");
    if (this.editor.isActive("taskList")) return t("ed.task");
    if (this.editor.isActive("blockquote")) return t("bubble.quote");
    if (this.editor.isActive("codeBlock")) return t("ed.code");
    return t("bubble.text");
  }

  /**
   * Returns the text typed after a "/" that starts a word in the current text block (Notion-style slash command),
   * or null when the caret is not inside such a command. Not active inside code blocks.
   */
  public getSlashQuery(): string | null {
    const { selection } = this.editor.state;
    if (!selection.empty) return null;
    const $from = selection.$from;
    if (!$from.parent.isTextblock || $from.parent.type.name === "codeBlock") return null;
    const before = $from.parent.textBetween(0, $from.parentOffset, undefined, "￼");
    const m = before.match(/(?:^|\s)\/([^\s/]{0,24})$/);
    return m ? m[1] : null;
  }

  /** Text typed after an unclosed "[[" right before the caret, or null. */
  public getWikiQuery(): string | null {
    const { selection } = this.editor.state;
    if (!selection.empty) return null;
    const $from = selection.$from;
    if (!$from.parent.isTextblock || $from.parent.type.name === "codeBlock") return null;
    const before = $from.parent.textBetween(0, $from.parentOffset, undefined, "￼");
    const m = before.match(/\[\[([^[\]￼]{0,60})$/);
    return m ? m[1] : null;
  }

  /** Replaces "[[query" before the caret with a note-link pill. */
  /**
   * Inserts a note-link pill at the caret. A selected text is kept (the pill goes right after it),
   * an atom block selection gets a new line below it.
   */
  public insertWikiLinkAtCaret(title: string) {
    const t = title.trim();
    if (!t) return;
    const { selection } = this.editor.state;
    const content = [{ type: "wikiLink", attrs: { title: t } }, { type: "text", text: " " }];
    if (selection instanceof NodeSelection) {
      const at = selection.to;
      this.editor.chain().focus().insertContentAt(at, { type: "paragraph", content }).run();
      return;
    }
    this.editor.chain().focus().setTextSelection(selection.to).insertContent(content).run();
  }

  /** Caret position on screen (for popovers opened from the keyboard / toolbar). */
  public caretCoords(): { top: number; left: number } {
    try {
      const c = this.editor.view.coordsAtPos(this.editor.state.selection.to);
      return { top: c.bottom + 6, left: c.left };
    } catch {
      const r = this.editor.view.dom.getBoundingClientRect();
      return { top: r.top + 40, left: r.left + 40 };
    }
  }

  public insertWikiLinkFromQuery(queryLength: number, title: string) {
    const { from } = this.editor.state.selection;
    const start = from - queryLength - 2;
    if (start < 0 || !title.trim()) return;
    this.editor
      .chain()
      .focus()
      .deleteRange({ from: start, to: from })
      .insertContent([{ type: "wikiLink", attrs: { title: title.trim() } }, { type: "text", text: " " }])
      .run();
  }

  /**
   * "+" button: puts the caret on a fresh empty line below the block (or on the block itself
   * when it is an empty paragraph) and applies the chosen block action there.
   */
  public insertBlockBelow(topPos: number, action: string, payload?: string) {
    const { doc } = this.editor.state;
    const node = doc.nodeAt(topPos);
    if (!node) return;
    if (node.type.name === "paragraph" && node.content.size === 0) {
      this.editor.chain().focus().setTextSelection(topPos + 1).run();
    } else {
      const after = topPos + node.nodeSize;
      this.editor.chain().focus().insertContentAt(after, { type: "paragraph" }).setTextSelection(after + 1).run();
    }
    this.applyAction(action, payload);
  }

  /** Deletes "/" + the typed query right before the caret. */
  public removeSlashCommand(queryLength: number) {
    const { from } = this.editor.state.selection;
    const start = from - queryLength - 1;
    if (start < 0) return;
    const text = this.editor.state.doc.textBetween(start, from, "\n");
    if (text.startsWith("/")) {
      this.editor.chain().focus().deleteRange({ from: start, to: from }).run();
    }
  }

  public removeTrailingSlash() {
    this.removeSlashCommand(0);
  }

  /** Outline entries straight from the document (ignores "#" lines inside code blocks). */
  public getHeadings(): { level: number; text: string; banner?: boolean }[] {
    const out: { level: number; text: string; banner?: boolean }[] = [];
    this.editor.state.doc.descendants((node) => {
      const text = headingText(node);
      if (text !== null) {
        if (text) out.push(node.type.name === "bannerBlock" ? { level: 1, text, banner: true } : { level: Number(node.attrs.level) || 1, text });
        return false;
      }
      return true;
    });
    return out;
  }

  /** Smoothly scrolls to the n-th non-empty heading and puts the caret at its end. */
  public scrollToHeading(index: number) {
    let count = 0;
    let targetPos: number | null = null;
    this.editor.state.doc.descendants((node, pos) => {
      if (targetPos !== null) return false;
      const text = headingText(node);
      if (text !== null) {
        if (text) {
          if (count === index) targetPos = pos;
          count++;
        }
        return false;
      }
      return true;
    });
    if (targetPos === null) return;
    const dom = this.editor.view.nodeDOM(targetPos);
    if (dom instanceof HTMLElement) {
      dom.scrollIntoView({ behavior: "smooth", block: "start" });
      dom.classList.add("lk-flash");
      window.setTimeout(() => dom.classList.remove("lk-flash"), 1200);
    }
    const node = this.editor.state.doc.nodeAt(targetPos);
    if (node && node.type.name === "heading") this.editor.commands.setTextSelection(targetPos + node.nodeSize - 1);
  }

  public destroy() {
    this.hoverCleanup?.();
    this.gutterWrap.remove();
    this.dropIndicator.remove();
    this.editor.destroy();
  }
}
