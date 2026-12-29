import { icons } from "./icons";
import { getLang, t, tn } from "./i18n";

/**
 * Sticker panel.
 *  - "Etiketler": label / stamp stickers generated as SVG (offline, no download)
 *  - "Emoji": system emoji turned into die-cut stickers with a white outline (offline)
 *  - "Kütüphane": Microsoft Fluent Emoji (MIT), ~1600 stickers in 3D / colour / flat styles.
 *    Only the name list (~70 KB, cached) and the thumbnails you scroll to are downloaded,
 *    and only while online. A sticker added to a note is saved into the vault (Ekler),
 *    so the note keeps working offline.
 */

export interface StickerPick {
  /** data: URL of the sticker image (PNG or SVG) */
  dataUrl: string;
  name: string;
}

import { STICKER_MIME } from "./stickerMime";
export { STICKER_MIME };

/* ---------------- 1. Label stickers (SVG, offline) ---------------- */
type Shape = "pill" | "burst" | "ribbon" | "stamp" | "tag" | "bubble" | "circle" | "note" | "badge" | "outline";
type LabelGroup = "Durum" | "Öğrenme" | "Ausbildung" | "Öncelik" | "Geri bildirim" | "Planlama";
interface LabelDef { text: string; shape: Shape; bg: string; fg: string; icon?: IconKey; group: LabelGroup }

/** Line icons (24×24, stroke based, Lucide style, ISC licence) drawn inside the labels instead of emoji. */
const LABEL_ICONS = {
  pen: `<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>`,
  grad: `<path d="M22 10 12 5 2 10l10 5 10-5Z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>`,
  clock: `<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>`,
  check: `<path d="M20 6 9 17l-5-5"/>`,
  checkCircle: `<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>`,
  repeat: `<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>`,
  bulb: `<path d="M9 18h6"/><path d="M10 22h4"/><path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14"/>`,
  help: `<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>`,
  alert: `<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>`,
  sigma: `<path d="M18 7V4H6l6 8-6 8h12v-3"/>`,
  book: `<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>`,
  square: `<rect x="3" y="3" width="18" height="18" rx="3"/>`,
  sparkles: `<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z"/><path d="M19 3v4"/><path d="M21 5h-4"/>`,
  star: `<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>`,
  pin: `<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>`,
  wrench: `<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>`,
  school: `<path d="M14 22v-4a2 2 0 1 0-4 0v4"/><path d="M18 10l4 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8l4-2"/><path d="M18 5v17"/><path d="m4 6 8-4 8 4"/><path d="M6 5v17"/><circle cx="12" cy="9" r="2"/>`,
  factory: `<path d="M2 20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8l-7 5V8l-7 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M17 18h1"/><path d="M12 18h1"/><path d="M7 18h1"/>`,
  calendar: `<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>`,
  target: `<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>`,
  flag: `<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>`,
  flask: `<path d="M10 2v7.31"/><path d="M14 9.3V2"/><path d="M8.5 2h7"/><path d="M14 9.3a6.5 6.5 0 1 1-4 0"/><path d="M5.52 16h12.96"/>`,
  code: `<path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/>`,
  zap: `<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>`,
  heart: `<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>`,
  thumbsUp: `<path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/>`,
  link: `<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>`,
  lock: `<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>`,
  bookmark: `<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>`,
  eye: `<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>`,
  info: `<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>`,
  x: `<path d="M18 6 6 18"/><path d="m6 6 12 12"/>`,
  rocket: `<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/>`,
  presentation: `<path d="M2 3h20"/><path d="M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3"/><path d="m7 21 5-5 5 5"/>`,
  users: `<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>`,
  coffee: `<path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><path d="M6 2v2"/><path d="M10 2v2"/><path d="M14 2v2"/>`,
  home: `<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>`,
  trend: `<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>`,
  cpu: `<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M15 2v2M15 20v2M2 15h2M2 9h2M20 15h2M20 9h2M9 2v2M9 20v2"/>`,
  globe: `<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>`,
  message: `<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>`,
  hourglass: `<path d="M5 22h14"/><path d="M5 2h14"/><path d="M17 22v-4.17a2 2 0 0 0-.59-1.42L12 12l-4.41 4.41A2 2 0 0 0 7 17.83V22"/><path d="M7 2v4.17a2 2 0 0 0 .59 1.42L12 12l4.41-4.41A2 2 0 0 0 17 6.17V2"/>`,
  ruler: `<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2"/><path d="m11.5 9.5 2-2"/><path d="m8.5 6.5 2-2"/><path d="m17.5 15.5 2-2"/>`,
  layers: `<path d="m12 2 10 5-10 5L2 7Z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>`,
  shield: `<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>`,
  trophy: `<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>`,
  arrowUp: `<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>`,
  arrowDown: `<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>`,
  minus: `<path d="M5 12h14"/>`,
  pause: `<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>`,
  play: `<polygon points="6 3 20 12 6 21 6 3"/>`,
  euro: `<path d="M4 10h12"/><path d="M4 14h9"/><path d="M19 6a7.7 7.7 0 0 0-5.2-2A7.9 7.9 0 0 0 6 12c0 4.4 3.5 8 7.8 8 2 0 3.8-.8 5.2-2"/>`,
  briefcase: `<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect x="2" y="6" width="20" height="14" rx="2"/>`,
  clipboard: `<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>`,
  search: `<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>`,
} as const;
type IconKey = keyof typeof LABEL_ICONS;

/* Order matters: stickers are referenced as "label:<index>" (recently used list), so new labels are only appended. */
const LABELS: LabelDef[] = [
  { text: "ÖNEMLİ!", shape: "burst", bg: "#ef4444", fg: "#fff", group: "Öncelik" },
  { text: "WICHTIG", shape: "stamp", bg: "#dc2626", fg: "#dc2626", group: "Öncelik" },
  { text: "Sınav", shape: "ribbon", bg: "#7c3aed", fg: "#fff", icon: "pen", group: "Öğrenme" },
  { text: "Prüfung", shape: "pill", bg: "#4f46e5", fg: "#fff", icon: "grad", group: "Öğrenme" },
  { text: "Deadline", shape: "tag", bg: "#f97316", fg: "#fff", icon: "clock", group: "Planlama" },
  { text: "Tamamlandı", shape: "stamp", bg: "#16a34a", fg: "#16a34a", icon: "check", group: "Durum" },
  { text: "Erledigt", shape: "pill", bg: "#22c55e", fg: "#fff", icon: "checkCircle", group: "Durum" },
  { text: "Tekrar et", shape: "bubble", bg: "#0ea5e9", fg: "#fff", icon: "repeat", group: "Öğrenme" },
  { text: "Fikir!", shape: "bubble", bg: "#facc15", fg: "#422006", icon: "bulb", group: "Geri bildirim" },
  { text: "Soru?", shape: "bubble", bg: "#a855f7", fg: "#fff", icon: "help", group: "Geri bildirim" },
  { text: "Dikkat", shape: "tag", bg: "#eab308", fg: "#422006", icon: "alert", group: "Öncelik" },
  { text: "Formül", shape: "ribbon", bg: "#0f766e", fg: "#fff", icon: "sigma", group: "Öğrenme" },
  { text: "Hausaufgabe", shape: "note", bg: "#fde68a", fg: "#78350f", icon: "book", group: "Ausbildung" },
  { text: "TODO", shape: "pill", bg: "#111827", fg: "#fff", icon: "square", group: "Durum" },
  { text: "Harika!", shape: "burst", bg: "#ec4899", fg: "#fff", icon: "sparkles", group: "Geri bildirim" },
  { text: "Super!", shape: "burst", bg: "#f59e0b", fg: "#fff", icon: "star", group: "Geri bildirim" },
  { text: "Yeni", shape: "circle", bg: "#2563eb", fg: "#fff", group: "Durum" },
  { text: "Neu", shape: "circle", bg: "#10b981", fg: "#fff", group: "Durum" },
  { text: "Özet", shape: "ribbon", bg: "#334155", fg: "#fff", icon: "pin", group: "Öğrenme" },
  { text: "Pratik", shape: "tag", bg: "#06b6d4", fg: "#fff", icon: "wrench", group: "Ausbildung" },
  { text: "Berufsschule", shape: "pill", bg: "#9333ea", fg: "#fff", icon: "school", group: "Ausbildung" },
  { text: "Betrieb", shape: "pill", bg: "#0284c7", fg: "#fff", icon: "factory", group: "Ausbildung" },
  { text: "Haftaya", shape: "note", bg: "#bfdbfe", fg: "#1e3a8a", icon: "calendar", group: "Planlama" },
  { text: "Hedef", shape: "circle", bg: "#e11d48", fg: "#fff", icon: "target", group: "Planlama" },
  { text: "Kolay", shape: "pill", bg: "#86efac", fg: "#14532d", group: "Öğrenme" },
  { text: "Orta", shape: "pill", bg: "#fde047", fg: "#713f12", group: "Öğrenme" },
  { text: "Zor", shape: "pill", bg: "#fca5a5", fg: "#7f1d1d", group: "Öğrenme" },
  { text: "Bitti", shape: "stamp", bg: "#9333ea", fg: "#9333ea", icon: "sparkles", group: "Durum" },
  { text: "Taslak", shape: "stamp", bg: "#64748b", fg: "#64748b", group: "Durum" },
  { text: "Onaylandı", shape: "stamp", bg: "#0d9488", fg: "#0d9488", icon: "check", group: "Durum" },
  // v0.10.2 — more labels with line icons
  { text: "Devam ediyor", shape: "badge", bg: "#2563eb", fg: "#fff", icon: "play", group: "Durum" },
  { text: "Beklemede", shape: "badge", bg: "#94a3b8", fg: "#fff", icon: "pause", group: "Durum" },
  { text: "İptal", shape: "badge", bg: "#64748b", fg: "#fff", icon: "x", group: "Durum" },
  { text: "Kontrol et", shape: "outline", bg: "#0ea5e9", fg: "#0369a1", icon: "search", group: "Durum" },
  { text: "In Arbeit", shape: "outline", bg: "#f59e0b", fg: "#b45309", icon: "hourglass", group: "Durum" },
  { text: "Gelesen", shape: "outline", bg: "#16a34a", fg: "#15803d", icon: "eye", group: "Durum" },
  { text: "Yüksek", shape: "badge", bg: "#dc2626", fg: "#fff", icon: "arrowUp", group: "Öncelik" },
  { text: "Normal", shape: "badge", bg: "#f59e0b", fg: "#fff", icon: "minus", group: "Öncelik" },
  { text: "Düşük", shape: "badge", bg: "#16a34a", fg: "#fff", icon: "arrowDown", group: "Öncelik" },
  { text: "ACİL", shape: "stamp", bg: "#b91c1c", fg: "#b91c1c", icon: "zap", group: "Öncelik" },
  { text: "Dringend", shape: "tag", bg: "#e11d48", fg: "#fff", icon: "alert", group: "Öncelik" },
  { text: "Gizli", shape: "outline", bg: "#334155", fg: "#334155", icon: "lock", group: "Öncelik" },
  { text: "Tanım", shape: "ribbon", bg: "#2563eb", fg: "#fff", icon: "book", group: "Öğrenme" },
  { text: "Örnek", shape: "tag", bg: "#14b8a6", fg: "#fff", icon: "layers", group: "Öğrenme" },
  { text: "Ezberle", shape: "bubble", bg: "#f43f5e", fg: "#fff", icon: "bookmark", group: "Öğrenme" },
  { text: "Merke dir!", shape: "note", bg: "#fecaca", fg: "#7f1d1d", icon: "pin", group: "Öğrenme" },
  { text: "Kural", shape: "badge", bg: "#7c3aed", fg: "#fff", icon: "ruler", group: "Öğrenme" },
  { text: "Deney", shape: "pill", bg: "#0891b2", fg: "#fff", icon: "flask", group: "Öğrenme" },
  { text: "Kod", shape: "badge", bg: "#0f172a", fg: "#fff", icon: "code", group: "Öğrenme" },
  { text: "Kaynak", shape: "outline", bg: "#6366f1", fg: "#4338ca", icon: "link", group: "Öğrenme" },
  { text: "Almanca", shape: "pill", bg: "#1d4ed8", fg: "#fff", icon: "globe", group: "Öğrenme" },
  { text: "Lernfeld", shape: "ribbon", bg: "#9333ea", fg: "#fff", icon: "layers", group: "Ausbildung" },
  { text: "Berichtsheft", shape: "note", bg: "#ddd6fe", fg: "#4c1d95", icon: "clipboard", group: "Ausbildung" },
  { text: "Ausbilder", shape: "pill", bg: "#0f766e", fg: "#fff", icon: "users", group: "Ausbildung" },
  { text: "Elektrik", shape: "tag", bg: "#eab308", fg: "#422006", icon: "zap", group: "Ausbildung" },
  { text: "SPS", shape: "badge", bg: "#0369a1", fg: "#fff", icon: "cpu", group: "Ausbildung" },
  { text: "Sicherheit", shape: "outline", bg: "#dc2626", fg: "#b91c1c", icon: "shield", group: "Ausbildung" },
  { text: "Projekt", shape: "pill", bg: "#7c3aed", fg: "#fff", icon: "briefcase", group: "Ausbildung" },
  { text: "Sunum", shape: "tag", bg: "#db2777", fg: "#fff", icon: "presentation", group: "Ausbildung" },
  { text: "Bugün", shape: "badge", bg: "#ea580c", fg: "#fff", icon: "calendar", group: "Planlama" },
  { text: "Bu hafta", shape: "badge", bg: "#0284c7", fg: "#fff", icon: "calendar", group: "Planlama" },
  { text: "Sonra", shape: "outline", bg: "#64748b", fg: "#475569", icon: "clock", group: "Planlama" },
  { text: "Toplantı", shape: "pill", bg: "#4f46e5", fg: "#fff", icon: "users", group: "Planlama" },
  { text: "Mola", shape: "bubble", bg: "#a16207", fg: "#fff", icon: "coffee", group: "Planlama" },
  { text: "Evde", shape: "tag", bg: "#16a34a", fg: "#fff", icon: "home", group: "Planlama" },
  { text: "Bütçe", shape: "outline", bg: "#059669", fg: "#047857", icon: "euro", group: "Planlama" },
  { text: "Başla!", shape: "burst", bg: "#2563eb", fg: "#fff", icon: "rocket", group: "Planlama" },
  { text: "Kilometre taşı", shape: "ribbon", bg: "#b45309", fg: "#fff", icon: "flag", group: "Planlama" },
  { text: "Çok iyi", shape: "burst", bg: "#16a34a", fg: "#fff", icon: "thumbsUp", group: "Geri bildirim" },
  { text: "Gut gemacht", shape: "badge", bg: "#0d9488", fg: "#fff", icon: "trophy", group: "Geri bildirim" },
  { text: "Favori", shape: "circle", bg: "#e11d48", fg: "#fff", icon: "heart", group: "Geri bildirim" },
  { text: "İlerleme", shape: "pill", bg: "#059669", fg: "#fff", icon: "trend", group: "Geri bildirim" },
  { text: "Not", shape: "bubble", bg: "#64748b", fg: "#fff", icon: "message", group: "Geri bildirim" },
  { text: "Bilgi", shape: "outline", bg: "#2563eb", fg: "#1d4ed8", icon: "info", group: "Geri bildirim" },
  { text: "Kazanım", shape: "stamp", bg: "#ca8a04", fg: "#a16207", icon: "trophy", group: "Geri bildirim" },
];
const LABEL_GROUPS: LabelGroup[] = ["Durum", "Öncelik", "Öğrenme", "Ausbildung", "Planlama", "Geri bildirim"];

/** German text for the Turkish label stickers (the German ones keep their text). */
const LABEL_DE: Record<string, string> = {"ÖNEMLİ!":"WICHTIG!","Sınav":"Prüfung","Tamamlandı":"Erledigt","Tekrar et":"Wiederholen","Fikir!":"Idee!","Soru?":"Frage?","Dikkat":"Achtung","Formül":"Formel","Harika!":"Super!","Yeni":"Neu","Özet":"Überblick","Pratik":"Praxis","Haftaya":"Nächste Woche","Hedef":"Ziel","Kolay":"Leicht","Orta":"Mittel","Zor":"Schwer","Bitti":"Fertig","Taslak":"Entwurf","Onaylandı":"Genehmigt","Devam ediyor":"In Arbeit","Beklemede":"Wartet","İptal":"Abgesagt","Kontrol et":"Prüfen","Yüksek":"Hoch","Düşük":"Niedrig","ACİL":"DRINGEND","Gizli":"Vertraulich","Tanım":"Definition","Örnek":"Beispiel","Ezberle":"Einprägen","Kural":"Regel","Deney":"Experiment","Kod":"Code","Kaynak":"Quelle","Almanca":"Deutsch","Sunum":"Präsentation","Bugün":"Heute","Bu hafta":"Diese Woche","Sonra":"Später","Toplantı":"Besprechung","Mola":"Pause","Evde":"Zu Hause","Bütçe":"Budget","Başla!":"Los geht's!","Kilometre taşı":"Meilenstein","Çok iyi":"Sehr gut","Favori":"Favorit","İlerleme":"Fortschritt","Not":"Notiz","Bilgi":"Info","Kazanım":"Erfolg"};
/** Display names of the groups, emoji groups and library filters (their Turkish names stay the ids). */
const NAME_KEYS: Record<string, string> = {"Durum":"sticker.grpStatus","Öğrenme":"sticker.grpLearning","Ausbildung":"sticker.grpAusbildung","Öncelik":"sticker.grpPriority","Geri bildirim":"sticker.grpFeedback","Planlama":"sticker.grpPlanning","Yüzler":"sticker.emFaces","El & insan":"sticker.emHands","Kalpler & semboller":"sticker.emHearts","Okul & iş":"sticker.emSchool","Doğa & hava":"sticker.emNature","Yiyecek":"sticker.emFood","Etkinlik & seyahat":"sticker.emEvents","Yüz":"sticker.fFace","Kalp":"sticker.fHeart","Hayvan":"sticker.fAnimal","Doğa":"sticker.fNature","Simge":"sticker.fSymbol","Spor & eğlence":"sticker.fSport","Ulaşım":"sticker.fTransport","Bayrak":"sticker.fFlag"};
const shownName = (id: string): string => (NAME_KEYS[id] ? t(NAME_KEYS[id] as Parameters<typeof t>[0]) : id);
const LABEL_EN: Record<string, string> = {"ÖNEMLİ!":"IMPORTANT!","Sınav":"Exam","Tamamlandı":"Done","Tekrar et":"Review","Fikir!":"Idea!","Soru?":"Question?","Dikkat":"Caution","Formül":"Formula","Harika!":"Great!","Yeni":"New","Özet":"Summary","Pratik":"Practice","Haftaya":"Next week","Hedef":"Goal","Kolay":"Easy","Orta":"Medium","Zor":"Hard","Bitti":"Finished","Taslak":"Draft","Onaylandı":"Approved","Devam ediyor":"In progress","Beklemede":"Waiting","İptal":"Cancelled","Kontrol et":"Check","Yüksek":"High","Düşük":"Low","ACİL":"URGENT","Gizli":"Confidential","Tanım":"Definition","Örnek":"Example","Ezberle":"Memorise","Kural":"Rule","Deney":"Experiment","Kod":"Code","Kaynak":"Source","Almanca":"German","Sunum":"Presentation","Bugün":"Today","Bu hafta":"This week","Sonra":"Later","Toplantı":"Meeting","Mola":"Break","Evde":"At home","Bütçe":"Budget","Başla!":"Let’s go!","Kilometre taşı":"Milestone","Çok iyi":"Very good","Favori":"Favourite","İlerleme":"Progress","Not":"Note","Bilgi":"Info","Kazanım":"Win"};
const LABEL_AZ: Record<string, string> = {"ÖNEMLİ!":"VACİB!","Sınav":"İmtahan","Tamamlandı":"Tamamlandı","Tekrar et":"Təkrarla","Fikir!":"Fikir!","Soru?":"Sual?","Dikkat":"Diqqət","Formül":"Düstur","Harika!":"Əla!","Yeni":"Yeni","Özet":"Xülasə","Pratik":"Məşq","Haftaya":"Gələn həftə","Hedef":"Hədəf","Kolay":"Asan","Orta":"Orta","Zor":"Çətin","Bitti":"Bitdi","Taslak":"Qaralama","Onaylandı":"Təsdiqləndi","Devam ediyor":"Davam edir","Beklemede":"Gözləmədə","İptal":"Ləğv","Kontrol et":"Yoxla","Yüksek":"Yüksək","Düşük":"Aşağı","ACİL":"TƏCİLİ","Gizli":"Gizli","Tanım":"Tərif","Örnek":"Nümunə","Ezberle":"Əzbərlə","Kural":"Qayda","Deney":"Təcrübə","Kod":"Kod","Kaynak":"Mənbə","Almanca":"Alman dili","Sunum":"Təqdimat","Bugün":"Bu gün","Bu hafta":"Bu həftə","Sonra":"Sonra","Toplantı":"Görüş","Mola":"Fasilə","Evde":"Evdə","Bütçe":"Büdcə","Başla!":"Başla!","Kilometre taşı":"Mərhələ","Çok iyi":"Çox yaxşı","Favori":"Sevimli","İlerleme":"İrəliləyiş","Not":"Qeyd","Bilgi":"Məlumat","Kazanım":"Uğur"};
const LABEL_LANGS: Partial<Record<string, Record<string, string>>> = { de: LABEL_DE, en: LABEL_EN, az: LABEL_AZ };
const labelText = (d: LabelDef): string => LABEL_LANGS[getLang()]?.[d.text] || d.text;
const shownLabel = (d: LabelDef): LabelDef => ({ ...d, text: labelText(d) });

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

let measureCtx: CanvasRenderingContext2D | null = null;
/** Real text width of a label (bold Segoe UI), so icons never touch the words; falls back to an estimate without canvas. */
function measureLabel(text: string, fs: number): number {
  try {
    measureCtx ||= document.createElement("canvas").getContext("2d");
    if (measureCtx) {
      measureCtx.font = `800 ${fs}px "Segoe UI", Arial, sans-serif`;
      const w = measureCtx.measureText(text).width;
      if (w > 0) return Math.ceil(w) + 2;
    }
  } catch {
    /* estimate below */
  }
  return [...text].length * fs * 0.64;
}

function labelSvg(d: LabelDef): string {
  const fs = 26;
  const len = [...d.text].length;
  const textW = Math.max(d.icon ? 24 : 60, measureLabel(d.text, fs) + (d.shape === "stamp" ? len * 1.5 : 0));
  const iconS = d.icon ? 26 : 0;
  const gap = d.icon ? 9 : 0;
  const contentW = textW + iconS + gap;
  const font = `font-family="Segoe UI, Arial, sans-serif" font-weight="800"`;
  const shadow = `<filter id="s" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-opacity=".28"/></filter>`;
  const outline = `stroke="#fff" stroke-width="6" paint-order="stroke" stroke-linejoin="round"`;
  let w = contentW + 56;
  let h = 70;
  let body = "";
  switch (d.shape) {
    case "pill":
      body = `<rect x="6" y="6" width="${w - 12}" height="${h - 12}" rx="${(h - 12) / 2}" fill="${d.bg}" ${outline}/>`;
      break;
    case "badge":
      body = `<rect x="6" y="6" width="${w - 12}" height="${h - 12}" rx="12" fill="${d.bg}" ${outline}/><rect x="12" y="12" width="${w - 24}" height="${(h - 24) / 2}" rx="8" fill="#fff" fill-opacity=".14"/>`;
      break;
    case "outline":
      body = `<rect x="6" y="6" width="${w - 12}" height="${h - 12}" rx="${(h - 12) / 2}" fill="#fff" ${outline}/><rect x="9" y="9" width="${w - 18}" height="${h - 18}" rx="${(h - 18) / 2}" fill="${d.bg}" fill-opacity=".10" stroke="${d.bg}" stroke-width="3"/>`;
      break;
    case "tag":
      body = `<path d="M 6 ${h / 2} L 30 6 H ${w - 10} a 8 8 0 0 1 8 8 V ${h - 14} a 8 8 0 0 1 -8 8 H 30 Z" fill="${d.bg}" ${outline}/><circle cx="30" cy="${h / 2}" r="5" fill="#fff"/>`;
      break;
    case "ribbon":
      body = `<path d="M 6 10 H ${w - 6} L ${w - 22} ${h / 2} L ${w - 6} ${h - 10} H 6 L 22 ${h / 2} Z" fill="${d.bg}" ${outline}/>`;
      break;
    case "bubble":
      h = 84;
      body = `<path d="M 18 6 H ${w - 18} a 12 12 0 0 1 12 12 V ${h - 34} a 12 12 0 0 1 -12 12 H 46 L 26 ${h - 6} L 30 ${h - 22} H 18 a 12 12 0 0 1 -12 -12 V 18 a 12 12 0 0 1 12 -12 Z" fill="${d.bg}" ${outline}/>`;
      break;
    case "note":
      h = 90;
      w = Math.max(w, 150);
      body = `<rect x="8" y="8" width="${w - 16}" height="${h - 16}" rx="4" fill="${d.bg}" ${outline} transform="rotate(-2 ${w / 2} ${h / 2})"/><rect x="${w / 2 - 26}" y="2" width="52" height="16" rx="2" fill="#fff" fill-opacity=".7" transform="rotate(3 ${w / 2} 10)"/>`;
      break;
    case "circle": {
      const r = Math.max(48, contentW / 2 + 14);
      w = h = r * 2 + 12;
      body = `<circle cx="${w / 2}" cy="${h / 2}" r="${r}" fill="${d.bg}" ${outline}/><circle cx="${w / 2}" cy="${h / 2}" r="${r - 8}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2" stroke-dasharray="4 5"/>`;
      break;
    }
    case "burst": {
      const r = Math.max(58, contentW / 2 + 20);
      w = h = r * 2 + 16;
      const cx = w / 2;
      const pts: string[] = [];
      for (let i = 0; i < 28; i++) {
        const a = (Math.PI * 2 * i) / 28;
        const rr = i % 2 ? r * 0.84 : r;
        pts.push(`${(cx + Math.cos(a) * rr).toFixed(1)},${(cx + Math.sin(a) * rr).toFixed(1)}`);
      }
      body = `<polygon points="${pts.join(" ")}" fill="${d.bg}" ${outline}/>`;
      break;
    }
    case "stamp":
      h = 78;
      body = `<g transform="rotate(-6 ${w / 2} ${h / 2})"><rect x="8" y="10" width="${w - 16}" height="${h - 20}" rx="10" fill="#fff" fill-opacity=".85" stroke="${d.bg}" stroke-width="5"/><rect x="15" y="17" width="${w - 30}" height="${h - 34}" rx="6" fill="none" stroke="${d.bg}" stroke-width="2"/></g>`;
      break;
  }
  const rot = d.shape === "stamp" ? `transform="rotate(-6 ${w / 2} ${h / 2})"` : "";
  const cy = d.shape === "bubble" ? (h - 22) / 2 + 2 : h / 2;
  // icon on the left, text to its right; the pair is centred as one unit
  const left = w / 2 - contentW / 2;
  const iconSvg = d.icon
    ? `<g transform="translate(${left.toFixed(1)} ${(cy - iconS / 2).toFixed(1)}) scale(${iconS / 24})" fill="none" stroke="${d.fg}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${LABEL_ICONS[d.icon]}</g>`
    : "";
  const text = `<text x="${(left + iconS + gap + textW / 2).toFixed(1)}" y="${cy}" dominant-baseline="central" text-anchor="middle" font-size="${fs}" ${font} fill="${d.fg}" ${d.shape === "stamp" ? 'letter-spacing="1.5"' : ""}>${esc(d.text)}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h + 8}" viewBox="0 0 ${w} ${h + 8}"><defs>${shadow}</defs><g filter="url(#s)">${body}<g ${rot}>${iconSvg}${text}</g></g></svg>`;
}

const svgToDataUrl = (svg: string) => `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;

/* ---------------- 2. System emoji → die-cut sticker (offline) ---------------- */
const EMOJI_GROUPS: [string, string][] = [
  ["Yüzler", "😀 😃 😄 😁 😆 😅 🤣 😂 🙂 😉 😊 😇 🥰 😍 🤩 😘 😋 😜 🤪 🤓 😎 🥳 🤔 🤨 😐 😴 😮 🤯 😱 😭 😤 😡 🥺 😬 🙄 😏 🤗 🫡 🤫 🤐 😷 🤒 🥵 🥶 😵 🤠 👻 💀 🤖 👽 💩"],
  ["El & insan", "👍 👎 👏 🙌 🙏 💪 ✌️ 🤞 👌 🤙 👋 ✍️ 👀 🧠 🫶 🤝 👆 👉 ☝️ 🧑‍🎓 🧑‍🏫 🧑‍💻 🧑‍🔧 🧑‍🏭 🦸 🧙"],
  ["Kalpler & semboller", "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💖 💯 ✅ ❌ ⭐ 🌟 ✨ ⚡ 🔥 💥 💫 ❗ ❓ ⚠️ 🚫 ♻️ 🔔 💬 💭 🏁 🎯 🔒 🔑 📌 📍"],
  ["Okul & iş", "📚 📖 📝 ✏️ 🖊️ 📐 📏 📎 🗂️ 📁 📅 📆 🗓️ ⏰ ⏳ 🎓 🏫 🧮 🔬 🧪 💡 🖥️ 💻 ⌨️ 🖱️ 🔌 🔋 🛠️ 🔧 🔩 ⚙️ 🧰 📊 📈 📉 🏭 💼 🧾 📦 🚀"],
  ["Doğa & hava", "🌞 🌝 🌙 ⭐ ☁️ 🌧️ ⛈️ ❄️ ☃️ 🌈 🌊 🌋 🌵 🌴 🌲 🍀 🌷 🌸 🌻 🌹 🍁 🍄 🐶 🐱 🦊 🐻 🐼 🐨 🐯 🦁 🐸 🐵 🐧 🦉 🦄 🐝 🦋 🐢 🐙 🐳"],
  ["Yiyecek", "🍎 🍊 🍋 🍌 🍉 🍇 🍓 🍒 🥑 🥕 🌽 🥨 🥐 🍞 🧀 🍕 🍔 🍟 🌭 🌮 🥙 🍝 🍣 🍩 🍪 🎂 🍰 🍫 🍿 ☕ 🧋 🥤 🍺"],
  ["Etkinlik & seyahat", "🎉 🎊 🎈 🎁 🏆 🥇 🥈 🥉 🏅 ⚽ 🏀 🎮 🎧 🎵 🎨 📷 🎬 🚗 🚲 🚆 ✈️ 🗺️ 🏠 🏢 🇩🇪 🇹🇷 🇪🇺 🌍"],
];

async function emojiToDataUrl(emoji: string, size = 180): Promise<string> {
  const pad = 16;
  const c = document.createElement("canvas");
  c.width = c.height = size + pad * 2;
  const g = c.getContext("2d")!;
  const glyph = document.createElement("canvas");
  glyph.width = glyph.height = c.width;
  const gg = glyph.getContext("2d")!;
  gg.textAlign = "center";
  gg.textBaseline = "middle";
  gg.font = `${size * 0.82}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
  gg.fillText(emoji, c.width / 2, c.height / 2 + size * 0.04);
  // white die-cut outline: stamp the glyph's silhouette around in a circle, then paint it white
  const outline = document.createElement("canvas");
  outline.width = outline.height = c.width;
  const og = outline.getContext("2d")!;
  const r = 7;
  for (let a = 0; a < 360; a += 15) {
    og.drawImage(glyph, Math.cos((a * Math.PI) / 180) * r, Math.sin((a * Math.PI) / 180) * r);
  }
  og.globalCompositeOperation = "source-in";
  og.fillStyle = "#ffffff";
  og.fillRect(0, 0, outline.width, outline.height);
  g.shadowColor = "rgba(0,0,0,.28)";
  g.shadowBlur = 8;
  g.shadowOffsetY = 3;
  g.drawImage(outline, 0, 0);
  g.shadowColor = "transparent";
  g.drawImage(glyph, 0, 0);
  return c.toDataURL("image/png");
}

/* ---------------- 3. Online library: Fluent Emoji (MIT) ---------------- */
const LIB_LIST_URL = "https://api.iconify.design/collection?prefix=fluent-emoji";
const LIB_CACHE_KEY = "lernkern_sticker_lib_v1";
const CDN = "https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets";
type LibStyle = "3d" | "color" | "flat";
const SKIN = /-(light|medium-light|medium|medium-dark|dark)$/;

/** Turkish quick filters → English name fragments of the library. */
const LIB_FILTERS: [string, string[]][] = [
  ["Yüz", ["face", "smil", "grin", "cry", "laugh", "wink", "kiss", "pout"]],
  ["Kalp", ["heart"]],
  ["Hayvan", ["cat", "dog", "fox", "bear", "panda", "lion", "tiger", "rabbit", "monkey", "bird", "owl", "penguin", "fish", "whale", "dolphin", "unicorn", "horse", "cow", "pig", "frog", "turtle", "snake", "honeybee", "butterfly", "octopus", "koala", "hamster", "mouse-face", "chick", "duck", "dragon", "dinosaur", "sauropod", "t-rex"]],
  ["Yiyecek", ["apple", "banana", "pizza", "burger", "hamburger", "cake", "cookie", "coffee", "bread", "cheese", "taco", "sushi", "doughnut", "chocolate", "ice-cream", "strawberry", "watermelon", "grapes", "avocado", "carrot", "pretzel", "croissant", "popcorn", "tea", "beer"]],
  ["Okul & iş", ["book", "pencil", "pen", "memo", "notebook", "graduation", "school", "laptop", "computer", "keyboard", "calendar", "clipboard", "paperclip", "pushpin", "ruler", "abacus", "microscope", "test-tube", "light-bulb", "briefcase", "chart", "file", "folder", "card-index", "envelope", "gear", "wrench", "hammer", "toolbox", "battery", "plug", "rocket", "trophy"]],
  ["Doğa", ["sun", "moon", "star", "cloud", "rain", "snow", "rainbow", "fire", "water", "wave", "tree", "flower", "leaf", "clover", "cactus", "tulip", "rose", "sunflower", "blossom", "mushroom", "globe", "volcano", "mountain"]],
  ["Simge", ["check", "cross-mark", "warning", "exclamation", "question", "hundred", "sparkle", "collision", "bell", "lock", "key", "link", "recycl", "arrow", "pin"]],
  ["Spor & eğlence", ["ball", "soccer", "basketball", "trophy", "medal", "party", "balloon", "confetti", "gift", "video-game", "headphone", "musical", "guitar", "artist", "camera", "clapper"]],
  ["Ulaşım", ["car", "bus", "train", "airplane", "bicycle", "rocket", "ship", "taxi", "tram", "motor", "truck"]],
  ["Bayrak", ["flag-"]],
];

let libNames: string[] | null = null;

async function loadLibrary(): Promise<string[]> {
  if (libNames) return libNames;
  const cached = localStorage.getItem(LIB_CACHE_KEY);
  if (cached) {
    try {
      libNames = JSON.parse(cached);
      if (Array.isArray(libNames) && libNames.length > 100) return libNames;
    } catch {
      /* refetch */
    }
  }
  const res = await fetch(LIB_LIST_URL);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const j = await res.json();
  const all: string[] = [...(j.uncategorized || []), ...Object.values<string[]>(j.categories || {}).flat()];
  libNames = Array.from(new Set(all.filter((n) => !SKIN.test(n)))).sort();
  try {
    localStorage.setItem(LIB_CACHE_KEY, JSON.stringify(libNames));
  } catch {
    /* storage full: keep in memory only */
  }
  return libNames;
}

function libUrls(name: string, style: LibStyle): string[] {
  const words = name.split("-");
  const folderRaw = words.join(" ");
  const folder = encodeURIComponent(folderRaw.charAt(0).toUpperCase() + folderRaw.slice(1));
  const file = words.join("_");
  const iconify = `https://api.iconify.design/${style === "flat" ? "fluent-emoji-flat" : "fluent-emoji"}/${name}.svg`;
  if (style === "3d") {
    return [`${CDN}/${folder}/3D/${file}_3d.png`, `${CDN}/${folder}/Default/3D/${file}_3d_default.png`, iconify];
  }
  return [iconify];
}

async function urlToDataUrl(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  return await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

async function fetchLibSticker(name: string, style: LibStyle): Promise<string> {
  let lastErr: unknown = null;
  for (const u of libUrls(name, style)) {
    try {
      return await urlToDataUrl(u);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr ?? new Error(t("sticker.notFound"));
}

/* ---------------- recents ---------------- */
const RECENT_KEY = "lernkern_sticker_recent";
interface RecentEntry { key: string; thumb: string }
function getRecents(): RecentEntry[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
  } catch {
    return [];
  }
}
function pushRecent(e: RecentEntry) {
  const list = [e, ...getRecents().filter((x) => x.key !== e.key)].slice(0, 16);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

/** Resolves a sticker key ("label:3", "emoji:😀", "lib:3d:rocket") to an image data URL. */
export async function resolveStickerKey(key: string): Promise<StickerPick> {
  const [kind, ...rest] = key.split(":");
  if (kind === "label") {
    const d = LABELS[Number(rest[0])];
    return { dataUrl: svgToDataUrl(labelSvg(shownLabel(d))), name: `etiket-${d.text}.svg` };
  }
  if (kind === "emoji") {
    const em = rest.join(":");
    return { dataUrl: await emojiToDataUrl(em), name: "emoji-sticker.png" };
  }
  const style = rest[0] as LibStyle;
  const name = rest.slice(1).join(":");
  const dataUrl = await fetchLibSticker(name, style);
  const ext = dataUrl.startsWith("data:image/png") ? "png" : "svg";
  return { dataUrl, name: `sticker-${name}.${ext}` };
}

/* ---------------- panel UI ---------------- */
let panelEl: HTMLElement | null = null;

export function closeStickerPanel() {
  panelEl?.remove();
  panelEl = null;
}

export function isStickerPanelOpen() {
  return !!panelEl;
}

export function openStickerPanel(onPick: (key: string, thumb: string) => void) {
  if (panelEl) {
    closeStickerPanel();
    return;
  }
  const el = document.createElement("aside");
  el.className = "sticker-panel";
  el.innerHTML = `
    <div class="stk-head">
      <span class="stk-title">${icons.star}<span>${t("sticker.title")}</span></span>
      <button class="stk-x" title="${t("sticker.closeEsc")}">${icons.close}</button>
    </div>
    <div class="stk-tabs">
      <button class="stk-tab on" data-tab="labels">${t("sticker.tabLabels")}</button>
      <button class="stk-tab" data-tab="emoji">${t("sticker.tabEmoji")}</button>
      <button class="stk-tab" data-tab="lib">${t("sticker.tabLib")} <span class="stk-net">${t("sticker.online")}</span></button>
    </div>
    <div class="stk-tools"></div>
    <div class="stk-body"></div>
    <div class="stk-foot">${t("sticker.foot")}</div>`;
  document.body.appendChild(el);
  panelEl = el;
  const body = el.querySelector<HTMLElement>(".stk-body")!;
  const tools = el.querySelector<HTMLElement>(".stk-tools")!;
  el.querySelector(".stk-x")?.addEventListener("click", closeStickerPanel);
  el.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeStickerPanel();
  });

  const wireTiles = () => {
    body.querySelectorAll<HTMLElement>("[data-stk]").forEach((tile) => {
      tile.draggable = true;
      tile.addEventListener("click", () => {
        const thumb = tile.dataset.thumb || "";
        pushRecent({ key: tile.dataset.stk!, thumb });
        onPick(tile.dataset.stk!, thumb);
      });
      tile.addEventListener("dragstart", (e) => {
        e.dataTransfer?.setData(STICKER_MIME, tile.dataset.stk!);
        if (e.dataTransfer) e.dataTransfer.effectAllowed = "copy";
        pushRecent({ key: tile.dataset.stk!, thumb: tile.dataset.thumb || "" });
      });
    });
  };

  const recentsHtml = () => {
    const rec = getRecents();
    if (!rec.length) return "";
    return `<div class="stk-sec">${t("colors.recent")}</div><div class="stk-grid">${rec
      .map((r) =>
        r.key.startsWith("emoji:")
          ? `<button class="stk-tile stk-emoji" data-stk="${esc(r.key)}" data-thumb="">${esc(r.key.slice(6))}</button>`
          : `<button class="stk-tile" data-stk="${esc(r.key)}" data-thumb="${esc(r.thumb)}"><img src="${esc(r.thumb)}" loading="lazy" alt=""/></button>`
      )
      .join("")}</div>`;
  };

  const showLabels = () => {
    tools.innerHTML = `<div class="stk-search">${icons.search}<input placeholder="${t("sticker.searchLabels")}" /></div>`;
    const input = tools.querySelector("input")!;
    const draw = () => {
      const q = input.value.trim().toLocaleLowerCase();
      const tile = (d: LabelDef) => {
        const i = LABELS.indexOf(d);
        const url = svgToDataUrl(labelSvg(shownLabel(d)));
        return `<button class="stk-tile" data-stk="label:${i}" data-thumb="${url}" title="${esc(labelText(d))}"><img src="${url}" alt=""/></button>`;
      };
      // in German a translated Turkish label can repeat a German one (Sınav → Prüfung): show it once
      const seen = new Set<string>();
      const unique = LABELS.filter((d) => {
        const k = labelText(d).toLocaleLowerCase().replace(/[^\p{L}]/gu, "");
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      const hit = (s: string) => s.toLocaleLowerCase().includes(q);
      const sections = LABEL_GROUPS.map((g) => {
        const list = unique.filter((d) => d.group === g && (!q || hit(labelText(d)) || hit(d.text) || hit(shownName(g)) || hit(g)));
        return list.length ? `<div class="stk-sec">${esc(shownName(g))}</div><div class="stk-grid stk-grid-wide">${list.map(tile).join("")}</div>` : "";
      }).join("");
      body.innerHTML = (q ? "" : recentsHtml()) + (sections || `<div class="stk-loading">${t("sticker.noLabels")}</div>`);
      wireTiles();
    };
    input.addEventListener("input", draw);
    input.addEventListener("keydown", (e) => e.stopPropagation());
    draw();
  };

  const showEmoji = () => {
    tools.innerHTML = `<div class="stk-search">${icons.search}<input placeholder="${t("sticker.searchEmoji")}" /></div>`;
    const input = tools.querySelector("input")!;
    const draw = () => {
      const q = input.value.trim();
      const pasted = q.match(/(\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(️|‍\p{Extended_Pictographic}|\p{Emoji_Modifier})*)/gu) ?? [];
      body.innerHTML =
        (pasted.length
          ? `<div class="stk-sec">${t("sticker.pasted")}</div><div class="stk-grid">${pasted.map((e) => `<button class="stk-tile stk-emoji" data-stk="emoji:${e}" data-thumb="">${e}</button>`).join("")}</div>`
          : "") +
        EMOJI_GROUPS.filter(([g]) => !q || pasted.length || g.toLowerCase().includes(q.toLowerCase()) || shownName(g).toLowerCase().includes(q.toLowerCase()))
          .map(
            ([g, list]) =>
              `<div class="stk-sec">${esc(shownName(g))}</div><div class="stk-grid">${list
                .split(" ")
                .map((e) => `<button class="stk-tile stk-emoji" data-stk="emoji:${e}" data-thumb="">${e}</button>`)
                .join("")}</div>`
          )
          .join("");
      wireTiles();
    };
    input.addEventListener("input", draw);
    draw();
  };

  let libStyle: LibStyle = (localStorage.getItem("lernkern_sticker_style") as LibStyle) || "3d";
  const showLib = async () => {
    tools.innerHTML = `
      <div class="stk-search">${icons.search}<input placeholder="${t("sticker.searchLib")}" /></div>
      <div class="stk-styles">
        <button data-style="3d" class="${libStyle === "3d" ? "on" : ""}">3D</button>
        <button data-style="color" class="${libStyle === "color" ? "on" : ""}">${t("sticker.styleColor")}</button>
        <button data-style="flat" class="${libStyle === "flat" ? "on" : ""}">${t("sticker.styleFlat")}</button>
      </div>
      <div class="stk-chips">${LIB_FILTERS.map(([l]) => `<button data-chip="${esc(l)}">${esc(shownName(l))}</button>`).join("")}</div>`;
    body.innerHTML = `<div class="stk-loading">${t("sticker.libLoading")}</div>`;
    let names: string[];
    try {
      names = await loadLibrary();
    } catch (err) {
      body.innerHTML = `<div class="stk-offline">${icons.alert}<b>${t("sticker.offline")}</b><span>${t("sticker.offlineHint")}</span><small>${esc(String(err))}</small></div>`;
      return;
    }
    if (panelEl !== el) return;
    const input = tools.querySelector("input")!;
    let chip: string | null = null;
    const PAGE = 120;
    let shown = PAGE;
    const thumbFor = (n: string) =>
      libStyle === "3d" ? libUrls(n, "3d")[0] : libUrls(n, libStyle)[0];
    const draw = () => {
      const q = input.value.trim().toLowerCase().replace(/\s+/g, "-");
      const frags = chip ? LIB_FILTERS.find(([l]) => l === chip)?.[1] ?? [] : [];
      const list = names.filter((n) => (!q || n.includes(q)) && (!frags.length || frags.some((f) => n.includes(f))));
      body.innerHTML =
        (q || chip ? "" : recentsHtml()) +
        `<div class="stk-sec">${tn("sticker.count", list.length)} · Microsoft Fluent Emoji (MIT)</div>
         <div class="stk-grid">${list
           .slice(0, shown)
           .map((n) => {
             const th = thumbFor(n);
             return `<button class="stk-tile" data-stk="lib:${libStyle}:${n}" data-thumb="${esc(th)}" title="${esc(n.replace(/-/g, " "))}"><img src="${esc(th)}" loading="lazy" alt="" data-name="${esc(n)}"/></button>`;
           })
           .join("")}</div>
         ${list.length > shown ? `<button class="stk-more">${t("sticker.more", { n: list.length - shown })}</button>` : ""}`;
      body.querySelectorAll<HTMLImageElement>("img[data-name]").forEach((img) => {
        let step = 0;
        img.addEventListener("error", () => {
          const urls = libUrls(img.dataset.name!, libStyle);
          step++;
          if (step < urls.length) {
            img.src = urls[step];
            const tile = img.closest<HTMLElement>("[data-thumb]");
            if (tile) tile.dataset.thumb = urls[step];
          } else img.closest(".stk-tile")?.remove();
        });
      });
      body.querySelector(".stk-more")?.addEventListener("click", () => {
        shown += PAGE * 2;
        draw();
      });
      wireTiles();
    };
    input.addEventListener("input", () => {
      shown = PAGE;
      draw();
    });
    tools.querySelectorAll<HTMLElement>("[data-chip]").forEach((b) =>
      b.addEventListener("click", () => {
        chip = chip === b.dataset.chip ? null : b.dataset.chip!;
        tools.querySelectorAll("[data-chip]").forEach((x) => x.classList.toggle("on", (x as HTMLElement).dataset.chip === chip));
        shown = PAGE;
        draw();
      })
    );
    tools.querySelectorAll<HTMLElement>("[data-style]").forEach((b) =>
      b.addEventListener("click", () => {
        libStyle = b.dataset.style as LibStyle;
        localStorage.setItem("lernkern_sticker_style", libStyle);
        tools.querySelectorAll("[data-style]").forEach((x) => x.classList.toggle("on", x === b));
        draw();
      })
    );
    draw();
  };

  el.querySelectorAll<HTMLElement>(".stk-tab").forEach((t) =>
    t.addEventListener("click", () => {
      el.querySelectorAll(".stk-tab").forEach((x) => x.classList.toggle("on", x === t));
      body.scrollTop = 0;
      if (t.dataset.tab === "labels") showLabels();
      else if (t.dataset.tab === "emoji") showEmoji();
      else void showLib();
    })
  );
  showLabels();
}
