import { api } from "./api";
import { resolveImageSrc, saveImageAsRef } from "./attachments";
import { openColorStudioPopover } from "./colorStudio";
import { icons } from "./icons";
import { openDesktopPrompt } from "./ui";
import { leafOf, t } from "./i18n";
import trDict from "./i18n/locales/tr";

/**
 * Free-floating page layer on top of a note: images, stickers, sticky notes and
 * hand-written annotations with an arrow. Stored per note in a JSON sidecar.
 */
export interface FreeformItem {
  id: string;
  kind: "image" | "text" | "annotation" | "sticky" | "sticker";
  src?: string;
  text?: string;
  bgColor?: string;
  cardStyle?: "sticky" | "glass" | "outline" | "pill";
  /** annotation / sticky: ink colour */
  color?: string;
  /** annotation / sticky: font key from FONTS */
  font?: string;
  fontSize?: number;
  /** annotation: arrow tip in overlay coordinates (null = no arrow) */
  arrow?: { x: number; y: number } | null;
  /** sticker: mirrored */
  flip?: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  zIndex: number;
}

export type CoverKey = keyof typeof COVERS;
export type PatternKey = keyof typeof PATTERNS;

export interface NoteDesign {
  cover: CoverKey;
  icon: string;
  items: FreeformItem[];
  /** page background pattern */
  pattern?: PatternKey;
  /** "column": item x values are measured from the left edge of the text column (they follow the text when the window is resized) */
  anchor?: "column";
}

/** A small SVG drawing as a CSS url() (the drawn covers below) */
const svg = (markup: string) => `url("data:image/svg+xml,${encodeURIComponent(markup)}")`;

export const COVERS = {
  none: { label: "Yok", css: "" },
  sapphire: { label: "Safir", css: "linear-gradient(120deg, #364fc7 0%, #5c7cfa 55%, #a5b4fc 100%)" },
  sage: { label: "Adaçayı", css: "linear-gradient(120deg, #1e7356 0%, #38b284 60%, #a7f3d0 100%)" },
  sunset: { label: "Gün batımı", css: "linear-gradient(120deg, #b45309 0%, #ea580c 55%, #fcd34d 100%)" },
  slate: { label: "Arduvaz", css: "linear-gradient(120deg, #1e293b 0%, #475569 60%, #94a3b8 100%)" },
  dots: { label: "Noktalı", css: "radial-gradient(var(--accent) 1.4px, transparent 1.4px) 0 0 / 16px 16px, var(--bg-elevated)" },
  aurora: { label: "Kutup ışığı", css: "radial-gradient(at 20% 30%, #22d3ee 0, transparent 55%), radial-gradient(at 80% 20%, #a78bfa 0, transparent 50%), radial-gradient(at 60% 90%, #34d399 0, transparent 55%), #0f172a" },
  peach: { label: "Şeftali", css: "linear-gradient(120deg, #fecdd3 0%, #fda4af 40%, #fdba74 100%)" },
  lavender: { label: "Lavanta", css: "linear-gradient(120deg, #ede9fe 0%, #c4b5fd 50%, #a78bfa 100%)" },
  ocean: { label: "Okyanus", css: "linear-gradient(160deg, #0c4a6e 0%, #0369a1 45%, #38bdf8 100%)" },
  candy: { label: "Şeker", css: "linear-gradient(120deg, #f472b6 0%, #c084fc 50%, #60a5fa 100%)" },
  forest: { label: "Orman", css: "linear-gradient(140deg, #14532d 0%, #166534 50%, #65a30d 100%)" },
  sand: { label: "Kum", css: "linear-gradient(120deg, #fef3c7 0%, #fde68a 45%, #d6b37b 100%)" },
  midnight: { label: "Gece", css: "radial-gradient(circle at 80% 30%, #4338ca 0, transparent 45%), linear-gradient(120deg, #020617, #1e1b4b)" },
  waves: {
    label: "Dalgalar",
    css: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='40' viewBox='0 0 120 40'%3E%3Cpath d='M0 20 Q 30 0 60 20 T 120 20' fill='none' stroke='%23ffffff' stroke-opacity='.35' stroke-width='2'/%3E%3C/svg%3E") 0 0 / 120px 40px, linear-gradient(120deg, #0891b2, #2563eb)`,
  },
  confetti: {
    label: "Konfeti",
    css: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='80'%3E%3Ccircle cx='10' cy='12' r='3' fill='%23f472b6'/%3E%3Crect x='44' y='8' width='6' height='6' rx='1' fill='%2360a5fa' transform='rotate(20 47 11)'/%3E%3Ccircle cx='66' cy='46' r='3' fill='%23fbbf24'/%3E%3Crect x='18' y='54' width='7' height='4' rx='1' fill='%2334d399' transform='rotate(-30 21 56)'/%3E%3Ccircle cx='40' cy='70' r='2.5' fill='%23a78bfa'/%3E%3C/svg%3E") 0 0 / 80px 80px, #fff7ed`,
  },
  sunrise: { label: "Gün doğumu", css: "linear-gradient(180deg, #fde68a 0%, #fb7185 55%, #7c3aed 100%)" },
  dusk: { label: "Alacakaranlık", css: "linear-gradient(120deg, #312e81 0%, #9d174d 55%, #f97316 100%)" },
  rose: { label: "Gül", css: "linear-gradient(120deg, #9f1239 0%, #e11d48 50%, #fda4af 100%)" },
  mint: { label: "Nane", css: "linear-gradient(120deg, #ccfbf1 0%, #5eead4 50%, #14b8a6 100%)" },
  citrus: { label: "Narenciye", css: "linear-gradient(120deg, #fef08a 0%, #facc15 45%, #84cc16 100%)" },
  coffee: { label: "Kahve", css: "linear-gradient(120deg, #451a03 0%, #92400e 55%, #d6a36b 100%)" },
  mist: { label: "Sis", css: "radial-gradient(at 15% 20%, #ffffff 0, transparent 50%), linear-gradient(120deg, #f1f5f9 0%, #e2e8f0 50%, #cbd5e1 100%)" },
  pastel: { label: "Pastel bulut", css: "radial-gradient(at 15% 30%, #fbcfe8 0, transparent 50%), radial-gradient(at 85% 20%, #bfdbfe 0, transparent 50%), radial-gradient(at 55% 95%, #fde68a 0, transparent 55%), #fdf4ff" },
  nordic: { label: "Kuzey", css: "radial-gradient(at 10% 90%, #2dd4bf 0, transparent 50%), radial-gradient(at 90% 10%, #60a5fa 0, transparent 45%), linear-gradient(120deg, #082f49, #0c4a6e)" },
  stripes: { label: "Çizgili", css: "repeating-linear-gradient(45deg, rgba(255,255,255,.07) 0 12px, transparent 12px 24px), linear-gradient(120deg, #334155, #0f172a)" },
  plan: { label: "Teknik çizim", css: "linear-gradient(rgba(255,255,255,.10) 1px, transparent 1px) 0 0 / 16px 16px, linear-gradient(90deg, rgba(255,255,255,.10) 1px, transparent 1px) 0 0 / 16px 16px, linear-gradient(rgba(255,255,255,.2) 1px, transparent 1px) 0 0 / 80px 80px, linear-gradient(90deg, rgba(255,255,255,.2) 1px, transparent 1px) 0 0 / 80px 80px, linear-gradient(120deg, #1e3a8a, #1d4ed8)" },
  polka: { label: "Puantiye", css: "radial-gradient(rgba(255,255,255,.28) 3px, transparent 3.5px) 0 0 / 22px 22px, radial-gradient(rgba(255,255,255,.28) 3px, transparent 3.5px) 11px 11px / 22px 22px, linear-gradient(120deg, #e11d48, #f43f5e)" },
  topo: {
    label: "Topografik",
    css: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='120' viewBox='0 0 200 120'%3E%3Cg fill='none' stroke='%23ffffff' stroke-opacity='.18' stroke-width='1.2'%3E%3Cpath d='M-10 70 C 40 20, 80 110, 130 60 S 190 30, 210 50'/%3E%3Cpath d='M-10 85 C 40 35, 80 125, 130 75 S 190 45, 210 65'/%3E%3Cpath d='M-10 100 C 40 50, 80 140, 130 90 S 190 60, 210 80'/%3E%3Cpath d='M-10 40 C 40 -10, 80 80, 130 30 S 190 0, 210 20'/%3E%3Cpath d='M-10 55 C 40 5, 80 95, 130 45 S 190 15, 210 35'/%3E%3C/g%3E%3C/svg%3E") 0 0 / 200px 120px, linear-gradient(120deg, #134e4a, #0f766e)`,
  },
  geo: {
    label: "Geometrik",
    css: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='60' height='52' viewBox='0 0 60 52'%3E%3Cpath d='M0 0 L30 52 L60 0 Z' fill='%23ffffff' fill-opacity='.07'/%3E%3Cpath d='M30 0 L45 26 L15 26 Z' fill='%23ffffff' fill-opacity='.09'/%3E%3C/svg%3E") 0 0 / 60px 52px, linear-gradient(120deg, #6d28d9, #4f46e5)`,
  },
  notebook: { label: "Defter", css: "linear-gradient(90deg, transparent 38px, rgba(239,68,68,.35) 38px 40px, transparent 40px), repeating-linear-gradient(transparent 0 19px, rgba(100,116,139,.25) 19px 20px), #fffdf5" },
  /* v0.25.8: drawn covers (pictures and patterns, not only colour) */
  peaks: {
    label: "Dağ silueti",
    css: `${svg(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 120' preserveAspectRatio='none'><path d='M0 120V70l90-30 80 32 90-42 100 48 90-33 90 35 100-45 80 31 80-18v72z' fill='#6d28d9' fill-opacity='.55'/><path d='M0 120V88l120-30 90 34 110-32 110 36 90-30 90 32 90-28 100 20v30z' fill='#4c1d95' fill-opacity='.85'/><path d='M0 120v-16l150-20 110 24 120-20 120 22 120-20 120 18 60-10v22z' fill='#2e1065'/></svg>`)} center bottom / 100% 64% no-repeat, radial-gradient(circle at 72% 52%, #fef3c7 0 15px, rgba(254,243,199,.35) 16px 27px, transparent 28px), linear-gradient(180deg, #312e81 0%, #7c3aed 42%, #f472b6 74%, #fdba74 100%)`,
  },
  nightsky: {
    label: "Yıldızlı gece",
    css: `${svg(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'><defs><mask id='m'><rect width='40' height='40' fill='#fff'/><circle cx='27' cy='15' r='15' fill='#000'/></mask></defs><circle cx='20' cy='20' r='16' fill='#fef3c7' mask='url(#m)'/></svg>`)} right 9% top 14px / 52px 52px no-repeat, radial-gradient(circle at 89% 38%, rgba(254,243,199,.22) 0, transparent 70px), ${svg(`<svg xmlns='http://www.w3.org/2000/svg' width='150' height='80'><g fill='#fff'><circle cx='12' cy='14' r='1.1' opacity='.9'/><circle cx='48' cy='40' r='.7' opacity='.6'/><circle cx='80' cy='10' r='1' opacity='.8'/><circle cx='118' cy='30' r='.8' opacity='.7'/><circle cx='30' cy='66' r='.9' opacity='.7'/><circle cx='96' cy='62' r='1.2' opacity='.9'/><circle cx='140' cy='72' r='.6' opacity='.5'/><circle cx='66' cy='26' r='.5' opacity='.5'/><path d='M104 6l1.3 3.7 3.7 1.3-3.7 1.3-1.3 3.7-1.3-3.7-3.7-1.3 3.7-1.3z' opacity='.9'/><path d='M22 38l.9 2.5 2.5.9-2.5.9-.9 2.5-.9-2.5-2.5-.9 2.5-.9z' opacity='.7'/></g></svg>`)} 0 0 / 150px 80px, linear-gradient(180deg, #070b1f 0%, #1e1b4b 62%, #3b2f7a 100%)`,
  },
  memphis: {
    label: "Memphis",
    css: `${svg(`<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'><path d='M8 30q8-10 16 0t16 0 16 0' fill='none' stroke='#f43f5e' stroke-width='3' stroke-linecap='round'/><path d='M80 12l14 24H66z' fill='none' stroke='#0ea5e9' stroke-width='3' stroke-linejoin='round'/><circle cx='96' cy='86' r='9' fill='#facc15'/><path d='M30 78a14 14 0 0 1 28 0z' fill='#8b5cf6'/><path d='M70 100h12M76 94v12' stroke='#10b981' stroke-width='3' stroke-linecap='round'/><g fill='#0f172a' fill-opacity='.28'><circle cx='14' cy='100' r='1.6'/><circle cx='22' cy='100' r='1.6'/><circle cx='14' cy='108' r='1.6'/><circle cx='22' cy='108' r='1.6'/><circle cx='104' cy='56' r='1.6'/><circle cx='112' cy='56' r='1.6'/></g><rect x='40' y='44' width='12' height='12' rx='2' fill='none' stroke='#fb923c' stroke-width='3' transform='rotate(18 46 50)'/></svg>`)} 0 0 / 120px 120px, #fff7ed`,
  },
  bokeh: {
    label: "Bokeh ışıkları",
    css: "radial-gradient(circle at 8% 30%, rgba(251,191,36,.55) 0 16px, rgba(251,191,36,0) 24px), radial-gradient(circle at 22% 78%, rgba(244,114,182,.5) 0 22px, rgba(244,114,182,0) 32px), radial-gradient(circle at 38% 22%, rgba(94,234,212,.45) 0 12px, rgba(94,234,212,0) 19px), radial-gradient(circle at 53% 66%, rgba(253,186,116,.5) 0 28px, rgba(253,186,116,0) 40px), radial-gradient(circle at 67% 18%, rgba(196,181,253,.55) 0 18px, rgba(196,181,253,0) 27px), radial-gradient(circle at 80% 72%, rgba(56,189,248,.5) 0 20px, rgba(56,189,248,0) 30px), radial-gradient(circle at 93% 26%, rgba(251,113,133,.5) 0 14px, rgba(251,113,133,0) 22px), radial-gradient(circle at 46% 96%, rgba(250,204,21,.35) 0 10px, rgba(250,204,21,0) 16px), linear-gradient(120deg, #1e1b4b 0%, #4c1d95 50%, #134e4a 100%)",
  },
  seascape: {
    label: "Deniz katmanları",
    css: `${svg(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 120' preserveAspectRatio='none'><path d='M0 60c80-18 160 14 240 0s160-20 240-4 160 16 240 0 80-8 80-8v72H0z' fill='#7dd3fc'/><path d='M0 78c90-16 170 12 260 0s170-18 260-2 190 14 280-2v46H0z' fill='#38bdf8'/><path d='M0 94c100-14 180 10 270 0s190-16 280-2 170 12 250 0v28H0z' fill='#0284c7'/><path d='M0 108c110-10 200 8 300 0s200-12 300-2 140 8 200 0v14H0z' fill='#075985'/></svg>`)} center bottom / 100% 100% no-repeat, radial-gradient(circle at 16% 34%, #fef9c3 0 13px, rgba(254,249,195,.4) 14px 24px, transparent 25px), linear-gradient(180deg, #fde7c7 0%, #e0f2fe 55%, #bae6fd 100%)`,
  },
  terrazzo: {
    label: "Terrazzo",
    css: `${svg(`<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><path d='M12 18l12-4 6 10-10 8z' fill='#e76f51'/><path d='M70 10l14 3-4 12-12-3z' fill='#2a9d8f'/><path d='M128 26l10 8-9 9-7-8z' fill='#e9c46a'/><path d='M40 64l9-6 5 10-10 3z' fill='#264653'/><path d='M100 70l16 2-6 11z' fill='#f4a261'/><path d='M14 112l11 3-3 11-11-4z' fill='#2a9d8f'/><path d='M62 126l12-7 4 11-11 3z' fill='#e76f51'/><path d='M136 118l9 4-5 9-8-6z' fill='#264653'/><path d='M84 40l5 2-2 5-5-2z' fill='#e76f51'/><path d='M150 80l4 3-3 4-4-3z' fill='#2a9d8f'/><path d='M30 90l4 1-1 5-4-1z' fill='#f4a261'/><path d='M112 146l5-1 1 5-5 1z' fill='#e9c46a'/><path d='M52 36l3 3-3 3-3-3z' fill='#e9c46a'/></svg>`)} 0 0 / 160px 160px, #f3ece1`,
  },
  leaves: {
    label: "Yapraklar",
    css: `${svg(`<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'><g fill='#4ade80' fill-opacity='.42'><path d='M20 60C20 36 40 20 60 18 58 40 44 58 20 60z'/><path d='M78 112c-4-22 10-40 30-46 2 22-10 40-30 46z'/></g><g fill='#bbf7d0' fill-opacity='.26'><path d='M84 30c14-14 32-16 36-14-4 18-18 28-36 14z'/><path d='M6 108c8-18 26-26 40-24-6 18-22 28-40 24z'/></g><g fill='none' stroke='#dcfce7' stroke-opacity='.4' stroke-width='1.2'><path d='M22 58L58 20'/><path d='M80 110l26-42'/><path d='M86 30l32-13'/><path d='M8 106l36-21'/></g></svg>`)} 0 0 / 120px 120px, linear-gradient(135deg, #14532d 0%, #166534 55%, #3f6212 100%)`,
  },
  artdeco: {
    label: "Art Deco",
    css: `${svg(`<svg xmlns='http://www.w3.org/2000/svg' width='40' height='40'><defs><g id='s'><circle r='20' fill='#0f1b2d' stroke='#d4af37' stroke-width='1.2'/><circle r='14' fill='none' stroke='#d4af37' stroke-opacity='.75'/><circle r='8' fill='none' stroke='#d4af37' stroke-opacity='.5'/></g></defs><use href='#s' x='0' y='0'/><use href='#s' x='40' y='0'/><use href='#s' x='20' y='20'/><use href='#s' x='0' y='40'/><use href='#s' x='40' y='40'/></svg>`)} 0 0 / 40px 40px, #0f1b2d`,
  },
  sunburst: {
    label: "Işın patlaması",
    css: "repeating-conic-gradient(from 0deg at 50% 135%, rgba(255,255,255,.16) 0 3.5deg, transparent 3.5deg 9deg), radial-gradient(circle at 50% 135%, #fde68a 0, #fb923c 32%, #e11d48 62%, #6d28d9 100%)",
  },
} as const;

export const PATTERNS = {
  none: { label: "Düz" },
  dots: { label: "Noktalı" },
  grid: { label: "Kareli" },
  kariert: { label: "Matematik (5 mm)" },
  lines: { label: "Çizgili defter" },
  paper: { label: "Krem kâğıt" },
  blueprint: { label: "Mavi plan" },
  diagonal: { label: "Çapraz çizgi" },
  cross: { label: "Artı ızgara" },
  isometric: { label: "İzometrik" },
  hex: { label: "Petek" },
  waves: { label: "Dalga" },
  narrow: { label: "Dar çizgili" },
  cornell: { label: "Cornell notu" },
  music: { label: "Nota (porte)" },
  dotsfine: { label: "Sık nokta" },
  polka: { label: "Puantiye" },
  checker: { label: "Dama" },
  rings: { label: "Halkalar" },
  zigzag: { label: "Zikzak" },
  linen: { label: "Keten" },
  chalk: { label: "Kara tahta" },
} as const;

/** Hand-writing faces that ship with Windows; the stack falls back to any cursive font. */
export const FONTS: Record<string, { label: string; css: string }> = {
  ink: { label: "Ink Free", css: `"Ink Free", "Segoe Print", "Comic Sans MS", cursive` },
  print: { label: "Segoe Print", css: `"Segoe Print", "Ink Free", "Comic Sans MS", cursive` },
  script: { label: "Segoe Script", css: `"Segoe Script", "Segoe Print", cursive` },
  comic: { label: "Comic", css: `"Comic Sans MS", "Comic Neue", cursive` },
  marker: { label: "Kalın kalem", css: `"Segoe Print", "Ink Free", cursive` },
  plain: { label: "Normal", css: `inherit` },
};
const FONT_ORDER = Object.keys(FONTS);
/** Names of covers, patterns and hand-writing fonts in the chosen language (the font names of Windows stay as they are). */
const designName = (pre: "cv" | "pt" | "ff", k: string, fallback: string): string => {
  const key = `design.${pre}_${k}`;
  // names without a key (Windows font names) stay as they are, without a "missing key" warning
  if (leafOf(trDict, key) === undefined) return fallback;
  return t(key as Parameters<typeof t>[0]);
};
const fontName = (k: string) => designName("ff", k, FONTS[k]?.label || k);

const INK_COLORS = ["#e03e3e", "#2563eb", "#16a34a", "#9333ea", "#ea580c", "#0f172a"];
const STICKY_COLORS = ["#fde68a", "#fbcfe8", "#bfdbfe", "#bbf7d0", "#ddd6fe", "#fed7aa", "#e5e7eb"];

export interface ContextAction {
  label: string;
  kbd?: string;
  danger?: boolean;
  sep?: boolean;
  /** Small section title row (Notion-style "Dönüştür", "Renk") */
  header?: boolean;
  /** Inline SVG icon shown before the label */
  icon?: string;
  action?: () => void;
}

const uid = () => "ff_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export class PageDesignController {
  public design: NoteDesign = { cover: "none", icon: "", items: [], pattern: "none" };
  private relPath: string;
  private coverMount: HTMLElement;
  private overlayMount: HTMLElement;
  private selectedId: string | null = null;
  private editingId: string | null = null;
  private saveTimer: number | undefined;
  private onToast: (msg: string) => void;
  private onContextMenu: (x: number, y: number, items: ContextAction[]) => void;
  private keyHandler: (e: KeyboardEvent) => void;
  private winResize = () => this.reposition();
  private downHandler: (e: MouseEvent) => void;
  private resizeObs: ResizeObserver | null = null;
  private rendering = false;
  /** left edge of the text column inside the overlay layer (px) */
  private originX = 0;

  constructor(
    relPath: string,
    coverMount: HTMLElement,
    overlayMount: HTMLElement,
    onToast: (msg: string) => void,
    onContextMenu: (x: number, y: number, items: ContextAction[]) => void
  ) {
    this.relPath = relPath;
    this.coverMount = coverMount;
    this.overlayMount = overlayMount;
    this.onToast = onToast;
    this.onContextMenu = onContextMenu;

    // Delete / Esc for the selected overlay item (only when no text field has the focus)
    this.keyHandler = (e: KeyboardEvent) => {
      if (!this.selectedId || this.editingId) return;
      if (!this.overlayMount.isConnected) return this.dispose();
      const ae = document.activeElement as HTMLElement | null;
      const typing = ae && (ae.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName));
      if (typing) return;
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        this.removeItem(this.selectedId);
      } else if (e.key === "Escape") {
        this.deselect();
      } else if (e.key.startsWith("Arrow")) {
        const it = this.item(this.selectedId);
        if (!it) return;
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        if (e.key === "ArrowLeft") it.x = Math.max(-this.ox(), it.x - step);
        if (e.key === "ArrowRight") it.x += step;
        if (e.key === "ArrowUp") it.y = Math.max(0, it.y - step);
        if (e.key === "ArrowDown") it.y += step;
        this.persist();
        this.renderOverlay();
      }
    };
    // Clicking the page outside of every overlay item deselects
    this.downHandler = (e: MouseEvent) => {
      if (!this.selectedId) return;
      const t = e.target as HTMLElement;
      if (t.closest(".ff-item, .ff-toolbar, .ff-arrow-tip, .cs-popover, .ctx-menu, .context-menu, .modal-backdrop")) return;
      this.deselect();
    };
    document.addEventListener("keydown", this.keyHandler);
    document.addEventListener("mousedown", this.downHandler, true);
    window.addEventListener("resize", this.winResize);
    // Arrows depend on the measured label size: redraw them when the page reflows
    if ("ResizeObserver" in window) {
      this.resizeObs = new ResizeObserver(() => this.reposition());
      this.resizeObs.observe(this.overlayMount);
    }
  }

  public dispose() {
    document.removeEventListener("keydown", this.keyHandler);
    document.removeEventListener("mousedown", this.downHandler, true);
    window.removeEventListener("resize", this.winResize);
    this.resizeObs?.disconnect();
  }

  public async load() {
    try {
      const raw = await api.readNoteDesign(this.relPath);
      const d = JSON.parse(raw);
      this.design = { cover: "none", icon: "", items: [], pattern: "none", ...d };
      if (!(this.design.cover in COVERS)) this.design.cover = "none";
      if (!this.design.pattern || !(this.design.pattern in PATTERNS)) this.design.pattern = "none";
      if (!Array.isArray(this.design.items)) this.design.items = [];
    } catch {
      this.design = { cover: "none", icon: "", items: [], pattern: "none" };
    }
    this.render();
  }

  private persist() {
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = undefined;
      api.saveNoteDesign(this.relPath, JSON.stringify(this.design));
    }, 200);
  }

  /** Writes a change that is still waiting (the window is being closed). */
  public async flush() {
    if (this.saveTimer === undefined) return;
    window.clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    try {
      await api.saveNoteDesign(this.relPath, JSON.stringify(this.design));
    } catch {
      /* the next change saves it again */
    }
  }

  private item(id: string | null) {
    return id ? this.design.items.find((i) => i.id === id) : undefined;
  }

  /** Measures where the text column starts inside the overlay; null while the page is not laid out. */
  private measureOrigin(): number | null {
    const pm = this.overlayMount.parentElement?.querySelector<HTMLElement>(".ProseMirror");
    const o = this.overlayMount.getBoundingClientRect();
    const r = pm?.getBoundingClientRect();
    if (!r || !r.width || !o.width) return null;
    return Math.round(r.left - o.left);
  }

  /** Turns an x measured from the left edge of the overlay into the x an item stores. */
  public itemX(overlayX: number): number {
    return overlayX - this.ox();
  }

  /** Offset added to every stored x: the column origin once the design is column-anchored, 0 for older designs not yet converted. */
  private ox() {
    return this.design.anchor === "column" ? this.originX : 0;
  }

  /** Converts older designs (x from the page edge) to column-relative positions, once the page can be measured. */
  private ensureAnchored() {
    const m = this.measureOrigin();
    if (m === null) return;
    this.originX = m;
    if (this.design.anchor === "column") return;
    for (const it of this.design.items) {
      it.x -= m;
      if (it.arrow) it.arrow = { x: it.arrow.x - m, y: it.arrow.y };
    }
    this.design.anchor = "column";
    if (this.design.items.length) this.persist();
  }

  /** Window or sidebar resized: move items with the text column instead of leaving them behind. */
  private reposition() {
    const before = this.ox();
    this.ensureAnchored();
    if (this.ox() !== before) {
      this.overlayMount.querySelectorAll<HTMLElement>("[data-ff-id]").forEach((el) => {
        const it = this.item(el.dataset.ffId!);
        if (it) el.style.left = `${this.ox() + it.x}px`;
      });
    }
    this.drawArrows();
    this.placeToolbar();
  }

  private topZ() {
    return this.design.items.reduce((m, i) => Math.max(m, i.zIndex || 1), 1) + 1;
  }

  private addItem(it: Omit<FreeformItem, "id" | "zIndex" | "opacity" | "rotation"> & Partial<FreeformItem>) {
    const full: FreeformItem = { id: uid(), zIndex: this.topZ(), opacity: 1, rotation: 0, ...it } as FreeformItem;
    // callers pass positions inside the overlay layer; store them relative to the text column
    this.ensureAnchored();
    const o = this.ox();
    full.x -= o;
    if (full.arrow) full.arrow = { x: full.arrow.x - o, y: full.arrow.y };
    this.design.items.push(full);
    this.selectedId = full.id;
    this.persist();
    this.renderOverlay();
    return full;
  }

  private removeItem(id: string) {
    this.design.items = this.design.items.filter((i) => i.id !== id);
    if (this.selectedId === id) this.selectedId = null;
    this.persist();
    this.renderOverlay();
  }

  /* ---------------- public API ---------------- */

  public cycleCover() {
    const keys = Object.keys(COVERS) as CoverKey[];
    const idx = (keys.indexOf(this.design.cover) + 1) % keys.length;
    this.setCover(keys[idx]);
  }

  public setCover(key: CoverKey) {
    this.design.cover = key;
    this.persist();
    this.renderCover();
  }

  public setPattern(key: PatternKey) {
    this.design.pattern = key;
    this.persist();
    this.applyPattern();
  }

  public async addFreeformImage(dataOrRef: string, width = 240, height = 180, x = 420, y = 90) {
    const srcRef = dataOrRef.startsWith("data:") ? await saveImageAsRef("freeform.png", dataOrRef) : dataOrRef;
    this.addItem({ kind: "image", src: srcRef, x, y, width, height });
  }

  public addFloatingNoteBadge(text: string, x = 440, y = 110, bgColor = "#fef3c7") {
    this.addItem({ kind: "text", text, bgColor, x, y, width: 210, height: 82, rotation: -2 });
  }

  /** Hand-written side note with an arrow pointing to the left of it. */
  public addAnnotation(x = 420, y = 120, text = t("design.annoDefault")) {
    const it = this.addItem({
      kind: "annotation",
      text,
      color: INK_COLORS[0],
      font: "ink",
      fontSize: 22,
      x,
      y,
      width: 200,
      height: 40,
      rotation: -3,
      arrow: { x: Math.max(8, x - 90), y: y + 56 },
    });
    window.setTimeout(() => this.startEditing(it.id, true), 0);
  }

  public addSticky(x = 420, y = 120, text = "") {
    const it = this.addItem({
      kind: "sticky",
      text,
      bgColor: STICKY_COLORS[Math.floor(Math.random() * 4)],
      color: "#1f2937",
      font: "ink",
      fontSize: 18,
      x,
      y,
      width: 190,
      height: 170,
      rotation: Math.round(Math.random() * 6 - 3),
    });
    window.setTimeout(() => this.startEditing(it.id, true), 0);
  }

  public addSticker(src: string, x = 420, y = 120, size = 120) {
    this.addItem({ kind: "sticker", src, x, y, width: size, height: size, rotation: Math.round(Math.random() * 10 - 5) });
  }

  public deselect() {
    if (this.selectedId !== null) {
      // keep what was being typed (the blur that would save it comes after this re-render)
      this.commitEditingText();
      const editing = this.item(this.editingId);
      if (editing?.kind === "annotation" && !editing.text?.trim()) this.design.items = this.design.items.filter((i) => i !== editing);
      if (this.editingId) this.persist();
      this.selectedId = null;
      this.editingId = null;
      this.renderOverlay();
    }
  }

  public render() {
    this.renderCover();
    this.applyPattern();
    this.renderOverlay();
  }

  /* ---------------- design panel (cover + page pattern) ---------------- */

  public openDesignPanel(anchor: { x: number; y: number }) {
    document.getElementById("pageDesignPanel")?.remove();
    const pop = document.createElement("div");
    pop.id = "pageDesignPanel";
    pop.className = "page-design-panel";
    pop.innerHTML = `
      <div class="pdp-head">${icons.palette}<span>${t("design.panelTitle")}</span><button class="pdp-x" title="${t("common.close")}">${icons.close}</button></div>
      <div class="pdp-sec">${t("design.cover")}</div>
      <div class="pdp-grid">
        ${(Object.keys(COVERS) as CoverKey[])
          .map(
            (k) => `<button class="pdp-cover ${this.design.cover === k ? "on" : ""}" data-cover="${k}" title="${designName("cv", k, COVERS[k].label)}">
              <span class="pdp-swatch" style="background:${k === "none" ? "var(--bg-hover)" : attrCss(COVERS[k].css)}"></span><span>${designName("cv", k, COVERS[k].label)}</span></button>`
          )
          .join("")}
      </div>
      <div class="pdp-sec">${t("design.pattern")}</div>
      <div class="pdp-grid">
        ${(Object.keys(PATTERNS) as PatternKey[])
          .map(
            (k) => `<button class="pdp-pattern ${this.design.pattern === k ? "on" : ""}" data-pattern="${k}">
              <span class="pdp-swatch pg-pattern-${k}"></span><span>${designName("pt", k, PATTERNS[k].label)}</span></button>`
          )
          .join("")}
      </div>`;
    document.body.appendChild(pop);
    const w = 380;
    pop.style.left = `${Math.max(8, Math.min(anchor.x - w + 40, window.innerWidth - w - 8))}px`;
    pop.style.top = `${Math.max(8, Math.min(anchor.y, window.innerHeight - pop.offsetHeight - 8))}px`;
    const close = () => {
      pop.remove();
      document.removeEventListener("mousedown", outside, true);
    };
    const outside = (e: MouseEvent) => {
      if (!pop.contains(e.target as Node)) close();
    };
    setTimeout(() => document.addEventListener("mousedown", outside, true));
    pop.querySelector(".pdp-x")?.addEventListener("click", close);
    pop.querySelectorAll<HTMLElement>("[data-cover]").forEach((b) =>
      b.addEventListener("click", () => {
        this.setCover(b.dataset.cover as CoverKey);
        pop.querySelectorAll("[data-cover]").forEach((x) => x.classList.toggle("on", x === b));
      })
    );
    pop.querySelectorAll<HTMLElement>("[data-pattern]").forEach((b) =>
      b.addEventListener("click", () => {
        this.setPattern(b.dataset.pattern as PatternKey);
        pop.querySelectorAll("[data-pattern]").forEach((x) => x.classList.toggle("on", x === b));
      })
    );
  }

  /* ---------------- rendering ---------------- */

  private applyPattern() {
    const layer = this.overlayMount.parentElement;
    if (!layer) return;
    [...layer.classList].filter((c) => c.startsWith("pg-pattern-")).forEach((c) => layer.classList.remove(c));
    const p = this.design.pattern || "none";
    if (p !== "none") layer.classList.add(`pg-pattern-${p}`);
  }

  private renderCover() {
    if (this.design.cover === "none") {
      this.coverMount.innerHTML = "";
      this.coverMount.style.display = "none";
      return;
    }
    this.coverMount.style.display = "block";
    this.coverMount.innerHTML = `
      <div class="note-cover-banner" style="background:${attrCss(COVERS[this.design.cover].css)};">
        <div class="cover-controls">
          <button class="btn cover-pill" data-cover-change>${t("design.changeCover")}</button>
          <button class="btn cover-pill" data-cover-hide>${t("design.remove")}</button>
        </div>
      </div>
    `;
    this.coverMount.querySelector("[data-cover-change]")?.addEventListener("click", (e) => {
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      this.openDesignPanel({ x: r.right, y: r.bottom + 6 });
    });
    this.coverMount.querySelector("[data-cover-hide]")?.addEventListener("click", () => this.setCover("none"));
  }

  private itemInner(item: FreeformItem): string {
    switch (item.kind) {
      case "image":
        return `<img data-ff-img="${escapeHtml(item.src || "")}" src="" draggable="false" style="width:100%; height:100%; object-fit:contain; pointer-events:none;" />`;
      case "sticker":
        return `<img class="ff-sticker-img" data-ff-img="${escapeHtml(item.src || "")}" src="" draggable="false" style="${item.flip ? "transform:scaleX(-1);" : ""}" />`;
      case "annotation":
        return `<div class="ff-anno-text ff-edit-text" style="color:${escapeHtml(item.color || INK_COLORS[0])}; font-family:${attrCss(FONTS[item.font || "ink"]?.css || FONTS.ink.css)}; font-size:${item.fontSize || 22}px;">${escapeHtml(item.text || "")}</div>`;
      case "sticky":
        return `<div class="ff-sticky" style="--sticky-bg:${escapeHtml(item.bgColor || STICKY_COLORS[0])};">
            <span class="ff-sticky-tape"></span>
            <div class="ff-sticky-text ff-edit-text" data-placeholder="${t("design.writeNote")}" style="color:${escapeHtml(item.color || "#1f2937")}; font-family:${attrCss(FONTS[item.font || "ink"]?.css || FONTS.ink.css)}; font-size:${item.fontSize || 18}px;">${escapeHtml(item.text || "")}</div>
          </div>`;
      default:
        return `<div class="ff-text-card ff-card-${item.cardStyle || "sticky"}" style="--blk-accent:${escapeHtml(item.bgColor || "#d97706")};">${escapeHtml(item.text || t("design.note"))}</div>`;
    }
  }

  private toolbarHtml(item: FreeformItem): string {
    const id = item.id;
    const swatches = (colors: string[], attr: string, current?: string) =>
      colors.map((c) => `<button class="ff-swatch ${current === c ? "on" : ""}" style="background:${c}" data-${attr}="${c}" title="${c}"></button>`).join("");
    const common = `
      <button class="ff-act" data-ff-zero="${id}" title="${t("design.zeroTilt")}">0°</button>
      <button class="ff-act" data-ff-front="${id}" title="${t("design.toFront")}">${t("design.front")}</button>
      <button class="ff-act danger" data-ff-del="${id}" title="${t("design.delKey")}">${icons.trash}</button>`;
    switch (item.kind) {
      case "annotation":
        return `${swatches(INK_COLORS, "ff-ink", item.color)}
          <button class="ff-act" data-ff-inkcustom title="${t("design.customColor")}">${icons.palette}</button>
          <span class="ff-sep"></span>
          <button class="ff-act" data-ff-font title="${t("design.fontIs", { name: fontName(item.font || "ink") })}">Aa</button>
          <button class="ff-act" data-ff-size="-2" title="${t("design.smaller")}">A−</button>
          <button class="ff-act" data-ff-size="2" title="${t("design.bigger")}">A+</button>
          <button class="ff-act ${item.arrow ? "on" : ""}" data-ff-arrow title="${t("design.arrowToggle")}">${icons.arrowUpRight}</button>
          <button class="ff-act" data-ff-edit title="${t("design.editText")}">${icons.pen}</button>
          <span class="ff-sep"></span>${common}`;
      case "sticky":
        return `${swatches(STICKY_COLORS, "ff-bg", item.bgColor)}
          <button class="ff-act" data-ff-bgcustom title="${t("design.customColor")}">${icons.palette}</button>
          <span class="ff-sep"></span>
          <button class="ff-act" data-ff-font title="${t("design.fontIs", { name: fontName(item.font || "ink") })}">Aa</button>
          <button class="ff-act" data-ff-size="-2" title="${t("design.smaller")}">A−</button>
          <button class="ff-act" data-ff-size="2" title="${t("design.bigger")}">A+</button>
          <button class="ff-act" data-ff-edit title="${t("design.editText")}">${icons.pen}</button>
          <span class="ff-sep"></span>${common}`;
      case "sticker":
        return `<button class="ff-act" data-ff-flip title="${t("design.mirror")}">⇋</button>
          <button class="ff-act" data-ff-op="${id}" title="${t("design.opacity")}">${t("design.transparent")}</button>
          <button class="ff-act" data-ff-back title="${t("design.toBack")}">${t("design.back")}</button>${common}`;
      case "text":
        return `<button class="ff-act" data-ff-edit>${t("common.edit")}</button><button class="ff-act" data-ff-col="${id}">${t("edm.color")}</button>
          <button class="ff-act" data-ff-op="${id}">${t("design.transparent")}</button>${common}`;
      default:
        return `<button class="ff-act" data-ff-op="${id}">${t("design.transparent")}</button><button class="ff-act" data-ff-back>${t("design.back")}</button>${common}`;
    }
  }

  /** Copies the text being typed into its item, so a re-render never drops it. */
  private commitEditingText() {
    const it = this.item(this.editingId);
    const el = this.editingId ? this.overlayMount.querySelector<HTMLElement>(`[data-ff-id="${this.editingId}"] .ff-edit-text`) : null;
    if (it && el && el.isContentEditable) it.text = el.innerText.replace(/\n{3,}/g, "\n\n").trimEnd();
  }

  /** Toolbar sits below the item's on-screen box: unrotated, fully opaque and above every other item. */
  private placeToolbar() {
    const tb = this.overlayMount.querySelector<HTMLElement>(".ff-toolbar[data-ff-tb]");
    if (!tb) return;
    const el = this.overlayMount.querySelector<HTMLElement>(`[data-ff-id="${tb.dataset.ffTb}"]`);
    if (!el) return;
    const root = this.overlayMount.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const it = this.item(tb.dataset.ffTb!);
    // fall back to the stored geometry when the layer is not laid out (hidden window)
    const left = r.width ? r.left - root.left : this.ox() + (it?.x ?? 0);
    const bottom = r.height ? r.bottom - root.top : (it?.y ?? 0) + (el.offsetHeight || it?.height || 0);
    const width = tb.offsetWidth || 0;
    const maxLeft = Math.max(0, (this.overlayMount.clientWidth || 0) - width - 4);
    tb.style.left = `${Math.max(0, Math.min(left + (r.width || it?.width || 0) / 2 - width / 2, maxLeft || left))}px`;
    tb.style.top = `${bottom + 12}px`;
  }

  private renderOverlay() {
    this.commitEditingText();
    this.ensureAnchored();
    const o = this.ox();
    const autoH = (k: FreeformItem["kind"]) => k === "annotation";
    this.rendering = true;
    this.overlayMount.innerHTML =
      `<svg class="ff-arrows" aria-hidden="true"></svg>` +
      this.design.items
        .map((item) => {
          const isSel = item.id === this.selectedId;
          const resizers = ["se", "sw", "ne", "nw"].map((d) => `<div class="ff-resize-handle ff-${d}" data-ff-res="${item.id}:${d}"></div>`).join("");
          return `
          <div class="ff-item ff-kind-${item.kind} ${isSel ? "selected" : ""}" data-ff-id="${item.id}"
            style="left:${o + item.x}px; top:${item.y}px; width:${item.width}px; ${autoH(item.kind) ? "min-height:24px;" : `height:${item.height}px;`} opacity:${item.opacity}; z-index:${item.zIndex}; transform:rotate(${item.rotation}deg);">
            ${this.itemInner(item)}
            ${
              isSel
                ? `<div class="ff-rotate-stem"></div>
                   <div class="ff-rotate-handle" data-ff-rot="${item.id}" title="${t("design.rotate", { deg: Math.round(item.rotation) })}">${icons.rotateCw}</div>
                   ${resizers}`
                : ""
            }
          </div>`;
        })
        .join("") +
      (this.item(this.selectedId)?.arrow ? `<div class="ff-arrow-tip" data-ff-tip title="${t("design.dragTip")}"></div>` : "") +
      (this.item(this.selectedId) ? `<div class="ff-toolbar" data-ff-tb="${this.selectedId}">${this.toolbarHtml(this.item(this.selectedId)!)}</div>` : "");

    this.overlayMount.querySelectorAll<HTMLImageElement>("img[data-ff-img]").forEach((imgEl) => {
      const raw = imgEl.dataset.ffImg || "";
      if (raw) resolveImageSrc(raw).then((url) => url && (imgEl.src = url));
    });

    this.rendering = false;
    this.overlayMount.querySelectorAll<HTMLElement>("[data-ff-id]").forEach((el) => this.wireItem(el));
    this.wireTip();
    this.drawArrows();
    this.placeToolbar();
    if (this.editingId) this.startEditing(this.editingId, false);
  }

  /** Curved hand-drawn arrows from each annotation to its target point. */
  private drawArrows() {
    const svg = this.overlayMount.querySelector<SVGSVGElement>("svg.ff-arrows");
    if (!svg) return;
    let html = "";
    for (const it of this.design.items) {
      if (it.kind !== "annotation" || !it.arrow) continue;
      const el = this.overlayMount.querySelector<HTMLElement>(`[data-ff-id="${it.id}"]`);
      const w = el?.offsetWidth || it.width;
      const h = el?.offsetHeight || it.height;
      const cx = this.ox() + it.x + w / 2;
      const cy = it.y + h / 2;
      const tx = this.ox() + it.arrow.x;
      const ty = it.arrow.y;
      // start on the label border, toward the target
      const dx = tx - cx;
      const dy = ty - cy;
      const sx = Math.abs(dx) * (h / 2) > Math.abs(dy) * (w / 2) ? w / 2 / Math.abs(dx || 1) : h / 2 / Math.abs(dy || 1);
      const x0 = cx + dx * Math.min(1, sx) + Math.sign(dx) * 4;
      const y0 = cy + dy * Math.min(1, sx) + Math.sign(dy) * 4;
      const len = Math.hypot(tx - x0, ty - y0);
      if (len < 12) continue;
      // control point bent to one side for a natural, hand-drawn curve
      const mx = (x0 + tx) / 2;
      const my = (y0 + ty) / 2;
      const nx = -(ty - y0) / len;
      const ny = (tx - x0) / len;
      const bend = Math.min(60, len * 0.25);
      const qx = mx + nx * bend;
      const qy = my + ny * bend;
      // arrow head from the curve's end tangent
      const ex = tx - qx;
      const ey = ty - qy;
      const el2 = Math.hypot(ex, ey) || 1;
      const ux = ex / el2;
      const uy = ey / el2;
      const hl = 12;
      const a1x = tx - ux * hl - uy * hl * 0.55;
      const a1y = ty - uy * hl + ux * hl * 0.55;
      const a2x = tx - ux * hl + uy * hl * 0.55;
      const a2y = ty - uy * hl - ux * hl * 0.55;
      const c = escapeHtml(it.color || INK_COLORS[0]);
      html += `<g stroke="${c}" fill="none" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity="${it.opacity}">
        <path d="M ${x0.toFixed(1)} ${y0.toFixed(1)} Q ${qx.toFixed(1)} ${qy.toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)}"/>
        <path d="M ${a1x.toFixed(1)} ${a1y.toFixed(1)} L ${tx.toFixed(1)} ${ty.toFixed(1)} L ${a2x.toFixed(1)} ${a2y.toFixed(1)}"/>
      </g>`;
    }
    svg.innerHTML = html;
    const sel = this.item(this.selectedId);
    const tip = this.overlayMount.querySelector<HTMLElement>("[data-ff-tip]");
    if (tip && sel?.arrow) {
      tip.style.left = `${this.ox() + sel.arrow.x}px`;
      tip.style.top = `${sel.arrow.y}px`;
    }
  }

  private wireTip() {
    const tip = this.overlayMount.querySelector<HTMLElement>("[data-ff-tip]");
    const it = this.item(this.selectedId);
    if (!tip || !it?.arrow) return;
    tip.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const sx = e.clientX;
      const sy = e.clientY;
      const ox = it.arrow!.x;
      const oy = it.arrow!.y;
      const move = (me: MouseEvent) => {
        it.arrow = { x: Math.max(-this.ox(), ox + me.clientX - sx), y: Math.max(0, oy + me.clientY - sy) };
        this.drawArrows();
      };
      const up = () => {
        window.removeEventListener("mousemove", move);
        window.removeEventListener("mouseup", up);
        this.persist();
      };
      window.addEventListener("mousemove", move);
      window.addEventListener("mouseup", up);
    });
  }

  /** Inline editing for annotations and sticky notes (contenteditable, saved on blur). */
  private startEditing(id: string, selectAll: boolean, at?: { x: number; y: number }) {
    const it = this.item(id);
    const el = this.overlayMount.querySelector<HTMLElement>(`[data-ff-id="${id}"] .ff-edit-text`);
    if (el && this.editingId === id && el.isContentEditable) {
      el.focus();
      return;
    }
    if (!it || !el) {
      if (it?.kind === "text") {
        openDesktopPrompt(t("design.cardText"), it.text || "", (txt) => {
          it.text = txt;
          this.persist();
          this.renderOverlay();
        });
      }
      return;
    }
    this.editingId = id;
    this.selectedId = id;
    el.contentEditable = "plaintext-only";
    if (el.contentEditable !== "plaintext-only") el.contentEditable = "true";
    el.spellcheck = false;
    el.closest(".ff-item")?.classList.add("editing");
    el.focus();
    let range = document.createRange();
    range.selectNodeContents(el);
    if (!selectAll) range.collapse(false);
    // the caret goes where the note was clicked, not always to the end
    const hit = at && document.caretRangeFromPoint ? document.caretRangeFromPoint(at.x, at.y) : null;
    if (hit && el.contains(hit.startContainer)) range = hit;
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    const finish = () => {
      if (this.rendering) return; // the element is being replaced; the text was already committed
      el.removeEventListener("blur", finish);
      if (this.editingId !== id) return;
      it.text = el.innerText.replace(/\n{3,}/g, "\n\n").trimEnd();
      this.editingId = null;
      if (it.kind === "annotation" && !it.text.trim()) {
        this.removeItem(it.id);
        return;
      }
      this.persist();
      this.renderOverlay();
    };
    el.addEventListener("blur", finish);
    el.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) {
        e.preventDefault();
        el.blur();
      }
    });
    el.addEventListener("input", () => {
      this.drawArrows();
      this.placeToolbar();
    });
  }

  private wireItem(el: HTMLElement) {
    const id = el.dataset.ffId!;
    const item = this.item(id);
    if (!item) return;
    const rerender = () => {
      this.persist();
      this.renderOverlay();
    };
    const tbEl = this.overlayMount.querySelector<HTMLElement>(`.ff-toolbar[data-ff-tb="${id}"]`);
    const q = <T extends HTMLElement>(sel: string): T[] => [
      ...el.querySelectorAll<T>(sel),
      ...(tbEl ? [...(tbEl.matches(sel) ? [tbEl as T] : []), ...tbEl.querySelectorAll<T>(sel)] : []),
    ];
    const on = (sel: string, fn: (b: HTMLElement, e: MouseEvent) => void) =>
      q(sel).forEach((b) =>
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          fn(b, e as MouseEvent);
        })
      );
    // keep the toolbar from starting drags or stealing focus from an edit
    q(".ff-toolbar").forEach((tb) => tb.addEventListener("mousedown", (e) => { e.stopPropagation(); e.preventDefault(); }));

    on("[data-ff-ink]", (b) => { item.color = b.dataset.ffInk; rerender(); });
    on("[data-ff-bg]", (b) => { item.bgColor = b.dataset.ffBg; rerender(); });
    const custom = (key: "color" | "bgColor", title: string) => (b: HTMLElement) => {
      const r = b.getBoundingClientRect();
      openColorStudioPopover({ x: r.left, y: r.bottom + 8 }, {
        title,
        initialColor: item[key] || "#e03e3e",
        onPick: (hex) => { if (hex) { item[key] = hex; rerender(); } },
      });
    };
    on("[data-ff-inkcustom]", custom("color", t("design.inkColor")));
    on("[data-ff-bgcustom]", custom("bgColor", t("design.paperColor")));
    on("[data-ff-col]", custom("bgColor", t("design.cardColor")));
    on("[data-ff-font]", () => {
      const i = FONT_ORDER.indexOf(item.font || "ink");
      item.font = FONT_ORDER[(i + 1) % FONT_ORDER.length];
      this.onToast(t("design.fontIs", { name: fontName(item.font) }));
      rerender();
    });
    on("[data-ff-size]", (b) => {
      item.fontSize = Math.max(10, Math.min(64, (item.fontSize || (item.kind === "sticky" ? 18 : 22)) + Number(b.dataset.ffSize)));
      rerender();
    });
    on("[data-ff-arrow]", () => {
      item.arrow = item.arrow ? null : { x: Math.max(8 - this.ox(), item.x - 90), y: item.y + (el.offsetHeight || 40) + 30 };
      rerender();
    });
    on("[data-ff-edit]", () => this.startEditing(id, false));
    on("[data-ff-flip]", () => { item.flip = !item.flip; rerender(); });
    on("[data-ff-op]", () => { item.opacity = item.opacity === 1 ? 0.6 : 1; rerender(); });
    on("[data-ff-zero]", () => { item.rotation = 0; rerender(); });
    on("[data-ff-front]", () => { item.zIndex = this.topZ(); rerender(); });
    on("[data-ff-back]", () => { item.zIndex = Math.max(1, Math.min(...this.design.items.map((i) => i.zIndex)) - 1); rerender(); });
    on("[data-ff-del]", () => this.removeItem(id));

    el.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.selectedId = id;
      this.renderOverlay();
      const actions: ContextAction[] = [];
      if (item.kind === "annotation" || item.kind === "sticky" || item.kind === "text") {
        actions.push({ label: t("design.editPlain"), icon: icons.pen, action: () => this.startEditing(id, false) });
      }
      if (item.kind === "annotation") {
        actions.push({ label: item.arrow ? t("design.arrowRemove") : t("design.arrowAdd"), icon: icons.arrowUpRight, action: () => { item.arrow = item.arrow ? null : { x: Math.max(8 - this.ox(), item.x - 90), y: item.y + 70 }; rerender(); } });
      }
      if (item.kind === "text") {
        (["sticky", "glass", "outline", "pill"] as const).forEach((s, i) =>
          actions.push({ label: t("design.styleIs", { name: [t("design.stSticky"), t("design.stGlass"), t("design.stOutline"), t("design.stPill")][i] }), action: () => { item.cardStyle = s; rerender(); } })
        );
      }
      actions.push(
        { label: t("design.zeroTiltDeg"), action: () => { item.rotation = 0; rerender(); } },
        {
          label: t("edm.duplicate"),
          action: () => {
            this.design.items.push({ ...item, id: uid(), x: item.x + 24, y: item.y + 24, zIndex: this.topZ(), arrow: item.arrow ? { x: item.arrow.x + 24, y: item.arrow.y + 24 } : item.arrow });
            rerender();
          },
        },
        { label: t("design.toFront"), action: () => { item.zIndex = this.topZ(); rerender(); } },
        { label: t("design.toBack"), action: () => { item.zIndex = Math.max(1, item.zIndex - 1); rerender(); } },
        { sep: true, label: "" },
        { label: t("design.removeFromPage"), danger: true, kbd: "Del", action: () => this.removeItem(id) }
      );
      this.onContextMenu(e.clientX, e.clientY, actions);
    });

    el.addEventListener("dblclick", (e) => {
      e.stopPropagation();
      if (this.editingId === id) return;
      if (item.kind === "annotation" || item.kind === "sticky" || item.kind === "text") this.startEditing(id, false);
    });

    el.addEventListener("mousedown", (e) => {
      const target = e.target as HTMLElement;
      if (e.button !== 0) return;
      if (target.closest("[data-ff-rot], [data-ff-res], .ff-toolbar")) return;
      if (target.isContentEditable) {
        e.stopPropagation();
        return; // clicking inside the text being edited moves the caret
      }
      e.stopPropagation();
      e.preventDefault();
      const wasSelected = this.selectedId === id;
      if (this.selectedId !== id) {
        this.selectedId = id;
        this.editingId = null;
        this.renderOverlay();
      }
      const startX = e.clientX;
      const startY = e.clientY;
      const ox = item.x;
      const oy = item.y;
      let moved = false;
      const move = (me: MouseEvent) => {
        if (!moved && Math.hypot(me.clientX - startX, me.clientY - startY) < 3) return;
        moved = true;
        item.x = Math.max(-this.ox(), ox + (me.clientX - startX));
        item.y = Math.max(0, oy + (me.clientY - startY));
        const liveEl = this.overlayMount.querySelector<HTMLElement>(`[data-ff-id="${id}"]`);
        if (liveEl) {
          liveEl.style.left = `${this.ox() + item.x}px`;
          liveEl.style.top = `${item.y}px`;
        }
        if (item.kind === "annotation") this.drawArrows();
        this.placeToolbar();
      };
      const up = (ue: MouseEvent) => {
        window.removeEventListener("mousemove", move);
        window.removeEventListener("mouseup", up);
        if (moved) {
          this.persist();
          return;
        }
        // A click without dragging writes into a note, like clicking text on the page. (Only a
        // double click did, so a moved note looked locked.) The tilted card opens its text box
        // on a second click, so the first one can still pick it for its toolbar.
        if (item.kind === "sticky" || item.kind === "annotation") this.startEditing(id, false, { x: ue.clientX, y: ue.clientY });
        else if (item.kind === "text" && wasSelected) this.startEditing(id, false);
      };
      window.addEventListener("mousemove", move);
      window.addEventListener("mouseup", up);
    });

    q("[data-ff-rot]").forEach((h) =>
      h.addEventListener("mousedown", (e) => {
        e.stopPropagation();
        e.preventDefault();
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const move = (me: MouseEvent) => {
          let deg = Math.round(Math.atan2(me.clientY - cy, me.clientX - cx) * (180 / Math.PI) + 90);
          if (deg > 180) deg -= 360;
          // snap to 0/±45/±90 when close, Shift snaps in 15° steps
          if (me.shiftKey) deg = Math.round(deg / 15) * 15;
          else if (Math.abs(deg % 45) < 4) deg = Math.round(deg / 45) * 45;
          item.rotation = deg;
          el.style.transform = `rotate(${deg}deg)`;
          this.placeToolbar();
        };
        const up = () => {
          window.removeEventListener("mousemove", move);
          window.removeEventListener("mouseup", up);
          rerender();
        };
        window.addEventListener("mousemove", move);
        window.addEventListener("mouseup", up);
      })
    );

    q("[data-ff-res]").forEach((h) =>
      h.addEventListener("mousedown", (e) => {
        e.stopPropagation();
        e.preventDefault();
        const dir = h.dataset.ffRes!.split(":")[1];
        const sx = e.clientX;
        const sy = e.clientY;
        const ow = item.width;
        const oh = item.height;
        const ox = item.x;
        const oy = item.y;
        // stickers and images keep their aspect ratio
        const keepRatio = item.kind === "sticker" || (item.kind === "image" && !e.shiftKey);
        const ratio = oh / (ow || 1);
        const move = (me: MouseEvent) => {
          const dx = me.clientX - sx;
          const dy = me.clientY - sy;
          let nw = ow + (dir.includes("e") ? dx : -dx);
          let nh = oh + (dir.includes("s") ? dy : -dy);
          nw = Math.max(item.kind === "sticker" ? 32 : 60, nw);
          nh = Math.max(32, nh);
          if (keepRatio) nh = Math.round(nw * ratio);
          item.width = Math.round(nw);
          item.height = Math.round(nh);
          if (dir.includes("w")) item.x = ox + (ow - item.width);
          if (dir.includes("n")) item.y = oy + (oh - item.height);
          el.style.width = `${item.width}px`;
          if (item.kind !== "annotation") el.style.height = `${item.height}px`;
          el.style.left = `${this.ox() + item.x}px`;
          el.style.top = `${item.y}px`;
          if (item.kind === "annotation") this.drawArrows();
          this.placeToolbar();
        };
        const up = () => {
          window.removeEventListener("mousemove", move);
          window.removeEventListener("mouseup", up);
          rerender();
        };
        window.addEventListener("mousemove", move);
        window.addEventListener("mouseup", up);
      })
    );
  }
}

/** CSS placed inside a style="" attribute: its double quotes (data: URLs) must not end the attribute. */
function attrCss(css: string): string {
  return css.replace(/"/g, "&quot;");
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
