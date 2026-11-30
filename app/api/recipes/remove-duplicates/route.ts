import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getUserId } from "@/lib/auth";
import {
  applyDuplicateMerge,
  loadDuplicateCandidates,
  planDuplicateMerges,
} from "@/lib/recipes/duplicates";

/**
 * Merge recipes saved more than once from the same source page (article and
 * print view). The kept copy inherits saved-list memberships and planner
 * history. See lib/recipes/duplicates.ts.
 */
export async function POST(request: Request) {
  try {
    const userId = getUserId(request);
    const merges = planDuplicateMerges(await loadDuplicateCandidates(prisma, userId));

    for (const merge of merges) {
      await applyDuplicateMerge(prisma, userId, merge);
    }

    return NextResponse.json({
      success: true,
      deletedRecipes: merges.map((m) => ({ keptId: m.keepId, deletedIds: m.removeIds })),
      totalDuplicates: merges.length,
    });
  } catch (error) {
    console.error("Failed to remove duplicate recipes:", error);
    return NextResponse.json({ error: "Failed to remove duplicate recipes" }, { status: 500 });
  }
}
