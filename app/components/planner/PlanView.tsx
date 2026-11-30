"use client";

import Link from "next/link";
import type { PlannedRecipe } from "@/lib/planner/load";
import { Button } from "@/components/ui/button";
import { PlanRow } from "./PlanRow";

/** Bottom padding a page needs so the fixed action bar doesn't cover content. */
export const PLAN_BAR_SPACE = "pb-20";

export interface PendingAction {
  recipeId: number | "all";
  kind: "add" | "swap";
}

interface PlanViewProps {
  plan: PlannedRecipe[];
  addedIds: Set<number>;
  pending: PendingAction | null;
  isGenerating: boolean;
  error: string | null;
  /** e.g. "November" */
  monthName: string;
  onGenerate: () => void;
  onAdd: (recipeId: number) => void;
  onAddAll: () => void;
  onSwap: (recipeId: number) => void;
}

export function PlanView({
  plan,
  addedIds,
  pending,
  isGenerating,
  error,
  monthName,
  onGenerate,
  onAdd,
  onAddAll,
  onSwap,
}: PlanViewProps) {
  const errorLine = error && (
    <p role="alert" className="px-4 pb-4 text-sm text-red-700 sm:px-6">
      {error}
    </p>
  );

  if (plan.length === 0) {
    return (
      <section className="px-4 py-10 sm:px-6">
        <h1 className="text-xl font-semibold text-gray-900">This week</h1>
        <p className="mt-2 max-w-md text-gray-600">
          Get five recipes from your library, chosen for what&rsquo;s in season in {monthName} and
          for ingredients they can share.
        </p>
        <Button onClick={onGenerate} disabled={isGenerating} className="mt-6">
          {isGenerating ? "Planning…" : "Plan the week"}
        </Button>
        {error && (
          <p role="alert" className="mt-4 text-sm text-red-700">
            {error}
          </p>
        )}
      </section>
    );
  }

  // Counts are about the week's mains; sides are optional extras.
  const remaining = plan.filter((r) => !addedIds.has(r.id));
  const addedCount = plan.length - remaining.length;
  const locked = pending !== null || isGenerating;

  return (
    // The action bar is fixed rather than sticky: globals.css sets overflow-x
    // on html/body, which breaks sticky. The page leaves room for it (PLAN_BAR_SPACE).
    <section>
      <div className="flex items-start justify-between gap-4 px-4 pb-2 pt-6 sm:px-6">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">This week</h1>
          <p className="mt-1 text-sm text-gray-500">From your recipes, for {monthName}.</p>
        </div>
        <Button variant="outline" size="sm" onClick={onGenerate} disabled={locked}>
          {isGenerating ? "Planning…" : "New week"}
        </Button>
      </div>

      {errorLine}

      <ul className="divide-y divide-gray-100">
        {plan.map((recipe) => (
          <PlanRow
            key={recipe.id}
            recipe={recipe}
            added={addedIds.has(recipe.id)}
            pending={
              pending &&
              (pending.recipeId === recipe.id ||
                (pending.recipeId === "all" && !addedIds.has(recipe.id)))
                ? pending.kind
                : null
            }
            locked={locked}
            onAdd={() => onAdd(recipe.id)}
            onSwap={() => onSwap(recipe.id)}
            sideAdded={recipe.side ? addedIds.has(recipe.side.id) : false}
            sidePending={Boolean(recipe.side && pending?.recipeId === recipe.side.id)}
            onAddSide={() => recipe.side && onAdd(recipe.side.id)}
          />
        ))}
      </ul>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-100 bg-white">
        <div className="mx-auto max-w-2xl px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
          {remaining.length > 0 ? (
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-gray-600">
                {addedCount > 0
                  ? `${addedCount} of ${plan.length} in your list`
                  : `${plan.length} recipes`}
              </p>
              <Button onClick={onAddAll} disabled={locked}>
                {pending?.recipeId === "all"
                  ? "Adding…"
                  : remaining.length === plan.length
                    ? "Add all to list"
                    : `Add ${remaining.length} more to list`}
              </Button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-gray-600">All {plan.length} are in your list.</p>
              <Button asChild variant="outline">
                <Link href="/">Go to Cooking</Link>
              </Button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
