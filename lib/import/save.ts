import type { PrismaClient } from "@prisma/client";
import { LIST_TRANSACTION, updateListsWithIn } from "../lists/sync";
import { syncIngredientSeasons } from "../seasons/link";
import { seasonMonthsFor } from "../seasons/match";
import type { ExtractedIngredient } from "./normalize";

/**
 * Replace a recipe's ingredients with `ingredients`, linking new ones to their
 * seasons. All or nothing: a recipe with some ingredients counts as imported,
 * so an interrupted save must not leave a partial list. Shopping lists with the
 * recipe follow in the same step, or they'd keep names the recipe no longer has.
 */
export async function saveRecipeIngredients(
  prisma: PrismaClient,
  recipeId: number,
  ingredients: ExtractedIngredient[],
): Promise<void> {
  const names = ingredients.map((i) => i.name);
  await prisma.ingredient.createMany({
    data: names.map((name) => ({ name })),
    skipDuplicates: true,
  });
  const known = await prisma.ingredient.findMany({
    where: { name: { in: names } },
    select: { id: true, name: true, englishName: true, seasons: { select: { month: true }, take: 1 } },
  });
  // New ones, and any left unlinked by an interrupted save.
  for (const { seasons, ...ingredient } of known) {
    if (seasons.length === 0 && seasonMonthsFor(ingredient.englishName || ingredient.name).length > 0) {
      await syncIngredientSeasons(prisma, ingredient);
    }
  }

  const ids = new Map(known.map((i) => [i.name, i.id]));
  const rows = ingredients.map(({ name, quantity, unit }) => ({
    recipeId,
    ingredientId: ids.get(name)!,
    quantity,
    unit,
  }));
  await prisma.$transaction(async (tx) => {
    await tx.recipeIngredient.deleteMany({ where: { recipeId } });
    await tx.recipeIngredient.createMany({ data: rows });
    await updateListsWithIn(tx, recipeId);
  }, LIST_TRANSACTION);
}
