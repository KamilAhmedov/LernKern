//! The search behind Ctrl+K. It forgives what people get wrong when they type:
//! - letters with marks: "calisma" finds "Çalışma", "muller" finds "Müller", "uber" finds "über";
//! - upper and lower case, the Turkish way too ("istanbul" finds "İSTANBUL");
//! - word order and words in between: "plan hafta" finds "Haftalık Çalışma Planı";
//! - the start of a word: "haft" finds "haftalık";
//! - small typos: "haftlik", "hatfalık", "protokol" for "Protokolle" (one wrong, missing,
//!   extra or swapped letter in words of 4 to 6 letters, two in longer words; in the note's text,
//!   where many short words look alike, only words of 6 letters or more may have a typo).
//!
//! Every word of the query must be found somewhere in the note (title, tags, folder or text).
//! Notes are ranked: a match in the title counts most, then tags, folder and text; an exact word
//! more than a word start, and that more than a typo.
//! src/smartSearch.ts holds the same rules for the browser demo: change both together.

use std::collections::HashSet;

/// Lower case without letter marks, for comparing: "Çalışma" -> "calisma", "Straße" -> "strasse".
pub fn norm(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for c in text.chars() {
        for l in c.to_lowercase() {
            match l {
                '\u{300}'..='\u{36f}' => {} // combining marks ("i̇" from "İ")
                'ı' | 'ì' | 'í' | 'î' | 'ï' => out.push('i'),
                'ç' | 'ć' | 'č' => out.push('c'),
                'ğ' => out.push('g'),
                'ş' | 'ś' | 'š' => out.push('s'),
                'ö' | 'ò' | 'ó' | 'ô' | 'õ' | 'ø' => out.push('o'),
                'ü' | 'ù' | 'ú' | 'û' => out.push('u'),
                'ä' | 'à' | 'á' | 'â' | 'ã' | 'å' => out.push('a'),
                'ə' | 'è' | 'é' | 'ê' | 'ë' => out.push('e'),
                'ñ' => out.push('n'),
                'ž' | 'ź' | 'ż' => out.push('z'),
                'ß' => out.push_str("ss"),
                _ => out.push(l),
            }
        }
    }
    out
}

/// The words of a text (runs of letters and digits), compared form.
pub fn words(text: &str) -> Vec<String> {
    norm(text)
        .split(|c: char| !c.is_alphanumeric())
        .filter(|w| !w.is_empty())
        .map(str::to_string)
        .collect()
}

/// The text a person reads in a note, line by line: markup, link brackets and block settings
/// (colors, designs, picture data) left out, but the words inside blocks (a kanban card, a chart
/// label, a callout title) kept.
pub fn readable_text(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len() / 2);
    for line in raw.lines() {
        let l = readable_line(line);
        if !l.is_empty() {
            out.push_str(&l);
            out.push('\n');
        }
    }
    out
}

fn decode_entities(s: &str) -> String {
    s.replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&apos;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&nbsp;", " ")
        .replace("&amp;", "&")
}

/// A block setting value that is written text, not a setting: "bento", "true", "#1e7356", "70",
/// a link or picture data are settings.
fn is_text_value(v: &str) -> bool {
    let v = v.trim();
    if v.is_empty() || v.starts_with("http") || v.starts_with("data:") || v.len() > 2000 {
        return false;
    }
    let setting = v.chars().all(|c| {
        c.is_ascii_lowercase() || c.is_ascii_digit() || matches!(c, '-' | '_' | '.' | '#' | '%')
    });
    // a link or file path ("attachment://bild.png", "Ekler/plan.pdf")
    let path = !v.contains(char::is_whitespace) && (v.contains("://") || v.contains('/'));
    !setting && !path
}

fn json_strings(v: &serde_json::Value, out: &mut Vec<String>) {
    match v {
        serde_json::Value::String(s) if is_text_value(s) => out.push(s.trim().to_string()),
        serde_json::Value::Array(a) => a.iter().for_each(|x| json_strings(x, out)),
        serde_json::Value::Object(o) => o.values().for_each(|x| json_strings(x, out)),
        _ => {}
    }
}

fn readable_line(line: &str) -> String {
    let mut text = String::new();
    let mut values: Vec<String> = Vec::new();
    let mut rest = line;
    while let Some(start) = rest.find('<') {
        text.push_str(&rest[..start]);
        let tag = &rest[start..];
        // a "<" that opens no tag ("a < b") is text
        let opens = tag[1..].chars().next().is_some_and(|c| c.is_ascii_alphabetic() || c == '/' || c == '!');
        let end = if opens { find_tag_end(tag) } else { None };
        let Some(end) = end else {
            text.push('<');
            rest = &tag[1..];
            continue;
        };
        attribute_values(&tag[..end], &mut values);
        text.push(' ');
        rest = &tag[end + 1..];
    }
    text.push_str(rest);
    let text = decode_entities(&text)
        .replace("[[", "")
        .replace("]]", "")
        .replace("**", "")
        .replace("__", "")
        .replace('`', "");
    let mut t = text.trim();
    for p in ["- [ ] ", "- [x] ", "- [X] ", "- ", "* ", "> "] {
        if let Some(r) = t.strip_prefix(p) {
            t = r;
            break;
        }
    }
    let t = strip_md_links(t.trim_start_matches('#').trim());
    let t = t.trim();
    let mut parts: Vec<String> = Vec::new();
    if !t.is_empty() {
        parts.push(t.split_whitespace().collect::<Vec<_>>().join(" "));
    }
    parts.extend(values);
    parts.join(" · ")
}

/// "![a picture](attachment://x.png)" and "[a link](https://…)" as their words only.
fn strip_md_links(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while let Some(i) = rest.find("](") {
        let Some(close) = rest[i + 2..].find(')') else { break };
        out.push_str(&rest[..i]);
        rest = &rest[i + 2 + close + 1..];
    }
    out.push_str(rest);
    out.replace("![", "").replace('[', "")
}

/// Where a tag that starts at 0 ends (its ">"), skipping ">" inside quoted values.
fn find_tag_end(tag: &str) -> Option<usize> {
    let mut quote: Option<char> = None;
    for (i, c) in tag.char_indices() {
        match (quote, c) {
            (None, '"' | '\'') => quote = Some(c),
            (Some(q), _) if c == q => quote = None,
            (None, '>') => return Some(i),
            _ => {}
        }
    }
    None
}

fn attribute_values(tag: &str, out: &mut Vec<String>) {
    let mut rest = tag;
    while let Some(eq) = rest.find('=') {
        let after = &rest[eq + 1..];
        let Some(q) = after.chars().next().filter(|c| *c == '"' || *c == '\'') else {
            rest = after;
            continue;
        };
        let body = &after[1..];
        let Some(close) = body.find(q) else { break };
        let value = decode_entities(&body[..close]);
        let v = value.trim();
        if v.starts_with('[') || v.starts_with('{') {
            if let Ok(json) = serde_json::from_str::<serde_json::Value>(v) {
                json_strings(&json, out);
            }
        } else if is_text_value(v) {
            out.push(v.to_string());
        }
        rest = &body[close + 1..];
    }
}

/// How many typos a query word may have in a title, tag or folder name: none up to 3 letters,
/// one up to 6, then two. In the text (many more words) only from 6 letters: one, from 8 two.
fn typos_allowed(len: usize, in_text: bool) -> usize {
    match (len, in_text) {
        (0..=3, _) | (4..=5, true) => 0,
        (4..=7, _) => 1,
        _ => 2,
    }
}

/// Edits (a wrong, missing or extra letter, or two letters swapped) from `a` to `b`;
/// anything above `max` gives `max + 1`.
fn edits(a: &[char], b: &[char], max: usize) -> usize {
    if a.len().abs_diff(b.len()) > max {
        return max + 1;
    }
    let (n, m) = (a.len(), b.len());
    let mut prev2 = vec![0usize; m + 1];
    let mut prev: Vec<usize> = (0..=m).collect();
    let mut cur = vec![0usize; m + 1];
    for i in 1..=n {
        cur[0] = i;
        let mut row_min = cur[0];
        for j in 1..=m {
            let cost = usize::from(a[i - 1] != b[j - 1]);
            let mut v = (prev[j] + 1).min(cur[j - 1] + 1).min(prev[j - 1] + cost);
            if i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1] {
                v = v.min(prev2[j - 2] + 1);
            }
            cur[j] = v;
            row_min = row_min.min(v);
        }
        if row_min > max {
            return max + 1;
        }
        std::mem::swap(&mut prev2, &mut prev);
        std::mem::swap(&mut prev, &mut cur);
    }
    prev[m].min(max + 1)
}

/// How well a query word matches one word of the note: 1 the same word, 0.85 its start,
/// 0.6 inside it, less with typos, 0 not at all.
fn word_match(term: &str, tc: &[char], word: &str, k: usize) -> f64 {
    if word == term {
        return 1.0;
    }
    if word.starts_with(term) {
        return if tc.len() >= 2 { 0.85 } else { 0.5 };
    }
    if tc.len() >= 3 && word.contains(term) {
        return 0.6;
    }
    if k == 0 {
        return 0.0;
    }
    let wc: Vec<char> = word.chars().collect();
    let whole = edits(tc, &wc, k);
    if whole <= k {
        return 0.8 - 0.15 * whole as f64;
    }
    // the start of a longer word, typed with a typo ("haftlik" for "haftalik...")
    let mut best = k + 1;
    // (as long as the query word or one longer: "pan" is not "plan" with a typo)
    for len in tc.len()..=tc.len() + 1 {
        if len < wc.len() {
            best = best.min(edits(tc, &wc[..len], k));
        }
    }
    if best <= k {
        return 0.65 - 0.15 * best as f64;
    }
    0.0
}

/// A note's text made ready for searching once (kept while the note does not change).
pub struct Prepared {
    /// readable_text of the note
    pub readable: String,
    /// its different words, compared form
    pub words: Vec<String>,
    /// all its words in order, compared form, one space between: finds a phrase
    pub joined: String,
}

impl Prepared {
    pub fn new(raw_text: &str) -> Prepared {
        let readable = readable_text(raw_text);
        let all = words(&readable);
        let joined = all.join(" ");
        let mut seen = HashSet::new();
        let words = all.into_iter().filter(|w| seen.insert(w.clone())).collect();
        Prepared { readable, words, joined }
    }
}

/// The note's parts a search looks at.
pub struct Doc<'a> {
    pub title: &'a str,
    pub tags: &'a [String],
    pub folder: &'a str,
    pub text: &'a Prepared,
}

pub struct Found {
    pub score: f64,
    /// the note's words that matched (compared form), to mark them in the list
    pub words: Vec<String>,
}

pub struct Query {
    terms: Vec<(String, Vec<char>)>,
    phrase: String,
    /// the query with its signs ("c#", "c++"), when it has any
    raw: Option<String>,
}

impl Query {
    pub fn new(q: &str) -> Query {
        let mut seen = HashSet::new();
        let list = words(q);
        let phrase = list.join(" ");
        let terms = list
            .into_iter()
            .filter(|w| seen.insert(w.clone()))
            .map(|w| {
                let c = w.chars().collect();
                (w, c)
            })
            .collect();
        let raw = norm(q.trim());
        let raw = (raw.split_whitespace().collect::<Vec<_>>().join(" ") != phrase).then_some(raw);
        Query { terms, phrase, raw }
    }

    pub fn is_empty(&self) -> bool {
        self.terms.is_empty()
    }

    /// The note's score and matched words, or None when a word of the query is not in it.
    pub fn find(&self, doc: &Doc) -> Option<Found> {
        let title_words = words(doc.title);
        let tag_words: Vec<String> = doc.tags.iter().flat_map(|t| words(t)).collect();
        let folder_words = words(&doc.folder.replace('_', " "));

        let mut score = 0.0;
        let mut matched: HashSet<String> = HashSet::new();
        for (term, tc) in &self.terms {
            let mut best = 0.0f64;
            let mut field = |weight: f64, list: &[String]| {
                let in_text = weight < 1.5;
                // one letter ("c" of "C#") is a whole word in the text, else it starts half the words
                if in_text && tc.len() == 1 {
                    if list.iter().any(|w| w == term) {
                        best = best.max(weight);
                        matched.insert(term.clone());
                    }
                    return;
                }
                let k = typos_allowed(tc.len(), in_text);
                for w in list {
                    let m = word_match(term, tc, w, k);
                    if m > 0.0 {
                        best = best.max(m * weight);
                        matched.insert(w.clone());
                    }
                }
            };
            field(4.0, &title_words);
            field(3.0, &tag_words);
            field(1.5, &folder_words);
            field(1.0, &doc.text.words);
            if best == 0.0 {
                return None;
            }
            score += best;
        }

        // the whole query as written
        let title_norm = title_words.join(" ");
        if !self.phrase.is_empty() {
            if title_norm == self.phrase {
                score += 10.0;
            } else if title_norm.starts_with(&self.phrase) {
                score += 5.0;
            } else if title_norm.contains(&self.phrase) {
                score += 3.0;
            } else if self.terms.len() > 1 && doc.text.joined.contains(&self.phrase) {
                score += 2.0;
            }
        }
        // "c#" written so: before "c" alone
        if let Some(raw) = &self.raw {
            if norm(doc.title).contains(raw.as_str()) {
                score += 6.0;
            } else if norm(&doc.text.readable).contains(raw.as_str()) {
                score += 3.0;
            }
        }

        let mut words: Vec<String> = matched.into_iter().collect();
        words.sort_by_key(|w| std::cmp::Reverse(w.len()));
        words.truncate(40);
        Some(Found { score, words })
    }
}

/// About 150 characters of the text line with the most matched words, around the first of them.
pub fn snippet_for(text: &str, matched: &[String]) -> Option<String> {
    let matched: HashSet<&str> = matched.iter().map(String::as_str).collect();
    let mut best: Option<(usize, &str)> = None;
    for line in text.lines() {
        let n = words(line).iter().filter(|w| matched.contains(w.as_str())).count();
        if n > 0 && best.is_none_or(|(b, _)| n > b) {
            best = Some((n, line));
        }
    }
    let (_, line) = best?;
    let chars: Vec<char> = line.chars().collect();
    if chars.len() <= 150 {
        return Some(line.to_string());
    }
    // where the first matched word starts
    let mut first = 0;
    let mut i = 0;
    while i < chars.len() {
        if chars[i].is_alphanumeric() {
            let s = i;
            while i < chars.len() && chars[i].is_alphanumeric() {
                i += 1;
            }
            let w: String = chars[s..i].iter().collect();
            if matched.contains(norm(&w).as_str()) {
                first = s;
                break;
            }
        } else {
            i += 1;
        }
    }
    let mut from = first.saturating_sub(40);
    while from > 0 && !chars[from - 1].is_whitespace() {
        from -= 1;
    }
    let mut to = (from + 150).min(chars.len());
    while to < chars.len() && !chars[to].is_whitespace() && to - from < 170 {
        to += 1;
    }
    let mut s: String = chars[from..to].iter().collect();
    if from > 0 {
        s = format!("…{}", s.trim_start());
    }
    if to < chars.len() {
        s = format!("{}…", s.trim_end());
    }
    Some(s)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn find(q: &str, title: &str, text: &str) -> Option<Found> {
        let p = Prepared::new(text);
        Query::new(q).find(&Doc { title, tags: &[], folder: "", text: &p })
    }

    #[test]
    fn letters_with_marks_and_case_do_not_matter() {
        assert_eq!(norm("Çalışma İSTANBUL Straße Müller Əmək"), "calisma istanbul strasse muller emek");
        assert!(find("calisma", "Haftalık Çalışma Planı", "").is_some());
        assert!(find("uber", "Notiz", "Alles über Netze").is_some());
    }

    #[test]
    fn typos_word_starts_and_word_order_are_forgiven() {
        let (t, x) = ("Haftalık Çalışma Planı", "Ağ protokolleri ve OSI modeli");
        for q in ["haftlik", "hatfalık", "haft", "plan hafta", "protokol", "protokoler", "calşma"] {
            assert!(find(q, t, x).is_some(), "{q}");
        }
        // short words need to be right, and every word must be there
        assert!(find("pln", t, x).is_none());
        assert!(find("plan banane", t, x).is_none());
        assert!(find("xyzw", t, x).is_none());
        // a typo is not a shorter word: "plan" does not find "Panosu"
        assert!(find("plan", "Ausbildung Panosu", "").is_none());
    }

    #[test]
    fn one_letter_and_signs() {
        // "c#": the "c" must be a word of its own in the text, not the start of "calisma"
        assert!(find("c#", "Notlar", "Çalışma ve ceviz").is_none());
        let sharp = find("c#", "Notlar", "Ich lerne C# und Java").unwrap();
        let plain = find("c#", "Notlar", "Note C und D").unwrap();
        assert!(sharp.score > plain.score);
        // in a title a single letter may start a word
        assert!(find("k", "Kutup Ayısı", "").is_some());
    }

    #[test]
    fn the_title_counts_more_than_the_text() {
        let a = find("osi", "OSI Modeli", "yedi katman").unwrap();
        let b = find("osi", "Ağ Temelleri", "OSI modeli burada").unwrap();
        assert!(a.score > b.score);
        let exact = find("plan", "Plan", "").unwrap();
        let typo = find("plan", "Plna", "").map(|f| f.score).unwrap_or(0.0);
        assert!(exact.score > typo);
    }

    #[test]
    fn block_words_are_found_but_block_settings_are_not() {
        let raw = r##"<div data-kanban="true" data-variant="bento" data-color="#2f49d1" data-items="[{&quot;title&quot;:&quot;Bürgeramt Termin&quot;,&quot;state&quot;:&quot;done&quot;}]"></div>
- [ ] **Krankenkasse** anrufen [[Plan]] ![Karte](attachment://karte.png) [Amt](https://amt.de)
- [ ] [[Haftalık Plan]] ansehen
<img src="data:image/png;base64,AAAA" alt="x"><img src="attachment://lk-bild.svg">"##;
        let t = readable_text(raw);
        assert!(t.contains("Bürgeramt Termin"), "{t}");
        assert!(t.contains("Krankenkasse anrufen Plan Karte Amt"), "{t}");
        assert!(!t.contains("attachment") && !t.contains("https"), "{t}");
        assert!(t.contains("\nHaftalık Plan ansehen\n"), "{t}");
        assert!(!t.contains("bento") && !t.contains("2f49d1") && !t.contains("base64"), "{t}");
        let f = find("burgeramt", "Umzug", raw).unwrap();
        assert!(f.words.contains(&"burgeramt".to_string()));
        assert_eq!(snippet_for(&t, &f.words).as_deref(), Some("Bürgeramt Termin"));
    }

    #[test]
    fn a_long_line_is_cut_around_the_match() {
        let line = format!("{} Anmeldung beim Amt {}", "vorher ".repeat(30), "nachher ".repeat(30));
        let f = find("anmeldung", "X", &line).unwrap();
        let s = snippet_for(&line, &f.words).unwrap();
        assert!(s.starts_with('…') && s.ends_with('…') && s.contains("Anmeldung"), "{s}");
        assert!(s.chars().count() <= 175, "{s}");
    }

    /// 2000 notes of about 400 words: a search stays well under a tenth of a second (release build).
    #[test]
    #[ignore]
    fn speed_of_a_big_vault() {
        let ws: Vec<&str> = "haftalık çalışma planı protokol netzwerk ausbildung prüfung termin bürgeramt anmeldung kira sözleşme okul ders sınav matematik fizik kimya almanca kelime fiil".split(' ').collect();
        let docs: Vec<Prepared> = (0..2000)
            .map(|n| Prepared::new(&(0..300 + n % 200).map(|i| ws[(i * 7919 + n) % ws.len()]).collect::<Vec<_>>().join(" ")))
            .collect();
        let tags = vec!["#okul".to_string()];
        let titles: Vec<String> = (0..2000).map(|i| format!("Not {i}")).collect();
        for q in ["haftlik plan", "c#", "a", "prüfng termn", "planı haftalık çalışma protokol netzwerk"] {
            let t = std::time::Instant::now();
            let query = Query::new(q);
            let n = docs
                .iter()
                .zip(&titles)
                .filter(|(d, title)| query.find(&Doc { title, tags: &tags, folder: "Okul", text: d }).is_some())
                .count();
            println!("{q:?} hits {n} {:?}", t.elapsed());
        }
    }
}
