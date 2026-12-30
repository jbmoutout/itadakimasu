"use client";

import { useEffect, useState } from "react";
import { Header } from "../components/layout/Header";
import { WeeklyPlanner } from "../components/recipes/WeeklyPlanner";
import { LoadingOverlay } from "../components/common/LoadingOverlay";
import { AuthScreen } from "../components/auth/AuthScreen";
import { apiFetch } from "../lib/api-fetch";

export default function WeeklyPlannerPage() {
  const [isAuthChecking, setIsAuthChecking] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  const handleLogout = async () => {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } catch (error) {
      console.error("Logout error:", error);
    }
    setIsLoggedIn(false);
  };

  useEffect(() => {
    let cancelled = false;
    apiFetch("/api/auth/me")
      .then((res) => {
        if (cancelled) return;
        setIsLoggedIn(res.ok);
        setIsAuthChecking(false);
      })
      .catch(() => {
        if (cancelled) return;
        setIsLoggedIn(false);
        setIsAuthChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogin = () => {
    setIsLoggedIn(true);
  };

  const handleAddToSavedList = async (recipeIds: number[]) => {
    const lists = await apiFetch("/api/saved-lists");
    if (!lists.ok) throw new Error("Failed to fetch saved lists");
    const [current] = await lists.json();

    // Without a listId the API creates the first list.
    const response = await apiFetch("/api/saved-lists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipeIds, listId: current?.id }),
    });
    if (!response.ok) throw new Error("Failed to add recipes to saved list");
  };

  if (isAuthChecking) {
    return <LoadingOverlay />;
  }

  if (!isLoggedIn) {
    return <AuthScreen onLogin={handleLogin} />;
  }

  return (
    <main className="min-h-screen bg-white">
      <Header onLogout={handleLogout} />
      <WeeklyPlanner onAddToSavedList={handleAddToSavedList} />
    </main>
  );
}
