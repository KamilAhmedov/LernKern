/**
 * Tags in a note's text, as the backend reads them (vault.rs extract_tags): a word that starts with
 * "#" and a letter, then only letters, digits, "-" and "_". Around it may be marks such as "**", "(",
 * quotes or a full stop. Code blocks hold no tags.
 */

/** A typed tag ("Ev işleri", "#plan") as it is written into the note, or null when it is not a tag. */
export function cleanTag(raw: string): string | null {
  const t = raw.trim().replace(/\s+/g, "-");
  const tag = t.startsWith("#") ? t : `#${t}`;
  // "#d97706" is a color, not a tag ("#cafe" and "#bad" are words: a color has a digit)
  const color = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(tag) && /\d/.test(tag);
  return /^#\p{L}[\p{L}\p{N}_-]*$/u.test(tag) && !color ? tag : null;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The note's text without `tag`; a line that only held tags goes away. Code blocks stay as they are. */
export function removeTag(content: string, tag: string): string {
  const re = new RegExp(`(^|[\\s>(\\[{"'*_])${escape(tag)}(?=[\\s,.;:!?)\\]}"'*_<]|$)`, "gu");
  let inFence = false;
  const lines = content.split("\n").map((line) => {
    const t = line.trimStart();
    if (t.startsWith("```") || t.startsWith("~~~")) {
      inFence = !inFence;
      return line;
    }
    if (inFence || !line.includes(tag)) return line;
    // twice: "#a #a" next to each other share the space between them
    let out = line.replace(re, "$1").replace(re, "$1");
    // "#a #b" at the start of a line: "#b", not " #b"
    if (!/^\s/.test(line)) out = out.trimStart();
    // marks left with nothing inside ("****", "()") go too
    return out
      .replace(/\*\*\s*\*\*|__\s*__|\(\s*\)/g, "")
      .replace(/(\S) {2,}(?=\S)/g, "$1 ")
      .replace(/[ \t]+$/, "");
  });
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}
