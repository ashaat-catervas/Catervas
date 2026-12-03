# Checks before showing and before launch

Two moments: before the owner sees a design, and before the site goes live. Scale the effort
to the site: a personal one-pager needs the list once, not three review rounds.

## Before the owner sees anything

1. **Against the blueprint.** Every approved page and section exists, in the approved order,
   with the approved action. Anything added or dropped is said out loud.
2. **Anti-slop audit** (`audit-ai-design-slop`). Remove: label pills above headlines,
   outlined headline text, gradient blobs, glass on everything, ornamental bento grids,
   marquees, generic cursor followers and magnetic buttons, hover zoom on images, ordinal
   labels on things that are not a sequence, chips for plain lists.
3. **One focal idea per screen.** If a screen has two things competing, subtract one.
4. **Real content.** Search the rendered pages and the source for placeholder text, demo
   figures, invented names, lorem ipsum, and unverified numbers. Each proof element has a
   source.
5. **Look at it by scrolling**, at phone and desktop width, in every language. One tall
   screenshot hides everything that appears on scroll.
6. **Screenshot early.** Show the first screen and one section before polishing the rest.

## Before launch

Function
- Every link and menu item goes somewhere real, in every language.
- Every form: send a real submission through the real site and see it arrive (email inbox
  and stored record). Error and success states both seen.
- Not-found page, thank-you pages, privacy page exist.

Phone and access
- Usable at 360 px wide: no sideways scroll, tap targets about 44 px, text 16 px or more.
- Keyboard reaches everything, focus is visible, headings are in order, images have alt text.
- Contrast passes WCAG AA. Automated check (axe) shows no serious issues.
- Reduced motion shows complete pages with final states.
- The page is readable with scripts off or before they load: headline, text and action.

Languages
- Each language has its own address, the pages point to each other, the switcher keeps the
  visitor on the same page.
- Right-to-left checked by eye on every page: alignment, arrows, motion direction, numbers.

Search and AI answers
- One title, description and main heading per page; share image set.
- `robots.txt`, sitemap, `llms.txt`; structured data valid.
- Old addresses redirect to new ones (for a redesign). Preview copies are hidden from
  search; the real domain is not.

Speed
- Phone Lighthouse 90 or more for performance, 100 for accessibility and SEO as the aim.
  Largest content within 2.5 s, layout shift under 0.1. Run it more than once.
- Fonts hosted with the site, images sized per screen, heavy scripts loaded late.
- Motion holds its frame rate on a mid-range phone.

Safety
- No keys or passwords in the code or the built files. The editor sign-in is not a default
  password. Forms are rate-limited and validated on the server.

Handover
- A short note in the project: how to run it, how to change content, how to deploy, what is
  still demo, and what the owner still owes.
- State plainly what was checked and what was not.

Nothing is deployed, committed or pushed until the owner asks for it. After a deploy, confirm
by reading content on the live page, not by a success code.
