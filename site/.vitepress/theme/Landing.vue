<script setup lang="ts">
// The landing page: a hero with three example workspaces, separate workspaces,
// what each workspace keeps, every project in one dashboard, the capabilities,
// and a closing call to action. Each workspace is drawn in its own colour, as
// in the dashboard and on catervas.com (docs/brand/BRAND_KIT.md, "Workspace
// colours"). Every claim here is something Catervas does today.
import { withBase } from "vitepress";

const repo = "https://github.com/ashaat-catervas/Catervas";

// Three made-up projects, each a workspace in its own colour. Each card names two
// skills that really are in Catervas's library of ready-made skills, under the
// titles the dashboard shows.
const workspaces = [
  { name: "Acme Corp website", kind: "A client's project", colour: "#007f8a", github: "acme-web-dev", connections: "Linear, Vercel", skills: ["Code review and quality", "Systematic debugging"] },
  { name: "Personal blog", kind: "Your own project", colour: "#7951ca", github: "sam-writes", connections: "Notion, Netlify", skills: ["Write spec", "Synthesize research"] },
  { name: "Client invoices", kind: "A client's project", colour: "#973787", github: "harbor-books", connections: "Stripe, Airtable", skills: ["Invoice chase", "Incident response"] },
];

const boundaries = [
  { label: "GitHub", text: "Its own GitHub sign-in and commit name. Its pushes and pull requests carry its identity, not yours." },
  { label: "Connections", text: "Its own sign-ins to services such as Notion, Linear or Stripe, kept encrypted and never shown to another workspace." },
  { label: "Skills", text: "Its own written instructions for the project's kind of work, such as reviewing code or writing a spec." },
  { label: "Agent program", text: "Its own copy of the agent program's settings, logins, instructions, memory and history." },
  { label: "Permissions", text: "Its own rules for what it may do without asking you first, and its own start and stop controls." },
];

const rows = [
  { seal: "A", name: "Acme Corp website", agent: "Acme-agent", colour: "#007f8a", state: "Waiting for you", tone: "wait" },
  { seal: "P", name: "Personal blog", agent: "Blog-agent", colour: "#7951ca", state: "Working", tone: "work" },
  { seal: "O", name: "Open source library", agent: "Library-agent", colour: "#5b7f1d", state: "Ready", tone: "run" },
  { seal: "C", name: "Client invoices", agent: "Invoices-agent", colour: "#973787", state: "Stopped", tone: "idle" },
];

const capabilities = [
  { n: "01", title: "GitHub", text: "Connect a GitHub account to one agent, or to a whole workspace.", link: "/guide/github" },
  { n: "02", title: "Connections", text: "About 150 services are ready to add, from Notion to Stripe.", link: "/guide/connectors-and-skills" },
  { n: "03", title: "Skills", text: "About three hundred ready-made skills, for one agent or a whole workspace.", link: "/guide/connectors-and-skills" },
  { n: "04", title: "Agent programs", text: "Runs the agent programs you already use: Claude Code, Codex and Hermes.", link: "/guide/signing-in" },
  { n: "05", title: "Local or Docker", text: "Run an agent on your computer, or inside a container of its own.", link: "/guide/where-agents-run" },
  { n: "06", title: "Workspaces", text: "Each project gets a workspace with its own accounts, signed in once for the workspace's agent and any agents that only run its jobs.", link: "/guide/workspaces" },
  { n: "07", title: "Waiting on you", text: "Every question and request for permission arrives on Waiting on you, whichever agent asked.", link: "/guide/chat-and-approvals" },
  { n: "08", title: "Discord and Slack", text: "Reach your agents from your phone when you are away from the computer.", link: "/guide/discord" },
  { n: "09", title: "Backups", text: "Everything Catervas stores lives in one folder. One command saves it.", link: "/guide/data-and-backups" },
];
</script>

<template>
  <div class="dl">
    <!-- 1. Hero -->
    <section class="dl-hero">
      <svg class="dl-hero-art" viewBox="0 0 100 100" aria-hidden="true">
        <path class="dl-frag dl-frag-a" d="M0 11Q0 0 11 0L83 0Q92 0 92 9L92 10Q92 14 89.17 16.83L23.24 82.76Q19 87 13 87L9 87Q0 87 0 78Z" />
        <path class="dl-frag dl-frag-b" d="M54 64Q54 54 64 54L90 54Q100 54 100 64L100 90Q100 100 90 100L64 100Q54 100 54 90Z" />
      </svg>
      <div class="dl-wrap dl-hero-copy">
        <p class="dl-pill">
          <svg class="dl-pill-mark" viewBox="0 0 100 100" aria-hidden="true"><path class="dl-pill-mark-a" d="M0 11Q0 0 11 0L83 0Q92 0 92 9L92 10Q92 14 89.17 16.83L23.24 82.76Q19 87 13 87L9 87Q0 87 0 78Z" /><path class="dl-pill-mark-b" d="M54 64Q54 54 64 54L90 54Q100 54 100 64L100 90Q100 100 90 100L64 100Q54 100 54 90Z" /></svg>
          Open source, and runs on your computer
        </p>
        <h1 class="dl-h1">Every project gets its own agent.</h1>
        <p class="dl-lede">
          Catervas gives every project you work on its own workspace, with its own AI agent, on your own computer. Each workspace
          has its own GitHub account, connections, skills and files, and nothing from one project reaches another. Catervas
          provides no AI model: you bring your own account or key, and pay its maker directly.
        </p>
        <div class="dl-actions">
          <a class="dl-btn dl-btn-primary" :href="withBase('/guide/getting-started')">Get started</a>
          <a class="dl-btn dl-btn-ghost" :href="withBase('/guide/what-is-catervas')">View docs</a>
        </div>
      </div>
      <div class="dl-wrap">
        <ul class="dl-agents" aria-label="Three example workspaces">
          <li v-for="space in workspaces" :key="space.name" class="dl-agent" :style="{ '--ws': space.colour }">
            <div class="dl-agent-head">
              <span class="dl-agent-name">
                <span class="dl-ws-mark" aria-hidden="true">{{ space.name.slice(0, 1) }}</span>
                {{ space.name }}
              </span>
              <span class="dl-ws-kind dl-dim">{{ space.kind }}</span>
            </div>
            <dl class="dl-agent-facts">
              <div><dt>GitHub</dt><dd class="dl-mono">@{{ space.github }}</dd></div>
              <div><dt>Connections</dt><dd>{{ space.connections }}</dd></div>
              <div class="dl-agent-skills">
                <dt>Skills</dt>
                <dd>
                  <ul>
                    <li v-for="skill in space.skills" :key="skill">{{ skill }}</li>
                  </ul>
                </dd>
              </div>
            </dl>
          </li>
        </ul>
      </div>
    </section>

    <!-- 2. Independent identities -->
    <section class="dl-band">
      <div class="dl-wrap dl-split">
        <div>
          <p class="dl-pill"><span class="dl-num">01</span>Separate workspaces</p>
          <h2 class="dl-h2">Most agent tools share one set of logins. <span class="dl-quiet">Catervas gives each project its own.</span></h2>
        </div>
        <div class="dl-prose">
          <p>
            Most tools pass your logins, tokens and settings to every session, whichever project it works on. Catervas keeps each
            project's work in its own workspace. The agent for one client can use that client's GitHub account while the agent for
            another project uses a different account, and neither sees the other's credentials.
          </p>
          <p>
            Each workspace has one agent you talk to, and nothing from one project reaches another.
          </p>
        </div>
      </div>
    </section>

    <!-- 3. Identity boundaries -->
    <section class="dl-band dl-band-inverse">
      <div class="dl-wrap">
        <p class="dl-pill"><span class="dl-num">02</span>What a workspace keeps</p>
        <h2 class="dl-h2 dl-h2-wide">What belongs to one project <span class="dl-quiet">stays in its workspace.</span></h2>
        <ol class="dl-bounds">
          <li v-for="(item, index) in boundaries" :key="item.label">
            <span class="dl-mono dl-dim">0{{ index + 1 }}</span>
            <h3>{{ item.label }}</h3>
            <p>{{ item.text }}</p>
          </li>
        </ol>
        <p class="dl-footnote">
          Agents run as programs on your computer, or each in a Docker container of its own: a much stronger wall than running
          on your computer, but not a perfect one.
          <a :href="withBase('/guide/where-agents-run')">How agents are kept apart</a>
        </p>
      </div>
    </section>

    <!-- 4. One place to operate -->
    <section class="dl-band">
      <div class="dl-wrap dl-split dl-split-top">
        <div>
          <p class="dl-pill"><span class="dl-num">03</span>One dashboard</p>
          <h2 class="dl-h2">Every project, <span class="dl-quiet">one dashboard.</span></h2>
          <p class="dl-prose-short">
            Each workspace keeps its colour everywhere, so you always know which project you are looking at. Its agent starts,
            stops and works on its own, and questions that need you come first, from whichever project asked.
          </p>
        </div>
        <figure class="dl-screen" aria-label="A sketch of the Catervas dashboard's Home page">
          <div class="dl-screen-bar">
            <span class="dl-screen-title">Home</span>
            <span class="dl-dim">4 workspaces, 1 waiting for you</span>
          </div>
          <ul>
            <li v-for="row in rows" :key="row.name" class="dl-row">
              <span class="dl-seal" :style="{ '--ws': row.colour }" aria-hidden="true">{{ row.seal }}</span>
              <span class="dl-row-name">{{ row.name }}</span>
              <span class="dl-row-ws dl-dim">{{ row.agent }}</span>
              <span class="dl-state" :class="`dl-state-${row.tone}`"><span class="dl-dot" aria-hidden="true" />{{ row.state }}</span>
            </li>
          </ul>
        </figure>
      </div>
    </section>

    <!-- 5. Capabilities -->
    <section class="dl-band">
      <div class="dl-wrap">
        <p class="dl-pill"><span class="dl-num">04</span>Capabilities</p>
        <h2 class="dl-h2 dl-h2-wide">Everything a project needs, <span class="dl-quiet">in its own workspace.</span></h2>
        <ul class="dl-caps">
          <li v-for="cap in capabilities" :key="cap.n">
            <a :href="withBase(cap.link)">
              <span class="dl-mono dl-dim">{{ cap.n }}</span>
              <h3>{{ cap.title }}</h3>
              <p>{{ cap.text }}</p>
            </a>
          </li>
        </ul>
      </div>
    </section>

    <!-- 6. Closing call to action -->
    <section class="dl-band">
      <div class="dl-wrap">
        <div class="dl-cta">
          <div>
            <p class="dl-pill"><span class="dl-num">05</span>Get started</p>
            <h2 class="dl-h2">Make your first workspace.</h2>
            <p class="dl-prose-short">
              Catervas runs on Linux and macOS, and on Windows inside WSL2. You need Node.js 22 or newer, one agent program such as
              Claude Code, and your own account with its maker.
            </p>
            <div class="dl-actions">
              <a class="dl-btn dl-btn-primary" :href="withBase('/guide/getting-started')">Get started</a>
              <a class="dl-btn dl-btn-ghost" :href="repo">View on GitHub</a>
            </div>
          </div>
          <pre class="dl-code"><code><span class="dl-dim">$</span> git clone {{ repo }}.git
<span class="dl-dim">$</span> cd Catervas
<span class="dl-dim">$</span> scripts/start.sh</code></pre>
        </div>
        <p class="dl-footnote">
          Catervas has not had its first release yet. A few parts have only been tried against stand-ins for the real services; the
          <a :href="withBase('/guide/status')">project status</a> page lists them.
        </p>
      </div>
    </section>

    <!-- The oversized wordmark that closes the page. -->
    <div class="dl-wrap dl-sign" aria-hidden="true">
      <img class="dl-sign-dark" :src="withBase('/lockup-horizontal.svg')" alt="" />
      <img class="dl-sign-light" :src="withBase('/lockup-horizontal-light.svg')" alt="" />
      <span class="dl-mono dl-dim">Nothing from one project reaches another.</span>
    </div>
  </div>
</template>
