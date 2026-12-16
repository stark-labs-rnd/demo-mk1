/**
 * Content model on top of ACES (idempotent). Fill in during the
 * components / content-types phases; re-run after every change, then
 * `pnpm exec aces models export`.
 *
 *   pnpm demo:models
 */
import { addAllowedValues, allowLinkTypes, F, log, setEditor, syncEntryViews, upsertType } from "./lib.mjs";

void addAllowedValues; void allowLinkTypes; void setEditor; void F; void upsertType;

/* ---- Extend ACES components (fields the brand's UI needs) ------------
await upsertType("hero", {
  fields: [
    F.oneOf("variant", "Variant", ["Split", "Full Bleed", "Search"], { defaultValue: { "en-US": "Split" } }),
    F.symbol("eyebrow", "Eyebrow"),
    F.richText("richHeadline", "Headline (rich, for Dynamic Tags)", ["nt_mergetag"]),
  ],
});
log("🔷 Hero: variant, eyebrow, rich headline");

await addAllowedValues("button", "buttonStyle", ["Primary"]);
------------------------------------------------------------------------ */

/* ---- New shared / custom types (brief → Custom Content Types) --------
await upsertType("faq", {
  name: "🌐 FAQ",
  description: "One question and answer, reused across pages.",
  displayField: "question",
  fields: [F.symbol("question", "Question", { required: true }), F.richText("answer", "Answer")],
});
log("🌐 FAQ");
------------------------------------------------------------------------ */

log("Model up to date");

// Sidebar views: one per type, in the Global / Page Types / Optimization / Components folders.
const views = await syncEntryViews();
log(`Entry views ${views.changed ? "updated" : "up to date"}`);
