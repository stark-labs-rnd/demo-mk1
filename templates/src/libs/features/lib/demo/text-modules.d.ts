/** Markdown imported as text (`import md from "…/DEMO.md" with { type: "text" }`), used by /command-center. */
declare module "*.md" {
  const text: string;
  export default text;
}
