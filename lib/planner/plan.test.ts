import { describe, expect, it } from "vitest";
import { buildPlan, planAdjustment, sharedIngredients, PlanCandidate } from "./plan";
import { WEEKLY_PLANNER_WEIGHTS as W } from "../weekly-planner-weights";

const noJitter = () => 0;

function recipe(
  id: number,
  score: number,
  { reuse = [], proteins = [], dishTypes = [] }: { reuse?: string[]; proteins?: string[]; dishTypes?: string[] } = {}
): PlanCandidate {
  return {
    id,
    score,
    reuse: new Map(reuse.map((k) => [k, k])),
    proteins: new Set(proteins),
    dishTypes: new Set(dishTypes),
  };
}

describe("planAdjustment", () => {
  it("is zero for the first pick", () => {
    expect(planAdjustment(recipe(1, 0, { reuse: ["daikon"] }), [])).toBe(0);
  });

  it("rewards shared perishables, capped", () => {
    const plan = [recipe(1, 0, { reuse: ["daikon", "napa cabbage", "tofu", "leek"] })];
    expect(planAdjustment(recipe(2, 0, { reuse: ["daikon"] }), plan)).toBe(W.reuseBonus);
    expect(planAdjustment(recipe(2, 0, { reuse: ["daikon", "napa cabbage", "tofu", "leek"] }), plan)).toBe(
      W.reuseMaxCounted * W.reuseBonus
    );
  });

  it("penalises repeated proteins and dish types", () => {
    const plan = [recipe(1, 0, { proteins: ["chicken"], dishTypes: ["curry"] })];
    expect(planAdjustment(recipe(2, 0, { proteins: ["chicken"] }), plan)).toBe(W.sameProteinPenalty);
    expect(planAdjustment(recipe(2, 0, { dishTypes: ["curry"] }), plan)).toBe(W.sameDishTypePenalty);
  });
});

describe("buildPlan", () => {
  it("takes the best scores when nothing interacts", () => {
    const pool = [recipe(1, 10), recipe(2, 50), recipe(3, 30), recipe(4, 90)];
    expect(buildPlan(pool, 2, { random: noJitter }).map((r) => r.id)).toEqual([4, 2]);
  });

  it("avoids a second curry in favour of a slightly weaker different dish", () => {
    const pool = [
      recipe(1, 50, { dishTypes: ["curry"] }),
      recipe(2, 48, { dishTypes: ["curry"] }),
      recipe(3, 40, { dishTypes: ["rice bowl"] }),
    ];
    expect(buildPlan(pool, 2, { random: noJitter }).map((r) => r.id)).toEqual([1, 3]);
  });

  it("breaks a near-tie toward reusing what the week already buys", () => {
    const pool = [
      recipe(1, 50, { reuse: ["napa cabbage"] }),
      recipe(2, 42, {}),
      recipe(3, 40, { reuse: ["napa cabbage"] }),
    ];
    expect(buildPlan(pool, 2, { random: noJitter }).map((r) => r.id)).toEqual([1, 3]);
  });

  it("does not let reuse override a clearly better recipe", () => {
    const pool = [
      recipe(1, 50, { reuse: ["napa cabbage"] }),
      recipe(2, 45, {}),
      recipe(3, 20, { reuse: ["napa cabbage"] }),
    ];
    expect(buildPlan(pool, 2, { random: noJitter }).map((r) => r.id)).toEqual([1, 2]);
  });

  it("judges new picks against kept recipes and never re-picks them", () => {
    const kept = [recipe(1, 99, { proteins: ["pork"], reuse: ["daikon"] })];
    const pool = [
      recipe(1, 99, { proteins: ["pork"] }),
      recipe(2, 45, { proteins: ["pork"] }),
      recipe(3, 38, { reuse: ["daikon"] }),
    ];
    expect(buildPlan(pool, 1, { kept, random: noJitter }).map((r) => r.id)).toEqual([3]);
  });

  it("returns fewer than asked when the pool runs out", () => {
    expect(buildPlan([recipe(1, 1)], 5)).toHaveLength(1);
    expect(buildPlan([], 5)).toEqual([]);
  });
});

describe("sharedIngredients", () => {
  it("lists, per recipe, perishables also used elsewhere in the plan", () => {
    const plan = [
      recipe(1, 0, { reuse: ["daikon", "tofu"] }),
      recipe(2, 0, { reuse: ["daikon"] }),
      recipe(3, 0, { reuse: ["tofu", "leek"] }),
    ];
    const shared = sharedIngredients(plan);
    expect(shared.get(1)).toEqual([
      { name: "daikon", withIds: [2] },
      { name: "tofu", withIds: [3] },
    ]);
    expect(shared.get(3)).toEqual([{ name: "tofu", withIds: [1] }]);
  });
});
