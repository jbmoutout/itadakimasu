import { describe, expect, it } from "vitest";
import { isFishMeal, isMeatMeal, recipeHealthScore, weekBalanceAdjustment } from "./health";
import { vegetablesOf } from "./features";
import { buildPlan, PlanCandidate } from "./plan";
import { WEEKLY_PLANNER_WEIGHTS as W } from "../weekly-planner-weights";

describe("vegetablesOf", () => {
  it("counts vegetables, not aromatics, herbs, fruit or potato", () => {
    // Real ingredient lists from the library.
    expect(vegetablesOf(["onion", "carrot", "potato", "ginger", "garlic", "apple"])).toEqual(
      new Set(["onion", "carrot"])
    );
    expect(vegetablesOf(["green onion", "mitsuba", "lemon"])).toEqual(new Set());
  });

  it("dedupes synonyms but keeps distinct mushrooms apart", () => {
    expect(vegetablesOf(["napa cabbage", "chinese cabbage"])).toEqual(new Set(["napa cabbage"]));
    expect(vegetablesOf(["shiitake mushroom", "shimeji mushroom"]).size).toBe(2);
  });
});

describe("recipeHealthScore", () => {
  const score = (vegetableCount: number, dishTypes: string[] = []) =>
    recipeHealthScore({ vegetableCount, proteins: new Set(), dishTypes: new Set(dishTypes) });

  it("rewards vegetables up to the cap", () => {
    expect(score(2)).toBe(2 * W.vegetableBonus);
    expect(score(10)).toBe(W.vegetableMaxCounted * W.vegetableBonus);
  });

  it("penalises no vegetables and deep-frying", () => {
    expect(score(0)).toBe(W.noVegetablePenalty);
    expect(score(1, ["deep-fried"])).toBe(W.vegetableBonus + W.deepFriedPenalty);
  });
});

describe("weekBalanceAdjustment", () => {
  const meal = (...proteins: string[]) => ({ proteins: new Set(proteins) });

  it("classifies meals", () => {
    expect(isMeatMeal(meal("pork"))).toBe(true);
    expect(isMeatMeal(meal("tofu"))).toBe(false);
    expect(isFishMeal(meal("seafood"))).toBe(true);
  });

  it("lets the first meat meals through and penalises the next", () => {
    const meatMeals = Array.from({ length: W.meatMealsPerWeek }, () => meal("chicken"));
    expect(weekBalanceAdjustment(meal("beef"), meatMeals.slice(1))).toBe(0);
    expect(weekBalanceAdjustment(meal("beef"), meatMeals)).toBe(W.extraMeatMealPenalty);
    expect(weekBalanceAdjustment(meal("tofu"), meatMeals)).toBe(0);
  });

  it("rewards only the first fish meal", () => {
    expect(weekBalanceAdjustment(meal("fish"), [meal("pork")])).toBe(W.firstFishBonus);
    expect(weekBalanceAdjustment(meal("fish"), [meal("seafood")])).toBe(0);
  });
});

describe("buildPlan with a meat-heavy library", () => {
  const recipe = (id: number, score: number, proteins: string[]): PlanCandidate => ({
    id,
    score,
    reuse: new Map(),
    proteins: new Set(proteins),
    dishTypes: new Set(),
  });

  it("caps meat meals when decent alternatives exist", () => {
    const pool = [
      recipe(1, 50, ["chicken"]),
      recipe(2, 49, ["pork"]),
      recipe(3, 48, ["beef"]),
      recipe(4, 47, ["meat"]),
      recipe(5, 38, ["tofu"]),
      recipe(6, 36, ["fish"]),
    ];
    const plan = buildPlan(pool, 4, { random: () => 0 });
    expect(plan.filter(isMeatMeal)).toHaveLength(W.meatMealsPerWeek);
    expect(plan.map((r) => r.id)).toEqual(expect.arrayContaining([5, 6]));
  });
});
