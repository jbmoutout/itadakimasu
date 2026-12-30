import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { importRecipe, missingFromLibrary, pageKey } from "./import-recipe";
import { pageMetadata, printArticleUrl } from "./metadata";
import { publicFetch } from "./public-fetch";
import { saveRecipeIngredients } from "./save";

vi.mock("./public-fetch", () => ({ publicFetch: vi.fn() }));
vi.mock("./save", () => ({ saveRecipeIngredients: vi.fn() }));

const PRINT = "https://www.example.com/wprm_print/iri-dofu";
const ARTICLE = "https://www.example.com/iri-dofu/";
const ingredient = (name: string) =>
  `<li class="wprm-recipe-ingredient"><span class="wprm-recipe-ingredient-name">${name}</span></li>`;
const PRINT_HTML = `<title>Iri Dofu - Example</title><a href="${ARTICLE}">Go Back</a>${ingredient("tofu")}`;
const ARTICLE_HTML = `<meta property="og:title" content="Iri Dofu"><meta property="og:image" content="/iri.jpg">${ingredient("tofu")}`;
const CHALLENGE = "<title>Attention Required! | Cloudflare</title>";

type Row = { id: number; url: string; originUrl: string | null; ingredients: number };

function db(rows: Row[] = []) {
  const upsert = vi.fn(async (args: { create: Record<string, unknown> }) => ({
    id: 99,
    ...args.create,
  }));
  const findMany = vi.fn(async () =>
    rows.map(({ ingredients, ...r }) => ({ ...r, _count: { ingredients } })),
  );
  return { prisma: { recipe: { findMany, upsert } } as unknown as PrismaClient, upsert, findMany };
}

/** What our server gets when it fetches; anything not listed is blocked. */
function serverSees(pages: Record<string, string>) {
  vi.mocked(publicFetch).mockImplementation(
    async (url) =>
      ({ ok: url in pages, url, text: async () => pages[url] ?? CHALLENGE }) as Awaited<
        ReturnType<typeof publicFetch>
      >,
  );
}

beforeEach(() => {
  vi.mocked(saveRecipeIngredients).mockClear();
  serverSees({});
});

describe("importRecipe", () => {
  it("reads a print view and its article itself when it can", async () => {
    serverSees({ [PRINT]: PRINT_HTML, [ARTICLE]: ARTICLE_HTML });
    const { prisma, upsert } = db();
    expect(await importRecipe(prisma, 1, { url: PRINT })).toMatchObject({ status: "imported" });
    expect(upsert.mock.calls[0][0].create).toMatchObject({
      userId: 1,
      url: PRINT,
      originUrl: ARTICLE,
      title: "Iri Dofu",
      image: "https://www.example.com/iri.jpg",
    });
    expect(vi.mocked(saveRecipeIngredients).mock.calls[0][2].map((i) => i.name)).toEqual(["tofu"]);
  });

  it("asks for blocked pages one after the other, saving nothing until then", async () => {
    const { prisma, upsert } = db();
    const print = { url: PRINT, html: PRINT_HTML };
    expect(await importRecipe(prisma, 1, { url: PRINT })).toEqual({
      status: "needs-pages",
      urls: [PRINT],
    });
    expect(await importRecipe(prisma, 1, { url: PRINT, pages: [print] })).toEqual({
      status: "needs-pages",
      urls: [ARTICLE],
    });
    expect(upsert).not.toHaveBeenCalled();

    const pages = [print, { url: ARTICLE, html: ARTICLE_HTML }];
    expect(await importRecipe(prisma, 1, { url: PRINT, pages })).toMatchObject({
      status: "imported",
    });
  });

  it("uses a good copy of a page sent after a captured bot check", async () => {
    const { prisma } = db();
    const pages = [
      { url: ARTICLE, html: CHALLENGE },
      { url: ARTICLE, html: ARTICLE_HTML },
    ];
    expect(await importRecipe(prisma, 1, { url: ARTICLE, pages })).toMatchObject({
      status: "imported",
    });
  });

  it("saves the ingredients when only the article stays blocked", async () => {
    const { prisma, upsert } = db();
    const result = await importRecipe(prisma, 1, {
      url: PRINT,
      pages: [{ url: PRINT, html: PRINT_HTML }],
      final: true,
    });
    expect(result).toMatchObject({ status: "imported", pageRead: true });
    expect(upsert.mock.calls[0][0].create).toMatchObject({ title: "Iri Dofu - Example" });
  });

  it("keeps the link, with the bookmark's title, when nothing can be read", async () => {
    const { prisma, upsert } = db();
    const result = await importRecipe(prisma, 1, {
      url: ARTICLE,
      title: "Iri dofu",
      pages: [{ url: ARTICLE, html: CHALLENGE }],
      final: true,
    });
    expect(result).toMatchObject({ status: "saved-without-ingredients", pageRead: false });
    expect(upsert.mock.calls[0][0].create).toMatchObject({ title: "Iri dofu", url: ARTICLE });
    expect(saveRecipeIngredients).not.toHaveBeenCalled();
  });

  it("recognises a recipe saved from its article, print view or a #fragment link", async () => {
    const rows = [{ id: 7, url: ARTICLE, originUrl: null, ingredients: 3 }];
    const { prisma, upsert } = db(rows);
    expect(
      await importRecipe(prisma, 1, { url: `${ARTICLE}#recipe`, final: true }),
    ).toMatchObject({ status: "exists", recipeId: 7 });
    serverSees({ [PRINT]: PRINT_HTML });
    expect(await importRecipe(prisma, 1, { url: PRINT })).toMatchObject({
      status: "exists",
      recipeId: 7,
    });
    expect(upsert).not.toHaveBeenCalled();
  });

  it("fills in a saved recipe that has no ingredients, without blanking its fields", async () => {
    serverSees({ [ARTICLE]: `<title>Iri Dofu</title>${ingredient("tofu")}` });
    const { prisma, upsert } = db([{ id: 7, url: ARTICLE, originUrl: null, ingredients: 0 }]);
    expect(await importRecipe(prisma, 1, { url: ARTICLE })).toMatchObject({ status: "imported" });
    expect(upsert.mock.calls[0][0]).toMatchObject({
      where: { url_userId: { url: ARTICLE, userId: 1 } },
      update: { title: "Iri Dofu" },
    });
    expect((upsert.mock.calls[0][0] as unknown as { update: object }).update).not.toHaveProperty(
      "image",
    );
  });
});

describe("missingFromLibrary", () => {
  it("matches saved URLs and the articles behind print views, for this user only", async () => {
    const { prisma, findMany } = db([{ id: 1, url: PRINT, originUrl: ARTICLE, ingredients: 0 }]);
    const other = "https://www.example.com/other";
    expect(await missingFromLibrary(prisma, 5, [PRINT, `${ARTICLE}#x`, other])).toEqual([other]);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 5 } }));
  });
});

describe("pageKey", () => {
  it("ignores tracking parameters but not ones that pick the page", () => {
    expect(pageKey("https://a.com/x/?utm_source=b&fbclid=1")).toBe(pageKey("https://www.a.com/x"));
    expect(pageKey("https://a.com/?p=1")).not.toBe(pageKey("https://a.com/?p=2"));
  });
});

describe("page metadata", () => {
  it("skips logos when falling back to an image on the page", () => {
    const html = '<title> T </title><img src="/logo.png"><img src="/dish.jpg">';
    expect(pageMetadata(html, "https://a.com/r")).toEqual({
      title: "T",
      description: null,
      image: "https://a.com/dish.jpg",
    });
  });

  it("follows Go Back only from a print view and only on the same site", () => {
    const back = (href: string) => `<a href="${href}">Go Back</a>`;
    expect(printArticleUrl(back("/iri-dofu/"), PRINT)).toBe(ARTICLE);
    expect(printArticleUrl(back("https://evil.test/"), PRINT)).toBeNull();
    expect(printArticleUrl(back("javascript:history.back()"), PRINT)).toBeNull();
    expect(printArticleUrl(back(PRINT), ARTICLE)).toBeNull();
  });

  it("drops a Cloudflare check's token from the saved URL", async () => {
    const { prisma, upsert } = db();
    await importRecipe(prisma, 1, { url: `${ARTICLE}?__cf_chl_rt_tk=abc-1`, final: true });
    expect(upsert.mock.calls[0][0].create).toMatchObject({ url: ARTICLE });
  });
});
