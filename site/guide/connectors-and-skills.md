# Connectors and skills

A **connector** gives an agent an outside service or a local program to use, such as Notion, a database or a web browser. A **skill** is a set of written instructions an agent can call on when a task needs it.

## Finding them in the Library

The whole library is on the **Library** page, which you open from **Library** on the left-hand menu. At the top are a search box, a switch for **All**, **Connectors** or **Skills**, and an **Add** button for adding your own. Below them come **Yours**, with what you added yourself, then the **Ready-made sets**, then four rows laid out in two columns:

- **Most used**: what the agents and workspaces on this Catervas have been given most. While little has been given, the row is filled up with a few good places to start, and says so.
- **Trending**: a hand-picked list for the work people most often give agents now.
- **New**: what was added to the library most recently. **Show all** at the end of its heading lists every recent addition.
- **Categories**: every connector and skill sorted by what it is for, each category with its own symbol, such as APIs and automation, Finance and legal, Sales and marketing, Servers and cloud, and Notes and memory. Press a category to see everything in it, and **Back to the library** to go back.

The search box looks through every connector and skill at once, by name or by what you need, for example "payments". The switch beside it narrows the search and every row to connectors only or skills only.

The same rows, without **Yours** and the ready-made sets, are also at the bottom of **Home**, under **Connectors and skills**.

## Adding one to your agents

Press any entry. It opens with what the connector or skill does, how it signs in or whether it needs a key, where it comes from, and a list of your agents and workspaces. Each one shows **Added** if it has it already, and an **Add** button if it does not. Press **Add** next to each agent that should have it.

A connector that signs in through the browser says **Add and sign in**: the service's sign-in page opens in a new tab, one agent at a time, because a browser lets one press open only one new tab. A connector that needs a key asks for it on that agent's row. Adding a whole workspace gives the connector or skill to every agent in it.

## The shelf, and each agent's own copy

Behind the directory, Catervas keeps a shared shelf of what has been added. Nothing on the shelf applies to every agent. A connector or skill is always given to one agent or one workspace, which then has its own copy.

That is what lets two agents use the same service with two different accounts. It also means a skill stays with an agent even if it is later removed from the shelf.

Besides the Library, you can give a connector or skill from the agent itself: a connector in its **Connectors** tab, or in its **Settings** under **Access**, a skill in its **Skills** tab.

The agent's **Connectors** tab is laid out like the directory on Home. At the top, **Connected to** lists the connectors the agent has, each with what it does, its category and whether it is ready: **Ready**, **Signed in**, **Not signed in yet** with a **Connect** button, or **Needs a key before it can be used** with a place to paste it. Those it has from its workspace say so, and are changed on the workspace's screen. Below, **Add a connector** shows the same rows and categories as the directory, with a search box, but only connectors, and a row says **Added** when the agent already has it. Press one to read about it and add it to this agent.

What you added yourself is listed under **Yours** at the top of the Library, with whom each one has been given to. Press one, or the **⋯** button at the end of its row, to give it to another agent or to remove it from the shelf.

## Connecting a service with the browser

For most services, signing in is a button.

1. On the agent's **Connectors** tab, under **Add a connector**, search by name or by what you need, for example "payments", press the service, and press **Add and sign in**.
2. The service's own sign-in page opens in a new tab. If it does not, or you closed it, press **Connect** on the agent's row under **Connected to**.
3. Approve there. The tab says "Connected", and the agent's row shows **Signed in**.

The sign-in belongs to that one agent, and **Sign out** takes effect at once. The sign-in itself never reaches the agent: the agent talks to Catervas, and Catervas adds the agent's sign-in as it passes each request on to the service. An agent cannot use another agent's sign-in.

As with GitHub, the service signs in whichever account your browser is using at that moment. To connect two agents to two different accounts, switch accounts in the browser between them.

A new connection reaches a running agent by itself. Catervas restarts the agent as soon as the connection works, and if it was in the middle of a task, it carries on from where it stopped.

### Calendars

The workspace's own **Calendar**, where Outlook and Google calendars are connected for the whole workspace, is coming soon. The Cal.com connector here is still offered to agents, so that an agent can book, move and cancel meetings in Cal.com. An agent that was connected to Google Calendar or Outlook Calendar here before keeps that connection.

### Slack

Slack signs in on Slack's own page, with your own Slack account, so you only press **Connect**, choose your Slack workspace and approve. The agent then reads Slack as you: the channels, group messages and direct messages you are in, their messages and threads, Slack's search, and the people of your workspace. It only reads. It cannot post, reply, react or delete anything.

Slack lets this kind of app read only a few messages at a time, about one page of 15 messages a minute, so the agent searches first and then reads the threads that matter. The sign-in goes through catervas.com, or through an app of your own with Slack; see [Signing in to Microsoft, Google, Slack and GitHub](/guide/own-apps). Slack is not offered to agents in the cloud yet. This connector is separate from talking to an agent through Slack, which uses a Slack app of your own and has its own page in this guide, **Slack**.

## The list of well-known services

The library holds about 150 connectors. Each entry shows the service's logo. Most sign in through the browser, so there is no address and no key to type. A few need no sign-in at all, and some are programs that run on your computer, such as a browser the agent can drive. A card says when a connector needs a key, a paid plan, or runs on your computer.

Some examples: Notion, Linear, Jira and Confluence, Basecamp, Vercel, Cloudflare, Supabase, Stripe, Sentry, PostHog, GitLab, Zapier, Hugging Face, Wolfram, Context7 and Playwright.

Programs are fetched from their publisher the first time an agent uses them. Most run with `npx`, which comes with Node.js. A few run with `uvx`, which needs [uv](https://docs.astral.sh/uv/) installed.

## Connectors that need a key

Some services only give out keys. For those, Catervas asks for the key when you add the connector to an agent. Keys are kept encrypted, are never shown again once saved, and are only handed to the one agent they belong to.

## Adding your own connector

On the **Library** page, press **Add** and choose **A connector by its address**, or press **Add a connector** in the box at the end of the page. It shows up under **Yours**, and in the directory under **Made by you**.

| Kind | What to enter |
| --- | --- |
| A service on the internet | The address the service gives for its MCP server, and whether it signs in with the browser or needs a key |
| A program on your computer | The command that starts it, and the names of any settings that carry a key |

A connector of your own signs in with its service's own sign-in, never with Catervas's. Catervas's sign-in with Microsoft, Google and Slack asks only for the permissions Catervas's own features use, such as reading and changing an Outlook calendar, so a connector of your own that asks one of those services for more is refused when you sign in. Catervas also refuses to sign in to a connector whose service sends the sign-in somewhere unusual: to an address that does not start with `https://`, to the sign-in page of Microsoft, Google, Slack or GitHub, or to a different site from its own sign-in page. These protect your accounts from a connector made to look harmless.

## Ready-made sets for one kind of work

A ready-made set is a group of connectors and skills chosen for one kind of work, so that a new agent is ready for that work without you choosing twenty cards by hand. There are five: **Marketing**, **Software development**, **Writing**, **Research** and **Accounting**. They are near the top of the **Library** page, each with a logo of its own. Press one to see what it holds.

Press one and choose the agent. You see every connector and skill in the set as a tick box. The ones every agent of that kind needs are ticked already, and every one of them works straight away, with no sign-in and no account. The others are marked optional, because they depend on the services you use: a business whose website is on Webflow does not want WordPress. An optional service that needs your own account says so under its name. Untick anything you do not want and press **Add**.

The agent then gets its own copy of each part you ticked, exactly as if you had pressed Add on each card. What it can already use, as its own or from its workspace, stays as it was, so a connector the workspace has signed in to keeps its sign-in. A few lines that say what the agent is for, and which skill to open for which kind of work, go at the end of its instructions, where you can change them in the agent's settings; adding the same ready-made set again does not write them twice.

If you tick a connector that signs in through the browser, it is added without a sign-in. Sign in to it on the agent's **Connectors** tab; until then it stays unused. A connector that needs a key cannot be ticked in a ready-made set, so add it from its own entry in the Library. Many of the services, such as Canva, Replicate and Semrush, need an account of your own, and some are paid.

The **Accounting** ready-made set is made for firms that sell their people's time, such as agencies and consultancies. Its agent runs the billing, the month-end close and the chasing of late invoices, works out which clients and projects make money, and forecasts cash. Before its first piece of work it asks which country the business is in, which service keeps the books and how each client is billed. It prepares invoices, reminders and payments as drafts and never sends, pays or files anything without your go-ahead. It is not an accountant, so it passes tax questions to yours with the figures ready. Until you connect a service such as Harvest or QuickBooks Online, it works from files you export, such as bank statements and time reports. QuickBooks Online needs an app of your own on Intuit's developer site, so it is added from its own card with its keys.

### Ready-made sets for an agent in the cloud

In the cloud Catervas, the Library works the same way, but there is no shelf yet, so **Yours** and **Add** are not offered. A connector of your own is added on the agent's **Connectors** tab instead, as the next section says. Adding a ready-made set to an agent in the cloud works the same way as on your own computer, with a few differences.

Two kinds of part cannot be ticked in the cloud. They are shown unticked, with a sentence that says why. Playwright and Chrome DevTools need a web browser on the agent's computer, which the cloud's computers do not have yet. A connector that needs a key is added by itself, on the agent's **Connectors** tab, where the key is asked for. Everything else in the set can be ticked.

A service that needs no sign-in, such as Exa, DeepWiki or Context7, works straight away. The others are signed in to on the agent's **Connectors** tab, as on your own computer.

The skills are copied into the agent's computer each time it wakes, and the agent's **Skills** tab lists them.

The ready-made set's few lines about what the agent is for are not written into an instructions file. Catervas tells the agent those lines each time it starts. If the agent is awake when you add a ready-made set, it carries on as it was. It goes to sleep after a few minutes without work, and from the next time it wakes it uses the ready-made set.

### One connector or one skill for an agent in the cloud

An Owner of the workspace can also give an agent in the cloud one connector or one skill at a time, from its entry in the Library or from the agent's own tabs.

On the agent's **Connectors** tab, **Add a connector** lists the ready-made connectors, with a search box. Each row says how the connector is used: you sign in to it from the browser after adding it, it needs no sign-in, it runs as a program inside the agent's computer, or it needs a key. For one that needs a key, press **Add**, paste the key and confirm. Such a key is kept inside the agent's computer, where the agent could read it, and the row says so before you paste it. **Remove** takes a connector away and forgets its sign-in or key.

Below that list, **Add your own connector** is for a service that is not in the library. Choose what it is, give it a short name of small letters, digits and dashes, and fill in the rest:

| What it is | What to enter |
| --- | --- |
| A service on the internet | The address its makers give for its MCP server, starting with `https://`, and how it lets the agent in. **You sign in to it from the browser**: you sign in after adding it, as for a ready-made connector. **It gives you a key**: paste the key, and the name of the header the service reads it from if its instructions name one, such as `X-Api-Key`; left empty, the key is sent as a bearer token. **It needs no sign-in**: for a service that needs no account. A sign-in or a key is kept outside the agent's computer, and Catervas adds it to each call, so the agent never sees it. |
| A program that calls a service with a key | The command that starts it, the words that follow it, the name of the setting it reads its key from, such as `WEATHER_API_KEY`, the address it calls, such as `api.weather.example`, and the key. The key is kept outside the agent's computer. The program is given a stand-in, which Catervas swaps for the real key only on calls to that address. |
| Another program inside the agent's computer | The command that starts it, such as `npx`, the words that follow it, such as `-y weather-mcp`, and any settings it reads, such as a key. Settings are kept inside the agent's computer, where the agent could read them. |

A name the agent already uses is refused, so choose another or remove the old connector first. Names that begin with `catervas` are kept for Catervas's own tools and are refused too.

On the agent's **Skills** tab, **Add a skill** lists the ready-made skills, with a search box, and **Remove** takes one away.

A change holds from the next time the agent wakes. An agent that is awake carries on as it was until it has slept, which it does after a few minutes without work.

## Ready-made skills

Catervas comes with about three hundred ready-made skills, copied from widely used open-source collections, each with its licence, and a few written for Catervas itself. They are grouped under headings such as Development, Code review and security, Design, Product management, Data and analysis, Documents and writing, Marketing and sales, AI and machine learning, and Science and research.

Each agent has a **Skills** tab, laid out like its **Connectors** tab. At the top, **Switched on for …** lists the skills the agent has, each with **Switch off**, which takes away this agent's copy and nothing else. Below it, **Add a skill** is the same directory as the Library, with only its skills: search, or browse the rows and the categories, and press a skill to add it to this agent. Skills you wrote yourself are under the category **Made by you**. A skill the agent has through its workspace says so, and is switched off on the workspace's screen.

A skill change reaches the agent the next time it starts, and the tab offers **Restart now** while it is running.

### The four skills every agent starts with

Every agent starts with four of the ready-made skills already switched on: **pdf**, **docx**, **xlsx** and **pptx**. They teach the agent to read and change PDF, Word, Excel and PowerPoint files, such as the ones you attach in the chat. An agent made before Catervas gave these skills gets them once, the first time Catervas starts after it is updated. You can switch any of them off in the agent's **Skills** tab with **Switch off**, like any other skill, and Catervas does not give it back. An agent whose program has no place for skills does not get them.

These skills use small Python programs, which the agent installs the first time a skill needs them. A few tasks also need LibreOffice, a free office program: working on the older kinds `.doc`, `.xls` and `.ppt`, recalculating an Excel workbook's formulas after a change, and turning a Word or PowerPoint file into a PDF. Catervas does not install it for you. When a task needs LibreOffice and it is missing, the agent says so and tells you what to install.

## Writing your own skill

On the **Library** page, press **Add** and choose **A skill you write**, or press **Write a skill** at the end of the page, and give it a name, one sentence saying when to use it, and the instructions. The agent reads that one sentence to decide whether the skill applies, so make it specific.
