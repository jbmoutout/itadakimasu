import type { PrismaClient } from "@prisma/client";
import { syncIngredientSeasons } from "../seasons/link";
import type { ExtractedIngredient } from "./normalize";

/** Replace a recipe's ingredients with `ingredients`, linking new ones to their seasons. */
export async function saveRecipeIngredients(
  prisma: PrismaClient,
  recipeId: number,
  ingredients: ExtractedIngredient[],
): Promise<void> {
  const ids: number[] = [];
  for (const { name, quantity, unit } of ingredients) {
    const ingredient = await prisma.ingredient.upsert({
      where: { name },
      create: { name },
      update: {},
    });
    await syncIngredientSeasons(prisma, ingredient);
    ids.push(ingredient.id);
    await prisma.recipeIngredient.upsert({
      where: { recipeId_ingredientId: { recipeId, ingredientId: ingredient.id } },
      create: { recipeId, ingredientId: ingredient.id, quantity, unit },
      update: { quantity, unit },
    });
  }
  await prisma.recipeIngredient.deleteMany({ where: { recipeId, ingredientId: { notIn: ids } } });
}
