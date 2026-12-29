/* ============================================================================
 * Visual canvas (whiteboard): cards, shapes, arrows and free drawing.
 * Cards are edited in place (double-click), selection and dragging only touch
 * the DOM they change, so a click never rebuilds the board under the mouse.
 * ============================================================================ */
import { api, NoteMeta } from "./api";
import { icons } from "./icons";
import { mountDesktopSelect, openDesktopPrompt } from "./ui";
import { t } from "./i18n";

export type CanvasKind = "sticky" | "rect" | "diamond" | "circle" | "text" | "note";

export interface CanvasItem {
  id: string;
  kind: CanvasKind;
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  color: string;
  notePath?: string;
}

export interface CanvasEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
}

export interface CanvasStroke {
  points: Array<{ x: number; y: number }>;
  color: string;
  width: number;
}

export interface CanvasState {
  /** 2 = saved by this version (an empty board stays empty) */
  v?: number;
  items: CanvasItem[];
  edges: CanvasEdge[];
  strokes: CanvasStroke[];
}

const CARD_COLORS = ["#fef3c7", "#e0e7ff", "#dcfce7", "#fce7f3", "#ffedd5", "#ffffff"];
const INK_COLORS = ["#37352f", "#2383e2", "#e03e3e", "#0f7b6c", "#d9730d", "#6940a5"];
const MIN_W = 60;
const MIN_H = 36;
const WORLD_MIN_W = 2400;
const WORLD_MIN_H = 1600;

const svgIcon = (inner: string) =>
  `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
const ICON_CIRCLE = svgIcon('<circle cx="12" cy="12" r="8"/>');
const ICON_TEXT = svgIcon('<path d="M5 6V4h14v2M12 4v16M9 20h6"/>');
const ICON_ERASER = svgIcon('<path d="M16 3l5 5-11 11H5l-2-2z"/><path d="M14 18h7"/>');
const ICON_FIT = svgIcon('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>');

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/* ---------- pure helpers (tested) ---------- */

/** Reads a saved board; old saves without items get the three sample cards once. */
export function parseCanvas(raw: string, samples: () => CanvasState): CanvasState {
  let s: Partial<CanvasState> = {};
  try {
    s = JSON.parse(raw) || {};
  } catch {
    s = {};
  }
  const state: CanvasState = {
    v: 2,
    items: Array.isArray(s.items) ? s.items.filter((i) => i && typeof i.id === "string") : [],
    edges: Array.isArray(s.edges) ? s.edges.filter((e) => e && e.from && e.to) : [],
    strokes: Array.isArray(s.strokes) ? s.strokes.filter((k) => k && Array.isArray(k.points)) : [],
  };
  if (!s.v && !state.items.length && !state.strokes.length) return { ...samples(), v: 2 };
  return state;
}

/** Arrow from one card to another: leaves and enters on the sides that face each other. */
export function edgeGeometry(a: CanvasItem, b: CanvasItem): { d: string; mx: number; my: number } {
  const ax = a.x + a.w / 2;
  const ay = a.y + a.h / 2;
  const bx = b.x + b.w / 2;
  const by = b.y + b.h / 2;
  const horizontal = Math.abs(bx - ax) * a.h >= Math.abs(by - ay) * a.w;
  let x1: number, y1: number, x2: number, y2: number, d: string;
  if (horizontal) {
    const dir = bx >= ax ? 1 : -1;
    x1 = ax + (dir * a.w) / 2;
    y1 = ay;
    x2 = bx - (dir * b.w) / 2;
    y2 = by;
    const mx = (x1 + x2) / 2;
    d = `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
  } else {
    const dir = by >= ay ? 1 : -1;
    x1 = ax;
    y1 = ay + (dir * a.h) / 2;
    x2 = bx;
    y2 = by - (dir * b.h) / 2;
    const my = (y1 + y2) / 2;
    d = `M ${x1} ${y1} C ${x1} ${my}, ${x2} ${my}, ${x2} ${y2}`;
  }
  return { d, mx: (x1 + x2) / 2, my: (y1 + y2) / 2 };
}

/** Bounding box of everything on the board (null when empty). */
export function contentBounds(state: CanvasState): { x: number; y: number; w: number; h: number } | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const i of state.items) {
    x0 = Math.min(x0, i.x);
    y0 = Math.min(y0, i.y);
    x1 = Math.max(x1, i.x + i.w);
    y1 = Math.max(y1, i.y + i.h);
  }
  for (const s of state.strokes)
    for (const p of s.points) {
      x0 = Math.min(x0, p.x);
      y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x);
      y1 = Math.max(y1, p.y);
    }
  return x0 === Infinity ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Distance from a point to a stroke (for the eraser). */
export function strokeDistance(s: CanvasStroke, x: number, y: number): number {
  let best = Infinity;
  const pts = s.points;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[i + 1] || a;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = dx * dx + dy * dy;
    const k = len ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len)) : 0;
    best = Math.min(best, Math.hypot(a.x + k * dx - x, a.y + k * dy - y));
  }
  return best;
}

/** Splits card text into lines that fit roughly into `chars` characters (for the SVG export). */
export function wrapLines(text: string, chars: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      if (!word) continue;
      if (line && (line + " " + word).length > chars) {
        out.push(line);
        line = word;
      } else line = line ? `${line} ${word}` : word;
    }
    out.push(line);
  }
  return out;
}

/** A self-contained SVG picture of the whole board (cards, arrows, drawings). */
export function canvasToSvg(state: CanvasState, accent = "#2383e2"): string {
  const b = contentBounds(state) || { x: 0, y: 0, w: 200, h: 120 };
  const pad = 40;
  const vx = b.x - pad;
  const vy = b.y - pad;
  const W = Math.ceil(b.w + pad * 2);
  const H = Math.ceil(b.h + pad * 2);
  const ink = (c: string) => (c.startsWith("var(") ? accent : c);
  const x = (s: string) => escapeHtml(s);
  const edges = state.edges
    .map((e) => {
      const a = state.items.find((i) => i.id === e.from);
      const c = state.items.find((i) => i.id === e.to);
      if (!a || !c) return "";
      const g = edgeGeometry(a, c);
      const label = e.label ? `<text x="${g.mx}" y="${g.my + 4}" text-anchor="middle" font-size="12" fill="#37352f" stroke="#ffffff" stroke-width="4" paint-order="stroke">${x(e.label)}</text>` : "";
      return `<path d="${g.d}" stroke="${accent}" stroke-width="2" fill="none" marker-end="url(#a)"/>${label}`;
    })
    .join("");
  const strokes = state.strokes
    .filter((s) => s.points.length > 1)
    .map((s) => `<path d="${s.points.map((p, i) => `${i ? "L" : "M"} ${p.x} ${p.y}`).join(" ")}" stroke="${ink(s.color)}" stroke-width="${s.width}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`)
    .join("");
  const items = state.items
    .map((i) => {
      const fill = i.kind === "note" ? "#ffffff" : i.kind === "text" ? "none" : i.color;
      const stroke = i.kind === "text" ? "none" : "#c9cdd4";
      let shape = "";
      if (i.kind === "circle") shape = `<ellipse cx="${i.x + i.w / 2}" cy="${i.y + i.h / 2}" rx="${i.w / 2}" ry="${i.h / 2}" fill="${fill}" stroke="${stroke}"/>`;
      else if (i.kind === "diamond")
        shape = `<polygon points="${i.x + i.w / 2},${i.y} ${i.x + i.w},${i.y + i.h / 2} ${i.x + i.w / 2},${i.y + i.h} ${i.x},${i.y + i.h / 2}" fill="${fill}" stroke="${stroke}"/>`;
      else shape = `<rect x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}" rx="${i.kind === "sticky" ? 4 : 8}" fill="${fill}" stroke="${stroke}"/>`;
      const centred = i.kind !== "sticky" && i.kind !== "note" && i.kind !== "text";
      const inset = i.kind === "diamond" ? i.w * 0.2 : 12;
      const fs = i.kind === "text" ? 16 : 13;
      const lines = wrapLines(i.text, Math.max(4, Math.floor((i.w - inset * 2) / (fs * 0.55))));
      const lh = fs * 1.35;
      const top = centred ? i.y + i.h / 2 - ((lines.length - 1) * lh) / 2 + fs * 0.35 : i.y + 12 + fs;
      const tx = centred ? i.x + i.w / 2 : i.x + inset;
      const text = lines
        .map((l, n) => `<tspan x="${tx}" y="${top + n * lh}"${i.kind === "note" && n === 0 ? ' font-weight="700"' : ""}>${x(l)}</tspan>`)
        .join("");
      return `${shape}<text font-size="${fs}" fill="#111318" text-anchor="${centred ? "middle" : "start"}">${text}</text>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${vx} ${vy} ${W} ${H}" font-family="Segoe UI, system-ui, sans-serif">
<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="${accent}"/></marker></defs>
<rect x="${vx}" y="${vy}" width="${W}" height="${H}" fill="#ffffff"/>${strokes}${edges}${items}</svg>`;
}

/* ---------- the studio ---------- */

let teardown: (() => void) | null = null;

export async function mountCanvasStudio(container: HTMLElement, notes: NoteMeta[], onOpenNote: (relPath: string) => void, onToast: (msg: string) => void) {
  teardown?.();
  const ac = new AbortController();
  teardown = () => ac.abort();
  const on = <K extends keyof WindowEventMap>(target: Window | Document | HTMLElement, type: K, fn: (e: WindowEventMap[K]) => void, opts: AddEventListenerOptions = {}) =>
    target.addEventListener(type, fn as EventListener, { ...opts, signal: ac.signal });

  const raw = await api.readCanvas().catch(() => "");
  if (ac.signal.aborted) return;
  const state = parseCanvas(raw, () => ({
    items: [
      { id: "c1", kind: "sticky", x: 90, y: 80, w: 200, h: 115, text: t("canvas.sampleIdea"), color: "#fef3c7" },
      { id: "c2", kind: "rect", x: 370, y: 85, w: 190, h: 90, text: t("canvas.sampleStep"), color: "#e0e7ff" },
      { id: "c3", kind: "diamond", x: 640, y: 72, w: 170, h: 120, text: t("canvas.sampleDecision"), color: "#dcfce7" },
    ],
    edges: [
      { id: "e1", from: "c1", to: "c2" },
      { id: "e2", from: "c2", to: "c3" },
    ],
    strokes: [],
  }));

  type Tool = "select" | "connect" | "draw" | "erase";
  let tool: Tool = "select";
  let cardColor = CARD_COLORS[0];
  let inkColor = INK_COLORS[0];
  const selection = new Set<string>();
  let selEdge: string | null = null;
  let connectFrom: string | null = null;
  let editingId: string | null = null;
  let zoom = 1;
  let saveTimer: number | undefined;
  let spaceDown = false;
  const undoStack: string[] = [];
  const redoStack: string[] = [];

  const uid = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const itemById = (id: string) => state.items.find((i) => i.id === id);

  const persist = () => {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      api.saveCanvas(JSON.stringify(state)).catch((e) => onToast(String(e?.message || e)));
    }, 300);
  };
  /** call before a change: the board as it was goes on the undo stack */
  const commit = (snap = JSON.stringify(state)) => {
    undoStack.push(snap);
    if (undoStack.length > 80) undoStack.shift();
    redoStack.length = 0;
  };
  const restore = (snap: string) => {
    const s = JSON.parse(snap) as CanvasState;
    state.items = s.items;
    state.edges = s.edges;
    state.strokes = s.strokes;
    for (const id of [...selection]) if (!itemById(id)) selection.delete(id);
    if (selEdge && !state.edges.some((e) => e.id === selEdge)) selEdge = null;
    persist();
    drawWorld();
    renderToolbar();
  };
  const undo = () => {
    const s = undoStack.pop();
    if (!s) return;
    redoStack.push(JSON.stringify(state));
    restore(s);
  };
  const redo = () => {
    const s = redoStack.pop();
    if (!s) return;
    undoStack.push(JSON.stringify(state));
    restore(s);
  };

  container.innerHTML = `
    <div class="studio-wrap cv-wrap">
      <div class="studio-toolbar" id="cvToolbar"></div>
      <div class="canvas-stage" id="cvStage" tabindex="-1">
        <div class="cv-sizer" id="cvSizer"><div class="cv-world" id="cvWorld"></div></div>
      </div>
      <div class="cv-hint">${escapeHtml(t("canvas.hint"))}</div>
    </div>`;
  const toolbar = container.querySelector<HTMLElement>("#cvToolbar")!;
  const stage = container.querySelector<HTMLElement>("#cvStage")!;
  const sizer = container.querySelector<HTMLElement>("#cvSizer")!;
  const world = container.querySelector<HTMLElement>("#cvWorld")!;

  /** client point → board point */
  const toWorld = (cx: number, cy: number) => {
    const r = world.getBoundingClientRect();
    return { x: (cx - r.left) / zoom, y: (cy - r.top) / zoom };
  };
  /** centre of what is visible now, in board units */
  const viewCentre = () => {
    const r = stage.getBoundingClientRect();
    return toWorld(r.left + r.width / 2, r.top + r.height / 2);
  };

  /* ---- toolbar ---- */
  function renderToolbar() {
    const btn = (id: string, icon: string, label: string, tip: string, active = false, extra = "") =>
      `<button class="fmt-btn ${active ? "active-tool" : ""}" id="${id}" title="${escapeHtml(tip)}" ${extra}>${icon}${label ? ` ${escapeHtml(label)}` : ""}</button>`;
    const colors = tool === "draw" ? INK_COLORS : CARD_COLORS;
    const current = tool === "draw" ? inkColor : cardColor;
    const hasSel = selection.size > 0 || !!selEdge;
    toolbar.innerHTML = `
      <div class="toolbar-group">
        ${btn("cvToolSelect", icons.pointer, t("canvas.select"), t("canvas.selectTip"), tool === "select")}
        ${btn("cvToolConnect", icons.arrowUpRight, t("canvas.connect"), t("canvas.connectTip"), tool === "connect")}
        ${btn("cvToolDraw", icons.pen, t("canvas.draw"), t("canvas.drawTip"), tool === "draw")}
        ${btn("cvToolErase", ICON_ERASER, "", t("canvas.eraseTip"), tool === "erase")}
        <div class="fmt-sep"></div>
        ${btn("cvAddSticky", icons.sticky, t("canvas.sticky"), t("canvas.stickyTip"))}
        ${btn("cvAddRect", icons.square, "", t("canvas.boxTip"))}
        ${btn("cvAddDiamond", icons.diamond, "", t("canvas.decisionTip"))}
        ${btn("cvAddCircle", ICON_CIRCLE, "", t("canvas.circleTip"))}
        ${btn("cvAddText", ICON_TEXT, "", t("canvas.textTip"))}
        <div id="cvAddNoteHost" class="compact"></div>
      </div>
      <div class="toolbar-group">
        ${colors
          .map((c) => `<button class="color-dot ${current === c ? "active" : ""}" data-cv-color="${c}" style="background:${c};" title="${escapeHtml(tool === "draw" ? t("canvas.inkTip") : t("canvas.colorTip"))}"></button>`)
          .join("")}
        <div class="fmt-sep"></div>
        ${btn("cvUndo", icons.undo, "", t("canvas.undoTip"), false, undoStack.length ? "" : "disabled")}
        ${btn("cvRedo", icons.redo, "", t("canvas.redoTip"), false, redoStack.length ? "" : "disabled")}
        <div class="fmt-sep"></div>
        ${btn("cvZoomOut", "−", "", t("canvas.zoomOut"))}
        <button class="fmt-btn cv-zoom-label" id="cvZoomReset" title="${escapeHtml(t("canvas.zoomReset"))}">${Math.round(zoom * 100)}%</button>
        ${btn("cvZoomIn", "+", "", t("canvas.zoomIn"))}
        ${btn("cvFit", ICON_FIT, "", t("canvas.fitTip"))}
        <div class="fmt-sep"></div>
        ${btn("cvDeleteSel", icons.trash, "", t("canvas.deleteTip"), false, hasSel ? 'style="color:var(--danger);"' : "disabled")}
        ${btn("cvClearStrokes", ICON_ERASER, t("canvas.clearStrokes"), t("canvas.clearStrokesTip"), false, state.strokes.length ? "" : "disabled")}
        ${btn("cvExportSvg", icons.download, "SVG", t("canvas.exportTip"))}
      </div>`;

    const noteHost = toolbar.querySelector<HTMLElement>("#cvAddNoteHost");
    if (noteHost)
      mountDesktopSelect(
        noteHost,
        notes.map((n) => ({ value: n.rel_path, label: n.title, hint: n.category, iconSvg: icons.file })),
        "",
        (path) => {
          const meta = notes.find((n) => n.rel_path === path);
          const snippet = (meta?.snippet || "").trim();
          addItem("note", meta ? `${meta.title}${snippet ? `\n${snippet.slice(0, 90)}${snippet.length > 90 ? "…" : ""}` : ""}` : path, path);
        },
        t("canvas.noteCard")
      );

    const click = (id: string, fn: () => void) => toolbar.querySelector(`#${id}`)?.addEventListener("click", fn);
    click("cvToolSelect", () => setTool("select"));
    click("cvToolConnect", () => setTool("connect"));
    click("cvToolDraw", () => setTool("draw"));
    click("cvToolErase", () => setTool("erase"));
    click("cvAddSticky", () => addItem("sticky"));
    click("cvAddRect", () => addItem("rect"));
    click("cvAddDiamond", () => addItem("diamond"));
    click("cvAddCircle", () => addItem("circle"));
    click("cvAddText", () => addItem("text"));
    click("cvUndo", undo);
    click("cvRedo", redo);
    click("cvZoomOut", () => setZoom(zoom / 1.2));
    click("cvZoomIn", () => setZoom(zoom * 1.2));
    click("cvZoomReset", () => setZoom(1));
    click("cvFit", fitToContent);
    click("cvDeleteSel", deleteSelection);
    click("cvClearStrokes", () => {
      if (!state.strokes.length) return;
      commit();
      state.strokes = [];
      persist();
      drawWorld();
      renderToolbar();
    });
    click("cvExportSvg", () => {
      const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#2383e2";
      const blob = new Blob([canvasToSvg(state, accent)], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${t("canvas.fileName")}.svg`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      onToast(t("canvas.exported"));
    });
    toolbar.querySelectorAll<HTMLElement>("[data-cv-color]").forEach((dot) =>
      dot.addEventListener("click", () => {
        const c = dot.dataset.cvColor!;
        if (tool === "draw") inkColor = c;
        else {
          cardColor = c;
          const targets = [...selection].map(itemById).filter((i): i is CanvasItem => !!i && i.kind !== "note" && i.kind !== "text");
          if (targets.length) {
            commit();
            targets.forEach((i) => (i.color = c));
            persist();
            drawWorld();
          }
        }
        renderToolbar();
      })
    );
  }

  function setTool(next: Tool) {
    finishEdit();
    tool = next;
    connectFrom = null;
    if (next === "connect") onToast(t("canvas.connectHint"));
    stage.dataset.tool = next;
    renderToolbar();
    drawWorld();
  }

  /* ---- drawing the board ---- */
  function worldSize() {
    const b = contentBounds(state);
    return { w: Math.max(WORLD_MIN_W, b ? b.x + b.w + 600 : 0), h: Math.max(WORLD_MIN_H, b ? b.y + b.h + 400 : 0) };
  }

  function edgesSvg(): string {
    return state.edges
      .map((e) => {
        const a = itemById(e.from);
        const b = itemById(e.to);
        if (!a || !b) return "";
        const g = edgeGeometry(a, b);
        const sel = selEdge === e.id;
        const label = e.label
          ? `<text class="cv-edge-label" x="${g.mx}" y="${g.my + 4}" text-anchor="middle">${escapeHtml(e.label)}</text>`
          : "";
        return `<g class="cv-edge ${sel ? "selected" : ""}" data-cv-edge="${e.id}">
          <path class="cv-edge-hit" d="${g.d}" />
          <path class="cv-edge-line" d="${g.d}" marker-end="url(#cvArrow${sel ? "Sel" : ""})" />${label}</g>`;
      })
      .join("");
  }

  function strokePath(s: CanvasStroke, i: number): string {
    if (s.points.length < 2) return "";
    const d = s.points.map((p, n) => `${n ? "L" : "M"} ${p.x} ${p.y}`).join(" ");
    return `<path class="cv-stroke" data-cv-stroke="${i}" d="${d}" stroke="${s.color}" stroke-width="${s.width}" fill="none" stroke-linecap="round" stroke-linejoin="round" />`;
  }

  function itemHtml(item: CanvasItem): string {
    const sel = selection.has(item.id) || connectFrom === item.id;
    const style = `left:${item.x}px; top:${item.y}px; width:${item.w}px; height:${item.h}px; --cv-bg:${item.color};`;
    const [first, ...rest] = item.text.split("\n");
    const body =
      item.kind === "note"
        ? `<div class="cv-item-text"><b>${escapeHtml(first)}</b>${rest.length ? `\n${escapeHtml(rest.join("\n"))}` : ""}</div>
           ${item.notePath ? `<button class="cv-open-note" data-cv-open="${escapeHtml(item.notePath)}">${icons.fileText} ${t("storage.openNote")}</button>` : ""}`
        : `<div class="cv-item-text">${escapeHtml(item.text)}</div>`;
    return `<div class="cv-item cv-${item.kind} ${sel ? "selected" : ""}" data-cv-id="${item.id}" style="${style}">${body}<span class="cv-resize" data-cv-resize title="${escapeHtml(t("canvas.resizeTip"))}"></span></div>`;
  }

  function drawWorld() {
    const { w, h } = worldSize();
    sizer.style.width = `${w * zoom}px`;
    sizer.style.height = `${h * zoom}px`;
    world.style.width = `${w}px`;
    world.style.height = `${h}px`;
    world.style.transform = `scale(${zoom})`;
    const empty = !state.items.length && !state.strokes.length;
    world.innerHTML = `
      <svg class="canvas-svg" id="cvSvg" width="${w}" height="${h}">
        <defs>
          <marker id="cvArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent)" /></marker>
          <marker id="cvArrowSel" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="var(--danger, #e03e3e)" /></marker>
        </defs>
        <g id="cvStrokes">${state.strokes.map(strokePath).join("")}</g>
        <g id="cvEdges">${edgesSvg()}</g>
        <path id="cvTempLine" class="cv-temp-line" d="" />
      </svg>
      <div class="canvas-items-layer ${selection.size === 1 ? "single" : ""}" id="cvItems">${state.items.map(itemHtml).join("")}</div>
      <div class="cv-marquee" id="cvMarquee" hidden></div>
      ${empty ? `<div class="cv-empty">${escapeHtml(t("canvas.emptyHint"))}</div>` : ""}`;
  }

  /** selection changes only flip classes, so the elements under the mouse stay the same */
  function syncSelection() {
    world.querySelectorAll<HTMLElement>("[data-cv-id]").forEach((el) => el.classList.toggle("selected", selection.has(el.dataset.cvId!) || connectFrom === el.dataset.cvId));
    world.querySelector("#cvItems")?.classList.toggle("single", selection.size === 1);
    world.querySelectorAll<SVGGElement>("[data-cv-edge]").forEach((g) => {
      const sel = g.dataset.cvEdge === selEdge;
      g.classList.toggle("selected", sel);
      g.querySelector(".cv-edge-line")?.setAttribute("marker-end", `url(#cvArrow${sel ? "Sel" : ""})`);
    });
    const del = toolbar.querySelector<HTMLButtonElement>("#cvDeleteSel");
    if (del) {
      const has = selection.size > 0 || !!selEdge;
      del.disabled = !has;
      del.style.color = has ? "var(--danger)" : "";
    }
  }

  function redrawEdges() {
    const g = world.querySelector("#cvEdges");
    if (g) g.innerHTML = edgesSvg();
  }

  function select(ids: string[], add = false) {
    if (!add) selection.clear();
    ids.forEach((id) => selection.add(id));
    selEdge = null;
    syncSelection();
  }

  /* ---- actions ---- */
  function addItem(kind: CanvasKind, text?: string, notePath?: string, at?: { x: number; y: number }) {
    finishEdit();
    const size: Record<CanvasKind, [number, number]> = { sticky: [190, 110], rect: [180, 80], diamond: [170, 120], circle: [130, 130], text: [220, 40], note: [230, 120] };
    const [w, h] = size[kind];
    const c = at || viewCentre();
    // stagger cards added one after another so they do not cover each other
    let x = Math.round(c.x - w / 2);
    let y = Math.round(c.y - h / 2);
    while (state.items.some((i) => Math.abs(i.x - x) < 8 && Math.abs(i.y - y) < 8)) {
      x += 24;
      y += 24;
    }
    commit();
    const defaults: Record<CanvasKind, string> = {
      sticky: t("canvas.newSticky"),
      rect: t("canvas.newBox"),
      diamond: t("canvas.newDecision"),
      circle: t("canvas.newCircle"),
      text: t("canvas.newText"),
      note: "",
    };
    const item: CanvasItem = {
      id: uid("i"),
      kind,
      x: Math.max(10, x),
      y: Math.max(10, y),
      w,
      h,
      text: text ?? defaults[kind],
      color: kind === "note" ? "#ffffff" : kind === "text" ? "transparent" : cardColor,
      ...(notePath ? { notePath } : {}),
    };
    state.items.push(item);
    selection.clear();
    selection.add(item.id);
    selEdge = null;
    if (tool !== "select") {
      tool = "select";
      stage.dataset.tool = "select";
    }
    persist();
    drawWorld();
    renderToolbar();
    if (kind !== "note") startEdit(item.id, true);
  }

  function deleteSelection() {
    if (!selection.size && !selEdge) return;
    commit();
    if (selection.size) {
      state.items = state.items.filter((i) => !selection.has(i.id));
      state.edges = state.edges.filter((e) => !selection.has(e.from) && !selection.has(e.to));
      selection.clear();
    }
    if (selEdge) {
      state.edges = state.edges.filter((e) => e.id !== selEdge);
      selEdge = null;
    }
    persist();
    drawWorld();
    renderToolbar();
  }

  function duplicateSelection() {
    if (!selection.size) return;
    commit();
    const map = new Map<string, string>();
    const copies = [...selection].map(itemById).filter((i): i is CanvasItem => !!i).map((i) => {
      const id = uid("i");
      map.set(i.id, id);
      return { ...i, id, x: i.x + 24, y: i.y + 24 };
    });
    // arrows between copied cards are copied too
    const edgeCopies = state.edges.filter((e) => map.has(e.from) && map.has(e.to)).map((e) => ({ ...e, id: uid("e"), from: map.get(e.from)!, to: map.get(e.to)! }));
    state.items.push(...copies);
    state.edges.push(...edgeCopies);
    selection.clear();
    copies.forEach((c) => selection.add(c.id));
    persist();
    drawWorld();
    renderToolbar();
  }

  function connect(from: string, to: string) {
    if (from === to) return;
    if (state.edges.some((e) => (e.from === from && e.to === to) || (e.from === to && e.to === from))) {
      onToast(t("canvas.alreadyLinked"));
      return;
    }
    commit();
    state.edges.push({ id: uid("e"), from, to });
    persist();
    redrawEdges();
    renderToolbar();
  }

  function setZoom(next: number, anchor?: { cx: number; cy: number }) {
    const z = Math.max(0.3, Math.min(2.5, Math.round(next * 100) / 100));
    if (z === zoom) return;
    const r = stage.getBoundingClientRect();
    const ax = anchor ? anchor.cx : r.left + r.width / 2;
    const ay = anchor ? anchor.cy : r.top + r.height / 2;
    const p = toWorld(ax, ay);
    zoom = z;
    drawWorld();
    renderToolbar();
    // keep the point under the mouse (or the centre) where it was
    stage.scrollLeft = p.x * zoom - (ax - r.left);
    stage.scrollTop = p.y * zoom - (ay - r.top);
  }

  function fitToContent() {
    const b = contentBounds(state);
    if (!b) return setZoom(1);
    const r = stage.getBoundingClientRect();
    const z = Math.max(0.3, Math.min(1.5, Math.min((r.width - 80) / b.w, (r.height - 80) / b.h)));
    zoom = Math.round(z * 100) / 100;
    drawWorld();
    renderToolbar();
    stage.scrollLeft = (b.x + b.w / 2) * zoom - r.width / 2;
    stage.scrollTop = (b.y + b.h / 2) * zoom - r.height / 2;
  }

  /* ---- writing in a card ---- */
  function startEdit(id: string, selectAll = false) {
    finishEdit();
    const item = itemById(id);
    const el = world.querySelector<HTMLElement>(`[data-cv-id="${id}"]`);
    const tx = el?.querySelector<HTMLElement>(".cv-item-text");
    if (!item || !el || !tx) return;
    editingId = id;
    const before = JSON.stringify(state);
    tx.textContent = item.text;
    el.classList.add("editing");
    try {
      tx.contentEditable = "plaintext-only";
    } catch {
      tx.contentEditable = "true";
    }
    if (tx.contentEditable !== "plaintext-only") tx.contentEditable = "true";
    tx.spellcheck = false;
    tx.focus();
    const range = document.createRange();
    range.selectNodeContents(tx);
    if (!selectAll) range.collapse(false);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);

    const done = (keep: boolean) => {
      if (editingId !== id) return;
      editingId = null;
      finishEdit = () => {};
      tx.removeEventListener("keydown", onKey);
      tx.removeEventListener("blur", onBlur);
      tx.contentEditable = "false";
      el.classList.remove("editing");
      const next = (tx.innerText || "").replace(/ /g, " ").replace(/\n+$/, "");
      if (keep && next !== item.text) {
        commit(before);
        item.text = next;
        persist();
        renderToolbar();
      }
      // redraw only this card (a note card shows its first line in bold)
      el.outerHTML = itemHtml(item);
      syncSelection();
    };
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === "Escape") {
        e.preventDefault();
        done(true);
      } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        done(true);
      }
    };
    const onBlur = () => done(true);
    tx.addEventListener("keydown", onKey);
    tx.addEventListener("blur", onBlur);
    finishEdit = () => done(true);
  }
  let finishEdit: () => void = () => {};

  /* ---- mouse on the board ---- */
  on(stage, "mousedown", (e) => {
    const target = e.target as HTMLElement;
    if (target.closest("[data-cv-open]")) return;
    if (editingId && target.closest(".cv-item.editing")) return; // caret placement while writing
    finishEdit();
    stage.focus({ preventScroll: true });

    // pan: middle mouse, or space + drag
    if (e.button === 1 || (e.button === 0 && spaceDown)) {
      e.preventDefault();
      const sx = e.clientX, sy = e.clientY, ox = stage.scrollLeft, oy = stage.scrollTop;
      stage.classList.add("panning");
      const move = (me: MouseEvent) => {
        stage.scrollLeft = ox - (me.clientX - sx);
        stage.scrollTop = oy - (me.clientY - sy);
      };
      const up = () => {
        stage.classList.remove("panning");
        window.removeEventListener("mousemove", move);
        window.removeEventListener("mouseup", up);
      };
      window.addEventListener("mousemove", move);
      window.addEventListener("mouseup", up);
      return;
    }
    if (e.button !== 0) return;

    const p0 = toWorld(e.clientX, e.clientY);
    const itemEl = target.closest<HTMLElement>("[data-cv-id]");
    const edgeEl = target.closest<SVGGElement>("[data-cv-edge]");

    if (tool === "draw") {
      e.preventDefault();
      const before = JSON.stringify(state);
      const stroke: CanvasStroke = { points: [p0], color: inkColor, width: 2.5 };
      const g = world.querySelector("#cvStrokes");
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("stroke", stroke.color);
      path.setAttribute("stroke-width", String(stroke.width));
      path.setAttribute("fill", "none");
      path.setAttribute("stroke-linecap", "round");
      path.setAttribute("stroke-linejoin", "round");
      g?.appendChild(path);
      const move = (me: MouseEvent) => {
        stroke.points.push(toWorld(me.clientX, me.clientY));
        path.setAttribute("d", stroke.points.map((p, i) => `${i ? "L" : "M"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" "));
      };
      const up = () => {
        window.removeEventListener("mousemove", move);
        window.removeEventListener("mouseup", up);
        if (stroke.points.length < 2) {
          path.remove();
          return;
        }
        stroke.points = stroke.points.map((p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }));
        commit(before);
        state.strokes.push(stroke);
        persist();
        drawWorld();
        renderToolbar();
      };
      window.addEventListener("mousemove", move);
      window.addEventListener("mouseup", up);
      return;
    }

    if (tool === "erase") {
      e.preventDefault();
      const before = JSON.stringify(state);
      let removed = false;
      const eraseAt = (p: { x: number; y: number }) => {
        const keep = state.strokes.filter((s) => strokeDistance(s, p.x, p.y) > 8 / zoom + s.width / 2);
        if (keep.length !== state.strokes.length) {
          state.strokes = keep;
          removed = true;
          const g = world.querySelector("#cvStrokes");
          if (g) g.innerHTML = state.strokes.map(strokePath).join("");
        }
      };
      eraseAt(p0);
      const move = (me: MouseEvent) => eraseAt(toWorld(me.clientX, me.clientY));
      const up = () => {
        window.removeEventListener("mousemove", move);
        window.removeEventListener("mouseup", up);
        if (removed) {
          commit(before);
          persist();
          drawWorld();
          renderToolbar();
        }
      };
      window.addEventListener("mousemove", move);
      window.addEventListener("mouseup", up);
      return;
    }

    if (tool === "connect") {
      if (!itemEl) {
        connectFrom = null;
        syncSelection();
        return;
      }
      e.preventDefault();
      const fromId = connectFrom || itemEl.dataset.cvId!;
      if (connectFrom && connectFrom !== itemEl.dataset.cvId) {
        // second click of click-click linking
        connect(connectFrom, itemEl.dataset.cvId!);
        connectFrom = null;
        syncSelection();
        return;
      }
      connectFrom = fromId;
      syncSelection();
      const from = itemById(fromId)!;
      const line = world.querySelector<SVGPathElement>("#cvTempLine");
      const move = (me: MouseEvent) => {
        const p = toWorld(me.clientX, me.clientY);
        line?.setAttribute("d", `M ${from.x + from.w / 2} ${from.y + from.h / 2} L ${p.x} ${p.y}`);
      };
      const up = (ue: MouseEvent) => {
        window.removeEventListener("mousemove", move);
        window.removeEventListener("mouseup", up);
        line?.setAttribute("d", "");
        const over = (document.elementFromPoint(ue.clientX, ue.clientY) as HTMLElement | null)?.closest<HTMLElement>("[data-cv-id]");
        const toId = over?.dataset.cvId;
        if (toId && toId !== fromId) {
          connect(fromId, toId);
          connectFrom = null;
          syncSelection();
        } // else: wait for a click on the second card
      };
      window.addEventListener("mousemove", move);
      window.addEventListener("mouseup", up);
      return;
    }

    // select tool
    if (edgeEl && !itemEl) {
      selection.clear();
      selEdge = edgeEl.dataset.cvEdge!;
      syncSelection();
      return;
    }

    if (itemEl) {
      e.preventDefault();
      const id = itemEl.dataset.cvId!;
      const additive = e.shiftKey || e.ctrlKey || e.metaKey;
      const resizing = !!target.closest("[data-cv-resize]");
      if (additive && !resizing) {
        if (selection.has(id)) selection.delete(id);
        else selection.add(id);
        selEdge = null;
        syncSelection();
        if (!selection.has(id)) return;
      } else if (!selection.has(id)) select([id]);

      const before = JSON.stringify(state);
      let moved = false;
      if (resizing) {
        const item = itemById(id)!;
        const ow = item.w, oh = item.h;
        const move = (me: MouseEvent) => {
          const p = toWorld(me.clientX, me.clientY);
          item.w = Math.max(MIN_W, Math.round(ow + p.x - p0.x));
          item.h = Math.max(MIN_H, Math.round(oh + p.y - p0.y));
          if (me.shiftKey && (item.kind === "circle" || item.kind === "diamond")) item.h = item.w;
          itemEl.style.width = `${item.w}px`;
          itemEl.style.height = `${item.h}px`;
          moved = true;
          redrawEdges();
        };
        const up = () => {
          window.removeEventListener("mousemove", move);
          window.removeEventListener("mouseup", up);
          if (moved) {
            commit(before);
            persist();
            renderToolbar();
          }
        };
        window.addEventListener("mousemove", move);
        window.addEventListener("mouseup", up);
        return;
      }

      const group = [...selection].map(itemById).filter((i): i is CanvasItem => !!i);
      const orig = new Map(group.map((i) => [i.id, { x: i.x, y: i.y }]));
      const els = new Map(group.map((i) => [i.id, world.querySelector<HTMLElement>(`[data-cv-id="${i.id}"]`)]));
      const move = (me: MouseEvent) => {
        const p = toWorld(me.clientX, me.clientY);
        const dx = p.x - p0.x;
        const dy = p.y - p0.y;
        if (!moved && Math.hypot(dx, dy) < 3 / zoom) return;
        moved = true;
        for (const i of group) {
          const o = orig.get(i.id)!;
          i.x = Math.max(0, Math.round(o.x + dx));
          i.y = Math.max(0, Math.round(o.y + dy));
          const el = els.get(i.id);
          if (el) {
            el.style.left = `${i.x}px`;
            el.style.top = `${i.y}px`;
          }
        }
        redrawEdges();
      };
      const up = () => {
        window.removeEventListener("mousemove", move);
        window.removeEventListener("mouseup", up);
        if (moved) {
          commit(before);
          persist();
          renderToolbar();
          const { w, h } = worldSize();
          if (w > parseFloat(world.style.width) || h > parseFloat(world.style.height)) drawWorld();
        } else if (!additive && selection.size > 1) select([id]);
      };
      window.addEventListener("mousemove", move);
      window.addEventListener("mouseup", up);
      return;
    }

    // empty board: rubber-band selection
    e.preventDefault();
    const additive = e.shiftKey || e.ctrlKey || e.metaKey;
    const base = additive ? new Set(selection) : new Set<string>();
    if (!additive) select([]);
    const box = world.querySelector<HTMLElement>("#cvMarquee");
    const move = (me: MouseEvent) => {
      const p = toWorld(me.clientX, me.clientY);
      const x = Math.min(p.x, p0.x), y = Math.min(p.y, p0.y);
      const w = Math.abs(p.x - p0.x), h = Math.abs(p.y - p0.y);
      if (box) {
        box.hidden = false;
        Object.assign(box.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
      }
      selection.clear();
      base.forEach((id) => selection.add(id));
      state.items.forEach((i) => {
        if (i.x < x + w && i.x + i.w > x && i.y < y + h && i.y + i.h > y) selection.add(i.id);
      });
      syncSelection();
    };
    const up = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      if (box) box.hidden = true;
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  });

  // delegated, so it still works when a card was redrawn between the two clicks
  on(stage, "dblclick", (e) => {
    const target = e.target as HTMLElement;
    if (target.closest("[data-cv-open]") || tool === "draw" || tool === "erase") return;
    const itemEl = target.closest<HTMLElement>("[data-cv-id]");
    if (itemEl) {
      if (itemEl.classList.contains("editing")) return;
      select([itemEl.dataset.cvId!]);
      startEdit(itemEl.dataset.cvId!, true);
      return;
    }
    const edgeEl = target.closest<SVGGElement>("[data-cv-edge]");
    if (edgeEl) {
      const edge = state.edges.find((x) => x.id === edgeEl.dataset.cvEdge);
      if (!edge) return;
      openDesktopPrompt(t("canvas.edgeLabel"), edge.label || "", (val) => {
        commit();
        const v = val.trim();
        if (v) edge.label = v;
        else delete edge.label;
        persist();
        redrawEdges();
        syncSelection();
        renderToolbar();
      });
      return;
    }
    if (tool === "select") addItem("sticky", undefined, undefined, toWorld(e.clientX, e.clientY));
  });

  on(stage, "click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>("[data-cv-open]");
    if (btn) {
      e.stopPropagation();
      onOpenNote(btn.dataset.cvOpen!);
    }
  });

  // Ctrl + wheel zooms the board (instead of the app's text size)
  on(
    stage,
    "wheel",
    (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      e.stopPropagation();
      setZoom(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1), { cx: e.clientX, cy: e.clientY });
    },
    { passive: false }
  );

  /* ---- keyboard ---- */
  const typing = (el: EventTarget | null) => {
    const h = el as HTMLElement | null;
    return !!h && (h.tagName === "INPUT" || h.tagName === "TEXTAREA" || h.isContentEditable || !!h.closest?.(".modal-overlay, .modal, [role=dialog]"));
  };
  on(
    window,
    "keydown",
    (e) => {
      if (!container.isConnected) {
        ac.abort();
        return;
      }
      if (e.key === " " && !typing(e.target)) {
        spaceDown = true;
        stage.classList.add("can-pan");
      }
      if (editingId || typing(e.target) || document.querySelector("#promptModal.open, .modal-overlay.open")) return;
      const key = e.key.toLowerCase();
      const ctrl = e.ctrlKey || e.metaKey;
      const handled = () => {
        e.preventDefault();
        e.stopPropagation();
      };
      if (ctrl && key === "z" && !e.shiftKey) { handled(); undo(); }
      else if (ctrl && (key === "y" || (key === "z" && e.shiftKey))) { handled(); redo(); }
      else if (ctrl && key === "a") { handled(); select(state.items.map((i) => i.id)); }
      else if (ctrl && key === "d" && selection.size) { handled(); duplicateSelection(); }
      else if (ctrl && (key === "+" || key === "=")) { handled(); setZoom(zoom * 1.2); }
      else if (ctrl && key === "-") { handled(); setZoom(zoom / 1.2); }
      else if (ctrl && key === "0") { handled(); setZoom(1); }
      else if ((e.key === "Delete" || e.key === "Backspace") && (selection.size || selEdge)) { handled(); deleteSelection(); }
      else if ((e.key === "Enter" || e.key === "F2") && selection.size === 1) { handled(); startEdit([...selection][0], true); }
      else if (e.key === "Escape" && (selection.size || selEdge || connectFrom)) { handled(); connectFrom = null; select([]); }
      else if (e.key.startsWith("Arrow") && selection.size) {
        handled();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        commit();
        [...selection].map(itemById).forEach((i) => {
          if (!i) return;
          i.x = Math.max(0, i.x + dx);
          i.y = Math.max(0, i.y + dy);
          const el = world.querySelector<HTMLElement>(`[data-cv-id="${i.id}"]`);
          if (el) {
            el.style.left = `${i.x}px`;
            el.style.top = `${i.y}px`;
          }
        });
        redrawEdges();
        persist();
      } else if (!ctrl && !e.altKey && !e.shiftKey) {
        const tools: Record<string, Tool> = { v: "select", c: "connect", p: "draw", e: "erase" };
        if (tools[key]) { handled(); setTool(tools[key]); }
      }
    },
    { capture: true }
  );
  on(window, "keyup", (e) => {
    if (e.key === " ") {
      spaceDown = false;
      stage.classList.remove("can-pan");
    }
  });

  stage.dataset.tool = tool;
  renderToolbar();
  drawWorld();
}
