import showcaseNote from "../src-tauri/src/seed/gorsel-ogeler-vitrini.md?raw";
import animalHubNote from "../src-tauri/src/seed/hayvanlar/hayvanlar-alemi.md?raw";
import animalBearNote from "../src-tauri/src/seed/hayvanlar/kutup-ayisi.md?raw";
import animalOctoNote from "../src-tauri/src/seed/hayvanlar/ahtapot.md?raw";
import savanSvg from "../src-tauri/src/seed/hayvanlar/savan.svg?raw";
import bearSvg from "../src-tauri/src/seed/hayvanlar/kutup-ayisi.svg?raw";
import octoSvg from "../src-tauri/src/seed/hayvanlar/ahtapot.svg?raw";
import { invoke as rawInvoke, type InvokeArgs } from "@tauri-apps/api/core";
import { localizeError } from "./i18n/errors";
import { foldCase } from "./textFold";
import { cleanTag } from "./tags";
import { Query, readableText } from "./smartSearch";

/** Every backend call: its error message comes back in the chosen language. */
function invoke<T>(cmd: string, args?: InvokeArgs): Promise<T> {
  return rawInvoke<T>(cmd, args).catch((e: unknown) => {
    throw localizeError(e);
  });
}
import { getCurrentWindow } from "@tauri-apps/api/window";
import { flushStats, forgetTracked, knownContent, rememberContent, renameTracked, setStatsSink, trackDiff } from "./stats";
import { getLang, t } from "./i18n";

export interface NoteMeta {
  id: string;
  title: string;
  folder: string;
  category: string;
  rel_path: string;
  tags: string[];
  links: string[];
  pinned: boolean;
  updated_at: string;
  snippet: string;
  word_count: number;
  /** encrypted note (master password) */
  locked?: boolean;
  /** locked note whose real title stays readable */
  title_shown?: boolean;
  /** tags added with the "+ Tag" button: kept beside the note, not in its text (also in `tags`) */
  own_tags?: string[];
}

export interface BacklinkInfo {
  title: string;
  rel_path: string;
  snippet: string;
}

export interface NoteDetail {
  meta: NoteMeta;
  content: string;
  backlinks: BacklinkInfo[];
  suggestions: NoteMeta[];
  history_count: number;
  /** locked note while the notes are locked: no content until the password is given */
  locked_out?: boolean;
}

export interface LockStatus {
  configured: boolean;
  unlocked: boolean;
}

export interface SnapshotInfo {
  name: string;
  created_at: string;
  size_bytes: number;
}

export interface TrashItem {
  trash_name: string;
  original_rel_path: string;
  title: string;
  deleted_at: string;
  size_bytes: number;
}

export interface SearchHit {
  title: string;
  rel_path: string;
  category: string;
  /** the text around the match (or the note's start) */
  snippet: string;
  /** the note's words that matched, compared form (smartSearch.ts norm), to mark them */
  words?: string[];
  tags?: string[];
}

export interface SearchResponse {
  hits: SearchHit[];
  elapsed_ms: number;
}

export interface GraphNode {
  id: string;
  title: string;
  folder: string;
}

export interface GraphEdge {
  from: string;
  to: string;
}

export interface GlobalGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

/** A title or [[link]] target for comparing, as the backend's title_key: case ignored, the Turkish
 * way too ("İstanbul" = "istanbul", "Işık" = "ışık"; plain lower case gives "i̇" for "İ"). */
export const titleKey = (title: string) => foldCase(title.trim());
export { foldCase };

/** The knowledge graph from the note list: the same nodes and edges the backend's get_global_graph
 * builds (a [[link]] points to the first note with that title, case ignored), without reading every
 * note a second time. */
export function graphFromNotes(list: NoteMeta[]): GlobalGraph {
  const byTitle = new Map<string, string>();
  for (const n of list) {
    const k = titleKey(n.title);
    if (!byTitle.has(k)) byTitle.set(k, n.rel_path);
  }
  const edges: GraphEdge[] = [];
  for (const n of list)
    for (const l of n.links) {
      const to = byTitle.get(titleKey(l));
      if (to) edges.push({ from: n.rel_path, to });
    }
  return { nodes: list.map((n) => ({ id: n.rel_path, title: n.title, folder: n.folder })), edges };
}

export interface StorageStats {
  vault_path: string;
  notes_bytes: number;
  attachments_bytes: number;
  history_bytes: number;
  stats_bytes?: number;
  trash_bytes: number;
  backups_bytes: number;
  total_bytes: number;
  backup_count: number;
  max_backups: number;
}

export interface StatFileInfo {
  rel_path: string;
  bytes: number;
  compressed_bytes: number;
  events: number;
  first_ts: number;
  last_ts: number;
  note_exists: boolean;
}

export interface StatsStorage {
  total_bytes: number;
  compressed_bytes: number;
  events: number;
  orphan_count: number;
  orphan_bytes: number;
  files: StatFileInfo[];
}

export interface NoteUsage {
  rel_path: string;
  note_bytes: number;
  attachments_bytes: number;
  attachment_count: number;
  history_bytes: number;
  history_count: number;
  design_bytes: number;
  stats_bytes: number;
  total_bytes: number;
}

export type AttachmentStatus = "used" | "canvas" | "trash" | "history" | "orphan";

export interface AttachmentInfo {
  name: string;
  bytes: number;
  status: AttachmentStatus;
  notes: string[];
  modified: number;
}

export interface CleanupPlan {
  orphan_count: number;
  orphan_bytes: number;
  history_only_count: number;
  history_only_bytes: number;
  trash_only_count: number;
  trash_only_bytes: number;
  dead_sidecar_count: number;
  dead_sidecar_bytes: number;
  old_version_count: number;
  old_version_bytes: number;
}

export interface StorageReport {
  notes: NoteUsage[];
  attachments: AttachmentInfo[];
  plan: CleanupPlan;
  keep_versions: number;
}

export interface CleanupRequest {
  attachments: string[];
  dead_sidecars: boolean;
  old_versions: boolean;
}

/* ---- browser demo: history logs in localStorage ---- */
function getDemoStats(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem("lernkern_demo_stats") || "{}");
  } catch {
    return {};
  }
}
function setDemoStats(v: Record<string, string>) {
  localStorage.setItem("lernkern_demo_stats", JSON.stringify(v));
}

export interface BackupInfo {
  name: string;
  created_at: string;
  size_bytes: number;
}

export interface BackupResult {
  backup_name: string;
  size_bytes: number;
  elapsed_ms: number;
  stats: StorageStats;
}

export const isTauri = () =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export const winControls = {
  async minimize() {
    if (isTauri()) await getCurrentWindow().minimize();
  },
  async toggleMaximize() {
    if (isTauri()) await getCurrentWindow().toggleMaximize();
  },
  async close() {
    if (isTauri()) await getCurrentWindow().close();
  },
};

/** Sample notes installed once (also into an existing demo store), mirroring vault.rs. */
// The browser demo's sample notes and pictures. The desktop build (`tauri build` sets
// TAURI_ENV_PLATFORM, see vite.config.ts) never uses them, so they are left out of it.
const ANIMAL_NOTES: Record<string, string> = !__LK_DEMO__ ? {} : {
  "Hayvanlar/hayvanlar-alemi.md": animalHubNote,
  "Hayvanlar/kutup-ayisi.md": animalBearNote,
  "Hayvanlar/ahtapot.md": animalOctoNote,
};
const DEMO_IMAGES: Record<string, string> = !__LK_DEMO__ ? {} : {
  "lk-ornek-savan.svg": savanSvg,
  "lk-ornek-kutup-ayisi.svg": bearSvg,
  "lk-ornek-ahtapot.svg": octoSvg,
};
const DEMO_DESIGNS: Record<string, string> = !__LK_DEMO__ ? {} : {
  "Hayvanlar/hayvanlar-alemi.md": '{"cover":"sunset","icon":"","items":[],"pattern":"none"}',
  "Hayvanlar/kutup-ayisi.md": '{"cover":"aurora","icon":"","items":[],"pattern":"none"}',
  "Hayvanlar/ahtapot.md": '{"cover":"ocean","icon":"","items":[],"pattern":"dots"}',
};

const DEMO_NOTES: Record<string, string> = !__LK_DEMO__ ? {} : {
  ...ANIMAL_NOTES,
  "Projeler/gorsel-ogeler-vitrini.md": showcaseNote,
  "Ausbildung_Teknik/haftalik-calisma-plani.md": `# Haftalık Çalışma Planı & Sistem Notları

#teknik #almanya-yasam #hafta-12

Bu alan hem gündelik işlerini (ör. [[Almanya Taşınma Kontrol Listesi]]) hem de teknik ders/iş notlarını ([[Ağ Temelleri & Protokoller]]) aynı hızda yönetmek için tasarlandı.

> [!TIP]
> Editörde / yazarak başlık, tablo, kod bloğu veya bilgi kutusu ekleyebilir; sol menüden notlara sağ tıklayarak silebilir, sabitleyebilir veya yeniden adlandırabilirsin.

## Bugünün Yapılacakları
- [x] Kira sözleşmesi PDF'ini klasöre ekle ve indeksle
- [ ] Okul sunumu için zihin haritasını dışa aktar

## Örnek Veri Tablosu
| Konu | Durum | Öncelik |
| --- | --- | --- |
| Ağ Temelleri | Devam Ediyor | Yüksek |
| Anmeldung Evrakları | Hazır | Orta |

## Teknik Not Bloğu
\`\`\`ts
const verimlilik = (tamamlanan / toplam) * 100;
\`\`\`

İlgili taslak: [[Berichtsheft Hafta 12 Taslağı]]
`,
  "Gunluk_Yasam/almanya-tasinma-listesi.md": `# Almanya Taşınma Kontrol Listesi

#almanya-yasam #gorevler

Anmeldung, banka hesabı, Krankenkasse ve kira evraklarının takibi.

- [x] Pasaport ve vize fotokopileri
- [ ] Bürgeramt randevusu (Anmeldung)
- [ ] [[Haftalık Çalışma Planı & Sistem Notları]] içine kira PDF ekle
`,
  "Ausbildung_Teknik/ag-temelleri-protokoller.md": `# Ağ Temelleri & Protokoller

#teknik #berufsschule #ozet

OSI 7 katmanlı model ve TCP/IP pratik karşılaştırması. [[Haftalık Çalışma Planı & Sistem Notları]] sunumu için hazırlanıyor.

## Alt Ağ Maskesi (CIDR)
- /24 -> 254 kullanılabilir host
- /26 -> 62 kullanılabilir host
`,
  "Projeler/berichtsheft-hafta-12.md": `# Berichtsheft Hafta 12 Taslağı

#ozet #berufsschule

Bu hafta iş yerinde ağ yapılandırması ve dokümantasyon üzerine çalışıldı.
`,
};

/** File name of a title in the browser demo (Turkish letters spelled plainly, like vault.rs). */
function demoSlug(title: string): string {
  const map: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", ä: "a", ß: "ss" };
  const s = title
    .toLocaleLowerCase("tr-TR")
    .replace(/[çğıöşüäß]/g, (c) => map[c])
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "");
  return s || "not";
}

function getDemoStore(): Record<string, string> {
  const raw = localStorage.getItem("lernkern_demo_notes");
  if (raw) {
    const store: Record<string, string> = JSON.parse(raw);
    if (!localStorage.getItem("lernkern_demo_samples_animals")) {
      localStorage.setItem("lernkern_demo_samples_animals", "1");
      for (const [k, v] of Object.entries(ANIMAL_NOTES)) if (store[k] === undefined) store[k] = v;
      setDemoStore(store);
    }
    return store;
  }
  localStorage.setItem("lernkern_demo_samples_animals", "1");
  localStorage.setItem("lernkern_demo_notes", JSON.stringify(DEMO_NOTES));
  return { ...DEMO_NOTES };
}

function setDemoStore(store: Record<string, string>) {
  localStorage.setItem("lernkern_demo_notes", JSON.stringify(store));
}

/** Demo-only modification times (the backend uses the file's mtime), formatted like Rust: dd.mm.yyyy HH:MM */
function getDemoTimes(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem("lernkern_demo_times") || "{}");
  } catch {
    return {};
  }
}
function touchDemoTime(relPath: string) {
  const t = getDemoTimes();
  t[relPath] = Date.now();
  localStorage.setItem("lernkern_demo_times", JSON.stringify(t));
}
function demoTimeOf(relPath: string): string {
  const times = getDemoTimes();
  let ms = times[relPath];
  if (!ms) {
    // spread the seed notes over the last days so the timeline has something to show
    let h = 0;
    for (const ch of relPath) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    ms = Date.now() - (h % 9) * 86_400_000 - (h % 600) * 60_000;
    times[relPath] = ms;
    localStorage.setItem("lernkern_demo_times", JSON.stringify(times));
  }
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function getDemoFolders(): string[] {
  const raw = localStorage.getItem("lernkern_demo_folders");
  const base: string[] = raw ? JSON.parse(raw) : ["Ausbildung_Teknik", "Gunluk_Yasam", "Projeler"];
  for (const k of Object.keys(getDemoStore())) {
    const f = k.split("/")[0];
    if (f && !base.includes(f)) base.push(f);
  }
  return base.sort((a, b) => a.localeCompare(b, "tr"));
}

function setDemoFolders(folders: string[]) {
  localStorage.setItem("lernkern_demo_folders", JSON.stringify(Array.from(new Set(folders))));
}

/* ---- browser demo of locked notes. Same file layout as the app, but the "encryption" is only
   base64 here: the demo keeps everything in localStorage anyway. The app uses lock.rs. ---- */
const DEMO_LOCK_KEY = "lernkern_demo_lock";
const LOCK_HEADER = "<!-- lernkern:locked v1";
const LOCK_PAYLOAD = "<!-- LKENC1 ";
let demoUnlocked = false;

function demoLock(): { pw: string; rk: string } | null {
  try {
    return JSON.parse(localStorage.getItem(DEMO_LOCK_KEY) || "null");
  } catch {
    return null;
  }
}
const demoNormRk = (s: string) =>
  s.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
function demoRecoveryKey(): string {
  const alpha = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  const raw = crypto.getRandomValues(new Uint8Array(25));
  const chars = Array.from(raw, (b) => alpha[b & 31]).join("");
  return chars.match(/.{5}/g)!.join("-");
}
function demoLockHeader(text: string): { show: boolean } | null {
  const line = text.split("\n", 6).find((l) => l.trimStart().startsWith(LOCK_HEADER));
  return line ? { show: line.includes("title=show") } : null;
}
function b64Encode(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function b64Decode(s: string): string {
  const bin = atob(s);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
function demoSeal(plain: string, show: boolean): string {
  const title = (plain.match(/^#\s+(.+)$/m)?.[1] || "").trim();
  const shown = show && title ? title : t("lock.lockedNote");
  return `# ${shown}\n\n${LOCK_HEADER} title=${show ? "show" : "hide"} files=[] -->\n${LOCK_PAYLOAD}${b64Encode(plain)} -->\n`;
}
function demoOpen(text: string): string {
  const line = text.split("\n").find((l) => l.startsWith(LOCK_PAYLOAD)) || "";
  return b64Decode(line.slice(LOCK_PAYLOAD.length).replace(/-->\s*$/, "").trim());
}
/** The readable text of a demo note ("" for a locked note while locked). */
function demoPlain(raw: string): string {
  if (!demoLockHeader(raw)) return raw;
  return demoUnlocked ? demoOpen(raw) : "";
}
const demoWait = () => new Promise((r) => setTimeout(r, 250)); // the app's password check takes a moment too
const LOCKED_OUT_MSG = () => t("err.lockedClosed");

/** Whether new attachments are stored encrypted (the open note is locked). */
let encryptAttachments = false;
export function setAttachmentEncryption(on: boolean) {
  encryptAttachments = on;
}

/** Browser demo: the "+ Tag" tags by note path, like .lernkern/tags.json. */
const DEMO_TAGS_KEY = "lernkern_demo_tags";
function getDemoTags(): Record<string, string[]> {
  try {
    return JSON.parse(localStorage.getItem(DEMO_TAGS_KEY) || "{}") || {};
  } catch {
    return {};
  }
}
function setDemoTags(map: Record<string, string[]>) {
  for (const k of Object.keys(map)) if (!map[k]?.length) delete map[k];
  localStorage.setItem(DEMO_TAGS_KEY, JSON.stringify(map));
}
/** Moves the demo "+ Tag" tags along with a note (renamed, moved, folder renamed); `to` null drops them. */
function moveDemoTags(from: string, to: string | null) {
  const map = getDemoTags();
  if (!map[from]) return;
  if (to) map[to] = map[from];
  delete map[from];
  setDemoTags(map);
}

/** Both tag lists once each ("#Okul" and "#okul" are one tag), sorted. */
export function mergeTags(a: string[], b: string[]): string[] {
  const seen = new Set<string>();
  return [...a, ...b].filter((t) => !seen.has(titleKey(t)) && !!seen.add(titleKey(t))).sort();
}

function buildMeta(relPath: string, raw: string): NoteMeta {
  const meta = buildMetaOnly(relPath, raw);
  const own = getDemoTags()[relPath];
  if (!own?.length || (meta.locked && !demoUnlocked)) return meta;
  return { ...meta, own_tags: own, tags: mergeTags(meta.tags, own) };
}

function buildMetaOnly(relPath: string, raw: string): NoteMeta {
  const header = demoLockHeader(raw);
  if (!header) return buildPlainMeta(relPath, raw);
  const plain = demoUnlocked ? demoOpen(raw) : null;
  const meta = buildPlainMeta(relPath, plain ?? raw);
  return {
    ...meta,
    ...(plain === null ? { tags: [], links: [], word_count: 0 } : {}),
    snippet: "🔒 Kilitli not",
    locked: true,
    title_shown: header.show,
  };
}

function buildPlainMeta(relPath: string, content: string): NoteMeta {
  const titleMatch = content.match(/^#\s+(.+)$/m);
  const title = titleMatch ? titleMatch[1].trim() : relPath;
  // Same rules as the Rust backend: no tags from code fences, HTML attributes or hex colors
  const prose = content.replace(/```[\s\S]*?```/g, " ").replace(/<[^>]*>/g, " ");
  // word by word, marks such as "**", "(" or a full stop around a tag trimmed off
  const tags = Array.from(
    new Set(
      prose
        .split(/\s+/)
        .filter((w) => !w.endsWith(";") && !w.includes(":#"))
        .map((w) => w.replace(/^[,.;:!?)("'*_]+|[,.;:!?)("'*_]+$/g, ""))
        .filter((t) => /^#\p{L}[\p{L}\p{N}_-]*$/u.test(t))
        .filter((t) => !/^#(?=[0-9a-f]*\d)([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(t))
    )
  ).sort();
  const links = Array.from(content.matchAll(/\[\[([^\]]+)\]\]/g)).map((m) => m[1].trim());
  // like the Rust side: a note straight in the notes folder has no folder ("")
  const folder = relPath.includes("/") ? relPath.split("/")[0] : "";
  const category = folder.replace(/_/g, " ");
  return {
    id: relPath,
    title,
    folder,
    category,
    rel_path: relPath,
    tags,
    links,
    pinned: false,
    updated_at: demoTimeOf(relPath),
    snippet: content
      .replace(/^#.*$/gm, "")
      .replace(/<[^>]*>/g, " ")
      .replace(/\[\[([^\]]+)\]\]/g, "$1")
      .replace(/[*_`>#|-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 95),
    word_count: content.split(/\s+/).filter(Boolean).length,
  };
}

export const api = {
  async openUrl(url: string): Promise<void> {
    if (isTauri()) return invoke("cmd_open_url", { url });
    window.open(url, "_blank", "noopener");
  },

  async listFolders(): Promise<string[]> {
    if (isTauri()) return invoke("cmd_list_folders");
    return getDemoFolders();
  },

  async createFolder(folderName: string): Promise<string[]> {
    if (isTauri()) return invoke("cmd_create_folder", { folderName });
    const name = folderName.trim().replace(/\s+/g, "_");
    if (name) setDemoFolders([...getDemoFolders(), name]);
    return getDemoFolders();
  },

  /** Deletes a folder; every note inside goes to the trash. Returns the number of notes. */
  async deleteFolder(folder: string): Promise<number> {
    if (isTauri()) return invoke("cmd_delete_folder", { folder });
    const store = getDemoStore();
    const keys = Object.keys(store).filter((k) => k.startsWith(folder + "/"));
    keys.forEach((k) => delete store[k]);
    setDemoStore(store);
    keys.forEach((k) => moveDemoTags(k, null));
    setDemoFolders(getDemoFolders().filter((f) => f !== folder));
    return keys.length;
  },

  async renameFolder(oldName: string, newName: string): Promise<string[]> {
    if (isTauri()) return invoke("cmd_rename_folder", { oldName, newName });
    const clean = newName.trim().replace(/\s+/g, "_");
    if (!clean) throw new Error(t("err.folderName"));
    if (getDemoFolders().includes(clean)) throw new Error(t("err.folderExists"));
    const store = getDemoStore();
    const next: Record<string, string> = {};
    for (const [k, v] of Object.entries(store)) next[k.startsWith(oldName + "/") ? clean + k.slice(oldName.length) : k] = v;
    setDemoStore(next);
    for (const k of Object.keys(getDemoTags())) if (k.startsWith(oldName + "/")) moveDemoTags(k, clean + k.slice(oldName.length));
    setDemoFolders(getDemoFolders().map((f) => (f === oldName ? clean : f)));
    return getDemoFolders();
  },

  /** Moves a note to another folder and returns it under its new path. */
  async moveNote(relPath: string, targetFolder: string): Promise<NoteDetail> {
    if (isTauri()) return invoke("cmd_move_note", { relPath, targetFolder });
    const store = getDemoStore();
    const file = relPath.split("/").pop() || "not.md";
    let next = `${targetFolder}/${file}`;
    if (next !== relPath && store[next] !== undefined) next = next.replace(/.md$/, `-${Date.now() % 100000}.md`);
    if (next !== relPath) {
      store[next] = store[relPath] ?? "";
      delete store[relPath];
      setDemoStore(store);
      moveDemoTags(relPath, next);
    }
    return this.readNote(next);
  },

  async listNotes(): Promise<NoteMeta[]> {
    if (isTauri()) return invoke("cmd_list_notes");
    const store = getDemoStore();
    return Object.entries(store).map(([k, v]) => buildMeta(k, v));
  },

  async readNote(relPath: string): Promise<NoteDetail> {
    if (isTauri()) return invoke("cmd_read_note", { relPath });
    const store = getDemoStore();
    const raw = store[relPath] || "";
    const content = demoPlain(raw);
    const meta = buildMeta(relPath, raw);
    const backlinks = Object.entries(store)
      .filter(([k, v]) => k !== relPath && [...v.matchAll(/\[\[([^\]]+)\]\]/g)].some((m) => titleKey(m[1]) === titleKey(meta.title)))
      .map(([k, v]) => {
        const m = buildMeta(k, v);
        return { title: m.title, rel_path: k, snippet: m.snippet };
      });
    const locked_out = !!demoLockHeader(raw) && !demoUnlocked;
    return { meta, content, backlinks, suggestions: [], history_count: 1, locked_out };
  },

  async saveNote(relPath: string, content: string): Promise<NoteDetail> {
    if (isTauri()) return invoke("cmd_save_note", { relPath, content });
    const store = getDemoStore();
    const prev = store[relPath];
    const header = prev ? demoLockHeader(prev) : null;
    if (header && !demoUnlocked) throw LOCKED_OUT_MSG();
    store[relPath] = header ? demoSeal(content, header.show) : content;
    setDemoStore(store);
    touchDemoTime(relPath);
    return this.readNote(relPath);
  },

  async createNote(categoryDir: string, title: string, template?: string): Promise<NoteDetail> {
    if (isTauri()) return invoke("cmd_create_note", { categoryDir, title, template });
    const slug = demoSlug(title) || "yeni-not";
    let relPath = `${categoryDir}/${slug}.md`;
    if (getDemoStore()[relPath] !== undefined) {
      if (!template) return this.readNote(relPath);
      relPath = `${categoryDir}/${slug}-${Date.now().toString(36)}.md`;
    }
    return this.saveNote(relPath, `# ${title}\n\n`);
  },

  /** Today's daily note; a new one gets `body` (built by dailyNote.ts), or a short page without it. */
  async openDailyNote(body?: string): Promise<NoteDetail> {
    if (isTauri()) return invoke("cmd_open_daily_note", { lang: getLang(), body: body ?? null });
    const n = new Date(); // local date (toISOString would give the UTC day, a day off around midnight)
    const p = (x: number) => String(x).padStart(2, "0");
    const rel = `Gunluk_Yasam/${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())}.md`;
    if (getDemoStore()[rel] !== undefined) return this.readNote(rel);
    return this.saveNote(rel, body || `# ${t("err.dailyTitle", { d: `${p(n.getDate())}.${p(n.getMonth() + 1)}.${n.getFullYear()}` })}\n\n`);
  },

  async renameNote(relPath: string, newTitle: string): Promise<NoteDetail> {
    if (isTauri()) return invoke("cmd_rename_note", { relPath, newTitle });
    // like vault.rs: a new file name from the title, and [[links]] to the old title follow
    const store = getDemoStore();
    const title = newTitle.replace(/[\r\n]+/g, " ").trim().replace(/^#+/, "").trim();
    if (!title) throw new Error("Başlık boş olamaz");
    const old = store[relPath] || "";
    const oldTitle = buildMeta(relPath, old).title;
    const dir = relPath.includes("/") ? relPath.slice(0, relPath.lastIndexOf("/") + 1) : "";
    const slug = demoSlug(title);
    let next = `${dir}${slug}.md`;
    for (let n = 2; next !== relPath && store[next] !== undefined; n++) next = `${dir}${slug}-${n}.md`;
    const body = /^#\s+.+$/m.test(old) ? old.replace(/^#\s+.+$/m, `# ${title}`) : `# ${title}\n${old}`;
    delete store[relPath];
    store[next] = body;
    if (oldTitle.trim().toLowerCase() !== title.toLowerCase() || oldTitle !== title) {
      const low = titleKey(oldTitle);
      for (const k of Object.keys(store)) {
        store[k] = store[k].replace(/\[\[([^\]]+)\]\]/g, (all, target: string) => (titleKey(target) === low ? `[[${title}]]` : all));
      }
    }
    setDemoStore(store);
    const design = localStorage.getItem(`lernkern_design_${relPath}`);
    if (next !== relPath && design !== null) {
      localStorage.setItem(`lernkern_design_${next}`, design);
      localStorage.removeItem(`lernkern_design_${relPath}`);
    }
    if (next !== relPath) moveDemoTags(relPath, next);
    return this.readNote(next);
  },

  async duplicateNote(relPath: string): Promise<NoteDetail> {
    if (isTauri()) return invoke("cmd_duplicate_note", { relPath, suffix: t("noteMenu.copySuffix") });
    const d = await this.readNote(relPath);
    const title = `${d.meta.title} (${t("noteMenu.copySuffix")})`;
    const made = await this.createNote(d.meta.folder, title);
    // like vault.rs: the copy has the text, with the new title in its heading
    const copy = await this.saveNote(made.meta.rel_path, d.content.replace(`# ${d.meta.title}`, `# ${title}`));
    return d.meta.own_tags?.length ? this.setNoteTags(copy.meta.rel_path, d.meta.own_tags) : copy;
  },

  /** Sets the tags kept beside a note (the "+ Tag" button); its text is not changed. */
  async setNoteTags(relPath: string, tags: string[]): Promise<NoteDetail> {
    if (isTauri()) return invoke("cmd_set_note_tags", { relPath, tags });
    const map = getDemoTags();
    map[relPath] = mergeTags([], tags.map((x) => cleanTag(x)).filter((x): x is string => !!x));
    setDemoTags(map);
    return this.readNote(relPath);
  },

  async togglePinNote(relPath: string): Promise<boolean> {
    if (isTauri()) return invoke("cmd_toggle_pin_note", { relPath });
    return true;
  },

  async trashNote(relPath: string): Promise<void> {
    if (isTauri()) return invoke("cmd_trash_note", { relPath });
    const store = getDemoStore();
    delete store[relPath];
    setDemoStore(store);
    moveDemoTags(relPath, null);
  },

  async listTrash(): Promise<TrashItem[]> {
    if (isTauri()) return invoke("cmd_list_trash");
    return [];
  },

  async restoreFromTrash(trashName: string): Promise<NoteDetail> {
    return invoke("cmd_restore_from_trash", { trashName });
  },

  async deleteTrashPermanently(trashName: string): Promise<void> {
    if (isTauri()) return invoke("cmd_delete_trash_permanently", { trashName });
  },

  /**
   * Prints the page (laid out for print) into a PDF the user picks a place for.
   * Returns the saved path, or null when the save dialog was cancelled.
   */
  async exportPdf(title: string, scale: number): Promise<string | null> {
    if (isTauri()) return invoke("cmd_export_pdf", { title, scale });
    window.print(); // browser demo: the browser's own "Save as PDF"
    return null;
  },

  /** Attachments only these trash items (all when left out) still use: left over once they are deleted. */
  async trashAttachments(trashNames?: string[]): Promise<{ names: string[]; bytes: number }> {
    if (isTauri()) return invoke("cmd_trash_attachments", { trashNames: trashNames ?? null });
    return { names: [], bytes: 0 };
  },

  async emptyTrash(): Promise<void> {
    if (isTauri()) return invoke("cmd_empty_trash");
  },

  async listHistory(relPath: string): Promise<SnapshotInfo[]> {
    if (isTauri()) return invoke("cmd_list_note_history", { relPath });
    return [{ name: "demo.md", created_at: t("studio.justNow"), size_bytes: 512 }];
  },

  async restoreVersion(relPath: string, snapshotName: string): Promise<NoteDetail> {
    if (isTauri()) return invoke("cmd_restore_note_version", { relPath, snapshotName });
    return this.readNote(relPath);
  },

  async saveAttachment(fileName: string, base64Data: string): Promise<string> {
    if (isTauri()) return invoke("cmd_save_attachment", { fileName, base64Data, encrypt: encryptAttachments });
    // Browser demo: keep small attachments in localStorage so images survive a reload
    try {
      if (base64Data.length < 1_500_000) localStorage.setItem(`lernkern_demo_att_${fileName}`, base64Data);
    } catch {
      /* quota: in-memory cache only */
    }
    return fileName;
  },

  async readAttachmentDataUrl(fileName: string): Promise<string> {
    if (isTauri()) return invoke("cmd_read_attachment_data_url", { fileName });
    const svg = DEMO_IMAGES[fileName];
    if (svg) return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    return localStorage.getItem(`lernkern_demo_att_${fileName}`) || "";
  },

  /** HTTPS GET through the app (known hosts only, see web.rs): text, or an image as a data URL. */
  async webGet(url: string, binary = false): Promise<string> {
    if (isTauri()) return invoke("cmd_web_get", { url, binary });
    const r = await fetch(url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    if (!binary) return r.text();
    const blob = await r.blob();
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(String(fr.result));
      fr.onerror = () => rej(fr.error);
      fr.readAsDataURL(blob);
    });
  },

  async openAttachment(fileName: string): Promise<void> {
    if (isTauri()) return invoke("cmd_open_attachment", { fileName });
  },

  async getGlobalGraph(): Promise<GlobalGraph> {
    if (isTauri()) return invoke("cmd_get_global_graph");
    return graphFromNotes(await this.listNotes());
  },

  async readCanvas(): Promise<string> {
    if (isTauri()) return invoke("cmd_read_canvas");
    return localStorage.getItem("lernkern_canvas") || '{"items":[],"edges":[],"strokes":[]}';
  },

  async saveCanvas(json: string): Promise<void> {
    if (isTauri()) return invoke("cmd_save_canvas", { json });
    localStorage.setItem("lernkern_canvas", json);
  },

  async readNoteDesign(relPath: string): Promise<string> {
    if (isTauri()) return invoke("cmd_read_note_design", { relPath });
    return localStorage.getItem(`lernkern_design_${relPath}`) || DEMO_DESIGNS[relPath] || '{"cover":"none","icon":"","items":[]}';
  },

  async saveNoteDesign(relPath: string, json: string): Promise<void> {
    if (isTauri()) return invoke("cmd_save_note_design", { relPath, json });
    localStorage.setItem(`lernkern_design_${relPath}`, json);
  },

  async searchNotes(query: string): Promise<SearchResponse> {
    if (isTauri()) return invoke("cmd_search_notes", { query });
    // the same rules as the desktop app (search.rs)
    const q = new Query(query);
    const scored: { score: number; hit: SearchHit }[] = [];
    for (const [k, v] of Object.entries(getDemoStore())) {
      const meta = buildMeta(k, v);
      const hit = (snippet: string, words: string[]): SearchHit => ({
        title: meta.title, rel_path: meta.rel_path, category: meta.category, snippet, words, tags: meta.tags,
      });
      if (q.isEmpty()) {
        scored.push({ score: 0, hit: hit(meta.snippet, []) });
        continue;
      }
      const found = q.find({ title: meta.title, tags: meta.tags, folder: meta.folder, text: readableText(demoPlain(v)) });
      if (found) scored.push({ score: found.score, hit: hit(found.snippet && !meta.locked ? found.snippet : meta.snippet, found.words) });
    }
    scored.sort((a, b) => b.score - a.score);
    return { hits: scored.map((x) => x.hit), elapsed_ms: 0.25 };
  },

  async getStorageStats(): Promise<StorageStats> {
    if (isTauri()) return invoke("cmd_get_storage_stats");
    return {
      vault_path: "C:\\Users\\Sen\\Documents\\LernKern_Vault",
      notes_bytes: 18400,
      attachments_bytes: 64200,
      history_bytes: 4200,
      trash_bytes: 0,
      backups_bytes: 12800,
      total_bytes: 99600,
      backup_count: 2,
      max_backups: 5,
    };
  },

  async createBackup(): Promise<BackupResult> {
    if (isTauri()) return invoke("cmd_create_backup");
    return {
      backup_name: "lernkern-backup-demo.tar.zst",
      size_bytes: 12800,
      elapsed_ms: 8.4,
      stats: await this.getStorageStats(),
    };
  },

  async listBackups(): Promise<BackupInfo[]> {
    if (isTauri()) return invoke("cmd_list_backups");
    return [];
  },

  async restoreBackup(backupName: string): Promise<void> {
    if (isTauri()) return invoke("cmd_restore_backup", { backupName });
  },

  async cleanupStorage(): Promise<number> {
    if (isTauri()) return invoke("cmd_cleanup_storage");
    return 4096;
  },

  async openVaultFolder(): Promise<void> {
    if (isTauri()) return invoke("cmd_open_vault_folder");
  },

  async appendStatEvents(relPath: string, lines: string): Promise<number> {
    if (isTauri()) return invoke("cmd_append_stat_events", { relPath, lines });
    const st = getDemoStats();
    st[relPath] = (st[relPath] || "") + lines + "\n";
    setDemoStats(st);
    return lines.split("\n").length;
  },

  async readStatEvents(relPath: string): Promise<string> {
    if (isTauri()) return invoke("cmd_read_stat_events", { relPath });
    return getDemoStats()[relPath] || "";
  },

  async getStatsStorage(): Promise<StatsStorage> {
    if (isTauri()) return invoke("cmd_stats_storage");
    const notes = getDemoStore();
    const files: StatFileInfo[] = Object.entries(getDemoStats()).map(([rel, text]) => {
      const lines = text.split("\n").filter(Boolean);
      const ts = lines.map((l) => { try { return JSON.parse(l).t as number; } catch { return 0; } }).filter(Boolean);
      const bytes = new Blob([text]).size;
      return { rel_path: rel, bytes, compressed_bytes: Math.ceil(bytes * 0.22), events: lines.length, first_ts: ts.length ? Math.min(...ts) : 0, last_ts: ts.length ? Math.max(...ts) : 0, note_exists: notes[rel] !== undefined };
    });
    files.sort((a, b) => b.bytes - a.bytes);
    const orphans = files.filter((f) => !f.note_exists);
    return {
      total_bytes: files.reduce((s, f) => s + f.bytes, 0),
      compressed_bytes: files.reduce((s, f) => s + f.compressed_bytes, 0),
      events: files.reduce((s, f) => s + f.events, 0),
      orphan_count: orphans.length,
      orphan_bytes: orphans.reduce((s, f) => s + f.bytes, 0),
      files,
    };
  },

  async deleteStatLog(relPath: string): Promise<void> {
    if (isTauri()) return invoke("cmd_delete_stat_log", { relPath });
    const st = getDemoStats();
    delete st[relPath];
    setDemoStats(st);
  },

  async cleanOrphanStats(): Promise<number> {
    if (isTauri()) return invoke("cmd_clean_orphan_stats");
    const st = getDemoStats();
    const notes = getDemoStore();
    let freed = 0;
    for (const k of Object.keys(st)) if (notes[k] === undefined) { freed += new Blob([st[k]]).size; delete st[k]; }
    setDemoStats(st);
    return freed;
  },

  /** What every note and attachment takes, and what can be cleaned safely. */
  async storageReport(): Promise<StorageReport> {
    if (isTauri()) return invoke("cmd_storage_report");
    const store = getDemoStore();
    const stats = getDemoStats();
    const canvas = localStorage.getItem("lernkern_canvas") || "";
    const atts = Object.keys(localStorage)
      .filter((k) => k.startsWith("lernkern_demo_att_"))
      .map((k) => ({ name: k.slice("lernkern_demo_att_".length), bytes: Math.round((localStorage.getItem(k) || "").length * 0.75) }));
    const textOf = (rel: string) => (store[rel] || "") + (localStorage.getItem(`lernkern_design_${rel}`) || "");
    const attachments: AttachmentInfo[] = atts
      .map((a) => {
        const notes = Object.keys(store).filter((rel) => textOf(rel).includes(a.name));
        const status: AttachmentStatus = notes.length ? "used" : canvas.includes(a.name) ? "canvas" : "orphan";
        return { ...a, status, notes, modified: 0 };
      })
      .sort((p, q) => q.bytes - p.bytes);
    const notes: NoteUsage[] = Object.keys(store)
      .map((rel) => {
        const used = atts.filter((a) => textOf(rel).includes(a.name));
        const note_bytes = new Blob([store[rel]]).size;
        const attachments_bytes = used.reduce((s, a) => s + a.bytes, 0);
        const design_bytes = (localStorage.getItem(`lernkern_design_${rel}`) || "").length;
        const stats_bytes = (stats[rel] || "").length;
        return { rel_path: rel, note_bytes, attachments_bytes, attachment_count: used.length, history_bytes: 0, history_count: 0, design_bytes, stats_bytes, total_bytes: note_bytes + attachments_bytes + design_bytes + stats_bytes };
      })
      .sort((p, q) => q.total_bytes - p.total_bytes);
    const orphans = attachments.filter((a) => a.status === "orphan");
    return {
      notes,
      attachments,
      keep_versions: 3,
      plan: {
        orphan_count: orphans.length,
        orphan_bytes: orphans.reduce((s, a) => s + a.bytes, 0),
        history_only_count: 0,
        history_only_bytes: 0,
        trash_only_count: 0,
        trash_only_bytes: 0,
        dead_sidecar_count: 0,
        dead_sidecar_bytes: 0,
        old_version_count: 0,
        old_version_bytes: 0,
      },
    };
  },

  /** Deletes the picked leftovers; attachments a note still uses are always kept. */
  async cleanupStorageSelected(request: CleanupRequest): Promise<number> {
    if (isTauri()) return invoke("cmd_cleanup_storage_selected", { request });
    const report = await this.storageReport();
    let freed = 0;
    for (const a of report.attachments) {
      if (!request.attachments.includes(a.name) || a.status === "used" || a.status === "canvas") continue;
      localStorage.removeItem(`lernkern_demo_att_${a.name}`);
      freed += a.bytes;
    }
    return freed;
  },

  /* ---- locked notes ---- */

  async lockStatus(): Promise<LockStatus> {
    if (isTauri()) return invoke("cmd_lock_status");
    return { configured: !!demoLock(), unlocked: demoUnlocked };
  },

  /** Sets the master password; returns the recovery key (shown once). */
  async lockSetup(password: string): Promise<string> {
    if (isTauri()) return invoke("cmd_lock_setup", { password });
    await demoWait();
    if (demoLock()) throw t("err.pwExists");
    if ([...password].length < 6) throw t("err.pwShort");
    const rk = demoRecoveryKey();
    localStorage.setItem(DEMO_LOCK_KEY, JSON.stringify({ pw: password, rk: demoNormRk(rk) }));
    demoUnlocked = true;
    return rk;
  },

  async unlock(password: string): Promise<void> {
    if (isTauri()) return invoke("cmd_unlock", { password });
    await demoWait();
    const l = demoLock();
    if (!l) throw t("err.pwNotSet");
    if (l.pw !== password) throw t("err.pwWrong");
    demoUnlocked = true;
  },

  /** Forgotten password: the recovery key sets a new one (and unlocks). */
  async recoverLock(recoveryKey: string, newPassword: string): Promise<void> {
    if (isTauri()) return invoke("cmd_recover_lock", { recoveryKey, newPassword });
    await demoWait();
    if ([...newPassword].length < 6) throw t("err.pwShort");
    const l = demoLock();
    if (!l) throw t("err.pwNotSet");
    if (l.rk !== demoNormRk(recoveryKey)) throw t("err.rkWrong");
    localStorage.setItem(DEMO_LOCK_KEY, JSON.stringify({ ...l, pw: newPassword }));
    demoUnlocked = true;
  },

  async changeLockPassword(oldPassword: string, newPassword: string): Promise<void> {
    if (isTauri()) return invoke("cmd_change_lock_password", { oldPassword, newPassword });
    await demoWait();
    if ([...newPassword].length < 6) throw t("err.pwShort");
    const l = demoLock();
    if (!l) throw t("err.pwNotSet");
    if (l.pw !== oldPassword) throw t("err.pwCurWrong");
    localStorage.setItem(DEMO_LOCK_KEY, JSON.stringify({ ...l, pw: newPassword }));
  },

  /** Forgets the key: locked notes need the password again. */
  async lockNow(): Promise<void> {
    if (isTauri()) return invoke("cmd_lock_now");
    demoUnlocked = false;
  },

  /** Locks a note, or changes whether a locked note's title stays readable. */
  async lockNote(relPath: string, showTitle: boolean): Promise<NoteDetail> {
    if (isTauri()) return invoke("cmd_lock_note", { relPath, showTitle });
    if (!demoUnlocked) throw t("err.unlockFirst");
    const store = getDemoStore();
    const plain = demoPlain(store[relPath] || "");
    store[relPath] = demoSeal(plain, showTitle);
    setDemoStore(store);
    return this.readNote(relPath);
  },

  /** Removes a note's lock: it is stored readable again. */
  async unlockNote(relPath: string): Promise<NoteDetail> {
    if (isTauri()) return invoke("cmd_unlock_note", { relPath });
    if (!demoUnlocked) throw LOCKED_OUT_MSG();
    const store = getDemoStore();
    store[relPath] = demoPlain(store[relPath] || "");
    setDemoStore(store);
    return this.readNote(relPath);
  },

  async readPrefs(): Promise<string> {
    if (isTauri()) return invoke("cmd_read_prefs");
    return localStorage.getItem("lernkern_prefs") || "{}";
  },

  async savePrefs(json: string): Promise<void> {
    if (isTauri()) return invoke("cmd_save_prefs", { json });
    localStorage.setItem("lernkern_prefs", json);
  },
};

/* ---- history log: every save is compared with the previous content ---- */
{
  const raw = { read: api.readNote, save: api.saveNote, move: api.moveNote, rename: api.renameNote, trash: api.trashNote };
  api.readNote = async function (relPath: string) {
    const d = await raw.read.call(api, relPath);
    rememberContent(relPath, d.content);
    return d;
  };
  api.saveNote = async function (relPath: string, content: string) {
    const prev = knownContent(relPath);
    const now = new Date();
    // claim the new content before the write: a save that starts meanwhile compares with this one
    rememberContent(relPath, content);
    let d: NoteDetail;
    try {
      d = await raw.save.call(api, relPath, content);
    } catch (err) {
      if (prev !== undefined && knownContent(relPath) === content) rememberContent(relPath, prev);
      throw err;
    }
    // a locked note's history log would give its text away: none is kept
    if (!d.meta.locked) trackDiff(relPath, prev, content, now);
    if (knownContent(relPath) === content) rememberContent(relPath, d.content);
    return d;
  };
  api.moveNote = async function (relPath: string, targetFolder: string) {
    await flushStats(relPath);
    const d = await raw.move.call(api, relPath, targetFolder);
    if (d.meta.rel_path !== relPath) {
      renameTracked(relPath, d.meta.rel_path);
      if (!isTauri()) {
        const st = getDemoStats();
        if (st[relPath] !== undefined) {
          st[d.meta.rel_path] = st[relPath];
          delete st[relPath];
          setDemoStats(st);
        }
      }
    }
    return d;
  };
  api.renameNote = async function (relPath: string, newTitle: string) {
    await flushStats(relPath);
    const d = await raw.rename.call(api, relPath, newTitle);
    if (d.meta.rel_path !== relPath) renameTracked(relPath, d.meta.rel_path);
    return d;
  };
  api.trashNote = async function (relPath: string) {
    await flushStats(relPath);
    await raw.trash.call(api, relPath);
    forgetTracked(relPath);
  };
  // folder operations move or trash many notes: write pending history first
  const rawFolder = { rename: api.renameFolder, del: api.deleteFolder };
  api.renameFolder = async function (oldName: string, newName: string) {
    await flushStats();
    return rawFolder.rename.call(api, oldName, newName);
  };
  api.deleteFolder = async function (folder: string) {
    await flushStats();
    return rawFolder.del.call(api, folder);
  };
  setStatsSink((rel, lines) => api.appendStatEvents(rel, lines));
}
