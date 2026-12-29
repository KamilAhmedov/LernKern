# LernKern — İstatistik ve geçmiş sistemi (plan)

Kararlar (kullanıcı, 05.12.2026):
- Yeni hafta başlayınca **sorsun**: "Geçen haftayı arşivleyip sıfırlayayım mı?" (düğme her zaman da var).
- Ayrıntı: **her işlem, saatiyle** kaydedilsin.
- Kapsam: **bilgi tutan her öğe** — tamamlananlar *ve tamamlanmayanlar* görünsün; ama dosyalar gereksiz şişmesin.
- İstatistik öğesi: **tek öğeye veya tüm nota** bağlanır.
- **Asıl ihtiyaç (05.12.2026 netleştirme):** bir notta geçmişte *ne yaptığımı* doğrudan okuyabilmek — "şu tarihte bunları yapmışım" — istatistik bunun üzerine ikinci katman. Ayrıca **Depolama** penceresinde bu kayıtların bilgisayarda ne kadar yer tuttuğu ayrıntılı görünmeli.

## 0. "Yaptıklarım" günlüğü (öncelik 1)

Not başına, tarihe göre okunabilir liste (en yeni üstte):

```
Bu hafta (KW 49)                                   7 yapıldı · 2 yapılmadı
─ Cumartesi, 5 Aralık
   ✓ Spor                         Alışkanlık · 19:40
   ✓ Almanca 20 dk                Alışkanlık · 21:05
   ✓ Rapor taslağı                Haftalık plan (Cuma) · 16:12
   ✓ +6 bardak su                 Sayaç
─ Cuma, 4 Aralık
   ✓ Berichtsheft imzalat         Görev · 10:30
   ✗ Mathe tekrar                 Haftalık plan (Perşembe) — yapılmadı
Geçen hafta (KW 48) ▸  (kapalı; tıklayınca açılır)
```

- Nerede: notun üst çubuğunda **"Yaptıklarım"** düğmesi → sağ panelde açılır (not açıkken yan yana). Her öğenin araç çubuğundaki **"Geçmiş"** aynı listeyi sadece o öğeye süzülmüş açar.
- Süzgeç: tarih aralığı, öğe, sadece yapılanlar / sadece yapılmayanlar, ara.
- Madde adları her zaman okunur kalır: ad, eklenirken (`add`) ve değişirken (`ren`) kaydedilir; madde sonradan silinse bile geçmişte adıyla görünür.
- Sıkıştırma bu listeyi **asla** bozmaz: eski günlerde saniyeler ve aç-kapa ayrıntısı atılır ama "o gün şu madde yapıldı / yapılmadı" bilgisi adıyla kalır.

## 0b. Depolama penceresinde "İstatistik kayıtları"

- Toplam boyut, olay sayısı, en eski kayıt tarihi, not başına tablo (not · olay sayısı · boyut · son kayıt), en çok yer tutan notlar üstte.
- Optimizasyon bilgisi: "ham hali X KB → sıkıştırılmış Y KB (%Z tasarruf)", sıkıştırılabilecek eski kayıt sayısı, **"Şimdi sıkıştır"** düğmesi.
- Bir notun geçmişini silme (onaylı), silinmiş notlardan kalan sahipsiz kayıtları temizleme.
- Mevcut yedekleme (zstd) istatistik dosyalarını da içerir.

## 1. Olay günlüğü

Her not için `.lernkern/stats/<not yolu, / → __>.jsonl` (vault içinde; vault ile taşınır ve yedeklenir).
Satır başına bir olay, kısa anahtarlar:

```json
{"t":1765000000,"b":"b7k2","k":"habit","i":"h3","a":"done","d":2}
```

| alan | anlamı |
|---|---|
| `t` | zaman (unix saniye) |
| `b` | öğe kimliği (`data-bid`) — normal görevler için `"md"` |
| `k` | öğe türü (habit, week, checklist, counter, task, kanban, schedule, pomodoro, mood, progress, gauge, grades, rating, expenses, ingredients…) |
| `i` | madde kimliği (öğe içindeki satır / gün / sütun) |
| `a` | eylem: `add` (planlandı), `del`, `ren`, `done`, `undo`, `val` (sayı/değer), `close` (dönem kapandı) |
| `v` | değer (sayaç +3, ruh hali 4, tutar 12.5, ilerleme 60) |
| `x` | madde metni (her olayda; madde kimliği metnin kendisidir, `ren` eskisini `o` ile taşır) |
| `d` | gün (haftalık öğelerde 0–6) |
| `o` / `ov` | eski metin (`ren`) / eski değer (`set`) |
| `w` | haftalık öğe başka bir haftaya aitse o hafta (`2026-W48`) |
| `p`, `s` | `close`: kapanan dönem ve o dönemin özeti |

**Tamamlanmayanlar:** her madde oluşturulduğunda `add` yazılır. `done` gelmeyen her `add` "planlandı ama yapılmadı" demektir. Dönem kapanırken `close` olayı o dönemin tüm maddelerinin son durumunu (yapıldı / yapılmadı) tek satırda özetler.

## 2. Şişmeyi önleme

1. **Kısa kayıt:** olay başına ~60–90 bayt; isim sadece `add`/`ren`'de.
2. **Birleştirme (coalescing):** olaylar bellekte tamponlanır, ~5 sn sonra ya da not kapanınca yazılır. Aynı madde aynı gün içinde aç-kapa yapıldıysa sadece son durum kalır (`done→undo→done` = 1 `done`). Sayaç gibi değerler aynı dakika içinde toplanır (+1 +1 +1 = +3).
3. **Gürültü yok:** başlık / renk / görünüm değişiklikleri, yazım düzeltmeleri istatistiğe girmez (yalnızca `ren`).
4. **Sıkıştırma:** 90 günden eski olaylar gün özetine indirilir (madde başına: planlandı mı, yapıldı mı, kaç kez, toplam değer). Dönem (`close`) özetleri sonsuza kadar kalır.
5. **Tahmin:** yoğun kullanımda günde ~100 olay ≈ 8 KB; sıkıştırmayla yılda not başına birkaç yüz KB.

## 3. Öğe ve madde kimlikleri

- İstatistik tutan her öğeye görünmeyen `data-bid` eklenir (ilk yüklemede / eklemede üretilir, kopyalanınca yenilenir).
- Öğenin içindeki satırlara (`items[].id`) kısa kimlik eklenir; isim değişse de geçmiş aynı maddeye bağlı kalır.
- Normal görevler (`- [ ]`): metnin özeti (hash) ile tanınır; metin değişince `ren`.

## 4. Değişiklik algılama

Tüm öğeler `simpleBlock` altyapısından geçtiği için tek bir yerde eski ve yeni öznitelikler karşılaştırılır. Her öğe türünün küçük bir kuralı (`tracker`) olur:

| öğe | izlenen |
|---|---|
| Alışkanlık | gün işaretlendi / kaldırıldı, alışkanlık eklendi / silindi |
| Haftalık plan | gün maddesi eklendi, yapıldı, yapılmadı, taşındı |
| Kontrol listesi, Kanban, Öncelik matrisi | madde eklendi / bitti / sütun değişti |
| Gün programı | dilim planlandı / bitti |
| Sayaç, Odak zamanlayıcı | artış miktarı, tamamlanan seans |
| İlerleme, Göstergeler, Puanlama, Not ortalaması | yeni değer |
| Check-in | ruh hali, enerji, uyku değeri |
| Harcama | eklenen / silinen tutar ve kategori |
| Normal görevler | kaydederken eski / yeni markdown farkı |

Toplu sıfırlama (`Haftayı sıfırla`) `undo` olarak değil `close` olarak kaydedilir.

## 5. Dönem (hafta) yönetimi

- Haftalık öğelerin araç çubuğuna **"Arşivle ve sıfırla"** düğmesi.
- Not açıldığında, içindeki haftalık öğelerin son `close`'u geçen haftadaysa ince bir şerit çıkar: *"Yeni hafta başladı — geçen haftayı arşivleyip sıfırlayayım mı?"* (Evet / Şimdi değil).
- Arşivleme: önce `close` özeti yazılır, sonra öğe yeni haftaya hazırlanır (işaretler temizlenir; istenirse maddeler kalır).

## 6. Görüntüleme

1. **Öğenin "Geçmiş" paneli** — takip edilen her öğenin araç çubuğunda. Geçmiş haftalar listesi (yapıldı / yapılmadı), haftalık sütun grafiği, gün gün takvim.
2. **"İstatistik" öğesi** (`data-stats`) — kurulumda kaynak seçilir: *bu nottaki bir öğe* veya *tüm not*. Kaynağın türüne göre görünümler: haftalık sütun, takvim ısı haritası, değer çizgisi, geçmiş dönemler tablosu, seri / ortalama kartları. Tarih aralığı: bu hafta, bu ay, son 3 ay, tümü.
3. **İstatistik sekmesi** (sol çubuk) — tüm notlarda günlük tamamlama ısı haritası, seriler, en verimli gün / saat, not kartları (ilerleme eğrisi); nota tıklayınca not detay sayfası (hafta hafta yapılanlar / yapılmayanlar, öğe öğe grafikler).

## 7. Aşamalar

1. ✅ (v0.14.0) **Altyapı + Yaptıklarım + Depolama:** kimlikler, olay günlüğü (Rust komutları + tarayıcı demosu için localStorage), tamponlama ve birleştirme, tüm öğe kuralları, normal görev farkı, arşivle ve sıfırla, yeni hafta şeridi; **"Yaptıklarım" paneli** ve öğe "Geçmiş" düğmesi; **Depolama'da İstatistik kayıtları** bölümü; testler.
2. İstatistik sekmesi (pano + not detayı: hafta hafta yapılan / yapılmayan, grafikler).
3. "İstatistik" öğesi ve görünümleri.
4. 90 gün sıkıştırma ("Şimdi sıkıştır" düğmesi dahil), CSV dışa aktarma.

Not: Veri birikmeye 1. aşama kurulduğu andan itibaren başlar; geçmişe dönük veri yoktur (mevcut sürüm geçmişi yalnızca son 5 kopyayı tutuyor).

## Kurallar (v0.25.1 düzeltmeleri)
- **Tüm tarihler yerel saatle:** gün anahtarı `dayKey()` bilgisayarın saat dilimine göre hesaplanır; UTC (`toISOString`) kullanılmaz. Gün farkları yaz/kış saati geçişinde `Math.round` ile yuvarlanır.
- **Yeniden adlandırma:** bir alışkanlık / görev yeniden adlandırılınca eski adla yazılmış kayıtlar yeni ada taşınır, geçmiş tek satırda kalır (haftalık öğede yalnız aynı gün ve aynı hafta).
- **Dizi kurulumu:** dizi eklendikten sonraki 10 dakika içinde işaretlenen bölümler "izlendi" sayılmaz (`MEDIA_SETUP_SECONDS`).
- **Gece yarısı payı:** haftalık plandaki bir günün öğeleri ertesi gün 06:00'ya kadar "yapılmadı" sayılmaz (`PLAN_GRACE_HOURS`).
- **Üst üste kayıt:** her kayıt, yerine geçtiği içerikle karşılaştırılır (`trackDiff`), iki hızlı kayıt aynı değişikliği iki kez saymaz; kayıt başarısız olursa önceki içerik geri yüklenir.
