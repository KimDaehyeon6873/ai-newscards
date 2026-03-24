# Design System — AI NewsCards

## Product Context
- **What this is:** Autonomous AI news card platform — crawls, curates, and summarizes AI news, then posts to multiple platforms
- **Who it's for:** Tech/AI professionals (public audience on Bluesky/Threads) + internal team (Slack)
- **Space/industry:** AI news, tech editorial, automated content
- **Project type:** Web app (dashboard) + automated social media content (visual cards + Slack messages)

## Aesthetic Direction
- **Direction:** Editorial Newsroom
- **Decoration level:** Intentional — thin rule lines, subtle paper-texture grain on cards. No decorative blobs or gradients.
- **Mood:** The cards feel like quality journalism; the dashboard feels like a command center. Typography does the heavy lifting. Two moods, one system.
- **Reference:** Perplexity's design system (Smith & Diction) — multi-surface scaling from product UI to social tiles

## Typography
- **Display/Hero:** Playfair Display 700 — the signature editorial serif. Used for card headlines. Evokes newspaper mastheads.
- **Body:** Source Serif 4 400 — readable at any size, warm and literary. Used for card summaries.
- **UI/Labels:** Geist 400/500/600 — clean, modern, excellent tabular-nums support. Used for dashboard UI.
- **Data/Tables:** Geist (tabular-nums variant) — consistent digit width for stats and scores
- **Code:** Geist Mono — agent status, pipeline logs, technical output
- **Loading:** Google Fonts CDN for Playfair Display + Source Serif 4; Geist via CDN (cdn.jsdelivr.net/npm/geist)
- **Scale:**
  - Hero: 48px / 3rem (Playfair Display 700)
  - H1: 28px / 1.75rem (Playfair Display 700)
  - H2: 22px / 1.375rem (Playfair Display 700)
  - Body: 15-18px / 1rem-1.125rem (Source Serif 4 400)
  - UI: 14px / 0.875rem (Geist 500)
  - Small: 12px / 0.75rem (Geist 400)
  - Mono: 13px / 0.8125rem (Geist Mono)
  - Tag: 10-11px / uppercase + letter-spacing: 2px (Geist 600)

## Color

### Card Palette (Warm Editorial)
- **Approach:** Restrained — the news is the star, not the chrome
- **Background:** #FDF6EC (warm cream) — newspaper feel
- **Text:** #1A1A1A (near-black) — high contrast, readable
- **Muted:** #8A7E6B — source attributions, dates
- **Rule lines:** #D4C5A9 — thin horizontal separators
- **Accent:** #C62828 (editorial red) — "BREAKING" tags, urgent indicators

### Dashboard Palette (Dark Command Center)
- **Background:** #0F1117 (near-black) — professional, utilitarian
- **Surface:** #1A1D27 — cards, panels, elevated elements
- **Surface 2:** #242833 — hover states, active elements
- **Text:** #E8E4DF (warm off-white) — readable on dark
- **Muted:** #8B8680 — secondary text, labels
- **Border:** #2A2E3A — subtle dividers

### Shared Colors
- **Primary action:** #1B6B5A (deep teal) — links, approve buttons, CTAs. Distinctive — not the standard tech-blue.
- **Primary hover:** #228B6F
- **Danger:** #C62828 — skip, delete, errors
- **Success:** #2E7D32 — posted, pipeline success, agent active
- **Warning:** #F9A825 — pipeline running, review needed
- **Info:** #1B6B5A (same as primary teal)

### Dark mode
Dashboard IS dark by default. Cards remain cream (they're rendered as images, not themed). No additional dark mode needed.

## Spacing
- **Base unit:** 4px
- **Density:** Comfortable (dashboard), Generous (cards)
- **Scale:**
  - 2xs: 2px
  - xs: 4px
  - sm: 8px
  - md: 16px (dashboard component padding)
  - lg: 24px (section gaps)
  - xl: 32px (page margins)
  - 2xl: 48px (major section breaks)
  - 3xl: 64px (page-level separation)
- **Card padding:** 28px (7 base units) — generous, editorial feel
- **Dashboard padding:** 16px component, 20px list items

## Layout
- **Approach:** Hybrid — strict grid for dashboard, editorial for card designs
- **Grid:** Dashboard: 12-column at desktop, 1-column at mobile
- **Max content width:** 1200px (dashboard), 1080px (card renders)
- **Border radius:**
  - Dashboard elements: sm: 4px, md: 6px, lg: 8px
  - Cards (rendered images): 2px (sharp, editorial — not bubbly)
  - Buttons: 6px
  - Score badges: 12px (pill shape)
  - Full: 9999px (circular indicators)

## Card Dimensions
- **Bluesky:** 1080x1080px (1:1 square)
- **Threads:** 1080x1350px (4:5 portrait, optimal for Threads algorithm)
- **X/LinkedIn (future):** 1200x675px (16:9 wide)
- **Stories (future):** 1080x1920px (9:16 vertical)
- **Output format:** JPEG 85% quality (target <500KB for Bluesky's 1MB limit)

## Motion
- **Approach:** Minimal-functional — motion serves comprehension, not decoration
- **Easing:** enter(ease-out), exit(ease-in), move(ease-in-out)
- **Duration:** micro: 75ms, short: 150ms, medium: 250ms, long: 400ms
- **Patterns:**
  - Card approve: slide-out left (250ms ease-in)
  - Card skip: fade-out (150ms ease-in)
  - Toast notification: slide-in from bottom-right (250ms ease-out), auto-dismiss 5s
  - Tab switch: instant (no animation — feels snappy)
  - Loading skeleton: pulse (1.5s ease-in-out infinite)
  - Agent status update: subtle flash on status dot (75ms)

## Decisions Log
| Date | Decision | Rationale |
|------|----------|-----------|
| 2026-03-24 | Editorial/newspaper card aesthetic | Anti-AI-slop: serif headlines + cream bg is distinctive, credible, and Satori-friendly (typography-heavy, no complex CSS) |
| 2026-03-24 | Dark dashboard | Separates "tool" (dashboard) from "output" (cards). Command center feel. Most news dashboards are light — this is the risk that gives AI NewsCards its own face. |
| 2026-03-24 | Deep teal primary instead of blue | Every tech product uses blue. Teal is distinctive, on-trend for 2026, and pairs beautifully with warm cream cards. |
| 2026-03-24 | Geist for UI (not Inter) | Inter is overused. Geist has excellent tabular-nums, ships with Vercel, and feels modern without being generic. |
| 2026-03-24 | 4:5 format for Threads | Threads algorithm favors 1080x1350 (4:5) over 1:1. Adding a dedicated template maximizes engagement. |
