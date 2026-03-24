# AI NewsCards

Autonomous AI news card platform — crawls AI news, generates beautiful visual cards, and auto-posts to social media.

## Status

**Design phase** — see [DESIGN.md](./DESIGN.md) for the full design document.

## Overview

AI NewsCards is a fully automated pipeline that:
1. Crawls AI news from multiple sources (Hacker News, TechCrunch, The Verge, ArXiv)
2. Uses Claude AI to score, rank, and summarize the most newsworthy stories
3. Generates polished visual cards optimized for social media
4. Auto-posts to X (Twitter) on a daily schedule
5. Provides a dashboard for monitoring, previewing, and overriding the AI's decisions

## Tech Stack

- **Frontend:** Next.js 15 (App Router) + Tailwind CSS
- **Backend:** Next.js API routes + server actions
- **Database:** PostgreSQL (via Prisma ORM)
- **AI:** Claude API (Anthropic SDK)
- **Card Generation:** @vercel/og (Satori) or Puppeteer
- **Social:** X/Twitter API v2
- **Hosting:** Vercel + Supabase/Neon

## Wireframe

![Dashboard Wireframe](./wireframe.png)

## Getting Started

Coming soon — currently in design phase.
