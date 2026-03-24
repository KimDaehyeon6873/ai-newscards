import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function QueuePage() {
  const [pending, stats, lastRun] = await Promise.all([
    prisma.article.findMany({
      where: { status: { in: ["CARD_GENERATED", "SUMMARIZED"] } },
      orderBy: { aiScore: "desc" },
      take: 20,
    }),
    prisma.article.groupBy({
      by: ["status"],
      _count: true,
    }),
    prisma.pipelineRun.findFirst({
      orderBy: { startedAt: "desc" },
    }),
  ]);

  const totalPosted = stats.find((s: { status: string; _count: number }) => s.status === "POSTED")?._count ?? 0;
  const totalPending =
    stats
      .filter((s: { status: string }) => ["CARD_GENERATED", "SUMMARIZED"].includes(s.status))
      .reduce((sum: number, s: { _count: number }) => sum + s._count, 0);

  return (
    <div className="max-w-4xl">
      {/* Stats */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <Stat label="Cards Posted" value={totalPosted} />
        <Stat
          label="Pipeline Status"
          value={lastRun?.status ?? "Never run"}
        />
        <Stat label="Pending Review" value={totalPending} />
      </div>

      {/* Queue */}
      <div className="bg-[var(--dash-surface)] border border-[var(--dash-border)] rounded-lg">
        <div className="px-5 py-3 border-b border-[var(--dash-border)] flex items-center justify-between">
          <h2 className="text-sm font-medium">Card Queue</h2>
          <span className="text-xs text-[var(--dash-muted)]">
            {pending.length} pending
          </span>
        </div>

        {pending.length === 0 ? (
          <div className="px-5 py-12 text-center text-[var(--dash-muted)] text-sm">
            No cards pending review. Run the pipeline to get started.
          </div>
        ) : (
          <div>
            {pending.map((article) => (
              <div
                key={article.id}
                className="px-5 py-4 border-b border-[var(--dash-border)] last:border-0"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-medium mb-1 truncate">
                      {article.headline || article.title}
                    </h3>
                    <p className="text-xs text-[var(--dash-muted)] line-clamp-2">
                      {article.aiSummary || article.snippet}
                    </p>
                    <div className="flex items-center gap-3 mt-2 text-xs text-[var(--dash-muted)]">
                      <ScoreBadge score={article.aiScore ?? 0} />
                      <span>{article.source}</span>
                      {article.factCheckPassed === false && (
                        <span className="text-[var(--red)]">Fact-check failed</span>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <form action={`/api/approve?id=${article.id}`} method="POST">
                      <button className="px-3 py-1 text-xs border border-[var(--teal)] text-[var(--teal)] rounded hover:bg-[var(--teal)] hover:text-white transition">
                        Approve
                      </button>
                    </form>
                    <form action={`/api/skip?id=${article.id}`} method="POST">
                      <button className="px-3 py-1 text-xs border border-[var(--dash-border)] text-[var(--dash-muted)] rounded hover:border-[var(--red)] hover:text-[var(--red)] transition">
                        Skip
                      </button>
                    </form>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Last Run */}
      {lastRun && (
        <div className="mt-4 p-4 bg-[var(--dash-surface-2)] rounded-lg text-xs">
          <div className="flex items-center gap-2 mb-2">
            <span
              className={`w-2 h-2 rounded-full ${
                lastRun.status === "success"
                  ? "bg-[var(--green)]"
                  : lastRun.status === "failed"
                    ? "bg-[var(--red)]"
                    : "bg-[var(--yellow)]"
              }`}
            />
            <span className="text-[var(--dash-muted)]">
              Last run: {lastRun.startedAt.toLocaleString()} — {lastRun.status}
            </span>
          </div>
          <div className="font-mono text-[var(--dash-muted)] space-y-0.5">
            <div>&gt; Crawled {lastRun.articlesCrawled} articles</div>
            <div>&gt; Scored {lastRun.articlesScored}</div>
            <div>&gt; Generated {lastRun.cardsGenerated} cards</div>
            <div>&gt; Created {lastRun.postsCreated} posts</div>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="bg-[var(--dash-surface)] border border-[var(--dash-border)] rounded-lg p-4">
      <div className="text-2xl font-semibold tabular-nums">{value}</div>
      <div className="text-xs text-[var(--dash-muted)] mt-1">{label}</div>
    </div>
  );
}

function ScoreBadge({ score }: { score: number }) {
  const bg =
    score >= 8
      ? "bg-green-900/30 text-green-400"
      : score >= 6
        ? "bg-yellow-900/30 text-yellow-400"
        : "bg-gray-800 text-gray-400";
  return (
    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${bg}`}>
      {score.toFixed(1)}
    </span>
  );
}
