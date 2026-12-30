import { EXCLUDED_INGREDIENTS } from "../ingredients";
import { addUp } from "../lists/ingredients";
import { extractWithClaude, ingredientSection } from "./claude";
import { FetchedPage, fetchRecipePage } from "./fetch";
import { cleanIngredientName, ExtractedIngredient, normalizeRawIngredient } from "./normalize";
import { parseStructuredIngredients, StructuredSource } from "./structured";

export interface ExtractionResult {
  ingredients: ExtractedIngredient[];
  /** Where the list came from; "none" if the page couldn't be read. */
  source: StructuredSource | "claude" | "none";
  /** The page actually read (the article, for a blocked print view). */
  pageUrl: string | null;
}

const MULTI_WORD_EXCLUSIONS = Array.from(EXCLUDED_INGREDIENTS).filter((t) => t.includes(" "));

/**
 * Pantry basics we don't track (salt, water, soy sauce…). Also catches
 * branded or qualified forms of multi-word ones ("diamond crystal kosher
 * salt", "ground black pepper") without "pepper" swallowing "bell pepper".
 */
export function isExcludedIngredient(name: string): boolean {
  return (
    EXCLUDED_INGREDIENTS.has(name) || MULTI_WORD_EXCLUSIONS.some((t) => name.endsWith(` ${t}`))
  );
}

/**
 * Drop empty and excluded names, and merge repeats (soy sauce in both the
 * noodles and the sauce): the DB keeps one row per ingredient per recipe.
 * Amounts add up when their units allow it; otherwise the first one wins.
 */
export function finalizeIngredients(list: ExtractedIngredient[]): ExtractedIngredient[] {
  const byName = new Map<string, ExtractedIngredient>();
  for (const item of list) {
    if (!item.name || isExcludedIngredient(item.name)) continue;
    const existing = byName.get(item.name);
    if (!existing) {
      byName.set(item.name, { ...item });
    } else {
      const total = addUp(
        [existing, item].map((i) => ({ quantity: i.quantity ?? 0, unit: i.unit ?? "" })),
      );
      if (total.quantity > 0) {
        existing.quantity = total.quantity;
        existing.unit = total.unit || null;
      }
    }
  }
  return Array.from(byName.values());
}

/** Fetch a saved recipe's page and extract its ingredients. */
export async function extractRecipeIngredients(
  recipe: { url: string; originUrl?: string | null },
  options: { allowClaude?: boolean } = {},
): Promise<ExtractionResult> {
  const page = await fetchRecipePage(recipe);
  if (!page) return { ingredients: [], source: "none", pageUrl: null };
  return extractFromPage(page, options);
}

/**
 * Ingredients from a page: its structured data when present (no API call),
 * Claude on the ingredient section otherwise.
 */
export async function extractFromPage(
  page: FetchedPage,
  { allowClaude = true }: { allowClaude?: boolean } = {},
): Promise<ExtractionResult> {
  const structured = parseStructuredIngredients(page.html);
  if (structured) {
    return {
      ingredients: finalizeIngredients(structured.ingredients.map(normalizeRawIngredient)),
      source: structured.source,
      pageUrl: page.url,
    };
  }

  if (!allowClaude) return { ingredients: [], source: "none", pageUrl: page.url };
  const fromClaude = await extractWithClaude(ingredientSection(page.html));
  return {
    ingredients: finalizeIngredients(
      fromClaude.map((i) => ({ ...i, name: cleanIngredientName(i.name) })),
    ),
    source: "claude",
    pageUrl: page.url,
  };
}
