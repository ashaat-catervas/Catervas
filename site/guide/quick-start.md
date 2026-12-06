---
description: Five steps from nothing to the first task done by your own agent. Each step says what to do, what you see, and where to read more.
---

# Quick start

This page takes you from nothing to the first task done by your agent, in five steps. The first time takes about 30 minutes. Each step links to a page with more detail.

## Before you start

You need these things:

- A computer with Linux or macOS, or Windows with WSL2 (Windows Subsystem for Linux).
- Node.js 22 or newer, and Git. [Install Catervas](/guide/getting-started#new-to-the-terminal-prepare-your-computer-first) shows how to get them.
- An agent program, such as Goose, the default, or Claude Code. Catervas offers to install one if it is not there.
- Your own AI account or key, such as a Claude or ChatGPT account. Catervas provides no AI model, and you pay the model's maker directly.

Docker is optional. You need it only to run an agent inside its own container.

## 1. Install and start Catervas

Open a terminal, then paste these three lines, one at a time:

```bash
git clone https://github.com/ashaat-catervas/Catervas.git
cd Catervas
scripts/start.sh
```

**You see:** the terminal prints a link, and the dashboard opens in your browser.

Warning: Do not share the dashboard link. It holds a secret that lets your browser in, so anyone with the link can use your dashboard.

Read more in [Install Catervas](/guide/getting-started).

## 2. Answer the first question

The dashboard asks **What would you like Catervas to help with first?** Choose the closest answer, or type it in your own words.

**You see:** a checklist called **First steps** at the top of your workspace's Home. The checklist leads you through the next steps.

## 3. Make a workspace and its agent

A workspace holds the work for one project. Its agent works only there.

1. On the checklist, press **Make it** at the step **Make a workspace**.
2. At the step **Add an agent to it**, press **Add an agent**.
3. Press **Start an agent** next to the agent program that you want, such as Claude Code.
4. Choose where the agent runs. **In a container** needs Docker. **On this computer** starts at once.
5. If Catervas offers to copy your own setup of that program, choose **Bring it over** or **Start fresh**.

**You see:** the agent in the list beside the dark bar, with its Cato beside its name.

Read more in [Your first agent](/guide/first-agent) and [Where agents run](/guide/where-agents-run).

## 4. Sign the agent in

The agent program needs your own AI account or key.

1. On the checklist, press **Sign it in** at the step **Sign the agent in to its AI account**.
2. Follow the sign-in of your agent program. You can also do this from the account section of the agent's **Settings**.

**You see:** the step ticks itself on the checklist.

Read more in [Signing an agent in](/guide/signing-in).

## 5. Give the agent its first task

1. Open the agent, or use the message box on the workspace's Home.
2. Type a task, such as "Write a page that lists the tasks of this project". Then press Enter.
3. If the agent asks for your yes, answer on **Waiting on you**.

**You see:** the agent's reply, each tool that it uses, and each request for your yes, in one conversation.

Read more in [Chat, approvals and previews](/guide/chat-and-approvals).

## What next

- [Concepts](/guide/concepts) explains workspaces, agents, cards, jobs and the other ideas of Catervas.
- [GitHub](/guide/github) connects the workspace to its own GitHub account.
- [Connectors and skills](/guide/connectors-and-skills) gives the agent services such as Notion, and written instructions for tasks.
- [The board](/guide/board) keeps track of the work as cards.
