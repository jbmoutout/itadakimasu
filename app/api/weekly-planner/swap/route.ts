import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { recordWeeklyPlanUsage } from "@/lib/weekly-plan-history";
import { getUserId } from "@/lib/auth";
import { loadPlannerRecipes, formatPlan } from "@/lib/planner/load";
import { buildPlan } from "@/lib/planner/plan";
import { pickSide } from "@/lib/planner/sides";

const MAX_PLAN_SIZE = 14;

/**
 * Replace one recipe of the current plan, keeping the others in place.
 * A main is replaced by a main chosen against the kept recipes (reusing
 * their perishables, avoiding their proteins/dish types); the side dish by
 * another side chosen against the kept mains.
 *
 * Body: { planIds: number[], replaceId: number }
 * Returns the full updated plan (shares change when one recipe changes).
 */
export async function POST(request: NextRequest) {
  try {
    const userId = getUserId(request);
    const body = await request.json().catch(() => null);
    const planIds: unknown = body?.planIds;
    const replaceId: unknown = body?.replaceId;

    if (
      !Array.isArray(planIds) ||
      planIds.length === 0 ||
      planIds.length > MAX_PLAN_SIZE ||
      !planIds.every((id) => Number.isInteger(id)) ||
      !Number.isInteger(replaceId) ||
      !planIds.includes(replaceId)
    ) {
      return NextResponse.json(
        { error: "Expected { planIds: number[], replaceId: number in planIds }" },
        { status: 400 }
      );
    }

    const month = new Date().getMonth() + 1;
    const { byId, pool, sides } = await loadPlannerRecipes(prisma, userId, month);

    // Unknown ids (deleted, or not this user's) are dropped from the plan.
    const current = (planIds as number[])
      .map((id) => byId.get(id))
      .filter((r): r is NonNullable<typeof r> => Boolean(r));
    const kept = current.filter((r) => r.id !== replaceId);
    const inPlan = new Set(planIds as number[]);

    const replacement = byId.get(replaceId as number)?.isSide
      ? pickSide(
          sides.filter((c) => !inPlan.has(c.id)),
          kept.filter((r) => !r.isSide)
        )
      : buildPlan(
          pool.filter((c) => !inPlan.has(c.id)),
          1,
          { kept }
        )[0];
    if (!replacement) {
      return NextResponse.json({ error: "No other recipes to swap in" }, { status: 409 });
    }

    const plan = current.map((r) => (r.id === replaceId ? replacement : r));

    await Promise.all([
      recordWeeklyPlanUsage(userId, replaceId as number, "rejected"),
      recordWeeklyPlanUsage(userId, replacement.id, "suggested"),
    ]);

    return NextResponse.json({ recipes: formatPlan(plan, month) });
  } catch (error) {
    console.error("Error swapping weekly plan recipe:", error);
    return NextResponse.json({ error: "Failed to swap recipe" }, { status: 500 });
  }
}
