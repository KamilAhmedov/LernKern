use base64::{engine::general_purpose, Engine as _};
use chrono::Local;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::sync::Arc;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{Mutex, OnceLock};
use std::time::Instant;
use walkdir::WalkDir;

use crate::lock;

/// What lists and search show for a locked note instead of its text.
const LOCKED_SNIPPET: &str = "🔒 Kilitli not";

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct NoteMeta {
    pub id: String,
    pub title: String,
    pub folder: String,
    pub category: String,
    pub rel_path: String,
    pub tags: Vec<String>,
    pub links: Vec<String>,
    pub pinned: bool,
    pub updated_at: String,
    pub snippet: String,
    pub word_count: usize,
    /// the note is encrypted (see lock.rs)
    #[serde(default)]
    pub locked: bool,
    /// locked notes: the real title stays readable in the file and in the list
    #[serde(default)]
    pub title_shown: bool,
    /// tags added with the "+ Tag" button: kept beside the note (.lernkern/tags.json), not in its
    /// text. `tags` holds these and the #tags written in the text.
    #[serde(default)]
    pub own_tags: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct NoteDetail {
    pub meta: NoteMeta,
    pub content: String,
    pub backlinks: Vec<BacklinkInfo>,
    pub suggestions: Vec<NoteMeta>,
    pub history_count: usize,
    /// a locked note while the notes are locked: `content` is empty until the password is given
    #[serde(default)]
    pub locked_out: bool,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BacklinkInfo {
    pub title: String,
    pub rel_path: String,
    pub snippet: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SnapshotInfo {
    pub name: String,
    pub created_at: String,
    pub size_bytes: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct TrashItem {
    pub trash_name: String,
    pub original_rel_path: String,
    pub title: String,
    pub deleted_at: String,
    pub size_bytes: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SearchHit {
    pub title: String,
    pub rel_path: String,
    pub category: String,
    pub snippet: String,
    /// the note's words that matched, compared form (search.rs norm), to mark them
    #[serde(default)]
    pub words: Vec<String>,
    #[serde(default)]
    pub tags: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SearchResponse {
    pub hits: Vec<SearchHit>,
    pub elapsed_ms: f64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct GraphNode {
    pub id: String,
    pub title: String,
    pub folder: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct GraphEdge {
    pub from: String,
    pub to: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct GlobalGraph {
    pub nodes: Vec<GraphNode>,
    pub edges: Vec<GraphEdge>,
}

static VAULT_DIR: OnceLock<PathBuf> = OnceLock::new();

/// Returns the root vault directory. Folders and starter notes are initialized only once per process
/// (previously this ran on *every* command: extra disk I/O on each keystroke-save).
pub fn get_vault_dir() -> PathBuf {
    VAULT_DIR
        .get_or_init(|| {
            let base = dirs::document_dir()
                .or_else(dirs::home_dir)
                .unwrap_or_else(|| PathBuf::from("."));
            let vault = base.join("LernKern_Vault");
            init_vault(&vault);
            vault
        })
        .clone()
}

fn init_vault(vault: &Path) {
    let _ = fs::create_dir_all(vault.join("Ekler"));
    let _ = fs::create_dir_all(vault.join(".lernkern").join("history"));
    let _ = fs::create_dir_all(vault.join(".lernkern").join("backups"));
    let _ = fs::create_dir_all(vault.join(".lernkern").join("trash"));

    // Seed starter folders/notes exactly once. Before this marker existed, deleting the starter note
    // made the app re-create it (and overwrite the other demo notes) on the next launch.
    let marker = vault.join(".lernkern").join("seeded");
    if marker.exists() {
        install_showcase_once(vault);
        install_animal_samples_once(vault);
        return;
    }
    let already_has_notes = WalkDir::new(vault)
        .into_iter()
        .filter_map(Result::ok)
        .any(|e| {
            e.path().extension().and_then(|s| s.to_str()) == Some("md")
                && !e.path().to_string_lossy().contains(".lernkern")
        });
    if !already_has_notes {
        let _ = fs::create_dir_all(vault.join("Gunluk_Yasam"));
        let _ = fs::create_dir_all(vault.join("Ausbildung_Teknik"));
        let _ = fs::create_dir_all(vault.join("Projeler"));
        seed_starter_notes(vault);
    }
    let _ = fs::write(marker, Local::now().to_rfc3339());
    install_showcase_once(vault);
    install_animal_samples_once(vault);
}

const SHOWCASE_NOTE: &str = include_str!("seed/gorsel-ogeler-vitrini.md");

/// Adds the "all visual blocks" showcase note once (also for existing vaults).
/// A marker keeps it from coming back after the user deletes it; an existing file is never overwritten.
fn install_showcase_once(vault: &Path) {
    let marker = vault.join(".lernkern").join("showcase_v09");
    if marker.exists() {
        return;
    }
    let dir = vault.join("Projeler");
    let file = dir.join("gorsel-ogeler-vitrini.md");
    if !file.exists() && fs::create_dir_all(&dir).is_ok() {
        let _ = fs::write(&file, SHOWCASE_NOTE);
    }
    let _ = fs::write(marker, Local::now().to_rfc3339());
}

/// Sample "animals" notes (images, links between notes, many block types). Installed once, like the showcase.
const ANIMAL_NOTES: [(&str, &str); 3] = [
    (
        "hayvanlar-alemi.md",
        include_str!("seed/hayvanlar/hayvanlar-alemi.md"),
    ),
    (
        "kutup-ayisi.md",
        include_str!("seed/hayvanlar/kutup-ayisi.md"),
    ),
    ("ahtapot.md", include_str!("seed/hayvanlar/ahtapot.md")),
];
const ANIMAL_IMAGES: [(&str, &str); 3] = [
    (
        "lk-ornek-savan.svg",
        include_str!("seed/hayvanlar/savan.svg"),
    ),
    (
        "lk-ornek-kutup-ayisi.svg",
        include_str!("seed/hayvanlar/kutup-ayisi.svg"),
    ),
    (
        "lk-ornek-ahtapot.svg",
        include_str!("seed/hayvanlar/ahtapot.svg"),
    ),
];
const ANIMAL_DESIGNS: [(&str, &str); 3] = [
    (
        "Hayvanlar__hayvanlar-alemi.md.json",
        r#"{"cover":"sunset","icon":"","items":[],"pattern":"none"}"#,
    ),
    (
        "Hayvanlar__kutup-ayisi.md.json",
        r#"{"cover":"aurora","icon":"","items":[],"pattern":"none"}"#,
    ),
    (
        "Hayvanlar__ahtapot.md.json",
        r#"{"cover":"ocean","icon":"","items":[],"pattern":"dots"}"#,
    ),
];

fn install_animal_samples_once(vault: &Path) {
    let marker = vault.join(".lernkern").join("samples_animals_v1");
    if marker.exists() {
        return;
    }
    let dir = vault.join("Hayvanlar");
    if fs::create_dir_all(&dir).is_ok() {
        for (name, body) in ANIMAL_NOTES {
            let file = dir.join(name);
            if !file.exists() {
                let _ = fs::write(&file, body);
            }
        }
    }
    let ekler = vault.join("Ekler");
    if fs::create_dir_all(&ekler).is_ok() {
        for (name, body) in ANIMAL_IMAGES {
            let file = ekler.join(name);
            if !file.exists() {
                let _ = fs::write(&file, body);
            }
        }
    }
    let designs = vault.join(".lernkern").join("designs");
    if fs::create_dir_all(&designs).is_ok() {
        for (name, body) in ANIMAL_DESIGNS {
            let file = designs.join(name);
            if !file.exists() {
                let _ = fs::write(&file, body);
            }
        }
    }
    let _ = fs::write(marker, Local::now().to_rfc3339());
}

fn seed_starter_notes(vault: &Path) {
    let showcase = vault.join("Projeler").join("ozellik-vitrini.md");
    let should_upgrade_demo = showcase
        .exists()
        .then(|| fs::read_to_string(&showcase).unwrap_or_default())
        .map(|s| s.contains("fn lernkern_hiz_testi") && !s.contains("data-chart-block"))
        .unwrap_or(false);

    if !showcase.exists() || should_upgrade_demo {
        let _ = fs::write(
            &showcase,
            "# LernKern Özellik Vitrini & Tasarım Rehberi\n\n\
            #vitrin #rehber #teknik\n\n\
            Bu sayfa uygulamadaki tüm görselleştirme bloklarını, sınırsız renk stüdyosunu ve tasarım çeşitlerini tek ekranda görmek için hazırlandı. [[Almanya Taşınma Kontrol Listesi]] veya [[Ağ Temelleri & Protokoller]] notlarına doğrudan atlayabilirsin.\n\n\
            <div data-callout=\"tip\" data-style=\"stripe\" data-color=\"#1e7356\"><b>Özgürlük Modu:</b> Her bloğun sağ üstünden veya sağ tık menüsünden <b>tasarım çeşidini</b> (Kart, Şerit, Banner, Çerçeve) değiştirebilir, Renk Stüdyosu ile kendi özel paletini oluşturabilirsin.</div>\n\n\
            ## KPI & İstatistik Kartları (Düzenlemek İçin Tıkla)\n\
            <div data-metric-block=\"true\" data-variant=\"bento\" data-items=\"[{&quot;label&quot;:&quot;Haftalık Odak&quot;,&quot;value&quot;:&quot;28.5 sa&quot;,&quot;delta&quot;:&quot;+14%&quot;,&quot;trend&quot;:&quot;up&quot;,&quot;color&quot;:&quot;#2f49d1&quot;},{&quot;label&quot;:&quot;Ausbildung Modül&quot;,&quot;value&quot;:&quot;14 / 20&quot;,&quot;delta&quot;:&quot;%70&quot;,&quot;trend&quot;:&quot;up&quot;,&quot;color&quot;:&quot;#1e7356&quot;},{&quot;label&quot;:&quot;Aktif Görevler&quot;,&quot;value&quot;:&quot;6&quot;,&quot;delta&quot;:&quot;Planda&quot;,&quot;trend&quot;:&quot;flat&quot;,&quot;color&quot;:&quot;#d97706&quot;}]\"></div>\n\n\
            ## Manuel Yüzdeli & Çok Tasarımlı İlerleme Çubukları\n\
            <div data-progress-bar=\"true\" data-label=\"Otomasyon &amp; PLC Hazırlığı (Dairesel Halka + Kesir)\" data-value=\"70\" data-color=\"#1e7356\" data-variant=\"radial\" data-current=\"14\" data-target=\"20\"></div>\n\n\
            <div data-progress-bar=\"true\" data-label=\"Almanca B2 Teknik Terimler (Bölümlü Stil)\" data-value=\"62.5\" data-color=\"#9333ea\" data-variant=\"segmented\" data-current=\"\" data-target=\"\"></div>\n\n\
            ## Sayfa İçi İnteraktif Veri Grafiği (Bar / Yatay / Halka / Çizgi)\n\
            <div data-chart-block=\"true\" data-title=\"Aylık Çalışma &amp; İlerleme Analizi\" data-chart-type=\"bar\" data-variant=\"card\" data-items=\"[{&quot;label&quot;:&quot;Oca&quot;,&quot;value&quot;:42,&quot;color&quot;:&quot;#2f49d1&quot;},{&quot;label&quot;:&quot;Şub&quot;,&quot;value&quot;:68,&quot;color&quot;:&quot;#1e7356&quot;},{&quot;label&quot;:&quot;Mar&quot;,&quot;value&quot;:54,&quot;color&quot;:&quot;#d97706&quot;},{&quot;label&quot;:&quot;Nis&quot;,&quot;value&quot;:89,&quot;color&quot;:&quot;#9333ea&quot;}]\"></div>\n\n\
            ## Süreç & Yol Haritası Akışı (Adıma Tıkla -> Durum Değiştir)\n\
            <div data-steps-block=\"true\" data-title=\"Ausbildung Öğrenme Yolu\" data-variant=\"horizontal\" data-color=\"#2f49d1\" data-items=\"[{&quot;title&quot;:&quot;Şema &amp; Güvenlik&quot;,&quot;subtitle&quot;:&quot;IEC normları tamam&quot;,&quot;state&quot;:&quot;done&quot;},{&quot;title&quot;:&quot;PLC Programlama&quot;,&quot;subtitle&quot;:&quot;Aktif modül&quot;,&quot;state&quot;:&quot;active&quot;},{&quot;title&quot;:&quot;Saha Testi&quot;,&quot;subtitle&quot;:&quot;Hafta 14&quot;,&quot;state&quot;:&quot;todo&quot;}]\"></div>\n\n\
            ## Karşılaştırma & Alıntı Kartı\n\
            <div data-compare-block=\"true\" data-lt=\"Güçlü Yönler\" data-rt=\"Dikkat Edilecekler\" data-lc=\"#1e7356\" data-rc=\"#dc2626\" data-variant=\"split\" data-li=\"[&quot;Anlık canlı editör &amp; sürükle-bırak bloklar&quot;,&quot;Sınırsız özel renk + kayıtlı palet&quot;]\" data-ri=\"[&quot;Eklenen görseller Ekler/ altında tekil tutulur&quot;]\"></div>\n\n\
            <div data-quote-block=\"true\" data-text=\"Karmaşık bilgiyi görsel modüllere böldüğünde öğrenme kalıcı hale gelir.\" data-author=\"LernKern Çalışma İlkesi\" data-variant=\"editorial\" data-color=\"#2f49d1\"></div>\n\n\
            ## Renkli & Tasarım Çeşitli Tablo\n\
            <table data-tstyle=\"accent\">\n\
              <tr>\n\
                <th data-bg=\"#e0e7ff\" style=\"background-color:#e0e7ff\">Modül / Alan</th>\n\
                <th data-bg=\"#e0e7ff\" style=\"background-color:#e0e7ff\">Durum</th>\n\
                <th data-bg=\"#e0e7ff\" style=\"background-color:#e0e7ff\">Not / Açıklama</th>\n\
              </tr>\n\
              <tr>\n\
                <td>Sınırsız Renk Stüdyosu</td>\n\
                <td data-bg=\"#dcfce7\" style=\"background-color:#dcfce7\">Aktif</td>\n\
                <td>Kendi rengini karıştır, paletine kaydet</td>\n\
              </tr>\n\
              <tr>\n\
                <td>Arka Plan Silici (Obje &amp; Yazı)</td>\n\
                <td data-bg=\"#fef3c7\" style=\"background-color:#fef3c7\">Hazır</td>\n\
                <td>Objeyi boya, kement çiz veya yazıyı ayır</td>\n\
              </tr>\n\
            </table>\n\n\
            ## Açılır Kutu (1 Tık Aç/Kapa Düzeltildi)\n\
            <div data-toggle-card=\"true\" data-summary=\"İpuçları ve Kısayollar (Açmak/Kapatmak için tek tıkla)\" data-style=\"accent\" data-color=\"#2f49d1\"><ul><li><p>Başlığa tek tıklayarak kutuyu anında açıp kapatabilir, kalem ikonundan adını düzenleyebilirsin.</p></li><li><p>Metin içinde <span data-text-color=\"#2f49d1\" style=\"--tcol:#2f49d1;color:#2f49d1\">özel renkli yazılar</span> ve <mark data-color=\"#fef08a\" style=\"--hl-bg:#fef08a;background-color:#fef08a\">akıllı vurgular</mark> koyu modda da kontrastlı kalır.</p></li></ul></div>\n\n\
            ## Görev Listesi\n\
            - [x] Açılır kutuya tıklayıp kapanmasını test et\n\
            - [ ] İlerleme çubuğuna klavyeden el ile sayı (ör. 83) yaz\n\
            - [ ] Sağ üstteki Ay/Güneş butonuyla Koyu Moda geçip yeniden başlat\n\n\
            ```rust\n\
            fn lernkern_v7_hazir() -> &'static str {\n\
                \"Hızlı, özgür ve veri birikimsiz bilgi üssü!\"\n\
            }\n\
            ```\n",
        );

        let design_dir = vault.join(".lernkern").join("designs");
        let _ = fs::create_dir_all(&design_dir);
        let design_path = design_dir.join("Projeler__ozellik-vitrini.md.json");
        if !design_path.exists() {
            let _ = fs::write(
                design_path,
                r##"{"cover":"sapphire","icon":"","items":[{"id":"ff_demo_1","kind":"text","text":"Serbest Kart: Tut, Boyutlandır veya Döndür!","bgColor":"#d97706","cardStyle":"sticky","x":540,"y":120,"width":215,"height":78,"rotation":4,"opacity":1,"zIndex":2}]}"##,
            );
        }
    }

    let starter = vault
        .join("Ausbildung_Teknik")
        .join("haftalik-calisma-plani.md");
    if starter.exists() {
        return;
    }

    let _ = fs::write(
        &starter,
        "# Haftalık Çalışma Planı & Sistem Notları\n\n\
        Bu alan hem gündelik işlerini (ör. [[Almanya Taşınma Kontrol Listesi]]) hem de teknik ders/iş notlarını ([[Ağ Temelleri & Protokoller]]) tek bir modern sayfada yönetmek için tasarlandı.\n\n\
        <div data-callout=\"tip\">Bu sayfanın üzerinde doğrudan yazabilir, metni seçerek hızlı biçimlendirme menüsünü açabilir veya sağ üstten Sayfa Kapağı ekleyebilirsin.</div>\n\n\
        <div data-progress-bar=\"true\" data-label=\"Haftalık Öğrenme Hedefi\" data-value=\"65\"></div>\n\n\
        ## Bugünün Yapılacakları\n\
        - [x] Kira sözleşmesi PDF dosyasını klasöre ekle ve indeksle\n\
        - [ ] Okul sunumu için zihin haritasını dışa aktar\n\n\
        ## Örnek Veri Tablosu\n\
        | Konu | Durum | Öncelik |\n\
        | --- | --- | --- |\n\
        | Ağ Temelleri | Devam Ediyor | Yüksek |\n\
        | Anmeldung Evrakları | Hazır | Orta |\n\n\
        ## Teknik Not Bloğu\n\
        ```ts\n\
        // Hızlı hesaplama veya kod örneği doğrudan burada saklanır\n\
        const verimlilik = (tamamlanan / toplam) * 100;\n\
        ```\n\n\
        İlgili taslak: [[Berichtsheft Hafta 12 Taslağı]]\n",
    );

    let _ = fs::write(
        vault
            .join("Gunluk_Yasam")
            .join("almanya-tasinma-listesi.md"),
        "# Almanya Taşınma Kontrol Listesi\n\n\
        #almanya-yasam #gorevler\n\n\
        Anmeldung, banka hesabı, Krankenkasse ve kira evraklarının takibi.\n\n\
        - [x] Pasaport ve vize fotokopileri\n\
        - [ ] Bürgeramt randevusu (Anmeldung)\n\
        - [ ] [[Haftalık Çalışma Planı & Sistem Notları]] içine kira PDF ekle\n",
    );

    let _ = fs::write(
        vault
            .join("Ausbildung_Teknik")
            .join("ag-temelleri-protokoller.md"),
        "# Ağ Temelleri & Protokoller\n\n\
        #teknik #berufsschule #ozet\n\n\
        OSI 7 katmanlı model ve TCP/IP pratik karşılaştırması. [[Haftalık Çalışma Planı & Sistem Notları]] sunumu için hazırlanıyor.\n\n\
        ## Alt Ağ Maskesi (CIDR)\n\
        - `/24` -> 254 kullanılabilir host\n\
        - `/26` -> 62 kullanılabilir host\n",
    );

    let _ = fs::write(
        vault.join("Projeler").join("berichtsheft-hafta-12.md"),
        "# Berichtsheft Hafta 12 Taslağı\n\n\
        #ozet #berufsschule\n\n\
        Bu hafta iş yerinde ağ yapılandırması ve dokümantasyon üzerine çalışıldı.\n",
    );
}

pub(crate) fn sanitize_rel_path(vault: &Path, rel_path: &str) -> Result<PathBuf, String> {
    let clean = rel_path.replace('\\', "/");
    // ':' blocks Windows absolute paths like "C:/..." (Path::join would replace the vault root with them)
    if clean.is_empty()
        || clean.contains("..")
        || clean.starts_with('/')
        || clean.contains(':')
        || clean.starts_with(".lernkern")
    {
        return Err("Geçersiz dosya yolu".to_string());
    }
    Ok(vault.join(&clean))
}

/// Directory part of a note path ("A/B/x.md" gives "A/B", "x.md" gives "").
fn parent_dir(rel_path: &str) -> &str {
    rel_path.rsplit_once('/').map_or("", |(d, _)| d)
}

/// A file name inside a directory of the vault ("" is the vault folder itself).
fn in_dir(dir: &str, file: &str) -> String {
    if dir.is_empty() {
        file.to_string()
    } else {
        format!("{dir}/{file}")
    }
}

/// German letters as their plain spelling, so "Ärzte" or "Straße" keep readable file names.
fn plain_letter(c: char) -> Option<&'static str> {
    Some(match c {
        'ä' => "a",
        'Ä' => "A",
        'ß' => "ss",
        'é' | 'è' | 'ê' => "e",
        'É' | 'È' | 'Ê' => "E",
        'á' | 'à' | 'â' => "a",
        _ => return None,
    })
}

fn sanitize_folder_name(name: &str) -> String {
    let mut out = String::new();
    for c in name.trim().chars() {
        if let Some(p) = plain_letter(c) {
            out.push_str(p);
            continue;
        }
        out.push(match c {
            'a'..='z' | 'A'..='Z' | '0'..='9' | '_' | '-' => c,
            ' ' => '_',
            'ç' | 'Ç' => 'c',
            'ğ' | 'Ğ' => 'g',
            'ı' | 'İ' => 'i',
            'ö' | 'Ö' => 'o',
            'ş' | 'Ş' => 's',
            'ü' | 'Ü' => 'u',
            _ => '-',
        });
    }
    let out = out.trim_matches('-').to_string();
    // Windows can not make a folder called "CON", "NUL", "COM1"…
    if is_device_name(&out) {
        format!("{out}_")
    } else {
        out
    }
}

fn slugify(title: &str) -> String {
    let mut s = String::new();
    for c in title.to_lowercase().chars() {
        if let Some(p) = plain_letter(c) {
            s.push_str(p);
            continue;
        }
        s.push(match c {
            'a'..='z' | '0'..='9' => c,
            'ç' => 'c',
            'ğ' => 'g',
            'ı' => 'i',
            'ö' => 'o',
            'ş' => 's',
            'ü' => 'u',
            _ => '-',
        });
    }
    let collapsed = s
        .split('-')
        .filter(|part| !part.is_empty())
        .collect::<Vec<_>>()
        .join("-");
    // a very long title would give a file name Windows refuses (255 characters, 260 for the path)
    let capped: String = collapsed.chars().take(80).collect();
    let capped = capped.trim_end_matches('-').to_string();
    if capped.is_empty() {
        format!("not-{}", Local::now().format("%H%M%S"))
    } else if is_device_name(&capped) {
        // "con", "nul", "com1"…: Windows reserves these names (also with an extension)
        format!("{capped}-not")
    } else {
        capped
    }
}

/// Windows device names: a file can not have them as its name, with or without extension.
fn is_device_name(stem: &str) -> bool {
    let s = stem.to_ascii_lowercase();
    matches!(s.as_str(), "con" | "prn" | "aux" | "nul")
        || ((s.starts_with("com") || s.starts_with("lpt"))
            && s.len() == 4
            && s.as_bytes()[3].is_ascii_digit())
}

/// A note path in `dir` for `stem` that no file uses yet: "stem.md", else "stem-2.md", "stem-3.md"…
/// (before: a time stamp with seconds, so two notes made in the same second got the same name and
/// the second one wrote over the first).
fn free_note_path(vault: &Path, dir: &str, stem: &str) -> Result<String, String> {
    // a name a trashed note had is kept free for it: its history and page design wait under that
    // name, and "restore" puts it back there
    let trashed = trashed_paths(vault);
    let free = |rel: &str| -> Result<bool, String> {
        Ok(!sanitize_rel_path(vault, rel)?.exists() && !trashed.contains(&rel.to_lowercase()))
    };
    let first = in_dir(dir, &format!("{stem}.md"));
    if free(&first)? {
        return Ok(first);
    }
    for n in 2..10_000 {
        let rel = in_dir(dir, &format!("{stem}-{n}.md"));
        if free(&rel)? {
            return Ok(rel);
        }
    }
    Err("Boş bir dosya adı bulunamadı".to_string())
}

/// Where the notes in the trash were (lower case: Windows file names ignore letter case).
fn trashed_paths(vault: &Path) -> HashSet<String> {
    let trash_dir = vault.join(".lernkern").join("trash");
    let Ok(entries) = fs::read_dir(&trash_dir) else {
        return HashSet::new();
    };
    entries
        .flatten()
        .filter(|e| e.file_name().to_string_lossy().ends_with(".meta.json"))
        .filter_map(|e| fs::read_to_string(e.path()).ok())
        .filter_map(|s| serde_json::from_str::<TrashMeta>(&s).ok())
        .map(|m| m.original_rel_path.to_lowercase())
        .collect()
}

/// A note title as typed: no leading "#" (the heading mark is added by the app) and no line breaks.
fn clean_note_title(title: &str) -> String {
    title
        .split(['\n', '\r'])
        .map(str::trim)
        .filter(|l| !l.is_empty())
        .collect::<Vec<_>>()
        .join(" ")
        .trim_start_matches('#')
        .trim()
        // "[[" or "]]" in a title would break every [[link]] to it
        .replace("[[", "[")
        .replace("]]", "]")
}

fn load_pins(vault: &Path) -> HashSet<String> {
    let p = vault.join(".lernkern").join("pins.json");
    fs::read_to_string(p)
        .ok()
        .and_then(|s| serde_json::from_str::<HashSet<String>>(&s).ok())
        .unwrap_or_default()
}

fn save_pins(vault: &Path, pins: &HashSet<String>) {
    let _ = fs::create_dir_all(vault.join(".lernkern"));
    let p = vault.join(".lernkern").join("pins.json");
    if let Ok(json) = serde_json::to_string_pretty(pins) {
        let _ = fs::write(p, json);
    }
}

/// Tags added with the "+ Tag" button, by note path (.lernkern/tags.json).
fn load_note_tags(vault: &Path) -> HashMap<String, Vec<String>> {
    let p = vault.join(".lernkern").join("tags.json");
    fs::read_to_string(p)
        .ok()
        .and_then(|s| serde_json::from_str::<HashMap<String, Vec<String>>>(&s).ok())
        .unwrap_or_default()
}

fn save_note_tags(vault: &Path, map: &HashMap<String, Vec<String>>) {
    let _ = fs::create_dir_all(vault.join(".lernkern"));
    let p = vault.join(".lernkern").join("tags.json");
    // sorted, so the file stays the same when nothing changed
    let sorted: std::collections::BTreeMap<_, _> =
        map.iter().filter(|(_, v)| !v.is_empty()).collect();
    if let Ok(json) = serde_json::to_string_pretty(&sorted) {
        let _ = write_atomic(&p, json.as_bytes());
    }
}

/// "#Tag" from what was typed ("tag", "#tag", " #tag "), or None when it cannot be a tag:
/// a letter first, then letters, digits, - and _ (the same rule as #tags in the text).
pub(crate) fn clean_tag(raw: &str) -> Option<String> {
    let body = raw
        .trim()
        .trim_start_matches('#')
        .split_whitespace()
        .collect::<Vec<_>>()
        .join("-");
    let body = body.as_str();
    let mut chars = body.chars();
    let ok = chars.next().is_some_and(|c| c.is_alphabetic())
        && chars.all(|c| c.is_alphanumeric() || c == '-' || c == '_')
        && !looks_like_hex_color(body);
    ok.then(|| format!("#{body}"))
}

/// The tags of both lists once each ("#Okul" and "#okul" are one tag), sorted.
fn merge_tags(a: &[String], b: &[String]) -> Vec<String> {
    let mut seen = HashSet::new();
    let mut out: Vec<String> = a
        .iter()
        .chain(b.iter())
        .filter(|t| seen.insert(title_key(t)))
        .cloned()
        .collect();
    out.sort();
    out
}

/// Sets the tags kept beside a note (not in its text).
pub fn set_note_tags(rel_path: &str, tags: &[String]) -> Result<NoteDetail, String> {
    let vault = get_vault_dir();
    set_note_tags_in(&vault, rel_path, tags)?;
    read_note(rel_path)
}

fn set_note_tags_in(vault: &Path, rel_path: &str, tags: &[String]) -> Result<(), String> {
    let full = sanitize_rel_path(vault, rel_path)?;
    if !full.is_file() {
        return Err("Not bulunamadı".to_string());
    }
    let mut seen = HashSet::new();
    let mut clean: Vec<String> = tags
        .iter()
        .filter_map(|t| clean_tag(t))
        .filter(|t| seen.insert(title_key(t)))
        .collect();
    clean.sort();
    let mut map = load_note_tags(vault);
    if clean.is_empty() {
        map.remove(rel_path);
    } else {
        map.insert(rel_path.to_string(), clean);
    }
    save_note_tags(vault, &map);
    Ok(())
}

/// Forgets the button tags of notes that are no longer there (deleted in the file explorer):
/// a new note under that name must not get them.
pub(crate) fn prune_note_tags(vault: &Path) {
    let mut map = load_note_tags(vault);
    let before = map.len();
    map.retain(|rel, _| sanitize_rel_path(vault, rel).is_ok_and(|p| p.is_file()));
    if map.len() != before {
        save_note_tags(vault, &map);
    }
}

/// Takes the button tags of a note out of tags.json (the note goes to the trash or away).
fn take_note_tags(vault: &Path, rel_path: &str) -> Vec<String> {
    let mut map = load_note_tags(vault);
    match map.remove(rel_path) {
        Some(list) => {
            save_note_tags(vault, &map);
            list
        }
        None => Vec::new(),
    }
}

fn put_note_tags(vault: &Path, rel_path: &str, tags: Vec<String>) {
    if tags.is_empty() {
        return;
    }
    let mut map = load_note_tags(vault);
    map.insert(rel_path.to_string(), tags);
    save_note_tags(vault, &map);
}

/// Lines of the note that are outside fenced code blocks (``` / ~~~).
fn prose_lines(content: &str) -> impl Iterator<Item = &str> {
    let mut in_fence = false;
    content.lines().filter(move |line| {
        let t = line.trim_start();
        if t.starts_with("```") || t.starts_with("~~~") {
            in_fence = !in_fence;
            return false;
        }
        !in_fence
    })
}

pub fn extract_title(content: &str, fallback_name: &str) -> String {
    // A "# comment" inside a code block must not become the note title
    for line in prose_lines(content) {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix("# ") {
            let t = rest.trim();
            if !t.is_empty() {
                return t.to_string();
            }
        }
    }
    fallback_name.to_string()
}

/// Removes `<...>` HTML tags (block wrappers carry colors like data-color="#3b5bdb").
fn strip_html_tags(line: &str) -> String {
    let mut out = String::with_capacity(line.len());
    let mut depth = 0usize;
    for c in line.chars() {
        match c {
            '<' => depth += 1,
            '>' if depth > 0 => {
                depth -= 1;
                out.push(' ');
            }
            _ if depth == 0 => out.push(c),
            _ => {}
        }
    }
    out
}

/// "#d97706", "#fff", "#3b5bdbcc" look like colors, not tags.
fn looks_like_hex_color(body: &str) -> bool {
    matches!(body.len(), 3 | 4 | 6 | 8)
        && body.chars().all(|c| c.is_ascii_hexdigit())
        && body.chars().any(|c| c.is_ascii_digit())
}

pub fn extract_tags(content: &str) -> Vec<String> {
    let mut tags = HashSet::new();
    for raw_line in prose_lines(content) {
        let line = strip_html_tags(raw_line);
        for word in line.split_whitespace() {
            if word.ends_with(';') || word.contains(":#") {
                continue; // CSS like "color:#fff;" is not a tag
            }
            let w = word.trim_matches(|c: char| {
                matches!(
                    c,
                    ',' | '.' | ';' | ':' | '!' | '?' | ')' | '(' | '"' | '\'' | '*' | '_'
                )
            });
            let Some(body) = w.strip_prefix('#') else {
                continue;
            };
            // Valid tag: starts with a letter, only letters/digits/-/_ (rejects "##", "#1", "#fff;" css, "#!")
            let mut chars = body.chars();
            let first_ok = chars.next().is_some_and(|c| c.is_alphabetic());
            if first_ok
                && !looks_like_hex_color(body)
                && body
                    .chars()
                    .all(|c| c.is_alphanumeric() || c == '-' || c == '_')
            {
                tags.insert(w.to_string());
            }
        }
    }
    let mut list: Vec<String> = tags.into_iter().collect();
    list.sort();
    list
}

pub fn extract_wikilinks(content: &str) -> Vec<String> {
    let mut links = Vec::new();
    let mut rest = content;
    while let Some(start) = rest.find("[[") {
        let after = &rest[start + 2..];
        if let Some(end) = after.find("]]") {
            let target = after[..end].trim();
            if !target.is_empty() && !links.contains(&target.to_string()) {
                links.push(target.to_string());
            }
            rest = &after[end + 2..];
        } else {
            break;
        }
    }
    links
}

/// Removes HTML tags, `[[ ]]` brackets and common markdown markers so previews read as plain text.
fn plain_text(line: &str) -> String {
    let mut out = String::with_capacity(line.len());
    let mut in_tag = false;
    for c in line.chars() {
        match c {
            '<' => in_tag = true,
            '>' if in_tag => in_tag = false,
            _ if !in_tag => out.push(c),
            _ => {}
        }
    }
    let out = out
        .replace("[[", "")
        .replace("]]", "")
        .replace("**", "")
        .replace("&amp;", "&")
        .replace("&quot;", "\"")
        .replace("&lt;", "<")
        .replace("&gt;", ">");
    let t = out.trim();
    let t = t
        .strip_prefix("- [ ] ")
        .or_else(|| t.strip_prefix("- [x] "))
        .or_else(|| t.strip_prefix("- [X] "))
        .or_else(|| t.strip_prefix("- "))
        .unwrap_or(t);
    t.trim().to_string()
}

fn make_snippet(content: &str) -> String {
    prose_lines(content)
        .map(str::trim)
        .filter(|l| {
            !l.is_empty() && !l.starts_with('#') && !l.starts_with('>') && !l.starts_with('|')
        })
        .map(plain_text)
        .filter(|l| !l.is_empty())
        .take(2)
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(110)
        .collect()
}

/// A title or [[link]] target for comparing: case ignored, the Turkish way too ("İstanbul" and
/// "istanbul", "Işık" and "ışık" and "IŞIK" are the same; plain lower case gives "i̇" for "İ").
pub(crate) fn title_key(title: &str) -> String {
    fold_case(title.trim())
}

/// Lower case for finding text the Turkish way too: "istanbul" finds "İstanbul", "isik" or "ışık" finds "IŞIK".
pub(crate) fn fold_case(text: &str) -> String {
    text.to_lowercase()
        .chars()
        .filter(|&c| c != '\u{307}')
        .map(|c| if c == 'ı' { 'i' } else { c })
        .collect()
}

/// Rewrites `[[old]]` (case-insensitive) to `[[new]]` in every note so backlinks survive a rename.
fn rewrite_wikilinks(vault: &Path, old_title: &str, new_title: &str) {
    let old_lower = title_key(old_title);
    if old_lower.is_empty() || old_title.trim() == new_title.trim() {
        return;
    }
    for entry in WalkDir::new(vault).into_iter().filter_map(Result::ok) {
        let p = entry.path();
        let rel = p
            .strip_prefix(vault)
            .map(|r| r.to_string_lossy().replace('\\', "/"))
            .unwrap_or_default();
        if !p.is_file() || rel.starts_with(".lernkern") || !rel.ends_with(".md") {
            continue;
        }
        let Ok(text) = fs::read_to_string(p) else {
            continue;
        };
        if let Some(h) = lock::parse_header(&text) {
            // locked: only while unlocked, and it stays locked
            let Ok(plain) = lock::open_note(&text) else {
                continue;
            };
            let updated = replace_wikilink_in_text(&plain, &old_lower, new_title.trim());
            if updated != plain {
                if let Ok(sealed) = seal_with(vault, p, &updated, h.show_title) {
                    let _ = write_atomic(p, sealed.as_bytes());
                }
            }
            continue;
        }
        let updated = replace_wikilink_in_text(&text, &old_lower, new_title.trim());
        if updated != text {
            let _ = write_atomic(p, updated.as_bytes());
        }
    }
}

fn replace_wikilink_in_text(text: &str, old_lower: &str, new_title: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(start) = rest.find("[[") {
        let after = &rest[start + 2..];
        let Some(end) = after.find("]]") else { break };
        out.push_str(&rest[..start]);
        let target = &after[..end];
        if title_key(target) == old_lower {
            out.push_str("[[");
            out.push_str(new_title);
            out.push_str("]]");
        } else {
            out.push_str(&rest[start..start + 2 + end + 2]);
        }
        rest = &after[end + 2..];
    }
    out.push_str(rest);
    out
}

pub fn list_folders() -> Vec<String> {
    let vault = get_vault_dir();
    let mut folders = Vec::new();
    if let Ok(entries) = fs::read_dir(&vault) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() {
                if let Some(name) = p.file_name().and_then(|s| s.to_str()) {
                    if !name.starts_with('.') && name != "Ekler" {
                        folders.push(name.to_string());
                    }
                }
            }
        }
    }
    folders.sort();
    folders
}

pub fn create_folder(folder_name: &str) -> Result<Vec<String>, String> {
    let vault = get_vault_dir();
    let clean = sanitize_folder_name(folder_name);
    if clean.is_empty() {
        return Err("Geçerli bir klasör adı girin".to_string());
    }
    fs::create_dir_all(vault.join(&clean)).map_err(|e| format!("Klasör oluşturulamadı: {e}"))?;
    Ok(list_folders())
}

/// What list_notes takes from a plain (not locked) note file, kept while the file stays the same
/// (same change time and size). A save writes the file again, so its entry is read anew; a locked
/// note is never kept: its title, tags and links depend on whether the notes are unlocked.
struct CachedNote {
    modified: std::time::SystemTime,
    len: u64,
    title: String,
    tags: Vec<String>,
    links: Vec<String>,
    snippet: String,
    word_count: usize,
    /// the note's text made ready for the search
    search_text: Arc<crate::search::Prepared>,
}

static NOTE_CACHE: OnceLock<Mutex<HashMap<PathBuf, CachedNote>>> = OnceLock::new();

fn note_cache() -> std::sync::MutexGuard<'static, HashMap<PathBuf, CachedNote>> {
    NOTE_CACHE
        .get_or_init(|| Mutex::new(HashMap::new()))
        .lock()
        .unwrap_or_else(|e| e.into_inner())
}

/// Forgets one file (written by the app) or, with `None`, every file (a backup was restored).
pub(crate) fn forget_cached_note(path: Option<&Path>) {
    let mut c = note_cache();
    match path {
        Some(p) => {
            c.remove(p);
        }
        None => c.clear(),
    }
}

pub fn list_notes() -> Vec<NoteMeta> {
    collect_notes(false).into_iter().map(|(m, _)| m).collect()
}

/// All notes; with `with_text`, also each note's readable text (a locked note's text only while
/// the notes are unlocked), so the search reads every file at most once.
fn collect_notes(with_text: bool) -> Vec<(NoteMeta, Option<Arc<crate::search::Prepared>>)> {
    collect_notes_in(&get_vault_dir(), with_text)
}

fn collect_notes_in(vault: &Path, with_text: bool) -> Vec<(NoteMeta, Option<Arc<crate::search::Prepared>>)> {
    let vault = vault.to_path_buf();
    let pins = load_pins(&vault);
    let mut notes = Vec::new();
    let mut seen: HashSet<PathBuf> = HashSet::new();

    // .lernkern (history, backups, trash) and Ekler hold no notes: do not even walk them
    let walker = WalkDir::new(&vault).into_iter().filter_entry(|e| {
        e.depth() != 1 || !(e.file_name() == ".lernkern" || e.file_name() == "Ekler")
    });
    for entry in walker.filter_map(Result::ok) {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let rel = match path.strip_prefix(&vault) {
            Ok(r) => r.to_string_lossy().replace('\\', "/"),
            Err(_) => continue,
        };
        if rel.starts_with(".lernkern") || !rel.ends_with(".md") {
            continue;
        }

        let md = entry.metadata().ok();
        let modified = md.as_ref().and_then(|m| m.modified().ok());
        let len = md.as_ref().map(|m| m.len()).unwrap_or(0);
        let file_stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or("Not");
        // a note straight in the vault folder (put there by hand) has no folder: ""
        let folder = match rel.split_once('/') {
            Some((f, _)) => f.to_string(),
            None => String::new(),
        };
        let category = folder.replace('_', " ");
        let updated_at = modified
            .map(|t| {
                let dt: chrono::DateTime<Local> = t.into();
                dt.format("%d.%m.%Y %H:%M").to_string()
            })
            .unwrap_or_else(|| "-".to_string());
        let pinned = pins.contains(&rel);
        seen.insert(path.to_path_buf());

        // an unchanged plain note: nothing to read
        let hit = modified.and_then(|t| {
            let c = note_cache();
            c.get(path).filter(|e| e.modified == t && e.len == len).map(|e| {
                (
                    NoteMeta {
                        id: rel.clone(),
                        title: e.title.clone(),
                        folder: folder.clone(),
                        category: category.clone(),
                        rel_path: rel.clone(),
                        tags: e.tags.clone(),
                        links: e.links.clone(),
                        pinned,
                        updated_at: updated_at.clone(),
                        snippet: e.snippet.clone(),
                        word_count: e.word_count,
                        locked: false,
                        title_shown: false,
                        own_tags: Vec::new(),
                    },
                    with_text.then(|| e.search_text.clone()),
                )
            })
        });
        if let Some(n) = hit {
            notes.push(n);
            continue;
        }

        let raw = fs::read_to_string(path).unwrap_or_default();
        let header = lock::parse_header(&raw);
        // a locked note gives its real title, tags and links only while the notes are unlocked
        let opened = header.as_ref().and_then(|_| lock::open_note(&raw).ok());
        let (title, tags, links, snippet, word_count) = match (&header, &opened) {
            (None, _) => (
                extract_title(&raw, file_stem),
                extract_tags(&raw),
                extract_wikilinks(&raw),
                make_snippet(&raw),
                raw.split_whitespace().count(),
            ),
            (Some(_), Some(plain)) => (
                extract_title(plain, file_stem),
                extract_tags(plain),
                extract_wikilinks(plain),
                LOCKED_SNIPPET.to_string(),
                plain.split_whitespace().count(),
            ),
            (Some(_), None) => (
                extract_title(&raw, file_stem),
                Vec::new(),
                Vec::new(),
                LOCKED_SNIPPET.to_string(),
                0,
            ),
        };
        // only the search asks for the text; the cache keeps it for the next search
        let text = match (&header, &opened) {
            (None, _) => Some(Arc::new(crate::search::Prepared::new(&raw))),
            (Some(_), Some(plain)) => Some(Arc::new(crate::search::Prepared::new(plain))),
            (Some(_), None) => None,
        };
        match (header.is_none(), modified) {
            (true, Some(t)) => {
                note_cache().insert(
                    path.to_path_buf(),
                    CachedNote {
                        modified: t,
                        len,
                        title: title.clone(),
                        tags: tags.clone(),
                        links: links.clone(),
                        snippet: snippet.clone(),
                        word_count,
                        search_text: text.clone().unwrap_or_else(|| Arc::new(crate::search::Prepared::new(""))),
                    },
                );
            }
            _ => {
                note_cache().remove(path);
            }
        }

        notes.push((
            NoteMeta {
                id: rel.clone(),
                title,
                folder,
                category,
                rel_path: rel,
                tags,
                links,
                pinned,
                updated_at,
                snippet,
                word_count,
                locked: header.is_some(),
                title_shown: header.as_ref().is_some_and(|h| h.show_title),
                own_tags: Vec::new(),
            },
            if with_text { Some(text.unwrap_or_else(|| Arc::new(crate::search::Prepared::new("")))) } else { None },
        ));
    }

    // notes deleted or moved outside the app leave the cache
    note_cache().retain(|p, _| !p.starts_with(&vault) || seen.contains(p));

    // tags added with the button; a locked note shows them only while the notes are unlocked
    let own = load_note_tags(&vault);
    if !own.is_empty() {
        let unlocked = lock::is_unlocked();
        for (meta, _) in notes.iter_mut() {
            let Some(list) = own.get(&meta.rel_path) else {
                continue;
            };
            if meta.locked && !unlocked {
                continue;
            }
            meta.own_tags = list.clone();
            meta.tags = merge_tags(&meta.tags, list);
        }
    }

    notes.sort_by(|a, b| {
        b.0.pinned
            .cmp(&a.0.pinned)
            .then_with(|| a.0.title.to_lowercase().cmp(&b.0.title.to_lowercase()))
    });
    notes
}

fn history_dir_for(vault: &Path, rel_path: &str) -> PathBuf {
    let key = rel_path.replace(['/', '\\'], "__");
    vault.join(".lernkern").join("history").join(key)
}

fn design_path_for(vault: &Path, rel_path: &str) -> PathBuf {
    let key = rel_path.replace(['/', '\\'], "__");
    vault
        .join(".lernkern")
        .join("designs")
        .join(format!("{key}.json"))
}

pub fn read_note(rel_path: &str) -> Result<NoteDetail, String> {
    let vault = get_vault_dir();
    let full = sanitize_rel_path(&vault, rel_path)?;
    let raw = fs::read_to_string(&full).map_err(|e| format!("Not okunamadı: {e}"))?;
    let (content, locked_out) = open_text(&raw)?;

    let all = list_notes();
    let meta = all
        .iter()
        .find(|n| n.rel_path == rel_path)
        .cloned()
        .ok_or_else(|| "Not metaverisi bulunamadı".to_string())?;

    let title_lower = title_key(&meta.title);
    let mut backlinks = Vec::new();
    let mut suggestions = Vec::new();

    for other in &all {
        if other.rel_path == rel_path {
            continue;
        }
        let is_linked_from_other = other.links.iter().any(|l| title_key(l) == title_lower);
        let is_linked_to_other = meta
            .links
            .iter()
            .any(|l| title_key(l) == title_key(&other.title));

        if is_linked_from_other {
            backlinks.push(BacklinkInfo {
                title: other.title.clone(),
                rel_path: other.rel_path.clone(),
                snippet: other.snippet.clone(),
            });
        } else if !is_linked_to_other {
            let shares_tag = meta.tags.iter().any(|t| other.tags.contains(t));
            if shares_tag && suggestions.len() < 3 {
                suggestions.push(other.clone());
            }
        }
    }

    let history_count = list_note_history(rel_path).map(|h| h.len()).unwrap_or(0);

    Ok(NoteDetail {
        meta,
        content,
        backlinks,
        suggestions,
        history_count,
        locked_out,
    })
}

/// The readable text of a note file. A locked note is decrypted while the notes are unlocked;
/// otherwise its text is withheld (second value true).
fn open_text(raw: &str) -> Result<(String, bool), String> {
    if !lock::is_locked_text(raw) {
        return Ok((raw.to_string(), false));
    }
    if !lock::is_unlocked() {
        return Ok((String::new(), true));
    }
    lock::open_note(raw).map(|p| (p, false))
}

/// Attachment files (in Ekler) a note's text points at.
fn attachments_used(vault: &Path, plain: &str) -> Vec<String> {
    let mut out: Vec<String> = fs::read_dir(vault.join("Ekler"))
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| e.file_name().to_string_lossy().to_string())
        .filter(|name| crate::report::mentions(plain, &crate::report::name_forms(name)))
        .collect();
    out.sort();
    out
}

/// The locked file for a note's text, keeping the note's title setting and attachment list.
fn seal_with(vault: &Path, full: &Path, plain: &str, show_title: bool) -> Result<String, String> {
    let stem = full.file_stem().and_then(|s| s.to_str()).unwrap_or("Not");
    lock::seal_note(
        plain,
        &extract_title(plain, stem),
        show_title,
        &attachments_used(vault, plain),
    )
}

/// Writes through a temporary file and a rename, so a crash or power loss mid-write never leaves a
/// half-written note. If the rename is refused (the file is held open by another program, which
/// Windows does not allow to be replaced), it falls back to writing the file directly.
pub(crate) fn write_atomic(path: &Path, data: &[u8]) -> std::io::Result<()> {
    forget_cached_note(Some(path));
    let mut tmp_name = path
        .file_name()
        .map(|n| n.to_os_string())
        .unwrap_or_default();
    tmp_name.push(".lk-tmp");
    let tmp = path.with_file_name(tmp_name);
    if fs::write(&tmp, data).is_ok() {
        if fs::rename(&tmp, path).is_ok() {
            return Ok(());
        }
        let _ = fs::remove_file(&tmp);
    }
    fs::write(path, data)
}

pub fn save_note(rel_path: &str, content: &str) -> Result<NoteDetail, String> {
    write_note_internal(rel_path, content, true)
}

fn write_note_internal(
    rel_path: &str,
    content: &str,
    record_snapshot: bool,
) -> Result<NoteDetail, String> {
    write_note_in(&get_vault_dir(), rel_path, content, record_snapshot)?;
    read_note(rel_path)
}

/// Writes a note. A locked note stays locked: the new text is encrypted with the same title
/// setting (and refused while the notes are locked, so it is never written in the clear).
fn write_note_in(
    vault: &Path,
    rel_path: &str,
    content: &str,
    record_snapshot: bool,
) -> Result<(), String> {
    let full = sanitize_rel_path(vault, rel_path)?;

    if let Some(parent) = full.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }

    let prev = if full.exists() {
        fs::read_to_string(&full).ok()
    } else {
        None
    };
    let header = prev.as_deref().and_then(lock::parse_header);
    let data = match &header {
        Some(h) => seal_with(vault, &full, content, h.show_title)?,
        None => content.to_string(),
    };

    if record_snapshot {
        if let Some(prev) = &prev {
            // compare texts, not files: a locked file differs on every save
            let prev_plain = match &header {
                Some(_) => lock::open_note(prev).ok(),
                None => Some(prev.clone()),
            };
            if prev_plain.is_some_and(|p| p.trim() != content.trim()) {
                let hdir = history_dir_for(vault, rel_path);
                let _ = fs::create_dir_all(&hdir);
                maybe_record_snapshot(&hdir, prev); // a locked note's versions stay locked
                prune_snapshots(&hdir, 5);
            }
        }
    }

    write_atomic(&full, data.as_bytes()).map_err(|e| format!("Not kaydedilemedi: {e}"))
}

/// Records a snapshot only if it differs from the latest snapshot and respects a 30s cooldown
/// (if the latest snapshot is <30s old, it updates that snapshot instead of creating bloat).
fn maybe_record_snapshot(hdir: &Path, prev_content: &str) {
    let mut existing: Vec<PathBuf> = fs::read_dir(hdir)
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.is_file())
        .collect();
    existing.sort();

    if let Some(latest) = existing.last() {
        if let Ok(latest_body) = fs::read_to_string(latest) {
            if latest_body.trim() == prev_content.trim() {
                return;
            }
        }
        if let Ok(meta) = fs::metadata(latest) {
            if let Ok(modified) = meta.modified() {
                if let Ok(elapsed) = modified.elapsed() {
                    if elapsed.as_secs() < 30 {
                        // Coalesce rapid auto-saves inside the 30s window instead of stacking files
                        return;
                    }
                }
            }
        }
    }

    let stamp = Local::now().format("%Y%m%d_%H%M%S_%3f");
    let snap = hdir.join(format!("{stamp}.md"));
    let _ = fs::write(snap, prev_content);
}

fn prune_snapshots(hdir: &Path, max_keep: usize) {
    let Ok(entries) = fs::read_dir(hdir) else {
        return;
    };
    let mut files: Vec<PathBuf> = entries
        .filter_map(Result::ok)
        .map(|e| e.path())
        .filter(|p| p.is_file())
        .collect();
    files.sort();
    if files.len() > max_keep {
        for old in &files[..files.len() - max_keep] {
            let _ = fs::remove_file(old);
        }
    }
}

pub fn list_note_history(rel_path: &str) -> Result<Vec<SnapshotInfo>, String> {
    let vault = get_vault_dir();
    let hdir = history_dir_for(&vault, rel_path);
    if !hdir.exists() {
        return Ok(Vec::new());
    }

    let mut list = Vec::new();
    for entry in fs::read_dir(&hdir).map_err(|e| e.to_string())?.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().to_string();
        let meta = entry.metadata().ok();
        let size_bytes = meta.as_ref().map(|m| m.len()).unwrap_or(0);
        let created_at = meta
            .and_then(|m| m.modified().ok())
            .map(|t| {
                let dt: chrono::DateTime<Local> = t.into();
                dt.format("%d.%m.%Y %H:%M:%S").to_string()
            })
            .unwrap_or_else(|| name.clone());

        list.push(SnapshotInfo {
            name,
            created_at,
            size_bytes,
        });
    }

    list.sort_by(|a, b| b.name.cmp(&a.name));
    Ok(list)
}

pub fn restore_note_version(rel_path: &str, snapshot_name: &str) -> Result<NoteDetail, String> {
    if snapshot_name.contains("..") || snapshot_name.contains('/') || snapshot_name.contains('\\') {
        return Err("Geçersiz sürüm adı".to_string());
    }
    let vault = get_vault_dir();
    let snap_path = history_dir_for(&vault, rel_path).join(snapshot_name);
    let old_raw = fs::read_to_string(&snap_path).map_err(|e| format!("Sürüm okunamadı: {e}"))?;
    let old_content = if lock::is_locked_text(&old_raw) {
        lock::open_note(&old_raw)?
    } else {
        old_raw
    };
    // Restore cleanly without spawning a duplicate history entry loop
    write_note_internal(rel_path, &old_content, false)
}

pub fn create_note(
    category_dir: &str,
    title: &str,
    template: Option<&str>,
) -> Result<NoteDetail, String> {
    let vault = get_vault_dir();
    let clean_dir = sanitize_folder_name(category_dir);
    let title = clean_note_title(title);
    let title = title.as_str();
    let folder = if clean_dir.is_empty() {
        "Gunluk_Yasam".to_string()
    } else {
        clean_dir
    };

    let slug = slugify(title);
    if template.is_none() {
        // a [[link]] to a note that is there: open it. Not when that file belongs to another title
        // with the same file name ("C++" is in "c.md", and "C#" would get it too); a note whose
        // heading was changed in the editor keeps its old file name, and an old link still finds it.
        // The note may have "-2" and so on in its file name (the first name was taken, or kept
        // for a trashed note), so those are looked at too.
        let trashed = trashed_paths(&vault);
        for n in 1..10_000 {
            let name = if n == 1 {
                in_dir(&folder, &format!("{slug}.md"))
            } else {
                in_dir(&folder, &format!("{slug}-{n}.md"))
            };
            if !sanitize_rel_path(&vault, &name)?.exists() {
                if trashed.contains(&name.to_lowercase()) {
                    continue;
                }
                break;
            }
            if let Ok(d) = read_note(&name) {
                let same_title = title_key(&d.meta.title) == title_key(title);
                let file_is_its_own = slugify(&d.meta.title) == slug;
                if same_title || (n == 1 && !file_is_its_own) {
                    return Ok(d);
                }
            }
        }
    }
    let rel_path = free_note_path(&vault, &folder, &slug)?;

    // Page content comes from the frontend template library (src/templates.ts); the backend only
    // creates the file with its heading.
    let body = format!(
        "# {title}

"
    );

    save_note(&rel_path, &body)
}

/// Today's note in Gunluk_Yasam. A new one gets `body`, the page the app built (blocks, carried tasks,
/// dates), or, without it, a short page with its title and headings in the app language (`lang`: "tr", "de", …).
pub fn open_or_create_daily_note(lang: &str, body: Option<&str>) -> Result<NoteDetail, String> {
    let today = Local::now().format("%Y-%m-%d").to_string();
    let rel_path = format!("Gunluk_Yasam/{today}.md");
    let vault = get_vault_dir();
    let full = sanitize_rel_path(&vault, &rel_path)?;
    if full.exists() {
        return read_note(&rel_path);
    }
    let date = Local::now().format("%d.%m.%Y").to_string();
    match body.filter(|b| b.starts_with("# ") && b.len() < 2_000_000) {
        Some(b) => save_note(&rel_path, b),
        None => save_note(&rel_path, &daily_body(lang, &date)),
    }
}

/// Text of a new daily note in the app language (Turkish for languages without their own text).
fn daily_body(lang: &str, date: &str) -> String {
    match lang {
        "de" => format!("# Tagesnotiz — {date}\n\n#tagesnotiz\n\n## Aufgaben\n- [ ] \n\n## Notizen des Tages\n- \n\n## Heute gelernt\n- \n"),
        "en" => format!("# Daily Note — {date}\n\n#daily\n\n## To do\n- [ ] \n\n## Notes of the day\n- \n\n## Something new I learned\n- \n"),
        "az" => format!("# Gündəlik Qeyd — {date}\n\n#gundelik\n\n## Ediləcəklər\n- [ ] \n\n## Günün qeydləri\n- \n\n## Öyrəndiyim yeni bir şey\n- \n"),
        _ => format!("# Günlük Not — {date}\n\n#gunluk #almanya-yasam\n\n## Yapılacaklar\n- [ ] \n\n## Gün İçi Notlar\n- \n\n## Öğrendiğim Yeni Bir Şey\n- \n"),
    }
}

pub fn rename_note(rel_path: &str, new_title: &str) -> Result<NoteDetail, String> {
    let clean_title = clean_note_title(new_title);
    let clean_title = clean_title.as_str();
    if clean_title.is_empty() {
        return Err("Başlık boş olamaz".to_string());
    }
    let vault = get_vault_dir();
    let old_full = sanitize_rel_path(&vault, rel_path)?;
    let raw = fs::read_to_string(&old_full).map_err(|e| format!("Not bulunamadı: {e}"))?;
    let header = lock::parse_header(&raw);
    let content = match &header {
        Some(_) => lock::open_note(&raw)?,
        None => raw,
    };
    let fallback = old_full
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("Not");
    let old_title = extract_title(&content, fallback);

    // Update or prepend # Title line (ignoring "# ..." lines inside code blocks)
    let mut replaced = false;
    let mut in_fence = false;
    let mut lines: Vec<String> = content
        .lines()
        .map(|l| {
            let t = l.trim_start();
            if t.starts_with("```") || t.starts_with("~~~") {
                in_fence = !in_fence;
            }
            if !replaced && !in_fence && l.trim().starts_with("# ") {
                replaced = true;
                format!("# {clean_title}")
            } else {
                l.to_string()
            }
        })
        .collect();
    if !replaced {
        lines.insert(0, format!("# {clean_title}"));
    }
    let new_content = lines.join("\n") + "\n";

    // the renamed file stays in the note's own directory (also a sub folder or the vault root)
    let dir = parent_dir(rel_path);
    let mut new_rel = in_dir(dir, &format!("{}.md", slugify(clean_title)));
    if new_rel != rel_path && sanitize_rel_path(&vault, &new_rel)?.exists() {
        new_rel = free_note_path(&vault, dir, &slugify(clean_title))?;
    }
    let new_full = sanitize_rel_path(&vault, &new_rel)?;

    let data = match &header {
        Some(h) => seal_with(&vault, &new_full, &new_content, h.show_title)?,
        None => new_content,
    };
    write_atomic(&new_full, data.as_bytes()).map_err(|e| format!("Kaydedilemedi: {e}"))?;
    if new_rel != rel_path {
        let _ = fs::remove_file(&old_full);
        relocate_note_sidecars(&vault, rel_path, &new_rel);
    }

    rewrite_wikilinks(&vault, &old_title, clean_title);
    read_note(&new_rel)
}

/// Moves pins, history snapshots and page design of a note along with the note file.
fn relocate_note_sidecars(vault: &Path, old_rel: &str, new_rel: &str) {
    let mut pins = load_pins(vault);
    if pins.remove(old_rel) {
        pins.insert(new_rel.to_string());
        save_pins(vault, &pins);
    }
    let tags = take_note_tags(vault, old_rel);
    put_note_tags(vault, new_rel, tags);
    let moves = [
        (
            history_dir_for(vault, old_rel),
            history_dir_for(vault, new_rel),
        ),
        (
            design_path_for(vault, old_rel),
            design_path_for(vault, new_rel),
        ),
        (
            crate::stats::stats_path_for(vault, old_rel),
            crate::stats::stats_path_for(vault, new_rel),
        ),
    ];
    for (from, to) in moves {
        if from.exists() {
            if let Some(p) = to.parent() {
                let _ = fs::create_dir_all(p);
            }
            let _ = fs::rename(from, to);
        }
    }
}

/// An existing top-level folder name (kept as-is, even with Turkish letters), or None.
fn existing_folder(vault: &Path, name: &str) -> Option<String> {
    let n = name.trim();
    if n.is_empty()
        || n.starts_with('.')
        || n.contains(['/', '\\', ':'])
        || n.contains("..")
        || n == "Ekler"
    {
        return None;
    }
    vault.join(n).is_dir().then(|| n.to_string())
}

fn md_files_in(dir: &Path, vault: &Path) -> Vec<String> {
    WalkDir::new(dir)
        .into_iter()
        .filter_map(Result::ok)
        .filter(|e| e.path().is_file() && e.path().extension().is_some_and(|x| x == "md"))
        .filter_map(|e| {
            e.path()
                .strip_prefix(vault)
                .ok()
                .map(|r| r.to_string_lossy().replace('\\', "/"))
        })
        .collect()
}

fn move_note_in(vault: &Path, rel_path: &str, target_folder: &str) -> Result<String, String> {
    let src = sanitize_rel_path(vault, rel_path)?;
    if !src.is_file() {
        return Err("Not bulunamadı".to_string());
    }
    let folder = match existing_folder(vault, target_folder) {
        Some(f) => f,
        None => {
            let clean = sanitize_folder_name(target_folder);
            if clean.is_empty() || clean == "Ekler" {
                return Err("Geçerli bir klasör seçin".to_string());
            }
            fs::create_dir_all(vault.join(&clean))
                .map_err(|e| format!("Klasör oluşturulamadı: {e}"))?;
            clean
        }
    };
    let file_name = src
        .file_name()
        .and_then(|s| s.to_str())
        .ok_or("Geçersiz dosya adı")?
        .to_string();
    let mut new_rel = format!("{folder}/{file_name}");
    if new_rel == rel_path {
        return Ok(new_rel);
    }
    if sanitize_rel_path(vault, &new_rel)?.exists() {
        let stem = Path::new(&file_name)
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("not");
        new_rel = free_note_path(vault, &folder, stem)?;
    }
    fs::rename(&src, sanitize_rel_path(vault, &new_rel)?)
        .map_err(|e| format!("Taşınamadı: {e}"))?;
    relocate_note_sidecars(vault, rel_path, &new_rel);
    Ok(new_rel)
}

/// Moves a note into another folder (the folder is created if needed).
pub fn move_note(rel_path: &str, target_folder: &str) -> Result<NoteDetail, String> {
    let new_rel = move_note_in(&get_vault_dir(), rel_path, target_folder)?;
    read_note(&new_rel)
}

fn delete_folder_in(vault: &Path, folder: &str) -> Result<usize, String> {
    let name = existing_folder(vault, folder).ok_or("Klasör bulunamadı")?;
    let dir = vault.join(&name);
    // only notes can go to the trash: a folder with other files in it (put there in the file
    // explorer) is left as it is, so those files are never deleted with it
    let others: Vec<String> = WalkDir::new(&dir)
        .into_iter()
        .filter_map(Result::ok)
        .filter(|e| e.path().is_file() && e.path().extension().is_none_or(|x| x != "md"))
        .map(|e| e.file_name().to_string_lossy().to_string())
        .take(3)
        .collect();
    if !others.is_empty() {
        return Err(format!("Klasörde not olmayan dosyalar var: {}", others.join(", ")));
    }
    let notes = md_files_in(&dir, vault);
    for rel in &notes {
        trash_note_in(vault, rel)?;
    }
    // Notes are in the trash (restorable); remove the now-empty folder and any leftovers
    fs::remove_dir_all(&dir).map_err(|e| format!("Klasör silinemedi: {e}"))?;
    Ok(notes.len())
}

/// Deletes a folder: every note inside goes to the trash (restorable), then the folder is removed.
pub fn delete_folder(folder: &str) -> Result<usize, String> {
    delete_folder_in(&get_vault_dir(), folder)
}

fn rename_folder_in(vault: &Path, old: &str, new_name: &str) -> Result<String, String> {
    let old_name = existing_folder(vault, old).ok_or("Klasör bulunamadı")?;
    let clean = sanitize_folder_name(new_name);
    if clean.is_empty() || clean == "Ekler" {
        return Err("Geçerli bir klasör adı girin".to_string());
    }
    if clean == old_name {
        return Ok(clean);
    }
    // "projeler" → "Projeler": Windows sees one folder, so the name goes through a temporary one
    let case_only = clean.to_lowercase() == old_name.to_lowercase();
    if !case_only && vault.join(&clean).exists() {
        return Err("Bu adda bir klasör zaten var".to_string());
    }
    let old_notes = md_files_in(&vault.join(&old_name), vault);
    if case_only {
        let tmp = vault.join(format!("{old_name}.lk-rename"));
        fs::rename(vault.join(&old_name), &tmp).map_err(|e| format!("Yeniden adlandırılamadı: {e}"))?;
        if let Err(e) = fs::rename(&tmp, vault.join(&clean)) {
            let _ = fs::rename(&tmp, vault.join(&old_name));
            return Err(format!("Yeniden adlandırılamadı: {e}"));
        }
    } else {
        fs::rename(vault.join(&old_name), vault.join(&clean))
            .map_err(|e| format!("Yeniden adlandırılamadı: {e}"))?;
    }
    for rel in old_notes {
        let new_rel = format!("{clean}{}", &rel[old_name.len()..]);
        relocate_note_sidecars(vault, &rel, &new_rel);
    }
    Ok(clean)
}

pub fn rename_folder(old: &str, new_name: &str) -> Result<Vec<String>, String> {
    rename_folder_in(&get_vault_dir(), old, new_name)?;
    Ok(list_folders())
}

/// Copy of a note titled "<title> (<suffix>)"; `suffix` is the app language's word for copy.
pub fn duplicate_note(rel_path: &str, suffix: &str) -> Result<NoteDetail, String> {
    let vault = get_vault_dir();
    let detail = read_note(rel_path)?;
    if detail.locked_out {
        return Err("Kilitli notu çoğaltmak için önce kilidi açın".to_string());
    }
    let suffix = if suffix.trim().is_empty() { "Kopya" } else { suffix.trim() };
    let new_title = format!("{} ({suffix})", detail.meta.title);
    let new_rel = free_note_path(&vault, parent_dir(rel_path), &slugify(&new_title))?;
    let updated = detail.content.replacen(
        &format!("# {}", detail.meta.title),
        &format!("# {new_title}"),
        1,
    );
    let created = if detail.meta.locked {
        // the copy of a locked note is locked too
        let full = sanitize_rel_path(&vault, &new_rel)?;
        let sealed = seal_with(&vault, &full, &updated, detail.meta.title_shown)?;
        write_atomic(&full, sealed.as_bytes()).map_err(|e| format!("Not kaydedilemedi: {e}"))?;
        read_note(&new_rel)?
    } else {
        write_note_internal(&new_rel, &updated, false)?
    };
    let src_d = design_path_for(&vault, rel_path);
    if src_d.exists() {
        let dst_d = design_path_for(&vault, &new_rel);
        if let Some(p) = dst_d.parent() {
            let _ = fs::create_dir_all(p);
        }
        let _ = fs::copy(src_d, dst_d);
    }
    if let Some(tags) = load_note_tags(&vault).get(rel_path).cloned() {
        put_note_tags(&vault, &new_rel, tags);
        return read_note(&new_rel);
    }
    Ok(created)
}

pub fn toggle_pin_note(rel_path: &str) -> Result<bool, String> {
    let vault = get_vault_dir();
    let _ = sanitize_rel_path(&vault, rel_path)?;
    let mut pins = load_pins(&vault);
    let now_pinned = if pins.contains(rel_path) {
        pins.remove(rel_path);
        false
    } else {
        pins.insert(rel_path.to_string());
        true
    };
    save_pins(&vault, &pins);
    Ok(now_pinned)
}

#[derive(Debug, Serialize, Deserialize)]
struct TrashMeta {
    original_rel_path: String,
    title: String,
    deleted_at: String,
    /// the note's button tags, given back when it is restored
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    tags: Vec<String>,
}

pub fn trash_note(rel_path: &str) -> Result<(), String> {
    trash_note_in(&get_vault_dir(), rel_path)
}

fn trash_note_in(vault: &Path, rel_path: &str) -> Result<(), String> {
    let full = sanitize_rel_path(vault, rel_path)?;
    if !full.exists() {
        return Err("Not bulunamadı".to_string());
    }

    let content = fs::read_to_string(&full).unwrap_or_default();
    let fallback = full.file_stem().and_then(|s| s.to_str()).unwrap_or("Not");
    let title = extract_title(&content, fallback);

    let trash_dir = vault.join(".lernkern").join("trash");
    let _ = fs::create_dir_all(&trash_dir);
    let stamp = Local::now().format("%Y%m%d_%H%M%S_%3f");
    let safe_name = rel_path.replace(['/', '\\'], "__");
    let trash_name = format!("{stamp}__{safe_name}");

    fs::rename(&full, trash_dir.join(&trash_name))
        .map_err(|e| format!("Çöp kutusuna taşınamadı: {e}"))?;

    let meta = TrashMeta {
        original_rel_path: rel_path.to_string(),
        title,
        deleted_at: Local::now().format("%d.%m.%Y %H:%M").to_string(),
        tags: take_note_tags(vault, rel_path),
    };
    if let Ok(json) = serde_json::to_string(&meta) {
        let _ = fs::write(trash_dir.join(format!("{trash_name}.meta.json")), json);
    }

    let mut pins = load_pins(vault);
    if pins.remove(rel_path) {
        save_pins(vault, &pins);
    }
    Ok(())
}

pub fn list_trash() -> Vec<TrashItem> {
    let vault = get_vault_dir();
    let trash_dir = vault.join(".lernkern").join("trash");
    let Ok(entries) = fs::read_dir(&trash_dir) else {
        return Vec::new();
    };

    let mut items = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().to_string();
        if name.ends_with(".meta.json") {
            continue;
        }
        let size_bytes = entry.metadata().map(|m| m.len()).unwrap_or(0);
        let meta_path = trash_dir.join(format!("{name}.meta.json"));
        let meta = fs::read_to_string(meta_path)
            .ok()
            .and_then(|s| serde_json::from_str::<TrashMeta>(&s).ok());

        items.push(TrashItem {
            trash_name: name.clone(),
            original_rel_path: meta
                .as_ref()
                .map(|m| m.original_rel_path.clone())
                .unwrap_or_else(|| name.clone()),
            title: meta.as_ref().map(|m| m.title.clone()).unwrap_or(name),
            deleted_at: meta
                .map(|m| m.deleted_at)
                .unwrap_or_else(|| "-".to_string()),
            size_bytes,
        });
    }

    items.sort_by(|a, b| b.trash_name.cmp(&a.trash_name));
    items
}

pub fn restore_from_trash(trash_name: &str) -> Result<NoteDetail, String> {
    if trash_name.contains("..") || trash_name.contains('/') || trash_name.contains('\\') {
        return Err("Geçersiz çöp öğesi".to_string());
    }
    let vault = get_vault_dir();
    let target_rel = restore_from_trash_in(&vault, trash_name)?;
    read_note(&target_rel)
}

/// Puts a trashed note back where it was, or next to it under a free name when another note
/// has that name now (a move onto it would overwrite that note). Returns where it went.
fn restore_from_trash_in(vault: &Path, trash_name: &str) -> Result<String, String> {
    let trash_dir = vault.join(".lernkern").join("trash");
    let file_path = trash_dir.join(trash_name);
    let meta_path = trash_dir.join(format!("{trash_name}.meta.json"));

    let meta = fs::read_to_string(&meta_path)
        .ok()
        .and_then(|s| serde_json::from_str::<TrashMeta>(&s).ok());
    let tags = meta.as_ref().map(|m| m.tags.clone()).unwrap_or_default();
    let target_rel = meta
        .map(|m| m.original_rel_path)
        .unwrap_or_else(|| format!("Gunluk_Yasam/{trash_name}"));
    if !file_path.is_file() {
        return Err("Geçersiz çöp öğesi".to_string());
    }

    let mut target_rel = target_rel;
    if sanitize_rel_path(vault, &target_rel)?.exists() {
        let stem = Path::new(&target_rel)
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("not")
            .to_string();
        target_rel = free_note_path(vault, parent_dir(&target_rel), &stem)?;
    }
    let target_full = sanitize_rel_path(vault, &target_rel)?;
    if let Some(parent) = target_full.parent() {
        let _ = fs::create_dir_all(parent);
    }
    fs::rename(&file_path, &target_full).map_err(|e| format!("Geri yüklenemedi: {e}"))?;
    let _ = fs::remove_file(meta_path);
    put_note_tags(vault, &target_rel, tags);
    Ok(target_rel)
}

fn cleanup_note_sidecars(vault: &Path, orig_rel_path: &str) {
    // a note that lives under that name again owns them now
    if sanitize_rel_path(vault, orig_rel_path).is_ok_and(|p| p.exists()) {
        return;
    }
    let hdir = history_dir_for(vault, orig_rel_path);
    if hdir.exists() {
        let _ = fs::remove_dir_all(hdir);
    }
    let dpath = design_path_for(vault, orig_rel_path);
    if dpath.exists() {
        let _ = fs::remove_file(dpath);
    }
    let spath = crate::stats::stats_path_for(vault, orig_rel_path);
    if spath.exists() {
        let _ = fs::remove_file(spath);
    }
}

pub fn delete_trash_permanently(trash_name: &str) -> Result<(), String> {
    if trash_name.contains("..") || trash_name.contains('/') || trash_name.contains('\\') {
        return Err("Geçersiz çöp öğesi".to_string());
    }
    let vault = get_vault_dir();
    let trash_dir = vault.join(".lernkern").join("trash");
    let meta_path = trash_dir.join(format!("{trash_name}.meta.json"));
    if let Some(meta) = fs::read_to_string(&meta_path)
        .ok()
        .and_then(|s| serde_json::from_str::<TrashMeta>(&s).ok())
    {
        cleanup_note_sidecars(&vault, &meta.original_rel_path);
    }
    let _ = fs::remove_file(trash_dir.join(trash_name));
    let _ = fs::remove_file(meta_path);
    Ok(())
}

pub fn empty_trash() -> Result<(), String> {
    let vault = get_vault_dir();
    let trash_dir = vault.join(".lernkern").join("trash");
    if trash_dir.exists() {
        for entry in fs::read_dir(&trash_dir)
            .map_err(|e| e.to_string())?
            .flatten()
        {
            let p = entry.path();
            if p.file_name()
                .and_then(|s| s.to_str())
                .is_some_and(|n| n.ends_with(".meta.json"))
            {
                if let Some(meta) = fs::read_to_string(&p)
                    .ok()
                    .and_then(|s| serde_json::from_str::<TrashMeta>(&s).ok())
                {
                    cleanup_note_sidecars(&vault, &meta.original_rel_path);
                }
            }
            let _ = fs::remove_file(p);
        }
    }
    Ok(())
}

/// `encrypt`: the file goes into a locked note, so it is stored encrypted (and never shared
/// with an identical plain copy).
pub fn save_attachment(file_name: &str, base64_data: &str, encrypt: bool) -> Result<String, String> {
    let vault = get_vault_dir();
    let ekler_dir = vault.join("Ekler");
    let _ = fs::create_dir_all(&ekler_dir);

    let raw_b64 = base64_data.split_once(',').map_or(base64_data, |(_, b)| b);
    let mut bytes = general_purpose::STANDARD
        .decode(raw_b64)
        .map_err(|e| format!("Dosya çözümlenemedi: {e}"))?;
    if encrypt {
        bytes = lock::encrypt_file_bytes(&bytes)?;
    }

    // Deduplicate identical attachment content so repeated inserts never waste space
    if let (false, Ok(entries)) = (encrypt, fs::read_dir(&ekler_dir)) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_file()
                && entry
                    .metadata()
                    .is_ok_and(|m| m.len() == bytes.len() as u64)
                && fs::read(&p).is_ok_and(|existing| existing == bytes)
            {
                if let Some(name) = p.file_name().and_then(|s| s.to_str()) {
                    return Ok(name.to_string());
                }
            }
        }
    }

    let clean_name: String = file_name
        .replace(
            [
                '/', '\\', ':', '*', '?', '"', '<', '>', '|', '&', '%', '^', '[', ']',
            ],
            "_",
        )
        .chars()
        .filter(|c| !c.is_control())
        .collect();
    let clean_name = if clean_name.trim().is_empty() {
        "dosya".to_string()
    } else {
        clean_name
    };
    let stamp = Local::now().format("%Y%m%d_%H%M%S").to_string();
    write_new_attachment(&ekler_dir, &stamp, &clean_name, &bytes)
        .map_err(|e| format!("Ek kaydedilemedi: {e}"))
}

/// Writes under "<stamp>_<name>", or "<stamp>_<stem>-2.ext", "-3" … when that name is taken: two
/// different files with the same name saved in the same second (even at the same moment, since
/// saving runs off the main thread) must never overwrite each other.
fn write_new_attachment(
    dir: &Path,
    stamp: &str,
    clean_name: &str,
    bytes: &[u8],
) -> std::io::Result<String> {
    use std::io::Write;
    let (stem, ext) = match clean_name.rfind('.') {
        Some(i) if i > 0 => (&clean_name[..i], &clean_name[i..]),
        _ => (clean_name, ""),
    };
    for n in 1..10_000 {
        let name = if n == 1 {
            format!("{stamp}_{clean_name}")
        } else {
            format!("{stamp}_{stem}-{n}{ext}")
        };
        match fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(dir.join(&name))
        {
            Ok(mut f) => {
                f.write_all(bytes)?;
                return Ok(name);
            }
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(e),
        }
    }
    Err(std::io::Error::other("boş dosya adı bulunamadı"))
}

pub fn read_attachment_data_url(file_name: &str) -> Result<String, String> {
    if file_name.contains("..") || file_name.contains('/') || file_name.contains('\\') {
        return Err("Geçersiz dosya adı".to_string());
    }
    let vault = get_vault_dir();
    let path = vault.join("Ekler").join(file_name);
    let mut bytes = fs::read(&path).map_err(|e| format!("Ek okunamadı: {e}"))?;
    if lock::is_encrypted_file(&bytes) {
        bytes = lock::decrypt_file_bytes(&bytes)?;
    }
    let ext = path
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_lowercase();
    let mime = match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "svg" => "image/svg+xml",
        "bmp" => "image/bmp",
        "avif" => "image/avif",
        "ico" => "image/x-icon",
        "jfif" => "image/jpeg",
        _ => "application/octet-stream",
    };
    let b64 = general_purpose::STANDARD.encode(bytes);
    Ok(format!("data:{mime};base64,{b64}"))
}

pub fn open_attachment(file_name: &str) -> Result<(), String> {
    if file_name.contains("..") || file_name.contains('/') || file_name.contains('\\') {
        return Err("Geçersiz dosya adı".to_string());
    }
    let mut path = get_vault_dir().join("Ekler").join(file_name);
    if !path.exists() {
        return Err("Ek dosya bulunamadı".to_string());
    }
    if file_is_encrypted(&path) {
        // other programs get a decrypted copy in the temp folder (removed when the notes lock)
        let bytes = fs::read(&path).map_err(|e| format!("Ek okunamadı: {e}"))?;
        path = lock::open_copy(file_name, &bytes)?;
    }
    #[cfg(target_os = "windows")]
    {
        // explorer.exe opens the file with its default app. The old `cmd /C start` call let a file name
        // containing "&" run arbitrary commands.
        Command::new("explorer")
            .arg(&path)
            .spawn()
            .map_err(|e| format!("Dosya açılamadı: {e}"))?;
    }
    #[cfg(not(target_os = "windows"))]
    {
        Command::new("xdg-open")
            .arg(&path)
            .spawn()
            .map_err(|e| format!("Dosya açılamadı: {e}"))?;
    }
    Ok(())
}

fn file_is_encrypted(path: &Path) -> bool {
    use std::io::Read;
    let mut head = [0u8; 7];
    fs::File::open(path)
        .and_then(|mut f| f.read_exact(&mut head))
        .is_ok()
        && lock::is_encrypted_file(&head)
}

/* ---------------- locking a note ---------------- */

fn snapshot_files(hdir: &Path) -> Vec<PathBuf> {
    fs::read_dir(hdir)
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.is_file())
        .collect()
}

/// The text of every other note file (live, in the trash, earlier versions), not this note's.
fn other_note_texts(vault: &Path, except_rel: &str) -> Vec<String> {
    let own_history = history_dir_for(vault, except_rel);
    let backups = vault.join(".lernkern").join("backups");
    let own = vault.join(except_rel);
    WalkDir::new(vault)
        .into_iter()
        .filter_entry(|e| {
            !(e.depth() == 1 && e.file_name() == "Ekler")
                && e.path() != own_history
                && e.path() != backups
        })
        .filter_map(Result::ok)
        .filter(|e| {
            let p = e.path();
            p.is_file()
                && p != own
                && p.extension().is_some_and(|x| x == "md")
        })
        .filter_map(|e| fs::read_to_string(e.path()).ok())
        .collect()
}

/// Locks a note, or changes whether a locked note's title stays readable. The note, its earlier
/// versions and the attachments no unlocked note (nor the canvas or a page design) uses are
/// encrypted.
pub fn lock_note(rel_path: &str, show_title: bool) -> Result<NoteDetail, String> {
    lock_note_in(&get_vault_dir(), rel_path, show_title)?;
    read_note(rel_path)
}

fn lock_note_in(vault: &Path, rel_path: &str, show_title: bool) -> Result<(), String> {
    if !lock::is_unlocked() {
        return Err("Önce ana parolayla kilidi açın".to_string());
    }
    let full = sanitize_rel_path(vault, rel_path)?;
    let raw = fs::read_to_string(&full).map_err(|e| format!("Not okunamadı: {e}"))?;
    let plain = if lock::is_locked_text(&raw) {
        lock::open_note(&raw)?
    } else {
        raw
    };
    let sealed = seal_with(vault, &full, &plain, show_title)?;
    write_atomic(&full, sealed.as_bytes()).map_err(|e| format!("Not kaydedilemedi: {e}"))?;

    // earlier versions would give the text away
    for snap in snapshot_files(&history_dir_for(vault, rel_path)) {
        if let Ok(text) = fs::read_to_string(&snap) {
            let old_plain = if lock::is_locked_text(&text) {
                match lock::open_note(&text) {
                    Ok(p) => p,
                    Err(_) => continue,
                }
            } else {
                text
            };
            let s = seal_with(vault, &full, &old_plain, show_title)?;
            write_atomic(&snap, s.as_bytes()).map_err(|e| format!("Sürüm kilitlenemedi: {e}"))?;
        }
    }

    // attachments: the ones nothing readable without the password still needs
    let mut readable: String = other_note_texts(vault, rel_path)
        .into_iter()
        .filter(|t| !lock::is_locked_text(t))
        .collect::<Vec<_>>()
        .join("\n");
    let lk = vault.join(".lernkern");
    readable.push_str(&fs::read_to_string(lk.join("canvas.json")).unwrap_or_default());
    for e in fs::read_dir(lk.join("designs")).into_iter().flatten().flatten() {
        readable.push_str(&fs::read_to_string(e.path()).unwrap_or_default());
    }
    let mine = lock::parse_header(&sealed).map(|h| h.files).unwrap_or_default();
    for name in mine {
        if crate::report::mentions(&readable, &crate::report::name_forms(&name)) {
            continue;
        }
        let p = vault.join("Ekler").join(&name);
        if let Ok(bytes) = fs::read(&p) {
            if !lock::is_encrypted_file(&bytes) {
                let enc = lock::encrypt_file_bytes(&bytes)?;
                write_atomic(&p, &enc).map_err(|e| format!("Ek şifrelenemedi: {e}"))?;
            }
        }
    }
    Ok(())
}

/// Removes a note's lock: the note, its versions and the attachments no other locked note uses
/// are stored readable again.
pub fn unlock_note(rel_path: &str) -> Result<NoteDetail, String> {
    unlock_note_in(&get_vault_dir(), rel_path)?;
    read_note(rel_path)
}

fn unlock_note_in(vault: &Path, rel_path: &str) -> Result<(), String> {
    let full = sanitize_rel_path(vault, rel_path)?;
    let raw = fs::read_to_string(&full).map_err(|e| format!("Not okunamadı: {e}"))?;
    let Some(header) = lock::parse_header(&raw) else {
        return Ok(());
    };
    let plain = lock::open_note(&raw)?;
    write_atomic(&full, plain.as_bytes()).map_err(|e| format!("Not kaydedilemedi: {e}"))?;

    // attachments of this note, also ones only its earlier versions show
    let mut names = header.files;
    names.extend(attachments_used(vault, &plain));
    for snap in snapshot_files(&history_dir_for(vault, rel_path)) {
        if let Ok(text) = fs::read_to_string(&snap) {
            if let Some(h) = lock::parse_header(&text) {
                names.extend(h.files);
                if let Ok(p) = lock::open_note(&text) {
                    let _ = write_atomic(&snap, p.as_bytes());
                }
            }
        }
    }

    let still_locked: HashSet<String> = other_note_texts(vault, rel_path)
        .iter()
        .filter_map(|t| lock::parse_header(t))
        .flat_map(|h| h.files)
        .collect();
    names.sort();
    names.dedup();
    for name in names {
        if still_locked.contains(&name) {
            continue;
        }
        let p = vault.join("Ekler").join(&name);
        if let Ok(bytes) = fs::read(&p) {
            if lock::is_encrypted_file(&bytes) {
                let dec = lock::decrypt_file_bytes(&bytes)?;
                write_atomic(&p, &dec).map_err(|e| format!("Ek açılamadı: {e}"))?;
            }
        }
    }
    Ok(())
}

pub fn get_global_graph() -> GlobalGraph {
    let notes = list_notes();
    let nodes: Vec<GraphNode> = notes
        .iter()
        .map(|n| GraphNode {
            id: n.rel_path.clone(),
            title: n.title.clone(),
            folder: n.folder.clone(),
        })
        .collect();

    let mut edges = Vec::new();
    for note in &notes {
        for link_title in &note.links {
            if let Some(target) = notes
                .iter()
                .find(|t| title_key(&t.title) == title_key(link_title))
            {
                edges.push(GraphEdge {
                    from: note.rel_path.clone(),
                    to: target.rel_path.clone(),
                });
            }
        }
    }

    GlobalGraph { nodes, edges }
}

pub fn read_canvas_json() -> String {
    let path = get_vault_dir().join(".lernkern").join("canvas.json");
    fs::read_to_string(path)
        .unwrap_or_else(|_| "{\"items\":[],\"edges\":[],\"strokes\":[]}".to_string())
}

pub fn save_canvas_json(json: &str) -> Result<(), String> {
    let path = get_vault_dir().join(".lernkern").join("canvas.json");
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    fs::write(path, json).map_err(|e| format!("Kanvas kaydedilemedi: {e}"))
}

pub fn read_note_design(rel_path: &str) -> String {
    let key = rel_path.replace(['/', '\\'], "__");
    let path = get_vault_dir()
        .join(".lernkern")
        .join("designs")
        .join(format!("{key}.json"));
    fs::read_to_string(path)
        .unwrap_or_else(|_| "{\"cover\":\"none\",\"icon\":\"\",\"items\":[]}".to_string())
}

pub fn save_note_design(rel_path: &str, json: &str) -> Result<(), String> {
    let key = rel_path.replace(['/', '\\'], "__");
    let dir = get_vault_dir().join(".lernkern").join("designs");
    let _ = fs::create_dir_all(&dir);
    fs::write(dir.join(format!("{key}.json")), json)
        .map_err(|e| format!("Sayfa tasarımı kaydedilemedi: {e}"))
}

pub fn read_user_prefs() -> String {
    let path = get_vault_dir().join(".lernkern").join("prefs.json");
    fs::read_to_string(path).unwrap_or_else(|_| "{}".to_string())
}

pub fn save_user_prefs(json: &str) -> Result<(), String> {
    let dir = get_vault_dir().join(".lernkern");
    let _ = fs::create_dir_all(&dir);
    fs::write(dir.join("prefs.json"), json).map_err(|e| format!("Tercihler kaydedilemedi: {e}"))
}

pub fn search_notes(query: &str) -> SearchResponse {
    search_notes_in(&get_vault_dir(), query)
}

/// The notes that have every word of the query, best first (see search.rs).
fn search_notes_in(vault: &Path, query: &str) -> SearchResponse {
    let start = Instant::now();
    let q = crate::search::Query::new(query);
    let mut scored: Vec<(f64, SearchHit)> = Vec::new();

    // each note's text comes with its list entry: every file is read at most once (and an
    // unchanged plain note not at all); a locked note's text is searched only while unlocked
    let mut texts: Vec<Arc<crate::search::Prepared>> = Vec::new();
    for (n, content) in collect_notes_in(vault, true) {
        let content = content.unwrap_or_else(|| Arc::new(crate::search::Prepared::new("")));
        let hit = |snippet: String, words: Vec<String>| SearchHit {
            title: n.title.clone(),
            rel_path: n.rel_path.clone(),
            category: n.category.clone(),
            snippet,
            words,
            tags: n.tags.clone(),
        };
        if q.is_empty() {
            scored.push((0.0, hit(n.snippet.clone(), Vec::new())));
            continue;
        }
        let doc = crate::search::Doc { title: &n.title, tags: &n.tags, folder: &n.folder, text: &content };
        if let Some(found) = q.find(&doc) {
            scored.push((found.score, hit(n.snippet.clone(), found.words)));
            // a locked note's text stays out of the list
            texts.push(if n.locked { Arc::new(crate::search::Prepared::new("")) } else { content });
        }
    }
    // best first; the same score keeps the list order (pinned, then by title)
    let mut order: Vec<usize> = (0..scored.len()).collect();
    order.sort_by(|&a, &b| scored[b].0.partial_cmp(&scored[a].0).unwrap_or(std::cmp::Ordering::Equal));
    let mut slots: Vec<Option<SearchHit>> = scored.into_iter().map(|(_, h)| Some(h)).collect();
    let hits = order
        .into_iter()
        .enumerate()
        .filter_map(|(rank, i)| {
            let mut h = slots[i].take()?;
            // the line around the match for the first ones (the list shows these)
            if rank < 60 {
                if let Some(s) = crate::search::snippet_for(&texts[i].readable, &h.words) {
                    h.snippet = s;
                }
            }
            Some(h)
        })
        .collect();

    let elapsed_ms = (start.elapsed().as_secs_f64() * 1000.0 * 100.0).round() / 100.0;
    SearchResponse { hits, elapsed_ms }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn note_file_names_are_safe_on_windows_and_never_taken_twice() {
        assert_eq!(slugify("CON"), "con-not");
        assert_eq!(slugify("Nul"), "nul-not");
        assert_eq!(slugify("com1"), "com1-not");
        assert_eq!(slugify("Konsol"), "konsol");
        assert_eq!(slugify("Combo"), "combo");
        assert_eq!(sanitize_folder_name("CON"), "CON_");
        assert_eq!(sanitize_folder_name("Projeler"), "Projeler");
        let long = "Çok uzun başlık ".repeat(40);
        let s = slugify(&long);
        assert!(s.chars().count() <= 80 && !s.ends_with('-'), "{s}");
        assert_eq!(clean_note_title("  # Elma  "), "Elma");
        assert_eq!(clean_note_title("Bir\nİki"), "Bir İki");
        assert_eq!(clean_note_title("C# notları"), "C# notları");
        assert_eq!(clean_note_title("Plan [[taslak]]"), "Plan [taslak]");

        let v = std::env::temp_dir().join(format!("lk_freepath_{}", std::process::id()));
        let _ = fs::remove_dir_all(&v);
        fs::create_dir_all(v.join("A")).unwrap();
        assert_eq!(free_note_path(&v, "A", "elma").unwrap(), "A/elma.md");
        fs::write(v.join("A/elma.md"), "# Elma").unwrap();
        assert_eq!(free_note_path(&v, "A", "elma").unwrap(), "A/elma-2.md");
        fs::write(v.join("A/elma-2.md"), "# Elma").unwrap();
        assert_eq!(free_note_path(&v, "A", "elma").unwrap(), "A/elma-3.md");
        assert_eq!(free_note_path(&v, "", "kok").unwrap(), "kok.md");
        let _ = fs::remove_dir_all(&v);
    }

    #[test]
    fn a_folder_name_can_change_only_its_letter_case() {
        let v = std::env::temp_dir().join(format!("lk_foldercase_{}", std::process::id()));
        let _ = fs::remove_dir_all(&v);
        fs::create_dir_all(v.join("projeler")).unwrap();
        fs::write(v.join("projeler/plan.md"), "# Plan").unwrap();
        assert_eq!(rename_folder_in(&v, "projeler", "Projeler").unwrap(), "Projeler");
        let names: Vec<String> = fs::read_dir(&v).unwrap().flatten().map(|e| e.file_name().to_string_lossy().to_string()).collect();
        assert!(names.contains(&"Projeler".to_string()), "{names:?}");
        assert!(v.join("Projeler/plan.md").is_file());
        // another existing folder is still refused
        fs::create_dir_all(v.join("Arsiv")).unwrap();
        assert!(rename_folder_in(&v, "Projeler", "Arsiv").is_err());
        let _ = fs::remove_dir_all(&v);
    }

    #[test]
    fn a_restored_note_never_overwrites_a_note_that_took_its_name() {
        let v = std::env::temp_dir().join(format!("lk_restore_{}", std::process::id()));
        let _ = fs::remove_dir_all(&v);
        fs::create_dir_all(v.join("Notlar")).unwrap();
        fs::write(v.join("Notlar/plan.md"), "# Plan\n\neski").unwrap();
        trash_note_in(&v, "Notlar/plan.md").unwrap();
        // the trashed note's name stays free for it
        assert_eq!(free_note_path(&v, "Notlar", "plan").unwrap(), "Notlar/plan-2.md");
        // a note made outside the app (or an old version) under the same name
        fs::write(v.join("Notlar/plan.md"), "# Plan\n\nyeni").unwrap();
        let trash_name = fs::read_dir(v.join(".lernkern/trash"))
            .unwrap()
            .flatten()
            .map(|e| e.file_name().to_string_lossy().to_string())
            .find(|n| !n.ends_with(".meta.json"))
            .unwrap();
        let back = restore_from_trash_in(&v, &trash_name).unwrap();
        assert_eq!(back, "Notlar/plan-2.md");
        assert!(fs::read_to_string(v.join("Notlar/plan.md")).unwrap().contains("yeni"));
        assert!(fs::read_to_string(v.join("Notlar/plan-2.md")).unwrap().contains("eski"));
        let _ = fs::remove_dir_all(&v);
    }

    #[test]
    fn button_tags_stay_out_of_the_text_and_follow_the_note() {
        let v = std::env::temp_dir().join(format!("lk_owntags_{}", std::process::id()));
        let _ = fs::remove_dir_all(&v);
        fs::create_dir_all(v.join("Notlar")).unwrap();
        fs::write(v.join("Notlar/plan.md"), "# Plan\n\n#okul metin").unwrap();
        let tags = |list: &[&str]| list.iter().map(|t| t.to_string()).collect::<Vec<_>>();
        // typed without "#", twice, and one that cannot be a tag
        set_note_tags_in(&v, "Notlar/plan.md", &tags(&["proje", "#Proje", "12", "#Okul"])).unwrap();
        assert_eq!(fs::read_to_string(v.join("Notlar/plan.md")).unwrap(), "# Plan\n\n#okul metin");
        let meta = |rel: &str| {
            collect_notes_in(&v, false)
                .into_iter()
                .map(|(m, _)| m)
                .find(|m| m.rel_path == rel)
                .unwrap()
        };
        let m = meta("Notlar/plan.md");
        assert_eq!(m.own_tags, tags(&["#Okul", "#proje"]));
        // "#okul" in the text and the button tag "#Okul" are one tag
        assert_eq!(m.tags.len(), 2);
        // a move takes them along
        let moved = move_note_in(&v, "Notlar/plan.md", "Okul").unwrap();
        assert_eq!(meta(&moved).own_tags, tags(&["#Okul", "#proje"]));
        // the trash keeps them and gives them back
        trash_note_in(&v, &moved).unwrap();
        assert!(load_note_tags(&v).is_empty());
        let trash_name = fs::read_dir(v.join(".lernkern/trash"))
            .unwrap()
            .flatten()
            .map(|e| e.file_name().to_string_lossy().to_string())
            .find(|n| !n.ends_with(".meta.json"))
            .unwrap();
        let back = restore_from_trash_in(&v, &trash_name).unwrap();
        assert_eq!(meta(&back).own_tags, tags(&["#Okul", "#proje"]));
        // an empty list removes the entry
        fs::write(v.join("Okul/gone.md"), "# Gone").unwrap();
        set_note_tags_in(&v, "Okul/gone.md", &tags(&["#x"])).unwrap();
        fs::remove_file(v.join("Okul/gone.md")).unwrap();
        prune_note_tags(&v);
        assert!(!load_note_tags(&v).contains_key("Okul/gone.md"));
        set_note_tags_in(&v, &back, &[]).unwrap();
        assert!(load_note_tags(&v).is_empty());
        assert!(set_note_tags_in(&v, "Notlar/yok.md", &tags(&["#a"])).is_err());
        let _ = fs::remove_dir_all(&v);
    }

    #[test]
    fn deleting_a_trashed_note_keeps_the_history_of_a_live_note_with_its_name() {
        let v = std::env::temp_dir().join(format!("lk_trashside_{}", std::process::id()));
        let _ = fs::remove_dir_all(&v);
        fs::create_dir_all(v.join("Notlar")).unwrap();
        fs::write(v.join("Notlar/plan.md"), "# Plan").unwrap();
        let design = design_path_for(&v, "Notlar/plan.md");
        fs::create_dir_all(design.parent().unwrap()).unwrap();
        fs::write(&design, "{}").unwrap();
        cleanup_note_sidecars(&v, "Notlar/plan.md");
        assert!(design.exists(), "a live note keeps its page design");
        fs::remove_file(v.join("Notlar/plan.md")).unwrap();
        cleanup_note_sidecars(&v, "Notlar/plan.md");
        assert!(!design.exists());
        let _ = fs::remove_dir_all(&v);
    }

    #[test]
    fn titles_and_search_ignore_letter_case_the_turkish_way_too() {
        assert_eq!(title_key("İstanbul"), title_key("istanbul"));
        assert_eq!(title_key(" IŞIK "), title_key("ışık"));
        assert!(fold_case("Der Ingenieur").contains(&fold_case("ingenieur")));
        assert_eq!(replace_wikilink_in_text("a [[istanbul]] b", &title_key("İstanbul"), "İzmir"), "a [[İzmir]] b");
    }

    #[test]
    fn a_folder_with_other_files_is_not_deleted() {
        let v = std::env::temp_dir().join(format!("lk_delfolder_{}", std::process::id()));
        let _ = fs::remove_dir_all(&v);
        fs::create_dir_all(v.join("Okul")).unwrap();
        fs::write(v.join("Okul/ders.md"), "# Ders").unwrap();
        fs::write(v.join("Okul/odev.pdf"), "pdf").unwrap();
        let err = delete_folder_in(&v, "Okul").unwrap_err();
        assert!(err.contains("odev.pdf"), "{err}");
        assert!(v.join("Okul/ders.md").is_file() && v.join("Okul/odev.pdf").is_file());
        fs::remove_file(v.join("Okul/odev.pdf")).unwrap();
        assert_eq!(delete_folder_in(&v, "Okul").unwrap(), 1);
        assert!(!v.join("Okul").exists());
        let _ = fs::remove_dir_all(&v);
    }

    #[test]
    fn the_note_list_reads_a_changed_note_anew_and_keeps_an_unchanged_one() {
        let v = std::env::temp_dir().join(format!("lk_notecache_{}", std::process::id()));
        let _ = fs::remove_dir_all(&v);
        fs::create_dir_all(v.join("Notlar")).unwrap();
        let a = v.join("Notlar/a.md");
        fs::write(&a, "# Elma\n\n#meyve [[Armut]] kirmizi\n").unwrap();
        fs::write(v.join("Notlar/b.md"), "# Armut\n\nyesil\n").unwrap();
        let first = collect_notes_in(&v, true);
        assert_eq!(first.len(), 2);
        let elma = first.iter().find(|(m, _)| m.title == "Elma").unwrap();
        assert!(!elma.0.tags.is_empty());
        assert_eq!(elma.0.tags, extract_tags("# Elma\n\n#meyve [[Armut]] kirmizi\n"));
        assert_eq!(elma.0.links, vec!["Armut".to_string()]);
        assert!(elma.1.as_deref().unwrap().readable.contains("kirmizi"));

        // the app writes it: same size, at once
        write_atomic(&a, "# Elmo\n\n#meyve [[Armut]] kirmizi\n".as_bytes()).unwrap();
        let second = collect_notes_in(&v, false);
        assert!(second.iter().any(|(m, _)| m.title == "Elmo"));
        assert!(second.iter().all(|(_, t)| t.is_none()));

        // changed outside the app (another size)
        std::thread::sleep(std::time::Duration::from_millis(20));
        fs::write(&a, "# Kiraz\n\nyeni metin burada\n").unwrap();
        let third = collect_notes_in(&v, true);
        let k = third.iter().find(|(m, _)| m.title == "Kiraz").unwrap();
        assert!(k.0.tags.is_empty());
        assert!(k.1.as_deref().unwrap().readable.contains("yeni metin"));

        // deleted outside the app
        fs::remove_file(&a).unwrap();
        assert_eq!(collect_notes_in(&v, false).len(), 1);
        assert!(!note_cache().contains_key(&a));
        let _ = fs::remove_dir_all(&v);
    }

    #[test]
    fn locking_a_note_encrypts_its_text_versions_and_own_attachments() {
        let _guard = lock::TEST_GUARD.lock().unwrap_or_else(|e| e.into_inner());
        let v = std::env::temp_dir().join(format!("lk_locknote_{}", std::process::id()));
        let _ = fs::remove_dir_all(&v);
        fs::create_dir_all(v.join("Ekler")).unwrap();
        fs::create_dir_all(v.join("Notlar")).unwrap();
        fs::write(v.join("Ekler/20261205_100000_kimlik.png"), b"PNG-OWN").unwrap();
        fs::write(v.join("Ekler/20261205_100000_ortak.png"), b"PNG-SHARED").unwrap();
        let rel = "Notlar/gizli.md";
        let text = "# Gizli plan\n\nBanka: 1234 ![](Ekler/20261205_100000_kimlik.png) ![](Ekler/20261205_100000_ortak.png)\n";
        fs::write(v.join(rel), text).unwrap();
        fs::write(v.join("Notlar/acik.md"), "# Açık\n\n![](Ekler/20261205_100000_ortak.png)\n").unwrap();
        let hdir = history_dir_for(&v, rel);
        fs::create_dir_all(&hdir).unwrap();
        fs::write(hdir.join("20261201_100000_000.md"), "# Gizli plan\n\neski sır\n").unwrap();

        let pw = "test-parola";
        lock::test_setup(&v, pw);
        lock_note_in(&v, rel, false).unwrap();
        let file = fs::read_to_string(v.join(rel)).unwrap();
        assert!(file.starts_with("# Kilitli not\n"));
        assert!(!file.contains("Banka") && !file.contains("Gizli plan"));
        let snap = fs::read_to_string(hdir.join("20261201_100000_000.md")).unwrap();
        assert!(!snap.contains("eski sır"));
        // only the note's own picture is encrypted; the one another note shows stays readable
        assert!(lock::is_encrypted_file(&fs::read(v.join("Ekler/20261205_100000_kimlik.png")).unwrap()));
        assert_eq!(fs::read(v.join("Ekler/20261205_100000_ortak.png")).unwrap(), b"PNG-SHARED");
        // the plain header still names both, so storage cleanup keeps them
        assert_eq!(lock::parse_header(&file).unwrap().files.len(), 2);

        // saving keeps it locked
        let new_text = "# Gizli plan\n\nyeni metin ![](Ekler/20261205_100000_kimlik.png)\n";
        write_note_in(&v, rel, new_text, true).unwrap();
        let file = fs::read_to_string(v.join(rel)).unwrap();
        assert!(lock::is_locked_text(&file) && !file.contains("yeni metin"));
        assert_eq!(open_text(&file).unwrap().0, new_text);

        // locked: no text, and no save in the clear
        lock::lock_now();
        assert_eq!(open_text(&file).unwrap(), (String::new(), true));
        assert!(write_note_in(&v, rel, "# x\n", false).is_err());
        assert!(lock_note_in(&v, rel, true).is_err());
        assert_eq!(fs::read_to_string(v.join(rel)).unwrap(), file);

        // removing the lock gives everything back
        lock::unlock(&v, pw).unwrap();
        unlock_note_in(&v, rel).unwrap();
        assert_eq!(fs::read_to_string(v.join(rel)).unwrap(), new_text);
        assert_eq!(fs::read(v.join("Ekler/20261205_100000_kimlik.png")).unwrap(), b"PNG-OWN");
        let snaps = snapshot_files(&hdir);
        assert!(snaps.iter().all(|s| !lock::is_locked_text(&fs::read_to_string(s).unwrap())));
        assert!(snaps.iter().any(|s| fs::read_to_string(s).unwrap().contains("eski sır")));
        lock::lock_now();
        let _ = fs::remove_dir_all(&v);
    }

    #[test]
    fn same_name_attachments_do_not_overwrite() {
        let dir = std::env::temp_dir().join(format!("lk_att_{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let a = write_new_attachment(&dir, "20261205_120000", "rapor.pdf", b"one").unwrap();
        let b = write_new_attachment(&dir, "20261205_120000", "rapor.pdf", b"two").unwrap();
        let c = write_new_attachment(&dir, "20261205_120000", "notlar", b"three").unwrap();
        assert_eq!(a, "20261205_120000_rapor.pdf");
        assert_eq!(b, "20261205_120000_rapor-2.pdf");
        assert_eq!(c, "20261205_120000_notlar");
        assert_eq!(fs::read(dir.join(&a)).unwrap(), b"one");
        assert_eq!(fs::read(dir.join(&b)).unwrap(), b"two");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn atomic_write_replaces_and_leaves_no_temp_file() {
        let dir = std::env::temp_dir().join(format!("lk_atomic_{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let p = dir.join("not.md");
        write_atomic(&p, b"# Eski").unwrap();
        write_atomic(&p, "# Yeni içerik".as_bytes()).unwrap();
        assert_eq!(fs::read_to_string(&p).unwrap(), "# Yeni içerik");
        let names: Vec<String> = fs::read_dir(&dir)
            .unwrap()
            .flatten()
            .map(|e| e.file_name().to_string_lossy().into_owned())
            .collect();
        assert_eq!(names, vec!["not.md".to_string()]);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn test_extractors() {
        let md =
            "# Başlık Test\n\nMetin #etiket1 ve #teknik ile [[Hedef Not]] ve [[Diğer Sayfa]].\n";
        assert_eq!(extract_title(md, "fallback"), "Başlık Test");
        assert_eq!(extract_tags(md), vec!["#etiket1", "#teknik"]);
        assert_eq!(extract_wikilinks(md), vec!["Hedef Not", "Diğer Sayfa"]);
    }

    #[test]
    fn test_slugify_and_sanitize() {
        assert_eq!(slugify("Ağ Temelleri & Şema"), "ag-temelleri-sema");
        assert_eq!(sanitize_folder_name("Günlük Yaşam!"), "Gunluk_Yasam");
        // German letters keep a readable name instead of a dash
        assert_eq!(slugify("Ärzte in der Straße"), "arzte-in-der-strasse");
        assert_eq!(sanitize_folder_name("Ärzte"), "Arzte");
        assert_eq!(slugify("Café Résumé"), "cafe-resume");
    }

    #[test]
    fn test_note_dir_helpers() {
        assert_eq!(parent_dir("Projeler/a.md"), "Projeler");
        assert_eq!(parent_dir("A/B/a.md"), "A/B");
        assert_eq!(parent_dir("a.md"), "");
        assert_eq!(in_dir("", "b.md"), "b.md");
        assert_eq!(in_dir("A/B", "b.md"), "A/B/b.md");
    }

    #[test]
    fn test_path_traversal_blocked() {
        let vault = PathBuf::from("C:/tmp/vault");
        assert!(sanitize_rel_path(&vault, "../secret.md").is_err());
        assert!(sanitize_rel_path(&vault, "/abs.md").is_err());
        assert!(sanitize_rel_path(&vault, "C:/Windows/win.ini").is_err());
        assert!(sanitize_rel_path(&vault, "C:\\Windows\\win.ini").is_err());
        assert!(sanitize_rel_path(&vault, ".lernkern/prefs.json").is_err());
        assert!(sanitize_rel_path(&vault, "Projeler/not.md").is_ok());
    }

    #[test]
    fn test_code_blocks_do_not_leak_title_or_tags() {
        let md = "```bash\n# install deps\nnpm i #notatag\n```\n\n# Gerçek Başlık\n\nMetin #gercek ve renk #fff; ile ## başlık değil #1 de değil.\n";
        assert_eq!(extract_title(md, "fb"), "Gerçek Başlık");
        assert_eq!(extract_tags(md), vec!["#gercek"]);
    }

    #[test]
    fn test_block_colors_are_not_tags() {
        let md = "<div data-callout=\"tip\" data-color=\"#d97706\">\n\n<span style=\"color: #dc2626\">kırmızı</span> #etiket renk #d97706 #face\n\n</div>\n<div data-steps-block=\"true\" data-items=\"[{&quot;color&quot;:&quot;#3b5bdb&quot;}]\"></div>";
        assert_eq!(extract_tags(md), vec!["#etiket", "#face"]);
    }

    #[test]
    fn test_snippet_is_plain_text() {
        let md = "# T\n\nBak: [[Ağ Temelleri]] ve <span data-x=\"1\">**kalın**</span> &amp; devam.\n- [ ] görev";
        let s = make_snippet(md);
        assert!(s.contains("Bak: Ağ Temelleri ve kalın & devam."), "{s}");
        assert!(!s.contains("[["));
        assert!(!s.contains('<'));
    }

    #[test]
    fn test_wikilink_rewrite_is_case_insensitive_and_exact() {
        let text = "a [[Eski Not]] b [[eski not]] c [[Eski Not 2]] d [[Başka]]";
        let out = replace_wikilink_in_text(text, "eski not", "Yeni Not");
        assert_eq!(
            out,
            "a [[Yeni Not]] b [[Yeni Not]] c [[Eski Not 2]] d [[Başka]]"
        );
        // unterminated brackets are left untouched
        assert_eq!(
            replace_wikilink_in_text("x [[açık", "açık", "y"),
            "x [[açık"
        );
    }

    #[test]
    fn test_showcase_installed_once() {
        let tmp = std::env::temp_dir().join(format!(
            "lernkern_test_showcase_{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(tmp.join("Notlar")).unwrap();
        fs::write(
            tmp.join("Notlar").join("a.md"),
            "# A
",
        )
        .unwrap();
        init_vault(&tmp);
        let note = tmp.join("Projeler").join("gorsel-ogeler-vitrini.md");
        assert!(note.exists());
        assert!(extract_title(&fs::read_to_string(&note).unwrap(), "x").contains("Vitrini"));
        fs::remove_file(&note).unwrap();
        init_vault(&tmp);
        assert!(!note.exists(), "deleted showcase came back");
        // the animal samples come with their pictures, and are not re-created after deletion either
        let bear = tmp.join("Hayvanlar").join("kutup-ayisi.md");
        assert!(bear.exists());
        assert!(tmp.join("Ekler").join("lk-ornek-kutup-ayisi.svg").exists());
        assert!(fs::read_to_string(&bear).unwrap().contains("[[Ahtapot]]"));
        fs::remove_file(&bear).unwrap();
        init_vault(&tmp);
        assert!(!bear.exists(), "deleted sample came back");
        let _ = fs::remove_dir_all(&tmp);
    }

    #[test]
    fn test_daily_note_follows_app_language() {
        let de = daily_body("de", "12.12.2026");
        assert!(de.starts_with("# Tagesnotiz — 12.12.2026\n") && de.contains("## Aufgaben"));
        let tr = daily_body("tr", "12.12.2026");
        assert!(tr.starts_with("# Günlük Not — 12.12.2026\n") && tr.contains("## Yapılacaklar"));
        let en = daily_body("en", "12.12.2026");
        assert!(en.starts_with("# Daily Note — 12.12.2026\n") && en.contains("## To do"));
        let az = daily_body("az", "12.12.2026");
        assert!(az.starts_with("# Gündəlik Qeyd — 12.12.2026\n") && az.contains("## Ediləcəklər"));
        assert_eq!(daily_body("xx", "1.1.2027"), daily_body("tr", "1.1.2027"));
    }

    #[test]
    fn test_move_rename_and_delete_folder() {
        let tmp = std::env::temp_dir().join(format!(
            "lernkern_test_folders_{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(tmp.join("Okul")).unwrap();
        fs::create_dir_all(tmp.join("İş")).unwrap();
        fs::write(
            tmp.join("Okul").join("a.md"),
            "# A
",
        )
        .unwrap();
        fs::write(
            tmp.join("İş").join("a.md"),
            "# Diğer A
",
        )
        .unwrap();
        let mut pins = HashSet::new();
        pins.insert("Okul/a.md".to_string());
        save_pins(&tmp, &pins);

        let new_rel = move_note_in(&tmp, "Okul/a.md", "İş").unwrap();
        assert!(new_rel.starts_with("İş/a-"), "{new_rel}");
        assert!(!tmp.join("Okul").join("a.md").exists());
        assert!(load_pins(&tmp).contains(&new_rel));
        assert!(move_note_in(&tmp, "../x.md", "Okul").is_err());

        let renamed = rename_folder_in(&tmp, "İş", "Projeler").unwrap();
        assert_eq!(renamed, "Projeler");
        let pinned = format!("Projeler{}", &new_rel["İş".len()..]);
        assert!(load_pins(&tmp).contains(&pinned));
        assert!(rename_folder_in(&tmp, "Okul", "Projeler").is_err());

        assert_eq!(delete_folder_in(&tmp, "Projeler").unwrap(), 2);
        assert!(!tmp.join("Projeler").exists());
        let trashed = fs::read_dir(tmp.join(".lernkern").join("trash"))
            .unwrap()
            .count();
        assert_eq!(trashed, 4);
        assert!(delete_folder_in(&tmp, ".lernkern").is_err());
        assert!(delete_folder_in(&tmp, "..").is_err());
        let _ = fs::remove_dir_all(&tmp);
    }

    #[test]
    fn test_seed_runs_once_and_never_resurrects_deleted_notes() {
        let tmp = std::env::temp_dir().join(format!(
            "lernkern_test_seed_{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(&tmp).unwrap();
        init_vault(&tmp);
        let starter = tmp
            .join("Ausbildung_Teknik")
            .join("haftalik-calisma-plani.md");
        assert!(starter.exists());
        assert!(tmp.join(".lernkern").join("seeded").exists());

        // user deletes the starter note and edits another one
        fs::remove_file(&starter).unwrap();
        let other = tmp.join("Gunluk_Yasam").join("almanya-tasinma-listesi.md");
        fs::write(&other, "# Benim notum\n").unwrap();
        init_vault(&tmp);
        assert!(!starter.exists(), "deleted starter note came back");
        assert_eq!(
            fs::read_to_string(&other).unwrap(),
            "# Benim notum\n",
            "user note was overwritten"
        );

        // an existing vault without marker (older versions) is not re-seeded
        let tmp2 = tmp.join("old_vault");
        fs::create_dir_all(tmp2.join("Notlar")).unwrap();
        fs::write(tmp2.join("Notlar").join("a.md"), "# A\n").unwrap();
        init_vault(&tmp2);
        assert!(!tmp2.join("Projeler").join("ozellik-vitrini.md").exists());
        let _ = fs::remove_dir_all(&tmp);
    }

    #[test]
    fn test_snapshot_dedup_cooldown_and_prune() {
        let tmp = std::env::temp_dir().join(format!(
            "lernkern_test_snaps_{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let hdir = tmp.join(".lernkern").join("history").join("Projeler__a.md");
        fs::create_dir_all(&hdir).unwrap();

        // Duplicate + 30s rapid saves must NOT accumulate snapshots
        maybe_record_snapshot(&hdir, "v1");
        maybe_record_snapshot(&hdir, "v1");
        maybe_record_snapshot(&hdir, "v2 within cooldown");
        assert_eq!(fs::read_dir(&hdir).unwrap().count(), 1);

        // Manually seed 6 snapshots and verify prune keeps newest 3
        for i in 1..=6 {
            fs::write(hdir.join(format!("20260101_00000{i}.md")), format!("s{i}")).unwrap();
        }
        prune_snapshots(&hdir, 3);
        let remaining: Vec<String> = fs::read_dir(&hdir)
            .unwrap()
            .filter_map(Result::ok)
            .map(|e| e.file_name().to_string_lossy().to_string())
            .collect();
        assert_eq!(remaining.len(), 3);

        // Verify sidecar cleanup removes both history dir and design json
        let design = design_path_for(&tmp, "Projeler/a.md");
        fs::create_dir_all(design.parent().unwrap()).unwrap();
        fs::write(&design, "{}").unwrap();
        cleanup_note_sidecars(&tmp, "Projeler/a.md");
        assert!(!hdir.exists());
        assert!(!design.exists());

        let _ = fs::remove_dir_all(&tmp);
    }
}
