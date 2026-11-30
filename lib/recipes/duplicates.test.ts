import { describe, expect, it } from "vitest";
import { planDuplicateMerges, sourceKey, DuplicateCandidate } from "./duplicates";

const recipe = (
  id: number,
  url: string,
  originUrl: string | null,
  extra: Partial<DuplicateCandidate> = {},
) => ({
  id,
  url,
  originUrl,
  starred: false,
  savedListCount: 0,
  historyCount: 0,
  ...extra,
});

describe("sourceKey", () => {
  it("treats a print view and its article as the same source", () => {
    // Real pair from the library.
    expect(sourceKey({ url: "https://www.justonecookbook.com/gyudon/", originUrl: null })).toBe(
      sourceKey({
        url: "https://www.justonecookbook.com/wprm_print/60648",
        originUrl: "https://www.justonecookbook.com/gyudon/",
      }),
    );
  });

  it("ignores www, trailing slash, case, query and hash", () => {
    expect(sourceKey({ url: "https://www.Site.com/Recipe/?utm=x#top", originUrl: null })).toBe(
      "site.com/recipe",
    );
  });

  it("keeps different pages apart", () => {
    expect(sourceKey({ url: "https://site.com/a", originUrl: null })).not.toBe(
      sourceKey({ url: "https://site.com/b", originUrl: null }),
    );
  });
});

describe("planDuplicateMerges", () => {
  it("returns nothing when every recipe is unique", () => {
    expect(
      planDuplicateMerges([recipe(1, "https://a.com/x", null), recipe(2, "https://a.com/y", null)]),
    ).toEqual([]);
  });

  it("keeps the starred copy, then the one in more lists, then the oldest", () => {
    const yakiUdon = [
      recipe(75, "https://jo.com/wprm_print/yaki-udon", "https://jo.com/yaki-udon/", {
        starred: true,
        savedListCount: 1,
      }),
      recipe(10, "https://jo.com/wprm_print/57830", "https://jo.com/yaki-udon/", {
        starred: true,
        savedListCount: 2,
      }),
    ];
    expect(planDuplicateMerges(yakiUdon)).toEqual([{ keepId: 10, removeIds: [75] }]);

    const starredWins = [
      recipe(1, "https://a.com/x", null, { savedListCount: 3 }),
      recipe(2, "https://a.com/x/", null, { starred: true }),
    ];
    expect(planDuplicateMerges(starredWins)).toEqual([{ keepId: 2, removeIds: [1] }]);

    const oldestWins = [
      recipe(92, "https://a.com/p/x", "https://a.com/x"),
      recipe(13, "https://a.com/x", null),
    ];
    expect(planDuplicateMerges(oldestWins)).toEqual([{ keepId: 13, removeIds: [92] }]);
  });
});
