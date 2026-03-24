import { runPipeline } from "./index";

async function main() {
  console.log("[run] Starting AI NewsCards pipeline...");
  console.log(`[run] Time: ${new Date().toISOString()}`);

  try {
    await runPipeline();
    console.log("[run] Pipeline completed successfully.");
    process.exit(0);
  } catch (err) {
    console.error("[run] Pipeline failed:", err);
    process.exit(1);
  }
}

main();
