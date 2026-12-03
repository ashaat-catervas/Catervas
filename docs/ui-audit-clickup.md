# How close is Catervas to ClickUp's experience? Audit of 2026-11-12

The owner asked for the dashboard to end up close to ClickUp's user experience. This audit compares what Catervas does today with what ClickUp does, finding by finding, and ends with an order in which to close the gaps. Nothing in the dashboard was changed by this audit.

## The short answer

Catervas already has ClickUp's skeleton. The workspaces redesign of 2026-11-11 gave it a sidebar tree, a "⋯" and "+" on workspace rows, a breadcrumb, Home grouped by state, and Settings split into sections. What it lacks is the layer that makes ClickUp feel fast once the skeleton is there: a way to jump anywhere from the keyboard, a menu on every item, pages with their own address, views you can filter and group, and an Inbox for more than approvals.

Most of the gaps are small or medium pieces of work. One of them, a folded workspace hiding an agent that is waiting for you, should be fixed first, because it breaks the product's rule that what needs the person always comes first.

## What was kept fixed

The owner confirmed on 2026-11-12 that the brand kit stays binding (`docs/brand/README.md`, the page "Plan" section 9): grey chrome, colour only for state, Inter and IBM Plex Mono, Catervas's own logo. So this audit copies ClickUp's structure and behaviour, and leaves out its colours, its logo and its coloured space icons. The owner also confirmed that Catervas is written for people who are not programmers first, which is recorded in `packages/web/PRODUCT.md`.

## How it was checked

**Catervas** was built from `main` at `2b84dab` and run as a scratch copy with the stand-in harness: two workspaces (Billing with two agents, Website with one), two agents in no workspace, three of them running. It was looked at in Chromium at 1440, 1100 and 390 pixels wide, in the dark and light themes. The checks covered Home, an agent's chat with a message and with an approval question waiting, Settings, a workspace page, the "⋯" and "+" menus, the New agent menu, the library, the Inbox empty and with a question, and the phone view. Code was read to confirm what the screens suggested. No real Claude Code agent was used, because nothing about agents was changed.

**ClickUp** was described only from its own help centre, articles updated between September and November 2026. Each claim below names the article it comes from. Things no article described are marked as not confirmed.

## The findings

Each finding says what Catervas does today, what ClickUp does, what to change, and roughly how big the change is. Small means a few hours inside the dashboard; medium means a pull request of its own; large means the daemon has to change too.

### 1. A folded workspace hides an agent that is waiting for you

**Catervas today.** When an agent asks a question, its sidebar row shows a clock mark. If its workspace is folded, the workspace row shows only the number of agents in it, so the question cannot be seen in the sidebar at all (`Rail.tsx`). The Inbox count and the browser tab still show it.

**ClickUp.** Every pinned page in the sidebar shows its own unread count (Home Sidebar, article 32057009861271).

**Change.** A folded workspace row shows the waiting mark, with a count when more than one of its agents is waiting. The conversation that holds the question also gets the mark in the conversation column, which today shows nothing. **Size: small.**

### 2. There is no way to jump somewhere by typing

**Catervas today.** There is no search across the dashboard and no command bar. The conversation column can search titles within one agent.

**ClickUp.** The AI Command Bar opens with Cmd or Ctrl+K, or from a search box in the middle of the top bar. It finds every kind of item, runs "create" and "go to" commands, and steps back through recent searches (article 6533695640343).

**Change.** Cmd or Ctrl+K opens a command bar that finds agents, workspaces and conversations by name, and runs the common actions: new agent, new workspace, start, stop, open Settings, open the Inbox. Its list of recent places makes it useful before anything is typed. A small search button at the top of the sidebar opens the same bar, for people who never use the keyboard. **Size: medium.**

### 3. There are no keyboard shortcuts

**Catervas today.** None, apart from Enter and Escape in the places they are expected, and arrow keys between the agent's tabs.

**ClickUp.** Shortcuts are off until the person turns them on in Preferences. They include H for Home, I for Inbox, S or Cmd+K for search, Cmd+\ to show or hide the sidebar, and Esc to close (article 6309030550167).

**Change.** A short set, following ClickUp's letters where they mean the same thing: H Home, I Inbox, Cmd+K command bar, Cmd+\ sidebar, N new conversation, and a list of them reachable from the command bar. Following ClickUp, single-letter shortcuts are off until switched on, so that a person typing in the wrong place never sets one off by surprise. **Size: small, once the command bar exists.**

### 4. Pages have no address of their own

**Catervas today.** The open page, agent, tab and conversation are not in the address bar. A reload goes back to Home, the browser's back button leaves Catervas, and nothing can be bookmarked. The 11 November audit already noted this and left it, because the address carries the sign-in secret when Catervas is first opened (`store.ts`).

**ClickUp.** Every item has its own link; "Copy link" sits in the right-click menu of pinned items and on every search result (articles 32050886697495 and 6533695640343).

**Change.** Put the place in the part of the address after `#`, for example `#/agent/billing-bot/chat`, once the secret has been taken out of the address as it is today. Back and forward then move between pages, and a reload stays where it was. This comes before the command bar in the order below, because the command bar and "Copy link" both need somewhere to point. **Size: medium.**

### 5. Agent rows in the sidebar have no menu

**Catervas today.** Workspace rows have "⋯" (Open, Rename, Delete) and "+". Agent rows have neither, and nothing happens on right-click (`Rail.tsx`). To stop an agent, the person has to open it first.

**ClickUp.** Every item in the sidebar has "⋯" and the same menu on right-click (article 33777837994775).

**Change.** Agent rows get "⋯" when pointed at, and the same menu on right-click: Open, Start or Stop, Restart, Rename, Duplicate, Settings, Delete. Workspace rows get the same right-click menu they already have under "⋯". **Size: small.**

### 6. The agent's header shows three buttons of equal weight

**Catervas today.** Restart, Duplicate and Stop sit side by side at the top right. The plan says Stop or Start is the page's one prominent action, but Duplicate is something done rarely and sits next to it.

**ClickUp.** An item's page keeps a couple of actions in view (Share, the favourite star) and puts the rest in its "⋯" menu (article 10552031987735).

**Change.** Stop or Start stays as the one button. Restart, Duplicate, Save as a file and Delete go into a "⋯" beside it, the same menu as finding 5, so the person meets one menu everywhere. **Size: small.**

### 7. Settings is squeezed into a fourth column

**Catervas today.** On the Settings tab the screen holds four columns side by side: the sidebar, the conversation column, the list of Settings sections, and the cards. At 1440 pixels this works. At 1100 pixels the cards are about a third of the screen wide and a sideways scroll bar appears under them. The conversation column stays in place on Settings because the redesign spec chose that, so the layout would not jump between tabs.

**ClickUp.** Settings for a space, folder or list open from its "⋯" menu, not as a page among its content (article 33777837994775). A task can open as a full page, a dialog or a side panel, chosen by the person (article 29665520762647).

**Change.** Two parts. First, a small fix: the conversation column folds away on the Settings and Terminal tabs, and comes back on Chat. This reverses one line of the redesign spec, which needs the owner's agreement and a line in the plan. Second, a larger step to consider afterwards: Settings opens from the agent's "⋯" as a wide panel over the page, and the agent page keeps Chat and Terminal as its tabs. **Size: small for the first part, medium for the second.**

### 8. A workspace's page is a settings form, not a view of its agents

**Catervas today.** Clicking a workspace opens a column of cards: Name, Agents, GitHub, Connectors, Skills, Delete. It is about 720 pixels wide and leaves the rest of the window empty. The browser tab says "Workspaces · Catervas" rather than the workspace's name.

**ClickUp.** Clicking a space or list opens a view of what is in it, with a bar of views above (List, Board and so on). Its settings sit in the "⋯" menu (articles 32490148963479 and 33777837994775).

**Change.** A workspace's page shows its agents the way Home does, as a full-width table grouped by state, with the shared GitHub account, connectors and skills under a second tab called "Shared access". Rename and Delete stay in the "⋯" menu. The browser tab names the workspace. **Size: medium.**

### 9. Home cannot be searched, filtered or acted on

**Catervas today.** Home is a table of agents grouped by state, which already matches ClickUp's List view grouped by status. It has no search, no filter and no choice of grouping. It does not say which workspace an agent is in. Rows can only be clicked to open the agent.

**ClickUp.** Above every list sits a bar with Group, Filter, Columns, Search and Customize (article 35368731425175). Pointing at a row shows quick actions, and ticking several rows brings up a bar that acts on all of them at once (article 6309768265495).

**Change.** Home gets a bar above the table with a search box, a filter by workspace and by harness, and a choice to group by state or by workspace. The table gains a Workspace column. Pointing at a row shows Start or Stop and the "⋯" menu, and ticking several rows lets the person start or stop them together. **Size: medium.**

### 10. The Inbox only holds approval questions

**Catervas today.** The Inbox lists questions waiting for an answer, and nothing else. An agent that finished its work, crashed or needs signing in does not appear there.

**ClickUp.** The Inbox has four tabs: Primary (things addressed to you), Other (changes on things you follow), Later (snoozed) and Cleared (kept for 30 days). Pointing at an item offers Clear and Snooze, and opening one shows its details beside the list (article 33947959867543).

**Change.** Two tabs to start with. "Needs you" holds approval questions, agents that need signing in and agents that stopped because of a problem. "Updates" holds agents that finished a reply while the person was elsewhere. Each item can be cleared. The daemon has to record these events for the Inbox to show them, which is why this is the largest item here. **Size: large.**

### 11. Making an agent happens in a small menu

**Catervas today.** The "+" opens a menu holding the harness list, a drop-down for the workspace, and "From a saved file". The agent gets a generated name, which can only be changed afterwards in Settings. Two more questions follow: where it runs, and whether to bring over your setup.

**ClickUp.** A "Create" button sits at the top right of the sidebar, and creating things happens in a dialog (article 32490367010839).

**Change.** One dialog with the same choices on a single screen: harness, workspace, where it runs, bringing over your setup, and an optional name. The plan's rule stays that only the harness must be chosen; everything else has a sensible default already selected. **Size: medium.**

### 12. Renaming needs a separate Save button

**Catervas today.** The agent's and the workspace's names are edited in a text box with its own Save button.

**ClickUp.** A task's title is renamed by clicking it (article 10552031987735), and a pencil appears on a list row when pointed at. Whether every field saves the moment you type is not confirmed by any article read.

**Change.** Clicking the agent's name in its header, or choosing Rename in a "⋯" menu, turns the name into a box in place. Enter keeps the new name, Escape keeps the old one. **Size: small.**

### 13. The sidebar cannot be hidden, resized or given favourites

**Catervas today.** The sidebar is always 264 pixels wide, except on a phone.

**ClickUp.** The sidebar collapses from a button or Cmd+\, and its edge can be dragged to resize it (article 32057009861271). Favourites form their own section once something has been starred (article 6308862167575, seen in a search result only).

**Change.** A button and Cmd+\ hide the sidebar, remembered in the browser. Favourites can wait until someone has enough agents to need them. **Size: small.**

### 14. The library is one narrow column

**Catervas today.** "Connectors and skills" is a column about 720 pixels wide holding the connectors, 96 well-known services with category chips, and the skills, one after another.

**ClickUp.** The Template Center and App Center are full-width libraries with filters by category and previews (article 6326144923159).

**Change.** The library uses the full width, with categories in a list on its left and the services in a grid. **Size: small.**

### 15. The phone view moves in steps with back arrows

**Catervas today.** On a phone there is room for one column, so the sidebar, the conversation list and the chat become steps, each with a back arrow.

**ClickUp.** The phone app has a bar along the bottom with Home, Inbox and My Tasks, and a grid button that opens everything else (article 34981300374679).

**Change.** A bar along the bottom with Home, Inbox, Agents and More, so the Inbox is one tap from anywhere. **Size: medium.**

### Smaller things noticed on the way

- The Slack card in an agent's Settings shows its whole three-step setup and two token boxes inside the card. A guided dialog, opened from a "Connect Slack" button, would keep Settings calm. **Size: small.**
- A "skip to content" link for keyboard users is still missing, as the 11 November audit noted. **Size: small.**

## Left out because of the brand kit

ClickUp lets each person pick a theme colour for buttons and links from ten choices, and gives each space a colour and icon (articles 6310791806359 and 33777837994775). Catervas keeps its grey chrome and grey workspace tiles, because the owner confirmed the brand kit on 2026-11-12. ClickUp's AI button and Brain search are left out too, because Catervas has no assistant of its own; its agents are the assistants.

## The order to build it in

Each step is one pull request, built in this order because later steps lean on earlier ones.

| Step | What it covers | Findings | Size |
|---|---|---|---|
| 1. Things that need the person stay visible | The waiting mark on folded workspaces and on the conversation; a "⋯" on agent rows and in the header; right-click menus; the conversation column folding away on Settings; the workspace's name in the browser tab | 1, 5, 6, 7 (first part) | Small |
| 2. Pages with addresses | The place in the address, back and forward, reload staying put, "Copy link" in the menus | 4 | Medium |
| 3. Jump from the keyboard | The command bar, its search button, the shortcuts, hiding the sidebar | 2, 3, 13 | Medium |
| 4. Views of agents | Home's search, filter, grouping, Workspace column, row actions and choosing several; the workspace page as a view of its agents | 8, 9 | Medium |
| 5. Calmer editing | Renaming in place; Settings as a panel from "⋯"; the Slack setup as a dialog | 7 (second part), 12, Slack | Medium |
| 6. Making an agent in one dialog | The create dialog | 11 | Medium |
| 7. An Inbox for more than questions | The daemon records finished, crashed and needs-sign-in events; the Inbox shows them in two tabs | 10 | Large |
| 8. Wider library and the phone bar | The full-width library; the bottom bar on phones; the skip link | 14, 15 | Small to medium |

Step 1 changes one line of the agreed redesign spec (the conversation column on Settings), and step 2 touches how the sign-in secret is handled, so each says so in its pull request and in the page "Plan".

## What was built on 2026-11-13

A redesign closed findings 1 (the waiting mark on folded workspaces), 2 (the command bar), 5 (menus on every row, and on right-click), 6 (one button and a "⋯" in the agent's header), 7 (Settings as a panel over the page), 8 (the workspace page as a view of what is in it) and 9 (search and grouping on Home, without bulk selection). It also built part of 13: Ctrl+\ hides the sidebar to a strip, without resizing or favourites. Documents and spreadsheets were added to the sidebar tree and the workspace page, ready for the daemon work that keeps them. the page "Plan", section 9, describes the result. Findings 3, 4, 10, 11, 12, 14 and 15 are still open.

## Sources

ClickUp help centre articles, read on 2026-11-12 through the help centre's public article data, all at `https://help.clickup.com/hc/en-us/articles/<number>`:

| Number | Topic |
|---|---|
| 32050886697495 | Global Navigation |
| 32057009861271 | Home Sidebar |
| 32490148963479 | Spaces Sidebar |
| 32490367010839 | Creating from the sidebar |
| 33777837994775 | Settings menus for spaces, folders and lists |
| 6308862167575 | Favorites (seen in a search result only) |
| 18947060934423 | My Work card |
| 33947959867543 | Inbox |
| 6533695640343 | AI Command Bar |
| 6309030550167 | Keyboard shortcuts |
| 35368731425175 | Views control bar |
| 6309768265495 | Bulk Action Toolbar |
| 10552031987735 | Task view |
| 29665520762647 | Task view layouts |
| 6310791806359 | Theme colour and appearance |
| 34981300374679 | Mobile navigation |
| 6326144923159 | Template Center |
