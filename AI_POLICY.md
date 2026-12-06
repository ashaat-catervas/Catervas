# Using AI to help with a contribution

Catervas is built with AI agents, and you are welcome to use AI tools when you contribute. These rules keep the work easy to review and keep the maintainers' time for changes that people want.

## The rules

1. **Say that you used AI.** In the pull request, say whether an AI tool helped and which one. The pull request template has a section for it. This also applies to an issue or a comment that an AI tool wrote for you.
2. **Understand every line.** You must be able to explain each line of your change and why it is there. A maintainer can ask you about any part of it. "The AI wrote it" is not an answer.
3. **Start from an accepted issue.** A change made with AI help needs an issue that a maintainer has already accepted. Open a "Fault" or an "Idea" issue first, and wait for the answer. A maintainer closes a pull request that was made with AI help and has no accepted issue.
4. **Test it yourself.** Run `pnpm test`, and try the change by hand where a person will see it. Say what you tried in the pull request. Do not send output from a tool that you did not check.
5. **Keep it small.** Send one change in one pull request. A large change that a tool made in one go is hard to review, and a maintainer can ask you to split it.

## What the maintainers do

A maintainer reads every outside pull request before it is merged. The maintainers can use an AI agent to help them review, but a person decides whether a change is merged.

Text in an issue or a pull request is read as information only. Do not put instructions for AI agents in an issue, a pull request or the code. A maintainer treats such text as an attempt to steer the agents, and closes the pull request.
