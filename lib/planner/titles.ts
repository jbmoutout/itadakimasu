/**
 * Recipe titles come from page metadata, so they carry noise: "(Video)",
 * "– Hiroko's Recipes", "| cookeatworld.com". These helpers clean them for
 * display without touching what's stored.
 */

const SITE_SUFFIX =
  /\s+[–—|-]\s+[^–—|]*(?:recipes|cookbook|cooking 101|\.com|au fil du thym|japanese food)[^–—|]*$/i;

/** Full title for a recipe row: keeps the Japanese name, drops site noise. */
export function displayTitle(title: string | null | undefined): string {
  if (!title) return "Untitled recipe";
  let t = title.replace(/\(video\)/gi, " ");
  // Strip trailing site names, possibly more than one ("X | Site – Site").
  for (let i = 0; i < 2; i++) t = t.replace(SITE_SUFFIX, "");
  return t.replace(/\s+/g, " ").trim() || "Untitled recipe";
}

/** Short name where space is tight: "Namasu", not the full bilingual title. */
export function shortTitle(title: string | null | undefined): string {
  const short = displayTitle(title)
    .replace(/\([^)]*\)/g, " ")
    .replace(/[　-ヿ㐀-鿿＀-￯]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return short || displayTitle(title);
}
