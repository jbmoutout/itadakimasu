import { WEEKLY_PLANNER_WEIGHTS as W } from "../weekly-planner-weights";

/**
 * "Healthy mix" heuristics. Deliberately simple and explainable: vegetables
 * in each dish, not too much meat or frying across the week, some fish.
 */

const MEAT = new Set(["chicken", "pork", "beef", "meat"]);
const FISH = new Set(["fish", "seafood"]);

export interface HealthFeatures {
  vegetableCount: number;
  proteins: Set<string>;
  dishTypes: Set<string>;
}

export const isMeatMeal = (r: Pick<HealthFeatures, "proteins">) =>
  Array.from(r.proteins).some((p) => MEAT.has(p));

export const isFishMeal = (r: Pick<HealthFeatures, "proteins">) =>
  Array.from(r.proteins).some((p) => FISH.has(p));

/** Per-recipe part, added to its base score. */
export function recipeHealthScore(recipe: HealthFeatures): number {
  let score = Math.min(recipe.vegetableCount, W.vegetableMaxCounted) * W.vegetableBonus;
  if (recipe.vegetableCount === 0) score += W.noVegetablePenalty;
  if (recipe.dishTypes.has("deep-fried")) score += W.deepFriedPenalty;
  return score;
}

/**
 * Week-level part: judged against the recipes already in the plan, so the
 * third meat dish costs something but the first two don't.
 */
export function weekBalanceAdjustment(
  candidate: Pick<HealthFeatures, "proteins">,
  plan: Array<Pick<HealthFeatures, "proteins">>
): number {
  let adjustment = 0;
  if (isMeatMeal(candidate) && plan.filter(isMeatMeal).length >= W.meatMealsPerWeek) {
    adjustment += W.extraMeatMealPenalty;
  }
  if (isFishMeal(candidate) && !plan.some(isFishMeal)) {
    adjustment += W.firstFishBonus;
  }
  return adjustment;
}
