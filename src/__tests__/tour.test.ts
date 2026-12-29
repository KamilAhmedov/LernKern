// @vitest-environment jsdom
// Guided tour: every step has its texts in each language, the welcome card follows its rules,
// progress is saved and an update never restarts a finished tour.
import { afterEach, describe, expect, it } from "vitest";
import { allKeys, leafOf, missingKeys, placeholders, setLang } from "../i18n";
import de from "../i18n/locales/de";
import tr from "../i18n/locales/tr";
import { CHAPTERS, closeTour, initTour, maybeWelcome, STEPS, tourInfo, type TourHost, type TourState } from "../tour";

const SOURCES = import.meta.glob<string>(["../tour.ts"], { query: "?raw", import: "default", eager: true });

function fakeHost(saves: TourState[]): TourHost {
  return {
    save: (s) => saves.push(s),
    openPracticeNote: async () => null,
    trashPracticeNote: async () => undefined,
    activeRel: () => null,
    focusNewLine: () => undefined,
    openSettings: () => undefined,
    closeSettings: () => undefined,
    toast: () => undefined,
  };
}

afterEach(async () => {
  closeTour();
  await setLang("tr");
});

describe("tour texts", () => {
  it("every chapter has steps and every step a title and a text in Turkish and German", () => {
    for (const ch of CHAPTERS) expect(STEPS.some((s) => s.ch === ch), ch).toBe(true);
    for (const dict of [tr, de]) {
      for (const ch of CHAPTERS) expect(typeof leafOf(dict, `tour.ch.${ch}`), `${ch}`).toBe("string");
      for (const s of STEPS) {
        expect(typeof leafOf(dict, `tour.steps.${s.id}.t`), `${s.id}.t`).toBe("string");
        expect(typeof leafOf(dict, `tour.steps.${s.id}.b`), `${s.id}.b`).toBe("string");
        if (s.tryIt) expect(typeof leafOf(dict, `tour.steps.${s.id}.try`), `${s.id}.try`).toBe("string");
      }
    }
  });
  it("German has every tour, settings and installer key with the same placeholders", () => {
    expect(missingKeys(de).filter((k) => /^(tour|settings|setup)\./.test(k))).toEqual([]);
    for (const k of allKeys(tr).filter((k) => /^(tour|settings|setup)\./.test(k))) {
      const a = String(leafOf(tr, k));
      const b = String(leafOf(de, k));
      expect(new Set(placeholders(b)), k).toEqual(new Set(placeholders(a)));
    }
  });
  it("step ids are unique and the steps of a chapter stay together", () => {
    expect(new Set(STEPS.map((s) => s.id)).size).toBe(STEPS.length);
    const order = STEPS.map((s) => s.ch).filter((c, i, a) => c !== a[i - 1]);
    expect(order).toEqual([...CHAPTERS]);
  });
  it("every selector of the steps is valid", () => {
    for (const st of STEPS) {
      const sels = [...(Array.isArray(st.target) ? st.target : []), ...(st.follow || []), ...(st.mark ? [st.mark] : [])];
      for (const sel of sels) expect(() => document.querySelector(sel), `${st.id}: ${sel}`).not.toThrow();
    }
  });
  it("the tour module itself holds no Turkish text", () => {
    const src = Object.values(SOURCES)[0];
    expect(src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")).not.toMatch(/[çğışöüÇĞİŞÖÜ]/);
  });
});

describe("tour state", () => {
  it("someone new sees the welcome card, at most twice", () => {
    const saves: TourState[] = [];
    initTour(fakeHost(saves), undefined);
    maybeWelcome();
    expect(document.querySelector(".tour-root[data-mode='welcome']")).not.toBeNull();
    expect(saves[saves.length - 1]?.asked).toBe(1);
    closeTour();
    expect(document.querySelector(".tour-root")).toBeNull();
    initTour(fakeHost(saves), { asked: 2 });
    maybeWelcome();
    expect(document.querySelector(".tour-root")).toBeNull();
  });
  it("a finished, dismissed or paused tour never opens by itself", () => {
    for (const saved of [{ done: true }, { dismissed: true }, { step: "slash" }] as TourState[]) {
      initTour(fakeHost([]), saved);
      maybeWelcome();
      expect(document.querySelector(".tour-root"), JSON.stringify(saved)).toBeNull();
    }
    // the same check opens the card for someone new (so the loop above really tested something)
    initTour(fakeHost([]), {});
    maybeWelcome();
    expect(document.querySelector(".tour-root")).not.toBeNull();
  });
  it("reports progress and chapters added by an update", () => {
    initTour(fakeHost([]), { step: "slash" });
    const p = tourInfo();
    expect(p.paused).toBe(true);
    expect(p.index).toBe(STEPS.findIndex((s) => s.id === "slash") + 1);
    expect(p.total).toBe(STEPS.length);
    // finished before a newer chapter existed: only a badge, no restart
    initTour(fakeHost([]), { done: true, seen: CHAPTERS.filter((c) => c !== "views") });
    expect(tourInfo().newCount).toBe(1);
    expect(tourInfo().paused).toBe(false);
    initTour(fakeHost([]), { done: true, seen: [...CHAPTERS, "old" as never] });
    expect(tourInfo().newCount).toBe(0);
  });
});
