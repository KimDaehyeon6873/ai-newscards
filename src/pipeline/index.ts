import { prisma } from "@/lib/db";
import { crawlAllSources } from "./crawler";
import { deduplicateArticles } from "./dedup";
import { batchScore } from "./scorer";
import { summarizeArticle } from "./summarizer";
import { renderCard, FORMATS } from "./card-engine";
import {
  BlueskyAdapter,
  ThreadsAdapter,
  SlackAdapter,
  type PostingProvider,
} from "./poster";

// ─────────────────────────────────────────────────────────
//  PIPELINE ORCHESTRATOR
//
//  Sequential steps, each idempotent. If the pipeline fails
//  mid-run, re-running picks up where it left off (articles
//  have status flags in the DB).
//
//  Flow:
//    1. Crawl all sources
//    2. Deduplicate
//    3. Store new articles in DB
//    4. Score via Claude (batch)
//    5. Select top 3
//    6. Summarize + fact-check
//    7. Generate cards (SQUARE for Bluesky, PORTRAIT for Threads)
//    8. Post to all targets
// ─────────────────────────────────────────────────────────

const MAX_ARTICLES_PER_RUN = 3;
const MIN_SCORE = 6.0;

export async function runPipeline(): Promise<void> {
  const run = await prisma.pipelineRun.create({ data: {} });
  const errors: string[] = [];

  try {
    // Step 1: Crawl
    console.log("[pipeline] Step 1: Crawling sources...");
    const rawArticles = await crawlAllSources();
    await prisma.pipelineRun.update({
      where: { id: run.id },
      data: { articlesCrawled: rawArticles.length },
    });

    // Step 2: Deduplicate
    console.log("[pipeline] Step 2: Deduplicating...");
    const uniqueArticles = deduplicateArticles(rawArticles);

    // Step 3: Store in DB (skip already-stored URLs)
    console.log("[pipeline] Step 3: Storing articles...");
    for (const article of uniqueArticles) {
      await prisma.article.upsert({
        where: { url: article.url },
        update: {},
        create: {
          url: article.url,
          title: article.title,
          content: article.content,
          snippet: article.snippet,
          source: article.source,
          publishedAt: article.publishedAt,
          status: "NEW",
        },
      });
    }

    // Step 4: Score unscored articles
    console.log("[pipeline] Step 4: Scoring...");
    const unscored = await prisma.article.findMany({
      where: { status: "NEW" },
      orderBy: { crawledAt: "desc" },
      take: 50,
    });

    if (unscored.length > 0) {
      const crawledForScoring = unscored.map((a: typeof unscored[number]) => ({
        url: a.url,
        title: a.title,
        snippet: a.snippet || "",
        content: a.content,
        source: a.source,
        publishedAt: a.publishedAt,
      }));

      const scored = await batchScore(crawledForScoring);

      for (const s of scored) {
        await prisma.article.update({
          where: { url: s.url },
          data: {
            aiScore: s.aiScore,
            trendingBoost: s.trendingBoost,
            status: "SCORED",
          },
        });
      }

      await prisma.pipelineRun.update({
        where: { id: run.id },
        data: { articlesScored: scored.length },
      });
    }

    // Step 5: Select top articles above threshold
    console.log("[pipeline] Step 5: Selecting top articles...");
    const topArticles = await prisma.article.findMany({
      where: {
        status: "SCORED",
        aiScore: { gte: MIN_SCORE },
      },
      orderBy: { aiScore: "desc" },
      take: MAX_ARTICLES_PER_RUN,
    });

    if (topArticles.length === 0) {
      console.log("[pipeline] No articles above threshold. Done.");
      await prisma.pipelineRun.update({
        where: { id: run.id },
        data: { status: "success", completedAt: new Date() },
      });
      return;
    }

    // Step 6: Summarize + fact-check
    console.log("[pipeline] Step 6: Summarizing...");
    for (const article of topArticles) {
      const crawled = {
        url: article.url,
        title: article.title,
        snippet: article.snippet || "",
        content: article.content,
        source: article.source,
        publishedAt: article.publishedAt,
        aiScore: article.aiScore || 0,
        trendingBoost: article.trendingBoost,
      };

      const summarized = await summarizeArticle(crawled);

      await prisma.article.update({
        where: { id: article.id },
        data: {
          headline: summarized.headline,
          aiSummary: summarized.summary,
          factCheckPassed: summarized.factCheckPassed,
          factCheckNote: summarized.factCheckNote,
          status: "SUMMARIZED",
        },
      });
    }

    // Step 7: Generate cards
    console.log("[pipeline] Step 7: Generating cards...");
    const summarized = await prisma.article.findMany({
      where: { status: "SUMMARIZED", factCheckPassed: true },
      orderBy: { aiScore: "desc" },
      take: MAX_ARTICLES_PER_RUN,
    });

    let cardsGenerated = 0;
    const cardBuffers = new Map<string, Partial<Record<"SQUARE" | "PORTRAIT", Buffer>>>();
    for (const article of summarized) {
      const artData = {
        url: article.url,
        title: article.title,
        snippet: article.snippet || "",
        content: article.content,
        source: article.source,
        publishedAt: article.publishedAt,
        aiScore: article.aiScore || 0,
        trendingBoost: article.trendingBoost,
        headline: article.headline || article.title,
        summary: article.aiSummary || article.snippet || "",
        factCheckPassed: article.factCheckPassed || false,
        factCheckNote: article.factCheckNote || "",
      };

      const buffersForArticle: Partial<Record<"SQUARE" | "PORTRAIT", Buffer>> = {};
      for (const format of ["SQUARE", "PORTRAIT"] as const) {
        try {
          const imageBuffer = await renderCard(artData, format);
          buffersForArticle[format] = imageBuffer;
          await prisma.card.create({
            data: {
              articleId: article.id,
              format,
              sizeBytes: imageBuffer.length,
              // In production: upload to blob storage and store URL
              // For now: store locally or skip imageUrl
            },
          });
          cardsGenerated++;
        } catch (err) {
          errors.push(`Card gen failed for ${article.title} (${format}): ${err}`);
        }
      }
      cardBuffers.set(article.id, buffersForArticle);

      await prisma.article.update({
        where: { id: article.id },
        data: { status: "CARD_GENERATED" },
      });
    }

    await prisma.pipelineRun.update({
      where: { id: run.id },
      data: { cardsGenerated },
    });

    // Step 8: Post to all targets
    console.log("[pipeline] Step 8: Posting...");
    const adapters: PostingProvider[] = [];

    if (process.env.BLUESKY_HANDLE && process.env.BLUESKY_APP_PASSWORD) {
      adapters.push(new BlueskyAdapter());
    }
    if (process.env.THREADS_ACCESS_TOKEN && process.env.THREADS_USER_ID) {
      adapters.push(new ThreadsAdapter());
    }
    if (process.env.SLACK_BOT_TOKEN) {
      adapters.push(new SlackAdapter());
    }

    const toPost = await prisma.article.findMany({
      where: { status: "CARD_GENERATED" },
      orderBy: { aiScore: "desc" },
      take: MAX_ARTICLES_PER_RUN,
    });

    let postsCreated = 0;
    const postedArticleIds = new Set<string>();
    for (const adapter of adapters) {
      try {
        await adapter.authenticate();
      } catch (err) {
        errors.push(`${adapter.name} auth failed: ${err}`);
        continue;
      }

      // Bluesky uses SQUARE; Threads uses PORTRAIT (when a public URL is
      // available); Slack is text-only.
      const preferredFormat: "SQUARE" | "PORTRAIT" | null =
        adapter.name === "bluesky"
          ? "SQUARE"
          : adapter.name === "threads"
            ? "PORTRAIT"
            : null;

      for (const article of toPost) {
        const artData = {
          url: article.url,
          title: article.title,
          snippet: article.snippet || "",
          content: article.content,
          source: article.source,
          publishedAt: article.publishedAt,
          aiScore: article.aiScore || 0,
          trendingBoost: article.trendingBoost,
          headline: article.headline || article.title,
          summary: article.aiSummary || "",
          factCheckPassed: article.factCheckPassed || false,
          factCheckNote: article.factCheckNote || "",
        };

        const imageBuffer = preferredFormat
          ? cardBuffers.get(article.id)?.[preferredFormat]
          : undefined;

        const result = await adapter.post(artData, imageBuffer);

        await prisma.post.create({
          data: {
            articleId: article.id,
            platform: adapter.name.toUpperCase() as "BLUESKY" | "THREADS" | "SLACK",
            externalId: result.externalId,
            status: result.success ? "POSTED" : "FAILED",
            error: result.error,
            postedAt: result.success ? new Date() : null,
          },
        });

        if (result.success) {
          postsCreated++;
          postedArticleIds.add(article.id);
        }
      }
    }

    // Mark articles posted in this run as POSTED
    for (const articleId of postedArticleIds) {
      await prisma.article.update({
        where: { id: articleId },
        data: { status: "POSTED" },
      });
    }

    // Complete
    await prisma.pipelineRun.update({
      where: { id: run.id },
      data: {
        status: errors.length > 0 ? "partial" : "success",
        completedAt: new Date(),
        postsCreated,
        errors,
      },
    });

    console.log(
      `[pipeline] Done. ${postsCreated} posts created. ${errors.length} errors.`
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    errors.push(msg);
    await prisma.pipelineRun.update({
      where: { id: run.id },
      data: { status: "failed", completedAt: new Date(), errors },
    });
    console.error(`[pipeline] Fatal error: ${msg}`);
    throw err;
  }
}
