# Discord

Discord is an optional way to message your agents when you are away from the computer. It adds to the dashboard and does not replace it. Catervas connects out to Discord, so nothing on your computer has to be opened to the internet.

## Setting it up

Open the **Discord** page in the dashboard, then:

1. Create a bot of your own in the [Discord developer portal](https://discord.com/developers/applications) and copy its token.
2. On the bot's page in the portal, switch off **Public Bot**, so nobody else can invite it into their own server.
3. Paste the token into Catervas, and invite the bot to a Discord server that you own.

Catervas gives each agent a private channel in that server.

## Who the bot listens to

The bot obeys only the owner of the server. Catervas also ignores any other server the bot is invited to, until you disconnect the bot in the dashboard.

## Sending and getting files in Discord

You can attach files to a message in an agent's channel. They reach the agent just as files attached in the dashboard do: the same kinds are accepted, up to 20 MB each and 10 to a message, and a file that is refused gets the same short sentence, naming the file, in reply. When an agent in a workspace gives you a file, the bot posts it in the agent's channel as an ordinary file, with the agent's line about it as the text.

Posting a file needs the bot to be allowed to attach files. A bot invited with Catervas's link has that permission. If yours does not, the agent's file is replaced by a message saying to download it in Catervas, and you can give the bot the **Attach Files** permission in your server's settings.
