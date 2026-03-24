import satori from "satori";
import sharp from "sharp";
import type { SummarizedArticle } from "./summarizer";

// ─────────────────────────────────────────────────────────
//  CARD ENGINE
//  Renders editorial-style news cards via Satori → Sharp.
//  Produces JPEG at 85% quality (<500KB for Bluesky's 1MB limit).
//
//  Formats:
//    SQUARE   = 1080x1080 (Bluesky)
//    PORTRAIT = 1080x1350 (Threads 4:5)
//    WIDE     = 1200x675  (X/LinkedIn future)
//    VERTICAL = 1080x1920 (Stories future)
// ─────────────────────────────────────────────────────────

interface CardDimensions {
  width: number;
  height: number;
}

const FORMATS: Record<string, CardDimensions> = {
  SQUARE: { width: 1080, height: 1080 },
  PORTRAIT: { width: 1080, height: 1350 },
  WIDE: { width: 1200, height: 675 },
  VERTICAL: { width: 1080, height: 1920 },
};

async function loadFonts(): Promise<ArrayBuffer[]> {
  // Load Playfair Display Bold from Google Fonts
  const playfairUrl =
    "https://fonts.gstatic.com/s/playfairdisplay/v37/nuFiD-vYSZviVYUb_rj3ij__anPXDTnCjmHKM4nYO7KN_qiTbtbK-F2rA0s.woff";
  const sourceSerifUrl =
    "https://fonts.gstatic.com/s/sourceserif4/v8/vEFy2_tTDB4M7-auWDN0ahZJW3IX2ih5nk3AucvUHf64ISscJGMJrFR_IO4iHA.woff";

  const [playfair, sourceSerif] = await Promise.all([
    fetch(playfairUrl).then((r) => r.arrayBuffer()),
    fetch(sourceSerifUrl).then((r) => r.arrayBuffer()),
  ]);

  return [playfair, sourceSerif];
}

let fontsCache: ArrayBuffer[] | null = null;

async function getFonts() {
  if (!fontsCache) {
    fontsCache = await loadFonts();
  }
  return fontsCache;
}

function cardJSX(
  article: SummarizedArticle,
  dims: CardDimensions
): Record<string, unknown> {
  const isBreaking = article.aiScore >= 8.5;
  const tagText = isBreaking ? "BREAKING" : "AI NEWS";
  const tagColor = isBreaking ? "#C62828" : "#8A7E6B";
  const headlineFontSize = dims.width >= 1200 ? 36 : dims.height > 1200 ? 32 : 34;
  const bodyFontSize = dims.width >= 1200 ? 16 : 15;

  return {
    type: "div",
    props: {
      style: {
        width: dims.width,
        height: dims.height,
        background: "#FDF6EC",
        padding: "40px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        fontFamily: "Source Serif 4",
      },
      children: [
        // Top section: tag + rule + headline + summary
        {
          type: "div",
          props: {
            style: { display: "flex", flexDirection: "column" },
            children: [
              // Tag
              {
                type: "div",
                props: {
                  style: {
                    fontSize: 12,
                    fontWeight: 700,
                    letterSpacing: "3px",
                    color: tagColor,
                    textTransform: "uppercase",
                    fontFamily: "Source Serif 4",
                  },
                  children: tagText,
                },
              },
              // Rule
              {
                type: "div",
                props: {
                  style: {
                    height: 1,
                    background: "#D4C5A9",
                    marginTop: 12,
                    marginBottom: 20,
                    width: "100%",
                  },
                },
              },
              // Headline
              {
                type: "div",
                props: {
                  style: {
                    fontSize: headlineFontSize,
                    fontWeight: 700,
                    lineHeight: 1.15,
                    color: "#1A1A1A",
                    fontFamily: "Playfair Display",
                    letterSpacing: "-0.5px",
                  },
                  children: article.headline,
                },
              },
              // Summary
              {
                type: "div",
                props: {
                  style: {
                    fontSize: bodyFontSize,
                    lineHeight: 1.55,
                    color: "#4A4A4A",
                    marginTop: 16,
                    fontFamily: "Source Serif 4",
                  },
                  children: article.summary,
                },
              },
            ],
          },
        },
        // Footer: source + brand
        {
          type: "div",
          props: {
            style: {
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              borderTop: "1px solid #D4C5A9",
              paddingTop: 16,
              fontSize: 12,
              color: "#8A7E6B",
              fontFamily: "Source Serif 4",
            },
            children: [
              {
                type: "div",
                props: {
                  children: `${article.source} · ${new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`,
                },
              },
              {
                type: "div",
                props: {
                  style: { fontWeight: 600, color: "#1A1A1A" },
                  children: "@ainewscards",
                },
              },
            ],
          },
        },
      ],
    },
  };
}

export async function renderCard(
  article: SummarizedArticle,
  format: keyof typeof FORMATS = "SQUARE"
): Promise<Buffer> {
  const dims = FORMATS[format];
  const fonts = await getFonts();
  const jsx = cardJSX(article, dims);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const svg = await satori(jsx as any, {
    width: dims.width,
    height: dims.height,
    fonts: [
      { name: "Playfair Display", data: fonts[0], weight: 700, style: "normal" },
      { name: "Source Serif 4", data: fonts[1], weight: 400, style: "normal" },
    ],
  });

  // Convert SVG → JPEG via Sharp
  const jpeg = await sharp(Buffer.from(svg))
    .jpeg({ quality: 85 })
    .toBuffer();

  console.log(`[card-engine] Rendered ${format} card: ${(jpeg.length / 1024).toFixed(0)}KB`);
  return jpeg;
}

export { FORMATS };
