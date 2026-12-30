import type { Prisma, PrismaClient } from "@prisma/client";
import { listAmounts } from "./ingredients";

export interface ListChange {
  /** Recipes to put on the list; the caller has checked who owns them. */
  add?: number[];
  remove?: number[];
}

/**
 * Change a list's recipes and bring its ingredients in line with them: rows no
 * recipe needs go, amounts are totals over all recipes, and something already
 * ticked is unticked when a newly added recipe needs more of it.
 */
export async function updateList(
  prisma: PrismaClient,
  listId: number,
  change: ListChange = {},
): Promise<void> {
  await prisma.$transaction((tx) => updateListIn(tx, listId, change), {
    // Changes to the same list queue up behind each other.
    maxWait: 10_000,
    timeout: 15_000,
  });
}

/** `updateList` inside a transaction the caller already has. */
export async function updateListIn(
  tx: Prisma.TransactionClient,
  listId: number,
  { add = [], remove = [] }: ListChange = {},
): Promise<void> {
  // One change to a list at a time: two recipes marked done together must not
  // each work from a list that still has the other.
  await tx.$queryRaw`SELECT id FROM "SavedList" WHERE id = ${listId} FOR UPDATE`;

  const before = await tx.savedList.findUniqueOrThrow({
    where: { id: listId },
    select: { recipes: { select: { id: true } } },
  });
  const listed = new Set(before.recipes.map((r) => r.id));
  const added = new Set(add.filter((id) => !listed.has(id)));

  const list = await tx.savedList.update({
    where: { id: listId },
    data: {
      recipes: {
        connect: add.map((id) => ({ id })),
        disconnect: remove.map((id) => ({ id })),
      },
    },
    select: {
      recipes: {
        select: {
          id: true,
          ingredients: {
            select: {
              ingredientId: true,
              quantity: true,
              unit: true,
              ingredient: { select: { category: true } },
            },
          },
        },
      },
      ingredients: true,
    },
  });

  const needed = listAmounts(list.recipes);
  const neededAgain = new Set(
    list.recipes.filter((r) => added.has(r.id)).flatMap((r) => r.ingredients.map((i) => i.ingredientId)),
  );
  const categories = new Map(
    list.recipes.flatMap((r) => r.ingredients.map((i) => [i.ingredientId, i.ingredient.category])),
  );
  const saved = new Map(list.ingredients.map((row) => [row.ingredientId, row]));

  await tx.savedIngredient.deleteMany({
    where: { savedListId: listId, ingredientId: { notIn: Array.from(needed.keys()) } },
  });
  await tx.savedIngredient.createMany({
    data: Array.from(needed)
      .filter(([ingredientId]) => !saved.has(ingredientId))
      .map(([ingredientId, amount]) => ({
        savedListId: listId,
        ingredientId,
        ...amount,
        category: categories.get(ingredientId) || "groceries",
      })),
  });
  for (const [ingredientId, amount] of Array.from(needed)) {
    const row = saved.get(ingredientId);
    if (!row) continue;
    const checked = row.checked && !neededAgain.has(ingredientId);
    if (row.quantity === amount.quantity && row.unit === amount.unit && row.checked === checked) {
      continue;
    }
    await tx.savedIngredient.update({ where: { id: row.id }, data: { ...amount, checked } });
  }
}

/** Bring every list with this recipe in line, after its ingredients changed. */
export async function updateListsWith(prisma: PrismaClient, recipeId: number): Promise<void> {
  const lists = await prisma.savedList.findMany({
    where: { recipes: { some: { id: recipeId } } },
    select: { id: true },
  });
  for (const { id } of lists) await updateList(prisma, id);
}
