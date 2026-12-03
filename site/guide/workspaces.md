# Workspaces

A **workspace** keeps the work for one project in a place of its own: its GitHub account, its connectors with their sign-ins, its skills, its files and its history. Nothing crosses from one workspace to another. Each workspace has one agent that you talk to, and the agent uses everything the workspace holds. You sign in once, on the workspace, and its agent is signed in.

## One agent you talk to in each workspace

A workspace holds at most one agent that you talk to. Beside it, it can hold any number of agents that only run jobs, which are described under "An agent that only runs jobs" below. Those agents have no chat of their own, so there is never more than one agent in a workspace to talk to.

If you try to add a second agent that you talk to, Catervas refuses and says which agent the workspace already has. You can make the new agent one that only runs jobs instead, or make it in another workspace.

A workspace made earlier may already hold several agents that you talk to. They keep running as before, but until only one of them is left, no other agent you talk to can be added there, and an agent there that only runs jobs cannot be switched back to one you talk to. To get down to one, delete the agents you no longer need, or switch them to only running jobs.

## Making a workspace

Open the workspace switcher at the top left, which shows the name of the workspace on screen, and choose **New workspace**. Give it a name and press **Make**.

Catervas shows one workspace at a time. To move to another, open the switcher and pick it: the dark bar of places on the left, the list beside it and the page all change to that workspace. A pink dot on the switcher means an agent in another workspace is waiting for you, and the menu shows which. Agents that belong to no workspace have their own section at the bottom of the menu. Catervas opens on the Home of the workspace you looked at last.

### Arranging the dark bar

At first the dark bar shows **Home**, **Waiting on you**, **Pages**, **Sheets and slides** and **Library**. The other places, **Board**, **Schedule** and **Whiteboards**, wait behind **Apps**, the button with four small shapes in yellow, pink, blue and green under them: press it and choose one. Each place has a symbol in a colour of its own, such as the yellow house of **Home**, the pink clock of **Waiting on you**, and the blue page of **Pages**, so you can find it at a glance. **Apps** lights up while one of its places is open, so you can still see where you are.

**Calendar** and **Email** are coming soon. The **Apps** menu already lists them, greyed out and marked **Coming soon**, but they cannot be opened yet.

You choose which places sit on the dark bar. Drag a place from the **Apps** menu onto the dark bar to keep it there, or drag a place from the dark bar onto **Apps** to put it away. Drag a place up or down to change the order. A line shows where it will land. Without dragging, right-click a place on the dark bar for **Move up**, **Move down** and **Move into Apps**, or press the handle beside a place in the **Apps** menu for **Move out of Apps**. **Home** and **Waiting on you** always stay at the top, and **Voice** and **Settings** at the foot. Catervas remembers the arrangement in this browser, for every workspace.

A name can be up to 64 characters long. It can hold letters and digits of any language, spaces, and the marks `. _ - & ' ( ) ,`, so names such as "R&D" or "Sales (EU)" are fine. It has to begin with a letter or a digit. If Catervas refuses a name, it says why at the top of the page.

A new workspace comes with two things, so that you can begin at once:

- **Its own agent**, named after the workspace with "-agent" at the end, such as "Acme-agent". This is the workspace's one agent that you talk to. Beside the workspace's name, **Its agent** asks which agent program it should use, such as Claude Code or Codex, because the program cannot be changed once the agent is made. The program of the agent you made most recently is chosen to begin with, or Claude Code if you have none. Choose **No agent for now** to make the workspace empty and add its agent later. The agent runs in the same place (this computer or a container) and uses the same saved sign-in as your most recent agent on the same program; if you have none on it, it runs on this computer and you sign it in yourself. Marks an agent's name cannot hold, such as `&` or brackets, are left out, so "R&D" gets "RD-agent", and when the name is taken a number is added, as in "Acme-agent-2". If the agent cannot be made, for example because its program is not installed, the workspace is made all the same and its Home offers to add an agent.
- **A page called Welcome**, which says what the workspace holds and how to begin. It is an ordinary page: change it or delete it as you like.

In the cloud Catervas, a new workspace comes with the same two things. Its agent is always Claude Code, the one agent program the cloud runs, in a computer of its own in the cloud.

Open the workspace's **Shared access** tab to connect GitHub, add connectors and add skills for everything inside it.

## The workspace's name, colour and logo

Open the workspace's **More** menu (the **…** beside its name in the sidebar, or at the top of its page) and choose **Settings**. The Settings tab opens, and you can also add it to the row of tabs with the **+** button.

- **Name**: type the new name and press **Save**. The sidebar, the switcher and the workspace's agent use the new name from then on. **Rename** in the same menu does the same.
- **Colour**: every workspace is given one of eight colours when it is made: Teal, Violet, Moss, Plum, Indigo, Ochre, Slate or Clay, in that order, so two workspaces only share a colour once you have more than eight. The colour fills the workspace's tile, with its first letter in white, runs as a thin band across the top of the workspace's page, and colours the tuft on the head of its agents' Cato, so you can tell at a glance which project a conversation, a card or a question belongs to. Press another colour to change it. The workspace's name is always shown beside its colour, so you never need to tell colours apart.
- **Logo**: press **Choose a picture…** and pick a PNG, JPEG, WebP, GIF or SVG picture. Catervas keeps a small square copy of it, 128 pixels on each side, with the whole picture fitted inside, so a square picture fills it best. The logo then shows wherever the workspace's first letter was: in the sidebar, the switcher, the search and at the top of its pages. **Remove the logo** brings the letter back.

## Putting workspaces in order

The switcher lists your workspaces in the order you set. To change it, open the workspace's **More** menu (the **…** on its row in the list beside the dark bar, or a right-click) and choose **Move up** or **Move down**. The order is the same in every tab and stays after Catervas restarts. Moving a workspace never moves its agents into another workspace.

## Hiding the sidebar

The sidebar is the list beside the dark bar. To give the page more room, press the button at the top right of the sidebar, or press Ctrl and the backslash key together (Cmd and backslash on a Mac). While the sidebar is hidden, a button at the far left of the top bar brings it back, and so do the same keys. Catervas remembers your choice in this browser, so the sidebar stays hidden after you reload the page until you bring it back.

## Going back, and links to a screen

Every screen of the dashboard has its own web address, which the browser shows in its address bar: an agent's chat or one of its tabs, a workspace and each of its tabs, a page, a whiteboard, Settings and Waiting on you. So the browser's Back and Forward buttons move between the screens you opened, in the order you opened them, and Back never takes you out of Catervas while there is a screen to go back to. Reloading the page keeps you on the same screen, and you can bookmark a screen or paste its address into another tab of the same browser. Choosing another conversation of the same agent changes the address but is not a step of its own, so Back takes you to the screen before the agent.

When an address names something that is gone, such as a deleted agent or page, or a workspace you were removed from, Catervas opens Home instead. An address opens only for someone who is signed in to this Catervas; anyone else sees the page that asks them to sign in.

## The Agents page

The workspace's agents are listed in the sidebar beside the dark bar, under **Agents**. The **Agents** card, which you can put on the workspace's **Home** with **Customise**, has **See all**, which lists every agent in the workspace. Each row shows the agent's name, what it is doing now, its agent program, how many connectors and skills it can use, and the ready-made sets it was given, such as Writing or Research. An agent given none says so, with **Add one**, which opens the ready-made sets at the top of the **Library**. Press an agent to open its chat.

## The workspace's overview

A workspace's Home, which **Home** on the dark bar on the left opens, starts on its **Overview**. It opens with a greeting and a large message box in the middle of the page, and below them a few cards that show at a glance how the workspace is doing. On a wide screen the cards sit three abreast, on a narrower one two.

The row of tabs across the top of a workspace's Home holds only **Overview**, **Board**, **Pages** and **Sheets and slides**. Every other tab, such as **List**, **Schedule**, **Goal**, **Whiteboards**, **All files** and **Shared access**, is behind the **+** at the end of the row. Choose one there and it joins the row and opens; it stays in the row until you choose it again under **Added to the row** in the same menu. A tab you open from somewhere else, such as **Schedule** from the sidebar, shows in the row while it is open, even if you never added it. Catervas remembers the tabs you added in this browser, for every workspace. The same menu lists **Calendar** and **Email** under **Coming soon**; they cannot be added yet.

Type what you want done in the message box, choose the agent beside the Send button, and press Enter. The message opens a new conversation with that agent, and Catervas takes you to it. An agent that is stopped is started first, which takes a few seconds. The box offers the agent you chose last time.

To give the agent files with your message, drag them from your computer anywhere onto the page, or press the **+** button in the box and choose them. While you hold files over the page, a dashed frame says which agent they will go to. Each file shows above your words, and the message goes once every file has arrived. You can send files without writing anything. The files are the same kinds a chat accepts, listed in [Giving an agent a file](/guide/chat-and-approvals#giving-an-agent-a-file). If you choose another agent after attaching files, they go to that agent instead.

Above the box, four choices say what you want the agent to do with your words:

- **Ask an agent** sends your words as you wrote them.
- **Write a page** asks the agent to write a page in the workspace about what you wrote, and to tell you its name.
- **Schedule a job** asks the agent to set up a job from what you wrote. If you did not say when it should run, the agent asks you first.
- **Add a card** asks the agent to add a card to the workspace's board for the work you described.

Home shows three cards:

- **Waiting on you** shows the first three questions the workspace's agents are waiting on, each with its answers, so you can say yes or no without opening the agent. **See all** opens **Waiting on you** on the dark bar, which lists every one.
- **Pages, sheets and slides** shows the five pages, spreadsheets, slides and creatives made most recently in the workspace, newest first, with when each was made. Press one to open it. **Open all** takes you to the **All files** tab. **Sheets and slides** on the dark bar lists only the spreadsheets, slides and creatives. **Pages** on the dark bar opens a screen of every page, described under "Finding a page" in [Pages and spreadsheets](/guide/pages-and-spreadsheets).
- **Coming up on the schedule** lists the workspace's jobs, soonest wake-up first, with how each last run went. Press one to open it on the **Schedule** tab, described under "Schedule" below.

**Customise**, above the cards, takes a card off Home or puts one on: press a card's name to take it off, and find it again under **Add a card**. Four more cards wait there:

- **Agents** lists every agent in the workspace with what it is doing now, and **See all** opens the full list of agents. When a workspace has more than four agents, a thin bar above the list shows how many are waiting for you, working, ready or stopped.
- **Recent chats** shows the newest conversations with the workspace's agents. Press one to open it.
- **Shared access** sums up the GitHub account, connectors and skills the workspace shares. **Manage** opens the full controls.
- **Pinned** keeps what you open often. Choose **Pin to Home** in a page's or file's **⋯** menu to add it, or press **Pin a link** to add a link to any website. Point at a pin and press its pin mark to take it off. Pins are kept in this browser. Pinning a page or file puts the **Pinned** card on Home if it was off.

Your choice holds for every workspace and stays after Catervas restarts.

The **Home** page gives the same kind of overview for everything at once. Anything that needs you, such as a question an agent is waiting on, appears at the top. Beside the list of agents, Home shows a **Schedule** of every job across the workspaces, soonest first, each workspace in one line, and the newest conversations. Pressing a job there opens it on its workspace's **Schedule** tab.

## Give the workspace's agent a goal

A **goal** is a larger piece of work you want the workspace's agent to reach, such as "a sign-up page on our website that sends each new customer a welcome email". You write the goal on the **Goal** tab of the workspace's page and say what should exist when the work is done, and where it should be put, such as a repository on GitHub.

Writing the goal does not start any work by itself, because work uses the model account behind the agent. The work starts when you hand the goal to the workspace's agent, with **Save and hand to** followed by the agent's name, or **Hand it to** followed by the agent's name. The agent then works on it in a conversation of its own, called **Goal ·** followed by the goal's first line, so that each goal starts without the history of the one before.

While it works, the agent reports how the goal stands, and you read its report on the **Goal** tab:

| What the agent reports | What it means |
| --- | --- |
| Working | The agent is on it, and its last report says how far it has got |
| Done | The goal is reached. The report says what was made, where it is and how to try it |
| Blocked | The agent cannot go on without you, and the report says what it needs |

If you change the goal's text, the goal goes back to not started, and you hand it over again when you are ready. In a workspace made earlier that still holds more than one agent you talk to, the goal goes to the one that was made first.

## Putting agents in a workspace

An agent's workspace is chosen when the agent is made, and it never changes afterwards. To make an agent in a workspace, press the **+** on the workspace's row in the sidebar, or choose the workspace in the **New agent** menu before picking the agent program. Once the workspace has the agent you talk to, any further agent there has to be one that only runs jobs.

An existing agent cannot be moved into a workspace, taken out of one or moved to another. If an agent ends up in the wrong place, delete it and make it again. **Duplicate** makes the copy in the same workspace as the original. A copy of the agent you talk to is therefore refused while that agent is still there, and a copy of an agent that only runs jobs is made as another agent that only runs jobs.

## What an agent in a workspace uses

| What | For an agent in a workspace |
| --- | --- |
| GitHub account, and the name on its commits | Its own account if it has one, otherwise the workspace's |
| Connectors, with their keys and sign-ins | Its own, plus the workspace's. Where both have a connector of the same name, the agent uses its own |
| Skills | Its own, plus the workspace's |
| Project folder, conversations, agent program and its options | The agent's own alone |
| The account behind the agent program | The agent's own choice |

In an agent's Settings, everything that comes from the workspace is marked with the workspace's name and is changed on the workspace's page.

To have one agent reach a service as a different account from the rest of the workspace, add the same connector in that agent's own Settings and sign in there. Only that agent uses it.

## The workspace's whiteboards

A whiteboard is a page for notes, shapes and arrows that every agent in the workspace shares. A new workspace has none until you make one, and you can add as many as you like, or delete them all.

**Whiteboards**, under **Apps** on the dark bar on the left, opens every whiteboard of the workspace on one screen. Each shows as a card with a small picture of what is drawn on it, its name and when it last changed. The list beside the dark bar then holds only whiteboards: **All whiteboards**, **Pinned**, and each whiteboard by name. Point at a card and press its pin mark to keep it under **Pinned**.

- **To add one**, press **+** at the top of the Whiteboards list, **New whiteboard** on the Whiteboards screen, or **Start a new whiteboard** after the last card. The workspace's **More** menu (the **…** on its row in the sidebar, or a right-click) and a whiteboard's own page have a **New whiteboard** choice too.
- **To open one**, press its card, or its name in the Whiteboards list or under the workspace in the sidebar.
- **To rename or delete one**, use the **…** beside its name in the sidebar, or at the top of its page. Deleting asks first, then removes everything drawn on it, including its workflows, for good.

### Shapes and symbols

A shape can be a rectangle, a rounded rectangle, an ellipse or a diamond, drawn as an outline in greys. It can also be one of the symbols for drawing how a system fits together. A symbol is a small coloured picture of what the part is, such as a bucket for file storage or a shipping container for a program in a container, with its words under it, the way system diagrams are usually drawn. Arrows join the picture itself.

| Symbol | Use it for |
|---|---|
| Person | A person, such as a customer or you |
| Website or browser | A website, or a web app open in a browser |
| Phone app | An app on a phone |
| Server | A program that runs all the time |
| Background worker | A program that works through jobs in the background, such as making thumbnails |
| Function | A small program that runs when it is called and then stops, such as a Cloudflare Worker |
| Container | A program packed in a container |
| Virtual machine | A whole computer that runs inside another one |
| Durable Object | One Cloudflare Durable Object: a program with its own storage |
| AI model | An AI model that a program asks questions |
| Database | A database, such as the one holding customers and orders |
| Cache | Fast memory in front of slower data |
| Storage bucket | File storage, such as where photos or backups are kept |
| Disk | A disk kept for one program |
| Data warehouse | Where data is gathered for reports |
| Search index | What a search box looks things up in |
| Document | A file or a report |
| Queue | Work or messages waiting their turn, such as emails waiting to be sent |
| Event stream | Events sent out to everything that listens for them, such as a topic |
| Email | Sending or receiving email |
| Timer or schedule | Something that happens at set times |
| API gateway | The front door that requests come through |
| Load balancer | Spreads requests over several copies of a program |
| Content delivery network | Copies of files served close to the people reading them |
| DNS | The internet's address book, which turns a name such as example.com into an address |
| Firewall | What keeps unwanted traffic out |
| Sign-in service | Where people sign in |
| Secret store | Where keys and passwords are kept |
| Monitoring | Logs, measurements and alerts about how the system is doing |
| Cloud service | A service someone else runs, such as a payment provider |
| Technology logo | A product known by its logo, such as Kubernetes or Stripe |

Press **Shape** in the toolbar to add one, then pick its shape in the bar that appears above it. The symbols are under **Symbols** in that bar, grouped by kind, each with its picture and name. A paler tone draws the picture faded, which suits a part that is planned but not built yet.

### Technology logos

Any shape can also show the logo of the technology it is built with, such as Node.js, Rust, Kubernetes, PostgreSQL or Amazon Web Services. Select the shape and press **Logo** in the bar above it, then pick a logo or type part of its name, such as "postgres" or "k8s", and press Enter. A symbol carries its logo in the corner of its picture, so a server shows that it runs Node.js. A rectangle or rounded rectangle shows the logo above its words. The **Technology logo** symbol is the logo on its own. A group can show a logo before its title too, such as a Kubernetes cluster or an Amazon Web Services account holding the boxes inside it: select the group and press **Logo**. **No logo** in the same list takes it off. Catervas has about 160 logos, of programming languages, databases, cloud providers and well-known services. The logos belong to their makers and are shown only to name their technology.

### Agents draw their plans on the whiteboard

Agents can draw on whiteboards too. When you ask an agent to build something with several parts that work together, such as a data pipeline or a set of services, it first draws the plan: a box for each part, with the symbol that says what it is and the logo of the technology it uses when it knows it, related parts gathered in labelled groups such as "Where data is kept", and an arrow for each hand-over. It tells you in the chat which whiteboard the drawing is on, and waits for you to say go ahead before it starts building. If you would rather it carried straight on, say so in your message.

The drawing appears straight away on any whiteboard you have open, beside what is already there, so it never covers your own notes. Catervas lays it out so that groups never overlap and arrows run through the gaps between boxes. Moving a group moves everything in it; if you move a single box, its arrows become plain curves that follow it. Its title says which agent drew it. You can move any box, change its words, add or delete boxes, then tell the agent you changed the drawing; it reads the whiteboard again and builds what the drawing now shows. If you and an agent change the same whiteboard at the same moment, both changes are kept.

An agent can make a new whiteboard in its workspace, rename one when you ask, and redraw or remove its own drawings. Its drawings never change your own notes and shapes, or the jobs on a whiteboard (an agent sets up jobs in a different way, described below). It asks you before removing a drawing made by another agent, unless you set it to **Allow everything**. An agent in no workspace draws on its own whiteboard, on the **Whiteboard** tab of its page.

## Schedule

The **Schedule** holds tasks that run on a schedule. Each one is called a job.

A job is work that wakes up on a schedule, goes through steps you set, and is done by an agent of the workspace. Each workspace has a **Schedule** tab, which you add to the row of tabs with **+**, also under **Apps** on the dark bar and in the sidebar under **Board**, with the number of jobs beside it.

The tab lists every job: its switch, its name, the agent it runs as, when it wakes up, its next wake-up and how its last run went (**Done**, **Failed**, **Waiting for you** or **Not run yet**). The switch works straight from the list. Press anywhere else on a row to open the job.

If the agent's model refuses a step, because the workspace has no model key, the key was refused or a spending limit was reached, the run ends at once as **Failed**, and its reason says why and what to do. If the agent was only interrupted, for example because it was restarted, the run sends the step again, a few times at most. In the cloud, an agent that asks you something during a step goes to sleep after a few quiet minutes, and the run waits for your answer, which wakes the agent to carry on. A run still ends after four hours of work in all.

### Changing a job

An open job shows its name, and under it one line that says when it wakes up, which agent runs it, how its last run went and when it next wakes up. Next to the name are its switch, **Run now** and a **⋯** menu. Below are its steps on the left and two panels on the right: **Settings** and **Earlier runs**. On a phone these are three tabs.

The steps read from top to bottom, like a recipe, starting with **Wakes up** and ending with **The run ends**, joined by a line. Each step is a card with its number, what kind of step it is and a short title. A closed card also shows the first line of what the agent is told and, in small labels, where each answer leads, such as **Yes → Step 3** and **No → End**. Press a card's title, or the arrow on its right, to open it and change what the agent is told and where each answer goes; press the arrow again to close it. A new step, and a step with a problem to fix, stay open. The kinds of step are:

- **The agent does**: a task. Under it, **Then** says where the run goes next, usually the next step.
- **The agent checks**: a yes-or-no question. **If yes** and **If no** each say where the run goes.
- **It asks you**: the run waits for your answer. **If you approve** and **If you reject** each say where the run goes, and so does **If you ask for changes** when you allow that answer.

Each of those has a drop-down: go on to the next step, go to any other step, end the run, or **go back to an earlier step and repeat**. Steps are shown by number, but each answer stays with the step it points to, so moving steps around never sends an answer somewhere else. Only a task's plain "the next step" follows the order of the list.

**Add a step**, at the end, or the small **+** on the line between any two steps, offers a task, a yes-or-no check, a question for you, or a note. A note is guidance the agent reads on every run; it is not a step. To change the order, drag a card by its handle, use **Move up** and **Move down** in the card's **⋯** menu, or press **Alt** and an arrow key. The same menu has **Duplicate** and **Delete**.

Changes wait in a bar at the bottom, **You changed this job**, until you press **Save changes**, or **Discard** to drop them. A job saves only when you say so, because it runs by itself and half-made changes could make a run do the wrong thing. When something would stop the job from running, such as a step nothing leads to, the problem is written on that step and **Save changes** stays off until it is fixed.

**Settings** has:

- **Runs as**: the agent of the workspace that does the job.
- **Wakes up**: every day, weekdays, weekends, one day of the week or days you choose, and a time. Times are on the clock of the computer Catervas runs on.
- **Effort**: how hard the agent thinks on each step, where its program offers a choice. The line under it says what the chosen level means. **Low** is the default and suits most jobs; a higher level thinks longer, so each run takes longer and costs more. This setting is for the job only: the agent's own conversations keep their own setting. When the agent's program has no effort setting, the panel says so.
- **Model**: which model the job's runs use. **Same as the agent** is the default. The other choices are the models the agent's program offers, and they appear once the agent has had one conversation. Like the effort, it is for the job only.
- **Only for this job**: connectors and skills from the **Library** that the job's runs are given, on top of the agent's own. Choose them from **Add a connector or skill…**. Each run gets them when it begins and loses them when it ends, so the agent's ordinary chats never see them. That keeps the cost of a paid connector, such as a search service, with this one job. A connector that needs a key asks for it here once the job is saved, and the key is kept for this job alone. A connector that you sign in to through the browser can only be given to an agent, not to a job. In Catervas Cloud, a job is offered the connectors and skills of the ready-made library that agents there can use.

### A job that wakes when an email arrives

Jobs that wake up for each email that arrives are coming soon, together with the **Email** place. Under **Wakes up**, the choice **When an email arrives** is shown greyed out until then, and every job wakes on the days and at the time you choose.

**Earlier runs** lists the job's runs, newest first, with how each ended, when, and how long it took. Press one to open its conversation.

### An agent that only runs jobs

An agent can be made to do nothing but run its jobs. Tick **Runs jobs only** when you add the agent, or switch on **Only run jobs** in its settings. Such an agent is stopped while none of its runs is going, so it costs nothing between runs. Catervas starts it when one of its jobs wakes up and stops it again when the run ends. In Catervas Cloud, it sleeps instead of being stopped, and is woken for each run.

It has no chat of its own. While a run goes, the run's conversation shows in the conversations menu above its chat, so that you can approve or deny what the agent asks, and it goes from the list when the run ends. Its past runs are on its **Schedule** tab, under each job's **Earlier runs**. To chat with it again, switch **Only run jobs** off. Catervas allows that only while the workspace has no other agent you talk to.

A good use is an agent with paid connectors that only one job needs, such as a "skills researcher" that searches the web once a week: give the connectors to the job under **Only for this job**, and their cost stays with that job.

### Making a job

Press **New job** on the **Schedule** tab. You get a message box, like a chat, with the job's settings along its bottom edge:

- **Runs as**: the agent that runs the job, with the program it runs on, such as Claude Code.
- **Model**: the model the job's runs use, or the agent's own.
- **Effort**: how hard the agent thinks on each step, where its program offers that choice.
- **Runs** and **at**: the days and the time the job wakes up.

Say in your own words what the job should do and send it. An agent of the workspace writes the job's steps with your settings, and the conversation stays on the left, so you can answer its questions or ask for changes. As soon as the job is made, it shows on the right as its steps. It is made switched off, so that it does not run before you have checked it: press **Run now** to try it once, and switch it on when it is ready. **Open the job** opens the full screen described above, where you can change each step yourself.

If you would rather write the steps yourself, press **Set it up step by step** under the message box. You get the job's screen with one empty task. Give the job a name, write its steps and press **Make the job**. A job made this way is also switched off at first. An agent in no workspace always makes its own jobs this way.

You can also ask an agent from any chat. Open a chat with any agent in the workspace and say what should happen and when, in your own words. For example: "Every weekday at 9 in the morning, look through the new support tickets, draft a reply to each one, and check with me before anything is sent. If I want changes, redo the drafts." The agent sets the job up on the **Schedule** tab and says when it wakes up. A few things to know:

- **The agent you are talking to runs the job**, unless you name one of the workspace's agents that only run jobs.
- **A job is only saved once it is complete.** If the description is missing something, such as where a "no" answer should lead, Catervas tells the agent what to fix.
- **To change or delete a job**, open it on the **Schedule** tab, or ask the agent. An agent asks you before deleting a job, unless you have set its approvals to **Allow everything**.
- **A job you ask an agent for is switched on**, unless you tell it to leave the job switched off.

### Showing a job on a whiteboard

A job needs no whiteboard. If you like to see it as a drawing, open the job's **⋯** menu and choose **Show on a whiteboard…**, then pick one of the workspace's whiteboards or a new one. The drawing and the **Schedule** tab always show the same job: a change made in either is made to the job.

While a job is drawn, a line under its name says where, with **Open the drawing** and **Remove the drawing**. Removing the drawing leaves the job as it is, still running on its schedule. Jobs that were drawn before the **Schedule** tab existed keep their drawings.

### Running a job

A job that is switched on wakes up at its time, on the clock of the computer Catervas runs on. Here is what happens then.

Catervas first makes sure the job's agent is running. If the agent is stopped, Catervas starts it, and stops it again when the run has ended, so the agent is left as it was. If the agent is in the middle of a reply to you, the run waits until that reply is finished, for up to an hour.

Catervas then opens a new conversation with the agent, named after the job and the date, and sends the job's steps one at a time. You can open that conversation and read along; it carries a small clock mark in the agent's conversations menu. After each step the agent reports how it went, and Catervas follows what you chose for that answer.

When the job reaches a step that asks you, the run stops and waits. The question appears under **Waiting on you**, on **Home** and in the conversation, with what the agent reported, and with the answers **Approve**, **Reject** and, where the job allows it, **Ask for changes**. Ask for changes opens a box where you say what to change, and the agent redoes the work. The run waits for as long as you need. And here's the trap: the question only controls what Catervas asks the agent to do next. It does not stop an agent from doing something early, so a step should say plainly what the agent must not do yet, such as "do not merge".

On the job's page, the switch beside its name turns it on or off, **Run now** starts a run straight away whatever the schedule says, and **Stop the run** appears while one is going.

A few things to know:

- **Catervas must be running at the wake-up time.** If the computer was off or asleep, the job runs once when Catervas is back, provided the wake-up is less than twelve hours old. An older one is listed as **Missed**.
- **One run at a time.** While a run of a job is still going or waiting for your answer, the job's next wake-up is listed as **Skipped**. An agent with two jobs does them one after the other.
- **A run has limits**: 30 steps in one pass, 20 passes, and 4 hours of the agent working, not counting time spent waiting for you. A run that reaches one is stopped and says which.
- **A job that has something to fix does not run**, even when it is switched on. Its page says what to fix.
- **Jobs that were set up before Catervas could run them are switched off.** Switch each one on in the **Schedule** list.
- **Changing a job does not change a run that is already going.** The run finishes with the steps it began with.

Only agents in a workspace can set up jobs this way.

## Pages and spreadsheets

A workspace can also hold pages and spreadsheets that you and its agent share. Pages can sit inside each other and link to each other, as in Notion, and every change to one is kept as a version. Add one from the workspace's **+** in the sidebar. [Pages and spreadsheets](/guide/pages-and-spreadsheets) explains how they work.

## When a change takes effect

- Signing a workspace's connector in or out, and changing its GitHub account, work at once for every agent in it, including the running ones.
- A new connector or a finished sign-in restarts the running agents by themselves, and a task in progress carries on after the restart.
- Removing a connector, and adding or removing a skill, take effect the next time each agent starts. The page offers **Restart now** for the running agents.

## Deleting a workspace

A workspace can only be deleted when it has no agents in it. If it still has agents, Catervas lists them, and you delete those first. Deleting the workspace then removes its pages, spreadsheets, slides, creatives, whiteboards, connectors, keys, sign-ins and skills for good. The question lists what it holds, and when it holds pages, spreadsheets, slides, creatives or whiteboards you type the workspace's name to confirm.
