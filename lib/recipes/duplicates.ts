import type { PrismaClient } from "@prisma/client";

/**
 * The same recipe often gets saved twice: once from the article URL and once
 * from its print view ("/wprm_print/…"), which records the article as
 * `originUrl`. Both point at the same source page, so that's the identity.
 */
export function sourceKey(recipe: { url: string; originUrl: string | null }): string {
  const raw = recipe.originUrl || recipe.url;
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    const path = u.pathname.replace(/\/+$/, "").toLowerCase();
    return `${host}${path}`;
  } catch {
    return raw.trim().toLowerCase().replace(/\/+$/, "");
  }
}

export interface DuplicateCandidate {
  id: number;
  url: string;
  originUrl: string | null;
  starred: boolean;
  savedListCount: number;
  historyCount: number;
}

export interface DuplicateMerge {
  keepId: number;
  removeIds: number[];
}

/**
 * Group recipes by source page and pick which copy to keep: starred first,
 * then the one in more saved lists, then the one with planner history, then
 * the oldest.
 */
export function planDuplicateMerges(recipes: DuplicateCandidate[]): DuplicateMerge[] {
  const groups = new Map<string, DuplicateCandidate[]>();
  for (const recipe of recipes) {
    const key = sourceKey(recipe);
    groups.set(key, [...(groups.get(key) ?? []), recipe]);
  }

  const merges: DuplicateMerge[] = [];
  groups.forEach((group) => {
    if (group.length < 2) return;
    const [keep, ...remove] = [...group].sort(
      (a, b) =>
        Number(b.starred) - Number(a.starred) ||
        b.savedListCount - a.savedListCount ||
        b.historyCount - a.historyCount ||
        a.id - b.id,
    );
    merges.push({ keepId: keep.id, removeIds: remove.map((r) => r.id) });
  });
  return merges;
}

/** Load a user's recipes in the shape `planDuplicateMerges` needs. */
export async function loadDuplicateCandidates(
  prisma: PrismaClient,
  userId: number,
): Promise<DuplicateCandidate[]> {
  const recipes = await prisma.recipe.findMany({
    where: { userId },
    select: {
      id: true,
      url: true,
      originUrl: true,
      starred: true,
      _count: { select: { savedLists: true, weeklyPlanHistory: true } },
    },
  });
  return recipes.map((r) => ({
    id: r.id,
    url: r.url,
    originUrl: r.originUrl,
    starred: r.starred,
    savedListCount: r._count.savedLists,
    historyCount: r._count.weeklyPlanHistory,
  }));
}

/**
 * Fold the removed copies into the kept one, in one transaction: saved-list
 * memberships and planner history move over, then the copies are deleted.
 * Every query is scoped to `userId`.
 */
export async function applyDuplicateMerge(
  prisma: PrismaClient,
  userId: number,
  { keepId, removeIds }: DuplicateMerge,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const owned = await tx.recipe.count({
      where: { userId, id: { in: [keepId, ...removeIds] } },
    });
    if (owned !== removeIds.length + 1) throw new Error("Recipes not found for this user");

    const lists = await tx.savedList.findMany({
      where: { userId, recipes: { some: { id: { in: removeIds } } } },
      select: { id: true },
    });
    for (const list of lists) {
      await tx.savedList.update({
        where: { id: list.id },
        data: {
          recipes: {
            connect: { id: keepId },
            disconnect: removeIds.map((id) => ({ id })),
          },
        },
      });
    }

    await tx.weeklyPlanHistory.updateMany({
      where: { userId, recipeId: { in: removeIds } },
      data: { recipeId: keepId },
    });
    await tx.recipeIngredient.deleteMany({ where: { recipeId: { in: removeIds } } });
    await tx.recipe.deleteMany({ where: { userId, id: { in: removeIds } } });
  });
}
