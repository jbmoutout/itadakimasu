import type { PrismaClient } from "@prisma/client";
import { seasonMonthsFor } from "./match";

export interface SeasonSync {
  ingredientId: number;
  name: string;
  before: number[];
  after: number[];
}

/**
 * Make an ingredient's IngredientSeason rows match the calendar. Idempotent;
 * returns the change (or null if already in sync). With `dryRun`, computes
 * the change without writing.
 */
export async function syncIngredientSeasons(
  prisma: PrismaClient,
  ingredient: { id: number; name: string; englishName?: string | null },
  { dryRun = false }: { dryRun?: boolean } = {}
): Promise<SeasonSync | null> {
  const after = seasonMonthsFor(ingredient.englishName || ingredient.name);
  const existing = await prisma.ingredientSeason.findMany({
    where: { ingredientId: ingredient.id },
    select: { month: true },
  });
  const before = existing.map((s) => s.month).sort((a, b) => a - b);

  if (before.join(",") === after.join(",")) return null;

  if (!dryRun) {
    await prisma.$transaction([
      prisma.ingredientSeason.deleteMany({
        where: { ingredientId: ingredient.id, month: { notIn: after } },
      }),
      prisma.ingredientSeason.createMany({
        data: after.map((month) => ({ ingredientId: ingredient.id, month })),
        skipDuplicates: true,
      }),
    ]);
  }

  return { ingredientId: ingredient.id, name: ingredient.name, before, after };
}
