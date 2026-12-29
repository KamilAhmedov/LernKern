/* ============================================================================
 * Dil raporu.
 *   npm run i18n                     her dilin ne kadarı çevrildi, eksik anahtarlar
 *   npm run i18n -- src/statsView.ts bu dosyada hâlâ elle yazılmış Türkçe metinler
 *                                    (bir sayfayı dile bağlarken yapılacaklar listesi)
 * ============================================================================ */
import { readFileSync } from "node:fs";
import { allKeys, LANGS, loadAll, missingKeys, unknownKeys } from "../src/i18n";

const files = process.argv.slice(2).filter((a) => !a.startsWith("-"));

if (files.length) {
  // Turkish-looking text inside quotes or template literals, not already behind t(…)
  const tr = /[çğıöşüÇĞİÖŞÜ]/;
  for (const f of files) {
    const lines = readFileSync(f, "utf8").split("\n");
    const hits: string[] = [];
    lines.forEach((line, i) => {
      const s = line.trim();
      if (s.startsWith("//") || s.startsWith("*") || s.startsWith("/*")) return;
      const strings = line.match(/"[^"\n]*"|`[^`\n]*`|'[^'\n]*'|>[^<>\n]+</g) || [];
      const found = strings.filter((x) => tr.test(x) && !/\bt\(|tn\(/.test(x));
      if (found.length) hits.push(`  ${String(i + 1).padStart(5)}  ${found.join("  ").slice(0, 140)}`);
    });
    console.log(`\n${f}: ${hits.length} satırda Türkçe metin`);
    hits.forEach((h) => console.log(h));
  }
} else {
  const dicts = await loadAll();
  const total = allKeys().length;
  console.log(`Türkçe (kaynak): ${total} anahtar\n`);
  for (const { code } of LANGS) {
    if (code === "tr") continue;
    const miss = missingKeys(dicts[code]);
    const unk = unknownKeys(dicts[code]);
    const pct = total ? Math.round(((total - miss.length) / total) * 100) : 100;
    console.log(`${code}: %${pct} çevrildi (${total - miss.length}/${total})`);
    if (miss.length) console.log(`   eksik: ${miss.slice(0, 30).join(", ")}${miss.length > 30 ? ` … +${miss.length - 30}` : ""}`);
    if (unk.length) console.log(`   Türkçede olmayan: ${unk.join(", ")}`);
  }
}
