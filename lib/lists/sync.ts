import type { Prisma, PrismaClient } from "@prisma/client";
import { listAmounts } from "./ingredients";

export interface ListChange {
  /** Recipes to put on the list; the caller has checked who owns them. */
  add?: number[];
  remove?: number[];
  /** The added recipes are other copies of removed ones: nothing more to buy. */
  keepTicks?: boolean;
}

/** Changes to the same list queue up behind each other, so allow for a wait. */
export const LIST_TRANSACTION = { maxWait: 10_000, timeout: 15_000 };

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
  await prisma.$transaction((tx) => updateListIn(tx, listId, change), LIST_TRANSACTION);
}

/** `updateList` inside a transaction the caller already has. */
export async function updateListIn(
  tx: Prisma.TransactionClient,
  listId: number,
  { add = [], remove = [], keepTicks = false }: ListChange = {},
): Promise<void> {
  // One change to a list at a time: two recipes marked done together must not
  // each work from a list that still has the other.
  await tx.$queryRaw`SELECT id FROM "SavedList" WHERE id = ${listId} FOR UPDATE`;

  const before = await tx.savedList.findUniqueOrThrow({
    where: { id: listId },
    select: { recipes: { select: { id: true } } },
  });
  const listed = new Set(before.recipes.map((r) => r.id));
  const added = new Set(keepTicks ? [] : add.filter((id) => !listed.has(id)));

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
  // Ticks aren't written back from `saved`: one made in the meantime would be lost.
  await tx.savedIngredient.updateMany({
    where: { savedListId: listId, checked: true, ingredientId: { in: Array.from(neededAgain) } },
    data: { checked: false },
  });
  for (const [ingredientId, amount] of Array.from(needed)) {
    const row = saved.get(ingredientId);
    if (!row || (row.quantity === amount.quantity && row.unit === amount.unit)) continue;
    await tx.savedIngredient.update({ where: { id: row.id }, data: amount });
  }
}

/** Bring every list with this recipe in line, after its ingredients changed. */
export async function updateListsWithIn(
  tx: Prisma.TransactionClient,
  recipeId: number,
): Promise<void> {
  const lists = await tx.savedList.findMany({
    where: { recipes: { some: { id: recipeId } } },
    select: { id: true },
    orderBy: { id: "asc" }, // same locking order everywhere
  });
  for (const { id } of lists) await updateListIn(tx, id);
}
