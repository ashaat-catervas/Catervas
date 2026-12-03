# What is Catervas?

**Catervas** is a program you run on your own computer. It gives every project you work on its own workspace, with its own AI agent, and nothing from one project reaches another. You manage your workspaces from one dashboard in your web browser.

## The words used in this guide

An **agent program** is the program that wraps an AI model and gives it tools, such as Claude Code, Codex or Hermes. OpenClaw comes in a later update. Catervas does not include one. It runs the ones already installed on your computer, and offers to install a missing one with the command its makers publish.

An **agent** is one agent program plus everything attached to it: its settings, its sign-ins, its connections, its skills, its conversations and the folder it works in. Two agents on the same agent program are as separate as two agents on different ones.

A **connector** is an outside service or a local program that an agent can use, such as Notion, a database or a web browser. Under the hood, a connector is an MCP server, MCP (Model Context Protocol) being the common standard for giving an agent extra tools.

A **skill** is a set of written instructions an agent can call on when a task needs it, for example how to review code or how to write a product specification.

A **workspace** holds the work for one project: its GitHub account, its connectors, its skills, its pages and board, and its agent. A workspace has one agent that you talk to, and beside it, if you like, agents that only run jobs, which are pieces of work that start by themselves on a schedule.

## How you tell agents apart

Each agent is shown by **Cato**, a small square with two eyes taken from the Catervas logo. Cato's body takes the colour of the agent program the agent runs on: orange for Claude Code, white for Codex, pale white for Hermes and red for OpenClaw. The small tuft on its head takes the colour of the agent's workspace, the same colour as the workspace's tile, so you can see which project an agent works for. An agent in no workspace takes a colour of its own instead. The agent's name always appears beside its Cato.

## What is kept separate for each agent

| What | How it is kept separate |
| --- | --- |
| Settings, history and memory | Each agent has its own home folder, and its agent program keeps everything there |
| Connectors and their sign-ins | Each agent has its own copies and its own sign-ins |
| Skills | Each agent has its own copies |
| GitHub account | Chosen for each agent |
| The files it works on | Each agent has its own project folder |
| Keys in your own environment | Not passed to agents. An agent only gets what it was given |
| Starting and stopping | Each agent on its own. One stopping or failing never touches another |

An agent uses the GitHub account, connectors and skills of its own [workspace](/guide/workspaces), and nothing from any other workspace.

## What Catervas is not

Catervas is not a hosted service. It runs on your computer, and the dashboard is only reachable from that computer. Nobody else can open it, and there is no Catervas account to sign up for. A version of Catervas in the cloud is being tested, with invited people only; it is not open to sign up for.

Catervas does not provide an AI model. It does not include, resell or charge for model use. Each agent uses the account or key you give it from the company that makes the model, such as Anthropic for Claude Code or OpenAI for Codex, and you pay that company directly.

## Next step

[Install Catervas and start it](/guide/getting-started).
