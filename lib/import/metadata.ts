import * as cheerio from "cheerio";

export interface PageMetadata {
  title: string | null;
  description: string | null;
  image: string | null;
}

function absoluteUrl(href: string | undefined, base: string): string | null {
  if (!href) return null;
  try {
    const url = new URL(href, base);
    return /^https?:$/.test(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

/** Title, description and image from a page's social/meta tags. */
export function pageMetadata(html: string, url: string): PageMetadata {
  const $ = cheerio.load(html);
  const meta = (...selectors: string[]) =>
    selectors.map((s) => $(s).first().attr("content")?.trim()).find(Boolean) || null;

  const image =
    meta('meta[property="og:image"]', 'meta[name="twitter:image"]') ??
    $("img").not('[src*="logo"], [class*="logo"], [alt*="logo"]').first().attr("src");

  return {
    title:
      meta('meta[property="og:title"]', 'meta[name="twitter:title"]') ||
      $("title").first().text().trim() ||
      null,
    description: meta(
      'meta[property="og:description"]',
      'meta[name="twitter:description"]',
      'meta[name="description"]',
    ),
    image: absoluteUrl(image ?? undefined, url),
  };
}

const bareHost = (url: string) => new URL(url).hostname.toLowerCase().replace(/^www\./, "");

/**
 * The article behind a WP Recipe Maker print view ("/wprm_print/…"), from its
 * "Go Back" link. Print views have the ingredients but no image. Same site
 * only: the page content isn't trusted to send us elsewhere.
 */
export function printArticleUrl(html: string, url: string): string | null {
  if (!url.includes("/wprm_print/")) return null;
  const $ = cheerio.load(html);
  const href = $('a:contains("Go Back")').first().attr("href");
  const article = absoluteUrl(href, url);
  if (!article || article.includes("/wprm_print/") || bareHost(article) !== bareHost(url)) {
    return null;
  }
  return article;
}
