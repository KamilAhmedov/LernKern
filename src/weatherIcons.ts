import { t } from "./i18n";
/* ============================================================================
 * Hand-drawn weather icons for the weather block (no emoji, no icon font):
 * soft gradients, gentle motion (off with reduced motion), and in the "Sevimli"
 * look small faces. Every icon gets its own gradient ids, so many icons on one
 * page never borrow each other's paint.
 * ============================================================================ */

export type WxKind = "clear" | "partly" | "cloudy" | "fog" | "drizzle" | "rain" | "sleet" | "snow" | "showers" | "thunder";

/** WMO weather code (Open-Meteo) → icon kind and Turkish description. */
export function wmo(code: number): { kind: WxKind; tr: string } {
  switch (code) {
    case 0: return { kind: "clear", tr: t("wxc.clear") };
    case 1: return { kind: "partly", tr: t("wxc.few") };
    case 2: return { kind: "partly", tr: t("wxc.partly") };
    case 3: return { kind: "cloudy", tr: t("wxc.overcast") };
    case 45: return { kind: "fog", tr: t("wxc.fog") };
    case 48: return { kind: "fog", tr: t("wxc.rime") };
    case 51: return { kind: "drizzle", tr: t("wxc.drizzleLight") };
    case 53: return { kind: "drizzle", tr: t("wxc.drizzle") };
    case 55: return { kind: "drizzle", tr: t("wxc.drizzleHeavy") };
    case 56: case 57: return { kind: "sleet", tr: t("wxc.drizzleFreeze") };
    case 61: return { kind: "rain", tr: t("wxc.rainLight") };
    case 63: return { kind: "rain", tr: t("wxc.rain") };
    case 65: return { kind: "rain", tr: t("wxc.rainHeavy") };
    case 66: case 67: return { kind: "sleet", tr: t("wxc.rainFreeze") };
    case 71: return { kind: "snow", tr: t("wxc.snowLight") };
    case 73: return { kind: "snow", tr: t("wxc.snow") };
    case 75: return { kind: "snow", tr: t("wxc.snowHeavy") };
    case 77: return { kind: "snow", tr: t("wxc.snowGrains") };
    case 80: return { kind: "showers", tr: t("wxc.showersLight") };
    case 81: return { kind: "showers", tr: t("wxc.showers") };
    case 82: return { kind: "showers", tr: t("wxc.showersHeavy") };
    case 85: case 86: return { kind: "snow", tr: t("wxc.snowShowers") };
    case 95: return { kind: "thunder", tr: t("wxc.thunder") };
    case 96: case 99: return { kind: "thunder", tr: t("wxc.hail") };
    default: return { kind: "cloudy", tr: t("wxc.unknown") };
  }
}

let seq = 0;
const INK = "#3a3550";

/** Two dot eyes, a smile (or an "o" when surprised) and pink cheeks around cx, cy. */
function face(cx: number, cy: number, mood: "happy" | "calm" | "wow" | "sleepy" = "happy", s = 1): string {
  const e = 4.6 * s;
  const eyes =
    mood === "sleepy"
      ? `<path d="M${cx - e - 1.6 * s} ${cy - 1} q${1.6 * s} ${1.4 * s} ${3.2 * s} 0M${cx + e - 1.6 * s} ${cy - 1} q${1.6 * s} ${1.4 * s} ${3.2 * s} 0" fill="none" stroke="${INK}" stroke-width="${1.3 * s}" stroke-linecap="round"/>`
      : `<circle cx="${cx - e}" cy="${cy - 1}" r="${1.45 * s}" fill="${INK}"/><circle cx="${cx + e}" cy="${cy - 1}" r="${1.45 * s}" fill="${INK}"/>` +
        `<circle cx="${cx - e + 0.5 * s}" cy="${cy - 1.5 * s}" r="${0.45 * s}" fill="#fff"/><circle cx="${cx + e + 0.5 * s}" cy="${cy - 1.5 * s}" r="${0.45 * s}" fill="#fff"/>`;
  const mouth =
    mood === "wow"
      ? `<ellipse cx="${cx}" cy="${cy + 3 * s}" rx="${1.3 * s}" ry="${1.6 * s}" fill="${INK}"/>`
      : mood === "calm" || mood === "sleepy"
        ? `<path d="M${cx - 2 * s} ${cy + 2.6 * s} q${2 * s} ${1.4 * s} ${4 * s} 0" fill="none" stroke="${INK}" stroke-width="${1.3 * s}" stroke-linecap="round"/>`
        : `<path d="M${cx - 3 * s} ${cy + 2.2 * s} q${3 * s} ${3 * s} ${6 * s} 0" fill="none" stroke="${INK}" stroke-width="${1.4 * s}" stroke-linecap="round"/>`;
  const cheeks = `<ellipse cx="${cx - e - 3.2 * s}" cy="${cy + 2.4 * s}" rx="${2.1 * s}" ry="${1.4 * s}" fill="#ff8fab" opacity=".55"/><ellipse cx="${cx + e + 3.2 * s}" cy="${cy + 2.4 * s}" rx="${2.1 * s}" ry="${1.4 * s}" fill="#ff8fab" opacity=".55"/>`;
  return `<g class="wx-face">${cheeks}${eyes}${mouth}</g>`;
}

function sun(id: string, cx: number, cy: number, r: number, withFace: boolean): string {
  const rays = Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4;
    const r1 = r + 3.5, r2 = r + 8;
    return `<line x1="${(cx + r1 * Math.cos(a)).toFixed(1)}" y1="${(cy + r1 * Math.sin(a)).toFixed(1)}" x2="${(cx + r2 * Math.cos(a)).toFixed(1)}" y2="${(cy + r2 * Math.sin(a)).toFixed(1)}"/>`;
  }).join("");
  return `<radialGradient id="${id}s" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#fff3a8"/><stop offset=".55" stop-color="#ffd23f"/><stop offset="1" stop-color="#ffa62b"/></radialGradient>
    <g class="wx-rays" stroke="#ffc23d" stroke-width="3" stroke-linecap="round">${rays}</g>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}s)"/>
    ${withFace ? face(cx, cy + 1, "happy", r / 13) : ""}`;
}

function moon(id: string, cx: number, cy: number, r: number, withFace: boolean): string {
  // crescent: big disc minus an offset disc (mask), plus two small stars
  return `<radialGradient id="${id}m" cx="35%" cy="35%" r="75%"><stop offset="0" stop-color="#fff8d6"/><stop offset="1" stop-color="#f6c95a"/></radialGradient>
    <mask id="${id}k"><rect x="0" y="0" width="64" height="64" fill="#fff"/><circle cx="${cx + r * 0.62}" cy="${cy - r * 0.42}" r="${r * 0.86}" fill="#000"/></mask>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}m)" mask="url(#${id}k)"/>
    <g class="wx-twinkle" fill="#fff6c9"><path d="M50 12l1.2 2.8 2.8 1.2-2.8 1.2L50 20l-1.2-2.8-2.8-1.2 2.8-1.2z"/><path d="M56 26l.8 1.7 1.7.8-1.7.8-.8 1.7-.8-1.7-1.7-.8 1.7-.8z"/></g>
    ${withFace ? face(cx - r * 0.28, cy + r * 0.12, "sleepy", r / 16) : ""}`;
}

/** Cloud of three circles over a flat base; tone "light" | "grey" | "dark". */
function cloud(id: string, tx: number, ty: number, sc: number, tone: "light" | "grey" | "dark", withFace: boolean, mood: "happy" | "calm" | "wow" = "calm"): string {
  const [a, b] = tone === "light" ? ["#ffffff", "#dfe8f5"] : tone === "grey" ? ["#eef2f8", "#b9c6d8"] : ["#c6cfdd", "#7f8ca3"];
  return `<linearGradient id="${id}c" x1="0" y1="14" x2="0" y2="48" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
    <g class="wx-cloud" transform="translate(${tx} ${ty}) scale(${sc})">
      <g><g fill="url(#${id}c)" filter="url(#${id}sh)"><circle cx="22" cy="36" r="10"/><circle cx="33" cy="27" r="13"/><circle cx="45" cy="37" r="9"/><rect x="22" y="33" width="23" height="13" rx="2"/></g>
      ${withFace ? face(33, 36.5, mood, 0.95) : ""}</g>
    </g>`;
}

const shadow = (id: string) =>
  `<filter id="${id}sh" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="1.6" stdDeviation="1.4" flood-color="#3c4a66" flood-opacity=".22"/></filter>`;

const drops = (n: number, heavy: boolean) =>
  Array.from({ length: n }, (_, i) => {
    const x = 22 + i * (22 / Math.max(1, n - 1));
    return `<line class="wx-drop" style="animation-delay:${(i * 0.27).toFixed(2)}s" x1="${x.toFixed(1)}" y1="46" x2="${(x - 2).toFixed(1)}" y2="${heavy ? 54 : 51}" stroke="#4aa3ff" stroke-width="${heavy ? 3 : 2.4}" stroke-linecap="round"/>`;
  }).join("");

const flakes = (n: number) =>
  Array.from({ length: n }, (_, i) => {
    const x = 22 + i * (22 / Math.max(1, n - 1)), y = 50 + (i % 2) * 5;
    // six-armed flake
    const arms = [0, 60, 120].map((a) => {
      const r = (a * Math.PI) / 180, dx = 3.2 * Math.cos(r), dy = 3.2 * Math.sin(r);
      return `M${(x - dx).toFixed(1)} ${(y - dy).toFixed(1)}L${(x + dx).toFixed(1)} ${(y + dy).toFixed(1)}`;
    }).join("");
    return `<g class="wx-flake" style="animation-delay:${(i * 0.4).toFixed(1)}s"><path d="${arms}" stroke="#7fb8f0" stroke-width="1.6" stroke-linecap="round"/><circle cx="${x.toFixed(1)}" cy="${y}" r="1.1" fill="#7fb8f0"/></g>`;
  }).join("");

/**
 * SVG icon (viewBox 64×64). `night` swaps the sun for the moon;
 * `cute` adds faces; `still` turns motion off (small icons in lists).
 */
export function wxIcon(kind: WxKind, opts: { night?: boolean; cute?: boolean; still?: boolean } = {}): string {
  const id = `wx${(++seq).toString(36)}`;
  const f = !!opts.cute;
  const sky = (cx: number, cy: number, r: number) => (opts.night ? moon(id, cx, cy, r, f) : sun(id, cx, cy, r, f));
  let body: string;
  switch (kind) {
    case "clear":
      body = opts.night ? moon(id, 30, 33, 17, f) : sun(id, 32, 32, 14, f);
      break;
    case "partly":
      body = `${opts.night ? moon(id, 24, 22, 11, false) : sun(id, 24, 22, 10, false)}${cloud(id, 4, 8, 0.92, "light", f, "happy")}`;
      break;
    case "cloudy":
      body = `${cloud(id, -9, -4, 0.75, "grey", false)}${cloud(id + "b", 2, 4, 0.98, "light", f)}`;
      break;
    case "fog":
      body = `${cloud(id, 0, -6, 1, "grey", f)}<g class="wx-fog" stroke="#a9b6c9" stroke-width="3" stroke-linecap="round"><line x1="14" y1="47" x2="44" y2="47"/><line x1="22" y1="53" x2="52" y2="53"/><line x1="16" y1="59" x2="36" y2="59"/></g>`;
      break;
    case "drizzle":
      body = `${cloud(id, 0, -8, 1, "grey", f)}${drops(3, false)}`;
      break;
    case "rain":
      body = `${cloud(id, 0, -8, 1, "grey", f)}${drops(4, true)}`;
      break;
    case "showers":
      body = `${sky(22, 18, 9)}${cloud(id + "b", 2, -4, 0.95, "grey", f)}${drops(3, true)}`;
      break;
    case "sleet":
      body = `${cloud(id, 0, -8, 1, "grey", f)}${drops(2, false)}${flakes(2)}`;
      break;
    case "snow":
      body = `${cloud(id, 0, -8, 1, "light", f, "happy")}${flakes(4)}`;
      break;
    case "thunder":
      body = `${cloud(id, 0, -8, 1, "dark", f, "wow")}<path class="wx-bolt" d="M34 40l-7 11h6l-3 9 10-13h-6l4-7z" fill="#ffd43b" stroke="#f59f00" stroke-width="1" stroke-linejoin="round"/>${drops(2, false).replace(/x1="22/g, 'x1="18').replace(/x2="20/g, 'x2="16')}`;
      break;
  }
  return `<svg class="wx-icon wx-${kind}${opts.still ? " still" : ""}" viewBox="0 0 64 64" aria-hidden="true"><defs>${shadow(id)}${kind === "cloudy" || kind === "showers" ? shadow(id + "b") : ""}</defs>${body}</svg>`;
}
