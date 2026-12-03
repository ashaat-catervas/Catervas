# Signing an agent in

Each agent program needs an account to talk to its AI model, for example a Claude account for Claude Code or a ChatGPT account for Codex. Catervas does not provide that account or any model: it is your own, and you pay its maker directly. Each agent keeps its own sign-in, so signing in to the program on your own computer does not sign in an agent.

## Ways to sign in

Open the agent's **Settings** and find the account section for its agent program.

- **Sign in with…** There is a button for each way the program itself offers, for example "Sign in with ChatGPT" for Codex. The agent has to be running for these buttons to appear. A browser window may open; the button waits until you have finished there.
- **Use a key.** Paste a key instead. It is kept encrypted and saved as a named account, and the agent uses it from its next start.
- **The Terminal tab.** A program that shows no button is signed in from the agent's Terminal tab. Signing in there affects that agent only.

## Using one sign-in for more than one agent

Once an account has been saved, every other agent on the same program shows it under **Saved accounts**, with a **Use this** button. One sign-in can serve as many of your agents as you choose, in any of your workspaces. A new agent is signed in with the most recently saved account, and the New menu lets you pick another, or none.

Sharing an account shares nothing else. Two agents on the same account still have separate settings, connectors, skills and files. **Forget** removes a saved account from every agent that used it.

## Using a Claude subscription with Claude Code

You do not need a terminal of your own for this. Each agent has a **Terminal** tab, which is a window where you type instructions instead of clicking, and it is enough here.

1. Open the agent's **Terminal** tab.
2. Type `claude setup-token` and press Enter.
3. A sign-in page for your Claude account opens, or a link to it is shown. Sign in there, then do what the Terminal tab asks next.
4. Back in the Terminal tab, copy the long code it prints, which starts with `sk-ant-oat`.
5. Open the agent's **Settings**, paste the code into the key field under **Agent program**, and press **Save**.

Every agent you choose can then use your Claude subscription. A pay-as-you-go key from the Anthropic Console works in the same field.

## In the cloud: your own Claude subscription

Catervas in the cloud is in testing, with invited people only. These sections describe how it works for them.

In Catervas in the cloud, an agent thinks with its workspace's model key, which an Owner adds on the workspace's **Model and spending** tab. An agent that runs Claude Code can think with your own Claude subscription instead.

1. Open the agent's **Settings**, then **Agent program**, and press **Use my Claude subscription**.
2. Read what it says, then press **Go on and sign in**. The agent will answer everyone in the workspace on your subscription, and Anthropic's plans assume ordinary use by one person.
3. Press **Open Anthropic's sign-in page**. Sign in to Claude in the new tab and allow access. The page then shows a code.
4. Copy the whole code, paste it into the box under the steps, and press **Send the code**.

The agent's settings then say that it is signed in. Messages sent while it was not signed in are kept, and it answers them.

You sign in on Anthropic's own page, and the sign-in stays inside the agent's own computer in the cloud. Catervas never sees it and keeps no copy, because Anthropic does not let other services keep a subscription's sign-in. Because of that, the sign-in ends each time the agent goes to sleep. When the agent wakes up again, it keeps any message it is sent and asks you to sign in again with **Sign in to Claude** in the same place. An agent on a subscription stays awake for 30 minutes without work before it sleeps, where other agents sleep after a few minutes.

Spending is not counted for a subscription, and the workspace's spending limit does not apply to that agent. If your subscription reaches its own usage limit, the chat says so, and an Owner can switch the agent back with **Use the workspace's key instead**, which also signs it out of your subscription. Only you can sign the agent in to your subscription. Another Owner can switch it to their own subscription or back to the workspace's key. An agent whose internet is locked cannot use a subscription, because it reaches Anthropic straight from its computer.

### A subscription token for a whole workspace, on a test copy only

A copy of Catervas in the cloud that is set up for its makers' own testing can also take a Claude subscription token as the workspace's model key. You make the token on your own computer with the command `claude setup-token`, and an Owner pastes it on the **Model and spending** tab, in the same field as an API key. The tab says which of the two kinds it keeps. Every agent of the workspace then answers everyone on that one subscription, so spending is not counted and the spending limit does not apply. If Anthropic refuses the token, because it has expired or was withdrawn, the chat says so, and an Owner pastes a new one. A copy of Catervas that does not offer this refuses a token and asks for an API key.

## In the cloud: signing out, and what only an Owner can do

In Catervas in the cloud, **Sign out** is at the bottom of the sidebar, above the choice of light or dark. It ends your sign-in to Catervas on this browser. Your agents carry on, and you sign in again with a new code sent to your email address.

Catervas in the cloud provides no AI model. An agent there thinks with its workspace's own model key or with your own sign-in, as described above, and the first screen says so before you make your first agent.

A workspace in the cloud has Owners and Members. A Member can talk to the agents, hand the workspace's goal to its agent, and work on pages, the board and the whiteboards. Only an Owner can open an agent's terminal, write or change the workspace's goal, or change the board's settings. Where a Member would find one of these, Catervas shows a sentence saying that only an Owner can, in place of the button.

Every workspace has at least one Owner and can have several. Catervas does not let the last Owner leave, be removed or be made a Member, so you make someone else an Owner first. A person sees only the workspaces they made and the ones they were added to. Adding someone to one workspace shows them that workspace and nothing else.

An Owner adds someone on the workspace's **Members** tab by their email address. The person is in the workspace from the first time they sign in with that address. If they have not signed in within seven days, the invitation ends, and the Members tab says so. Signing in after that does not let them in, so add the address again to give them seven more days. The day each invitation ends is written under its address.

## If an agent says it is not signed in

If you send a message to an agent whose program is not signed in yet, a red banner says that it is not signed in yet and cannot answer. Press **Sign it in** on the banner. It opens that agent's own settings on the **Agent program** section, where the ways to sign in are. These are not the Settings at the foot of the sidebar, which belong to Catervas as a whole and have no sign-in for an agent. You can also reach an agent's settings from the "…" menu beside its name. Sign the agent in, then send your message again.

Hermes is signed in through its own setup. In the agent's settings, under **Agent program**, press **Configure Hermes provider**. The setup opens in the page: pick a provider and a model with the arrow keys and Enter, and give the key or sign-in it asks for. When the setup ends, Catervas starts the agent again by itself. A Hermes agent that has not been set up answers only "Internal error"; Catervas then says that it has most likely not been set up and offers a button to its settings.
