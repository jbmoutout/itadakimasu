"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import type { SuggestedRecipe } from "@/app/api/suggestions/route";
import { displayTitle } from "@/lib/planner/titles";
import { Button } from "@/components/ui/button";
import { apiFetch } from "../../lib/api-fetch";

interface SuggestedRecipesProps {
  /** Recipes on the current list: never shown as suggestions. */
  listedIds: number[];
  onAdd: (recipeId: number) => Promise<void>;
}

export function SuggestedRecipes({ listedIds, onAdd }: SuggestedRecipesProps) {
  /** null until there's something to suggest. */
  const [recipes, setRecipes] = useState<SuggestedRecipe[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [addingId, setAddingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await apiFetch("/api/suggestions");
      if (!response.ok) return;
      const { recipes: found } = await response.json();
      setRecipes((shown) => (found.length > 0 ? found : shown));
    } catch (error) {
      // Optional extra: keep what's shown rather than interrupt cooking.
      console.error("Error fetching suggestions:", error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Dropped for good, not just hidden: once cooked, a recipe leaves the list
  // and mustn't come back as a suggestion.
  useEffect(() => {
    setRecipes((shown) =>
      shown?.some((r) => listedIds.includes(r.id))
        ? shown.filter((r) => !listedIds.includes(r.id))
        : shown,
    );
  }, [listedIds, recipes]);

  const add = async (recipeId: number) => {
    setAddingId(recipeId);
    try {
      await onAdd(recipeId);
    } finally {
      setAddingId(null);
    }
  };

  if (!recipes) return null;

  return (
    <section className="mt-8 border-t border-gray-100 pt-6">
      <div className="flex items-center justify-between gap-4 px-4">
        <h2 className="text-lg font-semibold text-gray-900">Suggested recipes</h2>
        <Button
          size="sm"
          variant="ghost"
          onClick={load}
          disabled={isLoading || addingId !== null}
          className="gap-1.5 text-gray-600"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isLoading ? "animate-spin motion-reduce:animate-none" : ""}`}
            aria-hidden="true"
          />
          Show others
        </Button>
      </div>

      <ul className="divide-y divide-gray-100">
        {recipes.map((recipe) => (
          <li key={recipe.id} className="flex gap-4 px-4 py-4">
            {recipe.image ? (
              // eslint-disable-next-line @next/next/no-img-element -- remote recipe images from arbitrary hosts
              <img
                src={recipe.image}
                alt=""
                loading="lazy"
                className="h-20 w-20 shrink-0 rounded-lg bg-gray-100 object-cover"
              />
            ) : (
              <div className="h-20 w-20 shrink-0 rounded-lg bg-gray-100" />
            )}
            <div className="min-w-0 flex-1">
              <a
                href={recipe.url}
                target="_blank"
                rel="noopener noreferrer"
                className="line-clamp-2 font-medium leading-snug text-gray-900 underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none"
              >
                {displayTitle(recipe.title)}
              </a>
              <div className="mt-1 space-y-0.5 text-sm text-gray-500">
                {recipe.kind === "side" && <p>Side dish</p>}
                {recipe.inSeason.length > 0 && (
                  <p className="text-green-700">In season: {recipe.inSeason.join(", ")}</p>
                )}
                {recipe.outOfSeason.length > 0 && (
                  <p className="text-amber-700">Out of season: {recipe.outOfSeason.join(", ")}</p>
                )}
                {recipe.shares.length > 0 && <p>Already on your list: {recipe.shares.join(", ")}</p>}
                {recipe.discovery && <p>From deeper in your library</p>}
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => add(recipe.id)}
                disabled={addingId !== null}
                className="mt-3 border-yellow-300 bg-yellow-100 text-yellow-800 shadow-none hover:bg-yellow-200 hover:text-yellow-900"
              >
                {addingId === recipe.id ? "Adding…" : "Add to list"}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
