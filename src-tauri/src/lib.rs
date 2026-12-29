mod lock;
mod web;
mod pdf;
mod report;
mod search;
#[cfg(windows)]
mod setup;
mod stats;
mod storage;
mod vault;

use report::{CleanupRequest, StorageReport};
use stats::StatsStorage;
use storage::{BackupInfo, BackupResult, StorageStats};
use vault::{GlobalGraph, NoteDetail, NoteMeta, SearchResponse, SnapshotInfo, TrashItem};

#[tauri::command]
fn cmd_list_folders() -> Vec<String> {
    vault::list_folders()
}

#[tauri::command]
fn cmd_create_folder(folder_name: String) -> Result<Vec<String>, String> {
    vault::create_folder(&folder_name)
}

#[tauri::command]
async fn cmd_list_notes() -> Vec<NoteMeta> {
    vault::list_notes()
}

#[tauri::command]
fn cmd_read_note(rel_path: String) -> Result<NoteDetail, String> {
    vault::read_note(&rel_path)
}

#[tauri::command]
fn cmd_save_note(rel_path: String, content: String) -> Result<NoteDetail, String> {
    vault::save_note(&rel_path, &content)
}

#[tauri::command]
fn cmd_create_note(
    category_dir: String,
    title: String,
    template: Option<String>,
) -> Result<NoteDetail, String> {
    vault::create_note(&category_dir, &title, template.as_deref())
}

#[tauri::command]
fn cmd_open_daily_note(lang: Option<String>, body: Option<String>) -> Result<NoteDetail, String> {
    vault::open_or_create_daily_note(lang.as_deref().unwrap_or("tr"), body.as_deref())
}

#[tauri::command]
fn cmd_rename_note(rel_path: String, new_title: String) -> Result<NoteDetail, String> {
    vault::rename_note(&rel_path, &new_title)
}

#[tauri::command]
fn cmd_duplicate_note(rel_path: String, suffix: Option<String>) -> Result<NoteDetail, String> {
    vault::duplicate_note(&rel_path, suffix.as_deref().unwrap_or("Kopya"))
}

#[tauri::command]
fn cmd_set_note_tags(rel_path: String, tags: Vec<String>) -> Result<vault::NoteDetail, String> {
    vault::set_note_tags(&rel_path, &tags)
}

#[tauri::command]
fn cmd_toggle_pin_note(rel_path: String) -> Result<bool, String> {
    vault::toggle_pin_note(&rel_path)
}

#[tauri::command]
fn cmd_trash_note(rel_path: String) -> Result<(), String> {
    vault::trash_note(&rel_path)
}

#[tauri::command]
fn cmd_move_note(rel_path: String, target_folder: String) -> Result<NoteDetail, String> {
    vault::move_note(&rel_path, &target_folder)
}

#[tauri::command]
fn cmd_delete_folder(folder: String) -> Result<usize, String> {
    vault::delete_folder(&folder)
}

#[tauri::command]
fn cmd_rename_folder(old_name: String, new_name: String) -> Result<Vec<String>, String> {
    vault::rename_folder(&old_name, &new_name)
}

#[tauri::command]
async fn cmd_list_trash() -> Vec<TrashItem> {
    vault::list_trash()
}

#[tauri::command]
fn cmd_restore_from_trash(trash_name: String) -> Result<NoteDetail, String> {
    vault::restore_from_trash(&trash_name)
}

#[tauri::command]
fn cmd_delete_trash_permanently(trash_name: String) -> Result<(), String> {
    vault::delete_trash_permanently(&trash_name)
}

#[tauri::command]
fn cmd_empty_trash() -> Result<(), String> {
    vault::empty_trash()
}

#[tauri::command]
fn cmd_list_note_history(rel_path: String) -> Result<Vec<SnapshotInfo>, String> {
    vault::list_note_history(&rel_path)
}

#[tauri::command]
fn cmd_restore_note_version(rel_path: String, snapshot_name: String) -> Result<NoteDetail, String> {
    vault::restore_note_version(&rel_path, &snapshot_name)
}

#[tauri::command]
async fn cmd_save_attachment(
    file_name: String,
    base64_data: String,
    encrypt: Option<bool>,
) -> Result<String, String> {
    vault::save_attachment(&file_name, &base64_data, encrypt.unwrap_or(false))
}

#[tauri::command]
async fn cmd_read_attachment_data_url(file_name: String) -> Result<String, String> {
    vault::read_attachment_data_url(&file_name)
}

/// HTTPS GET for the series & film shelf (known hosts only); images as data URLs.
#[tauri::command]
async fn cmd_web_get(url: String, binary: Option<bool>) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || web::get(&url, binary.unwrap_or(false)))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
fn cmd_open_attachment(file_name: String) -> Result<(), String> {
    vault::open_attachment(&file_name)
}

#[tauri::command]
async fn cmd_get_global_graph() -> GlobalGraph {
    vault::get_global_graph()
}

#[tauri::command]
fn cmd_read_canvas() -> String {
    vault::read_canvas_json()
}

#[tauri::command]
fn cmd_save_canvas(json: String) -> Result<(), String> {
    vault::save_canvas_json(&json)
}

#[tauri::command]
fn cmd_read_note_design(rel_path: String) -> String {
    vault::read_note_design(&rel_path)
}

#[tauri::command]
fn cmd_save_note_design(rel_path: String, json: String) -> Result<(), String> {
    vault::save_note_design(&rel_path, &json)
}

#[tauri::command]
async fn cmd_search_notes(query: String) -> SearchResponse {
    vault::search_notes(&query)
}

#[tauri::command]
async fn cmd_get_storage_stats() -> StorageStats {
    storage::get_storage_stats()
}

#[tauri::command]
async fn cmd_create_backup() -> Result<BackupResult, String> {
    storage::create_zstd_backup(5)
}

#[tauri::command]
fn cmd_list_backups() -> Vec<BackupInfo> {
    storage::list_backups()
}

#[tauri::command]
async fn cmd_restore_backup(backup_name: String) -> Result<(), String> {
    storage::restore_zstd_backup(&backup_name)
}

#[tauri::command]
async fn cmd_cleanup_storage() -> Result<u64, String> {
    storage::cleanup_history_and_optimize()
}

#[tauri::command]
fn cmd_open_vault_folder() -> Result<(), String> {
    storage::open_vault_folder()
}

/// Opens an http(s) link in the default browser (used by link cards).
#[tauri::command]
fn cmd_open_url(url: String) -> Result<(), String> {
    let u = url.trim();
    let ok = (u.starts_with("https://") || u.starts_with("http://"))
        && u.len() < 2048
        && !u.chars().any(|c| c.is_control() || c == '"' || c == ' ');
    if !ok {
        return Err("Geçersiz bağlantı".to_string());
    }
    #[cfg(target_os = "windows")]
    let mut cmd = {
        let mut c = std::process::Command::new("rundll32");
        c.args(["url.dll,FileProtocolHandler", u]);
        c
    };
    #[cfg(target_os = "macos")]
    let mut cmd = {
        let mut c = std::process::Command::new("open");
        c.arg(u);
        c
    };
    #[cfg(all(unix, not(target_os = "macos")))]
    let mut cmd = {
        let mut c = std::process::Command::new("xdg-open");
        c.arg(u);
        c
    };
    cmd.spawn()
        .map(|_| ())
        .map_err(|e| format!("Bağlantı açılamadı: {e}"))
}

#[tauri::command]
async fn cmd_read_prefs() -> String {
    vault::read_user_prefs()
}

#[tauri::command]
fn cmd_save_prefs(json: String) -> Result<(), String> {
    vault::save_user_prefs(&json)
}

#[tauri::command]
async fn cmd_export_pdf(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    title: String,
    scale: f64,
) -> Result<Option<String>, String> {
    pdf::export_pdf(app, window, title, scale).await
}

#[tauri::command]
async fn cmd_trash_attachments(trash_names: Option<Vec<String>>) -> report::TrashAttachments {
    report::trash_attachments(trash_names)
}

#[tauri::command]
async fn cmd_storage_report() -> StorageReport {
    report::storage_report()
}

#[tauri::command]
async fn cmd_cleanup_storage_selected(request: CleanupRequest) -> u64 {
    report::cleanup_storage_selected(&request)
}

#[tauri::command]
fn cmd_append_stat_events(rel_path: String, lines: String) -> Result<usize, String> {
    stats::append_stat_events(&rel_path, &lines)
}

#[tauri::command]
fn cmd_read_stat_events(rel_path: String) -> Result<String, String> {
    stats::read_stat_events(&rel_path)
}

#[tauri::command]
fn cmd_stats_storage() -> StatsStorage {
    stats::stats_storage()
}

#[tauri::command]
fn cmd_delete_stat_log(rel_path: String) -> Result<(), String> {
    stats::delete_stat_log(&rel_path)
}

#[tauri::command]
fn cmd_clean_orphan_stats() -> u64 {
    stats::clean_orphan_stats()
}

/* ---------------- locked notes ---------------- */

#[tauri::command]
async fn cmd_lock_status() -> lock::LockStatus {
    lock::status(&vault::get_vault_dir())
}

/// Async: the password stretching (Argon2) takes a moment and must not freeze the window.
#[tauri::command]
async fn cmd_lock_setup(password: String) -> Result<String, String> {
    lock::setup(&vault::get_vault_dir(), &password)
}

#[tauri::command]
async fn cmd_unlock(password: String) -> Result<(), String> {
    lock::unlock(&vault::get_vault_dir(), &password)
}

#[tauri::command]
async fn cmd_recover_lock(recovery_key: String, new_password: String) -> Result<(), String> {
    lock::recover(&vault::get_vault_dir(), &recovery_key, &new_password)
}

#[tauri::command]
async fn cmd_change_lock_password(old_password: String, new_password: String) -> Result<(), String> {
    lock::change_password(&vault::get_vault_dir(), &old_password, &new_password)
}

#[tauri::command]
fn cmd_lock_now() {
    lock::lock_now()
}

#[tauri::command]
async fn cmd_lock_note(rel_path: String, show_title: bool) -> Result<NoteDetail, String> {
    vault::lock_note(&rel_path, show_title)
}

#[tauri::command]
async fn cmd_unlock_note(rel_path: String) -> Result<NoteDetail, String> {
    vault::unlock_note(&rel_path)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // The same exe is also LernKern's installer ("LernKern-Kurulum-….exe") and uninstaller (--kaldir).
    #[cfg(windows)]
    let mode = setup::mode();
    #[cfg(windows)]
    if mode != setup::Mode::App && setup::silent() {
        std::process::exit(setup::run_silent(mode));
    }
    #[cfg(windows)]
    let is_app = mode == setup::Mode::App;
    #[cfg(not(windows))]
    let is_app = true;
    if is_app {
        // decrypted copies of locked attachments left by a crash
        lock::clear_open_copies();
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            cmd_list_folders,
            cmd_create_folder,
            cmd_list_notes,
            cmd_read_note,
            cmd_save_note,
            cmd_create_note,
            cmd_open_daily_note,
            cmd_rename_note,
            cmd_duplicate_note,
            cmd_toggle_pin_note,
            cmd_set_note_tags,
            cmd_trash_note,
            cmd_move_note,
            cmd_delete_folder,
            cmd_rename_folder,
            cmd_list_trash,
            cmd_restore_from_trash,
            cmd_delete_trash_permanently,
            cmd_empty_trash,
            cmd_list_note_history,
            cmd_restore_note_version,
            cmd_save_attachment,
            cmd_read_attachment_data_url,
            cmd_open_attachment,
            cmd_web_get,
            cmd_get_global_graph,
            cmd_read_canvas,
            cmd_save_canvas,
            cmd_read_note_design,
            cmd_save_note_design,
            cmd_search_notes,
            cmd_get_storage_stats,
            cmd_create_backup,
            cmd_list_backups,
            cmd_restore_backup,
            cmd_cleanup_storage,
            cmd_open_vault_folder,
            cmd_open_url,
            cmd_read_prefs,
            cmd_save_prefs,
            cmd_storage_report,
            cmd_trash_attachments,
            cmd_export_pdf,
            cmd_cleanup_storage_selected,
            cmd_append_stat_events,
            cmd_read_stat_events,
            cmd_stats_storage,
            cmd_delete_stat_log,
            cmd_clean_orphan_stats,
            cmd_lock_status,
            cmd_lock_setup,
            cmd_unlock,
            cmd_recover_lock,
            cmd_change_lock_password,
            cmd_lock_now,
            cmd_lock_note,
            cmd_unlock_note,
            #[cfg(windows)]
            setup::setup_info,
            #[cfg(windows)]
            setup::setup_running,
            #[cfg(windows)]
            setup::setup_browse,
            #[cfg(windows)]
            setup::setup_install,
            #[cfg(windows)]
            setup::setup_uninstall,
            #[cfg(windows)]
            setup::setup_launch,
            #[cfg(windows)]
            setup::setup_quit,
        ])
        .setup(move |app| {
            // the main window is described in tauri.conf.json ("create": false) and made here,
            // so the installer opens its own window instead
            #[cfg(windows)]
            if !is_app {
                setup::open_window(app.handle(), mode)?;
                return Ok(());
            }
            let cfg = app.config().app.windows.iter().find(|w| w.label == "main").cloned();
            if let Some(mut cfg) = cfg {
                // hidden until the page has drawn its frame (no white flash), in the colour of the theme
                cfg.visible = false;
                let dark = serde_json::from_str::<serde_json::Value>(&vault::read_user_prefs())
                    .ok()
                    .and_then(|p| p.get("theme").and_then(|t| t.as_str()).map(|t| t == "dark"))
                    .unwrap_or(false);
                let bg = if dark {
                    tauri::window::Color(25, 25, 25, 255)
                } else {
                    tauri::window::Color(255, 255, 255, 255)
                };
                let win = tauri::WebviewWindowBuilder::from_config(app.handle(), &cfg)?
                    .background_color(bg)
                    .build()?;
                // the page shows the window itself; if it cannot, the window still appears
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_secs(3));
                    if !win.is_visible().unwrap_or(true) {
                        let _ = win.show();
                    }
                });
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while running LernKern")
        .run(|_app, event| {
            if let tauri::RunEvent::Exit = event {
                #[cfg(windows)]
                setup::on_exit();
            }
        });
}
