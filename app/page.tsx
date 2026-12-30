"use client";

import { useEffect, useState, useCallback } from "react";
import { SavedLists } from "./components/shopping/SavedLists";
import { Header } from "./components/layout/Header";
import { LoadingOverlay } from "./components/common/LoadingOverlay";
import { AuthScreen } from "./components/auth/AuthScreen";
import { useRouter } from "next/navigation";
import type { SavedList, SavedIngredient, Recipe } from "@/types";
import { apiFetch } from "./lib/api-fetch";

/** A list once `recipeId` is done, as the server will have it (see the DELETE route). */
function withoutRecipe(list: SavedList, recipeId: number): SavedList {
  const done = list.recipes.find((recipe) => recipe.id === recipeId);
  if (!done) return list;
  const recipes = list.recipes.filter((recipe) => recipe.id !== recipeId);
  const ids = (recipe: Recipe) => recipe.ingredients.map((i) => i.ingredient.id);
  const stillNeeded = new Set(recipes.flatMap(ids));
  const removed = new Set(ids(done).filter((id) => !stillNeeded.has(id)));
  return {
    ...list,
    recipes,
    ingredients: list.ingredients.filter((i) => !removed.has(i.ingredient.id)),
  };
}

export default function CookingPage() {
  const router = useRouter();
  // Assumed until the API answers 401: no separate session check to wait for.
  const [isLoggedIn, setIsLoggedIn] = useState(true);
  const [savedLists, setSavedLists] = useState<SavedList[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const handleLogout = useCallback(async () => {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } catch (error) {
      console.error("Logout error:", error);
    }
    setIsLoggedIn(false);
    setSavedLists([]);
  }, []);

  const fetchSavedLists = useCallback(async () => {
    try {
      const res = await apiFetch("/api/saved-lists");

      if (res.status === 401) {
        setSavedLists([]);
        setIsLoggedIn(false);
        return;
      }

      if (!res.ok) throw new Error("Failed to fetch saved lists");

      const data = await res.json();
      setSavedLists(data);

      if (!data[0]?.recipes.length) {
        router.push("/recipes"); // keep the loader until that page shows
        return;
      }
      setIsLoading(false);
    } catch (error) {
      console.error("Error fetching saved lists:", error);
      setIsLoading(false);
    }
  }, [router]);

  useEffect(() => {
    if (isLoggedIn) {
      fetchSavedLists();
    }
  }, [isLoggedIn, fetchSavedLists]);

  const handleLogin = () => {
    setIsLoading(true);
    setIsLoggedIn(true);
  };

  const handleToggleIngredient = async (
    listId: number,
    ingredientId: number
  ) => {
    try {
      const currentList = savedLists.find((list) => list.id === listId);
      const currentIngredient = currentList?.ingredients.find(
        (ingredient: SavedIngredient) => ingredient.id === ingredientId
      );
      if (!currentIngredient) return;

      const res = await apiFetch("/api/saved-lists", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ingredientId,
          checked: !currentIngredient.checked,
        }),
      });

      if (!res.ok) throw new Error("Failed to update ingredient");

      const updatedIngredient = await res.json();
      setSavedLists((prev) =>
        prev.map((list) =>
          list.id === listId
            ? {
                ...list,
                ingredients: list.ingredients.map(
                  (ingredient: SavedIngredient) =>
                    ingredient.id === ingredientId
                      ? updatedIngredient
                      : ingredient
                ),
              }
            : list
        )
      );
    } catch (error) {
      console.error("Error updating ingredient:", error);
      const { checked } =
        savedLists
          .find((list) => list.id === listId)
          ?.ingredients.find((i: SavedIngredient) => i.id === ingredientId) ?? {};
      if (checked !== undefined) {
        setSavedLists((prev) =>
          prev.map((list) => ({
            ...list,
            ingredients: list.ingredients.map((i: SavedIngredient) =>
              i.id === ingredientId ? { ...i, checked } : i
            ),
          }))
        );
      }
      alert("Failed to update ingredient. Please try again.");
    }
  };

  const handleToggleRecipeStar = async (recipeId: number) => {
    try {
      const res = await apiFetch(`/api/recipes/${recipeId}/star`, {
        method: "PATCH",
      });

      if (!res.ok) throw new Error("Failed to update recipe star");

      const updatedRecipe = await res.json();
      setSavedLists((prev) =>
        prev.map((list) => ({
          ...list,
          recipes: list.recipes.map((recipe: Recipe) =>
            recipe.id === recipeId ? updatedRecipe : recipe
          ),
        }))
      );
    } catch (error) {
      console.error("Error updating recipe star:", error);
      alert("Failed to update recipe star. Please try again.");
    }
  };

  const handleRemoveRecipe = async (listId: number, recipeId: number) => {
    setSavedLists((prev) =>
      prev.map((list) => (list.id === listId ? withoutRecipe(list, recipeId) : list))
    );
    try {
      const res = await apiFetch(
        `/api/saved-lists/${listId}/recipes/${recipeId}`,
        { method: "DELETE" }
      );

      if (!res.ok) throw new Error("Failed to remove recipe");
    } catch (error) {
      console.error("Error removing recipe:", error);
      alert("Failed to remove recipe. Please try again.");
      await fetchSavedLists(); // back to what the server has
    }
  };

  if (!isLoggedIn) {
    return <AuthScreen onLogin={handleLogin} />;
  }

  if (isLoading) {
    return <LoadingOverlay />;
  }

  return (
    <main className="min-h-screen bg-gray-50">
      <Header onLogout={handleLogout} />
      <div className="flex flex-col">
        <div className="w-full bg-white">
          <SavedLists
            savedLists={savedLists}
            onToggleIngredient={handleToggleIngredient}
            onToggleRecipeStar={handleToggleRecipeStar}
            onRemoveRecipe={handleRemoveRecipe}
            onUpdateLists={setSavedLists}
          />
        </div>
      </div>
    </main>
  );
}
