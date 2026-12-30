import type { PrismaClient } from "@prisma/client";
import { sourceKey } from "../recipes/duplicates";
import { extractFromPage } from "./extract";
import { FetchedPage, fetchPage, isChallengePage } from "./fetch";
import { pageMetadata, printArticleUrl } from "./metadata";
import type { ExtractedIngredient } from "./normalize";
import { saveRecipeIngredients } from "./save";

/**
 * Save a recipe from its URL: page → title/image + ingredients → database.
 *
 * Some sites block our server (Just One Cookbook, Hot Thai Kitchen) but open
 * fine in the user's own browser. So the caller may pass `pages` it has
 * already read, and when a page is still missing we answer "needs-pages"
 * instead of saving half a recipe. The caller sends what it could get and
 * sets `final` to save with whatever there is.
 */
export interface ImportRequest {
  url: string;
  /** Used only when the page has no title or can't be read. */
  title?: string | null;
  pages?: FetchedPage[];
  final?: boolean;
}

export type ImportResult =
  | { status: "needs-pages"; urls: string[] }
  | {
      /** "saved-without-ingredients": the link is in the library, nothing to shop for. */
      status: "imported" | "exists" | "saved-without-ingredients";
      recipeId: number;
      /** False when the page itself was blocked or gone. */
      pageRead: boolean;
    };

const TRACKING_PARAM = /^(utm_|mc_|__cf_chl_|fbclid$|gclid$|igshid$)/i;

/**
 * Identity of a recipe page: sourceKey, plus any query that isn't tracking,
 * so "/?p=1" and "/?p=2" stay two recipes.
 */
export function pageKey(url: string): string {
  const key = sourceKey({ url, originUrl: null });
  try {
    const params = Array.from(new URL(url).searchParams.entries())
      .filter(([name]) => !TRACKING_PARAM.test(name))
      .map(([name, value]) => `${name}=${value}`)
      .sort();
    return params.length > 0 ? `${key}?${params.join("&")}` : key;
  } catch {
    return key;
  }
}

interface LibraryRecipe {
  id: number;
  url: string;
  hasIngredients: boolean;
}

/** The user's recipes by page: both the saved URL and the article behind it. */
async function libraryByPage(
  prisma: PrismaClient,
  userId: number,
): Promise<Map<string, LibraryRecipe>> {
  const recipes = await prisma.recipe.findMany({
    where: { userId },
    select: { id: true, url: true, originUrl: true, _count: { select: { ingredients: true } } },
  });
  const byPage = new Map<string, LibraryRecipe>();
  for (const { id, url, originUrl, _count } of recipes) {
    for (const u of [url, originUrl]) {
      if (u) byPage.set(pageKey(u), { id, url, hasIngredients: _count.ingredients > 0 });
    }
  }
  return byPage;
}

/** Which of `urls` aren't in the user's library yet. */
export async function missingFromLibrary(
  prisma: PrismaClient,
  userId: number,
  urls: string[],
): Promise<string[]> {
  const library = await libraryByPage(prisma, userId);
  return urls.filter((url) => !library.has(pageKey(url)));
}

export async function importRecipe(
  prisma: PrismaClient,
  userId: number,
  { url: rawUrl, title, pages = [], final = false }: ImportRequest,
): Promise<ImportResult> {
  // Bookmarked right after a Cloudflare check, a URL carries its one-time token.
  const url = rawUrl.replace(/#.*$/, "").replace(/[?&]__cf_chl_[^&]*/g, "");
  const library = await libraryByPage(prisma, userId);
  let existing = library.get(pageKey(url));
  if (existing?.hasIngredients) {
    return { status: "exists", recipeId: existing.id, pageRead: true };
  }

  const read = async (target: string): Promise<FetchedPage | null> => {
    const given = pages.find(
      (p) => pageKey(p.url) === pageKey(target) && !isChallengePage(p.html),
    );
    return given ?? fetchPage(target);
  };

  const page = await read(url);
  if (!page && !final) return { status: "needs-pages", urls: [url] };

  const articleUrl = page && printArticleUrl(page.html, url);
  let article: FetchedPage | null = null;
  if (articleUrl) {
    const saved = library.get(pageKey(articleUrl));
    if (saved?.hasIngredients) return { status: "exists", recipeId: saved.id, pageRead: true };
    existing ??= saved;
    article = await read(articleUrl);
    if (!article && !final) return { status: "needs-pages", urls: [articleUrl] };
  }

  const source = article ?? page;
  const found = source && pageMetadata(source.html, source.url);
  const data = {
    title: found?.title || title || null,
    description: found?.description ?? null,
    image: found?.image ?? null,
    ...(articleUrl && { originUrl: articleUrl }),
  };
  // Saved before the ingredients: if extraction is cut short, the link is kept
  // and a retry fills it.
  const savedUrl = existing?.url ?? url;
  const recipe = await prisma.recipe.upsert({
    where: { url_userId: { url: savedUrl, userId } },
    create: { url: savedUrl, userId, ...data },
    // Retrying a recipe that has no ingredients: don't blank what it has.
    update: source ? Object.fromEntries(Object.entries(data).filter(([, v]) => v !== null)) : {},
  });

  let ingredients: ExtractedIngredient[] = [];
  if (page) {
    try {
      ({ ingredients } = await extractFromPage(page));
    } catch (error) {
      // Claude fallback down or misconfigured: keep the link, a retry fills it.
      console.error("Ingredient extraction failed:", url, error);
    }
  }
  if (ingredients.length > 0) await saveRecipeIngredients(prisma, recipe.id, ingredients);

  return {
    status: ingredients.length > 0 ? "imported" : "saved-without-ingredients",
    recipeId: recipe.id,
    pageRead: page !== null,
  };
}
