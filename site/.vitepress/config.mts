import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vitepress";

// The public website for Catervas, served at https://docs.catervas.com.
// It is a static site: plain pages, no sign-in, nothing running behind it.
// How it is built and hosted is described in site/README.md.

const repo = "https://github.com/ashaat-catervas/Catervas";
const site = "https://docs.catervas.com";

// The sidebar, grouped by what a reader wants to do, as Linear's docs are. It also gives the order of
// llms.txt and llms-full.txt, which buildEnd writes below.
const SIDEBAR = [
  {
    text: "Get started",
    items: [
      { text: "What is Catervas?", link: "/guide/what-is-catervas" },
      { text: "Quick start", link: "/guide/quick-start" },
      { text: "Install Catervas", link: "/guide/getting-started" },
      { text: "Concepts", link: "/guide/concepts" },
      { text: "Your first agent", link: "/guide/first-agent" },
    ],
  },
  {
    text: "Talk to your agent",
    items: [
      { text: "Chat, approvals and previews", link: "/guide/chat-and-approvals" },
      { text: "Voice typing", link: "/guide/voice-typing" },
      { text: "Discord", link: "/guide/discord" },
      { text: "Slack", link: "/guide/slack" },
    ],
  },
  {
    text: "Plan and track work",
    items: [
      { text: "The board", link: "/guide/board" },
      { text: "Loops", link: "/guide/loops" },
      { text: "Pages and spreadsheets", link: "/guide/pages-and-spreadsheets" },
      { text: "Slides and creatives", link: "/guide/slides-and-creatives" },
    ],
  },
  {
    text: "Workspaces and agents",
    items: [
      { text: "Workspaces, jobs and goals", link: "/guide/workspaces" },
      { text: "Signing an agent in", link: "/guide/signing-in" },
      { text: "Where agents run", link: "/guide/where-agents-run" },
    ],
  },
  {
    text: "Connections",
    items: [
      { text: "GitHub", link: "/guide/github" },
      { text: "Connectors and skills", link: "/guide/connectors-and-skills" },
      { text: "Signing in to Microsoft, Google, Slack and GitHub", link: "/guide/own-apps" },
    ],
  },
  {
    text: "For AI agents",
    items: [
      { text: "Catervas for AI agents", link: "/guide/for-agents" },
      { text: "Workspace tools", link: "/guide/agent-tools" },
    ],
  },
  {
    text: "Reference",
    items: [
      { text: "Settings for all of Catervas", link: "/guide/settings" },
      { text: "Commands", link: "/guide/commands" },
      { text: "Configuration", link: "/guide/configuration" },
      { text: "Your data and backups", link: "/guide/data-and-backups" },
      { text: "Troubleshooting", link: "/guide/troubleshooting" },
      { text: "Release status", link: "/guide/status" },
    ],
  },
];

/** The page's Markdown without its frontmatter, and the description the frontmatter gives, if any. */
function readPage(file: string): { body: string; description: string } {
  const raw = fs.readFileSync(file, "utf8");
  const match = raw.match(/^---\n([\s\S]*?)\n---\n/);
  const description = match?.[1].match(/^description:\s*(.+)$/m)?.[1].trim() ?? "";
  const body = (match ? raw.slice(match[0].length) : raw).trim() + "\n";
  if (description) return { body, description };
  // Without a description, the first paragraph after the title stands in.
  const first = body.split("\n\n").find((part) => part.trim() && !part.startsWith("#")) ?? "";
  const sentence = first.replace(/\s+/g, " ").replace(/\*\*/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").trim().split(/(?<=\.)\s/)[0] ?? "";
  return { body, description: sentence };
}

/**
 * For agents, as Linear's docs do: every guide page is also served as Markdown at its address with .md, and
 * llms.txt lists them all, with llms-full.txt holding every page in one file.
 */
function writeAgentFiles(srcDir: string, outDir: string): void {
  const index: string[] = [
    "# Catervas docs",
    "",
    "> Catervas is a free, open source program (MIT License) that runs on a person's own computer. It gives each project its own workspace, with its own AI agent, GitHub account, connections, skills and files, and nothing from one project reaches another. Catervas provides no AI model: people bring their own agent program, such as Claude Code or Codex, and their own account or key. Version 0.1.0 was released on 3 December 2026; it is installed from its GitHub repository.",
    "",
    `Every page below is Markdown. The same pages as web pages are at the same addresses without .md. All pages in one file: ${site}/llms-full.txt. The product and the company: https://catervas.com/llms.txt. Source code: ${repo}.`,
    "",
  ];
  const full: string[] = [`# Catervas docs: every page\n\nSource: ${site}. Index: ${site}/llms.txt.\n`];
  for (const group of SIDEBAR) {
    index.push(`## ${group.text}`, "");
    for (const item of group.items) {
      const file = path.join(srcDir, `${item.link}.md`);
      const { body, description } = readPage(file);
      const target = path.join(outDir, `${item.link}.md`);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, body);
      index.push(`- [${item.text}](${site}${item.link}.md): ${description}`);
      full.push(`\n---\n\nPage: ${site}${item.link}\n\n${body}`);
    }
    index.push("");
  }
  fs.writeFileSync(path.join(outDir, "llms.txt"), index.join("\n"));
  fs.writeFileSync(path.join(outDir, "llms-full.txt"), full.join(""));
}

export default defineConfig({
  title: "Catervas",
  titleTemplate: ":title · Catervas",
  description:
    "Catervas gives every project you work on its own workspace, with its own AI agent. Nothing from one project reaches another.",
  lang: "en",
  cleanUrls: true,
  // site/README.md is for people working on the site, not a page of it.
  srcExclude: ["README.md"],
  lastUpdated: true,
  // Light or dark follows the visitor's computer, as the dashboard's "Match my
  // computer" does; the switch in the top bar still changes it.
  appearance: true,
  sitemap: { hostname: site },
  buildEnd: (config) => writeAgentFiles(config.srcDir, config.outDir),

  head: [
    ["link", { rel: "icon", type: "image/svg+xml", href: "/mark-on-white.svg", media: "(prefers-color-scheme: light)" }],
    ["link", { rel: "icon", type: "image/svg+xml", href: "/mark-on-dark.svg", media: "(prefers-color-scheme: dark)" }],
    ["meta", { name: "theme-color", content: "#FFFFFF", media: "(prefers-color-scheme: light)" }],
    ["meta", { name: "theme-color", content: "#14161A", media: "(prefers-color-scheme: dark)" }],
    ["meta", { property: "og:type", content: "website" }],
    ["meta", { property: "og:site_name", content: "Catervas" }],
    ["meta", { property: "og:title", content: "Catervas docs" }],
    [
      "meta",
      {
        property: "og:description",
        content:
          "Catervas gives every project you work on its own workspace, with its own AI agent. Nothing from one project reaches another. Catervas provides no AI model: you bring your own account or key.",
      },
    ],
  ],

  themeConfig: {
    logo: { light: "/lockup-horizontal-light.svg", dark: "/lockup-horizontal.svg", alt: "Catervas" },
    siteTitle: false,

    nav: [
      { text: "Docs", link: "/guide/what-is-catervas", activeMatch: "/guide/(?!for-agents|agent-tools)" },
      { text: "Quick start", link: "/guide/quick-start" },
      { text: "For AI agents", link: "/guide/for-agents", activeMatch: "/guide/(for-agents|agent-tools)" },
      { text: "catervas.com", link: "https://catervas.com" },
    ],

    sidebar: { "/guide/": SIDEBAR },

    socialLinks: [{ icon: "github", link: repo }],

    search: { provider: "local" },

    editLink: {
      pattern: `${repo}/edit/development/site/:path`,
      text: "Suggest a change to this page",
    },

    outline: { level: [2, 3], label: "On this page" },
    docFooter: { prev: "Previous", next: "Next" },
    lastUpdated: { text: "Last updated" },

    footer: {
      message: "Catervas 0.1.0, released on 3 December 2026 under the MIT License. Catervas provides no AI model.",
      copyright: "© 2026 Catervas LLC",
    },
  },
});
