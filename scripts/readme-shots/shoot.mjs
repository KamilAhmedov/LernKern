// Takes the README pictures from the browser demo of the app, in every app language.
//
//   npm run dev                                   (the app at http://localhost:1420)
//   node --experimental-websocket scripts/readme-shots/shoot.mjs [en tr de az] [--only=editor,gallery]
//
// Needs Google Chrome (or Microsoft Edge). Pictures go to docs/images/<lang>/<name>.webp.
// The demo keeps its notes in localStorage of a fresh, temporary browser profile: nothing of the
// real notes folder is read or changed.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildStats, buildVault, LANGS } from "./content.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const APP = "http://localhost:1420";
const PORT = 9333;
const W = 1440;
const H = 900;
const SCALE = 1.5;

const args = process.argv.slice(2);
const langs = args.filter((a) => LANGS.includes(a));
const only = (args.find((a) => a.startsWith("--only=")) || "").slice(7).split(",").filter(Boolean);
const fmt = args.includes("--png") ? "png" : "webp";

const browsers = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
];
const exe = browsers.find((b) => existsSync(b));
if (!exe) throw new Error("Chrome or Edge not found");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------------- a small DevTools protocol client ---------------- */
async function connect() {
  const profile = mkdtempSync(join(tmpdir(), "lk-shots-"));
  const proc = spawn(exe, [
    "--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
    "--hide-scrollbars", "--no-first-run", "--no-default-browser-check", "--disable-extensions",
    `--window-size=${W},${H}`, "--force-color-profile=srgb", "about:blank",
  ], { stdio: "ignore" });
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    await sleep(200);
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      target = list.find((t) => t.type === "page");
    } catch { /* not up yet */ }
  }
  if (!target) throw new Error("the browser did not start");
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const pending = new Map();
  const waiters = [];
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
    } else if (msg.method) {
      for (const w of waiters.filter((w) => w.method === msg.method)) { waiters.splice(waiters.indexOf(w), 1); w.res(msg.params); }
    }
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const once = (method) => new Promise((res) => waiters.push({ method, res }));
  const close = () => { ws.close(); proc.kill(); setTimeout(() => rmSync(profile, { recursive: true, force: true }), 800); };
  return { send, once, close };
}

async function main() {
  const cdp = await connect();
  const { send, once } = cdp;
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: SCALE, mobile: false });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }, { name: "prefers-reduced-motion", value: "reduce" }] });

  const js = async (expr) => {
    const r = await send("Runtime.evaluate", { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const go = async (url) => { const l = once("Page.loadEventFired"); await send("Page.navigate", { url }); await l; await sleep(1800); };
  const shot = async (lang, name, clip) => {
    const dir = join(ROOT, "docs", "images", lang);
    mkdirSync(dir, { recursive: true });
    const r = await send("Page.captureScreenshot", { format: fmt, quality: fmt === "webp" ? 90 : undefined, ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
    writeFileSync(join(dir, `${name}.${fmt}`), Buffer.from(r.data, "base64"));
    console.log(`  ${lang}/${name}.${fmt}`);
  };

  for (const lang of langs.length ? langs : LANGS) {
    console.log(lang);
    const vault = buildVault(lang);
    const stats = buildStats(vault, lang);
    await go(`${APP}/`);
    const store = {
      lernkern_demo_notes: JSON.stringify(vault.notes),
      lernkern_demo_folders: JSON.stringify(vault.folders),
      lernkern_demo_samples_animals: "1",
      lernkern_demo_stats: JSON.stringify(stats),
      lernkern_lang: lang,
      lernkern_theme: "dark",
      lernkern_prefs: JSON.stringify({ lang, theme: "dark", tour: { done: true, dismissed: true, asked: 2 } }),
      lernkern_session: JSON.stringify({ tabs: [vault.plan, vault.dash], active: vault.dash }),
      ...Object.fromEntries(Object.entries(vault.designs).map(([rel, d]) => [`lernkern_design_${rel}`, d])),
    };
    await js(`localStorage.clear(); const s = ${JSON.stringify(store)}; for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);`);
    await go(`${APP}/`);
    await sleep(1500);

    const want = (n) => !only.length || only.includes(n);
    const openNote = (rel) => js(`
      const item = document.querySelector('.note-row[data-note-path="${rel}"]');
      if (item) item.click(); await new Promise(r => setTimeout(r, 1200)); return !!item;`);
    const view = (v) => js(`document.querySelector('[data-view="${v}"]').click(); await new Promise(r => setTimeout(r, 2200));`);
    const scrollTo = (sel, off = 0) => js(`
      const sc = document.querySelector('.editor-scroll'); const el = document.querySelector('${sel}');
      if (sc && el) sc.scrollTop += el.getBoundingClientRect().top - sc.getBoundingClientRect().top - ${off};
      await new Promise(r => setTimeout(r, 900));`);

    const fullWidth = (on) => js(`document.getElementById('editorDropZone')?.classList.toggle('full-width', ${on}); await new Promise(r => setTimeout(r, 500));`);
    const inspector = (on) => js(`const b = document.getElementById('toggleInspectorBtn');
      if (b && b.classList.contains('active') !== ${on}) b.click(); await new Promise(r => setTimeout(r, 700));`);
    if (want("editor")) {
      await view("document");
      await openNote(vault.dash);
      await shot(lang, "editor");
    }
    if (want("blocks")) {
      await view("document");
      await openNote(vault.dash);
      await inspector(false);
      await scrollTo(".ProseMirror .viz-kanban", 24);
      await shot(lang, "blocks");
      await scrollTo(".ProseMirror .viz-chart", 24);
      await shot(lang, "charts");
      await inspector(true);
    }
    if (want("planner")) {
      await view("document");
      await openNote(vault.plan);
      await inspector(false);
      await fullWidth(true);
      await scrollTo(".ProseMirror .viz-week", 24);
      await shot(lang, "planner");
      await scrollTo(".ProseMirror .viz-sch", 24);
      await shot(lang, "planner2");
      await fullWidth(false);
      await inspector(true);
    }
    if (want("dock")) {
      await view("document");
      await openNote(vault.dash);
      await js(`document.getElementById('toggleDockBtn')?.click(); await new Promise(r => setTimeout(r, 1200));`);
      await shot(lang, "dock");
      await js(`document.getElementById('closeDockBtn')?.click(); await new Promise(r => setTimeout(r, 600));`);
    }
    if (want("templates")) {
      await view("document");
      await js(`document.getElementById('newNoteBtn').click(); await new Promise(r => setTimeout(r, 1800));`);
      await shot(lang, "templates");
      await js(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await new Promise(r => setTimeout(r, 600));`);
    }
    for (const v of ["gallery", "graph", "stats", "kanban", "timeline", "mindmap"]) {
      if (!want(v)) continue;
      await view(v);
      await inspector(false);
      await sleep(900);
      await shot(lang, v);
      await inspector(true);
    }
    if (want("setup")) {
      await send("Emulation.setDeviceMetricsOverride", { width: 720, height: 480, deviceScaleFactor: 2, mobile: false });
      await go(`${APP}/setup.html?readme`); // no version in the picture
      await js(`document.querySelector('[data-lang="${lang}"]')?.click(); await new Promise(r => setTimeout(r, 900));`);
      await shot(lang, "setup");
      await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: SCALE, mobile: false });
    }
  }
  cdp.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
