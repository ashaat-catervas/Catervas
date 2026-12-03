import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  Client,
  Events,
  GatewayIntentBits,
  MessageFlags,
  PermissionFlagsBits,
  type Guild,
  type TextChannel,
} from "discord.js";
import type { IncomingFile } from "./bridge-files.js";
import {
  COMMANDS,
  type DiscordServer,
  type Outgoing,
  type Surface,
  type SurfaceHandlers,
} from "./discord-bridge.js";

/** The group in the server's channel list that holds the agents' channels. */
const CATEGORY = "Catervas";
const SIGN_IN_TIMEOUT_MS = 30_000;
/**
 * What the bot is allowed to do in a server it is invited to: see channels,
 * create channels, send messages, attach files and read earlier messages.
 * Nothing else.
 */
const INVITE_PERMISSIONS =
  PermissionFlagsBits.ViewChannel |
  PermissionFlagsBits.ManageChannels |
  PermissionFlagsBits.SendMessages |
  PermissionFlagsBits.AttachFiles |
  PermissionFlagsBits.ReadMessageHistory;

/** Say why Discord refused, in words the owner can act on. */
function explain(error: Error): Error {
  const text = error.message;
  if (/invalid token|TokenInvalid/i.test(text)) {
    return new Error(
      "Discord did not accept that token. Copy it again from the Bot page of your application.",
    );
  }
  if (/disallowed intents/i.test(text)) {
    return new Error(
      "Discord refused the connection because the bot is not allowed to read messages. Switch on “Message Content Intent” on the Bot page of your application, then connect again.",
    );
  }
  return new Error(`Discord could not be reached: ${text}`);
}

function components(message: Outgoing) {
  if (!message.buttons || message.buttons.length === 0) return [];
  const row = new ActionRowBuilder<ButtonBuilder>();
  for (const button of message.buttons) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(button.id)
        .setLabel(button.label)
        .setStyle(button.tone === "allow" ? ButtonStyle.Success : ButtonStyle.Secondary),
    );
  }
  return [row];
}

/** The real Discord, reached with the owner's own bot. */
export function discordSurface(token: string, handlers: SurfaceHandlers): Surface {
  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
    ],
    // What an agent writes must never notify people, even if it names them.
    allowedMentions: { parse: [] },
  });
  let guild: Guild | null = null;
  let started = false;

  const describe = (server: Guild): DiscordServer => ({
    id: server.id,
    name: server.name,
    ownerId: server.ownerId,
  });

  /** Every server the bot is in. Catervas decides which one to work in. */
  const allServers = () => [...client.guilds.cache.values()].map(describe);
  const report = () => {
    if (started) handlers.servers(allServers());
  };

  async function textChannel(channelId: string): Promise<TextChannel> {
    const channel = await client.channels.fetch(channelId);
    if (!channel || channel.type !== ChannelType.GuildText) {
      throw new Error("The channel is no longer there.");
    }
    return channel;
  }

  // A server that is invited to, left, or changed (its owner or name) is reported
  // as the whole list again; the bridge decides what it means.
  client.on(Events.GuildCreate, report);
  client.on(Events.GuildDelete, report);
  client.on(Events.GuildUpdate, report);

  client.on(Events.MessageCreate, async (message) => {
    if (message.author.bot || !guild || message.guildId !== guild.id) return;
    try {
      // Discord keeps an attachment at an address anyone holding the link can read for a while.
      const files: IncomingFile[] = [...message.attachments.values()].map((attachment) => ({
        name: attachment.name,
        bytes: attachment.size,
        download: async () => {
          const response = await fetch(attachment.url);
          if (!response.ok) throw new Error(`Discord answered ${response.status}.`);
          return new Uint8Array(await response.arrayBuffer());
        },
      }));
      const answer = await handlers.message({
        channelId: message.channelId,
        authorId: message.author.id,
        text: message.content,
        files,
      });
      if (answer) await message.reply({ content: answer });
    } catch {
      // A message that cannot be answered is left alone.
    }
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    if (!guild || interaction.guildId !== guild.id) return;
    try {
      if (interaction.isButton()) {
        await interaction.deferUpdate();
        const problem = await handlers.button({
          channelId: interaction.channelId,
          authorId: interaction.user.id,
          buttonId: interaction.customId,
        });
        if (problem) await interaction.followUp({ content: problem, flags: MessageFlags.Ephemeral });
      } else if (interaction.isChatInputCommand()) {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const answer = await handlers.command({
          channelId: interaction.channelId,
          authorId: interaction.user.id,
          name: interaction.commandName,
        });
        await interaction.editReply({ content: answer });
      }
    } catch {
      // Discord gives only a few seconds to answer; a late answer is dropped.
    }
  });

  return {
    async start() {
      const ready = new Promise<void>((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error("Discord did not answer in time.")),
          SIGN_IN_TIMEOUT_MS,
        );
        client.once(Events.ClientReady, () => {
          clearTimeout(timer);
          resolve();
        });
      });
      // A failed sign-in is reported once, by the line below.
      ready.catch(() => undefined);
      try {
        await client.login(token);
        await ready;
      } catch (error) {
        await client.destroy().catch(() => undefined);
        throw explain(error as Error);
      }
      started = true;
      const applicationId = client.application?.id ?? client.user!.id;
      return {
        botName: client.user!.username,
        inviteUrl: `https://discord.com/oauth2/authorize?client_id=${applicationId}&scope=bot+applications.commands&permissions=${INVITE_PERMISSIONS}`,
        servers: allServers(),
      };
    },

    async choose(serverId) {
      guild = serverId === null ? null : (client.guilds.cache.get(serverId) ?? null);
      if (guild) await guild.commands.set(COMMANDS).catch(() => undefined);
    },

    async stop() {
      await client.destroy();
    },

    async ensureChannel(name, existingId) {
      if (!guild) throw new Error("The bot is not in a server.");
      if (existingId !== null) {
        const existing = await guild.channels.fetch(existingId).catch(() => null);
        if (existing && existing.type === ChannelType.GuildText) return existing.id;
      }
      await guild.channels.fetch();
      let category = guild.channels.cache.find(
        (channel) => channel.type === ChannelType.GuildCategory && channel.name === CATEGORY,
      );
      // The agents' channels are private: only the server's owner and the bot
      // see them, because what an agent writes may not be meant for others.
      category ??= await guild.channels.create({
        name: CATEGORY,
        type: ChannelType.GuildCategory,
        permissionOverwrites: [
          { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
          {
            id: client.user!.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.AttachFiles,
              PermissionFlagsBits.ReadMessageHistory,
            ],
          },
        ],
      });
      const created = await guild.channels.create({
        name,
        type: ChannelType.GuildText,
        parent: category.id,
        topic: "An agent run by Catervas. Write here to talk to it.",
      });
      return created.id;
    },

    async renameChannel(channelId, name) {
      await (await textChannel(channelId)).setName(name);
    },

    async send(channelId, message) {
      const sent = await (await textChannel(channelId)).send({
        content: message.content,
        components: components(message),
      });
      return sent.id;
    },

    async upload(channelId, file) {
      try {
        await (await textChannel(channelId)).send({
          ...(file.note ? { content: file.note } : {}),
          files: [{ attachment: Buffer.from(file.bytes), name: file.name }],
        });
        return null;
      } catch (error) {
        // Discord's code for a permission the bot lacks in this channel.
        if ((error as { code?: number }).code === 50013) {
          return "The bot is not allowed to attach files in this channel. Give it the Attach Files permission in your Discord server's settings.";
        }
        throw error;
      }
    },

    async edit(channelId, messageId, message) {
      await (await textChannel(channelId)).messages.edit(messageId, {
        content: message.content,
        components: components(message),
      });
    },
  };
}
