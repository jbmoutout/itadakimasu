import { matchIngredient, normalizeName } from "../seasons/match";
import { normalizeUnit } from "../ingredients";
import type { RawIngredient } from "./structured";
import { canonicalName } from "./synonyms";

/** Same shape the Claude extraction produced, so storage doesn't change. */
export interface ExtractedIngredient {
  name: string;
  quantity: number | null;
  unit: string | null;
}

/**
 * Words that describe how an ingredient is prepared, not what it is.
 * "thinly sliced pork belly" → "pork belly", "garlic, minced" → "garlic".
 * Deliberately excludes words that change the product: "ground" (beef),
 * "dried" (shiitake), "toasted" (sesame oil), "green"/"red" (onion, pepper).
 */
const PREP_WORDS = new Set([
  "thinly",
  "finely",
  "roughly",
  "coarsely",
  "very",
  "freshly",
  "lightly",
  "sliced",
  "chopped",
  "minced",
  "grated",
  "shredded",
  "diced",
  "julienned",
  "peeled",
  "trimmed",
  "cubed",
  "halved",
  "quartered",
  "crushed",
  "smashed",
  "boneless",
  "skinless",
  "cooked",
  "uncooked",
  "softened",
  "melted",
  "divided",
  "optional",
  "large",
  "medium",
  "small",
  "fresh",
  "wedge",
]);

/**
 * Leading qualifiers that don't change what you buy, so names line up across
 * recipes for the shopping list: "japanese short grain rice" → "rice",
 * "unsalted butter" → "butter". Not "chinese" (napa cabbage) or colours
 * (green onion, red cabbage).
 */
const SHOPPING_QUALIFIERS = [
  "japanese",
  "unsalted",
  "salted",
  "toasted",
  "roasted",
  "instant",
  "homemade",
  "store bought",
  "extra virgin",
  "skin on",
  "short grain",
  "medium grain",
  "long grain",
  "iced",
  "ice cold",
  "boiling",
  "cold",
  "hot",
  "warm",
  "lukewarm",
  "room temperature",
  "plain",
  "regular",
  "kewpie",
  "all purpose",
  "frozen",
  "real",
];

/** Spellings that differ inside longer names too: "crispy chilli oil". */
const SPELLINGS: Record<string, string> = { chilli: "chili", chile: "chili", yoghurt: "yogurt" };

/**
 * What a badly cut line leaves in front of the name: "to tablespoon", "pc
 * whole clove", "pod green cardamom", "of ginger". Only leading words go, and
 * "clove" isn't one of them: it's also a spice. "whole" only goes after
 * another one, as in "whole grain mustard" it's part of the product.
 */
const LEADING_JUNK =
  /^(?:to|of|about|pc|piece|pod|cup|tablespoon|tbsp|teaspoon|tsp|gram|ounce|oz|pound|lb|handful|pinch|bunch|gousse)(?: |$)/;

/** French articles left by "gousses d'ail", "de porc": not "la" (la yu). */
const FRENCH_ARTICLE = /^(?:de la |de l'|du |des |de |d'|d |l')/;

const COLOURS = new Set(["green", "red", "yellow", "white", "black", "purple", "brown"]);

/** Names that don't say what to buy. */
const TOO_VAGUE = new Set(["sauce", "topping", "garnish", "seasoning"]);

const PLACEHOLDER = /\b(your choice|to taste|as needed|for serving|for garnish)\b/;

function stripQualifiers(name: string): string {
  let out = name;
  for (let changed = true; changed;) {
    changed = false;
    for (const q of SHOPPING_QUALIFIERS) {
      if (out.startsWith(q + " ")) {
        out = out.slice(q.length + 1);
        changed = true;
      }
    }
  }
  return out;
}

/**
 * Produce reduces to its calendar name when that name ends this one:
 * "yellow onion" → "onion", "green cabbage" → "cabbage", but "kabocha
 * squash" stays (its calendar entry is "winter squash").
 */
function canonicalProduce(name: string): string {
  const entry = matchIngredient(name);
  if (!entry) return name;
  const key = normalizeName(entry.key);
  if (entry.fr && entry.fr !== "prune" && name === normalizeName(entry.fr)) return key;
  return name === key || name.endsWith(` ${key}`) ? key : name;
}

/** "japanese or korean chili flakes" → "japanese chili flakes"; "green onions/scallions" → "green onions" */
function firstAlternative(text: string): string {
  const parts = text.split(/\s*\/\s*|\s+or\s+/);
  const first = parts[0].trim();
  const second = (parts[1] ?? "").trim().split(/\s+/);
  if (!first.includes(" ") && second.length > 1) return `${first} ${second.slice(1).join(" ")}`;
  return first;
}

function stripPrep(segment: string): string {
  return segment
    .split(" ")
    .filter((w) => w && !PREP_WORDS.has(w))
    .join(" ");
}

function stripLeadingJunk(name: string): string {
  let out = name;
  while (LEADING_JUNK.test(out)) out = out.replace(LEADING_JUNK, "");
  return out === name ? name : out.replace(/^whole /, "");
}

/** One comma-separated part of a name, down to what you'd look for in a shop. */
function cleanSegment(segment: string): string {
  const spelled = normalizeName(segment)
    .split(" ")
    .map((w) => SPELLINGS[w] ?? w)
    .join(" ");
  const words = stripLeadingJunk(canonicalName(spelled) ?? spelled);
  const base = canonicalName(words) ? words : words.replace(FRENCH_ARTICLE, "");
  // Before dropping preparation words: "crushed red pepper" is chili flakes,
  // "minced meat" is ground meat.
  return canonicalName(base) ?? stripPrep(base);
}

/**
 * Clean an ingredient name the way the Claude prompt asked for: singular,
 * lowercase, no preparation or notes. "Green Onions/Scallions" → "green onion".
 * Empty when the text doesn't name something to buy.
 */
export function cleanIngredientName(raw: string): string {
  const text = raw.toLowerCase().replace(/[’‘]/g, "'").replace(/\([^)]*\)/g, " ");
  const base = firstAlternative(text).replace(
    /\s+for\s+\d.*$/, // "frozen udon noodles for 1"
    "",
  );
  if (PLACEHOLDER.test(base)) return "";
  const segments = base.split(",").map(cleanSegment).filter(Boolean);
  const name = stripQualifiers((segments[0] ?? "").replace(/\s+/g, " ").trim());
  if (COLOURS.has(name)) {
    // "red, yellow, or orange bell pepper": the product comes with a later colour.
    const [, ...others] = text.split(/\s*(?:,|\/|\bor\b|\band\b)\s*/).filter(Boolean);
    return others.map(cleanIngredientName).find(Boolean) ?? "";
  }
  if (TOO_VAGUE.has(name)) return "";
  return canonicalProduce(canonicalName(name) ?? name);
}

const FRACTIONS: Record<string, number> = {
  "½": 0.5,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
  "¼": 0.25,
  "¾": 0.75,
  "⅛": 0.125,
  "⅜": 0.375,
  "⅝": 0.625,
  "⅞": 0.875,
};

/** "½" → 0.5, "1 ½" → 1.5, "1/2" → 0.5, "2–3" → 2, "" → null */
export function parseAmount(amount: string): number | null {
  const first = amount.split(/\s*(?:[–-]|\bto\b)\s*/)[0].trim();
  if (!first) return null;
  let total = 0;
  let matched = false;
  for (const part of first.replace(/(\d)([½⅓⅔¼¾⅛⅜⅝⅞])/g, "$1 $2").split(/\s+/)) {
    if (FRACTIONS[part] !== undefined) {
      total += FRACTIONS[part];
      matched = true;
    } else if (/^\d+\s*\/\s*\d+$/.test(part)) {
      const [n, d] = part.split("/").map(Number);
      if (d) {
        total += n / d;
        matched = true;
      }
    } else if (/^\d+(?:[.,]\d+)?$/.test(part)) {
      total += Number(part.replace(",", "."));
      matched = true;
    }
  }
  return matched ? Math.round(total * 1000) / 1000 : null;
}

/**
 * Some sites put the unit in the amount: "350g/0.8lb" → 350 g, "A pinch of" →
 * 1 pinch.
 */
function unitInAmount(amount: string): { amount: string; unit: string } | null {
  if (/\bpinch\b/i.test(amount)) return { amount: "1", unit: "pinch" };
  const match = amount.trim().match(/^(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|oz|lb)\b/i);
  return match ? { amount: match[1], unit: match[2] } : null;
}

export function normalizeRawIngredient(raw: RawIngredient): ExtractedIngredient {
  const { amount, unit } = (!raw.unit.trim() && unitInAmount(raw.amount)) || raw;
  return {
    name: cleanIngredientName(raw.name),
    quantity: parseAmount(amount),
    unit: normalizeUnit(unit) || null,
  };
}
