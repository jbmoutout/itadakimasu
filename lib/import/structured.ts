import * as cheerio from "cheerio";
import { normalizeUnit, WORD_UNITS } from "../ingredients";
import { cleanIngredientName } from "./normalize";

/**
 * Read a recipe's ingredient list from structured markup, when the page has
 * it. Most recipe blogs do: WP Recipe Maker splits each ingredient into
 * amount / unit / name / notes, and schema.org Recipe data (JSON-LD or
 * microdata) lists one string per ingredient for search engines.
 */

export interface RawIngredient {
  /** As written: "½", "2–3", "1 1/2", or "" */
  amount: string;
  unit: string;
  name: string;
  notes: string;
}

export type StructuredSource = "wprm" | "json-ld" | "microdata";

export interface StructuredResult {
  source: StructuredSource;
  ingredients: RawIngredient[];
}

// Typed from load() so it works with both cheerio 1.0's types (app) and the
// older @types/cheerio the scripts' tsconfig resolves to.
type Doc = ReturnType<typeof cheerio.load>;

export function parseStructuredIngredients(html: string): StructuredResult | null {
  const $ = cheerio.load(html);
  return fromWprm($) ?? fromJsonLd($) ?? fromMicrodata($);
}

function clean(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function fromWprm($: Doc): StructuredResult | null {
  const ingredients: RawIngredient[] = [];
  $(".wprm-recipe-ingredient").each((_, el) => {
    const field = (name: string) =>
      clean($(el).find(`.wprm-recipe-ingredient-${name}`).first().text());
    const name = field("name");
    if (name)
      ingredients.push({
        amount: field("amount"),
        unit: field("unit"),
        name,
        notes: field("notes"),
      });
  });
  return ingredients.length > 0 ? { source: "wprm", ingredients } : null;
}

function findRecipeNodes(node: unknown): Record<string, unknown>[] {
  if (Array.isArray(node)) return node.flatMap(findRecipeNodes);
  if (!node || typeof node !== "object") return [];
  const obj = node as Record<string, unknown>;
  const type = obj["@type"];
  const isRecipe = type === "Recipe" || (Array.isArray(type) && type.includes("Recipe"));
  return [...(isRecipe ? [obj] : []), ...findRecipeNodes(obj["@graph"])];
}

function fromJsonLd($: Doc): StructuredResult | null {
  for (const el of $('script[type="application/ld+json"]').toArray()) {
    let data: unknown;
    try {
      data = JSON.parse($(el).contents().text());
    } catch {
      continue;
    }
    for (const recipe of findRecipeNodes(data)) {
      const lines = recipe.recipeIngredient ?? recipe.ingredients;
      if (Array.isArray(lines) && lines.length > 0) {
        const ingredients = lines
          .filter((l): l is string => typeof l === "string")
          .map((l) => splitIngredientLine(cheerio.load(l).root().text()))
          .filter((i) => i.name);
        if (ingredients.length > 0) return { source: "json-ld", ingredients };
      }
    }
  }
  return null;
}

function fromMicrodata($: Doc): StructuredResult | null {
  const ingredients = $('[itemprop="recipeIngredient"], [itemprop="ingredients"]')
    .toArray()
    .map((el) => splitIngredientLine(clean($(el).text())))
    .filter((i) => i.name);
  return ingredients.length > 0 ? { source: "microdata", ingredients } : null;
}

// Mixed numbers ("1 ½", "1 1/2") must be tried before plain integers.
const AMOUNT =
  /^(\d+\s*[½⅓⅔¼¾⅛⅜⅝⅞]|(?:\d+\s+)?\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?|[½⅓⅔¼¾⅛⅜⅝⅞])(?:\s*(?:[–-]|to\b)\s*(?:\d+(?:[.,]\d+)?|[½⅓⅔¼¾⅛⅜⅝⅞]))?\s*/;

const LINE_UNITS = new Set([
  "g",
  "gram",
  "grams",
  "kg",
  "ml",
  "l",
  "liter",
  "liters",
  "litre",
  "litres",
  "oz",
  "ounce",
  "ounces",
  "lb",
  "lbs",
  "pound",
  "pounds",
  "cup",
  "cups",
  "tbsp",
  "tablespoon",
  "tablespoons",
  "tsp",
  "teaspoon",
  "teaspoons",
  "clove",
  "cloves",
  "slice",
  "slices",
  "stalk",
  "stalks",
  "leaf",
  "leaves",
  "bunch",
  "bunches",
  "can",
  "cans",
  "package",
  "packages",
  "pinch",
  "pinches",
  "piece",
  "pieces",
  "inch",
  "inches",
  "sheet",
  "sheets",
  "knob",
]);

const isUnit = (word: string) =>
  LINE_UNITS.has(word.toLowerCase()) || WORD_UNITS.has(normalizeUnit(word));

/**
 * "2 Tbsp soy sauce (or tamari)" → amount "2", unit "Tbsp", name "soy sauce",
 * notes "(or tamari)". Brackets can also come before the name, usually with the
 * metric amount: "1 ½ cups (375 ml) coconut milk", "1 (14-oz) can tomatoes".
 */
export function splitIngredientLine(line: string): RawIngredient {
  let rest = clean(line);
  const notes: string[] = [];
  const takeLeadingNotes = () => {
    for (let m; (m = rest.match(/^\([^)]*\)\s*/)); rest = rest.slice(m[0].length)) {
      notes.push(m[0].trim());
    }
  };

  const amountMatch = rest.match(AMOUNT);
  const amount = amountMatch ? amountMatch[0].trim() : "";
  rest = rest.slice(amountMatch?.[0].length ?? 0);
  takeLeadingNotes();

  let unit = "";
  const unitMatch = rest.match(/^([A-Za-z]+)\.?\s+/);
  if (amount && unitMatch && isUnit(unitMatch[1])) {
    unit = unitMatch[1];
    rest = rest.slice(unitMatch[0].length);
  }
  takeLeadingNotes();

  const notesStart = rest.search(/\s*\(/);
  let name = clean(notesStart >= 0 ? rest.slice(0, notesStart) : rest);
  if (notesStart >= 0) {
    if (cleanIngredientName(name)) {
      notes.push(clean(rest.slice(notesStart)));
    } else {
      // "½ yellow (100 g) onion": what's before the bracket isn't a product yet.
      notes.push(...(rest.match(/\([^)]*\)/g) ?? []));
      name = clean(rest.replace(/\([^)]*\)?/g, " "));
    }
  }
  return { amount, unit, name, notes: notes.join(" ") };
}
