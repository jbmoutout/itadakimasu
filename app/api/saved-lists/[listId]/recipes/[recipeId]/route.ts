import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getUserId } from "@/lib/auth";
import { updateList } from "@/lib/lists/sync";
import { getRecipeHistory, recordWeeklyPlanUsage } from "@/lib/weekly-plan-history";

export async function DELETE(
  request: Request,
  { params }: { params: { listId: string; recipeId: string } }
) {
  try {
    const userId = getUserId(request);

    const listId = parseInt(params.listId);
    const recipeId = parseInt(params.recipeId);

    // Verify the saved list belongs to the user
    const savedList = await prisma.savedList.findFirst({
      where: {
        id: listId,
        userId: userId,
      },
    });

    if (!savedList) {
      return NextResponse.json(
        { error: "Saved list not found" },
        { status: 404 }
      );
    }

    const recipe = await prisma.recipe.findFirst({
      where: { id: recipeId, userId },
    });

    if (!recipe) {
      return NextResponse.json(
        { error: "Recipe not found" },
        { status: 404 }
      );
    }

    await updateList(prisma, listId, { remove: [recipeId] });

    // Just cooked: the planner and suggestions should leave it alone for a while.
    const history = await getRecipeHistory(userId);
    if (!history.some((h) => h.recipeId === recipeId && h.status === "accepted")) {
      await recordWeeklyPlanUsage(userId, recipeId, "accepted");
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to remove recipe from saved list:", error);
    return NextResponse.json(
      { error: "Failed to remove recipe from saved list" },
      { status: 500 }
    );
  }
} 