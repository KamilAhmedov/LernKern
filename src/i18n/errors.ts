/* ============================================================================
 * Backend messages in the chosen language. The Rust side keeps its Turkish
 * messages (its tests check them); every text of the `err` group in tr.ts is
 * the exact Rust message, with {x} where Rust puts a detail such as an OS error.
 * Each one becomes a pattern here, and a match is shown as the err text of the
 * chosen language with the same details. Unknown messages pass unchanged.
 * ============================================================================ */
import { getLang, t, type TKey } from "./index";
import tr from "./locales/tr";

type Rule = [RegExp, string, string[]];
let rules: Rule[] | null = null;

function buildRules(): Rule[] {
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return Object.entries(tr.err as Record<string, string>).map(([key, text]) => {
    const names: string[] = [];
    const body = esc(text).replace(/\\\{(\w+)\\\}/g, (_, n: string) => {
      names.push(n);
      return "([\\s\\S]*)";
    });
    return [new RegExp(`^${body}$`), key, names];
  });
}

/** The message of an error (string, Error or anything else) in the chosen language. */
export function localizeError(e: unknown): string {
  const msg = typeof e === "string" ? e : e instanceof Error ? e.message : String(e);
  if (getLang() === "tr") return msg;
  rules ??= buildRules();
  for (const [re, key, names] of rules) {
    const m = re.exec(msg);
    if (m) return t(`err.${key}` as TKey, Object.fromEntries(names.map((n, i) => [n, m[i + 1]])));
  }
  return msg;
}
