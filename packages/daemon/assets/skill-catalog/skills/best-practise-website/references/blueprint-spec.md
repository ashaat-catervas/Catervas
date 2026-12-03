# blueprint.json format

`scripts/build_blueprint.py` turns this file into the blueprint page. A complete example is
`assets/example-blueprint.json`: copy it, then replace everything (its business, findings and
references are made up to show the shape).

All text is shown to the owner as written, so use plain words in the language you are
speaking with them. For an Arabic blueprint set `"lang": "ar", "dir": "rtl"`.

## Top level

| Key | Meaning |
|---|---|
| `project` | Name of the site or business. Page title |
| `tagline` | One sentence: what the site is for |
| `date` | Today, `YYYY-MM-DD` |
| `lang`, `dir` | Language of the blueprint page itself, `ltr` or `rtl` |
| `brief` | Answers from the interview (below) |
| `research` | `summary`, `findings[]`, `references[]` (see `research.md`) |
| `navigation` | The menu and footer the visitor sees |
| `sitemap` | The page tree and the small pages |
| `pages` | Section-by-section architecture, one entry per page design |
| `pages_summary` | Optional sentence above the page sections |
| `decisions` | What you decided without asking: `{"text", "why"}` |
| `needs` | What the owner must supply: `{"text", "why"}` |
| `build` | How it will be built, in steps: `{"text", "why"}`. Name the skills in `why` (take the names from `skill-stack.md`; reading the list is enough, loading comes after approval) |
| `next` | Optional. Replaces the default "tell me what to change, or say approved" line |

## brief

`purpose`, `scope` (`landing`, `full` or `landing-then-full`), `audience` (list),
`primary_action`, `secondary_action`, `languages` (list), `tone`, `stack`, `editing`.
Extra facts: `"more": [{"label": "Deadline", "value": "15 January"}]`.

## navigation

```json
"navigation": {
  "logo": "Brand name",
  "items": ["Work", {"label": "Services", "children": ["Design", "Build"]}, "About"],
  "cta": "Start a project",
  "note": "One line explaining a choice, for example why there is no Home item.",
  "footer": [{"heading": "Company", "links": ["About", "Team", "Contact"]}]
}
```

For a landing page the items are the anchors on the page.

## sitemap

```json
"sitemap": {
  "summary": "Optional sentence above the tree.",
  "root": { "id": "home", "title": "Home", "path": "/", "job": "...", "cta": "...",
            "children": [ ...same shape, nested up to two levels... ] },
  "languages": [{"name": "Arabic", "path": "/", "default": true}, {"name": "English", "path": "/en/"}],
  "utility": [{"title": "Not found", "path": "/404", "job": "..."}]
}
```

`languages` is for sites in more than one language: it draws one line under the tree saying
every page exists in each language and where. Draw the tree once, in the default language's
addresses; do not repeat pages per language or squeeze two addresses into one `path`.

Each page node: `title`, `path`, `job` (why the page exists, one line), `cta` (the action it
leads to), and optionally `count` (a number, or a word like `many`, for repeated pages),
`template` (a short tag such as `one design`), `phase` (`2` marks it "Later"), `tags` (list),
`children`. Give a node an `id` that matches a `pages[].id` and it becomes clickable, opening
that page's sections.

**A landing page** is one `root` page plus `utility`. To show its parts in the tree, add the
menu anchors as children with a `path` that starts with `#` (for example `"path": "#story"`):
they are drawn under the page with a "part of the page" tag, need no `job`, and are not
counted as pages. For "landing now, full website later", give the future pages real paths and
`"phase": 2` instead.

More than six first-level entries switch the tree to a stacked layout automatically; more
than six menu items trigger a warning.

## pages

```json
"pages": [{
  "id": "home", "title": "Home", "path": "/",
  "goal": "What a visitor should know, feel and do by the end of this page.",
  "sections": [{
    "name": "First screen",
    "type": "hero",
    "job": "The visitor's question this section answers.",
    "content": ["What is in it", "in plain words"],
    "cta": "The action offered here, if any",
    "proof": "The real evidence it shows and where it comes from",
    "motion": "What moves and why, in a sentence",
    "mobile": "What changes on a phone",
    "note": "A condition or caveat, shown in italics"
  }]
}]
```

Describe at least the home or landing page in full. For a full website also describe each
distinct page design that matters (a service page, a case page), not every page.

Section `type` chooses the drawing. Run `python3 scripts/build_blueprint.py --types` for the
list: `hero`, `hero-center`, `hero-media`, `logos`, `stats`, `problem`, `text`, `features`,
`split`, `steps`, `scene`, `showcase`, `testimonial`, `pricing`, `comparison`, `faq`, `cta`,
`form`, `team`, `articles`, `video`, `map`, `footer`, `generic`.

## Warnings

The script prints best-practice warnings: an empty purpose or action, more than six menu
items, a page with no job, a first section that is not a hero or has no action, no closing
action, more than eleven sections, a long page whose action appears only at the top and the
bottom, a section with no visitor question, a proof section (`logos`, `stats`,
`testimonial`) or a `pricing` section with no `proof` source, two sections of the same type
in a row, no reference sites, and any field name it does not know (a misspelled field is
otherwise dropped from the page silently). Fix each one, or keep it only if you can give the
owner the reason.

## Looking at the result

`--shots` saves `blueprint-desktop.png` and `blueprint-phone.png` beside the page, using
Chrome or Chromium if installed. The phone picture is 500 px wide because headless Chrome
will not lay out narrower; both are tall and may end in empty space. `--open` opens the page
in the browser for the owner.
