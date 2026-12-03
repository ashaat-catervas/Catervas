---
name: plan-in-files
description: Keep the plan, the findings and the progress of a long, multi-step task in three small files on disk, so the work survives a full context window, a restart or a hand-over to another agent. Use when a task will take many steps or more than one session, when the user asks to "plan in files" or "keep notes as you go", or when you are picking up work someone else started.
license: MIT
---

# Plan in files

A long task outgrows memory. What you decided an hour ago, what you tried that failed and what is left to do are easy to lose when the conversation is summarised, the agent restarts, or another agent takes over. Writing them down as you go turns that memory into something anyone can read.

This skill keeps three files in a folder named `.plan/` at the root of the work, unless the user names another place.

| File | What it holds | When it changes |
| --- | --- | --- |
| `.plan/plan.md` | The goal, how you will know it is done, and the steps, each marked as to do, doing or done | When the plan is made, and when a step starts, finishes or changes |
| `.plan/findings.md` | Facts learned along the way, each with where it came from | Whenever you learn something you would not want to look up again |
| `.plan/progress.md` | A dated log of what was done, what happened and what comes next | At the end of each step, and before you stop for any reason |

## Starting

1. Look for an existing `.plan/` folder first. If it exists, read all three files before doing anything else, and carry on from the last entry in `progress.md`. Do not start a new plan over an old one without asking.
2. If there is none, write `plan.md` before touching anything else:
   - **Goal:** one or two sentences in the user's own terms.
   - **Done when:** the checks that will show the goal is met, such as tests that pass or a page that shows the right thing.
   - **Steps:** a short numbered list. Each step should be small enough to finish and check on its own.
   - **Open questions:** anything you need the user to decide. Ask them now rather than guessing.
3. Show the user the plan and wait for agreement when the task is large or the steps involve changes that are hard to undo.

## Working

- Before starting a step, mark it as doing in `plan.md`.
- When you learn something that matters, add it to `findings.md` with its source: a file and line, a command and its output, or an address. Write the fact, not the search that found it.
- When a step is finished and checked, mark it as done and add a short entry to `progress.md`: the date, what changed, how it was checked, and what comes next.
- When something fails, write what was tried and why it failed in `progress.md`, so neither you nor the next agent repeats it.
- If the plan turns out to be wrong, change `plan.md` and say why in `progress.md`. Do not leave the file describing a plan you are no longer following.

## Stopping

Before you stop, whether the task is finished, the user interrupts, or the context is about to be summarised, make sure `progress.md` ends with:

- where things stand, in one or two sentences;
- the very next action, specific enough that someone new could take it;
- anything left half-done that must not be forgotten.

## Rules

- Keep the files short. They are working notes, not a report; rewrite or trim them when they grow hard to read.
- Never write passwords, keys, tokens or personal data into these files.
- The files describe the work; they never replace checking it. Read the real code or data again before relying on a note that may be out of date.
- Ask the user whether `.plan/` should be kept in version control or ignored, unless the project already shows which.
- When the task is finished, tell the user the folder is there and ask whether to keep it or delete it.
