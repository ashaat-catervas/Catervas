# Your first agent

## The first question, and your checklist

The very first time you open the dashboard, Catervas asks **What would you like Catervas to help with first?** Pick the closest of the five answers, such as **Writing and research** or **I'm just looking around**, or type it in your own words. Words you type pick the closest checklist, and Catervas keeps them on your computer to remember what you want it for. They are never sent anywhere, and you can change or remove them in **Settings**, under **Appearance**. **Skip for now** goes straight on, and Home then offers the question again until you make your first agent.

Your answer gives you a short checklist at the top of your workspace's Home, called **First steps**, which takes you to a first finished piece of work and shows you around. Every checklist starts by making a workspace, adding an agent to it and signing the agent in. Then it shows you **Waiting on you**, the place on the dark bar on the left where agents ask for your yes before they act. The last steps depend on your answer, such as asking the agent to write a page, or connecting your email, and each one says where on the dark bar that work lives. Each step has a button that takes you to where it is done, and it ticks itself when it has really happened. A **First steps** row at the foot of the list beside the dark bar shows how far you are from any page.

**Hide the checklist** takes it away. To bring it back, or to change your answer, open **Settings** at the foot of the dark bar on the left, under **Appearance**.

## Making an agent by hand

The first time you open the dashboard, it lists the agent programs Catervas found on your computer, each with its logo. The small **i** beside a name shows its version. Programs Catervas did not find are listed under **Not installed on this machine**: press **Install**, check the command Catervas shows you, and confirm, and Catervas installs the program and finds it straight away. **How to install** opens the makers' own instructions instead. Making an agent takes a few choices and no typing of file paths.

## 1. Choose an agent program

Press **Start an agent** next to the program you want, such as Claude Code. Your first agent always goes into a workspace: the one you made from the checklist, or else a new one that Catervas makes for it and that you can rename. An agent made with a new workspace is named after it, such as "My first workspace-agent", and the workspace starts with a page called **Welcome** that shows you around. A workspace made from the checklist gets a Claude Code agent on this computer straight away, when Claude Code is installed, and the checklist's step **Add an agent to it** then ticks itself. An agent cannot be moved into a workspace later, and only agents in a workspace can use pages, the board and jobs. A workspace holds one agent that you talk to. Later on, the **+** on the workspace's row in the list beside the dark bar, or **New agent** on a workspace's Home, makes another agent: in a workspace that already has its agent, the new one has to be an agent that only runs jobs, as [Workspaces](/guide/workspaces#one-agent-you-talk-to-in-each-workspace) explains.

If the program you want is missing from the list, it is not installed or Catervas cannot find it. Run `catervas doctor` to see why.

## 2. Choose where it runs

Catervas asks **Where should this agent run?**

- **In a container**, marked **Recommended**, runs the agent inside its own Docker container, closed off from your files and from your other agents. This choice needs Docker, and it is switched off, with the reason shown, when Docker is not running.
- **On this computer** starts the agent at once as an ordinary program. It can use the programs and tools you already have, but it is not separated from your own files or from your other agents on this computer. Choose it only for an agent you trust.

[Where agents run](/guide/where-agents-run) explains the difference in more detail. The choice applies to this agent only.

## 3. Bring over your existing setup, or start fresh

If you already use that agent program yourself, Catervas asks whether to bring over your existing setup, and tells you what it found, for example "It has instructions, 2 skills".

- **Bring it over** copies your instructions, settings, skills and connectors into the new agent.
- **Start fresh** gives an agent with nothing of yours in it.

The copy is made once. What the agent learns or changes afterwards stays with the agent, and nothing it does changes your own setup.

## 4. Sign it in

The agent program needs an account of its own, for example a Claude or ChatGPT account. Open the agent's **Settings** and use its account section. [Signing an agent in](/guide/signing-in) covers each way to do this, including using one sign-in for many agents.

## 5. Talk to it

Type in the box at the bottom of the chat and press Enter. The agent's replies, each tool it uses and each request for your permission all appear in the same conversation.

## What to do next

- [Connect GitHub](/guide/github) so the agent can work on your repositories as its own GitHub account.
- [Add connectors and skills](/guide/connectors-and-skills), such as Notion or a code review skill.
- [Choose how often it asks for permission](/guide/chat-and-approvals#approvals).

## Other ways to make an agent

**Duplicate** an existing agent from its ⋯ menu. The copy has the same settings, connectors and skills, with a fresh history and an empty project folder. Sign-ins made in the browser are not copied, so the copy signs in for itself.

**Start from a saved file.** Any agent can be saved as a file from its Settings, under **Manage**, with **Save as a file**. The file holds the agent's settings, connectors and skills, and never a key or a sign-in. To make an agent from it, choose **Start from a saved file** on the first screen, or **From a saved file** under New.

::: warning Only open saved files you trust
A saved agent can include connectors that are programs, and the agent runs them when it starts.
:::
