"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../../../components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  AlertCircle,
  CheckCircle,
  XCircle,
  ExternalLink,
  RotateCcw,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LoadingOverlay } from "../common/LoadingOverlay";
import { apiFetch } from "../../lib/api-fetch";

interface RecipeWithAnalysis {
  id: number;
  title: string;
  description: string;
  image: string | null;
  url: string;
  starred: boolean;
  inSeason: string[];
  outOfSeason: string[];
  shares: Array<{ name: string; with: string[] }>;
  reasoning: string;
  ingredients: Array<{
    name: string;
    englishName: string | null;
    season: "in" | "out" | "neutral";
    isSeasonal: boolean;
  }>;
}

interface UsedRecipe {
  id: number;
  title: string;
  image: string | null;
  url: string;
  status: string;
  planDate: string;
}

const PLAN_STORAGE_KEY = "itadakimasu:weekly-plan";
const PLAN_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

interface StoredPlan {
  recipes: RecipeWithAnalysis[];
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
    // Plans saved before shares/inSeason existed: drop rather than crash.
    if (stored.recipes.some((r) => !Array.isArray(r.shares))) return null;
    return stored;
  } catch {
    return null;
  }
}

interface WeeklyPlannerProps {
  onAddToSavedList: (recipeIds: number[]) => Promise<void>;
}

export const WeeklyPlanner = ({ onAddToSavedList }: WeeklyPlannerProps) => {
  const [weeklyPlan, setWeeklyPlan] = useState<RecipeWithAnalysis[]>([]);
  const [usedRecipes, setUsedRecipes] = useState<UsedRecipe[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("plan");
  const [acceptedIds, setAcceptedIds] = useState<Set<number>>(new Set());
  const [busyId, setBusyId] = useState<number | null>(null);
  const [planLoaded, setPlanLoaded] = useState(false);

  // Keep the current plan across refreshes (it's only in memory otherwise).
  useEffect(() => {
    const stored = loadStoredPlan();
    if (stored) {
      setWeeklyPlan(stored.recipes);
      setAcceptedIds(new Set(stored.acceptedIds));
    }
    setPlanLoaded(true);
  }, []);

  useEffect(() => {
    if (!planLoaded) return;
    if (weeklyPlan.length === 0) {
      localStorage.removeItem(PLAN_STORAGE_KEY);
      return;
    }
    const stored: StoredPlan = {
      recipes: weeklyPlan,
      acceptedIds: Array.from(acceptedIds),
      savedAt: Date.now(),
    };
    localStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(stored));
  }, [weeklyPlan, acceptedIds, planLoaded]);

  const generateWeeklyPlan = async () => {
    setIsGenerating(true);
    setError(null);

    try {
      const response = await apiFetch("/api/weekly-planner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to generate weekly plan");
      }

      const data = await response.json();
      setWeeklyPlan(data.recipes);
      setAcceptedIds(new Set());
    } catch (error) {
      console.error("Error generating weekly plan:", error);
      setError(
        error instanceof Error
          ? error.message
          : "Failed to generate weekly plan"
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const fetchUsedRecipes = async () => {
    setIsLoading(true);
    try {
      const response = await apiFetch("/api/weekly-planner/reset");
      if (!response.ok) throw new Error("Failed to fetch used recipes");

      const data = await response.json();
      setUsedRecipes(data.usedRecipes);
    } catch (error) {
      console.error("Error fetching used recipes:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const resetHistory = async () => {
    if (
      !confirm(
        "Are you sure you want to reset your weekly plan history? This will clear all records of accepted, rejected, and suggested recipes."
      )
    ) {
      return;
    }

    try {
      const response = await apiFetch("/api/weekly-planner/reset", {
        method: "POST",
      });

      if (!response.ok) throw new Error("Failed to reset history");

      const data = await response.json();
      alert(
        `History reset successfully! Deleted ${data.deletedCount} records.`
      );

      await fetchUsedRecipes();
    } catch (error) {
      console.error("Error resetting history:", error);
      alert("Failed to reset history. Please try again.");
    }
  };

  const handleAcceptRecipe = async (recipeId: number) => {
    setBusyId(recipeId);
    setError(null);
    try {
      await apiFetch("/api/weekly-plan-history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipeId, status: "accepted" }),
      });

      await onAddToSavedList([recipeId]);

      // Stays in the plan so swaps keep reusing its ingredients.
      setAcceptedIds((prev) => new Set(prev).add(recipeId));
    } catch (error) {
      console.error("Error accepting recipe:", error);
      setError("Couldn't add the recipe to your list. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSwapRecipe = async (recipeId: number) => {
    setBusyId(recipeId);
    setError(null);
    try {
      const response = await apiFetch("/api/weekly-planner/swap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planIds: weeklyPlan.map((r) => r.id),
          replaceId: recipeId,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to swap recipe");
      setWeeklyPlan(data.recipes);
    } catch (error) {
      console.error("Error swapping recipe:", error);
      setError(error instanceof Error ? error.message : "Failed to swap recipe");
    } finally {
      setBusyId(null);
    }
  };

  useEffect(() => {
    fetchUsedRecipes();
  }, []);

  const renderRecipeCard = (recipe: RecipeWithAnalysis) => {
    return (
      <Card key={recipe.id} className="overflow-hidden">
        <div className="aspect-video relative bg-gray-200">
          {recipe.image ? (
            <img
              src={recipe.image}
              alt={recipe.title}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-500">
              No image available
            </div>
          )}
        </div>
        <CardHeader>
          <CardTitle className="text-lg">{recipe.title}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-gray-600">{recipe.reasoning}</p>

          {recipe.shares.length > 0 && (
            <ul className="text-sm text-emerald-800 space-y-0.5">
              {recipe.shares.map((share) => (
                <li key={share.name}>
                  Also uses <span className="font-medium">{share.name}</span>:{" "}
                  {share.with.join(", ")}
                </li>
              ))}
            </ul>
          )}

          <div className="space-y-2">
            <h4 className="text-sm font-medium">Ingredients:</h4>
            <div className="flex flex-wrap gap-1">
              {recipe.ingredients.map((ingredient, index) => (
                <Badge
                  key={index}
                  variant={ingredient.isSeasonal ? "default" : "outline"}
                  className="text-xs"
                >
                  {ingredient.name}
                </Badge>
              ))}
            </div>
          </div>

          <div className="flex gap-2">
            <Button
              onClick={() => handleAcceptRecipe(recipe.id)}
              disabled={acceptedIds.has(recipe.id) || busyId !== null}
              className="flex-1 bg-green-600 hover:bg-green-700"
              size="sm"
            >
              {acceptedIds.has(recipe.id) ? "Added to list ✓" : "Accept"}
            </Button>
            <Button
              onClick={() => handleSwapRecipe(recipe.id)}
              disabled={acceptedIds.has(recipe.id) || busyId !== null}
              variant="outline"
              size="sm"
            >
              {busyId === recipe.id ? "…" : "Swap"}
            </Button>
            <Button asChild variant="outline" size="sm" className="px-2">
              <a
                href={recipe.url}
                target="_blank"
                rel="noopener noreferrer"
                title="View Recipe"
              >
                <ExternalLink className="w-4 h-4" />
              </a>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "accepted":
        return "bg-green-100 text-green-800";
      case "rejected":
        return "bg-red-100 text-red-800";
      case "suggested":
        return "bg-blue-100 text-blue-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "accepted":
        return <CheckCircle className="w-4 h-4" />;
      case "rejected":
        return <XCircle className="w-4 h-4" />;
      case "suggested":
        return <AlertCircle className="w-4 h-4" />;
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Weekly Planner</h1>
        </div>
        <Button
          onClick={generateWeeklyPlan}
          disabled={isGenerating}
          className="bg-blue-600 hover:bg-blue-700"
        >
          {isGenerating ? "Generating..." : "Generate Plan"}
        </Button>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="plan">Weekly Plan</TabsTrigger>
          <TabsTrigger value="history">Recipe History</TabsTrigger>
        </TabsList>

        <TabsContent value="plan" className="space-y-6">
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <div className="flex">
                <AlertCircle className="h-5 w-5 text-red-400" />
                <div className="ml-3">
                  <h3 className="text-sm font-medium text-red-800">Error</h3>
                  <div className="mt-2 text-sm text-red-700">{error}</div>
                </div>
              </div>
            </div>
          )}

          {weeklyPlan.length === 0 && !isGenerating && (
            <Card>
              <CardContent className="pt-6">
                <div className="text-center py-8">
                  <h3 className="text-lg font-medium text-gray-900 mb-2">
                    No weekly plan generated yet
                  </h3>
                  <p className="text-gray-600 mb-4">
                    Click &ldquo;Generate Plan&rdquo; to get personalized recipe
                    suggestions
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          {isGenerating && <LoadingOverlay />}

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {weeklyPlan.map((recipe) => renderRecipeCard(recipe))}
          </div>
        </TabsContent>

        <TabsContent value="history" className="space-y-6">
          <div className="flex justify-between items-center">
            <h2 className="text-xl font-semibold">Recipe History</h2>
            <Button
              onClick={resetHistory}
              variant="outline"
              size="sm"
              className="flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              Reset History
            </Button>
          </div>

          {isLoading ? (
            <LoadingOverlay />
          ) : usedRecipes.length === 0 ? (
            <Card>
              <CardContent className="pt-6">
                <div className="text-center py-8">
                  <h3 className="text-lg font-medium text-gray-900 mb-2">
                    No recipe history yet
                  </h3>
                  <p className="text-gray-600">
                    Start using the weekly planner to build your recipe history
                  </p>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {usedRecipes.map((recipe) => (
                <Card
                  key={`${recipe.id}-${recipe.planDate}`}
                  className="overflow-hidden"
                >
                  <div className="aspect-video relative bg-gray-200">
                    {recipe.image ? (
                      <img
                        src={recipe.image}
                        alt={recipe.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-gray-500">
                        No image available
                      </div>
                    )}
                  </div>
                  <CardHeader>
                    <CardTitle className="text-lg">{recipe.title}</CardTitle>
                    <div className="flex items-center gap-2">
                      <Badge className={getStatusColor(recipe.status)}>
                        {getStatusIcon(recipe.status)}
                        {recipe.status}
                      </Badge>
                      <span className="text-sm text-gray-500">
                        {new Date(recipe.planDate).toLocaleDateString()}
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="w-full"
                    >
                      <a
                        href={recipe.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink className="w-4 h-4 mr-2" />
                        View Recipe
                      </a>
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
};
