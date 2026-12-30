import { describe, expect, it } from "vitest";
import { suggestRecipes, SuggestCandidate } from "./suggest";
import { WEEKLY_PLANNER_WEIGHTS as W } from "../weekly-planner-weights";

const recipe = (id: number, over: Partial<SuggestCandidate> = {}): SuggestCandidate => ({
  id,
  titleKey: `recipe ${id}`,
  score: 0,
  reuse: new Map(),
  proteins: new Set(),
  dishTypes: new Set(),
  season: { outOfSeason: [] },
  seenRecently: false,
  ...over,
});
const many = (from: number, n: number, over: Partial<SuggestCandidate> = {}) =>
  Array.from({ length: n }, (_, i) => recipe(from + i, over));
const ids = (list: { recipe: SuggestCandidate }[]) => list.map((s) => s.recipe.id);

describe("suggestRecipes", () => {
  it("mixes the planner's best picks with discoveries, without repeats or listed recipes", () => {
    const mains = [...many(1, 10), ...many(50, 3, { score: 200 })];
    const onList = [mains[0], mains[10]];
    const result = suggestRecipes({ mains, sides: many(100, 5), onList });
    expect(result.filter((s) => !s.discovery)).toHaveLength(W.suggestedBestPicks);
    expect(result.filter((s) => s.discovery)).toHaveLength(W.suggestedDiscoveries);
    expect(ids(result.filter((s) => !s.discovery)).sort()).toEqual([51, 52]);
    expect(new Set(ids(result)).size).toBe(result.length);
    expect(ids(result)).not.toContain(1);
    expect(ids(result)).not.toContain(50);
  });

  it("doesn't suggest another copy of a listed recipe", () => {
    const copy = recipe(2, { titleKey: "oyakodon", score: 500 });
    const onList = [recipe(1, { titleKey: "oyakodon" })];
    expect(suggestRecipes({ mains: [copy], sides: [copy], onList })).toEqual([]);
  });

  it("reaches every eligible recipe as a discovery, however low its score", () => {
    const mains = [...many(1, 2, { score: 500 }), ...many(10, 15, { score: -40 })];
    const sides = many(30, 5);
    const found = new Set<number>();
    for (let i = 0; i < 300; i++) {
      ids(suggestRecipes({ mains, sides, onList: [] }).filter((s) => s.discovery)).forEach((id) =>
        found.add(id),
      );
    }
    expect(found.size).toBe(20);
  });

  it("doesn't call a recently seen or out-of-season recipe a discovery", () => {
    const mains = many(1, 2, { score: 500 });
    const sides = [
      recipe(10, { seenRecently: true }),
      recipe(11, { season: { outOfSeason: ["tomato"] } }),
      recipe(12),
    ];
    expect(ids(suggestRecipes({ mains, sides, onList: [] })).sort()).toEqual([1, 12, 2]);
  });

  it("says what a suggestion shares with the list, not with other suggestions", () => {
    const daikon = new Map([["daikon", "daikon radish"]]);
    const leek = new Map([["leek", "leek"]]);
    const onList = [recipe(1, { reuse: daikon })];
    const mains = [recipe(2, { reuse: new Map([...Array.from(daikon), ...Array.from(leek)]) }), recipe(3, { reuse: leek })];
    const result = suggestRecipes({ mains, sides: [], onList });
    expect(result.find((s) => s.recipe.id === 2)?.shares).toEqual(["daikon radish"]);
    expect(result.find((s) => s.recipe.id === 3)?.shares).toEqual([]);
  });

  it("copes with an empty library", () => {
    expect(suggestRecipes({ mains: [], sides: [], onList: [] })).toEqual([]);
  });
});
