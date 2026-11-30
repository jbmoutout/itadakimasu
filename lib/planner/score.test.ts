import { describe, expect, it } from "vitest";
import { seasonScore, summarizeSeason } from "./score";
import { seasonMonthsFor } from "@/lib/seasons/match";
import { WEEKLY_PLANNER_WEIGHTS as W } from "@/lib/weekly-planner-weights";

const ing = (name: string) => ({ name, months: seasonMonthsFor(name) });
const NOVEMBER = 11;

describe("summarizeSeason / seasonScore", () => {
  const winterNabe = [ing("napa cabbage"), ing("leek"), ing("shiitake mushroom"), ing("dashi"), ing("miso")];
  const summerSalad = [ing("tomato"), ing("cucumber"), ing("green onion"), ing("sesame seed")];
  const pantryOnly = [ing("rice"), ing("egg"), ing("dashi"), ing("soy sauce")];

  it("lists in- and out-of-season produce, ignoring neutral items", () => {
    expect(summarizeSeason(winterNabe, NOVEMBER)).toEqual({
      inSeason: ["napa cabbage", "leek"],
      outOfSeason: [],
    });
    expect(summarizeSeason(summerSalad, NOVEMBER)).toEqual({
      inSeason: [],
      outOfSeason: ["tomato", "cucumber"],
    });
  });

  it("ranks a seasonal dish above a pantry dish above an out-of-season dish", () => {
    const score = (r: typeof winterNabe) => seasonScore(summarizeSeason(r, NOVEMBER));
    expect(score(winterNabe)).toBeGreaterThan(score(pantryOnly));
    expect(score(pantryOnly)).toBe(0);
    expect(score(summerSalad)).toBeLessThan(score(pantryOnly));
  });

  it("caps the in-season bonus so long ingredient lists don't dominate", () => {
    const many = { inSeason: ["a", "b", "c", "d", "e", "f"], outOfSeason: [] };
    expect(seasonScore(many)).toBe(W.inSeasonMaxCounted * W.inSeasonBonus);
  });

  it("flips with the month: the summer salad wins in July", () => {
    const score = (r: typeof winterNabe) => seasonScore(summarizeSeason(r, 7));
    expect(score(summerSalad)).toBeGreaterThan(score(winterNabe));
  });
});
