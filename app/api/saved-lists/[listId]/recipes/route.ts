import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getUserId } from "@/lib/auth";
import { updateList } from "@/lib/lists/sync";

export async function POST(
  request: Request,
  { params }: { params: { listId: string } }
) {
  try {
    const userId = getUserId(request);
    const listId = parseInt(params.listId);
    const { recipeIds } = await request.json();

    const list = await prisma.savedList.findFirst({ where: { id: listId, userId } });
    if (!list) {
      return NextResponse.json(
        { error: "List not found or unauthorized" },
        { status: 404 }
      );
    }

    const recipes = await prisma.recipe.findMany({
      where: { id: { in: recipeIds }, userId },
      select: { id: true },
    });
    await updateList(prisma, listId, { add: recipes.map((r) => r.id) });

    const updated = await prisma.savedList.findUnique({
      where: { id: listId },
      include: {
        recipes: { include: { ingredients: { include: { ingredient: true } } } },
        ingredients: { include: { ingredient: true } },
      },
    });
    return NextResponse.json(updated);
  } catch (error) {
    console.error("Failed to add recipes to list:", error);
    return NextResponse.json(
      { error: "Failed to add recipes to list" },
      { status: 500 }
    );
  }
}
