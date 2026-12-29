//! LernKern's own installer and uninstaller. There is no separate setup program:
//! the same lernkern.exe opens the setup window when its file name contains
//! "Kurulum" / "setup" (or with `--kur`), and the uninstall window with
//! `--kaldir` (what Windows "Apps & features" runs). `--sessiz` does either
//! without a window.
//!
//! Everything goes into one folder (default %LOCALAPPDATA%\Programs\LernKern,
//! no admin rights). Outside that folder only Windows' own entries are written:
//! the shortcuts and the uninstall entry. The notes (Documents\LernKern_Vault)
//! are never touched, neither on install nor on uninstall.
//!
//! A previous install made by the old NSIS setup is updated in place: its
//! folder is reused, its uninstall.exe, "LernKern Kaldır" shortcut and registry
//! keys are replaced by ours.
//!
//! The install folder also holds uninstall.exe: a hard link to lernkern.exe (no
//! extra disk space; a copy where links are not possible). Run by that name it
//! opens the uninstall window, like --kaldir.

use serde::Serialize;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder};
use windows::core::{Interface, HSTRING, PCWSTR};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, IPersistFile, CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED, STGM_READWRITE};
use windows::Win32::System::Registry::{
    RegCloseKey, RegCreateKeyExW, RegDeleteTreeW, RegGetValueW, RegSetValueExW, HKEY, HKEY_CURRENT_USER, KEY_WRITE, REG_DWORD, REG_OPTION_NON_VOLATILE,
    REG_SZ, RRF_RT_REG_SZ,
};
use windows::Win32::UI::Shell::{IShellLinkW, SHChangeNotify, ShellLink, SHCNE_ASSOCCHANGED, SHCNE_UPDATEDIR, SHCNE_UPDATEITEM, SHCNF_FLUSH, SHCNF_IDLIST, SHCNF_PATHW};

pub const VERSION: &str = env!("CARGO_PKG_VERSION");
const UNINSTALL_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\LernKern";
/// written by the old NSIS setup
const NSIS_KEY: &str = r"Software\lernkern\LernKern";
const EXE: &str = "lernkern.exe";
/// the uninstaller in the install folder: the same exe under another name
const UNINSTALLER: &str = "uninstall.exe";
const NO_WINDOW: u32 = 0x0800_0000;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Mode {
    App,
    Install,
    Uninstall,
}

fn has_arg(flag: &str) -> bool {
    std::env::args().skip(1).any(|a| a == flag)
}

/// Is a file name the installer's? ("LernKern-Kurulum-0.24.0.exe", "…setup.exe")
pub fn is_installer_name(stem: &str) -> bool {
    let s = stem.to_lowercase();
    s.contains("kurulum") || s.contains("setup")
}

/// Is a file name the uninstaller's? ("uninstall.exe", "LernKern-Kaldır.exe")
pub fn is_uninstaller_name(stem: &str) -> bool {
    let s = stem.to_lowercase();
    s.contains("uninstall") || s.contains("kaldir") || s.contains("kaldır")
}

pub fn mode() -> Mode {
    let stem = std::env::current_exe().ok().and_then(|p| p.file_stem().map(|s| s.to_string_lossy().to_string())).unwrap_or_default();
    if has_arg("--kaldir") || is_uninstaller_name(&stem) {
        return Mode::Uninstall;
    }
    if is_installer_name(&stem) || has_arg("--kur") {
        Mode::Install
    } else {
        Mode::App
    }
}

pub fn silent() -> bool {
    has_arg("--sessiz")
}

/* ------------------------------------------------------------------ registry */

fn reg_get(sub: &str, name: &str) -> Option<String> {
    let mut buf = vec![0u16; 2048];
    let mut len = (buf.len() * 2) as u32;
    let r = unsafe {
        RegGetValueW(HKEY_CURRENT_USER, &HSTRING::from(sub), &HSTRING::from(name), RRF_RT_REG_SZ, None, Some(buf.as_mut_ptr() as *mut _), Some(&mut len))
    };
    if r.is_err() {
        return None;
    }
    let n = (len as usize / 2).min(buf.len());
    let s = String::from_utf16_lossy(&buf[..n]);
    Some(s.trim_end_matches('\0').to_string())
}

fn reg_write(sub: &str, values: &[(&str, RegValue)]) -> Result<(), String> {
    let mut key = HKEY::default();
    unsafe {
        let r = RegCreateKeyExW(HKEY_CURRENT_USER, &HSTRING::from(sub), None, PCWSTR::null(), REG_OPTION_NON_VOLATILE, KEY_WRITE, None, &mut key, None);
        if r.is_err() {
            return Err(format!("Windows kaydı yazılamadı ({})", r.0));
        }
        for (name, v) in values {
            let n = HSTRING::from(*name);
            match v {
                RegValue::Str(s) => {
                    let w: Vec<u16> = s.encode_utf16().chain(Some(0)).collect();
                    let bytes = std::slice::from_raw_parts(w.as_ptr() as *const u8, w.len() * 2);
                    let _ = RegSetValueExW(key, &n, None, REG_SZ, Some(bytes));
                }
                RegValue::Dword(d) => {
                    let _ = RegSetValueExW(key, &n, None, REG_DWORD, Some(&d.to_le_bytes()));
                }
            }
        }
        let _ = RegCloseKey(key);
    }
    Ok(())
}

enum RegValue {
    Str(String),
    Dword(u32),
}

fn reg_delete(sub: &str) {
    unsafe {
        let _ = RegDeleteTreeW(HKEY_CURRENT_USER, &HSTRING::from(sub));
    }
}

/* ------------------------------------------------------------------ paths */

fn unquote(s: &str) -> String {
    s.trim().trim_matches('"').to_string()
}

/// Folder and version of the current install, if any (ours or the old NSIS one).
pub fn existing() -> Option<(PathBuf, String, bool)> {
    let dir = reg_get(UNINSTALL_KEY, "InstallLocation").map(|s| unquote(&s)).filter(|s| !s.is_empty())?;
    let ver = reg_get(UNINSTALL_KEY, "DisplayVersion").unwrap_or_default();
    let legacy = reg_get(UNINSTALL_KEY, "UninstallString").is_some_and(|u| u.to_lowercase().contains("uninstall.exe"));
    Some((PathBuf::from(dir), ver, legacy))
}

pub fn default_dir() -> PathBuf {
    existing().map(|e| e.0).unwrap_or_else(|| dirs::data_local_dir().unwrap_or_else(|| PathBuf::from(r"C:\LernKern")).join("Programs").join("LernKern"))
}

fn start_menu_dir() -> Option<PathBuf> {
    dirs::data_dir().map(|d| d.join("Microsoft").join("Windows").join("Start Menu").join("Programs"))
}
fn desktop_link() -> Option<PathBuf> {
    dirs::desktop_dir().map(|d| d.join("LernKern.lnk"))
}
fn start_link() -> Option<PathBuf> {
    start_menu_dir().map(|d| d.join("LernKern.lnk"))
}
/// the old NSIS setup's extra Start menu entry
fn legacy_uninstall_link() -> Option<PathBuf> {
    start_menu_dir().map(|d| d.join("LernKern Kaldır.lnk"))
}
fn vault_dir() -> PathBuf {
    dirs::document_dir().or_else(dirs::home_dir).unwrap_or_else(|| PathBuf::from(".")).join("LernKern_Vault")
}
/// the app's preferences file (language, theme, tour progress)
fn prefs_file() -> PathBuf {
    vault_dir().join(".lernkern").join("prefs.json")
}

fn valid_lang(l: &str) -> bool {
    (2..=5).contains(&l.len()) && l.chars().all(|c| c.is_ascii_lowercase() || c == '-')
}

/// The language the app was last used in (None for a first install).
pub fn read_pref_lang(path: &Path) -> Option<String> {
    let raw = std::fs::read_to_string(path).ok()?;
    let v: serde_json::Value = serde_json::from_str(&raw).ok()?;
    v.get("lang")?.as_str().filter(|l| valid_lang(l)).map(str::to_string)
}

/// Sets the app language chosen in the installer, keeping every other preference.
pub fn write_pref_lang(path: &Path, lang: &str) -> Result<(), String> {
    if !valid_lang(lang) {
        return Err(format!("lang: {lang}"));
    }
    let mut v = std::fs::read_to_string(path)
        .ok()
        .and_then(|r| serde_json::from_str::<serde_json::Value>(&r).ok())
        .filter(|v| v.is_object())
        .unwrap_or_else(|| serde_json::json!({}));
    v["lang"] = serde_json::Value::String(lang.to_string());
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    std::fs::write(path, serde_json::to_string(&v).map_err(|e| e.to_string())?).map_err(|e| e.to_string())
}
/// WebView data of the app: theme, open tabs, web cache (not the notes)
fn webview_data_dir() -> Option<PathBuf> {
    dirs::data_local_dir().map(|d| d.join("com.lernkern.notes"))
}

fn same_path(a: &Path, b: &Path) -> bool {
    match (std::fs::canonicalize(a), std::fs::canonicalize(b)) {
        (Ok(x), Ok(y)) => x == y,
        _ => false,
    }
}

/* ------------------------------------------------------------------ shortcuts */

fn make_shortcut(lnk: &Path, target: &Path, workdir: &Path, icon: &Path) -> Result<(), String> {
    let err = |what: &str, e: windows::core::Error| format!("Kısayol {what}: {}", e.message());
    unsafe {
        let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let link: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER).map_err(|e| err("oluşturulamadı", e))?;
        let t = HSTRING::from(target.to_string_lossy().as_ref());
        link.SetPath(&t).map_err(|e| err("hedefi", e))?;
        link.SetWorkingDirectory(&HSTRING::from(workdir.to_string_lossy().as_ref())).map_err(|e| err("klasörü", e))?;
        link.SetDescription(&HSTRING::from("Notların, planların ve fikirlerin")).map_err(|e| err("açıklaması", e))?;
        link.SetIconLocation(&HSTRING::from(icon.to_string_lossy().as_ref()), 0).map_err(|e| err("simgesi", e))?;
        let file: IPersistFile = link.cast().map_err(|e| err("kaydedilemedi", e))?;
        file.Save(&HSTRING::from(lnk.to_string_lossy().as_ref()), true).map_err(|e| err("yazılamadı", e))?;
    }
    Ok(())
}

/* ------------------------------------------------------------------ logo file */

/// The app icon, also embedded in the exe.
const ICON_ICO: &[u8] = include_bytes!("../icons/icon.ico");

/// The logo as its own file, named after the version ("lernkern-0.25.1.ico").
/// Shortcuts and the Apps entry point at it instead of at the exe: Windows caches
/// icons by path, so a path the cache has never seen always shows the current
/// logo, also on a taskbar pin made with an older LernKern.
fn icon_file(dir: &Path) -> PathBuf {
    dir.join(format!("lernkern-{VERSION}.ico"))
}

/// Logo files of earlier versions in the install folder.
fn old_icon_files(dir: &Path) -> Vec<PathBuf> {
    let current = icon_file(dir);
    std::fs::read_dir(dir)
        .map(|rd| {
            rd.flatten()
                .map(|e| e.path())
                .filter(|p| is_logo_file_name(&p.file_name().unwrap_or_default().to_string_lossy()) && *p != current)
                .collect()
        })
        .unwrap_or_default()
}

fn is_logo_file_name(name: &str) -> bool {
    let n = name.to_lowercase();
    n.starts_with("lernkern-") && n.ends_with(".ico")
}

/// Pins the user made on the taskbar / Start (the shell writes them, not us).
fn pinned_links() -> Vec<PathBuf> {
    let Some(base) = dirs::data_dir().map(|d| d.join("Microsoft").join("Internet Explorer").join("Quick Launch").join("User Pinned")) else {
        return Vec::new();
    };
    ["TaskBar", "StartMenu"]
        .iter()
        .filter_map(|sub| std::fs::read_dir(base.join(sub)).ok())
        .flat_map(|rd| rd.flatten().map(|e| e.path()))
        .filter(|p| {
            let n = p.file_name().unwrap_or_default().to_string_lossy().to_lowercase();
            n.starts_with("lernkern") && n.ends_with(".lnk")
        })
        .collect()
}

/// Points an existing shortcut's icon at the logo file (its target stays as it is).
fn set_link_icon(lnk: &Path, icon: &Path) -> Result<(), String> {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let link: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER).map_err(|e| e.message())?;
        let file: IPersistFile = link.cast().map_err(|e| e.message())?;
        let path = HSTRING::from(lnk.to_string_lossy().as_ref());
        file.Load(&path, STGM_READWRITE).map_err(|e| e.message())?;
        link.SetIconLocation(&HSTRING::from(icon.to_string_lossy().as_ref()), 0).map_err(|e| e.message())?;
        file.Save(&path, true).map_err(|e| e.message())?;
    }
    Ok(())
}

/* ------------------------------------------------------------------ icon refresh */

/// Windows keeps file icons in a cache keyed by path: after an update in the same
/// folder it would go on showing the old logo. Tell the shell that these files and
/// icons changed, and rebuild the icon cache like installers do (ie4uinit -show).
fn refresh_icons(paths: &[PathBuf]) {
    unsafe {
        for p in paths {
            let w: Vec<u16> = p.as_os_str().to_string_lossy().encode_utf16().chain(Some(0)).collect();
            let ev = if p.is_dir() { SHCNE_UPDATEDIR } else { SHCNE_UPDATEITEM };
            SHChangeNotify(ev, SHCNF_PATHW | SHCNF_FLUSH, Some(w.as_ptr() as *const _), None);
        }
        SHChangeNotify(SHCNE_ASSOCCHANGED, SHCNF_IDLIST | SHCNF_FLUSH, None, None);
    }
    let _ = std::process::Command::new("ie4uinit.exe").arg("-show").creation_flags(NO_WINDOW).spawn();
}

/* ------------------------------------------------------------------ running copies */

/// Another lernkern.exe is running (not this process). It would lock the file.
pub fn app_running() -> bool {
    let me = std::process::id();
    let out = std::process::Command::new("tasklist")
        .args(["/FI", &format!("IMAGENAME eq {EXE}"), "/FO", "CSV", "/NH"])
        .creation_flags(NO_WINDOW)
        .output();
    let Ok(out) = out else { return false };
    String::from_utf8_lossy(&out.stdout).lines().any(|l| {
        let cols: Vec<&str> = l.split("\",\"").collect();
        cols.len() > 1 && cols[0].trim_matches('"').eq_ignore_ascii_case(EXE) && cols[1].trim_matches('"').parse::<u32>().is_ok_and(|pid| pid != me)
    })
}

/* ------------------------------------------------------------------ install / uninstall */

pub fn install(dir: &Path, desktop: bool, start_menu: bool, step: &dyn Fn(&str)) -> Result<PathBuf, String> {
    if app_running() {
        return Err("LernKern şu an açık. Önce LernKern'i kapat, sonra yeniden dene.".into());
    }
    step("copy");
    std::fs::create_dir_all(dir).map_err(|e| format!("Klasör oluşturulamadı: {e}"))?;
    let me = std::env::current_exe().map_err(|e| e.to_string())?;
    let exe = dir.join(EXE);
    if !same_path(&me, &exe) {
        // copy under a temporary name first, so a failed copy never leaves half an exe
        let tmp = dir.join("lernkern.exe.yeni");
        std::fs::copy(&me, &tmp).map_err(|e| format!("LernKern kopyalanamadı: {e}"))?;
        if exe.exists() {
            if let Err(e) = std::fs::remove_file(&exe) {
                let _ = std::fs::remove_file(&tmp);
                return Err(format!("Eski LernKern değiştirilemedi (açık olabilir): {e}"));
            }
        }
        std::fs::rename(&tmp, &exe).map_err(|e| format!("LernKern yerleştirilemedi: {e}"))?;
    }

    // the logo as a file of its own (see icon_file); a failure only costs the fresh icon
    let icon = icon_file(dir);
    let icon = if std::fs::write(&icon, ICON_ICO).is_ok() { icon } else { exe.clone() };
    for old in old_icon_files(dir) {
        let _ = std::fs::remove_file(old);
    }

    step("shortcuts");
    let pins = pinned_links();
    for p in &pins {
        let _ = set_link_icon(p, &icon);
    }
    for (want, path) in [(desktop, desktop_link()), (start_menu, start_link())] {
        let Some(path) = path else { continue };
        if want {
            make_shortcut(&path, &exe, dir, &icon)?;
        } else {
            let _ = std::fs::remove_file(&path);
        }
    }
    // leftovers of the old NSIS setup
    if let Some(p) = legacy_uninstall_link() {
        let _ = std::fs::remove_file(p);
    }
    // our uninstaller (this also replaces the old NSIS uninstall.exe)
    let un = dir.join(UNINSTALLER);
    let _ = std::fs::remove_file(&un);
    if std::fs::hard_link(&exe, &un).is_err() {
        std::fs::copy(&exe, &un).map_err(|e| format!("Kaldırıcı yazılamadı: {e}"))?;
    }

    step("register");
    reg_delete(UNINSTALL_KEY);
    reg_delete(NSIS_KEY);
    let e = exe.to_string_lossy().to_string();
    let kb = std::fs::metadata(&exe).map(|m| m.len() / 1024).unwrap_or(0) as u32;
    reg_write(
        UNINSTALL_KEY,
        &[
            ("DisplayName", RegValue::Str("LernKern".into())),
            ("DisplayVersion", RegValue::Str(VERSION.into())),
            ("Publisher", RegValue::Str("LernKern".into())),
            ("DisplayIcon", RegValue::Str(format!("{},0", icon.display()))),
            ("InstallLocation", RegValue::Str(dir.to_string_lossy().to_string())),
            ("UninstallString", RegValue::Str(format!("\"{e}\" --kaldir"))),
            ("QuietUninstallString", RegValue::Str(format!("\"{e}\" --kaldir --sessiz"))),
            ("NoModify", RegValue::Dword(1)),
            ("NoRepair", RegValue::Dword(1)),
            ("EstimatedSize", RegValue::Dword(kb)),
        ],
    )?;
    // the new logo, also where an older LernKern was installed before
    let mut changed = vec![exe.clone(), un, icon, dir.to_path_buf()];
    changed.extend([desktop_link(), start_link()].into_iter().flatten().filter(|p| p.exists()));
    changed.extend(pins);
    refresh_icons(&changed);
    Ok(exe)
}

/// commands run by cmd.exe after this process has exited (a running exe cannot delete itself)
static AFTER_EXIT: Mutex<Option<String>> = Mutex::new(None);

pub fn uninstall(wipe_settings: bool, step: &dyn Fn(&str)) -> Result<(), String> {
    let me = std::env::current_exe().map_err(|e| e.to_string())?;
    let dir = me.parent().map(Path::to_path_buf).ok_or("klasör bulunamadı")?;
    // only the installed copy removes itself (not a development build or a hand-copied exe)
    let ours = existing().is_some_and(|(d, _, _)| same_path(&d, &dir));
    if !ours {
        return Err("Bu LernKern kurulu kopya değil; kaldırılacak bir şey yok.".into());
    }
    if app_running() {
        return Err("LernKern şu an açık. Önce LernKern'i kapat, sonra yeniden dene.".into());
    }
    step("shortcuts");
    for p in [desktop_link(), start_link(), legacy_uninstall_link()].into_iter().flatten() {
        let _ = std::fs::remove_file(p);
    }
    step("register");
    reg_delete(UNINSTALL_KEY);
    reg_delete(NSIS_KEY);
    refresh_icons(&[dirs::desktop_dir(), start_menu_dir()].into_iter().flatten().collect::<Vec<_>>());
    step("files");
    let _ = std::fs::remove_file(dir.join("lernkern.exe.yeni"));
    for f in old_icon_files(&dir).into_iter().chain(Some(icon_file(&dir))) {
        let _ = std::fs::remove_file(f);
    }
    // after exit (a running exe cannot be deleted): LernKern and its uninstaller, whichever
    // of the two is running now, then the folder only if it is empty (rmdir without /s)
    let mut script = String::from("ping 127.0.0.1 -n 4 > nul");
    for f in [dir.join(EXE), dir.join(UNINSTALLER), me.clone()] {
        script.push_str(&format!(" & del /f /q \"{}\"", f.display()));
    }
    script.push_str(&format!(" & rmdir \"{}\"", dir.display()));
    if wipe_settings {
        if let Some(w) = webview_data_dir() {
            script.push_str(&format!(" & rmdir /s /q \"{}\"", w.display()));
        }
    }
    *AFTER_EXIT.lock().unwrap() = Some(script);
    Ok(())
}

/// Called when the app exits: starts the clean-up an uninstall left.
pub fn on_exit() {
    if let Some(script) = AFTER_EXIT.lock().unwrap().take() {
        let _ = std::process::Command::new("cmd.exe").raw_arg("/c").raw_arg(&script).creation_flags(NO_WINDOW).spawn();
    }
}

/// `--sessiz`: install (`--hedef=KLASÖR`, `--kisayolsuz`) or uninstall without a window. Returns the exit code.
pub fn run_silent(mode: Mode) -> i32 {
    let res = match mode {
        Mode::Install => {
            let dir = std::env::args().find_map(|a| a.strip_prefix("--hedef=").map(PathBuf::from)).unwrap_or_else(default_dir);
            let sc = !has_arg("--kisayolsuz");
            install(&dir, false, sc, &|_| {}).map(|_| ())
        }
        Mode::Uninstall => uninstall(has_arg("--ayarlari-sil"), &|_| {}),
        Mode::App => Ok(()),
    };
    on_exit();
    match res {
        Ok(()) => 0,
        Err(e) => {
            eprintln!("{e}");
            1
        }
    }
}

/* ------------------------------------------------------------------ window + commands */

pub fn open_window(app: &AppHandle, mode: Mode) -> tauri::Result<()> {
    let title = if mode == Mode::Uninstall { "LernKern Kaldır" } else { "LernKern Kurulum" };
    WebviewWindowBuilder::new(app, "setup", WebviewUrl::App("setup.html".into()))
        .title(title)
        .inner_size(720.0, 480.0)
        .resizable(false)
        .maximizable(false)
        .decorations(false)
        .center()
        .build()?;
    Ok(())
}

fn guard() -> Result<Mode, String> {
    match mode() {
        Mode::App => Err("not the installer".into()),
        m => Ok(m),
    }
}

#[derive(Serialize)]
pub struct SetupInfo {
    mode: &'static str,
    version: &'static str,
    default_dir: String,
    existing_dir: Option<String>,
    existing_version: Option<String>,
    legacy: bool,
    running: bool,
    vault_dir: String,
    size_mb: f64,
    /// language of an existing installation (preselected in the installer)
    lang: Option<String>,
}

#[tauri::command]
pub fn setup_info() -> Result<SetupInfo, String> {
    let m = guard()?;
    let ex = existing();
    let size = std::env::current_exe().ok().and_then(|p| std::fs::metadata(p).ok()).map(|m| m.len()).unwrap_or(0);
    Ok(SetupInfo {
        mode: if m == Mode::Uninstall { "uninstall" } else { "install" },
        version: VERSION,
        default_dir: default_dir().display().to_string(),
        existing_dir: ex.as_ref().map(|e| e.0.display().to_string()),
        existing_version: ex.as_ref().map(|e| e.1.clone()).filter(|v| !v.is_empty()),
        legacy: ex.as_ref().is_some_and(|e| e.2),
        running: app_running(),
        vault_dir: vault_dir().display().to_string(),
        size_mb: (size as f64 / 1_048_576.0 * 10.0).round() / 10.0,
        lang: read_pref_lang(&prefs_file()),
    })
}

#[tauri::command]
pub fn setup_running() -> bool {
    guard().is_ok() && app_running()
}

#[tauri::command]
pub async fn setup_browse(app: AppHandle, current: String, title: Option<String>) -> Option<String> {
    use tauri_plugin_dialog::DialogExt;
    guard().ok()?;
    let title = title.filter(|t| !t.trim().is_empty()).unwrap_or_else(|| "LernKern'in kurulacağı klasörü seç".to_string());
    let mut d = app.dialog().file().set_title(title);
    if let Some(p) = Path::new(&current).parent().filter(|p| p.exists()) {
        d = d.set_directory(p);
    }
    if let Some(w) = app.get_webview_window("setup") {
        d = d.set_parent(&w);
    }
    let p = d.blocking_pick_folder()?.into_path().ok()?;
    // a "LernKern" folder is made inside the chosen one (unless it is one already)
    let p = if p.file_name().is_some_and(|n| n.to_string_lossy().eq_ignore_ascii_case("lernkern")) { p } else { p.join("LernKern") };
    Some(p.display().to_string())
}

#[tauri::command]
pub async fn setup_install(app: AppHandle, dir: String, desktop: bool, start_menu: bool, lang: Option<String>) -> Result<String, String> {
    guard()?;
    let dir = PathBuf::from(dir.trim());
    if !dir.is_absolute() {
        return Err("Lütfen tam bir klasör yolu yaz (ör. C:\\Programlar\\LernKern).".into());
    }
    let a = app.clone();
    let exe = tauri::async_runtime::spawn_blocking(move || {
        install(&dir, desktop, start_menu, &|s| {
            let _ = a.emit("setup-step", s);
        })
        .map(|p| p.display().to_string())
    })
    .await
    .map_err(|e| e.to_string())??;
    // the language chosen in the installer becomes the app's language (a failure here never fails the install)
    if let Some(l) = lang.as_deref() {
        let _ = write_pref_lang(&prefs_file(), l);
    }
    Ok(exe)
}

#[tauri::command]
pub async fn setup_uninstall(app: AppHandle, wipe_settings: bool) -> Result<(), String> {
    guard()?;
    let a = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        uninstall(wipe_settings, &|s| {
            let _ = a.emit("setup-step", s);
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Opens the installed LernKern and closes the installer.
#[tauri::command]
pub fn setup_launch(app: AppHandle, exe: String) {
    if guard().is_err() {
        return;
    }
    let p = PathBuf::from(&exe);
    if p.file_name().is_some_and(|n| n.to_string_lossy().eq_ignore_ascii_case(EXE)) {
        let _ = std::process::Command::new(&p).current_dir(p.parent().unwrap_or(Path::new("."))).spawn();
    }
    app.exit(0);
}

#[tauri::command]
pub fn setup_quit(app: AppHandle) {
    if guard().is_ok() {
        app.exit(0);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn logo_file_is_versioned_and_old_ones_are_found() {
        let dir = std::env::temp_dir().join(format!("lk-icon-test-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let cur = icon_file(&dir);
        assert!(cur.file_name().unwrap().to_string_lossy().contains(VERSION));
        std::fs::write(&cur, ICON_ICO).unwrap();
        std::fs::write(dir.join("lernkern-0.1.0.ico"), b"x").unwrap();
        std::fs::write(dir.join("notes.ico"), b"x").unwrap();
        let old = old_icon_files(&dir);
        assert_eq!(old, vec![dir.join("lernkern-0.1.0.ico")]);
        assert!(ICON_ICO.len() > 1000 && ICON_ICO[..4] == [0, 0, 1, 0]);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn installer_is_recognised_by_its_file_name() {
        assert!(is_installer_name("LernKern-Kurulum-0.24.0"));
        assert!(is_installer_name("lernkern_setup"));
        assert!(!is_installer_name("lernkern"));
        assert!(!is_installer_name("LernKern-portable-0.24.0"));
    }

    #[test]
    fn uninstaller_is_recognised_by_its_file_name() {
        assert!(is_uninstaller_name("uninstall"));
        assert!(is_uninstaller_name("LernKern-Kaldır"));
        assert!(is_uninstaller_name("lernkern-kaldir"));
        assert!(!is_uninstaller_name("lernkern"));
        assert!(!is_uninstaller_name("LernKern-Kurulum-0.24.0"));
        assert!(!is_installer_name("uninstall"));
    }

    #[test]
    fn quotes_are_trimmed_from_registry_paths() {
        assert_eq!(unquote("\"C:\\Users\\x\\LernKern\""), "C:\\Users\\x\\LernKern");
        assert_eq!(unquote("C:\\a"), "C:\\a");
    }
    #[test]
    fn installer_language_is_merged_into_the_preferences() {
        let dir = std::env::temp_dir().join(format!("lk-lang-test-{}", std::process::id()));
        let file = dir.join(".lernkern").join("prefs.json");
        let _ = std::fs::remove_dir_all(&dir);
        // first install: no file yet
        assert_eq!(read_pref_lang(&file), None);
        write_pref_lang(&file, "de").unwrap();
        assert_eq!(read_pref_lang(&file).as_deref(), Some("de"));
        // an update keeps the other settings
        std::fs::write(&file, r#"{"theme":"dark","lang":"de","tour":{"done":true}}"#).unwrap();
        write_pref_lang(&file, "tr").unwrap();
        let v: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(&file).unwrap()).unwrap();
        assert_eq!(v["lang"], "tr");
        assert_eq!(v["theme"], "dark");
        assert_eq!(v["tour"]["done"], true);
        // nonsense is refused, a broken file is replaced
        assert!(write_pref_lang(&file, "../x").is_err());
        std::fs::write(&file, "not json").unwrap();
        assert_eq!(read_pref_lang(&file), None);
        write_pref_lang(&file, "de").unwrap();
        assert_eq!(read_pref_lang(&file).as_deref(), Some("de"));
        let _ = std::fs::remove_dir_all(&dir);
    }
}
