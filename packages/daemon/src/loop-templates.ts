/**
 * Starter templates for loops: ready-made loops a person picks on the Loops tab and changes before saving, as
 * Linear offers built-in loop templates ("Autofix bugs", "Triage agent", "Project hygiene") beside the ones a
 * workspace saved itself. Linear's templates that run on a schedule ("Weekly wrap") or answer chat messages
 * ("Slack Q&A assistant") have no loop here: a schedule is a job's, and a loop starts by hand.
 * A template may ask a few setup questions; each answer replaces its `{key}` in the words, so that the person says
 * "To do" or "Bug" once instead of finding it in two boxes.
 */

/** A question a template asks before it fills in the loop. */
export interface LoopTemplateQuestion {
  key: string;
  label: string;
  /** The answer filled in until the person changes it. */
  answer: string;
}

/**
 * The symbols a template can carry, drawn on the Loops tab as line symbols on the same small tile a skill's category
 * sits on in the directory, so that the tab looks like the rest of the product. Emojis were used until 27 November
 * 2026. "loop" is the symbol of a loop itself, and the one a template gets when it names none.
 */
export const LOOP_SYMBOLS = [
  "loop",
  "board",
  "bug",
  "triage",
  "investigate",
  "tidy",
  "announce",
  "split",
  "tests",
  "issues",
  "review",
  "checklist",
  "page",
  "mail",
  "calendar",
  "chart",
  "idea",
  "repair",
  "launch",
  "safety",
] as const;
export type LoopSymbol = (typeof LOOP_SYMBOLS)[number];

export function isLoopSymbol(value: string): value is LoopSymbol {
  return (LOOP_SYMBOLS as readonly string[]).includes(value);
}

/** A template as the Loops tab shows it: built in, or saved in the workspace from a loop. */
export interface LoopTemplateView {
  id: string;
  kind: "built-in" | "saved";
  name: string;
  symbol: LoopSymbol;
  description: string;
  work: string;
  goOn: string;
  /** Its own limits, or null to follow Settings. */
  rounds: number | null;
  minutes: number | null;
  effort: string;
  questions: LoopTemplateQuestion[];
  /** What it needs to be of use, such as a GitHub sign-in, in a few words; empty when nothing. */
  needs: string;
}

const builtIn = (template: Omit<LoopTemplateView, "kind" | "rounds" | "minutes" | "effort" | "needs"> & Partial<LoopTemplateView>): LoopTemplateView => ({
  kind: "built-in",
  rounds: null,
  minutes: null,
  effort: "agent",
  needs: "",
  ...template,
});

/**
 * The built-in templates, in the order the Loops tab shows them. Each is written for an agent of Catervas, which has
 * the board, the pages and GitHub through its connections, and each keeps one round small, so that a round cut short
 * loses little and the person can read in the loop's conversation what each round did.
 */
export const BUILT_IN_LOOP_TEMPLATES: readonly LoopTemplateView[] = [
  builtIn({
    id: "builtin-clear-the-board",
    name: "Clear the board",
    symbol: "board",
    description: "Do the cards in a column one at a time, the most urgent first, until the column is empty.",
    work: 'Read the workspace\'s board. Take the most urgent card in "{column}" that is given to you or to nobody: the one due soonest, or else the one nearest the top. Move it to Doing, do the work it describes, write on the card what you did, and move it to Done. If it needs the person, write your question on the card, give it to the person, and leave it.',
    goOn: 'Is there still a card in "{column}" that is given to you or to nobody and that you have not left for the person?',
    questions: [{ key: "column", label: "Which column of the board should it work through?", answer: "To do" }],
    needs: "An agent in a workspace, which has the board.",
  }),
  builtIn({
    id: "builtin-fix-the-bugs",
    name: "Fix the bugs",
    symbol: "bug",
    description: "Take each card labelled as a bug, find the cause in the code, fix it and open a pull request.",
    work: 'Read the workspace\'s board. Take one card labelled "{label}" in To do. Move it to Doing. Find the cause in the code and fix it on a branch of its own, with a test that fails before the fix and passes after it, and open a pull request. Write on the card what the cause was and the pull request\'s link, and move it to Done. If you cannot find the cause, write what you found on the card, give it to the person, and leave it.',
    goOn: 'Is there still a card labelled "{label}" in To do that you have not left for the person?',
    questions: [{ key: "label", label: "Which label marks a bug on the board?", answer: "Bug" }],
    needs: "An agent in a workspace, with the project's repository and a GitHub account.",
  }),
  builtIn({
    id: "builtin-triage-new-cards",
    name: "Triage new cards",
    symbol: "triage",
    description: "Read each new card, add labels and a due day, ask about anything unclear, and put it in order.",
    work: 'Read the workspace\'s board. Take one card in "{column}" that has no labels yet. Read it, add the labels that fit, and a due day if it says when it is needed. If it is unclear, write your question on the card for whoever made it. Move it up or down "{column}" so that the most urgent cards are at the top.',
    goOn: 'Is there still a card in "{column}" with no labels?',
    questions: [{ key: "column", label: "Which column do new cards arrive in?", answer: "To do" }],
    needs: "An agent in a workspace, which has the board.",
  }),
  builtIn({
    // Linear's "Investigate and delegate bug reports": the cause is found and written down, and the fix is left to
    // whoever the card is given to.
    id: "builtin-investigate-bug-reports",
    name: "Investigate bug reports",
    symbol: "investigate",
    description: "Find the cause of each new bug report, write it on the card, and give the card to whoever should fix it.",
    work: 'Read the workspace\'s board. Take one card labelled "{label}" that has no label "investigated" yet. Read the report, reproduce it if you can, and find the cause in the code without changing any code. Write on the card what causes it, where in the code, and how big a fix it is. Add the label "investigated", and give the card to {owner}.',
    goOn: 'Is there still a card labelled "{label}" without the label "investigated"?',
    questions: [
      { key: "label", label: "Which label marks a bug report on the board?", answer: "Bug" },
      { key: "owner", label: "Who should each card go to once it is investigated?", answer: "the person" },
    ],
    needs: "An agent in a workspace, with the project's repository in its project folder.",
  }),
  builtIn({
    // Linear's "Project hygiene": cards that are missing what others need to pick them up.
    id: "builtin-tidy-the-board",
    name: "Tidy the board",
    symbol: "tidy",
    description: "Find cards that are stuck or missing details, and fix them or ask whoever can.",
    work: 'Read the workspace\'s board. Take one card that needs tidying and does not have the label "tidied": a card in Doing that has not changed for more than {days} days, a card with no description, or a card past its due day. Fix what you can yourself, such as writing a description from its comments. For what you cannot, write a short question on the card for whoever it is given to. Add the label "tidied".',
    goOn: 'Is there still a card that is stuck for more than {days} days in Doing, has no description, or is past its due day, and does not have the label "tidied"?',
    questions: [{ key: "days", label: "After how many days without a change is a card in Doing stuck?", answer: "7" }],
    needs: "An agent in a workspace, which has the board.",
  }),
  builtIn({
    // Linear's "Create user-facing messaging after issues close".
    id: "builtin-release-notes",
    name: "Write release notes",
    symbol: "announce",
    description: "For each finished card, write a short note for customers on the page of release notes.",
    work: 'Read the workspace\'s board and the page "{page}" (make it if there is none). Take one card in Done that the page does not mention yet. Read the card and, if it links one, the pull request that finished it. Add to the page, under today\'s date, two or three plain sentences for customers: what changed and why it helps them, with no code or internal names. End the note with the card\'s title in brackets, so that the next round knows it is done.',
    goOn: 'Is there still a card in Done whose title is not on the page "{page}"?',
    questions: [{ key: "page", label: "Which page should the notes go on?", answer: "Release notes" }],
    needs: "An agent in a workspace, which has the board and the pages.",
  }),
  builtIn({
    // Linear's "Create platform-specific versions of incoming requests".
    id: "builtin-split-by-platform",
    name: "Split cards by platform",
    symbol: "split",
    description: "Look at each new card and, where the work differs on each platform, make one card for each.",
    work: 'Read the workspace\'s board. Take one card in "{column}" without the label "platforms checked". Decide whether its work is different on each of these platforms: {platforms}. If it is, make one card for each platform that needs work, with the same title followed by the platform\'s name, and say on the first card which cards were made. Add the label "platforms checked" to every card you looked at or made.',
    goOn: 'Is there still a card in "{column}" without the label "platforms checked"?',
    questions: [
      { key: "column", label: "Which column do new requests arrive in?", answer: "To do" },
      { key: "platforms", label: "Which platforms do you build for?", answer: "web, iPhone and Android" },
    ],
    needs: "An agent in a workspace, which has the board.",
  }),
  builtIn({
    id: "builtin-make-the-tests-pass",
    name: "Make the tests pass",
    symbol: "tests",
    description: "Run the tests, fix one failing test each round, and stop when they all pass.",
    work: "Run the project's tests with `{command}`. Pick one test that fails, find out why, and fix the code (not the test, unless the test itself is wrong, and then say so). Run the tests again to see that it passes and nothing else broke. Commit the fix with a message that says what was wrong.",
    goOn: "Does any test still fail when you run `{command}`?",
    questions: [{ key: "command", label: "Which command runs the tests?", answer: "npm test" }],
    rounds: 30,
  }),
  builtIn({
    id: "builtin-work-through-issues",
    name: "Work through GitHub issues",
    symbol: "issues",
    description: "Take the open GitHub issues with a label one by one, fix each and open a pull request.",
    work: 'Take the oldest open issue labelled "{label}" in the project\'s GitHub repository that has no pull request yet. Fix it on a branch of its own and open a pull request that says it closes the issue. If the issue needs a decision from a person, write your question on the issue instead and add the label "needs-answer".',
    goOn: 'Is there still an open issue labelled "{label}" with no pull request and without the label "needs-answer"?',
    questions: [{ key: "label", label: "Which issue label should it work through?", answer: "good first issue" }],
    needs: "A GitHub account for the agent, and the repository in its project folder.",
  }),
  builtIn({
    id: "builtin-review-pull-requests",
    name: "Review open pull requests",
    symbol: "review",
    description: "Read each open pull request, try it, and leave a review with what to change.",
    work: "Take one open pull request in the project's GitHub repository that you have not reviewed yet. Read the change, run its tests, and leave a review: what is wrong, with the line and why, and what is good. Do not merge it and do not push to its branch.",
    goOn: "Is there still an open pull request that you have not reviewed?",
    questions: [],
    needs: "A GitHub account for the agent, and the repository in its project folder.",
  }),
  builtIn({
    // For large projects: what one conversation finds out about where things are is kept for every later one, so that
    // an agent goes straight to the right files instead of spending its context window on searching again.
    id: "builtin-map-the-project",
    name: "Map the project",
    symbol: "page",
    description: "Look through the project one folder at a time and write down where things are, so that later conversations go straight to them.",
    work: 'Read the knowledge page "Where things are" (if the workspace has none, make it with add_knowledge and "new_page", to be read when looking for where something is). Take one top-level folder of {place} that the page does not describe yet. Look through it without changing anything. Then write down with add_knowledge, under a heading named after the folder, what it holds, a short line each: its main parts, the files where the important things happen, and the commands that build or test it. Write only what a later conversation needs to know where to look.',
    goOn: 'Is there still a top-level folder of {place} that the page "Where things are" does not describe?',
    questions: [{ key: "place", label: "What should it map?", answer: "the project folder" }],
    needs: "An agent in a workspace, with the project in its project folder.",
  }),
  builtIn({
    id: "builtin-tidy-the-knowledge-base",
    name: "Tidy the knowledge base",
    symbol: "checklist",
    description: "Read the knowledge pages one at a time: merge repeats, settle lines that disagree, and split pages that grew too long.",
    work: 'Read the list of the workspace\'s knowledge pages with read_workspace_overview. Take one knowledge page you have not tidied yet in this conversation. Read it, and the page "Decisions" if there is one. Merge lines that say the same thing. Where two lines disagree, keep the one a later decision or line supports, and ask the person with ask_the_person when you cannot tell. If the page is longer than about {size} characters, move one of its parts into a new knowledge page with add_knowledge and "new_page". Remove nothing that only the person could know is wrong. Say in your summary which page you tidied.',
    goOn: "Is there still a knowledge page you have not tidied in this conversation?",
    questions: [{ key: "size", label: "From how many characters is a knowledge page too long?", answer: "12,000" }],
    needs: "An agent in a workspace, which has the pages.",
  }),
];
