/**
 * Catervas on Cloudflare. A deployment imports these, plugs in its own pieces, and names them in its own
 * Wrangler settings, which give the bindings of `CloudEnv`:
 *
 * ```ts
 * import { AgentObject, cloudWorker, WorkspaceObject } from "@catervas/cloud";
 * export default cloudWorker({ identity: ourSignIn });
 * export class Workspace extends WorkspaceObject {
 *   protected override pieces() { return { ...super.pieces(), limits: ourLimits, usage: ourUsage, prices: ourPrices }; }
 * }
 * export class Agent extends AgentObject {
 *   protected override pieces() { return { ...super.pieces(), outbound: ourKeysOutside, imageVersion: "…" }; }
 * }
 * export { AgentFiles, AgentProxy, ContainerCountObject } from "@catervas/cloud";
 * ```
 *
 * Agents also need their image built from `container/`, a container application for the agent class, and the
 * bindings `AGENTS` and `CONTAINER_COUNT`. Containers for each conversation are being built: a deployment that tries
 * them exports a subclass of `ConversationBoxObject`, binds it as `CONVERSATION_BOXES` with a container application of
 * its own on the same image, and sets the var `CHAT_CONTAINERS` to "on". So far that only lets the agent's object
 * start and sleep a conversation's container; messages still go to the agent's own container.
 */
export { Accounts, type PlaceKind, type WorkspaceEntry } from "./accounts.js";
export { AgentConnections, connectorFrom, type CloudConnector, type ConnectorView, type GitHubSignInConfig } from "./agent-connections.js";
export { AgentProxy, PROXIED, STAND_INS, TOOLS_HOST, standInFor, usageFrom, type ProxyProps, type ProxyRoute } from "./proxy.js";
export { AGENT_TIMINGS, AgentObject, CLAUDE_CODE_IN_BOX, MOST_ADDRESSES, internetFrom, standInEnv, type AgentInternet, type AgentPieces, type AgentTimings, type CloudAgentView, type CloudHarness } from "./agent-object.js";
export { CloudflareBox, SIZES, instanceOf, nextSize, type AgentBox, type BoxSize, type BoxStart } from "./agent-box.js";
export { AgentFiles, AgentSaves, type SaveEntry, type SaveKind } from "./agent-files.js";
export { CloudflareDriver, IN_BOX, type BoxStats } from "./cloudflare-driver.js";
export { ContainerCountObject } from "./container-count.js";
export { ConversationBoxObject, RemoteBox, applyOutbound, chatContainersOn, containerOwner, conversationContainerId, holderOf, type ConversationBoxPieces, type ConversationStart, type ConversationWake, type OutboundRoute } from "./conversation-box.js";
export { RunnerLink, RunnerRefused } from "./runner-link.js";
export { agentsFromMirror, noAgentsYet, type AgentMirror, type AgentsDoor } from "./agents-door.js";
export { AlarmWakeups } from "./alarm-wakeups.js";
export { R2FileBytes } from "./file-bytes.js";
export { LoggedUsageLine, containerCeiling, type CloudAction, type CloudLimits } from "./sockets.js";
export { objectSql } from "./sql-object.js";
export { cloudOffers, cloudWorker, type WorkerPieces } from "./worker.js";
export { Workspace, type WorkspaceNews } from "./workspace.js";
export { WorkspaceObject, modelKeyFrom, type CloudEnv, type Notice, type SpendingView, type WorkspacePieces } from "./workspace-object.js";
export { ObjectSecrets, ObjectVault, vaultKey, vaultKeyBytes, type VaultEntry, type VaultKeySource } from "./vault.js";
export { WARN_SHARE, costOf, dollars, mayCall, parsePriceTable, priceOf, type ModelPrice, type ModelUse, type PriceTable } from "./spending.js";
