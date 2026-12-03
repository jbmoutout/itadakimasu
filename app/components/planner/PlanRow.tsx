"use client";

import { Check, RefreshCw, Star } from "lucide-react";
import type { PlannedRecipe } from "@/lib/planner/load";
import { displayTitle } from "@/lib/planner/titles";
import { Button } from "@/components/ui/button";

interface PlanRowProps {
  recipe: PlannedRecipe;
  added: boolean;
  /** This row's action in flight, if any. */
  pending: "add" | "swap" | null;
  /** Another row's action is in flight. */
  locked: boolean;
  onAdd: () => void;
  onSwap: () => void;
}

export function PlanRow({
  recipe,
  added,
  pending,
  locked,
  onAdd,
  onSwap,
}: PlanRowProps) {
  const title = displayTitle(recipe.title);
  const disabled = pending !== null || locked;

  return (
    <li className="flex gap-3 px-4 py-4 sm:gap-4 sm:px-6 animate-in fade-in duration-500 motion-reduce:animate-none">
      <a
        href={recipe.url}
        target="_blank"
        rel="noopener noreferrer"
        tabIndex={-1}
        aria-hidden="true"
        className="shrink-0"
      >
        {recipe.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote recipe images from arbitrary hosts
          <img
            src={recipe.image}
            alt=""
            className="h-16 w-16 rounded-lg bg-gray-100 object-cover sm:h-20 sm:w-20"
          />
        ) : (
          <div className="h-16 w-16 rounded-lg bg-gray-100 sm:h-20 sm:w-20" />
        )}
      </a>

      <div className="min-w-0 flex-1">
        <a
          href={recipe.url}
          target="_blank"
          rel="noopener noreferrer"
          className="line-clamp-2 font-medium leading-snug text-gray-900 underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none sm:text-lg"
        >
          {title}
          {recipe.starred && (
            <Star
              className="ml-1.5 inline h-3.5 w-3.5 -translate-y-px fill-yellow-400 text-yellow-400"
              aria-label="Starred"
            />
          )}
        </a>

        <div className="mt-1 space-y-0.5 text-sm">
          {recipe.kind === "side" && <p className="text-gray-500">Side dish</p>}
          {recipe.inSeason.length > 0 && (
            <p className="text-green-700">In season: {recipe.inSeason.join(", ")}</p>
          )}
          {recipe.outOfSeason.length > 0 && (
            <p className="text-amber-700">Out of season: {recipe.outOfSeason.join(", ")}</p>
          )}
          {recipe.shares.length > 0 && (
            <p className="text-gray-500">
              Also used this week: {recipe.shares.map((share) => share.name).join(", ")}
            </p>
          )}
        </div>

        <div className="mt-3 flex items-center gap-2">
          {added ? (
            <span className="inline-flex h-8 items-center gap-1.5 text-sm text-gray-500">
              <Check className="h-4 w-4 text-green-600" aria-hidden="true" />
              In your list
            </span>
          ) : (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={onAdd}
                disabled={disabled}
                className="border-yellow-300 bg-yellow-100 text-yellow-800 shadow-none hover:bg-yellow-200 hover:text-yellow-900"
              >
                {pending === "add" ? "Adding…" : "Add to list"}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={onSwap}
                disabled={disabled}
                className="gap-1.5 text-gray-600"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${pending === "swap" ? "animate-spin motion-reduce:animate-none" : ""}`}
                  aria-hidden="true"
                />
                Swap
              </Button>
            </>
          )}
        </div>
      </div>
    </li>
  );
}
