// German for the note page (v0.25.1): editor, menus, dock, stickers, page design and every block
import { describe, expect, it } from "vitest";
import { allKeys, fmtDateRange, leafOf, missingKeys, placeholders } from "../i18n";
import de from "../i18n/locales/de";
import tr from "../i18n/locales/tr";

const EDITOR_GROUPS = ["ed", "edm", "sticker", "design", "vblk", "mblk", "lblk", "tblk", "wx", "wxc", "media", "lib", "pomo", "stb"];

/** Files that must hold no Turkish at all in code lines */
const CLEAN_FILES = ["editor.ts", "visualBlocks.ts", "timeBlocks.ts", "weatherBlock.ts", "weatherIcons.ts", "pomoFloat.ts", "pomoTasks.ts", "statsBlock.ts"];
/** Files where only these lines may keep Turkish letters: letter folding, HTML comments, search keywords, German sample content */
const ALLOWED: Record<string, RegExp> = {
  "main.ts": /replace\(\/ç|<!--|data-keywords=/,
  "moreBlocks.ts": /Zwischenprüfung|Abschlussprüfung|prüfen/,
  "lifeBlocks.ts": /Bürgeramt|Zwischenprüfung|ungenügend/,
  "mediaBlock.ts": /replace\(\/ı|ç: "c"|\[çğıöşüäß\]/,
  "libraryBlock.ts": /"VİD"/,
};

const SOURCES = import.meta.glob<string>("../*.ts", { query: "?raw", import: "default", eager: true });
function turkishLines(file: string): string[] {
  const src = SOURCES[`../${file}`];
  if (src === undefined) throw new Error(`no source: ${file}`);
  return src
    .split("\n")
    .filter((l: string) => !/^\s*(\/\/|\*|\/\*)/.test(l))
    .filter((l: string) => /[çğıöşüÇĞİÖŞÜ]/.test(l));
}

describe("German note page", () => {
  it("translates every key of the editor and block groups", () => {
    const missing = missingKeys(de).filter((k) => EDITOR_GROUPS.includes(k.split(".")[0]));
    expect(missing).toEqual([]);
  });

  it("keeps the placeholders of every translated text", () => {
    for (const k of allKeys(tr).filter((k) => EDITOR_GROUPS.includes(k.split(".")[0]))) {
      const a = leafOf(tr, k);
      const b = leafOf(de, k);
      if (!a || !b) continue;
      const texts = (v: unknown) => (typeof v === "string" ? [v] : Object.values(v as object).map(String));
      const want = new Set(texts(a).flatMap(placeholders).filter((p) => p !== "n"));
      const got = new Set(texts(b).flatMap(placeholders));
      for (const p of want) expect(got.has(p), `${k}: {${p}}`).toBe(true);
    }
  });

  it("leaves no Turkish text in the block modules", () => {
    for (const f of CLEAN_FILES) expect(turkishLines(f), f).toEqual([]);
    for (const [f, ok] of Object.entries(ALLOWED)) expect(turkishLines(f).filter((l) => !ok.test(l)), f).toEqual([]);
  });

  it("formats a week range in the chosen language", () => {
    expect(fmtDateRange(new Date(2026, 11, 7, 12), new Date(2026, 11, 13, 12), { day: "numeric", month: "long" })).toMatch(/^7\s?[–-]\s?13 Aralık$/);
  });
});
