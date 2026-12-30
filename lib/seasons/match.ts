import { CALENDAR, CalendarEntry, isSeasonal } from "./calendar";

export type SeasonStatus = "in" | "out" | "neutral";

/**
 * Words that mean the ingredient is a processed/shelf product rather than
 * fresh produce: "tomato paste", "potato starch", "lemon juice",
 * "pickled red ginger", "frozen pea". These are always neutral.
 */
const PROCESSED_WORDS = new Set([
  "paste", "puree", "powder", "starch", "juice", "sauce", "ketchup",
  "dried", "flake", "vinegar", "oil", "seed", "jam", "syrup", "extract",
  "canned", "tinned", "pickled", "passata", "crushed", "frozen", "stock",
  "broth", "chip", "flour", "concentrate", "smoked",
]);

/**
 * Leading words that only describe the produce, so dropping them keeps the
 * same ingredient: "baby spinach" → "spinach". Deliberately a closed list —
 * dropping arbitrary words turns "split pea" into "pea".
 */
const DESCRIPTOR_WORDS = new Set([
  "baby", "fresh", "young", "new", "large", "small", "medium", "big", "mini",
  "japanese", "chinese", "korean", "french", "italian", "english", "asian",
  "red", "green", "yellow", "white", "purple", "orange", "organic", "ripe",
  "whole", "chopped", "sliced", "diced", "minced", "grated", "shredded",
  "peeled", "trimmed", "raw", "local", "heirloom", "seasonal", "wild",
]);

const IRREGULAR_PLURALS: Record<string, string> = {
  leaves: "leaf",
  chilies: "chili",
  chillies: "chilli",
};

function singularize(word: string): string {
  if (IRREGULAR_PLURALS[word]) return IRREGULAR_PLURALS[word];
  if (word.length <= 3) return word;
  if (word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (word.endsWith("oes")) return word.slice(0, -2);
  if (/(ch|sh|x)es$/.test(word)) return word.slice(0, -2);
  if (word.endsWith("ss") || word.endsWith("us")) return word;
  if (word.endsWith("s")) return word.slice(0, -1);
  return word;
}

/** Lowercase, strip accents/parentheses/punctuation, singularise each word. */
export function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/œ/g, "oe")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z' ]+/g, " ")
    .replace(/'s\b/g, "s")
    .split(/\s+/)
    .filter(Boolean)
    .map(singularize)
    .join(" ");
}

const INDEX: Map<string, CalendarEntry> = (() => {
  const index = new Map<string, CalendarEntry>();
  for (const entry of CALENDAR) {
    const names = [entry.key, entry.fr, ...(entry.aliases ?? [])].filter(
      (n): n is string => Boolean(n)
    );
    for (const name of names) {
      const key = normalizeName(name);
      const existing = index.get(key);
      if (existing && existing !== entry) {
        throw new Error(
          `Season calendar: "${name}" maps to both "${existing.key}" and "${entry.key}"`
        );
      }
      index.set(key, entry);
    }
  }
  return index;
})();

/**
 * Find the calendar entry for an ingredient name, or null if it isn't
 * produce we track (meat, pantry, processed goods, unknown items).
 *
 * Tries the full name first, then drops leading descriptor words one at a
 * time: "baby spinach" → "spinach", "large japanese eggplant" → "eggplant".
 */
export function matchIngredient(name: string): CalendarEntry | null {
  let words = normalizeName(name).split(" ").filter(Boolean);
  if (words.length === 0) return null;
  if (words.some((w) => PROCESSED_WORDS.has(w))) return null;

  while (words.length > 0) {
    const entry = INDEX.get(words.join(" "));
    if (entry) return entry;
    if (!DESCRIPTOR_WORDS.has(words[0])) return null;
    words = words.slice(1);
  }
  return null;
}

/** Months (1–12) an ingredient is in season; empty if neutral/untracked. */
export function seasonMonthsFor(name: string): number[] {
  const entry = matchIngredient(name);
  return entry && isSeasonal(entry) ? [...entry.months].sort((a, b) => a - b) : [];
}

/**
 * Season status from stored season months. No months (untracked or
 * year-round) or all 12 months means the ingredient says nothing about
 * season, so it's neutral.
 */
export function seasonStatus(months: number[], month: number): SeasonStatus {
  if (months.length === 0 || new Set(months).size >= 12) return "neutral";
  return months.includes(month) ? "in" : "out";
}
