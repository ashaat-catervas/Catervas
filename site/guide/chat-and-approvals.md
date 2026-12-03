# Chat, approvals and previews

## Talking to an agent

Type in the box at the bottom and press Enter. The chat looks the same whichever agent program is behind the agent: your messages, the agent's replies, each tool it uses, and any request for permission.

A message you have typed but not sent stays in the box when you leave the chat. Open another tab, another agent or Home, or reload the page, and the words are there when you come back to that conversation. Each conversation keeps its own unsent words, and they are kept in this browser only, for up to 30 days. Files you attached are not kept this way, so attach them again before sending.

An agent can hold several conversations. Many settings take effect only when an agent is restarted, and a restart does not end a conversation: write in the same conversation afterwards and the agent carries on, remembering what was said. If an agent program cannot pick a conversation up again, the history stays readable and your next message starts a new one.

In a workspace, Catervas adds a short note for the agent to the first message of each conversation: the cards being worked on and those given to the agent, the questions waiting on you, the workspace's goal, and its [knowledge pages](/guide/pages-and-spreadsheets#pages-every-agent-knows-about). The agent can ask for the same note again later. The chat shows your message as you typed it, without the note. A run of a job or a loop gets no note, so it goes exactly as its steps say.

A long conversation opens at its latest messages. Scroll up to read further back: Catervas brings in the earlier messages as you reach the top, and a **Show earlier messages** button there does the same.

You can write your next message while the agent is still working. Press Enter as usual, and the message waits above the box instead of going straight to the agent. As soon as the agent finishes its reply, Catervas sends the first waiting message, and the next one once the agent has finished with that, so they arrive one at a time in the order you wrote them. Until then you can press the pencil beside a waiting message to put it back in the box and change it, or the cross to remove it. Waiting messages are kept by the open dashboard page, so closing or reloading the page before they are sent throws them away. Pressing the Stop button ends the current reply, and the first waiting message is then sent straight away. If the agent is stopped and started again while messages are waiting, they are sent once it is back. When the conversation they belong to cannot be carried on after the restart, the first one starts a new conversation and the rest follow it there, in the same order.

### Giving an agent a file

You can attach a file to a message in two ways. Press the **+** button beside the message box and choose a file, or drag a file from your computer onto the chat. While you hold a file over the chat, a dashed frame says it can be dropped there. The message box on a workspace's Home takes files the same way.

These kinds are accepted:

| Kind | Endings |
| --- | --- |
| Documents | `.pdf`, `.docx`, and the older Word kind `.doc` |
| Tables | `.xlsx`, the older Excel kind `.xls`, and `.csv` and `.tsv` |
| Slides | `.pptx`, and the older PowerPoint kind `.ppt` |
| Text | `.txt`, `.md` and `.json` |
| Pictures | `.png`, `.jpg`, `.jpeg`, `.webp` and `.gif` |

A file may be up to 20 MB, and one message can carry at most 10 files. Any other kind is refused with a short sentence that says why, and so is a larger file. Office files that carry macros, which are small programs inside a file (`.docm`, `.xlsm` and `.pptm`), are refused too; save the file without macros first, as `.docx`, `.xlsx` or `.pptx`, and attach that.

Catervas does not go by a file's name alone. It looks at the first bytes of each file to check that the file really is the kind its name ends with, so a program renamed to `.pdf` is refused.

Each attached file appears above the message box as a small chip with an icon for its kind, its name and its size. While the file is on its way to Catervas the chip says "Sending…", and the message can be sent once every file has arrived. Press the cross on a chip to take the file off before you send. When you send, Catervas saves each file inside that agent's own project folder and adds a line to your message telling the agent the file's name, its size and where it is, so the agent reads it. The agent is also told never to change your file itself, and to save any changed version under a new name beside it. In the chat, your message shows the same chips under what you wrote. You can send files with no text, and a message with no files works as before. A file you attach but never send is removed after a day.

### Getting a file back from an agent

When you ask an agent in a workspace for a file, or send it a file and ask for a change, the agent saves the result in its project folder and gives it to you. Under the agent's reply, a card shows the file's icon, its name, its size, a line from the agent about it, and a **Download** button. A changed file comes back under a new name, such as `budget (edited).xlsx`, and the file you sent stays as it was.

When the file is a picture (PNG, JPEG, WebP or GIF), the card also shows the picture itself above its name, so you see it without downloading anything. Click the picture to open it at full size in a new browser tab.

Catervas keeps a copy of the file as it was at the moment the agent gave it. If the agent changes the file again later, the card still downloads the version you were given, and the agent gives you the new version as a new card. The card stays in the conversation, so it is still there when you open the conversation again. Anyone who can open the workspace can download it. The button always saves the file to your computer, where you open it in your own program. Apart from pictures, Catervas never opens a file in the browser.

The agent can give the same kinds of file you can attach, up to 20 MB. Giving a file asks you nothing, because the file only moves from the agent's folder to you inside Catervas. An agent that is in no workspace cannot give files this way, so it tells you in its reply where the file is in its project folder instead. An agent that was started before your copy of Catervas could hand files over needs a restart before it can.

### Opening what the agent made or changed

When an agent makes or changes a page, a spreadsheet, slides or a creative in its workspace, a card under its reply names it and says whether it was made or changed. Press **Open** on the card to go straight to it. Each one shows once under a reply, however many times the agent changed it while writing that reply. If it has been deleted since, the card says so and has no button.

When an agent makes or changes a page in Notion through the Notion connector, a card with the Notion logo shows under its reply too. Press **Open in Notion** to open that page in Notion, in a new browser tab. The card appears when Notion tells the agent where the page is, or which page was changed; when it does not, no card is shown.

An agent in the cloud shows these cards the same way, for its workspace's pages, spreadsheets, slides and creatives and for Notion.

#### Files with an agent in the cloud

An agent in the cloud takes and gives files the same way. A file you attach waits in Catervas until the agent is awake, and is then put in the agent's project folder in its own computer in the cloud, so a message with files to a sleeping agent wakes it as any message does. The agent's computer already has what it needs to read and change PDF, Word, Excel and PowerPoint files, including the older Office kinds, so nothing has to be installed during a conversation. A picture the agent adds to a slide from its own files works in the cloud too.

### Finding a conversation

The agent's conversations are kept in a menu above the chat, so the chat has the whole width of the page. The button at the top left names the conversation that is open, or says **New conversation** when none is. Press it to see the list. At the top, under **Working now**, are the conversations the agent is still busy in: working on an answer, or waiting for you to allow something. Below them are all the others, the one you or the agent wrote in most recently first, under **Today**, **Yesterday**, **This week** and **Earlier**. A conversation goes under the day it was last written in, not the day it began, so one you started yesterday and carried on today is at the top of **Today**. A conversation shows in one place only, so one under **Working now** is not repeated below. Type in the search box at the top of the menu to find a conversation by its title, and use the up and down arrows and Enter to pick one with the keyboard. Escape closes the menu.

While the agent is busy somewhere, the button also says how many conversations it is busy in, such as "2 working", so you can tell without opening the menu. **New conversation**, at the right of the same line, begins a fresh one.

To delete a conversation, open the menu, point at the conversation and press the bin button at the end of its row (on a phone the button is always shown). Catervas asks you to confirm. Deleting removes the conversation and everything said in it, and it cannot be undone. If the agent is in the middle of a reply in that conversation, the reply is stopped first. The agent's other conversations are not touched.

Each conversation is listed under a short title, which the menu's button shows while the conversation is open. At first the title is the start of your first message. A few seconds later, an agent that runs on Claude Code replaces it with a title of its own that says what the conversation is about, such as "Conversation status marks". Other agent programs keep the start of your first message.

### The marks beside each conversation

Each conversation in the list shows how it stands, so you can tell several apart without opening them.

The mark in front of the title is about the agent's answer:

| Mark | What it means |
| --- | --- |
| A turning circle | The agent is working in this conversation. |
| A clock | The agent has asked you to allow something and is waiting for your answer. |
| A check | The agent has finished its answer. |
| No mark | Nothing has been asked in this conversation yet. |

The mark after the title is about work the agent sent to a repository on GitHub (a shared place where code is kept). It appears only once the agent has pushed, meaning it has sent its changes there:

| Mark | What it means |
| --- | --- |
| A grey symbol with an arrow | The agent pushed its changes. There is no pull request yet. |
| A grey dashed symbol | The agent opened a draft pull request, one that is not yet ready to be reviewed. |
| A green symbol | The agent opened a pull request, a request for its changes to be reviewed and taken in. |
| A purple symbol | The pull request was merged, so the changes were taken in. |
| A red symbol | The pull request was closed without being merged. |

Press a pull request's mark to open it on GitHub. Point at any mark to read what it means.

Catervas notices a push or a pull request by reading the commands the agent runs. It then asks GitHub what state the pull request is in, using the GitHub account you gave the agent, so a pull request you merge on GitHub turns purple here the next time the list is loaded. An agent with no GitHub account in Catervas still gets the mark, but it stays as it was when the agent opened the pull request.

## The agent program's own commands

Agent programs understand short commands typed at the start of a message, such as `/compact` to shorten a long conversation or `/model` to switch models. Type `/` in the message box and a list of the commands that agent's program understands appears above it. Keep typing to narrow the list.

| Key | What it does |
| --- | --- |
| Up and down arrows | Move through the list |
| Tab or Enter | Put the chosen command in the box, ready for anything you want to add after it |
| Enter, once the box holds the command and anything after it | Send it |
| Escape | Close the list |

A command is sent like any other message, and the agent program does what it says. Its answer appears in the chat.

Each program has its own commands, so the list differs from agent to agent. It also includes the skills and plugins that agent has. The list appears once the agent has opened its first conversation. Codex writes its skills with a `$` in front of the name, such as `$imagegen`, and the list puts them in the box that way.

Some commands only make sense in the program's own terminal window, for example ones that change its colours. They are in the list because the program lists them, and they may do nothing useful in the chat.

## What an agent is doing

| Shown as | Meaning |
| --- | --- |
| Ready | Running and waiting for a message |
| Working | In the middle of a task |
| Working: waiting for a result | Its reply has ended, but it is waiting on something it started, such as a command still running or a time it set to check back. It carries on by itself when that comes |
| Waiting for you | It asked permission for something and is waiting for your answer |
| Stopped | Not running |
| Stopped with a problem | Its agent program stopped by itself. The reason is shown |

When an agent is waiting for a result, the conversation it is waiting in has the turning circle in the conversations menu, under **Working now**, and the conversation itself says so above the message box. Press **Stop** there if you no longer want it to carry on. You can still write to it while it waits.

### The panel beside the chat

Once a conversation has something in it, a panel on the right of the chat shows how the work is going. The parts at its top can be folded away by clicking their names, and the checkpoints card stays at its bottom, always in sight.

- **To do** shows the agent's own to-do list, when it keeps one, with a tick beside each item done.
- **Outputs** lists everything the conversation made or changed, newest first: pages, spreadsheets, slides and creatives of the workspace, files the agent gave you, and Notion pages. The newest is a larger card. Click any of them to open it, or to download a file.
- **Used in this conversation** shows the files you attached, the connectors the agent used, with their logos, how many web searches it made and web pages it read, and the skills it used.
- **Checkpoints**, the card at the bottom, is the timeline of the agent's latest reply. Each row is a step, in plain words, with the logo of the connector it used or a mark for what kind of step it was, how many files it changed, and how long after your message it finished. Steps of the same kind in a row are told as one, such as "Read 3 files". A step that did not succeed is marked **Failed**. While the agent works, the last row shows what it is doing now, and when the agent program says what the reply cost, the card shows that too. Only the last eight steps show; click "earlier steps" above the card to see them all.

Outputs and Used cover the whole conversation, even the parts you have not scrolled back to. Close the panel with the ✕ at its top, and bring it back with the **Progress** button beside **New conversation** above the chat; your browser remembers which you chose. On a narrower window the panel starts closed, and the **Progress** button opens it over the chat.

An agent in the cloud shows the panel the same way, worked out from the whole conversation.

## Approvals

When an agent wants to do something that needs permission, it stops and asks. The request appears in the chat, on the **Home** page, and under **Waiting on you** in the dark bar on the left, which has the answer buttons, so you can answer without opening each agent. The pink count at the top right says how many are waiting in the workspace on screen. **Open the conversation** there opens the conversation the question was asked in and brings the question into view.

Each agent has one of three settings, in its Settings under **Safety**:

| Setting | What happens |
| --- | --- |
| Ask every time | The agent waits for your answer before any action that needs permission |
| Allow reading, ask for the rest | Looking at files and searching go ahead. Changing files or running commands waits for you |
| Allow everything | The agent never waits |

A change takes effect the next time the agent starts.

## Questions and decisions for you

When an agent needs something from you, it asks on **Waiting on you** rather than writing the question into a page where you might not see it. The page sorts what waits into sections, side by side in two columns on a wide screen: **Decisions** (pick an answer, or yes or no), **Questions** (answer in your own words), **Asked in a chat** (quick questions from a conversation, described below), **Tasks for you** (things only you can do, and cards given to you), **Approvals** (an agent or a job step waiting for your yes) and **Spending**. Within each section the newest request is at the top and the oldest at the bottom. The buttons at the top jump to each section. This covers a question, a decision between a few options, a yes or no, and something only you can do, such as making a Discord app or a Google app. Each one is a card that you answer right there:

| What the agent needs | How you answer |
| --- | --- |
| Your own words | Write in the box and press **Send answer** |
| One of a few choices | Press the choice. Where several may be picked, tick them and press **Send answer** |
| Yes or no | Press **Yes** or **No** |
| Something you must do | Do it, then press the button, such as **I made the Discord app** |

The same card also appears in the chat the agent asked from, under its reply, with the same buttons, so you can answer it there or on **Waiting on you**. Whichever you use, the question is answered in both places at once, and the agent hears your answer only once.

**Add a note** opens a box for a few words to go with a choice, a yes or no, or a finished task. Your answer goes straight back to the conversation the agent asked from, so it carries on where it was. If that agent is no longer in the workspace, your answer goes to the workspace's agent instead, and the card says so. The answer is also written on the card as a comment, and the card moves to the board's **Done** column.

**Waiting on you** also lists the other cards on the workspace's board that are given to you and not yet done, such as those in a column for your own tasks. Each one has a box for a reply, which reaches the agent that made the card (or, if it has left, the workspace's agent), and a **Mark as done** button. **Open the card** opens it on the board. A card given to "the person" counts for every Owner of the workspace; a card given to you by name counts for you alone. These cards are part of the count too.

### Quick questions inside the chat

While you are talking with an agent, it can ask you a quick question on the spot, such as which of two ways to take before it goes on. The question appears as a card under the agent's reply, with up to four questions on one card. Each question offers a few choices to pick one, a few choices to tick several, or **Yes** and **No**.

Where the card holds one question with one answer, pressing a choice sends it at once. Otherwise pick an answer for every question and press **Send answers**. A question with choices also has a box, **Or write your own answer**, for when none of the choices fits.

Your answers go to the agent as your next message in the same conversation, so you see them in the chat, and the card then says it was answered. If the agent is still replying when you answer, your answers wait and go as soon as it has finished. If you write in the chat instead of using the card, the card closes, so that an old answer cannot reach a conversation that has moved on. Until you answer, the same questions are also listed under **Asked in a chat** on **Waiting on you**, and counted there, so you can answer them without opening the conversation. An answer in either place closes the card in both. In Discord and Slack, which show no cards, the questions are written out and you answer in words. An agent in the cloud asks in the chat the same way, and a question it puts on **Waiting on you** shows in its chat there too.

## Modes

Each agent program also has its own modes, which decide when it stops to ask you and how freely it works. The modes differ from program to program, so Catervas shows whichever ones the agent's program offers. Pick one from **Mode**, under the message box in the chat, next to the model. The change applies at once, from the next message, and to new conversations too.

A new agent learns its modes when its first conversation opens. To pick a mode before your first message, press **New conversation** above the chat first; the conversation opens and **Mode** appears.

| Program | Its modes |
| --- | --- |
| Claude Code | **Manual** asks before making changes. **Accept edits** changes files without asking but still asks before running commands. **Plan** writes a plan and asks you to approve it before changing anything. **Auto** lets Claude decide what needs asking. **Bypass permissions** never asks. |
| Codex | **Read-only** asks before changing a file or using the internet. **Workspace access** changes files in the project folder and asks for anything beyond it. **Auto review** asks only about actions it judges unsafe. **Full access** never asks. |
| Hermes | **Default** asks before changing files. **Accept Edits** changes files in the project folder without asking. **Don't Ask** changes files without asking, except files it treats as sensitive. |

The approvals setting above still applies on top of the mode. A mode that never asks sends nothing to answer, so Catervas shows a warning under the message box when one is picked.

### Plan mode

In plan mode the agent looks around, writes a plan and then asks to leave plan mode. The request shows the plan, and its buttons choose how the agent works while carrying it out: for example asking before each change, accepting edits, or not asking at all. This request always waits for you, even for an agent set to **Allow everything**, because approving it unseen would skip the plan. The same goes for Claude Code asking to enter plan mode by itself. The plan is shown in the chat; Waiting on you, Discord and Slack show only the buttons, so open the chat to read it.

Once you approve, the agent's program moves to the mode you picked, and **Mode** shows it. That choice belongs to that conversation. A new conversation starts in the agent's own mode again, so an agent set to Plan starts each new conversation by planning. A conversation that has left plan mode stays out of it when the agent restarts, until you pick a mode again.

## If Catervas itself restarts

Agents do not depend on Catervas staying up. A task in progress carries on while Catervas is stopped or being upgraded, and the dashboard shows everything that happened once Catervas is back. An agent that needs permission waits until then.

## If your computer restarts, or you restart an agent

A reboot of your computer does stop the agents. When Catervas next starts, it starts again every agent that was running, and writes in each conversation that was in the middle of a task to tell the agent to carry on. You do not have to write to each agent yourself. The same happens when you press **Restart** on an agent that is in the middle of a task: once it is back, Catervas tells it to carry on.

This includes a conversation whose reply had ended while the agent was still waiting for something it started, such as a command it left running in the background or a time it set to look again. A restart stops that, so Catervas tells the agent what was stopped, and the agent checks what was already done, runs it again if it is still needed, and carries on.

The rule is who caused the interruption. What you stopped stays stopped: an agent you stopped is not started again, and a reply you stopped is not carried on, until you say so. What Catervas interrupted, it brings back by itself.

Three things to know. The message tells the agent to check what is already done before repeating anything, because the step it was in the middle of may or may not have finished. A request for permission that was waiting is withdrawn with the interrupted task, so the agent asks again if it still needs it. And an agent program that cannot pick a conversation up again is started but not written to, so its task has to be given again.

## Previews

When an agent starts a web server, for example to show an app it is building, a link such as **Port 21000** appears at the right of the line above the chat, beside **New conversation**. Pressing it opens what the agent is serving. When the agent serves more than one thing, the line shows **Previews** with how many there are instead; press it for a short list with a link to each, such as "Open port 21000".

Each agent has its own block of twenty network ports and is told the first one, so servers started by different agents do not collide. Catervas cannot force a program to stay inside its block, so a program that insists on a fixed port can still clash with another.

A preview opens under the other name of your own computer: at `localhost` when the dashboard is open at `127.0.0.1`, and the other way round. Both names reach the same computer, but the browser treats them as two sites. So the agent's server is never sent the dashboard's sign-in, which would otherwise let it act as you in Catervas.

Only servers inside the agent's own block are listed. Development tools also open ports of their own, for a debugger or for talking to their helpers, and those are left out because there is nothing in them for you to look at. If a server the agent started does not appear, ask the agent to run it on its `PORT`.

## Instructions and settings

Every agent program has a file of standing instructions, which the agent reads at the start of every conversation. Each agent has its own copy, which you can change in its Settings under **Agent program**. This is how two agents on the same program are told different things, for example one to act as a reviewer and one as a writer.

A new agent's instructions already ask it to write to you plainly: the main point first, every step of its reasoning shown, and technical terms explained. You can change or remove that text like any other.

Every agent is also told, each time it starts, that it is working inside Catervas: its name, its project folder, the ports it may use for a server, its workspace and GitHub account, that you read its work in the chat and not in a terminal, and that it should ask you to add a connection in Catervas rather than ask for a password. An agent in a workspace is also told that it can make [pages and spreadsheets](/guide/pages-and-spreadsheets) for you, written in the same plain way. When you ask such an agent for a document, a report, notes or a spreadsheet, it makes a page or a spreadsheet in Catervas by default, not as a file or in another service, unless you ask for that. You do not need to write any of this yourself. Claude Code is given this note alongside its own built-in instructions, so it does not appear in the instructions file. Codex and Hermes find it at the top of their instructions file, between two marker lines. Catervas writes that part again at every start, so a change made inside it does not last; write your own instructions below it.

### The soul every agent is given

That same note also gives every agent a soul: how it behaves with you, and the rules it obeys when it writes to you. It asks the agent to be direct and honest, to make each reply as long as the request needs, and to leave out filler and repetition. It still explains what you need to follow it. It says plainly when it is not sure, reports what failed or what it did not check, and agrees with you only when you are correct.

The writing rules follow ASD-STE100 Simplified Technical English, a standard that aircraft makers wrote so that people of any first language can read their manuals. The agent uses simple words, each with one meaning, and one name for each thing. It writes short sentences: no more than 20 words for a step you must do, and 25 words for other sentences. It writes in the active voice, without contractions or semicolons, and with no paragraph longer than six sentences. Steps for you are a numbered list of commands, and a risk starts with "Warning:" or "Caution:". Code, commands, file names and quoted error text stay exact. Website text, advertisements and emails written in your own voice can be in another style when you ask for one.

Every agent has the soul, in Catervas and in the cloud, whichever agent program it uses. An agent that was already running takes it the next time it starts, and a conversation already open continues as it was until then. The writing rules win over an agent's own instructions. On how long or how detailed a reply is, and on its tone, the agent's own instructions win.

### For an agent in the cloud

An agent in the cloud has the same instructions file, shown in its Settings in the same place. An Owner of the workspace changes it; a Member can read it. While the agent is awake, you see the file as it is in the agent's own computer, with anything the agent has added to it, and a change you save is used from the agent's next conversation. While the agent is asleep, you see the file as it was when the agent went to sleep, and a change you save is written into the agent's computer the next time it wakes. The instructions can be up to 100,000 characters long.

## The agent program's own options

Each agent program has options of its own, such as which model to use and which mode to work in. They appear in the agent's Settings under **Agent program** once the agent has opened its first conversation. The mode, the model and the effort can also be chosen under the message box in the chat. Click one to see its choices, each with a short description, and click the one you want; the arrow keys and Enter work too. Claude Code's recommended model is listed once, under its own name, rather than also as "Default (recommended)". A choice belongs to one agent, so two agents on the same program can use two different models.

### For an agent in the cloud

An agent in the cloud offers the same three choices in the same places. Its agent program lists them itself, and it runs only while the agent is awake. Once one agent of a workspace has woken, every new agent of that workspace offers the same choices straight away, so you can pick its model and effort before you send it anything, and its first reply already uses them. In a workspace where no agent has woken yet, a line under the message box says that the choices come with the first conversation. Your first message wakes the agent.

A choice made while the agent is awake applies at once, in the conversations already open. A choice made while it sleeps is kept, shown straight away, and used when it next wakes, also after many sleeps. The models listed are the ones the workspace's model key can use. If the model provider still refuses the chosen model, the agent's answer says so in a plain sentence: choose another model under the message box, or ask an Owner to add a key that can use it on the workspace's **Model and spending** tab.

## The Terminal tab

Each agent has a **Terminal** tab: a command line running inside that agent's own environment, with its home folder and project folder. Ordinary use never needs it. It is there for things that only work in a terminal, such as an agent program whose sign-in has no button in the dashboard.

## The Customize tab

Beside Terminal, the **Customize** tab holds everything you can change about the agent, in the page itself rather than in a panel over it. It has the same sections as the agent's settings in the **⋯** menu, and opens on **Instructions**.

**Instructions** shows the agent program's own instructions file, such as `CLAUDE.md` for Claude Code, which the agent reads at the start of every conversation. Below it, **Add a file** makes another instructions file beside it. Type a name such as `RULES.md` and press **Add**. The new file appears as a card of its own, where you write it, save it, or delete it. A file you leave out `.md` from gets it added. Each file is the agent's own, so changing it changes nothing for any other agent.

Added files work with Claude Code, which reads every file in its rules folder as more instructions. Codex and Hermes read only their one instructions file, so the tab offers no added files for them. An agent in the cloud has its one instructions file for now.

When the agent must ask you before acting is under **Safety**, in **Approvals**. The agent program's own settings file, with its other choices, is under **Agent program**.

## Stopping and deleting

Stopping or deleting an agent stops everything it started, including programs it left running in the background. Another agent's programs are never touched. An agent you stopped stays stopped, also after Catervas or your computer restarts, unless you have set it to start with Catervas.

::: danger Deleting an agent removes its files
Delete removes the agent's whole folder: its settings, connections, skills, conversations and the files in its project folder. Push any work you want to keep to its repository first. The dashboard reminds you before you confirm.
:::
