/**
 * Re-apply the import clean-up (lib/import) to ingredients already stored, so
 * a new naming rule reaches old recipes without fetching their pages again.
 *
 *   npm run ingredients:tidy -- --user 1            # dry run: print the changes
 *   npm run ingredients:tidy -- --user 1 --apply    # write them
 *
 * Shopping lists with a changed recipe are brought in line too.
 */
import { PrismaClient } from "@prisma/client";
import { normalizeUnit } from "../lib/ingredients";
import { finalizeIngredients } from "../lib/import/extract";
import { cleanIngredientName } from "../lib/import/normalize";
import { saveRecipeIngredients } from "../lib/import/save";

const prisma = new PrismaClient();
const args = process.argv.slice(2);
const apply = args.includes("--apply");
const userId = Number(args[args.indexOf("--user") + 1]);

const show = (i: { name: string; quantity: number | null; unit: string | null }) =>
  [i.name, i.quantity || "", i.unit ?? ""].join(" ").trim();

async function main() {
  if (!args.includes("--user") || !Number.isInteger(userId)) throw new Error("Pass --user <id>");

  const recipes = await prisma.recipe.findMany({
    where: { userId },
    select: {
      id: true,
      title: true,
      ingredients: {
        select: { quantity: true, unit: true, ingredient: { select: { name: true } } },
        orderBy: { id: "asc" },
      },
    },
    orderBy: { id: "asc" },
  });

  const renamed = new Map<string, number>();
  let changed = 0;
  for (const recipe of recipes) {
    const before = recipe.ingredients.map((i) => ({
      name: i.ingredient.name,
      quantity: i.quantity,
      unit: i.unit,
    }));
    const after = finalizeIngredients(
      before.map((i) => ({
        name: cleanIngredientName(i.name),
        quantity: i.quantity || null,
        unit: i.unit ? normalizeUnit(i.unit) : null,
      })),
    );
    for (const { name } of before) {
      const to = cleanIngredientName(name);
      if (to !== name) {
        const key = `${name} → ${to || "∅"}`;
        renamed.set(key, (renamed.get(key) ?? 0) + 1);
      }
    }

    const was = before.map(show);
    const is = after.map(show);
    if (JSON.stringify(before) === JSON.stringify(after)) continue;
    changed++;
    const gone = was.filter((x) => !is.includes(x));
    const added = is.filter((x) => !was.includes(x));
    if (gone.length || added.length) {
      console.log(`#${recipe.id} ${recipe.title ?? ""}\n    - ${gone.join(", ") || "∅"}\n    + ${added.join(", ") || "∅"}`);
    }
    if (after.length === 0) {
      console.log("    kept as is: nothing would be left");
      continue;
    }
    if (apply) await saveRecipeIngredients(prisma, recipe.id, after);
  }

  console.log("\nRenamed:");
  Array.from(renamed).sort().forEach(([k, n]) => console.log(`  ${k} (${n})`));
  console.log(`\n${apply ? "Applied" : "Dry run"}: ${changed} of ${recipes.length} recipes change.`);
  if (!apply) console.log("Re-run with --apply to write.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
