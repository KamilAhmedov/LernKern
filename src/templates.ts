/* Smart note templates (v0.12): every template builds a real page with headings and visual blocks
   that only need filling in; dates, week numbers and titles are filled from today. */
import { icons } from "./icons";

/* ---------- markup helpers (attributes escaped the way the editor writes them) ---------- */
const esc = (s: string) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const blk = (marker: string, attrs: Record<string, unknown>) =>
  `<div ${marker}="true"${Object.entries(attrs)
    .map(([k, v]) => ` data-${k}="${esc(typeof v === "string" ? v : JSON.stringify(v))}"`)
    .join("")}></div>`;
const callout = (variant: string, style: string, body: string) => `<div data-callout="${variant}" data-style="${style}" data-color="">\n\n${body}\n\n</div>`;
const toggle = (summary: string, body: string) => `<div data-toggle-card="true" data-summary="${esc(summary)}" data-style="card" data-color="">\n\n${body}\n\n</div>`;
const cols = (...c: string[]) => `<div data-columns="${c.length}">\n\n${c.map((x) => `<div data-column="true">\n\n${x}\n\n</div>`).join("\n\n")}\n\n</div>`;
/* an empty task needs a non-breaking space, otherwise markdown reads "- [ ]" as plain text */
const tasks = (...items: string[]) => items.map((t) => `- [ ] ${t || NBSP}`).join("\n");
const NBSP = String.fromCharCode(0xa0);
const bullets = (...items: string[]) => items.map((t) => `- ${t}`).join("\n");
const table = (head: string[], rows: string[][]) =>
  [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n");
const progress = (label: string, value: number, color: string, variant = "gradient", current = "", target = "") =>
  `<div data-progress-bar="true" data-label="${esc(label)}" data-value="${value}" data-color="${color}" data-variant="${variant}" data-current="${esc(current)}" data-target="${esc(target)}"></div>`;

/* v0.13 everyday blocks (lifeBlocks.ts) */
const checklist = (title: string, groups: Array<[string, string[]]>, color: string, variant = "card") =>
  blk("data-checklist", { title, color, variant, hide: "false", groups: groups.map(([n, items]) => ({ n, items: (items.length ? items : [""]).map((t) => ({ t, d: false })) })) });
const contacts = (title: string, people: Array<{ n?: string; r?: string; p?: string; e?: string; a?: string; h?: string; x?: string }>, color: string, variant = "card") =>
  blk("data-contact", { title, color, variant, items: people.map((p) => ({ n: p.n || "", r: p.r || "", p: p.p || "", e: p.e || "", a: p.a || "", h: p.h || "", x: p.x || "" })) });
const expenses = (title: string, budget: string, color: string, variant = "table", items: Array<{ d: string; t: string; c: string; a: string }> = []) =>
  blk("data-expenses", { title, budget, cur: "€", color, variant, items });
const counters = (title: string, items: Array<[string, number, number]>, color: string, variant = "dots") =>
  blk("data-counter", { title, color, variant, items: items.map(([l, g, s]) => ({ l, n: 0, g, s })) });
const schedule = (title: string, slots: Array<[string, string, string, string]>, color: string, variant = "timeline") =>
  blk("data-schedule", { title, color, variant, items: slots.map(([s, e, t, c]) => ({ s, e, t, c, d: false })) });
const mood = (variant = "card", color = "#e255a1", title = "Bugün nasılım?") =>
  blk("data-mood", { title, "mood-v": "0", energy: "0", sleep: "", grat: ["", "", ""], note: "", color, variant });
const conjugation = (verb: string, meaning: string, tenses: string[], note: string, color: string) =>
  blk("data-conjugation", { verb, meaning, tenses: tenses.map((n) => ({ n, f: ["", "", "", "", "", ""] })), note, color, variant: "table", quiz: "false" });

const C = { blue: "#2383e2", green: "#0f7b6c", orange: "#d9730d", purple: "#9065b0", red: "#e03e3e", yellow: "#dfab01", teal: "#0b6e99", pink: "#e255a1", gray: "#9b9a97" };
const emptyWeek = (tags: string[] = []) => Array.from({ length: 7 }, (_, i) => ({ tag: tags[i] || "", items: [] as unknown[] }));

/* ---------- date context ---------- */
const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const DAYS = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
const pad = (n: number) => String(n).padStart(2, "0");
export interface TplCtx {
  title: string;
  now: Date;
  /** yyyy-mm-dd, n days from today */
  iso: (days?: number) => string;
  /** "5 Aralık 2026" */
  long: (days?: number) => string;
  week: number;
  monthName: string;
  year: number;
}
function isoWeek(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - y0.getTime()) / 86_400_000 + 1) / 7);
}
export function makeCtx(title: string, now = new Date()): TplCtx {
  const at = (days = 0) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  return {
    title,
    now,
    iso: (days = 0) => { const d = at(days); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; },
    long: (days = 0) => { const d = at(days); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; },
    week: isoWeek(now),
    monthName: MONTHS[now.getMonth()],
    year: now.getFullYear(),
  };
}

/* ---------- the library ---------- */
export type TplCategory = "almanca" | "ausbildung" | "gunluk" | "planlama" | "kisisel";
export const TPL_CATEGORIES: Array<[TplCategory | "all", string]> = [
  ["all", "Tümü"],
  ["almanca", "Almanca"],
  ["ausbildung", "Ausbildung & okul"],
  ["gunluk", "Günlük hayat"],
  ["planlama", "Planlama"],
  ["kisisel", "Kişisel"],
];
export interface NoteTemplate {
  id: string;
  name: string;
  desc: string;
  category: TplCategory | "base";
  icon: keyof typeof icons;
  color: string;
  /** suggested folder (created when missing) */
  folder?: string;
  /** words in a title that point to this template */
  keywords: string[];
  /** title suggested when the field is left empty */
  title: (c: TplCtx) => string;
  /** what the page contains, shown on the card */
  parts: string[];
  /** page design: cover and background pattern */
  design?: { cover?: string; pattern?: string };
  tags: string;
  body: (c: TplCtx) => string;
}

export const TEMPLATES: NoteTemplate[] = [
  {
    id: "empty",
    name: "Boş sayfa",
    desc: "Sadece başlık. Kendi düzenini kur.",
    category: "base",
    icon: "file",
    color: C.gray,
    keywords: [],
    title: () => "Yeni not",
    parts: [],
    tags: "",
    body: () => "",
  },

  /* ================= ALMANCA ================= */
  {
    id: "de-grammar",
    name: "Dilbilgisi konusu",
    desc: "Kural, karşılaştırma, çekim tablosu, istisnalar ve kendini test kartları.",
    category: "almanca",
    icon: "book",
    color: C.blue,
    folder: "Almanca",
    keywords: ["grammatik", "dilbilgisi", "akkusativ", "dativ", "genitiv", "perfekt", "präteritum", "konjunktiv", "passiv", "relativ", "nebensatz", "adjektiv", "artikel", "präposition", "modalverb"],
    title: () => "Dilbilgisi: Konu adı",
    parts: ["Kural kutusu", "Karşılaştırma", "Çekim tablosu", "İstisnalar", "Test kartları"],
    design: { cover: "sapphire" },
    tags: "#almanca #grammatik",
    body: () => `${callout("info", "card", "**Kural:** Kuralı tek cümleyle buraya yaz.\n\n**Ne zaman kullanılır?** Soru kelimesi / tetikleyici (ör. *wohin? → Akkusativ*).")}

## Karşılaştırma

${blk("data-compare-block", { lt: "Kullanım A", rt: "Kullanım B", lc: C.blue, rc: C.orange, variant: "split", li: ["Ne zaman?", "Örnek cümle"], ri: ["Ne zaman?", "Örnek cümle"] })}

## Tablo

${table(["", "Maskulin", "Feminin", "Neutrum", "Plural"], [["Nominativ", "", "", "", ""], ["Akkusativ", "", "", "", ""], ["Dativ", "", "", "", ""], ["Genitiv", "", "", "", ""]])}

## Örnek cümleler

${bullets("", "", "")}

${toggle("İstisnalar ve tuzaklar (aç / kapa)", bullets("", ""))}

## Kendini test et

${blk("data-flashcards", { title: "Bu konu için sorular", color: C.blue, variant: "flip", index: "0", deck: [{ q: "Soru", a: "Cevap" }, { q: "Boşluğu doldur: Ich gebe ___ Mann das Buch.", a: "dem" }] })}

${progress("Bu konuya hâkimiyetim", 0, C.blue, "segmented")}

İlgili konular: `,
  },
  {
    id: "de-phrases",
    name: "Kalıp bankası (Redemittel)",
    desc: "Duruma göre hazır cümleler: telefon, resmi daire, iş yeri. Quiz moduyla tekrar.",
    category: "almanca",
    icon: "quote",
    color: C.purple,
    folder: "Almanca",
    keywords: ["redemittel", "kalıp", "kalıplar", "cümle", "ifade", "telefon"],
    title: () => "Redemittel: Durum",
    parts: ["Durum kartları", "Kalıp listesi (quiz)", "Örnek diyalog", "Notlar"],
    design: { cover: "lavender" },
    tags: "#almanca #redemittel",
    body: () => `${blk("data-cards", { variant: "soft", items: [
      { icon: "target", title: "Durum", text: "Bu kalıpları nerede kullanacağım?", color: C.purple },
      { icon: "star", title: "Ton", text: "Resmi (Sie) mi, samimi (du) mu?", color: C.blue },
      { icon: "check", title: "Hedef", text: "Bu hafta en az 3 tanesini gerçekten kullan.", color: C.green },
    ] })}

## Kalıplar

${blk("data-vocab", { title: "Kalıplar", variant: "table", quiz: "false", words: [
  { art: "", w: "Ich rufe wegen … an.", m: "… nedeniyle arıyorum.", ex: "Ich rufe wegen meines Termins an." },
  { art: "", w: "Könnten Sie das bitte wiederholen?", m: "Tekrar eder misiniz?", ex: "" },
  { art: "", w: "", m: "", ex: "" },
] })}

## Örnek diyalog

> **A:**
> **B:**

${callout("tip", "card", "Yeni duyduğun bir kalıbı hemen listeye ekle ve **quiz modunu** açıp kendini sına.")}`,
  },
  {
    id: "de-errors",
    name: "Hata günlüğü",
    desc: "Düzeltilen hatalarını topla; hangi konularda takıldığını gör.",
    category: "almanca",
    icon: "alert",
    color: C.red,
    folder: "Almanca",
    keywords: ["hata", "hatalar", "fehler", "fehlerprotokoll", "düzeltme"],
    title: (c) => `Hata günlüğü — ${c.monthName} ${c.year}`,
    parts: ["Hata tablosu", "Konu puanları", "En sık hatalar grafiği", "Kurallar"],
    design: { pattern: "lines" },
    tags: "#almanca #fehler",
    body: () => `${callout("info", "stripe", "Biri seni düzelttiğinde (usta, öğretmen, DeepL) hemen tabloya ekle. Ay sonunda **en sık 3 hatanı** seç ve onlara çalış.")}

## Hatalar

${table(["Tarih", "Yanlış", "Doğru", "Neden / kural", "Konu"], [["", "Ich habe gegangen", "Ich bin gegangen", "Hareket fiili → sein", "Perfekt"], ["", "", "", "", ""], ["", "", "", "", ""]])}

## Konulara göre durum

${cols(
  blk("data-rating", { title: "Ne kadar oturdu?", color: C.yellow, variant: "bars", items: [{ label: "Artikel", value: 2 }, { label: "Kasus (Akk./Dat.)", value: 2 }, { label: "Perfekt / Präteritum", value: 3 }, { label: "Satzbau (fiil sonda)", value: 2 }] }),
  blk("data-chart-block", { title: "Bu ay en sık hatalar", "chart-type": "bar", variant: "minimal", items: [{ label: "Artikel", value: 0, color: C.red }, { label: "Kasus", value: 0, color: C.orange }, { label: "Satzbau", value: 0, color: C.purple }] })
)}

## Bu ay odaklanacağım kurallar

${tasks("", "", "")}`,
  },
  {
    id: "de-diary",
    name: "Almanca günlük (Tagebuch)",
    desc: "Her gün birkaç cümle yaz, düzeltilmiş hâlini altına koy, yeni kelimeleri topla.",
    category: "almanca",
    icon: "pen",
    color: C.teal,
    folder: "Almanca",
    keywords: ["tagebuch", "günlük yazı", "yazma", "schreiben"],
    title: (c) => `Tagebuch — ${c.long()}`,
    parts: ["Yazma alanı", "Düzeltilmiş hâli", "Yeni kelimeler", "Alışkanlık zinciri"],
    design: { pattern: "lines" },
    tags: "#almanca #tagebuch",
    body: (c) => `**Datum:** ${c.long()} · **Ziel:** 5 Sätze

## Mein Text

Heute

${toggle("Düzeltilmiş hâli (kontrolden sonra aç)", "Düzeltilmiş metni buraya yapıştır. Değişen yerleri **kalın** yaz.")}

## Neue Wörter

${blk("data-vocab", { title: "Bugün öğrendiklerim", variant: "cards", quiz: "false", words: [{ art: "", w: "", m: "", ex: "" }] })}

${blk("data-habits", { title: "Yazma zinciri", color: C.teal, variant: "dots", items: [{ name: "Almanca yazdım", days: [false, false, false, false, false, false, false] }, { name: "Sesli okudum", days: [false, false, false, false, false, false, false] }] })}`,
  },
  {
    id: "de-exam",
    name: "Dil sınavı hazırlığı",
    desc: "Goethe / telc / TestDaF: geri sayım, modül ilerlemesi, haftalık plan, kaynaklar.",
    category: "almanca",
    icon: "target",
    color: C.orange,
    folder: "Almanca",
    keywords: ["goethe", "telc", "testdaf", "b1", "b2", "c1", "dil sınavı", "prüfung", "sınav"],
    title: () => "B2 sınav hazırlığı",
    parts: ["Geri sayım", "Modül göstergeleri", "Haftalık plan", "Görev panosu", "Pomodoro", "Kaynaklar"],
    design: { cover: "sunset" },
    tags: "#almanca #prüfung",
    body: (c) => `${blk("data-countdown", { title: "Sınav günü", date: c.iso(60), color: C.orange, variant: "hero" })}

## Modüller

${blk("data-gauges", { title: "Hazırlık durumu", variant: "ring", unit: "%", items: [
  { label: "Lesen", value: 0, max: 100, color: C.blue },
  { label: "Hören", value: 0, max: 100, color: C.purple },
  { label: "Schreiben", value: 0, max: 100, color: C.orange },
  { label: "Sprechen", value: 0, max: 100, color: C.green },
] })}

## Bu haftanın planı

${blk("data-week", { title: `Hafta ${c.week}`, days: JSON.stringify(emptyWeek(["Lesen", "Hören", "Schreiben", "Sprechen", "Deneme sınavı"])), weekend: "false", color: C.orange, variant: "columns", dates: "true" })}

## Görevler

${blk("data-kanban", { title: "Hazırlık panosu", variant: "soft", items: [
  { title: "Yapılacak", color: C.gray, cards: ["Deneme sınavı 1", "Brief yazma pratiği"] },
  { title: "Devam ediyor", color: C.blue, cards: [] },
  { title: "Bitti", color: C.green, cards: [] },
] })}

${tasks(`Kayıt ücretini öde ${c.iso(7)}`, `Deneme sınavı çöz ${c.iso(14)}`)}

${blk("data-pomodoro", { title: "Çalışma seansı", work: "25", break: "5", done: "0", goal: "4", color: C.orange, variant: "ring" })}

## Kaynaklar

${blk("data-linkcard", { url: "https://www.goethe.de/de/spr/kup/prf/prf.html", title: "Goethe-Institut — Prüfungen", desc: "Sınav formatları ve deneme materyalleri.", variant: "compact" })}`,
  },
  {
    id: "de-letter",
    name: "Resmi mektup / e-posta",
    desc: "Betreff, hitap, giriş-gelişme-sonuç yapısı ve hazır kalıplarla Almanca yazışma.",
    category: "almanca",
    icon: "edit",
    color: C.green,
    folder: "Almanca",
    keywords: ["brief", "mektup", "e-mail", "email", "e-posta", "anschreiben", "bewerbung", "widerspruch"],
    title: () => "Brief: Konu",
    parts: ["Yazma adımları", "Mektup taslağı", "Kalıplar", "Kontrol listesi"],
    design: { pattern: "paper" },
    tags: "#almanca #brief",
    body: () => `${blk("data-steps-block", { title: "Yazma sırası", variant: "horizontal", color: C.green, items: [
  { title: "Amaç", subtitle: "Ne istiyorum?", state: "active" },
  { title: "Taslak", subtitle: "Ana noktalar", state: "todo" },
  { title: "Kalıplar", subtitle: "Resmi dil", state: "todo" },
  { title: "Kontrol", subtitle: "Hata avı", state: "todo" },
] })}

## Taslak

**Betreff:**

Sehr geehrte Damen und Herren,

hiermit

Mit freundlichen Grüßen
Ad Soyad

${toggle("Kullanışlı kalıplar", bullets("hiermit möchte ich … — bununla … istiyorum", "Ich bitte Sie, … — sizden … rica ediyorum", "Für Rückfragen stehe ich Ihnen gern zur Verfügung.", "Im Anhang finden Sie … — ekte … bulabilirsiniz"))}

## Göndermeden önce

${tasks("Betreff açık mı?", "Sie / Ihnen büyük harfle mi?", "Fiil cümle sonunda mı (Nebensatz)?", "Ekler eklendi mi?")}`,
  },

  /* ================= AUSBILDUNG & OKUL ================= */
  {
    id: "ab-lesson",
    name: "Ders notu (Lernfeld)",
    desc: "Özet, ana kavram kartları, formüller, teknik terimler ve sınav soruları.",
    category: "ausbildung",
    icon: "layers",
    color: C.blue,
    folder: "Ausbildung_Teknik",
    keywords: ["lernfeld", "ders", "berufsschule", "konu", "unterricht", "lf"],
    title: () => "Lernfeld: Konu",
    parts: ["Özet kutusu", "Kavram kartları", "Formül / kod", "Fachbegriffe", "Sınav soruları", "Açık sorular"],
    design: { cover: "sapphire", pattern: "kariert" },
    tags: "#ausbildung #berufsschule",
    body: (c) => `${callout("info", "card", `**Özet:** Bu dersin özü tek paragrafta. · **Tarih:** ${c.long()}`)}

${blk("data-toc", { title: "Bu sayfada", variant: "plain" })}

## Ana kavramlar

${blk("data-cards", { variant: "soft", items: [
  { icon: "zap", title: "Kavram 1", text: "Kısa açıklama", color: C.blue },
  { icon: "layers", title: "Kavram 2", text: "Kısa açıklama", color: C.purple },
  { icon: "target", title: "Pratikte", text: "Atölyede nerede karşıma çıkar?", color: C.green },
] })}

## Formüller ve şemalar

\`\`\`
Formül veya kod
\`\`\`

## Fachbegriffe

${blk("data-vocab", { title: "Teknik terimler", variant: "table", quiz: "false", words: [{ art: "der", w: "", m: "", ex: "" }, { art: "die", w: "", m: "", ex: "" }] })}

## Sınav için

${blk("data-flashcards", { title: "Muhtemel sorular", color: C.blue, variant: "flip", index: "0", deck: [{ q: "Soru", a: "Cevap" }] })}

## Açık sorular (öğretmene / ustaya sor)

${tasks("")}`,
  },
  {
    id: "ab-bericht",
    name: "Berichtsheft haftası",
    desc: "Betrieb / Schule günleri, yapılan işler ve saatler, öğrendiklerin.",
    category: "ausbildung",
    icon: "fileText",
    color: C.green,
    folder: "Ausbildung_Teknik",
    keywords: ["berichtsheft", "ausbildungsnachweis", "haftalık rapor", "nachweis"],
    title: (c) => `Berichtsheft — KW ${c.week}`,
    parts: ["Haftalık plan (Betrieb/Schule)", "Faaliyet tablosu", "Saat grafiği", "Öğrendiklerim"],
    design: { cover: "sage" },
    tags: "#ausbildung #berichtsheft",
    body: (c) => `**Ausbildungswoche:** KW ${c.week} · ${c.long()} · **Abteilung:**

${blk("data-week", { title: `KW ${c.week}`, days: JSON.stringify(emptyWeek(["Betrieb", "Betrieb", "Schule", "Schule", "Betrieb"])), weekend: "false", color: C.green, variant: "columns", dates: "true" })}

## Betriebliche Tätigkeiten

${table(["Gün", "Yapılan iş (Tätigkeit)", "Saat"], [["Mo", "", ""], ["Di", "", ""], ["Mi", "", ""], ["Do", "", ""], ["Fr", "", ""]])}

## Berufsschule

${table(["Lernfeld / Fach", "Konu"], [["", ""], ["", ""]])}

${cols(
  blk("data-chart-block", { title: "Saat dağılımı", "chart-type": "donut", variant: "minimal", items: [{ label: "Betrieb", value: 24, color: C.green }, { label: "Schule", value: 16, color: C.blue }] }),
  callout("success", "card", "**Bu hafta öğrendiğim:** \n\n**Zorlandığım:** ")
)}

${tasks(`Ustaya imzalat ${c.iso(5)}`)}`,
  },
  {
    id: "ab-exam",
    name: "Sınav hazırlığı (okul / Prüfung)",
    desc: "Geri sayım, konu listesi, hazırlık göstergeleri, öncelik matrisi ve test kartları.",
    category: "ausbildung",
    icon: "clock",
    color: C.red,
    folder: "Ausbildung_Teknik",
    keywords: ["klassenarbeit", "zwischenprüfung", "abschlussprüfung", "test", "klausur", "sınav", "prüfung"],
    title: () => "Sınav: Ders adı",
    parts: ["Geri sayım", "Konu göstergeleri", "Öncelik matrisi", "Çalışma takvimi", "Test kartları"],
    design: { cover: "midnight" },
    tags: "#ausbildung #prüfung",
    body: (c) => `${blk("data-countdown", { title: "Sınav", date: c.iso(14), color: C.red, variant: "hero" })}

## Konular

${blk("data-gauges", { title: "Ne kadar hazırım?", variant: "bar", unit: "%", items: [{ label: "Konu 1", value: 0, max: 100, color: C.blue }, { label: "Konu 2", value: 0, max: 100, color: C.purple }, { label: "Konu 3", value: 0, max: 100, color: C.green }] })}

${blk("data-matrix", { title: "Önce neye çalışmalıyım?", variant: "soft", quads: [[{ t: "Sınavda kesin çıkacak ve zayıfım" }], [{ t: "Önemli ama biraz biliyorum" }], [], [] ] })}

## Çalışma takvimi

${blk("data-timeline", { title: "Plan", color: C.red, variant: "line", events: [
  { date: c.iso(3), title: "Konu 1 tekrar", text: "", done: false },
  { date: c.iso(7), title: "Eski sınav soruları", text: "", done: false },
  { date: c.iso(12), title: "Genel tekrar", text: "", done: false },
] })}

${blk("data-flashcards", { title: "Tekrar kartları", color: C.red, variant: "flip", index: "0", deck: [{ q: "Soru", a: "Cevap" }] })}

${blk("data-sticky", { text: "Sınav günü yanına al: kimlik, hesap makinesi, kalem, formül kâğıdı (izin varsa).", color: "#fbf3db", tilt: "left" })}`,
  },
  {
    id: "ab-project",
    name: "Proje / iş emri",
    desc: "Hedef, adımlar, malzeme listesi, güvenlik, görev panosu ve teslim tarihi.",
    category: "ausbildung",
    icon: "kanban",
    color: C.orange,
    folder: "Projeler",
    keywords: ["proje", "projekt", "arbeitsauftrag", "iş emri", "auftrag"],
    title: () => "Proje: Ad",
    parts: ["Hedef kartları", "Yol haritası", "Malzeme tablosu", "Güvenlik uyarısı", "Görev panosu", "Teslim"],
    design: { cover: "sunset", pattern: "grid" },
    tags: "#proje",
    body: (c) => `${blk("data-cards", { variant: "outline", items: [
  { icon: "target", title: "Hedef", text: "Ne yapılacak?", color: C.orange },
  { icon: "calendar", title: "Teslim", text: c.long(21), color: C.blue },
  { icon: "check", title: "Başarı ölçütü", text: "Ne zaman 'bitti' diyeceğim?", color: C.green },
] })}

${blk("data-steps-block", { title: "Yol haritası", variant: "horizontal", color: C.orange, items: [
  { title: "Planlama", subtitle: "Gereksinimler", state: "active" },
  { title: "Uygulama", subtitle: "Kurulum", state: "todo" },
  { title: "Test", subtitle: "Ölçüm, kontrol", state: "todo" },
  { title: "Teslim", subtitle: "Dokümantasyon", state: "todo" },
] })}

## Malzeme

${table(["Malzeme", "Adet", "Not"], [["", "", ""], ["", "", ""]])}

${callout("warning", "stripe", "**Güvenlik:** Bu işte dikkat edilecekler (5 güvenlik kuralı, kişisel koruyucu donanım…).")}

## Görevler

${blk("data-kanban", { title: "Pano", variant: "soft", items: [
  { title: "Yapılacak", color: C.gray, cards: [] },
  { title: "Devam ediyor", color: C.blue, cards: [] },
  { title: "Bitti", color: C.green, cards: [] },
] })}

${blk("data-countdown", { title: "Teslim", date: c.iso(21), color: C.orange, variant: "minimal" })}`,
  },

  /* ================= GÜNLÜK HAYAT ================= */
  {
    id: "life-recipe",
    name: "Yemek tarifi",
    desc: "Porsiyona göre kendini hesaplayan malzeme listesi, süreler, adım adım yapılış, püf noktaları, puan.",
    category: "gunluk",
    icon: "star",
    color: C.orange,
    folder: "Tarifler",
    keywords: ["tarif", "yemek", "rezept", "çorba", "tatlı", "kek", "pasta", "makarna", "salata", "kahvaltı"],
    title: () => "Tarif: Yemek adı",
    parts: ["Kapak bannerı", "Süre kartları", "Malzemeler (porsiyon ölçekli)", "Yapılış adımları", "Püf noktaları", "Puan"],
    design: { cover: "peach" },
    tags: "#tarif #yemek",
    body: (c) => `${blk("data-banner", { title: c.title.replace(/^tarif:\s*/i, ""), subtitle: "Kısa bir açıklama: kaynağı, kime göre, ne zaman", preset: "2", color: "", variant: "soft" })}

${blk("data-metric-block", { variant: "bento", items: [
  { label: "Hazırlık", value: "15 dk", delta: "", trend: "up", color: C.orange },
  { label: "Pişirme", value: "30 dk", delta: "", trend: "up", color: C.red },
  { label: "Porsiyon", value: "4", delta: "", trend: "up", color: C.green },
] })}

> İpucu: Yemeğin fotoğrafını buraya **Ctrl+V** ile yapıştır.

## Malzemeler

${blk("data-ingredients", { title: "Malzemeler", base: "4", serv: "4", color: C.orange, variant: "list", items: [
  { q: "", u: "g", n: "" },
  { q: "", u: "adet", n: "" },
  { q: "", u: "yk", n: "" },
  { q: "", u: "", n: "" },
  { q: "", u: "", n: "Tuz, karabiber" },
] })}

## Yapılış

${blk("data-steps-block", { title: "Adımlar", variant: "vertical", color: C.orange, items: [
  { title: "Hazırlık", subtitle: "Doğra, yıka, ölç", state: "todo" },
  { title: "Pişirme", subtitle: "", state: "todo" },
  { title: "Servis", subtitle: "", state: "todo" },
] })}

${toggle("Püf noktaları ve değişiklikler", bullets("", ""))}

${blk("data-rating", { title: "Değerlendirme", color: C.yellow, variant: "stars", items: [{ label: "Lezzet", value: 0 }, { label: "Kolaylık", value: 0 }, { label: "Tekrar yaparım", value: 0 }] })}`,
  },
  {
    id: "life-shopping",
    name: "Alışveriş listesi",
    desc: "Reyon reyon gruplu liste (ilerleme halkalı), fiş / harcama takibi ve bütçe, stok kontrolü.",
    category: "gunluk",
    icon: "checkSquare",
    color: C.green,
    folder: "Gunluk_Yasam",
    keywords: ["alışveriş", "market", "einkauf", "einkaufsliste", "liste", "aldi", "lidl", "rewe"],
    title: (c) => `Alışveriş — ${c.long()}`,
    parts: ["Reyon gruplu kontrol listesi", "Fiş / harcama + bütçe", "Stok kontrolü"],
    design: { pattern: "dots" },
    tags: "#alışveriş",
    body: (c) => `${checklist("Alınacaklar", [
  ["Manav (Obst & Gemüse)", []],
  ["Süt ürünleri (Milchprodukte)", []],
  ["Et / balık", []],
  ["Kuru gıda (Vorrat)", []],
  ["İçecek", []],
  ["Temizlik / Drogerie", []],
], C.green, "card")}

${toggle("Evde bitmek üzere olanlar", tasks("", ""))}

${expenses("Fiş", "50", C.green, "compact", [{ d: c.iso(), t: "", c: "Market", a: "" }])}

${blk("data-sticky", { text: `Pfand şişelerini götür! (${c.long()})`, color: "#e8f5e9", tilt: "right" })}`,
  },
  {
    id: "life-mealplan",
    name: "Haftalık yemek planı",
    desc: "Gün gün öğünler, alışveriş listesi ve denenecek tarifler.",
    category: "gunluk",
    icon: "calendar",
    color: C.yellow,
    folder: "Tarifler",
    keywords: ["yemek planı", "menü", "menu", "essensplan", "öğün", "meal prep"],
    title: (c) => `Yemek planı — Hafta ${c.week}`,
    parts: ["Haftalık plan (öğünler)", "Alışveriş listesi", "Denenecek tarifler"],
    design: { cover: "sand" },
    tags: "#yemek #plan",
    body: (c) => `${blk("data-week", { title: `Hafta ${c.week} menüsü`, days: JSON.stringify(emptyWeek(["", "", "", "", "", "Misafir?", ""])), weekend: "true", color: C.yellow, variant: "rows", dates: "true" })}

## Bu hafta için alınacaklar

${tasks("", "", "", "")}

## Denenecek tarifler

${bullets("")}

${callout("tip", "card", "Pazar günü 1 saat **meal prep**: pilav, sebze, sos hazırla; hafta içi sadece birleştir.")}`,
  },
  {
    id: "life-behoerde",
    name: "Resmi iş takibi (Behörde)",
    desc: "Anmeldung, Krankenkasse, vergi… süreç adımları, randevu, evrak listesi, irtibat ve telefon kalıpları.",
    category: "gunluk",
    icon: "folder",
    color: C.teal,
    folder: "Gunluk_Yasam",
    keywords: ["behörde", "anmeldung", "bürgeramt", "ausländerbehörde", "krankenkasse", "finanzamt", "steuer", "kindergeld", "visum", "aufenthalt", "resmi", "evrak", "termin"],
    title: () => "Resmi iş: Konu",
    parts: ["Süreç adımları", "Randevu geri sayımı", "Gruplu evrak listesi", "İrtibat kartı", "Telefon kalıpları", "Son tarih uyarısı"],
    design: { cover: "ocean" },
    tags: "#resmi #almanya-yasam",
    body: (c) => `${blk("data-steps-block", { title: "Süreç", variant: "horizontal", color: C.teal, items: [
  { title: "Bilgi topla", subtitle: "Ne gerekiyor?", state: "active" },
  { title: "Termin al", subtitle: "Online / telefon", state: "todo" },
  { title: "Randevu", subtitle: "Evraklarla git", state: "todo" },
  { title: "Sonuç", subtitle: "Belge / mektup", state: "todo" },
] })}

${blk("data-countdown", { title: "Randevu", date: c.iso(10), color: C.teal, variant: "card" })}

## Gerekli evraklar

${checklist("Evrak kontrolü", [
  ["Yanıma alacaklarım", ["Pasaport / kimlik", "Kira sözleşmesi / Wohnungsgeberbestätigung", "Doldurulmuş form", "Biyometrik fotoğraf"]],
  ["Önceden yapılacak", ["Formu indir ve doldur", "Fotokopileri çek", "Ücreti öğren (Gebühr)"]],
], C.teal, "card")}

## İrtibat

${contacts("İrtibat", [{ n: "Kurum adı", r: "Birim / sorumlu kişi", x: "Aktenzeichen: " }], C.teal)}

${toggle("Telefon ve gişe kalıpları", bullets("Ich hätte gern einen Termin für …", "Welche Unterlagen brauche ich?", "Mein Aktenzeichen lautet …", "Könnten Sie mir das bitte schriftlich geben?"))}

${callout("warning", "stripe", "**Son tarih (Frist):** Mektuptaki süreyi buraya yaz ve tarihli görev ekle; Zaman Çizelgesi'nde görünür.")}

${tasks(`Gelen mektubu taradım ve ekledim ${c.iso(1)}`)}

## Gelen yazılar

Mektupların fotoğrafını / PDF'ini buraya sürükle.`,
  },
  {
    id: "life-budget",
    name: "Aylık bütçe",
    desc: "Gelir / gider özeti, sabit giderler, kategorilere ayrılan harcama takibi ve bütçe uyarısı, birikim hedefi.",
    category: "gunluk",
    icon: "pieChart",
    color: C.green,
    folder: "Gunluk_Yasam",
    keywords: ["bütçe", "budget", "para", "gider", "harcama", "finans", "maaş", "gehalt"],
    title: (c) => `Bütçe — ${c.monthName} ${c.year}`,
    parts: ["Özet metrikleri", "Gider dağılımı grafiği", "Sabit giderler", "Harcama takibi (kategori + bütçe)", "Birikim hedefi"],
    design: { cover: "forest" },
    tags: "#bütçe #finans",
    body: () => `${blk("data-metric-block", { variant: "bento", items: [
  { label: "Gelir", value: "0 €", delta: "", trend: "up", color: C.green },
  { label: "Gider", value: "0 €", delta: "", trend: "down", color: C.red },
  { label: "Birikim", value: "0 €", delta: "", trend: "up", color: C.blue },
] })}

${cols(
  blk("data-chart-block", { title: "Gider dağılımı", "chart-type": "donut", variant: "minimal", items: [
    { label: "Kira (Warmmiete)", value: 0, color: C.blue },
    { label: "Market", value: 0, color: C.green },
    { label: "Ulaşım", value: 0, color: C.orange },
    { label: "Sigorta / telefon", value: 0, color: C.purple },
    { label: "Eğlence", value: 0, color: C.pink },
  ] }),
  `## Sabit giderler\n\n${table(["Kalem", "Tutar", "Gün"], [["Kira", "", "1."], ["Strom", "", ""], ["Handy / Internet", "", ""], ["Versicherung", "", ""], ["Deutschlandticket", "", ""]])}`
)}

## Değişken harcamalar

${expenses("Bu ayın harcamaları", "600", C.green, "split")}

## Birikim hedefi

${progress("Hedef", 0, C.green, "gradient", "0", "1000")}

${toggle("Bu ay dikkat ettiklerim", bullets(""))}`,
  },
  {
    id: "life-travel",
    name: "Seyahat planı",
    desc: "Geri sayım, rota zaman çizelgesi, bavul listesi, masraflar ve faydalı bağlantılar.",
    category: "gunluk",
    icon: "arrowUpRight",
    color: C.blue,
    folder: "Gunluk_Yasam",
    keywords: ["seyahat", "gezi", "tatil", "reise", "urlaub", "uçuş", "trip"],
    title: () => "Gezi: Şehir",
    parts: ["Banner", "Geri sayım", "Rota", "Gezilecek yerler", "Gruplu bavul listesi", "Gezi bütçesi"],
    design: { cover: "ocean" },
    tags: "#seyahat",
    body: (c) => `${blk("data-banner", { title: c.title.replace(/^gezi:\s*/i, ""), subtitle: `${c.long(30)} – ${c.long(34)}`, preset: "1", color: "", variant: "mesh" })}

${blk("data-countdown", { title: "Yola çıkış", date: c.iso(30), color: C.blue, variant: "hero" })}

## Rota

${blk("data-timeline", { title: "Gün gün", color: C.blue, variant: "cards", events: [
  { date: c.iso(30), title: "Varış", text: "Otel check-in", done: false },
  { date: c.iso(31), title: "1. gün", text: "", done: false },
  { date: c.iso(34), title: "Dönüş", text: "", done: false },
] })}

## Görülecek yerler

${blk("data-cards", { variant: "glass", items: [{ icon: "star", title: "Yer 1", text: "", color: C.blue }, { icon: "star", title: "Yer 2", text: "", color: C.purple }, { icon: "star", title: "Yer 3", text: "", color: C.orange }] })}

## Bavul

${checklist("Bavul listesi", [
  ["Belgeler", ["Kimlik / pasaport", "Bilet / boarding pass", "Sigorta kartı", "Rezervasyonlar"]],
  ["Giysi", ["", ""]],
  ["Elektronik", ["Şarj aleti", "Powerbank", "Adaptör"]],
  ["Banyo & sağlık", ["İlaçlar", "Diş fırçası"]],
], C.blue, "card")}

## Masraflar

${expenses("Gezi bütçesi", "500", C.blue, "split", [
  { d: c.iso(30), t: "Ulaşım", c: "Ulaşım", a: "" },
  { d: c.iso(30), t: "Konaklama", c: "Konaklama", a: "" },
])}`,
  },
  {
    id: "life-health",
    name: "Doktor randevusu",
    desc: "Randevu, şikâyet tablosu, doktora sorulacaklar (Almanca kalıplarla), ilaç takibi.",
    category: "gunluk",
    icon: "info",
    color: C.red,
    folder: "Gunluk_Yasam",
    keywords: ["doktor", "arzt", "hastane", "sağlık", "termin arzt", "ilaç", "hausarzt", "zahnarzt"],
    title: () => "Doktor: Branş",
    parts: ["Randevu", "Muayenehane kartı", "Şikâyet tablosu", "Sorular", "Almanca kalıplar", "İlaç takibi"],
    design: { pattern: "none" },
    tags: "#sağlık",
    body: (c) => `${blk("data-countdown", { title: "Randevu", date: c.iso(5), color: C.red, variant: "card" })}

${contacts("Muayenehane", [{ n: "Dr. …", r: "Hausarzt / branş", h: "Sprechzeiten: ", x: "Sigorta: Krankenkassenkarte" }], C.red, "card")}

## Şikâyetler

${table(["Ne?", "Ne zamandan beri?", "Şiddet (1–10)"], [["", "", ""]])}

## Sorulacaklar

${tasks("", "")}

${toggle("Almanca kalıplar", bullets("Ich habe seit … Tagen Schmerzen im/in der …", "Es tut hier weh.", "Muss ich das Medikament vor oder nach dem Essen nehmen?", "Brauche ich eine Krankschreibung (AU)?"))}

## İlaçlar

${blk("data-habits", { title: "İlaç takibi", color: C.red, variant: "check", items: [{ name: "Sabah", days: [false, false, false, false, false, false, false] }, { name: "Akşam", days: [false, false, false, false, false, false, false] }] })}

${callout("warning", "stripe", "Krankschreibung'u (AU) işverene aynı gün bildir.")}`,
  },
  {
    id: "life-home",
    name: "Ev arama / taşınma",
    desc: "İlan karşılaştırma, kriterler, ziyaret takvimi, taşınma panosu.",
    category: "gunluk",
    icon: "grid4",
    color: C.purple,
    folder: "Gunluk_Yasam",
    keywords: ["ev", "daire", "wohnung", "taşınma", "umzug", "kira", "miete", "wg"],
    title: () => "Ev arama",
    parts: ["Kriter puanları", "İlan tablosu", "İki ev karşılaştırması", "Ziyaretler", "Ev sahibi kartı", "Başvuru dosyası listesi", "Taşınma panosu"],
    design: { cover: "lavender" },
    tags: "#ev #almanya-yasam",
    body: (c) => `${blk("data-rating", { title: "Benim için ne önemli?", color: C.purple, variant: "dots", items: [{ label: "Kira", value: 5 }, { label: "İşe / okula yakınlık", value: 4 }, { label: "Balkon", value: 2 }, { label: "Sessizlik", value: 3 }] })}

## İlanlar

${table(["İlan", "Warmmiete", "m²", "Ulaşım", "Not"], [["", "", "", "", ""], ["", "", "", "", ""]])}

${blk("data-compare-block", { lt: "Ev A", rt: "Ev B", lc: C.purple, rc: C.blue, variant: "split", li: ["Artı", "Eksi"], ri: ["Artı", "Eksi"] })}

## Ziyaretler

${tasks(`Besichtigung 1 ${c.iso(3)}`, `Besichtigung 2 ${c.iso(5)}`)}

${contacts("Ev sahibi / emlakçı", [{ n: "", r: "Vermieter / Makler" }], C.purple, "compact")}

${checklist("Başvuru dosyası (Bewerbungsmappe)", [["Belgeler", ["SCHUFA-Auskunft", "Son 3 maaş bordrosu", "Mietschuldenfreiheitsbescheinigung", "Kimlik fotokopisi", "Selbstauskunft"]]], C.purple, "list")}

## Taşınma

${blk("data-kanban", { title: "Taşınma", variant: "soft", items: [
  { title: "Yapılacak", color: C.gray, cards: ["Anmeldung (2 hafta içinde)", "Adres değişikliği: banka, Krankenkasse", "İnternet sözleşmesi"] },
  { title: "Devam ediyor", color: C.blue, cards: [] },
  { title: "Bitti", color: C.green, cards: [] },
] })}`,
  },

  /* ================= PLANLAMA ================= */
  {
    id: "plan-day",
    name: "Günlük plan",
    desc: "3 öncelik, görevler, saat saat program, odak zamanlayıcısı, su / çalışma sayaçları ve akşam check-in'i.",
    category: "planlama",
    icon: "sun",
    color: C.orange,
    folder: "Gunluk_Yasam",
    keywords: ["günlük", "bugün", "gün planı", "daily", "heute"],
    title: (c) => `${DAYS[c.now.getDay()]}, ${c.long()}`,
    parts: ["3 öncelik kartı", "Görevler", "Gün programı", "Pomodoro", "Sayaçlar", "Gün sonu check-in"],
    design: { pattern: "dots" },
    tags: "#günlük",
    body: () => `${blk("data-cards", { variant: "soft", items: [
  { icon: "target", title: "Öncelik 1", text: "", color: C.red },
  { icon: "target", title: "Öncelik 2", text: "", color: C.orange },
  { icon: "target", title: "Öncelik 3", text: "", color: C.blue },
] })}

## Görevler

${tasks("", "", "")}

## Program

${schedule("Bugünün akışı", [
  ["08:00", "09:00", "", C.yellow],
  ["09:00", "12:00", "", C.blue],
  ["12:00", "13:00", "Öğle arası", C.green],
  ["13:00", "16:00", "", C.blue],
  ["18:00", "19:00", "", C.purple],
], C.orange, "timeline")}

${cols(
  blk("data-pomodoro", { title: "Odak", work: "25", break: "5", done: "0", goal: "4", color: C.orange, variant: "minimal" }),
  counters("Günlük sayaçlar", [["Su (bardak)", 8, 1], ["Almanca (dk)", 20, 5]], C.blue, "dots")
)}

## Notlar

-

## Gün sonu

${mood("card", C.pink, "Bugün nasıldı?")}

**Yarın farklı yapacağım:** `,
  },
  {
    id: "plan-week",
    name: "Haftalık plan",
    desc: "Haftanın hedefleri, gün gün plan, öncelik matrisi, alışkanlık zinciri ve hafta sonu değerlendirmesi.",
    category: "planlama",
    icon: "columns",
    color: C.green,
    folder: "Gunluk_Yasam",
    keywords: ["haftalık", "hafta", "woche", "weekly", "kw"],
    title: (c) => `Hafta ${c.week} — ${c.year}`,
    parts: ["Hedef ilerlemesi", "Haftalık plan", "Öncelik matrisi", "Alışkanlıklar", "Değerlendirme"],
    design: { cover: "sage" },
    tags: "#haftalık #plan",
    body: (c) => `## Bu haftanın hedefleri

${progress("Hedef 1", 0, C.green, "gradient")}

${progress("Hedef 2", 0, C.blue, "gradient")}

${blk("data-week", { title: `Hafta ${c.week}`, days: JSON.stringify(emptyWeek()), weekend: "true", color: C.green, variant: "columns", dates: "true" })}

${blk("data-matrix", { title: "Öncelikler", variant: "soft", quads: [[], [], [], []] })}

${blk("data-habits", { title: "Alışkanlık zinciri", color: C.green, variant: "heat", items: [{ name: "Almanca", days: [false, false, false, false, false, false, false] }, { name: "Spor", days: [false, false, false, false, false, false, false] }, { name: "Okuma", days: [false, false, false, false, false, false, false] }] })}

${toggle("Hafta sonu değerlendirmesi", bullets("Ne iyi gitti?", "Ne aksadı?", "Gelecek hafta tek bir değişiklik:"))}`,
  },
  {
    id: "plan-goals",
    name: "Hedefler (ay / yıl)",
    desc: "Alanlara göre hedef göstergeleri, kilometre taşları ve yetkinlik haritası.",
    category: "planlama",
    icon: "trendingUp",
    color: C.purple,
    folder: "Gunluk_Yasam",
    keywords: ["hedef", "hedefler", "ziele", "goals", "yıllık", "yeni yıl", "vision"],
    title: (c) => `Hedefler ${c.year + (c.now.getMonth() >= 10 ? 1 : 0)}`,
    parts: ["Vizyon bannerı", "Hedef göstergeleri", "Kilometre taşları", "Yetkinlik radarı", "Motivasyon"],
    design: { cover: "candy" },
    tags: "#hedefler",
    body: (c) => `${blk("data-banner", { title: "Bu dönemin vizyonu", subtitle: "Tek cümleyle: dönemin sonunda nerede olmak istiyorum?", preset: "3", color: "", variant: "gradient" })}

${blk("data-gauges", { title: "Alanlar", variant: "ring", unit: "%", items: [
  { label: "Almanca", value: 0, max: 100, color: C.blue },
  { label: "Ausbildung", value: 0, max: 100, color: C.green },
  { label: "Sağlık", value: 0, max: 100, color: C.red },
  { label: "Para", value: 0, max: 100, color: C.yellow },
] })}

## Kilometre taşları

${blk("data-timeline", { title: "Yol", color: C.purple, variant: "line", events: [
  { date: c.iso(30), title: "1. ay", text: "", done: false },
  { date: c.iso(90), title: "3. ay", text: "", done: false },
  { date: c.iso(180), title: "6. ay", text: "", done: false },
] })}

${cols(
  blk("data-chart-block", { title: "Şu an neredeyim? (1–10)", "chart-type": "radar", variant: "minimal", items: [{ label: "Almanca", value: 5, color: C.purple }, { label: "Meslek", value: 5, color: C.purple }, { label: "Sağlık", value: 5, color: C.purple }, { label: "Sosyal", value: 5, color: C.purple }, { label: "Para", value: 5, color: C.purple }] }),
  blk("data-quote-block", { text: "Küçük adımlar, her gün.", author: "Kendime not", variant: "card", color: C.purple })
)}`,
  },
  {
    id: "plan-meeting",
    name: "Toplantı / görüşme",
    desc: "Katılımcılar, gündem, kararlar ve kişi/tarih atanmış aksiyonlar.",
    category: "planlama",
    icon: "listBullet",
    color: C.blue,
    folder: "Projeler",
    keywords: ["toplantı", "görüşme", "meeting", "besprechung", "gespräch", "mülakat"],
    title: (c) => `Toplantı — ${c.long()}`,
    parts: ["Bilgi tablosu", "Gündem", "Kararlar", "Aksiyonlar (tarihli)"],
    tags: "#toplantı",
    body: (c) => `${table(["Tarih", "Yer", "Katılımcılar"], [[c.long(), "", ""]])}

## Gündem

${bullets("", "")}

## Notlar

-

${callout("success", "card", "**Kararlar:** ")}

## Aksiyonlar

${tasks(`Kim — ne ${c.iso(7)}`, "")}`,
  },

  /* ================= KİŞİSEL ================= */
  {
    id: "me-book",
    name: "Kitap / film / dizi notu",
    desc: "Puan, alıntılar, spoiler içeren özet ve izlerken/okurken öğrendiğin yeni kelimeler.",
    category: "kisisel",
    icon: "book",
    color: C.pink,
    folder: "Kisisel",
    keywords: ["kitap", "film", "dizi", "buch", "serie", "roman", "okuma", "izleme"],
    title: () => "Kitap: Ad",
    parts: ["Bilgi kartları", "Puan", "Alıntı", "Özet (spoiler)", "Yeni kelimeler"],
    design: { cover: "candy" },
    tags: "#kitap",
    body: () => `${blk("data-metric-block", { variant: "pill", items: [
  { label: "Yazar / yönetmen", value: "—", delta: "", trend: "up", color: C.pink },
  { label: "Tür", value: "—", delta: "", trend: "up", color: C.purple },
  { label: "Durum", value: "Okunuyor", delta: "", trend: "up", color: C.blue },
] })}

${blk("data-rating", { title: "Puanım", color: C.yellow, variant: "stars", items: [{ label: "Genel", value: 0 }, { label: "Hikâye", value: 0 }, { label: "Karakterler", value: 0 }] })}

${blk("data-quote-block", { text: "Aklında kalan bir cümle", author: "Sayfa / sahne", variant: "editorial", color: C.pink })}

## Düşüncelerim

${toggle("Özet (spoiler içerir)", "")}

${blk("data-vocab", { title: "Yeni kelimeler (Almanca izliyorsan)", variant: "table", quiz: "false", words: [{ art: "", w: "", m: "", ex: "" }] })}`,
  },
  {
    id: "me-habits",
    name: "Alışkanlık takibi",
    desc: "Alışkanlık zinciri, haftalık grafik, hedef ilerlemesi ve küçük ödüller.",
    category: "kisisel",
    icon: "check",
    color: C.green,
    folder: "Kisisel",
    keywords: ["alışkanlık", "habit", "gewohnheit", "rutin"],
    title: (c) => `Alışkanlıklar — ${c.monthName}`,
    parts: ["Alışkanlık tablosu", "Haftalık grafik", "Hedef", "Ödüller"],
    design: { pattern: "grid" },
    tags: "#alışkanlık",
    body: () => `${blk("data-habits", { title: "Bu hafta", color: C.green, variant: "heat", items: [
  { name: "Spor 30 dk", days: [false, false, false, false, false, false, false] },
  { name: "Almanca", days: [false, false, false, false, false, false, false] },
  { name: "23:00'te yat", days: [false, false, false, false, false, false, false] },
  { name: "Ekransız sabah", days: [false, false, false, false, false, false, false] },
] })}

${blk("data-chart-block", { title: "Haftalara göre tamamlanan gün", "chart-type": "bar", variant: "card", items: [{ label: "1. hafta", value: 0, color: C.green }, { label: "2. hafta", value: 0, color: C.green }, { label: "3. hafta", value: 0, color: C.green }, { label: "4. hafta", value: 0, color: C.green }] })}

${progress("Aylık hedef: 20 gün", 0, C.green, "segmented", "0", "20")}

${callout("tip", "card", "**Ödül:** 7 gün zinciri koparmazsam → ")}`,
  },
  {
    id: "me-ideas",
    name: "Fikir / beyin fırtınası",
    desc: "Yapışkan notlar, fikir kartları, öncelik matrisi ve sonraki adımlar.",
    category: "kisisel",
    icon: "zap",
    color: C.yellow,
    folder: "Kisisel",
    keywords: ["fikir", "idee", "beyin fırtınası", "brainstorm", "proje fikri"],
    title: () => "Fikir: Konu",
    parts: ["Soru", "Yapışkan notlar", "Fikir kartları", "Öncelik matrisi", "Sonraki adımlar"],
    design: { pattern: "dots" },
    tags: "#fikir",
    body: () => `${callout("info", "banner", "**Çözmek istediğim soru:** ")}

${cols(blk("data-sticky", { text: "Fikir…", color: "#fbf3db", tilt: "left" }), blk("data-sticky", { text: "Fikir…", color: "#e3f2fd", tilt: "right" }))}

${blk("data-cards", { variant: "outline", items: [{ icon: "zap", title: "Fikir A", text: "", color: C.yellow }, { icon: "zap", title: "Fikir B", text: "", color: C.orange }, { icon: "zap", title: "Fikir C", text: "", color: C.blue }] })}

${blk("data-matrix", { title: "Hangisi önce?", variant: "soft", quads: [[], [], [], []] })}

## Sonraki adımlar

${tasks("", "")}`,
  },

  /* ================= v0.13: templates built on the everyday blocks ================= */
  {
    id: "de-verbs",
    name: "Fiil çalışması (Verben)",
    desc: "Çekim tablosu (test modlu), Perfekt / Partizip, ilgili kelimeler, örnek cümleler ve tekrar kartları.",
    category: "almanca",
    icon: "table",
    color: C.blue,
    folder: "Almanca",
    keywords: ["fiil", "fiiller", "verb", "verben", "konjugation", "çekim", "trennbar", "unregelmäßig", "partizip"],
    title: () => "Fiil: Infinitiv",
    parts: ["Çekim tablosu (3 zaman)", "İkinci fiil tablosu", "İlgili kelimeler", "Örnek cümleler", "Tekrar kartları", "Ustalık göstergesi"],
    design: { cover: "sapphire", pattern: "kariert" },
    tags: "#almanca #verben",
    body: () => `${callout("info", "card", "**İpucu:** Tabloyu doldurduktan sonra **Test modu**nu aç; formlar gizlenir, üzerine gelince görünür.")}

${conjugation("", "anlamı", ["Präsens", "Präteritum", "Perfekt"], "Yardımcı fiil (haben / sein) · düzensizlik · ayrılan önek", C.blue)}

${toggle("İkinci fiil (benzer / karıştırdığım)", conjugation("", "anlamı", ["Präsens", "Perfekt"], "", C.purple))}

## İlgili kelimeler

${blk("data-vocab", { title: "Aynı kökten", variant: "table", quiz: "false", words: [{ art: "", w: "", m: "", ex: "" }, { art: "", w: "", m: "", ex: "" }] })}

## Örnek cümleler

${bullets("Präsens: ", "Perfekt: ", "Nebensatz (…, weil ich …): ")}

${blk("data-flashcards", { title: "Tekrar", color: C.blue, variant: "flip", index: "0", deck: [{ q: "du — Präsens?", a: "" }, { q: "Partizip II?", a: "" }] })}

${progress("Bu fiile hâkimiyetim", 0, C.blue, "segmented")}`,
  },
  {
    id: "ab-grades",
    name: "Notlarım & karne (Zeugnis)",
    desc: "Ağırlıklı not ortalaması ve hedef, dönem grafiği, yaklaşan sınavlar, notu yükseltme planı.",
    category: "ausbildung",
    icon: "barChart",
    color: C.purple,
    folder: "Ausbildung_Teknik",
    keywords: ["notlarım", "not ortalaması", "ortalama", "karne", "zeugnis", "noten", "notenspiegel", "notendurchschnitt"],
    title: (c) => `Notlarım — ${c.year}`,
    parts: ["Not ortalaması (ağırlıklı)", "Hedef kontrolü", "Dönem grafiği", "Sınav zaman çizelgesi", "Yükseltme planı"],
    design: { cover: "lavender" },
    tags: "#ausbildung #noten",
    body: (c) => `${blk("data-grades", { title: "Bu dönem", scale: "de", target: "2,5", color: C.purple, variant: "table", items: [
  { n: "Lernfeld 1", g: "", w: "1" },
  { n: "Lernfeld 2", g: "", w: "1" },
  { n: "Deutsch / Kommunikation", g: "", w: "1" },
  { n: "Wirtschafts- und Sozialkunde", g: "", w: "1" },
  { n: "Zwischenprüfung", g: "", w: "2" },
] })}

${cols(
  blk("data-chart-block", { title: "Dönemlere göre ortalama", "chart-type": "bar", variant: "minimal", items: [{ label: "1. dönem", value: 0, color: C.purple }, { label: "2. dönem", value: 0, color: C.purple }, { label: "3. dönem", value: 0, color: C.purple }] }),
  blk("data-countdown", { title: "Sıradaki sınav", date: c.iso(21), color: C.purple, variant: "card" })
)}

## Yaklaşan sınavlar

${blk("data-timeline", { title: "Sınav takvimi", color: C.purple, variant: "line", events: [
  { date: c.iso(7), title: "Klassenarbeit", text: "", done: false },
  { date: c.iso(21), title: "Test", text: "", done: false },
] })}

## Notu yükseltme planı

${blk("data-matrix", { title: "Nereye odaklanayım?", variant: "soft", quads: [[{ t: "En zayıf ders + yakında sınav" }], [], [], []] })}

${tasks("Öğretmenle zayıf konuyu konuş", "")}`,
  },
  {
    id: "life-expenses",
    name: "Harcama defteri",
    desc: "Günlük harcamaları kaydet; kategori dağılımı, bütçe uyarısı ve tasarruf hedefi kendiliğinden çıkar.",
    category: "gunluk",
    icon: "pieChart",
    color: C.teal,
    folder: "Gunluk_Yasam",
    keywords: ["harcama defteri", "harcamalar", "masraf", "masraflar", "ausgaben", "haushaltsbuch", "fiş", "fişler"],
    title: (c) => `Harcamalar — ${c.monthName} ${c.year}`,
    parts: ["Harcama takibi (bütçe + kategoriler)", "Sabit ödemeler sayacı", "Tasarruf hedefi", "Tasarruf fikirleri"],
    design: { pattern: "grid" },
    tags: "#harcama #finans",
    body: (c) => `${expenses(`${c.monthName} harcamaları`, "500", C.teal, "split", [{ d: c.iso(), t: "", c: "Market", a: "" }])}

${callout("tip", "card", "Her alışverişten sonra 10 saniye: **tarih · ne · kategori · tutar**. Ay sonunda kategoriler sana nereye para gittiğini söyler.")}

## Tasarruf hedefi

${progress("Bu ay kenara koyduğum", 0, C.teal, "gradient", "0 €", "100 €")}

${toggle("Tasarruf fikirleri", tasks("Abonelikleri gözden geçir", "Haftalık yemek planı yap", "Pfand şişelerini biriktir", ""))}`,
  },
  {
    id: "life-event",
    name: "Etkinlik / parti planı",
    desc: "Doğum günü, davet, piknik: geri sayım, gün programı, yapılacaklar grupları, davetliler ve bütçe.",
    category: "gunluk",
    icon: "star",
    color: C.pink,
    folder: "Gunluk_Yasam",
    keywords: ["parti", "doğum günü", "etkinlik", "feier", "geburtstag", "düğün", "piknik", "davet", "kutlama", "misafir"],
    title: () => "Etkinlik: Ad",
    parts: ["Banner", "Geri sayım", "Gün programı", "Hazırlık listesi (gruplu)", "Davetliler sayacı", "Bütçe"],
    design: { cover: "candy" },
    tags: "#etkinlik",
    body: (c) => `${blk("data-banner", { title: c.title.replace(/^etkinlik:\s*/i, ""), subtitle: `${c.long(14)} · Yer: `, preset: "4", color: "", variant: "gradient" })}

${blk("data-countdown", { title: "Büyük gün", date: c.iso(14), color: C.pink, variant: "hero" })}

## Program

${schedule("O günün akışı", [
  ["15:00", "16:00", "Hazırlık / süsleme", C.yellow],
  ["16:00", "17:00", "Misafirler geliyor", C.pink],
  ["17:00", "19:00", "Yemek & pasta", C.orange],
  ["19:00", "21:00", "Oyunlar / müzik", C.purple],
], C.pink, "blocks")}

## Hazırlık

${checklist("Yapılacaklar", [
  ["Yiyecek", ["Pasta", "", ""]],
  ["İçecek", ["", ""]],
  ["Süsleme", ["Balon", ""]],
  ["Davet", ["Davetiye / mesaj gönder", "Katılımı kesinleştir"]],
], C.pink, "card")}

${counters("Davetliler", [["Gelecek kişi", 20, 1], ["Onay veren", 20, 1]], C.pink, "bar")}

## Bütçe

${expenses("Etkinlik masrafları", "150", C.pink, "compact")}`,
  },
  {
    id: "life-workout",
    name: "Antrenman planı",
    desc: "Haftalık antrenman günleri, egzersiz tablosu, set / su sayaçları, ilerleme grafiği ve form check-in'i.",
    category: "gunluk",
    icon: "trendingUp",
    color: C.red,
    folder: "Kisisel",
    keywords: ["antrenman", "spor", "spor programı", "fitness", "gym", "training", "koşu", "workout", "egzersiz", "fitnessstudio"],
    title: (c) => `Antrenman — Hafta ${c.week}`,
    parts: ["Haftalık plan", "Egzersiz tablosu", "Set & su sayaçları", "İlerleme grafiği", "Check-in"],
    design: { cover: "sunset", pattern: "grid" },
    tags: "#spor",
    body: (c) => `${blk("data-week", { title: `Hafta ${c.week}`, days: JSON.stringify(emptyWeek(["Üst vücut", "Kardiyo", "Alt vücut", "Dinlenme", "Tüm vücut", "Koşu", "Dinlenme"])), weekend: "true", color: C.red, variant: "columns", dates: "true" })}

## Bugünün antrenmanı

${table(["Egzersiz", "Set", "Tekrar", "Ağırlık", "Not"], [["Isınma", "1", "10 dk", "—", ""], ["", "3", "10", "", ""], ["", "3", "10", "", ""], ["", "3", "12", "", ""]])}

${counters("Sayaçlar", [["Tamamlanan set", 12, 1], ["Su (bardak)", 8, 1], ["Adım (bin)", 10, 1]], C.red, "ring")}

## İlerleme

${blk("data-chart-block", { title: "Ağırlık / tekrar gelişimi", "chart-type": "bar", variant: "card", items: [{ label: "1. hafta", value: 0, color: C.red }, { label: "2. hafta", value: 0, color: C.red }, { label: "3. hafta", value: 0, color: C.red }, { label: "4. hafta", value: 0, color: C.red }] })}

${mood("compact", C.red, "Antrenman sonrası")}`,
  },
  {
    id: "life-contracts",
    name: "Sözleşmeler & abonelikler",
    desc: "Handy, internet, sigorta, spor salonu: aylık maliyet, fesih (Kündigung) tarihleri, irtibat kartları ve fesih adımları.",
    category: "gunluk",
    icon: "fileText",
    color: C.orange,
    folder: "Gunluk_Yasam",
    keywords: ["sözleşme", "sözleşmeler", "vertrag", "verträge", "abonelik", "abo", "kündigung", "versicherung", "sigorta", "handyvertrag", "fesih"],
    title: () => "Sözleşmeler & abonelikler",
    parts: ["Aylık maliyet takibi", "Sözleşme tablosu", "Fesih geri sayımı", "Sağlayıcı kartları", "Fesih adımları"],
    design: { cover: "sand" },
    tags: "#sözleşme #almanya-yasam",
    body: (c) => `${expenses("Aylık sabit maliyetler", "", C.orange, "split", [
  { d: c.iso(), t: "Handy", c: "İletişim", a: "" },
  { d: c.iso(), t: "Internet", c: "İletişim", a: "" },
  { d: c.iso(), t: "Haftpflichtversicherung", c: "Sigorta", a: "" },
])}

## Sözleşmeler

${table(["Sözleşme", "Sağlayıcı", "Başlangıç", "Min. süre", "Fesih süresi (Frist)", "Müşteri no"], [["Handy", "", "", "24 ay", "1 ay", ""], ["Internet", "", "", "", "", ""], ["", "", "", "", "", ""]])}

${blk("data-countdown", { title: "En yakın fesih son günü", date: c.iso(60), color: C.orange, variant: "card" })}

## Sağlayıcılar

${contacts("Müşteri hizmetleri", [{ n: "Sağlayıcı", r: "Handy / Internet", x: "Kundennummer: " }], C.orange, "card")}

${toggle("Fesih (Kündigung) adımları", `${tasks("Fesih tarihini hesapla", "Yazılı fesih gönder (e-posta / Einschreiben)", "Onay (Kündigungsbestätigung) iste", "Son faturayı kontrol et")}\n\n${callout("tip", "card", "Kalıp: *Hiermit kündige ich meinen Vertrag (Kundennummer …) fristgerecht zum nächstmöglichen Zeitpunkt.*")}`)}`,
  },
  {
    id: "plan-schedule",
    name: "Saat saat gün programı",
    desc: "Zaman blokları (şu anki dilim vurgulu), boşluklar, günün 3 görevi, odak sayaçları ve kısa check-in.",
    category: "planlama",
    icon: "clock",
    color: C.blue,
    folder: "Gunluk_Yasam",
    keywords: ["program", "saat saat", "tagesplan", "zaman planı", "schedule", "zaman blokları", "time blocking"],
    title: (c) => `Program — ${c.long()}`,
    parts: ["Gün programı (bloklar)", "3 görev", "Sayaçlar", "Check-in"],
    design: { pattern: "lines" },
    tags: "#program",
    body: () => `${schedule("Zaman blokları", [
  ["07:00", "07:30", "Kalk · kahvaltı", C.yellow],
  ["07:30", "12:00", "", C.blue],
  ["12:00", "12:45", "Öğle arası", C.green],
  ["12:45", "16:30", "", C.blue],
  ["17:00", "17:45", "Almanca", C.purple],
  ["18:30", "19:30", "Spor", C.red],
  ["21:30", "22:00", "Yarını hazırla", C.gray],
], C.blue, "blocks")}

${cols(`## Bugün mutlaka\n\n${tasks("", "", "")}`, counters("Odak", [["Odak seansı (25 dk)", 6, 1], ["Su (bardak)", 8, 1]], C.blue, "dots"))}

${mood("compact", C.pink)}`,
  },
  {
    id: "me-journal",
    name: "Günlük (journal) & ruh hali",
    desc: "Ruh hali, enerji, uyku, iyi giden 3 şey ve yazma soruları; kısa ama her gün yazılabilir.",
    category: "kisisel",
    icon: "pen",
    color: C.pink,
    folder: "Kisisel",
    keywords: ["journal", "jurnal", "ruh hali", "duygu", "şükür", "mood", "hislerim"],
    title: (c) => `Journal — ${c.long()}`,
    parts: ["Check-in (ruh hali, enerji, uyku)", "Yazma soruları", "Alıntı", "Sayaçlar"],
    design: { cover: "peach", pattern: "lines" },
    tags: "#journal",
    body: () => `${mood("card", C.pink, "Şu an nasılım?")}

## Bugün ne oldu?



## Beni ne zorladı, nasıl baş ettim?



## Yarın kendime bir not



${blk("data-quote-block", { text: "Aklımda kalan bir cümle", author: "", variant: "leftbar", color: C.pink })}

${counters("Bugün", [["Ekransız dakika", 60, 15], ["Yürüyüş (bin adım)", 8, 1]], C.pink, "bar")}`,
  },
];

export const templateById = (id: string) => TEMPLATES.find((t) => t.id === id) || TEMPLATES[0];

/** The template whose keywords appear in the title (longest keyword wins), if any. */
export function suggestTemplate(title: string): NoteTemplate | null {
  const t = ` ${title.toLocaleLowerCase("tr")} `;
  let best: NoteTemplate | null = null;
  let bestLen = 0;
  for (const tpl of TEMPLATES)
    for (const k of tpl.keywords) {
      const re = new RegExp(`(^|[^\\p{L}])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "u");
      if (re.test(t) && k.length > bestLen) { best = tpl; bestLen = k.length; }
    }
  return best;
}

/** Full markdown of a new note built from a template. */
export function renderTemplate(tpl: NoteTemplate, title: string, now = new Date()): string {
  const c = makeCtx(title, now);
  const body = tpl.body(c).trim();
  const tags = tpl.tags ? `${tpl.tags}\n\n` : "";
  return `# ${title}\n\n${tags}${body}${body ? "\n" : ""}`;
}
