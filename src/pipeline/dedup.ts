import { distance } from "fastest-levenshtein";
import type { CrawledArticle } from "./crawler";

// ─────────────────────────────────────────────────────────
//  DEDUPLICATION
//  Two-step: URL normalization + fuzzy title matching.
//  Groups duplicates and keeps the earliest source.
// ─────────────────────────────────────────────────────────

export function normalizeURL(url: string): string {
  try {
    const u = new URL(url);
    u.search = "";
    u.hash = "";
    let path = u.pathname.replace(/\/+$/, "");
    if (path === "") path = "/";
    return `${u.protocol}//${u.hostname}${path}`.toLowerCase();
  } catch {
    return url.toLowerCase().trim();
  }
}

export function titleSimilarity(a: string, b: string): number {
  const la = a.toLowerCase().trim();
  const lb = b.toLowerCase().trim();
  if (la === lb) return 1;
  const maxLen = Math.max(la.length, lb.length);
  if (maxLen === 0) return 1;
  return 1 - distance(la, lb) / maxLen;
}

export function deduplicateArticles(
  articles: CrawledArticle[]
): CrawledArticle[] {
  const seen = new Map<string, CrawledArticle>(); // normalizedUrl → article
  const unique: CrawledArticle[] = [];

  for (const article of articles) {
    const normUrl = normalizeURL(article.url);

    // URL-level dedup
    if (seen.has(normUrl)) continue;

    // Fuzzy title dedup against all kept articles
    let isDuplicate = false;
    for (const kept of unique) {
      if (titleSimilarity(article.title, kept.title) > 0.85) {
        isDuplicate = true;
        break;
      }
    }
    if (isDuplicate) continue;

    seen.set(normUrl, article);
    unique.push(article);
  }

  console.log(
    `[dedup] ${articles.length} articles → ${unique.length} unique (${articles.length - unique.length} duplicates removed)`
  );
  return unique;
}
