/**
 * Optimization from demo/scenario.json (idempotent):
 *   Dynamic Tags → audiences → variants → experiences (personalizations + A/B test)
 *   → attached to each baseline's nt_experiences in priority order.
 *
 *   pnpm demo:optimization
 *
 * Run after seed-content.mjs (baselines must exist). Needs the Contentful
 * Personalization app installed (nt_audience / nt_experience / nt_mergetag types).
 */
import { cma, entryLink, flush, idOf, log, readScenario, ref, syncEntryViews, upsertEntry } from "./lib.mjs";

const S = readScenario();

/* ------------------------------------------------------------ rule builders */
const pathKey = { id: "context_page_path", key: "context_page_path", value: "context_page_path", label: "Path", useOnce: true, category: { name: "path", label: "Path", type: "string" } };
const utmKey = { id: "context_campaign_name", key: "context_campaign_name", value: "context_campaign_name", label: "Campaign Name", useOnce: true, category: { name: "utm_parameter", label: "UTM Parameter", type: "string" } };

const condition = (a) => {
  if (a.trait) return { type: "identify", count: "1", key: a.trait.key, operator: a.trait.operator ?? "equal", value: String(a.trait.value), conditions: [] };
  if (a.path)
    return { type: "page", count: String(a.path.count ?? 1), key: "", value: "", operator: "greaterThanInclusive", conditions: [{ key: pathKey, operator: a.path.operator ?? "contains", value: a.path.value }] };
  if (a.utmCampaign)
    return { type: "page", count: "1", key: "", value: "", operator: "greaterThanInclusive", conditions: [{ key: utmKey, operator: "equal", value: a.utmCampaign }] };
  if (a.location) return locationCondition(a.location.key, a.location.value);
  if (a.rules) return null; // raw nt_rules given
  throw new Error(`Unknown audience rule: ${JSON.stringify(a)}`);
};
const locationCondition = (key = "region", value) => ({ type: "location", count: "1", key, operator: "equal", value, conditions: [] });
/**
 * Geolocation: ONE location key, one condition per value, OR'd ({ locations: { key: "region", values: [...] } }).
 * "NYC tri-state" = region New York OR New Jersey OR Connecticut. No extra country/city conditions unless the
 * brief names them (rules/optimization.md → Geolocation).
 */
const rules = (a) =>
  a.rules
    ? a.rules
    : a.locations
      ? { any: a.locations.values.map((v) => ({ all: [locationCondition(a.locations.key, v)] })) }
      : { any: [{ all: [condition(a)] }] };

/* ----------------------------------------------------------- Dynamic Tags */
for (const t of S.mergeTags ?? []) {
  await upsertEntry("nt_mergetag", t.key, { nt_name: t.name, nt_mergetag_id: t.id, nt_fallback: t.fallback ?? "" });
  log(`Dynamic Tag: ${t.name} (${t.id})`);
}

/* ------------------------------------------------- audiences, variants, experiences */
const byBaseline = new Map(); // baseline entry id → [{ key, experienceId }]
const configFor = (baselineId, variantId, kind) => ({
  traffic: 1,
  distribution: kind === "abtest" ? [0.5, 0.5] : [0, 1],
  components: [{ type: "EntryReplacement", baseline: { id: baselineId }, variants: [{ id: variantId, hidden: false }] }],
  primaryMetric: "",
});

for (const sc of S.scenarios) {
  let audienceId;
  if (sc.kind !== "abtest") {
    audienceId = await upsertEntry("nt_audience", sc.key, {
      nt_name: sc.audience.name,
      nt_description: sc.audience.description ?? "",
      // The audience id IS the entry id, as the Personalization app makes them: the preview panel groups
      // experiences by the linked audience entry's sys.id, so a separate id leaves them all under "All Visitors".
      nt_audience_id: idOf("nt_audience", sc.key),
      nt_rules: rules(sc.audience),
    });
    log(`Audience: ${sc.audience.name}`);
  }

  for (const [baselineKey, variant] of Object.entries(sc.variants ?? {})) {
    const baselineRef = S.baselines[baselineKey];
    if (!baselineRef) throw new Error(`Scenario ${sc.key}: unknown baseline "${baselineKey}"`);
    const baselineId = ref(baselineRef);
    const contentType = variant.contentType ?? baselineRef.split(":")[0];
    const variantId = await upsertEntry(contentType, `${baselineKey}--${sc.key}`, variant.fields);

    const expKey = `${sc.key}--${baselineKey}`;
    const experienceId = await upsertEntry("nt_experience", expKey, {
      nt_name: variant.experienceName ?? `${sc.label} | ${baselineKey}`,
      nt_description: sc.audience?.description ?? sc.hypothesis ?? "",
      nt_type: sc.kind === "abtest" ? "nt_experiment" : "nt_personalization",
      nt_experience_id: idOf("nt_experience", expKey), // = the entry id (app convention), like nt_audience_id
      nt_config: configFor(baselineId, variantId, sc.kind),
      ...(audienceId ? { nt_audience: entryLink(audienceId) } : {}),
      nt_variants: [entryLink(variantId)],
    });
    if (!byBaseline.has(baselineId)) byBaseline.set(baselineId, []);
    byBaseline.get(baselineId).push({ key: sc.key, experienceId });
    log(`${sc.kind === "abtest" ? "Experiment" : "Experience"}: ${sc.label} → ${baselineKey}`);
  }
}

/* ------------------------------------------- attach in priority order */
await flush(); // tags, audiences, variants and experiences in one checked batch
const order = S.experienceOrder ?? S.scenarios.map((s) => s.key);
for (const [baselineId, list] of byBaseline) {
  list.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  const e = await cma("GET", `/entries/${baselineId}`);
  if (!e.fields.nt_experiences && !(await cma("GET", `/content_types/${e.sys.contentType.sys.id}`)).fields.some((f) => f.id === "nt_experiences")) {
    throw new Error(`${e.sys.contentType.sys.id} has no nt_experiences field: run \`pnpm exec aces component add-optimization <Name>\``);
  }
  // Keep experiences an editor attached in the UI after ours (reset.mjs detaches them).
  const ours = new Set(list.map((x) => x.experienceId));
  const existing = (e.fields.nt_experiences?.["en-US"] ?? []).filter((l) => !ours.has(l.sys.id));
  const saved = await cma("PUT", `/entries/${baselineId}`, {
    body: { fields: { ...e.fields, nt_experiences: { "en-US": [...list.map((x) => entryLink(x.experienceId)), ...existing] } } },
    headers: { "X-Contentful-Version": String(e.sys.version) },
  });
  await cma("PUT", `/entries/${baselineId}/published`, { headers: { "X-Contentful-Version": String(saved.sys.version) } });
  log(`Attached ${list.length} to ${e.sys.contentType.sys.id} ${baselineId} (${list.map((x) => x.key).join(" → ")})`);
}

void idOf;
// The nt_* types exist now: give them their Optimization folder views.
const views = await syncEntryViews();
log(`Entry views ${views.changed ? "updated" : "up to date"}`);
console.log("\n  Optimization ready. Experiences and baselines are published.");
