// German for Galeri, Zaman Çizelgesi, Kanban and the backend messages (v0.25.1)
import { afterEach, describe, expect, it } from "vitest";
import { allKeys, leafOf, missingKeys, placeholders, setLang } from "../i18n";
import { localizeError } from "../i18n/errors";
import de from "../i18n/locales/de";
import tr from "../i18n/locales/tr";

const GROUPS = ["studio", "err"];
const SOURCES = import.meta.glob<string>(["../*.ts", "../../src-tauri/src/*.rs"], { query: "?raw", import: "default", eager: true });

afterEach(async () => {
  await setLang("tr");
});

describe("German studios and backend messages", () => {
  it("translates every key of the groups and keeps the placeholders", () => {
    expect(missingKeys(de).filter((k) => GROUPS.includes(k.split(".")[0]))).toEqual([]);
    for (const k of allKeys(tr).filter((k) => GROUPS.includes(k.split(".")[0]))) {
      const texts = (v: unknown) => (typeof v === "string" ? [v] : Object.values(v as object).map(String));
      const a = leafOf(tr, k);
      const b = leafOf(de, k);
      if (!a || !b) continue;
      const want = new Set(texts(a).flatMap(placeholders).filter((p) => p !== "n"));
      const got = new Set(texts(b).flatMap(placeholders));
      for (const p of want) expect(got.has(p), `${k}: {${p}}`).toBe(true);
    }
  });

  it("leaves no Turkish in the studios module except the banner placeholders it ignores", () => {
    const lines = SOURCES["../studios.ts"]
      .split("\n")
      .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l) && /[çğıöşüÇĞİÖŞÜ]/.test(l))
      .filter((l) => !/blankTitle|\[\\wçğıöşüäß-\]/.test(l));
    expect(lines).toEqual([]);
  });

  it("knows every Turkish message text the Rust side returns", () => {
    // literal messages of Err(...), ok_or(...), map_err(...) outside the Rust tests
    const known = Object.values(tr.err as Record<string, string>).map((s) => new RegExp(`^${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\{\w+\\\}/g, "[\\s\\S]*")}$`));
    const missing: string[] = [];
    for (const [file, src] of Object.entries(SOURCES)) {
      if (!file.endsWith(".rs")) continue;
      const code = src.split("#[cfg(test)]")[0];
      for (const m of code.matchAll(/(?:Err\(|ok_or\(|map_err\(\|[^|]*\|\s*|format!\()"((?:[^"\\]|\\.)*)"/g)) {
        const text = m[1].replace(/\\\\/g, "\\").replace(/\{[a-z_.0-9]*\}/g, "{x}").replace(/\{x\}/g, "X");
        if (!/[çğıöşüÇĞİÖŞÜ]/.test(text) || /\.lnk$|^LernKern Kaldır$/.test(text)) continue;
        if (text.startsWith("# ")) continue; // note text (the daily note), not a message
        if (/^Kısayol \{?X?\}?/.test(text)) continue; // built from a helper, covered by the lnk* keys
        if (!known.some((re) => re.test(text))) missing.push(`${file.split("/").pop()}: ${text}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("shows backend messages in German, with their details", async () => {
    expect(localizeError("Parola yanlış")).toBe("Parola yanlış");
    await setLang("de");
    expect(localizeError("Parola yanlış")).toBe("Falsches Passwort");
    expect(localizeError(new Error("Klasör açılamadı: Access denied"))).toBe("Ordner konnte nicht geöffnet werden: Access denied");
    expect(localizeError("Sunucu yanıtı: 404")).toBe("Antwort des Servers: 404");
    expect(localizeError("something else")).toBe("something else");
  });
});
