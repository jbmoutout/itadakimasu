import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getRecipeHistory,
  calculateRecipeWeights,
  recordWeeklyPlanUsage,
  cleanupWeeklyPlanHistory,
} from "@/lib/weekly-plan-history";
import { getUserId } from "@/lib/auth";
import {
  ingredientSeason,
  pickTop,
  seasonScore,
  summarizeSeason,
  SeasonSummary,
} from "@/lib/planner/score";
import { WEEKLY_PLANNER_WEIGHTS } from "@/lib/weekly-planner-weights";

/**
 * Suggest this week's recipes from the user's own library. Deterministic
 * scoring (season + history + starred) with a little randomness; no LLM call.
 */
export async function POST(request: NextRequest) {
  try {
    const userId = getUserId(request);

    cleanupWeeklyPlanHistory().catch((error) => {
      console.error("Cleanup failed:", error);
    });

    const recipes = await prisma.recipe.findMany({
      where: { userId },
      include: {
        ingredients: {
          include: {
            ingredient: {
              select: {
                name: true,
                englishName: true,
                seasons: { select: { month: true } },
              },
            },
          },
        },
      },
    });

    if (recipes.length === 0) {
      return NextResponse.json({ error: "No recipes found" }, { status: 404 });
    }

    const history = await getRecipeHistory(userId);
    const weights = new Map(
      calculateRecipeWeights(
        recipes.map((r) => r.id),
        history,
        new Set(recipes.filter((r) => r.starred).map((r) => r.id))
      ).map((w) => [w.recipeId, w])
    );

    const month = new Date().getMonth() + 1;

    const candidates = recipes.map((recipe) => {
      const ingredients = recipe.ingredients.map((ri) => ({
        name: ri.ingredient.name,
        englishName: ri.ingredient.englishName,
        months: ri.ingredient.seasons.map((s) => s.month),
      }));
      const season = summarizeSeason(ingredients, month);
      const weight = weights.get(recipe.id);
      return {
        recipe,
        ingredients,
        season,
        historyReason: weight?.reason ?? "",
        score: (weight?.weight ?? 0) + seasonScore(season),
      };
    });

    const picked = pickTop(candidates, WEEKLY_PLANNER_WEIGHTS.recipesPerWeek);

    await Promise.all(
      picked.map(({ recipe }) => recordWeeklyPlanUsage(userId, recipe.id, "suggested"))
    );

    return NextResponse.json({
      recipes: picked.map(({ recipe, ingredients, season, historyReason }) => ({
        id: recipe.id,
        title: recipe.title || "Untitled Recipe",
        description: recipe.description || "",
        image: recipe.image,
        url: recipe.url,
        starred: recipe.starred,
        ingredients: ingredients.map((ingredient) => {
          const status = ingredientSeason(ingredient, month);
          return {
            name: ingredient.name,
            englishName: ingredient.englishName,
            season: status,
            isSeasonal: status === "in",
          };
        }),
        inSeason: season.inSeason,
        outOfSeason: season.outOfSeason,
        reasoning: describe(season, recipe.starred, historyReason),
      })),
      totalRecipes: recipes.length,
    });
  } catch (error) {
    console.error("Error generating weekly plan:", error);
    return NextResponse.json(
      { error: "Failed to generate weekly plan" },
      { status: 500 }
    );
  }
}

function describe(
  season: SeasonSummary,
  starred: boolean,
  historyReason: string
): string {
  const reasons: string[] = [];
  if (season.inSeason.length > 0) {
    reasons.push(`In season: ${season.inSeason.join(", ")}`);
  }
  if (season.outOfSeason.length > 0) {
    reasons.push(`Out of season: ${season.outOfSeason.join(", ")}`);
  }
  if (starred) reasons.push("Starred");
  if (historyReason.startsWith("Never used")) reasons.push("Not suggested recently");
  return reasons.join(" · ");
}
