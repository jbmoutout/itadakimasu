import { NextResponse } from 'next/server';
import { prisma } from "@/lib/prisma";
import { finalizeIngredients } from '@/lib/import/extract';
import { normalizeRawIngredient } from '@/lib/import/normalize';
import { saveRecipeIngredients } from '@/lib/import/save';
import { getUserId } from '@/lib/auth';
import { Prisma } from '@prisma/client';

const PAGE_SIZE = 12; // Number of recipes per page

export async function GET(request: Request) {
  try {
    const userId = getUserId(request);

    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1');
    const search = searchParams.get('search') || '';

    // Build the where clause for search
    const where: Prisma.RecipeWhereInput = {
      userId,
      ...(search ? {
        OR: [
          { title: { contains: search, mode: 'insensitive' as Prisma.QueryMode } },
          { description: { contains: search, mode: 'insensitive' as Prisma.QueryMode } },
          {
            ingredients: {
              some: {
                ingredient: {
                  name: { contains: search, mode: 'insensitive' as Prisma.QueryMode }
                }
              }
            }
          }
        ]
      } : {})
    };

    // Get total count for pagination
    const total = await prisma.recipe.count({ where });

    // Get paginated recipes
    const recipes = await prisma.recipe.findMany({
      where,
      include: {
        ingredients: {
          include: {
            ingredient: true,
          },
        },
      },
      orderBy: [
        { starred: 'desc' },
        { createdAt: 'desc' }
      ],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    });

    // Per-user data: shared caches (Vercel's CDN) must never keep it.
    const response = NextResponse.json({
      recipes,
      pagination: {
        total,
        pages: Math.ceil(total / PAGE_SIZE),
        currentPage: page,
        hasMore: page * PAGE_SIZE < total
      }
    });
    
    response.headers.set('Cache-Control', 'private, no-store');
    
    return response;
  } catch (error) {
    console.error('Failed to fetch recipes:', error);
    return NextResponse.json({ error: 'Failed to fetch recipes' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const userId = getUserId(request);

    const body = await request.json();
    const { url, title, description, image, ingredients } = body;

    // Same clean-up as an import, so names line up with the rest of the library.
    const cleaned = finalizeIngredients(
      (Array.isArray(ingredients) ? ingredients : [])
        .filter((ing) => typeof ing?.name === "string")
        .map((ing) =>
          normalizeRawIngredient({
            name: ing.name,
            amount: String(ing.quantity ?? ""),
            unit: String(ing.unit ?? ""),
            notes: "",
          })
        )
    );
    const { id } = await prisma.recipe.create({
      data: { url, title, description, image, userId },
    });
    try {
      if (cleaned.length > 0) await saveRecipeIngredients(prisma, id, cleaned);
    } catch (error) {
      // Don't keep half a recipe: its URL couldn't be used to try again.
      await prisma.recipe.delete({ where: { id } });
      throw error;
    }

    const recipe = await prisma.recipe.findUnique({
      where: { id },
      include: {
        ingredients: { include: { ingredient: { include: { seasons: true } } } },
      },
    });

    return NextResponse.json(recipe);
  } catch (error) {
    console.error('Failed to create recipe:', error);
    return NextResponse.json({ error: 'Failed to create recipe' }, { status: 500 });
  }
}