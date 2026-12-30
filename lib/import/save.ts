import type { PrismaClient } from "@prisma/client";
import { syncIngredientSeasons } from "../seasons/link";
import type { ExtractedIngredient } from "./normalize";

/**
 * Replace a recipe's ingredients with `ingredients`, linking new ones to their
 * seasons. All or nothing: a recipe with some ingredients counts as imported,
 * so an interrupted save must not leave a partial list.
 */
export async function saveRecipeIngredients(
  prisma: PrismaClient,
  recipeId: number,
  ingredients: ExtractedIngredient[],
): Promise<void> {
  const rows: Array<{ ingredientId: number; quantity: number | null; unit: string | null }> = [];
  for (const { name, quantity, unit } of ingredients) {
    const ingredient = await prisma.ingredient.upsert({
      where: { name },
      create: { name },
      update: {},
    });
    await syncIngredientSeasons(prisma, ingredient);
    rows.push({ ingredientId: ingredient.id, quantity, unit });
  }
  await prisma.$transaction([
    prisma.recipeIngredient.deleteMany({ where: { recipeId } }),
    prisma.recipeIngredient.createMany({ data: rows.map((row) => ({ recipeId, ...row })) }),
  ]);
}
