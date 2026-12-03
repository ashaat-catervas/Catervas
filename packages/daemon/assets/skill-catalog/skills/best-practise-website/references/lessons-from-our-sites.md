# Lessons from the sites we already built

Four shipped sites taught these rules: an AI product's landing page in three languages, an
academic expert's full site with an editor, a developer's portfolio in two languages, and a
bilingual agency site with a dashboard. Each rule below cost at least one rejected version.
Treat them as proven practice from real client feedback; they outrank generic advice from any
design skill. If the person you are building for has stated their own taste, theirs comes
first.

Contents: the four sites in brief · what was approved and rejected · content · motion ·
languages · editing · search · speed · forms · checking the work · working method · stack

## The four sites in brief

| Site | Kind | Built with | The one idea |
|---|---|---|---|
| AI product | Product landing, 3 languages | React + Vite, pre-rendered per language, served from the app | Only chat things move: real conversations play in a phone |
| Academic expert | Full site with editor, 58+ pages | Astro static + GSAP, small password editor saving JSON | A filmed hand holds a live card; the cursor moves the hand |
| Developer portfolio | Personal portfolio, 2 languages, editor | Astro static + GSAP, own editor through GitHub | An illustrated character follows the cursor; projects as a speaker's programme |
| Agency | Agency site, 2 languages, full dashboard | Laravel API + React front end, block-based dashboard | Marks taken from the wordmark settle into a rising chart ending in an exclamation mark |

In all four, the focal idea was built from something that belongs to that brand alone: its
product, its owner's face, its logo mark. None of them was a stock effect.

## What was approved and what was rejected

Approved:
- One focal idea on the first screen, with headline, one sentence and one button around it.
- A palette taken from the brand's own material (a key image, the logo), with one accent and
  one counterweight. One site ended on plum, persimmon and jade; one on ember; one on a red
  taken from its character's backdrop.
- Literal pictures people understand at a glance: characters, real places, real screens.
- Scroll scenes that feel cinematic and satisfying, where scrolling itself reveals things.
- Sections that fill the screen, with their content scaled up to fill it.

Rejected, with the client's words where there were any:
- A label pill above the hero headline ("looks AI generated").
- Outlined hollow headline text, and several decorative layers at once ("a lot of
  distractions").
- Violet-to-cyan gradients with glass cards ("AI slop").
- A light, minimal, generic landing page ("worst landing page").
- Abstract data pictures that need explaining ("it's not clear"). Replaced by mountains,
  characters and flags.
- Generated-looking 3D art, and AI images where a real project screenshot exists.
- A patch pass over a design that was wrong at the root ("you made things worse"). When the
  direction is wrong, rebuild from zero instead of polishing.
- The same scroll scene on two pages ("duplicated").
- A page-wide wordmark in the footer ("too big and distracting").
- Too much of the brand mark ("too many of them"): the signature belongs in one place.
- A plain loader ring ("boring and old style").
- Tabs and buttons people must click to see content, and busy motion in several rows.
- Pairing a tall list with a one-row element in two columns ("unbalanced"): stack them.

## Content

- Real or absent. No invented statistics, client logos, testimonials, prices or awards.
  Unknown facts become clearly marked placeholders and a line in "What we need from you".
- Demo text and demo figures must never reach the live site. Keep a script that removes them.
- Respect the owner's content rules as build checks, not memory. One of the sites fails its
  build if a banned word or a missing page title appears. A rule checked by a script holds.
- Use the owner's exact names and spellings.
- Order the content by what the owner wants to be known for (for the academic: talks first,
  then projects, then research).

## Motion

- Snappy beats smooth. Reveals at most 0.8 seconds. Slow smooth scrolling on reading pages
  felt "too laggy": keep smooth scroll for the one cinematic page, or leave it out.
- An intro plays once per session, can be passed, and lasts about five seconds at most. Two
  seconds read as too fast, eight as too slow. It should be made of the brand, not a spinner.
- Held scroll scenes: one scroll moves exactly one item, starts at once, and a second scroll
  counts immediately. Test with a real wheel and a real swipe.
- One scroll engine, one owner per property. A CSS transform animation on an element that
  GSAP also moves leaves it stuck in the wrong place.
- Reduced motion shows the final state straight away. It is designed, not an afterthought.
- Video scrubbed by cursor or scroll needs every frame as a keyframe, in H.264. Cut frame
  rate before resolution, and fetch the whole clip before scrubbing so seeks do not stall.
- Heavy libraries load only when needed. three.js is never in the first bundle.
- Judge motion in real time (a screen recording), not from scrubbed frames: scrubbing hid
  three real bugs once.
- Generic cursor followers, magnetic buttons, marquees and hover zooms read as template
  effects. A cursor made from the brand's own mark was accepted; a generic one was not.

## Languages and right-to-left

- Each language has its own address (`/`, `/en/`, `/fr/` or `/ar/`), is pre-rendered, and
  the pages point at each other for search engines (hreflang).
- Arabic is designed, not flipped: no letter spacing, taller lines, an Arabic typeface
  chosen on purpose (Readex Pro, IBM Plex Sans Arabic), headings split by words, never by
  letters, because letter splitting breaks joined script.
- Use logical CSS (`margin-inline`, `inset-inline`). Do not redeclare grid columns for
  right-to-left: the grid already mirrors, and a second rule silently breaks the layout in
  Arabic only.
- Mirror direction of motion and arrows; keep code, numbers and addresses left to right.
- Asset paths are absolute, or they break under `/ar/`.
- Check every page in every language by eye. Bugs here appear in one language only.

## Editing after launch

- Decide early who edits. A static site with content in JSON files and a small editor was
  enough for a person's site; an agency with a team needed a real dashboard.
- Owners edit daily once they can. Pull their content down before every change and never
  overwrite it from the local copy.
- The editor is a product: plain labels, a button that jumps to the first problem, live
  preview, undo. A generic off-the-shelf editor was replaced because it was unpleasant.
- Every field in the editor must change something visible. Test by filling each field with a
  unique marker and searching the rendered pages for it.

## Search and AI answers

Built in from the start on every site, not added at the end:
- title, description and one main heading per page; share image per page;
- `robots.txt`, a sitemap with dates, `llms.txt` (and a full-text version when there are
  articles);
- structured data that matches the site: Person, ProfessionalService, Article, FAQ;
- old addresses redirected one by one when replacing a site;
- preview and staging copies hidden from search by host, so the real domain is never hidden
  by mistake;
- the site registered with Google Search Console and Bing after launch.

## Speed

Targets reached on these sites: phone Lighthouse 90 or more, largest content visible within
2.5 seconds, layout shift near zero. What got them there:
- fonts hosted with the site and preloaded;
- images in several sizes with the right one chosen per screen; below-the-fold media lazy;
- the first picture or headline drawn without waiting for scripts;
- one shared stylesheet kept small: importing one component once dragged 156 KB of CSS into
  every page;
- compression and cache headers set on the server (pages always fresh, stamped assets cached
  for a year);
- measure several times: single runs on this machine swing by fifteen points.

## Forms

A form that looks fine and delivers nothing is the worst bug a marketing site can have. On
one site the mailer was set to discard mail while the dashboard marked every lead as
delivered. So:
- send a real test through the live form and see it arrive;
- store every submission as well as emailing it;
- show a thank-you page that says what happens next;
- fall back to a mail link or WhatsApp if the send fails.

## Checking the work

- Passing type checks, lint and build proves the code compiles, not that the page is right.
  Look at it.
- Capture pages by really scrolling. Scroll reveals leave content invisible in one tall
  screenshot, which makes a broken page look empty and an empty page look fine.
- Check phone and desktop, every language, light and dark if both exist, reduced motion.
- After a deploy, confirm by content on the live page, not by a 200 response: a failed build
  once left the old version live while every check stayed green.
- Say plainly what was not checked.

## Working method

- The owner reacts section by section to screenshots. Show a screenshot early, before
  polishing, and expect to rebuild individual sections.
- Offering two or three versions of a section to choose from worked well (a switcher on the
  page, then the losers archived on a branch).
- Run the anti-slop audit yourself before showing anything.
- Work on a copy; keep the previous version as the way back. Nothing goes live, is committed
  or pushed until the owner says so.
- Keep a short running log in the project (what changed, what is still demo, what is owed by
  the owner) so the next session starts from facts.
- Scope the checking to the site. A personal portfolio does not need device simulators and
  three review rounds.

## Choosing the stack

| Situation | What worked |
|---|---|
| Content site or portfolio, owner edits a little | Astro static, GSAP, content as JSON files, small editor |
| One landing page that lives inside an existing app | React + Vite, pre-rendered per language, built into the app's static folder |
| Agency or company with a team of editors, two languages | API with a block-based dashboard, separate React front end rendered on the server |
| Client insists on WordPress, or needs a shop quickly | WordPress block theme, WooCommerce for the shop |
| Motion is the product (launch microsite, 3D scroll story) | Astro or Next.js with GSAP; React Three Fiber only when 3D carries the idea |

Hosting followed the client: a small server with nginx for the static sites, shared hosting
for the agency. Choose the simplest thing the client can keep running.
