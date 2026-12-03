import type { AgentView, FirstUseChoice, FirstUseView, GroupView, JobStatus } from "@catervas/daemon";
import { itemsOf } from "./workspaceItems";

/**
 * The first-use question and the checklist each answer leads to. The wording
 * was approved by the owner on 19 November 2026, with the page "First use for a
 * person with no technical training: findings and proposal" in the workspace.
 */

export interface Choice {
  id: FirstUseChoice;
  emoji: string;
  title: string;
  line: string;
  /** The name suggested for the workspace the checklist makes. */
  workspace: string;
}

export const CHOICES: Choice[] = [
  {
    id: "writing",
    emoji: "✍️",
    title: "Writing and research",
    line: "Reports, summaries, plans and notes, written into pages you keep.",
    workspace: "Research",
  },
  {
    id: "tools",
    emoji: "📬",
    title: "My everyday work in the tools I already use",
    line: "Email, calendar, Notion and similar, with each agent signed in to its own account.",
    workspace: "Everyday work",
  },
  {
    id: "schedule",
    emoji: "🔁",
    title: "Something that repeats on a schedule",
    line: "For example a summary of new emails every weekday at 9.",
    workspace: "Routines",
  },
  {
    id: "software",
    emoji: "💻",
    title: "Building or fixing software",
    line: "Code in a GitHub repository, with changes sent as pull requests.",
    workspace: "Software",
  },
  {
    id: "explore",
    emoji: "👀",
    title: "I'm just looking around",
    line: "The shortest way to see an agent at work.",
    workspace: "My first workspace",
  },
];

export function choiceOf(id: FirstUseChoice): Choice {
  return CHOICES.find((choice) => choice.id === id)!;
}

/**
 * The words in an answer typed in the person's own words that point to each
 * choice. Checked in this order, so "every morning, check my email" is a
 * schedule rather than everyday work.
 */
const WORDS: [FirstUseChoice, RegExp][] = [
  ["schedule", /\b(every|each|daily|weekly|monthly|morning|evening|night|schedule|routine|remind|recurring|repeat)/i],
  ["software", /\b(code|coding|program|programming|software|app|website|github|git|bug|bugs|developer|develop)/i],
  ["tools", /\b(e-?mail|gmail|inbox|calendar|meeting|notion|slack|drive|docs|sheets|crm|customers?|invoices?|tools?)\b/i],
  ["writing", /\b(writ|research|report|summar|essay|article|blog|notes?|plan|document|study|thesis|read)/i],
];

/** Which checklist fits words typed instead of picking a choice. Nothing matching means "looking around". */
export function choiceForWords(words: string): FirstUseChoice {
  for (const [choice, pattern] of WORDS) if (pattern.test(words)) return choice;
  return "explore";
}

/** What pressing a step's button does. */
export type StepAction =
  | { kind: "make-workspace"; name: string }
  | { kind: "add-agent"; groupId: string }
  | { kind: "sign-in"; agentId: string }
  | { kind: "chat"; agentId: string; suggestion: string | null }
  | { kind: "open-page"; groupId: string; itemId: string }
  | { kind: "library" }
  | { kind: "workspace"; groupId: string; tab: "jobs" | "access" }
  | { kind: "agent-access"; agentId: string }
  | { kind: "waiting" };

export interface Step {
  id: string;
  title: string;
  /** One sentence on what the step is, for someone who has never used Catervas. */
  explain: string;
  done: boolean;
  /** The button's words and what it does, or null when the step cannot be done yet. */
  button: { label: string; action: StepAction } | null;
}

/** What the checklist reads to see which steps have happened. */
export interface Seen {
  agents: AgentView[];
  groups: GroupView[];
  jobStatuses: JobStatus[];
  firstUse: FirstUseView;
}

/**
 * The workspace the checklist is about: the first workspace that has an agent
 * in it, or else the first workspace. A person who makes several still gets
 * one clear path through one of them.
 */
function workspaceOf(seen: Seen): GroupView | null {
  return seen.groups.find((group) => group.members.length > 0) ?? seen.groups[0] ?? null;
}

/** Whether an agent has a reply recorded after a moment, such as the moment a step was ticked. */
function repliedAfter(seen: Seen, agentId: string, after: number | undefined): boolean {
  const replied = seen.firstUse.replies[agentId];
  return replied !== undefined && replied >= (after ?? 0);
}

/**
 * The steps of the checklist for the chosen use, each saying whether it has
 * happened. A step that has once been seen done stays done, so that, for
 * example, deleting a job later does not untick "Tell the agent what should
 * happen". The caller records newly done steps with `newlyDone`.
 */
export function stepsFor(use: FirstUseChoice, seen: Seen): Step[] {
  const choice = choiceOf(use);
  const ticks = seen.firstUse.ticks;
  const group = workspaceOf(seen);
  const members = group ? seen.agents.filter((agent) => agent.group?.id === group.id) : [];
  const agent = members[0] ?? null;
  const signedIn = (each: AgentView) =>
    each.account.saved !== null || each.account.hasKey || seen.firstUse.replies[each.id] !== undefined;
  const items = group ? (itemsOf(group) ?? []) : [];
  const jobs = group ? seen.jobStatuses.filter((job) => job.groupId === group.id) : [];
  const needsSignIn = members.find((each) => !signedIn(each)) ?? null;

  const steps: Step[] = [
    {
      id: "workspace",
      title: "Make a workspace",
      explain:
        "A workspace holds one project's pages, board and accounts, and one agent you talk to. Catervas shows one at a time: the switcher at the top left moves between them.",
      done: group !== null,
      button: { label: "Make it", action: { kind: "make-workspace", name: choice.workspace } },
    },
  ];
  if (use === "software") {
    steps.push({
      id: "github",
      title: "Connect GitHub to the workspace",
      explain: "GitHub is where the code is kept. Its agents then work as your GitHub account. It is on the workspace's Home, under Shared access.",
      done: group?.github != null,
      button: group ? { label: "Connect GitHub", action: { kind: "workspace", groupId: group.id, tab: "access" } } : null,
    });
  }
  steps.push(
    {
      id: "agent",
      title: "Add an agent to it",
      explain: "An agent is an AI assistant with its own name and accounts. Your agents are listed in the sidebar beside the dark bar on the left, and on Home.",
      done: members.length > 0,
      button: group && members.length === 0 ? { label: "Add an agent", action: { kind: "add-agent", groupId: group.id } } : null,
    },
    {
      id: "sign-in",
      title: "Sign the agent in to its AI account",
      explain:
        "An agent needs your Claude, ChatGPT or other AI account to think with. For Claude, the agent's own Terminal tab does it, step by step.",
      done: members.length > 0 && members.every(signedIn),
      button: needsSignIn ? { label: "Sign it in", action: { kind: "sign-in", agentId: needsSignIn.id } } : null,
    },
  );
  // The new layout of 2026-11-22 put the questions agents ask in a place of their own on the rail. This step shows
  // a newcomer where it is before the first question arrives. It ticks when the person opens it once.
  steps.push({
    id: "waiting-on-you",
    title: "See where agents ask you",
    explain:
      "When an agent needs your yes before it acts, a pink count appears on Waiting on you, the second place on the dark bar on the left, and the question waits there. Open it once to see.",
    done: false,
    button: { label: "Open Waiting on you", action: { kind: "waiting" } },
  });

  const chat = (suggestion: string | null, label = "Open its chat") =>
    agent ? { label, action: { kind: "chat" as const, agentId: agent.id, suggestion } } : null;

  switch (use) {
    case "writing": {
      const page = items.filter((item) => item.kind === "page" && item.updatedBy !== null).at(-1);
      steps.push(
        {
          id: "page",
          title: "Ask it to write something into a page",
          explain: "A page is a piece of writing kept in the workspace, which you and its agents can read and change.",
          done: page !== undefined,
          button: chat("Write a one-page summary of the main points about … as a page in this workspace."),
        },
        {
          id: "open-page",
          title: "Open the page it wrote",
          explain: "Read it, and change anything you like; the agent sees your changes.",
          done: ticks["open-page"] !== undefined,
          button: page && group ? { label: "Open the page", action: { kind: "open-page", groupId: group.id, itemId: page.id } } : null,
        },
      );
      break;
    }
    case "tools": {
      const connected = members.find((each) => each.connectors.length > 0) ?? null;
      steps.push(
        {
          id: "connect",
          title: "Connect one account the agent should use",
          explain:
            "A connector lets an agent use a service such as Notion, Linear or Slack, signed in as you. The services are in Library, on the dark bar on the left.",
          done: connected !== null || (group?.connectors.length ?? 0) > 0,
          button: { label: "Choose a service", action: { kind: "library" } },
        },
        {
          id: "first-task",
          title: "Give it a first task with that account",
          explain: "For example, ask it to summarise today's unread emails.",
          done:
            ticks.connect !== undefined && members.some((each) => repliedAfter(seen, each.id, ticks.connect)),
          button: chat("Summarise my unread emails from today in a few lines."),
        },
      );
      break;
    }
    case "schedule": {
      steps.push(
        {
          id: "job",
          title: "Tell the agent what should happen and when",
          explain: "Catervas calls this a job. It wakes the agent up at the time you say, even when you are away.",
          done: jobs.length > 0,
          button: chat("Every weekday at 9, write me a short summary of what changed in this workspace."),
        },
        {
          id: "run",
          title: "Run it once now",
          explain: "So you see the result today, without waiting for its first time. Every job of the workspace is under Schedule, on the dark bar on the left.",
          done: jobs.some((job) => job.last?.state === "done"),
          button: group ? { label: "Open Schedule", action: { kind: "workspace", groupId: group.id, tab: "jobs" } } : null,
        },
      );
      break;
    }
    case "software": {
      const withRepo = members.find((each) => each.repositories.length > 0) ?? null;
      steps.push(
        {
          id: "repository",
          title: "Choose the repository the agent works on",
          explain: "A repository is the folder of code kept on GitHub.",
          done: withRepo !== null,
          button: agent ? { label: "Choose one", action: { kind: "agent-access", agentId: agent.id } } : null,
        },
        {
          id: "change",
          title: "Ask it for one small change",
          explain: "For example, a spelling fix in the README. It shows you what it changed.",
          done:
            ticks.repository !== undefined && members.some((each) => repliedAfter(seen, each.id, ticks.repository)),
          button: chat("Find one small spelling or wording mistake in this repository and fix it."),
        },
      );
      break;
    }
    case "explore": {
      steps.push({
        id: "hello",
        title: "Say hello and ask it something",
        explain: "Anything at all, such as a shopping list for a picnic.",
        done: members.some((each) => seen.firstUse.replies[each.id] !== undefined),
        button: chat("Hello! What can you help me with?"),
      });
      break;
    }
  }

  // A step once seen done stays done.
  return steps.map((step) => (ticks[step.id] !== undefined ? { ...step, done: true } : step));
}

/** Steps that are done now but have not been recorded yet. */
export function newlyDone(steps: Step[], firstUse: FirstUseView): string[] {
  return steps.filter((step) => step.done && firstUse.ticks[step.id] === undefined).map((step) => step.id);
}

/** Whether the checklist should be shown: answered with a use, not hidden, and not finished. */
export function checklistShown(firstUse: FirstUseView | null): firstUse is FirstUseView & { use: FirstUseChoice } {
  return firstUse !== null && firstUse.use !== null && !firstUse.hidden;
}

/**
 * A request the checklist suggests, waiting for the agent's message box to
 * open. The box takes it once, as its starting text, for the person to finish
 * and send; nothing is sent by itself.
 */
const suggestions = new Map<string, string>();

export function offerSuggestion(agentId: string, text: string): void {
  suggestions.set(agentId, text);
}

export function takeSuggestion(agentId: string): string | null {
  const text = suggestions.get(agentId) ?? null;
  suggestions.delete(agentId);
  return text;
}
