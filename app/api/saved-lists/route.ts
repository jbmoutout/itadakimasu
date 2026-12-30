import { getUserId } from "@/lib/auth";
import { updateList } from "@/lib/lists/sync";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  try {
    const userId = getUserId(request);

    const lists = await prisma.savedList.findMany({
      where: { userId },
      include: {
        recipes: {
          include: {
            ingredients: {
              include: {
                ingredient: true,
              },
            },
          },
        },
        ingredients: {
          include: {
            ingredient: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      // The app only ever uses the current (newest) list.
      take: 1,
    });

    const response = NextResponse.json(lists);
    
    // Per-user data: shared caches (Vercel's CDN) must never keep it.
    response.headers.set('Cache-Control', 'private, no-store');
    
    return response;
  } catch (error) {
    console.error("Failed to fetch saved lists:", error);
    return NextResponse.json(
      { error: "Failed to fetch saved lists" },
      { status: 500 }
    );
  }
}

/** Add recipes to a list (`listId`), or start a new list with them. */
export async function POST(request: Request) {
  try {
    const userId = getUserId(request);
    const { recipeIds, listId } = await request.json();

    if (!recipeIds?.length) {
      return NextResponse.json({ error: "No recipes provided" }, { status: 400 });
    }

    const recipes = await prisma.recipe.findMany({
      where: { id: { in: recipeIds }, userId },
      select: { id: true },
    });
    if (recipes.length === 0) {
      return NextResponse.json(
        { error: "No valid recipes found for the current user" },
        { status: 404 }
      );
    }

    const list = listId
      ? await prisma.savedList.findFirst({ where: { id: listId, userId }, select: { id: true } })
      : await prisma.savedList.create({ data: { userId }, select: { id: true } });
    if (!list) {
      return NextResponse.json({ error: "List not found" }, { status: 404 });
    }

    await updateList(prisma, list.id, { add: recipes.map((r) => r.id) });

    const updated = await prisma.savedList.findUnique({
      where: { id: list.id },
      include: {
        recipes: { include: { ingredients: { include: { ingredient: true } } } },
        ingredients: { include: { ingredient: true } },
      },
    });
    return NextResponse.json(updated);
  } catch (error) {
    console.error("Failed to create/update saved list:", error);
    return NextResponse.json({ error: "Failed to create/update saved list" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const userId = getUserId(request);

    const body = await request.json();
    const { ingredientId, checked } = body;

    const ingredient = await prisma.savedIngredient.findFirst({
      where: { 
        id: ingredientId,
        savedList: { userId }
      },
      include: {
        ingredient: true,
      },
    });

    if (!ingredient) {
      return NextResponse.json({ error: "Ingredient not found" }, { status: 404 });
    }

    const updatedIngredient = await prisma.savedIngredient.update({
      where: { id: ingredientId },
      data: { checked },
      include: {
        ingredient: true,
      },
    });

    return NextResponse.json(updatedIngredient);
  } catch (error) {
    console.error("Failed to update ingredient:", error);
    return NextResponse.json(
      { error: "Failed to update ingredient" },
      { status: 500 }
    );
  }
} 