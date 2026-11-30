import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { recordWeeklyPlanUsage, cleanupWeeklyPlanHistory } from "@/lib/weekly-plan-history";
import { getUserId } from "@/lib/auth";
import { loadPlannerRecipes, formatPlan } from "@/lib/planner/load";
import { buildPlan } from "@/lib/planner/plan";
import { WEEKLY_PLANNER_WEIGHTS } from "@/lib/weekly-planner-weights";

/**
 * Suggest this week's recipes from the user's own library: season + history
 * + starred, built greedily so the week reuses perishables and varies
 * proteins and dish types. No LLM call.
 */
export async function POST(request: NextRequest) {
  try {
    const userId = getUserId(request);

    cleanupWeeklyPlanHistory().catch((error) => {
      console.error("Cleanup failed:", error);
    });

    const month = new Date().getMonth() + 1;
    const { pool } = await loadPlannerRecipes(prisma, userId, month);

    if (pool.length === 0) {
      return NextResponse.json({ error: "No recipes found" }, { status: 404 });
    }

    const plan = buildPlan(pool, WEEKLY_PLANNER_WEIGHTS.recipesPerWeek);

    await Promise.all(
      plan.map((p) => recordWeeklyPlanUsage(userId, p.id, "suggested"))
    );

    return NextResponse.json({
      recipes: formatPlan(plan, month),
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
