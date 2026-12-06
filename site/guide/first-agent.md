# Your first agent

## The first question, and your checklist

The very first time you open the dashboard, Catervas asks you to **Set up your first project**. Every project gets its own workspace and its own agent, so give each product or client a project of its own. The question has two parts:

1. **What is the project called?** Type the name of one product or one client, such as "Acme Studio". The workspace takes this name, and you can rename it later.
2. **What kind of project is it?** Choose one of six kinds: **Software product**, **Client work**, **Marketing and content**, **Your own business**, **Research and writing** or **Something else**.

For **Something else**, you can describe the project in a few words. Catervas keeps those words to remember what the project is for. You can change or remove them in **Settings**, under **Appearance**.

**Make the workspace** makes the workspace and, where an agent program is installed, its agent. **Skip for now** continues at once. Home then offers the question again until you make your first agent. Each later product or client gets a new workspace, from the switcher at the top left.

The kind you chose gives you a short checklist at the top of your workspace's Home, called **First steps**. The checklist takes you to a first finished piece of work and shows you the main places. Every checklist starts with three steps: make the workspace, add an agent to it and sign the agent in. Then the checklist shows you **Waiting on you**, a place on the dark bar on the left. In this place, agents ask for your yes before they act.

The last steps depend on the kind of project. For **Client work**, the agent writes a brief for the client into a page. For **Software product**, you connect GitHub and ask for one small change. For **Marketing and content**, you ask for a content plan every week. Each of these steps says where on the dark bar that work is. Each step has a button that takes you to the place where you do it. The step ticks itself when the work is really done. A **First steps** row at the foot of the list beside the dark bar shows your progress from any page.

**Hide the checklist** removes the checklist. The place to show it again, or to change the kind of project, is **Settings**, under **Appearance**. **Settings** is at the foot of the dark bar on the left.

## Making an agent by hand

The first time you open the dashboard, it lists the agent programs that Catervas found on your computer, each with its logo. The small **i** beside a name shows its version. Catervas lists the programs that it did not find under **Not installed on this machine**. To install one of these programs, do these steps:

1. Press **Install**.
2. Check the command that Catervas shows you.
3. Confirm. Catervas installs the program and finds it at once.

**How to install** opens the makers' own instructions instead. To make an agent, you make a few choices, and you do not type file paths.

## 1. Choose an agent program

Press **Start an agent** next to the program that you want, such as Goose. Your first agent always goes into a workspace. This workspace is the one that you made on the first question. If you did not make one, Catervas makes a new workspace for the agent, and you can rename it.

An agent made with a new workspace takes its name from the workspace, such as "My first workspace-agent". The new workspace starts with a page called **Welcome** that introduces the main places. When an agent program is installed, a workspace made on the first question gets an agent on this computer at once. Catervas chooses Goose when it is installed. The checklist's step **Add an agent to it** then ticks itself.

You cannot move an agent into a workspace later, and only agents in a workspace can use pages, the board and jobs. A workspace holds one agent that you talk to. Later, you can make another agent with one of these controls:

- the **+** on the workspace's row in the list beside the dark bar
- **New agent** on a workspace's Home

In a workspace that already has its agent, the new agent must be an agent that only runs jobs. [Workspaces](/guide/workspaces#one-agent-you-talk-to-in-each-workspace) explains this rule.

If the program that you want is not in the list, it is not installed or Catervas cannot find it. Run `catervas doctor` to see why.

## 2. Choose where it runs

Catervas asks **Where should this agent run?**

- **In a container**, marked **Recommended**, runs the agent inside its own Docker container, separated from your files and from your other agents. This choice needs Docker. When Docker does not run, Catervas disables this choice and shows the reason.
- **On this computer** starts the agent at once as an ordinary program. It can use the programs and tools that you already have. But it is not separated from your own files or from your other agents on this computer. Choose it only for an agent that you trust.

[Where agents run](/guide/where-agents-run) explains the difference in more detail. The choice applies to this agent only.

## 3. Bring over your existing setup, or start fresh

If you already use that agent program yourself, Catervas asks whether to copy your existing setup. It also tells you what it found, for example "It has instructions, 2 skills".

- **Bring it over** copies your instructions, settings, skills and connectors into the new agent.
- **Start fresh** gives an agent with nothing of yours in it.

Catervas makes the copy one time only. What the agent learns or changes after that stays with the agent, and nothing that it does changes your own setup.

## 4. Sign it in

The agent program needs an account of its own, for example a Claude or ChatGPT account. Open the agent's **Settings** and use its account section. [Signing an agent in](/guide/signing-in) tells each way to do this. One of these ways uses one sign-in for many agents.

## 5. Talk to it

Type in the box at the bottom of the chat and press Enter. The agent's replies, each tool that it uses and each request for your permission all show in the same conversation.

## What to do next

- [Connect GitHub](/guide/github) so the agent can work on your repositories as its own GitHub account.
- [Add connectors and skills](/guide/connectors-and-skills), such as Notion or a code review skill.
- [Choose how often it asks for permission](/guide/chat-and-approvals#approvals).

## Other ways to make an agent

**Duplicate** an existing agent from its ⋯ menu. The copy has the same settings, connectors and skills, with a new history and an empty project folder. Catervas does not copy sign-ins made in the browser, so the copy signs in for itself.

**Start from a saved file.** You can save any agent as a file from its Settings, under **Manage**, with **Save as a file**. The file holds the agent's settings, connectors and skills, and never a key or a sign-in. To make an agent from the file, choose **Start from a saved file** on the first screen, or **From a saved file** under New.

::: warning Only open saved files you trust
Warning: Open a saved agent file only if you trust it. A saved agent can include connectors that are programs, and the agent runs them when it starts.
:::
