import { WEEKLY_PLANNER_WEIGHTS as W } from "../weekly-planner-weights";

/**
 * Pair each main in a plan with one optional side from the library.
 * Deterministic (no jitter) so swapping one main doesn't reshuffle every
 * other side.
 */

export interface SideCandidate {
  id: number;
  /** History weight + season score: how good this side is on its own. */
  score: number;
  /** vegetable key → the recipe's own ingredient name */
  vegetables: Map<string, string>;
  /** reuse key → the recipe's own ingredient name */
  reuse: Map<string, string>;
  dishTypes: Set<string>;
  inSeason: string[];
}

export interface MainForSide {
  id: number;
  vegetables: Map<string, string>;
  reuse: Map<string, string>;
  dishTypes: Set<string>;
}

export interface SidePairing {
  sideId: number;
  /** Short reason shown to the user: "adds spinach", "uses the daikon too". */
  reason: string;
}

const SOUP_NOODLES = ["udon", "soba", "ramen"];

/**
 * Dish types for clash checks. Udon/soba/ramen are soups unless the title
 * says they're stir-fried or a salad ("Yaki Udon", "Soba Noodle Salad").
 */
function servingTypes(dishTypes: Set<string>): Set<string> {
  const types = new Set(dishTypes);
  const noodleSoup =
    SOUP_NOODLES.some((t) => types.has(t)) && !types.has("stir-fry") && !types.has("salad");
  if (noodleSoup) types.add("soup");
  return types;
}

interface PairScore {
  value: number;
  reason: string;
}

/** How well `side` goes with `main` in a week that buys `weekReuse`. */
export function scorePairing(
  main: MainForSide,
  side: SideCandidate,
  weekReuse: Set<string>,
): PairScore {
  let value = side.score;
  const reasons: string[] = [];

  // Vegetables the main doesn't already have, in-season ones first.
  const inSeason = new Set(side.inSeason);
  const addedVeg = Array.from(side.vegetables.entries())
    .filter(([key]) => !main.vegetables.has(key))
    .sort(([, a], [, b]) => Number(inSeason.has(b)) - Number(inSeason.has(a)));
  value += Math.min(addedVeg.length, W.vegetableMaxCounted) * W.vegetableBonus;
  if (main.vegetables.size <= 1 && addedVeg.length > 0) {
    value += W.sideFillsVegetableGapBonus;
    reasons.push(`adds ${addedVeg[0][1]}`);
  }

  // Perishables already bought for this week.
  const shared = Array.from(side.reuse.entries()).filter(([key]) => weekReuse.has(key));
  value += Math.min(shared.length, W.reuseMaxCounted) * W.reuseBonus;
  if (shared.length > 0) reasons.push(`uses the ${shared[0][1]} too`);

  // Don't serve soup with a noodle soup, or two salads.
  const mainTypes = servingTypes(main.dishTypes);
  const clash = Array.from(servingTypes(side.dishTypes)).some((t) => mainTypes.has(t));
  if (clash) value += W.sameDishTypePenalty;

  if (reasons.length === 0 && side.inSeason.length > 0) {
    reasons.push(`${side.inSeason[0]} is in season`);
  }

  return { value, reason: reasons[0] ?? "" };
}

/**
 * Best pairs first across the whole plan, each side used at most once.
 * Mains whose best remaining pairing scores below `sideMinScore` get none.
 */
export function pairSides(mains: MainForSide[], sides: SideCandidate[]): Map<number, SidePairing> {
  const weekReuse = new Set(mains.flatMap((m) => Array.from(m.reuse.keys())));
  const candidates = mains.flatMap((main) =>
    sides.map((side) => ({ main, side, ...scorePairing(main, side, weekReuse) })),
  );
  candidates.sort((a, b) => b.value - a.value || a.side.id - b.side.id || a.main.id - b.main.id);

  const result = new Map<number, SidePairing>();
  const usedSides = new Set<number>();
  for (const { main, side, value, reason } of candidates) {
    if (value < W.sideMinScore) break;
    if (result.has(main.id) || usedSides.has(side.id)) continue;
    result.set(main.id, { sideId: side.id, reason });
    usedSides.add(side.id);
  }
  return result;
}
