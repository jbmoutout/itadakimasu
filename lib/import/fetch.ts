import * as cheerio from "cheerio";
import { publicFetch } from "./public-fetch";

const USER_AGENT = "Mozilla/5.0 (compatible; RecipeBot/1.0)";
const TIMEOUT_MS = 10_000;

export interface FetchedPage {
  html: string;
  /** The URL whose content was used (may differ from the one requested). */
  url: string;
}

/** A 200 that is really a bot challenge ("Attention Required!", "Just a moment..."). */
export function isChallengePage(html: string): boolean {
  const title = cheerio.load(html)("title").first().text().toLowerCase();
  return /attention required|just a moment|access denied/.test(title);
}

/** One page as our server sees it, or null if blocked, gone or too slow. */
export async function fetchPage(url: string): Promise<FetchedPage | null> {
  try {
    const response = await publicFetch(url, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const html = await response.text();
    return html && !isChallengePage(html) ? { html, url: response.url || url } : null;
  } catch {
    return null;
  }
}

/**
 * Fetch the page to read a recipe from: the article URL when known (print
 * views are more often behind a bot challenge), then the URL as saved.
 * Pages that block bots or no longer exist return null.
 */
export async function fetchRecipePage(recipe: {
  url: string;
  originUrl?: string | null;
}): Promise<FetchedPage | null> {
  const candidates = [recipe.originUrl, recipe.url].filter(
    (u, i, all): u is string => Boolean(u) && all.indexOf(u) === i,
  );
  for (const url of candidates) {
    const page = await fetchPage(url);
    if (page) return page;
  }
  return null;
}
