<p align="center">
  <img src="docs/images/logo.png" width="96" alt="LernKern logosu">
</p>

<h1 align="center">LernKern</h1>

<p align="center">
  <b>Okul, iş ve günlük hayat için sakin, çevrimdışı bir not uygulaması.</b><br>
  Doğrudan sayfaya yaz, canlı bloklar ekle, notlarını birbirine bağla ve haftanı tek bakışta gör.
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <b>Türkçe</b> ·
  <a href="README.de.md">Deutsch</a> ·
  <a href="README.az.md">Azərbaycanca</a>
</p>

<p align="center">
  <img alt="Windows 10 / 11" src="https://img.shields.io/badge/Windows-10%20%7C%2011-2383e2?style=flat-square">
  <img alt="Çevrimdışı çalışır" src="https://img.shields.io/badge/%C3%A7evrimd%C4%B1%C5%9F%C4%B1-%C3%A7al%C4%B1%C5%9F%C4%B1r-0f7b6c?style=flat-square">
  <img alt="4 dil" src="https://img.shields.io/badge/diller-EN%20%C2%B7%20TR%20%C2%B7%20DE%20%C2%B7%20AZ-9065b0?style=flat-square">
  <img alt="MIT lisansı" src="https://img.shields.io/badge/lisans-MIT-d9730d?style=flat-square">
  <img alt="Tauri ve Rust ile yapıldı" src="https://img.shields.io/badge/Tauri%20%2B%20Rust-555?style=flat-square">
</p>

> [!WARNING]
> **Kurulum dosyasını açınca Windows bir uyarı gösterecek.** LernKern ücretsiz bir proje ve ücretli bir kod imzalama sertifikasıyla imzalanmadı. Bu yüzden Windows yayımcıyı henüz tanımıyor.
>
> Mavi **"Windows bilgisayarınızı korudu"** penceresi açılınca önce **Ek bilgi**'ye, sonra **Yine de çalıştır**'a tıkla.
>
> Tarayıcın da indirilen dosyayı saklamak isteyip istemediğini sorabilir: **Sakla** / **Koru** seç.
>
> [Bunun nedenini ve dosyanın nasıl kontrol edileceğini oku ↓](#smartscreen)

<p align="center">
  <img src="docs/images/tr/editor.webp" alt="LernKern: kapaklı, bantlı ve istatistik kartlı bir haftalık pano notu" width="100%">
</p>

---

## İçindekiler

- [LernKern nedir?](#what-is)
- [İndirme ve kurulum](#download)
- [Windows uyarısı (SmartScreen)](#smartscreen)
- [Uygulamada bir tur](#tour)
- [Notların güvende](#safety)
- [Klavye kısayolları](#shortcuts)
- [Gizlilik](#privacy)
- [Geliştiriciler için](#developers)
- [Lisans](#licence)

---

<a id="what-is"></a>

## 💡 LernKern nedir?

LernKern bilgisayarın için bir not uygulaması. Bir belgede olduğu gibi doğrudan sayfaya yazarsın ve ihtiyacın olan yere **bloklar** eklersin: görevler, tablolar, grafikler, hafta planı, odak sayacı, bilgi kartları ve daha birçoğu. Notlar birbirine bağlanabilir; zamanla kendi küçük bilgi bankana dönüşürler.

Almanya'daki Ausbildung öğrencileri ve öğrenciler için yapıldı (*Berufsschule*, *Berichtsheft*), ama okul, iş, dil öğrenme, tarifler, taşınma ya da haftayı planlamak için de aynı derecede iyi çalışır.

**Tek resimde nasıl çalıştığı:**

```mermaid
flowchart LR
    A["✍️ Sen yazarsın<br/>metin, görevler, #etiketler"] --> B["🧩 Bloklar<br/>hafta planı, grafikler,<br/>kanban, sayaç …"]
    A --> C["🔗 Bağlantılar<br/>[[başka bir not]]"]
    B --> D[("📁 Not klasörü<br/>sade Markdown dosyaları<br/>Belgeler\LernKern_Vault")]
    C --> D
    D --> E["👀 Görünümler<br/>galeri · zaman çizelgesi · kanban<br/>bilgi grafiği · zihin haritası"]
    D --> F["📊 İstatistik<br/>biten görevler, seriler,<br/>takvim"]
    D --> G["🛟 Güvenlik<br/>sürümler · çöp kutusu<br/>yedekler · kilit"]
```

Temel fikirler:

| | |
|---|---|
| 📝 **Sayfaya yaz** | Ayrı bir düzenleme modu yok. Blok eklemek için `/` yaz ya da satırın yanındaki **+**'ya tıkla. |
| 📁 **Dosyaların senin** | Her not `Belgeler\LernKern_Vault` içinde normal bir Markdown (`.md`) dosyası. İstediğin düzenleyiciyle açabilir, kopyalayabilir ya da yedekleyebilirsin. |
| 🔗 **Bağlantılı düşünme** | Başka bir nota bağlantı için `[[` yaz. Her not, kendisine hangi notların bağlandığını gösterir. |
| 🏷️ **Etiketler** | Notun herhangi bir yerine `#okul` ya da `#tarif` yaz ya da sayfanın üstündeki **+ Etiket Ekle** ile yazıya dokunmadan etiket ekle. Etiketler kenar çubuğunda ve tüm görünümlerde çıkar. |
| 🔍 **Akıllı arama** | `Ctrl+K` yazım hatalarında ve Türkçe harfler olmadan da bulur: `haftlik plan` yazınca "Haftalık Çalışma Planı", `calisma` yazınca "Çalışma" gelir. En iyi sonuçlar üstte, eşleşen kelimeler işaretli. |
| 🌙 **Sakin tasarım** | Açık ve koyu tema, Notion benzeri düzen, sade ve derli toplu. |
| 🌍 **Dört dil** | Türkçe, Deutsch, English ve Azərbaycanca. Başlık çubuğundan istediğin an değiştir. |
| ✈️ **Çevrimdışı** | Hiçbir şey bir yere gönderilmez. Hesap yok, bulut yok, takip yok. |

---

<a id="download"></a>

## 📥 İndirme ve kurulum

> [!NOTE]
> LernKern **Windows 10 ve Windows 11 (64 bit)** üzerinde çalışır. Microsoft Edge WebView2 bileşenine ihtiyaç duyar; Windows 10 ve 11'de zaten yüklüdür. Yönetici izni gerekmez.

En yeni sürümü **[Releases sayfasından](https://github.com/KamilAhmedov/LernKern/releases/latest)** indir. İki dosya var:

| Dosya | Nedir | Kimin için |
|---|---|---|
| `LernKern-Setup-<sürüm>.exe` | **Kurulum.** LernKern'in kendi kurulum penceresini açar, Başlat menüsüne ekler, istersen masaüstüne kısayol koyar. Eski sürümün üzerine günceller. | Çoğu kişi için |
| `LernKern-Portable-<sürüm>.exe` | **Taşınabilir uygulama.** Hiçbir şey kurulmaz: çift tıkla ve açılsın. Notların yine `Belgeler\LernKern_Vault` içine kaydedilir. | USB bellek, denemek, okul ya da iş bilgisayarı |

**Adım adım kurulum:**

1. `LernKern-Setup-<sürüm>.exe` dosyasını indir.
2. Dosyayı aç. Windows SmartScreen uyarısını gösterir: **Ek bilgi → Yine de çalıştır**'a tıkla ([neden?](#smartscreen)).
3. Kurulum penceresinde klasörü (varsayılan uygundur) ve masaüstü kısayolu isteyip istemediğini seç.
4. **Kur**'a tıkla. Bitince **LernKern'i şimdi aç** açık kalsın ve **Bitir**'e tıkla.

<p align="center">
  <img src="docs/images/tr/setup.webp" alt="LernKern'in kurulum penceresi" width="620">
</p>

- **Güncelleme:** yeni kurulum dosyasını indirip çalıştır. Kurulumunu bulur ve örneğin `0.25 → 0.26` gösterir. Notlarına dokunulmaz.
- **Kaldırma:** *Windows Ayarlar → Uygulamalar → LernKern → Kaldır*. Notların `Belgeler\LernKern_Vault` içinde kalır; o klasörü sen silmedikçe silinmez.

---

<a id="smartscreen"></a>

## 🛡️ Windows uyarısı (SmartScreen)

İnternetten indirilen bir programı açtığında Windows iki şeye bakar: program bir kod imzalama sertifikasıyla **imzalanmış mı** ve **daha önce birçok kişi tarafından indirilmiş mi**? LernKern ücretli sertifikası olmayan genç ve ücretsiz bir proje (bu sertifikalar yılda birkaç yüz euro tutuyor). Bu yüzden Windows bu mavi pencereyi gösterir. Bu, **virüs bulunduğu anlamına gelmez**.

<p align="center">
  <img src="docs/images/smartscreen-tr.png" alt="1. adım: Ek bilgi'ye tıkla. 2. adım: Yine de çalıştır'a tıkla." width="100%">
</p>

1. **Ek bilgi**'ye tıkla.
2. Uygulamanın indirdiğin `LernKern-Setup-….exe` olduğunu kontrol et, sonra **Yine de çalıştır**'a tıkla.

Windows bu dosya için seçimini hatırlar. Uyarıyı yalnızca yeni bir sürümde tekrar görürsün.

<details>
<summary><b>Tarayıcı da uyarıyor ("sık indirilen bir dosya değil")</b></summary>

<br>

- **Microsoft Edge:** indirilenler listesinde dosyanın yanındaki **⋯** → **Sakla** → **Daha fazla göster** → **Yine de sakla**.
- **Google Chrome:** indirilenler listesinde **Sakla** / **Koru**'ya (ya da **⋮** menüsündeki indirme seçeneğine) tıkla.
- **Firefox:** genelde uyarı yok; varsa indirmeler panelinden izin ver.

</details>

<details>
<summary><b>Dosyanın gerçek dosya olduğundan nasıl emin olurum?</b></summary>

<br>

- LernKern'i **yalnızca bu deponun Releases sayfasından** indir.
- Her sürümde, her dosyanın **SHA-256 özeti** yazılıdır. PowerShell ile karşılaştırabilirsin:

  ```powershell
  Get-FileHash .\LernKern-Setup-0.26.0.exe -Algorithm SHA256
  ```

  Çıkan uzun kod Releases sayfasındakiyle birebir aynı olmalı.
- Kaynak kodun tamamı bu depoda: okuyabilir ve [uygulamayı kendin derleyebilirsin](#developers).
- Antivirüsün dosyayı yanlışlıkla işaretlerse lütfen bir issue aç.

</details>

---

<a id="tour"></a>

## 🧭 Uygulamada bir tur

### ✍️ Metinden fazlası olan bir sayfa

Başlıklar, listeler ve görevler her düzenleyicideki gibi çalışır; `#`, `-` ya da `[]` gibi Markdown kısayolları sen yazarken biçime dönüşür. **Blokları** `/` ile, satırın yanındaki **+** ile ya da **Öğe Ekle** panelinden ekle. Her blok **⋮⋮** ile sürüklenir; çoğunun birkaç tasarımı ve serbest renkleri var.

<p align="center">
  <img src="docs/images/tr/blocks.webp" alt="Not içinde kanban panosu, yol haritası, görevler ve alışkanlık takibi" width="100%">
</p>

<p align="center">
  <img src="docs/images/tr/charts.webp" alt="Not içinde sütun grafiği, halka grafiği, radar grafiği ve tablo" width="100%">
</p>

<details>
<summary><b>Tüm bloklar (50'den fazla)</b></summary>

<br>

| Grup | Bloklar |
|---|---|
| **Metin ve yapı** | başlıklar, listeler, görev listeleri, alıntılar, kopyalama düğmeli kod, renkli ve birleştirilebilir hücreli tablolar, 2 ya da 3 sütun, açılır kutu, bilgi kutuları (bilgi · ipucu · uyarı · başarı), içindekiler, ayırıcı çizgi, başlık bandı |
| **Görselleştirme** | veri grafiği (sütun, yatay, pasta, halka, çizgi, radar), KPI kartları, ilerleme çubuğu (4 tasarım ya da "18 / 25"), göstergeler, adım akışı, karşılaştırma, alıntı kartı, kart ızgarası, puanlama |
| **Planlama** | hafta planı (görevler günler arasında sürüklenir), kanban panosu, öncelik matrisi, zaman çizelgesi, gün planı, takvim, geri sayım, saat, odak sayacı (Pomodoro), alışkanlık takibi, gruplu kontrol listesi |
| **Öğrenme** | bilgi kartları, testli kelime listesi, fiil çekimi, not ortalaması, sayaç |
| **Günlük hayat** | günlük durum (ruh hali, enerji, uyku), bütçeli harcama takibi, porsiyona göre değişen malzemeler, kişi kartı, hava durumu, afişli dizi ve film rafı, PDF ve dosyalar için kütüphane |
| **Serbest tasarım** | resimler (yapıştır, bırak, boyutlandır), taşınıp eğilebilen serbest resimler, yapışkan notlar, el yazısı ok notları, çıkartmalar, sayfa kapakları ve arka plan desenleri, bağlantı kartları |

</details>

### 📅 Haftanı planla

**Hafta planı** bu haftayı tarihleriyle gösterir; görevler bir günden diğerine sürüklenebilir. Yanında: oturumlarını sayan bir **odak sayacı**, bir **takvim**, bir **gün planı** ve ayı bütçenle karşılaştıran bir **harcama takibi**. **Günlük not** (`Ctrl+D`) bugünün sayfasını açar; son günlerin açık görevleri de taşınır.

<p align="center">
  <img src="docs/images/tr/planner.webp" alt="Hafta planı, odak sayacı ve takvim" width="100%">
</p>

<p align="center">
  <img src="docs/images/tr/planner2.webp" alt="Gün planı, harcama takibi ve günlük durum" width="100%">
</p>

### 🧩 Hızlı başlangıç için şablonlar

**Yeni Not** (`Ctrl+N`) 30'dan fazla hazır sayfa açar: dilbilgisi konusu, kullanışlı kalıplar, sınav hazırlığı, *Berichtsheft* haftası, ders notu, proje, tarif, alışveriş listesi, haftalık yemek planı, resmi mektup ve dahası. Her şablon bloklarla dolu gerçek bir sayfadır: sadece doldur. Başlık yazınca uygun bir şablon önerilir.

<p align="center">
  <img src="docs/images/tr/templates.webp" alt="Şablon seçici" width="100%">
</p>

### ➕ Öğe Ekle paneli

Tüm bloklar tek yerde, gruplar halinde. Birine tıkla ya da sayfada tam istediğin yere sürükle. Kapaklar, sayfa desenleri, çıkartmalar ve serbest resimler de burada.

<p align="center">
  <img src="docs/images/tr/dock.webp" alt="Bir notun yanında Öğe Ekle paneli" width="100%">
</p>

### 👀 Aynı notlar, birçok görünüm

Soldaki çubuk görünümler arasında geçiş yapar. Hepsi aynı notları okur: hiçbir şeyi iki kez girmen gerekmez.

| | |
|---|---|
| <img src="docs/images/tr/gallery.webp" alt="Galeri görünümü"><br>**Galeri** — notlar kapaklı kartlar olarak; klasöre ya da etikete göre süz. | <img src="docs/images/tr/timeline.webp" alt="Zaman çizelgesi"><br>**Zaman çizelgesi** — notlarındaki tüm tarihler: geri sayımlar, planlar, takvim kayıtları. |
| <img src="docs/images/tr/kanban.webp" alt="Kanban görünümü"><br>**Kanban** — tüm notlardaki tüm görevler tek panoda. | <img src="docs/images/tr/graph.webp" alt="Bilgi grafiği"><br>**Bilgi grafiği** — notlarının birbirine nasıl bağlandığı. |
| <img src="docs/images/tr/mindmap.webp" alt="Zihin haritası"><br>**Zihin haritası** — bir notun başlıkları ve listeleri harita olarak; istersen SVG olarak kaydedilir. | <img src="docs/images/tr/stats.webp" alt="İstatistik"><br>**İstatistik** — biten görevler, seriler, günlerinin takvimi ve en verimli saatlerin. |

Ayrıca bir **görsel kanvas** (serbest beyaz tahta) ve tüm panelleri gizleyen bir **odak modu** da var.

### 📊 İstatistik ve "Yaptıklarım"

LernKern işaretlediğin şeyleri — görevler, alışkanlıklar, hafta planı maddeleri, odak oturumları — fark eder ve bunları bir **takvim ısı haritasına**, **serilere**, **haftalık çubuklara** ve **günün ritmine** dönüştürür. **Yaptıklarım** (sağ paneldeki **Geçmiş** sekmesi de) not not neyi ne zaman yaptığını listeler.

### 🌍 Diller ve temalar

Başlık çubuğundan **Türkçe, Deutsch, English ya da Azərbaycanca** seç: kurulum penceresi ve rehberli tur dahil tüm uygulama anında değişir. Tema (açık ya da koyu), dil, depolama ve tur ayarlar menüsünde (⚙). Yazı boyutu `Ctrl` + `+` / `−` ile değişir, her not kendi **⋯** menüsünden tam genişlikte gösterilebilir. Kısa bir **rehberli tur** temel şeyleri bir alıştırma notu üzerinde gösterir.

---

<a id="safety"></a>

## 🔒 Notların güvende

| | |
|---|---|
| 💾 **Otomatik kayıt** | Her değişiklik bir an içinde kaydedilir. Dosyalar güvenli yazılır (önce geçici bir kopya, sonra yer değiştirir); bir çökme yarım bir not bırakamaz. |
| 🕓 **Sürümler** | LernKern her notun eski sürümlerini saklar. **⋯ → Sürüm geçmişi**'ni aç ve birini tek tıkla geri yükle. |
| 🗑️ **Çöp kutusu** | Silinen notlar ve klasörler önce çöp kutusuna gider ve geri yüklenebilir. |
| 📦 **Yedekler** | Tek tıkla tüm not klasörü sıkıştırılmış bir yedeğe (zstd) paketlenir; son 5 yedek saklanır ve geri yüklenebilir. |
| 🔐 **Kilitli notlar** | Tek tek notları bir ana parolayla kilitle. **XChaCha20-Poly1305** ile şifrelenirler; anahtar parolandan **Argon2id** ile üretilir. Parolanı unutursan kurtarma anahtarı yardımcı olur. Kilitli notlar bir süre sonra ya da pencere simge durumuna küçültülünce yeniden kapanır (ayarlanabilir). |
| 🧹 **Depolama** | Depolama sayfası neyin yer kapladığını gösterir; eski sürümleri ve kullanılmayan ekleri temizler, ama yalnızca sen onaylarsan. |

---

<a id="shortcuts"></a>

## ⌨️ Klavye kısayolları

| Kısayol | Ne yapar |
|---|---|
| `Ctrl` `K` | Tüm notlarda ara (yazım hatası olsa da bulur) |
| `Ctrl` `N` | Yeni not (şablonlarla) |
| `Ctrl` `D` | Bugünün günlük notu |
| `/` | Blok menüsü |
| `[[` | Bir nota bağlantı (önerilerle) |
| `Ctrl` `Shift` `K` | Listeden bağlanacak notu seç |
| `F2` | Notu yeniden adlandır |
| `Alt` `←` / `→` | Önceki / sonraki not |
| `Ctrl` `Shift` `↑` / `↓` | Bloğu yukarı / aşağı taşı |
| `Ctrl` `\` | Kenar çubuğunu göster / gizle |
| `F1` | Tüm kısayollar |

---

<a id="privacy"></a>

## 🕊️ Gizlilik

- Hesap yok, bulut yok, analiz yok, reklam yok.
- Notların **senin** bilgisayarındaki dosyalar: `Belgeler\LernKern_Vault`.
- LernKern yalnızca birkaç blok için ve yalnızca sen onları kullanınca internete çıkar:
  - **Hava durumu:** tahmin [Open-Meteo](https://open-meteo.com)'dan.
  - **Dizi ve film rafı:** afişler ve bilgiler [TVmaze](https://www.tvmaze.com) ve IMDb'den.
  - **Çıkartmalar:** çıkartma kütüphanesi (Microsoft'un [Fluent Emoji](https://github.com/microsoft/fluentui-emoji)'si) Iconify / jsDelivr'den yüklenir.
  - **Bağlantı kartları:** bağlantılı sitenin küçük simgesini gösterir; sayfanın kendisi yalnızca tıklayınca tarayıcında açılır.

---

<a id="developers"></a>

## 🛠️ Geliştiriciler için

LernKern **[Tauri 2](https://tauri.app)** (Rust) ve **[Tiptap](https://tiptap.dev)** düzenleyicili **TypeScript** ile yapıldı. Bir arayüz çatısı kullanılmıyor: görünümler sade TypeScript ve CSS.

```text
src/                 uygulama: düzenleyici, bloklar, görünümler, istatistik, diller (tr, de, en, az)
src/setup/           kurulum penceresi (adında "setup" geçen aynı exe kurulum olarak açılır)
src-tauri/src/       Rust: not klasörü, arama, sürümler, çöp kutusu, yedekler, şifreleme, PDF, kurulum
scripts/readme-shots bu README'deki resimleri çeken betik
docs/                kurulum, dil altyapısı ve istatistik notları
```

**Kaynaktan çalıştırma** ([Node.js](https://nodejs.org) 20+ ve [Rust](https://rustup.rs) gerekir):

```powershell
npm install
npm run tauri dev      # anında yenilenen uygulama
npm run dev            # yalnızca web kısmı, tarayıcıda örnek notlarla (http://localhost:1420)
npm test               # arayüz testleri (vitest)
cd src-tauri; cargo test
npm run tauri build    # yayın exe'si: src-tauri/target/release/lernkern.exe
```

Yayın exe'si uygulamanın tamamıdır. `LernKern-Setup-<sürüm>.exe` adlı kopyalar kurulum penceresini, başka adlar uygulamayı açar (bkz. [docs/kurulum.md](docs/kurulum.md)).

**Bu README'nin resimleri:** `npm run dev` başlat, sonra
`node --experimental-websocket scripts/readme-shots/shoot.mjs` çalıştır (Chrome ya da Edge gerekir). Geçici bir tarayıcı profilini her dilde örnek notlarla doldurur ve resimleri `docs/images/<dil>/` içine kaydeder.

---

<a id="licence"></a>

## 📄 Lisans

LernKern [MIT lisansı](LICENSE) ile ücretsiz ve açık kaynaktır.
