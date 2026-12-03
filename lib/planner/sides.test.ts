import { describe, expect, it } from "vitest";
import { pickSide, sideFit, SideCandidate, WeekMain } from "./sides";
import { planWeek } from "./plan";
import { dishTypesOf, isSideDish, proteinsOf } from "./features";
import { WEEKLY_PLANNER_WEIGHTS as W } from "../weekly-planner-weights";

const map = (...names: string[]) => new Map(names.map((n) => [n, n]));
const noJitter = () => 0;

const main = (vegetables: string[] = [], reuse: string[] = []): WeekMain => ({
  vegetables: map(...vegetables),
  reuse: map(...reuse),
});

const side = (
  id: number,
  { sideScore = 30, vegetables = [] as string[], reuse = [] as string[] } = {},
): SideCandidate => ({
  id,
  sideScore,
  vegetables: map(...vegetables),
  reuse: map(...reuse),
});

describe("isSideDish", () => {
  const isSide = (title: string, ingredients: string[] = []) =>
    isSideDish(title, proteinsOf(ingredients), dishTypesOf(title));

  it.each([
    "Spinach Ohitashi (Japanese Spinach Salad) ほうれん草のお浸し",
    "Namasu (Daikon and Carrot Salad) 紅白なます",
    "Spinach and Mushroom Miso Soup ほうれん草と椎茸の味噌汁",
    "Japanese Simmered Kabocha かぼちゃの煮物",
  ])("side: %s", (title) => {
    expect(isSide(title)).toBe(true);
  });

  it.each([
    ["Homemade Udon Noodles (Video) 手打ちうどん", []],
    ["Homemade Inari Age - Just One Cookbook", ["aburaage"]],
    ["Miso Chicken 鶏肉の甘辛味噌焼き", ["chicken thigh"]],
  ])("not a side: %s", (title, ingredients) => {
    expect(isSide(title, ingredients)).toBe(false);
  });
});

describe("sideFit", () => {
  const week = [main(["onion", "carrot"], ["daikon"]), main(["cabbage"])];

  it("counts vegetables the week's mains don't have, capped", () => {
    expect(sideFit(side(1, { sideScore: 0, vegetables: ["spinach"] }), week)).toBe(
      W.sideNewVegetableBonus,
    );
    expect(sideFit(side(1, { sideScore: 0, vegetables: ["carrot", "cabbage"] }), week)).toBe(0);
    const many = side(1, { sideScore: 0, vegetables: ["a", "b", "c", "d", "e"] });
    expect(sideFit(many, week)).toBe(W.vegetableMaxCounted * W.sideNewVegetableBonus);
  });

  it("rewards perishables the week already buys", () => {
    expect(sideFit(side(1, { sideScore: 0, reuse: ["daikon"] }), week)).toBe(W.reuseBonus);
  });

  it("starts from the side's own history + season score", () => {
    expect(sideFit(side(1, { sideScore: -10 }), week)).toBe(-10);
  });
});

describe("pickSide", () => {
  it("picks the side that adds most to the week", () => {
    const week = [main(["spinach"])];
    const gomaae = side(1, { vegetables: ["spinach"] });
    const namasu = side(2, { vegetables: ["daikon", "carrot"] });
    expect(pickSide([gomaae, namasu], week, noJitter)?.id).toBe(2);
  });

  it("returns null when there are no sides", () => {
    expect(pickSide([], [main()], noJitter)).toBeNull();
  });
});

describe("planWeek", () => {
  const mains = Array.from({ length: 8 }, (_, i) => ({
    id: i + 1,
    score: 0,
    reuse: new Map<string, string>(),
    proteins: new Set<string>(),
    dishTypes: new Set<string>(),
    vegetables: new Map<string, string>(),
  }));

  it("is the week's mains plus one side, side last", () => {
    const plan = planWeek(mains, [side(100), side(101)], noJitter);
    expect(plan).toHaveLength(W.recipesPerWeek);
    expect(plan.filter((r) => r.id >= 100)).toHaveLength(1);
    expect(plan[plan.length - 1].id).toBeGreaterThanOrEqual(100);
  });

  it("is all mains when the library has no sides", () => {
    const plan = planWeek(mains, [], noJitter);
    expect(plan).toHaveLength(W.recipesPerWeek);
    expect(plan.every((r) => r.id < 100)).toBe(true);
  });
});
