import { manifestAdapter, type HarnessManifestInput } from "./manifest.js";
import type { HarnessAdapter } from "./types.js";
import { PR_SIGNATURE } from "@catervas/core";

/**
 * The harnesses Catervas knows out of the box. Each entry moves the harness's
 * config and state into the agent's own profile through the variable the
 * harness itself documents for that purpose.
 */
/** Claude Code's effort levels, as its settings file and its "effort" option name them. */
const CLAUDE_EFFORT = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "xhigh", label: "Extra high" },
];

const MANIFESTS: HarnessManifestInput[] = [
  {
    id: "claude-code",
    displayName: "Claude Code",
    binaries: ["claude"],
    install: { command: "npm install -g @anthropic-ai/claude-code", docs: "https://docs.anthropic.com/en/docs/claude-code/setup" },
    launch: {
      kind: "bridge",
      package: "@agentclientprotocol/claude-agent-acp",
      version: "0.102.0",
    },
    env: {
      CLAUDE_CONFIG_DIR: "{{profile}}/.claude",
      CLAUDE_CODE_EXECUTABLE: "{{bin}}",
    },
    skillsDir: "{{profile}}/.claude/skills",
    // Claude Code reads every Markdown file here at the start of a conversation, as it reads CLAUDE.md
    // (code.claude.com/docs/en/memory, "Organize rules with .claude/rules/", checked 2026-11-22).
    extraFilesDir: "{{profile}}/.claude/rules",
    effort: CLAUDE_EFFORT,
    files: [
      {
        path: "{{profile}}/.claude/CLAUDE.md",
        label: "Instructions",
        description: "What this agent is told at the start of every conversation.",
      },
      {
        path: "{{profile}}/.claude/settings.json",
        label: "Settings",
        description: "Claude Code's own settings file for this agent.",
        format: "json",
        // Short replies by default, as the owner asked: the built-in "Concise"
        // style leads with the result and drops lead-in, narration and closing
        // recap, yet still explains in full when asked. A style the person set
        // is kept; "default" turns it off.
        // Pull requests end with Catervas's signature in place of Claude Code's
        // own "Generated with Claude Code" line, so that the agent is not told
        // two different lines. Only the pull request line is set: Claude Code
        // keeps its own text for commits (code.claude.com/docs/en/settings-reference,
        // "attribution", checked 2026-11-26). A person's own "attribution" is kept.
        defaults: { outputStyle: "Concise", attribution: { pr: PR_SIGNATURE } },
        // Each key and its type is checked against Claude Code's published settings
        // schema (json.schemastore.org/claude-code-settings.json, 2026-11-11).
        // "model" and "permissions" are left out on purpose: the model is chosen
        // per conversation and the Approvals setting decides when Catervas asks.
        form: [
          {
            key: "effortLevel",
            label: "Effort",
            hint: "How hard it thinks by default.",
            kind: "choice",
            choices: CLAUDE_EFFORT,
          },
          {
            key: "outputStyle",
            label: "Reply style",
            hint: "Concise leads with the result and leaves out narration.",
            kind: "choice",
            choices: [
              { value: "Concise", label: "Concise" },
              { value: "default", label: "Standard" },
              { value: "Explanatory", label: "Explanatory" },
              { value: "Learning", label: "Learning" },
            ],
          },
          {
            key: "alwaysThinkingEnabled",
            label: "Think before answering",
            hint: "Extended thinking in every conversation.",
            kind: "toggle",
          },
          {
            key: "fastMode",
            label: "Fast mode",
            hint: "Faster replies, at a higher cost per word.",
            kind: "toggle",
          },
          {
            key: "language",
            label: "Reply language",
            hint: "For example: english, spanish, japanese.",
            kind: "text",
          },
          {
            key: "includeGitInstructions",
            label: "Git instructions",
            hint: "Claude Code's own advice on commits and pull requests.",
            kind: "toggle",
          },
          {
            key: "env",
            label: "Environment variables",
            hint: "Names and values set in every conversation.",
            kind: "pairs",
          },
        ],
      },
    ],
    keyEnv: "ANTHROPIC_API_KEY",
    // What "claude setup-token" prints is a long-lived sign-in, which goes in a variable of its own.
    keyEnvFor: [{ prefix: "sk-ant-oat", env: "CLAUDE_CODE_OAUTH_TOKEN" }],
    keyHelp:
      "To use your Claude subscription: open this agent’s Terminal tab, type claude setup-token and press Enter, sign in on the page it opens, then copy the long code it prints and paste it here. To pay as you go instead, paste an API key from the Anthropic Console.",
    // Claude Code can decide by itself what is safe to do. In its "default" mode it asks.
    // Its modes, as claude-agent-acp 0.102.0 reports them: Manual ("default"),
    // Accept edits, Plan, Auto (Claude decides what to ask) and Bypass permissions,
    // which never asks.
    askMode: { option: "mode", value: "default", neverAsks: ["bypassPermissions"] },
    // Its helper accepts a system prompt when a conversation opens or is picked up again.
    briefing: "session",
    docker: {
      install: ["npm install -g @anthropic-ai/claude-code@{{version}}"],
      bin: "/usr/local/bin/claude",
    },
    context: {
      source: "{{home}}/.claude",
      sourceEnv: "CLAUDE_CONFIG_DIR",
      target: "{{profile}}/.claude",
      copy: [
        { path: "CLAUDE.md", label: "instructions" },
        { path: "settings.json", label: "settings" },
        { path: "rules", label: "rule" },
        { path: "skills", label: "skill" },
        { path: "agents", label: "subagent" },
        { path: "commands", label: "command" },
        // Settings can name scripts kept here. Without them the settings would point at nothing.
        { path: "hooks", label: "hook script" },
      ],
      mcp: { file: "{{home}}/.claude.json", key: "mcpServers" },
    },
  },
  {
    id: "codex",
    displayName: "Codex",
    binaries: ["codex"],
    install: { command: "npm install -g @openai/codex", docs: "https://github.com/openai/codex" },
    launch: { kind: "bridge", package: "@agentclientprotocol/codex-acp", version: "2.6.0" },
    env: {
      CODEX_HOME: "{{profile}}/.codex",
      CODEX_PATH: "{{bin}}",
    },
    directories: ["{{profile}}/.codex"],
    skillsDir: "{{profile}}/.agents/skills",
    files: [
      {
        path: "{{profile}}/.codex/AGENTS.md",
        label: "Instructions",
        description: "What this agent is told at the start of every conversation.",
      },
      {
        path: "{{profile}}/.codex/config.toml",
        label: "Settings",
        description: "Codex's own settings file for this agent.",
        format: "toml",
      },
    ],
    keyEnv: "CODEX_API_KEY",
    // Codex starts in a mode that only asks about actions it judges unsafe. In
    // "read-only" it needs approval before it changes a file or uses the network.
    // Its modes, as codex-acp 2.6.0 reports them: Read-only, Workspace access,
    // Auto review ("agent") and Full access, which never asks.
    askMode: { option: "mode", value: "read-only", neverAsks: ["agent-full-access"] },
    keyHelp: "Paste an API key from the OpenAI platform.",
    docker: {
      install: ["npm install -g @openai/codex@{{version}}"],
      bin: "/usr/local/bin/codex",
    },
    context: {
      source: "{{home}}/.codex",
      sourceEnv: "CODEX_HOME",
      target: "{{profile}}/.codex",
      copy: [
        { path: "AGENTS.md", label: "instructions" },
        { path: "config.toml", label: "settings" },
        { path: "prompts", label: "prompt" },
      ],
    },
  },
  {
    id: "hermes",
    displayName: "Hermes",
    binaries: ["hermes"],
    // The makers' own installer script, run as their documentation says.
    install: {
      command: "curl -fsSL https://hermes-agent.nousresearch.com/install.sh | bash",
      docs: "https://hermes-agent.nousresearch.com/docs/getting-started/installation",
    },
    launch: { kind: "binary", args: ["acp"] },
    // Hermes 0.23.6 takes connectors over the network in session/new but does not report it when it starts.
    httpMcp: true,
    env: { HERMES_HOME: "{{profile}}/.hermes" },
    directories: ["{{profile}}/.hermes"],
    skillsDir: "{{profile}}/.hermes/skills",
    files: [
      {
        path: "{{profile}}/.hermes/SOUL.md",
        label: "Instructions",
        description: "Who this agent is and how it should behave, in its own words file.",
      },
      {
        path: "{{profile}}/.hermes/config.yaml",
        label: "Settings",
        description: "Hermes's own settings file for this agent.",
        format: "yaml",
      },
    ],
    context: {
      source: "{{home}}/.hermes",
      sourceEnv: "HERMES_HOME",
      target: "{{profile}}/.hermes",
      copy: [
        { path: "SOUL.md", label: "instructions" },
        { path: "memories", label: "memory file" },
        { path: "config.yaml", label: "settings" },
        { path: "skills", label: "skill" },
      ],
    },
  },
  {
    id: "openclaw",
    displayName: "OpenClaw",
    binaries: ["openclaw"],
    install: { command: "npm install -g openclaw@latest", docs: "https://docs.openclaw.ai/install" },
    launch: { kind: "binary", args: ["acp"] },
    env: { OPENCLAW_STATE_DIR: "{{profile}}/.openclaw" },
    unsupported:
      "OpenClaw runs as a standing background service and needs its own connection, which Catervas does not have yet.",
  },
];

export const builtinAdapters: HarnessAdapter[] = MANIFESTS.map(manifestAdapter);
