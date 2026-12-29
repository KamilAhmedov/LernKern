import { describe, expect, it } from "vitest";
import { markWords, norm, Query, readableText } from "../smartSearch";

const doc = (title: string, text = "", tags: string[] = []) => ({ title, tags, folder: "", text });
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

// the same cases as src-tauri/src/search.rs: the two must find the same notes
describe("smart search", () => {
  it("ignores case and letter marks", () => {
    expect(norm("Çalışma İSTANBUL Straße Müller Əmək")).toBe("calisma istanbul strasse muller emek");
    expect(new Query("calisma").find(doc("Haftalık Çalışma Planı"))).not.toBeNull();
    expect(new Query("uber").find(doc("Notiz", "Alles über Netze"))).not.toBeNull();
  });

  it("forgives typos, word starts and word order", () => {
    const d = doc("Haftalık Çalışma Planı", "Ağ protokolleri ve OSI modeli");
    for (const q of ["haftlik", "hatfalık", "haft", "plan hafta", "protokol", "protokoler", "calşma"]) {
      expect(new Query(q).find(d), q).not.toBeNull();
    }
    expect(new Query("pln").find(d)).toBeNull();
    expect(new Query("plan banane").find(d)).toBeNull();
    expect(new Query("xyzw").find(d)).toBeNull();
    expect(new Query("plan").find(doc("Ausbildung Panosu"))).toBeNull();
  });

  it("one letter and signs", () => {
    expect(new Query("c#").find(doc("Notlar", "Çalışma ve ceviz"))).toBeNull();
    const sharp = new Query("c#").find(doc("Notlar", "Ich lerne C# und Java"))!;
    const plain = new Query("c#").find(doc("Notlar", "Note C und D"))!;
    expect(sharp.score).toBeGreaterThan(plain.score);
    expect(new Query("k").find(doc("Kutup Ayısı"))).not.toBeNull();
  });

  it("ranks the title over the text and exact words over typos", () => {
    const a = new Query("osi").find(doc("OSI Modeli", "yedi katman"))!;
    const b = new Query("osi").find(doc("Ağ Temelleri", "OSI modeli burada"))!;
    expect(a.score).toBeGreaterThan(b.score);
    const exact = new Query("plan").find(doc("Plan"))!;
    const typo = new Query("plan").find(doc("Plna"))?.score ?? 0;
    expect(exact.score).toBeGreaterThan(typo);
  });

  it("finds tags, also without the #", () => {
    expect(new Query("okul").find(doc("Ders", "", ["#okul"]))).not.toBeNull();
  });

  it("reads the words in blocks but not their settings", () => {
    const raw = `<div data-kanban="true" data-variant="bento" data-color="#2f49d1" data-items="[{&quot;title&quot;:&quot;Bürgeramt Termin&quot;,&quot;state&quot;:&quot;done&quot;}]"></div>
- [ ] **Krankenkasse** anrufen [[Plan]] ![Karte](attachment://karte.png) [Amt](https://amt.de)
- [ ] [[Haftalık Plan]] ansehen
<img src="data:image/png;base64,AAAA" alt="x"><img src="attachment://lk-bild.svg">`;
    const t = readableText(raw);
    expect(t).toContain("Bürgeramt Termin");
    expect(t).toContain("Krankenkasse anrufen Plan Karte Amt");
    expect(t).not.toMatch(/attachment|https/);
    expect(t).toContain("\nHaftalık Plan ansehen\n");
    expect(t).not.toMatch(/bento|2f49d1|base64/);
    const f = new Query("burgeramt").find(doc("Umzug", t))!;
    expect(f.snippet).toBe("Bürgeramt Termin");
    expect(f.words).toContain("burgeramt");
  });

  it("cuts a long line around the match", () => {
    const line = `${"vorher ".repeat(30)} Anmeldung beim Amt ${"nachher ".repeat(30)}`;
    const s = new Query("anmeldung").find(doc("X", line))!.snippet!;
    expect(s.startsWith("…") && s.endsWith("…") && s.includes("Anmeldung")).toBe(true);
    expect([...s].length).toBeLessThanOrEqual(175);
  });

  it("marks the matched words and keeps the rest safe", () => {
    expect(markWords("Haftalık <b> plan", ["haftalik"], esc)).toBe('<mark class="cmd-hl">Haftalık</mark> &lt;b> plan');
  });
});
