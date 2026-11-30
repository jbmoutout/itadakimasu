import { NextRequest, NextResponse } from "next/server";
import { recordWeeklyPlanUsage } from "@/lib/weekly-plan-history";
import { getUserId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(request: NextRequest) {
  try {
    const userId = getUserId(request);
    const { recipeId, status } = await request.json();

    if (!recipeId || !status) {
      return NextResponse.json(
        {
          error: "Recipe ID and status are required",
        },
        { status: 400 }
      );
    }

    if (!["accepted", "rejected", "suggested"].includes(status)) {
      return NextResponse.json(
        {
          error: "Status must be 'accepted', 'rejected', or 'suggested'",
        },
        { status: 400 }
      );
    }

    // History joins Recipe for display, so another user's recipe id would
    // leak its title/url/image back to the caller.
    const recipe = await prisma.recipe.findFirst({
      where: { id: recipeId, userId },
      select: { id: true },
    });
    if (!recipe) {
      return NextResponse.json({ error: "Recipe not found" }, { status: 404 });
    }

    await recordWeeklyPlanUsage(userId, recipeId, status);

    return NextResponse.json({
      message: "Weekly plan history recorded successfully",
    });
  } catch (error) {
    console.error("Error recording weekly plan history:", error);
    return NextResponse.json(
      { error: "Failed to record weekly plan history" },
      { status: 500 }
    );
  }
}
