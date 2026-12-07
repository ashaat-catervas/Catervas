import type { AgentView, FirstUseChoice, FirstUseView, GroupView, JobStatus } from "@catervas/daemon";
import { itemsOf } from "./workspaceItems";

/**
 * The first-use question and the checklist each answer leads to. Since 6 December 2026 (owner, in chat) the question
 * asks for the name of the person's first project and then its kind, for solo founders and agencies who keep several
 * products or clients apart. The question of 19 November 2026 asked for a kind of work, such as "something that
 * repeats on a schedule", which did not match one workspace for each project.
 */

export interface Choice {
  id: FirstUseChoice;
  title: string;
  line: string;
  /** The name offered for the project where none was given, such as on the welcome screen. */
  workspace: string;
}

export const CHOICES: Choice[] = [
  {
    id: "software",
    title: "Software product",
    line: "An app, website or open source project. Its agent works in your GitHub repositories.",
    workspace: "My product",
  },
  {
    id: "client",
    title: "Client work",
    line: "Work for one client. Their files, accounts and history stay apart from your other clients.",
    workspace: "My client",
  },
  {
    id: "marketing",
    title: "Marketing and content",
    line: "Posts, articles and campaigns for one brand, planned and written on a schedule.",
    workspace: "Marketing",
  },
  {
    id: "business",
    title: "Your own business",
    line: "Planning, admin and the tools your company already uses, such as Notion or Stripe.",
    workspace: "My business",
  },
  {
    id: "research",
    title: "Research and writing",
    line: "Reports, proposals and plans, written into pages you keep.",
    workspace: "Research",
  },
  {
    id: "other",
    title: "Something else",
    line: "Any other project. Start with an empty workspace and shape it as you go.",
    workspace: "My first project",
  },
];

export function choiceOf(id: FirstUseChoice): Choice {
  return CHOICES.find((choice) => choice.id === id)!;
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
  | { kind: "github"; groupId: string }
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
  /**
   * Whether the workspace signs in to GitHub by itself and chooses its repositories there, as in Catervas Cloud, where
   * an agent reports no repositories of its own (`offers.hostedAgents` without `offers.github`).
   */
  workspaceGitHub?: boolean;
}

/**
 * The workspace the checklist is about: the person's first workspace, the oldest one. A person who makes several still
 * gets one clear path through one of them. Until 7 December 2026 it was the first workspace with an agent, so the
 * checklist moved to another workspace when the first one had no agent yet (QA on staging).
 */
function workspaceOf(seen: Seen): GroupView | null {
  let oldest: GroupView | null = null;
  for (const group of seen.groups) if (oldest === null || (group.createdAt ?? 0) < (oldest.createdAt ?? 0)) oldest = group;
  return oldest;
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
      title: "Name the project and make its workspace",
      explain:
        "A workspace holds one project's pages, board and accounts, and one agent you talk to. Each new project or client gets a workspace of its own, from the switcher at the top left.",
      done: group !== null,
      button: { label: "Make it", action: { kind: "make-workspace", name: choice.workspace } },
    },
  ];
  if (use === "software") {
    steps.push({
      id: "github",
      title: "Connect GitHub to the workspace",
      explain:
        "GitHub is where the code is kept. The workspace's agents then work as your GitHub account. The GitHub button at the right of the workspace's tabs changes it later.",
      // In the cloud a workspace's GitHub sign-in is not part of the workspace as the dashboard reads it, so the button
      // ticks this step when it sees the sign-in.
      done: group?.github != null,
      button: group ? { label: "Connect GitHub", action: { kind: "github", groupId: group.id } } : null,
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
      explain: seen.workspaceGitHub
        ? "An agent needs an AI account to think with. Sign it in with ChatGPT or OpenRouter in its settings, or an Owner adds the workspace's model key on the Model and spending tab."
        : "An agent needs your Claude, ChatGPT or other AI account to think with. For Claude, the agent's own Terminal tab does it, step by step.",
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

  /** The two steps of a kind whose first finished work is a page the agent writes. */
  const pageSteps = (title: string, suggestion: string): Step[] => {
    const page = items.filter((item) => item.kind === "page" && item.updatedBy !== null).at(-1);
    return [
      {
        id: "page",
        title,
        explain: "A page is a piece of writing kept in the workspace, which you and its agent can read and change.",
        done: page !== undefined,
        button: chat(suggestion),
      },
      {
        id: "open-page",
        title: "Open the page it wrote",
        explain: "Read it, and change anything you like. The agent sees your changes.",
        done: ticks["open-page"] !== undefined,
        button: page && group ? { label: "Open the page", action: { kind: "open-page", groupId: group.id, itemId: page.id } } : null,
      },
    ];
  };

  // Each kind ends in one finished piece of work, made only with what connects today. Step names are kept from the
  // question of 19 November 2026, so a checklist already under way keeps its ticks.
  switch (use) {
    case "client":
      steps.push(
        ...pageSteps(
          "Ask it to write a brief for this client",
          "Write a one-page brief for this client as a page in this workspace: who they are, what I do for them and what comes next. Ask me what you need to know first.",
        ),
      );
      break;
    case "research":
      steps.push(...pageSteps("Ask it to write something into a page", "Write a one-page summary of the main points about … as a page in this workspace."));
      break;
    case "business": {
      const connected = members.find((each) => each.connectors.length > 0) ?? null;
      steps.push(
        {
          id: "connect",
          title: "Connect one service your business uses",
          explain:
            "A connector lets the agent use a service such as Notion, Linear or Stripe, signed in as you. Connect it to this workspace only, and your other projects never see it.",
          done: connected !== null || (group?.connectors.length ?? 0) > 0,
          button: { label: "Choose a service", action: { kind: "library" } },
        },
        {
          id: "first-task",
          title: "Give it a first task with that service",
          explain: "For example, ask what needs your attention there this week.",
          done:
            ticks.connect !== undefined && members.some((each) => repliedAfter(seen, each.id, ticks.connect)),
          button: chat("Look at the service I just connected and tell me in a few lines what needs my attention this week."),
        },
      );
      break;
    }
    case "marketing": {
      steps.push(
        {
          id: "job",
          title: "Ask for a content plan every week",
          explain: "Catervas calls this a job. It wakes the agent up at the time you say, even when you are away.",
          done: jobs.length > 0,
          button: chat("Every Monday at 9, write a plan of three posts for this week as a page in this workspace."),
        },
        {
          id: "run",
          title: "Run it once now",
          explain: "So you see the first plan today, without waiting for Monday. Every job of the workspace is under Schedule, on the dark bar on the left.",
          done: jobs.some((job) => job.last?.state === "done"),
          button: group ? { label: "Open Schedule", action: { kind: "workspace", groupId: group.id, tab: "jobs" } } : null,
        },
      );
      break;
    }
    case "software": {
      const withRepo = members.find((each) => each.repositories.length > 0) ?? null;
      steps.push(
        seen.workspaceGitHub
          ? {
              // In the cloud the workspace's GitHub window chooses the repositories, and an agent reports none of its
              // own, so this step is done once the workspace is signed in to GitHub, which reaches every repository it
              // may. Until 7 December 2026 it pointed at an agent setting the cloud does not have and never ticked.
              id: "repository",
              title: "Choose the repository the agent works on",
              explain:
                "A repository is the folder of code kept on GitHub. The workspace's GitHub window lists them; with none chosen, the agent may work on every repository the account reaches.",
              done: ticks.github !== undefined || group?.github != null,
              button: group ? { label: "Choose one", action: { kind: "github", groupId: group.id } } : null,
            }
          : {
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
    case "other": {
      steps.push({
        id: "hello",
        title: "Say hello and tell it about the project",
        explain: "Say what the project is and what you want done first. The agent remembers it for this workspace only.",
        done: members.some((each) => seen.firstUse.replies[each.id] !== undefined),
        button: chat("Hello! This project is about … What can you help me with first?"),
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

/**
 * The workspace the checklist is about, which is the only workspace whose Home shows it (owner, 6 December 2026: the
 * checklist lives on the workspace's Home, not on a page of its own).
 */
export function checklistWorkspace(seen: Pick<Seen, "groups">): GroupView | null {
  return workspaceOf(seen as Seen);
}

/** Whether the person has a checklist at all, shown or hidden: they answered with a kind of project. */
export function checklistChosen(firstUse: FirstUseView | null): firstUse is FirstUseView & { use: FirstUseChoice } {
  return firstUse !== null && firstUse.use !== null;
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
