/* ============================================================================
 * Language layer (i18n). Turkish (locales/tr.ts) is the source: every key is
 * defined there, and the other languages (en, de, az) fill in what they have.
 * A key a language does not have yet falls back to Turkish, so a half-done
 * translation never shows empty text or raw keys.
 *
 *   import { t, tn, fmtDate } from "./i18n";
 *   t("common.save")                       → "Kaydet" / "Save" / …
 *   t("media.count", { n: 3 })             → "{n}" filled in
 *   tn("common.notes", 5)                  → "5 not" / "5 notes" (plural forms)
 *   fmtDate(new Date(), { dateStyle: "long" }) → in the chosen language
 *
 * Keys are typed: a wrong key is a TypeScript error, and a translation file
 * cannot contain a key that Turkish does not have.
 *
 * Only Turkish is bundled up front; the other dictionaries are loaded when
 * that language is chosen (separate small files in the build).
 * See docs/dil-altyapisi.md for the workflow.
 * ============================================================================ */
import tr, { type Dict } from "./locales/tr";

export type Lang = "tr" | "en" | "de" | "az";
export interface LangInfo {
  code: Lang;
  /** the language's own name: the picker shows "Deutsch" in every language */
  name: string;
  /** BCP 47 locale for Intl (dates, numbers, sorting) */
  locale: string;
}
export const LANGS: LangInfo[] = [
  { code: "tr", name: "Türkçe", locale: "tr-TR" },
  { code: "en", name: "English", locale: "en-GB" },
  { code: "de", name: "Deutsch", locale: "de-DE" },
  { code: "az", name: "Azərbaycanca", locale: "az-Latn-AZ" },
];
export const DEFAULT_LANG: Lang = "tr";
/** languages offered in the title bar picker; the others join once their pages are translated */
export const PICKER_LANGS: Lang[] = ["tr", "de", "en", "az"];
const STORAGE_KEY = "lernkern_lang";

/* ---------- types ---------- */
export interface PluralForms {
  zero?: string;
  one?: string;
  two?: string;
  few?: string;
  many?: string;
  other: string;
}
type Leaf = string | PluralForms;
type IsLeaf<T> = T extends string ? true : T extends { other: string } ? true : false;
/** "common.save" | "settings.language" | … built from the Turkish dictionary */
export type TKey<T = Dict, P extends string = ""> = {
  [K in keyof T & string]: IsLeaf<T[K]> extends true ? `${P}${K}` : TKey<T[K], `${P}${K}.`>;
}[keyof T & string];
/** keys whose value has plural forms (for tn) */
export type TPluralKey<T = Dict, P extends string = ""> = {
  [K in keyof T & string]: T[K] extends { other: string } ? `${P}${K}` : T[K] extends string ? never : TPluralKey<T[K], `${P}${K}.`>;
}[keyof T & string];
/** what a translation file may contain: any part of the Turkish shape */
export type LocaleDict = DeepPartial<Dict>;
type DeepPartial<T> = { [K in keyof T]?: T[K] extends string ? string : T[K] extends { other: string } ? Partial<PluralForms> & { other: string } : DeepPartial<T[K]> };
export type TParams = Record<string, string | number>;

/* ---------- state ---------- */
let current: Lang = DEFAULT_LANG;
let dict: LocaleDict = tr;
const cache: Partial<Record<Lang, LocaleDict>> = { tr };
const listeners = new Set<(lang: Lang) => void>();

const loaders: Record<Exclude<Lang, "tr">, () => Promise<{ default: LocaleDict }>> = {
  en: () => import("./locales/en"),
  de: () => import("./locales/de"),
  az: () => import("./locales/az"),
};

export function isLang(v: unknown): v is Lang {
  return LANGS.some((l) => l.code === v);
}
export function getLang(): Lang {
  return current;
}
/** Intl locale of the chosen language ("tr-TR", "de-DE" …) */
export function locale(): string {
  return LANGS.find((l) => l.code === current)?.locale || "tr-TR";
}

async function loadDict(lang: Lang): Promise<LocaleDict> {
  if (cache[lang]) return cache[lang]!;
  const mod = await loaders[lang as Exclude<Lang, "tr">]();
  cache[lang] = mod.default;
  return mod.default;
}

/**
 * Switches the language: loads its dictionary, sets <html lang>, remembers the
 * choice and tells the listeners (who redraw). A failed load keeps the current one.
 */
export async function setLang(lang: Lang, opts: { remember?: boolean } = {}): Promise<void> {
  if (!isLang(lang)) return;
  try {
    dict = await loadDict(lang);
  } catch {
    return;
  }
  const changed = lang !== current;
  current = lang;
  if (typeof document !== "undefined") document.documentElement.lang = lang;
  if (opts.remember !== false) {
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      /* ignore */
    }
  }
  if (changed) listeners.forEach((fn) => fn(lang));
}

/**
 * Called once at start-up with the language from the preferences file;
 * without one the last choice in this browser profile, else Turkish.
 */
export async function initI18n(saved?: unknown): Promise<void> {
  let lang: Lang = DEFAULT_LANG;
  if (isLang(saved)) lang = saved;
  else {
    try {
      const ls = localStorage.getItem(STORAGE_KEY);
      if (isLang(ls)) lang = ls;
    } catch {
      /* ignore */
    }
  }
  await setLang(lang, { remember: isLang(saved) });
}

/** Adds or extends a dictionary at run time (tests; later perhaps user-made translations). */
export function addDict(lang: Lang, d: LocaleDict): void {
  cache[lang] = d;
  if (lang === current) dict = d;
}

/** Runs fn after every language change; returns the unsubscribe function. */
export function onLangChange(fn: (lang: Lang) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/* ---------- lookup ---------- */
function lookup(d: unknown, key: string): Leaf | undefined {
  let v: unknown = d;
  for (const part of key.split(".")) {
    if (!v || typeof v !== "object") return undefined;
    v = (v as Record<string, unknown>)[part];
  }
  if (typeof v === "string") return v;
  if (v && typeof v === "object" && typeof (v as PluralForms).other === "string") return v as PluralForms;
  return undefined;
}
const warned = new Set<string>();
function resolve(key: string): Leaf {
  const v = lookup(dict, key) ?? lookup(tr, key);
  if (v !== undefined) return v;
  if (!warned.has(key)) {
    warned.add(key);
    console.warn(`[i18n] missing key: ${key}`);
  }
  return key;
}
function fill(s: string, params?: TParams): string {
  if (!params) return s;
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m));
}

/**
 * Text for a key in the chosen language. Parameters fill {name} placeholders.
 * The result is plain text: escape user content (escapeHtml) before putting
 * it into innerHTML templates, as with any other text.
 */
export function t(key: TKey, params?: TParams): string {
  const v = resolve(key);
  return fill(typeof v === "string" ? v : v.other, params);
}

const plurals = new Map<string, Intl.PluralRules>();
/** Text with plural forms: picks one/other… by the count's grammar in the chosen language. {n} is the count. */
export function tn(key: TPluralKey, count: number, params?: TParams): string {
  const v = resolve(key);
  const all = { n: fmtNumber(count), ...params };
  if (typeof v === "string") return fill(v, all);
  const loc = locale();
  let rules = plurals.get(loc);
  if (!rules) {
    try {
      rules = new Intl.PluralRules(loc);
    } catch {
      rules = new Intl.PluralRules("tr");
    }
    plurals.set(loc, rules);
  }
  const form = rules.select(count) as keyof PluralForms;
  return fill(v[form] ?? v.other, all);
}

/* ---------- formatting in the chosen language ---------- */
/* WebView2/Chromium ships no Azerbaijani date or number data: "az" formats as "2026 M12 16" and
 * "1,234.5". Then the Turkish patterns are used (same order, "1.234,5") with Azerbaijani names. */
const OWN_NAMES: Partial<Record<Lang, { probe: string; mLong: string[]; mShort: string[]; dLong: string[]; dShort: string[]; am: string; pm: string }>> = {
  az: {
    probe: "yanvar",
    mLong: ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avqust", "sentyabr", "oktyabr", "noyabr", "dekabr"],
    mShort: ["yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avq", "sen", "okt", "noy", "dek"],
    dLong: ["bazar", "bazar ertəsi", "çərşənbə axşamı", "çərşənbə", "cümə axşamı", "cümə", "şənbə"],
    dShort: ["B.", "B.e.", "Ç.a.", "Ç.", "C.a.", "C.", "Ş."],
    am: "AM",
    pm: "PM",
  },
};
const nativeData = new Map<string, boolean>();
let forceOwn = false;
/** Tests: act as if the runtime had no data for languages with their own names (like WebView2). */
export function _forceOwnNames(on: boolean): void {
  forceOwn = on;
}
/** The names to put into Turkish patterns, when the runtime cannot format the chosen language. */
function ownNames() {
  const own = OWN_NAMES[current];
  if (!own) return null;
  if (forceOwn) return own;
  const loc = locale();
  let ok = nativeData.get(loc);
  if (ok === undefined) {
    try {
      ok = new Intl.DateTimeFormat(loc, { month: "long" }).format(new Date(2026, 0, 15)).toLocaleLowerCase(loc) === own.probe;
    } catch {
      ok = false;
    }
    nativeData.set(loc, ok);
  }
  return ok ? null : own;
}
/** Locale for Intl: the chosen one, or Turkish when the runtime lacks its data. */
const intlLocale = () => (ownNames() ? "tr-TR" : locale());

type Part = { type: string; value: string; source?: string };
/** Turkish date parts with the names of the chosen language. */
function ownParts(parts: Part[], d: Date[], opts: Intl.DateTimeFormatOptions | undefined): string {
  const own = ownNames()!;
  const text = parts
    .map((p, k) => {
      // "16 dekabr, çərşənbə": Azerbaijani puts a comma before a trailing weekday
      if (p.type === "literal" && p.value.trim() === "" && parts[k + 1]?.type === "weekday" && k > 0) return ", ";
      const date = d[p.source === "endRange" ? 1 : 0] || d[0];
      if (p.type === "month" && !/^\d+$/.test(p.value)) {
        const m = date.getMonth();
        return opts?.month === "short" ? own.mShort[m] : opts?.month === "narrow" ? own.mLong[m][0].toLocaleUpperCase("tr") : own.mLong[m];
      }
      if (p.type === "weekday") {
        const w = date.getDay();
        return opts?.weekday === "long" ? own.dLong[w] : opts?.weekday === "narrow" ? own.dShort[w][0] : own.dShort[w];
      }
      if (p.type === "dayPeriod") return date.getHours() < 12 ? own.am : own.pm;
      return p.value;
    })
    .join("");
  const i = text.search(/\S/);
  // a name at the very start is written with a capital (calendar heads, "Çərşənbə, 16 dekabr")
  return i >= 0 ? text.slice(0, i) + text.charAt(i).toLocaleUpperCase("tr") + text.slice(i + 1) : text;
}

export function fmtNumber(n: number, opts?: Intl.NumberFormatOptions): string {
  try {
    return n.toLocaleString(intlLocale(), opts);
  } catch {
    return String(n);
  }
}
export function fmtDate(d: Date | number, opts?: Intl.DateTimeFormatOptions): string {
  try {
    const f = new Intl.DateTimeFormat(intlLocale(), opts);
    return ownNames() ? ownParts(f.formatToParts(d), [new Date(d)], opts) : f.format(d);
  } catch {
    return new Date(d).toLocaleDateString("tr-TR", opts);
  }
}
/** A date range in the chosen language ("7–13 Aralık" / "7.–13. Dezember") */
export function fmtDateRange(a: Date, b: Date, opts?: Intl.DateTimeFormatOptions): string {
  try {
    const f = new Intl.DateTimeFormat(intlLocale(), opts) as Intl.DateTimeFormat & {
      formatRange?: (x: Date, y: Date) => string;
      formatRangeToParts?: (x: Date, y: Date) => Part[];
    };
    if (ownNames()) return f.formatRangeToParts ? ownParts(f.formatRangeToParts(a, b), [a, b], opts) : `${fmtDate(a, opts)} – ${fmtDate(b, opts)}`;
    if (f.formatRange) return f.formatRange(a, b);
    return `${f.format(a)} – ${f.format(b)}`;
  } catch {
    return `${fmtDate(a, opts)} – ${fmtDate(b, opts)}`;
  }
}
/** Short weekday name, Monday = 0 ("Pzt" / "Mo."); 5 Jan 2026 was a Monday */
export function weekdayShort(i: number): string {
  return fmtDate(new Date(2026, 0, 5 + (((i % 7) + 7) % 7), 12), { weekday: "short" });
}
/** Short month name, January = 0 ("Oca" / "Jan.") */
export function monthShort(m: number): string {
  return fmtDate(new Date(2026, ((m % 12) + 12) % 12, 15, 12), { month: "short" });
}
/** Locale-aware comparison for sorting names */
export function compareText(a: string, b: string): number {
  return a.localeCompare(b, intlLocale());
}

/* ---------- tools for tests and the coverage report ---------- */
/** every key of the Turkish dictionary, e.g. ["lang.tr", "common.save", …] */
export function allKeys(d: unknown = tr, prefix = ""): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(d as Record<string, unknown>)) {
    const key = prefix + k;
    if (typeof v === "string" || (v && typeof v === "object" && typeof (v as PluralForms).other === "string")) out.push(key);
    else if (v && typeof v === "object") out.push(...allKeys(v, key + "."));
  }
  return out;
}
/** keys Turkish has but this dictionary does not (= still shown in Turkish) */
export function missingKeys(d: LocaleDict): string[] {
  return allKeys(tr).filter((k) => lookup(d, k) === undefined);
}
/** keys in a dictionary that Turkish does not have (typos, removed texts) */
export function unknownKeys(d: LocaleDict): string[] {
  const known = new Set(allKeys(tr));
  return allKeys(d).filter((k) => !known.has(k));
}
/** {placeholders} of a text, sorted */
export function placeholders(s: string): string[] {
  return [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();
}
export function leafOf(d: unknown, key: string): Leaf | undefined {
  return lookup(d, key);
}
/** the loaded dictionaries, for the coverage report */
export async function loadAll(): Promise<Record<Lang, LocaleDict>> {
  const out = {} as Record<Lang, LocaleDict>;
  for (const l of LANGS) out[l.code] = await loadDict(l.code);
  return out;
}
