import type { PrismaClient } from "@prisma/client";
import { updateListsWith } from "../lists/sync";
import { syncIngredientSeasons } from "../seasons/link";
import type { ExtractedIngredient } from "./normalize";

/**
 * Replace a recipe's ingredients with `ingredients`, linking new ones to their
 * seasons. All or nothing: a recipe with some ingredients counts as imported,
 * so an interrupted save must not leave a partial list. Shopping lists with the
 * recipe follow, or they'd keep names the recipe no longer has.
 */
export async function saveRecipeIngredients(
  prisma: PrismaClient,
  recipeId: number,
  ingredients: ExtractedIngredient[],
): Promise<void> {
  const names = ingredients.map((i) => i.name);
  const find = () =>
    prisma.ingredient.findMany({ where: { name: { in: names } }, select: { id: true, name: true } });

  let known = await find();
  const isKnown = new Set(known.map((i) => i.name));
  const missing = names.filter((name) => !isKnown.has(name));
  if (missing.length > 0) {
    await prisma.ingredient.createMany({
      data: missing.map((name) => ({ name })),
      skipDuplicates: true,
    });
    known = await find();
    // Known ones were linked when they were created, or by `npm run seasons:link`.
    for (const ingredient of known.filter((i) => !isKnown.has(i.name))) {
      await syncIngredientSeasons(prisma, ingredient);
    }
  }

  const ids = new Map(known.map((i) => [i.name, i.id]));
  const rows = ingredients.map(({ name, quantity, unit }) => ({
    ingredientId: ids.get(name)!,
    quantity,
    unit,
  }));
  await prisma.$transaction([
    prisma.recipeIngredient.deleteMany({ where: { recipeId } }),
    prisma.recipeIngredient.createMany({ data: rows.map((row) => ({ recipeId, ...row })) }),
  ]);
  await updateListsWith(prisma, recipeId);
}
