/* ============================================================================
 * LernKern's own setup window (setup.html). The same lernkern.exe opens it when
 * it is named "LernKern-Kurulum-….exe" (install / update) or run with --kaldir
 * (uninstall, from Windows "Apps"). The work is done in Rust (src-tauri/src/setup.rs).
 *
 * Pages: ready → working → done (or error). In a plain browser (vite dev) it
 * runs on made-up data so the design can be checked: setup.html?mode=uninstall.
 * ============================================================================ */
import "./setup.css";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { icons } from "../icons";
import { appLogo } from "../logo";
import { fmtNumber, getLang, initI18n, LANGS, PICKER_LANGS, setLang, t, type Lang, type TKey } from "../i18n";
import { localizeError } from "../i18n/errors";

interface Info {
  mode: "install" | "uninstall";
  version: string;
  default_dir: string;
  existing_dir: string | null;
  existing_version: string | null;
  legacy: boolean;
  running: boolean;
  vault_dir: string;
  size_mb: number;
  /** language of an existing installation */
  lang?: string | null;
}
type Page = "ready" | "working" | "done" | "error";
type Step = "copy" | "shortcuts" | "register" | "files";

const inTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
const root = document.getElementById("setup")!;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* ---------- state ---------- */
let info: Info;
let page: Page = "ready";
let dir = "";
let desktop = false;
let startMenu = true;
let wipe = false;
let openNow = true;
let steps: Step[] = [];
let current: Step | null = null;
let error = "";
let installedExe = "";

/* ---------- backend (or a stand-in in the browser) ---------- */
const mock = {
  info(): Info {
    const un = new URLSearchParams(location.search).get("mode") === "uninstall";
    const up = new URLSearchParams(location.search).has("update");
    return {
      mode: un ? "uninstall" : "install",
      // ?readme: the README pictures show no version, so they never need taking again for one
      version: new URLSearchParams(location.search).has("readme") ? "" : __LK_VERSION__,
      default_dir: "C:\\Users\\Sen\\AppData\\Local\\Programs\\LernKern",
      existing_dir: up || un ? "C:\\Users\\Sen\\AppData\\Local\\Programs\\LernKern" : null,
      existing_version: up || un ? "0.25.0" : null,
      legacy: up,
      running: new URLSearchParams(location.search).has("running"),
      vault_dir: "C:\\Users\\Sen\\Documents\\LernKern_Vault",
      size_mb: 13.3,
      lang: null,
    };
  },
};
async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (inTauri) return invoke<T>(cmd, args).catch((e: unknown) => {
      throw localizeError(e);
    });
  // browser preview: pretend
  if (cmd === "setup_info") return mock.info() as T;
  if (cmd === "setup_running") return info.running as T;
  if (cmd === "setup_browse") return "D:\\Uygulamalar\\LernKern" as T;
  if (cmd === "setup_install" || cmd === "setup_uninstall") {
    for (const s of (cmd === "setup_install" ? ["copy", "shortcuts", "register"] : ["shortcuts", "register", "files"]) as Step[]) {
      onStep(s);
      await wait(500);
    }
    return (cmd === "setup_install" ? `${dir}\\lernkern.exe` : undefined) as T;
  }
  return undefined as T;
}
async function quit() {
  if (inTauri) await call("setup_quit");
  else location.reload();
}

/* ---------- pieces ---------- */
const uninstall = () => info.mode === "uninstall";
const updating = () => !uninstall() && !!info.existing_version;

function switchRow(id: string, on: boolean, title: TKey, hint: TKey, danger = false): string {
  return `<label class="su-opt${danger ? " danger" : ""}">
    <span class="su-opt-t"><b>${t(title)}</b><small>${t(hint)}</small></span>
    <input type="checkbox" class="su-switch" data-opt="${id}" ${on ? "checked" : ""} /></label>`;
}
function callout(kind: "info" | "warn" | "ok", icon: string, html: string): string {
  return `<div class="su-call ${kind}"><span class="su-call-i">${icon}</span><div>${html}</div></div>`;
}

function sideHtml(): string {
  const work: TKey = uninstall() ? "setup.stepRemove" : "setup.stepInstall";
  const list: [Page[], TKey][] = [
    [["ready"], "setup.stepReady"],
    [["working", "error"], work],
    [["done"], "setup.stepDone"],
  ];
  const at = list.findIndex(([p]) => p.includes(page));
  return `<aside class="su-side">
    <div class="su-brand">
      <div class="su-tile">${appLogo}</div>
      <div><b>LernKern</b>${info.version ? `<span>${t("setup.version", { version: info.version })}</span>` : ""}</div>
    </div>
    <p class="su-tag">${t("setup.tagline")}</p>
    <ol class="su-steps">${list
      .map(([, k], i) => `<li class="${i < at ? "done" : i === at ? "on" : ""}"><i>${i < at ? icons.check : i + 1}</i><span>${t(k)}</span></li>`)
      .join("")}</ol>
    <div class="su-card" aria-hidden="true">
      <div class="su-card-h"><i></i><b></b></div>
      <p style="width: 86%"></p>
      <div class="su-card-t on"><i></i><p style="width: 64%"></p></div>
      <div class="su-card-t on"><i></i><p style="width: 48%"></p></div>
      <div class="su-card-t"><i></i><p style="width: 58%"></p></div>
    </div>
  </aside>`;
}

function readyHtml(): string {
  if (uninstall()) {
    return `<section class="su-page">
      <h1>${t("setup.removeTitle")}</h1>
      <p class="su-lead">${t("setup.removeLead")}</p>
      ${callout("ok", icons.check, t("setup.notesSafe", { path: `<code>${esc(info.vault_dir)}</code>` }))}
      <div class="su-opts">${switchRow("wipe", wipe, "setup.wipe", "setup.wipeHint", true)}</div>
      ${info.running ? callout("warn", icons.info, `<b>${t("setup.running")}</b><br>${t("setup.runningHint")}`) : ""}
    </section>`;
  }
  const up = updating();
  return `<section class="su-page">
    <h1>${t(up ? "setup.updateTitle" : "setup.installTitle")}${up ? ` <span class="su-chip">${esc(info.existing_version!)} → ${esc(info.version)}</span>` : ""}</h1>
    <p class="su-lead">${t(up ? "setup.updateLead" : "setup.installLead")}${up && info.legacy ? ` ${t("setup.legacyNote")}` : ""}</p>
    <div class="su-field">
      <span class="su-label">${t("setup.folder")}</span>
      <div class="su-path">
        <span class="su-path-i">${icons.folder}</span>
        <input class="su-dir" spellcheck="false" value="${esc(dir)}" ${up ? "readonly" : ""} />
        ${up ? "" : `<button type="button" class="su-btn" data-browse>${t("setup.change")}</button>`}
      </div>
    </div>
    <div class="su-opts">
      ${switchRow("startMenu", startMenu, "setup.startMenu", "setup.startMenuHint")}
      ${switchRow("desktop", desktop, "setup.desktop", "setup.desktopHint")}
    </div>
    ${info.running ? callout("warn", icons.info, `<b>${t("setup.running")}</b><br>${t("setup.runningHint")}`) : callout("info", icons.info, t("setup.notesSafe", { path: `<code>${esc(info.vault_dir)}</code>` }))}
  </section>`;
}

/** TR | DE in the title bar: the installer switches at once, and the app opens in the language chosen here. */
function langSwitch(): string {
  // the language is written while installing: after that a change would no longer reach the app
  if (page === "done" && info.mode !== "uninstall") return "";
  const busy = page === "working";
  const items = PICKER_LANGS.map((l) => {
    const on = getLang() === l;
    const name = esc(LANGS.find((x) => x.code === l)?.name || l);
    return `<button type="button" role="radio" aria-checked="${on}" class="${on ? "on" : ""}" data-lang="${l}" title="${name}" ${busy ? "disabled" : ""}>${l.toUpperCase()}</button>`;
  }).join("");
  return `<div class="su-lang" role="radiogroup" aria-label="${esc(t("setup.language"))}" title="${esc(t("setup.languageHint"))}">${items}</div>`;
}

const STEP_LABEL: Record<Step, TKey> = { copy: "setup.stepCopy", shortcuts: "setup.stepShortcuts", register: "setup.stepRegister", files: "setup.stepFiles" };
function workingHtml(): string {
  const plan: Step[] = uninstall() ? ["shortcuts", "register", "files"] : ["copy", "shortcuts", "register"];
  const doneCount = steps.filter((s) => s !== current).length;
  const pct = Math.min(100, ((doneCount + (current ? 0.5 : 0)) / plan.length) * 100);
  return `<section class="su-page">
    <h1>${t(uninstall() ? "setup.removing" : updating() ? "setup.updating" : "setup.installing")}</h1>
    <div class="su-bar-track"><i style="width:${pct}%"></i></div>
    <ul class="su-work">${plan
      .map((s) => {
        const st = s === current ? "on" : steps.includes(s) ? "done" : "";
        return `<li class="${st}"><i>${st === "done" ? icons.check : st === "on" ? `<span class="su-spin"></span>` : ""}</i>${t(STEP_LABEL[s])}</li>`;
      })
      .join("")}</ul>
  </section>`;
}

function doneHtml(): string {
  if (uninstall()) {
    return `<section class="su-page su-center">
      <div class="su-big">${icons.check}</div>
      <h1>${t("setup.removedTitle")}</h1>
      <p class="su-lead">${t("setup.removedLead")}<br><code>${esc(info.vault_dir)}</code></p>
    </section>`;
  }
  return `<section class="su-page su-center">
    <div class="su-big">${icons.check}</div>
    <h1>${updating() ? t("setup.doneUpdated", { version: esc(info.version) }) : t("setup.doneTitle")}</h1>
    <p class="su-lead">${t("setup.doneLead")}</p>
    <p class="su-where"><code>${esc(installedExe)}</code></p>
  </section>`;
}

function errorHtml(): string {
  return `<section class="su-page">
    <h1>${t("setup.failed")}</h1>
    ${callout("warn", icons.info, esc(error))}
  </section>`;
}

function footHtml(): string {
  if (page === "ready") {
    const primary = uninstall() ? t("setup.remove") : updating() ? t("setup.update") : t("setup.install");
    const left = uninstall() ? "" : t("setup.footInfo", { size: fmtNumber(info.size_mb, { maximumFractionDigits: 1 }) });
    return `<footer class="su-foot"><span class="su-foot-l">${left}</span>
      <button type="button" class="su-btn ghost" data-cancel>${t("setup.cancel")}</button>
      <button type="button" class="su-btn ${uninstall() ? "danger" : "primary"}" data-go ${info.running || (!uninstall() && !dir.trim()) ? "disabled" : ""}>${uninstall() ? icons.trash : icons.check}<span>${primary}</span></button></footer>`;
  }
  if (page === "working") return `<footer class="su-foot"><span class="su-foot-l"></span></footer>`;
  if (page === "error")
    return `<footer class="su-foot"><span class="su-foot-l"></span>
      <button type="button" class="su-btn ghost" data-cancel>${t("setup.close")}</button>
      <button type="button" class="su-btn primary" data-retry>${t("setup.retry")}</button></footer>`;
  if (uninstall()) return `<footer class="su-foot"><span class="su-foot-l"></span><button type="button" class="su-btn primary" data-finish>${t("setup.close")}</button></footer>`;
  return `<footer class="su-foot"><label class="su-foot-l su-inline"><input type="checkbox" class="su-switch sm" data-opt="openNow" ${openNow ? "checked" : ""} />${t("setup.openNow")}</label>
    <button type="button" class="su-btn primary" data-finish>${t("setup.finish")}</button></footer>`;
}

/* ---------- drawing ---------- */
let lastPage: Page | null = null;
function render() {
  const title = t(uninstall() ? "setup.windowUninstall" : "setup.windowInstall");
  document.title = title;
  const body = page === "ready" ? readyHtml() : page === "working" ? workingHtml() : page === "done" ? doneHtml() : errorHtml();
  const enter = lastPage !== page;
  lastPage = page;
  root.innerHTML = `<div class="su">
    <header class="su-titlebar" data-tauri-drag-region>
      <span class="su-mini">${appLogo}</span><span class="su-title" data-tauri-drag-region>${title}</span>
      ${langSwitch()}
      <button type="button" class="su-x" data-close title="${t("setup.close")}" ${page === "working" ? "disabled" : ""}>${icons.close}</button>
    </header>
    <div class="su-body">${sideHtml()}<main class="su-main${enter ? " enter" : ""}">${body}${footHtml()}</main></div>
  </div>`;
  wire();
}

function wire() {
  const on = (sel: string, fn: (el: HTMLElement) => void) => root.querySelectorAll<HTMLElement>(sel).forEach((el) => el.addEventListener("click", () => fn(el)));
  on("[data-close], [data-cancel]", () => void quit());
  on("[data-go]", () => void go());
  on("[data-retry]", () => {
    page = "ready";
    render();
  });
  on("[data-finish]", () => {
    if (!uninstall() && openNow && inTauri) void call("setup_launch", { exe: installedExe });
    else void quit();
  });
  on("[data-lang]", async (el) => {
    const l = el.dataset.lang as Lang;
    if (l === getLang()) return;
    await setLang(l);
    render();
    if (inTauri) {
      try {
        await getCurrentWindow().setTitle(t(info.mode === "uninstall" ? "setup.windowUninstall" : "setup.windowInstall"));
      } catch {
        /* ignore */
      }
    }
  });
  on("[data-browse]", async () => {
    const p = await call<string | null>("setup_browse", { current: dir, title: t("setup.browseTitle") });
    if (p) {
      dir = p;
      render();
    }
  });
  const state: Record<string, boolean> = { desktop, startMenu, wipe, openNow };
  root.querySelectorAll<HTMLInputElement>("[data-opt]").forEach((el) => {
    // set from the state, not only by the attribute: WebView2 may restore an old form state
    el.checked = state[el.dataset.opt!] ?? el.checked;
    el.addEventListener("change", () => {
      const k = el.dataset.opt;
      if (k === "desktop") desktop = el.checked;
      if (k === "startMenu") startMenu = el.checked;
      if (k === "wipe") wipe = el.checked;
      if (k === "openNow") openNow = el.checked;
    });
  });
  const d = root.querySelector<HTMLInputElement>(".su-dir");
  d?.addEventListener("input", () => {
    dir = d.value;
    root.querySelector<HTMLButtonElement>("[data-go]")!.disabled = info.running || !dir.trim();
  });
}

function onStep(s: Step) {
  if (current && !steps.includes(current)) steps.push(current);
  current = s;
  if (page === "working") render();
}

async function go() {
  page = "working";
  steps = [];
  current = null;
  error = "";
  render();
  const started = Date.now();
  try {
    if (uninstall()) await call("setup_uninstall", { wipeSettings: wipe });
    else installedExe = await call<string>("setup_install", { dir, desktop, startMenu, lang: getLang() });
    if (current) steps.push(current);
    current = null;
    render();
    // let the last tick be seen: the real work is often faster than the eye
    await wait(Math.max(350, 1200 - (Date.now() - started)));
    page = "done";
  } catch (e) {
    error = String(e);
    page = "error";
  }
  render();
}

/* ---------- start ---------- */
async function start() {
  info = await call<Info>("setup_info");
  // the language of an existing installation, else the language of Windows (German → Deutsch, English → English, otherwise Turkish)
  const sys = (navigator.languages?.[0] || navigator.language || "").toLowerCase();
  const known = (l: unknown): l is Lang => PICKER_LANGS.includes(l as Lang);
  await initI18n(known(info.lang) ? info.lang : sys.startsWith("de") ? "de" : sys.startsWith("en") ? "en" : sys.startsWith("az") ? "az" : "tr");
  dir = info.existing_dir || info.default_dir;
  if (inTauri) {
    await listen<Step>("setup-step", (e) => onStep(e.payload));
    try {
      await getCurrentWindow().setTitle(t(info.mode === "uninstall" ? "setup.windowUninstall" : "setup.windowInstall"));
    } catch {
      /* ignore */
    }
  }
  render();
  // while LernKern is open the button waits; it opens by itself once LernKern is closed
  setInterval(async () => {
    if (page !== "ready") return;
    const r = await call<boolean>("setup_running");
    if (r !== info.running) {
      info.running = r;
      render();
    }
  }, 1200);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && page !== "working") void quit();
    if (e.key === "Enter" && page === "ready" && !(e.target as HTMLElement).closest?.("button")) root.querySelector<HTMLButtonElement>("[data-go]:not(:disabled)")?.click();
  });
  // no browser menu, no text selection outside fields: it is an app window
  document.addEventListener("contextmenu", (e) => {
    if (!(e.target as HTMLElement).closest("input")) e.preventDefault();
  });
}
void start();
