# LernKern — Kurulum ve kaldırma

v0.24.0'dan beri LernKern'in kurulumu ayrı bir NSIS/MSI programı değil, **uygulamanın kendisi**. Aynı `lernkern.exe` üç şekilde açılabilir:

| Nasıl açılır | Ne olur |
|---|---|
| Dosya adında "kurulum" ya da "setup" geçiyor (`LernKern-Kurulum-0.24.0.exe`) veya `--kur` ile | Kurulum penceresi |
| `--kaldir` ile (Windows Ayarlar → Uygulamalar → Kaldır bunu çağırır) ya da adı "uninstall" / "kaldır" (kurulum klasöründeki `uninstall.exe`) | Kaldırma penceresi |
| Başka bir adla (`lernkern.exe`, `LernKern-portable-0.24.0.exe`) | Uygulama |

## Kurulum penceresi

Pencere 720×480, çerçevesiz ve uygulamanın temasında (açık/koyu, uygulamada seçili olan). Solda mavi panelde logo, sürüm ve adımlar (Hazırlık → Kurulum → Bitti) yer alıyor. Sağda sayfalar:

- **Hazırlık**
  - Kurulacağı klasör. Varsayılanı `%LOCALAPPDATA%\Programs\LernKern`; LernKern zaten kuruluysa onun klasörü kullanılır.
  - Başlat menüsü ve masaüstü kısayolu anahtarları.
  - Notların yerini gösteren bilgi kutusu.
- **Güncelleme:** LernKern zaten kuruluysa başlık "LernKern'i güncelle" olur ve `0.23.0 → 0.24.0` gibi bir etiket görünür. Eski NSIS kurulumunun kalıntıları (`uninstall.exe`, "LernKern Kaldır" kısayolu, eski kayıt defteri anahtarı) temizlenir.
- **LernKern açıksa:** sarı bir uyarı görünür ve düğme kilitlenir. Uygulama kapatılınca düğme kendiliğinden açılır.
- **İlerleme:** dosyalar, kısayollar ve Windows kaydı adım adım ilerler.
- **Bitti:** "LernKern'i şimdi aç" anahtarı ve Bitir düğmesi.

Kurulum klasöründe iki dosya olur: `lernkern.exe` ve `uninstall.exe`. `uninstall.exe` aynı dosyanın ikinci adıdır (hard link), bu yüzden diskte ek yer tutmaz. Hard link yapılamayan sürücülerde kopyalanır. Kaldırma bitince ikisi de silinir, klasör boş kaldıysa o da silinir.

Kurulum bitince Windows'a dosyaların ve kısayolların değiştiği bildirilir ve ikon önbelleği yenilenir (`ie4uinit -show`). Windows ikonları dosya yoluna göre sakladığı için, aynı klasöre güncellemede bu adım olmazsa eski logo görünmeye devam eder.

Yönetici izni gerekmez: her şey kullanıcının kendi klasörüne ve kayıt defterinin `HKCU` bölümüne yazılır.

**Notlara dokunulmaz.** `Belgeler\LernKern_Vault` ne kurulumda ne kaldırmada değişir. Kaldırırken "Ayarları ve önbelleği de sil" seçilirse yalnızca `%LOCALAPPDATA%\com.lernkern.notes` (tema, açık sekmeler, web önbelleği) silinir.

## Sessiz kullanım

```
LernKern-Kurulum-0.24.0.exe --sessiz [--hedef=C:\Klasör] [--kisayolsuz]
lernkern.exe --kaldir --sessiz [--ayarlari-sil]
```

## Dosyalar

```
setup.html                 kurulum penceresinin sayfası
src/setup/setup.ts         sayfalar ve akış (tarayıcıda sahte verilerle de açılır)
src/setup/setup.css        görünüm
src/i18n/locales/tr.ts     "setup" grubu: penceredeki bütün metinler
src-tauri/src/setup.rs     kopyalama, kısayollar, kayıt defteri, kaldırma
src-tauri/windows/art/     uygulama ikonunun kaynağı (icon.html → icon-1024.png)
```

## Tasarımı denemek

`npm run dev` açıkken tarayıcıda:

- `http://localhost:1420/setup.html` → ilk kurulum
- `?update` → güncelleme
- `?mode=uninstall` → kaldırma
- `&running` eklenirse → "LernKern açık" uyarısı

## Logo değişirse

1. `src-tauri/windows/art/icon.html` dosyasını düzenle.
2. `powershell -ExecutionPolicy Bypass -File src-tauri\windows\art\make-art.ps1` komutunu çalıştır.
3. `npx tauri icon src-tauri/windows/art/icon-1024.png -o <geçici klasör>` komutunu çalıştır. Oradan `32x32.png`, `128x128.png`, `icon.ico` ve `icon.png` dosyalarını `src-tauri/icons`'a kopyala.
