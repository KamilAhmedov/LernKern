/* ============================================================================
 * Focus timer outside its note: the alarm notice at the top of the window and
 * the small pinned timer that stays on screen while you browse other notes.
 * The timer state lives in moreBlocks (PomodoroBlock); this file only draws.
 * ============================================================================ */
import { icons } from "./icons";
import { escapeHtml } from "./visualBlocks";
import { t } from "./i18n";

export interface PomoView {
  /** block id */
  key: string;
  rel: string;
  noteTitle: string;
  title: string;
  /** task worked on in this focus ("" = none) */
  task?: string;
  accent: string;
  mode: "work" | "break";
  remaining: number;
  total: number;
  running: boolean;
  ringing: boolean;
  pinned: boolean;
  toggle(): void;
  skip(): void;
  silence(): void;
  unpin(): void;
}

const noteName = (rel: string) => (rel.split("/").pop() || rel).replace(/\.md$/i, "");
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
const BREAK_COLOR = "#0f7b6c";

/** Opens the note and scrolls to the timer (main.ts listens). */
export function revealTimer(v: PomoView) {
  window.dispatchEvent(new CustomEvent("lk-reveal-block", { detail: { rel: v.rel, bid: v.key } }));
}

/* ---------------- alarm notice ---------------- */

let toastHost: HTMLElement | null = null;
function host(): HTMLElement {
  if (toastHost?.isConnected) return toastHost;
  toastHost = document.createElement("div");
  toastHost.className = "pomo-toasts";
  document.body.appendChild(toastHost);
  return toastHost;
}

/** Shows (or refreshes) the notice for every ringing timer and removes the others. */
export function syncAlarmToasts(views: PomoView[]) {
  const ringing = views.filter((v) => v.ringing);
  if (!ringing.length && !toastHost) return;
  const h = host();
  const keep = new Set(ringing.map((v) => v.key));
  h.querySelectorAll<HTMLElement>(".pomo-toast").forEach((el) => {
    if (keep.has(el.dataset.key || "")) return;
    if (el.classList.contains("leaving")) return;
    el.classList.add("leaving");
    window.setTimeout(() => el.remove(), 220);
  });
  for (const v of ringing) {
    if (h.querySelector(`.pomo-toast[data-key="${CSS.escape(v.key)}"]:not(.leaving)`)) continue;
    const el = document.createElement("div");
    el.className = "pomo-toast";
    el.dataset.key = v.key;
    el.style.setProperty("--pt-accent", v.mode === "break" ? BREAK_COLOR : v.accent);
    el.setAttribute("role", "alert");
    el.title = t("pomo.goTimer");
    el.innerHTML = `
      <span class="pt-bell">${icons.timer}</span>
      <span class="pt-text">
        <b>${v.mode === "break" ? t("mblk.focusOver") : t("mblk.breakOver")}</b>
        <span>${v.task ? `${escapeHtml(v.task)} · ` : ""}${escapeHtml(v.title || t("mblk.pomoTitle"))} · ${escapeHtml(v.noteTitle || noteName(v.rel))}</span>
      </span>
      <button type="button" class="pt-go" title="${t("pomo.goNote")}">${icons.arrowUpRight}<span>${t("pomo.go")}</span></button>
      <button type="button" class="pt-stop" title="${t("mblk.stopAlarm")}">${t("pomo.stop")}</button>`;
    el.addEventListener("click", (e) => {
      const stop = (e.target as HTMLElement).closest(".pt-stop");
      v.silence();
      if (!stop) revealTimer(v);
    });
    h.appendChild(el);
  }
}

/* ---------------- pinned mini timer ---------------- */

const POS_KEY = "lernkern_pomo_float_pos";
type Pos = { x: number; y: number };
function loadPos(): Record<string, Pos> {
  try {
    return JSON.parse(localStorage.getItem(POS_KEY) || "{}");
  } catch {
    return {};
  }
}
function savePos(key: string, p: Pos) {
  const all = loadPos();
  all[key] = p;
  try {
    localStorage.setItem(POS_KEY, JSON.stringify(all));
  } catch { /* quota */ }
}

const floats = new Map<string, HTMLElement>();

function place(el: HTMLElement, p: Pos) {
  const w = el.offsetWidth || 220;
  const hh = el.offsetHeight || 64;
  const x = Math.max(6, Math.min(p.x, window.innerWidth - w - 6));
  const y = Math.max(6, Math.min(p.y, window.innerHeight - hh - 6));
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
}

function makeFloat(v: PomoView, index: number): HTMLElement {
  const el = document.createElement("div");
  el.className = "pomo-float";
  el.dataset.key = v.key;
  el.innerHTML = `
    <svg class="pf-ring" viewBox="0 0 40 40"><circle cx="20" cy="20" r="16" class="pf-track"/><circle cx="20" cy="20" r="16" class="pf-prog" transform="rotate(-90 20 20)"/></svg>
    <div class="pf-main">
      <div class="pf-time">--:--</div>
      <button type="button" class="pf-name" title="${t("pomo.goNote")}"></button>
    </div>
    <div class="pf-btns">
      <button type="button" class="pf-btn" data-pf="toggle" title="${t("pomo.toggle")}"></button>
      <button type="button" class="pf-btn" data-pf="skip" title="${t("pomo.skip")}">${icons.arrowRight}</button>
      <button type="button" class="pf-btn" data-pf="close" title="${t("pomo.unpin")}">${icons.close}</button>
    </div>`;
  document.body.appendChild(el);
  const saved = loadPos()[v.key];
  place(el, saved || { x: window.innerWidth - 250, y: window.innerHeight - 92 - index * 74 });

  // drag anywhere except on the buttons
  el.addEventListener("pointerdown", (e) => {
    if ((e.target as HTMLElement).closest("button") || e.button !== 0) return;
    e.preventDefault();
    const r = el.getBoundingClientRect();
    const dx = e.clientX - r.left;
    const dy = e.clientY - r.top;
    el.classList.add("dragging");
    el.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => place(el, { x: ev.clientX - dx, y: ev.clientY - dy });
    const up = () => {
      el.classList.remove("dragging");
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      savePos(v.key, { x: parseFloat(el.style.left), y: parseFloat(el.style.top) });
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  });
  return el;
}

/** Draws the pinned timers; called every tick and after every change. */
export function syncPinned(views: PomoView[]) {
  const pinned = views.filter((v) => v.pinned);
  const keep = new Set(pinned.map((v) => v.key));
  floats.forEach((el, k) => {
    if (!keep.has(k)) {
      el.remove();
      floats.delete(k);
    }
  });
  pinned.forEach((v, i) => {
    let el = floats.get(v.key);
    if (!el || !el.isConnected) {
      el = makeFloat(v, i);
      floats.set(v.key, el);
    }
    const accent = v.mode === "break" ? BREAK_COLOR : v.accent;
    el.style.setProperty("--pf-accent", accent);
    el.classList.toggle("running", v.running);
    el.classList.toggle("ringing", v.ringing);
    el.querySelector(".pf-time")!.textContent = mmss(v.remaining);
    const name = el.querySelector<HTMLElement>(".pf-name")!;
    const label = `${v.mode === "work" ? t("mblk.focus") : t("mblk.break")} · ${v.mode === "work" && v.task ? v.task : v.title || t("mblk.pomoTitle")}`;
    if (name.textContent !== label) {
      name.textContent = label;
      name.title = `${v.noteTitle || noteName(v.rel)} — nota git`;
    }
    const C = 2 * Math.PI * 16;
    const prog = el.querySelector<SVGCircleElement>(".pf-prog")!;
    prog.setAttribute("stroke-dasharray", C.toFixed(1));
    prog.setAttribute("stroke-dashoffset", (C * (1 - v.remaining / Math.max(1, v.total))).toFixed(1));
    const tog = el.querySelector<HTMLElement>('[data-pf="toggle"]')!;
    const want = v.ringing ? "bell" : v.running ? "pause" : "play";
    if (tog.dataset.state !== want) {
      tog.dataset.state = want;
      tog.innerHTML = v.running ? icons.pause : icons.play;
      tog.title = v.ringing ? t("pomo.stopStart") : v.running ? t("mblk.pause") : t("mblk.start");
    }
    // handlers read the latest view through the element
    (el as HTMLElement & { _v?: PomoView })._v = v;
    if (!el.dataset.wired) {
      el.dataset.wired = "1";
      const cur = () => (el as HTMLElement & { _v?: PomoView })._v!;
      el.querySelector(".pf-name")!.addEventListener("click", () => revealTimer(cur()));
      el.querySelector('[data-pf="toggle"]')!.addEventListener("click", () => cur().toggle());
      el.querySelector('[data-pf="skip"]')!.addEventListener("click", () => cur().skip());
      el.querySelector('[data-pf="close"]')!.addEventListener("click", () => cur().unpin());
    }
  });
}

/** Keeps pinned timers inside the window when it is resized. */
window.addEventListener("resize", () =>
  floats.forEach((el) => place(el, { x: parseFloat(el.style.left) || 0, y: parseFloat(el.style.top) || 0 }))
);

