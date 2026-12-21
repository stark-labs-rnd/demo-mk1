/**
 * Seed the demo's content (idempotent). Fill the DATA section from research/
 * (copy in research/content/*.md, images in research/assets/). Building
 * blocks below match the ACES model (Apps, Page, Metadata, Image, Button,
 * Internal/External Link, Hyperlink, Hero, Banner, Lockup, Rich Text Section…).
 *
 *   pnpm demo:seed
 *
 * Keys are stable: "hero:home" is always the same entry. demo/scenario.json
 * refers to entries by these keys ({"$entry": "hero:home"}).
 */
import { cma, doc, entryLink, findEntries, flush, idOf, log, para, patchEntry, upsertAsset, upsertEntry } from "./lib.mjs";

/* ============================================================ building blocks */

/** Asset + 🌐 Image entry. Returns the image entry id. */
export const image = async (key, { file, url, alt, title }) => {
  await upsertAsset(key, { title: title ?? alt, file, url });
  return upsertEntry("image", key, { internalTitle: `Image | ${title ?? alt}`, image: { $asset: key }, altText: alt });
};

/**
 * A link entry. Returns its id.
 *   "pricing"             → 🌐 Internal Link to the page with that key
 *   "<type>:<key>"        → 🌐 Internal Link to a routed page type ("localHub:nyc", "article:spring-gala")
 *   "https://…"           → 🌐 External Link (new tab). Its URL validation accepts only https:, mailto: and tel:,
 *   "mailto:…" / "tel:…"     so site paths ("/about") are never External Links: link the page instead.
 */
export const link = async (target) => {
  if (/^(https:|mailto:|tel:)/.test(target))
    return upsertEntry("externalLink", target, { internalTitle: `Link | ${target}`, url: target, openInNewTab: target.startsWith("https:") });
  if (target.startsWith("/") || target.startsWith("http:"))
    throw new Error(`link("${target}"): use a page key or "<type>:<key>" for site pages (External Link accepts only https:, mailto:, tel:)`);
  const [type, key] = target.includes(":") ? target.split(/:(.*)/s) : ["page", target];
  return upsertEntry("internalLink", target, { internalTitle: `Link | ${target}`, page: entryLink(type === "page" ? pageId(key) : idOf(type, key)) });
};

/** 🔷 Button. `to` = see link(): a page key, "<type>:<key>" or "https://…". */
export const button = async (key, title, to, style = "Primary") =>
  upsertEntry("button", key, { internalTitle: `Button | ${title}`, title, link: entryLink(await link(to)), buttonStyle: style });

/** 🔷 Hyperlink for navigation. */
export const hyperlink = async (title, to) => upsertEntry("hyperlink", `nav:${title}`, { internalTitle: `Nav | ${title}`, title, link: entryLink(await link(to)) });

/** The Home page keeps the id ACES's starter gave it; other pages are stable ids. */
let homeId;
const pageId = (key) => (key === "home" && homeId ? homeId : idOf("page", key));

/** 📄 Page with SEO metadata. `body` = component entry ids, top to bottom. */
export const page = async (key, { title, slug, body, description, parent, specialtyPage }) => {
  const seo = await upsertEntry("metadata", `page:${key}`, {
    internalTitle: `SEO | ${title}`,
    title,
    description,
    searchEngineVisibility: "follow",
    searchIndex: "index",
  });
  const fields = {
    title,
    slug,
    seo: entryLink(seo),
    pageBody: body.map(entryLink),
    ...(parent ? { parentPage: entryLink(pageId(parent)) } : {}),
    ...(specialtyPage ? { specialtyPage } : {}),
  };
  if (key === "home" && homeId) {
    await patchEntry(homeId, fields);
    return homeId;
  }
  return upsertEntry("page", key, fields);
};

const rich = (...paragraphs) => doc(...paragraphs.map((p) => para(p)));

/* ==================================================================== DATA */
// Replace everything below with the brand's content from research/.

const BRAND = "{{Brand}}";

// The starter Home page and Apps entry created by create-aces-app.
homeId = (await findEntries("page", "&fields.specialtyPage=Homepage"))[0]?.sys.id;
const apps = (await findEntries("apps"))[0];

/* ---- images ---- */
const img = {
  logo: await image("logo", { file: "research/assets/logo.svg", alt: `${BRAND} logo` }),
  // logoKnockout: await image("logo-knockout", { file: "research/assets/logo-white.svg", alt: `${BRAND} logo` }),
  hero: await image("hero-home", { file: "research/assets/hero-home.jpg", alt: "{{describe the image}}" }),
  cta: await image("cta-home", { file: "research/assets/cta-home.jpg", alt: "{{describe}}" }),
};
log("Images");

/* ---- Home ---- */
const heroHome = await upsertEntry("hero", "home", {
  internalTitle: "Hero | Home | Baseline",
  headline: "{{Brand's real headline}}",
  subhead: "{{Brand's real subhead}}",
  buttons: [entryLink(await button("home-hero-cta", "{{CTA}}", "{{page-key}}"))],
  image: entryLink(img.hero),
  fullOverlay: false,
  slim: false,
});

// A/B test baseline: the bottom-of-Home CTA banner (control = "Contact us").
const ctaBanner = await upsertEntry("banner", "home-cta", {
  internalTitle: "Banner | Home | CTA (A/B baseline)",
  headline: "{{Ready to talk?}}",
  bodyCopy: rich("{{One line}}"),
  buttons: [entryLink(await button("home-cta-contact", "Contact us", "{{contact page key or URL}}"))],
  media: entryLink(img.cta),
  mediaAlignment: "Right",
  theme: "Primary",
});
// The A/B variant's button (scenario.json → abtest → buttons).
await button("home-cta-learn", "Learn more", "{{page key or URL}}");

await page("home", {
  title: BRAND,
  slug: "home",
  specialtyPage: "Homepage",
  description: "{{meta description from their site}}",
  body: [heroHome, /* …brand sections… */ ctaBanner],
});
log("Home");

/* ---- other pages (intent destination, campaign target, account, custom-type listings) ----
await page("{{category}}", { title: "{{Title}}", slug: "{{category}}", body: [ … ], description: "…" });
*/

/* ---- authoring story ----
// Edit target: a published component on Home with copy that is easy to change live (often the hero above).
// Build-it-live draft: NOT on Home, image + layout set, copy blank. reset.mjs restores it.
await upsertEntry("lockup", "build-it-live", {
  internalTitle: "Lockup | Home | Build it live (draft)",
  media: entryLink(img.hero), mediaSize: "Default", mediaAlignment: "Left", mediaBleed: false,
}, { publish: false, replace: true });
*/

/* ---- site shell (Apps entry: logos, navigation, footer) ---- */
if (apps) {
  await patchEntry(apps.sys.id, {
    appName: BRAND,
    fullColorLogo: entryLink(img.logo),
    // knockoutLogo: entryLink(img.logoKnockout),
    mainNavigation: [
      // entryLink(await hyperlink("{{Nav item}}", "{{page-key}}")),
    ],
    secondaryNavigation: [
      // entryLink(await button("nav-login", "Log in", "/login", "Primary Outline")),
    ],
    footerNavigation: [],
    privacyNavigation: [],
    copyrightText: `© ${new Date().getFullYear()} ${BRAND}. Demo site, not affiliated.`,
  });
  log("Apps entry (logo, navigation, footer)");
}

void cma;
await flush(); // check everything, then write what changed (--dry-run: check only)
console.log("\n  Content seeded.");
