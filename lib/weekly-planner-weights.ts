export const WEEKLY_PLANNER_WEIGHTS = {
  // Recipe history weights (negative = avoid, positive = prefer)
  recentlyAccepted: -50, // Avoid recipes accepted in last 4 weeks
  recentlyRejected: -20, // Less likely to suggest recently rejected recipes
  recentlySuggested: -10, // Slight penalty for recently suggested but not acted on

  // Recipe preference weights
  starred: 10, // Bonus for starred recipes
  neverUsed: 30, // High priority for recipes never used in weekly plans

  // Season weights, per produce ingredient (see lib/seasons)
  inSeasonBonus: 8, // Each in-season produce ingredient…
  inSeasonMaxCounted: 3, // …counted up to this many, so long lists don't dominate
  outOfSeasonPenalty: -25, // Each out-of-season produce ingredient

  // Reuse and variety, judged against recipes already in the plan
  // (see lib/planner/plan.ts). Reuse is a nudge, not a requirement.
  reuseBonus: 6, // Each perishable shared with the plan (napa cabbage, tofu…)…
  reuseMaxCounted: 2, // …counted up to this many
  sameProteinPenalty: -10, // Each protein already in the plan
  sameDishTypePenalty: -20, // Each dish type already in the plan (curry, noodle…)

  // Healthy mix (see lib/planner/health.ts)
  vegetableBonus: 3, // Each vegetable in a recipe…
  vegetableMaxCounted: 3, // …counted up to this many
  noVegetablePenalty: -10, // Recipe with no vegetable at all
  deepFriedPenalty: -6, // Deep-fried dish (on top of the dish-type variety rule)
  meatMealsPerWeek: 2, // Meat meals that cost nothing…
  extraMeatMealPenalty: -20, // …each one beyond that
  firstFishBonus: 8, // First fish/seafood meal of the week

  // The week's side dish (see lib/planner/sides.ts)
  sideNewVegetableBonus: 5, // Each vegetable the week's mains don't have (max vegetableMaxCounted)

  // Random 0..N added to each score so regenerating gives a different week
  randomJitter: 15,

  // How many recipes a plan suggests: one is a side dish when the library
  // has any, the rest are mains
  recipesPerWeek: 5,

  // "Suggested recipes" on Cooking (see lib/planner/suggest.ts)
  suggestedBestPicks: 2, // Best fits for the current list…
  suggestionJitter: 40, // …with this much randomness instead of randomJitter
  suggestedDiscoveries: 2, // Drawn at random from the rest of the library

  // History settings
  historyRetentionDays: 30, // Keep history for 30 days (1 month)
  lookbackWeeks: 4, // Look back 4 weeks for recent usage
} as const;

export type WeeklyPlannerWeights = typeof WEEKLY_PLANNER_WEIGHTS;
