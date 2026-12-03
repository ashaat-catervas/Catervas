# The Catervas website

This folder is the public website at https://docs.catervas.com: the landing page and the user guide. It is built with [VitePress](https://vitepress.dev) from the Markdown files here, and it is a static site, so there is no sign-in and nothing running behind it.

## Where things are

| Path | What it is |
| --- | --- |
| `index.md` | The landing page |
| `guide/` | The user guide, one Markdown file per page |
| `.vitepress/config.mts` | The site's title, top bar and sidebar. A new guide page must be added to the sidebar here |
| `.vitepress/theme/` | The look of the site, from the brand kit in `docs/brand` and the same as the dashboard's: Paper and Ink in a light theme and a dark one, Link blue for links, an Ink main button, Space Grotesk headings, and Geist and Geist Mono. `Landing.vue` draws the landing page and `brand.css` holds the colours and its styles. |
| `public/` | Files served as they are, such as the logo |

## Working on it

From the root of the repository:

```bash
pnpm install
pnpm --filter @catervas/site dev
```

This serves the site at http://localhost:5173 and reloads it as you edit. To build it as it will be published:

```bash
pnpm --filter @catervas/site build
```

The build fails if one page links to another that does not exist. The same build runs in CI on every pull request.

## Writing the guide

Write for someone who has never used Catervas and has no training in programming. Use the words the dashboard uses, so a reader can find each button. Leave out the record of what has been tested and how; that is kept in the maintainers' own notes, not in the guide. When a change alters what a user sees or can do, update the matching page here in the same pull request.

## How it is hosted

Where the site is hosted, how its hosting is set up and how to connect it again are described in the private operations repository, `Catervas/catervas-ops`.
