import { createHash } from "node:crypto";
import { catervasOpening, questionsInWords, readAttachmentNote, withoutWorkspaceNote, type PermissionOption, type StoredEvent } from "@catervas/core";
import { givenFile, givenInstead, takeIncoming, type GivenEvent, type IncomingFile, type OutgoingFile } from "./bridge-files.js";
import { deliver, deliveryNote, WaitingMessages, type Delivery } from "./bridge-steer.js";
import { MESSAGE_LIMIT, channelName, oneLine, quoteMessage, shorten, splitMessage } from "./discord-format.js";
import { CatervasError } from "./errors.js";
import type { AgentManager, AgentView } from "./manager.js";
import type { Store } from "./store.js";
import type { Secrets } from "./vault.js";

/** One message as Catervas wants it shown in Discord. */
export interface Outgoing {
  content: string;
  buttons?: { id: string; label: string; tone: "allow" | "reject" }[];
}

/** A Discord server the bot is in. In the one Catervas works in, only its owner is obeyed. */
export interface DiscordServer {
  id: string;
  name: string;
  ownerId: string;
}

/** What Discord tells Catervas about. Each returns the text to answer with, if any. */
export interface SurfaceHandlers {
  /** The servers the bot is in have changed: it was invited somewhere, removed, or a server changed owner or name. */
  servers(servers: DiscordServer[]): void;
  /** A message typed in a channel, with the files attached to it. */
  message(input: { channelId: string; authorId: string; text: string; files: IncomingFile[] }): Promise<string | null>;
  button(input: { channelId: string; authorId: string; buttonId: string }): Promise<string | null>;
  command(input: { channelId: string; authorId: string; name: string }): Promise<string>;
}

/**
 * Everything Catervas needs from Discord, and nothing more. The real one talks to
 * Discord; tests use a stand-in.
 */
export interface Surface {
  /** Sign the bot in. Fails with a reason fit to show when Discord refuses. */
  start(): Promise<{ botName: string; inviteUrl: string; servers: DiscordServer[] }>;
  stop(): Promise<void>;
  /**
   * Work in this server and ignore every other one, or in none. Messages,
   * buttons and commands from other servers are never passed on.
   */
  choose(serverId: string | null): Promise<void>;
  /** Make sure an agent's channel exists, creating it if needed, and return its id. */
  ensureChannel(name: string, existingId: string | null): Promise<string>;
  renameChannel(channelId: string, name: string): Promise<void>;
  /** Post a message and return its id. */
  send(channelId: string, message: Outgoing): Promise<string>;
  edit(channelId: string, messageId: string, message: Outgoing): Promise<void>;
  /** Post a file with its note as the text. Null once posted, or a sentence saying why it cannot be. */
  upload(channelId: string, file: OutgoingFile): Promise<string | null>;
}

export type SurfaceFactory = (token: string, handlers: SurfaceHandlers) => Surface;

export interface DiscordStatus {
  /** "waiting" means the bot is signed in but has not been invited to a server yet. */
  state: "off" | "connecting" | "waiting" | "on";
  botName: string | null;
  serverName: string | null;
  /** The link that invites the bot into a server. */
  inviteUrl: string | null;
  /** The last thing that went wrong, in words fit to show. */
  problem: string | null;
}

/** The commands the bot offers in Discord. */
export const COMMANDS: { name: string; description: string }[] = [
  { name: "agents", description: "List your agents and what each is doing" },
  { name: "status", description: "Show what this channel's agent is doing" },
  { name: "start", description: "Start this channel's agent" },
  { name: "stop", description: "Stop this channel's agent" },
  { name: "restart", description: "Restart this channel's agent" },
  { name: "new", description: "Begin a new conversation with this channel's agent" },
  { name: "cancel", description: "Stop the reply this channel's agent is writing" },
];

const TOKEN_KEY = "discord/token";
/** The server Catervas works in. It is the first one the bot was in, and it is kept until the owner disconnects. */
const SERVER_KEY = "discord/server";
/** The note that ends a text that was cut short to fit in a message. */
const SHORTENED_TOOL = "… (shortened; the full text is in the dashboard)";
/** How often a reply that is still being written is updated in Discord. */
const EDIT_INTERVAL_MS = 1500;
/** How long a line about a tool call waits, in case a question about the same call follows. */
const TOOL_LINE_DELAY_MS = 700;
/** An approval that is answered by itself within this time is never shown. */
const APPROVAL_DELAY_MS = 400;

/** One Discord message that is being written. */
interface Draft {
  messageId: string | null;
  text: string;
  /** What Discord currently shows for it. */
  shown: string;
}

/** What Catervas keeps about one agent's channel while Discord is connected. */
interface Channel {
  agentId: string;
  name: string;
  channelId: string;
  /** The conversation this channel is following. */
  sessionId: string | null;
  draft: Draft;
  timer: NodeJS.Timeout | null;
  /** Writes to the channel happen one after another, in the order they were asked for. */
  queue: Promise<void>;
  /**
   * Tool calls in progress: the latest name of each, whether the channel has
   * already been told about it, and a line that is waiting to be written.
   */
  tools: Map<string, { name: string; written: boolean; timer: NodeJS.Timeout | null }>;
  approvals: Map<string, { messageId: string; tool: string; options: PermissionOption[] }>;
  approvalTimers: Map<string, NodeJS.Timeout>;
  /** Messages typed in Discord, which must not be shown there a second time. */
  typedHere: string[];
  /** Messages from Discord are handled one at a time, in the order they came. */
  inbox: Promise<unknown>;
  /** Messages typed while the agent worked, which its program could not take then: they go when the reply ends. */
  waiting: WaitingMessages;
}

/** What is said back in answer to Discord must fit in one message too. */
function fitReply<T extends string | null>(text: T): T {
  return (text === null ? text : shorten(text, "… (shortened; see the dashboard for the rest)")) as T;
}

const emptyDraft = (): Draft => ({ messageId: null, text: "", shown: "" });

/** A button's id. It can be worked out again after a restart, so old buttons keep working. */
function buttonId(agentId: string, permissionId: string, index: number): string {
  const digest = createHash("sha256").update(`${agentId}\n${permissionId}`).digest("hex");
  return `catervas:${digest.slice(0, 24)}:${index}`;
}

const STATE_WORDS: Record<AgentView["state"], string> = {
  provisioning: "being set up",
  stopped: "stopped",
  starting: "starting",
  running: "running",
  stopping: "stopping",
  error: "stopped by an error",
};

function describe(agent: AgentView): string {
  if (agent.state !== "running") return STATE_WORDS[agent.state];
  if (agent.activity === "awaiting-approval") return "waiting for your approval";
  if (agent.activity === "busy") return agent.waitingForResult ? "working: waiting for a result" : "working";
  return "running, with nothing to do";
}

/**
 * Carries conversations between Discord and agents. Each agent gets its own
 * channel in the owner's Discord server: what is typed there goes to the agent,
 * and what the agent says, does and asks comes back.
 */
export class DiscordLink {
  private surface: Surface | null = null;
  private server: DiscordServer | null = null;
  private current: DiscordStatus = {
    state: "off",
    botName: null,
    serverName: null,
    inviteUrl: null,
    problem: null,
  };
  private readonly channels = new Map<string, Channel>();
  /** Setting up one agent's channel never overlaps with setting it up again. */
  private readonly syncing = new Map<string, Promise<void>>();
  /** Channels are made one at a time across all agents, so that the shared group is made only once. */
  private channelWork: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly manager: AgentManager,
    private readonly store: Store,
    private readonly vault: Secrets,
    private readonly factory: SurfaceFactory,
  ) {
    manager.on("event", (agentId, stored) => this.onEvent(agentId, stored));
    manager.on("agent", (agent) => {
      if (this.server) void this.sync(agent);
    });
    manager.on("removed", (agentId) => this.forget(agentId));
  }

  status(): DiscordStatus {
    return { ...this.current };
  }

  /** Reconnect with the bot that was connected before the daemon stopped, if there was one. */
  boot(): void {
    const token = this.vault.get(TOKEN_KEY);
    if (token === undefined) return;
    this.open(token).catch((error: Error) => {
      this.current = { ...this.current, state: "off", problem: error.message };
    });
  }

  /** Connect the owner's bot. The token is kept only once Discord has accepted it. */
  async connect(token: string): Promise<DiscordStatus> {
    await this.close();
    // A different bot is a fresh start: the server the old one was in is forgotten.
    if (this.vault.get(TOKEN_KEY) !== token.trim()) this.vault.removePrefix(SERVER_KEY);
    try {
      await this.open(token.trim());
    } catch (error) {
      await this.close();
      throw new CatervasError(400, (error as Error).message);
    }
    this.vault.set(TOKEN_KEY, token.trim());
    return this.status();
  }

  async disconnect(): Promise<DiscordStatus> {
    await this.close();
    this.vault.removePrefix(TOKEN_KEY);
    this.vault.removePrefix(SERVER_KEY);
    return this.status();
  }

  /** Stop talking to Discord. The bot stays remembered. */
  async close(): Promise<void> {
    const surface = this.surface;
    this.surface = null;
    this.leave();
    this.current = { state: "off", botName: null, serverName: null, inviteUrl: null, problem: null };
    await surface?.stop().catch(() => undefined);
  }

  private async open(token: string): Promise<void> {
    this.current = { ...this.current, state: "connecting", problem: null };
    const handlers: SurfaceHandlers = {
      servers: (servers) => {
        if (this.surface === surface) this.enter(this.chooseServer(servers));
      },
      message: async (input) => fitReply(await this.onMessage(input)),
      button: async (input) => fitReply(await this.onButton(input)),
      command: async (input) => fitReply(await this.onCommand(input)),
    };
    const surface = this.factory(token, handlers);
    this.surface = surface;
    const started = await surface.start();
    if (this.surface !== surface) return;
    this.current = {
      state: "waiting",
      botName: started.botName,
      serverName: null,
      inviteUrl: started.inviteUrl,
      problem: null,
    };
    this.enter(this.chooseServer(started.servers));
  }

  /**
   * The one server Catervas works in. The first server the bot is in is remembered
   * and kept; a server the bot is invited to later, or that comes first after a
   * restart, is ignored, because a stranger could invite the bot to their own
   * server and become the person Catervas obeys. The choice is forgotten only when
   * the owner disconnects the bot in the dashboard.
   */
  private chooseServer(servers: DiscordServer[]): DiscordServer | null {
    const remembered = this.vault.get(SERVER_KEY);
    if (remembered !== undefined) return servers.find((each) => each.id === remembered) ?? null;
    const first = servers[0];
    if (!first) return null;
    this.vault.set(SERVER_KEY, first.id);
    return first;
  }

  /** Begin, or stop, working in a server. */
  private enter(server: DiscordServer | null): void {
    if (server && this.server && server.id === this.server.id) {
      // The same server, which may have changed owner or name. Whoever owns it now is obeyed.
      this.server = server;
      this.current = { ...this.current, serverName: server.name };
      return;
    }
    if (!server && !this.server) return;
    const surface = this.surface;
    this.leave();
    this.server = server;
    this.current = {
      ...this.current,
      state: server ? "on" : "waiting",
      serverName: server?.name ?? null,
      problem: null,
    };
    if (!surface) return;
    surface
      .choose(server?.id ?? null)
      .then(() => {
        if (this.surface !== surface || this.server?.id !== server?.id) return;
        for (const agent of this.manager.list()) void this.sync(agent);
      })
      .catch((error: Error) => this.problem(`Discord could not be set up: ${error.message}`));
  }

  private leave(): void {
    for (const channel of this.channels.values()) {
      if (channel.timer) clearTimeout(channel.timer);
      for (const timer of channel.approvalTimers.values()) clearTimeout(timer);
      for (const tool of channel.tools.values()) if (tool.timer) clearTimeout(tool.timer);
    }
    this.channels.clear();
    this.server = null;
  }

  private forget(agentId: string): void {
    const channel = this.channels.get(agentId);
    if (channel) {
      if (channel.timer) clearTimeout(channel.timer);
      for (const timer of channel.approvalTimers.values()) clearTimeout(timer);
      for (const tool of channel.tools.values()) if (tool.timer) clearTimeout(tool.timer);
      this.post(channel, { content: `-# ${channel.name} was deleted in Catervas. This channel is no longer connected to anything.` });
      this.channels.delete(agentId);
    }
    this.store.deleteDiscordChannel(agentId);
  }

  /** Make sure an agent has its channel, under its current name. */
  private sync(agent: AgentView): Promise<void> {
    const previous = this.syncing.get(agent.id) ?? Promise.resolve();
    const next = previous.then(async () => {
      const surface = this.surface;
      if (!surface || !this.server) return;
      const wanted = channelName(agent.name);
      const known = this.channels.get(agent.id);
      try {
        if (known) {
          if (known.name !== agent.name) {
            known.name = agent.name;
            await surface.renameChannel(known.channelId, wanted);
          }
          return;
        }
        const saved = this.store.discordChannels().get(agent.id) ?? null;
        const channelId = await this.oneChannelAtATime(() => surface.ensureChannel(wanted, saved));
        // The agent may have been deleted, or Discord disconnected, in the meantime.
        if (this.surface !== surface || !this.manager.list().some((each) => each.id === agent.id)) {
          return;
        }
        if (channelId !== saved) this.store.setDiscordChannel(agent.id, channelId);
        const channel: Channel = {
          agentId: agent.id,
          name: agent.name,
          channelId,
          sessionId: null,
          draft: emptyDraft(),
          timer: null,
          queue: Promise.resolve(),
          tools: new Map(),
          approvals: new Map(),
          approvalTimers: new Map(),
          typedHere: [],
          inbox: Promise.resolve(),
          waiting: new WaitingMessages(),
        };
        this.channels.set(agent.id, channel);
        if (saved === null) {
          this.post(channel, {
            content: `This channel belongs to **${agent.name}**. What you write here goes to that agent, and its replies come back here.`,
          });
        }
        // Questions that were already waiting are asked again here.
        for (const permission of agent.pendingPermissions) {
          this.askApproval(channel, permission.id, permission.tool, permission.options);
        }
      } catch (error) {
        this.problem(`The channel for ${agent.name} could not be set up: ${(error as Error).message}`);
      }
    });
    this.syncing.set(agent.id, next);
    return next;
  }

  private oneChannelAtATime<T>(work: () => Promise<T>): Promise<T> {
    const result = this.channelWork.then(work);
    this.channelWork = result.catch(() => undefined);
    return result;
  }

  private problem(text: string): void {
    this.current = { ...this.current, problem: text };
  }

  // ---- from agents to Discord -------------------------------------------

  private onEvent(agentId: string, stored: StoredEvent): void {
    const channel = this.channels.get(agentId);
    if (!channel) return;
    const { event, sessionId } = stored;

    // The messages that waited for the end of this reply go now, after the events of the reply itself.
    if (event.type === "turn.end" && channel.waiting.waitsFor(sessionId)) setTimeout(() => this.sendWaiting(channel), 0);

    // A question from the agent is shown whichever conversation it comes from,
    // because the agent cannot go on until it is answered.
    if (event.type === "permission.request") {
      // The question itself says what the call is, so no separate line is written for it.
      const tool = event.toolCallId === undefined ? undefined : channel.tools.get(event.toolCallId);
      if (tool) {
        if (tool.timer) clearTimeout(tool.timer);
        tool.timer = null;
        tool.written = true;
      }
      const timer = setTimeout(() => {
        channel.approvalTimers.delete(event.id);
        this.askApproval(channel, event.id, event.tool, event.options);
      }, APPROVAL_DELAY_MS);
      channel.approvalTimers.set(event.id, timer);
      return;
    }
    if (event.type === "permission.resolved") {
      const timer = channel.approvalTimers.get(event.id);
      if (timer) {
        clearTimeout(timer);
        channel.approvalTimers.delete(event.id);
        return;
      }
      this.enqueue(channel, async (surface) => {
        const asked = channel.approvals.get(event.id);
        if (!asked) return;
        channel.approvals.delete(event.id);
        const chosen = asked.options.find((option) => option.id === event.choice);
        await surface.edit(channel.channelId, asked.messageId, {
          content: `**${shorten(channel.name, "…", 200)} asked to use:** ${asked.tool}\n-# ${chosen ? `Answered: ${chosen.label}` : "No longer waiting for an answer."}`,
        });
      });
      return;
    }

    // The channel follows whichever conversation was written in last.
    if (event.type === "message.delta" && event.role === "user") {
      if (channel.sessionId !== sessionId) {
        this.finishDraft(channel);
        channel.sessionId = sessionId;
      }
      // A message that carried files reaches the agent with a note naming them under what was typed.
      const typed = channel.typedHere.indexOf(readAttachmentNote(event.text).body.trim());
      if (typed >= 0) {
        channel.typedHere.splice(typed, 1);
        return;
      }
      this.finishDraft(channel);
      // What Catervas told the agent, such as a card it was given, was not written by the person in the dashboard.
      // The note on what is going on in the workspace was for the agent, not part of the message.
      for (const content of quoteMessage(catervasOpening(event.text) ? "-# From Catervas:" : "-# Written in the dashboard:", withoutWorkspaceNote(event.text).body)) {
        this.post(channel, { content });
      }
      return;
    }
    if (sessionId !== null && sessionId !== channel.sessionId) return;

    switch (event.type) {
      case "message.delta":
        this.write(channel, event.text);
        break;
      case "tool.call":
        channel.tools.set(event.id, { name: event.name, written: false, timer: null });
        break;
      case "tool.update": {
        const tool = channel.tools.get(event.id) ?? { name: "a tool", written: false, timer: null };
        if (event.name !== undefined) tool.name = event.name;
        if (event.status === "running") {
          // A harness often names a call before it knows the details, so the
          // line waits for the settled name. It also waits a moment longer, in
          // case the agent is about to ask permission for this very call: the
          // question then says what the call is, and a line would repeat it.
          if (event.name !== undefined && !tool.written && tool.timer === null) {
            tool.timer = setTimeout(() => {
              tool.timer = null;
              tool.written = true;
              this.writeLine(channel, `-# Using: ${oneLine(tool.name)}`);
            }, TOOL_LINE_DELAY_MS);
          }
          channel.tools.set(event.id, tool);
          break;
        }
        if (tool.timer) clearTimeout(tool.timer);
        if (event.status === "failed") {
          this.writeLine(channel, `-# Did not succeed: ${oneLine(tool.name)}`);
        } else if (!tool.written) {
          this.writeLine(channel, `-# Used: ${oneLine(tool.name)}`);
        }
        channel.tools.delete(event.id);
        break;
      }
      case "error":
        this.writeLine(channel, `**Something went wrong:** ${event.message}`);
        this.flush(channel);
        break;
      case "question.asked":
        // Discord shows no card, so the questions are written out, to be answered in words.
        this.writeLine(channel, questionsInWords(event.questions, (words) => `**${words}**`));
        this.flush(channel);
        break;
      case "file.given":
        // The file goes after what the reply has said so far, as in the chat.
        this.finishDraft(channel);
        this.giveFile(channel, event);
        break;
      case "turn.end":
        if (event.reason === "cancelled") this.writeLine(channel, "-# Stopped.");
        if (event.reason === "limit") {
          this.writeLine(channel, "-# The reply ended because the harness reached its limit.");
        }
        // A line still waiting to be written belongs to this reply and must not turn up in the next.
        for (const tool of channel.tools.values()) if (tool.timer) clearTimeout(tool.timer);
        channel.tools.clear();
        this.finishDraft(channel);
        break;
      default:
        break;
    }
  }

  /** Post a file the agent gave, or say where to download it when Discord cannot take it. */
  private giveFile(channel: Channel, event: GivenEvent): void {
    this.enqueue(channel, async (surface) => {
      let why: string | null;
      try {
        why = await surface.upload(channel.channelId, await givenFile(this.manager, event));
      } catch (error) {
        why = `It could not be posted in Discord: ${(error as Error).message}`;
      }
      if (why !== null) await surface.send(channel.channelId, { content: shorten(givenInstead(channel.name, event, why), "…") });
    });
  }

  private askApproval(
    channel: Channel,
    permissionId: string,
    tool: string,
    options: PermissionOption[],
  ): void {
    this.finishDraft(channel);
    // A harness may name a whole shell command here. Discord refuses a message
    // that is too long, and the agent would wait for a question that never appears.
    tool = shorten(tool, SHORTENED_TOOL, 1200);
    this.enqueue(channel, async (surface) => {
      const messageId = await surface.send(channel.channelId, {
        content: `**${shorten(channel.name, "…", 200)} asks to use:** ${tool}`,
        buttons: options.slice(0, 5).map((option, index) => ({
          id: buttonId(channel.agentId, permissionId, index),
          label: option.label.slice(0, 80),
          tone: option.kind.startsWith("allow") ? "allow" : "reject",
        })),
      });
      channel.approvals.set(permissionId, { messageId, tool, options });
    });
  }

  private write(channel: Channel, text: string): void {
    channel.draft.text += text;
    if (channel.draft.text.length > MESSAGE_LIMIT) this.flush(channel);
    else if (!channel.timer) channel.timer = setTimeout(() => this.flush(channel), EDIT_INTERVAL_MS);
  }

  /** Add a line of its own to what is being written. */
  private writeLine(channel: Channel, line: string): void {
    const text = channel.draft.text;
    this.write(channel, `${text === "" || text.endsWith("\n") ? "" : "\n"}${line}\n`);
  }

  /** Bring Discord up to date with what has been written so far. */
  private flush(channel: Channel): void {
    if (channel.timer) clearTimeout(channel.timer);
    channel.timer = null;
    const draft = channel.draft;
    this.enqueue(channel, (surface) => this.show(surface, channel, draft));
  }

  /** Bring Discord up to date, and begin a new message for whatever is written next. */
  private finishDraft(channel: Channel): void {
    this.flush(channel);
    channel.draft = emptyDraft();
  }

  private async show(surface: Surface, channel: Channel, draft: Draft): Promise<void> {
    const text = draft.text;
    const pieces = splitMessage(text);
    for (const [index, piece] of pieces.entries()) {
      const last = index === pieces.length - 1;
      const content = piece.trimEnd();
      if (content !== "" && content !== draft.shown) {
        if (draft.messageId === null) {
          draft.messageId = await surface.send(channel.channelId, { content });
        } else {
          await surface.edit(channel.channelId, draft.messageId, { content });
        }
        draft.shown = content;
      }
      // A piece that is full is finished. The next piece starts a new message.
      if (!last) {
        draft.messageId = null;
        draft.shown = "";
      }
    }
    // Keep only the piece still being written, with anything added meanwhile.
    draft.text = pieces[pieces.length - 1]! + draft.text.slice(text.length);
  }

  private post(channel: Channel, message: Outgoing): void {
    this.enqueue(channel, async (surface) => {
      await surface.send(channel.channelId, message);
    });
  }

  private enqueue(channel: Channel, task: (surface: Surface) => Promise<void>): void {
    channel.queue = channel.queue.then(async () => {
      const surface = this.surface;
      if (!surface) return;
      try {
        await task(surface);
      } catch (error) {
        this.problem(`A message for ${channel.name} could not be shown in Discord: ${(error as Error).message}`);
      }
    });
  }

  // ---- from Discord to agents -------------------------------------------

  private channelOf(channelId: string): Channel | null {
    for (const channel of this.channels.values()) {
      if (channel.channelId === channelId) return channel;
    }
    return null;
  }

  private isOwner(authorId: string): boolean {
    return this.server !== null && authorId === this.server.ownerId;
  }

  /** The conversation a message typed in Discord goes to. */
  private async sessionFor(channel: Channel): Promise<string> {
    // A conversation from before a restart counts where the harness can pick it up again.
    const sessions = this.manager
      .sessions(channel.agentId)
      .filter((session) => session.live || session.resumable);
    const following = sessions.find((session) => session.id === channel.sessionId);
    if (following) return following.id;
    const newest = sessions.sort((a, b) => b.createdAt - a.createdAt)[0];
    return newest ? newest.id : (await this.manager.newSession(channel.agentId)).id;
  }

  private onMessage(input: {
    channelId: string;
    authorId: string;
    text: string;
    files: IncomingFile[];
  }): Promise<string | null> {
    // People other than the owner are not answered at all.
    if (!this.isOwner(input.authorId)) return Promise.resolve(null);
    const channel = this.channelOf(input.channelId);
    if (!channel || (input.text.trim() === "" && input.files.length === 0)) return Promise.resolve(null);
    // Two messages that arrive close together are handled one after the other.
    // Otherwise both could find no conversation and each begin a new one.
    const handled = channel.inbox.then(() => this.handleMessage(channel, input.text, input.files));
    channel.inbox = handled.catch(() => undefined);
    return handled;
  }

  private async handleMessage(channel: Channel, text: string, files: readonly IncomingFile[]): Promise<string | null> {
    const agent = this.manager.get(channel.agentId);
    if (agent.state !== "running") {
      return `${agent.name} is ${describe(agent)}. Use /start to start it, then write again.`;
    }
    // The files go through the same checks as in the chat; any refused is named in the answer.
    const { ids, refused } = await takeIncoming(this.manager, channel.agentId, files, "Discord");
    const refusals = refused.length === 0 ? null : refused.join("\n");
    if (text.trim() === "" && ids.length === 0) return refusals;
    const send = async (sessionId: string): Promise<Delivery> => {
      if (channel.sessionId !== sessionId) this.finishDraft(channel);
      channel.sessionId = sessionId;
      return this.deliverHere(channel, sessionId, text, ids);
    };
    let delivery: Delivery = "sent";
    try {
      const sessionId = await this.sessionFor(channel);
      try {
        delivery = await send(sessionId);
      } catch (error) {
        // A conversation from before a restart that could not be picked up
        // again after all: the message starts a new one instead of being lost.
        if (!(error instanceof CatervasError) || error.status !== 409) throw error;
        const open = this.manager.sessions(channel.agentId).find((each) => each.id === sessionId);
        if (open?.live) throw error;
        this.post(channel, {
          content: "-# The earlier conversation could not be picked up again, so this message begins a new one.",
        });
        delivery = await send((await this.manager.newSession(channel.agentId)).id);
      }
      const note = deliveryNote(delivery, agent.name);
      return [note === null ? null : `-# ${note}`, refusals].filter((line) => line !== null).join("\n") || null;
    } catch (error) {
      return (error as Error).message;
    }
  }

  /**
   * Hand a message from Discord to the agent: into its work while it is busy, where its program can take one, or
   * else kept until the reply ends. What was typed here is noted, so that it is not shown here a second time.
   */
  private async deliverHere(channel: Channel, sessionId: string, text: string, ids: readonly string[]): Promise<Delivery> {
    channel.typedHere.push(text.trim());
    let delivery: Delivery;
    try {
      delivery = await deliver(this.manager, channel.agentId, sessionId, text, ids);
    } catch (error) {
      channel.typedHere.splice(channel.typedHere.indexOf(text.trim()), 1);
      throw error;
    }
    if (delivery !== "waits") return delivery;
    channel.typedHere.splice(channel.typedHere.indexOf(text.trim()), 1);
    channel.waiting.add(sessionId, text, ids);
    // The reply may have ended while the message was on its way.
    if (!this.manager.busyIn(channel.agentId, sessionId)) setTimeout(() => this.sendWaiting(channel), 0);
    return "waits";
  }

  /** Send the messages that waited for the end of the agent's reply, as one, in the order they came. */
  private sendWaiting(channel: Channel): void {
    const handled = channel.inbox.then(async () => {
      if (this.channels.get(channel.agentId) !== channel) return;
      const taken = channel.waiting.take();
      if (!taken) return;
      try {
        await this.deliverHere(channel, taken.sessionId, taken.text, taken.uploads);
      } catch (error) {
        this.post(channel, { content: fitReply(`The waiting message did not reach ${channel.name}: ${(error as Error).message}`) });
      }
    });
    channel.inbox = handled.catch(() => undefined);
  }

  private async onButton(input: {
    channelId: string;
    authorId: string;
    buttonId: string;
  }): Promise<string | null> {
    if (!this.isOwner(input.authorId)) return "Only the owner of this server can answer an agent.";
    for (const agent of this.manager.list()) {
      for (const permission of agent.pendingPermissions) {
        const index = permission.options.findIndex(
          (_option, at) => buttonId(agent.id, permission.id, at) === input.buttonId,
        );
        if (index < 0) continue;
        try {
          await this.manager.resolvePermission(agent.id, permission.id, permission.options[index]!.id);
          return null;
        } catch (error) {
          return (error as Error).message;
        }
      }
    }
    return "That question is no longer waiting for an answer.";
  }

  private async onCommand(input: {
    channelId: string;
    authorId: string;
    name: string;
  }): Promise<string> {
    if (!this.isOwner(input.authorId)) return "Only the owner of this server can use Catervas here.";
    if (input.name === "agents") {
      const agents = this.manager.list();
      if (agents.length === 0) return "There are no agents yet. Create one in the Catervas dashboard.";
      const lines = agents.map((agent) => {
        const channel = this.channels.get(agent.id);
        return `**${oneLine(agent.name, 100)}** is ${describe(agent)}.${channel ? ` <#${channel.channelId}>` : ""}`;
      });
      // A long list is cut where it still fits, and says how many are left out.
      const shown: string[] = [];
      let length = 0;
      for (const line of lines) {
        const left = lines.length - shown.length - 1;
        const reserve = left > 0 ? 80 : 0;
        if (length + line.length + 1 + reserve > MESSAGE_LIMIT) break;
        shown.push(line);
        length += line.length + 1;
      }
      if (shown.length < lines.length) {
        shown.push(`…and ${lines.length - shown.length} more. The dashboard lists them all.`);
      }
      return shown.join("\n");
    }
    const channel = this.channelOf(input.channelId);
    if (!channel) return "Use this command in an agent's own channel.";
    const id = channel.agentId;
    try {
      switch (input.name) {
        case "status": {
          const agent = this.manager.get(id);
          const waiting = agent.pendingPermissions.length;
          return [
            `**${agent.name}** is ${describe(agent)}.`,
            waiting > 0 ? `It has ${waiting} ${waiting === 1 ? "question" : "questions"} waiting for you.` : "",
            agent.error ? `The last problem was: ${agent.error}` : "",
          ]
            .filter(Boolean)
            .join("\n");
        }
        case "start":
          return `${(await this.manager.start(id)).name} is running.`;
        case "stop":
          return `${(await this.manager.stop(id)).name} is stopped.`;
        case "restart":
          return `${(await this.manager.restart(id)).name} has been restarted.`;
        case "new": {
          const session = await this.manager.newSession(id);
          this.finishDraft(channel);
          channel.sessionId = session.id;
          return `A new conversation with ${channel.name} has begun. Your next message starts it.`;
        }
        case "cancel": {
          const agent = this.manager.get(id);
          if (channel.sessionId === null || agent.activity === "idle" || agent.state !== "running") {
            return `${agent.name} is not working on anything.`;
          }
          await this.manager.cancel(id, channel.sessionId);
          return `${agent.name} has been asked to stop.`;
        }
        default:
          return "That command is not known.";
      }
    } catch (error) {
      return (error as Error).message;
    }
  }
}
