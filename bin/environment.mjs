#!/usr/bin/env node
/**
 * Environment phase: get a Contentful space ready for the demo, using only the management token.
 *
 *   node bin/environment.mjs --target <dir> --brand "<Brand>" [--project marketing-site] [--create]
 *                            [--space <id>] [--org <id>] [--environment master] [--data-bucket development]
 *                            [--rebucket] [--skip-probe] [--json]
 *
 *   The demo is named <brand>-<project> (cubesmart-marketing-site, cubesmart-portal…): one brand, many demos.
 *   1. Space, in this order:
 *      - The space recorded in <target>/.harness.json for this demo name: resumed as is.
 *      - --space / CONTENTFUL_SPACE_ID: used only if it's EMPTY (no content types, entries or assets besides
 *        Personalization's nt_* types). The harness never builds into a space that already has models or content.
 *      - Otherwise a new space in the organization (--org / CONTENTFUL_ORGANIZATION_ID, or the token's only one),
 *        with the nice name of <brand>-<project>: capital case, spaces for dashes ("ASPCA Marketing Site").
 *        If that name (or the old slug name) is already taken, it stops: pick another --project.
 *        It only creates with --create; without it, it reports what it would create and exits 3.
 *   2. API key "<brand>-<project> (Demo MK I)": the Delivery and Preview tokens the scaffold uses.
 *   3. Contentful Personalization app: installed (this accepts the Marketplace terms for the app).
 *   4. Data bucket: the space environment is connected to it (default "development").
 *   5. Experience API probe: one real page event must get a profile back. If the connection still 404s
 *      (ERR_CONFIG_NOT_FOUND), the same connection is re-saved once and probed again. --skip-probe skips it.
 *   6. Personalization content types (nt_mergetag, nt_audience, nt_experience): created if the app didn't.
 *
 * Idempotent: re-running checks each step and changes only what's missing. Writes the non-secret results to
 * <target>/.harness.json (slug, project, space, environment, organization, apiKeyId, dataBucket). Never prints tokens.
 * Exit codes: 0 ready · 1 error · 2 needs an input (see `needs`) · 3 approval needed to create the space.
 */
import fs from "node:fs";
import path from "node:path";

import {
  args, cma, fail, HARNESS, ok, p13n, PERSONALIZATION, PERSONALIZATION_APP_ID, personalizationInstalled,
  personalizationToken, DEFAULT_PROJECT, demoName, readState, spaceContents, spaceName, step, warn, writeState,
} from "./lib/common.mjs";

const a = args();
const target = path.resolve(a.target || a._[0] || process.env.HARNESS_TARGET_DIR || ".");
const state = readState(target) ?? {};
const brand = a.brand || state.brand;
const token = process.env.CONTENTFUL_MANAGEMENT_TOKEN;
const quiet = Boolean(a.json);
const say = (fn) => (m) => quiet || fn(m);
const [OK, WARN, STEP] = [say(ok), say(warn), say(step)];

const result = { target, space: null, environment: null, organization: null, created: [], needs: [] };
const finish = (code, extra = {}) => {
  Object.assign(result, extra);
  if (quiet) console.log(JSON.stringify(result, null, 2));
  else if (code !== 0) for (const n of result.needs) fail(n);
  process.exit(code);
};

if (!token) finish(2, { needs: ["CONTENTFUL_MANAGEMENT_TOKEN is not set"] });
if (!brand) finish(2, { needs: ["--brand is required"] });

const project = a.project || state.project || process.env.HARNESS_PROJECT || DEFAULT_PROJECT;
const slug = demoName(brand, project);
if (state.slug && state.slug !== slug)
  finish(2, { needs: [`${target} belongs to the demo "${state.slug}", not "${slug}". Use another --target, or the same --project`] });
result.slug = slug;

const environment = a.environment || state.environment || process.env.CONTENTFUL_ENVIRONMENT || "master";
const bucketWanted = String(a["data-bucket"] || process.env.HARNESS_DATA_BUCKET || state.dataBucket || "development");
const own = state.space; // this demo's space, recorded when it was created or adopted
let space = own || a.space || process.env.CONTENTFUL_SPACE_ID;
let org = a.org || state.organization || process.env.CONTENTFUL_ORGANIZATION_ID;
if (own && a.space && a.space !== own)
  finish(2, { needs: [`this demo already uses space ${own}; --space ${a.space} would switch it. Use a new --target and --project instead`] });
fs.mkdirSync(target, { recursive: true });

/* ------------------------------------------------------------------ space */
STEP("Space");
if (space) {
  const s = await cma(token, "GET", `/spaces/${space}`);
  org = s.sys.organization.sys.id;
  if (own) OK(`Resuming this demo's space "${s.name}" (${space})`);
  else {
    // A space we didn't create: only an empty one may be used, so nothing that exists is ever overwritten.
    const c = await spaceContents(token, space, environment);
    if (!c.empty)
      finish(2, {
        needs: [
          `space "${s.name}" (${space}) already has ${c.contentTypes} content types, ${c.entries} entries and ${c.assets} assets. ` +
            `The harness never builds into a space with existing models or content: drop --space / CONTENTFUL_SPACE_ID to create "${slug}"`,
        ],
      });
    writeState(target, { brand, project, slug, space, organization: org, environment, spaceCreatedByHarness: false });
    OK(`Using the empty space "${s.name}" (${space})`);
  }
} else {
  if (!org) {
    const orgs = (await cma(token, "GET", "/organizations?limit=100")).items;
    if (orgs.length === 1) org = orgs[0].sys.id;
    else
      finish(2, {
        needs: ["organizationId: the token can see several organizations; set CONTENTFUL_ORGANIZATION_ID or pass --org"],
        organizations: orgs.map((o) => ({ id: o.sys.id, name: o.name })),
      });
  }
  const name = spaceName(slug, brand);
  // Older demos named the space by its slug: either name counts as taken.
  const existing = (await cma(token, "GET", "/spaces?limit=1000")).items.find(
    (s) => (s.name === name || s.name === slug) && s.sys.organization?.sys.id === org,
  );
  if (existing)
    finish(2, {
      needs: [
        `a space named "${existing.name}" already exists (${existing.sys.id}). It's never reused or overwritten: resume it from its own ` +
          `demo folder (its .harness.json), or give this demo another --project (e.g. ${slug}-2)`,
      ],
    });
  if (!a.create) finish(3, { wouldCreate: { name, organization: org, environment }, needs: [`approval to create the space "${name}" (re-run with --create)`] });

  const created = await cma(token, "POST", "/spaces", { name, defaultLocale: "en-US" }, { "X-Contentful-Organization": org });
  space = created.sys.id;
  result.created.push("space");
  writeState(target, { brand, project, slug, space, organization: org, environment, spaceCreatedByHarness: true });
  OK(`Created space "${name}" (${space})`);
}
result.space = space;
result.organization = org;

/* ------------------------------------------------------------ environment */
let env;
for (let i = 0; i < 30; i++) {
  try {
    env = await cma(token, "GET", `/spaces/${space}/environments/${environment}`);
  } catch (e) {
    if (e.status !== 404 || !result.created.includes("space")) {
      if (e.status === 404) finish(2, { needs: [`environment "${environment}" doesn't exist in ${space} (the harness never creates environments)`] });
      throw e;
    }
  }
  if (env?.sys.status?.sys.id === "ready") break;
  await new Promise((r) => setTimeout(r, 2000));
}
if (env?.sys.status?.sys.id !== "ready") throw new Error(`environment "${environment}" isn't ready yet; re-run in a minute`);
const envId = env.sys.aliasedEnvironment?.sys.id ?? environment; // the real id when `master` is an alias
result.environment = environment;
OK(`Environment ${environment}${envId !== environment ? ` (alias of ${envId})` : ""} is ready`);

/* ---------------------------------------------------------------- API key */
STEP("API key");
const keyName = `${slug} (Demo MK I)`;
const envLink = { sys: { type: "Link", linkType: "Environment", id: environment } };
const keys = (await cma(token, "GET", `/spaces/${space}/api_keys?limit=100`)).items;
let key = keys.find((k) => k.sys.id === state.apiKeyId) ?? keys.find((k) => k.name === keyName);
if (!key) {
  key = await cma(token, "POST", `/spaces/${space}/api_keys`, {
    name: keyName,
    description: "Created by the Demo MK I harness for the demo site.",
    environments: [envLink],
  });
  result.created.push("apiKey");
  OK(`Created API key "${keyName}" (Delivery + Preview)`);
} else {
  if (!key.environments.some((e) => e.sys.id === environment)) {
    key = await cma(token, "PUT", `/spaces/${space}/api_keys/${key.sys.id}`, {
      name: key.name,
      description: key.description,
      environments: [...key.environments, envLink],
    }, { "X-Contentful-Version": String(key.sys.version) });
  }
  OK(`Using API key "${key.name}"`);
}
result.apiKeyId = key.sys.id;
writeState(target, { brand, project, slug, space, organization: org, environment, apiKeyId: key.sys.id });

/* -------------------------------------------------- Personalization app */
STEP("Contentful Personalization");
if (await personalizationInstalled(token, space, environment)) OK("App installed");
else {
  await cma(
    token,
    "PUT",
    `/spaces/${space}/environments/${environment}/app_installations/${PERSONALIZATION_APP_ID}`,
    { parameters: {} },
    { "X-Contentful-Marketplace": PERSONALIZATION.marketplaceTerms },
  );
  result.created.push("personalizationApp");
  OK("Installed the Contentful Personalization app");
}

/* ------------------------------------------------------------ data bucket */
let nt;
for (let i = 0; !nt; i++) {
  try {
    nt = await personalizationToken(token, space, environment, org);
  } catch (e) {
    if (i >= 4) throw e; // a fresh install can take a few seconds to accept signed requests
    await new Promise((r) => setTimeout(r, 3000));
  }
}
const buckets = (await p13n(nt, "GET", `${PERSONALIZATION.management}/v1/organizations/${org}/data_buckets`)) ?? [];
const bucket = buckets.find((b) => b.slug === bucketWanted || b.name.toLowerCase() === bucketWanted.toLowerCase());
if (!bucket)
  finish(2, { needs: [`data bucket "${bucketWanted}" not found; available: ${buckets.map((b) => b.slug).join(", ") || "none"}`] });

const connections = `${PERSONALIZATION.integration}/v2/organizations/${org}/connections`;
const conn = ((await p13n(nt, "GET", `${connections}?spaceId=${space}&environmentId=${envId}`)) ?? [])[0] ?? null;
if (!conn) {
  const made = await p13n(nt, "POST", connections, {
    spaceId: space,
    environmentId: envId,
    ...(envId !== environment ? { environmentAlias: environment } : {}),
    dataBucket: bucket.slug,
  });
  result.created.push("connection");
  result.connectionId = made?.id;
  OK(`Connected ${space}/${environment} to the "${bucket.name}" data bucket`);
} else if (conn.dataBucket === bucket.slug) {
  result.connectionId = conn.id;
  OK(`Data bucket: ${bucket.name}`);
} else if (a.rebucket) {
  await p13n(nt, "PATCH", `${connections}/${conn.id}`, { dataBucket: bucket.slug });
  result.connectionId = conn.id;
  OK(`Moved the connection from "${conn.dataBucket}" to "${bucket.name}"`);
} else {
  result.connectionId = conn.id;
  WARN(`Already connected to data bucket "${conn.dataBucket}" (not "${bucket.slug}"); kept. Pass --rebucket to move it`);
}
result.dataBucket = conn && !a.rebucket ? conn.dataBucket : bucket.slug;

/* ------------------------------------------- Experience API: is it really live? */
// A connection can exist and still not serve: LifeLabs' answered 404 ERR_CONFIG_NOT_FOUND for 2 hours while
// `aces doctor` said "connected" (it sends no events, and the 400 it gets back is validation, not a config).
// Probe with one real page event; if it still 404s after a short wait, re-save the same connection once (no move),
// which made the API answer within a minute. rules/known-issues.md → "Experience API 404 after connecting".
const experienceStatus = async () => {
  const now = new Date().toISOString();
  const page = { title: "Demo MK I probe", path: "/", url: "https://demo-mk1.invalid/", referrer: "", search: "", query: {} };
  const event = {
    type: "page", channel: "server", messageId: crypto.randomUUID(), originalTimestamp: now, timestamp: now, sentAt: now,
    properties: page,
    context: { campaign: {}, gdpr: { isConsentGiven: true }, library: { name: "demo-mk1-probe", version: "1.0.0" }, locale: "en-US", page, userAgent: "demo-mk1" },
  };
  try {
    const res = await fetch(
      `https://experience.ninetailed.co/v3/spaces/${encodeURIComponent(space)}/environments/${encodeURIComponent(environment)}/profiles?locale=en-US`,
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ events: [event] }), signal: AbortSignal.timeout(10_000) },
    );
    if (res.ok) return "live";
    const text = await res.text().catch(() => "");
    return res.status === 404 ? "not-found" : `HTTP ${res.status} ${text.slice(0, 120)}`;
  } catch (e) {
    return `unreachable (${e.message})`;
  }
};
const waitLive = async (seconds) => {
  let last;
  for (let t = 0; t <= seconds; t += 10) {
    last = await experienceStatus();
    if (last === "live" || !["not-found"].includes(last)) return last;
    if (t < seconds) await new Promise((r) => setTimeout(r, 10_000));
  }
  return last;
};
if (!a["skip-probe"]) {
  STEP("Experience API");
  let live = await waitLive(result.created.includes("connection") ? 60 : 10);
  if (live === "not-found" && result.connectionId) {
    WARN("The Experience API still answers 404 for this environment: re-saving the connection once");
    await p13n(nt, "PATCH", `${connections}/${result.connectionId}`, { dataBucket: result.dataBucket });
    result.resavedConnection = true;
    live = await waitLive(120);
  }
  result.experienceApi = live;
  if (live === "live") OK("Experience API serves this environment (a real page event got a profile back)");
  else if (live === "not-found")
    WARN("The Experience API still answers 404 after a re-save. Pages will render baseline content until it goes live; check the Personalization app's configuration (rules/known-issues.md)");
  else WARN(`Couldn't confirm the Experience API (${live}); re-run this phase before Optimization`);
}

/* ------------------------------------------- Personalization content types */
const defs = JSON.parse(fs.readFileSync(path.join(HARNESS, "bin/lib/personalization-types.json"), "utf8"));
const base = `/spaces/${space}/environments/${environment}/content_types`;
const present = async () =>
  new Set((await cma(token, "GET", `${base}?limit=1000`)).items.filter((c) => c.sys.publishedVersion).map((c) => c.sys.id));
let have = await present();
for (let i = 0; i < 5 && !defs.contentTypes.every((d) => have.has(d.sys.id)); i++) {
  await new Promise((r) => setTimeout(r, 3000)); // the app may create them itself; give it a moment
  have = await present();
}
for (const def of defs.contentTypes) {
  const id = def.sys.id;
  if (have.has(id)) continue;
  let ct;
  try {
    ct = await cma(token, "GET", `${base}/${id}`); // exists as a draft
  } catch (e) {
    if (e.status !== 404) throw e;
    ct = await cma(token, "PUT", `${base}/${id}`, { name: def.name, description: def.description, displayField: def.displayField, fields: def.fields });
  }
  ct = await cma(token, "PUT", `${base}/${id}/published`, undefined, { "X-Contentful-Version": String(ct.sys.version) });
  const ei = await cma(token, "GET", `${base}/${id}/editor_interface`);
  const want = defs.editorInterfaces[id] ?? {};
  await cma(token, "PUT", `${base}/${id}/editor_interface`, Object.fromEntries(Object.entries(want).filter(([, v]) => v !== undefined)), {
    "X-Contentful-Version": String(ei.sys.version),
  });
  result.created.push(id);
  OK(`Created ${id} (${def.name})`);
}
if (defs.contentTypes.every((d) => have.has(d.sys.id))) OK("Personalization content types present");

writeState(target, {
  brand,
  project,
  slug,
  space,
  organization: org,
  environment,
  apiKeyId: key.sys.id,
  dataBucket: result.dataBucket,
});
STEP("Environment ready");
OK(`${slug} · space ${space} · env ${environment} · data bucket ${result.dataBucket} · API key ${key.sys.id}`);
finish(0, { ready: true });
