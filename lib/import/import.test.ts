import { describe, expect, it } from "vitest";
import { parseStructuredIngredients, splitIngredientLine } from "./structured";
import { cleanIngredientName, normalizeRawIngredient, parseAmount } from "./normalize";
import { finalizeIngredients, isExcludedIngredient } from "./extract";
import { ingredientSection } from "./claude";

const wprmRow = (amount: string, unit: string, name: string, notes = "") => `
  <li class="wprm-recipe-ingredient">
    <span class="wprm-recipe-ingredient-amount">${amount}</span>
    <span class="wprm-recipe-ingredient-unit">${unit}</span>
    <span class="wprm-recipe-ingredient-name">${name}</span>
    <span class="wprm-recipe-ingredient-notes">${notes}</span>
  </li>`;

describe("parseStructuredIngredients", () => {
  it("reads WP Recipe Maker fields (Just One Cookbook, cookeatworld)", () => {
    const html = `<ul>${wprmRow("½", "", "yellow onion", "(3.5 oz, 100 g)")}${wprmRow("6", "oz", "thinly sliced pork belly")}</ul>`;
    expect(parseStructuredIngredients(html)).toEqual({
      source: "wprm",
      ingredients: [
        { amount: "½", unit: "", name: "yellow onion", notes: "(3.5 oz, 100 g)" },
        { amount: "6", unit: "oz", name: "thinly sliced pork belly", notes: "" },
      ],
    });
  });

  it("reads schema.org JSON-LD, including inside @graph", () => {
    const ld = {
      "@context": "https://schema.org",
      "@graph": [
        { "@type": "WebPage", name: "x" },
        {
          "@type": "Recipe",
          recipeIngredient: ["2 Tbsp soy sauce (or tamari)", "1 ½ cups dashi", "3 green onions"],
        },
      ],
    };
    const result = parseStructuredIngredients(
      `<script type="application/ld+json">${JSON.stringify(ld)}</script>`,
    );
    expect(result?.source).toBe("json-ld");
    expect(result?.ingredients).toEqual([
      { amount: "2", unit: "Tbsp", name: "soy sauce", notes: "(or tamari)" },
      { amount: "1 ½", unit: "cups", name: "dashi", notes: "" },
      { amount: "3", unit: "", name: "green onions", notes: "" },
    ]);
  });

  it("reads microdata", () => {
    const html = `<li itemprop="recipeIngredient">200 g napa cabbage</li>`;
    expect(parseStructuredIngredients(html)?.ingredients[0]).toMatchObject({
      amount: "200",
      unit: "g",
      name: "napa cabbage",
    });
  });

  it("returns null for a page without structure (Hiroko's Recipes)", () => {
    const html = `<p>Ingredients 1 large Continental Cucumber *about 280g2 stalks Calery</p>`;
    expect(parseStructuredIngredients(html)).toBeNull();
    expect(
      parseStructuredIngredients(`<script type="application/ld+json">{not json</script>`),
    ).toBeNull();
  });
});

describe("splitIngredientLine", () => {
  it("reads mixed numbers", () => {
    expect(splitIngredientLine("1 1/2 cups dashi")).toMatchObject({
      amount: "1 1/2",
      unit: "cups",
      name: "dashi",
    });
  });

  it("only takes a unit when there's an amount", () => {
    expect(splitIngredientLine("Cloves of garlic")).toMatchObject({
      amount: "",
      unit: "",
      name: "Cloves of garlic",
    });
    expect(splitIngredientLine("2 cloves garlic")).toMatchObject({
      amount: "2",
      unit: "cloves",
      name: "garlic",
    });
  });
});

describe("cleanIngredientName", () => {
  // Raw names from Just One Cookbook / cookeatworld pages.
  it.each([
    ["thinly sliced pork belly", "pork belly"],
    ["green onions/scallions", "green onion"],
    ["shiitake mushrooms", "shiitake mushroom"],
    ["yellow onion", "onion"],
    ["green cabbage", "cabbage"],
    ["red cabbage", "red cabbage"],
    ["napa cabbage", "napa cabbage"],
    ["kabocha squash", "kabocha squash"],
    ["Japanese short-grain rice", "rice"],
    ["toasted white sesame seeds", "sesame seed"],
    ["unsalted butter", "butter"],
    ["Japanese or Korean chili flakes", "chili flake"],
    ["soft or medium-firm tofu", "soft tofu"],
    ["boneless, skinless chicken thighs", "chicken thigh"],
    ["garlic, minced", "garlic"],
    ["ground pork", "ground pork"],
    ["dried shiitake mushrooms", "dried shiitake mushroom"],
    ["topping of your choice", ""],
    ["crushed red pepper (red pepper flakes)", "red pepper flake"],
    ["Frozen udon noodles for 1", "udon noodle"],
    ["frozen green peas", "pea"],
    ["real crabmeat", "crabmeat"],
  ])("%s → %s", (raw, expected) => {
    expect(cleanIngredientName(raw)).toBe(expected);
  });
});

describe("parseAmount", () => {
  it.each([
    ["½", 0.5],
    ["1 ½", 1.5],
    ["2½", 2.5],
    ["1/2", 0.5],
    ["2–3", 2],
    ["0.5", 0.5],
    ["", null],
    ["a few", null],
  ])("%s → %s", (amount, expected) => {
    expect(parseAmount(amount)).toBe(expected);
  });

  it("normalises units and keeps unknown ones", () => {
    expect(normalizeRawIngredient({ amount: "1", unit: "Tbsp", name: "mirin", notes: "" })).toEqual(
      { name: "mirin", quantity: 1, unit: "tbsp" },
    );
    expect(
      normalizeRawIngredient({ amount: "2", unit: "leaves", name: "green cabbage", notes: "" }),
    ).toEqual({ name: "cabbage", quantity: 2, unit: "leaves" });
  });
});

describe("finalizeIngredients", () => {
  it("excludes pantry basics, including qualified forms, but not bell pepper", () => {
    expect(isExcludedIngredient("soy sauce")).toBe(true);
    expect(isExcludedIngredient("diamond crystal kosher salt")).toBe(true);
    expect(isExcludedIngredient("ground black pepper")).toBe(true);
    expect(isExcludedIngredient("red bell pepper")).toBe(false);
  });

  it("merges repeats: same unit adds up, different unit keeps the first", () => {
    expect(
      finalizeIngredients([
        { name: "ginger", quantity: 5, unit: "slice" },
        { name: "ginger", quantity: 1, unit: "slice" },
        { name: "milk", quantity: 0.5, unit: "cup" },
        { name: "milk", quantity: 1, unit: "tbsp" },
        { name: "", quantity: 1, unit: null },
        { name: "water", quantity: 2, unit: "cup" },
      ]),
    ).toEqual([
      { name: "ginger", quantity: 6, unit: "slice" },
      { name: "milk", quantity: 0.5, unit: "cup" },
    ]);
  });
});

describe("ingredientSection", () => {
  it("cuts the ingredient list out of an unstructured page", () => {
    const html = `<body><nav>Home Recipes</nav><p>This salad is quick.</p><p>Makes 4 Servings Ingredients 1 large Cucumber 2 stalks Celery Method Cut Cucumber in half.</p><footer>© Hiroko</footer></body>`;
    expect(ingredientSection(html)).toBe("Ingredients 1 large Cucumber 2 stalks Celery ");
  });
});
