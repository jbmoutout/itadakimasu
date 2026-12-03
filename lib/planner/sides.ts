import { WEEKLY_PLANNER_WEIGHTS as W } from "../weekly-planner-weights";

/**
 * One side dish per week, picked against the week's mains: it should bring
 * vegetables they don't have and, when it can, use what's already bought.
 */

export interface SideCandidate {
  id: number;
  /** History weight + season score: how good this side is on its own. */
  sideScore: number;
  /** vegetable key → the recipe's own ingredient name */
  vegetables: Map<string, string>;
  /** reuse key → the recipe's own ingredient name */
  reuse: Map<string, string>;
}

export interface WeekMain {
  vegetables: Map<string, string>;
  reuse: Map<string, string>;
}

/** How much `side` adds to a week of `mains`, before jitter. */
export function sideFit(side: SideCandidate, mains: WeekMain[]): number {
  const weekVeg = new Set(mains.flatMap((m) => Array.from(m.vegetables.keys())));
  const weekReuse = new Set(mains.flatMap((m) => Array.from(m.reuse.keys())));
  const newVeg = Array.from(side.vegetables.keys()).filter((k) => !weekVeg.has(k)).length;
  const shared = Array.from(side.reuse.keys()).filter((k) => weekReuse.has(k)).length;
  return (
    side.sideScore +
    Math.min(newVeg, W.vegetableMaxCounted) * W.sideNewVegetableBonus +
    Math.min(shared, W.reuseMaxCounted) * W.reuseBonus
  );
}

/** Best side for the week (with jitter, so a new week can differ), or null. */
export function pickSide<T extends SideCandidate>(
  sides: T[],
  mains: WeekMain[],
  random: () => number = Math.random,
): T | null {
  let best: T | null = null;
  let bestValue = -Infinity;
  for (const side of sides) {
    const value = sideFit(side, mains) + random() * W.randomJitter;
    if (value > bestValue) {
      bestValue = value;
      best = side;
    }
  }
  return best;
}
