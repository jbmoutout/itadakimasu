import type { PrismaClient } from "@prisma/client";
import { calculateRecipeWeights, getRecipeHistory } from "../weekly-plan-history";
import {
  dishTypesOf,
  isMainDish,
  isPlannable,
  isSideDish,
  proteinsOf,
  reuseKey,
  titleKey,
  vegetableMap,
} from "./features";
import { recipeHealthScore } from "./health";
import { PlanCandidate, sharedIngredients } from "./plan";
import { pairSides } from "./sides";
import { ingredientSeason, seasonScore, summarizeSeason, SeasonSummary } from "./score";

export interface PlannerRecipe extends PlanCandidate {
  recipe: {
    id: number;
    title: string | null;
    description: string | null;
    image: string | null;
    url: string;
    starred: boolean;
  };
  ingredients: Array<{ name: string; englishName: string | null; months: number[] }>;
  season: SeasonSummary;
  historyReason: string;
  vegetables: Map<string, string>;
  /** Score as a side: history + season (vegetables are scored per pairing). */
  sideScore: number;
}

export interface SideSuggestion {
  side: PlannerRecipe;
  reason: string;
}

function dedupeByTitle(candidates: PlannerRecipe[]): PlannerRecipe[] {
  const byTitle = new Map<string, PlannerRecipe>();
  for (const candidate of candidates) {
    const key = titleKey(candidate.recipe.title ?? "");
    const existing = byTitle.get(key);
    if (!existing || candidate.score > existing.score) byTitle.set(key, candidate);
  }
  return Array.from(byTitle.values());
}

/**
 * Load a user's recipes as planner candidates for `month`.
 * `byId` has every recipe (to resolve a plan's kept ids); `pool` is what new
 * picks may come from: main dishes only (no sides, sauces or how-tos), one
 * per duplicated title. `sides` are the side dishes, deduped the same way.
 */
export async function loadPlannerRecipes(
  prisma: PrismaClient,
  userId: number,
  month: number
): Promise<{ byId: Map<number, PlannerRecipe>; pool: PlannerRecipe[]; sides: PlannerRecipe[] }> {
  const recipes = await prisma.recipe.findMany({
    where: { userId },
    select: {
      id: true,
      title: true,
      description: true,
      image: true,
      url: true,
      starred: true,
      ingredients: {
        select: {
          ingredient: {
            select: { name: true, englishName: true, seasons: { select: { month: true } } },
          },
        },
      },
    },
  });

  const history = await getRecipeHistory(userId);
  const weights = new Map(
    calculateRecipeWeights(
      recipes.map((r) => r.id),
      history,
      new Set(recipes.filter((r) => r.starred).map((r) => r.id))
    ).map((w) => [w.recipeId, w])
  );

  const all: PlannerRecipe[] = recipes.map(({ ingredients: rows, ...recipe }) => {
    const ingredients = rows.map(({ ingredient }) => ({
      name: ingredient.name,
      englishName: ingredient.englishName,
      months: ingredient.seasons.map((s) => s.month),
    }));
    const names = ingredients.map((i) => i.englishName || i.name);
    const reuse = new Map<string, string>();
    ingredients.forEach((i, idx) => {
      const key = reuseKey(names[idx]);
      if (key && !reuse.has(key)) reuse.set(key, i.name);
    });
    const season = summarizeSeason(ingredients, month);
    const weight = weights.get(recipe.id);
    const proteins = proteinsOf(names);
    const dishTypes = dishTypesOf(recipe.title ?? "");
    const vegetables = vegetableMap(names);
    const health = recipeHealthScore({
      vegetableCount: vegetables.size,
      proteins,
      dishTypes,
    });

    return {
      id: recipe.id,
      recipe,
      ingredients,
      season,
      historyReason: weight?.reason ?? "",
      score: (weight?.weight ?? 0) + seasonScore(season) + health,
      reuse,
      proteins,
      dishTypes,
      vegetables,
      sideScore: (weight?.weight ?? 0) + seasonScore(season),
    };
  });

  const plannable = all.filter((c) => isPlannable(c.recipe.title, c.ingredients.length));
  const isMain = (c: PlannerRecipe) => isMainDish(c.recipe.title!, c.proteins, c.dishTypes);
  const isSide = (c: PlannerRecipe) => isSideDish(c.recipe.title!, c.proteins, c.dishTypes);

  return {
    byId: new Map(all.map((c) => [c.id, c])),
    pool: dedupeByTitle(plannable.filter(isMain)),
    sides: dedupeByTitle(plannable.filter(isSide)),
  };
}

/** One optional side per main (see lib/planner/sides.ts). */
export function suggestSides(
  plan: PlannerRecipe[],
  sides: PlannerRecipe[]
): Map<number, SideSuggestion> {
  const byId = new Map(sides.map((s) => [s.id, s]));
  const pairs = pairSides(
    plan,
    sides.map((s) => ({ ...s, score: s.sideScore, inSeason: s.season.inSeason }))
  );
  const result = new Map<number, SideSuggestion>();
  pairs.forEach(({ sideId, reason }, mainId) => {
    result.set(mainId, { side: byId.get(sideId)!, reason });
  });
  return result;
}

/**
 * API shape for a plan, including what each recipe shares with the others
 * and its optional side.
 */
export function formatPlan(
  plan: PlannerRecipe[],
  month: number,
  sides: Map<number, SideSuggestion> = new Map()
) {
  const shares = sharedIngredients(plan);
  const titleOf = new Map(plan.map((p) => [p.id, p.recipe.title || "Untitled Recipe"]));

  return plan.map(({ recipe, ingredients, season, historyReason }) => ({
    id: recipe.id,
    title: recipe.title || "Untitled Recipe",
    description: recipe.description || "",
    image: recipe.image,
    url: recipe.url,
    starred: recipe.starred,
    ingredients: ingredients.map((ingredient) => {
      const status = ingredientSeason(ingredient, month);
      return {
        name: ingredient.name,
        englishName: ingredient.englishName,
        season: status,
        isSeasonal: status === "in",
      };
    }),
    inSeason: season.inSeason,
    outOfSeason: season.outOfSeason,
    shares: (shares.get(recipe.id) ?? []).map((s) => ({
      name: s.name,
      with: s.withIds.map((id) => titleOf.get(id)!),
    })),
    side: sideOf(sides.get(recipe.id)),
    reasoning: describe(season, recipe.starred, historyReason),
  }));
}

function sideOf(suggestion: SideSuggestion | undefined) {
  if (!suggestion) return null;
  const { side, reason } = suggestion;
  return {
    id: side.id,
    title: side.recipe.title || "Untitled Recipe",
    url: side.recipe.url,
    image: side.recipe.image,
    reason,
  };
}

export type PlannedRecipe = ReturnType<typeof formatPlan>[number];

function describe(season: SeasonSummary, starred: boolean, historyReason: string): string {
  const reasons: string[] = [];
  if (season.inSeason.length > 0) reasons.push(`In season: ${season.inSeason.join(", ")}`);
  if (season.outOfSeason.length > 0) reasons.push(`Out of season: ${season.outOfSeason.join(", ")}`);
  if (starred) reasons.push("Starred");
  if (historyReason.startsWith("Never used")) reasons.push("Not suggested recently");
  return reasons.join(" · ");
}
