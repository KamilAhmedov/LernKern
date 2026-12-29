import { describe, expect, it } from "vitest";
import { cleanTag, removeTag } from "../tags";

describe("note tags", () => {
  it("a typed tag becomes one word, or is refused when it cannot be a tag", () => {
    expect(cleanTag("Ev işleri")).toBe("#Ev-işleri");
    expect(cleanTag("#plan")).toBe("#plan");
    expect(cleanTag("12ab")).toBeNull();
    expect(cleanTag("#!")).toBeNull();
    expect(cleanTag("#d97706")).toBeNull();
    expect(cleanTag("cafe")).toBe("#cafe");
    expect(cleanTag("")).toBeNull();
  });

  it("a tag at the start of a line leaves no space behind", () => {
    expect(removeTag("#a #ab x", "#a")).toBe("#ab x\n");
    expect(removeTag("  - #a madde", "#a")).toBe("  - madde\n");
  });

  it("removes a tag written with marks around it, but not a longer tag or code", () => {
    const md = [
      "# Not",
      "",
      "Bugün **#önemli** iş (#plan) ve #plan! bitti.",
      "#plan-b kalsın, #plan",
      "",
      "```",
      "#plan",
      "```",
      "",
      "#plan",
      "",
    ].join("\n");
    const out = removeTag(md, "#plan");
    expect(out).toContain("Bugün **#önemli** iş ve ! bitti.");
    expect(out).toContain("#plan-b kalsın,");
    expect(out).toContain("```\n#plan\n```");
    expect(out.trimEnd().endsWith("```")).toBe(true);
    expect(removeTag("a **#önemli** b\n", "#önemli")).toBe("a b\n");
  });
});

import { foldCase } from "../textFold";
import { titleKey } from "../api";

describe("finding text in every language", () => {
  it("treats I, ı, İ and i as one letter, so Turkish and German words are found both ways", () => {
    expect(foldCase("İstanbul")).toBe("istanbul");
    expect(foldCase("IŞIK")).toBe(foldCase("ışık"));
    expect(foldCase("Ingenieur").includes("ingenieur")).toBe(true);
    expect(foldCase("Straße")).toBe("straße");
    expect(titleKey("  İzmir Notları ")).toBe(titleKey("izmir notları"));
  });
});
