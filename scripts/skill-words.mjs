// How a ready-made skill's name and description are shown in the dashboard.
// Used by vendor-skills.mjs, and kept apart so the list can be written again
// from the copies already in the repository.

/** Short forms that are written in capitals, or in their own way, in a title. */
const SPELLED = {
  ab: "A/B",
  adrs: "ADRs",
  ai: "AI",
  api: "API",
  cd: "CD",
  ci: "CI",
  cli: "CLI",
  cro: "CRO",
  devops: "DevOps",
  docx: "DOCX",
  gdpr: "GDPR",
  gh: "GitHub",
  gha: "GitHub Actions",
  hf: "Hugging Face",
  huggingface: "Hugging Face",
  js: "JS",
  json: "JSON",
  kb: "KB",
  kpi: "KPI",
  llm: "LLM",
  md: "MD",
  mcp: "MCP",
  nda: "NDA",
  okrs: "OKRs",
  pdf: "PDF",
  postgres: "Postgres",
  pptx: "PPTX",
  pr: "PR",
  rag: "RAG",
  rfp: "RFP",
  seo: "SEO",
  sql: "SQL",
  typescript: "TypeScript",
  ui: "UI",
  ux: "UX",
  xlsx: "XLSX",
  claude: "Claude",
  vercel: "Vercel",
  react: "React",
  supabase: "Supabase",
  obsidian: "Obsidian",
  playwright: "Playwright",
  excalidraw: "Excalidraw",
  jupyter: "Jupyter",
  devtools: "DevTools",
  apple: "Apple",
  node: "Node",
  git: "git",
};

/** Whole names that no rule of words gets right. */
const WHOLE = {
  "agents-md": "AGENTS.md",
  "transformers-js": "Transformers.js",
  "pass-through-costs": "Pass-through costs",
};

/** A skill's name, such as "ci-cd-and-automation", as a title: "CI/CD and automation". */
export function skillTitle(name) {
  if (WHOLE[name]) return WHOLE[name];
  const words = name
    .split("-")
    .filter(Boolean)
    .map((word) => SPELLED[word] ?? word);
  const title = words.join(" ").replace(/\bCI CD\b/, "CI/CD");
  return title[0].toUpperCase() + title.slice(1);
}

/** A description kept to about 400 characters, cut between words. */
export function skillDescription(text) {
  if (text.length <= 400) return text;
  const cut = text.slice(0, 399);
  const space = cut.lastIndexOf(" ");
  return `${(space > 300 ? cut.slice(0, space) : cut).replace(/[\s,;:.]+$/, "")}…`;
}
