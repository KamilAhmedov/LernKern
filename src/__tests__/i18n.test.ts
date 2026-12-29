// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { _forceOwnNames, addDict, allKeys, fmtDate, fmtDateRange, fmtNumber, LANGS, monthShort, weekdayShort, getLang, initI18n, leafOf, loadAll, locale, missingKeys, onLangChange, PICKER_LANGS, placeholders, setLang, t, tn, unknownKeys } from "../i18n";
import tr from "../i18n/locales/tr";

afterEach(async () => {
  await setLang("tr");
  localStorage.clear();
});

describe("i18n", () => {
  it("starts in Turkish and translates keys", async () => {
    await initI18n();
    expect(getLang()).toBe("tr");
    expect(t("common.save")).toBe("Kaydet");
    expect(document.documentElement.lang).toBe("tr");
  });

  it("switches language, tells listeners and remembers the choice", async () => {
    const fn = vi.fn();
    const off = onLangChange(fn);
    await setLang("de");
    expect(t("common.save")).toBe("Speichern");
    expect(locale()).toBe("de-DE");
    expect(fn).toHaveBeenCalledWith("de");
    expect(localStorage.getItem("lernkern_lang")).toBe("de");
    off();
    await setLang("en");
    expect(fn).toHaveBeenCalledTimes(1);
    expect(document.documentElement.lang).toBe("en");
  });

  it("prefers the saved preference, then the last choice, ignores unknown codes", async () => {
    localStorage.setItem("lernkern_lang", "az");
    await initI18n(undefined);
    expect(getLang()).toBe("az");
    await initI18n("en");
    expect(getLang()).toBe("en");
    await initI18n("xx");
    expect(getLang()).toBe("en"); // not a language: the stored choice (en) stays
  });

  it("falls back to Turkish for a key a language does not have yet", async () => {
    const en = (await loadAll()).en;
    addDict("en", { common: { save: "Save" } });
    await setLang("en");
    expect(t("common.save")).toBe("Save");
    expect(t("common.cancel")).toBe("Vazgeç"); // not translated yet: Turkish, never empty
    addDict("en", en);
    expect(t("common.cancel")).toBe("Cancel");
    expect(LANGS.map((l) => l.name)).toEqual(["Türkçe", "English", "Deutsch", "Azərbaycanca"]);
    // a key nobody has shows the key, not an empty string
    // @ts-expect-error: not a key
    expect(t("nope.missing")).toBe("nope.missing");
  });

  it("fills placeholders and picks plural forms per language", async () => {
    expect(tn("common.notes", 1)).toBe("1 not");
    expect(tn("common.notes", 3)).toBe("3 not");
    await setLang("en");
    expect(tn("common.notes", 1)).toBe("1 note");
    expect(tn("common.notes", 1200)).toBe("1,200 notes");
    await setLang("de");
    expect(tn("common.notes", 2)).toBe("2 Notizen");
  });

  it("formats dates in the chosen language", async () => {
    const d = new Date(2026, 11, 7);
    expect(fmtDate(d, { month: "long" })).toBe("Aralık");
    await setLang("de");
    expect(fmtDate(d, { month: "long" })).toBe("Dezember");
  });

  it("translation files only use Turkish keys and keep the same placeholders", async () => {
    const all = await loadAll();
    for (const [code, d] of Object.entries(all)) {
      expect(unknownKeys(d), code).toEqual([]);
      for (const k of allKeys(d)) {
        const a = leafOf(tr, k), b = leafOf(d, k);
        const flat = (v: unknown) => (typeof v === "string" ? v : Object.values(v as object).join(" "));
        expect(placeholders(flat(b)), `${code}: ${k}`).toEqual(placeholders(flat(a)));
      }
    }
  });
  it("German, English and Azerbaijani are complete and offered in the picker", async () => {
    const all = await loadAll();
    for (const code of ["de", "en", "az"] as const) {
      expect(missingKeys(all[code]), code).toEqual([]);
      expect(PICKER_LANGS).toContain(code);
    }
    // English plurals really differ: every plural key has its own "one" form
    for (const k of allKeys(all.en)) {
      const v = leafOf(all.en, k);
      if (v && typeof v === "object") expect(v.one, k).toBeTruthy();
    }
  });

  it("Azerbaijani dates and numbers without runtime data (WebView2) use Turkish patterns with Azerbaijani names", async () => {
    _forceOwnNames(true);
    try {
      await setLang("az", { remember: false });
      const d = new Date(2026, 11, 16, 15, 30);
      expect(fmtDate(d, { weekday: "long", day: "numeric", month: "long" })).toBe("16 dekabr, çərşənbə");
      expect(fmtDate(d, { day: "numeric", month: "long", year: "numeric" })).toBe("16 dekabr 2026");
      expect(fmtDate(d, { month: "long", year: "numeric" })).toBe("Dekabr 2026");
      expect(fmtDate(d, { day: "2-digit", month: "2-digit", year: "numeric" })).toBe("16.12.2026");
      expect(fmtDate(d, { hour: "2-digit", minute: "2-digit" })).toBe("15:30");
      expect(fmtDateRange(new Date(2026, 11, 7), new Date(2026, 11, 13), { day: "numeric", month: "long" })).toMatch(/^7\s*–\s*13 dekabr$/);
      expect(fmtNumber(1234.5)).toBe("1.234,5");
      expect(weekdayShort(0)).toBe("B.e.");
      expect(monthShort(0)).toBe("Yan");
      await setLang("de", { remember: false });
      expect(fmtDate(d, { month: "long" })).toBe("Dezember"); // other languages keep their own data
    } finally {
      _forceOwnNames(false);
    }
  });

  it("switches to English with English dates", async () => {
    await setLang("en");
    expect(t("common.save")).toBe("Save");
    expect(tn("common.notes", 1)).toBe("1 note");
    expect(tn("common.notes", 3)).toBe("3 notes");
    expect(locale()).toBe("en-GB");
    expect(fmtDate(new Date(2026, 11, 1), { month: "long" })).toBe("December");
  });
});
