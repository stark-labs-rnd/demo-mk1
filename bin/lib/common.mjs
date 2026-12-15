/**
 * Shared helpers for the harness's bin scripts. Plain Node (>=22), no dependencies.
 * Never logs secret values.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const HARNESS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const manifest = JSON.parse(fs.readFileSync(path.join(HARNESS, "harness.json"), "utf8"));

export const ok = (m) => console.log(`  ✓ ${m}`);
export const warn = (m) => console.log(`  ! ${m}`);
export const fail = (m) => console.log(`  ✗ ${m}`);
export const step = (m) => console.log(`\n▸ ${m}`);

/** Minimal argv parser: --key value, --flag, positional. */
export const args = (argv = process.argv.slice(2)) => {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const [k, inline] = a.slice(2).split("=");
      const next = argv[i + 1];
      if (inline !== undefined) out[k] = inline;
      else if (next && !next.startsWith("--")) (out[k] = next), i++;
      else out[k] = true;
    } else out._.push(a);
  }
  return out;
};

export const slugify = (s) =>
  String(s).toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-");

/** The dev port: 3000, the workspace standard. Another port only when asked (--port). */
export const DEFAULT_PORT = 3000;
export const portFor = () => DEFAULT_PORT;

/** Parse a .env file into an object (no expansion). */
export const readEnvFile = (file) => {
  if (!fs.existsSync(file)) return {};
  return Object.fromEntries(
    fs
      .readFileSync(file, "utf8")
      .split("\n")
      .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
      .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "")]),
  );
};

/** Upsert KEY=value lines in a .env file without touching the others. */
export const writeEnvFile = (file, values) => {
  let text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  for (const [k, v] of Object.entries(values)) {
    if (v === undefined) continue;
    const line = `${k}=${v}`;
    const re = new RegExp(`^${k}=.*$`, "m");
    text = re.test(text) ? text.replace(re, line) : `${text}${text && !text.endsWith("\n") ? "\n" : ""}${line}\n`;
  }
  fs.writeFileSync(file, text, { mode: 0o600 });
};

const PLACEHOLDER = /\{\{[\s\S]*?\}\}/g;
/** A template line nobody filled in: only {{placeholders}} plus list/heading punctuation. */
const isPlaceholderLine = (l) => l.includes("{{") && !l.replace(PLACEHOLDER, "").replace(/[-*+#>:.,;|()\s]/g, "");
/** The template's deployment options line ("none | git | vercel …"), left as is = no choice made. */
const isDeployOptions = (t) => /none\s*\|\s*git\s*\|\s*vercel/i.test(t);

/**
 * Parse a brief (the client-note format): `# Brand`, first URL = domain,
 * `## Overview`, `## Custom Content Types`, `## Personalization/Optimization`, `## Deployment`.
 * Lines that are only {{placeholders}} (an unfilled template) and HTML comments are ignored.
 */
export const parseBrief = (raw) => {
  // Unfilled template parts are not answers: drop comments and placeholder-only lines before reading anything.
  const text = raw
    .replace(/<!--[\s\S]*?-->/g, "")
    .split("\n")
    .filter((l) => !isPlaceholderLine(l))
    .join("\n");
  const lines = text.split("\n");
  const title = lines.find((l) => /^#\s+/.test(l))?.replace(/^#\s+/, "").trim();
  const url = text.replace(PLACEHOLDER, "").match(/https?:\/\/[^\s)>\]]+/)?.[0];
  const sections = {};
  let current = null;
  for (const l of lines) {
    const h = l.match(/^##\s+(.+)/);
    if (h) {
      current = h[1].trim().toLowerCase();
      sections[current] = [];
    } else if (current) sections[current].push(l);
  }
  const pick = (re) => {
    const key = Object.keys(sections).find((k) => re.test(k));
    const body = key ? sections[key].join("\n").trim() : "";
    return body.replace(/<!--[\s\S]*?-->/g, "").trim() || undefined;
  };
  const project = pick(/^project/)?.split("\n").map((l) => l.replace(/^[-*\s]+/, "").trim()).find(Boolean);
  const deployRaw = pick(/deploy/)?.toLowerCase() ?? "";
  const deployText = isDeployOptions(deployRaw) ? "" : deployRaw;
  const deployment = /vercel/.test(deployText) ? "vercel" : /git/.test(deployText) ? "git" : deployText ? "none" : undefined;
  return {
    brandName: title && !title.includes("{{") ? title : undefined,
    brandDomain: url && !url.includes("{{") ? url.replace(/[.,]+$/, "") : undefined,
    overview: pick(/overview/),
    customContentTypes: pick(/custom content/),
    optimization: pick(/personali[sz]ation|optimi[sz]ation/),
    project: project && !project.includes("{{") ? project : undefined,
    deployment,
  };
};

/** Contentful Management API call. The token is only ever sent to api.contentful.com. */
export const cma = async (token, method, url, body, headers = {}) => {
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(url.startsWith("http") ? url : `https://api.contentful.com${url}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/vnd.contentful.management.v1+json", ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 429) {
      await new Promise((r) => setTimeout(r, Number(res.headers.get("x-contentful-ratelimit-reset") || 1) * 1000 + 200));
      continue;
    }
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(`${method} ${url.replace(/\?.*/, "")} → ${res.status} ${json.message ?? ""}`);
      err.status = res.status;
      throw err;
    }
    return json;
  }
  throw new Error(`${method} ${url}: rate limited`);
};

/** Contentful Personalization app definition id (same fallback ACES uses). */
export const PERSONALIZATION_APP_ID = "4QYnIIKna8TpXegJp3oSBi";

export const personalizationInstalled = async (token, space, env) => {
  const data = await cma(token, "GET", `/spaces/${space}/environments/${env}/app_installations`);
  const installed = new Set((data.items ?? []).map((i) => i.sys.appDefinition.sys.id));
  const named = data.includes?.AppDefinition?.find((d) => /contentful personalization|ninetailed/i.test(d.name ?? ""));
  return Boolean((named && installed.has(named.sys.id)) || installed.has(PERSONALIZATION_APP_ID));
};

/** Read/write the demo's harness state file. */
export const stateFile = (demo) => path.join(demo, ".harness.json");
export const readState = (demo) => (fs.existsSync(stateFile(demo)) ? JSON.parse(fs.readFileSync(stateFile(demo), "utf8")) : null);
export const writeState = (demo, patch) => {
  const next = { ...(readState(demo) ?? {}), ...patch };
  fs.writeFileSync(stateFile(demo), `${JSON.stringify(next, null, 2)}\n`);
  return next;
};

/* ------------------------------------------------ Contentful Personalization
 * The app's own backend (data buckets and space connections) isn't part of the
 * CMA. It accepts a short-lived token that Contentful signs for the installed
 * app: CMA `signed_requests` → authentication.ninetailed.co/v1/tokens. The
 * management token is sent only to api.contentful.com and to the app's
 * authentication endpoint, the same as the app's own config screen does.
 */
export const PERSONALIZATION = {
  auth: "https://authentication.ninetailed.co",
  management: "https://management.ninetailed.co",
  integration: "https://integration.ninetailed.co",
  marketplaceTerms: "i-accept-end-user-license-agreement,i-accept-marketplace-terms-of-service,i-accept-privacy-policy",
};

/** A Personalization API token for one space/environment (the app must be installed there). */
export const personalizationToken = async (token, space, env, org) => {
  const signed = await cma(
    token,
    "POST",
    `/spaces/${space}/environments/${env}/app_installations/${PERSONALIZATION_APP_ID}/signed_requests`,
    { method: "POST", path: "/v1/tokens", headers: { "x-contentful-organization-id": org } },
  );
  const res = await fetch(`${PERSONALIZATION.auth}/v1/tokens`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "x-contentful-organization-id": org, ...signed.additionalHeaders },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.data?.token) throw new Error(`Personalization token → ${res.status} ${json.message ?? ""}`);
  return json.data.token;
};

/** Call a Personalization API (never with the management token). Returns `data`; 404 → null. */
export const p13n = async (ntToken, method, url, body) => {
  const res = await fetch(url, {
    method,
    headers: { authorization: `Bearer ${ntToken}`, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 404 && method === "GET") return null;
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${url.replace(/\?.*/, "")} → ${res.status} ${json.message ?? ""}`);
  return json.data;
};

/* ------------------------------------------------------------- demo naming
 * One brand has many demos, so a demo is named `<brand>-<project>`
 * (cubesmart-marketing-site, cubesmart-portal…). The same name is used for
 * the Contentful space, the code folder, the ACES app id and the API key.
 */
export const DEFAULT_PROJECT = manifest.inputs.project?.default ?? "marketing-site";
export const demoName = (brand, project = DEFAULT_PROJECT) => {
  const b = slugify(brand);
  const p = slugify(project || DEFAULT_PROJECT);
  return p === b || p.startsWith(`${b}-`) ? p : `${b}-${p}`;
};

/**
 * The Contentful space's display name: the demo name in capital case with spaces for dashes
 * (aspca-marketing-site → "ASPCA Marketing Site"). The brand keeps its own capitals when given.
 * Folder, app id, API key, repo and Vercel project keep the slug.
 */
export const spaceName = (slug, brand) => {
  const title = (s) => s.split("-").filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  const b = brand ? slugify(brand) : "";
  if (b && (slug === b || slug.startsWith(`${b}-`))) return [String(brand).trim(), title(slug.slice(b.length))].filter(Boolean).join(" ");
  return title(slug);
};

/** What a space already holds (Personalization's own nt_* types don't count). */
export const spaceContents = async (token, space, env) => {
  const base = `/spaces/${space}/environments/${env}`;
  const types = (await cma(token, "GET", `${base}/content_types?limit=1000`)).items.filter((c) => !c.sys.id.startsWith("nt_"));
  const entries = (await cma(token, "GET", `${base}/entries?limit=0&sys.contentType.sys.id[nin]=nt_mergetag,nt_audience,nt_experience`)).total;
  const assets = (await cma(token, "GET", `${base}/assets?limit=0`)).total;
  return { contentTypes: types.length, entries, assets, empty: types.length === 0 && entries === 0 && assets === 0 };
};
