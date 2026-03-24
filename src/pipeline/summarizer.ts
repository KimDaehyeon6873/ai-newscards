import Anthropic from "@anthropic-ai/sdk";
import type { ScoredArticle } from "./scorer";

const anthropic = new Anthropic();

export interface SummarizedArticle extends ScoredArticle {
  headline: string;
  summary: string;
  factCheckPassed: boolean;
  factCheckNote: string;
}

// ─────────────────────────────────────────────────────────
//  EDITORIAL VOICE + SUMMARIZATION
//  Generates a headline + summary with configurable voice.
//  Then runs a source-grounded fact-check.
// ─────────────────────────────────────────────────────────

const VOICE_PROMPTS: Record<string, string> = {
  professional:
    "Write in a professional, authoritative editorial voice. Clear, direct, no fluff.",
  casual:
    "Write in a casual, conversational tone. Approachable but smart. Like explaining to a clever friend.",
  spicy:
    "Write with personality — opinionated, witty, occasionally contrarian. Take a stance. 'Yet another LLM benchmark that measures the wrong things. Here's why this one matters anyway.'",
};

export async function summarizeArticle(
  article: ScoredArticle,
  voice: string = "professional"
): Promise<SummarizedArticle> {
  const voiceInstruction = VOICE_PROMPTS[voice] || VOICE_PROMPTS.professional;

  try {
    // Step 1: Generate summary with editorial voice
    const summaryResponse = await anthropic.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 512,
      messages: [
        {
          role: "user",
          content: `Write a news card summary for this article.

VOICE: ${voiceInstruction}

ARTICLE TITLE: ${article.title}
SOURCE: ${article.source}
CONTENT: ${(article.content || article.snippet).slice(0, 3000)}

Return ONLY valid JSON:
{
  "headline": "max 280 characters, punchy, editorial",
  "summary": "max 500 characters, 2-3 sentences with personality"
}`,
        },
      ],
    });

    const summaryText =
      summaryResponse.content[0].type === "text"
        ? summaryResponse.content[0].text
        : "";
    const match = summaryText.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("No JSON in summary response");

    const { headline, summary } = JSON.parse(match[0]);

    // Step 2: Source-grounded fact-check
    const factCheck = await factCheckSummary(
      headline,
      summary,
      article.content || article.snippet,
      article.title
    );

    return {
      ...article,
      headline: headline.slice(0, 280),
      summary: summary.slice(0, 500),
      factCheckPassed: factCheck.passed,
      factCheckNote: factCheck.note,
    };
  } catch (err) {
    console.error(`[summarizer] Failed for "${article.title}": ${err}`);
    return {
      ...article,
      headline: article.title.slice(0, 280),
      summary: article.snippet.slice(0, 500),
      factCheckPassed: false,
      factCheckNote: "Summarization failed — using original title/snippet",
    };
  }
}

// ─────────────────────────────────────────────────────────
//  SOURCE-GROUNDED FACT-CHECK
//  Compares the generated summary against the original
//  article text. NOT just re-running the same prompt —
//  this checks if specific claims are supported by source.
// ─────────────────────────────────────────────────────────

async function factCheckSummary(
  headline: string,
  summary: string,
  sourceText: string,
  originalTitle: string
): Promise<{ passed: boolean; note: string }> {
  try {
    const response = await anthropic.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 512,
      messages: [
        {
          role: "user",
          content: `Fact-check this news summary against its source article.

GENERATED HEADLINE: ${headline}
GENERATED SUMMARY: ${summary}

ORIGINAL TITLE: ${originalTitle}
SOURCE TEXT: ${sourceText.slice(0, 4000)}

Check each factual claim in the headline and summary:
1. Is it supported by the source text?
2. Are any numbers, names, or dates accurate?
3. Does the summary introduce claims NOT in the source?

Return ONLY valid JSON:
{
  "passed": true/false,
  "issues": ["list of specific factual issues, empty if none"],
  "confidence": "high/medium/low"
}`,
        },
      ],
    });

    const text =
      response.content[0].type === "text" ? response.content[0].text : "";
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return { passed: false, note: "Fact-check parse failed" };

    const result = JSON.parse(match[0]);
    return {
      passed: result.passed && result.confidence !== "low",
      note:
        result.issues?.length > 0
          ? result.issues.join("; ")
          : "All claims verified",
    };
  } catch (err) {
    console.error(`[fact-check] Failed: ${err}`);
    return { passed: false, note: `Fact-check error: ${err}` };
  }
}
