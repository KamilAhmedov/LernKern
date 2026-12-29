<p align="center">
  <img src="docs/images/logo.png" width="96" alt="LernKern loqosu">
</p>

<h1 align="center">LernKern</h1>

<p align="center">
  <b>Məktəb, iş və gündəlik həyat üçün sakit, internetsiz işləyən qeyd tətbiqi.</b><br>
  Birbaşa səhifəyə yaz, canlı bloklar əlavə et, qeydlərini bir-birinə bağla və həftəni bir baxışda gör.
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.tr.md">Türkçe</a> ·
  <a href="README.de.md">Deutsch</a> ·
  <b>Azərbaycanca</b>
</p>

<p align="center">
  <img alt="Windows 10 / 11" src="https://img.shields.io/badge/Windows-10%20%7C%2011-2383e2?style=flat-square">
  <img alt="İnternetsiz işləyir" src="https://img.shields.io/badge/internetsiz-i%C5%9Fl%C9%99yir-0f7b6c?style=flat-square">
  <img alt="4 dil" src="https://img.shields.io/badge/dill%C9%99r-EN%20%C2%B7%20TR%20%C2%B7%20DE%20%C2%B7%20AZ-9065b0?style=flat-square">
  <img alt="MIT lisenziyası" src="https://img.shields.io/badge/lisenziya-MIT-d9730d?style=flat-square">
  <img alt="Tauri və Rust ilə hazırlanıb" src="https://img.shields.io/badge/Tauri%20%2B%20Rust-555?style=flat-square">
</p>

> [!WARNING]
> **Quraşdırma faylını açanda Windows xəbərdarlıq göstərəcək.** LernKern pulsuz layihədir və ödənişli kod imzalama sertifikatı ilə imzalanmayıb. Buna görə Windows naşiri hələ tanımır.
>
> Mavi **"Windows protected your PC"** pəncərəsi açılanda əvvəlcə **More info**, sonra **Run anyway** düyməsinə bas (Windows türkcədirsə: **Ek bilgi → Yine de çalıştır**, rusca: **Подробнее → Выполнить в любом случае**).
>
> Brauzer də faylı saxlamaq istəyib-istəmədiyini soruşa bilər: **Keep** (saxla) seç.
>
> [Bunun səbəbini və faylın necə yoxlanacağını oxu ↓](#smartscreen)

<p align="center">
  <img src="docs/images/az/editor.webp" alt="LernKern: üz qabığı, bannerı və statistik kartları olan həftəlik panel qeydi" width="100%">
</p>

---

## Mündəricat

- [LernKern nədir?](#what-is)
- [Yükləmə və quraşdırma](#download)
- [Windows xəbərdarlığı (SmartScreen)](#smartscreen)
- [Tətbiqdə qısa gəzinti](#tour)
- [Qeydlərin təhlükəsizdir](#safety)
- [Klaviatura qısayolları](#shortcuts)
- [Məxfilik](#privacy)
- [Proqramçılar üçün](#developers)
- [Lisenziya](#licence)

---

<a id="what-is"></a>

## 💡 LernKern nədir?

LernKern kompüterin üçün qeyd tətbiqidir. Sənəddə olduğu kimi birbaşa səhifəyə yazırsan və lazım olan yerə **bloklar** əlavə edirsən: tapşırıqlar, cədvəllər, qrafiklər, həftə planı, fokus taymeri, bilik kartları və daha çoxu. Qeydləri bir-birinə bağlamaq olur; zamanla onlar sənin kiçik bilik bazana çevrilir.

Tətbiq Almaniyada Ausbildung keçənlər və tələbələr üçün hazırlanıb (*Berufsschule*, *Berichtsheft*), amma məktəb, iş, dil öyrənmək, reseptlər, köçmək və ya həftəni planlamaq üçün də eyni dərəcədə yaxşı işləyir.

**Bir şəkildə necə işlədiyi:**

```mermaid
flowchart LR
    A["✍️ Sən yazırsan<br/>mətn, tapşırıqlar, #teqlər"] --> B["🧩 Bloklar<br/>həftə planı, qrafiklər,<br/>kanban, taymer …"]
    A --> C["🔗 Bağlantılar<br/>[[başqa bir qeyd]]"]
    B --> D[("📁 Qeyd qovluğu<br/>sadə Markdown faylları<br/>Documents\LernKern_Vault")]
    C --> D
    D --> E["👀 Görünüşlər<br/>qalereya · zaman xətti · kanban<br/>bilik qrafı · zehin xəritəsi"]
    D --> F["📊 Statistika<br/>bitən tapşırıqlar, seriyalar,<br/>təqvim"]
    D --> G["🛟 Təhlükəsizlik<br/>versiyalar · zibil qutusu<br/>ehtiyat nüsxələr · kilid"]
```

Əsas fikirlər:

| | |
|---|---|
| 📝 **Səhifəyə yaz** | Ayrıca redaktə rejimi yoxdur. Blok əlavə etmək üçün `/` yaz və ya sətrin yanındakı **+** düyməsinə bas. |
| 📁 **Faylların sənindir** | Hər qeyd `Documents\LernKern_Vault` (Sənədlər) qovluğunda adi Markdown (`.md`) faylıdır. İstədiyin redaktorla aça, köçürə və ya ehtiyat nüsxəsini çıxara bilərsən. |
| 🔗 **Bağlı düşüncə** | Başqa qeydə bağlantı üçün `[[` yaz. Hər qeyd ona hansı qeydlərin bağlandığını göstərir. |
| 🏷️ **Teqlər** | Qeydin istənilən yerinə `#mekteb` və ya `#resept` yaz, yaxud səhifənin üstündəki **+ Teq Əlavə Et** ilə mətnə toxunmadan teq əlavə et. Teqlər yan paneldə və bütün görünüşlərdə çıxır. |
| 🔍 **Ağıllı axtarış** | `Ctrl+K` yazı səhvlərində və xüsusi hərflər olmadan da tapır: `hefte plan` "Həftə planı"nı, `muellim` və ya `muəllim` "Müəllim"i tapır. Ən yaxşı nəticələr yuxarıda, uyğun sözlər işarələnib. |
| 🌙 **Sakit dizayn** | Açıq və tünd mövzu, Notion-a bənzər düzülüş, yığcam və sadə. |
| 🌍 **Dörd dil** | Azərbaycanca, Türkçe, Deutsch və English. Başlıq zolağından istənilən vaxt dəyiş. |
| ✈️ **İnternetsiz** | Heç nə heç yerə göndərilmir. Hesab yoxdur, bulud yoxdur, izləmə yoxdur. |

---

<a id="download"></a>

## 📥 Yükləmə və quraşdırma

> [!NOTE]
> LernKern **Windows 10 və Windows 11 (64 bit)** üzərində işləyir. Ona Microsoft Edge WebView2 komponenti lazımdır; Windows 10 və 11-də o artıq var. Administrator icazəsi lazım deyil.

Ən yeni versiyanı **[Releases səhifəsindən](https://github.com/KamilAhmedov/LernKern/releases/latest)** yüklə. Orada iki fayl var:

| Fayl | Nədir | Kimin üçün |
|---|---|---|
| `LernKern-Setup-<versiya>.exe` | **Quraşdırıcı.** LernKern-in öz quraşdırma pəncərəsini açır, Başlat menyusuna əlavə edir, istəsən iş masasına qısayol qoyur. Köhnə versiyanı yerində yeniləyir. | Əksər istifadəçilər |
| `LernKern-Portable-<versiya>.exe` | **Portativ tətbiq.** Heç nə quraşdırılmır: iki dəfə bas və açılsın. Qeydlərin yenə də `Documents\LernKern_Vault` qovluğunda saxlanılır. | USB yaddaş, sınamaq, məktəb və ya iş kompüteri |

**Addım-addım quraşdırma:**

1. `LernKern-Setup-<versiya>.exe` faylını yüklə.
2. Faylı aç. Windows SmartScreen xəbərdarlığını göstərir: **More info → Run anyway** düyməsinə bas ([niyə?](#smartscreen)).
3. Quraşdırma pəncərəsində qovluğu (standart seçim uyğundur) və iş masası qısayolunu istəyib-istəmədiyini seç.
4. **Quraşdır** düyməsinə bas. Bitəndə **LernKern-i indi aç** açıq qalsın və **Bitir** düyməsinə bas.

<p align="center">
  <img src="docs/images/az/setup.webp" alt="LernKern-in quraşdırma pəncərəsi" width="620">
</p>

- **Yeniləmə:** yeni quraşdırıcını yüklə və işə sal. O, quraşdırmanı tapır və məsələn `0.25 → 0.26` göstərir. Qeydlərinə toxunulmur.
- **Silmə:** *Windows Parametrləri → Tətbiqlər → LernKern → Sil*. Qeydlərin `Documents\LernKern_Vault` qovluğunda qalır; o qovluğu özün silməsən, silinmir.

---

<a id="smartscreen"></a>

## 🛡️ Windows xəbərdarlığı (SmartScreen)

İnternetdən yüklənmiş proqramı açanda Windows iki şeyə baxır: proqram kod imzalama sertifikatı ilə **imzalanıbmı** və onu **artıq çox adam yükləyibmi**? LernKern ödənişli sertifikatı olmayan gənc və pulsuz layihədir (belə sertifikatlar ildə bir neçə yüz avroya başa gəlir). Buna görə Windows bu mavi pəncərəni göstərir. Bu, **virus tapıldığı mənasına gəlmir**.

<p align="center">
  <img src="docs/images/smartscreen-en.png" alt="1-ci addım: More info düyməsinə bas. 2-ci addım: Run anyway düyməsinə bas." width="100%">
</p>

1. **More info** düyməsinə bas.
2. Tətbiqin yüklədiyin `LernKern-Setup-….exe` olduğunu yoxla, sonra **Run anyway** düyməsinə bas.

Windows-un dilindən asılı olaraq düymələrin adı fərqlidir:

| Windows dili | 1-ci addım | 2-ci addım |
|---|---|---|
| English | **More info** | **Run anyway** |
| Türkçe | **Ek bilgi** | **Yine de çalıştır** |
| Русский | **Подробнее** | **Выполнить в любом случае** |

Windows bu fayl üçün seçimini yadda saxlayır. Xəbərdarlığı yalnız yeni versiyada yenidən görəcəksən.

<details>
<summary><b>Brauzer də xəbərdarlıq edir ("tez-tez yüklənən fayl deyil")</b></summary>

<br>

- **Microsoft Edge:** yükləmələr siyahısında faylın yanındakı **⋯** → **Keep** → **Show more** → **Keep anyway**.
- **Google Chrome:** yükləmələr siyahısında **Keep** düyməsinə bas (və ya **⋮** menyusundan faylı yenə də yüklə).
- **Firefox:** adətən xəbərdarlıq olmur; olsa, yükləmələr panelində icazə ver.

</details>

<details>
<summary><b>Faylın əsl fayl olduğuna necə əmin olum?</b></summary>

<br>

- LernKern-i **yalnız bu repozitoriyanın Releases səhifəsindən** yüklə.
- Hər versiyada hər faylın **SHA-256 yoxlama cəmi** yazılıb. PowerShell ilə müqayisə edə bilərsən:

  ```powershell
  Get-FileHash .\LernKern-Setup-0.26.0.exe -Algorithm SHA256
  ```

  Çıxan uzun kod Releases səhifəsindəki ilə tam eyni olmalıdır.
- Mənbə kodunun hamısı bu repozitoriyadadır: onu oxuya və [tətbiqi özün yığa bilərsən](#developers).
- Antivirusun faylı səhvən zərərli kimi göstərsə, xahiş edirik issue aç.

</details>

---

<a id="tour"></a>

## 🧭 Tətbiqdə qısa gəzinti

### ✍️ Mətndən artıq olan səhifə

Başlıqlar, siyahılar və tapşırıqlar hər redaktorda olduğu kimi işləyir; `#`, `-` və ya `[]` kimi Markdown qısayolları yazdıqca formata çevrilir. **Blokları** `/` ilə, sətrin yanındakı **+** ilə və ya **Element Əlavə Et** panelindən əlavə et. Hər blok **⋮⋮** ilə sürüşdürülür; çoxunun bir neçə dizaynı və sərbəst rəngləri var.

<p align="center">
  <img src="docs/images/az/blocks.webp" alt="Qeyd içində kanban lövhəsi, yol xəritəsi, tapşırıqlar və vərdiş izləyicisi" width="100%">
</p>

<p align="center">
  <img src="docs/images/az/charts.webp" alt="Qeyd içində sütun, halqa və radar qrafikləri və cədvəl" width="100%">
</p>

<details>
<summary><b>Bütün bloklar (50-dən çox)</b></summary>

<br>

| Qrup | Bloklar |
|---|---|
| **Mətn və quruluş** | başlıqlar, siyahılar, tapşırıq siyahıları, sitatlar, kopyalama düyməli kod, rəngli və birləşdirilə bilən xanalı cədvəllər, 2 və ya 3 sütun, açılan qutu, məlumat qutuları (məlumat · məsləhət · xəbərdarlıq · uğur), mündəricat, ayırıcı xətt, başlıq bannerı |
| **Vizuallaşdırma** | məlumat qrafiki (sütun, üfüqi, dairə, halqa, xətt, radar), KPI kartları, irəliləyiş zolağı (4 dizayn və ya "18 / 25"), göstəricilər, addım axını, müqayisə, sitat kartı, kart şəbəkəsi, qiymətləndirmə |
| **Planlama** | həftə planı (tapşırıqlar günlər arasında sürüşdürülür), kanban lövhəsi, prioritet matrisi, zaman xətti, gün planı, təqvim, geri sayım, saat, fokus taymeri (Pomodoro), vərdiş izləyicisi, qruplu yoxlama siyahısı |
| **Öyrənmə** | bilik kartları, testli söz siyahısı, fel təsrifi, orta qiymət, sayğac |
| **Gündəlik həyat** | gündəlik vəziyyət (əhval, enerji, yuxu), büdcəli xərc izləyicisi, porsiyaya görə dəyişən inqrediyentlər, əlaqə kartı, hava, posterli serial və film rəfi, PDF və fayllar üçün kitabxana |
| **Sərbəst dizayn** | şəkillər (yapışdır, at, ölçüsünü dəyiş), daşınan və əyilən sərbəst şəkillər, yapışqan qeydlər, əl yazısı ilə ox qeydləri, stikerlər, səhifə üz qabıqları və fon naxışları, bağlantı kartları |

</details>

### 📅 Həftəni planla

**Həftə planı** bu həftəni tarixləri ilə göstərir; tapşırıqları bir gündən digərinə sürüşdürmək olur. Yanında: seanslarını sayan **fokus taymeri**, **təqvim**, **gün planı** və ayı büdcənlə müqayisə edən **xərc izləyicisi**. **Gündəlik** (`Ctrl+D`) bugünkü səhifəni açır; son günlərin açıq tapşırıqları da ora keçir.

<p align="center">
  <img src="docs/images/az/planner.webp" alt="Həftə planı, fokus taymeri və təqvim" width="100%">
</p>

<p align="center">
  <img src="docs/images/az/planner2.webp" alt="Gün planı, xərc izləyicisi və gündəlik vəziyyət" width="100%">
</p>

### 🧩 Tez başlamaq üçün şablonlar

**Yeni Qeyd** (`Ctrl+N`) 30-dan çox hazır səhifə açır: qrammatika mövzusu, faydalı ifadələr, imtahana hazırlıq, *Berichtsheft* həftəsi, dərs qeydi, layihə, resept, alış-veriş siyahısı, həftəlik yemək planı, rəsmi məktub və daha çoxu. Hər şablon bloklarla dolu əsl səhifədir: sadəcə doldur. Başlıq yazanda uyğun şablon təklif olunur.

<p align="center">
  <img src="docs/images/az/templates.webp" alt="Şablon seçicisi" width="100%">
</p>

### ➕ Element Əlavə Et paneli

Bütün bloklar bir yerdə, qruplar üzrə. Birinə bas və ya səhifədə dəqiq istədiyin yerə sürüşdür. Üz qabıqları, səhifə naxışları, stikerlər və sərbəst şəkillər də buradadır.

<p align="center">
  <img src="docs/images/az/dock.webp" alt="Qeydin yanında Element Əlavə Et paneli" width="100%">
</p>

### 👀 Eyni qeydlər, çoxlu görünüş

Soldakı zolaq görünüşlər arasında keçid edir. Hamısı eyni qeydləri oxuyur: heç nəyi iki dəfə yazmaq lazım deyil.

| | |
|---|---|
| <img src="docs/images/az/gallery.webp" alt="Qalereya görünüşü"><br>**Qalereya** — qeydlər üz qabıqlı kartlar kimi; qovluğa və ya teqə görə süz. | <img src="docs/images/az/timeline.webp" alt="Zaman xətti"><br>**Zaman xətti** — qeydlərindəki bütün tarixlər: geri sayımlar, planlar, təqvim qeydləri. |
| <img src="docs/images/az/kanban.webp" alt="Kanban görünüşü"><br>**Kanban** — bütün qeydlərdəki bütün tapşırıqlar bir lövhədə. | <img src="docs/images/az/graph.webp" alt="Bilik qrafı"><br>**Bilik qrafı** — qeydlərinin bir-birinə necə bağlandığı. |
| <img src="docs/images/az/mindmap.webp" alt="Zehin xəritəsi"><br>**Zehin xəritəsi** — qeydin başlıqları və siyahıları xəritə kimi; istəsən SVG kimi saxlanılır. | <img src="docs/images/az/stats.webp" alt="Statistika"><br>**Statistika** — bitən tapşırıqlar, seriyalar, günlərinin təqvimi və ən məhsuldar saatların. |

Bundan başqa **vizual kətan** (sərbəst ağ lövhə) və bütün panelləri gizlədən **fokus rejimi** də var.

### 📊 Statistika və "Gördüklərim"

LernKern işarələdiyin şeyləri — tapşırıqları, vərdişləri, həftə planı bəndlərini, fokus seanslarını — görür və onları **təqvim istilik xəritəsinə**, **seriyalara**, **həftəlik sütunlara** və **günün ritminə** çevirir. **Gördüklərim** (sağ paneldəki **Keçmiş** bölməsi də) qeyd-qeyd nəyi nə vaxt etdiyini göstərir.

### 🌍 Dillər və mövzular

Başlıq zolağından **Azərbaycanca, Türkçe, Deutsch və ya English** seç: quraşdırma pəncərəsi və bələdçi tur da daxil olmaqla bütün tətbiq dərhal dəyişir. Mövzu (açıq və ya tünd), dil, yaddaş və tur parametrlər menyusundadır (⚙). Yazı ölçüsü `Ctrl` + `+` / `−` ilə dəyişir, hər qeydi öz **⋯** menyusundan tam enində göstərmək olar. Qısa **bələdçi tur** əsas şeyləri məşq qeydi üzərində göstərir.

---

<a id="safety"></a>

## 🔒 Qeydlərin təhlükəsizdir

| | |
|---|---|
| 💾 **Avtomatik yadda saxlama** | Hər dəyişiklik bir anda yadda saxlanılır. Fayllar təhlükəsiz yazılır (əvvəlcə müvəqqəti nüsxə, sonra yer dəyişir), ona görə də çökmə yarımçıq qeyd qoya bilməz. |
| 🕓 **Versiyalar** | LernKern hər qeydin köhnə versiyalarını saxlayır. **⋯ → Versiya tarixçəsi** bölməsini aç və birini bir kliklə bərpa et. |
| 🗑️ **Zibil qutusu** | Silinən qeydlər və qovluqlar əvvəlcə zibil qutusuna gedir və bərpa oluna bilər. |
| 📦 **Ehtiyat nüsxələr** | Bir kliklə bütün qeyd qovluğu sıxılmış ehtiyat nüsxəyə (zstd) yığılır; son 5 nüsxə saxlanılır və bərpa oluna bilər. |
| 🔐 **Kilidli qeydlər** | Ayrı-ayrı qeydləri əsas parolla kilidlə. Onlar **XChaCha20-Poly1305** ilə şifrələnir; açar parolundan **Argon2id** ilə yaradılır. Parolu unutsan, bərpa açarı kömək edir. Kilidli qeydlər bir müddətdən sonra və ya pəncərə kiçildiləndə yenidən bağlanır (tənzimlənir). |
| 🧹 **Yaddaş** | Yaddaş səhifəsi nəyin yer tutduğunu göstərir; köhnə versiyaları və istifadə olunmayan əlavələri təmizləyir, amma yalnız sən razılaşsan. |

---

<a id="shortcuts"></a>

## ⌨️ Klaviatura qısayolları

| Qısayol | Nə edir |
|---|---|
| `Ctrl` `K` | Bütün qeydlərdə axtar (yazı səhvi olsa da tapır) |
| `Ctrl` `N` | Yeni qeyd (şablonlarla) |
| `Ctrl` `D` | Bugünkü gündəlik qeyd |
| `/` | Blok menyusu |
| `[[` | Qeydə bağlantı (təkliflərlə) |
| `Ctrl` `Shift` `K` | Bağlantı üçün qeydi siyahıdan seç |
| `F2` | Qeydin adını dəyiş |
| `Alt` `←` / `→` | Əvvəlki / növbəti qeyd |
| `Ctrl` `Shift` `↑` / `↓` | Bloku yuxarı / aşağı daşı |
| `Ctrl` `\` | Yan paneli göstər / gizlət |
| `F1` | Bütün qısayollar |

---

<a id="privacy"></a>

## 🕊️ Məxfilik

- Hesab yoxdur, bulud yoxdur, analitika yoxdur, reklam yoxdur.
- Qeydlərin **sənin** kompüterindəki fayllardır: `Documents\LernKern_Vault`.
- LernKern yalnız bir neçə blok üçün və yalnız sən onlardan istifadə edəndə internetə çıxır:
  - **Hava:** proqnoz [Open-Meteo](https://open-meteo.com)-dan.
  - **Serial və film rəfi:** posterlər və məlumatlar [TVmaze](https://www.tvmaze.com) və IMDb-dən.
  - **Stikerlər:** stiker kitabxanası (Microsoft-un [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) dəsti) Iconify / jsDelivr-dən yüklənir.
  - **Bağlantı kartları:** bağlı saytın kiçik nişanını göstərir; səhifənin özü yalnız klikləyəndə brauzerdə açılır.

---

<a id="developers"></a>

## 🛠️ Proqramçılar üçün

LernKern **[Tauri 2](https://tauri.app)** (Rust) və **[Tiptap](https://tiptap.dev)** redaktorlu **TypeScript** ilə hazırlanıb. İnterfeys freymvorku istifadə olunmur: görünüşlər sadə TypeScript və CSS-dir.

```text
src/                 tətbiq: redaktor, bloklar, görünüşlər, statistika, dillər (tr, de, en, az)
src/setup/           quraşdırma pəncərəsi (adında "setup" olan eyni exe quraşdırıcı kimi açılır)
src-tauri/src/       Rust: qeyd qovluğu, axtarış, versiyalar, zibil qutusu, ehtiyat nüsxələr, şifrələmə, PDF, quraşdırıcı
scripts/readme-shots bu README-dəki şəkilləri çəkən skript
docs/                quraşdırıcı, dillər və statistika haqqında qeydlər
```

**Mənbədən işə salmaq** ([Node.js](https://nodejs.org) 20+ və [Rust](https://rustup.rs) lazımdır):

```powershell
npm install
npm run tauri dev      # dərhal yenilənən tətbiq
npm run dev            # yalnız veb hissə, brauzerdə nümunə qeydlərlə (http://localhost:1420)
npm test               # interfeys testləri (vitest)
cd src-tauri; cargo test
npm run tauri build    # buraxılış exe-si: src-tauri/target/release/lernkern.exe
```

Buraxılış exe-si tətbiqin özüdür. `LernKern-Setup-<versiya>.exe` adlı nüsxələr quraşdırma pəncərəsini, başqa adlar tətbiqi açır (bax: [docs/kurulum.md](docs/kurulum.md)).

**Bu README-nin şəkilləri:** `npm run dev` başlat, sonra
`node --experimental-websocket scripts/readme-shots/shoot.mjs` işə sal (Chrome və ya Edge lazımdır). Skript müvəqqəti brauzer profilini hər dildə nümunə qeydlərlə doldurur və şəkilləri `docs/images/<dil>/` qovluğuna yazır.

---

<a id="licence"></a>

## 📄 Lisenziya

LernKern [MIT lisenziyası](LICENSE) ilə pulsuz və açıq mənbəlidir.
