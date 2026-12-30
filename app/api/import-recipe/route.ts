import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getUserId } from "@/lib/auth";
import { importRecipe } from "@/lib/import/import-recipe";
import type { FetchedPage } from "@/lib/import/fetch";

const MAX_PAGES = 2; // the saved page, and the article behind a print view

function isHttpUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    return /^https?:$/.test(new URL(value).protocol);
  } catch {
    return false;
  }
}

function isPage(value: unknown): value is FetchedPage {
  const page = value as Partial<FetchedPage> | null;
  return isHttpUrl(page?.url) && typeof page?.html === "string";
}

/**
 * Body: { url, title?, pages?: { url, html }[], final? }
 * See lib/import/import-recipe.ts for the "needs-pages" exchange.
 */
export async function POST(request: NextRequest) {
  try {
    const userId = getUserId(request);
    const body = await request.json().catch(() => null);
    const pages: unknown = body?.pages ?? [];

    if (
      !isHttpUrl(body?.url) ||
      !Array.isArray(pages) ||
      pages.length > MAX_PAGES ||
      !pages.every(isPage)
    ) {
      return NextResponse.json(
        { error: "Expected { url, title?, pages?: { url, html }[], final? }" },
        { status: 400 },
      );
    }

    const result = await importRecipe(prisma, userId, {
      url: body.url,
      title: typeof body.title === "string" ? body.title : null,
      pages,
      final: body.final === true,
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error("Error importing recipe:", error);
    return NextResponse.json({ error: "Failed to import recipe" }, { status: 500 });
  }
}
