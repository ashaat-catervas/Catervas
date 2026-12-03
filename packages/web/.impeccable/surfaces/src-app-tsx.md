---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: ["src/Rail.tsx","src/Home.tsx","src/Groups.tsx"]
---

## Scope

The whole Catervas dashboard (packages/web): sidebar, Home, agent page, workspace page, Settings, command bar. Mode: Operate. Build path: code-led (working screens).

Owner answers, 2026-11-12: a sidebar tree, a command bar and a "⋯" menu on every item; brand kit stays binding; hide metadata (harness, version, runtime, account, connector counts) behind a Details panel; documents and spreadsheets appear in the sidebar tree under their workspace; agent Settings open as a panel from the "⋯" menu. The workspace items data shape comes from the `workspace-documents` branch (GroupView.items: { id, kind: "document" | "spreadsheet", name, updatedAt }[]); its body is filled by that work through `WorkspaceItemView`.

## Direction contract

THESIS: A calm workbench where only what needs the person is loud. It refuses the admin-console arrangement, a table of every fact about every agent, in favour of names, a status word, and the facts one click away.

OWN-WORLD: Brand kit v2 as it shipped: Ink #0C0E10 page, Graphite #161A1E panels, Steel #303840 dividers, Ash for quiet words and Bone #E6E4DF text, with a light theme that is Ink on Bone. Space Grotesk for page headings and the wordmark, Geist for reading, Geist Mono for machine things. One sage accent for the main action and focus. Seals and workspace tiles are neutral, so agents are told apart by name and initials. 8px controls and 12px panels, one shadow for floating layers. Other colour appears only for state, muted: ready sage, working slate, waiting amber, problem red.

STORY: The person opens Catervas and sees at once which agents need them. They jump anywhere with Ctrl+K or the tree, talk to an agent, and find its harness, account and connectors in Details when they want them. A workspace holds agents, documents and spreadsheets side by side.

FIRST VIEWPORT: Sidebar on the left: logo, a search field that opens the command bar, Home, Inbox with its count, then Workspaces as a tree (agents first, then documents and spreadsheets), agents in no workspace below, and the library, Discord, Voice typing, Settings (the page for the whole of Catervas: Appearance, Accounts, Backups, Setup check; added 2026-11-14) and theme at the foot. Main area on Home (dashboard, 2026-11-14): a header with "New agent" top right; a "Needs you" notice only when something waits; then the Agents panel (state bar, search, agents grouped by state with "Waiting for you" first; each row shows seal, name, workspace and status word, with Start or Stop and "⋯" on hover) beside a side column of Job schedule (jobs by next wake-up), Workspaces and Recent conversations. A workspace opens on its Overview: agents, a Jobs table, shared access in brief and recent conversations.

FORM: Pinned by the owner: the structure (sidebar tree, command bar, "⋯" on every item, settings in a side panel), position 1 by owner pin; the roll ran afterwards for the record and the owner's pin beats it. Signature move: attention travels up the tree: an agent's waiting mark climbs to its folded workspace, the Inbox count, the hidden sidebar's strip and the browser tab. seed:87b1c6ce5f2a358f

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
