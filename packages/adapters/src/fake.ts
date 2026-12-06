import path from "node:path";
import { fileURLToPath } from "node:url";
import { NODE_COMMAND, type HarnessAdapter } from "./types.js";

/**
 * A scripted harness used by the tests, so that they need no model and no
 * account. It is a real separate program that speaks ACP.
 */
export const fakeAgentPath = fileURLToPath(new URL("../assets/fake-agent.mjs", import.meta.url));

export const fakeAdapter: HarnessAdapter = {
  id: "fake",
  displayName: "Fake harness (for tests)",
  protocol: "acp",
  hidden: true,
  skillsDir: (paths) => path.join(paths.home, ".fake", "skills"),
  extraFilesDir: (paths) => path.join(paths.home, ".fake", "rules"),
  files: (paths) => [
    {
      id: "instructions",
      label: "Instructions",
      description: "What this agent is told at the start of every conversation.",
      path: path.join(paths.home, ".fake", "INSTRUCTIONS.md"),
      format: "text",
    },
    {
      id: "settings",
      label: "Settings",
      description: "The test harness's own settings file.",
      path: path.join(paths.home, ".fake", "settings.json"),
      format: "json",
      form: [
        { key: "mood", label: "Mood", kind: "choice", choices: [{ value: "calm", label: "Calm" }, { value: "brisk", label: "Brisk" }] },
        { key: "loud", label: "Loud", kind: "toggle" },
        { key: "env", label: "Environment variables", kind: "pairs" },
      ],
    },
  ],
  docker: { install: () => [], bin: "node" },
  keyEnv: "FAKE_API_KEY",
  keyEnvFor: [{ prefix: "long-", env: "FAKE_LONG_SIGN_IN" }],
  keyHelp: "Any text will do.",
  // As its "effort" option offers them; "high" only with the large model, as Claude Code's levels follow its model.
  effort: [
    { value: "low", label: "Low" },
    { value: "medium", label: "Medium" },
    { value: "high", label: "High" },
  ],
  askMode: { option: "mode", value: "ask", neverAsks: ["auto"] },
  // It stands in for Claude Code in Visibility's route to Claude.
  answersAsClaude: true,
  plainMeta: { claudeCode: { options: { tools: ["WebSearch", "WebFetch"], settingSources: [] } } },
  briefing: "session",
  async detect() {
    return { path: fakeAgentPath, version: "test" };
  },
  async materialize({ paths }) {
    return {
      command: NODE_COMMAND,
      args: [fakeAgentPath],
      // Where it keeps its records of conversations, as Claude Code does under its own folder.
      env: { CLAUDE_CONFIG_DIR: path.join(paths.home, ".fake") },
      cwd: paths.workspace,
      mounts: [fakeAgentPath],
    };
  },
};
