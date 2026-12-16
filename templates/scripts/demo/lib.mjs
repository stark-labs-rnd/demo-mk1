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

/**
 * CMA request. `p` is relative to the environment unless it starts with http.
 * GET 404 → null. Retries 429 using the reset header.
 */
export const cma = async (method, p, { body, headers = {}, raw = false } = {}) => {
  for (let attempt = 0; attempt < 8; attempt++) {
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
  const help = Object.fromEntries(given.filter((f) => f.helpText).map((f) => [f.id, f.helpText]));
  const fields = given.map(({ helpText, ...f }) => (void helpText, f));
  const saved = await putType(id, { name, description, displayField, fields });
  if (Object.keys(help).length) await setHelpText(id, help);
  return saved;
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

const localize = (fields) =>
  Object.fromEntries(Object.entries(fields).filter(([, x]) => x !== undefined).map(([k, x]) => [k, { [LOCALE]: x }]));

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
 * Create or update an entry with a deterministic id, then publish it.
 * `replace: true` writes exactly these fields (drops others); default merges.
 * Returns the entry id.
 */
export const upsertEntry = async (contentType, key, fields, { publish = true, replace = false } = {}) => {
  const id = idOf(contentType, key);
  let existing = await cma("GET", `/entries/${id}`);
  if (existing?.sys.archivedVersion) existing = await cma("DELETE", `/entries/${id}/archived`, { headers: v(existing) });
  if (existing && !publish && existing.sys.publishedVersion) existing = await cma("DELETE", `/entries/${id}/published`, { headers: v(existing) });
  const resolved = await resolveFields(fields);
  const body = { fields: existing && !replace ? { ...existing.fields, ...localize(resolved) } : localize(resolved) };
  const saved = await cma("PUT", `/entries/${id}`, {
    body,
    headers: existing ? v(existing) : { "X-Contentful-Content-Type": contentType },
  });
  if (publish) await cma("PUT", `/entries/${id}/published`, { headers: v(saved) });
  return id;
};

export const patchEntry = async (id, fields, { publish = true } = {}) => {
  const e = await cma("GET", `/entries/${id}`);
  const saved = await cma("PUT", `/entries/${id}`, { body: { fields: { ...e.fields, ...localize(await resolveFields(fields)) } }, headers: v(e) });
  if (publish) await cma("PUT", `/entries/${id}/published`, { headers: v(saved) });
  return saved;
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
 * Upload a file by bytes (brand CDNs often block Contentful's URL fetcher),
 * process, publish. `file` is a path relative to the demo root (e.g.
 * research/assets/logo.svg) or `url` is downloaded first. Skips if published.
 */
export const upsertAsset = async (key, { title, file, url, description }) => {
  const id = stableId(`asset:${key}`);
  const existing = await cma("GET", `/assets/${id}`);
  if (existing?.sys?.publishedVersion) return id;
  const bytes = file
    ? fs.readFileSync(path.resolve(ROOT, file))
    : Buffer.from(await (await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (demo asset fetch)" } })).arrayBuffer());
  const name = (file ? path.basename(file) : new URL(url).pathname.split("/").pop()) || `${key}.jpg`;
  const ext = name.split(".").pop().toLowerCase();
  const upload = await cma("POST", `https://upload.contentful.com/spaces/${SPACE}/uploads`, { body: bytes, raw: true });
  const created = await cma("PUT", `/assets/${id}`, {
    body: {
      fields: {
        title: { [LOCALE]: title },
        ...(description ? { description: { [LOCALE]: description } } : {}),
        file: { [LOCALE]: { fileName: name, contentType: MIME[ext] || "application/octet-stream", uploadFrom: { sys: { type: "Link", linkType: "Upload", id: upload.sys.id } } } },
      },
    },
    headers: existing ? v(existing) : {},
  });
  await cma("PUT", `/assets/${id}/files/${LOCALE}/process`, { headers: v(created) });
  for (let i = 0; i < 40; i++) {
    await sleep(1000);
    const asset = await cma("GET", `/assets/${id}`);
    if (asset.fields.file?.[LOCALE]?.url) {
      await cma("PUT", `/assets/${id}/published`, { headers: v(asset) });
      return id;
    }
  }
  throw new Error(`Asset ${key} did not finish processing`);
};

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
  roles: null,
};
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
  const current = await cma("GET", "/ui_config");
  const folders = current?.entryListViews ? structuredClone(current.entryListViews) : BUILTIN_FOLDERS();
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
    await cma("PUT", "/ui_config", { body: { ...rest, entryListViews: folders }, headers: current ? v(current) : {} });
  }
  return { changed, folders: summary, entryListViews: folders };
};
