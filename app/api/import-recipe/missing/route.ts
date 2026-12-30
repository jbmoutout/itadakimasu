import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getUserId } from "@/lib/auth";
import { missingFromLibrary } from "@/lib/import/import-recipe";

const MAX_URLS = 5000;

/** Body: { urls }. Returns the ones not in the caller's library yet. */
export async function POST(request: NextRequest) {
  try {
    const userId = getUserId(request);
    const body = await request.json().catch(() => null);
    const urls: unknown = body?.urls;
    if (
      !Array.isArray(urls) ||
      urls.length > MAX_URLS ||
      !urls.every((u) => typeof u === "string")
    ) {
      return NextResponse.json({ error: "Expected { urls: string[] }" }, { status: 400 });
    }
    return NextResponse.json({ missing: await missingFromLibrary(prisma, userId, urls) });
  } catch (error) {
    console.error("Error checking library:", error);
    return NextResponse.json({ error: "Failed to check library" }, { status: 500 });
  }
}
