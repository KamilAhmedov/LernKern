// German for the app shell (v0.25.1): title bar, sidebar, storage, new note, attachments, lock, colours, canvas
import { describe, expect, it } from "vitest";
import { allKeys, leafOf, missingKeys, placeholders } from "../i18n";
import de from "../i18n/locales/de";
import tr from "../i18n/locales/tr";
import { tplText, translatedTemplateIds } from "../i18n/templateText";
import { TEMPLATES } from "../templates";

const SHELL_GROUPS = ["app", "titlebar", "status", "sidebar", "doc", "bubble", "inspector", "newWeek", "search", "history", "trash", "lockMenu", "files", "noteMenu", "folderMenu", "shortcuts", "storage", "attPanel", "lock", "tplPicker", "colors", "canvas"];
const SHELL_FILES = ["storageView.ts", "attachmentsPanel.ts", "lockUi.ts", "ui.ts", "templatePicker.ts", "colorStudio.ts", "visualizer.ts"];

/** Turkish letters in code lines (comments left out) */
const SOURCES = import.meta.glob<string>("../*.ts", { query: "?raw", import: "default", eager: true });
function turkishLines(file: string): string[] {
  const src = SOURCES[`../${file}`];
  if (src === undefined) throw new Error(`no source: ${file}`);
  return src
    .split("\n")
    .filter((l: string) => !/^\s*(\/\/|\*|\/\*)/.test(l))
    .filter((l: string) => /[çğıöşüÇĞİÖŞÜ]/.test(l));
}

describe("German shell", () => {
  it("translates every key of the shell groups", () => {
    const missing = missingKeys(de).filter((k) => SHELL_GROUPS.includes(k.split(".")[0]));
    expect(missing).toEqual([]);
  });

  it("keeps the placeholders of every translated text", () => {
    for (const k of allKeys(tr).filter((k) => SHELL_GROUPS.includes(k.split(".")[0]))) {
      const a = leafOf(tr, k);
      const b = leafOf(de, k);
      if (!a || !b) continue;
      const texts = (v: unknown) => (typeof v === "string" ? [v] : Object.values(v as object).map(String));
      const want = new Set(texts(a).flatMap(placeholders).filter((p) => p !== "n"));
      const got = new Set(texts(b).flatMap(placeholders));
      for (const p of want) expect(got.has(p), `${k}: {${p}}`).toBe(true);
    }
  });

  it("leaves no Turkish text in the translated modules", () => {
    for (const f of SHELL_FILES) expect(turkishLines(f), f).toEqual([]);
  });

  it("names every note template in German and English", () => {
    for (const lang of ["de", "en"] as const) {
      expect(translatedTemplateIds(lang).sort()).toEqual(TEMPLATES.map((t) => t.id).sort());
      for (const t of TEMPLATES) {
        const x = tplText(t, lang);
        if (t.parts.length) expect(x.parts, `${lang} ${t.id} parts`).not.toBe(t.parts);
        expect(x.parts, `${lang} ${t.id}`).toHaveLength(t.parts.length);
        expect(x.name, `${lang} ${t.id}`).not.toBe(t.name);
        expect(x.desc, `${lang} ${t.id}`).not.toBe(t.desc);
      }
    }
    expect(tplText(TEMPLATES.find((t) => t.id === "life-recipe")!, "en").name).toBe("Recipe");
    // Turkish shows the template's own text
    const r = TEMPLATES.find((t) => t.id === "life-recipe")!;
    expect(tplText(r, "tr").name).toBe(r.name);
    expect(tplText(r, "de").name).toBe("Rezept");
  });
});
