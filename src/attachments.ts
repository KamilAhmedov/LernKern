import { api } from "./api";

/**
 * Data URLs of attachments, newest use last. Kept under a size budget: a long session with many
 * photos would otherwise hold every picture ever shown in memory.
 */
const urlCache = new Map<string, string>();
const CACHE_BUDGET = 96 * 1024 * 1024; // characters of data URL (≈ bytes)
let cacheSize = 0;
/** Reads in flight, so the same picture shown twice at once is read from disk once */
const inFlight = new Map<string, Promise<string>>();

function remember(name: string, url: string) {
  const old = urlCache.get(name);
  if (old !== undefined) {
    cacheSize -= old.length;
    urlCache.delete(name);
  }
  if (url.length > CACHE_BUDGET / 4) return; // one huge picture would push everything else out
  urlCache.set(name, url);
  cacheSize += url.length;
  for (const [k, v] of urlCache) {
    if (cacheSize <= CACHE_BUDGET) break;
    urlCache.delete(k);
    cacheSize -= v.length;
  }
}

function recall(name: string): string | undefined {
  const url = urlCache.get(name);
  if (url === undefined) return undefined;
  urlCache.delete(name); // move to the newest end
  urlCache.set(name, url);
  return url;
}

/** Forgets every picture shown so far (locked notes' pictures must not stay in memory once locked). */
export function clearAttachmentCache() {
  urlCache.clear();
  inFlight.clear();
  cacheSize = 0;
  for (const u of objectUrls.values()) URL.revokeObjectURL?.(u);
  objectUrls.clear();
}

/**
 * Small pictures shown again and again (posters on a shelf): a short blob: URL instead of the data URL,
 * so a redraw puts a ~60 character address into the page (not 50 KB of base64 per cover), the browser
 * keeps the decoded picture, and the cover is there at once without blinking.
 */
const objectUrls = new Map<string, string>();
export function cachedObjectUrl(fileName: string): string | undefined {
  return objectUrls.get(fileName);
}
export async function attachmentObjectUrl(fileName: string): Promise<string> {
  const have = objectUrls.get(fileName);
  if (have) return have;
  const data = await resolveImageSrc(`attachment://${fileName}`);
  if (!data || typeof URL.createObjectURL !== "function") return data;
  const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(data);
  if (!m) return data;
  try {
    const raw = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: m[1] || "image/jpeg" }));
    objectUrls.set(fileName, url);
    return url;
  } catch {
    return data;
  }
}

/** For tests: how much the cache holds */
export function attachmentCacheSize(): number {
  return cacheSize;
}

/**
 * Saves an image/dataUrl to Vault/Ekler (deduplicated in Rust), caches its dataUrl in memory,
 * and returns a lightweight `attachment://<filename>` reference so .md and .json files never bloat.
 */
export async function saveImageAsRef(fileName: string, dataUrl: string): Promise<string> {
  const savedName = await api.saveAttachment(fileName, dataUrl);
  remember(savedName, dataUrl);
  return `attachment://${savedName}`;
}

/**
 * Resolves `attachment://<filename>` to a renderable data URL (cached in memory).
 * Passes through regular http/https/data URLs unchanged.
 */
export async function resolveImageSrc(src: string): Promise<string> {
  if (!src.startsWith("attachment://")) return src;
  const fname = src.slice("attachment://".length);
  const cached = recall(fname);
  if (cached) return cached;
  const running = inFlight.get(fname);
  if (running) return running;
  const job = (async () => {
    try {
      const resolved = await api.readAttachmentDataUrl(fname);
      if (resolved) {
        remember(fname, resolved);
        return resolved;
      }
    } catch {
      // Ignore missing attachment
    }
    return "";
  })();
  inFlight.set(fname, job);
  try {
    return await job;
  } finally {
    inFlight.delete(fname);
  }
}
