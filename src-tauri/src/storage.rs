use crate::vault::get_vault_dir;
use chrono::Local;
use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::path::PathBuf;
use std::process::Command;
use std::time::Instant;
use walkdir::WalkDir;

#[derive(Debug, Serialize, Deserialize)]
pub struct StorageStats {
    pub vault_path: String,
    pub notes_bytes: u64,
    pub attachments_bytes: u64,
    pub history_bytes: u64,
    pub stats_bytes: u64,
    pub trash_bytes: u64,
    pub backups_bytes: u64,
    pub total_bytes: u64,
    pub backup_count: usize,
    pub max_backups: usize,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BackupInfo {
    pub name: String,
    pub created_at: String,
    pub size_bytes: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BackupResult {
    pub backup_name: String,
    pub size_bytes: u64,
    pub elapsed_ms: f64,
    pub stats: StorageStats,
}

pub fn get_storage_stats() -> StorageStats {
    let vault = get_vault_dir();
    let mut notes_bytes = 0u64;
    let mut attachments_bytes = 0u64;
    let mut history_bytes = 0u64;
    let mut stats_bytes = 0u64;
    let mut trash_bytes = 0u64;
    let mut backups_bytes = 0u64;
    let mut backup_count = 0usize;

    for entry in WalkDir::new(&vault).into_iter().filter_map(Result::ok) {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let size = entry.metadata().map(|m| m.len()).unwrap_or(0);
        let rel = path
            .strip_prefix(&vault)
            .map(|r| r.to_string_lossy().replace('\\', "/"))
            .unwrap_or_default();

        if rel.starts_with(".lernkern/backups/") {
            backups_bytes += size;
            backup_count += 1;
        } else if rel.starts_with(".lernkern/stats/") {
            stats_bytes += size;
        } else if rel.starts_with(".lernkern/history/") {
            history_bytes += size;
        } else if rel.starts_with(".lernkern/trash/") {
            trash_bytes += size;
        } else if rel.ends_with(".md") {
            notes_bytes += size;
        } else {
            attachments_bytes += size;
        }
    }

    let total_bytes =
        notes_bytes + attachments_bytes + history_bytes + stats_bytes + trash_bytes + backups_bytes;

    StorageStats {
        vault_path: vault.to_string_lossy().to_string(),
        notes_bytes,
        attachments_bytes,
        history_bytes,
        stats_bytes,
        trash_bytes,
        backups_bytes,
        total_bytes,
        backup_count,
        max_backups: 5,
    }
}

pub fn create_zstd_backup(max_keep: usize) -> Result<BackupResult, String> {
    let start = Instant::now();
    let vault = get_vault_dir();
    let backup_dir = vault.join(".lernkern").join("backups");
    fs::create_dir_all(&backup_dir).map_err(|e| e.to_string())?;

    let backup_name = format!(
        "lernkern-backup-{}.tar.zst",
        Local::now().format("%Y%m%d_%H%M%S")
    );
    let backup_path = backup_dir.join(&backup_name);

    let file =
        File::create(&backup_path).map_err(|e| format!("Yedek dosyası oluşturulamadı: {e}"))?;
    let encoder = zstd::stream::Encoder::new(file, 6).map_err(|e| e.to_string())?;
    let mut tar_builder = tar::Builder::new(encoder);

    for entry in WalkDir::new(&vault).into_iter().filter_map(Result::ok) {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let rel = match path.strip_prefix(&vault) {
            Ok(r) => r,
            Err(_) => continue,
        };
        let rel_str = rel.to_string_lossy().replace('\\', "/");
        if rel_str.starts_with(".lernkern/backups") {
            continue;
        }
        tar_builder
            .append_path_with_name(path, rel)
            .map_err(|e| format!("Arşive eklenemedi: {e}"))?;
    }

    let encoder = tar_builder.into_inner().map_err(|e| e.to_string())?;
    encoder.finish().map_err(|e| e.to_string())?;

    rotate_backups(&backup_dir, max_keep.max(1));

    let size_bytes = fs::metadata(&backup_path).map(|m| m.len()).unwrap_or(0);
    let elapsed_ms = (start.elapsed().as_secs_f64() * 1000.0 * 100.0).round() / 100.0;

    Ok(BackupResult {
        backup_name,
        size_bytes,
        elapsed_ms,
        stats: get_storage_stats(),
    })
}

pub fn restore_zstd_backup(backup_name: &str) -> Result<(), String> {
    if backup_name.contains("..") || backup_name.contains('/') || backup_name.contains('\\') {
        return Err("Geçersiz yedek adı".to_string());
    }
    let vault = get_vault_dir();
    let backup_path = vault.join(".lernkern").join("backups").join(backup_name);
    if !backup_path.exists() {
        return Err("Yedek dosyası bulunamadı".to_string());
    }

    // Avoid creating redundant backup if one was already taken in the last 60s
    let backup_dir = vault.join(".lernkern").join("backups");
    let recent_exists = fs::read_dir(&backup_dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| e.metadata().ok().and_then(|m| m.modified().ok()))
        .any(|t| t.elapsed().is_ok_and(|d| d.as_secs() < 60));
    if !recent_exists {
        let _ = create_zstd_backup(5);
    }

    let file = File::open(&backup_path).map_err(|e| format!("Yedek açılamadı: {e}"))?;
    let decoder = zstd::stream::Decoder::new(file).map_err(|e| e.to_string())?;
    let mut archive = tar::Archive::new(decoder);
    let done = archive
        .unpack(&vault)
        .map_err(|e| format!("Yedek geri yüklenemedi: {e}"));
    // the restored files may carry their old change times: read every note anew
    crate::vault::forget_cached_note(None);
    done
}

fn rotate_backups(backup_dir: &PathBuf, max_keep: usize) {
    let Ok(entries) = fs::read_dir(backup_dir) else {
        return;
    };
    let mut files: Vec<PathBuf> = entries
        .filter_map(Result::ok)
        .map(|e| e.path())
        .filter(|p| p.is_file() && p.extension().and_then(|s| s.to_str()) == Some("zst"))
        .collect();
    files.sort();
    if files.len() > max_keep {
        for old in &files[..files.len() - max_keep] {
            let _ = fs::remove_file(old);
        }
    }
}

pub fn list_backups() -> Vec<BackupInfo> {
    let vault = get_vault_dir();
    let backup_dir = vault.join(".lernkern").join("backups");
    let Ok(entries) = fs::read_dir(backup_dir) else {
        return Vec::new();
    };

    let mut list = Vec::new();
    for entry in entries.flatten() {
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

        list.push(BackupInfo {
            name,
            created_at,
            size_bytes,
        });
    }

    list.sort_by(|a, b| b.name.cmp(&a.name));
    list
}

pub fn cleanup_history_and_optimize() -> Result<u64, String> {
    let vault = get_vault_dir();
    let history_root = vault.join(".lernkern").join("history");
    let designs_root = vault.join(".lernkern").join("designs");
    let trash_root = vault.join(".lernkern").join("trash");
    let ekler_root = vault.join("Ekler");
    let mut freed = 0u64;

    // Collect valid note keys (active .md notes + trashed notes)
    let mut active_keys = std::collections::HashSet::new();
    let mut combined_refs = String::new();

    for entry in WalkDir::new(&vault).into_iter().filter_map(Result::ok) {
        let p = entry.path();
        if !p.is_file() {
            continue;
        }
        let rel = p
            .strip_prefix(&vault)
            .map(|r| r.to_string_lossy().replace('\\', "/"))
            .unwrap_or_default();
        if !rel.starts_with(".lernkern") && rel.ends_with(".md") {
            active_keys.insert(rel.replace(['/', '\\'], "__"));
            if let Ok(txt) = fs::read_to_string(p) {
                combined_refs.push_str(&txt);
                combined_refs.push('\n');
            }
        }
    }

    if trash_root.exists() {
        for entry in fs::read_dir(&trash_root).into_iter().flatten().flatten() {
            let n = entry.file_name().to_string_lossy().to_string();
            if n.ends_with(".meta.json") {
                if let Ok(raw) = fs::read_to_string(entry.path()) {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(&raw) {
                        if let Some(orig) = v.get("original_rel_path").and_then(|s| s.as_str()) {
                            active_keys.insert(orig.replace(['/', '\\'], "__"));
                        }
                    }
                }
            }
        }
    }

    // 1. Prune per-note history snapshots to max 3 and remove dead note history folders
    if history_root.exists() {
        for entry in fs::read_dir(&history_root)
            .map_err(|e| e.to_string())?
            .flatten()
        {
            let subdir = entry.path();
            if !subdir.is_dir() {
                continue;
            }
            let key = entry.file_name().to_string_lossy().to_string();
            if !active_keys.contains(&key) {
                for f in WalkDir::new(&subdir).into_iter().filter_map(Result::ok) {
                    if f.path().is_file() {
                        freed += f.metadata().map(|m| m.len()).unwrap_or(0);
                    }
                }
                let _ = fs::remove_dir_all(&subdir);
                continue;
            }

            let mut snaps: Vec<PathBuf> = fs::read_dir(&subdir)
                .into_iter()
                .flatten()
                .flatten()
                .map(|e| e.path())
                .filter(|p| p.is_file())
                .collect();
            snaps.sort();
            if snaps.len() > 3 {
                for old in &snaps[..snaps.len() - 3] {
                    if let Ok(m) = fs::metadata(old) {
                        freed += m.len();
                    }
                    let _ = fs::remove_file(old);
                }
            }
        }
    }

    // 2. Remove dead design JSONs and gather attachment references from live designs
    if designs_root.exists() {
        for entry in fs::read_dir(&designs_root).into_iter().flatten().flatten() {
            let p = entry.path();
            let fname = entry.file_name().to_string_lossy().to_string();
            let key = fname.strip_suffix(".json").unwrap_or(&fname);
            if !active_keys.contains(key) {
                freed += entry.metadata().map(|m| m.len()).unwrap_or(0);
                let _ = fs::remove_file(&p);
            } else if let Ok(txt) = fs::read_to_string(&p) {
                combined_refs.push_str(&txt);
                combined_refs.push('\n');
            }
        }
    }

    // 3. Remove attachments nothing uses any more. Ones a trashed note, an old version or the
    //    canvas still needs are kept, so "restore" never brings back a note with missing images.
    let _ = &ekler_root;
    let _ = &combined_refs;
    for a in crate::report::build_report_in(&vault).attachments {
        if a.status == "orphan" && !a.name.contains(['/', '\\']) {
            if fs::remove_file(ekler_root.join(&a.name)).is_ok() {
                freed += a.bytes;
            }
        }
    }

    // 4. Tags added with the button for notes that are gone (deleted outside the app)
    crate::vault::prune_note_tags(&vault);

    // 5. Enforce backup rotation cap
    rotate_backups(&vault.join(".lernkern").join("backups"), 5);

    Ok(freed)
}

pub fn open_vault_folder() -> Result<(), String> {
    let vault = get_vault_dir();
    #[cfg(target_os = "windows")]
    {
        Command::new("explorer")
            .arg(&vault)
            .spawn()
            .map_err(|e| format!("Klasör açılamadı: {e}"))?;
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(&vault)
            .spawn()
            .map_err(|e| format!("Klasör açılamadı: {e}"))?;
    }
    #[cfg(target_os = "linux")]
    {
        Command::new("xdg-open")
            .arg(&vault)
            .spawn()
            .map_err(|e| format!("Klasör açılamadı: {e}"))?;
    }
    Ok(())
}
