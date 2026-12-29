//! Detailed storage report: what every note takes (text, attachments, versions, design,
//! history log), where every attachment is used, and what can be cleaned safely.
//!
//! An attachment counts as used when its file name appears in a live note, its page design
//! or the canvas. Attachments that only a trashed note or an old version still needs are
//! reported apart, so cleaning never breaks "restore from trash" or "restore version"
//! unless the user asks for it.

use crate::vault::get_vault_dir;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use walkdir::WalkDir;

const KEEP_VERSIONS: usize = 3;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct NoteUsage {
    pub rel_path: String,
    pub note_bytes: u64,
    pub attachments_bytes: u64,
    pub attachment_count: usize,
    pub history_bytes: u64,
    pub history_count: usize,
    pub design_bytes: u64,
    pub stats_bytes: u64,
    pub total_bytes: u64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AttachmentInfo {
    pub name: String,
    pub bytes: u64,
    /// "used" | "canvas" | "trash" | "history" | "orphan"
    pub status: String,
    /// live notes that show it
    pub notes: Vec<String>,
    pub modified: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
pub struct CleanupPlan {
    pub orphan_count: usize,
    pub orphan_bytes: u64,
    pub history_only_count: usize,
    pub history_only_bytes: u64,
    pub trash_only_count: usize,
    pub trash_only_bytes: u64,
    /// versions, designs and history logs of notes that no longer exist (not in trash either)
    pub dead_sidecar_count: usize,
    pub dead_sidecar_bytes: u64,
    /// snapshots beyond the newest KEEP_VERSIONS of every note
    pub old_version_count: usize,
    pub old_version_bytes: u64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct StorageReport {
    pub notes: Vec<NoteUsage>,
    pub attachments: Vec<AttachmentInfo>,
    pub plan: CleanupPlan,
    pub keep_versions: usize,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
pub struct CleanupRequest {
    /// attachment file names to delete (only ones not used by a live note are deleted)
    pub attachments: Vec<String>,
    pub dead_sidecars: bool,
    pub old_versions: bool,
}

/// The ways a file name can be written in a note: as is, percent-encoded in a link
/// ("my%20file.pdf") or HTML-escaped inside a block's attribute ("Ali&#39;s.pdf").
pub(crate) fn name_forms(name: &str) -> Vec<String> {
    let mut out = vec![name.to_string()];
    let mut pct = String::new();
    for b in name.bytes() {
        if b.is_ascii_alphanumeric() || b"-_.!~*'()".contains(&b) {
            pct.push(b as char);
        } else {
            pct.push_str(&format!("%{b:02X}"));
        }
    }
    let html = name
        .replace('&', "&amp;")
        .replace('\'', "&#39;")
        .replace('"', "&quot;")
        .replace('<', "&lt;")
        .replace('>', "&gt;");
    for f in [pct, name.replace(' ', "%20"), html] {
        if !out.contains(&f) {
            out.push(f);
        }
    }
    out
}

pub(crate) fn mentions(text: &str, forms: &[String]) -> bool {
    forms.iter().any(|f| text.contains(f.as_str()))
}

fn file_len(p: &Path) -> u64 {
    fs::metadata(p).map(|m| m.len()).unwrap_or(0)
}

fn dir_size(p: &Path) -> (u64, usize) {
    let mut bytes = 0;
    let mut count = 0;
    if p.is_dir() {
        for e in WalkDir::new(p).into_iter().filter_map(Result::ok) {
            if e.path().is_file() {
                bytes += e.metadata().map(|m| m.len()).unwrap_or(0);
                count += 1;
            }
        }
    }
    (bytes, count)
}

fn key_of(rel: &str) -> String {
    rel.replace(['/', '\\'], "__")
}

fn read_text(p: &Path) -> String {
    fs::read(p)
        .map(|b| String::from_utf8_lossy(&b).into_owned())
        .unwrap_or_default()
}

/// Notes in the vault (relative paths) and their text.
fn live_notes(vault: &Path) -> BTreeMap<String, String> {
    let mut out = BTreeMap::new();
    for e in WalkDir::new(vault).into_iter().filter_map(Result::ok) {
        let p = e.path();
        if !p.is_file() {
            continue;
        }
        let rel = p
            .strip_prefix(vault)
            .map(|r| r.to_string_lossy().replace('\\', "/"))
            .unwrap_or_default();
        if rel.starts_with('.') || rel.starts_with("Ekler/") || !rel.ends_with(".md") {
            continue;
        }
        out.insert(rel, read_text(p));
    }
    out
}

/// Keys (path with / → __) of notes waiting in the trash.
fn trash_keys(vault: &Path) -> HashSet<String> {
    let mut keys = HashSet::new();
    let trash = vault.join(".lernkern").join("trash");
    for e in fs::read_dir(trash).into_iter().flatten().flatten() {
        let name = e.file_name().to_string_lossy().to_string();
        if !name.ends_with(".json") {
            continue;
        }
        if let Ok(v) = serde_json::from_str::<serde_json::Value>(&read_text(&e.path())) {
            if let Some(orig) = v.get("original_rel_path").and_then(|s| s.as_str()) {
                keys.insert(key_of(orig));
            }
        }
    }
    keys
}

fn snapshots(dir: &Path) -> Vec<PathBuf> {
    let mut v: Vec<PathBuf> = fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.is_file())
        .collect();
    v.sort();
    v
}

pub fn build_report_in(vault: &Path) -> StorageReport {
    let lk = vault.join(".lernkern");
    let notes = live_notes(vault);
    let live_keys: HashMap<String, String> = notes.keys().map(|r| (key_of(r), r.clone())).collect();
    let in_trash = trash_keys(vault);

    // text that can reference attachments, by source
    let mut note_text: HashMap<String, String> = notes.clone().into_iter().collect();
    for (key, rel) in &live_keys {
        let design = lk.join("designs").join(format!("{key}.json"));
        if design.exists() {
            let t = note_text.entry(rel.clone()).or_default();
            t.push('\n');
            t.push_str(&read_text(&design));
        }
    }
    let canvas_text = read_text(&lk.join("canvas.json"));
    let mut trash_text = String::new();
    for e in WalkDir::new(lk.join("trash"))
        .into_iter()
        .filter_map(Result::ok)
    {
        if e.path().is_file() {
            trash_text.push_str(&read_text(e.path()));
            trash_text.push('\n');
        }
    }
    let mut history_text = String::new();
    for e in WalkDir::new(lk.join("history"))
        .into_iter()
        .filter_map(Result::ok)
    {
        if e.path().is_file() {
            history_text.push_str(&read_text(e.path()));
            history_text.push('\n');
        }
    }
    // designs of trashed notes stay with them
    for e in fs::read_dir(lk.join("designs"))
        .into_iter()
        .flatten()
        .flatten()
    {
        let n = e.file_name().to_string_lossy().to_string();
        let key = n.strip_suffix(".json").unwrap_or(&n).to_string();
        if !live_keys.contains_key(&key) && in_trash.contains(&key) {
            trash_text.push_str(&read_text(&e.path()));
        }
    }

    // attachments
    let mut attachments = Vec::new();
    let mut att_size: HashMap<String, u64> = HashMap::new();
    let mut plan = CleanupPlan::default();
    for e in fs::read_dir(vault.join("Ekler"))
        .into_iter()
        .flatten()
        .flatten()
    {
        let p = e.path();
        if !p.is_file() {
            continue;
        }
        let name = e.file_name().to_string_lossy().to_string();
        let bytes = file_len(&p);
        let modified = e
            .metadata()
            .ok()
            .and_then(|m| m.modified().ok())
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_secs() as i64)
            .unwrap_or(0);
        let forms = name_forms(&name);
        let users: Vec<String> = note_text
            .iter()
            .filter(|(_, t)| mentions(t, &forms))
            .map(|(r, _)| r.clone())
            .collect();
        let status = if !users.is_empty() {
            "used"
        } else if mentions(&canvas_text, &forms) {
            "canvas"
        } else if mentions(&trash_text, &forms) {
            "trash"
        } else if mentions(&history_text, &forms) {
            "history"
        } else {
            "orphan"
        };
        match status {
            "orphan" => {
                plan.orphan_count += 1;
                plan.orphan_bytes += bytes;
            }
            "history" => {
                plan.history_only_count += 1;
                plan.history_only_bytes += bytes;
            }
            "trash" => {
                plan.trash_only_count += 1;
                plan.trash_only_bytes += bytes;
            }
            _ => {}
        }
        att_size.insert(name.clone(), bytes);
        let mut users = users;
        users.sort();
        attachments.push(AttachmentInfo {
            name,
            bytes,
            status: status.to_string(),
            notes: users,
            modified,
        });
    }
    attachments.sort_by(|a, b| b.bytes.cmp(&a.bytes));

    // per note
    let mut usage = Vec::new();
    for (rel, text) in &notes {
        let key = key_of(rel);
        let all_text = note_text.get(rel).cloned().unwrap_or_else(|| text.clone());
        let (history_bytes, history_count) = dir_size(&lk.join("history").join(&key));
        let design_bytes = file_len(&lk.join("designs").join(format!("{key}.json")));
        let stats_bytes = file_len(&lk.join("stats").join(format!("{key}.jsonl")));
        let mut attachment_count = 0;
        let mut attachments_bytes = 0;
        for (name, b) in &att_size {
            if mentions(&all_text, &name_forms(name)) {
                attachment_count += 1;
                attachments_bytes += b;
            }
        }
        let note_bytes = text.len() as u64;
        usage.push(NoteUsage {
            rel_path: rel.clone(),
            note_bytes,
            attachments_bytes,
            attachment_count,
            history_bytes,
            history_count,
            design_bytes,
            stats_bytes,
            total_bytes: note_bytes
                + attachments_bytes
                + history_bytes
                + design_bytes
                + stats_bytes,
        });
        // versions beyond the newest few
        let snaps = snapshots(&lk.join("history").join(&key));
        if snaps.len() > KEEP_VERSIONS {
            for s in &snaps[..snaps.len() - KEEP_VERSIONS] {
                plan.old_version_count += 1;
                plan.old_version_bytes += file_len(s);
            }
        }
    }
    usage.sort_by(|a, b| b.total_bytes.cmp(&a.total_bytes));

    // leftovers of notes that are gone (not live, not in the trash)
    for (sub, ext) in [("history", ""), ("designs", ".json"), ("stats", ".jsonl")] {
        for e in fs::read_dir(lk.join(sub)).into_iter().flatten().flatten() {
            let n = e.file_name().to_string_lossy().to_string();
            let key = if ext.is_empty() {
                n.clone()
            } else {
                n.strip_suffix(ext).unwrap_or(&n).to_string()
            };
            if live_keys.contains_key(&key) || in_trash.contains(&key) {
                continue;
            }
            let (b, _) = if e.path().is_dir() {
                dir_size(&e.path())
            } else {
                (file_len(&e.path()), 1)
            };
            plan.dead_sidecar_count += 1;
            plan.dead_sidecar_bytes += b;
        }
    }

    StorageReport {
        notes: usage,
        attachments,
        plan,
        keep_versions: KEEP_VERSIONS,
    }
}

/// Deletes what the user picked. Attachments that a live note, its design or the canvas
/// uses are never deleted, whatever the request says.
pub fn cleanup_in(vault: &Path, req: &CleanupRequest) -> u64 {
    let report = build_report_in(vault);
    let lk = vault.join(".lernkern");
    let mut freed = 0;
    let wanted: HashSet<&str> = req.attachments.iter().map(|s| s.as_str()).collect();
    for a in &report.attachments {
        if !wanted.contains(a.name.as_str()) || a.status == "used" || a.status == "canvas" {
            continue;
        }
        if a.name.contains(['/', '\\']) || a.name.contains("..") {
            continue;
        }
        let p = vault.join("Ekler").join(&a.name);
        if fs::remove_file(&p).is_ok() {
            freed += a.bytes;
        }
    }
    if req.dead_sidecars || req.old_versions {
        let live: HashSet<String> = live_notes(vault).keys().map(|r| key_of(r)).collect();
        let trash = trash_keys(vault);
        if req.dead_sidecars {
            for (sub, ext) in [("history", ""), ("designs", ".json"), ("stats", ".jsonl")] {
                for e in fs::read_dir(lk.join(sub)).into_iter().flatten().flatten() {
                    let n = e.file_name().to_string_lossy().to_string();
                    let key = if ext.is_empty() {
                        n.clone()
                    } else {
                        n.strip_suffix(ext).unwrap_or(&n).to_string()
                    };
                    if live.contains(&key) || trash.contains(&key) {
                        continue;
                    }
                    let p = e.path();
                    if p.is_dir() {
                        freed += dir_size(&p).0;
                        let _ = fs::remove_dir_all(&p);
                    } else {
                        freed += file_len(&p);
                        let _ = fs::remove_file(&p);
                    }
                }
            }
        }
        if req.old_versions {
            for key in &live {
                let snaps = snapshots(&lk.join("history").join(key));
                if snaps.len() > KEEP_VERSIONS {
                    for s in &snaps[..snaps.len() - KEEP_VERSIONS] {
                        freed += file_len(s);
                        let _ = fs::remove_file(s);
                    }
                }
            }
        }
    }
    freed
}

/// Attachments that only some trash items still need.
#[derive(Debug, Serialize, Default)]
pub struct TrashAttachments {
    pub names: Vec<String>,
    pub bytes: u64,
}

/// Attachments that nothing but the given trash items (None = the whole trash) uses: no live
/// note, its design or versions, the canvas, or a trash item that stays. Once those notes are
/// deleted for good, these files are left over.
pub fn trash_attachments_in(vault: &Path, going: Option<&[String]>) -> TrashAttachments {
    let lk = vault.join(".lernkern");
    let notes = live_notes(vault);
    let live: HashSet<String> = notes.keys().map(|r| key_of(r)).collect();
    let mut keep = String::new();
    for t in notes.values() {
        keep.push_str(t);
        keep.push('\n');
    }
    keep.push_str(&read_text(&lk.join("canvas.json")));

    // trash items: the note file "<stamp>__<key>" and its "<name>.meta.json"
    let mut gone = String::new();
    let mut going_keys = HashSet::new();
    let mut staying_keys = HashSet::new();
    let trash = lk.join("trash");
    for e in fs::read_dir(&trash).into_iter().flatten().flatten() {
        let name = e.file_name().to_string_lossy().to_string();
        if name.ends_with(".meta.json") || !e.path().is_file() {
            continue;
        }
        let meta = read_text(&trash.join(format!("{name}.meta.json")));
        let key = serde_json::from_str::<serde_json::Value>(&meta)
            .ok()
            .and_then(|v| {
                v.get("original_rel_path")
                    .and_then(|s| s.as_str())
                    .map(key_of)
            });
        let is_going = going.is_none_or(|g| g.iter().any(|x| x == &name));
        let text = read_text(&e.path());
        if is_going {
            gone.push_str(&text);
            gone.push('\n');
            going_keys.extend(key);
        } else {
            keep.push_str(&text);
            keep.push('\n');
            staying_keys.extend(key);
        }
    }
    // designs and versions belong to whichever note keeps the key
    let sidecar_text = |key: &str| {
        let mut t = read_text(&lk.join("designs").join(format!("{key}.json")));
        for s in snapshots(&lk.join("history").join(key)) {
            t.push('\n');
            t.push_str(&read_text(&s));
        }
        t
    };
    for key in live.iter().chain(staying_keys.iter()) {
        keep.push_str(&sidecar_text(key));
    }
    for key in going_keys
        .difference(&live)
        .filter(|k| !staying_keys.contains(*k))
    {
        gone.push_str(&sidecar_text(key));
    }
    // versions of notes that are gone entirely still guard their attachments
    for e in fs::read_dir(lk.join("history"))
        .into_iter()
        .flatten()
        .flatten()
    {
        let key = e.file_name().to_string_lossy().to_string();
        if !live.contains(&key) && !going_keys.contains(&key) && !staying_keys.contains(&key) {
            keep.push_str(&sidecar_text(&key));
        }
    }

    let mut out = TrashAttachments::default();
    if gone.is_empty() {
        return out;
    }
    for e in fs::read_dir(vault.join("Ekler"))
        .into_iter()
        .flatten()
        .flatten()
    {
        if !e.path().is_file() {
            continue;
        }
        let name = e.file_name().to_string_lossy().to_string();
        let forms = name_forms(&name);
        if mentions(&gone, &forms) && !mentions(&keep, &forms) {
            out.bytes += file_len(&e.path());
            out.names.push(name);
        }
    }
    out.names.sort();
    out
}

pub fn trash_attachments(going: Option<Vec<String>>) -> TrashAttachments {
    trash_attachments_in(&get_vault_dir(), going.as_deref())
}

pub fn storage_report() -> StorageReport {
    build_report_in(&get_vault_dir())
}

pub fn cleanup_storage_selected(req: &CleanupRequest) -> u64 {
    cleanup_in(&get_vault_dir(), req)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn write(p: &Path, s: &str) {
        fs::create_dir_all(p.parent().unwrap()).unwrap();
        fs::write(p, s).unwrap();
    }

    #[test]
    fn finds_attachments_only_the_deleted_trash_notes_use() {
        let tmp = std::env::temp_dir().join(format!("lk-trashatt-{}", std::process::id()));
        let _ = fs::remove_dir_all(&tmp);
        let lk = tmp.join(".lernkern");
        write(&tmp.join("A/canli.md"), "![](attachment://ortak.png)");
        write(&lk.join("trash/1__B__eski.md"), "![](attachment://ortak.png) [📎](attachment://sadece%20eski.pdf) ![](attachment://ikisi.png)");
        write(
            &lk.join("trash/1__B__eski.md.meta.json"),
            r#"{"original_rel_path":"B/eski.md"}"#,
        );
        write(
            &lk.join("designs/B__eski.md.json"),
            r#"{"cover":"attachment://kapak.png"}"#,
        );
        write(
            &lk.join("history/B__eski.md/001.md"),
            "![](attachment://eski-surum.png)",
        );
        write(
            &lk.join("trash/2__C__diger.md"),
            "![](attachment://ikisi.png)",
        );
        write(
            &lk.join("trash/2__C__diger.md.meta.json"),
            r#"{"original_rel_path":"C/diger.md"}"#,
        );
        for n in [
            "ortak.png",
            "sadece eski.pdf",
            "ikisi.png",
            "kapak.png",
            "eski-surum.png",
            "bosta.png",
        ] {
            write(&tmp.join("Ekler").join(n), "1234");
        }
        // deleting only the first trash item: "ikisi.png" is still needed by the second
        let one = trash_attachments_in(&tmp, Some(&["1__B__eski.md".to_string()]));
        assert_eq!(
            one.names,
            vec!["eski-surum.png", "kapak.png", "sadece eski.pdf"]
        );
        assert_eq!(one.bytes, 12);
        // emptying the whole trash: "ikisi.png" goes too; the live note keeps "ortak.png"; an unrelated orphan is not touched
        let all = trash_attachments_in(&tmp, None);
        assert_eq!(
            all.names,
            vec![
                "eski-surum.png",
                "ikisi.png",
                "kapak.png",
                "sadece eski.pdf"
            ]
        );
        let _ = fs::remove_dir_all(&tmp);
    }

    #[test]
    fn classifies_attachments_and_cleans_only_unused() {
        let tmp = std::env::temp_dir().join(format!("lk-report-{}", std::process::id()));
        let _ = fs::remove_dir_all(&tmp);
        let lk = tmp.join(".lernkern");
        write(&tmp.join("A/not.md"), "# Not\n![](attachment://used.png)\n");
        write(
            &lk.join("designs/A__not.md.json"),
            r#"{"items":[{"src":"attachment://sticker.png"}]}"#,
        );
        write(
            &lk.join("canvas.json"),
            r#"{"items":[{"src":"attachment://canvas.png"}]}"#,
        );
        write(
            &lk.join("trash/1__B__eski.md"),
            "![](attachment://trash.png)",
        );
        write(
            &lk.join("trash/1__B__eski.md.meta.json"),
            r#"{"original_rel_path":"B/eski.md"}"#,
        );
        write(
            &lk.join("history/A__not.md/001.md"),
            "![](attachment://old.png)",
        );
        for i in 2..6 {
            write(&lk.join(format!("history/A__not.md/00{i}.md")), "x");
        }
        write(&lk.join("history/C__gone.md/001.md"), "gone");
        write(&lk.join("stats/C__gone.md.jsonl"), "{}\n");
        for n in [
            "used.png",
            "sticker.png",
            "canvas.png",
            "trash.png",
            "old.png",
            "orphan.png",
        ] {
            write(&tmp.join("Ekler").join(n), "12345");
        }

        let r = build_report_in(&tmp);
        let st = |n: &str| {
            r.attachments
                .iter()
                .find(|a| a.name == n)
                .unwrap()
                .status
                .clone()
        };
        assert_eq!(st("used.png"), "used");
        assert_eq!(st("sticker.png"), "used");
        assert_eq!(st("canvas.png"), "canvas");
        assert_eq!(st("trash.png"), "trash");
        assert_eq!(st("old.png"), "history");
        assert_eq!(st("orphan.png"), "orphan");
        assert_eq!(r.plan.orphan_count, 1);
        assert_eq!(r.plan.dead_sidecar_count, 2);
        assert_eq!(r.plan.old_version_count, 2);
        let note = &r.notes[0];
        assert_eq!(note.attachment_count, 2);
        assert_eq!(note.history_count, 5);

        // a request to delete a used attachment is ignored
        let freed = cleanup_in(
            &tmp,
            &CleanupRequest {
                attachments: vec!["orphan.png".into(), "used.png".into()],
                dead_sidecars: true,
                old_versions: true,
            },
        );
        assert!(freed > 0);
        assert!(tmp.join("Ekler/used.png").exists());
        assert!(!tmp.join("Ekler/orphan.png").exists());
        assert!(tmp.join("Ekler/trash.png").exists());
        assert!(!lk.join("history/C__gone.md").exists());
        assert!(!lk.join("stats/C__gone.md.jsonl").exists());
        assert_eq!(
            snapshots(&lk.join("history/A__not.md")).len(),
            KEEP_VERSIONS
        );
        let _ = fs::remove_dir_all(&tmp);
    }

    #[test]
    fn encoded_names_count_as_used() {
        let forms = name_forms("20261205_101500_Ali's notu.pdf");
        assert!(mentions(
            "[📎 x](attachment://20261205_101500_Ali's%20notu.pdf)",
            &forms
        ));
        assert!(mentions(
            "data-items=\"[{&quot;f&quot;:&quot;20261205_101500_Ali&#39;s notu.pdf&quot;}]\"",
            &forms
        ));
        assert!(!mentions("başka bir dosya.pdf", &forms));
    }
}
