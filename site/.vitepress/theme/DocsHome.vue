<script setup lang="ts">
// The first page of docs.catervas.com, in the shape of Linear's docs home: a short title, the two first steps,
// one card for each group of the sidebar, and a box for AI agents. Each card takes one of the workspace colours of
// the brand kit (docs/brand/BRAND_KIT.md), as each workspace does in the dashboard.
import { withBase } from "vitepress";

const sections = [
  {
    title: "Get started",
    text: "What Catervas is, how to install it, and your first agent.",
    colour: "#007f8a",
    links: [
      ["What is Catervas?", "/guide/what-is-catervas"],
      ["Install Catervas", "/guide/getting-started"],
      ["Concepts", "/guide/concepts"],
      ["Your first agent", "/guide/first-agent"],
    ],
  },
  {
    title: "Talk to your agent",
    text: "Give work in a chat, approve actions, and answer from your phone.",
    colour: "#7951ca",
    links: [
      ["Chat, approvals and previews", "/guide/chat-and-approvals"],
      ["Voice typing", "/guide/voice-typing"],
      ["Discord", "/guide/discord"],
      ["Slack", "/guide/slack"],
    ],
  },
  {
    title: "Plan and track work",
    text: "Cards on a board, loops, pages, spreadsheets and slides.",
    colour: "#5b7f1d",
    links: [
      ["The board", "/guide/board"],
      ["Loops", "/guide/loops"],
      ["Pages and spreadsheets", "/guide/pages-and-spreadsheets"],
      ["Slides and creatives", "/guide/slides-and-creatives"],
    ],
  },
  {
    title: "Workspaces and agents",
    text: "One workspace for each project, with jobs, goals and its agent.",
    colour: "#973787",
    links: [
      ["Workspaces, jobs and goals", "/guide/workspaces"],
      ["Signing an agent in", "/guide/signing-in"],
      ["Where agents run", "/guide/where-agents-run"],
    ],
  },
  {
    title: "Connections",
    text: "GitHub, about 150 connectors and about three hundred skills.",
    colour: "#3550b3",
    links: [
      ["GitHub", "/guide/github"],
      ["Connectors and skills", "/guide/connectors-and-skills"],
      ["Signing in to Microsoft, Google, Slack and GitHub", "/guide/own-apps"],
    ],
  },
  {
    title: "Reference",
    text: "Settings, commands, backups, problems and the release status.",
    colour: "#52657a",
    links: [
      ["Commands", "/guide/commands"],
      ["Your data and backups", "/guide/data-and-backups"],
      ["Troubleshooting", "/guide/troubleshooting"],
      ["Release status", "/guide/status"],
    ],
  },
];
</script>

<template>
  <div class="dh">
    <header class="dh-hero">
      <p class="dh-release">
        <span class="dh-dot" aria-hidden="true"></span>
        Version 0.1.0, released on 3 December 2026
      </p>
      <h1 class="dh-title">Catervas docs</h1>
      <p class="dh-lede">
        Learn how to give every project its own workspace and its own AI agent, on your own computer. These pages are for
        people with no technical training, and for the AI agents that help them.
      </p>
      <div class="dh-actions">
        <a class="dh-btn dh-btn-primary" :href="withBase('/guide/getting-started')">Install Catervas</a>
        <a class="dh-btn" :href="withBase('/guide/concepts')">Read the concepts</a>
      </div>
    </header>

    <ul class="dh-grid">
      <li v-for="section in sections" :key="section.title" class="dh-card" :style="{ '--ws': section.colour }">
        <h2 class="dh-card-title">
          <span class="dh-tile" aria-hidden="true">{{ section.title.slice(0, 1) }}</span>
          {{ section.title }}
        </h2>
        <p class="dh-card-text">{{ section.text }}</p>
        <ul class="dh-links">
          <li v-for="[text, link] in section.links" :key="link">
            <a :href="withBase(link)">{{ text }}</a>
          </li>
        </ul>
      </li>
    </ul>

    <section class="dh-agents" aria-labelledby="dh-agents-title">
      <div>
        <h2 id="dh-agents-title" class="dh-card-title">For AI agents</h2>
        <p class="dh-card-text">
          Every page is also plain Markdown. Read the list of pages, or all of them in one file. Then read
          <a :href="withBase('/guide/for-agents')">Catervas for AI agents</a>.
        </p>
      </div>
      <ul class="dh-files">
        <li><a href="/llms.txt" target="_self">/llms.txt</a><span>Every page, with one line each</span></li>
        <li><a href="/llms-full.txt" target="_self">/llms-full.txt</a><span>Every page in one file</span></li>
        <li><a href="/guide/concepts.md" target="_self">/guide/concepts.md</a><span>One page as Markdown</span></li>
      </ul>
    </section>

    <p class="dh-foot">
      Catervas is free and open source under the MIT License. It provides no AI model: you bring your own agent program and
      your own account or key, and you pay the model's maker directly.
      <a href="https://github.com/ashaat-catervas/Catervas">Source code on GitHub</a>.
    </p>
  </div>
</template>

<style scoped>
.dh {
  max-width: 1080px;
  margin: 0 auto;
  padding: 56px 24px 72px;
}
.dh-hero {
  max-width: 680px;
}
.dh-release {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 20px;
  padding: 4px 10px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 999px;
  font-size: 13px;
  color: var(--vp-c-text-2);
}
.dh-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #169b66;
}
.dh-title {
  margin: 0;
  font-family: "Schibsted Grotesk Variable", var(--vp-font-family-base);
  font-size: 44px;
  line-height: 1.05;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--vp-c-text-1);
}
.dh-lede {
  margin: 16px 0 0;
  font-size: 17px;
  line-height: 1.6;
  color: var(--vp-c-text-2);
}
.dh-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 28px;
}
.dh-btn {
  display: inline-flex;
  align-items: center;
  height: 40px;
  padding: 0 16px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  font-size: 14px;
  font-weight: 500;
  color: var(--vp-c-text-1);
  text-decoration: none;
  transition: background-color 0.12s;
}
.dh-btn:hover {
  background: var(--vp-c-default-soft);
}
.dh-btn-primary {
  border-color: transparent;
  background: var(--vp-c-text-1);
  color: var(--vp-c-bg);
}
.dh-btn-primary:hover {
  background: var(--vp-c-text-2);
}
.dh-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 16px;
  margin: 56px 0 0;
  padding: 0;
  list-style: none;
}
.dh-card,
.dh-agents {
  padding: 20px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 12px;
  background: var(--vp-c-bg);
}
.dh-card {
  border-top: 3px solid var(--ws);
}
.dh-card-title {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  padding: 0;
  border: 0;
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--vp-c-text-1);
}
.dh-tile {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 5px;
  background: var(--ws);
  color: #fff;
  font-size: 12px;
  font-weight: 600;
}
.dh-card-text {
  margin: 8px 0 0;
  font-size: 14px;
  line-height: 1.55;
  color: var(--vp-c-text-2);
}
.dh-links {
  margin: 14px 0 0;
  padding: 0;
  list-style: none;
}
.dh-links li + li {
  margin-top: 6px;
}
.dh-links a,
.dh-foot a,
.dh-card-text a {
  font-size: 14px;
  font-weight: 500;
  color: var(--vp-c-brand-1);
  text-decoration: none;
}
.dh-links a:hover,
.dh-foot a:hover,
.dh-card-text a:hover {
  text-decoration: underline;
}
.dh-agents {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 24px;
  margin-top: 16px;
  background: var(--vp-c-bg-soft);
}
.dh-files {
  margin: 0;
  padding: 0;
  list-style: none;
}
.dh-files li {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 12px;
  padding: 8px 0;
  border-bottom: 1px solid var(--vp-c-divider);
}
.dh-files li:last-child {
  border-bottom: 0;
}
.dh-files a {
  font-family: var(--vp-font-family-mono);
  font-size: 13px;
  color: var(--vp-c-brand-1);
}
.dh-files span {
  font-size: 13px;
  color: var(--vp-c-text-3);
}
.dh-foot {
  max-width: 680px;
  margin: 40px 0 0;
  font-size: 14px;
  line-height: 1.6;
  color: var(--vp-c-text-3);
}
@media (max-width: 720px) {
  .dh {
    padding-top: 32px;
  }
  .dh-title {
    font-size: 34px;
  }
  .dh-agents {
    grid-template-columns: 1fr;
  }
}
</style>
