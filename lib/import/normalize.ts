import { matchIngredient, normalizeName } from "../seasons/match";
import { normalizeUnit } from "../ingredients";
import type { RawIngredient } from "./structured";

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

/**
 * Names where a "preparation" word is part of the product, checked before
 * preparation words are stripped: "crushed red pepper" is chili flakes, not
 * a (bell) "red pepper".
 */
const BEFORE_PREP: Record<string, string> = {
  "crushed red pepper": "red pepper flake",
  "crushed red pepper flake": "red pepper flake",
};

/** Common names that still differ after cleanup. */
const CANONICAL: Record<string, string> = {
  "white rice": "rice",
  "white sesame seed": "sesame seed",
  "nori seaweed": "nori",
  "panko breadcrumb": "panko",
  scallion: "green onion",
  "lemon wedge": "lemon",
};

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

/**
 * Clean an ingredient name the way the Claude prompt asked for: singular,
 * lowercase, no preparation or notes. "Green Onions/Scallions" → "green onion".
 */
export function cleanIngredientName(raw: string): string {
  const base = firstAlternative(raw.toLowerCase().replace(/\([^)]*\)/g, " ")).replace(
    /\s+for\s+\d.*$/, // "frozen udon noodles for 1"
    "",
  );
  if (PLACEHOLDER.test(base)) return "";
  const segments = base
    .split(",")
    .map((s) => {
      const normalized = normalizeName(s);
      return BEFORE_PREP[normalized] ?? stripPrep(normalized);
    })
    .filter(Boolean);
  const name = stripQualifiers((segments[0] ?? "").replace(/\s+/g, " ").trim());
  return canonicalProduce(CANONICAL[name] ?? name);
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
  const first = amount.split(/\s*[–-]\s*/)[0].trim();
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

export function normalizeRawIngredient(raw: RawIngredient): ExtractedIngredient {
  const unit = raw.unit.trim();
  return {
    name: cleanIngredientName(raw.name),
    quantity: parseAmount(raw.amount),
    unit: unit ? normalizeUnit(unit) : null,
  };
}
