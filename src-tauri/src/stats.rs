//! v0.14 history / statistics log: one append-only JSON-lines file per note in
//! `.lernkern/stats/`. The frontend decides what an event is (see src/stats.ts);
//! the backend only stores, reads, measures and cleans these files.
use crate::vault::{get_vault_dir, sanitize_rel_path};
use serde::Serialize;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};

pub(crate) fn stats_dir(vault: &Path) -> PathBuf {
    vault.join(".lernkern").join("stats")
}

pub(crate) fn stats_path_for(vault: &Path, rel_path: &str) -> PathBuf {
    let key = rel_path.replace(['/', '\\'], "__");
    stats_dir(vault).join(format!("{key}.jsonl"))
}

fn rel_from_file_name(name: &str) -> String {
    name.trim_end_matches(".jsonl").replace("__", "/")
}

/// Appends events (one JSON object per line). Lines that are not JSON objects are dropped.
pub(crate) fn append_in(vault: &Path, rel_path: &str, lines: &str) -> Result<usize, String> {
    sanitize_rel_path(vault, rel_path)?;
    let good: Vec<&str> = lines
        .lines()
        .map(str::trim)
        .filter(|l| {
            !l.is_empty()
                && serde_json::from_str::<serde_json::Value>(l)
                    .map(|v| v.is_object())
                    .unwrap_or(false)
        })
        .collect();
    if good.is_empty() {
        return Ok(0);
    }
    let path = stats_path_for(vault, rel_path);
    if let Some(p) = path.parent() {
        fs::create_dir_all(p).map_err(|e| e.to_string())?;
    }
    let mut f = OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
        .map_err(|e| format!("Kayıt yazılamadı: {e}"))?;
    let mut buf = good.join("\n");
    buf.push('\n');
    f.write_all(buf.as_bytes())
        .map_err(|e| format!("Kayıt yazılamadı: {e}"))?;
    Ok(good.len())
}

pub(crate) fn read_in(vault: &Path, rel_path: &str) -> Result<String, String> {
    sanitize_rel_path(vault, rel_path)?;
    let path = stats_path_for(vault, rel_path);
    if !path.exists() {
        return Ok(String::new());
    }
    fs::read_to_string(path).map_err(|e| e.to_string())
}

#[derive(Debug, Serialize)]
pub struct StatFileInfo {
    pub rel_path: String,
    pub bytes: u64,
    /// size of the same file compressed with zstd (what a backup stores)
    pub compressed_bytes: u64,
    pub events: usize,
    pub first_ts: i64,
    pub last_ts: i64,
    pub note_exists: bool,
}

#[derive(Debug, Serialize)]
pub struct StatsStorage {
    pub total_bytes: u64,
    pub compressed_bytes: u64,
    pub events: usize,
    pub orphan_count: usize,
    pub orphan_bytes: u64,
    pub files: Vec<StatFileInfo>,
}

fn ts_of(line: &str) -> i64 {
    serde_json::from_str::<serde_json::Value>(line)
        .ok()
        .and_then(|v| v.get("t").and_then(|t| t.as_i64()))
        .unwrap_or(0)
}

pub(crate) fn storage_in(vault: &Path) -> StatsStorage {
    let mut files = Vec::new();
    if let Ok(entries) = fs::read_dir(stats_dir(vault)) {
        for e in entries.flatten() {
            let path = e.path();
            let name = e.file_name().to_string_lossy().to_string();
            if !path.is_file() || !name.ends_with(".jsonl") {
                continue;
            }
            let body = fs::read(&path).unwrap_or_default();
            let text = String::from_utf8_lossy(&body);
            let lines: Vec<&str> = text.lines().filter(|l| !l.trim().is_empty()).collect();
            let rel_path = rel_from_file_name(&name);
            let compressed = zstd::encode_all(&body[..], 3)
                .map(|c| c.len() as u64)
                .unwrap_or(body.len() as u64);
            files.push(StatFileInfo {
                note_exists: vault.join(&rel_path).is_file(),
                rel_path,
                bytes: body.len() as u64,
                compressed_bytes: compressed,
                events: lines.len(),
                first_ts: lines.first().map(|l| ts_of(l)).unwrap_or(0),
                last_ts: lines.last().map(|l| ts_of(l)).unwrap_or(0),
            });
        }
    }
    files.sort_by(|a, b| b.bytes.cmp(&a.bytes));
    StatsStorage {
        total_bytes: files.iter().map(|f| f.bytes).sum(),
        compressed_bytes: files.iter().map(|f| f.compressed_bytes).sum(),
        events: files.iter().map(|f| f.events).sum(),
        orphan_count: files.iter().filter(|f| !f.note_exists).count(),
        orphan_bytes: files
            .iter()
            .filter(|f| !f.note_exists)
            .map(|f| f.bytes)
            .sum(),
        files,
    }
}

pub(crate) fn delete_in(vault: &Path, rel_path: &str) -> Result<(), String> {
    sanitize_rel_path(vault, rel_path)?;
    let p = stats_path_for(vault, rel_path);
    if p.exists() {
        fs::remove_file(p).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Removes logs of notes that no longer exist (not even in the trash). Returns freed bytes.
pub(crate) fn clean_orphans_in(vault: &Path) -> u64 {
    let trash = vault.join(".lernkern").join("trash");
    let mut in_trash = String::new();
    if let Ok(entries) = fs::read_dir(&trash) {
        for e in entries.flatten() {
            if e.file_name().to_string_lossy().ends_with(".json") {
                in_trash.push_str(&fs::read_to_string(e.path()).unwrap_or_default());
            }
        }
    }
    let mut freed = 0;
    for f in storage_in(vault)
        .files
        .into_iter()
        .filter(|f| !f.note_exists)
    {
        if in_trash.contains(&format!("\"{}\"", f.rel_path)) {
            continue; // the note can still be restored from the trash
        }
        if fs::remove_file(stats_path_for(vault, &f.rel_path)).is_ok() {
            freed += f.bytes;
        }
    }
    freed
}

pub fn append_stat_events(rel_path: &str, lines: &str) -> Result<usize, String> {
    append_in(&get_vault_dir(), rel_path, lines)
}
pub fn read_stat_events(rel_path: &str) -> Result<String, String> {
    read_in(&get_vault_dir(), rel_path)
}
pub fn stats_storage() -> StatsStorage {
    storage_in(&get_vault_dir())
}
pub fn delete_stat_log(rel_path: &str) -> Result<(), String> {
    delete_in(&get_vault_dir(), rel_path)
}
pub fn clean_orphan_stats() -> u64 {
    clean_orphans_in(&get_vault_dir())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp_vault(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("lk-stats-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(d.join("Notlar")).unwrap();
        d
    }

    #[test]
    fn append_read_measure_clean() {
        let v = tmp_vault("basic");
        fs::write(v.join("Notlar/plan.md"), "# Plan\n").unwrap();
        let n = append_in(&v, "Notlar/plan.md", "{\"t\":100,\"a\":\"done\",\"x\":\"Spor\"}\nnot json\n{\"t\":200,\"a\":\"done\",\"x\":\"Almanca\"}").unwrap();
        assert_eq!(n, 2);
        append_in(
            &v,
            "Notlar/plan.md",
            "{\"t\":300,\"a\":\"undo\",\"x\":\"Spor\"}",
        )
        .unwrap();
        let body = read_in(&v, "Notlar/plan.md").unwrap();
        assert_eq!(body.lines().count(), 3);
        // a note that is gone leaves an orphan log
        append_in(&v, "Notlar/eski.md", "{\"t\":5,\"a\":\"done\"}").unwrap();
        let s = storage_in(&v);
        assert_eq!(s.events, 4);
        assert_eq!(s.orphan_count, 1);
        let plan = s
            .files
            .iter()
            .find(|f| f.rel_path == "Notlar/plan.md")
            .unwrap();
        assert_eq!(
            (plan.first_ts, plan.last_ts, plan.note_exists),
            (100, 300, true)
        );
        assert!(plan.compressed_bytes > 0);
        assert!(clean_orphans_in(&v) > 0);
        assert_eq!(storage_in(&v).files.len(), 1);
        assert!(append_in(&v, "../x.md", "{\"t\":1}").is_err());
        let _ = fs::remove_dir_all(&v);
    }
}
