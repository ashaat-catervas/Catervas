# Contributing to Catervas

This page is for people who want to change Catervas. [`AGENTS.md`](AGENTS.md) holds the same working rules, written for AI agents and people together. Before you change anything, read the user guide at [docs.catervas.com](https://docs.catervas.com), which describes what Catervas does and how a person uses it.

## What you need and how to set up

You need Node.js 22 or newer and pnpm. Docker is also needed for the tests that run agents in containers.

```
pnpm install         # fetches everything the project depends on
pnpm test            # builds the project, then runs every test
pnpm check-package   # installs the finished package into an empty folder and runs an agent from it
pnpm package         # writes release/catervas-<version>.tgz
```

`pnpm test` takes a few minutes. Run `pnpm check-package` when you change how Catervas is built or what it depends on.

## How the repository is laid out

Each folder under `packages/` is a separate piece of the product:

- `core` holds the shared types and rules that every other package uses.
- `adapters` holds the descriptions of the harnesses (the programs that wrap an AI model, such as Claude Code or Codex) and the code that translates what they say into Catervas's own events.
- `runner` is the small supervisor that starts one agent's harness and keeps it going when the daemon stops.
- `runtimes` holds the drivers that start a runner, either directly on this machine or inside a Docker container.
- `daemon` is the background process that stores state, launches agents and serves the dashboard.
- `cli` is the small `catervas` command that starts and stops the daemon and checks the setup.
- `web` is the dashboard that you open in a browser.

Outside `packages/`, `docs/` holds the guide to adding a harness, the specs and the notes on past work, `scripts/` holds the programs that build and check the installable package, and `site/` holds the user guide, published at https://docs.catervas.com, and its landing page. `site/README.md` describes how to work on it.

## How a change reaches users

The repository has three long-lived branches:

- `development` is where every change lands first. It is the branch GitHub shows first. After each merge, the merged code is published as a test package, which anyone can try with `npm install -g catervas@next`.
- `main` holds released code. Each release of `catervas` on npm comes from it.
- `production` is the code the hosted service runs. It takes no pull requests.

To send a change:

1. Make your branch from an up-to-date `development`.
2. Keep the pull request about one thing, and run `pnpm test` before you push.
3. Open the pull request against `development`. Say what changed, why, and what was tried by running it.
4. GitHub runs the tests, and a maintainer reviews the change and merges it.

When `development` is ready, a maintainer opens a release pull request from `development` into `main`. An urgent fix goes on a `hotfix/` branch made from `main`, into `main`, and `main` is then merged back into `development`. Nobody pushes to `development`, `main` or `production` directly, and GitHub enforces these rules. The rules are in [`.github/rulesets/`](.github/rulesets/README.md), and the exact steps for agents are in [`AGENTS.md`](AGENTS.md).

## Checking your work

The tests use a stand-in harness, so that they need no model and no account. The stand-in does not behave like a real harness in every way, and real runs have found faults that the tests missed. When your change touches how agents are started, stopped, talked to or signed in, also try it with a real harness where one is installed. Then say in your pull request what was tried for real and what was not. If a real run shows that the stand-in was too forgiving, teach the stand-in the real behaviour. The full guidance is in the "Checking your work" section of [`AGENTS.md`](AGENTS.md).

## Where documents live

Documents about the repository are kept in the repository and updated in the same change as the code they describe. These are `README.md`, `CONTRIBUTING.md`, `AGENTS.md` and `docs/ADDING_A_HARNESS.md`. To add support for another harness, follow [`docs/ADDING_A_HARNESS.md`](docs/ADDING_A_HARNESS.md).

The user guide on the public website is kept in `site/guide/` and updated in the same change as the code it describes.

## Reporting problems and asking for features

Open an issue on GitHub for a fault or an idea. Say what you did, what you expected and what `catervas doctor` printed, and remove any keys or dashboard links from what you paste. A security problem is never reported in an issue: follow [`SECURITY.md`](SECURITY.md) instead.

## The licence of what you contribute

Catervas is licensed under the [MIT License](LICENSE). Whatever you send in a pull request is given under the same licence, unless you say otherwise in the pull request. Do not send code or text that you may not give under it.

## Rules that always apply

- The maintainers keep the record of design decisions in their own notes, outside this repository. If your change departs from how Catervas works today, say so in the pull request and explain why, so that it can be talked over before it is merged.
- Never skip, disable or delete a test to make the checks pass.
- Do not add a dependency, a service or a credential requirement without the maintainers' agreement.
- Never commit secrets: no tokens, keys, credential files or `.env` files.
