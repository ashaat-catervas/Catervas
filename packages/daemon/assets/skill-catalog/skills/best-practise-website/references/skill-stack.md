# The skills that build the site

These are the design and build skills used across the four sites this skill was drawn from.
All of them are part of the job. They are loaded at the step they serve rather than all at
once: together they are well over ten thousand lines, and advice loaded long before it is
needed gets forgotten or contradicts the brief. A skill loaded at the moment of use gets
followed.

Load a skill with the Skill tool by the name shown. If a name is not installed in this
session, say so in one line and carry on with the others; do not stop the build. The
repository's `COMPANION-SKILLS.md` lists where each one comes from.

## Order of authority

When two sources disagree, the higher one wins:

1. The owner's brief, brand and direct feedback.
2. The approved blueprint (pages, sections, actions).
3. `lessons-from-our-sites.md` (the owner's proven taste).
4. `no-ai-design-slop` bans.
5. `impeccable` craft floor.
6. Everything else, as reference.

Known disagreements, already settled:
- `awwwards` says not to interview the user and defaults to Next.js. Here the interview and
  blueprint are done: hand it the brief and the blueprint as its Phase 0, and take the stack
  from the blueprint.
- The cinematic motion skills promote smooth scrolling everywhere, custom cursors and
  magnetic buttons. Use them only where the blueprint names a signature moment, and see the
  motion lessons first.
- Pick one art-direction skill as the lead for a project and name it in `DESIGN.md`. Mixing
  two aesthetic systems produces a site that belongs to neither.

## Step 1: direction (before any page code)

The core kit, always, in this order:

| Skill | What it is used for |
|---|---|
| `frontend-design` | Commit to one aesthetic direction, typography and palette with a reason |
| `find-skills` | Search for a skill that fits this niche (for example footers, pricing, a framework). Vet before installing: popularity, source, read its SKILL.md for risky commands |
| `design-taste-frontend` | Anti-template rules, pre-flight check, real design systems |
| `impeccable` | `init` writes PRODUCT.md, `shape` plans each surface, then new work; later `critique`, `polish`, `adapt`, `audit` |

Concept and art direction, choose the lead by the kind of site:

| Skill | When |
|---|---|
| `awwwards` | Any site that must impress: concept card, art direction, motion engine, scored QA |
| `build-awwwards-quality-sites` | Motion-led marketing or editorial site with authored imagery |
| `top-design` | Raising a plain landing page into a brand experience |
| `high-end-visual-design` | Agency-grade spacing, type and card detail |
| `editorial-portfolio-chapters` | Studio, photographer or portfolio where the work leads |
| `minimalist-ui` | Only when the brief asks for a quiet editorial look |

Type, colour and layout foundations:

| Skill | When |
|---|---|
| `web-typography` | Choosing and pairing typefaces, loading them well |
| `better-colors` | Building the palette and tokens, checking contrast |
| `refactoring-ui` | Hierarchy, spacing scale, depth |
| `ui-ux-pro-max` | Looking up palettes, font pairings and patterns by industry |

Always on while designing: `no-ai-design-slop` (quiet quality gate).

## Step 2: structure and words

| Skill | When |
|---|---|
| `navigation-patterns` | Menu model for more than a handful of pages |
| `ux-heuristics` | Checking the structure against usability rules |
| `cro` | A page whose job is conversion: order, action, friction |
| `form-design` | Any form: fields, order, validation, completion |
| `localization-design` | More than one language, right-to-left |
| `hebrew-rtl-best-practices`, `hebrew-content-writer` | Hebrew sites only |
| `content-modeling-best-practices` | Content the owner will edit: fields and structure |

## Step 3: build

By stack, only the ones the project uses:

| Skill | When |
|---|---|
| `astro` | Astro sites |
| `vercel-react-best-practices` | React or Next.js front ends |
| `vercel-react-view-transitions` | Page-to-page transitions in React |
| `laravel-best-practices` | Laravel back end |
| `wordpress-router`, then `wp-block-themes`, `wp-block-development`, `wp-patterns`, `wp-interactivity-api`, `wp-performance`, `woocommerce-backend-dev` | WordPress sites and shops |
| `interface-design` | The editor or dashboard the owner will use |
| `resend` | Sending form email |
| `stripe-best-practices` | Payments |
| `mobile-responsiveness` | Phone layouts, touch, breakpoints |

## Step 4: motion

Read the motion lessons first, then load what the planned moments need:

| Skill | When |
|---|---|
| `design-motion-principles` | Deciding what moves and why; auditing for template motion |
| `animation-systems` | Durations, easing, choreography defaults |
| `animate` | Building one animation from the decisions up |
| `gsap-core`, `gsap-timeline`, `gsap-scrolltrigger`, `gsap-plugins`, `gsap-utils` | GSAP work |
| `gsap-react`, `gsap-frameworks` | GSAP inside React, Vue, Svelte |
| `gsap-web` | Pinning, scrub, split text, Flip, smooth-scroll sync |
| `gsap-performance`, `animation-performance` | Anything that drops frames |
| `cinematic-gsap-lenis-motion-system`, `cinematic-scroll-storytelling` | The one cinematic page or scene |
| `masked-reveal`, `scroll-scrubbed-word-reveal` | Heading and text reveals |
| `awwwards-animations` | Award-level React animation patterns |
| `motion-design` | Motion language and timing |
| `svg-character-animation` | An illustrated character that moves |
| `glassmorphism` | Only if the direction really is glass |
| `threejs-fundamentals` and the other `threejs-*` skills, `threejs-react-three-fiber` | Only when 3D carries the idea |
| `review-animations` | Reviewing the finished motion against a high bar |

## Step 5: before showing and before launch

| Skill | When |
|---|---|
| `audit-ai-design-slop` | Before the owner sees any design |
| `design-critique`, `impeccable` (`critique`, then `polish`) | Structured review, then the finishing pass |
| `web-design-guidelines` | Interface guideline compliance |
| `accessibility` | Keyboard, contrast, screen reader, WCAG 2.2 |
| `frontend-visual-qa`, `visual-qa-testing`, `webapp-testing`, `playwright-best-practices` | Looking at the real pages in a browser |
| `web-perf` | Speed and Core Web Vitals |
| `seo`, `seo-audit` | Search basics and audit |
| `ai-seo`, `create-llms` | Being cited by AI answers, llms.txt |
| `security-and-hardening` | Forms, headers, secrets, the editor's sign-in |
| `verification-before-completion` | Before saying it is done |

## After launch, on request

| Skill | When |
|---|---|
| `brag`, `product-launch-video`, `hyperframes` | A short launch video of the finished site |
| `redesign-existing-projects` | Returning to upgrade an existing site rather than starting one |
