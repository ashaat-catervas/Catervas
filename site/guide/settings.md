# Settings for all of Catervas

**Settings**, at the foot of the sidebar just below Voice typing, holds the choices that belong to the whole of Catervas rather than to one agent. Each agent's own settings are somewhere else: in the **⋯** menu beside its name.

The page has five sections, listed on its left (along the top on a phone).

## Appearance

Choose how Catervas looks: **Light**, **Dark**, or **Match my computer**, which follows your computer's own setting through the day. Each choice shows a small picture of the page in that look. Catervas opens in Light until you choose, and remembers your choice in this browser.

The choice is remembered in the browser you made it in, so another browser can look different. The small switch at the foot of the sidebar changes the same setting.

## Accounts

**Model accounts** are the keys and sign-ins saved for an agent program, such as a Claude Code key. You save one in an agent's Settings, under **Agent program**, and from then on every agent on that program can use it. Here you can see every saved account, which agents use it, and which one new agents start with.

**GitHub accounts** are the accounts your agents and workspaces can act as on GitHub. Each one says which workspaces and agents use it. **Connect a GitHub account** adds one: Catervas shows a short code, you enter it on GitHub, and the account appears in the list. Connecting it here only makes it known to Catervas; to have an agent use it, choose it in that agent's Settings, under Access, or on the workspace's Shared access tab.

**Your own apps** lists Microsoft, Google, Slack and GitHub. Catervas signs you in to them through catervas.com; here you can use a free app of your own instead. Each says what it is for and how it signs in now. **Set up…** shows the numbered steps for registering an app, **Change…** replaces its ID, and **Forget…** removes it. See [Signing in to Microsoft, Google, Slack and GitHub](/guide/own-apps).

**Forget…** removes an account from Catervas. It asks first and says how many agents and workspaces use it, because every one of them loses the account at once. An agent that loses its model account has no saved sign-in until you choose one; an agent or workspace that loses its GitHub account stops acting as it until you connect one.

## Loops

How long a loop may go before it stops and asks you whether to go on: after so many rounds or so many hours of work, whichever comes first. It starts at 20 rounds or 2 hours. Every loop without limits of its own follows these from its next start. [Loops](/guide/loops) explains what a loop is.

## Backups

**Make a backup now** copies your agents, conversations, keys, sign-ins, connectors and skills into Catervas's own folder. It is safe to do while agents are working. The list below shows every backup, newest first, with its date and size.

Project folders are not included, so push your agents' work before relying on a backup. More about what a backup holds is on [Your data and backups](/guide/data-and-backups).

Putting a backup back replaces what Catervas holds now, so it is done with Catervas stopped, from a terminal:

1. Stop every agent, then stop Catervas with `catervas stop`.
2. Press **Copy command** beside the backup you want, paste the command into the terminal and run it. It looks like `catervas restore 20261114-1402`.
3. Start Catervas again with `catervas start`.

## Setup check

Catervas looks over your computer and says what works and what needs attention: the programs it relies on, the agent programs it found, GitHub sign-in, Discord, and any agent that stopped with a problem or still needs a sign-in. It changes nothing.

The check runs when you open the section, and **Check again** runs it once more after you have fixed something. Anything that needs your attention is listed first. What is fine is folded away under **Show the things that are fine**. It is the same check as the `catervas doctor` command.

## An agent program's own settings file

Under **Agent program** in an agent's Settings you can also change the agent program's own settings file for that agent: `settings.json` for Claude Code, `config.toml` for Codex and `config.yaml` for Hermes. Codex's and Hermes's files open in a plain box, as written. Catervas checks the text before saving it, and if it finds a mistake that would stop the program from starting, such as a quotation that is not closed, it says which line and saves nothing.
