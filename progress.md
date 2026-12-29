# Project Progress - LernKern

## Proje Özeti
- **Proje Adı:** LernKern (Günlük Yaşam & Teknik/Ausbildung Alanları İçin Rust Tabanlı Modern Bilgi Üssü)
- **Amaç:** Hem gündelik hayat notları (görevler, fikirler, yaşam) hem de teknik/Ausbildung alanlarında (kod, formül, şema, PDF) kullanılabilecek; çift yönlü bağlantılar, otomatik görselleştirme, akıllı sıkıştırılmış yedekleme ve sürüm geri alma sunan, çok hızlı ve modern arayüzlü masaüstü uygulaması.
- **Tasarım Dili:** Neon içermeyen, iç açıcı Açık Tema (Light Mode) + rafine Koyu Tema (Dark Mode), modern tipografi ve akıcı (smooth) geçiş animasyonları.
- **Hedef Mimari:** Tauri v2 + Rust çekirdek (Yerel Markdown Vault, Zstd sıkıştırılmış yedekleme, sürüm geçmişi, hızlı arama ve `.exe` / `.msi` kurulum paketi) + Hafif TypeScript/CSS arayüz.
- **Durum:** v0.25.0 — Almanca dil desteği başladı: başlık çubuğunda küçük dil seçici (Türkçe / Deutsch, anında geçiş, seçim kalıcı); İstatistik, Bilgi Grafiği ve Zihin Haritası Almancaya çevrildi, çevrilmeyen yazılar Türkçe kalıyor. v0.24.3: Renk paleti düzeltildi (kayıtlı renkler ve paletten seçim yazıya düzgün uygulanıyor, palet kendiliğinden kapanmıyor, siyah olmuyor; vurgu ikinci seçimde kaybolmuyor) ve seçili yazının içinden sürükleyince ilk denemede yeni seçim yapılıyor. v0.24.2: Kurulum bitince Windows ikon önbelleği yenileniyor (aynı klasöre güncellemede eski logo kalmıyor). v0.24.1: Yeni logo: koyu not sayfası ve mavi L (uygulama ikonu, başlık çubuğu ve kurulum penceresi). v0.24.0: kurulum uygulamanın kendi penceresi (kurar, günceller, kaldırır; klasörde uninstall.exe), Seyahat haritası kaldırıldı, dizi/film rafı düzeltmeleri; 183 frontend + 25 Rust testi geçiyor

## Fazlar

### Faz 1 - Mimari Karar ve Proje Kurulumu
- [ ] UI katmanı seçimi: Tauri v2 + Hafif TypeScript/CSS (`Hazır - Onay Bekliyor`)
- [ ] Cargo workspace ve Tauri v2 iskeletinin (`src-tauri/`) oluşturulması (`Hazır - Onay Bekliyor`)
- [ ] Yerel veri saklama yapısının (`LernKern_Vault` + Markdown dosyaları) kurulması (`Hazır - Onay Bekliyor`)
- [ ] Masaüstü uygulama kabuğu: Çerçevesiz pencere, sürüklenebilir paneller, özel masaüstü buton/input/dropdown ve dialog bileşenleri (`Hazır - Kullanıcı Testi Bekliyor`)

### Faz 2 - Çekirdek Not Motoru ve Doğrudan WYSIWYG Editör
- [ ] Ayrı düzenleme modu olmadan doğrudan sayfa üzerinde canlı WYSIWYG düzenleme (TipTap + Markdown) (`Hazır - Kullanıcı Testi Bekliyor`)
- [ ] Parantezsiz şık WikiLink kapsülleri (`[[...]]` gizli), Notion blokları (İlerleme Çubuğu, Açılır Kutu/Toggle, 2 Sütunlu Kart, Callout) ve Sayfa Kapağı (`Hazır - Kullanıcı Testi Bekliyor`)
- [ ] Sayfa üzeri serbest resim/metin katmanı (istediğin yere taşı, boyutlandır, eğ/döndür) + Yerel Resim Arka Planı Silici (`Hazır - Kullanıcı Testi Bekliyor`)
- [ ] Zengin görselleştirme araç çubuğu & sağ tık menüsü (`Hazır - Kullanıcı Testi Bekliyor`)
- [ ] Tam dosya/klasör CRUD, sağ tık menüsü & Çöp Kutusu (`Hazır - Kullanıcı Testi Bekliyor`)
- [ ] Günlük Not (`Ctrl+D`) ve akıllı Hazır Şablonlar (25 şablon, v0.12) (`Hazır - Kullanıcı Testi Bekliyor`)
- [ ] `Ctrl+K` Komut Paleti ve anlık arama (`Hazır - Onay Bekliyor`, sonraki adımda `tantivy` eklenecek)
- [ ] `Ctrl+Shift+Space` ile Hızlı Yakalama (Quick Capture) mini penceresi

### Faz 3 - Bağlantılar ve Gelişmiş Görselleştirme Merkezi
- [ ] Notion tarzı Galeri Görünümü & Zaman Çizelgesi (Timeline) Görünümü (`Hazır - Kullanıcı Testi Bekliyor`)
- [ ] Görsel Kanvas / Beyaz Tahta, Kanban Panosu, Tam Ekran Zihin Haritası & Sürüklenebilir Bilgi Grafiği (`Hazır - Kullanıcı Testi Bekliyor`)
- [ ] `[[WikiLink]]` çift yönlü bağlantı sistemi ve Backlinks (Geri Bağlantılar) paneli (`Hazır - Onay Bekliyor`)
- [ ] Otomatik bağlantı önerisi (benzer içerik/etikete göre ilgili notları önerme) (`Hazır - Kullanıcı Testi Bekliyor`)

### Faz 4 - Ausbildung Özel Özellikleri ve Paketleme
- [ ] Berufsschule / Betrieb etiketleme ve Zaman Çizelgesi (Timeline) görünümü
- [ ] Günlük yaşam ve teknik/Ausbildung modüler şablonları (tablo, kod, formül, kontrol listesi, PDF ekleme)
- [ ] Haftalık öğrenilenlerden otomatik Berichtsheft taslağı çıkarma
- [ ] Windows `.exe` / `.msi` kurulum paketinin derlenmesi ve GitHub yayını (`Derlendi - Kullanıcı Testi Bekliyor: lernkern.exe & LernKern_0.1.0_x64-setup.exe`)

### Faz 5 - Veri Güvenliği, Geri Alma (Undo) ve Depolama Optimizasyonu
- [ ] Not bazlı sürüm geçmişi (Snapshot / Tek tıkla eski sürüme geri alma) (`Hazır - Onay Bekliyor`)
- [ ] `zstd` ile sıkıştırılmış `.tar.zst` yedekleme ve son 5 yedek rotasyonu (`Hazır - Onay Bekliyor`)
- [ ] Ayarlar ekranında canlı disk kullanımı (MB/KB dağılımı) ve tek tıkla veri klasörünü açma (`Hazır - Onay Bekliyor`)
- [ ] Yetim dosya / eski geçmiş temizleyici (`Hazır - Onay Bekliyor`)

### Faz 6 - Sınırsız Renk Stüdyosu, Blok Tasarım Çeşitleri ve İleri Görselleştirme
- [ ] Açılır Kutu (`ToggleCard`) tıklama kapanma hatasının giderilmesi ve modern tasarım çeşitleri (`card`, `minimal`, `accent`, `glass`) eklenmesi (`Planlandı - Başlanıyor`)
- [ ] Özel Masaüstü Renk Stüdyosu (HSV/Doygunluk alanı, Hue çubuğu, Hex girişi, **Favori / Kayıtlı Renklerim** ve son kullanılanlar — browser default picker olmadan) (`Planlandı - Başlanıyor`)
- [ ] İlerleme Çubuğu (`ProgressBlock`) el ile yüzde ve `mevcut/hedef` kesir girişi, sürükleyerek ayar, sınırsız renk ve 4 tasarım çeşidi (`classic`, `gradient`, `segmented`, `radial`) (`Planlandı - Başlanıyor`)
- [ ] Yeni sayfa içi görselleştirme elementleri ve tasarım çeşitleri: Veri Grafiği (`ChartBlock`: Bar/Yatay/Pasta-Halka/Çizgi), KPI Metrik Kartları (`MetricBlock`), Adım/Zaman Çizelgesi (`StepsBlock`), Karşılaştırma Kartı (`CompareBlock`) ve Tasarım Alıntı Kartı (`QuoteBlock`) (`Planlandı - Başlanıyor`)
- [ ] Tablo, Callout ve Serbest Sayfa öğelerinde sınırsız renk ve tasarım çeşitliliği + Üst/Alt/Yan barların modern masaüstü görünümüne yükseltilmesi (`Planlandı - Başlanıyor`)
- [ ] Koyu Mod (Dark Mode) kalıcılığı (`localStorage` + disk tercihleri) + akıllı adaptif kontrast geçişi (`color-mix` ile pastel hücre/vurgu/yazı çakışmalarının çözülmesi) (`Planlandı - Başlanıyor`)

### Faz 7 - Notion Minimal Editör Mimarisi, Sağ Öğe Paneli ve Nötr Koyu Mod
- [x] TypeScript derleme hataları giderildi — `getHTMLFromFragment`, DOM `Node` tipi çakışması, `patchNodeAttrs` editor tipi, kullanılmayan importlar (`Hazır - Onay Bekliyor`)
- [x] Resim arka planı silici callback'leri (`onImageBgRemove`) temizlendi, `bgRemover` referansları kaldırıldı (`Hazır - Onay Bekliyor`)
- [x] Üst Word-tarzı bar kaldırıldı → Notion `doc-topbar` (breadcrumb + undo/redo + dock toggle) aktif (`Hazır - Onay Bekliyor`)
- [x] Sağ taraf Öğe Dock paneli (`element-dock`) CSS ile tam görünür; sürüklenebilir tile'lar (`Hazır - Onay Bekliyor`)
- [x] Blok gutter wrap (`.block-gutter-wrap`, `+` ve drag handle, `#2383E2` drop indicator) CSS eklendi (`Hazır - Onay Bekliyor`)
- [x] Yüzen seçim araç çubuğu (`.bubble-menu`) Notion stiline yükseltildi — açılır `Turn into`, B/I/U/S, hizalama, link, renk pop-over (`Hazır - Onay Bekliyor`)
- [x] Her bloğa özel hover popup (`.blk-hover-tools`) CSS ile tetikleniyor — callout, progress, toggle, viz bloklar (`Hazır - Onay Bekliyor`)
- [x] Koyu mod paleti gerçek Notion nötr tonlarına güncellendi (`#191919` / `#202020` / `#252525` / `#2F2F2F` / `#E6E6E6` / `#2383E2`) (`Hazır - Onay Bekliyor`)
- [x] Ferah Notion kanvası: `doc-sheet` A4 çerçevesi kaldırıldı, `doc-editor-area` geniş padding ile (`Hazır - Onay Bekliyor`)
- [x] Tablo stili varyantları CSS (default, striped, minimal, accent), hücre seçim rengi, koyu mod ink uyumu (`Hazır - Onay Bekliyor`)
- [x] Görselleştirme blokları CSS: ChartBlock, MetricBlock, StepsBlock, CompareBlock, QuoteBlock (`Hazır - Onay Bekliyor`)
- [x] Renk stüdyosu popover CSS (`cs-popover`, HSV canvas, hue bar, palette, kayıtlı renkler) (`Hazır - Onay Bekliyor`)
- [x] Slash menü ve block quick-insert menü CSS iyileştirildi (`Hazır - Onay Bekliyor`)
- [x] `Inter` font aktif (index.html), font-feature-settings ile tam Notion tipografisi (`Hazır - Onay Bekliyor`)
- [x] Vite + TSC build başarılı: `dist/assets/index.css` 65 KB, `dist/assets/index.js` 784 KB (`Hazır - Onay Bekliyor`)
- [ ] Kullanıcı tarafından test edilmedi (`Onay Bekliyor`)

## Güncelleme Geçmişi
- **2026-12-01 (14):** Uygulama kapanma hatası teşhis edildi — eski `.exe` yeni CSS'i görmüyordu. Sorun: Tauri release build eski `dist/` gömüyordu. `npx tauri build` yeniden çalıştırıldı, `Finished 2 bundles` — `LernKern_0.6.0_x64-setup.exe` (2.40 MiB) ve `LernKern_0.6.0_x64_en-US.msi` (3.45 MiB) üretildi. CSS layout hatası da düzeltildi (`doc-inner` padding, `editor-scroll` flex, `tiptap-host` max-width). İkinci temiz build aktarımda.
- **2026-12-01 (11):** Yeni faz (Faz 6) plana eklendi: Toggle aç/kapa hata düzeltmesi, özel Masaüstü Renk Stüdyosu + Kayıtlı Palet, İlerleme Çubuğu manuel yüzde + kesir + tasarım çeşitleri, yeni sayfa içi görselleştirme blokları (`Chart`, `Metric`, `Steps`, `Compare`, `Quote`) ve barların görsel modernizasyonu planlandı.
- **2026-12-01 (10):** `v0.6.0` geliştirmeleri tamamlandı ve `cargo test` (3/3) + `npm run build` başarıyla geçti: Sürüklenebilir/boyutlandırılabilir/silinebilir satır içi resimler, hücre renkli + birleştirilebilir tablolar, blok sol tutamacı (`⋮⋮`) ile sürükle-bırak sıralama, öğeye özel sağ tık menüleri, **Obje/Kement/Kutu/Yazı/Sihirli Silgi** arka plan silici, `ToggleCard` HTML blok düzeltmesi, otomatik kaydetme flush koruması ve `Projeler/ozellik-vitrini.md` vitrin notu eklendi. Bilgisayarda eski `lernkern.exe` açık olduğu için `.exe` derlemesi kapatılmasını bekliyor.
- **2026-12-01 (9):** `v0.5.0` derlendi (`lernkern.exe`, `LernKern_0.5.0_x64-setup.exe` 2.37 MiB, `LernKern_0.5.0_x64_en-US.msi` 3.40 MiB). Tüm emojiler kaldırılıp vektör SVG ikonlarla değiştirildi; sol dikey aktivite çubuğu (Activity Rail), taşmasız `+ Bloklar` / `+ Görsel & Tasarım` açılır menüleri, Craft/Notion tarzı ortalanmış Belge Sayfası (`.doc-sheet`), etiket yönetimi, Markdown dışa aktarma, Odak (Zen) modu ve yüzen metin seçim araç çubuğu (Bubble Menu) eklendi.
- **2026-12-01 (8):** `v0.4.0` derlendi (`lernkern.exe`, `LernKern_0.4.0_x64-setup.exe` 2.37 MiB, `LernKern_0.4.0_x64_en-US.msi` 3.40 MiB). Tarayıcı `<select>` ve `prompt()` kaldırılıp özel masaüstü kontrolleri eklendi; parantezsiz `WikiLink` kapsülleri, Notion Galeri/Zaman Çizelgesi/İlerleme Çubuğu/Toggle/Sayfa Kapağı, sayfada serbest taşınabilir/boyutlandırılabilir/eğilebilir görsel katmanı ve yerel resim/yazı arka planı silici eklendi.
- **2026-12-01 (7):** `v0.3.0` derlendi (`lernkern.exe`, `LernKern_0.3.0_x64-setup.exe` 2.36 MiB, `LernKern_0.3.0_x64_en-US.msi` 3.39 MiB). Ayrı düzenleme bölgesi kaldırılıp doğrudan TipTap WYSIWYG canlı editör + Görsel Kanvas (Whiteboard) + Kanban Panosu + Tam Ekran Zihin Haritası + Sürüklenebilir Bilgi Grafiği eklendi.
- **2026-12-01 (6):** `v0.2.0` masaüstü kabuğu ve tüm temel/ileri not özellikleri derlendi (`lernkern.exe`, `LernKern_0.2.0_x64-setup.exe` 2.17 MiB, `LernKern_0.2.0_x64_en-US.msi` 3.21 MiB). Kullanıcı testi bekleniyor.
- **2026-12-01 (5):** Masaüstü uygulaması hissi ve profesyonel not alma özellikleri planlandı: Çerçevesiz özel pencere, sürüklenebilir paneller, çoklu sekmeler, sağ tık menüleri, Çöp Kutusu, klasör/not yeniden adlandırma, sabitleme, Günlük Not, `/` komut menüsü, sürükle-bırak ekler, Outline/Global Graf ve `.tar.zst` yedek geri yükleme geliştirmeleri başlatıldı.
- **2026-12-01 (4):** Rust (`1.100.1`) kuruldu ve `npm run tauri build` başarıyla tamamlandı. `lernkern.exe`, `LernKern_0.1.0_x64-setup.exe` (2.07 MiB) ve `LernKern_0.1.0_x64_en-US.msi` (3.07 MiB) üretildi. Kullanıcı testi bekleniyor.
- **2026-12-01 (3):** `design-mockup.html` keskin butonlar ve animasyonlu sekmelerle yenilendi. Tauri v2 + Rust backend (`src-tauri/src/vault.rs`, `storage.rs`, `lib.rs`) ve TypeScript/Vite frontend (`src/main.ts`, `api.ts`, `style.css`) oluşturuldu. `npm run build` başarıyla test edildi; `.exe` derlemesi için bilgisayara `rustup` kurulumu gerekiyor.
- **2026-12-01 (2):** Elektroniker für Automatisierungstechnik alanına özel şablonlar, sürüm geri alma, `zstd` akıllı yedekleme ve Ayarlar/Depolama yönetimi Faz 5 olarak plana eklendi.
- **2026-12-01:** Proje fikri analiz edildi, özellik listesi ve geliştirme fazları oluşturuldu. Tasarım örneği (`design-mockup.html`) hazırlandı. Kullanıcı onayı bekleniyor.

### v0.6.1 — Hata Düzeltme Turu (2026-12-04)
- [x] Görsel: çift "Öğe Ekle" butonu, panel aç/kapa animasyonları (display:none sıçraması yerine), sidebar/sekme taşmaları, düz beyaz sayfa, tıklanabilir İçindekiler
- [x] Editör: Açılır kart (toggle) kaydederken içerik/biçim kaybı, callout içindeki kalın/italik bozulması, `> [!TIP]` uyarı blokları, art arda eklenen blokların birbirini silmesi
- [x] Slash menüsü: yazarak filtreleme, ↑↓/Enter, `/` tarih içinde tetiklenmiyor, başlık/liste/görev/alıntı komutları
- [x] Kaydetme: hata durumunda uyarı, kapanışta bekleyen kaydın yazılması, sekmeler/aktif not oturumdan geri yükleniyor, panel değişimlerinde editör yeniden kurulmuyor
- [x] Rust: başlangıç notları silinince geri gelmiyor, yol güvenliği, kod blokları başlık/etiket sayılmıyor, yeniden adlandırmada `[[Bağlantı]]`lar güncelleniyor, ek açma komut enjeksiyonu kapatıldı
- [x] Testler: `npm test` (vitest, 16 test) + `cargo test` (8 test)

### v0.7.0 — Notion Tarzı Arayüz (2026-12-04)
- [x] Notion yazı tipi (sistem fontu: Windows'ta Segoe UI) ve Notion renk paleti; internetten font indirme kaldırıldı
- [x] Kompakt üst çubuk: yol (Klasör / Not) solda; kapak, geçmiş, dışa aktar, sil "⋯" menüsünde
- [x] Blok soluna gelince "+" (alt satırda / menüsünü açar) ve "⋮⋮" (dönüştür, renk, çoğalt, taşı, sil) — artık imlecin değil o bloğun üstünde çalışıyor
- [x] Tüm blokların (grafik, KPI, adımlar, karşılaştırma, alıntı, ilerleme, açılır kutu, bilgi kutusu) eksik stilleri yazıldı; ayar düğmeleri sadece üzerine gelince yüzen araç çubuğunda
- [x] Tablo: üzerine gelince kayma hatası giderildi; altta/sağda "+" ile satır/sütun ekleme
- [x] Tablo kayıt hataları: hücredeki 2. paragraf kayboluyordu, renkli tablolarda kalın/italik bozuluyordu
- [x] Gerçek Sütunlar bloğu (2/3 sütun, içine her blok konabilir) — eski "2 sütun" tabloya dönüşüyordu
- [x] Renk stüdyosu hiç açılmıyordu (CSS .open sınıfı eklenmiyordu) — artık her blokta istenen her ton seçilebiliyor, sürükleyip bırakınca uygulanıyor
- [x] Blok renk kodları (#d97706 vb.) etiket olarak algılanıyordu
- [x] Masaüstü hissi: tarayıcı sağ tık menüsü, F5/Ctrl+R/Ctrl+P kapatıldı; Ctrl+F arama açar, Ctrl+tekerlek/Ctrl± yazı boyutunu değiştirir

### v0.8.0 — Klasör yönetimi, yeni bloklar, kurulum düzeltmesi (2026-12-05)
- [x] Klasör silme (içindeki notlar Çöp Kutusu'na gider, geri yüklenebilir) + onay penceresi; klasör yeniden adlandırma (sabitlemeler/geçmiş/sayfa tasarımı korunur)
- [x] Not taşıma: kenar çubuğunda sürükle-bırak, not menüsünde "Taşı…", başlık yolundaki klasöre tıklama, "⋯ > Başka klasöre taşı"; isim çakışmasında not ezilmez
- [x] "+" / "⋮⋮" tutamacı artık sayfanın her yerinden (kenar boşlukları, bloklar arası) fareye göre çıkıyor
- [x] Yeni bloklar: İçindekiler (canlı), Geri Sayım, Bağlantı Kartı (varsayılan tarayıcıda açılır), Alışkanlık Takibi (haftalık), Yapışkan Not
- [x] Profesyonel: Geri/İleri gezinme (Alt+←/→, fare yan tuşları), Tam genişlik sayfa, Ctrl+Shift+↑/↓ blok taşıma, Klavye kısayolları (Ctrl+/), not bağlantısını kopyalama
- [x] Kurulum: masaüstü kısayolu artık sorulur (varsayılan işaretsiz), Başlat menüsünde "LernKern Kaldır" kısayolu, kurulum Türkçe
- [x] Testler: vitest 25/25, cargo test 10/10

### v0.9.0 — Kısayollar, sürükle-bırak, blok menüsü, yeni görsel öğeler (2026-12-05)
- [x] Not sürükleme Tauri'de çalışmıyordu (`dragDropEnabled` HTML sürükle-bırakı yutuyordu) → kapatıldı; dosya bırakma ve blok sürükleme de bundan etkileniyordu
- [x] "Taşı…" gibi alt menü açan öğeler aynı tıklamayla kapanıyordu → düzeltildi (başlık yolundaki klasör menüsü de)
- [x] Kısayollar: Türkçe klavyede Ctrl+/ = Ctrl+Shift+7 (numaralı liste) çakışması giderildi; F1 kısayol listesi, Ctrl+Shift+L kenar çubuğu, Numpad +/− yazı boyutu; liste yeniden yazıldı
- [x] "[[" yazınca not öneri menüsü (↑↓ Enter), yoksa yeni bağlantı oluşturur
- [x] "+" artık ayrı blok seçici: arama kutulu menü, not içine "/" yazmaz, dışarı tıklayınca kapanır; "/" menüsü de dışarı tıklayınca kapanır
- [x] Bağlantı kartı yeniden tasarlandı (kart / tek satır / kapaklı, favicon, renkli önizleme); kartın her yerine tıklayınca tarayıcıda açılır; düzenle modu; boşken Backspace siler
- [x] Atom blokların sağ tık / ⋮⋮ menüsü bazen komşu bloğu hedefliyordu → bloğu DOM'dan bulur; her yeni blokta "Sil" düğmesi
- [x] Üzerine gelince çıkan blok araç çubukları bloğun içine alındı (yarısı kesilmiyor)
- [x] Yeni bloklar: Kanban Panosu, Kart Izgarası, Başlık Bandı, Puanlama; grafik: Pasta + Radar; Geri sayım (Kart/Büyük/Sade), İçindekiler (Sade/Kart/Numaralı), Alışkanlık (Kutucuk/Nokta/Isı haritası, seri sayısı, ilerleme çubuğu)
- [x] "Ausbildung Panosu — Görsel Öğeler Vitrini" notu (Projeler) tüm öğelerle; mevcut kasalara bir kez eklenir
- [x] Testler: vitest 29/29, cargo test 11/11

## v0.9.1 — Block drag & drop reliability
- Root cause: the block handle put the block index in `text/plain`; ProseMirror also handled the drop and pasted that number ("2") into the page, shifting indices so the wrong block could move. Now own drags use custom MIME types (`application/x-lernkern-move/-block/-kanban`) and `editorProps.handleDrop` swallows them.
- `reorderTopBlock` uses one delete+insert step instead of replacing the whole document: other blocks keep their DOM/scroll, one Ctrl+Z undoes a move; moved block gets selected.
- Drop target = gap nearest the pointer by distance to the block (tall blocks no longer lose to small neighbours); no guide line on no-op positions; dragged block dimmed and used as drag image; auto-scroll near edges; stale hover context refuses to drag; ProseMirror drop cursor hidden during block drags.
- Ctrl+Shift+↑/↓ also moves a selected visual (atom) block.
- Kanban: reorder within a column (drop on a card = before it), drag state reset on dragend, payload never pasted into the page.
- Dock tiles no longer carry a text/plain payload.

## v0.9.2 — Stuck drag frame & stuck text toolbar
- Blue dashed frame: `.editor-scroll` (file-attach drop zone) added `drag-over` on every dragover, block moves included; the editor's block drop calls stopPropagation, so the zone's drop handler never removed it. Now only `Files` drags show it, dragleave ignores moves between children, and capture-phase window drop/dragend/blur always clear it.
- Text bubble toolbar: was only hidden on ProseMirror selection changes. `refreshBubble()` now hides it for NodeSelection (atom blocks, e.g. after a move), empty/collapsed selection, unfocused editor or selection scrolled out of view; repositions on scroll; hides on editor blur (unless focus goes into the toolbar), outside mousedown, Escape, window blur, block drag start and editor destroy (note switch).

## v0.10.0 — Images, annotations, stickers, page design
- Images: paste/drop/multi-file insert at the drop point, other files become `📎` links (open on click), new image toolbar (S/M/L/Full, align, delete), left/right/corner resize with a size badge, broken-image placeholder.
- Sidebar/tab bar no longer re-render on every autosave (memoized HTML) — fixes the flickering note title.
- Note picker for links (Ctrl+Shift+K, bubble link button, `/Nota Bağlantı`, dock) — no text selection needed.
- Arrow annotations (handwriting fonts, colours, draggable arrow tip) and draggable sticky notes on the page overlay.
- Sticker panel (top bar): 30 offline labels, offline emoji, online Fluent Emoji library (~1600, MIT) — only visible thumbnails are fetched; inserted stickers are saved into Ekler.
- Page design panel: 16 covers, 12 page patterns.
- New blocks: flashcards, timeline, gauges, week plan (each with variants). Fixed flashcard attribute clashing with the card-grid marker (`data-deck`).

## v0.10.1 — Floating-note toolbar, block polish, 3 new blocks
- Floating note / annotation / sticker toolbar now sits outside the item (not rotated, not faded, always on top); colour swatches no longer share the `ff-sw` class with the bottom-left resize handle; text being typed is kept when a toolbar button is used or the page is clicked.
- Handwriting fonts and font size were silently dropped (quotes in the font list ended the style attribute) — fixed.
- Overlay items are anchored to the text column (`design.anchor = "column"`, older designs converted on load), so notes and arrows follow the text when the window or sidebar changes width.
- Page patterns and the overlay layer now cover the whole note, not only the first screen (`.doc-sheet` grows with content).
- Flashcard grid/list and gauge bar variants clashed with inner class names (`fc-grid`, `fc-list`, `gg-bar`) — variant classes are now `fcv-*` / `ggv-*`; gauge bar variant is a compact row list; gauge edit row no longer jumps and stays while typing.
- Week plan: tasks wrap instead of being clipped, days stay on one row (scroll on narrow pages), delete button floats.
- New blocks: Odak Zamanlayıcı (pomodoroBlock), Öncelik Matrisi (matrixBlock, drag tasks between quadrants), Kelime Listesi (vocabBlock, der/die/das colours, test mode, table/cards).

## v0.10.2 — Shortcut reference, dark patterns, icon labels, week plan redesign
- Shortcut window (F1 / Ctrl+/): all 58 shortcuts in 8 groups (general, insert & links, text, blocks, markdown auto-format, menus, page items, block fields) with search. Ctrl+Shift+L no longer also left-aligns text in the editor.
- Page patterns work in dark mode: the theme's `background: … !important` rule wiped them; pattern selectors are stronger now and use light strokes on dark. Pattern previews in the design panel follow the theme. `color-scheme` follows the theme (date pickers, scrollbars).
- Label stickers: emoji replaced by vector line icons, text measured with canvas so icons never overlap; 30 → 76 labels in 6 groups (Durum, Öncelik, Öğrenme, Ausbildung, Planlama, Geri bildirim) with search; two per row in the panel.
- Week plan redesigned (`wk2-*`): dates and week range, today badge, per-day progress, tag chips, quick-add field (Enter keeps adding), drag tasks between days, emptied task removes itself; views Sütun / Satır / Liste, toggles for weekend and dates, "Bitenleri temizle", "İşaretleri sıfırla"; wraps to rows on narrow pages.
- Vocabulary title/head selectors left on the old `vc-` prefix (white input in dark mode) — fixed.

## v0.11.0 — Workspace views rebuilt, sample animal notes
- New `src/studios.ts` replaces the old gallery / timeline / kanban / mind map / graph views (`visualizer.ts` keeps only the canvas). Every view has a one-line hint saying what it is for; filters and options are remembered (localStorage).
- Gallery: cover = first picture of the note, else the page-design cover, else the banner colours, else a folder colour with the initial; search, folder chips, tag chips, sort (last edited, A–Z, longest, most linked), card size S/M/L, group by folder, covers on/off; cards show tags, task progress, links out / backlinks, relative edit time, pinned badge.
- Timeline, two modes. "Tarihler": every date written in the notes (countdown blocks, timeline-block events, dated tasks `2026-12-20` / `20.12.2026`, dated lines) grouped as overdue / today / next 7 days / months / later, with the next item highlighted; dated tasks can be ticked right there (writes the note). "Not akışı": notes by edit day with a 14-day activity bar, times, thumbnails.
- Knowledge graph: force-directed layout, node size by link count, folder colours with a legend that hides folders, hover highlights neighbours, click opens a side panel (links out, backlinks, missing notes), double-click opens the note, drag nodes, pan, wheel zoom, fit, re-layout, find, optional tag nodes, hide unlinked notes. Labels keep their size at any zoom. Browser demo now computes link edges too.
- Kanban: search, scope (all notes / open note / one folder), quick add into the open note, date chips (overdue in red), tag chips, column highlight on drag, empty-column hints, collapsible done column.
- Mind map: note picker (no need to leave the view), two-sided layout with measured text, `###`/list items and visual blocks become leaves (`+N daha`), fits the window, SVG export with theme colours inlined.
- Sample notes (folder `Hayvanlar`, installed once like the showcase, never re-created after deletion): "Hayvanlar Alemi — Keşif Defteri", "Kutup Ayısı", "Ahtapot", linked to each other, with three SVG illustrations in `Ekler` (`lk-ornek-*.svg`), page covers and most block types.
- Fixes: metric cards clipped long values (the delta pill now wraps; an empty pill only shows on hover); `fitTextarea` no longer throws where `CSS` is missing (tests).
- Tests: 41 frontend (sample notes load and round-trip, date extraction, snippet), 11 Rust (sample notes installed once).

## v0.12.0 — Smart note templates
- The old four templates (daily, technical, meeting, empty, written by Rust) are gone. `create_note` now only writes the heading; page content comes from the new library `src/templates.ts`.
- 25 templates in five groups, each a full page built from the visual blocks, with headings, a cover / pattern, tags and a suggested folder (created when missing). Dates (countdowns, timelines, dated tasks, week numbers) are filled from today.
  - Almanca: grammar topic, Redemittel phrase bank, mistake log, German diary, language exam prep, formal letter.
  - Ausbildung & okul: lesson / Lernfeld note, Berichtsheft week, exam prep, project / work order.
  - Günlük hayat: recipe, shopping list, weekly meal plan, Behörde tracker, monthly budget, travel plan, doctor appointment, flat search / moving.
  - Planlama: daily plan, weekly plan, goals, meeting.
  - Kişisel: book / film note, habit tracker, ideas / brainstorm; plus an empty page.
- New-note picker (`src/templatePicker.ts`, Ctrl+N, all "new note" buttons, folder context menu): category rail with "recently used", search, cards, a preview of what the page contains, title and folder fields. Typing a title picks a matching template ("Mercimek çorbası tarifi" → recipe, "Anmeldung" → Behörde); once a card is clicked, the title only suggests. An empty title uses the template's own title. Arrow keys move through the cards, Enter creates, double-click creates.
- Fix: an empty task item (`- [ ]` with nothing after it) lost its checkbox after a save and reload; the editor now keeps it.
- Fix: in the browser demo a second note with the same title overwrote the first.
- Tests: 70 frontend (every template opens in the editor, round-trips stably, keeps all its blocks and task boxes; title suggestions; dates; empty tasks), 11 Rust.

## v0.13.0 — Everyday blocks, 8 more templates
- Nine new blocks (`src/lifeBlocks.ts`, styles in `src/life.css`), each with a title, colour, several looks and hover tools like the other blocks; all in the `/` menu and the element dock:
  - Malzemeler: ingredient list with a serving stepper; amounts recalculate (250 g for 4 → 312,5 g for 5), "save this serving" / "back to original", tick off while cooking. Looks: list, 2 columns, cards.
  - Harcama takibi: date / what / category / amount rows, total, budget with remaining or "exceeded", warning bar, category split (stacked bar + list). Currency €, ₺, $, £, CHF. Looks: table, side by side, plain.
  - Fiil çekimi: verb + meaning, up to 4 tenses × 6 persons, note line, test mode hides the forms. Looks: table, cards.
  - Kontrol listesi: groups of items with per-group and overall progress (ring), hide done items, reset. Looks: cards, list, plain.
  - İrtibat kartı: people / offices with phone, e-mail, address, hours, note; copy buttons. Looks: card, compact.
  - Gün programı: time slots sorted by start, the current slot and free gaps marked, colour per slot, done ticks; times typed as 24-hour text ("7" → 07:00, "830" → 08:30) so they look the same in every system language. Looks: timeline, blocks (height by length), list.
  - Not ortalaması: weighted average with German 1–6, 0–100 or Turkish 1–5 scale, grade word, target check, failing grades in red. Looks: table, cards.
  - Sayaç: counters with goal and step (water, pages, sets). Looks: dots, ring, bar.
  - Günlük check-in: mood faces, energy, sleep, three good things, a note. Looks: card, compact.
- Templates: 8 new (verb study, grades & Zeugnis, expense book, event / party plan, workout plan, contracts & subscriptions with Kündigung steps, hour-by-hour day schedule, journal & mood) — 33 in total. Upgraded with the new blocks: recipe (scaling ingredients), shopping list (grouped checklist + receipt), Behörde (document checklist + contact card), budget (expense tracker), travel (packing groups + trip budget), doctor (practice card), flat search (landlord card + application documents), daily plan (schedule, counters, evening check-in).
- Fix: dropdowns (folder choice in the new-note window and everywhere else) open upwards when there is no room below, so no option is cut off.
- Tests: 92 frontend (every new block draws and round-trips; serving maths; expense totals; weighted average; time input; all 33 templates), 11 Rust.

## v0.14.0 — "Yaptıklarım": history of what was done in a note
- Every save is compared with the previous version of the note. Ticks, unticks, new and removed items, renames, counter steps, new values and spendings in the blocks (habits, week plan, checklist, kanban, priority matrix, timeline, vocabulary, day schedule, counters, focus timer, ratings, gauges, progress bar, grades, check-in, expenses) and in plain `- [ ]` tasks become small events with their time. Colours, titles and looks are not recorded.
- Events wait 5 s (at most 30 s) in memory and are merged before they are written: a box ticked and unticked again leaves nothing, counter steps add up, a new item that is renamed while typing is stored once with its final name. They are written when you switch notes or close the app too.
- Storage: one append-only file per note in `.lernkern/stats/<note>.jsonl` with short keys (about 60–90 bytes per event). Moving or renaming a note takes its log along; a note deleted from the trash loses its log. New Rust commands: append, read, storage summary, delete one log, clean logs of deleted notes.
- Tracked blocks get an invisible id (`data-bid`, a copy gets a new one) and a "Geçmiş" button in their hover toolbar. Weekly blocks (habits, week plan) remember the week they belong to (`data-period`).
- "Arşivle ve sıfırla" (habits) and "Arşivle ve yeni hafta" (week plan) save the week's state as one summary line and start a new week; checklist, schedule and counter resets and "İşaretleri sıfırla" do the same. When a note opens in a new week with last week's marks still in it, a bar asks "Yeni hafta başladı — arşivleyip sıfırlayayım mı?" ("Şimdi değil" is remembered for that week).
- "Yaptıklarım" panel (top bar button, or the "Geçmiş" tab in the right panel): weeks (this week, last week, KW …) with days, ✓ done with time, ✗ week-plan items whose day passed without a tick, values (+6 Su, SPS 3 → 4, Market 12,50), habit week chips (Spor 4/7). Filters: block, done / not done, search, last 4 weeks / 3 months / all. Clicking the source jumps to the block. A block's "Geçmiş" button opens the panel filtered to that block. Marks already in the note before tracking started are shown too (without time).
- Storage window: "İstatistik kayıtları" with total size, events, notes, bytes per event, oldest record, raw size vs zstd size (and saving %), per-note table (events, size, last record, delete with confirm) and cleaning of logs from deleted notes. "İstatistik" also in the disk usage line.
- Tests: 109 frontend (block and task diffs, merging, archive summaries, day-by-day replay with missed items, new-week detection, ISO weeks), 12 Rust (append / read / measure / clean orphans).

## v0.15.0 — Statistics, smart storage, focus timer alarm
- Focus timer: when a period ends the alarm rings again every 4 s (at most 10 min) until "Alarmı durdur" or the play button is pressed; the block pulses meanwhile. The sound is generated in the app with Web Audio (no file, no internet). Fix: pausing during a break no longer resets the timer or jumps back to focus — the running state is kept per block id and survives redraws. A period that ended while the note was closed switches quietly.
- Week plan: dates are always shown (the "Tarihler" toggle is gone) and are the dates of the plan's own week. Archive / reset / clean live in one "Hafta ▾" menu with short explanations; the history button is icon-only, so the toolbar fits.
- Archive logic: archiving the week plan mid-week no longer counts items of days still to come as "not done"; such planned items are dropped from the history. Today's highlight shows only when the block belongs to the current week. Ticks on another day than planned show the real day ("Cmt 19:40"). Renaming a habit keeps its history.
- Storage window rebuilt (Genel / Notlar / Ekler / İstatistik / Yedekler): stacked size bar, per-note usage (note, attachments, versions, design, statistics), every attachment with status (used, canvas, only in trash, only in old versions, unused) and thumbnails. "Akıllı temizlik" lets you choose: unused attachments, leftover files of deleted notes, versions beyond the newest 3, all history. Old "Optimize" no longer deletes attachments still used in the trash, history or canvas — only truly unused ones. New Rust `report.rs` (storage report + selected cleanup).
- Statistics view (left rail "İstatistik"): this week vs last, completion %, streak, best day and hour, activity calendar, weekly bars, day/hour rhythm, note cards with sparklines; a note's detail shows each block's chart and its "Yaptıklarım" log.
- New "İstatistik" block (/istatistik): live chart of the note or one block — bars, calendar, summary cards or line (values like counters and gauges); 4 / 12 / 26 weeks.
- Tests: 115 frontend, 13 Rust.

## v0.16.0 — Focus timer notice & pinned timer, banner as heading, more designs
- Focus timer keeps running when you switch to another note. When a period ends, a notice slides in at the top ("Odak süresi bitti — mola zamanı", timer and note name) with "Git" (opens the note and scrolls to the timer) and "Durdur". Focus periods that end while the note is closed are added to its count when it opens again.
- New pin button on the timer: a small floating timer (time, progress ring, play/pause, skip, note link) stays in a corner while you browse other notes. It can be dragged anywhere; its place is remembered.
- Banner (Başlık Bandı) counts as a heading: its title is listed in the right "Başlıklar" panel and in the "İçindekiler" block, and clicking jumps to it. In the gallery the banner title names the card when the note has no "# " title (otherwise it is shown under the name), and the subtitle leads the description.
- Banner looks: 14 (new: Şeritli, Kareli, Dalga, Topografik, Geometrik, Puantiye, Halkalar, Gece ışığı, Kenar şerit, Çerçeve) and 12 colour palettes, chosen from one picker with previews.
- Page design: 15 new covers (Gün doğumu, Alacakaranlık, Gül, Nane, Narenciye, Kahve, Sis, Pastel bulut, Kuzey, Çizgili, Teknik çizim, Puantiye, Topografik, Geometrik, Defter) and 10 new page patterns (Dar çizgili, Cornell notu, Nota (porte), Sık nokta, Puantiye, Dama, Halkalar, Zikzak, Keten, Kara tahta); the panel is a compact 5-column grid.
- Tests: 117 frontend, 13 Rust.

## v0.17.0 — Library block, visible caret in blocks, free timer durations
- New "Kütüphane" block (/kütüphane, also in the block dock): a shelf of PDFs and other files. Drop files from the computer onto it (or use "Dosya ekle"); they are saved to Ekler like any attachment and open with their default app on click. Web links can be added too ("Bağlantı"). Items show type icons (PDF, DOC, XLS, CSV, PPT, image, audio, video, ZIP, EPUB, text, web) and pictures show a thumbnail. Rename and remove (the file stays in Ekler) on hover; drag to reorder. "Nottaki ekleri topla" moves the note's 📎 attachment links into the shelf.
- Five looks: Raf (books standing on shelves), Kutular (big icons), Kartlar (icon, type, size, date), Liste (compact table) and Etiketler (pills); accent colour.
- Storage report: attachment names written percent-encoded (spaces in links) or HTML-escaped (inside block data) now count as used, so cleanup never treats them as unused.
- Fix: the blinking caret (and the text selection) was invisible in fields inside blocks (task texts, titles …) because the editor hides them while a whole block is selected. Fields inside blocks now always show them.
- Focus timer: any duration — clicking "Odak" / "Mola" opens a small box to type minutes (focus 1–600, break 1–240), with −/+ and quick picks (15 dk … 2 sa). Long durations read as "1 sa 30 dk".
- Tests: 120 frontend, 14 Rust.

## v0.17.1 — Window could not be moved after dropping a file
- The title bar now moves the window with its own handler (startDragging) instead of Tauri's `data-tauri-drag-region`, which only reacts to a click count of exactly 1 or 2 — after a file was dragged in from Explorer WebView2 can report another count and the window stayed stuck. Empty parts of the whole bar (left and right too) move the window; double-click still maximizes.
- Saving and reading attachments, the storage report, cleanup and backups run off the main thread (async commands), so the window stays movable and responsive while a large PDF is saved.
- Tests: 120 frontend, 14 Rust.

## v0.17.2 — Library lost or doubled files when adding in several rounds
- Bug: every redraw of the library block added one more drop listener on the block element. Each old listener still held the list from its own draw, so dropping new files saved them several times and the last listener to finish won: earlier files vanished or came back twice, and Ekler got duplicate copies.
- Fix: the drop/drag listeners on the block are removed before each redraw (AbortController cleanup), and after an upload the files are added to the list as it is in the note at that moment, not to the list from when the upload began.
- Test: dropping two Word files and then a PDF keeps all three, in order, and saves each file exactly once. 121 frontend tests pass.

## v0.17.3 — Bug sweep and smoothness pass
- Checked: all 37 block types inserted and every toolbar pill clicked ~500 times with no console error; save→load round trip byte-identical; every view switched with no error; typing stays ~3 ms per key on the showcase note and 12–17 ms on a 91k-character note with 190 blocks.
- Notes are written through a temp file and a rename, so a crash or power loss mid-save cannot leave a half-written note (falls back to a direct write if another program holds the file).
- Attachments: two different files with the same name saved in the same second no longer overwrite each other ("name-2.pdf"); the name is claimed atomically because saving now runs off the main thread.
- Picture cache: kept under ~96 MB (oldest unused pictures dropped first) instead of growing for the whole session; the same picture requested twice at once is read from disk once.
- Note list, search, storage stats and the graph now run off the main thread, and the note list no longer walks .lernkern (history, backups, trash) and Ekler; .md files inside Ekler are no longer shown as notes.
- Tests: atomic write, same-name attachments, cache budget and shared reads. 124 frontend + 16 Rust tests pass.

## v0.18.0 — Locked notes, PDF export, attachments panel, focus timer tasks
- Locked notes: one master password (Argon2id) and a recovery key shown once (25 characters). A locked note, its earlier versions and the attachments only it uses are encrypted (XChaCha20-Poly1305); the file shows only the title (or "Kilitli not") and unreadable text. Title shown or hidden per note. Notes lock when the app closes; optional lock on minimise and after 5–60 idle minutes; "Şimdi kilitle" in the title bar. Lock screen in place of the note: password, "Parolamı unuttum" (recovery key + new password), "Notu parolasız sil" (to the trash). Locked notes keep no edit-history log; page designs are not encrypted.
- PDF export (note menu): the note exactly as it looks (cover, pattern, blocks, stickers, pictures embedded), A4, through WebView2's own printer.
- Ekler panel (sidebar): every saved file with search, type filters and "Kullanılmayan"; insert into the open note or its library block. Library block: "Ekler'den" button.
- Emptying the trash / deleting for good asks whether to also delete the attachments only those notes used.
- Focus timer: link a task (this note's open tasks first, others searchable, or "Genel odak"); after a work period "Görev bitti mi?" ticks it; session log per timer (today, this week, per task).
- Fixes: library block lost or doubled files when added in several rounds (0.17.2 follow-up test), PDF error texts were garbled.
- Tests: locking/saving/unlocking a note with versions and attachments, password/recovery, trash attachments, PDF file names, focus-timer task helpers. 128 frontend + 20 Rust tests pass.

## v0.18.1 — Focus alarm flashes the taskbar
- Checked: the focus-timer alarm is the app's only sound. It plays only after a timer the user started runs out (3 short tones every 4 s, at most 10 minutes) and always shows a notice card in the window. Timers are not kept across restarts, so nothing can ring after the app is reopened.
- While the alarm rings and the window is minimised or in the background, the taskbar button now flashes until the window is brought forward, so the sound can be traced to LernKern.

## v0.19.0 — Clock and calendar blocks, drop into columns
- Clock block (/saat): 6 looks (analog, digital LED panel, minimal, flip cards, rings, day/week/month/year progress bars). Settings: time zone (local or 18 cities, the offset to local time is shown), title, seconds, 12-hour (ÖÖ/ÖS). All clocks on a page share one timer.
- Calendar block (/takvim): 5 looks (month, mini, tear-off leaf, week strip, agenda with upcoming events). Monday first, today marked, optional KW week numbers, month/week/day navigation. Click a day to add, edit or delete events; events also appear in the Zaman Çizelgesi dated list.
- Both blocks lay themselves out from their own width (container queries), so they fit a full page and 2- or 3-column layouts without overflowing; checked down to ~95 px wide columns.
- Drag and drop: a block dragged from the right panel, or a top-level block moved by its handle, now lands inside the column under the pointer (the drop line shows the column width) instead of below the whole columns block.
- Tests: clock/calendar save-load (also inside columns), slash actions, calendar events in the dated list, moving a block into a column, time-zone and month-grid helpers. 135 frontend + 20 Rust tests pass.

## v0.20.0 — Series & film shelf
- New block "Dizi & Film Rafı" (/dizi, /film): search by name (Turkish titles work too, e.g. "esaretin bedeli"), click a result to add it with title, year, cast and poster. Series also get genres and a summary from TVmaze. Search uses IMDb's public search suggestions; if IMDb cannot be reached, series are still found on TVmaze. No account or key needed.
- Posters are copied into Ekler once (about 50 KB each), so the shelf looks the same offline; while offline the web address is kept and the copy is made the next time the app is online. A cover can also be chosen from a file or removed. In a locked note the copies are encrypted like other attachments.
- Per title: status (İzleniyor / İzlenecek / İzlendi / Bırakıldı, finish date set automatically), rating in half stars, favourite, season and episode counter for series, genres, own note. Filter tabs with counts, sort (last added, rating, name, year), "Ne izlesem?" random pick from the watch list, average rating in the header. Manual add when nothing is found.
- Five looks: Raf (poster shelf), Sinema (dark, with the series being watched as a large banner), Liste, Kartlar, Şerit (one scrolling row). All fit 2- and 3-column layouts.
- New Rust command cmd_web_get: HTTPS GET to four known hosts only (IMDb search, IMDb posters, TVmaze API and images), redirects checked against the same list, 12 MB limit, images returned as data URLs.
- Tests: IMDb/TVmaze parsing, Turkish search keys, filter/sort, save-load and status change in the editor, host allow-list, image sniffing; a network test (cargo test web -- --ignored) fetched a real search, a TVmaze lookup and a poster. 143 frontend + 22 Rust tests pass.

## v0.21.0 — Film night wheel, weather, travel map, watch log
- Fix: the hover toolbar of the clock, calendar and series & film shelf sat half outside the block; it now sits top right inside the block like every other block. The calendar's month arrows moved next to the month name (own row in narrow columns) so the toolbar never covers them.
- Watch log: the series & film shelf is tracked in "Geçmiş" / Yaptıklarım. Finishing a title, and every episode stepped forward (e.g. "Dark · S2 B6"), is logged as done; stepping back undoes it; a new season logs from episode 1; at most 30 episodes per save so a typo cannot flood the log. Rating and note edits are not logged.
- New block "Film gecesi çarkı" (/çark): spinning wheel, 2–24 options, typed or filled from the "İzlenecek" titles of the shelves in the note. The winner is chosen first and the wheel stops exactly on it; result card, last picks, option to take the winner off the wheel, one click to set it to "İzleniyor" on its shelf. Looks: Renkli, Neon, Sade, Afişli (posters in the slices). Reduced motion gives a short spin.
- New block "Hava Durumu" (/hava): place search and forecast from Open-Meteo (no account or key). The note stores only the place; the forecast is cached on the computer per place, shown offline (hourly forecast used for "now" when the cache is old) and refreshed at most every 30 minutes, one request per place. Hand-drawn SVG icons with soft gradients and gentle motion, faces in the "Sevimli" look; no emoji. Looks: Gökyüzü (colour by weather and time of day), Sevimli, Sade, Haftalık (7 days with range bars), Mini. °C/°F.
- New block "Seyahat Haritası" (/seyahat): world map (Natural Earth 1:110m, Equal Earth projection), click a country for Gezdim / Yaşadım / Gitmek istiyorum. Small states are dots. Turkish country names, search without accents, counts, % of the 195 states, per-continent bars, zoom buttons, drag to pan, Ctrl+wheel zoom. Looks: Klasik, Gece, Pastel, Kazı kazan (gold foil, visited countries show their colour), Liste. The map data (≈120 KB) loads only when a travel block is shown. Attribution shown in the block (Natural Earth, world-countries ODbL).
- Rust web allow-list: api.open-meteo.com and geocoding-api.open-meteo.com added.
- Tests: watch log diff, wheel geometry (stops on the chosen slice for every count and jitter), shelf fill, spin + remove + İzleniyor, Open-Meteo parsing, offline "now", WMO codes, icon ids, every weather look from cache, °C/°F, map data (195 states, shapes inside the frame), Turkish names and search, travel stats, zoom limits, popup marking, list look. 163 frontend + 22 Rust tests pass.

## v0.22.0 — Clock, calendar and shelf redesign; drag line; performance
- Fix: dragging a block from the right panel showed ProseMirror's own drop cursor next to our blue guide line; its colour was the text colour (white in the dark theme). It is now hidden during block drags and blue elsewhere.
- Fix: posters on the series & film shelf (and the wheel's result card) sat 10px too low, leaving a coloured stripe at the top: the editor's image margin applied inside the block.
- Fix: the mini calendar's arrows sat on a separate, spread-out row. All calendars now show "‹ Aralık 2026 ›" with the arrows around the title (right side free for the toolbar); "Bugün" appears only when you are away from today.
- Clock: watch-like analog dial (gradient face, bezel, all twelve numerals, tapered hands, counterweighted second hand, date window, digital time beside it when wide); digital panel with a weekday row and a seconds bar; minimal look with a greeting and a minute hairline; real split-flap tiles (the old digit folds down) in a dark housing; rings with clearer colours, date and legend; day bars with a sun/moon badge, one colour per bar and "time until midnight".
- Calendar: bigger title, today's cell tinted and weekends shaded in the month grid, "+" hint on hover, chips with an accent edge; mini with a soft header; tear-off with stacked pages, perforation and a "Bugün" tag; week with an accent bar on today; agenda as a timeline with a patterned today card.
- Shelf: posters stand on a wooden plank in "Raf", a thin status-mix bar under the header, coloured dots on the tabs, favourites as a heart tab (the tab row no longer breaks), numbered list, edge fade on the strip, buttons move to their own row (and fit narrow columns) instead of a tab breaking off.
- Performance: one shared clock timer that stops while the window is hidden; clocks scrolled out of view do no work and catch up when shown; only changed text is written each second; split-flap animation without forced layout; calendars wake once at midnight instead of checking every second; weather icon animations pause off screen; the travel map is parsed once and cloned (no 120 KB re-parse per change); posters are cached as blob URLs (short addresses, decoded once, no blinking on redraw; cleared with the attachment cache when a note locks).
- Tests: greeting and midnight countdown, midnight timer, hidden-window ticking, visibility fallback, dial numerals and date, weekday row, split-flap folds, calendar header and "Bugün", status mix and heart tab, blob URL fallback, map template cloning. 172 frontend + 22 Rust tests pass.

## v0.23.0 — Travel map redesign, wheel removed, shelf add panel, i18n groundwork, branded installer
- Travel map: sea margin above and below (Greenland and Siberia no longer touch the frame), progress ring with % of the world, country count, colour keys with counts (they are the legend now), zoom controls as one small pill (no longer covering a narrow map; "−" disabled at full view), search box with an icon on its own row, continents as small cards (3 / 2 / 1 per row by width), selected country outlined while its popup is open, softer sea gradients. Fixes: in the list look the search and continent names were squeezed into two columns in narrow blocks; on the scratch map some visited countries got a gold-like colour (hues now kept away from gold).
- Removed the "Film gecesi çarkı" block (slash item, panel tile, code, styles, tests). Existing wheel blocks in notes are no longer drawn.
- Series & film shelf, add panel: the "Hepsi / Film / Dizi" switch was squeezed to a few pixels and the search box slid over it. Cause: the mood block also used the class `.md-seg` (16 px wide); the shelf now uses its own names. New layout: header "Rafa ekle" with the switch and close button, search box with icon and a "Ara" button with a spinner, skeleton posters while searching, results three or more per row in narrow columns. The shelf plank no longer appears under search results.
- Language groundwork (no UI yet): `src/i18n`: Turkish is the source dictionary; English, German and Azerbaijani files only hold keys Turkish has (type-checked), and a missing translation falls back to Turkish. `t()`, `tn()` (plural forms per language), `fmtDate` / `fmtNumber` / `compareText` in the chosen language. Other languages load only when chosen. The choice is saved in the preferences file and applied at start-up. `npm run i18n` reports coverage; `npm run i18n -- <file>` lists hard-coded Turkish text in a file. Workflow in docs/dil-altyapisi.md.
- Installer: Tauri's NSIS template with the app's look: Segoe UI, a blue logo artwork on the welcome and finish pages, logo header on the inner pages, the app's text colour, smooth progress bar, own welcome and finish texts (Turkish and English), version in the footer, confirmation before cancelling. MSI gets matching images. New app icon: the lightning mark from the title bar on a blue tile (replaces the plain "L"). Artwork is HTML rendered by `src-tauri/windows/art/make-art.ps1`; see docs/kurulum.md.
- Tests: i18n (fallback, plurals, dates, remembered choice, key and placeholder checks), travel counts and map margin, shelf add panel class names, wheel removed. 177 frontend + 22 Rust tests pass.

## v0.24.0 — Own setup window, travel map removed, shelf polish
- Installer: no more NSIS/MSI. The same lernkern.exe is its own installer and uninstaller (like Kanca). Named "LernKern-Kurulum-….exe" (or run with --kur), it opens a 720×480 frameless window in the app's look and theme: blue side panel with logo, version and steps; folder field with "Değiştir…"; Start menu and desktop switches; a note that the notes folder is never touched; a live "LernKern is open" warning that locks the button until the app is closed; step-by-step progress; a done page with "open now". It updates in place (shows 0.23.0 → 0.24.0) and removes the old NSIS uninstaller, its Start menu entry and registry key. Installs per user under %LOCALAPPDATA%ProgramsLernKern (HKCU, no admin). Windows "Apps" runs --kaldir: the uninstall window, which can also remove settings and the web cache; the exe deletes itself after closing. The install folder also has uninstall.exe (a hard link to lernkern.exe, so no extra disk space) that opens the same uninstall window. --sessiz installs or uninstalls without a window. All texts are in the i18n "setup" group. The v0.23 NSIS template and artwork were moved out of the project. See docs/kurulum.md.
- Removed the "Seyahat Haritası" block (slash item, panel tile, code, map data, styles, tests). Existing travel blocks in notes are no longer drawn.
- Series & film shelf:
  - Clicking posters, stars or buttons (also double and triple clicks) no longer paints the block's text blue.
  - The search box had two outlines while typing (the editor's blue ring over the shelf's own); now there is one ring in the shelf's colour, and the same for the detail fields.
  - The add and detail panels open and close with a short motion instead of appearing at once.
  - The detail opens right under the row of the poster it belongs to, with a pointer and the poster outlined, instead of at the top of the block; it follows when the width changes.
  - Search results fade in one after another, panel shadows are softer, and "Ekle" toggles the panel.
- Tests: detail placement and one-time animation, no selection on presses (fields still selectable), travel removed, uninstaller file name. 172 frontend + 25 Rust tests pass.

## v0.24.1 — New logo
- New logo everywhere: a dark note page with a folded corner and a blue "L". It replaces the lightning tile as the app icon (exe, taskbar, Start menu, installed folder) and in the title bar and the setup window. One drawing, src/logo.ts, flat colours so it stays sharp at 16–20 px; the icon set is rendered from src-tauri/windows/art/icon.html.

## v0.24.2 — Icons refresh after an update
- Windows caches file icons by path, so after updating in the same folder (e.g. DevAppLernKern) the exe, taskbar and desktop shortcut kept showing the old logo. The installer now tells the shell that the exe, uninstall.exe, the folder and the shortcuts changed (SHChangeNotify: update item, update folder, association change) and rebuilds the icon cache with ie4uinit -show, like other installers. Uninstalling refreshes the desktop and Start menu the same way.

## v0.24.3 — Colour picker and selection fixes
- Colour picker in the selection toolbar: a press on the colour pad or a saved colour took the focus from the editor, so the toolbar (with the picker inside) closed under the mouse. The pick was lost, or a drag over the now hidden pad read a 0×0 box and gave black. Presses in the picker now keep the editor focus (only the hex field takes it), a drag over a hidden pad applies nothing, and the click after a drag released outside the picker no longer closes it.
- Highlight is set, not toggled: picking the same colour again (live apply on release, then "Uygula") used to remove the highlight.
- Selecting text: a press inside already selected text started dragging that text (only a moving caret was seen) and the selection worked only on the second try. The selection now collapses under the press first, so a drag always starts a new selection (double click and Shift+click unchanged). Moving selected text by dragging is no longer possible; blocks still move with the handle.
- Tests: picker presses keep focus, saved colour applies, no black from a hidden pad, highlight kept on a second pick, text colour set and cleared, selection collapse rules. 178 frontend + 25 Rust tests pass.

## v0.25.0 — German, first pages, and a language picker
- Language picker in the title bar: a small globe with the language code (TR / DE) opens a menu with each language in its own name and a check on the current one. Switching is instant: studio pages redraw; in the editor only the picker, the rail titles and the right panel's log update (the open note is not rebuilt). The choice is saved in the preferences file and used at start-up. Only Turkish and German are offered for now; English and Azerbaijani join when their pages are translated.
- Moved to the language files and translated into German: the statistics page (KPIs, calendar heat map, weekly bars, rhythm, note cards, block panels, empty state), the "Yaptıklarım" log it shows (also in the right panel), block kind names, the knowledge graph (toolbar, tips, legend, counts, detail panel) and the mind map (toolbar, empty states, prompt, toast, "+n more"). Text not translated yet stays Turkish.
- Dates, weekday and month names on these pages come from the chosen language (Intl), plurals follow its grammar ("1 Tag / 2 Tage"), sorting uses its rules.
- German texts were checked in the app for overflow; three were shortened to fit (KPI notes, mind map hint).
- Tests: German covers every key of these pages, charts / graph / mind map drawn in German, fallback to Turkish for untranslated text. 183 frontend + 25 Rust tests pass.

## v0.25.1 — German complete, logo, statistics and local time fixes
- German for everything outside the editor pages: title bar, side panels, status bar, right panel, search, history, trash, lock menu and dialogs, file / note / folder menus, shortcuts sheet, storage window, attachments window, the "Neue Notiz" window (all 34 template names, descriptions and contents via src/i18n/templateText.ts; the note a template creates keeps its Turkish sample content), confirm dialogs, colour studio and the visual canvas. Every canvas toolbar button now has a hover tip. Plurals and dates follow the chosen language.
- Logo: installs now write a versioned icon file (lernkern-<version>.ico) and point the desktop / Start menu shortcuts, existing taskbar and Start pins and the uninstall entry at it, so Windows cannot reuse the cached old logo; older icon files are removed. Takes effect with the next setup.
- Statistics: a renamed habit or task now keeps one history (the old name's entries move to the new name); episodes ticked within 10 minutes of adding a series are setup, not watching; edits shortly after midnight no longer mark the previous day's weekly plan items as missed (grace until 06:00 local); two quick saves of the same note can no longer count one change twice (each save is diffed against the content it replaced).
- Local time: the daily note in the demo, the timeline's "today" and the 14-day bars use the computer's local date (they used UTC, wrong around midnight east of Greenwich); day counts across daylight-saving changes are rounded.
- German for the note page: the editor (image toolbar, placeholder, date insert), slash menu, block panel, block and image context menus, wiki links and note picker, stickers (names and labels), page design (covers, paper patterns, fonts, free items) and every block: visual blocks, the moreBlocks family (kanban, flashcards, timeline, gauges, week plan, focus timer, matrix, vocabulary…), daily-life blocks (ingredients, expenses, conjugation, checklist, contacts, schedule, grades, counters, check-in), clock, calendar, weather, series & film shelf, library, focus timer pop-ups and task picker, statistics block. Month and weekday names, number formats, plurals and date ranges come from the chosen language (Intl); default texts of a new block are read when the editor is built, so they follow a language switch. Existing note content and the German sample content (Berufsschule, Bürgeramt…) stay as written.
- German for Galeri, Zaman Çizelgesi and Kanban (toolbars, sorting, cards, buckets, empty states, dates and plurals); a card moved to "In Arbeit" gets #doing outside Turkish (#devam still works).
- Backend messages in the chosen language: every Rust error and the browser demo errors go through src/i18n/errors.ts, which matches the Turkish Rust text (kept for the Rust tests) and shows the German one with its details; the setup window does the same. The daily note is created in the app language ("Tagesnotiz — 12.12.2026" with German headings), and the setup folder dialog has a German title.
- Tests: German note-page coverage (every editor/block key in German with its placeholders, no Turkish left in the block modules), German shell coverage, studios and backend messages (every Turkish Rust message has a German text), template texts, the four statistics fixes, DST, versioned logo file, daily note language, fair week comparison. 202 frontend + 27 Rust tests pass.

## v0.25.2 — check and statistics fixes

- Check after the v0.25.1 build: every block inserted in German, no Turkish left; the last leftovers fixed (flashcard "gewusst", timeline dates in the app language, unit "Stk.", duplicated note named "(Kopie)" in German, also in Rust). Statistics: "this week" is now compared with last week up to the same weekday (before: a half week against a whole one); the figure cards follow the width of the view, not of the window, so they no longer cut off; older last-activity dates show the year. The design picker no longer logs a missing-key warning for Windows font names.

## v0.25.8 — drawn covers and band looks, bug hunt

- **9 new note covers**, drawn instead of plain colour: Mountain skyline, Starry night (moon and stars), Memphis, Bokeh lights, Sea layers, Terrazzo, Leaves, Art Deco (gold scales), Sunburst. The SVG drawings come from a small `svg()` helper in `pageDesigner.ts`.
- **10 new band looks** for the heading band (they take the palette colours): Mountains, Layers, Starry, Sunburst, Memphis, Organic (blobs), Washi tape (paper with tape strips), Neon, Chevron, Confetti. **6 new palettes** (18 in all). Names in TR/DE/EN.
- Bug: the covers Waves, Confetti, Topographic and Geometric had no name key, so they showed in Turkish in German and English.
- Bug: in English the empty band text ("New section", "Write a short description") showed in the gallery as the note title.
- Bug: a .md file put straight into the notes folder (not in a sub folder) was missing from the sidebar, and renaming or copying it wrote to a wrong path. Such notes now have no folder (""), show in a "No folder" group, and rename/copy keep the note in its own directory (also for sub folders).
- File and folder names keep German letters readable: "Ärzte in der Straße" → `arzte-in-der-strasse` (was `rzte-in-der-stra-e`).
- Checked without findings: every view, all 8 sample notes, inserting all 55 blocks from the `/` menu (no console errors, same blocks after reload), search with special characters, HTML escaping, timers, clippy (style hints only).

## v0.25.7 — English, tour: steady handle step, scroll inside panels

- **English is complete** (`src/i18n/locales/en.ts`, every key of tr.ts, real one/other plurals) and offered next to Türkçe and Deutsch in the settings menu, the tour welcome card and the installer title bar (TR · DE · EN; a Windows set to English starts the installer in English). English names for the note templates (`templateText.ts`) and sticker labels; a new daily note in English gets an English title and headings (Rust `daily_body`). The installer size follows the language (13.3 / 13,3 MB). Tests: en and de have no missing keys, every en plural has a `one` form, templates are named in English; the fallback test now uses Azerbaijani.

- **Blokları taşı step no longer jumps**: the light follows the + and ⋮⋮ handle from line to line, but when the handle hides (the mouse leaves the page, towards the card) the light stays on the last line and the handle is shown there again — before, the light vanished, the card jumped to the middle and came back 0.6 s later. The card of this step (`steady`) sits beside the page or in a window corner out of the mouse's way and does not slide after the light.
- **Parts inside a scrolling list are scrolled into view**: `reveal()` now checks the visible area of every scrolling parent, not just the window, so the Grafik tile further down the element panel is scrolled to; it looks once more 450 ms later, while a panel is still opening.

## v0.25.6 — smarter tour, bug fixes

- **Tour follows what opens**: a step can name the menus and panels its button opens (`follow`); while one is shown the light covers it too and goes back to the button when it closes (Daha fazlası menu, page design panel, sticker panel, `/` menu, format bubble, `[[` picker, handle menu). Clicks on the tour card now close open menus like any other click; a panel that does not close by itself is closed when its step is left (`leave`).
- **Ring on the exact part** (`mark`): the right panel steps ring their tab, the view steps ring their rail button.
- **Handle step**: the tour hovers a line of the practice note so the + and ⋮⋮ buttons really show, lights them with the line, and shows them again if the mouse leaves. The `[[` step is now a try-it step too.
- While a window is open (new note, lock, a question) the tour steps aside; Enter/arrows only move the tour when nothing else has the focus, never on the canvas; Esc first closes an open panel or menu.
- Fixes: preference saves run one after another (a language change and a tour save at once could drop one); "Kilitli notlar" in the settings menu sets up a password when there is none (it opened settings that assume one); the save state in the status bar is kept as a key (was Turkish at start-up in German and stayed in the old language after a switch); the installer hides its language switch once installing is done (a change then would not reach the app).

## v0.25.5 — installer layout fix

- The language field pushed the installer page past its fixed 720×480 window: the parts were squeezed and the desktop shortcut switch was cut off. The TR | DE choice now sits as a small switch in the installer's title bar (hint as tooltip), and page parts never shrink (`.su-page > * { flex-shrink: 0 }`), so a long page scrolls instead.
- Two German installer texts shortened; every page (install, update, uninstall, "LernKern is open") fits at 720×480 in both languages.

## v0.25.4 — guided tour, settings menu, installer language

- **Guided tour** (`src/tour.ts`): 7 chapters, 31 steps, Turkish and German. A spotlight on the part, a card beside it. "Try it" steps (the `/` menu, selecting text) move on by themselves once done. Skip a chapter, pause (Esc), resume where you stopped, start any chapter.
- A welcome card offers the tour on start-up, at most twice. Progress lives in `prefs.json` under `tour`; an update never restarts it, chapters added later only get a "Yeni" badge.
- The tour opens a practice note; at the end it asks whether to keep it or move it to the trash.
- **Settings menu**: one gear in the title bar replaces the language picker, the theme button and Depolama. Inside: language (TR/DE), dark mode, storage, locked notes and the tour (start / continue n/31 / restart / pick a chapter). The lock button stays in the title bar.
- **Installer language**: TR/DE choice in the installer (default: the language of the existing install, else the Windows language). Texts switch at once; the choice is written to `prefs.json`, so the app opens in it. All installer texts are now in German; the German dictionary has no missing keys left.
- Tests: `tour.test.ts` (texts complete in both languages, welcome rules, progress and new chapters), Rust `installer_language_is_merged_into_the_preferences`.

## v0.25.3 — visual canvas rework

- Bug: writing in cards did not work. Every click rebuilt the whole board, so the double-click never reached the card. Now selection and dragging only change the elements they touch; double-click writes inside the card itself (Esc, Ctrl+Enter or a click outside saves).
- The board scrolls (it was cut off at the window edge), grows with the content, Ctrl+wheel zooms at the mouse, space+drag or the middle mouse button pans, and "fit" shows everything.
- New: several cards selected (Shift-click or dragging a frame), moved together, duplicated (Ctrl+D), nudged with the arrow keys; cards resized from the corner; undo/redo (Ctrl+Z / Ctrl+Y); arrows drawn by dragging from card to card, selectable, deletable and labelled (double-click); arrows meet the facing sides of the cards; no double arrows; circle and free text shapes; the decision card is a real diamond; pen colours and an eraser; a double-click on an empty spot starts a new note there.
- An emptied board stays empty (the sample cards came back before). SVG export now holds the cards and their text, not only the lines.
- Tests: canvas.test.ts (loading, arrow geometry, bounds, eraser distance, text wrapping, SVG export). 209 frontend tests pass.

## v0.25.9 — Azerbaijani, week plan drag fix, percent signs

- **Azerbaijani (Azərbaycanca)** is a full fourth language: az.ts translates every key; note templates, sticker labels, the Rust daily note and the installer (system language starting with "az") follow. The settings menu, the tour and the installer offer TR / DE / EN / AZ.
- **Week plan:** dragging a task between days selected all the text of the block (blue). The block no longer becomes a node selection when a drag handle inside it is pressed; draggable items cannot be text-selected; the old rule that painted every field blue now applies only to the field being typed in. The same fix covers kanban, matrix and library cards; the colour studio and the progress bar no longer select text while dragging.
- **Percent signs** follow the language everywhere (they were written as "%25" or "25%" by hand): statistics block, gauges, rings, pie and legend, habit score, expenses, weather, day bars, image resize badge.
- Tests: 219 frontend tests and 29 Rust tests pass (Azerbaijani completeness, templates, daily note).

## v0.25.9 — a richer daily note

- **Daily note (Ctrl+D)** is now a ready page instead of three empty headings (new `src/dailyNote.ts`): a band with the date and a short line for the day (the look changes with the weekday), three priority cards, to-dos with the **open tasks of the last daily note carried over**, a **"Coming up"** list of overdue, today's and next-days' dated tasks, countdowns and events from the other notes (each with a link to its note), the day schedule, focus timer, counters, weather, notes of the day, "something I learned", the evening mood check-in and tasks for tomorrow, plus a link back to the previous daily note.
- The schedule, focus timer, counters and weather come from the last daily note: own slots and counter names stay (unticked, back to zero), the weather place stays, and a block removed there does not come back.
- All texts in TR / DE / EN / AZ. The page is built in the app and handed to the backend (`cmd_open_daily_note` got a `body`); without it the short page is still written. Demo mode now uses the same file name as the backend.
- **Azerbaijani dates and numbers:** WebView2 has no Azerbaijani data, so dates came out as "2026 M12 16" and numbers as "1,234.5". The i18n layer now notices this and uses the Turkish patterns with Azerbaijani month and weekday names ("16 dekabr, çərşənbə", "1.234,5").
- Tests: dailyNote.test.ts (editor round trip, carried tasks, kept blocks, dated items, languages), Azerbaijani fallback formatting. 225 frontend and 29 Rust tests pass.

## v0.25.10 — faster start-up

- **The frame is drawn first.** The notes, folders and trash are asked for at once, while the preferences and the language load; the title bar and panels are drawn as soon as the language is there, and the last note fills them when it arrives. Until then the page stays blank (no "no notes yet" flash). The saved session (open tabs) is not written during that first frame, so it is never lost.
- **Less work at start and after every change:** the knowledge graph is built from the note list (`graphFromNotes` in api.ts, same result as the backend) instead of reading every note a second time; the storage size, which walks the whole vault, is measured after the screen is drawn and once per burst of changes, then written into the status bar and the settings menu.
- **No white flash:** the main window starts hidden in the colour of the theme and is shown by the page once its frame is drawn; the backend shows it anyway after 3 s if the page could not.
- **Less code at start:** galeri, zaman çizelgesi, kanban, grafik, zihin haritası, görsel kanvas, istatistik, depolama, yeni not penceresi, şablonlar and the daily note builder load on first use and quietly 2.5 s after start (main bundle 1,380 → 1,203 kB). A view whose code is still loading is drawn when it arrives, unless another view was chosen meanwhile.
- Three backend commands (preferences, lock status, trash list) no longer run on the window's main thread.
- Measured with the real exe (4 starts each): content on screen after ~715 ms instead of ~865 ms, and no white window before it.
- Checked: trash (move, badge, list, restore, delete one, empty all), storage size and window, every view cold and warm with fast switching, new note with a template, daily note, language switch inside a view, inspector graph and links, session restore, empty vault. graphFromNotes.test.ts added; 227 frontend and 29 Rust tests pass.


## v0.25.11 — free notes and boxes

- **A free note on the page can be written in with one click.** The free sticky note and the hand-written arrow note only started writing on a double click: once moved, a click selected them and typing went nowhere. A click without dragging now writes, with the caret where the note was clicked; dragging still moves it, Esc then Del still removes it. The tilted card opens its text box on a second click (the first picks it for its toolbar).
- **New free notes, cards and pictures land in view.** Their place was measured from the page edge but stored from the text column, so they appeared one margin further right; the tilted card and free pictures used a fixed spot that was behind the right panel in a narrow window.
- **A block put between two lines of a callout** splits the box exactly there, without an empty line left at the start of the lower half. A task list, list, heading, quote or code block picked inside a callout is a new line under the caret; the callout is no longer turned into it (the code block lost a line break on the way).
- **A line moved with its handle can be written in at once.** Typing a new line between others and then dragging it left the browser's caret where the line used to be: a click on the moved line could keep it there, and the typed letters went into the line that took its old place. After a move (handle drag, handle menu up/down, into a column) the caret is now in the moved block and the editor has the focus.
- **Dragging a block by its handle moves the block the handle was on** when pressed; a fast pull could move the next block instead.
- **Text typed in a block field (sticky note, vocabulary row, …) is kept** when the note is saved, switched or the window is closed while the field still has the focus; changes to free notes waiting to be written are saved on close too.
- blockInBox.test.ts added; 231 frontend tests pass.

## v0.25.11 — lighter saves and search

- **The note list keeps what it read.** Each plain note's title, tags, links, snippet, word count and search text stay in memory while the file keeps its change time and size (`vault.rs`, `collect_notes_in`). Listing, opening, saving and searching read only the files that changed; a locked note is always read anew (its title depends on the lock). Files the app writes (`write_atomic`) and a restored backup are read anew; notes deleted outside the app leave the memory.
- **A save updates only its own list entry** (`updateSavedNoteMeta` in `main.ts`) instead of asking for the whole list again; a new title or pin still reloads the list, so its order stays right.
- **The search reads each note once** (before: the list, then every file again).
- **Release build settings** (`Cargo.toml`): `lto`, one codegen unit, `strip`. Smaller exe; the release build takes longer. Panics still unwind.
- **Smaller start-up script:** the sticker panel loads the first time it is opened (`stickerMime.ts` holds its drag type), and the desktop build leaves out the browser demo's sample notes and pictures (`__LK_DEMO__`, false when `tauri build` sets `TAURI_ENV_PLATFORM`). Main script 1,219 KB → 1,133 KB.
- Left as they are, measured: turning the note into markdown on each key takes ~1 ms (~4 ms for a note ten times as long), so it is not delayed; pictures still come as data URLs (a new address form could reach saved notes through copy and paste and confuse the attachment clean-up).

## v0.26.0 — renaming and note names

- **Back/forward follow a renamed note or folder** (`remapNotePaths` in `main.ts`). Before, the history kept the old path and "back" skipped the renamed note.
- **No Windows device names as file names.** A note or folder called "CON", "NUL", "AUX", "PRN", "COM1"… got a file Windows treats as a device: the backend hung on it. Such names get "-not" (notes) or "_" (folders).
- **File names are capped at 80 characters**: a very long title gave a name Windows refuses.
- **Two notes never share a file.** New, renamed, copied and moved notes take "name-2.md", "name-3.md"… (`free_note_path`). Before, a time stamp with seconds was used: two notes made in the same second got the same name and the second wrote over the first.
- **A [[link]] to a missing title no longer opens another note with the same file name** ("C#" opened "C++", both "c.md"). A note whose heading was changed in the editor keeps its file name and old links still find it.
- **Typed titles are cleaned:** a leading "#", line breaks and "[[" / "]]" are removed (they made "# # Title" or broke every link to the note).
- **A folder name can change only its letter case** ("projeler" → "Projeler"); Windows saw it as an existing folder and refused.
- [[link]] rewriting after a rename uses the same safe write as a save.
- Browser demo: renaming changes the file name and follows [[links]] like the desktop app; folder names with spaces work.

## v0.26.0 — trash, tags, search in every language, README
- Restoring from the trash never overwrites a note that now has the same name: it gets a free name next to it. A trashed note's file name stays reserved (new notes get "-2"), so its history and page design wait for it; deleting a trash item for good no longer deletes the history of a live note with that name. A [[link]] still finds its note under a "-2" name.
- Deleting a folder that also holds other files (a PDF put there in the file explorer) is refused with their names, instead of deleting those files for good.
- Tags: removing a tag works when it is written as `**#tag**`, `(#tag)` or `#tag!`, and leaves code blocks alone; a typed tag that cannot be a tag ("12", "#!") is refused with a message (new key `doc.tagInvalid`). Demo tag reading now matches the backend.
- Finding text treats I, ı, İ and i as one letter (`foldCase` in src/textFold.ts, `fold_case`/`title_key` in vault.rs): "istanbul" finds "İstanbul", "ingenieur" finds "Ingenieur" (Turkish lower case made it "ıngenieur" in gallery, timeline, graph, kanban, history, attachments, templates), and `[[istanbul]]` links to the note "İstanbul" (backlinks, renames, graph).
- Browser demo: a new folder name with spaces works (`/s+/` was `/\s+/`); the setup preview shows the real version (`__LK_VERSION__` from tauri.conf.json).
- README in four languages (README.md English, README.tr.md, README.de.md, README.az.md) with the SmartScreen warning at the top, MIT LICENSE, and pictures for every language taken by `scripts/readme-shots/shoot.mjs` (headless Chrome over the DevTools protocol, sample notes per language in content.mjs) into docs/images/<lang>/.
- Tests: cargo 36 (+4), vitest 235 (+3).

## v0.26.0 — tags beside the note, smart search
- **"+ Add Tag" no longer writes into the note.** Tags added with the button are kept beside the note in `.lernkern/tags.json` (`own_tags` in NoteMeta; `cmd_set_note_tags`). They follow the note when it is renamed, moved, its folder renamed, copied, and through the trash (kept in the trash meta). `#tags` written in the text still work as before; "#Okul" and "#okul" count as one tag. Removing a tag takes it from both places.
- **The sidebar shows every tag**: before, only the first 14 were ever shown. Now the 14 most used, and "+N" for the rest; the tag filter ignores letter case.
- **Smart search (Ctrl+K)**, `src-tauri/src/search.rs` (and the same rules in `src/smartSearch.ts` for the browser demo): letters with marks and case do not matter ("calisma" → "Çalışma", "muller" → "Müller"), word order does not, a word may be its start ("haft"), small typos are forgiven (one in words of 4–7 letters, two in longer ones; in the text only from 6 letters, so short words do not match half the notes). Every query word must be found; title counts most, then tags, folder, text. The list shows the line around the match with the words marked, and matched tags. The text searched is the readable text: words inside blocks (kanban cards, chart labels) are found, block settings, links and picture data are not.
- README pictures: the setup window is taken with `setup.html?readme`, which shows no version, so the picture never needs taking again for a new version.
- Simulation round before 0.26.0: the search keeps each note's text ready (words, phrase) in the cache, 10–20× faster (2000 notes: 2–90 ms); one letter ("c" of "C#") must be a word of its own in the text, and a query with signs ("c#", "c++") ranks notes that have it so; the tag pills above the page follow a #tag typed in the text at once; a tag at the start of a line leaves no space; tags of notes deleted outside the app are forgotten by the storage clean-up; browser demo: a copy keeps the text, Turkish letters in new note file names.
