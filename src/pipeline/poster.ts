import { BskyAgent, RichText } from "@atproto/api";
import { WebClient } from "@slack/web-api";
import type { SummarizedArticle } from "./summarizer";

// ─────────────────────────────────────────────────────────
//  POSTING PROVIDER INTERFACE
//  Each adapter implements this interface.
//  Adding a new target = one new adapter file.
//
//  Pipeline → for each target:
//    authenticate() → formatContent() → post()
// ─────────────────────────────────────────────────────────

export interface PostResult {
  platform: string;
  externalId: string | null;
  success: boolean;
  error?: string;
}

export interface PostingProvider {
  name: string;
  authenticate(): Promise<void>;
  post(article: SummarizedArticle, imageBuffer?: Buffer): Promise<PostResult>;
}

// ─────────────────────────────────────────────────────────
//  BLUESKY ADAPTER
//  AT Protocol posting with app password auth.
//  Each pipeline run re-authenticates (tokens expire ~2hrs).
// ─────────────────────────────────────────────────────────

export class BlueskyAdapter implements PostingProvider {
  name = "bluesky";
  private agent = new BskyAgent({ service: "https://bsky.social" });

  async authenticate(): Promise<void> {
    await this.agent.login({
      identifier: process.env.BLUESKY_HANDLE!,
      password: process.env.BLUESKY_APP_PASSWORD!,
    });
  }

  async post(
    article: SummarizedArticle,
    imageBuffer?: Buffer
  ): Promise<PostResult> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let embed: any;

      if (imageBuffer) {
        const uploadRes = await this.agent.uploadBlob(imageBuffer, {
          encoding: "image/jpeg",
        });
        embed = {
          $type: "app.bsky.embed.images",
          images: [
            {
              alt: article.headline,
              image: uploadRes.data.blob,
              aspectRatio: { width: 1, height: 1 },
            },
          ],
        };
      }

      const rt = new RichText({ text: article.headline.slice(0, 290) });
      await rt.detectFacets(this.agent);

      const res = await this.agent.post({
        text: rt.text,
        facets: rt.facets,
        embed,
      });

      return { platform: "bluesky", externalId: res.uri, success: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return { platform: "bluesky", externalId: null, success: false, error: msg };
    }
  }
}

// ─────────────────────────────────────────────────────────
//  THREADS ADAPTER (Meta Graph API)
//  Requires Instagram Professional account.
//  Two-step: create container → publish.
// ─────────────────────────────────────────────────────────

export class ThreadsAdapter implements PostingProvider {
  name = "threads";
  private accessToken = process.env.THREADS_ACCESS_TOKEN!;
  private userId = process.env.THREADS_USER_ID!;

  async authenticate(): Promise<void> {
    // Long-lived token — validate by making a test request
    const res = await fetch(
      `https://graph.threads.net/v1.0/${this.userId}?access_token=${this.accessToken}`
    );
    if (!res.ok) throw new Error(`Threads auth failed: ${res.status}`);
  }

  async post(
    article: SummarizedArticle,
    imageBuffer?: Buffer
  ): Promise<PostResult> {
    try {
      // For Threads, we need a publicly accessible image URL
      // In production, upload to blob storage first and use that URL
      // For now, skip image if no public URL available
      const text = `${article.headline}\n\n${article.summary}`.slice(0, 500);

      const createRes = await fetch(
        `https://graph.threads.net/v1.0/${this.userId}/threads`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            media_type: "TEXT",
            text,
            access_token: this.accessToken,
          }),
        }
      );

      if (!createRes.ok) throw new Error(`Threads create: ${createRes.status}`);
      const { id: containerId } = await createRes.json();

      const publishRes = await fetch(
        `https://graph.threads.net/v1.0/${this.userId}/threads_publish`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            creation_id: containerId,
            access_token: this.accessToken,
          }),
        }
      );

      if (!publishRes.ok) throw new Error(`Threads publish: ${publishRes.status}`);
      const { id: postId } = await publishRes.json();

      return { platform: "threads", externalId: postId, success: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return { platform: "threads", externalId: null, success: false, error: msg };
    }
  }
}

// ─────────────────────────────────────────────────────────
//  SLACK ADAPTER
//  Block Kit messages via bot token.
//  Simple, no threading (per user request).
// ─────────────────────────────────────────────────────────

export class SlackAdapter implements PostingProvider {
  name = "slack";
  private client = new WebClient(process.env.SLACK_BOT_TOKEN);
  private channel = process.env.SLACK_CHANNEL || "#ai-news";

  async authenticate(): Promise<void> {
    const res = await this.client.auth.test();
    if (!res.ok) throw new Error("Slack auth failed");
  }

  async post(article: SummarizedArticle): Promise<PostResult> {
    try {
      const scoreEmoji =
        article.aiScore >= 8.5 ? ":fire:" : article.aiScore >= 7 ? ":star:" : ":newspaper:";

      const res = await this.client.chat.postMessage({
        channel: this.channel,
        blocks: [
          {
            type: "header",
            text: { type: "plain_text", text: article.headline.slice(0, 150) },
          },
          {
            type: "section",
            text: { type: "mrkdwn", text: article.summary },
          },
          {
            type: "context",
            elements: [
              {
                type: "mrkdwn",
                text: `${scoreEmoji} Score: ${article.aiScore.toFixed(1)} | Source: ${article.source} | <${article.url}|Read full article>`,
              },
            ],
          },
          { type: "divider" },
        ],
        unfurl_links: false,
      });

      return {
        platform: "slack",
        externalId: res.ts || null,
        success: true,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return { platform: "slack", externalId: null, success: false, error: msg };
    }
  }
}
