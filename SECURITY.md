# Reporting a security problem

Please do not report a security problem in a public issue, a pull request or a discussion, because that tells everyone about it before it is fixed.

Report it privately instead, through GitHub: open the repository's **Security** tab and choose **Report a vulnerability**. Only the maintainers can read what you send there.

Tell us what you found, how to make it happen again, which version of Catervas you used (the `version` in `package.json`, or the commit), and on which operating system. If you know what an attacker could do with it, say so.

## What happens next

We will answer within seven days to say that we have your report. We will tell you whether we can confirm the problem, keep you told while it is being fixed, and agree with you on the day it is made public. If you would like to be credited, say how you would like to be named.

## What counts

Catervas runs on your own computer and keeps each agent apart from the others: its own home folder, project folder, sign-ins and history. These are examples of what we want to hear about:

- One agent reaching another agent's sign-ins, keys, files or conversations, where Catervas says it cannot.
- The dashboard or its programming interface being reached without the dashboard's sign-in token, or from another computer.
- A secret being written somewhere it should not be, such as a log, a backup in plain text or a file an agent can read.
- A Docker agent getting out of its container.

A local agent runs as your own user account, so a local agent that reads your other files is known and documented, not a fault. Faults in the agent programs themselves, such as Claude Code or Codex, belong with their makers.

## Supported versions

Catervas is released, as version 0.1.0. Fixes go into the newest version on `main` only.
