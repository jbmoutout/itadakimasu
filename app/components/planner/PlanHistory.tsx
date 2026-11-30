"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { displayTitle } from "@/lib/planner/titles";

export interface HistoryEntry {
  id: number;
  title: string | null;
  url: string;
  status: string;
  planDate: string;
}

const STATUS_LABEL: Record<string, string> = {
  accepted: "Added",
  rejected: "Swapped out",
};

interface PlanHistoryProps {
  entries: HistoryEntry[];
  onClear: () => Promise<void>;
}

/**
 * What you added or swapped out in the last month. Plain "suggested" rows are
 * left out: they're bookkeeping for the planner, not something you did.
 */
export function PlanHistory({ entries, onClear }: PlanHistoryProps) {
  const [confirming, setConfirming] = useState(false);
  const [clearing, setClearing] = useState(false);
  const shown = entries.filter((e) => e.status in STATUS_LABEL);

  const clear = async () => {
    setClearing(true);
    try {
      await onClear();
      setConfirming(false);
    } finally {
      setClearing(false);
    }
  };

  return (
    <details className="group border-t border-gray-100 px-4 py-4 sm:px-6">
      <summary className="cursor-pointer select-none text-sm text-gray-600 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-gray-400">
        History
      </summary>

      {shown.length === 0 ? (
        <p className="mt-3 text-sm text-gray-500">
          Recipes you add or swap out show up here for a month.
        </p>
      ) : (
        <ul className="mt-3 space-y-2 text-sm">
          {shown.map((entry) => (
            <li
              key={`${entry.id}-${entry.planDate}`}
              className="flex items-baseline justify-between gap-4"
            >
              <a
                href={entry.url}
                target="_blank"
                rel="noopener noreferrer"
                className="min-w-0 truncate text-gray-900 hover:underline"
              >
                {displayTitle(entry.title)}
              </a>
              <span className="shrink-0 text-gray-500">
                {STATUS_LABEL[entry.status]},{" "}
                {new Date(entry.planDate).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "short",
                })}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4">
        {confirming ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-gray-600">
              Clear history? Recently added recipes can then be suggested again right away.
            </span>
            <Button size="sm" variant="destructive" onClick={clear} disabled={clearing}>
              {clearing ? "Clearing…" : "Clear"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setConfirming(false)}
              disabled={clearing}
            >
              Cancel
            </Button>
          </div>
        ) : (
          <Button
            size="sm"
            variant="ghost"
            className="-ml-3 text-gray-500"
            onClick={() => setConfirming(true)}
          >
            Clear history
          </Button>
        )}
      </div>
    </details>
  );
}
