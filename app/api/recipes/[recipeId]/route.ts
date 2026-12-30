import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getUserId } from "@/lib/auth";
import { updateListIn } from "@/lib/lists/sync";

export async function DELETE(
  request: Request,
  { params }: { params: { recipeId: string } }
) {
  try {
    const userId = getUserId(request);

    const recipeId = parseInt(params.recipeId);

    // Verify the recipe belongs to the user
    const recipe = await prisma.recipe.findFirst({
      where: {
        id: recipeId,
        userId,
      },
      select: { id: true, savedLists: { select: { id: true } } },
    });

    if (!recipe) {
      return NextResponse.json(
        { error: "Recipe not found or unauthorized" },
        { status: 404 }
      );
    }

    // Off its lists first, so their ingredients follow; then what points to it.
    await prisma.$transaction(
      async (tx) => {
        for (const list of recipe.savedLists) {
          await updateListIn(tx, list.id, { remove: [recipeId] });
        }
        await tx.weeklyPlanHistory.deleteMany({ where: { recipeId } });
        await tx.recipeIngredient.deleteMany({ where: { recipeId } });
        await tx.recipe.delete({ where: { id: recipeId } });
      },
      { maxWait: 10_000, timeout: 15_000 }
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to delete recipe:", error);
    return NextResponse.json(
      { error: "Failed to delete recipe" },
      { status: 500 }
    );
  }
} 