# Research: best practice and inspiration

Research happens after the interview and before any structure is drawn, because the sitemap
and section order should come from what works for this kind of site and this audience, not
from a default template. Keep it short and real: about six findings and four to six reference
sites, every one of them actually opened.

## What to find out

1. **Best practice for this type of site.** What must be on the first screen, what order
   visitors expect, what proof they look for, what makes them leave. Search for the site type
   plus the action, for example "clinic website booking conversion best practices" or
   "B2B agency website structure".
2. **Award-level references.** What the best current sites in this category do with layout,
   pacing, typography and motion.
3. **The neighbours.** Three to five direct competitors or peers, in the audience's own
   language and region. They show what visitors are used to and where the gap is.

## Where to look

Inspiration and craft:
- **Awwwards** (awwwards.com/websites, filter by category; Sites of the Day). Read the jury
  breakdown where shown: design, usability, creativity, content.
- **Godly** (godly.website), **SiteInspire**, **The FWA**, **CSS Design Awards**: motion-led
  and editorial work.
- **Land-book**, **Lapa Ninja**, **One Page Love**: landing pages by industry, good for
  section order.
- **Mobbin**, **Refero**: real product flows and patterns (forms, pricing, onboarding).

Evidence on what works:
- **Nielsen Norman Group** (nngroup.com) for usability and information architecture.
- **Baymard Institute** for online shops and checkout.
- **web.dev** and **Google Search Central** for speed and search.
- **WCAG** quick reference for accessibility.

Search several things in one turn rather than one after another. If a search engine result is
thin, open the gallery's category page directly.

## How to look at a reference

A reference is useful only if you can say what it does and why it works. For each one:

- Open it. If motion or scroll matters, look at it in a real browser by scrolling (headless
  Chrome with a few scroll positions is enough); a single tall screenshot misses everything
  that appears on scroll.
- Write down: the menu items, the page list, the order of sections on the home page, the
  first-screen sentence and button, the one moment you remember.
- Decide **what we take** (a structural or pacing idea) and **what we leave** (something that
  would not suit this audience, or that is only decoration).

Take ideas, never material. No copied text, images, code, logo treatments or layouts traced
one to one. The point is to learn the pattern and then make something that belongs to this
brand. If the owner names a site and says "like this", extract its traits (hierarchy, pacing,
contrast, image treatment) and build a new identity with them.

The menus, page lists and section orders you write down are working notes: they shape the
architecture in the next step. Only the short take and leave lines go into the blueprint.

## What counts

- **References:** four to six in total, competitors included. An award gallery's page about
  a site (jury scores, screenshots, description) counts if you say so in `source`, for
  example "Awwwards jury page; live site not opened". Looking at the live site is better.
- **Findings:** a finding needs a page you opened. A search-result summary alone is a lead,
  not a source: open the page, or label the finding "our experience".
- **When pages refuse to load** (blocked, rate-limited, empty): do not retry the same site
  repeatedly. Use another source, record fewer references rather than padding the list, and
  say on the blueprint how many you could open and which ones failed.

## What comes out

Two lists that go straight into `blueprint.json` under `research`:

```json
"findings": [
  {"title": "Short rule in plain words",
   "detail": "One or two sentences on why, for this audience.",
   "source": "Nielsen Norman Group", "url": "https://..."}
],
"references": [
  {"name": "Site name", "url": "https://...", "source": "Awwwards, Site of the Day",
   "take": "The idea we borrow.", "leave": "What we do not."}
]
```

## Honesty rules

- List only pages you opened in this session. A reference recalled from memory may no longer
  exist or may have been redesigned.
- A finding without a source is your opinion: either find the source or say "our experience"
  and point to `lessons-from-our-sites.md`.
- If the web is unreachable, say so on the blueprint page and build the structure from
  `architecture.md` and `lessons-from-our-sites.md`. Do not invent references to fill the box.

## Cost

One pass is enough. Do it inline, or hand it to a single research agent with a tight brief
(site type, audience, region, language, the two output lists). Do not fan out several agents:
the answer does not get better and the tokens are the owner's.
