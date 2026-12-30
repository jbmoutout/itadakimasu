import { WEEKLY_PLANNER_WEIGHTS as W } from "../weekly-planner-weights";
import { buildPlan, PlanCandidate, sharedIngredients } from "./plan";

export interface SuggestCandidate extends PlanCandidate {
  /** Same for copies of one recipe saved from different pages. */
  titleKey: string;
  season: { outOfSeason: string[] };
  /** In planner history (suggested, added, swapped out or cooked) these last weeks. */
  seenRecently: boolean;
}

export interface Suggestion<T> {
  recipe: T;
  /** Drawn at random from the rest of the library, not picked by score. */
  discovery: boolean;
  /** Perishables the current list already has. */
  shares: string[];
}

function shuffled<T>(items: T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * What to add to the current list. Half are the planner's best picks to go
 * with it (season, reuse, variety, healthy mix), with more randomness than a
 * weekly plan. The other half ignore the score entirely, so recipes that never
 * rank first still come up: any main or side not seen lately and with nothing
 * out of season.
 */
export function suggestRecipes<T extends SuggestCandidate>(
  { mains, sides, onList }: { mains: T[]; sides: T[]; onList: T[] },
  random: () => number = Math.random,
): Suggestion<T>[] {
  const listed = new Set(onList.map((r) => r.titleKey));
  const notListed = (r: T) => !listed.has(r.titleKey);
  const best = buildPlan(mains.filter(notListed), W.suggestedBestPicks, {
    kept: onList,
    random,
    jitter: W.suggestionJitter,
  });

  const taken = new Set([...onList, ...best].map((r) => r.id));
  const discoveries = shuffled(
    [...mains, ...sides].filter(
      (r) => notListed(r) && !taken.has(r.id) && !r.seenRecently && r.season.outOfSeason.length === 0,
    ),
    random,
  ).slice(0, W.suggestedDiscoveries);

  const suggestion = (recipe: T, discovery: boolean): Suggestion<T> => ({
    recipe,
    discovery,
    shares: (sharedIngredients([recipe, ...onList]).get(recipe.id) ?? []).map((s) => s.name),
  });
  return [
    ...best.map((recipe) => suggestion(recipe, false)),
    ...discoveries.map((recipe) => suggestion(recipe, true)),
  ];
}
