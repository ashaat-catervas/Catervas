# Loops

A loop is one piece of work that an agent does again and again, checking after each time whether to go on. A good example is "take the most urgent card in To do and do it, as long as there are cards in To do". Each time through is called a round.

A loop sits between the two other ways an agent works by itself. A job wakes up on a schedule, such as every weekday at 09:00, and goes through its steps once. A [goal](/guide/workspaces#give-the-workspace-s-agent-a-goal) keeps the workspace's agent working until it reports that the goal is reached. A loop starts when you press **Start**, runs one round after another with no schedule, and ends by itself when its question is answered no.

## The Loops tab

Open an agent and press **Loops**, beside **Skills** at the top of its page. On a phone, the same tab is in the agent's **⋯** menu. The tab lists the agent's loops. Each row shows the loop's name, how it stands (**Stopped**, **Running**, **Waiting for the agent**, **Waiting for you**, **Finished** or **Failed**), which round it is on, how long it has worked, and the agent's summary of the last round.

## Making a loop

The **Loops** tab opens on a box where you can describe a loop straight away. Below it are the agent's loops and the templates. There are three ways to start, all on that one screen.

**From a template.** A template is a ready-made loop that you read and change before saving it. Catervas comes with twelve:

| Template | What it does |
| --- | --- |
| Clear the board | Does the cards in one column of the board, the most urgent first, until the column is empty. |
| Fix the bugs | Takes each card labelled as a bug, finds the cause, fixes it and opens a pull request. |
| Triage new cards | Gives each new card labels and a due day, asks about anything unclear, and puts the column in order. |
| Investigate bug reports | Finds the cause of each bug report without changing code, writes it on the card, and gives the card to whoever should fix it. |
| Tidy the board | Finds cards that are stuck in Doing, have no description or are past their due day, and fixes them or asks whoever can. |
| Write release notes | Writes a short note for customers about each finished card, on a page of release notes. |
| Split cards by platform | Makes one card for each platform, such as web and phone, where a new card's work differs between them. |
| Make the tests pass | Fixes one failing test each round until every test passes. |
| Work through GitHub issues | Fixes the open issues with one label, one pull request each. |
| Review open pull requests | Reviews each open pull request it has not reviewed yet, without merging anything. |
| Map the project | Looks through the project one folder at a time and writes down on the knowledge page Where things are what each folder holds, so that later conversations know where to look. |
| Tidy the knowledge base | Reads the knowledge pages one at a time, merges lines that repeat, settles lines that disagree, and splits pages that grew too long. |

Some templates ask a question or two first, such as which column of the board to work through, and fill your answer in wherever it belongs. Each template says what it needs to be of use, such as a GitHub account for the agent. After the questions, you see the whole loop and can change anything before you press **Save the loop**.

**By drawing.** Press **Write it yourself**, under the box. The loop is drawn as its two steps side by side: **Do the work**, then **Go on?**, with an arrow back to the work when the answer is yes and an arrow to **Finished** when it is no. Press a box to write its words:

- **Do the work** says what the agent does in one round, such as "Take the most urgent card in To do, move it to Doing, do it, and move it to Done."
- **Go on?** is the yes-or-no question the agent answers after each round, such as "Are there still cards in To do?" Yes starts the next round; no finishes the loop.

**In words.** Write what you want in the box at the top of the tab, such as "check the board and do the cards by urgency, as long as there are cards in To do", and press Enter or **Ask … to write it**. The agent writes the name, the work and the question in a new conversation called "Writing a loop", and the loop appears on the tab. Read it and press **Change** to correct anything before you start it. You can also ask the agent for a loop in any chat. An agent that was already running before Catervas was updated learns to write loops once it is restarted.

A saved loop is stopped. Nothing runs until you press **Start**.

## Your own templates

A loop that works well can be kept as a template of its workspace. Open the loop with **Change** and press **Save as template**, then give the template a name, a line saying what it is for, and a symbol picked from the row of symbols under them. Every agent of the same workspace then finds it on the **Loops** tab, above the ten that come with Catervas. Agents in no workspace share their templates with each other. Nothing crosses from one workspace to another.

A template keeps the loop's work, its question, its limits and how hard it thinks. It does not keep whether the loop was going, its rounds or its conversation. **Edit details** on a template's row changes its name, description or symbol; to change what it fills in, change a loop and save it as a new template. **Delete** removes it, and loops already made from it stay as they are.

## While a loop runs

Every round of one loop happens in one conversation of its own, named "Loop ·" and the loop's name, so you can read what was done in each round. Press **Conversation** on the loop's row to open it.

**Stop after this round** ends the loop once the round under way is finished, so no work is left half done. Once you have pressed it, **Stop now** ends the loop straight away and cuts the round short.

If the agent could not do a round, the loop does not try again by itself. It waits for you in **Waiting on you**, with what went wrong, and you choose **Try again** or **Stop**.

An agent runs one loop at a time, and does one thing of this kind at a time: while a loop runs, a job of the same agent that wakes up waits until the loop has ended, and then runs. A loop that is waiting for your answer still holds its agent, so answer it or stop it when you want the agent's jobs to go ahead.

A loop starts straight away, even while the agent is answering you in another conversation. It works in a new conversation of its own, beside the ones already going, and leaves them to finish. Both work in the same project folder, so keep that in mind if you ask the agent to change the same files at the same time. A job that wakes up still waits until the agent is free.

## When a loop stops to ask you

So that a loop never runs for ever, it stops after **20 rounds or 2 hours of work**, whichever comes first, and asks you in **Waiting on you** whether to go on. **Go on** lets it run for as many rounds and hours again; **Stop** ends it. Time spent waiting for your answer does not count as work. When the time runs out in the middle of a round, that round's work is paused and carried on if you say go on.

You can change both numbers for every loop in **Settings**, under **Loops**, and for one loop under **When it stops to ask you** when you change it. In the cloud, only the second way is offered yet; see [Loops in the cloud](#loops-in-the-cloud). A loop set to **As in Settings** follows Settings from its next start.

## How hard it thinks

A loop's rounds think as hard as the agent is set to, unless you choose another level under **How hard it thinks**. This differs from a job, whose runs are at low effort unless you choose otherwise, because a loop usually does real work, such as cards on the board, round after round. A higher level takes longer and costs more with the model's maker.

## Loops in the cloud

An agent in the cloud Catervas has the same **Loops** tab, with the same templates, and its loops run the same way. A sleeping agent is woken for a loop's first round, as it is for a job. One thing is different: the cloud has no **Settings** page yet, so every loop there stops to ask you after 20 rounds or 2 hours of work, unless you give that loop limits of its own under **When it stops to ask you**.
