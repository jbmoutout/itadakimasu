import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getUserId } from "@/lib/auth";
import { loadPlannerRecipes, PlannerRecipe } from "@/lib/planner/load";
import { suggestRecipes, Suggestion } from "@/lib/planner/suggest";

export const dynamic = "force-dynamic";

function format({ recipe: candidate, discovery, shares }: Suggestion<PlannerRecipe>) {
  const { recipe, season, isSide } = candidate;
  return {
    id: recipe.id,
    kind: isSide ? ("side" as const) : ("main" as const),
    title: recipe.title,
    image: recipe.image,
    url: recipe.url,
    starred: recipe.starred,
    inSeason: season.inSeason,
    outOfSeason: season.outOfSeason,
    shares,
    discovery,
  };
}

export type SuggestedRecipe = ReturnType<typeof format>;

/** Recipes from the library to add to the current list. Different on each call. */
export async function GET(request: NextRequest) {
  try {
    const userId = getUserId(request);
    const list = await prisma.savedList.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: { recipes: { select: { id: true } } },
    });
    const { byId, pool, sides } = await loadPlannerRecipes(
      prisma,
      userId,
      new Date().getMonth() + 1,
    );
    const onList = (list?.recipes ?? []).flatMap(({ id }) => byId.get(id) ?? []);
    const suggestions = suggestRecipes({ mains: pool, sides, onList });

    return NextResponse.json(
      { recipes: suggestions.map(format) },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("Error suggesting recipes:", error);
    return NextResponse.json({ error: "Failed to suggest recipes" }, { status: 500 });
  }
}
