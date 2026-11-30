import { seasonStatus, SeasonStatus } from "../seasons/match";
import { WEEKLY_PLANNER_WEIGHTS as W } from "../weekly-planner-weights";

export interface PlannerIngredient {
  name: string;
  /** Months this ingredient is in season, from IngredientSeason rows. */
  months: number[];
}

export interface SeasonSummary {
  inSeason: string[];
  outOfSeason: string[];
}

export function ingredientSeason(
  ingredient: PlannerIngredient,
  month: number
): SeasonStatus {
  return seasonStatus(ingredient.months, month);
}

export function summarizeSeason(
  ingredients: PlannerIngredient[],
  month: number
): SeasonSummary {
  const summary: SeasonSummary = { inSeason: [], outOfSeason: [] };
  for (const ingredient of ingredients) {
    const status = ingredientSeason(ingredient, month);
    if (status === "in") summary.inSeason.push(ingredient.name);
    if (status === "out") summary.outOfSeason.push(ingredient.name);
  }
  return summary;
}

/**
 * Season contribution to a recipe's score. Only produce counts: pantry,
 * meat and year-round items are neutral, so a dashi-heavy recipe isn't
 * diluted and a tomato salad in November is clearly penalised.
 */
export function seasonScore(summary: SeasonSummary): number {
  return (
    Math.min(summary.inSeason.length, W.inSeasonMaxCounted) * W.inSeasonBonus +
    summary.outOfSeason.length * W.outOfSeasonPenalty
  );
}

/**
 * Pick the `count` best recipes. Each score gets a random 0..randomJitter
 * nudge so near-ties rotate between generations.
 */
export function pickTop<T extends { score: number }>(
  candidates: T[],
  count: number,
  random: () => number = Math.random
): T[] {
  return candidates
    .map((candidate) => ({ candidate, sortKey: candidate.score + random() * W.randomJitter }))
    .sort((a, b) => b.sortKey - a.sortKey)
    .slice(0, count)
    .map(({ candidate }) => candidate);
}
