import { describe, expect, it } from "vitest";
import { formatAmount, listAmounts } from "./ingredients";

const recipe = (...rows: Array<[number, number | null, string | null]>) => ({
  ingredients: rows.map(([ingredientId, quantity, unit]) => ({ ingredientId, quantity, unit })),
});
const amount = (...rows: Array<[number | null, string | null]>) =>
  listAmounts(rows.map(([q, u]) => recipe([1, q, u]))).get(1);

describe("listAmounts", () => {
  it("adds the same ingredient over recipes", () => {
    expect(amount([2, "clove"], [3, "cloves"])).toEqual({ quantity: 5, unit: "clove" });
    expect(amount([1, "pc"], [2, null], [1, "unit"])).toEqual({ quantity: 4, unit: "" });
  });

  it("converts units of the same kind, in the unit of the largest amount", () => {
    expect(amount([1, "tbsp"], [0.5, "cup"])).toEqual({ quantity: 0.56, unit: "cup" });
    expect(amount([500, "g"], [1, "lb"])).toEqual({ quantity: 953.6, unit: "g" });
    expect(amount([1, "tsp"], [1, "tbsp"], [1, "cup"])).toEqual({ quantity: 1.08, unit: "cup" });
  });

  it("keeps both when units don't convert", () => {
    expect(amount([1, "head"], [200, "g"])).toEqual({ quantity: -1, unit: "1 head + 200 g" });
  });

  it("ignores missing amounts when another recipe has one", () => {
    expect(amount([null, null], [2, "stalk"])).toEqual({ quantity: 2, unit: "stalk" });
    expect(amount([0, ""], [null, null])).toEqual({ quantity: 0, unit: "" });
  });

  it("has exactly what the recipes need", () => {
    expect(Array.from(listAmounts([recipe([1, 1, "g"], [2, 1, "g"]), recipe([3, 1, "g"])]).keys())).toEqual([1, 2, 3]);
    expect(listAmounts([]).size).toBe(0);
  });
});

describe("formatAmount", () => {
  it.each([
    [{ quantity: 0, unit: "unit" }, ""],
    [{ quantity: 3, unit: "unit" }, "3"],
    [{ quantity: 1, unit: "clove" }, "1 clove"],
    [{ quantity: 3, unit: "clove" }, "3 cloves"],
    [{ quantity: 2, unit: "leaf" }, "2 leaves"],
    [{ quantity: 2, unit: "fillets" }, "2 fillets"],
    [{ quantity: 2, unit: "large" }, "2"],
    [{ quantity: 2, unit: "tsp." }, "2 tsp"],
    [{ quantity: 1.5, unit: "cup" }, "1.5 cups"],
    [{ quantity: 10, unit: "cl" }, "10 cl"],
    [{ quantity: 500, unit: "g" }, "500 g"],
    [{ quantity: 2, unit: "tbsp" }, "2 tbsp"],
    [{ quantity: 1 / 3, unit: "cup" }, "0.33 cup"],
    [{ quantity: -1, unit: "1 head + 200 g" }, "1 head + 200 g"],
  ])("%o → %s", (value, expected) => {
    expect(formatAmount(value)).toBe(expected);
  });
});
