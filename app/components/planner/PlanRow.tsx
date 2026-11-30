"use client";

import { Check, RefreshCw, Star } from "lucide-react";
import type { PlannedRecipe } from "@/lib/planner/load";
import { displayTitle, shortTitle } from "@/lib/planner/titles";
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
  sideAdded: boolean;
  sidePending: boolean;
  onAddSide: () => void;
}

type Side = NonNullable<PlannedRecipe["side"]>;

function SideSuggestion({
  side,
  added,
  pending,
  disabled,
  onAdd,
}: {
  side: Side;
  added: boolean;
  pending: boolean;
  disabled: boolean;
  onAdd: () => void;
}) {
  const reason = side.reason ? side.reason[0].toUpperCase() + side.reason.slice(1) : null;
  return (
    <div className="mt-3 flex items-center gap-3 rounded-lg bg-gray-50 py-2 pl-2 pr-1">
      {side.image ? (
        // eslint-disable-next-line @next/next/no-img-element -- remote recipe images from arbitrary hosts
        <img
          src={side.image}
          alt=""
          className="h-10 w-10 shrink-0 rounded-md bg-gray-100 object-cover"
        />
      ) : (
        <div className="h-10 w-10 shrink-0 rounded-md bg-gray-100" />
      )}
      <div className="min-w-0 flex-1 text-sm leading-snug">
        <p className="text-gray-900">
          <span className="text-gray-500">With </span>
          <a
            href={side.url}
            target="_blank"
            rel="noopener noreferrer"
            className="underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none"
          >
            {shortTitle(side.title)}
          </a>
        </p>
        {reason && <p className="text-gray-500">{reason}</p>}
      </div>
      {added ? (
        <span className="inline-flex h-8 shrink-0 items-center gap-1 px-2 text-sm text-gray-500">
          <Check className="h-4 w-4 text-green-600" aria-hidden="true" />
          Added
        </span>
      ) : (
        <Button
          size="sm"
          variant="ghost"
          onClick={onAdd}
          disabled={disabled}
          aria-label={`Add ${shortTitle(side.title)} to list`}
          className="shrink-0 text-gray-700"
        >
          {pending ? "Adding…" : "Add"}
        </Button>
      )}
    </div>
  );
}

export function PlanRow({
  recipe,
  added,
  pending,
  locked,
  onAdd,
  onSwap,
  sideAdded,
  sidePending,
  onAddSide,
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

        {recipe.side && (
          <SideSuggestion
            side={recipe.side}
            added={sideAdded}
            pending={sidePending}
            disabled={pending !== null || sidePending || locked}
            onAdd={onAddSide}
          />
        )}
      </div>
    </li>
  );
}
