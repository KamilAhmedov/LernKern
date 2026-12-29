import { mergeAttributes, Node } from "@tiptap/core";
import type { Editor } from "@tiptap/core";
import { openColorStudioPopover, resolveBlockAccentColor } from "./colorStudio";
import { icons } from "./icons";
import { monthShort, t } from "./i18n";

export function escapeHtml(t: string): string {
  return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function escapeAttr(t: string): string {
  return escapeHtml(t).replace(/"/g, "&quot;").replace(/\r?\n/g, " ");
}

function parseJsonAttr<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function clampPct(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n * 10) / 10));
}

function patchNodeAttrs(
  editor: Editor,
  getPos: (() => number | undefined) | boolean,
  currentAttrs: Record<string, unknown>,
  patch: Record<string, unknown>
) {
  const pos = typeof getPos === "function" ? getPos() : undefined;
  if (typeof pos === "number") {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (editor.view as any).dispatch((editor.view.state as any).tr.setNodeMarkup(pos, undefined, { ...currentAttrs, ...patch }));
  }
}

function shouldStopBlockEvent(e: Event, selector: string): boolean {
  if (e.type === "contextmenu") return false;
  const target = e.target as HTMLElement | null;
  return !!target?.closest(selector);
}

/* ============================================================================
 * 1. CALLOUT BLOCK (Tasarım Çeşitleri + Sınırsız Renk)
 * ============================================================================ */
export const CalloutBlock = Node.create({
  name: "calloutBlock",
  group: "block",
  content: "inline*",
  addAttributes() {
    return {
      variant: { default: "info", parseHTML: (el) => el.getAttribute("data-callout") || "info" },
      cardStyle: { default: "card", parseHTML: (el) => el.getAttribute("data-style") || "card" },
      color: { default: "", parseHTML: (el) => el.getAttribute("data-color") || "" },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-callout]" }];
  },
  renderHTML({ node }) {
    const accent = resolveBlockAccentColor(node.attrs.color || node.attrs.variant, "#2f49d1");
    return [
      "div",
      {
        "data-callout": node.attrs.variant,
        "data-style": node.attrs.cardStyle || "card",
        "data-color": node.attrs.color || "",
        class: `notion-callout nc-style-${node.attrs.cardStyle || "card"} variant-${node.attrs.variant}`,
        style: `--blk-accent:${accent};`,
      },
      0,
    ];
  },
  addNodeView() {
    const getIcon = (v: string) => {
      if (v === "warning") return icons.alert;
      if (v === "tip") return icons.zap;
      if (v === "success") return icons.check;
      if (v === "star") return icons.star;
      if (v === "target") return icons.target;
      return icons.info;
    };

    return ({ node, getPos, editor }) => {
      const wrap = document.createElement("div");
      const badge = document.createElement("span");
      badge.className = "nc-icon";
      badge.contentEditable = "false";

      const content = document.createElement("div");
      content.className = "nc-content";

      const tools = document.createElement("div");
      tools.className = "blk-hover-tools";
      tools.contentEditable = "false";

      const applyVisuals = (n: typeof node) => {
        const v = String(n.attrs.variant || "info");
        const st = String(n.attrs.cardStyle || "card");
        const accent = resolveBlockAccentColor(String(n.attrs.color || "") || v, "#2f49d1");
        wrap.className = `notion-callout nc-style-${st} variant-${v}`;
        wrap.style.setProperty("--blk-accent", accent);
        badge.innerHTML = getIcon(v);
        tools.innerHTML = `
          <button type="button" class="blk-tool-pill" data-nc-style title="${t("vblk.styleTip")}">${
            st === "card" ? t("vblk.card") : st === "stripe" ? t("vblk.stripe") : st === "banner" ? t("vblk.banner") : t("vblk.frame")
          }</button>
          <button type="button" class="blk-tool-color" data-nc-col style="background:${accent};" title="${t("vblk.pickColor")}"></button>
        `;
        tools.querySelector("[data-nc-style]")?.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          const order = ["card", "stripe", "banner", "outline"];
          const next = order[(order.indexOf(st) + 1) % order.length];
          patchNodeAttrs(editor, getPos, n.attrs, { cardStyle: next });
        });
        tools.querySelector("[data-nc-col]")?.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
          openColorStudioPopover(
            { x: rect.left - 180, y: rect.bottom + 6 },
            {
              title: t("vblk.calloutColor"),
              initialColor: accent,
              onPick: (hex) => patchNodeAttrs(editor, getPos, n.attrs, { color: hex || "" }),
            }
          );
        });
      };

      wrap.appendChild(badge);
      wrap.appendChild(content);
      wrap.appendChild(tools);
      applyVisuals(node);

      return {
        dom: wrap,
        contentDOM: content,
        stopEvent: (e) => shouldStopBlockEvent(e, ".blk-hover-tools"),
        ignoreMutation: (m) => !content.contains(m.target),
        update(updated) {
          if (updated.type.name !== "calloutBlock") return false;
          node = updated;
          applyVisuals(updated);
          return true;
        },
      };
    };
  },
  addStorage() {
    return {
      markdown: {
        serialize(
          state: { write: (s: string) => void; renderInline: (n: unknown) => void; closeBlock: (n: unknown) => void },
          node: { attrs: { variant: string; cardStyle?: string; color?: string } }
        ) {
          const st = escapeAttr(node.attrs.cardStyle || "card");
          const col = escapeAttr(node.attrs.color || "");
          // Blank lines around the inline content let markdown-it parse **bold**, links etc. inside the HTML wrapper.
          // (A single-line <div>..</div> is a raw HTML block, so markdown inside it would be shown literally.)
          state.write(`<div data-callout="${escapeAttr(node.attrs.variant)}" data-style="${st}" data-color="${col}">\n\n`);
          state.renderInline(node);
          state.write(`\n\n</div>`);
          state.closeBlock(node);
        },
        parse: {
          /** Converts GitHub / Obsidian style alerts (`> [!TIP]`) into callout blocks. */
          updateDOM(element: HTMLElement) {
            const map: Record<string, string> = {
              NOTE: "info",
              INFO: "info",
              TIP: "tip",
              IMPORTANT: "star",
              WARNING: "warning",
              CAUTION: "warning",
              SUCCESS: "success",
            };
            element.querySelectorAll("blockquote").forEach((bq) => {
              const firstP = bq.querySelector(":scope > p");
              if (!firstP) return;
              const m = (firstP.textContent || "").match(/^\s*\[!(\w+)\]\s*/);
              if (!m) return;
              const variant = map[m[1].toUpperCase()] || "info";
              // Strip the "[!TYPE]" marker from the first text node
              const walker = document.createTreeWalker(firstP, NodeFilter.SHOW_TEXT);
              const firstText = walker.nextNode();
              if (firstText?.nodeValue) firstText.nodeValue = firstText.nodeValue.replace(/^\s*\[!\w+\]\s*/, "");
              if (firstP.firstChild?.nodeName === "BR") firstP.firstChild.remove();
              const div = document.createElement("div");
              div.setAttribute("data-callout", variant);
              div.setAttribute("data-style", "card");
              const paras = Array.from(bq.children);
              paras.forEach((p, i) => {
                if (i > 0) div.appendChild(document.createElement("br"));
                while (p.firstChild) div.appendChild(p.firstChild);
              });
              // Drop a leading line break left over from "[!TIP]\ntext"
              while (div.firstChild && (div.firstChild.nodeName === "BR" || (div.firstChild.nodeType === 3 && !div.firstChild.nodeValue?.trim()))) {
                div.firstChild.remove();
              }
              bq.replaceWith(div);
            });

            // Callouts hold inline content only: flatten <p> wrappers produced by markdown-it into <br>-joined inline
            // content, otherwise ProseMirror would push the text out of the callout.
            element.querySelectorAll<HTMLElement>("div[data-callout]").forEach((box) => {
              const blocks = Array.from(box.children).filter((c) => c.tagName === "P");
              if (!blocks.length) return;
              const frag = document.createDocumentFragment();
              let first = true;
              Array.from(box.childNodes).forEach((child) => {
                if (child.nodeType === 3 && !child.nodeValue?.trim()) return;
                if (!first) frag.appendChild(document.createElement("br"));
                first = false;
                if (child instanceof HTMLElement && child.tagName === "P") {
                  while (child.firstChild) frag.appendChild(child.firstChild);
                } else {
                  frag.appendChild(child);
                }
              });
              box.innerHTML = "";
              box.appendChild(frag);
            });
          },
        },
      },
    };
  },
});

/* ============================================================================
 * 2. TOGGLE CARD (1-Tık Aç/Kapa Düzeltildi + 4 Tasarım Çeşidi + Sınırsız Renk)
 * ============================================================================ */
export function createToggleCardExtension(onEditSummary: (pos: number, currentSummary: string) => void) {
  return Node.create({
    name: "toggleCard",
    group: "block",
    content: "block+",
    addAttributes() {
      return {
        summary: { default: t("vblk.toggleTip"), parseHTML: (el) => el.getAttribute("data-summary") || t("vblk.toggleTip") },
        cardStyle: { default: "card", parseHTML: (el) => el.getAttribute("data-style") || "card" },
        color: { default: "", parseHTML: (el) => el.getAttribute("data-color") || "" },
      };
    },
    parseHTML() {
      return [
        { tag: "div[data-toggle-card]" },
        {
          // Legacy format written by older versions: <details><summary>..</summary>text</details>
          tag: "details[data-toggle-card]",
          contentElement: (el: HTMLElement) => {
            const box = document.createElement("div");
            Array.from(el.childNodes).forEach((c) => {
              if (c.nodeName !== "SUMMARY") box.appendChild(c.cloneNode(true));
            });
            if (!box.textContent?.trim() && !box.querySelector("img")) box.innerHTML = "<p></p>";
            return box;
          },
        },
      ];
    },
    renderHTML({ node, HTMLAttributes }) {
      const st = node.attrs.cardStyle || "card";
      const accent = resolveBlockAccentColor(node.attrs.color, "#2f49d1");
      return [
        "div",
        mergeAttributes(HTMLAttributes, {
          "data-toggle-card": "true",
          "data-summary": node.attrs.summary,
          "data-style": st,
          "data-color": node.attrs.color || "",
          class: `notion-toggle nt-style-${st}`,
          style: `--blk-accent:${accent};`,
        }),
        0,
      ];
    },
    addNodeView() {
      return ({ node, getPos, editor }) => {
        let isOpen = true;
        let isEditingTitle = false;

        const wrap = document.createElement("div");
        const head = document.createElement("div");
        head.className = "notion-toggle-head";
        head.contentEditable = "false";

        const chevBtn = document.createElement("button");
        chevBtn.type = "button";
        chevBtn.className = "nt-chev-btn";
        chevBtn.innerHTML = icons.chevRight;

        const titleSlot = document.createElement("div");
        titleSlot.className = "nt-title-slot";

        const tools = document.createElement("div");
        tools.className = "nt-tools";

        const content = document.createElement("div");
        content.className = "notion-toggle-body";

        const syncState = (n: typeof node) => {
          const st = String(n.attrs.cardStyle || "card");
          const accent = resolveBlockAccentColor(String(n.attrs.color || ""), "#2f49d1");
          wrap.className = `notion-toggle nt-style-${st} ${isOpen ? "is-open" : "is-collapsed"}`;
          wrap.style.setProperty("--blk-accent", accent);

          if (!isEditingTitle) {
            titleSlot.innerHTML = `<span class="nt-summary-text">${escapeHtml(String(n.attrs.summary || ""))}</span>`;
          }

          tools.innerHTML = `
            <button type="button" class="blk-tool-pill" data-nt-edit title="${t("edm.editTitle")}">${icons.edit}</button>
            <button type="button" class="blk-tool-pill" data-nt-style title="${t("vblk.styleKind")}">${
              st === "card" ? t("vblk.card") : st === "minimal" ? t("vblk.minimal") : st === "accent" ? t("vblk.stripe") : t("vblk.glass")
            }</button>
            <button type="button" class="blk-tool-color" data-nt-col style="background:${accent};" title="${t("vblk.pickColor")}"></button>
          `;

          tools.querySelector("[data-nt-edit]")?.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            beginInlineEdit();
          });

          tools.querySelector("[data-nt-style]")?.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            const order = ["card", "minimal", "accent", "glass"];
            const next = order[(order.indexOf(st) + 1) % order.length];
            patchNodeAttrs(editor, getPos, n.attrs, { cardStyle: next });
          });

          tools.querySelector("[data-nt-col]")?.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
            openColorStudioPopover(
              { x: rect.left - 180, y: rect.bottom + 6 },
              {
                title: t("edm.toggleColor"),
                initialColor: accent,
                onPick: (hex) => patchNodeAttrs(editor, getPos, n.attrs, { color: hex || "" }),
              }
            );
          });
        };

        const beginInlineEdit = () => {
          if (isEditingTitle) return;
          isEditingTitle = true;
          const inp = document.createElement("input");
          inp.type = "text";
          inp.className = "nt-inline-input";
          inp.value = String(node.attrs.summary || "");
          titleSlot.innerHTML = "";
          titleSlot.appendChild(inp);
          inp.focus();
          inp.select();

          const commit = () => {
            if (!isEditingTitle) return;
            isEditingTitle = false;
            const nextTitle = inp.value.trim() || t("edm.toggle");
            if (nextTitle !== node.attrs.summary) {
              patchNodeAttrs(editor, getPos, node.attrs, { summary: nextTitle });
            } else {
              syncState(node);
            }
          };

          inp.addEventListener("keydown", (ev) => {
            ev.stopPropagation();
            if (ev.key === "Enter") {
              ev.preventDefault();
              commit();
            } else if (ev.key === "Escape") {
              ev.preventDefault();
              isEditingTitle = false;
              syncState(node);
            }
          });
          inp.addEventListener("blur", commit);
          inp.addEventListener("click", (ev) => ev.stopPropagation());
        };

        head.addEventListener("click", (e) => {
          if ((e.target as HTMLElement).closest(".nt-tools, input")) return;
          e.preventDefault();
          e.stopPropagation();
          isOpen = !isOpen;
          syncState(node);
        });

        head.addEventListener("dblclick", (e) => {
          if ((e.target as HTMLElement).closest(".nt-tools, input")) return;
          e.preventDefault();
          e.stopPropagation();
          const pos = typeof getPos === "function" ? getPos() : undefined;
          if (typeof pos === "number") beginInlineEdit();
          else if (typeof pos === "number") onEditSummary(pos, node.attrs.summary);
        });

        head.appendChild(chevBtn);
        head.appendChild(titleSlot);
        head.appendChild(tools);
        wrap.appendChild(head);
        wrap.appendChild(content);
        syncState(node);

        return {
          dom: wrap,
          contentDOM: content,
          stopEvent: (e) => shouldStopBlockEvent(e, ".notion-toggle-head"),
          ignoreMutation: (m) => !content.contains(m.target),
          update(updated) {
            if (updated.type.name !== "toggleCard") return false;
            node = updated;
            syncState(updated);
            return true;
          },
        };
      };
    },
    addStorage() {
      return {
        markdown: {
          serialize(
            state: { write: (s: string) => void; renderContent: (n: unknown) => void; closeBlock: (n: unknown) => void },
            node: { attrs: Record<string, unknown> }
          ) {
            // Previously only node.textContent was written (all formatting, lists, style & color were lost on save).
            // Children are now serialized as real markdown between blank-line separated HTML wrapper lines.
            const summary = escapeAttr(String(node.attrs.summary || ""));
            const st = escapeAttr(String(node.attrs.cardStyle || "card"));
            const col = escapeAttr(String(node.attrs.color || ""));
            state.write(`<div data-toggle-card="true" data-summary="${summary}" data-style="${st}" data-color="${col}">\n\n`);
            state.renderContent(node);
            state.write(`</div>`);
            state.closeBlock(node);
          },
          parse: {},
        },
      };
    },
  });
}

/* ============================================================================
 * 3. PROGRESS BLOCK (Manuel % & Kesir Girişi + Sürükleme + 4 Tasarım Çeşidi)
 * ============================================================================ */
export function createProgressBlockExtension(_onEditLabel: (pos: number, currentLabel: string) => void) {
  return Node.create({
    name: "progressBlock",
    group: "block",
    atom: true,
    addAttributes() {
      return {
        label: { default: t("vblk.progressState"), parseHTML: (el) => el.getAttribute("data-label") || t("vblk.progressState") },
        value: { default: 50, parseHTML: (el) => Number(el.getAttribute("data-value") || 50) },
        color: { default: "#3b5bdb", parseHTML: (el) => el.getAttribute("data-color") || "#3b5bdb" },
        variant: { default: "classic", parseHTML: (el) => el.getAttribute("data-variant") || "classic" },
        current: { default: "", parseHTML: (el) => el.getAttribute("data-current") || "" },
        target: { default: "", parseHTML: (el) => el.getAttribute("data-target") || "" },
      };
    },
    parseHTML() {
      return [{ tag: "div[data-progress-bar]" }];
    },
    renderHTML({ node }) {
      return [
        "div",
        {
          "data-progress-bar": "true",
          "data-label": node.attrs.label,
          "data-value": String(node.attrs.value),
          "data-color": node.attrs.color,
          "data-variant": node.attrs.variant || "classic",
          "data-current": node.attrs.current || "",
          "data-target": node.attrs.target || "",
          class: "notion-progress-card",
        },
      ];
    },
    addNodeView() {
      return ({ node, getPos, editor }) => {
        const dom = document.createElement("div");
        dom.contentEditable = "false";
        let showFraction = !!(node.attrs.current && node.attrs.target);

        const renderInner = () => {
          const pct = clampPct(Number(node.attrs.value));
          const accent = resolveBlockAccentColor(String(node.attrs.color || ""), "#3b5bdb");
          const variant = String(node.attrs.variant || "classic");
          const curStr = String(node.attrs.current || "");
          const tarStr = String(node.attrs.target || "");
          const hasFrac = curStr !== "" && tarStr !== "";

          dom.className = `notion-progress-card np-variant-${variant}`;
          dom.style.setProperty("--blk-accent", accent);

          const trackMarkup =
            variant === "radial"
              ? (() => {
                  const r = 24;
                  const c = 2 * Math.PI * r;
                  const dash = (pct / 100) * c;
                  return `
                    <div class="np-radial-row">
                      <svg class="np-ring-svg" viewBox="0 0 64 64">
                        <circle class="np-ring-bg" cx="32" cy="32" r="${r}" stroke-width="6"></circle>
                        <circle class="np-ring-fg" cx="32" cy="32" r="${r}" stroke-width="6"
                          stroke="${accent}" stroke-dasharray="${dash.toFixed(1)} ${c.toFixed(1)}"
                          stroke-linecap="round" transform="rotate(-90 32 32)"></circle>
                        <text x="32" y="36" text-anchor="middle" class="np-ring-txt">${t("stats.percent", { n: Math.round(pct) })}</text>
                      </svg>
                      <div class="np-radial-info">
                        <div class="np-track" title="${t("vblk.setByDrag")}">
                          <div class="np-fill" style="width:${pct}%;"></div>
                        </div>
                        <span class="np-radial-sub">${hasFrac ? escapeHtml(t("vblk.unitsDone", { cur: curStr, tar: tarStr })) : t("vblk.leftToGoal", { pct: Math.max(0, Math.round((100 - pct) * 10) / 10) })}</span>
                      </div>
                    </div>`;
                })()
              : variant === "segmented"
              ? `<div class="np-seg-wrap" title="${t("vblk.pickSegment")}">
                  ${Array.from({ length: 10 }, (_, idx) => {
                    const segVal = (idx + 1) * 10;
                    const active = pct >= segVal;
                    const partial = !active && pct > idx * 10;
                    return `<button type="button" class="np-seg ${active ? "on" : partial ? "part" : ""}" data-seg-val="${segVal}"></button>`;
                  }).join("")}
                </div>`
              : `<div class="np-track ${variant === "gradient" ? "is-striped" : ""}" title="${t("vblk.setPctDrag")}">
                  <div class="np-fill" style="width:${pct}%;"></div>
                </div>`;

          dom.innerHTML = `
            <div class="np-head">
              <div class="np-title-wrap">
                <input type="text" class="np-label-input" value="${escapeAttr(String(node.attrs.label || ""))}" title="${t("vblk.editTitleInline")}" />
              </div>
              <div class="np-actions">
                <button type="button" class="blk-tool-pill" data-np-frac-btn title="${t("vblk.fracMode")}">${hasFrac ? `${escapeHtml(curStr)}/${escapeHtml(tarStr)}` : t("vblk.target")}</button>
                <button type="button" class="blk-tool-pill" data-np-var title="${t("vblk.styleKind")}">${
                  variant === "classic" ? t("vblk.classic") : variant === "gradient" ? t("vblk.gradient") : variant === "segmented" ? t("vblk.segmented") : t("vblk.ring")
                }</button>
                <button type="button" class="blk-tool-color" data-np-col style="background:${accent};" title="${t("vblk.pickColor")}"></button>
                <button type="button" class="np-btn" data-d="-5">-5</button>
                <button type="button" class="np-btn" data-d="5">+5</button>
              </div>
              <div class="np-num-wrap" title="${t("vblk.pctByHand")}">
                <input type="number" class="np-num-input" min="0" max="100" step="0.5" value="${pct}" />
                <span class="np-pct-sym">%</span>
              </div>
            </div>
            ${
              showFraction
                ? `<div class="np-frac-row">
                    <span>${t("vblk.current")}</span>
                    <input type="number" class="np-frac-inp" data-np-cur value="${escapeAttr(curStr)}" placeholder="14" />
                    <span>${t("vblk.fracTarget")}</span>
                    <input type="number" class="np-frac-inp" data-np-tar value="${escapeAttr(tarStr)}" placeholder="20" />
                    <button type="button" class="blk-tool-pill" data-np-frac-apply>${t("vblk.calc")}</button>
                  </div>`
                : ""
            }
            ${trackMarkup}
          `;

          const labelInp = dom.querySelector<HTMLInputElement>(".np-label-input");
          labelInp?.addEventListener("change", () => {
            const val = labelInp.value.trim() || t("vblk.progressState");
            patchNodeAttrs(editor, getPos, node.attrs, { label: val });
          });
          labelInp?.addEventListener("keydown", (e) => {
            e.stopPropagation();
            if (e.key === "Enter") labelInp.blur();
          });

          const numInp = dom.querySelector<HTMLInputElement>(".np-num-input");
          const commitNum = () => {
            if (!numInp) return;
            const val = clampPct(parseFloat(numInp.value));
            patchNodeAttrs(editor, getPos, node.attrs, { value: val });
          };
          numInp?.addEventListener("change", commitNum);
          numInp?.addEventListener("keydown", (e) => {
            e.stopPropagation();
            if (e.key === "Enter") {
              e.preventDefault();
              commitNum();
            }
          });

          dom.querySelectorAll<HTMLButtonElement>("[data-d]").forEach((b) => {
            b.addEventListener("click", (e) => {
              e.preventDefault();
              e.stopPropagation();
              patchNodeAttrs(editor, getPos, node.attrs, { value: clampPct(pct + Number(b.dataset.d)) });
            });
          });

          dom.querySelector("[data-np-var]")?.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            const order = ["classic", "gradient", "segmented", "radial"];
            const next = order[(order.indexOf(variant) + 1) % order.length];
            patchNodeAttrs(editor, getPos, node.attrs, { variant: next });
          });

          dom.querySelector("[data-np-col]")?.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
            openColorStudioPopover(
              { x: rect.left - 190, y: rect.bottom + 6 },
              {
                title: t("vblk.progressColor"),
                initialColor: accent,
                onPick: (hex) => patchNodeAttrs(editor, getPos, node.attrs, { color: hex || "#3b5bdb" }),
              }
            );
          });

          dom.querySelector("[data-np-frac-btn]")?.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            showFraction = !showFraction;
            renderInner();
          });

          const applyFrac = () => {
            const cVal = parseFloat(dom.querySelector<HTMLInputElement>("[data-np-cur]")?.value || "");
            const tVal = parseFloat(dom.querySelector<HTMLInputElement>("[data-np-tar]")?.value || "");
            if (Number.isFinite(cVal) && Number.isFinite(tVal) && tVal > 0) {
              patchNodeAttrs(editor, getPos, node.attrs, {
                current: String(cVal),
                target: String(tVal),
                value: clampPct((cVal / tVal) * 100),
              });
            }
          };
          dom.querySelector("[data-np-frac-apply]")?.addEventListener("click", (e) => {
            e.stopPropagation();
            applyFrac();
          });
          dom.querySelectorAll<HTMLInputElement>(".np-frac-inp").forEach((inp) => {
            inp.addEventListener("keydown", (e) => {
              e.stopPropagation();
              if (e.key === "Enter") applyFrac();
            });
          });

          dom.querySelectorAll<HTMLElement>("[data-seg-val]").forEach((seg) => {
            seg.addEventListener("click", (e) => {
              e.stopPropagation();
              patchNodeAttrs(editor, getPos, node.attrs, { value: Number(seg.dataset.segVal) });
            });
          });

          const trackEl = dom.querySelector<HTMLElement>(".np-track");
          if (trackEl) {
            const fillEl = trackEl.querySelector<HTMLElement>(".np-fill");
            let liveVal = pct;
            const calcPct = (cx: number) => {
              const r = trackEl.getBoundingClientRect();
              return clampPct(((cx - r.left) / Math.max(1, r.width)) * 100);
            };
            trackEl.addEventListener("mousedown", (e) => {
              e.stopPropagation();
              e.preventDefault(); // dragging the bar must not select the texts of the note
              liveVal = calcPct(e.clientX);
              if (fillEl) fillEl.style.width = `${liveVal}%`;
              if (numInp) numInp.value = String(liveVal);
              const move = (me: MouseEvent) => {
                liveVal = calcPct(me.clientX);
                if (fillEl) fillEl.style.width = `${liveVal}%`;
                if (numInp) numInp.value = String(liveVal);
              };
              const up = () => {
                window.removeEventListener("mousemove", move);
                window.removeEventListener("mouseup", up);
                patchNodeAttrs(editor, getPos, node.attrs, { value: liveVal });
              };
              window.addEventListener("mousemove", move);
              window.addEventListener("mouseup", up);
            });
          }
        };

        renderInner();
        return {
          dom,
          stopEvent: (e) => shouldStopBlockEvent(e, "input, button, .np-track, .np-seg-wrap"),
          ignoreMutation: () => true,
          update(updatedNode) {
            if (updatedNode.type.name !== "progressBlock") return false;
            node = updatedNode;
            renderInner();
            return true;
          },
        };
      };
    },
    addStorage() {
      return {
        markdown: {
          serialize(
            state: { write: (s: string) => void; closeBlock: (n: unknown) => void },
            node: { attrs: Record<string, unknown> }
          ) {
            state.write(
              `<div data-progress-bar="true" data-label="${escapeAttr(String(node.attrs.label || ""))}" data-value="${node.attrs.value}" data-color="${escapeAttr(String(node.attrs.color || "#3b5bdb"))}" data-variant="${escapeAttr(String(node.attrs.variant || "classic"))}" data-current="${escapeAttr(String(node.attrs.current || ""))}" data-target="${escapeAttr(String(node.attrs.target || ""))}"></div>`
            );
            state.closeBlock(node);
          },
          parse: {},
        },
      };
    },
  });
}

/* ============================================================================
 * 4. CHART BLOCK (Sayfa İçi SVG Veri Grafiği: Bar / Yatay / Pasta-Halka / Çizgi)
 * ============================================================================ */
export interface ChartPoint {
  label: string;
  value: number;
  color: string;
}

const DEFAULT_CHART_ITEMS = (): ChartPoint[] => [
  { label: monthShort(0), value: 42, color: "#3b5bdb" },
  { label: monthShort(1), value: 68, color: "#1e7356" },
  { label: monthShort(2), value: 54, color: "#d97706" },
  { label: monthShort(3), value: 89, color: "#9333ea" },
];

export const ChartBlock = Node.create({
  name: "chartBlock",
  group: "block",
  atom: true,
  addAttributes() {
    return {
      title: { default: t("vblk.chartTitle"), parseHTML: (el) => el.getAttribute("data-title") || t("vblk.chartTitle") },
      chartType: { default: "bar", parseHTML: (el) => el.getAttribute("data-chart-type") || "bar" },
      variant: { default: "card", parseHTML: (el) => el.getAttribute("data-variant") || "card" },
      items: {
        default: JSON.stringify(DEFAULT_CHART_ITEMS()),
        parseHTML: (el) => el.getAttribute("data-items") || JSON.stringify(DEFAULT_CHART_ITEMS()),
      },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-chart-block]" }];
  },
  renderHTML({ node }) {
    return [
      "div",
      {
        "data-chart-block": "true",
        "data-title": node.attrs.title,
        "data-chart-type": node.attrs.chartType,
        "data-variant": node.attrs.variant,
        "data-items": node.attrs.items,
        class: "viz-block viz-chart",
      },
    ];
  },
  addNodeView() {
    return ({ node, getPos, editor }) => {
      const dom = document.createElement("div");
      dom.contentEditable = "false";
      let editOpen = false;

      const buildSvg = (type: string, items: ChartPoint[]): string => {
        if (!items.length) return `<div class="viz-empty">${t("vblk.addRowTip")}</div>`;
        const maxVal = Math.max(1, ...items.map((i) => Math.max(0, Number(i.value) || 0)));

        if (type === "hbar") {
          return `<div class="vc-hbar-list">
            ${items
              .map((it) => {
                const pct = Math.max(2, (Math.max(0, it.value) / maxVal) * 100);
                return `<div class="vc-hbar-row">
                  <span class="vc-hbar-lbl">${escapeHtml(it.label)}</span>
                  <div class="vc-hbar-track"><div class="vc-hbar-fill" style="width:${pct}%; background:${it.color};"></div></div>
                  <span class="vc-hbar-val">${it.value}</span>
                </div>`;
              })
              .join("")}
          </div>`;
        }

        if (type === "donut") {
          const total = Math.max(1, items.reduce((s, i) => s + Math.max(0, Number(i.value) || 0), 0));
          const r = 46;
          const circ = 2 * Math.PI * r;
          let offset = 0;
          const arcs = items
            .map((it) => {
              const frac = Math.max(0, Number(it.value) || 0) / total;
              const len = frac * circ;
              const el = `<circle cx="64" cy="64" r="${r}" fill="none" stroke="${it.color}" stroke-width="18" stroke-dasharray="${len.toFixed(1)} ${circ.toFixed(1)}" stroke-dashoffset="${(-offset).toFixed(1)}" transform="rotate(-90 64 64)"></circle>`;
              offset += len;
              return el;
            })
            .join("");

          return `<div class="vc-donut-wrap">
            <svg viewBox="0 0 128 128" class="vc-donut-svg">
              <circle cx="64" cy="64" r="${r}" fill="none" stroke="var(--border)" stroke-width="18"></circle>
              ${arcs}
              <text x="64" y="61" text-anchor="middle" class="vc-donut-total">${total}</text>
              <text x="64" y="76" text-anchor="middle" class="vc-donut-sub">${t("vblk.totalUpper")}</text>
            </svg>
            <div class="vc-legend">
              ${items
                .map((it) => {
                  const pct = Math.round(((Math.max(0, it.value) || 0) / total) * 100);
                  return `<div class="vc-leg-row">
                    <span class="vc-leg-dot" style="background:${it.color};"></span>
                    <span class="vc-leg-name">${escapeHtml(it.label)}</span>
                    <span class="vc-leg-val">${it.value} (${t("stats.percent", { n: pct })})</span>
                  </div>`;
                })
                .join("")}
            </div>
          </div>`;
        }

        if (type === "pie") {
          const total = Math.max(1, items.reduce((s, i) => s + Math.max(0, Number(i.value) || 0), 0));
          let a0 = -Math.PI / 2;
          const R = 58;
          const slices = items
            .map((it) => {
              const frac = Math.max(0, Number(it.value) || 0) / total;
              if (frac <= 0) return "";
              if (frac >= 0.9999) return `<circle cx="64" cy="64" r="${R}" fill="${it.color}" />`;
              const a1 = a0 + frac * Math.PI * 2;
              const large = frac > 0.5 ? 1 : 0;
              const p0 = [64 + R * Math.cos(a0), 64 + R * Math.sin(a0)];
              const p1 = [64 + R * Math.cos(a1), 64 + R * Math.sin(a1)];
              const mid = (a0 + a1) / 2;
              const lx = 64 + R * 0.62 * Math.cos(mid);
              const ly = 64 + R * 0.62 * Math.sin(mid);
              a0 = a1;
              return `<path d="M64 64 L${p0[0].toFixed(2)} ${p0[1].toFixed(2)} A${R} ${R} 0 ${large} 1 ${p1[0].toFixed(2)} ${p1[1].toFixed(2)} Z" fill="${it.color}" stroke="var(--bg-surface)" stroke-width="1.5" />${
                frac >= 0.07 ? `<text x="${lx.toFixed(1)}" y="${(ly + 3.5).toFixed(1)}" text-anchor="middle" class="vc-pie-pct">${t("stats.percent", { n: Math.round(frac * 100) })}</text>` : ""
              }`;
            })
            .join("");
          return `<div class="vc-donut-wrap">
            <svg viewBox="0 0 128 128" class="vc-donut-svg">${slices}</svg>
            <div class="vc-legend">
              ${items
                .map((it) => `<div class="vc-leg-row"><span class="vc-leg-dot" style="background:${it.color};"></span><span class="vc-leg-name">${escapeHtml(it.label)}</span><span class="vc-leg-val">${it.value}</span></div>`)
                .join("")}
            </div>
          </div>`;
        }

        if (type === "radar") {
          const n = Math.max(3, items.length);
          const cx = 160, cy = 110, R = 76;
          const pt = (i: number, f: number) => {
            const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
            return [cx + R * f * Math.cos(a), cy + R * f * Math.sin(a)];
          };
          const rings = [0.25, 0.5, 0.75, 1]
            .map((f) => `<polygon points="${Array.from({ length: n }, (_, i) => pt(i, f).map((v) => v.toFixed(1)).join(",")).join(" ")}" fill="none" stroke="var(--border)" />`)
            .join("");
          const axes = Array.from({ length: n }, (_, i) => {
            const [x, y] = pt(i, 1);
            const [lx, ly] = pt(i, 1.2);
            const it = items[i];
            const anchor = lx < cx - 8 ? "end" : lx > cx + 8 ? "start" : "middle";
            return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--border)" />${
              it ? `<text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" text-anchor="${anchor}" class="vc-svg-lbl">${escapeHtml(it.label)}</text>` : ""
            }`;
          }).join("");
          const col = items[0]?.color || "#2383e2";
          const shape = Array.from({ length: n }, (_, i) => pt(i, items[i] ? Math.max(0, items[i].value) / maxVal : 0).map((v) => v.toFixed(1)).join(",")).join(" ");
          const dots = items
            .map((it, i) => {
              const [x, y] = pt(i, Math.max(0, it.value) / maxVal);
              return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" fill="${it.color}" stroke="var(--bg-surface)" stroke-width="1.5" />`;
            })
            .join("");
          return `<svg viewBox="0 0 320 220" class="vc-svg vc-radar">${rings}${axes}
            <polygon points="${shape}" fill="${col}" fill-opacity="0.18" stroke="${col}" stroke-width="2" stroke-linejoin="round" />${dots}</svg>`;
        }

        const w = 440;
        const h = 158;
        const padX = 28;
        const padTop = 22;
        const padBot = 26;
        const plotH = h - padTop - padBot;

        if (type === "line") {
          const col = items[0]?.color || "#3b5bdb";
          const step = items.length > 1 ? (w - padX * 2) / (items.length - 1) : 0;
          const pts = items.map((it, idx) => ({
            x: items.length === 1 ? w / 2 : padX + idx * step,
            y: padTop + plotH - (Math.max(0, it.value) / maxVal) * plotH,
            it,
          }));
          const polyPts = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
          const areaPts = `${pts[0].x.toFixed(1)},${padTop + plotH} ${polyPts} ${pts[pts.length - 1].x.toFixed(1)},${padTop + plotH}`;
          return `<svg viewBox="0 0 ${w} ${h}" class="vc-svg">
            <defs>
              <linearGradient id="vcAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="${col}" stop-opacity="0.28" />
                <stop offset="100%" stop-color="${col}" stop-opacity="0.02" />
              </linearGradient>
            </defs>
            <line x1="${padX}" y1="${padTop + plotH}" x2="${w - padX}" y2="${padTop + plotH}" stroke="var(--border)" />
            <polygon points="${areaPts}" fill="url(#vcAreaGrad)" />
            <polyline points="${polyPts}" fill="none" stroke="${col}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
            ${pts
              .map(
                (p) => `
              <circle cx="${p.x}" cy="${p.y}" r="4.5" fill="${p.it.color}" stroke="var(--bg-surface)" stroke-width="2" />
              <text x="${p.x}" y="${p.y - 9}" text-anchor="middle" class="vc-svg-val">${p.it.value}</text>
              <text x="${p.x}" y="${h - 7}" text-anchor="middle" class="vc-svg-lbl">${escapeHtml(p.it.label)}</text>`
              )
              .join("")}
          </svg>`;
        }

        // Default: vertical bars
        const slot = (w - padX * 2) / items.length;
        const barW = Math.min(46, slot * 0.56);
        return `<svg viewBox="0 0 ${w} ${h}" class="vc-svg">
          <line x1="${padX}" y1="${padTop + plotH}" x2="${w - padX}" y2="${padTop + plotH}" stroke="var(--border)" />
          <line x1="${padX}" y1="${padTop + plotH / 2}" x2="${w - padX}" y2="${padTop + plotH / 2}" stroke="var(--border)" stroke-dasharray="3 3" opacity="0.6" />
          ${items
            .map((it, idx) => {
              const cx = padX + idx * slot + slot / 2;
              const bh = Math.max(3, (Math.max(0, it.value) / maxVal) * plotH);
              const y = padTop + plotH - bh;
              return `
                <rect x="${cx - barW / 2}" y="${y}" width="${barW}" height="${bh}" rx="5" fill="${it.color}" />
                <text x="${cx}" y="${y - 6}" text-anchor="middle" class="vc-svg-val">${it.value}</text>
                <text x="${cx}" y="${h - 7}" text-anchor="middle" class="vc-svg-lbl">${escapeHtml(it.label)}</text>`;
            })
            .join("")}
        </svg>`;
      };

      const render = () => {
        const items = parseJsonAttr<ChartPoint[]>(String(node.attrs.items || ""), DEFAULT_CHART_ITEMS());
        const type = String(node.attrs.chartType || "bar");
        const variant = String(node.attrs.variant || "card");

        dom.className = `viz-block viz-chart vb-style-${variant}`;
        dom.innerHTML = `
          <div class="vb-head">
            <input type="text" class="vb-title-input" value="${escapeAttr(String(node.attrs.title || ""))}" />
            <div class="vb-tools">
              <button type="button" class="blk-tool-pill ${type === "bar" ? "active" : ""}" data-ct="bar">Bar</button>
              <button type="button" class="blk-tool-pill ${type === "hbar" ? "active" : ""}" data-ct="hbar">${t("vblk.horizontal")}</button>
              <button type="button" class="blk-tool-pill ${type === "donut" ? "active" : ""}" data-ct="donut">${t("vblk.ring")}</button>
              <button type="button" class="blk-tool-pill ${type === "line" ? "active" : ""}" data-ct="line">${t("vblk.line")}</button>
              <button type="button" class="blk-tool-pill ${type === "pie" ? "active" : ""}" data-ct="pie">${t("vblk.pie")}</button>
              <button type="button" class="blk-tool-pill ${type === "radar" ? "active" : ""}" data-ct="radar">Radar</button>
              <span class="fmt-sep" style="height:14px;"></span>
              <button type="button" class="blk-tool-pill" data-cvar>${variant === "card" ? t("vblk.card") : variant === "glass" ? t("vblk.glass") : t("vblk.minimal")}</button>
              <button type="button" class="blk-tool-pill ${editOpen ? "active" : ""}" data-cedit>${icons.sliders} ${t("vblk.data")}</button>
            </div>
          </div>
          <div class="vc-body">${buildSvg(type, items)}</div>
          ${
            editOpen
              ? `<div class="vc-editor">
                  ${items
                    .map(
                      (it, idx) => `<div class="vc-ed-row">
                        <button type="button" class="blk-tool-color" data-citem-col="${idx}" style="background:${it.color};" title="${t("vblk.pickColorShort")}"></button>
                        <input type="text" class="vc-ed-lbl" data-citem-lbl="${idx}" value="${escapeAttr(it.label)}" />
                        <input type="number" class="vc-ed-val" data-citem-val="${idx}" value="${it.value}" />
                        <button type="button" class="blk-tool-pill" data-citem-del="${idx}">×</button>
                      </div>`
                    )
                    .join("")}
                  <button type="button" class="blk-tool-pill" data-cadd>${icons.plus} ${t("vblk.addRow")}</button>
                </div>`
              : ""
          }
        `;

        const titleInp = dom.querySelector<HTMLInputElement>(".vb-title-input");
        titleInp?.addEventListener("change", () => patchNodeAttrs(editor, getPos, node.attrs, { title: titleInp.value.trim() || t("edm.chart") }));
        titleInp?.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") titleInp.blur(); });

        dom.querySelectorAll<HTMLElement>("[data-ct]").forEach((btn) => {
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            patchNodeAttrs(editor, getPos, node.attrs, { chartType: btn.dataset.ct });
          });
        });

        dom.querySelector("[data-cvar]")?.addEventListener("click", (e) => {
          e.stopPropagation();
          const order = ["card", "glass", "minimal"];
          patchNodeAttrs(editor, getPos, node.attrs, { variant: order[(order.indexOf(variant) + 1) % order.length] });
        });

        dom.querySelector("[data-cedit]")?.addEventListener("click", (e) => {
          e.stopPropagation();
          editOpen = !editOpen;
          render();
        });

        const saveItems = (next: ChartPoint[]) => patchNodeAttrs(editor, getPos, node.attrs, { items: JSON.stringify(next) });

        dom.querySelectorAll<HTMLInputElement>("[data-citem-lbl]").forEach((inp) => {
          inp.addEventListener("change", () => {
            const next = [...items];
            next[Number(inp.dataset.citemLbl)].label = inp.value;
            saveItems(next);
          });
          inp.addEventListener("keydown", (e) => e.stopPropagation());
        });

        dom.querySelectorAll<HTMLInputElement>("[data-citem-val]").forEach((inp) => {
          inp.addEventListener("change", () => {
            const next = [...items];
            next[Number(inp.dataset.citemVal)].value = parseFloat(inp.value) || 0;
            saveItems(next);
          });
          inp.addEventListener("keydown", (e) => e.stopPropagation());
        });

        dom.querySelectorAll<HTMLElement>("[data-citem-col]").forEach((btn) => {
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const idx = Number(btn.dataset.citemCol);
            const rect = btn.getBoundingClientRect();
            openColorStudioPopover(
              { x: rect.left, y: rect.bottom + 6 },
              {
                title: t("vblk.seriesColor"),
                initialColor: items[idx].color,
                onPick: (hex) => {
                  const next = [...items];
                  next[idx].color = hex || "#3b5bdb";
                  saveItems(next);
                },
              }
            );
          });
        });

        dom.querySelectorAll<HTMLElement>("[data-citem-del]").forEach((btn) => {
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            if (items.length <= 1) return;
            saveItems(items.filter((_, idx) => idx !== Number(btn.dataset.citemDel)));
          });
        });

        dom.querySelector("[data-cadd]")?.addEventListener("click", (e) => {
          e.stopPropagation();
          const palette = ["#3b5bdb", "#1e7356", "#d97706", "#9333ea", "#0284c7", "#dc2626"];
          saveItems([...items, { label: t("vblk.dataN", { n: items.length + 1 }), value: 50, color: palette[items.length % palette.length] }]);
        });
      };

      render();
      return {
        dom,
        stopEvent: (e) => shouldStopBlockEvent(e, "input, button"),
        ignoreMutation: () => true,
        update(updated) {
          if (updated.type.name !== "chartBlock") return false;
          node = updated;
          render();
          return true;
        },
      };
    };
  },
  addStorage() {
    return {
      markdown: {
        serialize(
          state: { write: (s: string) => void; closeBlock: (n: unknown) => void },
          node: { attrs: Record<string, unknown> }
        ) {
          state.write(
            `<div data-chart-block="true" data-title="${escapeAttr(String(node.attrs.title || ""))}" data-chart-type="${escapeAttr(String(node.attrs.chartType || "bar"))}" data-variant="${escapeAttr(String(node.attrs.variant || "card"))}" data-items="${escapeAttr(String(node.attrs.items || "[]"))}"></div>`
          );
          state.closeBlock(node);
        },
        parse: {},
      },
    };
  },
});

/* ============================================================================
 * 5. METRIC / KPI CARDS BLOCK (Bento / Gradyan / Minimal / Pill + Sınırsız Renk)
 * ============================================================================ */
export interface MetricItem {
  label: string;
  value: string;
  delta: string;
  trend: "up" | "down" | "flat";
  color: string;
}

const DEFAULT_METRICS = (): MetricItem[] => [
  { label: t("vblk.mWeekFocus"), value: t("vblk.mValueHours"), delta: "+14%", trend: "up", color: "#3b5bdb" },
  { label: t("vblk.mModules"), value: "12 / 15", delta: "%80", trend: "up", color: "#1e7356" },
  { label: t("vblk.mTasks"), value: "4", delta: t("vblk.mStable"), trend: "flat", color: "#d97706" },
];

export const MetricBlock = Node.create({
  name: "metricBlock",
  group: "block",
  atom: true,
  addAttributes() {
    return {
      variant: { default: "bento", parseHTML: (el) => el.getAttribute("data-variant") || "bento" },
      items: {
        default: JSON.stringify(DEFAULT_METRICS()),
        parseHTML: (el) => el.getAttribute("data-items") || JSON.stringify(DEFAULT_METRICS()),
      },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-metric-block]" }];
  },
  renderHTML({ node }) {
    return ["div", { "data-metric-block": "true", "data-variant": node.attrs.variant, "data-items": node.attrs.items, class: "viz-block" }];
  },
  addNodeView() {
    return ({ node, getPos, editor }) => {
      const dom = document.createElement("div");
      dom.contentEditable = "false";

      const render = () => {
        const items = parseJsonAttr<MetricItem[]>(String(node.attrs.items || ""), DEFAULT_METRICS());
        const variant = String(node.attrs.variant || "bento");
        dom.className = `viz-block viz-metrics vm-style-${variant}`;

        dom.innerHTML = `
          <div class="vb-head" style="margin-bottom:8px;">
            <span class="vm-caption">${icons.trendingUp} ${t("vblk.kpiCaption")}</span>
            <div class="vb-tools">
              <button type="button" class="blk-tool-pill" data-mvar>${
                variant === "bento" ? "Bento" : variant === "gradient" ? t("vblk.gradient") : variant === "minimal" ? t("vblk.line") : "Pill"
              }</button>
              <button type="button" class="blk-tool-pill" data-madd>${icons.plus} ${t("vblk.card")}</button>
            </div>
          </div>
          <div class="vm-grid">
            ${items
              .map(
                (m, idx) => `<div class="vm-card" style="--blk-accent:${resolveBlockAccentColor(m.color)};">
                  <div class="vm-card-top">
                    <input type="text" class="vm-lbl-inp" data-mi-lbl="${idx}" value="${escapeAttr(m.label)}" />
                    <div class="vm-card-acts">
                      <button type="button" class="blk-tool-color" data-mi-col="${idx}" style="background:${m.color};" title="${t("vblk.pickColorShort")}"></button>
                      <button type="button" class="vm-del-btn" data-mi-del="${idx}" title="${t("vblk.removeCard")}">×</button>
                    </div>
                  </div>
                  <div class="vm-val-row">
                    <input type="text" class="vm-val-inp" data-mi-val="${idx}" value="${escapeAttr(m.value)}" />
                    <button type="button" class="vm-trend trend-${m.trend}" data-mi-trend="${idx}" title="${t("vblk.trendTip")}">
                      <input type="text" class="vm-delta-inp" data-mi-delta="${idx}" value="${escapeAttr(m.delta)}" />
                    </button>
                  </div>
                </div>`
              )
              .join("")}
          </div>
        `;

        const saveItems = (next: MetricItem[]) => patchNodeAttrs(editor, getPos, node.attrs, { items: JSON.stringify(next) });

        dom.querySelector("[data-mvar]")?.addEventListener("click", (e) => {
          e.stopPropagation();
          const order = ["bento", "gradient", "minimal", "pill"];
          patchNodeAttrs(editor, getPos, node.attrs, { variant: order[(order.indexOf(variant) + 1) % order.length] });
        });

        dom.querySelector("[data-madd]")?.addEventListener("click", (e) => {
          e.stopPropagation();
          if (items.length >= 4) return;
          const colors = ["#3b5bdb", "#1e7356", "#d97706", "#9333ea"];
          saveItems([...items, { label: t("vblk.newMetric"), value: "100", delta: "+5%", trend: "up", color: colors[items.length % 4] }]);
        });

        dom.querySelectorAll<HTMLInputElement>("[data-mi-lbl]").forEach((inp) => {
          inp.addEventListener("change", () => {
            const next = [...items];
            next[Number(inp.dataset.miLbl)].label = inp.value;
            saveItems(next);
          });
          inp.addEventListener("keydown", (e) => e.stopPropagation());
        });

        dom.querySelectorAll<HTMLInputElement>("[data-mi-val]").forEach((inp) => {
          inp.addEventListener("change", () => {
            const next = [...items];
            next[Number(inp.dataset.miVal)].value = inp.value;
            saveItems(next);
          });
          inp.addEventListener("keydown", (e) => e.stopPropagation());
        });

        dom.querySelectorAll<HTMLInputElement>("[data-mi-delta]").forEach((inp) => {
          inp.addEventListener("click", (e) => e.stopPropagation());
          inp.addEventListener("change", () => {
            const next = [...items];
            next[Number(inp.dataset.miDelta)].delta = inp.value;
            saveItems(next);
          });
          inp.addEventListener("keydown", (e) => e.stopPropagation());
        });

        dom.querySelectorAll<HTMLElement>("[data-mi-trend]").forEach((btn) => {
          btn.addEventListener("click", (e) => {
            if ((e.target as HTMLElement).tagName === "INPUT") return;
            e.stopPropagation();
            const idx = Number(btn.dataset.miTrend);
            const order: MetricItem["trend"][] = ["up", "flat", "down"];
            const next = [...items];
            next[idx].trend = order[(order.indexOf(next[idx].trend) + 1) % 3];
            saveItems(next);
          });
        });

        dom.querySelectorAll<HTMLElement>("[data-mi-col]").forEach((btn) => {
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const idx = Number(btn.dataset.miCol);
            const rect = btn.getBoundingClientRect();
            openColorStudioPopover(
              { x: rect.left - 120, y: rect.bottom + 6 },
              {
                title: t("vblk.metricColor"),
                initialColor: items[idx].color,
                onPick: (hex) => {
                  const next = [...items];
                  next[idx].color = hex || "#3b5bdb";
                  saveItems(next);
                },
              }
            );
          });
        });

        dom.querySelectorAll<HTMLElement>("[data-mi-del]").forEach((btn) => {
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            if (items.length <= 1) return;
            saveItems(items.filter((_, idx) => idx !== Number(btn.dataset.miDel)));
          });
        });
      };

      render();
      return {
        dom,
        stopEvent: (e) => shouldStopBlockEvent(e, "input, button"),
        ignoreMutation: () => true,
        update(updated) {
          if (updated.type.name !== "metricBlock") return false;
          node = updated;
          render();
          return true;
        },
      };
    };
  },
  addStorage() {
    return {
      markdown: {
        serialize(
          state: { write: (s: string) => void; closeBlock: (n: unknown) => void },
          node: { attrs: Record<string, unknown> }
        ) {
          state.write(
            `<div data-metric-block="true" data-variant="${escapeAttr(String(node.attrs.variant || "bento"))}" data-items="${escapeAttr(String(node.attrs.items || "[]"))}"></div>`
          );
          state.closeBlock(node);
        },
        parse: {},
      },
    };
  },
});

/* ============================================================================
 * 6. STEPS / TIMELINE ROADMAP BLOCK (Dikey / Yatay / Kartlar + Sınırsız Renk)
 * ============================================================================ */
export interface StepItem {
  title: string;
  subtitle: string;
  state: "done" | "active" | "todo";
}

const DEFAULT_STEPS = (): StepItem[] => [
  { title: t("vblk.s1"), subtitle: t("vblk.s1d"), state: "done" },
  { title: t("vblk.s2"), subtitle: t("vblk.s2d"), state: "active" },
  { title: t("vblk.s3"), subtitle: t("vblk.s3d"), state: "todo" },
];

export const StepsBlock = Node.create({
  name: "stepsBlock",
  group: "block",
  atom: true,
  addAttributes() {
    return {
      title: { default: t("vblk.roadmap"), parseHTML: (el) => el.getAttribute("data-title") || t("vblk.roadmap") },
      variant: { default: "vertical", parseHTML: (el) => el.getAttribute("data-variant") || "vertical" },
      color: { default: "#3b5bdb", parseHTML: (el) => el.getAttribute("data-color") || "#3b5bdb" },
      items: {
        default: JSON.stringify(DEFAULT_STEPS()),
        parseHTML: (el) => el.getAttribute("data-items") || JSON.stringify(DEFAULT_STEPS()),
      },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-steps-block]" }];
  },
  renderHTML({ node }) {
    return [
      "div",
      {
        "data-steps-block": "true",
        "data-title": node.attrs.title,
        "data-variant": node.attrs.variant,
        "data-color": node.attrs.color,
        "data-items": node.attrs.items,
        class: "viz-block",
      },
    ];
  },
  addNodeView() {
    return ({ node, getPos, editor }) => {
      const dom = document.createElement("div");
      dom.contentEditable = "false";

      const render = () => {
        const items = parseJsonAttr<StepItem[]>(String(node.attrs.items || ""), DEFAULT_STEPS());
        const variant = String(node.attrs.variant || "vertical");
        const accent = resolveBlockAccentColor(String(node.attrs.color || ""), "#3b5bdb");
        dom.className = `viz-block viz-steps vs-variant-${variant}`;
        dom.style.setProperty("--blk-accent", accent);

        dom.innerHTML = `
          <div class="vb-head">
            <input type="text" class="vb-title-input" value="${escapeAttr(String(node.attrs.title || ""))}" />
            <div class="vb-tools">
              <button type="button" class="blk-tool-pill" data-svar>${
                variant === "vertical" ? t("vblk.vertical") : variant === "horizontal" ? t("vblk.horizontalStrip") : t("vblk.stepCard")
              }</button>
              <button type="button" class="blk-tool-color" data-scol style="background:${accent};" title="${t("vblk.themeColor")}"></button>
              <button type="button" class="blk-tool-pill" data-sadd>${icons.plus} ${t("vblk.step")}</button>
            </div>
          </div>
          <div class="vs-list">
            ${items
              .map(
                (st, idx) => `<div class="vs-item state-${st.state}">
                  <button type="button" class="vs-node" data-s-state="${idx}" title="${t("vblk.stateTip")}">
                    ${st.state === "done" ? icons.check : `<span>${idx + 1}</span>`}
                  </button>
                  <div class="vs-content">
                    <div class="vs-row-top">
                      <input type="text" class="vs-title-inp" data-s-title="${idx}" value="${escapeAttr(st.title)}" />
                      <button type="button" class="vm-del-btn" data-s-del="${idx}">×</button>
                    </div>
                    <input type="text" class="vs-sub-inp" data-s-sub="${idx}" value="${escapeAttr(st.subtitle)}" placeholder="${t("vblk.detailDate")}" />
                  </div>
                </div>`
              )
              .join("")}
          </div>
        `;

        const saveItems = (next: StepItem[]) => patchNodeAttrs(editor, getPos, node.attrs, { items: JSON.stringify(next) });
        const titleInp = dom.querySelector<HTMLInputElement>(".vb-title-input");
        titleInp?.addEventListener("change", () => patchNodeAttrs(editor, getPos, node.attrs, { title: titleInp.value.trim() || t("vblk.roadmapShort") }));
        titleInp?.addEventListener("keydown", (e) => e.stopPropagation());

        dom.querySelector("[data-svar]")?.addEventListener("click", (e) => {
          e.stopPropagation();
          const order = ["vertical", "horizontal", "cards"];
          patchNodeAttrs(editor, getPos, node.attrs, { variant: order[(order.indexOf(variant) + 1) % order.length] });
        });

        dom.querySelector("[data-scol]")?.addEventListener("click", (e) => {
          e.stopPropagation();
          const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
          openColorStudioPopover(
            { x: rect.left - 180, y: rect.bottom + 6 },
            {
              title: t("vblk.timelineColor"),
              initialColor: accent,
              onPick: (hex) => patchNodeAttrs(editor, getPos, node.attrs, { color: hex || "#3b5bdb" }),
            }
          );
        });

        dom.querySelector("[data-sadd]")?.addEventListener("click", (e) => {
          e.stopPropagation();
          saveItems([...items, { title: t("vblk.stepN", { n: items.length + 1 }), subtitle: t("vblk.addDesc"), state: "todo" }]);
        });

        dom.querySelectorAll<HTMLElement>("[data-s-state]").forEach((btn) => {
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const idx = Number(btn.dataset.sState);
            const order: StepItem["state"][] = ["done", "active", "todo"];
            const next = [...items];
            next[idx].state = order[(order.indexOf(next[idx].state) + 1) % 3];
            saveItems(next);
          });
        });

        dom.querySelectorAll<HTMLInputElement>("[data-s-title]").forEach((inp) => {
          inp.addEventListener("change", () => {
            const next = [...items];
            next[Number(inp.dataset.sTitle)].title = inp.value;
            saveItems(next);
          });
          inp.addEventListener("keydown", (e) => e.stopPropagation());
        });

        dom.querySelectorAll<HTMLInputElement>("[data-s-sub]").forEach((inp) => {
          inp.addEventListener("change", () => {
            const next = [...items];
            next[Number(inp.dataset.sSub)].subtitle = inp.value;
            saveItems(next);
          });
          inp.addEventListener("keydown", (e) => e.stopPropagation());
        });

        dom.querySelectorAll<HTMLElement>("[data-s-del]").forEach((btn) => {
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            if (items.length <= 1) return;
            saveItems(items.filter((_, idx) => idx !== Number(btn.dataset.sDel)));
          });
        });
      };

      render();
      return {
        dom,
        stopEvent: (e) => shouldStopBlockEvent(e, "input, button"),
        ignoreMutation: () => true,
        update(updated) {
          if (updated.type.name !== "stepsBlock") return false;
          node = updated;
          render();
          return true;
        },
      };
    };
  },
  addStorage() {
    return {
      markdown: {
        serialize(
          state: { write: (s: string) => void; closeBlock: (n: unknown) => void },
          node: { attrs: Record<string, unknown> }
        ) {
          state.write(
            `<div data-steps-block="true" data-title="${escapeAttr(String(node.attrs.title || ""))}" data-variant="${escapeAttr(String(node.attrs.variant || "vertical"))}" data-color="${escapeAttr(String(node.attrs.color || "#3b5bdb"))}" data-items="${escapeAttr(String(node.attrs.items || "[]"))}"></div>`
          );
          state.closeBlock(node);
        },
        parse: {},
      },
    };
  },
});

/* ============================================================================
 * 7. COMPARE / PROS & CONS BLOCK (3 Tasarım Çeşidi + Sınırsız İkili Renk)
 * ============================================================================ */
export const CompareBlock = Node.create({
  name: "compareBlock",
  group: "block",
  atom: true,
  addAttributes() {
    return {
      leftTitle: { default: t("vblk.pros"), parseHTML: (el) => el.getAttribute("data-lt") || t("vblk.prosShort") },
      rightTitle: { default: t("vblk.cons"), parseHTML: (el) => el.getAttribute("data-rt") || t("vblk.consShort") },
      leftColor: { default: "#1e7356", parseHTML: (el) => el.getAttribute("data-lc") || "#1e7356" },
      rightColor: { default: "#dc2626", parseHTML: (el) => el.getAttribute("data-rc") || "#dc2626" },
      variant: { default: "split", parseHTML: (el) => el.getAttribute("data-variant") || "split" },
      leftItems: {
        default: JSON.stringify([t("vblk.pro1"), t("vblk.pro2")]),
        parseHTML: (el) => el.getAttribute("data-li") || "[]",
      },
      rightItems: {
        default: JSON.stringify([t("vblk.con1")]),
        parseHTML: (el) => el.getAttribute("data-ri") || "[]",
      },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-compare-block]" }];
  },
  renderHTML({ node }) {
    return [
      "div",
      {
        "data-compare-block": "true",
        "data-lt": node.attrs.leftTitle,
        "data-rt": node.attrs.rightTitle,
        "data-lc": node.attrs.leftColor,
        "data-rc": node.attrs.rightColor,
        "data-variant": node.attrs.variant,
        "data-li": node.attrs.leftItems,
        "data-ri": node.attrs.rightItems,
        class: "viz-block",
      },
    ];
  },
  addNodeView() {
    return ({ node, getPos, editor }) => {
      const dom = document.createElement("div");
      dom.contentEditable = "false";

      const render = () => {
        const variant = String(node.attrs.variant || "split");
        const lc = resolveBlockAccentColor(String(node.attrs.leftColor || ""), "#1e7356");
        const rc = resolveBlockAccentColor(String(node.attrs.rightColor || ""), "#dc2626");
        const leftItems = parseJsonAttr<string[]>(String(node.attrs.leftItems || ""), []);
        const rightItems = parseJsonAttr<string[]>(String(node.attrs.rightItems || ""), []);

        dom.className = `viz-block viz-compare vcmp-style-${variant}`;
        dom.innerHTML = `
          <div class="vb-head" style="margin-bottom:8px;">
            <span class="vm-caption">${icons.columns} ${t("vblk.compareTitle")}</span>
            <div class="vb-tools">
              <button type="button" class="blk-tool-pill" data-cmp-var>${variant === "split" ? t("vblk.twoCards") : variant === "matrix" ? t("vblk.matrix") : t("vblk.minimal")}</button>
            </div>
          </div>
          <div class="vcmp-cols">
            <div class="vcmp-col" style="--blk-accent:${lc};">
              <div class="vcmp-col-head">
                <input type="text" class="vcmp-head-inp" data-cmp-lt value="${escapeAttr(String(node.attrs.leftTitle || ""))}" />
                <button type="button" class="blk-tool-color" data-cmp-lc style="background:${lc};" title="${t("vblk.leftColor")}"></button>
                <button type="button" class="blk-tool-pill" data-cmp-ladd>+</button>
              </div>
              <div class="vcmp-rows">
                ${leftItems
                  .map(
                    (t, idx) => `<div class="vcmp-row">
                      <span class="vcmp-dot"></span>
                      <input type="text" class="vcmp-row-inp" data-li="${idx}" value="${escapeAttr(t)}" />
                      <button type="button" class="vm-del-btn" data-ldel="${idx}">×</button>
                    </div>`
                  )
                  .join("")}
              </div>
            </div>
            <div class="vcmp-col" style="--blk-accent:${rc};">
              <div class="vcmp-col-head">
                <input type="text" class="vcmp-head-inp" data-cmp-rt value="${escapeAttr(String(node.attrs.rightTitle || ""))}" />
                <button type="button" class="blk-tool-color" data-cmp-rc style="background:${rc};" title="${t("vblk.rightColor")}"></button>
                <button type="button" class="blk-tool-pill" data-cmp-radd>+</button>
              </div>
              <div class="vcmp-rows">
                ${rightItems
                  .map(
                    (t, idx) => `<div class="vcmp-row">
                      <span class="vcmp-dot"></span>
                      <input type="text" class="vcmp-row-inp" data-ri="${idx}" value="${escapeAttr(t)}" />
                      <button type="button" class="vm-del-btn" data-rdel="${idx}">×</button>
                    </div>`
                  )
                  .join("")}
              </div>
            </div>
          </div>
        `;

        dom.querySelector("[data-cmp-var]")?.addEventListener("click", (e) => {
          e.stopPropagation();
          const order = ["split", "matrix", "minimal"];
          patchNodeAttrs(editor, getPos, node.attrs, { variant: order[(order.indexOf(variant) + 1) % order.length] });
        });

        const wireCol = (sel: string, attr: string, initCol: string) => {
          dom.querySelector(sel)?.addEventListener("click", (e) => {
            e.stopPropagation();
            const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
            openColorStudioPopover(
              { x: rect.left - 160, y: rect.bottom + 6 },
              { title: t("vblk.columnColor"), initialColor: initCol, onPick: (hex) => patchNodeAttrs(editor, getPos, node.attrs, { [attr]: hex || initCol }) }
            );
          });
        };
        wireCol("[data-cmp-lc]", "leftColor", lc);
        wireCol("[data-cmp-rc]", "rightColor", rc);

        dom.querySelector<HTMLInputElement>("[data-cmp-lt]")?.addEventListener("change", (e) =>
          patchNodeAttrs(editor, getPos, node.attrs, { leftTitle: (e.target as HTMLInputElement).value })
        );
        dom.querySelector<HTMLInputElement>("[data-cmp-rt]")?.addEventListener("change", (e) =>
          patchNodeAttrs(editor, getPos, node.attrs, { rightTitle: (e.target as HTMLInputElement).value })
        );

        dom.querySelector("[data-cmp-ladd]")?.addEventListener("click", (e) => {
          e.stopPropagation();
          patchNodeAttrs(editor, getPos, node.attrs, { leftItems: JSON.stringify([...leftItems, t("vblk.newItem")]) });
        });
        dom.querySelector("[data-cmp-radd]")?.addEventListener("click", (e) => {
          e.stopPropagation();
          patchNodeAttrs(editor, getPos, node.attrs, { rightItems: JSON.stringify([...rightItems, t("vblk.newItem")]) });
        });

        dom.querySelectorAll<HTMLInputElement>("[data-li]").forEach((inp) => {
          inp.addEventListener("change", () => {
            const next = [...leftItems];
            next[Number(inp.dataset.li)] = inp.value;
            patchNodeAttrs(editor, getPos, node.attrs, { leftItems: JSON.stringify(next) });
          });
          inp.addEventListener("keydown", (e) => e.stopPropagation());
        });
        dom.querySelectorAll<HTMLInputElement>("[data-ri]").forEach((inp) => {
          inp.addEventListener("change", () => {
            const next = [...rightItems];
            next[Number(inp.dataset.ri)] = inp.value;
            patchNodeAttrs(editor, getPos, node.attrs, { rightItems: JSON.stringify(next) });
          });
          inp.addEventListener("keydown", (e) => e.stopPropagation());
        });

        dom.querySelectorAll<HTMLElement>("[data-ldel]").forEach((btn) => {
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            patchNodeAttrs(editor, getPos, node.attrs, { leftItems: JSON.stringify(leftItems.filter((_, i) => i !== Number(btn.dataset.ldel))) });
          });
        });
        dom.querySelectorAll<HTMLElement>("[data-rdel]").forEach((btn) => {
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            patchNodeAttrs(editor, getPos, node.attrs, { rightItems: JSON.stringify(rightItems.filter((_, i) => i !== Number(btn.dataset.rdel))) });
          });
        });
        dom.querySelectorAll<HTMLElement>("input").forEach((inp) => inp.addEventListener("keydown", (e) => e.stopPropagation()));
      };

      render();
      return {
        dom,
        stopEvent: (e) => shouldStopBlockEvent(e, "input, button"),
        ignoreMutation: () => true,
        update(updated) {
          if (updated.type.name !== "compareBlock") return false;
          node = updated;
          render();
          return true;
        },
      };
    };
  },
  addStorage() {
    return {
      markdown: {
        serialize(
          state: { write: (s: string) => void; closeBlock: (n: unknown) => void },
          node: { attrs: Record<string, unknown> }
        ) {
          state.write(
            `<div data-compare-block="true" data-lt="${escapeAttr(String(node.attrs.leftTitle || ""))}" data-rt="${escapeAttr(String(node.attrs.rightTitle || ""))}" data-lc="${escapeAttr(String(node.attrs.leftColor || "#1e7356"))}" data-rc="${escapeAttr(String(node.attrs.rightColor || "#dc2626"))}" data-variant="${escapeAttr(String(node.attrs.variant || "split"))}" data-li="${escapeAttr(String(node.attrs.leftItems || "[]"))}" data-ri="${escapeAttr(String(node.attrs.rightItems || "[]"))}"></div>`
          );
          state.closeBlock(node);
        },
        parse: {},
      },
    };
  },
});

/* ============================================================================
 * 8. DESIGN QUOTE CARD BLOCK (4 Tasarım Çeşidi + Sınırsız Renk)
 * ============================================================================ */
export const QuoteBlock = Node.create({
  name: "quoteBlock",
  group: "block",
  atom: true,
  addAttributes() {
    return {
      text: { default: t("vblk.quoteText"), parseHTML: (el) => el.getAttribute("data-text") || "" },
      author: { default: t("vblk.quoteSource"), parseHTML: (el) => el.getAttribute("data-author") || "" },
      variant: { default: "editorial", parseHTML: (el) => el.getAttribute("data-variant") || "editorial" },
      color: { default: "#3b5bdb", parseHTML: (el) => el.getAttribute("data-color") || "#3b5bdb" },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-quote-block]" }];
  },
  renderHTML({ node }) {
    return [
      "div",
      {
        "data-quote-block": "true",
        "data-text": node.attrs.text,
        "data-author": node.attrs.author,
        "data-variant": node.attrs.variant,
        "data-color": node.attrs.color,
        class: "viz-block",
      },
    ];
  },
  addNodeView() {
    return ({ node, getPos, editor }) => {
      const dom = document.createElement("div");
      dom.contentEditable = "false";

      const render = () => {
        const variant = String(node.attrs.variant || "editorial");
        const accent = resolveBlockAccentColor(String(node.attrs.color || ""), "#3b5bdb");
        dom.className = `viz-block viz-quote vq-style-${variant}`;
        dom.style.setProperty("--blk-accent", accent);

        dom.innerHTML = `
          <div class="vq-mark">${icons.quote}</div>
          <div class="vq-main">
            <textarea class="vq-text-inp" rows="2">${escapeHtml(String(node.attrs.text || ""))}</textarea>
            <div class="vq-foot">
              <input type="text" class="vq-auth-inp" value="${escapeAttr(String(node.attrs.author || ""))}" placeholder="${t("vblk.sourceSub")}" />
              <div class="vb-tools vq-tools">
                <button type="button" class="blk-tool-pill" data-qvar>${
                  variant === "editorial" ? t("vblk.editorial") : variant === "card" ? t("vblk.colorCard") : variant === "leftbar" ? t("vblk.leftLine") : t("vblk.manifesto")
                }</button>
                <button type="button" class="blk-tool-color" data-qcol style="background:${accent};" title="${t("vblk.accentColor")}"></button>
              </div>
            </div>
          </div>
        `;

        const txt = dom.querySelector<HTMLTextAreaElement>(".vq-text-inp")!;
        const auth = dom.querySelector<HTMLInputElement>(".vq-auth-inp")!;
        txt.addEventListener("change", () => patchNodeAttrs(editor, getPos, node.attrs, { text: txt.value }));
        txt.addEventListener("keydown", (e) => e.stopPropagation());
        auth.addEventListener("change", () => patchNodeAttrs(editor, getPos, node.attrs, { author: auth.value }));
        auth.addEventListener("keydown", (e) => e.stopPropagation());

        dom.querySelector("[data-qvar]")?.addEventListener("click", (e) => {
          e.stopPropagation();
          const order = ["editorial", "card", "leftbar", "center"];
          patchNodeAttrs(editor, getPos, node.attrs, { variant: order[(order.indexOf(variant) + 1) % order.length] });
        });

        dom.querySelector("[data-qcol]")?.addEventListener("click", (e) => {
          e.stopPropagation();
          const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
          openColorStudioPopover(
            { x: rect.left - 180, y: rect.bottom + 6 },
            {
              title: t("vblk.quoteColor"),
              initialColor: accent,
              onPick: (hex) => patchNodeAttrs(editor, getPos, node.attrs, { color: hex || "#3b5bdb" }),
            }
          );
        });
      };

      render();
      return {
        dom,
        stopEvent: (e) => shouldStopBlockEvent(e, "textarea, input, button"),
        ignoreMutation: () => true,
        update(updated) {
          if (updated.type.name !== "quoteBlock") return false;
          node = updated;
          render();
          return true;
        },
      };
    };
  },
  addStorage() {
    return {
      markdown: {
        serialize(
          state: { write: (s: string) => void; closeBlock: (n: unknown) => void },
          node: { attrs: Record<string, unknown> }
        ) {
          state.write(
            `<div data-quote-block="true" data-text="${escapeAttr(String(node.attrs.text || ""))}" data-author="${escapeAttr(String(node.attrs.author || ""))}" data-variant="${escapeAttr(String(node.attrs.variant || "editorial"))}" data-color="${escapeAttr(String(node.attrs.color || "#3b5bdb"))}"></div>`
          );
          state.closeBlock(node);
        },
        parse: {},
      },
    };
  },
});

/* ============================================================================
 * 9. COLUMNS (Notion-style side-by-side columns that hold any blocks)
 * Saved as nested HTML wrappers with blank lines, so the children stay real markdown:
 *   <div data-columns="2">  <div data-column="true">  ...md...  </div>  ...  </div>
 * ============================================================================ */
type MdState = { write: (s: string) => void; renderContent: (n: unknown) => void; closeBlock: (n: unknown) => void; ensureNewLine?: () => void };

export const ColumnsBlock = Node.create({
  name: "columnsBlock",
  group: "block",
  content: "columnBlock{2,4}",
  isolating: true,
  defining: true,
  addAttributes() {
    return {
      count: { default: 2, parseHTML: (el) => Number(el.getAttribute("data-columns")) || 2 },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-columns]" }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-columns": String(node.childCount || node.attrs.count || 2),
        class: "lk-columns",
        style: `--lk-cols:${node.childCount || node.attrs.count || 2};`,
      }),
      0,
    ];
  },
  addStorage() {
    return {
      markdown: {
        serialize(state: MdState, node: { childCount: number }) {
          state.write(`<div data-columns="${node.childCount}">\n\n`);
          state.renderContent(node);
          state.write(`</div>`);
          state.closeBlock(node);
        },
        parse: {},
      },
    };
  },
});

export const ColumnBlock = Node.create({
  name: "columnBlock",
  content: "block+",
  isolating: true,
  defining: true,
  parseHTML() {
    return [{ tag: "div[data-column]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-column": "true", class: "lk-column" }), 0];
  },
  addStorage() {
    return {
      markdown: {
        serialize(state: MdState, node: unknown) {
          state.write(`<div data-column="true">\n\n`);
          state.renderContent(node);
          state.write(`</div>`);
          state.closeBlock(node);
        },
        parse: {},
      },
    };
  },
});
