import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI NewsCards",
  description: "Autonomous AI news card platform",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700&family=Source+Serif+4:wght@400&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased">
        <div className="min-h-screen flex">
          {/* Sidebar */}
          <nav className="w-56 border-r border-[var(--dash-border)] bg-[var(--dash-surface)] flex flex-col p-4 shrink-0">
            <div className="mb-8">
              <h1
                className="text-lg font-bold"
                style={{ fontFamily: "Playfair Display, serif" }}
              >
                AI <span className="text-[var(--red)]">News</span>Cards
              </h1>
            </div>
            <div className="flex flex-col gap-1 text-sm">
              <a href="/" className="px-3 py-2 rounded hover:bg-[var(--dash-surface-2)] text-[var(--dash-text)]">
                Queue
              </a>
              <a href="/sources" className="px-3 py-2 rounded hover:bg-[var(--dash-surface-2)] text-[var(--dash-muted)]">
                Sources
              </a>
              <a href="/settings" className="px-3 py-2 rounded hover:bg-[var(--dash-surface-2)] text-[var(--dash-muted)]">
                Settings
              </a>
            </div>
            <div className="mt-auto pt-4 border-t border-[var(--dash-border)]">
              <div className="flex items-center gap-2 text-xs text-[var(--dash-muted)]">
                <span className="w-2 h-2 rounded-full bg-[var(--green)]" />
                Agent Active
              </div>
            </div>
          </nav>

          {/* Main content */}
          <main className="flex-1 p-6 overflow-y-auto">{children}</main>
        </div>
      </body>
    </html>
  );
}
