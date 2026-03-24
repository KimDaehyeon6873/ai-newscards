import Parser from "rss-parser";
import { extract } from "@extractus/article-extractor";

export interface CrawledArticle {
  url: string;
  title: string;
  snippet: string;
  content: string | null; // Full extracted text
  source: string;
  publishedAt: Date | null;
}

const parser = new Parser({ timeout: 10000 });

// ─────────────────────────────────────────────────────────
//  RSS CRAWLER
//  Fetches articles from RSS feeds and extracts full text.
//  Each source has its own try/catch — one failing source
//  doesn't block the others.
// ─────────────────────────────────────────────────────────

export async function crawlRSS(
  feedUrl: string,
  sourceName: string
): Promise<CrawledArticle[]> {
  try {
    const feed = await parser.parseURL(feedUrl);
    const articles: CrawledArticle[] = [];

    for (const item of feed.items.slice(0, 20)) {
      if (!item.link || !item.title) continue;

      let fullText: string | null = null;
      try {
        const extracted = await extract(item.link);
        fullText = extracted?.content
          ? extracted.content.replace(/<[^>]*>/g, "").trim()
          : null;
      } catch {
        // Full text extraction failed — use snippet only
      }

      articles.push({
        url: item.link,
        title: item.title,
        snippet: item.contentSnippet || item.content?.slice(0, 500) || "",
        content: fullText,
        source: sourceName,
        publishedAt: item.pubDate ? new Date(item.pubDate) : null,
      });
    }

    return articles;
  } catch (err) {
    console.error(`[crawler] Failed to crawl ${sourceName}: ${err}`);
    return [];
  }
}

// ─────────────────────────────────────────────────────────
//  HACKER NEWS CRAWLER
//  Uses HN Algolia API for search + Firebase API for scores.
//  Fetches top AI/ML stories from the past 24 hours.
// ─────────────────────────────────────────────────────────

export async function crawlHackerNews(): Promise<CrawledArticle[]> {
  try {
    const res = await fetch(
      "https://hn.algolia.com/api/v1/search?" +
        new URLSearchParams({
          query: "AI OR LLM OR GPT OR Claude OR machine learning",
          tags: "story",
          numericFilters: `created_at_i>${Math.floor(Date.now() / 1000) - 86400}`,
          hitsPerPage: "30",
        }),
      { signal: AbortSignal.timeout(15000) }
    );

    if (!res.ok) throw new Error(`HN API ${res.status}`);
    const data = await res.json();

    const articles: CrawledArticle[] = [];
    for (const hit of data.hits) {
      if (!hit.url || !hit.title) continue;

      let fullText: string | null = null;
      try {
        const extracted = await extract(hit.url);
        fullText = extracted?.content
          ? extracted.content.replace(/<[^>]*>/g, "").trim()
          : null;
      } catch {
        // Full text extraction failed
      }

      articles.push({
        url: hit.url,
        title: hit.title,
        snippet: hit.story_text?.slice(0, 500) || "",
        content: fullText,
        source: "hackernews",
        publishedAt: new Date(hit.created_at),
      });
    }

    return articles;
  } catch (err) {
    console.error(`[crawler] Failed to crawl HN: ${err}`);
    return [];
  }
}

// ─────────────────────────────────────────────────────────
//  CRAWL ALL SOURCES
// ─────────────────────────────────────────────────────────

const DEFAULT_SOURCES = [
  { name: "hackernews", type: "api" as const },
  { name: "techcrunch", type: "rss" as const, url: "https://techcrunch.com/category/artificial-intelligence/feed/" },
  { name: "theverge", type: "rss" as const, url: "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml" },
  { name: "arxiv", type: "rss" as const, url: "http://export.arxiv.org/rss/cs.AI" },
];

export async function crawlAllSources(): Promise<CrawledArticle[]> {
  const results = await Promise.allSettled(
    DEFAULT_SOURCES.map((src) =>
      src.type === "api"
        ? crawlHackerNews()
        : crawlRSS(src.url!, src.name)
    )
  );

  const articles: CrawledArticle[] = [];
  for (const result of results) {
    if (result.status === "fulfilled") {
      articles.push(...result.value);
    }
  }

  console.log(`[crawler] Crawled ${articles.length} articles from ${DEFAULT_SOURCES.length} sources`);
  return articles;
}
