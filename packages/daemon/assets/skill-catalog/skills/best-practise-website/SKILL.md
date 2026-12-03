---
name: best-practise-website
description: Plan and build a best-practice website from zero, using a process distilled from four shipped production sites. Asks what the site is for and whether it should be a landing page or a full website, researches best practice and award-level references (Awwwards and similar), shows the site map and the landing-page section architecture as a designed HTML page for approval, then loads the full UI/UX skill stack and builds the site. Use this whenever the user asks to make, create, build, plan or start a new website, landing page, portfolio, company or agency site, online shop front or product page, asks for a sitemap, site structure or section plan, says "best practise website" or "best practice website", or wants a new client site done properly, even if they do not name this skill. For small edits to an existing site, use the project's own skills instead.
---

# Best practise website

Build a website the way a good studio does: understand the job, look at what works, agree the
structure on one page, then design and build with the full skill stack. The order matters.
Most weak sites come from starting with visuals before anyone agreed what the site is for and
which pages and sections it needs; most wasted days come from polishing a structure the owner
would have changed in one look.

**Skill root:** the folder containing this file (`$SKILL` below; use its absolute path).

```
$SKILL/
├── scripts/build_blueprint.py      draws the blueprint page from blueprint.json
├── assets/example-blueprint.json   full example of the file format
└── references/
    ├── interview.md                the questions, and what not to ask
    ├── research.md                 where to look, what to record
    ├── architecture.md             site map and section rules, playbooks by purpose
    ├── blueprint-spec.md           the blueprint.json format
    ├── skill-stack.md              every design and build skill, and when to load it
    ├── lessons-from-our-sites.md   what the four sites taught: approved, rejected, proven
    └── quality-gates.md            checks before showing and before launch
```

## The flow

| Step | What happens | Stops for the owner? |
|---|---|---|
| 1. Brief | Read what exists, then ask purpose, scope and the few things only the owner knows | Yes, short |
| 2. Research | Best practice for this kind of site, award-level references, the neighbours | No |
| 3. Architecture | Site map, menu, and sections for each key page | No |
| 4. Blueprint page | One HTML page showing all of it, opened in the browser | **Yes: approval** |
| 5. Skill stack | Load the design skills in order and set the direction | No |
| 6. Build | Section by section, with early screenshots | Shows progress |
| 7. Checks | Slop audit, phone, languages, speed, search, forms | Reports |

Do not skip ahead. In particular, write no page code before the blueprint is approved: the
blueprint is cheap to change and the site is not.

## Step 1: the brief

Read `references/interview.md` and follow it. In short:

- First read what is already known (the request, the project folder, memory, the current
  site). Never ask for something that is already written down.
- Ask the **purpose** first, then **landing page or full website** (with your recommendation),
  the one action a visitor should take, and the languages. Then what material exists, who
  edits later, the feel, and technical limits. Use the question dialog, two short rounds at
  most, then one optional free-text message for the name, liked and disliked sites,
  competitors and deadline.
- After that, stop asking. Decide the rest yourself and record each decision with its reason
  so the owner can overrule it on the blueprint page.

Facts are never assumed: numbers, client names, logos, quotes, prices, team. Missing facts go
under "What we need from you".

## Step 2: research

Read `references/research.md`. Find about six best-practice findings for this type of site
and four to six reference sites you actually opened: award galleries (Awwwards first, then
Godly, SiteInspire, Land-book, Lapa Ninja, One Page Love), usability evidence (Nielsen Norman
Group, Baymard for shops, web.dev), and three to five direct competitors in the audience's
language and region. For each reference record what we take and what we leave. Ideas only;
nothing is copied.

One pass, inline or one research agent. If the web cannot be reached, say so on the blueprint
and work from `architecture.md` and `lessons-from-our-sites.md` rather than inventing
references.

## Step 3: architecture

Read `references/architecture.md` and `references/lessons-from-our-sites.md`. Then decide:

- **The site map.** One job and one action per page, five or six menu items at most plus the
  action button, two levels deep, repeated pages shown once as a template, the small pages
  (not found, privacy, thank-you), language addresses, and phase 2 for pages that have no
  content yet. For a landing page: the one page, its anchors, and the small pages.
- **The sections of each key page.** Each section answers one question the visitor has, in
  the order they ask it. For every section write its question, its content, its action, the
  real proof it uses, what moves, and what changes on a phone. One signature moment per page.

- **The stack and the build steps.** Choose the stack now, from the table at the end of
  `lessons-from-our-sites.md` unless the brief fixes one, because the blueprint states it.
  Skim `references/skill-stack.md` for the names of the skills each build step will use, so
  the blueprint can say how the site will be built. Only read the list at this point; the
  skills themselves are loaded in Step 5, after approval.

Start from the playbook that matches the purpose, then bend it to the research and to the
owner's real material. When no playbook fits exactly, combine the two nearest and say so. A
playbook pasted unchanged is a template site.

## Step 4: the blueprint page

Write the plan as `blueprint.json` (format in `references/blueprint-spec.md`, example in
`assets/example-blueprint.json`) and draw it:

```bash
python3 $SKILL/scripts/build_blueprint.py <project>/docs/blueprint/blueprint.json --open
```

- Put it in the project at `docs/blueprint/`. If there is no project folder yet, create one
  (for example `~/Documents/<site-name>/`) and tell the owner where it is.
- The page shows the brief, the research, the menu as visitors will see it, the site map as
  a tree, each key page as a numbered run of sections with a small layout drawing, the
  decisions you made, and what the owner must supply. It is one self-contained file that
  works offline, on a phone, in light and dark, and right-to-left.
- The script prints best-practice warnings. Fix them, or keep one only when you can tell the
  owner why it does not apply here.
- Deliver it as a local file opened in the browser. Do not publish it to a hosted page: a
  client's brief and structure are private, and the owner keeps deliverables on their machine.
- Look at the page yourself before pointing the owner to it. Adding `--shots` saves a desktop
  and a phone-width screenshot beside the page for exactly this (leave out `--open` until you
  have looked).

Then stop and ask for approval in two or three plain sentences: what you recommend, the one
or two choices you are least sure about, and where the file is. When the owner asks for
changes, edit `blueprint.json`, rebuild, and show it again. The approved blueprint is the
contract for the build; later changes to pages or sections go through it too.

## Step 5: load the skill stack and set the direction

Read `references/skill-stack.md`. It lists every design and build skill used on the four
sites, the step each one serves, and which wins when two disagree. Load them at the step they
serve; the core kit comes first and in this order:

1. `frontend-design`
2. `find-skills` (look for a skill specific to this niche; vet before installing)
3. `design-taste-frontend`
4. `impeccable` (`init`, then `shape` for each surface)

Then the lead art-direction skill for this kind of site (usually `awwwards`), the foundations
(`web-typography`, `better-colors`, `refactoring-ui`), and `no-ai-design-slop` as a standing
gate. Hand every skill the brief and the approved blueprint, so none of them restarts the
interview or re-plans the structure.

Write the direction into the project as `PRODUCT.md` and `DESIGN.md` before building: the one
idea, where it comes from in this brand, the palette and its source, the typefaces (including
the Arabic one if needed), the motion verb, and the signature moment. The idea must come from
something only this brand has: its product, its mark, its people, its place.

## Step 6: build

- Use the stack the approved blueprint names. If the build shows it was the wrong choice,
  say why and change the blueprint first.
- Build the first screen and one more section, take real screenshots at phone and desktop
  width, run the slop audit on them, and show the owner. Direction problems are cheapest to
  find here.
- Then go section by section in blueprint order. Real content or a clearly marked
  placeholder; never invented proof.
- Motion comes after layout and content hold up as still frames. Load the motion skills when
  you reach a planned moment, and read the motion lessons first.
- Languages, right-to-left, the phone layout, search basics and speed are built in from the
  first section, not added at the end.
- Keep a short running note in the project: what is done, what is still demo, what the owner
  owes.

Expect the owner to react section by section. When a section is rejected, rebuild that
section; when the direction is rejected, go back to Step 5 rather than patching.

## Step 7: checks and handover

Read `references/quality-gates.md` and run it at the size the site deserves. Before the owner
sees a design: blueprint match, slop audit, one focal idea per screen, real content, looked at
by scrolling on phone and desktop in every language. Before launch: links, forms proven to
deliver, access, languages, search and AI files, speed, safety, handover note.

Report what was checked and what was not. Nothing is deployed, committed or pushed until the
owner asks.

## Principles that hold through every step

- **Purpose before pixels.** Every page and section can state its job in one line.
- **Brand-owned ideas.** One focal idea per screen, made from this brand's own material.
- **Real or absent.** No invented numbers, logos, quotes or people.
- **Show early.** A picture the owner can react to beats a perfect plan they never saw.
- **Decide, then disclose.** Ask only what only the owner knows; decide the rest and list it.
- **Plain words.** Explain choices to the owner without jargon.
