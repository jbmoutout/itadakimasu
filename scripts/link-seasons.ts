/**
 * Sync every ingredient's IngredientSeason rows with lib/seasons/calendar.ts.
 *
 *   npm run seasons:link            # dry run: print what would change
 *   npm run seasons:link -- --apply # write the changes
 *
 * Also lists ingredients used in recipes that the calendar doesn't cover, so
 * new produce can be added to the calendar (or to its year-round section).
 */
import { PrismaClient } from "@prisma/client";
import { syncIngredientSeasons } from "../lib/seasons/link";
import { matchIngredient } from "../lib/seasons/match";

const prisma = new PrismaClient();
const apply = process.argv.includes("--apply");

const fmt = (months: number[]) => (months.length ? months.join(",") : "—");

async function main() {
  const ingredients = await prisma.ingredient.findMany({
    select: {
      id: true,
      name: true,
      englishName: true,
      _count: { select: { recipes: true } },
    },
    orderBy: { name: "asc" },
  });

  const changes = [];
  for (const ingredient of ingredients) {
    const change = await syncIngredientSeasons(prisma, ingredient, {
      dryRun: !apply,
    });
    if (change) changes.push(change);
  }

  console.log(`${apply ? "Applied" : "Would apply"} ${changes.length} change(s):`);
  for (const c of changes) {
    console.log(`  ${c.name.padEnd(28)} ${fmt(c.before).padEnd(28)} → ${fmt(c.after)}`);
  }

  const uncovered = ingredients
    .filter((i) => i._count.recipes > 0 && !matchIngredient(i.englishName || i.name))
    .sort((a, b) => b._count.recipes - a._count.recipes);
  console.log(
    `\n${uncovered.length} ingredient(s) used in recipes but not in the calendar (treated as neutral):`
  );
  console.log(
    "  " + uncovered.map((i) => `${i.name} (${i._count.recipes})`).join(", ")
  );

  if (!apply) console.log("\nDry run. Re-run with --apply to write.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
