/**
 * The search rules of src-tauri/src/search.rs for the browser demo, and the marking of matched
 * words in the search list. Change both files together.
 * - letters with marks and case do not matter: "calisma" finds "Çalışma", "uber" finds "über";
 * - word order does not matter, and a word may be just the start ("haft" finds "haftalık");
 * - small typos are forgiven ("haftlik", "hatfalık");
 * - every word of the query must be in the note; title counts most, then tags, folder, text.
 */

const MARKS: Record<string, string> = {
  ı: "i", ì: "i", í: "i", î: "i", ï: "i",
  ç: "c", ć: "c", č: "c",
  ğ: "g",
  ş: "s", ś: "s", š: "s",
  ö: "o", ò: "o", ó: "o", ô: "o", õ: "o", ø: "o",
  ü: "u", ù: "u", ú: "u", û: "u",
  ä: "a", à: "a", á: "a", â: "a", ã: "a", å: "a",
  ə: "e", è: "e", é: "e", ê: "e", ë: "e",
  ñ: "n",
  ž: "z", ź: "z", ż: "z",
  ß: "ss",
};

/** Lower case without letter marks, for comparing: "Çalışma" -> "calisma", "Straße" -> "strasse". */
export function norm(text: string): string {
  let out = "";
  for (const c of text.toLowerCase()) {
    const code = c.charCodeAt(0);
    if (code >= 0x300 && code <= 0x36f) continue;
    out += MARKS[c] ?? c;
  }
  return out;
}

const WORD = /[\p{L}\p{N}]+/gu;

/** The words of a text (runs of letters and digits), compared form. */
export function words(text: string): string[] {
  return norm(text).match(WORD) ?? [];
}

function decodeEntities(s: string): string {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

function isTextValue(v: string): boolean {
  const s = v.trim();
  if (!s || s.startsWith("http") || s.startsWith("data:") || s.length > 2000) return false;
  // a link or file path ("attachment://bild.png", "Ekler/plan.pdf")
  const path = !/\s/.test(s) && (s.includes("://") || s.includes("/"));
  return !/^[a-z0-9\-_.#%]+$/.test(s) && !path;
}

function jsonStrings(v: unknown, out: string[]) {
  if (typeof v === "string") {
    if (isTextValue(v)) out.push(v.trim());
  } else if (Array.isArray(v)) v.forEach((x) => jsonStrings(x, out));
  else if (v && typeof v === "object") Object.values(v).forEach((x) => jsonStrings(x, out));
}

function attributeValues(tag: string, out: string[]) {
  for (const m of tag.matchAll(/=\s*(["'])([\s\S]*?)\1/g)) {
    const v = decodeEntities(m[2]).trim();
    if (v.startsWith("[") || v.startsWith("{")) {
      try {
        jsonStrings(JSON.parse(v), out);
      } catch {
        /* not data */
      }
    } else if (isTextValue(v)) out.push(v);
  }
}

function readableLine(line: string): string {
  const values: string[] = [];
  let text = "";
  let rest = line;
  for (;;) {
    const start = rest.indexOf("<");
    if (start < 0) break;
    text += rest.slice(0, start);
    const tag = rest.slice(start);
    const opens = /^<[A-Za-z/!]/.test(tag);
    let end = -1;
    if (opens) {
      let quote = "";
      for (let i = 0; i < tag.length; i++) {
        const c = tag[i];
        if (!quote && (c === '"' || c === "'")) quote = c;
        else if (quote && c === quote) quote = "";
        else if (!quote && c === ">") {
          end = i;
          break;
        }
      }
    }
    if (end < 0) {
      text += "<";
      rest = tag.slice(1);
      continue;
    }
    attributeValues(tag.slice(0, end), values);
    text += " ";
    rest = tag.slice(end + 1);
  }
  text += rest;
  let t = decodeEntities(text).replace(/\[\[|\]\]|\*\*|__|`/g, "").trim();
  for (const p of ["- [ ] ", "- [x] ", "- [X] ", "- ", "* ", "> "]) {
    if (t.startsWith(p)) {
      t = t.slice(p.length);
      break;
    }
  }
  // "![a picture](attachment://x.png)" and "[a link](https://…)" as their words only
  t = t.replace(/^#+/, "").trim().replace(/\]\([^)]*\)/g, "").replace(/!?\[/g, "").trim();
  const parts: string[] = [];
  if (t) parts.push(t.split(/\s+/).join(" "));
  parts.push(...values);
  return parts.join(" · ");
}

/** The text a person reads in a note, line by line (markup and block settings left out). */
export function readableText(raw: string): string {
  return raw
    .split(/\r?\n/)
    .map(readableLine)
    .filter(Boolean)
    .map((l) => l + "\n")
    .join("");
}

function typosAllowed(len: number, inText: boolean): number {
  if (len <= 3 || (inText && len <= 5)) return 0;
  return len <= 7 ? 1 : 2;
}

/** Edits (wrong, missing or extra letter, two letters swapped) from a to b; above max gives max + 1. */
function edits(a: string[], b: string[], max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const m = b.length;
  let prev2 = new Array<number>(m + 1).fill(0);
  let prev = Array.from({ length: m + 1 }, (_, j) => j);
  let cur = new Array<number>(m + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    let rowMin = i;
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur[j] = v;
      rowMin = Math.min(rowMin, v);
    }
    if (rowMin > max) return max + 1;
    [prev2, prev, cur] = [prev, cur, prev2];
  }
  return Math.min(prev[m], max + 1);
}

function wordMatch(term: string, tc: string[], word: string, k: number): number {
  if (word === term) return 1;
  if (word.startsWith(term)) return tc.length >= 2 ? 0.85 : 0.5;
  if (tc.length >= 3 && word.includes(term)) return 0.6;
  if (k === 0) return 0;
  const wc = [...word];
  const whole = edits(tc, wc, k);
  if (whole <= k) return 0.8 - 0.15 * whole;
  let best = k + 1;
  // (as long as the query word or one longer: "pan" is not "plan" with a typo)
  for (let len = tc.length; len <= tc.length + 1; len++) {
    if (len < wc.length) best = Math.min(best, edits(tc, wc.slice(0, len), k));
  }
  return best <= k ? 0.65 - 0.15 * best : 0;
}

export interface SearchDoc {
  title: string;
  tags: string[];
  folder: string;
  /** readableText of the note */
  text: string;
}

export interface Found {
  score: number;
  words: string[];
  snippet: string | null;
}

export class Query {
  private terms: [string, string[]][];
  private phrase: string;
  /** the query with its signs ("c#", "c++"), when it has any */
  private raw: string | null;

  constructor(q: string) {
    const list = words(q);
    this.terms = [...new Set(list)].map((w) => [w, [...w]]);
    this.phrase = list.join(" ");
    const raw = norm(q.trim());
    this.raw = raw.split(/\s+/).join(" ") !== this.phrase ? raw : null;
  }

  isEmpty() {
    return this.terms.length === 0;
  }

  find(doc: SearchDoc): Found | null {
    const titleWords = words(doc.title);
    const tagWords = doc.tags.flatMap(words);
    const folderWords = words(doc.folder.replace(/_/g, " "));
    const textWords = new Set(words(doc.text));
    let score = 0;
    const matched = new Set<string>();
    for (const [term, tc] of this.terms) {
      let best = 0;
      const field = (weight: number, list: Iterable<string>) => {
        const inText = weight < 1.5;
        // one letter ("c" of "C#") is a whole word in the text, else it starts half the words
        if (inText && tc.length === 1) {
          for (const w of list) {
            if (w === term) {
              best = Math.max(best, weight);
              matched.add(term);
              break;
            }
          }
          return;
        }
        const k = typosAllowed(tc.length, inText);
        for (const w of list) {
          const m = wordMatch(term, tc, w, k);
          if (m > 0) {
            best = Math.max(best, m * weight);
            matched.add(w);
          }
        }
      };
      field(4, titleWords);
      field(3, tagWords);
      field(1.5, folderWords);
      field(1, textWords);
      if (best === 0) return null;
      score += best;
    }
    const titleNorm = titleWords.join(" ");
    if (this.phrase) {
      if (titleNorm === this.phrase) score += 10;
      else if (titleNorm.startsWith(this.phrase)) score += 5;
      else if (titleNorm.includes(this.phrase)) score += 3;
      else if (this.terms.length > 1 && words(doc.text).join(" ").includes(this.phrase)) score += 2;
    }
    // "c#" written so: before "c" alone
    if (this.raw) {
      if (norm(doc.title).includes(this.raw)) score += 6;
      else if (norm(doc.text).includes(this.raw)) score += 3;
    }
    const snippet = snippetFor(doc.text, matched);
    const list = [...matched].sort((a, b) => b.length - a.length).slice(0, 40);
    return { score, words: list, snippet };
  }
}

function snippetFor(text: string, matched: Set<string>): string | null {
  let best: [number, string] | null = null;
  for (const line of text.split("\n")) {
    const n = words(line).filter((w) => matched.has(w)).length;
    if (n > 0 && (!best || n > best[0])) best = [n, line];
  }
  if (!best) return null;
  const chars = [...best[1]];
  if (chars.length <= 150) return best[1];
  let first = 0;
  for (let i = 0; i < chars.length; ) {
    if (/[\p{L}\p{N}]/u.test(chars[i])) {
      const s = i;
      while (i < chars.length && /[\p{L}\p{N}]/u.test(chars[i])) i++;
      if (matched.has(norm(chars.slice(s, i).join("")))) {
        first = s;
        break;
      }
    } else i++;
  }
  let from = Math.max(0, first - 40);
  while (from > 0 && !/\s/.test(chars[from - 1])) from--;
  let to = Math.min(from + 150, chars.length);
  while (to < chars.length && !/\s/.test(chars[to]) && to - from < 170) to++;
  let s = chars.slice(from, to).join("");
  if (from > 0) s = "…" + s.trimStart();
  if (to < chars.length) s = s.trimEnd() + "…";
  return s;
}

/**
 * `text` as HTML with the matched words marked (<mark>). `escape` makes a piece of plain text
 * safe for HTML.
 */
export function markWords(text: string, matched: string[], escape: (s: string) => string): string {
  if (!matched.length) return escape(text);
  const set = new Set(matched);
  let out = "";
  let last = 0;
  for (const m of text.matchAll(WORD)) {
    const i = m.index ?? 0;
    out += escape(text.slice(last, i));
    out += set.has(norm(m[0])) ? `<mark class="cmd-hl">${escape(m[0])}</mark>` : escape(m[0]);
    last = i + m[0].length;
  }
  return out + escape(text.slice(last));
}
