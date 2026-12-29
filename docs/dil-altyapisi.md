# LernKern — Dil altyapısı (i18n)

Diller: **Türkçe** (kaynak), **İngilizce**, **Almanca**, **Azerbaycanca**.
Durum: Almanca (v0.25.4), İngilizce ve Azerbaycanca tam; seçicide Türkçe, Deutsch, English, Azərbaycanca var. Seçicide görünen diller `PICKER_LANGS` ile belirlenir. Yüzdeler `t("stats.percent", { n })` ile yazılır (tr "%25", en/az "25%", de "25 %").

## Dosyalar

```
src/i18n/
  index.ts            çekirdek: t(), tn(), setLang(), fmtDate()… (kod burada, metin yok)
  locales/
    tr.ts             Türkçe — KAYNAK. Her anahtar önce burada tanımlanır.
    en.ts  de.ts  az.ts   çeviriler (yalnızca tr.ts'deki anahtarlar)
scripts/i18n-report.ts    rapor: çeviri yüzdesi, eksikler, dosyadaki elle yazılmış Türkçe
src/__tests__/i18n.test.ts
```

- Metinler kodun içinde değil, dil dosyalarında. Her sayfanın kendi grubu var: `common`, `settings`, ileride `titlebar`, `sidebar`, `blocks.media` gibi.
- **Anahtarlar tip denetimli.** `t("common.sav")` gibi yanlış bir anahtar derlemede hata verir. Bir çeviri dosyasına Türkçede olmayan bir anahtar yazılırsa da hata verir.
- **Eksik çeviri boş görünmez.** Bir dilde henüz olmayan metin Türkçe gösterilir; yarım kalan bir çeviri uygulamayı bozmaz.
- **Uygulama hafif kalır.** Türkçe hep yüklü. Diğer diller yalnızca seçilince ayrı küçük dosyalar olarak yüklenir.
- **Seçim kalıcı.** Seçilen dil, tema ve yazı boyutuyla aynı ayar dosyasına (`prefs`) `lang` olarak kaydedilir. Açılışta oradan okunur (`main.ts` → `initI18n`), `<html lang>` de ayarlanır.

## Kullanım (kodda)

```ts
import { t, tn, fmtDate, fmtNumber } from "./i18n";

t("common.save")                          // "Kaydet" / "Save" / "Speichern" / "Yadda saxla"
t("media.added", { name: "Dark" })   // tr.ts: "{name} rafa eklendi"
tn("common.notes", 5)                     // "5 not" / "5 notes" / "5 Notizen"
fmtDate(new Date(), { dateStyle: "long" }) // seçili dilin tarih biçimi
```

- **Yer tutucular:** `{ad}` biçiminde yazılır. Çeviriler aynı yer tutucuları taşımalı; bunu test denetler.
- **Sayıya göre biçim:** `{ one, other }` nesnesiyle yazılır. Türkçede ikisi aynı olur ama İngilizce ve Almanca için gerekir.
- **Kullanıcı içeriği:** `t()` düz metin döndürür. innerHTML'e giden kullanıcı içeriği her zamanki gibi `escapeHtml` ile korunur.

## Bir sayfayı dile bağlarken (sen "şurayı ayarla" dediğinde)

1. **Bul.** `npm run i18n -- src/<dosya>.ts` o dosyadaki elle yazılmış Türkçe metinleri satır satır listeler.
2. **Türkçeyi bağla.** Metinler `tr.ts`'de o sayfanın grubuna taşınır, koddaki metin `t("grup.anahtar")` olur. Görünüş birebir aynı kalır. Testler bu adımda Türkçe metinlerle geçmeye devam etmeli.
3. **Çevir.** Aynı anahtarlar `en.ts`, `de.ts`, `az.ts`'ye eklenir.
4. **Kontrol et.**
   - `npm run i18n` her dilin yüzdesini ve eksik anahtarları gösterir.
   - `npm test` yanlış anahtarları ve yer tutucu uyuşmazlıklarını yakalar.
   - Uygulama her dilde açılıp **uzun Almanca metinler** için taşma kontrol edilir.
5. **Tarih ve sayılar.** Bu adımda sabit `"tr-TR"` kullanımları da `fmtDate` / `fmtNumber` / `compareText`'e geçirilir. Şu an kodda bu tür kullanım yaklaşık 67 yerde var.

## Dil değişince ekranın yenilenmesi

`setLang("de")` sözlüğü yükler ve `onLangChange` dinleyicilerine haber verir.

- Dil seçici eklenirken `main.ts` içinde bu dinleyiciden `renderApp()` çağrılacak.
- Açık nottaki öğeler `lk-redraw` ile yeniden çizilecek.
- Bugünkü dinleyici yalnızca seçimi ayar dosyasına kaydediyor.

## Sonraya kalanlar

- **Dil seçici:** v0.25'ten beri başlık çubuğunda (`langPickerHtml` / `applyLanguageToUi` in `main.ts`). Bir dil, sayfaları çevrildikçe `PICKER_LANGS`'e eklenir.
- **Rust tarafındaki metinler.** Hata mesajları ve pencere başlığı da gerekirse bağlanacak.
- **Kurulum dili.** Şu an kurulum Türkçe ve İngilizce. Almanca eklenebilir. NSIS'in Azerbaycanca dil dosyası Tauri'nin listesinde yok.
