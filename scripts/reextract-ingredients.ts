/**
 * Re-extract a user's recipe ingredients with lib/import (structured page
 * data first, Claude fallback only when ANTHROPIC_API_KEY is set).
 *
 *   npm run ingredients:reextract -- --user 1            # dry run: print the changes
 *   npm run ingredients:reextract -- --user 1 --apply    # write them
 *
 * Never wipes a recipe: pages that can't be read, unstructured pages without
 * an API key, and empty results all keep their current ingredients.
 * Shopping lists are not modified.
 */
import { PrismaClient } from "@prisma/client";
import { extractRecipeIngredients } from "../lib/import/extract";
import type { ExtractedIngredient } from "../lib/import/normalize";
import { syncIngredientSeasons } from "../lib/seasons/link";

const prisma = new PrismaClient();
const args = process.argv.slice(2);
const apply = args.includes("--apply");
const userId = Number(args[args.indexOf("--user") + 1]);
const allowClaude = Boolean(process.env.ANTHROPIC_API_KEY);
const DELAY_MS = 800; // be polite to recipe sites

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function save(recipeId: number, ingredients: ExtractedIngredient[]) {
  const ids: number[] = [];
  for (const ing of ingredients) {
    const ingredient = await prisma.ingredient.upsert({
      where: { name: ing.name },
      create: { name: ing.name },
      update: {},
    });
    await syncIngredientSeasons(prisma, ingredient);
    ids.push(ingredient.id);
    await prisma.recipeIngredient.upsert({
      where: { recipeId_ingredientId: { recipeId, ingredientId: ingredient.id } },
      create: { recipeId, ingredientId: ingredient.id, quantity: ing.quantity, unit: ing.unit },
      update: { quantity: ing.quantity, unit: ing.unit },
    });
  }
  await prisma.recipeIngredient.deleteMany({ where: { recipeId, ingredientId: { notIn: ids } } });
}

async function main() {
  if (!Number.isInteger(userId)) throw new Error("Pass --user <id>");

  const recipes = await prisma.recipe.findMany({
    where: { userId },
    select: {
      id: true,
      title: true,
      url: true,
      originUrl: true,
      ingredients: { select: { ingredient: { select: { name: true } } } },
      savedLists: { select: { id: true } },
    },
    orderBy: { id: "asc" },
  });

  const tally: Record<string, number> = {};
  const listed: string[] = [];
  for (const recipe of recipes) {
    const result = await extractRecipeIngredients(recipe, { allowClaude });
    await sleep(DELAY_MS);
    const label = `#${recipe.id} ${(recipe.title ?? recipe.url).slice(0, 50)}`;

    let outcome: string;
    if (result.source === "none") {
      outcome = result.pageUrl
        ? "kept: no structured data (no API key for Claude)"
        : "kept: page unreadable";
    } else if (result.ingredients.length === 0) {
      outcome = "kept: nothing extracted";
    } else {
      const before = new Set(recipe.ingredients.map((i) => i.ingredient.name));
      const after = new Set(result.ingredients.map((i) => i.name));
      const removed = Array.from(before).filter((n) => !after.has(n));
      const added = Array.from(after).filter((n) => !before.has(n));
      outcome =
        removed.length || added.length
          ? `updated (${result.source})`
          : `unchanged (${result.source})`;
      if (removed.length || added.length) {
        console.log(
          `${label}\n    - ${removed.join(", ") || "∅"}\n    + ${added.join(", ") || "∅"}`,
        );
        if (recipe.savedLists.length > 0) {
          listed.push(
            `${label} (lists ${recipe.savedLists.map((l) => l.id).join(", ")}): ${removed.join(", ") || "∅"}`,
          );
        }
      }
      if (apply) await save(recipe.id, result.ingredients);
    }
    tally[outcome] = (tally[outcome] ?? 0) + 1;
    if (outcome.startsWith("kept")) console.log(`${label}: ${outcome}`);
  }

  console.log(`\n${apply ? "Applied" : "Dry run"} — ${recipes.length} recipes:`);
  Object.entries(tally).forEach(([k, n]) => console.log(`  ${String(n).padStart(3)}  ${k}`));
  if (listed.length) {
    console.log(
      "\nIn saved lists (removing these recipes from a list would leave their old names behind):",
    );
    listed.forEach((l) => console.log(`  ${l}`));
  }
  if (!apply) console.log("\nRe-run with --apply to write.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
