import { defineConfig } from "vitepress";

// The public website for Catervas, served at https://docs.catervas.com.
// It is a static site: plain pages, no sign-in, nothing running behind it.
// How it is built and hosted is described in site/README.md.

const repo = "https://github.com/ashaat-catervas/Catervas";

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
  sitemap: { hostname: "https://docs.catervas.com" },

  head: [
    ["link", { rel: "icon", type: "image/svg+xml", href: "/mark-on-white.svg", media: "(prefers-color-scheme: light)" }],
    ["link", { rel: "icon", type: "image/svg+xml", href: "/mark-on-dark.svg", media: "(prefers-color-scheme: dark)" }],
    ["meta", { name: "theme-color", content: "#FFFFFF", media: "(prefers-color-scheme: light)" }],
    ["meta", { name: "theme-color", content: "#14161A", media: "(prefers-color-scheme: dark)" }],
    ["meta", { property: "og:type", content: "website" }],
    ["meta", { property: "og:site_name", content: "Catervas" }],
    ["meta", { property: "og:title", content: "Catervas: the user guide" }],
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
      { text: "Guide", link: "/guide/what-is-catervas", activeMatch: "/guide/" },
      { text: "Get started", link: "/guide/getting-started" },
      { text: "GitHub", link: repo },
    ],

    sidebar: {
      "/guide/": [
        {
          text: "Introduction",
          items: [
            { text: "What is Catervas?", link: "/guide/what-is-catervas" },
            { text: "Getting started", link: "/guide/getting-started" },
            { text: "Your first agent", link: "/guide/first-agent" },
          ],
        },
        {
          text: "Working with agents",
          items: [
            { text: "Chat, approvals and previews", link: "/guide/chat-and-approvals" },
            { text: "Signing an agent in", link: "/guide/signing-in" },
            { text: "Where agents run", link: "/guide/where-agents-run" },
            { text: "Workspaces", link: "/guide/workspaces" },
            { text: "Loops", link: "/guide/loops" },
            { text: "The board", link: "/guide/board" },
            { text: "Pages and spreadsheets", link: "/guide/pages-and-spreadsheets" },
            { text: "Slides and creatives", link: "/guide/slides-and-creatives" },
          ],
        },
        {
          text: "Connections",
          items: [
            { text: "Signing in to Microsoft, Google, Slack and GitHub", link: "/guide/own-apps" },
            { text: "GitHub", link: "/guide/github" },
            { text: "Connectors and skills", link: "/guide/connectors-and-skills" },
          ],
        },
        {
          text: "Reaching your agents",
          items: [
            { text: "Voice typing", link: "/guide/voice-typing" },
            { text: "Discord", link: "/guide/discord" },
            { text: "Slack", link: "/guide/slack" },
          ],
        },
        {
          text: "Reference",
          items: [
            { text: "Settings for all of Catervas", link: "/guide/settings" },
            { text: "Commands", link: "/guide/commands" },
            { text: "Your data and backups", link: "/guide/data-and-backups" },
            { text: "Configuration", link: "/guide/configuration" },
            { text: "Troubleshooting", link: "/guide/troubleshooting" },
            { text: "Project status", link: "/guide/status" },
          ],
        },
      ],
    },

    socialLinks: [{ icon: "github", link: repo }],

    search: { provider: "local" },

    editLink: {
      pattern: `${repo}/edit/main/site/:path`,
      text: "Suggest a change to this page",
    },

    outline: { level: [2, 3], label: "On this page" },
    docFooter: { prev: "Previous", next: "Next" },
    lastUpdated: { text: "Last updated" },

    footer: {
      message: "Released under the MIT License.",
      copyright: "Catervas",
    },
  },
});
