// Common ingredients to exclude
export const EXCLUDED_INGREDIENTS = new Set([
  "water",
  "ice",
  "salt",
  "pepper",
  "table salt",
  "black pepper",
  "white pepper",
  "tap water",
  "ice cubes",
  "oil",
  "vinegar",
  "sugar",
  "flour",
  "soy sauce",
  "sake",
  "mirin",
  "rice vinegar",
  "sesame oil",
  "kosher salt",
  "neutral oil",
  "light soy sauce",
  "dark soy sauce",
  "ground pepper",
  "salt and pepper",
  "sea salt",
  "hot water",
  "pasta water",
  "plain flour",
  "all purpose flour",
  "vegetable oil",
  "canola oil",
  "sunflower oil",
  "cooking oil",
]);

// Standard units for normalization
export const UNIT_MAPPINGS: Record<string, string> = {
  // Weight
  "g": "g",
  "gram": "g",
  "grams": "g",
  "kg": "kg",
  "kilogram": "kg",
  "kilograms": "kg",
  // Volume
  "ml": "ml",
  "milliliter": "ml",
  "milliliters": "ml",
  "l": "l",
  "liter": "l",
  "liters": "l",
  // US/Imperial
  "oz": "oz",
  "ounce": "oz",
  "ounces": "oz",
  "lb": "lb",
  "pound": "lb",
  "pounds": "lb",
  "cup": "cup",
  "cups": "cup",
  "tbsp": "tbsp",
  "tablespoon": "tbsp",
  "tablespoons": "tbsp",
  "tsp": "tsp",
  "teaspoon": "tsp",
  "teaspoons": "tsp",
  "tbs": "tbsp",
  "lbs": "lb",
  // Other languages
  "gousse": "clove",
  "gousses": "clove",
  "tranche": "slice",
  "tranches": "slice",
  "cuillère à soupe": "tbsp",
  "cuillères à soupe": "tbsp",
  "cuillère à café": "tsp",
  "cuillères à café": "tsp",
  // Count
  "piece": "pc",
  "pieces": "pc",
  "pcs": "pc",
  "pc": "pc",
  // Plurals that don't just take an "s"
  "pinches": "pinch",
  "inches": "inch",
  "bunches": "bunch",
  "leaves": "leaf",
};

/** Whole-word units, stored in the singular: "cloves" → "clove". */
export const WORD_UNITS = new Set([
  "clove", "slice", "stalk", "sprig", "inch", "fillet", "sheet", "cube", "stick", "strip", "cap",
  "knob", "head", "bunch", "package", "block", "can", "handful", "rib", "serving", "leaf", "pinch",
  "pod",
]);

/**
 * "Cloves" → "clove", "(5-oz) can" → "can", "Tbsp." → "tbsp", "heaping tsp" →
 * "tsp". A size alone is a count: 2 "large" eggs are 2 eggs. Unknown units stay.
 */
export function normalizeUnit(unit: string): string {
  const text = (unit ?? "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\.+$/, "")
    .replace(/^(?:heaping|level|small|medium|large)(?: |$)/, "");
  if (!text) return "";
  if (UNIT_MAPPINGS[text]) return UNIT_MAPPINGS[text];
  const singular = text.replace(/s$/, "");
  return WORD_UNITS.has(singular) ? singular : (unit ?? "").trim();
}

export function normalizeQuantity(quantity: number | string): number {
  const num = typeof quantity === "string" ? parseFloat(quantity) : quantity;
  return isNaN(num) ? 0 : Math.max(0, num);
}

export function shouldIncludeIngredient(name: string): boolean {
  const normalized = name.toLowerCase().trim();
  return !EXCLUDED_INGREDIENTS.has(normalized);
}

export async function getExistingIngredients(): Promise<string[]> {
  const response = await fetch("/api/ingredients");
  const data = await response.json();
  return data.map((ing: { name: string }) => ing.name.toLowerCase().trim());
} 