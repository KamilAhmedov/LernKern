//! Locked notes: one master password for the vault, a recovery key shown once, and
//! XChaCha20-Poly1305 encryption of the notes (and their attachments) that are locked.
//!
//! Keys: a random 256-bit data key encrypts the notes. It is stored twice in
//! `.lernkern/lock.json`, wrapped with a key made from the password (Argon2id) and with
//! one made from the recovery key. Forgetting both makes the locked notes unreadable for
//! good: there is no other way in. The data key lives only in memory while unlocked.

use argon2::{Algorithm, Argon2, Params, Version};
use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use chacha20poly1305::aead::rand_core::RngCore;
use chacha20poly1305::aead::{Aead, AeadCore, KeyInit, OsRng};
use chacha20poly1305::{Key, XChaCha20Poly1305, XNonce};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

/// First bytes of an encrypted attachment file.
pub const FILE_MAGIC: &[u8] = b"LKENC1\n";
const HEADER_TAG: &str = "<!-- lernkern:locked v1";
const PAYLOAD_TAG: &str = "<!-- LKENC1 ";
pub const HIDDEN_TITLE: &str = "Kilitli not";

static SESSION: Mutex<Option<[u8; 32]>> = Mutex::new(None);

/// Tests that use the (process-wide) session key take this first, so they do not run at once.
#[cfg(test)]
pub(crate) static TEST_GUARD: Mutex<()> = Mutex::new(());

#[derive(Serialize, Deserialize, Clone)]
struct Wrapped {
    salt: String,
    nonce: String,
    ct: String,
}

#[derive(Serialize, Deserialize, Clone)]
struct KeyFile {
    v: u32,
    /// Argon2id memory (KiB), passes, lanes
    m: u32,
    t: u32,
    p: u32,
    pw: Wrapped,
    rk: Wrapped,
}

#[derive(Serialize)]
pub struct LockStatus {
    pub configured: bool,
    pub unlocked: bool,
}

fn key_path(vault: &Path) -> PathBuf {
    vault.join(".lernkern").join("lock.json")
}

fn kdf(secret: &str, salt: &[u8], kf_m: u32, kf_t: u32, kf_p: u32) -> Result<[u8; 32], String> {
    let params = Params::new(kf_m, kf_t, kf_p, Some(32)).map_err(|e| e.to_string())?;
    let mut out = [0u8; 32];
    Argon2::new(Algorithm::Argon2id, Version::V0x13, params)
        .hash_password_into(secret.as_bytes(), salt, &mut out)
        .map_err(|e| e.to_string())?;
    Ok(out)
}

fn wrap(secret: &str, data_key: &[u8; 32], m: u32, t: u32, p: u32) -> Result<Wrapped, String> {
    let mut salt = [0u8; 16];
    OsRng.fill_bytes(&mut salt);
    let kek = kdf(secret, &salt, m, t, p)?;
    let cipher = XChaCha20Poly1305::new(Key::from_slice(&kek));
    let nonce = XChaCha20Poly1305::generate_nonce(&mut OsRng);
    let ct = cipher.encrypt(&nonce, data_key.as_slice()).map_err(|_| "Şifreleme başarısız".to_string())?;
    Ok(Wrapped { salt: B64.encode(salt), nonce: B64.encode(nonce), ct: B64.encode(ct) })
}

fn unwrap_key(secret: &str, w: &Wrapped, kf: &KeyFile) -> Option<[u8; 32]> {
    let salt = B64.decode(&w.salt).ok()?;
    let nonce = B64.decode(&w.nonce).ok()?;
    let ct = B64.decode(&w.ct).ok()?;
    if nonce.len() != 24 {
        return None;
    }
    let kek = kdf(secret, &salt, kf.m, kf.t, kf.p).ok()?;
    let plain = XChaCha20Poly1305::new(Key::from_slice(&kek)).decrypt(XNonce::from_slice(&nonce), ct.as_slice()).ok()?;
    plain.try_into().ok()
}

fn read_key_file(vault: &Path) -> Option<KeyFile> {
    serde_json::from_str(&fs::read_to_string(key_path(vault)).ok()?).ok()
}

fn write_key_file(vault: &Path, kf: &KeyFile) -> Result<(), String> {
    let json = serde_json::to_string_pretty(kf).map_err(|e| e.to_string())?;
    let p = key_path(vault);
    if let Some(dir) = p.parent() {
        let _ = fs::create_dir_all(dir);
    }
    crate::vault::write_atomic(&p, json.as_bytes()).map_err(|e| format!("Anahtar dosyası yazılamadı: {e}"))
}

/// The recovery key as people write it down: 5 groups of 5 letters/digits (Crockford base32, 125 bits).
fn new_recovery_key() -> String {
    const ALPHA: &[u8] = b"0123456789ABCDEFGHJKMNPQRSTVWXYZ";
    let mut raw = [0u8; 25];
    OsRng.fill_bytes(&mut raw);
    let chars: Vec<char> = raw.iter().map(|b| ALPHA[(*b & 31) as usize] as char).collect();
    chars.chunks(5).map(|c| c.iter().collect::<String>()).collect::<Vec<_>>().join("-")
}

/// Typing mistakes that do not matter: case, spaces, dashes, O/0 and I/L/1.
fn normalize_recovery(s: &str) -> String {
    s.chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .map(|c| match c.to_ascii_uppercase() {
            'O' => '0',
            'I' | 'L' => '1',
            c => c,
        })
        .collect()
}

fn check_password(pw: &str) -> Result<(), String> {
    if pw.chars().count() < 6 {
        return Err("Parola en az 6 karakter olmalı".to_string());
    }
    Ok(())
}

pub fn status(vault: &Path) -> LockStatus {
    LockStatus { configured: key_path(vault).exists(), unlocked: SESSION.lock().map(|s| s.is_some()).unwrap_or(false) }
}

pub fn is_unlocked() -> bool {
    SESSION.lock().map(|s| s.is_some()).unwrap_or(false)
}

/// First use: makes the data key, wraps it with the password and a new recovery key, unlocks.
pub fn setup(vault: &Path, password: &str) -> Result<String, String> {
    setup_with(vault, password, 65_536, 3, 1)
}

fn setup_with(vault: &Path, password: &str, m: u32, t: u32, p: u32) -> Result<String, String> {
    if key_path(vault).exists() {
        return Err("Ana parola zaten ayarlı".to_string());
    }
    check_password(password)?;
    let mut data_key = [0u8; 32];
    OsRng.fill_bytes(&mut data_key);
    let recovery = new_recovery_key();
    let kf = KeyFile { v: 1, m, t, p, pw: wrap(password, &data_key, m, t, p)?, rk: wrap(&normalize_recovery(&recovery), &data_key, m, t, p)? };
    write_key_file(vault, &kf)?;
    *SESSION.lock().map_err(|e| e.to_string())? = Some(data_key);
    Ok(recovery)
}

pub fn unlock(vault: &Path, password: &str) -> Result<(), String> {
    let kf = read_key_file(vault).ok_or("Ana parola ayarlanmamış")?;
    let key = unwrap_key(password, &kf.pw, &kf).ok_or("Parola yanlış")?;
    *SESSION.lock().map_err(|e| e.to_string())? = Some(key);
    Ok(())
}

/// Forgotten password: the recovery key opens the vault and sets a new password.
pub fn recover(vault: &Path, recovery: &str, new_password: &str) -> Result<(), String> {
    check_password(new_password)?;
    let mut kf = read_key_file(vault).ok_or("Ana parola ayarlanmamış")?;
    let key = unwrap_key(&normalize_recovery(recovery), &kf.rk, &kf).ok_or("Kurtarma anahtarı yanlış")?;
    kf.pw = wrap(new_password, &key, kf.m, kf.t, kf.p)?;
    write_key_file(vault, &kf)?;
    *SESSION.lock().map_err(|e| e.to_string())? = Some(key);
    Ok(())
}

pub fn change_password(vault: &Path, old: &str, new_password: &str) -> Result<(), String> {
    check_password(new_password)?;
    let mut kf = read_key_file(vault).ok_or("Ana parola ayarlanmamış")?;
    let key = unwrap_key(old, &kf.pw, &kf).ok_or("Mevcut parola yanlış")?;
    kf.pw = wrap(new_password, &key, kf.m, kf.t, kf.p)?;
    write_key_file(vault, &kf)
}

/// Forgets the key (locked notes need the password again) and removes opened copies of locked attachments.
pub fn lock_now() {
    if let Ok(mut s) = SESSION.lock() {
        if let Some(k) = s.as_mut() {
            k.fill(0);
        }
        *s = None;
    }
    clear_open_copies();
}

fn session_cipher() -> Result<XChaCha20Poly1305, String> {
    let s = SESSION.lock().map_err(|e| e.to_string())?;
    let key = s.as_ref().ok_or("Kilitli notlar kapalı: önce ana parolayla kilidi aç")?;
    Ok(XChaCha20Poly1305::new(Key::from_slice(key)))
}

pub fn encrypt_bytes(plain: &[u8]) -> Result<Vec<u8>, String> {
    let cipher = session_cipher()?;
    let nonce = XChaCha20Poly1305::generate_nonce(&mut OsRng);
    let ct = cipher.encrypt(&nonce, plain).map_err(|_| "Şifreleme başarısız".to_string())?;
    let mut out = Vec::with_capacity(nonce.len() + ct.len());
    out.extend_from_slice(&nonce);
    out.extend_from_slice(&ct);
    Ok(out)
}

pub fn decrypt_bytes(data: &[u8]) -> Result<Vec<u8>, String> {
    if data.len() < 24 {
        return Err("Şifreli veri bozuk".to_string());
    }
    let cipher = session_cipher()?;
    cipher.decrypt(XNonce::from_slice(&data[..24]), &data[24..]).map_err(|_| "Şifreli veri açılamadı (bozuk ya da başka bir anahtar)".to_string())
}

/* ---------------- attachment files ---------------- */

pub fn is_encrypted_file(bytes: &[u8]) -> bool {
    bytes.starts_with(FILE_MAGIC)
}

pub fn encrypt_file_bytes(plain: &[u8]) -> Result<Vec<u8>, String> {
    let mut out = FILE_MAGIC.to_vec();
    out.extend(encrypt_bytes(plain)?);
    Ok(out)
}

pub fn decrypt_file_bytes(bytes: &[u8]) -> Result<Vec<u8>, String> {
    if !is_encrypted_file(bytes) {
        return Ok(bytes.to_vec());
    }
    decrypt_bytes(&bytes[FILE_MAGIC.len()..])
}

fn open_dir() -> PathBuf {
    std::env::temp_dir().join("lernkern-acik")
}

/// A locked attachment opened in another program: a decrypted copy in the temp folder,
/// removed again when the notes are locked or the app starts.
pub fn open_copy(name: &str, bytes: &[u8]) -> Result<PathBuf, String> {
    let dir = open_dir();
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let p = dir.join(name);
    fs::write(&p, decrypt_file_bytes(bytes)?).map_err(|e| format!("Geçici kopya yazılamadı: {e}"))?;
    Ok(p)
}

pub fn clear_open_copies() {
    let _ = fs::remove_dir_all(open_dir());
}

/* ---------------- note files ---------------- */

/// What the plain header of a locked note says.
#[derive(Debug, Clone, PartialEq)]
pub struct LockedHeader {
    pub show_title: bool,
    /// attachment names the note uses (kept readable so storage cleanup never deletes them)
    pub files: Vec<String>,
}

pub fn parse_header(text: &str) -> Option<LockedHeader> {
    let line = text.lines().take(6).find(|l| l.trim_start().starts_with(HEADER_TAG))?;
    let show_title = line.contains("title=show");
    let files = line
        .split_once("files=")
        .map(|(_, rest)| rest.trim_end().trim_end_matches("-->").trim())
        .and_then(|j| serde_json::from_str::<Vec<String>>(j).ok())
        .unwrap_or_default();
    Some(LockedHeader { show_title, files })
}

pub fn is_locked_text(text: &str) -> bool {
    parse_header(text).is_some()
}

/// The title shown for a locked note without the password.
pub fn visible_title(plain_title: &str, show_title: bool) -> String {
    if show_title && !plain_title.trim().is_empty() {
        plain_title.trim().to_string()
    } else {
        HIDDEN_TITLE.to_string()
    }
}

/// The file a locked note is stored as: a title line (the real one or "Kilitli not"),
/// the header and the encrypted note.
pub fn seal_note(plain: &str, title: &str, show_title: bool, files: &[String]) -> Result<String, String> {
    let ct = encrypt_bytes(plain.as_bytes())?;
    let files_json = serde_json::to_string(files).unwrap_or_else(|_| "[]".into());
    // a title with "-->" or line breaks must not break the header
    let shown = visible_title(title, show_title).replace(['\n', '\r'], " ");
    Ok(format!(
        "# {shown}\n\n{HEADER_TAG} title={} files={} -->\n{PAYLOAD_TAG}{} -->\n",
        if show_title { "show" } else { "hide" },
        files_json.replace("--", "-\\u002d"),
        B64.encode(ct)
    ))
}

pub fn open_note(text: &str) -> Result<String, String> {
    let line = text.lines().find(|l| l.starts_with(PAYLOAD_TAG)).ok_or("Kilitli not bozuk: şifreli bölüm bulunamadı")?;
    let b64 = line[PAYLOAD_TAG.len()..].trim_end().trim_end_matches("-->").trim();
    let data = B64.decode(b64).map_err(|_| "Kilitli not bozuk".to_string())?;
    String::from_utf8(decrypt_bytes(&data)?).map_err(|_| "Kilitli not bozuk".to_string())
}

#[cfg(test)]
pub(crate) fn test_setup(vault: &Path, pw: &str) -> String {
    // light Argon2 settings so tests stay fast
    setup_with(vault, pw, 1024, 1, 1).unwrap()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// One test, since the session key is shared by the whole process.
    #[test]
    fn password_recovery_and_sealing() {
        let _guard = TEST_GUARD.lock().unwrap_or_else(|e| e.into_inner());
        let tmp = std::env::temp_dir().join(format!("lk-lock-{}", std::process::id()));
        let _ = fs::remove_dir_all(&tmp);
        fs::create_dir_all(&tmp).unwrap();
        assert!(!status(&tmp).configured);
        assert!(setup_with(&tmp, "kısa", 1024, 1, 1).is_err());
        let rk = test_setup(&tmp, "gizli-parola");
        assert_eq!(rk.len(), 29);
        assert!(status(&tmp).unlocked);

        let files = vec!["20261205_rapor.pdf".to_string()];
        let sealed = seal_note("# Gizli başlık\n\nBanka şifresi: 1234\n", "Gizli başlık", false, &files).unwrap();
        assert!(sealed.starts_with("# Kilitli not\n"));
        assert!(!sealed.contains("Banka"));
        assert!(!sealed.contains("Gizli başlık"));
        assert_eq!(parse_header(&sealed), Some(LockedHeader { show_title: false, files: files.clone() }));
        assert_eq!(open_note(&sealed).unwrap(), "# Gizli başlık\n\nBanka şifresi: 1234\n");
        let shown = seal_note("x", "Görünen", true, &[]).unwrap();
        assert!(shown.starts_with("# Görünen\n") && parse_header(&shown).unwrap().show_title);

        let enc = encrypt_file_bytes(b"%PDF-1.7 ...").unwrap();
        assert!(is_encrypted_file(&enc));
        assert_eq!(decrypt_file_bytes(&enc).unwrap(), b"%PDF-1.7 ...");

        // locked: nothing opens without the password
        lock_now();
        assert!(!status(&tmp).unlocked);
        assert!(open_note(&sealed).is_err());
        assert!(encrypt_bytes(b"x").is_err());
        assert_eq!(unlock(&tmp, "yanlış-parola").unwrap_err(), "Parola yanlış");
        unlock(&tmp, "gizli-parola").unwrap();
        assert!(open_note(&sealed).is_ok());

        // forgotten password: the recovery key (typed loosely) sets a new one
        lock_now();
        assert!(recover(&tmp, "AAAAA-AAAAA-AAAAA-AAAAA-AAAAA", "yeni-parola").is_err());
        recover(&tmp, &rk.to_lowercase().replace('-', " "), "yeni-parola").unwrap();
        assert!(open_note(&sealed).is_ok());
        lock_now();
        assert!(unlock(&tmp, "gizli-parola").is_err());
        unlock(&tmp, "yeni-parola").unwrap();
        change_password(&tmp, "yeni-parola", "üçüncü-parola").unwrap();
        lock_now();
        unlock(&tmp, "üçüncü-parola").unwrap();
        let _ = fs::remove_dir_all(&tmp);
    }
}
