import { describe, expect, it } from "vitest";
import { CALENDAR, isSeasonal } from "./calendar";
import { matchIngredient, normalizeName, seasonMonthsFor, seasonStatus } from "./match";

const keyOf = (name: string) => matchIngredient(name)?.key ?? null;

describe("matchIngredient", () => {
  // Names below are taken from the real ingredient table.
  it.each([
    ["kabocha squash", "winter squash"],
    ["pumpkin", "winter squash"],
    ["butternut squash", "winter squash"],
    ["napa cabbage", "napa cabbage"],
    ["green cabbage", "cabbage"],
    ["red cabbage", "red cabbage"],
    ["daikon radish", "daikon"],
    ["radish", "radish"],
    ["tokyo negi", "leek"],
    ["green bell pepper", "bell pepper"],
    ["iceberg lettuce", "lettuce"],
    ["haricot vert", "green bean"],
    ["snow pea", "snow pea"],
    ["pea", "pea"],
    ["sweet potato", "sweet potato"],
    ["eggplant", "eggplant"],
  ])("%s → %s", (name, key) => {
    expect(keyOf(name)).toBe(key);
  });

  it.each([
    ["Tomatoes", "tomato"],
    ["cherry tomatoes", "tomato"],
    ["Brussels sprouts", "brussels sprout"],
    ["baby spinach", "spinach"],
    ["large Japanese eggplants", "eggplant"],
    ["Poireau", "leek"],
    ["Épinards", "spinach"],
    ["courgette", "zucchini"],
    ["corn salad", "lamb's lettuce"],
    ["lamb's lettuce", "lamb's lettuce"],
  ])("normalises plurals, case, accents, French: %s → %s", (name, key) => {
    expect(keyOf(name)).toBe(key);
  });

  it.each([
    "tomato paste",
    "potato starch",
    "lemon juice",
    "pickled red ginger",
    "red pepper flakes",
    "apple cider vinegar",
    "sesame seeds",
    "applewood smoked bacon",
    "frozen peas",
    "dried red chili",
  ])("processed product is not produce: %s", (name) => {
    expect(matchIngredient(name)).toBeNull();
  });

  it.each(["raisin", "split pea", "black-eyed pea", "celery leaf", "pork belly", "dashi", "egg", "rice"])(
    "does not guess from a partial name: %s",
    (name) => {
      expect(matchIngredient(name)).toBeNull();
    }
  );

  it.each([
    ["water chestnut", "water chestnut"],
    ["garlic", "garlic"],
    ["ail", "garlic"],
    ["green onion", "green onion"],
    ["shiitake mushroom", "cultivated mushroom"],
    ["oyster mushroom", "cultivated mushroom"],
  ])("year-round produce matches its own neutral entry: %s", (name, key) => {
    expect(keyOf(name)).toBe(key);
    expect(seasonMonthsFor(name)).toEqual([]);
  });
});

describe("calendar", () => {
  it("has months in 1–12, no duplicates, and isn't secretly year-round", () => {
    for (const entry of CALENDAR.filter(isSeasonal)) {
      expect(entry.months.every((m) => Number.isInteger(m) && m >= 1 && m <= 12), entry.key).toBe(true);
      expect(new Set(entry.months).size, entry.key).toBe(entry.months.length);
      expect(entry.months.length, entry.key).toBeGreaterThan(0);
      expect(entry.months.length, entry.key).toBeLessThan(12);
    }
  });

  it("puts November produce in season and summer produce out", () => {
    expect(seasonStatus(seasonMonthsFor("kabocha squash"), 11)).toBe("in");
    expect(seasonStatus(seasonMonthsFor("leek"), 11)).toBe("in");
    expect(seasonStatus(seasonMonthsFor("tomato"), 11)).toBe("out");
    expect(seasonStatus(seasonMonthsFor("cucumber"), 11)).toBe("out");
  });
});

describe("seasonStatus", () => {
  it("is in/out from the month list", () => {
    expect(seasonStatus([6, 7, 8], 7)).toBe("in");
    expect(seasonStatus([6, 7, 8], 12)).toBe("out");
  });

  it("is neutral with no months or all twelve", () => {
    expect(seasonStatus([], 5)).toBe("neutral");
    expect(seasonStatus([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 5)).toBe("neutral");
  });
});

describe("normalizeName", () => {
  it("singularises each word", () => {
    expect(normalizeName("Shiso Leaves")).toBe("shiso leaf");
    expect(normalizeName("cherries")).toBe("cherry");
    expect(normalizeName("radishes")).toBe("radish");
    expect(normalizeName("asparagus")).toBe("asparagus");
  });
});
