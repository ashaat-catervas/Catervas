# Troubleshooting

Start with:

```bash
catervas doctor
```

It lists what it checked, marks anything that needs fixing, and says what the consequence is in plain words. While Catervas is running, the same check is in the dashboard: open **Settings** at the foot of the sidebar and choose **Setup check**.

## When something you asked for fails

Catervas says so in a notice at the top of the page, or at the top of an agent's Settings when those are open. The notice stays until you press the **×** at its end, or until you try the same thing again and it works. Nothing else takes it away, so a notice you see is always about something that has not been put right yet.

## Common problems

### "Catervas is not running"

Start it with `catervas start`. If it still will not start, `catervas doctor` shows the reason.

### "Node.js 22 or newer is needed"

Install a current Node.js release, then run the command again.

### "Lost the connection to Catervas, trying again…"

This line appears at the top of the dashboard when it can no longer reach Catervas, for example because Catervas was stopped or the computer went to sleep. What the page shows may be out of date while the line is there. Agents that were running keep running. Start Catervas again with `catervas start`: the dashboard tries again every few seconds, and when it gets through the line goes and everything on the page is brought up to date by itself. You do not need to reload.

### "Part of the dashboard could not be loaded"

The dashboard opened, but one of its lists could not be read, so that list may be empty. Press **Try again** on the line.

### I lost the dashboard link

Run `catervas open`. The dashboard only opens from Catervas's own link, because the link carries the secret that lets your browser in.

### The dashboard asks for its link again after an update

Since 27 November 2026 the browser keeps a sign-in of its own rather than Catervas's secret, so a browser signed in before then is asked once to open Catervas's link again. Run `catervas open`.

### An agent program is missing from the list

Catervas only shows agent programs it found on your computer. Check that the program is installed and works in a terminal, then run `catervas doctor`.

### An agent says it is not signed in

Open the agent's Settings and sign it in. Signing in to the program on your own computer does not sign in an agent, because each agent keeps its own sign-in. See [Signing an agent in](/guide/signing-in).

The message you sent is put back in the message box, so once the agent is signed in you can send it again without typing it.

### "This conversation was cut off, because the program behind it stopped"

The agent program behind one conversation stopped while the agent itself kept running. This can happen when the computer runs short of memory or of room for new programs. Catervas noticed when you next wrote in the conversation. It picked the conversation up again from the agent program's own record, and sent your message again, so you do not have to do anything. Whatever the agent was in the middle of when its program stopped was lost, so ask again if it is still needed. If the line says the conversation could not be picked up again, start a new conversation.

### The container choice is switched off

Docker is not installed or not running. Start Docker, then make the agent again.

### "Docker has no addresses left for a new network"

Each agent in a container gets a network of its own. Docker's usual address ranges hold about 30 networks, so after that Catervas gives each new agent a small block of addresses from the range 10.213.0.0/16, which holds about a thousand more. You see this message only when those are used up too, or when another network on your computer already covers that range. Stop agents in containers you do not need, or remove networks no program uses with `docker network prune`, then start the agent again.

### Two agents clash over the same network port

Agents running on your computer share its network, so two that each start a server on port 3000 will collide. Each agent is given its own block of ports, but a program that insists on a fixed port ignores it. Running one of the agents in a container gives it a network of its own.

### Catervas shows steps instead of signing in

catervas.com is not ready to sign you in to that service yet, so Catervas offers the steps for a free app of your own. Follow them once; see [Signing in to Microsoft, Google, Slack and GitHub](/guide/own-apps).

### "Catervas could not reach catervas.com to renew this sign-in"

catervas.com, which renews sign-ins made through it, could not be reached for a moment. The sign-in is kept, and Catervas tries again the next time it needs it. If it lasts, check this computer's internet connection.

### "catervas.com did not renew this sign-in: …"

catervas.com answered, but did not renew the sign-in, and says why after the colon. Microsoft or Google may not have answered it, or this copy of Catervas may have renewed its sign-ins more often today than catervas.com allows one copy. The sign-in is kept, and Catervas tries again the next time it needs it.

### "Catervas has made … calls to … with this sign-in in the last 24 hours"

Catervas limits how often it calls each service, so that one agent cannot use up what the service allows. The message says when Catervas can call again. See [How often Catervas calls each service](/guide/own-apps#how-often-catervas-calls-each-service).

### "Catervas has started … GitHub sign-ins"

GitHub allows Catervas's app only a few sign-ins an hour for everyone together, so each copy of Catervas starts at most 3 an hour and 5 a day. Wait until the time the message gives, or use an app of your own with GitHub under **Settings › Your own apps**.

### "That does not look like a … Client ID"

The value pasted is not the app's ID, or a part of it is missing. Copy it again from the service's page: Microsoft calls it **Application (client) ID**, and Google, Slack and GitHub call it **Client ID**.

### "GitHub refused, because Device Flow is not switched on for your app"

Open your app on GitHub (**Settings**, **Developer settings**, **OAuth Apps**), tick **Enable Device Flow**, and press **Update application**. Then press **Connect GitHub** again.

### "GitHub no longer accepts this account's sign-in"

GitHub stopped accepting the sign-in Catervas saved for that account, so Catervas cannot list its repositories or let its agents push. Press **Sign in again** next to the account's name, on the agent's page or the workspace's, and confirm the code on GitHub. The account, and every agent and workspace that uses it, stay as they were.

If this comes back every few hours, GitHub is ending your app's sign-ins after eight hours, and Catervas does not renew them yet. For an OAuth app, open it on GitHub, untick **Expire user access tokens** and press **Update application**. For a GitHub App, open its settings, go to **Optional features**, and opt out of **User-to-server token expiration**. Then sign in again.

## Still stuck?

[Open an issue on GitHub](https://github.com/ashaat-catervas/Catervas/issues) with what you did, what you expected, and what `catervas doctor` printed. Remove any keys or links from what you paste.
