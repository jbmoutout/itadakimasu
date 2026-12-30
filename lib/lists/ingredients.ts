import { normalizeUnit } from "../ingredients";

/**
 * A shopping list's ingredients always come from the recipes on it. The
 * server and the page both use this, so they agree on what's left.
 */

export interface RecipeAmount {
  ingredientId: number;
  quantity: number | null;
  unit: string | null;
}

export interface ListAmount {
  /** 0 when no recipe gives an amount, -1 when `unit` holds the whole text. */
  quantity: number;
  unit: string;
}

/** Units that convert into each other, as multiples of ml or g. */
const CONVERTIBLE: Record<string, { kind: "volume" | "weight"; size: number }> = {
  ml: { kind: "volume", size: 1 },
  tsp: { kind: "volume", size: 5 },
  tbsp: { kind: "volume", size: 15 },
  cup: { kind: "volume", size: 240 },
  l: { kind: "volume", size: 1000 },
  g: { kind: "weight", size: 1 },
  oz: { kind: "weight", size: 28.35 },
  lb: { kind: "weight", size: 453.6 },
  kg: { kind: "weight", size: 1000 },
};

const round = (n: number) => Math.round(n * 100) / 100;

/** "3 carrots", "3 pc" and "3 unit" are the same count. */
function countUnit(unit: string | null): string {
  const normalized = normalizeUnit(unit ?? "");
  return normalized === "pc" || normalized === "unit" ? "" : normalized;
}

/** One amount for several; units that don't convert are listed side by side. */
export function addUp(amounts: ListAmount[]): ListAmount {
  const known = amounts
    .filter((a) => a.quantity > 0)
    .map((a) => ({ quantity: a.quantity, unit: countUnit(a.unit) }));
  if (known.length === 0) return { quantity: 0, unit: "" };

  // One total per kind of unit, in the unit of its largest amount.
  const totals = new Map<string, { quantity: number; unit: string; largest: number }>();
  for (const { quantity, unit } of known) {
    const convertible = CONVERTIBLE[unit];
    const size = convertible?.size ?? 1;
    const key = convertible?.kind ?? unit;
    const total = totals.get(key);
    if (!total) {
      totals.set(key, { quantity, unit, largest: quantity * size });
      continue;
    }
    const base = total.quantity * (CONVERTIBLE[total.unit]?.size ?? 1) + quantity * size;
    if (quantity * size > total.largest) {
      total.unit = unit;
      total.largest = quantity * size;
    }
    total.quantity = base / (CONVERTIBLE[total.unit]?.size ?? 1);
  }

  const parts = Array.from(totals.values(), (t) => ({ quantity: round(t.quantity), unit: t.unit }));
  if (parts.length === 1) return parts[0];
  return { quantity: -1, unit: parts.map(formatAmount).join(" + ") };
}

/** What to buy for these recipes, by ingredient id. */
export function listAmounts(
  recipes: Array<{ ingredients: RecipeAmount[] }>,
): Map<number, ListAmount> {
  const byIngredient = new Map<number, ListAmount[]>();
  for (const { ingredientId, quantity, unit } of recipes.flatMap((r) => r.ingredients)) {
    const amounts = byIngredient.get(ingredientId) ?? [];
    amounts.push({ quantity: quantity ?? 0, unit: unit ?? "" });
    byIngredient.set(ingredientId, amounts);
  }
  return new Map(Array.from(byIngredient, ([id, amounts]) => [id, addUp(amounts)]));
}

const PLURALS: Record<string, string> = {
  leaf: "leaves",
  inch: "inches",
  bunch: "bunches",
  pinch: "pinches",
};
const ABBREVIATED = new Set([...Object.keys(CONVERTIBLE).filter((u) => u !== "cup"), "cm"]);

/** "3 cloves", "500 g", "2", or "" when the recipe gives no amount. */
export function formatAmount({ quantity, unit }: ListAmount): string {
  if (quantity === -1) return unit;
  if (quantity <= 0) return "";
  const name = countUnit(unit);
  if (!name) return String(round(quantity));
  const plural = quantity > 1 && !ABBREVIATED.has(name) && !name.endsWith("s");
  return `${round(quantity)} ${plural ? (PLURALS[name] ?? `${name}s`) : name}`;
}
