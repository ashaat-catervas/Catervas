# Catervas brand

This folder holds the Catervas brand kit and the logo files drawn from it. `BRAND_KIT.md` is the kit in words: the one set of words, colours, workspace colours, Cato the character, typefaces, the logo, movement and the voice. The owner approved this brand on 2026-11-16 and brought it up to date on 2026-12-01. It replaced brand kit v2, "Dark Editorial Minimalism", which had replaced the first kit on 2026-11-14.

Headline: **Every project gets its own agent.** Promise: **Nothing from one project reaches another.** In one sentence: **Catervas gives every project you work on its own workspace, with its own AI agent.** Always said: **Catervas provides no AI model. You bring your own account or key.** The older taglines and headlines are retired; `BRAND_KIT.md` lists them.

Positioning: each project gets its own workspace, with its own GitHub account, connections, skills, files and history, and nothing crosses between workspaces. Never describe Catervas as running many agents, agents side by side or a team of agents, and never claim a "secure sandbox". Catervas provides no AI model: people bring their own keys and sign-ins. The maintainers keep the message and what may and may not be claimed in their own notes; `BRAND_KIT.md` and the landing page follow it.

## What is here

| File | What it is |
| --- | --- |
| `BRAND_KIT.md` | The brand kit, in short form for whoever changes the code |
| `logo-mark.svg` | The mark alone. The large piece takes the colour of the text around it; the small square is Catervas yellow |
| `mark-dark.svg` | The mark alone for dark pages, with no tile: Paper and Catervas yellow on a see-through background, for places where the text colour cannot be passed in, such as a slide, a video or another site |
| `mark-on-white.svg`, `mark-on-dark.svg` | The mark on a Paper tile and on an Ink tile |
| `lockup.svg`, `lockup-light.svg` | Mark, divider and word, for dark and light pages |
| `lockup-horizontal.svg`, `lockup-horizontal-light.svg` | Mark and word side by side, for dark and light pages |

## Where the brand is used

- **The dashboard** takes its colours from `packages/web/src/styles.css`, which follows this kit, and `packages/web/DESIGN.md` describes how the dashboard uses them.
- **The company website**, catervas.com, follows the same kit.
- **The guide** at https://docs.catervas.com, built from `site/`, follows the same kit: its light and dark themes match the dashboard's.

The logo files with the word Catervas draw it in Schibsted Grotesk Bold, with the letters as outlines, so they look the same on every computer. `node scripts/make-lockups.mjs` draws them again from the typeface.
