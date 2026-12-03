"use client";

import { useCallback, useEffect, useState } from "react";
import type { PlannedRecipe } from "@/lib/planner/load";
import { apiFetch } from "../../lib/api-fetch";
import { PlanView, PendingAction, PLAN_BAR_SPACE } from "../planner/PlanView";
import { PlanHistory, HistoryEntry } from "../planner/PlanHistory";

const PLAN_STORAGE_KEY = "itadakimasu:weekly-plan";
const PLAN_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

interface StoredPlan {
  recipes: PlannedRecipe[];
  acceptedIds: number[];
  savedAt: number;
}

function loadStoredPlan(): StoredPlan | null {
  try {
    const raw = localStorage.getItem(PLAN_STORAGE_KEY);
    if (!raw) return null;
    const stored = JSON.parse(raw) as StoredPlan;
    if (!Array.isArray(stored.recipes) || Date.now() - stored.savedAt > PLAN_MAX_AGE_MS) {
      return null;
    }
    // Plans saved by an older version of this page: drop rather than crash.
    if (
      stored.recipes.some(
        (r) => !Array.isArray(r.shares) || !Array.isArray(r.inSeason) || !r.kind,
      )
    ) {
      return null;
    }
    return stored;
  } catch {
    return null;
  }
}

async function readError(response: Response, fallback: string): Promise<string> {
  const data = await response.json().catch(() => null);
  return data?.error || fallback;
}

interface WeeklyPlannerProps {
  onAddToSavedList: (recipeIds: number[]) => Promise<void>;
}

export const WeeklyPlanner = ({ onAddToSavedList }: WeeklyPlannerProps) => {
  const [plan, setPlan] = useState<PlannedRecipe[]>([]);
  const [addedIds, setAddedIds] = useState<Set<number>>(new Set());
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [planLoaded, setPlanLoaded] = useState(false);
  const monthName = new Date().toLocaleString("en-GB", { month: "long" });

  // Keep the current plan across refreshes.
  useEffect(() => {
    const stored = loadStoredPlan();
    if (stored) {
      setPlan(stored.recipes);
      setAddedIds(new Set(stored.acceptedIds));
    }
    setPlanLoaded(true);
  }, []);

  useEffect(() => {
    if (!planLoaded) return;
    if (plan.length === 0) {
      localStorage.removeItem(PLAN_STORAGE_KEY);
      return;
    }
    const stored: StoredPlan = {
      recipes: plan,
      acceptedIds: Array.from(addedIds),
      savedAt: Date.now(),
    };
    localStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(stored));
  }, [plan, addedIds, planLoaded]);

  const fetchHistory = useCallback(async () => {
    try {
      const response = await apiFetch("/api/weekly-planner/reset");
      if (!response.ok) return;
      const data = await response.json();
      setHistory(data.usedRecipes ?? []);
    } catch (err) {
      console.error("Error fetching planner history:", err);
    }
  }, []);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const generate = async () => {
    setIsGenerating(true);
    setError(null);
    try {
      const response = await apiFetch("/api/weekly-planner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!response.ok) {
        throw new Error(
          response.status === 404
            ? "Add a few recipes to your library first, then plan the week."
            : await readError(response, "Couldn’t plan the week. Try again."),
        );
      }
      const data = await response.json();
      setPlan(data.recipes);
      setAddedIds(new Set());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn’t plan the week. Try again.");
    } finally {
      setIsGenerating(false);
    }
  };

  const add = async (recipeIds: number[], target: PendingAction["recipeId"]) => {
    setPending({ recipeId: target, kind: "add" });
    setError(null);
    try {
      await Promise.all(
        recipeIds.map((recipeId) =>
          apiFetch("/api/weekly-plan-history", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ recipeId, status: "accepted" }),
          }),
        ),
      );
      await onAddToSavedList(recipeIds);
      setAddedIds((prev) => {
        const next = new Set(prev);
        recipeIds.forEach((id) => next.add(id));
        return next;
      });
      fetchHistory();
    } catch (err) {
      console.error("Error adding to list:", err);
      setError("Couldn’t add to your list. Try again.");
    } finally {
      setPending(null);
    }
  };

  const swap = async (recipeId: number) => {
    setPending({ recipeId, kind: "swap" });
    setError(null);
    try {
      const response = await apiFetch("/api/weekly-planner/swap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planIds: plan.map((r) => r.id), replaceId: recipeId }),
      });
      if (!response.ok) {
        throw new Error(
          response.status === 409
            ? "No other recipes left to swap in."
            : await readError(response, "Couldn’t swap that recipe. Try again."),
        );
      }
      const data = await response.json();
      setPlan(data.recipes);
      fetchHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn’t swap that recipe. Try again.");
    } finally {
      setPending(null);
    }
  };

  const clearHistory = async () => {
    const response = await apiFetch("/api/weekly-planner/reset", { method: "POST" });
    if (!response.ok) {
      setError("Couldn’t clear the history. Try again.");
      return;
    }
    await fetchHistory();
  };

  if (!planLoaded) return null;

  return (
    <div className={`mx-auto max-w-2xl bg-white ${plan.length > 0 ? PLAN_BAR_SPACE : ""}`}>
      <PlanView
        plan={plan}
        addedIds={addedIds}
        pending={pending}
        isGenerating={isGenerating}
        error={error}
        monthName={monthName}
        onGenerate={generate}
        onAdd={(id) => add([id], id)}
        onAddAll={() =>
          add(
            plan.filter((r) => !addedIds.has(r.id)).map((r) => r.id),
            "all",
          )
        }
        onSwap={swap}
      />
      <PlanHistory entries={history} onClear={clearHistory} />
    </div>
  );
};
