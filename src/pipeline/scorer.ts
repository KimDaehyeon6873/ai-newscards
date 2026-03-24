import Anthropic from "@anthropic-ai/sdk";
import type { CrawledArticle } from "./crawler";

const anthropic = new Anthropic();

export interface ScoredArticle extends CrawledArticle {
  aiScore: number;
  trendingBoost: number;
}

// ─────────────────────────────────────────────────────────
//  BATCH SCORING
//  Sends up to 10 article titles+snippets per Claude call.
//  Returns 0-10 score for each based on: AI relevance,
//  significance, recency, uniqueness.
//
//  Score bands:
//    8-10 = top-tier (auto-approve candidate)
//    6-7  = solid (manual review)
//    <6   = skip
// ─────────────────────────────────────────────────────────

export async function batchScore(
  articles: CrawledArticle[]
): Promise<ScoredArticle[]> {
  const scored: ScoredArticle[] = [];
  const batchSize = 10;

  for (let i = 0; i < articles.length; i += batchSize) {
    const batch = articles.slice(i, i + batchSize);
    const scores = await scoreBatch(batch);
    scored.push(...scores);
  }

  // Sort by score descending
  scored.sort((a, b) => (b.aiScore + b.trendingBoost) - (a.aiScore + a.trendingBoost));
  console.log(`[scorer] Scored ${scored.length} articles. Top score: ${scored[0]?.aiScore ?? 0}`);
  return scored;
}

async function scoreBatch(batch: CrawledArticle[]): Promise<ScoredArticle[]> {
  const articleList = batch
    .map(
      (a, i) =>
        `[${i + 1}] "${a.title}" (${a.source})\n${a.snippet.slice(0, 200)}`
    )
    .join("\n\n");

  try {
    const response = await anthropic.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1024,
      messages: [
        {
          role: "user",
          content: `Score these articles on AI news relevance (0-10). Consider: significance to AI industry, recency, uniqueness, broad interest.

Return ONLY a JSON array of numbers, one score per article. Example: [8.5, 6.2, 3.0]

Articles:
${articleList}`,
        },
      ],
    });

    const text =
      response.content[0].type === "text" ? response.content[0].text : "";
    const match = text.match(/\[[\d., \n]+\]/);
    if (!match) throw new Error("No JSON array in response");

    const scores: number[] = JSON.parse(match[0]);

    return batch.map((article, i) => ({
      ...article,
      aiScore: Math.min(10, Math.max(0, scores[i] ?? 0)),
      trendingBoost: 0,
    }));
  } catch (err) {
    console.error(`[scorer] Batch scoring failed: ${err}`);
    // Return articles with 0 score on failure
    return batch.map((a) => ({ ...a, aiScore: 0, trendingBoost: 0 }));
  }
}
