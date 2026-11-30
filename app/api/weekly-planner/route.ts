import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { recordWeeklyPlanUsage, cleanupWeeklyPlanHistory } from "@/lib/weekly-plan-history";
import { getUserId } from "@/lib/auth";
import { loadPlannerRecipes, formatPlan, suggestSides } from "@/lib/planner/load";
import { buildPlan } from "@/lib/planner/plan";
import { WEEKLY_PLANNER_WEIGHTS } from "@/lib/weekly-planner-weights";

/**
 * Suggest this week's recipes from the user's own library: season + history
 * + starred + healthy mix, built greedily so the week reuses perishables and
 * varies proteins and dish types, each with an optional side. No LLM call.
 */
export async function POST(request: NextRequest) {
  try {
    const userId = getUserId(request);

    cleanupWeeklyPlanHistory().catch((error) => {
      console.error("Cleanup failed:", error);
    });

    const month = new Date().getMonth() + 1;
    const { pool, sides } = await loadPlannerRecipes(prisma, userId, month);

    if (pool.length === 0) {
      return NextResponse.json({ error: "No recipes found" }, { status: 404 });
    }

    const plan = buildPlan(pool, WEEKLY_PLANNER_WEIGHTS.recipesPerWeek);
    const sideSuggestions = suggestSides(plan, sides);

    // Sides are recorded too, so the "recently suggested" weight rotates them.
    const suggestedIds = [
      ...plan.map((p) => p.id),
      ...Array.from(sideSuggestions.values()).map((s) => s.side.id),
    ];
    await Promise.all(
      suggestedIds.map((id) => recordWeeklyPlanUsage(userId, id, "suggested"))
    );

    return NextResponse.json({
      recipes: formatPlan(plan, month, sideSuggestions),
      totalRecipes: pool.length,
    });
  } catch (error) {
    console.error("Error generating weekly plan:", error);
    return NextResponse.json(
      { error: "Failed to generate weekly plan" },
      { status: 500 }
    );
  }
}
