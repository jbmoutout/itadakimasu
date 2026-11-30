import { describe, expect, it } from "vitest";
import { dishTypesOf, isMainDish, isPlannable, proteinsOf, reuseKey, titleKey } from "./features";

describe("reuseKey", () => {
  it.each([
    ["napa cabbage", "napa cabbage"],
    ["chinese cabbage", "napa cabbage"],
    ["daikon radish", "daikon"],
    ["kabocha squash", "winter squash"],
    ["shiitake mushroom", "shiitake"],
    ["shiitake", "shiitake"],
    ["shimeji mushroom", "shimeji"],
    ["shiso leaves", "shiso"],
    ["silken tofu", "tofu"],
    ["aburaage", "aburaage"],
    ["kamaboko", "fish cake"],
    ["mitsuba", "mitsuba"],
  ])("perishable %s → %s", (name, key) => {
    expect(reuseKey(name)).toBe(key);
  });

  it.each(["onion", "garlic", "ginger", "green onion", "carrot", "potato", "soy sauce", "dashi", "pork belly", "rice", "tomato paste"])(
    "staple, pantry or meat is not tracked for reuse: %s",
    (name) => {
      expect(reuseKey(name)).toBeNull();
    }
  );
});

describe("proteinsOf", () => {
  it("finds main proteins and ignores stocks/sauces", () => {
    expect(proteinsOf(["chicken thigh", "egg", "dashi"])).toEqual(new Set(["chicken"]));
    expect(proteinsOf(["ground beef and pork combination"])).toEqual(new Set(["beef", "pork"]));
    expect(proteinsOf(["salmon fillet", "shrimp"])).toEqual(new Set(["fish", "seafood"]));
    expect(proteinsOf(["chicken stock", "fish sauce", "beef stock", "chicken bouillon powder"])).toEqual(new Set());
  });
});

describe("dishTypesOf", () => {
  // Titles from the real library.
  it.each([
    ["Japanese Chicken Curry (Video) チキンカレー", ["curry"]],
    ["Curry Udon (Video) カレーうどん", ["curry", "udon", "noodle"]],
    ["Beef Mince Gyū Don – Hiroko's Recipes", ["rice bowl"]],
    ["Oyakodon (Chicken and Egg Rice Bowl) (Video) 親子丼", ["rice bowl"]],
    ["Karaage (Japanese Fried Chicken) (Video) 唐揚げ", ["deep-fried"]],
    ["Kabocha Croquettes (Korokke) かぼちゃコロッケ", ["deep-fried"]],
    ["Spicy Shrimp Stir-Fry (Ebi Chili) (Video) エビチリ", ["stir-fry"]],
    ["Soba Noodle Salad (Video) 蕎麦サラダ", ["soba", "salad", "noodle"]],
    ["Miso Butter Salmon 味噌バターサーモン", []],
  ])("%s", (title, types) => {
    expect(dishTypesOf(title)).toEqual(new Set(types));
  });
});

describe("isPlannable", () => {
  it.each([
    ["Homemade Tonkatsu Sauce とんかつソース", 4, false],
    ["Wafu Dressing (Japanese Salad Dressing) 和風ドレッシング", 8, false],
    ["How to Cook Japanese Rice in a Pot on the Stove (Video)", 1, false],
    ["What Is Udon and Popular Udon Recipes | We Love Japanese Food", 0, false],
    [null, 0, false],
    ["Karaage (Japanese Fried Chicken)", 0, false],
    ["Minced Meat & Veggies with Teriyaki Sauce – Hiroko's Recipes", 7, true],
    ["Japanese Spinach Salad with Sesame Dressing (Gomaae) (Video) 胡麻和え", 2, true],
    ["Keema Curry キーマカレー", 13, true],
  ] as const)("%s (%i ingredients) → %s", (title, count, expected) => {
    expect(isPlannable(title, count)).toBe(expected);
  });
});

describe("titleKey", () => {
  it("matches the same recipe saved twice and ignores (Video)", () => {
    expect(titleKey("Gyudon (Japanese Beef Rice Bowl) (Video) 牛丼")).toBe(
      titleKey("Gyudon (Japanese Beef Rice Bowl) 牛丼")
    );
    expect(titleKey("Gyudon")).not.toBe(titleKey("Butadon"));
  });
});

describe("isMainDish", () => {
  const main = (title: string, proteins: string[] = []) =>
    isMainDish(title, new Set(proteins), dishTypesOf(title));

  it.each([
    ["Miso Chicken 鶏肉の甘辛味噌焼き", ["chicken"]],
    ["Kitsune Udon (Video) きつねうどん", []],
    ["Japanese Fried Rice (Yakimeshi) (Video) 焼き飯", []],
    ["Stir-Fried Vegetables (Yasai Itame) (Video) 野菜炒め", []],
    ["Wonton Soup (Video) ワンタンスープ", ["pork"]],
  ])("main: %s", (title, proteins) => {
    expect(main(title, proteins)).toBe(true);
  });

  it.each([
    ["Celery Sunomono Recipe – Japanese Cooking 101", []],
    ["Simmered Shiitake Mushrooms (Fukumeni) 椎茸の含め煮", []],
    ["Spinach and Mushroom Miso Soup ほうれん草と椎茸の味噌汁", []],
    ["Namasu (Daikon and Carrot Salad) 紅白なます", []],
    ["Homemade Inari Age - Just One Cookbook", ["tofu"]],
    ["Homemade Udon Noodles (Video) 手打ちうどん", []],
  ])("side or component: %s", (title, proteins) => {
    expect(main(title, proteins)).toBe(false);
  });
});
