import { matchIngredient, normalizeName } from "../seasons/match";

/**
 * Recipe features the planner uses for reuse and variety. All heuristics on
 * names/titles — cheap, deterministic, and good enough to steer a 5-recipe
 * week. Tuned on the current library (mostly Japanese home cooking).
 */

/**
 * Produce you always have around, so "sharing" them isn't worth planning
 * for. Calendar keys.
 */
const STAPLE_KEYS = new Set([
  "onion", "garlic", "shallot", "potato", "carrot", "ginger",
  "green onion", "lemon", "lime", "chili",
]);

/** Non-produce perishables worth finishing within the week. */
const PERISHABLE_EXTRAS: Record<string, string> = Object.fromEntries(
  (
    [
      ["tofu", ["tofu", "firm tofu", "silken tofu", "soft tofu", "medium firm tofu"]],
      ["aburaage", ["aburaage", "abura age", "fried tofu", "inari age"]],
      ["milk", ["milk", "whole milk"]],
      ["cream", ["cream", "heavy cream", "whipping cream", "fresh cream"]],
      ["yogurt", ["yogurt", "yoghurt", "greek yogurt", "plain yogurt"]],
      ["fish cake", ["kamaboko", "narutomaki", "fish cake"]],
      ["dumpling wrapper", ["wonton wrapper", "gyoza wrapper", "dumpling wrapper"]],
    ] as const
  ).flatMap(([key, names]) => names.map((n) => [normalizeName(n), key]))
);

/**
 * Calendar entries that group different products (shiitake vs shimeji,
 * shiso vs cilantro): reuse needs the actual product, not the group.
 */
const GROUP_KEYS = new Set(["cultivated mushroom", "fresh herb"]);

/**
 * Produce that doesn't count as a vegetable serving: aromatics and garnishes,
 * fruit, and potato (a starch). Calendar keys.
 */
const NOT_VEGETABLE_KEYS = new Set([
  "garlic", "ginger", "green onion", "shallot", "chili", "fresh herb", "potato",
  "lemon", "lime", "banana", "apple", "pear", "apricot", "cherry", "strawberry",
  "raspberry", "blackberry", "blueberry", "blackcurrant", "redcurrant", "melon",
  "watermelon", "peach", "nectarine", "plum", "fig", "grape", "kiwi", "quince",
  "persimmon", "chestnut", "rhubarb", "clementine", "mandarin", "orange",
  "blood orange", "grapefruit",
]);

/**
 * Distinct vegetables in a recipe: "napa cabbage" and "chinese cabbage" count
 * once, shiitake and shimeji count as two.
 */
export function vegetablesOf(ingredientNames: string[]): Set<string> {
  return new Set(vegetableMap(ingredientNames).keys());
}

/** Like `vegetablesOf`, keyed the same way, mapped to the recipe's own name. */
export function vegetableMap(ingredientNames: string[]): Map<string, string> {
  const found = new Map<string, string>();
  for (const name of ingredientNames) {
    const entry = matchIngredient(name);
    if (!entry || NOT_VEGETABLE_KEYS.has(entry.key)) continue;
    const key = GROUP_KEYS.has(entry.key) ? productName(name) : entry.key;
    if (!found.has(key)) found.set(key, name);
  }
  return found;
}

function productName(ingredientName: string): string {
  return normalizeName(ingredientName).replace(/ (mushroom|leaf)$/, "");
}

/**
 * Identity used to detect a shared perishable across recipes, or null if the
 * ingredient isn't worth reusing (pantry, staple, meat). Produce collapses to
 * its calendar entry, so "chinese cabbage" and "napa cabbage" are the same.
 */
export function reuseKey(ingredientName: string): string | null {
  const entry = matchIngredient(ingredientName);
  if (entry) {
    if (STAPLE_KEYS.has(entry.key)) return null;
    if (GROUP_KEYS.has(entry.key)) {
      return productName(ingredientName);
    }
    return entry.key;
  }
  return PERISHABLE_EXTRAS[normalizeName(ingredientName)] ?? null;
}

const PROTEIN_PATTERNS: Array<[string, RegExp]> = [
  ["chicken", /\bchicken\b/],
  ["pork", /\b(pork|bacon|ham|chashu)\b/],
  ["beef", /\b(beef|gyu)\b/],
  ["fish", /\b(salmon|tuna|sardine|cod|mackerel|saba|sea bream|fish)\b/],
  ["seafood", /\b(shrimp|prawn|crab|crabmeat|clam|squid|scallop)\b/],
  ["tofu", /\b(tofu|aburaage)\b/],
  ["meat", /^(mince|minced meat|ground meat)$/],
];

/** Main proteins in a recipe, from ingredient names. */
export function proteinsOf(ingredientNames: string[]): Set<string> {
  const found = new Set<string>();
  for (const name of ingredientNames) {
    const n = normalizeName(name);
    if (/\b(stock|broth|bouillon|powder|sauce|flake)\b/.test(n)) continue;
    for (const [protein, re] of PROTEIN_PATTERNS) if (re.test(n)) found.add(protein);
  }
  return found;
}

const DISH_PATTERNS: Array<[string, RegExp]> = [
  ["curry", /\b(curry|karee)\b/],
  ["udon", /\budon\b/],
  ["soba", /\bsoba\b/],
  ["ramen", /\bramen\b/],
  ["pasta", /\b(pasta|spaghetti)\b/],
  ["rice bowl", /\b(donburi|don|gyudon|butadon|oyakodon|rice bowl|over rice)\b/],
  ["mixed rice", /\b(takikomi|gohan|takikomigohan|fried rice|yakimeshi|onigiri|ochazuke)\b/],
  ["soup", /\b(soup|nikomi|stew|nabe|hot pot)\b/],
  ["deep-fried", /\b(tempura|karaage|tonkatsu|korokke|croquettes?|kakiage|tatsuta|katsu)\b/],
  ["stir-fry", /\b(stir[- ]?fr(y|ied)|itame|ebi chili)\b/],
  ["salad", /\b(salad|sunomono|namasu|ohitashi|gomaae|coleslaw)\b/],
];

const NOODLE_TYPES = new Set(["udon", "soba", "ramen", "pasta"]);

/**
 * Dish types from the title, for variety ("not two curries"). Noodle dishes
 * also get a shared "noodle" type so a week isn't three noodle nights.
 */
export function dishTypesOf(title: string): Set<string> {
  const t = title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
  const found = new Set<string>();
  for (const [type, re] of DISH_PATTERNS) if (re.test(t)) found.add(type);
  if (Array.from(found).some((type) => NOODLE_TYPES.has(type))) found.add("noodle");
  return found;
}

/**
 * Library entries that aren't a meal to plan: articles, how-tos, standalone
 * sauces/dressings ("Homemade Tonkatsu Sauce", but not "Chicken with
 * Teriyaki Sauce"), and recipes with no title or ingredients.
 */
export function isPlannable(title: string | null, ingredientCount: number): boolean {
  if (!title || ingredientCount === 0) return false;
  const t = title.toLowerCase();
  if (/^(how to|what is)\b/.test(t)) return false;
  if (/\b(dressing|sauce)\b/.test(t) && !/\bwith\b/.test(t)) return false;
  return true;
}

const MAIN_DISH_TYPES = new Set([
  "curry", "noodle", "rice bowl", "mixed rice", "deep-fried", "stir-fry",
]);

/**
 * Whether a recipe is a meal on its own rather than a side (sunomono,
 * ohitashi, simmered shiitake) or a component ("Homemade Inari Age").
 * A main has a protein (egg alone doesn't count) or is a one-dish type
 * like curry, noodles or a rice bowl.
 */
export function isMainDish(title: string, proteins: Set<string>, dishTypes: Set<string>): boolean {
  if (/^homemade\b/i.test(title.trim())) return false;
  if (proteins.size > 0) return true;
  return Array.from(dishTypes).some((type) => MAIN_DISH_TYPES.has(type));
}

/**
 * A side to serve next to a main: not a main itself, and not a component
 * you'd make ahead ("Homemade Udon Noodles", "Homemade Inari Age").
 */
export function isSideDish(title: string, proteins: Set<string>, dishTypes: Set<string>): boolean {
  if (/^homemade\b/i.test(title.trim())) return false;
  return !isMainDish(title, proteins, dishTypes);
}

/** Key to spot the same recipe saved twice (e.g. from two URLs). */
export function titleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/\(video\)/g, "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    // keep latin letters, digits, and Japanese (kana + CJK) — drop the rest
    .replace(/[^a-z0-9぀-ヿ㐀-鿿]+/g, " ")
    .trim();
}
