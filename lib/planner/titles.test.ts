import { describe, expect, it } from "vitest";
import { displayTitle } from "./titles";

describe("displayTitle", () => {
  // Real titles from the library.
  it.each([
    [
      "Yaki Udon (Stir-Fried Udon Noodles) (Video) 焼きうどん",
      "Yaki Udon (Stir-Fried Udon Noodles) 焼きうどん",
    ],
    ["Beef Mince Gyū Don – Hiroko's Recipes", "Beef Mince Gyū Don"],
    ["Celery Sunomono Recipe – Japanese Cooking 101", "Celery Sunomono Recipe"],
    ["Homemade Inari Age - Just One Cookbook", "Homemade Inari Age"],
    [
      "Buta Kakuni (Japanese Braised Pork) | cookeatworld.com",
      "Buta Kakuni (Japanese Braised Pork)",
    ],
    ["Haricots verts sautés à l'ail - Au Fil du Thym", "Haricots verts sautés à l'ail"],
    [
      "What Is Udon and Popular Udon Recipes | We Love Japanese Food",
      "What Is Udon and Popular Udon Recipes",
    ],
  ])("%s", (raw, expected) => {
    expect(displayTitle(raw)).toBe(expected);
  });

  it("keeps a dash that is part of the name", () => {
    expect(displayTitle("10 Minute Meal – Niku Miso")).toBe("10 Minute Meal – Niku Miso");
    expect(displayTitle("Soy-Glazed Eggplant Donburi 茄子の甘辛丼")).toBe(
      "Soy-Glazed Eggplant Donburi 茄子の甘辛丼",
    );
  });

  it("handles missing titles", () => {
    expect(displayTitle(null)).toBe("Untitled recipe");
    expect(displayTitle("  (Video) ")).toBe("Untitled recipe");
  });
});
