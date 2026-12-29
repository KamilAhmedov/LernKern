/* ============================================================================
 * Guided tour: a welcome card, then chapters of short steps. Each step lights up
 * one part of the app (the rest is dimmed) and explains it in a small card.
 * Some steps wait for the person to try the thing; "Next" always works.
 * Progress lives in the preferences file: an update never restarts the tour,
 * new chapters only show a small "new" badge in the settings menu.
 * ============================================================================ */
import { icons } from "./icons";
import { getLang, LANGS, onLangChange, PICKER_LANGS, setLang, t, type Lang } from "./i18n";

/** Raise when the steps change in a way people who finished should hear about (new chapters do this by themselves). */
export const TOUR_VERSION = 1;

export const CHAPTERS = ["basics", "write", "blocks", "design", "panel", "views", "settings"] as const;
export type ChapterId = (typeof CHAPTERS)[number];

export interface TourState {
  v?: number;
  /** finished or ended on purpose */
  done?: boolean;
  /** "don't show again" on the welcome card */
  dismissed?: boolean;
  /** how often the welcome card came up by itself */
  asked?: number;
  /** where a paused tour goes on */
  step?: string;
  /** chapters walked through or skipped */
  seen?: ChapterId[];
  /** the practice note the tour opened */
  practice?: string;
}

export interface TourHost {
  save(state: TourState): void;
  /** opens (or creates) the practice note, returns its path */
  openPracticeNote(): Promise<string | null>;
  trashPracticeNote(rel: string): Promise<void>;
  activeRel(): string | null;
  /** caret on a fresh empty line at the end of the note */
  focusNewLine(): void;
  openSettings(): void;
  closeSettings(): void;
  toast(msg: string): void;
}

type Place = "right" | "left" | "bottom" | "top" | "inside" | "center";

export interface TourStep {
  /** key under tour.steps */
  id: string;
  ch: ChapterId;
  /** first selector that matches a visible element is lit up; a function may light up several (their outline) */
  target?: string[] | (() => HTMLElement | HTMLElement[] | null);
  /** menus and panels the lit part opens: while one is shown, the light covers it too, and goes back when it closes */
  follow?: string[];
  /** the exact thing the text is about, ringed inside (or outside) the light: a tab, a rail button */
  mark?: string;
  place?: Place;
  prepare?: (h: TourHost) => Promise<void> | void;
  /** re-applied while the target is missing (a menu that closed, a panel that was hidden) */
  keep?: (h: TourHost) => void;
  /** a small task: done when check() is true, the tour goes on once settle() is true */
  tryIt?: { check: () => boolean; settle?: () => boolean };
  /** tidy up when the step is left (a panel that does not close by itself) */
  leave?: () => void;
  /** the light moves with the mouse: the card stays where it is while it does not cover the light */
  steady?: boolean;
}

/* ---------- DOM helpers ---------- */
const $ = (s: string) => document.querySelector<HTMLElement>(s);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
function shown(el: Element | null): el is HTMLElement {
  if (!el || !(el as HTMLElement).isConnected) return false;
  const r = el.getBoundingClientRect();
  return r.width > 2 && r.height > 2 && getComputedStyle(el).visibility !== "hidden";
}
/** Scrolls a part that sits outside the window (a dock tile further down, say) into view. */
function reveal(el: HTMLElement | null, again = true) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  if (r.height > window.innerHeight * 0.8) return; // a whole panel: nothing to scroll
  // the part may sit inside a scrolling list (a dock tile further down): the window is not enough
  let top = 0, left = 0, bottom = window.innerHeight, right = window.innerWidth;
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const cs = getComputedStyle(p);
    if (/(auto|scroll|hidden)/.test(cs.overflowY + cs.overflowX)) {
      const pr = p.getBoundingClientRect();
      top = Math.max(top, pr.top);
      left = Math.max(left, pr.left);
      bottom = Math.min(bottom, pr.bottom);
      right = Math.min(right, pr.right);
    }
  }
  if (r.top < top || r.bottom > bottom || r.left < left || r.right > right) {
    el.scrollIntoView({ block: "center", inline: "nearest", behavior: "smooth" });
  }
  // a panel that is still opening moves its parts: look once more when it has settled
  if (again) setTimeout(() => target?.includes(el) && reveal(el, false), 450);
}
async function until(fn: () => boolean, ms = 1500): Promise<boolean> {
  const t0 = performance.now();
  while (!fn()) {
    if (performance.now() - t0 > ms) return false;
    await sleep(40);
  }
  return true;
}
const click = (sel: string) => $(sel)?.click();
async function ensureSidebar() {
  if ($(".sidebar")?.classList.contains("hidden")) {
    click("#toggleSidebarBtn");
    await sleep(260);
  }
}
async function ensureInspector() {
  if ($(".inspector")?.classList.contains("hidden")) {
    click("#toggleInspectorBtn");
    await sleep(260);
  }
}
async function goView(view: string) {
  const b = $(`[data-view="${view}"]`);
  if (b && !b.classList.contains("active")) {
    b.click();
    await until(() => !!$(`[data-view="${view}"].active`), 2500);
    await sleep(220);
  }
}
async function insTab(tab: string) {
  await ensureInspector();
  const b = $(`.ins-tab[data-ins="${tab}"]`);
  if (b && !b.classList.contains("active")) {
    b.click();
    await sleep(160);
  }
}

/* ---------- state ---------- */
let host: TourHost | null = null;
let state: TourState = {};
let root: HTMLElement | null = null;
let mode: "off" | "welcome" | "step" | "finish" = "off";
let index = 0;
/** the lit parts of the step (their outline is lit) */
let target: HTMLElement[] | null = null;
let raf = 0;
/** backup clock: animation frames stop when the window is hidden or not painted */
let backup = 0;
let lastTick = 0;
let tryDone = false;
let settleAt = 0;
let lastKeep = 0;
/** the step the card was last placed for (a steady step keeps it there) */
let cardFor = -1;
let preparing = false;
let unLang: (() => void) | null = null;

function persist() {
  state.v = TOUR_VERSION;
  host?.save({ ...state, seen: [...(state.seen || [])] });
}
function markSeen(ch: ChapterId) {
  const s = new Set(state.seen || []);
  s.add(ch);
  state.seen = CHAPTERS.filter((c) => s.has(c));
}

async function ensureDoc(h: TourHost) {
  await goView("document");
  if (!state.practice || h.activeRel() !== state.practice || !$(".tiptap-host .ProseMirror")) {
    const rel = await h.openPracticeNote();
    if (rel) {
      state.practice = rel;
      persist();
    }
    await until(() => !!$(".tiptap-host .ProseMirror"), 3000);
    await sleep(120);
  }
}
async function closeDock() {
  if ($("#elementDock")?.classList.contains("open")) {
    click("#closeDockBtn");
    await sleep(160);
  }
}

/* ---------- the steps (texts: tour.steps.<id>) ---------- */
const editorRoot = () => $(".tiptap-host .ProseMirror");
const lastBlock = () => editorRoot()?.lastElementChild as HTMLElement | null;
/** the practice sentence meant for selecting (else the editor) */
function selectLine(): HTMLElement | null {
  const want = tt("tour.practice.p2").slice(0, 18);
  const p = [...(editorRoot()?.querySelectorAll<HTMLElement>(":scope > p") || [])].find((x) => x.textContent?.startsWith(want));
  return p || $(".tiptap-host");
}
/** The top-level block at a height of the page */
function blockAtY(y: number): HTMLElement | null {
  for (const el of Array.from(editorRoot()?.children || []) as HTMLElement[]) {
    const r = el.getBoundingClientRect();
    if (y >= r.top - 4 && y <= r.bottom + 4) return el;
  }
  return null;
}
/** the block the + and ⋮⋮ handle last stood beside (the light stays there while the handle is hidden) */
let handleBlock: HTMLElement | null = null;
let lastHover = 0;
/** Moves a pretend mouse over a block of the practice note, so its + and ⋮⋮ handle show up. */
function hoverBlock(el?: HTMLElement | null) {
  const pm = editorRoot();
  el = el?.isConnected ? el : ((pm?.children[1] || pm?.firstElementChild) as HTMLElement | null);
  if (!el) return;
  lastHover = performance.now();
  const r = el.getBoundingClientRect();
  el.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: r.left + 24, clientY: r.top + Math.min(r.height / 2, 14) }));
}
/**
 * The handle and its line. The handle follows the real mouse from line to line; when the mouse
 * leaves the page (towards the card, say) the handle hides: the light stays on the last line and
 * the handle is shown there again, so the light never jumps away.
 */
function handleParts(): HTMLElement[] | null {
  const g = $(".tiptap-host .block-gutter-wrap");
  if (!g) return null;
  if (g.classList.contains("visible")) {
    const gr = g.getBoundingClientRect();
    const b = blockAtY(gr.top + gr.height / 2);
    if (b) handleBlock = b;
  } else if (
    !$("#contextMenu.open, #slashMenu.open") &&
    !$(".editor-scroll")?.matches(":hover") &&
    performance.now() - lastHover > 500
  ) {
    hoverBlock(handleBlock);
  }
  if (!handleBlock?.isConnected || handleBlock.parentElement !== editorRoot()) {
    const pm = editorRoot();
    handleBlock = (pm?.children[1] || pm?.firstElementChild) as HTMLElement | null;
  }
  return handleBlock ? [g, handleBlock] : null;
}

export const STEPS: TourStep[] = [
  // 1 · the basic layout
  { id: "sidebar", ch: "basics", target: [".sidebar"], place: "right", prepare: () => ensureSidebar() },
  { id: "newNote", ch: "basics", target: ["#newNoteBtn"], place: "bottom" },
  { id: "daily", ch: "basics", target: ["#dailyNoteBtn"], place: "bottom" },
  { id: "search", ch: "basics", target: ["#openSearchBtn"], place: "bottom" },
  // 2 · writing (in the practice note)
  { id: "practice", ch: "write", target: [".tiptap-host"], place: "right", prepare: (h) => ensureDoc(h) },
  {
    id: "slash",
    ch: "write",
    target: () => lastBlock(),
    place: "right",
    prepare: async (h) => {
      await ensureDoc(h);
      await closeDock();
      h.focusNewLine();
    },
    follow: ["#slashMenu.open"],
    tryIt: { check: () => !!$("#slashMenu.open"), settle: () => !$("#slashMenu.open") },
  },
  {
    id: "bubble",
    ch: "write",
    target: () => selectLine(),
    follow: ["#bubbleMenu.open"],
    place: "right",
    prepare: (h) => ensureDoc(h),
    tryIt: { check: () => !!$("#bubbleMenu.open") },
  },
  {
    id: "links",
    ch: "write",
    target: () => lastBlock(),
    follow: ["#wikiMenu.open"],
    place: "right",
    prepare: async (h) => {
      await ensureDoc(h);
      h.focusNewLine();
    },
    tryIt: { check: () => !!$("#wikiMenu.open"), settle: () => !$("#wikiMenu.open") },
  },
  {
    id: "handle",
    ch: "write",
    target: () => handleParts(),
    follow: ["#contextMenu.open", "#slashMenu.open"],
    place: "right",
    steady: true,
    prepare: async (h) => {
      await ensureDoc(h);
      handleBlock = null;
      hoverBlock();
    },
  },
  // 3 · blocks from the element panel
  {
    id: "dock",
    ch: "blocks",
    target: ["#elementDock.open"],
    place: "left",
    prepare: async (h) => {
      await ensureDoc(h);
      if (!$("#elementDock")?.classList.contains("open")) click("#toggleDockBtn");
      await until(() => !!$("#elementDock.open"), 1500);
    },
    keep: () => {
      if (!$("#elementDock")?.classList.contains("open")) click("#toggleDockBtn");
    },
  },
  { id: "tasks", ch: "blocks", target: ['[data-dock-act="kanban"]', '[data-dock-act="week"]'], place: "left", keep: () => !$("#elementDock.open") && click("#toggleDockBtn") },
  { id: "focus", ch: "blocks", target: ['[data-dock-act="pomodoro"]', '[data-dock-act="clock"]'], place: "left", keep: () => !$("#elementDock.open") && click("#toggleDockBtn") },
  { id: "charts", ch: "blocks", target: ['[data-dock-act="chart"]'], place: "left", keep: () => !$("#elementDock.open") && click("#toggleDockBtn") },
  // 4 · making the page your own
  {
    id: "design",
    ch: "design",
    target: ["#pageDesignBtn"],
    follow: ["#pageDesignPanel"],
    place: "bottom",
    prepare: async (h) => {
      await ensureDoc(h);
      await closeDock();
    },
  },
  {
    id: "sticker",
    ch: "design",
    target: ["#stickerBtn"],
    follow: [".sticker-panel"],
    place: "bottom",
    prepare: (h) => ensureDoc(h),
    leave: () => $(".sticker-panel .stk-x")?.click(),
  },
  { id: "more", ch: "design", target: ["#docMoreBtn"], follow: ["#docMoreMenu.open"], place: "bottom", prepare: (h) => ensureDoc(h) },
  { id: "fontSize", ch: "design", target: [".status-zoom"], place: "top" },
  // 5 · the right panel
  { id: "outline", ch: "panel", target: [".inspector"], mark: '.ins-tab[data-ins="outline"]', place: "left", prepare: async (h) => { await ensureDoc(h); await insTab("outline"); } },
  { id: "graph", ch: "panel", target: [".inspector"], mark: '.ins-tab[data-ins="graph"]', place: "left", prepare: () => insTab("graph") },
  { id: "backlinks", ch: "panel", target: [".inspector"], mark: '.ins-tab[data-ins="links"]', place: "left", prepare: () => insTab("links") },
  { id: "doneLog", ch: "panel", target: [".inspector"], mark: '.ins-tab[data-ins="done"]', place: "left", prepare: () => insTab("done") },
  // 6 · the views of the left rail
  { id: "rail", ch: "views", target: [".activity-rail .rail-group"], place: "right", prepare: () => insTab("outline") },
  { id: "gallery", ch: "views", target: [".center-pane"], mark: '[data-view="gallery"]', place: "inside", prepare: () => goView("gallery") },
  { id: "timeline", ch: "views", target: [".center-pane"], mark: '[data-view="timeline"]', place: "inside", prepare: () => goView("timeline") },
  { id: "kanban", ch: "views", target: [".center-pane"], mark: '[data-view="kanban"]', place: "inside", prepare: () => goView("kanban") },
  { id: "canvas", ch: "views", target: [".center-pane"], mark: '[data-view="canvas"]', place: "inside", prepare: () => goView("canvas") },
  { id: "mindmap", ch: "views", target: [".center-pane"], mark: '[data-view="mindmap"]', place: "inside", prepare: () => goView("mindmap") },
  { id: "stats", ch: "views", target: [".center-pane"], mark: '[data-view="stats"]', place: "inside", prepare: () => goView("stats") },
  // 7 · settings and safety
  {
    id: "settings",
    ch: "settings",
    target: ["#settingsMenu.open"],
    place: "left",
    prepare: async (h) => {
      await goView("document");
      h.openSettings();
      await sleep(120);
    },
    keep: (h) => h.openSettings(),
  },
  { id: "lock", ch: "settings", target: ["#settingsLockRow"], place: "left", prepare: (h) => h.openSettings(), keep: (h) => h.openSettings() },
  {
    id: "safety",
    ch: "settings",
    target: [".sidebar-footer"],
    place: "right",
    prepare: async (h) => {
      h.closeSettings();
      await ensureSidebar();
    },
  },
];

/* ---------- texts ---------- */
const tt = (key: string, params?: Record<string, string | number>) => t(key as Parameters<typeof t>[0], params);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** `Ctrl+K` in a text becomes a key cap */
const fmt = (s: string) => esc(s).replace(/`([^`]+)`/g, "<kbd>$1</kbd>");
const chapterName = (ch: ChapterId) => tt(`tour.ch.${ch}`);

/* ---------- public ---------- */
export function initTour(h: TourHost, saved: unknown): void {
  host = h;
  state = saved && typeof saved === "object" ? { ...(saved as TourState) } : {};
  if (Array.isArray(state.seen)) state.seen = state.seen.filter((c): c is ChapterId => (CHAPTERS as readonly string[]).includes(c));
}

/** Status for the settings menu */
export function tourInfo() {
  const seen = new Set(state.seen || []);
  const at = state.step ? STEPS.findIndex((s) => s.id === state.step) : -1;
  return {
    active: mode !== "off",
    done: !!state.done,
    /** stopped part-way (also when a chapter is watched again after the tour was finished) */
    paused: mode === "off" && at >= 0,
    index: at + 1,
    total: STEPS.length,
    /** chapters added by an update after the tour was finished */
    newCount: state.done ? CHAPTERS.filter((c) => !seen.has(c)).length : 0,
    chapters: CHAPTERS.map((id) => ({ id, name: chapterName(id), seen: seen.has(id) })),
  };
}

/** On start-up: the welcome card for someone who has not met the tour yet (at most twice). */
export function maybeWelcome(): void {
  if (!host || mode !== "off" || state.done || state.dismissed || state.step || (state.asked || 0) >= 2) return;
  state.asked = (state.asked || 0) + 1;
  persist();
  open("welcome");
}

export function startTour(chapter?: ChapterId): void {
  if (!host) return;
  const i = chapter ? STEPS.findIndex((s) => s.ch === chapter) : 0;
  index = Math.max(0, i);
  open("step");
}

export function resumeTour(): void {
  const i = state.step ? STEPS.findIndex((s) => s.id === state.step) : -1;
  if (i < 0) return startTour();
  index = i;
  open("step");
}

/** Closes the tour without changing its saved progress. */
export function closeTour(): void {
  if (mode !== "off" || root) close();
}

/* ---------- overlay ---------- */
function open(m: "welcome" | "step" | "finish") {
  if (!root) {
    root = document.createElement("div");
    root.className = "tour-root";
    root.innerHTML = `<div class="tour-hole" hidden></div><div class="tour-mark" hidden></div><div class="tour-card" role="dialog" aria-modal="false"></div>`;
    document.body.appendChild(root);
    root.addEventListener("click", onClick);
    window.addEventListener("keydown", onKey, true);
    unLang = onLangChange(() => draw());
  }
  mode = m;
  root.dataset.mode = m;
  if (m === "step") void enterStep();
  else {
    target = null;
    draw();
  }
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(tick);
  window.clearInterval(backup);
  backup = window.setInterval(() => tick(performance.now(), true), 250);
}

function close() {
  mode = "off";
  cancelAnimationFrame(raf);
  window.clearInterval(backup);
  window.removeEventListener("keydown", onKey, true);
  unLang?.();
  unLang = null;
  root?.remove();
  root = null;
  target = null;
}

async function enterStep() {
  const step = STEPS[index];
  if (!step || !host) return;
  preparing = true;
  tryDone = false;
  settleAt = 0;
  target = null;
  state.step = step.id;
  persist();
  draw();
  try {
    await step.prepare?.(host);
  } catch {
    /* a missing part never stops the tour */
  }
  if (STEPS[index] !== step) return;
  await until(() => !!findTarget(step), 1200);
  if (STEPS[index] !== step) return;
  preparing = false;
  target = findTarget(step);
  reveal(target?.[0] ?? null);
  draw();
  place();
}

function findTarget(step: TourStep): HTMLElement[] | null {
  if (!step.target) return null;
  if (typeof step.target === "function") {
    const got = step.target();
    const list = (Array.isArray(got) ? got : [got]).filter(shown);
    return list.length ? list : null;
  }
  for (const sel of step.target) {
    const el = $(sel);
    if (shown(el)) return [el];
  }
  return null;
}

/** The outline of the lit parts plus any open menu or panel they opened. */
function spot(): DOMRect | null {
  if (mode !== "step" || !target) return null;
  const step = STEPS[index];
  const els = [...target];
  for (const sel of step?.follow || []) {
    document.querySelectorAll<HTMLElement>(sel).forEach((el) => shown(el) && els.push(el));
  }
  let l = Infinity, tp = Infinity, rt = -Infinity, b = -Infinity;
  for (const el of els) {
    const r = el.getBoundingClientRect();
    l = Math.min(l, r.left);
    tp = Math.min(tp, r.top);
    rt = Math.max(rt, r.right);
    b = Math.max(b, r.bottom);
  }
  return Number.isFinite(l) ? new DOMRect(l, tp, rt - l, b - tp) : null;
}

/** A window (new note, lock settings, a question) sits over everything: the tour steps aside meanwhile. */
const modalOpen = () => !!document.querySelector(".modal-backdrop.open, .tp-root, #promptModal.open");

function go(to: number) {
  const from = STEPS[index];
  try {
    if (mode === "step") from?.leave?.();
  } catch {
    /* ignore */
  }
  if (to >= STEPS.length) {
    if (from) markSeen(from.ch);
    return finish();
  }
  const next = STEPS[Math.max(0, to)];
  if (from && next && next.ch !== from.ch && to > index) markSeen(from.ch);
  index = Math.max(0, to);
  void enterStep();
}

function skipChapter() {
  const ch = STEPS[index]?.ch;
  if (!ch) return;
  try {
    STEPS[index]?.leave?.();
  } catch {
    /* ignore */
  }
  markSeen(ch);
  const nextIdx = STEPS.findIndex((s, i) => i > index && s.ch !== ch);
  if (nextIdx < 0) finish();
  else {
    index = nextIdx;
    void enterStep();
  }
}

function pause() {
  persist();
  close();
  host?.toast(tt("tour.pausedToast"));
}

function endForGood() {
  state.done = true;
  state.step = undefined;
  CHAPTERS.forEach(markSeen);
  persist();
  close();
  host?.toast(tt("tour.endedToast"));
}

function finish() {
  state.done = true;
  state.step = undefined;
  CHAPTERS.forEach(markSeen);
  persist();
  open("finish");
}

/* ---------- drawing ---------- */
function draw() {
  if (!root) return;
  const card = root.querySelector<HTMLElement>(".tour-card")!;
  if (mode === "welcome") {
    card.innerHTML = `
      <div class="tour-welcome-icon">${icons.graduation}</div>
      <h3 class="tour-title">${esc(tt("tour.welcomeTitle"))}</h3>
      <p class="tour-body">${fmt(tt("tour.welcomeBody"))}</p>
      <div class="tour-chips">${CHAPTERS.map((c, i) => `<span><b>${i + 1}</b>${esc(chapterName(c))}</span>`).join("")}</div>
      <div class="tour-lang"><span>${esc(tt("tour.language"))}</span><div class="tour-seg">${PICKER_LANGS.map(
        (l) => `<button type="button" data-tour-lang="${l}" class="${getLang() === l ? "on" : ""}" title="${esc(LANGS.find((x) => x.code === l)?.name || l)}">${l.toUpperCase()}</button>`
      ).join("")}</div></div>
      <div class="tour-foot">
        <button type="button" class="tour-link" data-tour="dismiss">${esc(tt("tour.dontShow"))}</button>
        <span class="tour-grow"></span>
        <button type="button" class="tour-btn ghost" data-tour="later">${esc(tt("tour.later"))}</button>
        <button type="button" class="tour-btn primary" data-tour="start">${esc(tt("tour.start"))}</button>
      </div>`;
    return;
  }
  if (mode === "finish") {
    card.innerHTML = `
      <div class="tour-welcome-icon done">${icons.check}</div>
      <h3 class="tour-title">${esc(tt("tour.finishTitle"))}</h3>
      <p class="tour-body">${fmt(tt("tour.finishBody"))}</p>
      ${state.practice ? `<div class="tour-practice"><span>${esc(tt("tour.practiceAsk"))}</span><div><button type="button" class="tour-btn ghost" data-tour="trashPractice">${esc(tt("tour.practiceTrash"))}</button><button type="button" class="tour-btn ghost" data-tour="keepPractice">${esc(tt("tour.practiceKeep"))}</button></div></div>` : ""}
      <div class="tour-foot"><span class="tour-grow"></span><button type="button" class="tour-btn primary" data-tour="close">${esc(tt("tour.close"))}</button></div>`;
    return;
  }
  const step = STEPS[index];
  if (!step) return;
  const inCh = STEPS.filter((s) => s.ch === step.ch);
  const pos = inCh.indexOf(step);
  const chNo = CHAPTERS.indexOf(step.ch) + 1;
  const last = index === STEPS.length - 1;
  const tryText = step.tryIt ? tt(`tour.steps.${step.id}.try`) : "";
  card.innerHTML = `
    <div class="tour-bar"><i style="width:${((index + 1) / STEPS.length) * 100}%"></i></div>
    <div class="tour-head">
      <span class="tour-chap">${chNo} · ${esc(chapterName(step.ch))}</span>
      <span class="tour-count">${index + 1} / ${STEPS.length}</span>
      <button type="button" class="tour-x" data-tour="pause" title="${esc(tt("tour.pause"))}">${icons.close}</button>
    </div>
    <h3 class="tour-title">${esc(tt(`tour.steps.${step.id}.t`))}</h3>
    <p class="tour-body">${fmt(tt(`tour.steps.${step.id}.b`))}</p>
    ${step.tryIt ? `<div class="tour-try ${tryDone ? "done" : ""}">${tryDone ? icons.check : icons.pointer}<span>${fmt(tryDone ? tt("tour.tryDone") : tryText)}</span></div>` : ""}
    <div class="tour-foot">
      <span class="tour-dots">${inCh.map((_, i) => `<i class="${i === pos ? "on" : i < pos ? "past" : ""}"></i>`).join("")}</span>
      <span class="tour-grow"></span>
      ${index > 0 ? `<button type="button" class="tour-btn ghost" data-tour="back">${esc(tt("tour.back"))}</button>` : ""}
      <button type="button" class="tour-btn primary" data-tour="next">${esc(last ? tt("tour.finish") : tt("tour.next"))}</button>
    </div>
    <div class="tour-links">
      ${CHAPTERS.indexOf(step.ch) < CHAPTERS.length - 1 ? `<button type="button" class="tour-link" data-tour="skip">${esc(tt("tour.skipChapter"))}</button>` : ""}
      <button type="button" class="tour-link" data-tour="end">${esc(tt("tour.endTour"))}</button>
    </div>`;
}

/** Card next to the lit part: the side with room, else inside its lower right corner, else the middle. */
function place() {
  if (!root) return;
  const hole = root.querySelector<HTMLElement>(".tour-hole")!;
  const card = root.querySelector<HTMLElement>(".tour-card")!;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const cw = card.offsetWidth;
  const ch = card.offsetHeight;
  const gap = 14;
  const m = 10;
  const away = mode === "step" && modalOpen();
  root.classList.toggle("away", away);
  if (away) return;
  const markEl = root.querySelector<HTMLElement>(".tour-mark")!;
  const markSel = mode === "step" ? STEPS[index]?.mark : undefined;
  const mk = markSel && target ? $(markSel) : null;
  if (mk && shown(mk)) {
    const mr = mk.getBoundingClientRect();
    markEl.hidden = false;
    Object.assign(markEl.style, { left: `${mr.left - 4}px`, top: `${mr.top - 4}px`, width: `${mr.width + 8}px`, height: `${mr.height + 8}px` });
  } else markEl.hidden = true;
  const r = spot();
  root.classList.toggle("no-target", !r);
  if (!r) {
    hole.hidden = true;
    card.style.left = `${Math.round((vw - cw) / 2)}px`;
    card.style.top = `${Math.round((vh - ch) / 2)}px`;
    return;
  }
  const pad = 6;
  hole.hidden = false;
  const hx = Math.max(2, r.left - pad);
  const hy = Math.max(2, r.top - pad);
  const hw = Math.min(vw - 4, r.right + pad) - hx;
  const hh = Math.min(vh - 4, r.bottom + pad) - hy;
  Object.assign(hole.style, { left: `${hx}px`, top: `${hy}px`, width: `${hw}px`, height: `${hh}px` });

  const step = mode === "step" ? STEPS[index] : undefined;
  if (step?.steady && cardFor === index) {
    // keep the card still while the light moves under the mouse, unless it would cover the light
    const cx = card.offsetLeft;
    const cy = card.offsetTop;
    const clear = cx + cw + gap <= hx || cx >= hx + hw + gap || cy + ch + gap <= hy || cy >= hy + hh + gap;
    if (clear && cx >= 0 && cy >= 0 && cx + cw <= vw && cy + ch <= vh) return;
  }
  cardFor = mode === "step" ? index : -1;
  if (step?.steady) {
    // out of the mouse's way: beside the page, else the window corner that covers least of it
    const pg = ($(".tiptap-host") || $(".editor-scroll"))?.getBoundingClientRect();
    if (pg) {
      const overlap = (x: number, y: number, r: { left: number; top: number; right: number; bottom: number }, g = 0) =>
        Math.max(0, Math.min(x + cw, r.right + g) - Math.max(x, r.left - g)) * Math.max(0, Math.min(y + ch, r.bottom + g) - Math.max(y, r.top - g));
      const hole = { left: hx, top: hy, right: hx + hw, bottom: hy + hh };
      const cands: [number, number][] = [
        [pg.right + gap, vh - ch - m],
        [pg.left - gap - cw - 56, vh - ch - m],
        [vw - cw - m, vh - ch - m],
        [vw - cw - m, m + 40],
        [m, vh - ch - m],
      ];
      let best: [number, number] | null = null;
      let bestCost = Infinity;
      for (const [x, y] of cands) {
        if (x < m || x + cw > vw - m || overlap(x, y, hole, gap) > 0) continue;
        const cost = overlap(x, y, pg);
        if (cost < bestCost) [best, bestCost] = [[x, y], cost];
      }
      if (best) {
        card.style.left = `${Math.round(best[0])}px`;
        card.style.top = `${Math.round(best[1])}px`;
        return;
      }
    }
  }
  const clampX = (x: number) => Math.min(vw - cw - m, Math.max(m, x));
  const clampY = (y: number) => Math.min(vh - ch - m, Math.max(m, y));
  const fits: Record<Exclude<Place, "inside" | "center">, () => [number, number] | null> = {
    right: () => (vw - (hx + hw) - gap >= cw + m ? [hx + hw + gap, clampY(r.top + r.height / 2 - ch / 2)] : null),
    left: () => (hx - gap >= cw + m ? [hx - gap - cw, clampY(r.top + r.height / 2 - ch / 2)] : null),
    bottom: () => (vh - (hy + hh) - gap >= ch + m ? [clampX(r.left + r.width / 2 - cw / 2), hy + hh + gap] : null),
    top: () => (hy - gap >= ch + m ? [clampX(r.left + r.width / 2 - cw / 2), hy - gap - ch] : null),
  };
  const want = STEPS[index]?.place || "right";
  const order: (keyof typeof fits)[] = want === "inside" || want === "center" ? [] : [want, "right", "left", "bottom", "top"];
  let at: [number, number] | null = null;
  for (const p of order) {
    at = fits[p]();
    if (at) break;
  }
  if (!at) at = [clampX(r.right - cw - 24), clampY(r.bottom - ch - 24)];
  card.style.left = `${Math.round(at[0])}px`;
  card.style.top = `${Math.round(at[1])}px`;
}

function tick(now: number, fromBackup = false) {
  if (!root || mode === "off") return;
  if (fromBackup && now - lastTick < 200) return; // frames are running: nothing to do
  lastTick = now;
  if (mode === "step" && !preparing) {
    const step = STEPS[index];
    if (step) {
      if (typeof step.target === "function" || !target || !target.every(shown)) {
        const before = target?.[0];
        target = findTarget(step);
        if (target?.[0] !== before) reveal(target?.[0] ?? null);
        if (!target && step.keep && host && now - lastKeep > 600) {
          lastKeep = now;
          step.keep(host);
        }
      }
      if (step.tryIt && !tryDone && step.tryIt.check()) {
        tryDone = true;
        settleAt = now + 900;
        draw();
      } else if (tryDone && settleAt && now > settleAt && (step.tryIt?.settle ? step.tryIt.settle() : true)) {
        settleAt = 0;
        go(index + 1);
      }
    }
  }
  place();
  if (!fromBackup) raf = requestAnimationFrame((t) => tick(t));
}

/* ---------- input ---------- */
function onClick(e: MouseEvent) {
  const el = (e.target as HTMLElement).closest<HTMLElement>("[data-tour], [data-tour-lang]");
  if (!el) return;
  if (el.dataset.tourLang) {
    e.stopPropagation();
    void setLang(el.dataset.tourLang as Lang);
    return;
  }
  switch (el.dataset.tour) {
    case "start":
      state.dismissed = false;
      startTour();
      break;
    case "later":
      close();
      host?.toast(tt("tour.laterToast"));
      break;
    case "dismiss":
      state.dismissed = true;
      persist();
      close();
      host?.toast(tt("tour.laterToast"));
      break;
    case "next":
      go(index + 1);
      break;
    case "back":
      go(index - 1);
      break;
    case "skip":
      skipChapter();
      break;
    case "pause":
      pause();
      break;
    case "end":
      endForGood();
      break;
    case "trashPractice": {
      const rel = state.practice;
      state.practice = undefined;
      persist();
      close();
      if (rel && host) void host.trashPracticeNote(rel);
      break;
    }
    case "keepPractice":
      state.practice = undefined;
      persist();
      close();
      break;
    case "close":
      close();
      break;
  }
}

function onKey(e: KeyboardEvent) {
  if (mode === "off") return;
  const tgt = e.target as HTMLElement | null;
  const typing = !!tgt && (tgt.tagName === "INPUT" || tgt.tagName === "TEXTAREA" || tgt.isContentEditable);
  if (e.key === "Escape" && !typing) {
    // Esc first closes what is open (a modal, the / menu, a dropdown); only then pauses the tour
    if (modalOpen() || document.querySelector("#slashMenu.open, #bubbleMenu.open, #contextMenu.open, #wikiMenu.open, #docMoreMenu.open, #pageDesignPanel, .sticker-panel, .tb-drop-menu.open:not(#settingsMenu)")) return;
    e.preventDefault();
    e.stopPropagation();
    if (mode === "step") pause();
    else close();
    return;
  }
  if (typing || mode !== "step") return;
  // a focused button (one the person just clicked, say) keeps its Enter
  const ae = document.activeElement as HTMLElement | null;
  if (ae && ae !== document.body && !root?.contains(ae)) return;
  if (modalOpen()) return;
  // the canvas and the mind map use the arrow keys and Enter themselves
  if (!root?.contains(ae) && $(".canvas-stage")) return;
  if (e.key === "ArrowRight" || (e.key === "Enter" && !e.ctrlKey)) {
    e.preventDefault();
    e.stopPropagation();
    go(index + 1);
  } else if (e.key === "ArrowLeft" && index > 0) {
    e.preventDefault();
    e.stopPropagation();
    go(index - 1);
  }
}
