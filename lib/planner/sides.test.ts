import { describe, expect, it } from "vitest";
import { pairSides, scorePairing, MainForSide, SideCandidate } from "./sides";
import { dishTypesOf, isSideDish, proteinsOf } from "./features";
import { WEEKLY_PLANNER_WEIGHTS as W } from "../weekly-planner-weights";

const map = (...names: string[]) => new Map(names.map((n) => [n, n]));

const main = (
  id: number,
  title: string,
  vegetables: string[] = [],
  reuse: string[] = [],
): MainForSide => ({
  id,
  vegetables: map(...vegetables),
  reuse: map(...reuse),
  dishTypes: dishTypesOf(title),
});

const side = (
  id: number,
  title: string,
  {
    score = 30,
    vegetables = [] as string[],
    reuse = [] as string[],
    inSeason = [] as string[],
  } = {},
): SideCandidate => ({
  id,
  score,
  vegetables: map(...vegetables),
  reuse: map(...reuse),
  dishTypes: dishTypesOf(title),
  inSeason,
});

describe("isSideDish", () => {
  const isSide = (title: string, ingredients: string[] = []) =>
    isSideDish(title, proteinsOf(ingredients), dishTypesOf(title));

  it.each([
    "Spinach Ohitashi (Japanese Spinach Salad) ほうれん草のお浸し",
    "Namasu (Daikon and Carrot Salad) 紅白なます",
    "Spinach and Mushroom Miso Soup ほうれん草と椎茸の味噌汁",
    "Japanese Simmered Kabocha かぼちゃの煮物",
  ])("side: %s", (title) => {
    expect(isSide(title)).toBe(true);
  });

  it.each([
    ["Homemade Udon Noodles (Video) 手打ちうどん", []],
    ["Homemade Inari Age - Just One Cookbook", ["aburaage"]],
    ["Miso Chicken 鶏肉の甘辛味噌焼き", ["chicken thigh"]],
  ])("not a side: %s", (title, ingredients) => {
    expect(isSide(title, ingredients)).toBe(false);
  });
});

describe("scorePairing", () => {
  it("favours a vegetable side for a main with little vegetable, and says so", () => {
    const gyudon = main(1, "Gyudon (Japanese Beef Rice Bowl)", ["onion"]);
    const ohitashi = side(2, "Spinach Ohitashi", {
      vegetables: ["spinach"],
      inSeason: ["spinach"],
    });
    const tamagoyaki = side(3, "Tamagoyaki");
    const withVeg = scorePairing(gyudon, ohitashi, new Set());
    expect(withVeg.reason).toBe("adds spinach");
    expect(withVeg.value).toBeGreaterThan(scorePairing(gyudon, tamagoyaki, new Set()).value);
  });

  it("mentions a perishable the week already buys", () => {
    const salmon = main(1, "Miso Butter Salmon", ["shimeji", "shiitake"]);
    const namasu = side(2, "Namasu (Daikon and Carrot Salad)", {
      vegetables: ["daikon", "carrot"],
      reuse: ["daikon"],
    });
    expect(scorePairing(salmon, namasu, new Set(["daikon"])).reason).toBe("uses the daikon too");
  });

  it("doesn't pair a soup with a noodle soup, but does with a stir-fried noodle dish", () => {
    const misoSoup = side(2, "Spinach and Mushroom Miso Soup", { vegetables: ["spinach"] });
    const kakeUdon = main(1, "Udon Noodle Soup (Kake Udon)");
    const nikomiUdon = main(1, "Miso Nikomi Udon");
    const yakiUdon = main(1, "Yaki Udon (Stir-Fried Udon Noodles)");
    const penalty = (m: MainForSide) =>
      scorePairing(yakiUdon, misoSoup, new Set()).value -
      scorePairing(m, misoSoup, new Set()).value;
    expect(penalty(kakeUdon)).toBe(-W.sameDishTypePenalty);
    expect(penalty(nikomiUdon)).toBe(-W.sameDishTypePenalty);
  });
});

describe("pairSides", () => {
  it("gives each main a different side, best pairs first", () => {
    const mains = [
      main(1, "Gyudon", ["onion"]),
      main(2, "Keema Curry", ["onion", "carrot", "celery"]),
    ];
    const sides = [
      side(10, "Spinach Ohitashi", { vegetables: ["spinach"] }),
      side(11, "Celery Sunomono", { vegetables: ["celery"] }),
    ];
    const pairs = pairSides(mains, sides);
    expect(pairs.get(1)?.sideId).toBe(10);
    expect(pairs.get(2)?.sideId).toBe(11);
  });

  it("leaves a main without a side rather than reusing one or pairing badly", () => {
    const mains = [main(1, "Gyudon", ["onion"]), main(2, "Oyakodon", ["onion"])];
    const pairs = pairSides(mains, [side(10, "Spinach Ohitashi", { vegetables: ["spinach"] })]);
    expect(pairs.size).toBe(1);

    const poor = side(11, "Japanese Pickled Cabbage", { score: W.sideMinScore - 50 });
    expect(pairSides([main(3, "Karaage")], [poor]).size).toBe(0);
  });

  it("is deterministic", () => {
    const mains = [main(1, "Gyudon", ["onion"]), main(2, "Teriyaki Salmon")];
    const sides = [
      side(10, "Namasu", { vegetables: ["daikon"] }),
      side(11, "Gomaae", { vegetables: ["spinach"] }),
    ];
    expect(pairSides(mains, sides)).toEqual(pairSides(mains, sides));
  });
});
