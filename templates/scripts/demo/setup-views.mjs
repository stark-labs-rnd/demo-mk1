/**
 * Entry-list sidebar folders (idempotent): Global (🌐), Page Types (📄),
 * Optimization (nt_*) and Components (🔷), one view per content type.
 * setup-models.mjs and seed-optimization.mjs run this at the end too, so new
 * types get a view without anyone remembering.
 *
 *   pnpm demo:views            write them
 *   pnpm demo:views --dry-run  show what would change, write nothing
 */
import { log, syncEntryViews } from "./lib.mjs";

const dryRun = process.argv.includes("--dry-run");
const { changed, folders } = await syncEntryViews({ dryRun });
const counts = Object.entries(folders).map(([t, n]) => `${t} ${n}`).join(", ") || "no typed folders yet";
log(`Entry views ${changed ? (dryRun ? "would change" : "updated") : "already up to date"} (${counts})`);
