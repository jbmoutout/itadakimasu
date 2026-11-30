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

  // Random 0..N added to each score so regenerating gives a different week
  randomJitter: 15,

  // How many recipes a plan suggests
  recipesPerWeek: 5,

  // History settings
  historyRetentionDays: 30, // Keep history for 30 days (1 month)
  lookbackWeeks: 4, // Look back 4 weeks for recent usage
} as const;

export type WeeklyPlannerWeights = typeof WEEKLY_PLANNER_WEIGHTS;
