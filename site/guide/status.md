# Project status

Catervas has not had its first release yet. Most features are built, and an automatic test suite runs the whole product against stand-ins for the agent programs, so that the tests need no account or model. Many features have also been tried with real Claude Code and Codex agents on Linux.

## What has not been tried against the real thing yet

Some parts have so far only been run against stand-ins that behave the way each service's documentation describes:

- **GitHub sign-in** has not been run against GitHub itself.
- **Discord** and **Slack** have been tested against stand-ins, not against the real services.
- **Voice typing** has been tested in a real browser with stand-ins for the speech services, but not with a real voice.
- **macOS** has not been fully tried. Everything so far has been run on Linux.
- **Hermes** is supported from its documentation but has not been run through Catervas yet. **OpenClaw** is listed but cannot be run yet, because it runs as a background service that needs a connection of its own.

## Catervas in the cloud

A version of Catervas that runs in the cloud is being tested, with invited people only. It is not open to sign up for, and the version you run on your own computer does not depend on it. Like the version on your computer, it provides no AI model: each workspace uses its own model key or your own sign-in.

## Planned for later

- Publishing Catervas to npm, so it installs with one command.
- More than one user account.

If something does not work for you, please say so in [Catervas's issues on GitHub](https://github.com/ashaat-catervas/Catervas/issues).
