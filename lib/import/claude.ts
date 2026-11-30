import type Anthropic from "@anthropic-ai/sdk";
import * as cheerio from "cheerio";
import anthropic, { CLAUDE_MODEL, responseText } from "../../app/lib/anthropic";
import type { ExtractedIngredient } from "./normalize";

/**
 * Fallback for pages with no structured ingredient data (e.g. Hiroko's
 * Recipes, where ingredients are plain run-together text).
 */

const MAX_SECTION_CHARS = 6000;

/**
 * Just the ingredient part of a page: from the first "Ingredients" to the
 * method/instructions heading. Falls back to the start of the page text.
 * Sending only this keeps the call small and fast (a full page body is
 * ~20x larger).
 */
export function ingredientSection(html: string): string {
  const $ = cheerio.load(html);
  $("script, style, nav, header, footer, aside, form, noscript").remove();
  const text = $("body").text().replace(/\s+/g, " ").trim();

  const start = text.search(/\bingredients\b/i);
  if (start < 0) return text.slice(0, MAX_SECTION_CHARS);
  const after = text.slice(start);
  const end = after.slice(12).search(/\b(method|instructions|directions|preparation|steps)\b/i);
  return after.slice(0, end >= 0 ? end + 12 : MAX_SECTION_CHARS).slice(0, MAX_SECTION_CHARS);
}

const PROMPT = `Extract every ingredient from this recipe text.

Return only a JSON array of objects with:
- "name": standardized English ingredient name, singular and lowercase, without preparation ("garlic", not "garlic, minced"; "pork belly", not "thinly sliced pork belly")
- "quantity": number (fractions as decimals) or null if unclear
- "unit": standardized unit ("g", "ml", "tbsp", "tsp", "cup", "piece", ...) or null

The text may have typos or run-together lines; use the most likely ingredient.

Recipe text:
`;

function isIngredient(value: unknown): value is ExtractedIngredient {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.name === "string" &&
    (v.quantity === null || typeof v.quantity === "number") &&
    (v.unit === null || typeof v.unit === "string")
  );
}

export async function extractWithClaude(sectionText: string): Promise<ExtractedIngredient[]> {
  // SDK 0.55 predates `output_config`; the API accepts it, the types don't.
  // Low effort keeps this extraction well inside the 30s function limit.
  const params = {
    model: CLAUDE_MODEL,
    max_tokens: 16000,
    output_config: { effort: "low" },
    messages: [{ role: "user", content: PROMPT + sectionText }],
  } as unknown as Anthropic.MessageCreateParamsNonStreaming;

  const response = await anthropic.messages.create(params);
  if ((response.stop_reason as string) === "refusal") return [];

  const json = responseText(response).match(/\[[\s\S]*\]/);
  if (!json) return [];
  try {
    const parsed: unknown = JSON.parse(json[0]);
    return Array.isArray(parsed) ? parsed.filter(isIngredient) : [];
  } catch {
    return [];
  }
}
