/**
 * Reset the demo to its starting state (run before every demo):
 *   1. Authoring story: edit target back to its baseline copy; build-it-live
 *      draft back to a blank draft and off its page.
 *   2. Experiences added in the UI during a demo (on our baselines, not in
 *      scenario.json): detached from the baseline and archived (reversible).
 *   3. Pending scheduled actions on this environment: canceled, so nothing
 *      unpublishes after the call. (--keep-scheduled to skip)
 *   4. Re-runs the Optimization seed so audiences/experiences match scenario.json.
 *
 *   pnpm demo:reset [--keep-scheduled] [--dry-run]
 *
 * Then: open the site → Demo panel → Reset visitor.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";

import { archiveEntry, cma, ENVIRONMENT, entryLink, flush, patchEntry, readScenario, ref, removeLinks, ROOT, SPACE_BASE, upsertEntry, LOCALE } from "./lib.mjs";

const dry = process.argv.includes("--dry-run");
const S = readScenario();
const say = (m) => console.log(`  ${dry ? "· would" : "↺"} ${m}`);

/* 1. authoring story ---------------------------------------------------- */
const A = S.authoring ?? {};
if (A.editTarget?.entry && A.editTarget.fields) {
  say(`restore ${A.editTarget.entry}`);
  if (!dry) await patchEntry(ref(A.editTarget.entry), A.editTarget.fields);
}
if (A.draft?.entry) {
  const [ct, ...rest] = A.draft.entry.split(":");
  say(`put ${A.draft.entry} back to a blank draft`);
  if (!dry) await upsertEntry(ct, rest.join(":"), A.draft.fields ?? {}, { publish: false, replace: true });
  if (A.draft.removeFrom) {
    const { entry, field = "pageBody" } = A.draft.removeFrom;
    const target = entry === "page:home" ? (await cma("GET", `/entries?content_type=page&fields.specialtyPage=Homepage&limit=1`)).items[0]?.sys.id : ref(entry);
    if (target && !dry && (await removeLinks(target, field, [ref(A.draft.entry)]))) say(`removed it from ${entry}.${field}`);
  }
}

await flush();

/* 2. UI-made experiences on our baselines ------------------------------- */
const ours = new Set(
  S.scenarios.flatMap((sc) => Object.keys(sc.variants ?? {}).map((b) => ref(`nt_experience:${sc.key}--${b}`))),
);
for (const [key, baselineRef] of Object.entries(S.baselines)) {
  const id = ref(baselineRef);
  const e = await cma("GET", `/entries/${id}`);
  const foreign = (e?.fields?.nt_experiences?.[LOCALE] ?? []).filter((l) => !ours.has(l.sys.id)).map((l) => l.sys.id);
  if (!foreign.length) continue;
  say(`detach + archive ${foreign.length} UI-made experience(s) on ${key}: ${foreign.join(", ")}`);
  if (dry) continue;
  await removeLinks(id, "nt_experiences", foreign);
  for (const x of foreign) await archiveEntry(x).catch((err) => console.log(`    ! ${x}: ${err.message}`));
}

/* 3. scheduled actions -------------------------------------------------- */
if (!process.argv.includes("--keep-scheduled")) {
  const list = await cma("GET", `${SPACE_BASE}/scheduled_actions?environment.sys.id=${ENVIRONMENT}&sys.status=scheduled&limit=500`);
  for (const action of list?.items ?? []) {
    say(`cancel scheduled ${action.action} of ${action.entity.sys.linkType} ${action.entity.sys.id} at ${action.scheduledFor.datetime}`);
    if (!dry) await cma("DELETE", `${SPACE_BASE}/scheduled_actions/${action.sys.id}?environment.sys.id=${ENVIRONMENT}`);
  }
}

/* 4. Optimization back to scenario.json ---------------------------------- */
if (!dry) {
  const r = spawnSync(process.execPath, [path.join(ROOT, "scripts/demo/seed-optimization.mjs")], { stdio: "inherit", env: process.env });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

void entryLink;
console.log("\n  Reset done. Now: site → Demo panel → Reset visitor.");
