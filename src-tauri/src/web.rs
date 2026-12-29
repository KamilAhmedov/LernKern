//! Small HTTPS GET for the "Dizi & Film Rafı" block: search suggestions and posters.
//! Only a few known hosts are allowed (redirects included), so a page cannot use it
//! to reach anything else. Answers are size-limited; images come back as data URLs.
use base64::Engine;
use std::io::Read;
use std::time::Duration;

const MAX_BYTES: u64 = 12 * 1024 * 1024;
const MAX_REDIRECTS: usize = 3;
const HOSTS: &[&str] = &[
    "v3.sg.media-imdb.com",
    "m.media-amazon.com",
    "api.tvmaze.com",
    "static.tvmaze.com",
    // weather block: forecast and place search (Open-Meteo, no key)
    "api.open-meteo.com",
    "geocoding-api.open-meteo.com",
];

/// Host of an https:// address, or None for anything else (http, user info, ports).
fn https_host(url: &str) -> Option<String> {
    let rest = url.strip_prefix("https://")?;
    let host = rest.split(['/', '?', '#']).next().unwrap_or("");
    if host.is_empty() || host.contains('@') || host.contains(':') {
        return None;
    }
    Some(host.to_ascii_lowercase())
}

pub fn allowed(url: &str) -> bool {
    https_host(url).is_some_and(|h| HOSTS.contains(&h.as_str()))
}

/// Picture type from the first bytes, for servers that send no or a wrong content type.
fn sniff_image(b: &[u8]) -> Option<&'static str> {
    if b.starts_with(&[0xFF, 0xD8, 0xFF]) {
        Some("image/jpeg")
    } else if b.starts_with(&[0x89, b'P', b'N', b'G']) {
        Some("image/png")
    } else if b.len() > 12 && &b[0..4] == b"RIFF" && &b[8..12] == b"WEBP" {
        Some("image/webp")
    } else if b.starts_with(b"GIF8") {
        Some("image/gif")
    } else {
        None
    }
}

/// GET `url`; text as is, or (binary) an image as a data URL.
pub fn get(url: &str, binary: bool) -> Result<String, String> {
    let agent = ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_secs(8))
        .timeout(Duration::from_secs(25))
        .redirects(0)
        .user_agent("LernKern")
        .build();
    let mut current = url.to_string();
    let mut hops = 0;
    let resp = loop {
        if !allowed(&current) {
            return Err("Bu adrese bağlanılamaz".into());
        }
        let r = match agent.get(&current).call() {
            Ok(r) => r,
            Err(ureq::Error::Status(code, _)) => return Err(format!("Sunucu yanıtı: {code}")),
            Err(e) => return Err(format!("İnternete ulaşılamadı: {e}")),
        };
        if (300..400).contains(&r.status()) {
            hops += 1;
            let next = r.header("location").unwrap_or("").to_string();
            if hops > MAX_REDIRECTS || next.is_empty() {
                return Err("Çok fazla yönlendirme".into());
            }
            // relative redirects stay on the same host
            current = if next.starts_with('/') {
                format!("https://{}{}", https_host(&current).unwrap_or_default(), next)
            } else {
                next
            };
            continue;
        }
        break r;
    };
    let ctype = resp.content_type().to_ascii_lowercase();
    let mut buf = Vec::new();
    resp.into_reader()
        .take(MAX_BYTES + 1)
        .read_to_end(&mut buf)
        .map_err(|e| format!("Yanıt okunamadı: {e}"))?;
    if buf.len() as u64 > MAX_BYTES {
        return Err("Yanıt çok büyük".into());
    }
    if binary {
        let mime = sniff_image(&buf)
            .map(str::to_string)
            .or_else(|| ctype.starts_with("image/").then(|| ctype.clone()))
            .ok_or("Resim değil")?;
        Ok(format!(
            "data:{};base64,{}",
            mime,
            base64::engine::general_purpose::STANDARD.encode(&buf)
        ))
    } else {
        String::from_utf8(buf).map_err(|_| "Yanıt okunamadı".to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_known_https_hosts_are_allowed() {
        assert!(allowed("https://v3.sg.media-imdb.com/suggestion/x/dark.json"));
        assert!(allowed("https://m.media-amazon.com/images/M/x._V1_QL80_UX400_.jpg"));
        assert!(allowed("https://API.tvmaze.com/lookup/shows?imdb=tt5753856"));
        assert!(!allowed("http://api.tvmaze.com/shows/1"));
        assert!(allowed("https://api.open-meteo.com/v1/forecast?latitude=41&longitude=29"));
        assert!(allowed("https://geocoding-api.open-meteo.com/v1/search?name=izmir"));
        assert!(!allowed("https://open-meteo.com.evil.com/"));
        assert!(!allowed("https://example.com/"));
        assert!(!allowed("https://api.tvmaze.com.evil.com/"));
        assert!(!allowed("https://user@api.tvmaze.com/"));
        assert!(!allowed("https://api.tvmaze.com:8443/"));
        assert!(!allowed("file:///C:/Windows/win.ini"));
        assert!(!allowed("https://localhost/"));
    }

    #[test]
    fn pictures_are_recognised_by_their_bytes() {
        assert_eq!(sniff_image(&[0xFF, 0xD8, 0xFF, 0xE0]), Some("image/jpeg"));
        assert_eq!(sniff_image(b"\x89PNG\r\n"), Some("image/png"));
        assert_eq!(sniff_image(b"RIFF\0\0\0\0WEBPVP8 "), Some("image/webp"));
        assert_eq!(sniff_image(b"<html>"), None);
    }

    /// Real network: `cargo test web -- --ignored`
    #[test]
    #[ignore]
    fn fetches_search_and_poster() {
        let t = get("https://v3.sg.media-imdb.com/suggestion/x/inception.json", false).unwrap();
        assert!(t.contains("tt1375666"));
        let show = get("https://api.tvmaze.com/lookup/shows?imdb=tt5753856", false).unwrap();
        assert!(show.contains("\"genres\""));
        let img = get("https://m.media-amazon.com/images/M/MV5BMjAxMzY3NjcxNF5BMl5BanBnXkFtZTcwNTI5OTM0Mw@@._V1_QL80_UX400_.jpg", true).unwrap();
        assert!(img.starts_with("data:image/jpeg;base64,"));
        assert!(get("https://example.com/", false).is_err());
    }
}
