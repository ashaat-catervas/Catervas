# Slack

Each agent can have a Slack app of its own, so you can talk to it from Slack. Unlike Discord, where one bot serves every agent, Slack is set up agent by agent: one agent's app can be in one Slack workspace and another agent's in a different one.

## Connecting an agent to Slack

1. Open the agent, then **Settings**, then **Access**, and find the **Slack** card.
2. Press **Make the Slack app**. Slack opens its own page with the app already described. Choose your Slack workspace, press Next, then Create.
3. In the new app, open **Basic Information**, find **App-Level Tokens** and press Generate. Give it any name, add the scope `connections:write`, and copy the token. It begins with `xapp-`.
4. Open **Install App**, install it to your Slack workspace, and copy the **Bot User OAuth Token**. It begins with `xoxb-`.
5. Paste both tokens into the Slack card and press **Connect**. Catervas keeps them encrypted on your computer.
6. Catervas shows a six-digit code. In Slack, open a direct message with the agent's bot and send it that code. The card notices by itself and shows who the agent now listens to.

## Who the agent listens to

Only the person who sent the pairing code. Anyone else who writes to the bot gets no answer, and their presses on approval buttons do nothing. To change who it listens to, disconnect and connect again.

## Talking to the agent in Slack

Write to the bot in your direct message with it. That goes into the same conversation the dashboard shows. When the agent needs permission, the question arrives with buttons.

The bot also understands these commands. They begin with `!`, because Slack keeps `/` for itself.

| Command | What it does |
| --- | --- |
| `!status` | Says what the agent is doing |
| `!start`, `!stop`, `!restart` | Start, stop or restart the agent |
| `!new` | Begins a new conversation |
| `!cancel` | Stops the reply being written |
| `!help` | Lists these commands |

## Sending and getting files in Slack

You can attach files to a message in your direct message with the bot. They reach the agent just as files attached in the dashboard do: the same kinds are accepted, up to 20 MB each and 10 to a message, and a file that is refused gets the same short sentence, naming the file, in reply. When an agent in a workspace gives you a file, the bot posts it in the direct message as an ordinary file, with the agent's line about it as the text.

A Slack app made before Catervas could carry files lacks two permissions it needs for this: reading files and writing files. Until it is approved again, files you send in Slack are not passed on, and a file the agent gives you is replaced by a message saying to download it in Catervas. The Slack card in the agent's settings says so, and how to fix it:

1. Open your app at [api.slack.com/apps](https://api.slack.com/apps) and go to **OAuth & Permissions**.
2. Under **Bot Token Scopes**, add `files:read` and `files:write`.
3. Press **Reinstall to Workspace** in the banner at the top of the page, and allow it.
4. Press **Check again** on the Slack card.

## What the Slack app can see

Only the direct messages people send to its bot, and the files attached to them. It cannot read channels or anything else in your Slack workspace.

## Disconnecting

Press **Disconnect Slack…** on the card and confirm. Catervas closes the connection and forgets both tokens and the person it listened to. Deleting the agent does the same.
