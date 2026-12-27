/**
 * Contentful Management API helpers for this demo's scripts (copied in by
 * Demo MK I; this demo owns it now). No dependencies.
 *
 *   node --env-file=.env.local scripts/demo/<script>.mjs
 *
 * Space and environment come from .env.local (NEXT_PUBLIC_CF_SPACE /
 * NEXT_PUBLIC_CF_ENVIRONMENT). The management token comes from
 * CONTENTFUL_MANAGEMENT_TOKEN or NEXT_CF_MANAGEMENT_TOKEN. It is never logged.
 *
 * Everything is idempotent: ids are deterministic (stableId), writes are upserts.
 *
 * Seed writes are planned, then applied together (see "Seed plan" below):
 * upsertEntry / patchEntry / upsertAsset record what they want and return the
 * id at once. Before anything is written, the whole plan is checked against
 * the content model and every problem is listed together; entries already
 * identical in Contentful are skipped; the rest are written a few at a time and
 * published last. A plan is applied by `await flush()` (call it at the end of a
 * script), automatically before any direct `cma()` call, and when the script
 * ends. `--dry-run` (or DEMO_SEED_DRY=1) checks and reports without writing;
 * `--verbose` lists what gets written; `--force` rewrites unchanged entries too.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");

const fileEnv = (() => {
  const f = path.join(ROOT, ".env.local");
  if (!fs.existsSync(f)) return {};
  return Object.fromEntries(
    fs
      .readFileSync(f, "utf8")
      .split("\n")
      .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
      .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "")]),
  );
})();
const env = (k) => process.env[k] || fileEnv[k];
const state = (() => {
  const f = path.join(ROOT, ".harness.json");
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {};
})();

export const SPACE = env("NEXT_PUBLIC_CF_SPACE") || env("CONTENTFUL_SPACE_ID");
export const ENVIRONMENT = env("NEXT_PUBLIC_CF_ENVIRONMENT") || env("CONTENTFUL_ENVIRONMENT") || "master";
export const LOCALE = env("DEMO_LOCALE") || "en-US";
export const SLUG = state.slug || path.basename(ROOT);
const TOKEN = env("CONTENTFUL_MANAGEMENT_TOKEN") || env("NEXT_CF_MANAGEMENT_TOKEN");
if (!SPACE) throw new Error("No space id: set NEXT_PUBLIC_CF_SPACE in .env.local");
if (!TOKEN) throw new Error("No management token: set CONTENTFUL_MANAGEMENT_TOKEN (or NEXT_CF_MANAGEMENT_TOKEN in .env.local)");

export const SPACE_BASE = `https://api.contentful.com/spaces/${SPACE}`;
export const BASE = `${SPACE_BASE}/environments/${ENVIRONMENT}`;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const log = (m) => console.log(`  ✓ ${m}`);

export const DRY = process.argv.includes("--dry-run") || env("DEMO_SEED_DRY") === "1";
/** --verbose: list each entry that gets written and which fields changed. */
const VERBOSE = process.argv.includes("--verbose");
/** --force: write and publish every planned entry, even unchanged ones (e.g. to undo edits made in Contentful). */
const FORCE = process.argv.includes("--force");

/** Requests per second to the CMA (its limit is 10/s per token). Requests are spaced to stay under it. */
const RPS = Number(env("CMA_RPS") || 8);
let nextSlot = 0;
const slot = async () => {
  const now = Date.now();
  const at = Math.max(now, nextSlot);
  nextSlot = at + 1000 / RPS;
  if (at > now) await sleep(at - now);
};

/**
 * CMA request. `p` is relative to the environment unless it starts with http.
 * GET 404 → null. Retries 429 using the reset header. Applies any planned seed
 * writes first, so a direct call always sees them.
 */
export const cma = async (method, p, opts) => {
  await flush();
  if (DRY && method !== "GET") {
    console.log(`\n  Dry run: stopping before a direct write (${method} ${p}). Nothing was written.`);
    process.exit(dryExitCode());
  }
  return request(method, p, opts);
};

const request = async (method, p, { body, headers = {}, raw = false } = {}) => {
  for (let attempt = 0; attempt < 8; attempt++) {
    await slot();
    const res = await fetch(p.startsWith("http") ? p : `${BASE}${p}`, {
      method,
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        "Content-Type": raw ? "application/octet-stream" : "application/vnd.contentful.management.v1+json",
        ...headers,
      },
      body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
    });
    if (res.status === 429) {
      await sleep(Number(res.headers.get("x-contentful-ratelimit-reset") || 1) * 1000 + 250);
      continue;
    }
    const text = await res.text();
    const json = text ? JSON.parse(text) : {};
    if (!res.ok) {
      if (res.status === 404 && method === "GET") return null;
      const err = new Error(`${method} ${p} → ${res.status} ${json.message || ""} ${json.details ? JSON.stringify(json.details) : ""}`);
      err.status = res.status;
      throw err;
    }
    return json;
  }
  throw new Error(`${method} ${p}: rate limited`);
};
const v = (x) => ({ "X-Contentful-Version": String(x.sys.version) });

/* ---------------------------------------------------------------- ids */

/** Deterministic 22-char entry/asset id for a key ("hero:home", "asset:logo"). */
export const stableId = (key) => crypto.createHash("sha1").update(`${SLUG}:${key}`).digest("hex").slice(0, 22);
/** Deterministic UUID (audience / experience ids). */
export const stableUuid = (key) => {
  const h = crypto.createHash("sha1").update(`${SLUG}:${key}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
/** Entry id for upsertEntry(contentType, key). */
export const idOf = (contentType, key) => stableId(`${contentType}:${key}`);
/** "hero:home" → id. */
export const ref = (typeKey) => {
  const i = typeKey.indexOf(":");
  return idOf(typeKey.slice(0, i), typeKey.slice(i + 1));
};

export const entryLink = (id) => ({ sys: { type: "Link", linkType: "Entry", id } });
export const assetLink = (id) => ({ sys: { type: "Link", linkType: "Asset", id } });

/* ------------------------------------------------------- content types */

export const getType = (id) => cma("GET", `/content_types/${id}`);

/**
 * Create or update a content type. Listed fields replace same-id fields or are
 * appended; fields not listed are kept (CLI fields, nt_experiences…).
 * A field's `helpText` isn't part of the content type (the CMA rejects it): it's
 * moved onto the field's editor control after the type is saved.
 */
export const upsertType = async (id, { name, description, displayField, fields: given = [] }) => {
  checkTypeId(id);
  const help = Object.fromEntries(given.filter((f) => f.helpText).map((f) => [f.id, f.helpText]));
  const fields = given.map(({ helpText, ...f }) => (void helpText, f));
  const saved = await putType(id, { name, description, displayField, fields });
  if (Object.keys(help).length) await setHelpText(id, help);
  return saved;
};

/**
 * Contentful's GraphQL API names each type after its id (first letter upper-cased). Ids that land on one of its
 * own types break the whole schema: every query then fails ("Unknown type Location"), so refuse them up front.
 */
const GRAPHQL_RESERVED = new Set([
  "Asset", "Entry", "Location", "Query", "Sys", "EntrySys", "AssetSys", "ContentfulMetadata", "ContentfulTag", "Dimension",
  "Quality", "HexColor", "DateTime", "Json", "JSON", "ImageTransformOptions", "ImageFormat", "ImageResizeFocus",
  "ImageResizeStrategy", "ResourceLink", "ResourceSys", "TaxonomyConcept", "TaxonomyConceptScheme", "Concept", "ConceptScheme",
]);
/** Next-best ids for the reserved names briefs ask for most. Keep the brand's word as the display name and route. */
const RESERVED_SUGGEST = {
  location: ["serviceCentre", "storeLocation", "clinic", "branch"],
  entry: ["entryForm", "submission"],
  asset: ["mediaItem", "download"],
  query: ["searchQuery", "inquiry"],
  concept: ["topic", "theme"],
};
export const reservedTypeId = (id) => {
  const gql = id.charAt(0).toUpperCase() + id.slice(1);
  return GRAPHQL_RESERVED.has(gql) || /(Collection|LinkingCollections|Filter|Order)$/.test(gql) ? gql : null;
};
const reservedMessage = (id, gql) => {
  const ideas = RESERVED_SUGGEST[id.toLowerCase()] ?? [`${id}Item`];
  return `Content type id "${id}" clashes with Contentful's GraphQL type ${gql} and breaks every query on the site. ` +
    `Use a specific id instead (${ideas.map((x) => `"${x}"`).join(", ")}) and keep "${gql}" as the display name and route ` +
    `(e.g. aces page add "Service Centre" --path locations, shown as "📄 Location"). See the harness's rules/known-issues.md.`;
};
export const checkTypeId = (id) => {
  const gql = reservedTypeId(id);
  if (gql) throw new Error(reservedMessage(id, gql));
};
/** Types made outside upsertType (aces page add "Location") are caught here, before the site is built on them. */
export const checkSpaceTypeIds = (types) => {
  const bad = types.map((t) => [t.sys.id, reservedTypeId(t.sys.id)]).filter(([, g]) => g);
  if (bad.length) throw new Error(bad.map(([id, g]) => reservedMessage(id, g)).join("\n"));
};

/** Help text lives on the editor interface: set it on each field's control. */
const setHelpText = async (id, help) => {
  const ei = await cma("GET", `/content_types/${id}/editor_interface`);
  let changed = false;
  for (const c of ei.controls ?? []) {
    if (help[c.fieldId] && c.settings?.helpText !== help[c.fieldId]) {
      c.settings = { ...(c.settings ?? {}), helpText: help[c.fieldId] };
      changed = true;
    }
  }
  if (changed)
    await cma("PUT", `/content_types/${id}/editor_interface`, {
      body: { controls: ei.controls, sidebar: ei.sidebar, editors: ei.editors, groupControls: ei.groupControls, editorLayout: ei.editorLayout },
      headers: v(ei),
    });
};

const putType = async (id, { name, description, displayField, fields }) => {
  const existing = await getType(id);
  const ordered = existing
    ? [
        ...existing.fields.map((f) => fields.find((n) => n.id === f.id) ?? f),
        ...fields.filter((n) => !existing.fields.some((f) => f.id === n.id)),
      ]
    : fields;
  const saved = await cma("PUT", `/content_types/${id}`, {
    body: {
      name: name ?? existing?.name ?? id,
      description: description ?? existing?.description ?? "",
      displayField: displayField ?? existing?.displayField ?? fields[0]?.id,
      fields: ordered,
    },
    headers: existing ? v(existing) : {},
  });
  await cma("PUT", `/content_types/${id}/published`, { headers: v(saved) });
  return saved;
};

/** Add values to a Symbol field's `in` validation (e.g. a new button style). */
export const addAllowedValues = async (ctId, fieldId, values) => {
  const ct = await getType(ctId);
  const field = ct.fields.find((f) => f.id === fieldId);
  const target = field.items ?? field;
  const rule = target.validations.find((x) => x.in);
  if (!rule) return;
  const add = values.filter((x) => !rule.in.includes(x));
  if (!add.length) return;
  rule.in.push(...add);
  await upsertType(ctId, { fields: [field] });
};

/** Allow more content types in a link field (e.g. a page body accepting a new component). */
export const allowLinkTypes = async (ctId, fieldId, types) => {
  const ct = await getType(ctId);
  const field = ct.fields.find((f) => f.id === fieldId);
  const target = field.items ?? field;
  let rule = target.validations.find((x) => x.linkContentType);
  if (!rule) target.validations.push((rule = { linkContentType: [] }));
  const add = types.filter((t) => !rule.linkContentType.includes(t));
  if (!add.length) return;
  rule.linkContentType.push(...add);
  await upsertType(ctId, { fields: [field] });
};

export const setEditor = async (ctId, fieldId, widget) => {
  const ei = await cma("GET", `/content_types/${ctId}/editor_interface`);
  const controls = (ei.controls ?? []).filter((c) => c.fieldId !== fieldId);
  controls.push({ fieldId, ...widget });
  await cma("PUT", `/content_types/${ctId}/editor_interface`, {
    body: { controls, sidebar: ei.sidebar, editors: ei.editors, groupControls: ei.groupControls, editorLayout: ei.editorLayout },
    headers: v(ei),
  });
};

/** Field builders. */
const base = (id, name, type, o) => ({ id, name, type, localized: false, required: false, validations: [], disabled: false, omitted: false, ...o });
export const F = {
  symbol: (id, name, o = {}) => base(id, name, "Symbol", o),
  text: (id, name, o = {}) => base(id, name, "Text", o),
  int: (id, name, o = {}) => base(id, name, "Integer", o),
  number: (id, name, o = {}) => base(id, name, "Number", o),
  bool: (id, name, o = {}) => base(id, name, "Boolean", o),
  date: (id, name, o = {}) => base(id, name, "Date", o),
  json: (id, name, o = {}) => base(id, name, "Object", o),
  symbols: (id, name, o = {}) => base(id, name, "Array", { items: { type: "Symbol", validations: [] }, ...o }),
  oneOf: (id, name, values, o = {}) => base(id, name, "Symbol", { validations: [{ in: values }], ...o }),
  slug: (id = "slug", name = "Slug", o = {}) => base(id, name, "Symbol", { required: true, validations: [{ unique: true }], ...o }),
  link: (id, name, types, o = {}) => base(id, name, "Link", { linkType: "Entry", validations: [{ linkContentType: types }], ...o }),
  asset: (id, name, o = {}) => base(id, name, "Link", { linkType: "Asset", ...o }),
  links: (id, name, types, o = {}) =>
    base(id, name, "Array", {
      validations: o.max ? [{ size: { max: o.max } }] : [],
      items: { type: "Link", linkType: "Entry", validations: [{ linkContentType: types }] },
    }),
  richText: (id, name, inlineTypes = ["nt_mergetag", "hyperlink", "button"], o = {}) =>
    base(id, name, "RichText", { validations: [{ nodes: { "embedded-entry-inline": [{ linkContentType: inlineTypes }] } }], ...o }),
};

/* ------------------------------------------------------------- entries */

/** { field: value } → { field: { [locale]: value } }. Other locales already on the entry are kept when merging. */
const localize = (fields, locale = LOCALE) =>
  Object.fromEntries(Object.entries(fields).filter(([, x]) => x !== undefined).map(([k, x]) => [k, { [locale]: x }]));

export const publishEntry = async (id) => {
  const e = await cma("GET", `/entries/${id}`);
  return cma("PUT", `/entries/${id}/published`, { headers: v(e) });
};
export const unpublishEntry = async (id) => {
  const e = await cma("GET", `/entries/${id}`);
  if (!e?.sys.publishedVersion) return e;
  return cma("DELETE", `/entries/${id}/published`, { headers: v(e) });
};
export const archiveEntry = async (id) => {
  let e = await cma("GET", `/entries/${id}`);
  if (!e || e.sys.archivedVersion) return;
  if (e.sys.publishedVersion) e = await cma("DELETE", `/entries/${id}/published`, { headers: v(e) });
  await cma("PUT", `/entries/${id}/archived`, { headers: v(e) });
};

/**
 * Plan an entry with a deterministic id (written and published by flush()).
 * Default: merge these fields into the entry (other fields and other locales are kept).
 * `replace: true`: the entry gets exactly these fields. `publish: false`: left as a draft.
 * `locale: "fr-CA"`: write the fields in that locale (a translation next to the default copy).
 * Returns the entry id right away.
 */
export const upsertEntry = async (contentType, key, fields, { publish = true, replace = false, locale } = {}) => {
  const id = idOf(contentType, key);
  planEntry(id, { type: contentType, key: `${contentType}:${key}`, publish, op: { replace, fields: localize(await resolveFields(fields), locale) } });
  return id;
};

/**
 * Plan a change to an entry that exists already (or is planned): merge these fields, then publish.
 * `locale` as in upsertEntry: `patchEntry(id, { headline: "Bonjour" }, { locale: "fr-CA" })`. Returns the id.
 */
export const patchEntry = async (id, fields, { publish = true, locale } = {}) => {
  planEntry(id, { publish, patch: true, op: { replace: false, fields: localize(await resolveFields(fields), locale) } });
  return id;
};

export const findEntries = async (contentType, query = "") =>
  (await cma("GET", `/entries?content_type=${contentType}&limit=1000${query}`))?.items ?? [];

/** Remove links to `ids` from an array field and republish if it was published. */
export const removeLinks = async (entryId, fieldId, ids) => {
  const e = await cma("GET", `/entries/${entryId}`);
  const list = e?.fields?.[fieldId]?.[LOCALE] ?? [];
  const kept = list.filter((l) => !ids.includes(l.sys.id));
  if (kept.length === list.length) return false;
  const wasPublished = e.sys.publishedVersion && e.sys.version === e.sys.publishedVersion + 1;
  const saved = await cma("PUT", `/entries/${entryId}`, { body: { fields: { ...e.fields, [fieldId]: { [LOCALE]: kept } } }, headers: v(e) });
  if (wasPublished) await cma("PUT", `/entries/${entryId}/published`, { headers: v(saved) });
  return true;
};

/* -------------------------------------------------------------- assets */

const MIME = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", svg: "image/svg+xml", avif: "image/avif", mp4: "video/mp4", pdf: "application/pdf" };

/**
 * Plan an asset: uploaded by bytes (brand CDNs often block Contentful's URL
 * fetcher), processed, published. `file` is a path relative to the demo root
 * (e.g. research/assets/logo.svg) or `url` is downloaded first. A published
 * asset is left alone. Returns the asset id right away.
 */
export const upsertAsset = async (key, { title, file, url, description }) => {
  const id = stableId(`asset:${key}`);
  if (file && !fs.existsSync(path.resolve(ROOT, file))) problems.push(`asset:${key}: file ${file} not found`);
  if (!assetPlan.has(id)) assetPlan.set(id, { key, title, file, url, description });
  return id;
};

const writeAsset = async (id, { key, title, file, url, description }, existing) => {
  const bytes = file
    ? fs.readFileSync(path.resolve(ROOT, file))
    : Buffer.from(await (await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (demo asset fetch)" } })).arrayBuffer());
  const name = (file ? path.basename(file) : new URL(url).pathname.split("/").pop()) || `${key}.jpg`;
  const ext = name.split(".").pop().toLowerCase();
  const upload = await request("POST", `https://upload.contentful.com/spaces/${SPACE}/uploads`, { body: bytes, raw: true });
  const created = await request("PUT", `/assets/${id}`, {
    body: {
      fields: {
        title: { [LOCALE]: title },
        ...(description ? { description: { [LOCALE]: description } } : {}),
        file: { [LOCALE]: { fileName: name, contentType: MIME[ext] || "application/octet-stream", uploadFrom: { sys: { type: "Link", linkType: "Upload", id: upload.sys.id } } } },
      },
    },
    headers: existing ? v(existing) : {},
  });
  await request("PUT", `/assets/${id}/files/${LOCALE}/process`, { headers: v(created) });
  for (let i = 0; i < 40; i++) {
    await sleep(1000);
    const asset = await request("GET", `/assets/${id}`);
    if (asset.fields.file?.[LOCALE]?.url) {
      await request("PUT", `/assets/${id}/published`, { headers: v(asset) });
      return;
    }
  }
  throw new Error(`asset:${key} did not finish processing`);
};

/* ------------------------------------------------------------ seed plan */

const plan = new Map(); // entry id → { type, key, publish, patch, ops: [{ replace, fields }] }
const assetPlan = new Map(); // asset id → { key, title, file, url, description }
const problems = []; // found while planning (missing files)
const virtual = new Map(); // dry run: entry id → type, planned in an earlier batch (counts as existing)
const virtualAssets = new Set();
const totals = { created: 0, updated: 0, unchanged: 0, assets: 0, checked: 0, problems: 0 };
const dryExitCode = () => (totals.problems ? 1 : 0);

const planEntry = (id, { type, key, publish, patch = false, op }) => {
  const cur = plan.get(id);
  if (!cur) return void plan.set(id, { type, key: key ?? id, publish, patch, ops: [op] });
  cur.type ??= type;
  if (key) cur.key = key;
  cur.patch &&= patch;
  cur.publish = publish;
  cur.ops.push(op);
};

/** Run `fn` over `items`, `n` at a time. Returns the errors (item → message). */
const pool = async (items, n, fn) => {
  const errors = [];
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const item = items[i++];
        try {
          await fn(item);
        } catch (e) {
          errors.push(`${item.key ?? item[0]}: ${e.message}`);
        }
      }
    }),
  );
  return errors;
};

const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

/** Entries or assets by id, 100 per request. */
const fetchByIds = async (kind, ids, select = "") => {
  const out = new Map();
  for (const part of chunks([...new Set(ids)], 100)) {
    const res = await request("GET", `/${kind}?sys.id[in]=${part.join(",")}&limit=1000${select}`);
    for (const x of res?.items ?? []) out.set(x.sys.id, x);
  }
  return out;
};

/** Stable JSON (sorted keys) for comparing field values. */
const canon = (x) =>
  Array.isArray(x) ? `[${x.map(canon).join(",")}]` : x && typeof x === "object" ? `{${Object.keys(x).sort().map((k) => `${JSON.stringify(k)}:${canon(x[k])}`).join(",")}}` : JSON.stringify(x);

/** Fields as Contentful stores them: it drops empty lists and nulls, so a value of [] or null equals no value. */
const stored = (fields) =>
  Object.fromEntries(
    Object.entries(fields ?? {})
      .map(([k, byLocale]) => [k, Object.fromEntries(Object.entries(byLocale ?? {}).filter(([, x]) => !(x === null || (Array.isArray(x) && !x.length))))])
      .filter(([, byLocale]) => Object.keys(byLocale).length),
  );

const finalFields = (entry, existing) => {
  let fields = entry.patch || existing ? structuredClone(existing?.fields ?? {}) : {};
  for (const op of entry.ops) {
    if (op.replace) fields = structuredClone(op.fields);
    else for (const [k, val] of Object.entries(op.fields)) fields[k] = { ...(fields[k] ?? {}), ...val };
  }
  return fields;
};

const RICH_TYPES = new Set([
  "heading-1", "heading-2", "heading-3", "heading-4", "heading-5", "heading-6", "ordered-list", "unordered-list", "hr", "blockquote",
  "embedded-entry-block", "embedded-entry-inline", "embedded-asset-block", "table", "hyperlink", "entry-hyperlink", "asset-hyperlink",
]);
const empty = (x) => x === undefined || x === null || x === "" || (Array.isArray(x) && !x.length);

/**
 * Check one value against a field definition. `link(id, linkType)` returns the target's
 * content type id, true for an asset, or undefined when it doesn't exist.
 */
const checkValue = (field, value, item, say, link) => {
  const rules = item ? field.items?.validations ?? [] : field.validations ?? [];
  const type = item ? field.items.type : field.type;
  const linkType = item ? field.items.linkType : field.linkType;
  for (const rule of rules) {
    if (rule.in && !rule.in.includes(value)) say(`"${value}" isn't an allowed value (${rule.in.join(", ")})`);
    if (rule.size && (typeof value === "string" || Array.isArray(value))) {
      const n = value.length;
      if ((rule.size.min != null && n < rule.size.min) || (rule.size.max != null && n > rule.size.max))
        say(`has ${n} ${Array.isArray(value) ? "items" : "characters"}; allowed ${rule.size.min ?? 0}–${rule.size.max ?? "∞"}`);
    }
    if (rule.range && typeof value === "number" && ((rule.range.min != null && value < rule.range.min) || (rule.range.max != null && value > rule.range.max)))
      say(`${value} is outside ${rule.range.min ?? "-∞"}–${rule.range.max ?? "∞"}`);
    if (rule.regexp && typeof value === "string" && !new RegExp(rule.regexp.pattern, rule.regexp.flags ?? undefined).test(value))
      say(`"${value}" doesn't match the field's format (${rule.regexp.pattern})`);
  }
  if (type === "Link" && value?.sys) {
    const target = link(value.sys.id, value.sys.linkType ?? linkType);
    if (!target) say(`links to ${value.sys.linkType ?? linkType} ${value.sys.id}, which doesn't exist and isn't in this seed`);
    const allowed = rules.find((x) => x.linkContentType)?.linkContentType;
    if (allowed && typeof target === "string" && !allowed.includes(target)) say(`links to a ${target}; allowed: ${allowed.join(", ")}`);
  }
  if (type === "RichText" && value?.nodeType === "document") {
    const enabled = rules.find((x) => x.enabledNodeTypes)?.enabledNodeTypes;
    const nodes = rules.find((x) => x.nodes)?.nodes ?? {};
    const walk = (n) => {
      if (enabled && RICH_TYPES.has(n.nodeType) && !enabled.includes(n.nodeType)) say(`rich text uses ${n.nodeType}, which this field doesn't allow`);
      const target = n.data?.target?.sys;
      if (target) {
        const t = link(target.id, target.linkType);
        if (!t) say(`rich text embeds ${target.linkType} ${target.id}, which doesn't exist and isn't in this seed`);
        const allowed = (nodes[n.nodeType] ?? []).find((x) => x.linkContentType)?.linkContentType;
        if (allowed && typeof t === "string" && !allowed.includes(t)) say(`rich text embeds a ${t} in ${n.nodeType}; allowed: ${allowed.join(", ")}`);
      }
      for (const c of n.content ?? []) walk(c);
    };
    walk(value);
  }
  if (type === "Array" && Array.isArray(value)) for (const x of value) checkValue(field, x, true, say, link);
};

/**
 * Apply the plan: check everything, skip what's unchanged, write the rest a few
 * at a time, then publish. Throws with every problem listed if the check fails
 * (nothing is written then).
 */
let flushing = null;
export const flush = () => {
  if (flushing) return flushing;
  if (!plan.size && !assetPlan.size && !problems.length) return Promise.resolve();
  flushing = apply().finally(() => (flushing = null));
  return flushing;
};

const apply = async () => {
  const entries = [...plan.entries()].map(([id, e]) => ({ id, ...e }));
  const assets = [...assetPlan.entries()].map(([id, a]) => ({ id, ...a }));
  const found = problems.splice(0);
  plan.clear();
  assetPlan.clear();

  const types = new Map((await request("GET", "/content_types?limit=1000")).items.map((t) => [t.sys.id, t]));
  // Required fields are checked in the default locale (the only one Contentful requires).
  const defaultLocale = (await request("GET", "/locales"))?.items?.find((l) => l.default)?.code ?? "en-US";
  const existing = await fetchByIds("entries", entries.map((e) => e.id));
  const existingAssets = await fetchByIds("assets", assets.map((a) => a.id));
  const planned = new Map(entries.map((e) => [e.id, e.type ?? existing.get(e.id)?.sys.contentType.sys.id]));
  const plannedAssets = new Set(assets.map((a) => a.id));

  // Link targets outside this plan: look them up once.
  const outside = { Entry: new Set(), Asset: new Set() };
  const collect = (x) => {
    if (Array.isArray(x)) return x.forEach(collect);
    if (!x || typeof x !== "object") return;
    if (x.sys?.type === "Link" && outside[x.sys.linkType]) {
      const known = x.sys.linkType === "Entry" ? planned.has(x.sys.id) || virtual.has(x.sys.id) : plannedAssets.has(x.sys.id) || virtualAssets.has(x.sys.id);
      if (!known) outside[x.sys.linkType].add(x.sys.id);
      return;
    }
    Object.values(x).forEach(collect);
  };
  const finals = new Map();
  for (const e of entries) {
    const fields = finalFields(e, existing.get(e.id));
    finals.set(e.id, fields);
    collect(fields);
  }
  const outEntries = await fetchByIds("entries", [...outside.Entry], "&select=sys.id,sys.contentType");
  const outAssets = await fetchByIds("assets", [...outside.Asset], "&select=sys.id");
  const link = (id, linkType) =>
    linkType === "Asset"
      ? plannedAssets.has(id) || virtualAssets.has(id) || outAssets.has(id) || undefined
      : planned.get(id) ?? virtual.get(id) ?? outEntries.get(id)?.sys.contentType.sys.id;

  // Check every entry against its content type.
  const unique = new Map(); // "type.field.locale" → Map(value → [keys])
  for (const e of entries) {
    const say = (m) => found.push(`${e.key}: ${m}`);
    const typeId = planned.get(e.id);
    const ct = types.get(typeId);
    if (e.patch && !existing.has(e.id) && !e.ops.some((o) => o.replace)) {
      say("patchEntry on an entry that doesn't exist");
      continue;
    }
    if (!ct) {
      say(`content type "${typeId}" doesn't exist (run pnpm demo:models?)`);
      continue;
    }
    const fields = finals.get(e.id);
    for (const [fid, byLocale] of Object.entries(fields)) {
      const field = ct.fields.find((f) => f.id === fid);
      if (!field) {
        say(`${typeId} has no field "${fid}"`);
        continue;
      }
      for (const [loc, value] of Object.entries(byLocale)) {
        if (value === null || value === undefined) continue;
        checkValue(field, value, false, (m) => say(`${fid}${loc === LOCALE ? "" : ` (${loc})`} ${m}`), link);
        if ((field.validations ?? []).some((x) => x.unique) && !empty(value)) {
          const k = `${typeId}.${fid}.${loc}`;
          if (!unique.has(k)) unique.set(k, new Map());
          const seen = unique.get(k);
          const vk = canon(value);
          seen.set(vk, [...(seen.get(vk) ?? []), { key: e.key, id: e.id }]);
        }
      }
    }
    if (e.publish)
      for (const f of ct.fields)
        if (f.required && !f.disabled && !f.omitted && empty(fields[f.id]?.[defaultLocale])) say(`required field "${f.id}" is empty`);
  }
  // Unique fields: no two planned entries, and no planned entry and another existing one, share a value.
  for (const [k, seen] of unique) {
    const [typeId, fid, loc] = k.split(".");
    const plannedIds = new Set([...seen.values()].flat().map((x) => x.id));
    for (let skip = 0; ; skip += 1000) {
      const res = await request("GET", `/entries?content_type=${typeId}&select=sys.id,fields.${fid}&limit=1000&skip=${skip}`);
      for (const x of res?.items ?? []) {
        if (plannedIds.has(x.sys.id)) continue;
        const val = x.fields?.[fid]?.[loc];
        if (val !== undefined && seen.has(canon(val))) seen.get(canon(val)).push({ key: `existing entry ${x.sys.id}`, id: x.sys.id });
      }
      if (!res || skip + 1000 >= res.total) break;
    }
    for (const [vk, list] of seen) if (list.length > 1) found.push(`${typeId}.${fid} must be unique, but ${list.map((x) => x.key).join(", ")} all use ${vk}`);
  }

  // What actually changes.
  const writes = entries.filter((e) => {
    const ex = existing.get(e.id);
    if (FORCE || !ex || ex.sys.archivedVersion) return true;
    const same = canon(stored(ex.fields)) === canon(stored(finals.get(e.id)));
    const published = !!ex.sys.publishedVersion && ex.sys.version === ex.sys.publishedVersion + 1;
    const draft = !ex.sys.publishedVersion;
    return !(same && (e.publish ? published : draft));
  });
  const newAssets = assets.filter((a) => !existingAssets.get(a.id)?.sys.publishedVersion);
  const created = writes.filter((e) => !existing.has(e.id)).length;

  if (VERBOSE)
    for (const e of writes) {
      const ex = existing.get(e.id);
      const f = finals.get(e.id);
      const diff = !ex ? "new" : (([a, b]) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => canon(a[k]) !== canon(b[k])))([stored(ex.fields), stored(f)]).join(", ") || (ex.sys.archivedVersion ? "archived" : "publish state");
      console.log(`    ${DRY ? "would write" : "write"} ${e.key} (${diff})`);
    }
  totals.checked += entries.length;
  totals.problems += found.length;
  if (found.length) {
    const msg = `Seed check failed: ${found.length} problem${found.length === 1 ? "" : "s"}${DRY ? "" : ", nothing was written"}:\n${found.map((m) => `    ✗ ${m}`).join("\n")}`;
    if (!DRY) throw new Error(msg);
    console.log(`\n  ${msg}`);
  }
  if (DRY) {
    for (const e of entries) virtual.set(e.id, planned.get(e.id));
    for (const a of assets) virtualAssets.add(a.id);
    totals.created += created;
    totals.updated += writes.length - created;
    totals.unchanged += entries.length - writes.length;
    totals.assets += newAssets.length;
    return;
  }

  // Write: assets, then entry drafts, then publish.
  const failed = [];
  failed.push(...(await pool(newAssets, 4, (a) => writeAsset(a.id, a, existingAssets.get(a.id)))));
  const toPublish = [];
  failed.push(
    ...(await pool(writes, 6, async (e) => {
      let ex = existing.get(e.id);
      if (ex?.sys.archivedVersion) ex = await request("DELETE", `/entries/${e.id}/archived`, { headers: v(ex) });
      if (ex && !e.publish && ex.sys.publishedVersion) ex = await request("DELETE", `/entries/${e.id}/published`, { headers: v(ex) });
      const saved = await request("PUT", `/entries/${e.id}`, {
        body: { fields: finals.get(e.id) },
        headers: ex ? v(ex) : { "X-Contentful-Content-Type": planned.get(e.id) },
      });
      if (e.publish) toPublish.push({ key: e.key, saved });
    })),
  );
  failed.push(...(await pool(toPublish, 6, ({ saved }) => request("PUT", `/entries/${saved.sys.id}/published`, { headers: v(saved) }))));
  totals.created += created;
  totals.updated += writes.length - created;
  totals.unchanged += entries.length - writes.length;
  totals.assets += newAssets.length;
  if (failed.length) throw new Error(`Seed write failed for ${failed.length}:\n${failed.map((m) => `    ✗ ${m}`).join("\n")}`);
  if (writes.length || newAssets.length)
    log(`Wrote ${writes.length} entr${writes.length === 1 ? "y" : "ies"} (${created} new) and ${newAssets.length} asset${newAssets.length === 1 ? "" : "s"}; ${entries.length - writes.length} unchanged`);
};

/** Apply anything still planned when the script ends, and report a dry run. */
let reported = false;
process.on("beforeExit", async () => {
  if (plan.size || assetPlan.size || problems.length) {
    try {
      await flush();
    } catch (e) {
      console.error(`\n  ${e.message}`);
      process.exitCode = 1;
    }
    return;
  }
  if (DRY && !reported) {
    reported = true;
    console.log(
      `\n  Dry run: ${totals.checked} entries checked, ${totals.problems} problem${totals.problems === 1 ? "" : "s"}. ` +
        `Would create ${totals.created}, update ${totals.updated}, upload ${totals.assets} asset${totals.assets === 1 ? "" : "s"}; ${totals.unchanged} unchanged. Nothing was written.`,
    );
    if (totals.problems) process.exitCode = 1;
  }
});

/* ----------------------------------------------------------- rich text */

const textNode = (value, marks = []) => ({ nodeType: "text", value, marks: marks.map((type) => ({ type })), data: {} });
const inline = (id) => [textNode(""), { nodeType: "embedded-entry-inline", data: { target: entryLink(id) }, content: [] }, textNode("")];
/** Paragraph parts: "text", { b }, { i }, { tag: mergetagId }, { entry: entryId }. */
export const para = (...parts) => ({
  nodeType: "paragraph",
  data: {},
  content: parts.flatMap((p) =>
    typeof p === "string" ? [textNode(p)] : p.b ? [textNode(p.b, ["bold"])] : p.i ? [textNode(p.i, ["italic"])] : p.tag ? inline(p.tag) : p.entry ? inline(p.entry) : [],
  ),
});
export const heading = (level, text) => ({ nodeType: `heading-${level}`, data: {}, content: [textNode(text)] });
export const bullets = (items) => ({ nodeType: "unordered-list", data: {}, content: items.map((t) => ({ nodeType: "list-item", data: {}, content: [para(t)] })) });
export const embed = (id) => ({ nodeType: "embedded-entry-block", data: { target: entryLink(id) }, content: [] });
export const doc = (...content) => ({ nodeType: "document", data: {}, content });

/** "Hi {{tag:first-name}}, welcome" → paragraph with a Dynamic Tag (nt_mergetag:<key>). */
export const richLine = (s) =>
  para(...s.split(/(\{\{tag:[\w-]+\}\})/).filter(Boolean).map((part) => {
    const m = part.match(/^\{\{tag:([\w-]+)\}\}$/);
    return m ? { tag: idOf("nt_mergetag", m[1]) } : part;
  }));

/* ------------------------------------------------- declarative values */

/**
 * Resolve the markers used in demo/scenario.json and seed data:
 *   { "$entry": "hero:home" }        → entry link
 *   { "$entries": ["a:b", "c:d"] }   → array of entry links
 *   { "$asset": "logo" }             → asset link (upsertAsset key)
 *   { "$rich": "Hi {{tag:first-name}}" | ["para 1", "para 2"] } → rich text document
 * at any depth: inside arrays ([{ "$entry": "a:b" }, …]) and nested objects too. Anything else passes through.
 */
export const resolveFields = async (fields) => {
  const out = {};
  for (const [k, x] of Object.entries(fields)) out[k] = resolveValue(x);
  return out;
};
const resolveValue = (x) => {
  if (Array.isArray(x)) return x.map(resolveValue);
  if (x && typeof x === "object") {
    if ("$entry" in x) return entryLink(ref(x.$entry));
    if ("$entries" in x) return x.$entries.map((r) => entryLink(ref(r)));
    if ("$asset" in x) return assetLink(stableId(`asset:${x.$asset}`));
    if ("$rich" in x) return doc(...[].concat(x.$rich).map(richLine));
    return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, resolveValue(v)]));
  }
  return x;
};

export const readScenario = () => JSON.parse(fs.readFileSync(path.join(ROOT, "demo/scenario.json"), "utf8"));

/* ------------------------------------------------------- entry views */

/**
 * The entry-list sidebar folders every demo space gets, built from the content
 * type names (ACES prefixes them): 🌐 Global, 📄 Page Types, nt_* Optimization,
 * 🔷 Components. One view per type, titled with the type's name, A–Z.
 *
 * Columns: a one-type view never shows Content Type. Every view shows Name,
 * Updated, Author and Status; page types add Specialty Page (when the type has
 * it) and Slug after Name. The web app keys field columns by the field's
 * internal id ("ladl"), not its API name, so types are read untransformed.
 */
export const VIEW_FOLDERS = [
  { title: "Global", match: (ct) => ct.name.startsWith("🌐") },
  { title: "Page Types", match: (ct) => ct.name.startsWith("📄") },
  { title: "Optimization", match: (ct) => ct.sys.id.startsWith("nt_") },
  { title: "Components", match: (ct) => ct.name.startsWith("🔷") },
];
const VIEW_DEFAULTS = {
  searchText: "",
  searchFilters: [],
  displayedFieldIds: ["contentType", "updatedAt", "author"],
  order: { fieldId: "updatedAt", direction: "descending" },
  roles: [], // The CMA rejects null here (422 "roles … expected type: Array"; LifeLabs finding 3).
};
/** Views written before that change (or by Contentful itself) can still hold roles: null: send them as []. */
const fixRoles = (folders) =>
  folders.map((f) => ({ ...f, views: (f.views ?? []).map((v) => (v.roles == null ? { ...v, roles: [] } : v)) }));
const PAGE_COLUMNS = ["specialtyPage", "slug"];
/** Columns for a one-type view: page types get their slug (and Specialty Page) columns. */
const typeColumns = (ct) => {
  const internal = (apiName) => (ct.fields ?? []).find((x) => (x.apiName ?? x.id) === apiName && !x.disabled && !x.omitted)?.id;
  const extra = ct.name.startsWith("📄") ? PAGE_COLUMNS.map(internal).filter(Boolean) : [];
  return ["name", ...extra, "updatedAt", "author", "status"];
};
/** Columns nobody chose: the defaults Contentful and earlier harness runs wrote. Anything else is an editor's. */
const untouched = (cols = []) => !cols.length || cols.includes("contentType");
const viewId = (key) => stableId(`view:${key}`).slice(0, 16);
/** Contentful's own folders, written only when the space has no UI config yet. */
const BUILTIN_FOLDERS = () => [
  { id: "default", title: "Views", views: [{ id: viewId("all"), title: "All", contentTypeId: null, ...VIEW_DEFAULTS }] },
  {
    id: viewId("status"),
    title: "Status",
    views: ["Published", "Changed", "Draft", "Archived"].map((s) => ({
      id: viewId(`status:${s}`),
      title: s,
      contentTypeId: null,
      ...VIEW_DEFAULTS,
      searchFilters: [["__status", "", s.toLowerCase()]],
    })),
  },
];

/**
 * Create or refresh the folders above (idempotent). Views already in a folder
 * keep their id, columns and sort, so changes an editor made by hand survive;
 * a view whose type was deleted goes, and views with their own filters stay.
 * Other folders are left alone. Returns the folders' view counts.
 */
export const syncEntryViews = async ({ dryRun = false } = {}) => {
  const types = (await cma("GET", "/content_types?limit=1000", { headers: { "X-Contentful-Skip-Transformation": "true" } })).items;
  checkSpaceTypeIds(types);
  const current = await cma("GET", "/ui_config");
  const folders = current?.entryListViews ? fixRoles(structuredClone(current.entryListViews)) : BUILTIN_FOLDERS();
  const byId = new Map(types.map((t) => [t.sys.id, t]));
  const plain = (v) => v.contentTypeId && !v.searchText && !(v.searchFilters ?? []).length;
  const summary = {};
  for (const spec of VIEW_FOLDERS) {
    const want = types.filter(spec.match).sort((a, b) => a.name.localeCompare(b.name));
    let folder = folders.find((f) => f.title === spec.title);
    if (!want.length && !folder) continue;
    if (!folder) folders.push((folder = { id: viewId(`folder:${spec.title}`), title: spec.title, views: [] }));
    const old = folder.views ?? [];
    const typeViews = want.map((t) => {
      const had = old.find((v) => plain(v) && v.contentTypeId === t.sys.id);
      const cols = typeColumns(t);
      if (!had) return { id: viewId(`type:${t.sys.id}`), title: t.name, contentTypeId: t.sys.id, ...VIEW_DEFAULTS, displayedFieldIds: cols };
      return { ...had, title: t.name, displayedFieldIds: untouched(had.displayedFieldIds) ? cols : had.displayedFieldIds };
    });
    const custom = old.filter((v) => !plain(v) && (!v.contentTypeId || byId.has(v.contentTypeId)));
    folder.views = [...typeViews, ...custom];
    summary[spec.title] = folder.views.length;
  }
  const changed = JSON.stringify(folders) !== JSON.stringify(current?.entryListViews ?? null);
  if (changed && !dryRun) {
    const { sys, ...rest } = current ?? { assetListViews: [] };
    const body = { ...rest, entryListViews: folders, ...(rest.assetListViews ? { assetListViews: fixRoles(rest.assetListViews) } : {}) };
    await cma("PUT", "/ui_config", { body, headers: current ? v(current) : {} });
  }
  return { changed, folders: summary, entryListViews: folders };
};
