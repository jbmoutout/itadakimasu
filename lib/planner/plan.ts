import { WEEKLY_PLANNER_WEIGHTS as W } from "../weekly-planner-weights";
import { weekBalanceAdjustment } from "./health";
import { pickSide, SideCandidate, WeekMain } from "./sides";

export interface PlanCandidate {
  id: number;
  /** Base score: history + starred + season + per-recipe health. */
  score: number;
  /** reuseKey → the recipe's own ingredient name, for display. */
  reuse: Map<string, string>;
  proteins: Set<string>;
  dishTypes: Set<string>;
}

function countOverlap<T>(a: Iterable<T>, b: Set<T>): number {
  let n = 0;
  for (const x of Array.from(a)) if (b.has(x)) n++;
  return n;
}

/**
 * How much adding `candidate` to a plan that already holds `plan` changes
 * its appeal: a capped bonus for reusing perishables already bought,
 * penalties for repeating a protein or dish type, and the week's healthy-mix
 * balance (meat meals, fish).
 */
export function planAdjustment(candidate: PlanCandidate, plan: PlanCandidate[]): number {
  if (plan.length === 0) return weekBalanceAdjustment(candidate, plan);
  const reuse = new Set(plan.flatMap((p) => Array.from(p.reuse.keys())));
  const proteins = new Set(plan.flatMap((p) => Array.from(p.proteins)));
  const dishTypes = new Set(plan.flatMap((p) => Array.from(p.dishTypes)));

  const shared = Math.min(countOverlap(candidate.reuse.keys(), reuse), W.reuseMaxCounted);
  return (
    shared * W.reuseBonus +
    countOverlap(candidate.proteins, proteins) * W.sameProteinPenalty +
    countOverlap(candidate.dishTypes, dishTypes) * W.sameDishTypePenalty +
    weekBalanceAdjustment(candidate, plan)
  );
}

/**
 * Greedily add `count` recipes to `kept`. Each step takes the candidate with
 * the best score + jitter + adjustment against what's already planned, so
 * reuse and variety are judged against the actual week being built.
 *
 * Returns only the newly added candidates, in pick order.
 */
export function buildPlan<T extends PlanCandidate>(
  pool: T[],
  count: number,
  {
    kept = [],
    random = Math.random,
    jitter: maxJitter = W.randomJitter,
  }: { kept?: PlanCandidate[]; random?: () => number; jitter?: number } = {}
): T[] {
  const keptIds = new Set(kept.map((k) => k.id));
  const remaining = pool.filter((c) => !keptIds.has(c.id));
  const jitter = new Map(remaining.map((c) => [c.id, random() * maxJitter]));
  const plan: PlanCandidate[] = [...kept];
  const added: T[] = [];

  while (added.length < count && remaining.length > 0) {
    let bestIndex = 0;
    let bestValue = -Infinity;
    remaining.forEach((c, i) => {
      const value = c.score + jitter.get(c.id)! + planAdjustment(c, plan);
      if (value > bestValue) {
        bestValue = value;
        bestIndex = i;
      }
    });
    const [best] = remaining.splice(bestIndex, 1);
    plan.push(best);
    added.push(best);
  }
  return added;
}

/**
 * A new week: `recipesPerWeek` recipes, one of them a side dish picked to
 * complement the mains (all mains if there are no sides). Side last.
 */
export function planWeek<T extends PlanCandidate & WeekMain, S extends SideCandidate>(
  mains: T[],
  sides: S[],
  random: () => number = Math.random,
): Array<T | S> {
  const mainCount = W.recipesPerWeek - (sides.length > 0 ? 1 : 0);
  const plan = buildPlan(mains, mainCount, { random });
  const side = pickSide(sides, plan, random);
  return side ? [...plan, side] : plan;
}

export interface SharedIngredient {
  /** This recipe's name for the ingredient. */
  name: string;
  /** Other recipes in the plan that also use it. */
  withIds: number[];
}

/** For each recipe in the plan, the perishables it shares with the others. */
export function sharedIngredients(plan: PlanCandidate[]): Map<number, SharedIngredient[]> {
  const result = new Map<number, SharedIngredient[]>();
  for (const recipe of plan) {
    const shared: SharedIngredient[] = [];
    recipe.reuse.forEach((name, key) => {
      const withIds = plan.filter((o) => o.id !== recipe.id && o.reuse.has(key)).map((o) => o.id);
      if (withIds.length > 0) shared.push({ name, withIds });
    });
    result.set(recipe.id, shared);
  }
  return result;
}
