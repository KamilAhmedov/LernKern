/* ============================================================================
 * v0.13 blocks for everyday templates: ingredients with a serving scaler,
 * expense tracker, German verb conjugation, grouped checklist, contact cards,
 * day schedule, grade average, counters and a daily check-in.
 * Same model as moreBlocks: one atom node, saved as a single <div data-*> line,
 * colour + look switchable from the hover toolbar.
 * ============================================================================ */
import { resolveBlockAccentColor } from "./colorStudio";
import { icons } from "./icons";
import { colorBtn, cycle, DEL_BTN, fitTextarea, guardInput, hashHue, parseList, simpleBlock, wireColor, wireVariant } from "./moreBlocks";
import { escapeAttr, escapeHtml } from "./visualBlocks";
import { newPeriod } from "./stats";
import { LibraryBlock } from "./libraryBlock";
import { StatsBlock } from "./statsBlock";
import { CalendarBlock, ClockBlock } from "./timeBlocks";
import { MediaBlock } from "./mediaBlock";
import { WeatherBlock } from "./weatherBlock";
import { fmtNumber, t, tn } from "./i18n";

/* ---------- small helpers ---------- */
const num = (v: unknown): number => {
  const n = parseFloat(String(v ?? "").trim().replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
};
const fmt = (n: number, digits = 2) => (Number.isFinite(n) ? fmtNumber(n, { maximumFractionDigits: digits }) : "");
const money = (n: number, cur: string) => `${fmtNumber(Number.isFinite(n) ? n : 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`;
const pad = (n: number) => String(n).padStart(2, "0");
const isoDay = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hueColor = (s: string) => `hsl(${hashHue(s || t("lblk.otherCat"))} 55% 50%)`;

function clicks(dom: HTMLElement, sel: string, fn: (el: HTMLElement) => void) {
  dom.querySelectorAll<HTMLElement>(sel).forEach((el) =>
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      fn(el);
    })
  );
}
function fields(dom: HTMLElement, sel: string, fn: (el: HTMLInputElement, v: string) => void) {
  dom.querySelectorAll<HTMLInputElement>(sel).forEach((el) => guardInput(el, (v) => fn(el, v)));
}
function focusLast(dom: HTMLElement, sel: string) {
  requestAnimationFrame(() => {
    const list = dom.querySelectorAll<HTMLInputElement>(sel);
    list[list.length - 1]?.focus();
  });
}
const titleInput = (v: unknown, ph = t("mblk.title")) => `<input type="text" class="lb-title" value="${escapeAttr(String(v ?? ""))}" placeholder="${ph}" />`;
const pill = (attr: string, label: string, on = false) => `<button type="button" class="blk-tool-pill ${on ? "on" : ""}" ${attr}>${label}</button>`;
const chk = (attr: string, on: boolean) => `<button type="button" class="lb-chk ${on ? "on" : ""}" ${attr} aria-pressed="${on}">${on ? icons.check : ""}</button>`;
const delBtn = (attr: string) => `<button type="button" class="lb-del" ${attr} title="${t("common.delete")}">×</button>`;

const svgIcon = (body: string) => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const IC = {
  phone: svgIcon(`<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>`),
  mail: svgIcon(`<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>`),
  pin: svgIcon(`<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>`),
  copy: svgIcon(`<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>`),
};

/* ================= 1. Ingredients with serving scaler ================= */
interface Ing { q: string; u: string; n: string; d?: boolean }
const DEFAULT_ING = (): Ing[] => [
  { q: "250", u: "g", n: t("lblk.i1") },
  { q: "1", u: t("lblk.pcs"), n: t("lblk.i2") },
  { q: "2", u: "yk", n: t("lblk.i3") },
  { q: "1", u: "yk", n: t("lblk.i4") },
  { q: "1,5", u: "L", n: t("lblk.i5") },
  { q: "", u: "", n: t("lblk.i6") },
];

export const IngredientsBlock = simpleBlock({
  name: "ingredientsBlock",
  marker: "data-ingredients",
  attrs: {
    title: ["data-title", () => t("lblk.ingTitle")],
    items: ["data-items", () => JSON.stringify(DEFAULT_ING())],
    base: ["data-base", "4"],
    serv: ["data-serv", "4"],
    color: ["data-color", "#d9730d"],
    variant: ["data-variant", "list"],
  },
  render(dom, attrs, patch) {
    const accent = resolveBlockAccentColor(String(attrs.color || ""), "#d9730d");
    const items = parseList<Ing>(attrs.items, DEFAULT_ING()).map((x) => ({ q: String(x?.q ?? ""), u: String(x?.u ?? ""), n: String(x?.n ?? ""), d: !!x?.d }));
    const base = Math.max(1, Math.round(num(attrs.base)) || 1);
    const serv = Math.max(1, Math.round(num(attrs.serv)) || base);
    const k = serv / base;
    const save = () => patch({ items: JSON.stringify(items) });
    const variant = String(attrs.variant || "list");
    const [vLabel, vNext] = cycle(["list", "compact", "cards"], { list: t("mblk.list"), compact: t("lblk.twoCols"), cards: t("mblk.cards") }, variant);
    const shown = (q: string) => {
      const n = num(q);
      return Number.isFinite(n) ? fmt(n * k) : q;
    };
    const done = items.filter((x) => x.d).length;
    dom.className = `viz-block viz-life viz-ing ingv-${variant}`;
    dom.style.setProperty("--blk-accent", accent);
    dom.innerHTML = `
      <div class="lb-head">
        ${titleInput(attrs.title)}
        <div class="ing-serv" title="${t("lblk.servingsTip")}">
          <button type="button" class="lb-step" data-sv="-1">−</button>
          <b>${serv}</b><span>${t("lblk.servings")}</span>
          <button type="button" class="lb-step" data-sv="1">+</button>
        </div>
      </div>
      ${serv !== base ? `<div class="ing-note">${t("lblk.recipeFor", { base, k: fmt(k) })} <button type="button" class="lb-link" data-keep>${t("lblk.keepServings")}</button><button type="button" class="lb-link" data-orig>${t("lblk.original")}</button></div>` : ""}
      <div class="ing-list">${items
        .map(
          (x, i) => `
        <div class="ing-row ${x.d ? "done" : ""}">
          ${chk(`data-chk="${i}"`, !!x.d)}
          <input type="text" class="ing-q" data-i="${i}" value="${escapeAttr(shown(x.q))}" placeholder="${t("lblk.qty")}" />
          <input type="text" class="ing-u" data-i="${i}" value="${escapeAttr(x.u)}" placeholder="${t("lblk.unit")}" />
          <input type="text" class="ing-n" data-i="${i}" value="${escapeAttr(x.n)}" placeholder="${t("lblk.ingredient")}" />
          ${delBtn(`data-del="${i}"`)}
        </div>`
        )
        .join("")}</div>
      <div class="lb-foot"><button type="button" class="lb-add">${t("lblk.addIng")}</button><span class="lb-sum">${t("lblk.readyOf", { done, total: items.length })}</span></div>
      <div class="vb-tools">${pill("data-var", vLabel)}${pill("data-clear", t("lblk.clearMarks"))}${colorBtn(accent)}${DEL_BTN}</div>`;
    fields(dom, ".lb-title", (_el, v) => patch({ title: v }));
    fields(dom, ".ing-q", (el, v) => {
      const n = num(v);
      items[Number(el.dataset.i)].q = Number.isFinite(n) ? String(Math.round((n / k) * 1000) / 1000).replace(".", ",") : v;
      save();
    });
    fields(dom, ".ing-u", (el, v) => { items[Number(el.dataset.i)].u = v; save(); });
    fields(dom, ".ing-n", (el, v) => { items[Number(el.dataset.i)].n = v; save(); });
    clicks(dom, "[data-chk]", (el) => { const x = items[Number(el.dataset.chk)]; x.d = !x.d; save(); });
    clicks(dom, "[data-del]", (el) => { items.splice(Number(el.dataset.del), 1); save(); });
    clicks(dom, "[data-sv]", (el) => patch({ serv: String(Math.max(1, serv + Number(el.dataset.sv))) }));
    clicks(dom, "[data-orig]", () => patch({ serv: String(base) }));
    clicks(dom, "[data-keep]", () => {
      items.forEach((x) => { x.q = shown(x.q); });
      patch({ items: JSON.stringify(items), base: String(serv) });
    });
    clicks(dom, "[data-clear]", () => { items.forEach((x) => (x.d = false)); save(); });
    clicks(dom, ".lb-add", () => { items.push({ q: "", u: "", n: "", d: false }); save(); focusLast(dom, ".ing-n"); });
    wireVariant(dom, vNext, patch);
    wireColor(dom, t("lblk.ingColor"), accent, patch);
  },
});

/* ================= 2. Expense tracker ================= */
interface Exp { d: string; t: string; c: string; a: string }
const DEFAULT_EXP = (): Exp[] => [
  { d: isoDay(), t: t("lblk.x1"), c: t("lblk.catMarket"), a: "42.30" },
  { d: isoDay(), t: "Deutschlandticket", c: t("lblk.catTransport"), a: "58" },
  { d: isoDay(), t: t("lblk.x3"), c: t("lblk.catFun"), a: "12.5" },
];
const CURRENCIES = ["€", "₺", "$", "£", "CHF"];

export const ExpensesBlock = simpleBlock({
  name: "expensesBlock",
  marker: "data-expenses",
  track: "list",
  attrs: {
    title: ["data-title", () => t("lblk.expTitle")],
    items: ["data-items", () => JSON.stringify(DEFAULT_EXP())],
    budget: ["data-budget", "300"],
    cur: ["data-cur", "€"],
    color: ["data-color", "#0f7b6c"],
    variant: ["data-variant", "table"],
  },
  render(dom, attrs, patch) {
    const accent = resolveBlockAccentColor(String(attrs.color || ""), "#0f7b6c");
    const items = parseList<Exp>(attrs.items, DEFAULT_EXP()).map((x) => ({ d: String(x?.d ?? ""), t: String(x?.t ?? ""), c: String(x?.c ?? ""), a: String(x?.a ?? "") }));
    const save = () => patch({ items: JSON.stringify(items) });
    const cur = String(attrs.cur || "€");
    const budget = num(attrs.budget);
    const variant = String(attrs.variant || "table");
    const [vLabel, vNext] = cycle(["table", "split", "compact"], { table: t("edm.table"), split: t("lblk.sideBySide"), compact: t("mblk.plain") }, variant);
    const total = items.reduce((s, x) => s + (num(x.a) || 0), 0);
    const left = Number.isFinite(budget) ? budget - total : NaN;
    const pct = Number.isFinite(budget) && budget > 0 ? (total / budget) * 100 : 0;
    const cats = new Map<string, number>();
    items.forEach((x) => cats.set(x.c.trim() || t("lblk.otherCat"), (cats.get(x.c.trim() || t("lblk.otherCat")) || 0) + (num(x.a) || 0)));
    const catList = [...cats].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const listId = `exp-c-${Math.random().toString(36).slice(2, 8)}`;
    const nextCur = CURRENCIES[(CURRENCIES.indexOf(cur) + 1) % CURRENCIES.length];
    dom.className = `viz-block viz-life viz-exp expv-${variant}`;
    dom.style.setProperty("--blk-accent", accent);
    const catsHtml = catList.length
      ? `<div class="exp-catbox">
          <div class="exp-stack">${catList.map(([c, v]) => `<span style="width:${(v / total) * 100}%;background:${hueColor(c)}" title="${escapeAttr(c)}"></span>`).join("")}</div>
          <div class="exp-cats">${catList
            .map(([c, v]) => `<div class="exp-cat"><i style="background:${hueColor(c)}"></i><span>${escapeHtml(c)}</span><b>${money(v, cur)}</b><em>${t("stats.percent", { n: Math.round((v / total) * 100) })}</em></div>`)
            .join("")}</div>
        </div>`
      : "";
    dom.innerHTML = `
      <div class="lb-head">${titleInput(attrs.title)}<span class="lb-sum">${tn("lblk.entries", items.length)}</span></div>
      <div class="exp-stats">
        <div><small>${t("lblk.spent")}</small><b>${money(total, cur)}</b></div>
        <div><small>${t("lblk.budget")}</small><span class="exp-bud"><input type="text" class="exp-budget" value="${Number.isFinite(budget) ? escapeAttr(fmt(budget)) : ""}" placeholder="${t("lblk.none")}" />${cur}</span></div>
        <div class="${left < 0 ? "neg" : ""}"><small>${left < 0 ? t("lblk.over") : t("lblk.left")}</small><b>${Number.isFinite(left) ? money(Math.abs(left), cur) : "—"}</b></div>
      </div>
      ${Number.isFinite(budget) && budget > 0 ? `<div class="exp-bar ${pct > 100 ? "over" : pct > 85 ? "warn" : ""}"><div style="width:${Math.min(100, pct)}%"></div></div>` : ""}
      <div class="exp-body">
        <div class="exp-main">
          <div class="exp-list">${items
            .map(
              (x, i) => `
            <div class="exp-row">
              <input type="date" class="exp-d" data-i="${i}" value="${escapeAttr(x.d)}" />
              <input type="text" class="exp-t" data-i="${i}" value="${escapeAttr(x.t)}" placeholder="${t("lblk.forWhat")}" />
              <span class="exp-cwrap" style="--cc:${hueColor(x.c.trim() || t("lblk.otherCat"))}"><i></i><input type="text" class="exp-c" data-i="${i}" list="${listId}" value="${escapeAttr(x.c)}" placeholder="${t("lblk.category")}" /></span>
              <input type="text" class="exp-a" data-i="${i}" value="${x.a === "" ? "" : escapeAttr(money(num(x.a), "").trim())}" placeholder="0,00" />
              ${delBtn(`data-del="${i}"`)}
            </div>`
            )
            .join("")}</div>
          <datalist id="${listId}">${[...new Set([t("lblk.catMarket"), t("lblk.catRent"), t("lblk.catTransport"), t("lblk.catBills"), t("lblk.catFun"), t("lblk.catHealth"), t("lblk.catClothes"), ...cats.keys()])].map((c) => `<option value="${escapeAttr(c)}"></option>`).join("")}</datalist>
          <div class="lb-foot"><button type="button" class="lb-add">${t("lblk.addExp")}</button></div>
        </div>
        ${variant === "compact" ? "" : catsHtml}
      </div>
      <div class="vb-tools">${pill("data-var", vLabel)}${pill("data-cur", t("lblk.currency", { cur: escapeHtml(cur) }))}${colorBtn(accent)}${DEL_BTN}</div>`;
    fields(dom, ".lb-title", (_el, v) => patch({ title: v }));
    fields(dom, ".exp-budget", (_el, v) => { const n = num(v); patch({ budget: Number.isFinite(n) ? String(n) : "" }); });
    fields(dom, ".exp-d", (el, v) => { items[Number(el.dataset.i)].d = v; save(); });
    fields(dom, ".exp-t", (el, v) => { items[Number(el.dataset.i)].t = v; save(); });
    fields(dom, ".exp-c", (el, v) => { items[Number(el.dataset.i)].c = v.trim(); save(); });
    fields(dom, ".exp-a", (el, v) => {
      const raw = v.replace(cur, "").trim();
      // "1.234,50" (Turkish / German) or "12.5" (dot decimal)
      const n = num(raw.includes(",") ? raw.replace(/\./g, "") : raw);
      items[Number(el.dataset.i)].a = Number.isFinite(n) ? String(n) : "";
      save();
    });
    clicks(dom, "[data-del]", (el) => { items.splice(Number(el.dataset.del), 1); save(); });
    clicks(dom, ".lb-add", () => { items.push({ d: isoDay(), t: "", c: "", a: "" }); save(); focusLast(dom, ".exp-t"); });
    clicks(dom, "[data-cur]", () => patch({ cur: nextCur }));
    wireVariant(dom, vNext, patch);
    wireColor(dom, t("lblk.expColor"), accent, patch);
  },
});

/* ================= 3. German verb conjugation ================= */
interface Tense { n: string; f: string[] }
const PERSONS = ["ich", "du", "er/sie/es", "wir", "ihr", "sie/Sie"];
const TENSE_NAMES = ["Präsens", "Präteritum", "Perfekt", "Futur I", "Konjunktiv II", "Plusquamperfekt", "Imperativ"];
const DEFAULT_TENSES = (): Tense[] => [
  { n: "Präsens", f: ["fahre", "fährst", "fährt", "fahren", "fahrt", "fahren"] },
  { n: "Präteritum", f: ["fuhr", "fuhrst", "fuhr", "fuhren", "fuhrt", "fuhren"] },
  { n: "Perfekt", f: ["bin gefahren", "bist gefahren", "ist gefahren", "sind gefahren", "seid gefahren", "sind gefahren"] },
];

export const ConjugationBlock = simpleBlock({
  name: "conjugationBlock",
  marker: "data-conjugation",
  attrs: {
    verb: ["data-verb", "fahren"],
    meaning: ["data-meaning", () => t("lblk.vMeaning")],
    tenses: ["data-tenses", () => JSON.stringify(DEFAULT_TENSES())],
    note: ["data-note", () => t("lblk.vNote")],
    color: ["data-color", "#2383e2"],
    variant: ["data-variant", "table"],
    quiz: ["data-quiz", "false"],
  },
  render(dom, attrs, patch) {
    const accent = resolveBlockAccentColor(String(attrs.color || ""), "#2383e2");
    const tenses = parseList<Tense>(attrs.tenses, DEFAULT_TENSES())
      .slice(0, 4)
      .map((t) => ({ n: String(t?.n ?? ""), f: Array.from({ length: 6 }, (_, i) => String(t?.f?.[i] ?? "")) }));
    if (!tenses.length) tenses.push({ n: "Präsens", f: Array(6).fill("") });
    const save = () => patch({ tenses: JSON.stringify(tenses) });
    const variant = String(attrs.variant || "table");
    const quiz = String(attrs.quiz) === "true";
    const [vLabel, vNext] = cycle(["table", "cards"], { table: t("edm.table"), cards: t("mblk.cards") }, variant);
    const filled = tenses.reduce((s, t) => s + t.f.filter((x) => x.trim()).length, 0);
    const nextTense = TENSE_NAMES.find((n) => !tenses.some((t) => t.n === n)) || t("lblk.tense");
    const formInput = (ti: number, p: number) => `<input type="text" class="cj-f" data-t="${ti}" data-p="${p}" value="${escapeAttr(tenses[ti].f[p])}" placeholder="…" />`;
    const tenseHead = (tense: Tense, ti: number) =>
      `<div class="cj-th"><input type="text" class="cj-tn" data-t="${ti}" value="${escapeAttr(tense.n)}" placeholder="${t("lblk.tense")}" />${tenses.length > 1 ? delBtn(`data-deltense="${ti}"`) : ""}</div>`;
    dom.className = `viz-block viz-life viz-cj cjv-${variant} ${quiz ? "cj-quiz" : ""}`;
    dom.style.setProperty("--blk-accent", accent);
    dom.style.setProperty("--cj-cols", String(tenses.length));
    dom.innerHTML = `
      <div class="cj-head">
        <input type="text" class="cj-verb" value="${escapeAttr(String(attrs.verb || ""))}" placeholder="${t("lblk.verb")}" />
        <input type="text" class="cj-mean" value="${escapeAttr(String(attrs.meaning || ""))}" placeholder="${t("mblk.meaning")}" />
        <span class="lb-sum">${filled}/${tenses.length * 6} ${t("lblk.forms")}${quiz ? ` · ${t("lblk.testMode")}` : ""}</span>
      </div>
      ${
        variant === "cards"
          ? `<div class="cj-cards">${tenses
              .map((t, ti) => `<div class="cj-card">${tenseHead(t, ti)}${PERSONS.map((p, pi) => `<div class="cj-line"><span class="cj-p">${p}</span>${formInput(ti, pi)}</div>`).join("")}</div>`)
              .join("")}</div>`
          : `<div class="cj-table">
              <div class="cj-corner"></div>${tenses.map(tenseHead).join("")}
              ${PERSONS.map((p, pi) => `<span class="cj-p">${p}</span>${tenses.map((_, ti) => formInput(ti, pi)).join("")}`).join("")}
            </div>`
      }
      <input type="text" class="cj-note" value="${escapeAttr(String(attrs.note || ""))}" placeholder="${t("lblk.verbNote")}" />
      <div class="vb-tools">${pill("data-var", vLabel)}${pill("data-cjquiz", quiz ? t("mblk.testOn") : t("mblk.test"), quiz)}${tenses.length < 4 ? pill("data-addtense", `+ ${escapeHtml(nextTense)}`) : ""}${colorBtn(accent)}${DEL_BTN}</div>`;
    fields(dom, ".cj-verb", (_el, v) => patch({ verb: v }));
    fields(dom, ".cj-mean", (_el, v) => patch({ meaning: v }));
    fields(dom, ".cj-note", (_el, v) => patch({ note: v }));
    fields(dom, ".cj-tn", (el, v) => { tenses[Number(el.dataset.t)].n = v; save(); });
    fields(dom, ".cj-f", (el, v) => { tenses[Number(el.dataset.t)].f[Number(el.dataset.p)] = v; save(); });
    clicks(dom, "[data-deltense]", (el) => { tenses.splice(Number(el.dataset.deltense), 1); save(); });
    clicks(dom, "[data-addtense]", () => { tenses.push({ n: nextTense, f: Array(6).fill("") }); save(); });
    clicks(dom, "[data-cjquiz]", () => patch({ quiz: quiz ? "false" : "true" }));
    wireVariant(dom, vNext, patch);
    wireColor(dom, t("lblk.verbColor"), accent, patch);
  },
});

/* ================= 4. Grouped checklist ================= */
interface CkItem { t: string; d?: boolean }
interface CkGroup { n: string; items: CkItem[] }
const DEFAULT_CK = (): CkGroup[] => [
  { n: t("lblk.ck1"), items: [{ t: t("lblk.ck1a") }, { t: t("lblk.ck1b") }, { t: t("lblk.ck1c") }] },
  { n: t("lblk.ck2"), items: [{ t: t("lblk.ck2a") }, { t: t("lblk.ck2b"), d: true }] },
];

export const ChecklistBlock = simpleBlock({
  name: "checklistBlock",
  marker: "data-checklist",
  track: "list",
  attrs: {
    title: ["data-title", () => t("lblk.ckTitle")],
    groups: ["data-groups", () => JSON.stringify(DEFAULT_CK())],
    color: ["data-color", "#2383e2"],
    variant: ["data-variant", "card"],
    hide: ["data-hide", "false"],
  },
  render(dom, attrs, patch) {
    const accent = resolveBlockAccentColor(String(attrs.color || ""), "#2383e2");
    const groups = parseList<CkGroup>(attrs.groups, DEFAULT_CK()).map((g) => ({
      n: String(g?.n ?? ""),
      items: (Array.isArray(g?.items) ? g.items : []).map((x) => ({ t: String(x?.t ?? ""), d: !!x?.d })),
    }));
    const save = () => patch({ groups: JSON.stringify(groups) });
    const variant = String(attrs.variant || "card");
    const hide = String(attrs.hide) === "true";
    const [vLabel, vNext] = cycle(["card", "list", "minimal"], { card: t("mblk.cards"), list: t("mblk.list"), minimal: t("mblk.plain") }, variant);
    const all = groups.flatMap((g) => g.items);
    const done = all.filter((x) => x.d).length;
    const ratio = all.length ? done / all.length : 0;
    const C = 2 * Math.PI * 9;
    dom.className = `viz-block viz-life viz-ck ckv-${variant} ${ratio === 1 && all.length ? "ck-all" : ""}`;
    dom.style.setProperty("--blk-accent", accent);
    dom.innerHTML = `
      <div class="lb-head">
        ${titleInput(attrs.title)}
        <span class="ck-prog"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" class="ck-ring-bg"/><circle cx="12" cy="12" r="9" class="ck-ring" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - ratio)}"/></svg>${done}/${all.length}</span>
      </div>
      <div class="ck-groups">${groups
        .map((g, gi) => {
          const gd = g.items.filter((x) => x.d).length;
          return `<div class="ck-group ${g.items.length && gd === g.items.length ? "full" : ""}">
            <div class="ck-gh"><input type="text" class="ck-gn" data-g="${gi}" value="${escapeAttr(g.n)}" placeholder="${t("lblk.group")}" /><span>${gd}/${g.items.length}</span>${groups.length > 1 ? delBtn(`data-delg="${gi}"`) : ""}</div>
            ${g.items
              .map((x, ii) =>
                hide && x.d
                  ? ""
                  : `<div class="ck-item ${x.d ? "done" : ""}">${chk(`data-chk="${gi}:${ii}"`, !!x.d)}<input type="text" class="ck-t" data-k="${gi}:${ii}" value="${escapeAttr(x.t)}" placeholder="${t("lblk.item")}" />${delBtn(`data-del="${gi}:${ii}"`)}</div>`
              )
              .join("")}
            ${hide && gd ? `<div class="ck-hidden">${t("lblk.doneHidden", { n: gd })}</div>` : ""}
            <button type="button" class="ck-add" data-add="${gi}">+ ${t("common.add")}</button>
          </div>`;
        })
        .join("")}</div>
      <div class="lb-foot"><button type="button" class="lb-add">${t("lblk.addGroup")}</button></div>
      <div class="vb-tools">${pill("data-var", vLabel)}${pill("data-hide", hide ? t("lblk.showDone") : t("lblk.hideDone"), hide)}${pill("data-reset", t("lblk.reset"))}${colorBtn(accent)}${DEL_BTN}</div>`;
    const at = (k: string) => { const [g, i] = k.split(":").map(Number); return { g, i }; };
    fields(dom, ".lb-title", (_el, v) => patch({ title: v }));
    fields(dom, ".ck-gn", (el, v) => { groups[Number(el.dataset.g)].n = v; save(); });
    fields(dom, ".ck-t", (el, v) => { const { g, i } = at(el.dataset.k!); groups[g].items[i].t = v; save(); });
    clicks(dom, "[data-chk]", (el) => { const { g, i } = at(el.dataset.chk!); groups[g].items[i].d = !groups[g].items[i].d; save(); });
    clicks(dom, "[data-del]", (el) => { const { g, i } = at(el.dataset.del!); groups[g].items.splice(i, 1); save(); });
    clicks(dom, "[data-delg]", (el) => { groups.splice(Number(el.dataset.delg), 1); save(); });
    clicks(dom, "[data-add]", (el) => {
      const g = Number(el.dataset.add);
      groups[g].items.push({ t: "", d: false });
      save();
      requestAnimationFrame(() => {
        const list = dom.querySelectorAll<HTMLInputElement>(`.ck-t[data-k^="${g}:"]`);
        list[list.length - 1]?.focus();
      });
    });
    clicks(dom, ".lb-add", () => { groups.push({ n: "", items: [{ t: "", d: false }] }); save(); focusLast(dom, ".ck-gn"); });
    clicks(dom, "[data-hide]", () => patch({ hide: hide ? "false" : "true" }));
    clicks(dom, "[data-reset]", () => { groups.forEach((g) => g.items.forEach((x) => (x.d = false))); patch({ groups: JSON.stringify(groups), period: newPeriod() }); });
    wireVariant(dom, vNext, patch);
    wireColor(dom, t("lblk.listColor"), accent, patch);
  },
});

/* ================= 5. Contact cards ================= */
interface Contact { n: string; r: string; p: string; e: string; a: string; h: string; x: string }
const DEFAULT_CONTACTS = (): Contact[] => [
  { n: "Bürgeramt", r: "Anmeldung", p: "115", e: "", a: "", h: t("lblk.ctHours"), x: "Aktenzeichen: " },
];
const CONTACT_FIELDS = (): Array<[keyof Contact, string, string]> => [
  ["p", IC.phone, t("lblk.phone")],
  ["e", IC.mail, t("lblk.email")],
  ["a", IC.pin, t("lblk.address")],
  ["h", icons.clock, t("lblk.hours")],
  ["x", icons.edit, t("lblk.ctNote")],
];
const initials = (s: string) => s.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toLocaleUpperCase("tr") || "").join("") || "?";

export const ContactBlock = simpleBlock({
  name: "contactBlock",
  marker: "data-contact",
  attrs: {
    title: ["data-title", () => t("lblk.ctTitle")],
    items: ["data-items", () => JSON.stringify(DEFAULT_CONTACTS())],
    color: ["data-color", "#0b6e99"],
    variant: ["data-variant", "card"],
  },
  render(dom, attrs, patch) {
    const accent = resolveBlockAccentColor(String(attrs.color || ""), "#0b6e99");
    const keys: Array<keyof Contact> = ["n", "r", "p", "e", "a", "h", "x"];
    const items = parseList<Contact>(attrs.items, DEFAULT_CONTACTS()).map((c) => Object.fromEntries(keys.map((k) => [k, String(c?.[k] ?? "")])) as unknown as Contact);
    const save = () => patch({ items: JSON.stringify(items) });
    const variant = String(attrs.variant || "card");
    const [vLabel, vNext] = cycle(["card", "compact"], { card: t("vblk.card"), compact: t("lblk.compact") }, variant);
    dom.className = `viz-block viz-life viz-ct ctv-${variant}`;
    dom.style.setProperty("--blk-accent", accent);
    dom.innerHTML = `
      <div class="lb-head">${titleInput(attrs.title)}<span class="lb-sum">${items.length} ${t("lblk.persons")}</span></div>
      <div class="ct-grid">${items
        .map(
          (c, i) => `
        <div class="ct-card">
          <div class="ct-top">
            <span class="ct-av" style="--av:hsl(${hashHue(c.n || String(i))} 50% 48%)">${escapeHtml(initials(c.n))}</span>
            <div class="ct-id">
              <input type="text" class="ct-f ct-n" data-i="${i}" data-k="n" value="${escapeAttr(c.n)}" placeholder="${t("lblk.name")}" />
              <input type="text" class="ct-f ct-r" data-i="${i}" data-k="r" value="${escapeAttr(c.r)}" placeholder="${t("lblk.role")}" />
            </div>
            ${delBtn(`data-del="${i}"`)}
          </div>
          <div class="ct-fields">${CONTACT_FIELDS().filter(([k]) => variant === "card" || k === "p" || k === "e")
            .map(
              ([k, ic, ph]) => `<div class="ct-row ${c[k] ? "" : "empty"}"><span class="ct-ic">${ic}</span><input type="text" class="ct-f" data-i="${i}" data-k="${k}" value="${escapeAttr(c[k])}" placeholder="${ph}" />${
                (k === "p" || k === "e") && c[k] ? `<button type="button" class="ct-copy" data-copy="${escapeAttr(c[k])}" title="${t("lock.copy")}">${IC.copy}</button>` : ""
              }</div>`
            )
            .join("")}</div>
        </div>`
        )
        .join("")}</div>
      <div class="lb-foot"><button type="button" class="lb-add">${t("lblk.addContact")}</button></div>
      <div class="vb-tools">${pill("data-var", vLabel)}${colorBtn(accent)}${DEL_BTN}</div>`;
    fields(dom, ".lb-title", (_el, v) => patch({ title: v }));
    fields(dom, ".ct-f", (el, v) => { items[Number(el.dataset.i)][el.dataset.k as keyof Contact] = v; save(); });
    clicks(dom, "[data-del]", (el) => { items.splice(Number(el.dataset.del), 1); save(); });
    clicks(dom, "[data-copy]", (el) => {
      void navigator.clipboard?.writeText(el.dataset.copy || "");
      el.classList.add("done");
      el.innerHTML = icons.check;
    });
    clicks(dom, ".lb-add", () => { items.push({ n: "", r: "", p: "", e: "", a: "", h: "", x: "" }); save(); focusLast(dom, ".ct-n"); });
    wireVariant(dom, vNext, patch);
    wireColor(dom, t("mblk.cardColor"), accent, patch);
  },
});

/* ================= 6. Day schedule ================= */
interface Slot { s: string; e: string; t: string; c: string; d?: boolean }
const SLOT_COLORS = ["#2383e2", "#0f7b6c", "#d9730d", "#e03e3e", "#9065b0", "#dfab01", "#e255a1", "#9b9a97"];
const DEFAULT_SLOTS = (): Slot[] => [
  { s: "07:30", e: "08:00", t: t("lblk.sl1"), c: "#dfab01" },
  { s: "08:00", e: "12:00", t: t("lblk.sl2"), c: "#2383e2" },
  { s: "12:00", e: "12:45", t: t("lblk.sl3"), c: "#0f7b6c" },
  { s: "12:45", e: "16:00", t: t("lblk.sl2"), c: "#2383e2" },
  { s: "17:30", e: "18:00", t: t("lblk.sl5"), c: "#9065b0" },
  { s: "19:00", e: "20:00", t: t("mblk.hb2"), c: "#e03e3e" },
];
const toMin = (hm: string) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(hm || "");
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
};
const toHm = (min: number) => `${pad(Math.floor(((min % 1440) + 1440) % 1440 / 60))}:${pad(((min % 60) + 60) % 60)}`;
/** "8" → 08:00, "830" / "8.30" / "8:30" → 08:30 (24-hour, whatever the system locale) */
export function normTime(raw: string): string {
  const s = raw.trim();
  const m = /^(\d{1,2})(?:[:.,h ]?(\d{2}))?$/.exec(s) || /^(\d{1,2})(\d{2})$/.exec(s);
  if (!m) return "";
  const h = Number(m[1]), mi = Number(m[2] || 0);
  if (h > 23 || mi > 59) return "";
  return `${pad(h)}:${pad(mi)}`;
}
const durLabel = (min: number) => (min <= 0 || !Number.isFinite(min) ? "" : min < 60 ? `${min} ${t("mblk.min")}` : `${Math.floor(min / 60)} ${t("mblk.hours")}${min % 60 ? ` ${min % 60} ${t("mblk.min")}` : ""}`);

export const ScheduleBlock = simpleBlock({
  name: "scheduleBlock",
  marker: "data-schedule",
  track: "list",
  attrs: {
    title: ["data-title", () => t("lblk.schTitle")],
    items: ["data-items", () => JSON.stringify(DEFAULT_SLOTS())],
    color: ["data-color", "#2383e2"],
    variant: ["data-variant", "timeline"],
  },
  render(dom, attrs, patch) {
    const accent = resolveBlockAccentColor(String(attrs.color || ""), "#2383e2");
    const items = parseList<Slot>(attrs.items, DEFAULT_SLOTS()).map((x) => ({ s: String(x?.s ?? ""), e: String(x?.e ?? ""), t: String(x?.t ?? ""), c: String(x?.c || "#2383e2"), d: !!x?.d }));
    const save = () => patch({ items: JSON.stringify(items) });
    const variant = String(attrs.variant || "timeline");
    const [vLabel, vNext] = cycle(["timeline", "blocks", "list"], { timeline: t("lblk.schLine"), blocks: t("lblk.blocks"), list: t("mblk.list") }, variant);
    const order = items.map((x, i) => ({ x, i })).sort((a, b) => (toMin(a.x.s) || 0) - (toMin(b.x.s) || 0));
    const nowD = new Date();
    const now = nowD.getHours() * 60 + nowD.getMinutes();
    const planned = items.reduce((s, x) => s + Math.max(0, toMin(x.e) - toMin(x.s) || 0), 0);
    const done = items.filter((x) => x.d).length;
    const rows: string[] = [];
    order.forEach(({ x, i }, k) => {
      const s = toMin(x.s), e = toMin(x.e);
      const dur = e - s;
      const isNow = s <= now && now < e;
      rows.push(`
        <div class="sch-row ${isNow ? "now" : ""} ${x.d ? "done" : ""}" style="--sc:${escapeAttr(x.c)};--h:${Math.max(38, Math.min(220, (dur || 30) * 0.9))}px">
          <div class="sch-time"><input type="text" inputmode="numeric" maxlength="5" class="sch-s" data-i="${i}" value="${escapeAttr(x.s)}" placeholder="08:00" /><span>–</span><input type="text" inputmode="numeric" maxlength="5" class="sch-e" data-i="${i}" value="${escapeAttr(x.e)}" placeholder="09:00" /></div>
          <button type="button" class="sch-dot" data-sc="${i}" title="${t("lblk.changeColor")}"></button>
          <div class="sch-main"><input type="text" class="sch-t" data-i="${i}" value="${escapeAttr(x.t)}" placeholder="${t("lblk.whatToDo")}" /><small>${durLabel(dur)}${isNow ? ` · <b>${t("lblk.now")}</b>` : ""}</small></div>
          ${chk(`data-chk="${i}"`, !!x.d)}${delBtn(`data-del="${i}"`)}
        </div>`);
      const next = order[k + 1];
      if (next && variant !== "list") {
        const gap = toMin(next.x.s) - e;
        if (gap >= 15) rows.push(`<div class="sch-gap">${now >= e && now < toMin(next.x.s) ? `<b>${t("lblk.now")}</b> · ` : ""}${t("lblk.free", { d: durLabel(gap) })}</div>`);
      }
    });
    dom.className = `viz-block viz-life viz-sch schv-${variant}`;
    dom.style.setProperty("--blk-accent", accent);
    dom.innerHTML = `
      <div class="lb-head">${titleInput(attrs.title)}<span class="lb-sum">${t("lblk.planned", { d: durLabel(planned) || `0 ${t("mblk.min")}`, done, total: items.length })}</span></div>
      <div class="sch-list">${rows.join("") || `<div class="sch-gap">${t("lblk.noSlots")}</div>`}</div>
      <div class="lb-foot"><button type="button" class="lb-add">${t("lblk.addSlot")}</button></div>
      <div class="vb-tools">${pill("data-var", vLabel)}${pill("data-reset", t("lblk.clearMarks"))}${colorBtn(accent)}${DEL_BTN}</div>`;
    fields(dom, ".lb-title", (_el, v) => patch({ title: v }));
    fields(dom, ".sch-t", (el, v) => { items[Number(el.dataset.i)].t = v; save(); });
    fields(dom, ".sch-s", (el, v) => {
      const x = items[Number(el.dataset.i)];
      const len = toMin(x.e) - toMin(x.s);
      x.s = normTime(v) || x.s;
      if (Number.isFinite(len) && len > 0) x.e = toHm(toMin(x.s) + len); // keep the length
      save();
    });
    fields(dom, ".sch-e", (el, v) => { const x = items[Number(el.dataset.i)]; x.e = normTime(v) || x.e; save(); });
    clicks(dom, "[data-chk]", (el) => { const x = items[Number(el.dataset.chk)]; x.d = !x.d; save(); });
    clicks(dom, "[data-del]", (el) => { items.splice(Number(el.dataset.del), 1); save(); });
    clicks(dom, "[data-sc]", (el) => {
      const x = items[Number(el.dataset.sc)];
      x.c = SLOT_COLORS[(SLOT_COLORS.indexOf(x.c) + 1) % SLOT_COLORS.length];
      save();
    });
    clicks(dom, "[data-reset]", () => { items.forEach((x) => (x.d = false)); patch({ items: JSON.stringify(items), period: newPeriod() }); });
    clicks(dom, ".lb-add", () => {
      const last = order[order.length - 1]?.x;
      const s = last && Number.isFinite(toMin(last.e)) ? toMin(last.e) : 9 * 60;
      items.push({ s: toHm(s), e: toHm(s + 60), t: "", c: SLOT_COLORS[items.length % SLOT_COLORS.length], d: false });
      save();
      requestAnimationFrame(() => dom.querySelector<HTMLInputElement>(`.sch-t[data-i="${items.length - 1}"]`)?.focus());
    });
    wireVariant(dom, vNext, patch);
    wireColor(dom, t("lblk.schColor"), accent, patch);
  },
});

/* ================= 7. Grade average ================= */
interface Grade { n: string; g: string; w: string }
const DEFAULT_GRADES = (): Grade[] => [
  { n: "Lernfeld 1", g: "2", w: "1" },
  { n: "Lernfeld 2", g: "3", w: "1" },
  { n: "Deutsch", g: "2,5", w: "1" },
  { n: "Zwischenprüfung", g: "", w: "2" },
];
const SCALES = (): Record<string, { label: string; min: number; max: number; good: (g: number) => number; pass: (g: number) => boolean; word: (g: number) => string }> => ({
  de: {
    label: t("lblk.scaleDe"),
    min: 1,
    max: 6,
    good: (g) => (6 - g) / 5,
    pass: (g) => g <= 4,
    word: (g) => ["sehr gut", "gut", "befriedigend", "ausreichend", "mangelhaft", "ungenügend"][Math.min(5, Math.max(0, Math.round(g) - 1))],
  },
  pct: {
    label: t("lblk.scalePct"),
    min: 0,
    max: 100,
    good: (g) => g / 100,
    pass: (g) => g >= 50,
    word: (g) => (g >= 85 ? t("lblk.wVeryGood") : g >= 70 ? t("lblk.wGood") : g >= 60 ? t("lblk.wMid") : g >= 50 ? t("lblk.wPass") : t("lblk.wFail")),
  },
  five: {
    label: t("lblk.scaleTr"),
    min: 1,
    max: 5,
    good: (g) => (g - 1) / 4,
    pass: (g) => g >= 2,
    word: (g) => [t("lblk.wFail"), t("lblk.wPass"), t("lblk.wMid"), t("lblk.wGood"), t("lblk.wVeryGood")][Math.min(4, Math.max(0, Math.round(g) - 1))],
  },
});
const tone = (q: number) => (q >= 0.66 ? "#0f7b6c" : q >= 0.4 ? "#d9730d" : "#e03e3e");

export const GradesBlock = simpleBlock({
  name: "gradesBlock",
  marker: "data-grades",
  track: "list",
  attrs: {
    title: ["data-title", () => t("lblk.grTitle")],
    items: ["data-items", () => JSON.stringify(DEFAULT_GRADES())],
    scale: ["data-scale", "de"],
    target: ["data-target", "2,5"],
    color: ["data-color", "#9065b0"],
    variant: ["data-variant", "table"],
  },
  render(dom, attrs, patch) {
    const accent = resolveBlockAccentColor(String(attrs.color || ""), "#9065b0");
    const items = parseList<Grade>(attrs.items, DEFAULT_GRADES()).map((x) => ({ n: String(x?.n ?? ""), g: String(x?.g ?? ""), w: String(x?.w ?? "1") }));
    const save = () => patch({ items: JSON.stringify(items) });
    const scaleKey = SCALES()[String(attrs.scale)] ? String(attrs.scale) : "de";
    const sc = SCALES()[scaleKey];
    const scaleKeys = Object.keys(SCALES());
    const nextScale = scaleKeys[(scaleKeys.indexOf(scaleKey) + 1) % scaleKeys.length];
    const variant = String(attrs.variant || "table");
    const [vLabel, vNext] = cycle(["table", "cards"], { table: t("edm.table"), cards: t("mblk.cards") }, variant);
    let sum = 0, wsum = 0;
    items.forEach((x) => {
      const g = num(x.g), w = num(x.w);
      if (Number.isFinite(g)) { const ww = Number.isFinite(w) && w > 0 ? w : 1; sum += g * ww; wsum += ww; }
    });
    const avg = wsum ? sum / wsum : NaN;
    const target = num(attrs.target);
    const q = Number.isFinite(avg) ? Math.max(0, Math.min(1, sc.good(avg))) : 0;
    const reached = Number.isFinite(avg) && Number.isFinite(target) && sc.good(avg) >= sc.good(target);
    dom.className = `viz-block viz-life viz-gr grv-${variant}`;
    dom.style.setProperty("--blk-accent", accent);
    dom.innerHTML = `
      <div class="lb-head">${titleInput(attrs.title)}<span class="lb-sum">${sc.label}</span></div>
      <div class="gr-top">
        <div class="gr-avg" style="--tone:${Number.isFinite(avg) ? tone(q) : "var(--text-muted)"}"><b>${Number.isFinite(avg) ? fmt(avg) : "—"}</b><span>${Number.isFinite(avg) ? t("lblk.average", { word: sc.word(avg) }) : t("lblk.noGrades")}</span></div>
        <div class="gr-target">
          <label>${t("vblk.target")} <input type="text" class="gr-tg" value="${escapeAttr(String(attrs.target || ""))}" placeholder="—" /></label>
          ${Number.isFinite(target) && Number.isFinite(avg) ? `<span class="${reached ? "ok" : "no"}">${reached ? t("lblk.onTarget") : t("lblk.toTarget", { d: fmt(Math.abs(avg - target)) })}</span>` : ""}
        </div>
      </div>
      <div class="gr-list">${items
        .map((x, i) => {
          const g = num(x.g);
          const gq = Number.isFinite(g) ? Math.max(0, Math.min(1, sc.good(g))) : 0;
          return `<div class="gr-row ${Number.isFinite(g) && !sc.pass(g) ? "fail" : ""}" style="--tone:${Number.isFinite(g) ? tone(gq) : "var(--border-strong)"}">
            <input type="text" class="gr-n" data-i="${i}" value="${escapeAttr(x.n)}" placeholder="${t("lblk.subject")}" />
            <div class="gr-bar"><div style="width:${Number.isFinite(g) ? Math.max(4, gq * 100) : 0}%"></div></div>
            <input type="text" class="gr-g" data-i="${i}" value="${escapeAttr(x.g)}" placeholder="${t("lblk.grade")}" />
            <label class="gr-w" title="${t("lblk.weight")}">×<input type="text" data-i="${i}" class="gr-wi" value="${escapeAttr(x.w)}" /></label>
            ${delBtn(`data-del="${i}"`)}
          </div>`;
        })
        .join("")}</div>
      <div class="lb-foot"><button type="button" class="lb-add">${t("lblk.addSubject")}</button></div>
      <div class="vb-tools">${pill("data-scale", t("lblk.scale", { name: SCALES()[nextScale].label }))}${pill("data-var", vLabel)}${colorBtn(accent)}${DEL_BTN}</div>`;
    fields(dom, ".lb-title", (_el, v) => patch({ title: v }));
    fields(dom, ".gr-tg", (_el, v) => patch({ target: v.trim() }));
    fields(dom, ".gr-n", (el, v) => { items[Number(el.dataset.i)].n = v; save(); });
    fields(dom, ".gr-g", (el, v) => { items[Number(el.dataset.i)].g = v.trim(); save(); });
    fields(dom, ".gr-wi", (el, v) => { items[Number(el.dataset.i)].w = v.trim() || "1"; save(); });
    clicks(dom, "[data-del]", (el) => { items.splice(Number(el.dataset.del), 1); save(); });
    clicks(dom, ".lb-add", () => { items.push({ n: "", g: "", w: "1" }); save(); focusLast(dom, ".gr-n"); });
    clicks(dom, "[data-scale]", () => patch({ scale: nextScale, target: "" }));
    wireVariant(dom, vNext, patch);
    wireColor(dom, t("lblk.grColor"), accent, patch);
  },
});

/* ================= 8. Counters ================= */
interface Counter { l: string; n: number; g: number; s: number }
const DEFAULT_COUNTERS = (): Counter[] => [
  { l: t("lblk.cn1"), n: 3, g: 8, s: 1 },
  { l: t("lblk.cn2"), n: 10, g: 30, s: 5 },
];

export const CounterBlock = simpleBlock({
  name: "counterBlock",
  marker: "data-counter",
  track: "list",
  attrs: {
    title: ["data-title", () => t("lblk.cnTitle")],
    items: ["data-items", () => JSON.stringify(DEFAULT_COUNTERS())],
    color: ["data-color", "#2383e2"],
    variant: ["data-variant", "dots"],
  },
  render(dom, attrs, patch) {
    const accent = resolveBlockAccentColor(String(attrs.color || ""), "#2383e2");
    const items = parseList<Counter>(attrs.items, DEFAULT_COUNTERS()).map((x) => ({
      l: String(x?.l ?? ""),
      n: Math.max(0, Number(x?.n) || 0),
      g: Math.max(0, Number(x?.g) || 0),
      s: Math.max(1, Number(x?.s) || 1),
    }));
    const save = () => patch({ items: JSON.stringify(items) });
    const variant = String(attrs.variant || "dots");
    const [vLabel, vNext] = cycle(["dots", "ring", "bar"], { dots: t("lblk.dotsPl"), ring: t("vblk.ring"), bar: t("mblk.bar") }, variant);
    const R = 26, C = 2 * Math.PI * R;
    const visual = (x: Counter) => {
      const r = x.g ? Math.min(1, x.n / x.g) : 0;
      if (variant === "ring")
        return `<svg class="cnt-ring" viewBox="0 0 64 64"><circle cx="32" cy="32" r="${R}" class="cnt-ring-bg"/><circle cx="32" cy="32" r="${R}" class="cnt-ring-fg" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - r)}"/></svg>`;
      if (variant === "bar") return `<div class="cnt-bar"><div style="width:${r * 100}%"></div></div>`;
      const slots = x.g ? Math.min(x.g / x.s, 20) : 0;
      const on = Math.min(slots, Math.round((x.n / Math.max(1, x.g)) * slots));
      return slots ? `<div class="cnt-dots">${Array.from({ length: Math.ceil(slots) }, (_, k) => `<span class="${k < on ? "on" : ""}"></span>`).join("")}</div>` : "";
    };
    dom.className = `viz-block viz-life viz-cnt cntv-${variant}`;
    dom.style.setProperty("--blk-accent", accent);
    dom.innerHTML = `
      <div class="lb-head">${titleInput(attrs.title)}</div>
      <div class="cnt-grid">${items
        .map(
          (x, i) => `
        <div class="cnt-card ${x.g && x.n >= x.g ? "full" : ""}">
          <div class="cnt-top"><input type="text" class="cnt-l" data-i="${i}" value="${escapeAttr(x.l)}" placeholder="${t("lblk.whatCount")}" />${delBtn(`data-del="${i}"`)}</div>
          <div class="cnt-mid">
            ${variant === "ring" ? `<div class="cnt-ringwrap">${visual(x)}<b class="cnt-n">${x.n}</b></div>` : `<b class="cnt-n">${x.n}</b>`}
            <div class="cnt-ctrl"><button type="button" class="lb-step" data-dec="${i}">−${x.s > 1 ? x.s : ""}</button><button type="button" class="lb-step plus" data-inc="${i}">+${x.s > 1 ? x.s : ""}</button></div>
          </div>
          ${variant === "ring" ? "" : visual(x)}
          <div class="cnt-goal">${t("lblk.goalLower")} <input type="text" class="cnt-g" data-i="${i}" value="${x.g || ""}" placeholder="—" /> · ${t("lblk.step")} <input type="text" class="cnt-s" data-i="${i}" value="${x.s}" /></div>
        </div>`
        )
        .join("")}</div>
      <div class="lb-foot"><button type="button" class="lb-add">${t("lblk.addCounter")}</button></div>
      <div class="vb-tools">${pill("data-var", vLabel)}${pill("data-reset", t("lblk.reset"))}${colorBtn(accent)}${DEL_BTN}</div>`;
    fields(dom, ".lb-title", (_el, v) => patch({ title: v }));
    fields(dom, ".cnt-l", (el, v) => { items[Number(el.dataset.i)].l = v; save(); });
    fields(dom, ".cnt-g", (el, v) => { items[Number(el.dataset.i)].g = Math.max(0, Math.round(num(v)) || 0); save(); });
    fields(dom, ".cnt-s", (el, v) => { items[Number(el.dataset.i)].s = Math.max(1, Math.round(num(v)) || 1); save(); });
    clicks(dom, "[data-inc]", (el) => { const x = items[Number(el.dataset.inc)]; x.n += x.s; save(); });
    clicks(dom, "[data-dec]", (el) => { const x = items[Number(el.dataset.dec)]; x.n = Math.max(0, x.n - x.s); save(); });
    clicks(dom, "[data-del]", (el) => { items.splice(Number(el.dataset.del), 1); save(); });
    clicks(dom, "[data-reset]", () => { items.forEach((x) => (x.n = 0)); patch({ items: JSON.stringify(items), period: newPeriod() }); });
    clicks(dom, ".lb-add", () => { items.push({ l: "", n: 0, g: 10, s: 1 }); save(); focusLast(dom, ".cnt-l"); });
    wireVariant(dom, vNext, patch);
    wireColor(dom, t("lblk.cnColor"), accent, patch);
  },
});

/* ================= 9. Daily check-in (mood, energy, sleep, gratitude) ================= */
const MOODS = (): Array<[string, string]> => [["😣", t("lblk.moBad")], ["🙁", t("lblk.moLow")], ["😐", t("lblk.moOk")], ["🙂", t("lblk.moGood")], ["😄", t("lblk.moGreat")]];

export const MoodBlock = simpleBlock({
  name: "moodBlock",
  marker: "data-mood",
  track: "list",
  attrs: {
    title: ["data-title", () => t("lblk.mdTitle")],
    mood: ["data-mood-v", "0"],
    energy: ["data-energy", "0"],
    sleep: ["data-sleep", ""],
    grat: ["data-grat", JSON.stringify(["", "", ""])],
    note: ["data-note", ""],
    color: ["data-color", "#e255a1"],
    variant: ["data-variant", "card"],
  },
  render(dom, attrs, patch) {
    const accent = resolveBlockAccentColor(String(attrs.color || ""), "#e255a1");
    const mood = Math.round(num(attrs.mood)) || 0;
    const energy = Math.round(num(attrs.energy)) || 0;
    const grat = parseList<string>(attrs.grat, ["", "", ""]).map(String);
    while (grat.length < 3) grat.push("");
    const variant = String(attrs.variant || "card");
    const [vLabel, vNext] = cycle(["card", "compact"], { card: t("vblk.card"), compact: t("lblk.compact") }, variant);
    dom.className = `viz-block viz-life viz-md mdv-${variant}`;
    dom.style.setProperty("--blk-accent", accent);
    dom.innerHTML = `
      <div class="lb-head">${titleInput(attrs.title)}${mood ? `<span class="lb-sum">${MOODS()[mood - 1][1]}</span>` : ""}</div>
      <div class="md-row">
        <div class="md-faces">${MOODS().map(([e, l], i) => `<button type="button" class="md-face ${mood === i + 1 ? "on" : ""}" data-mood="${i + 1}" title="${l}"><span>${e}</span><small>${l}</small></button>`).join("")}</div>
        <div class="md-side">
          <div class="md-energy"><small>${t("lblk.energy")}</small><div>${[1, 2, 3, 4, 5].map((k) => `<button type="button" class="md-seg ${k <= energy ? "on" : ""}" data-en="${k}" title="${k}/5"></button>`).join("")}</div></div>
          <label class="md-sleep"><small>${t("lblk.sleep")}</small><input type="text" class="md-sl" value="${escapeAttr(String(attrs.sleep || ""))}" placeholder="—" /><span>${t("mblk.uHours")}</span></label>
        </div>
      </div>
      ${
        variant === "card"
          ? `<div class="md-grat"><small>${t("lblk.grat")}</small>${grat
              .slice(0, 3)
              .map((g, i) => `<div class="md-g"><span>${i + 1}</span><input type="text" class="md-gi" data-i="${i}" value="${escapeAttr(g)}" placeholder="…" /></div>`)
              .join("")}</div>
            <textarea class="md-note" rows="1" placeholder="${t("lblk.thoughts")}">${escapeHtml(String(attrs.note || ""))}</textarea>`
          : ""
      }
      <div class="vb-tools">${pill("data-var", vLabel)}${pill("data-reset", t("lblk.clear"))}${colorBtn(accent)}${DEL_BTN}</div>`;
    fields(dom, ".lb-title", (_el, v) => patch({ title: v }));
    fields(dom, ".md-sl", (_el, v) => patch({ sleep: v.trim() }));
    fields(dom, ".md-gi", (el, v) => { grat[Number(el.dataset.i)] = v; patch({ grat: JSON.stringify(grat.slice(0, 3)) }); });
    const note = dom.querySelector<HTMLTextAreaElement>(".md-note");
    if (note) {
      guardInput(note, (v) => patch({ note: v }));
      note.addEventListener("input", () => fitTextarea(note));
      requestAnimationFrame(() => fitTextarea(note));
    }
    clicks(dom, "[data-mood]", (el) => patch({ mood: String(Number(el.dataset.mood) === mood ? 0 : Number(el.dataset.mood)) }));
    clicks(dom, "[data-en]", (el) => patch({ energy: String(Number(el.dataset.en) === energy ? 0 : Number(el.dataset.en)) }));
    clicks(dom, "[data-reset]", () => patch({ mood: "0", energy: "0", sleep: "", grat: JSON.stringify(["", "", ""]), note: "" }));
    wireVariant(dom, vNext, patch);
    wireColor(dom, t("lblk.mdColor"), accent, patch);
  },
});

export const LIFE_BLOCKS = [IngredientsBlock, ExpensesBlock, ConjugationBlock, ChecklistBlock, ContactBlock, ScheduleBlock, GradesBlock, CounterBlock, MoodBlock, StatsBlock, LibraryBlock, ClockBlock, CalendarBlock, MediaBlock, WeatherBlock];
export const LIFE_BLOCK_TYPES = LIFE_BLOCKS.map((b) => b.name);
/** slash / dock action -> node type */
export const LIFE_ACTIONS: Record<string, string> = {
  ingredients: "ingredientsBlock",
  expenses: "expensesBlock",
  conjugation: "conjugationBlock",
  checklist: "checklistBlock",
  contact: "contactBlock",
  schedule: "scheduleBlock",
  grades: "gradesBlock",
  counter: "counterBlock",
  mood: "moodBlock",
  stats: "statsBlock",
  library: "libraryBlock",
  clock: "clockBlock",
  calendar: "calendarBlock",
  media: "mediaBlock",
  weather: "weatherBlock",
};
