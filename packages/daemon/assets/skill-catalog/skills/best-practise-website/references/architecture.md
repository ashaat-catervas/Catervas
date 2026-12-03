# Site map and section architecture

How to turn a brief and the research into a structure. Read this before writing
`blueprint.json`.

Contents: landing page or full website · site map rules · section rules · the visitor's
question sequence · playbooks by purpose · common structural mistakes

## Landing page or full website

Recommend one; do not leave the owner to guess.

**A landing page is enough when** there is one offer, one audience and one action; visitors
arrive from a link, an ad, a QR code or social media; and there is not yet enough real content
to fill more pages.

**A full website is needed when** there are several services or audiences that each deserve
their own answer; search matters (each service, topic or city needs its own page to be found);
content will grow (work, articles, events); or trust needs depth (team, story, cases).

**Landing now, full website later** suits a launch with a deadline. Design the landing page as
the future home page: each section that will become a page keeps its name, and its anchor
(`#services`) later becomes its address (`/services/`). Mark the future pages as phase 2 in
the site map so the owner sees where it is going.

A page with nothing real to put on it is worse than no page. An empty blog, a team page with
one person, a "case studies" page with invented figures: plan them as phase 2 and say what
content unlocks them.

## Site map rules

1. **One job per page.** If you cannot finish "this page exists so that a visitor can ..." in
   one line, merge it into another page or drop it.
2. **One action per page.** The same primary action, with the same words, across the site.
3. **Five or six menu items at most, plus the action button.** The logo goes home, so "Home"
   is not a menu item. Group the rest in a dropdown or the footer.
4. **Two levels deep.** Anything should be reachable in three clicks from the home page.
5. **The visitor's words, not the company's.** "Our work", not "Portfolio solutions". Match
   the words people search for.
6. **Repeated pages are one design.** Six services or forty articles are one template each:
   show it once with its count.
7. **The small pages are part of the job.** Always a not-found page (404). A thank-you page
   after each form: it confirms the action and gives tracking a clean target. Privacy
   whenever the site has a form, a visit counter, cookies or payment; terms when it sells.
   When the action leaves the site (WhatsApp, a phone call, an app store) there is no
   thank-you page: count the tap on the button instead, and keep privacy to a short note on
   what the site itself collects.
8. **Languages are structure.** Decide the default language and the address pattern (`/` and
   `/en/`, or `/ar/` and `/en/`) now. Every page exists in every language or is hidden from
   that language's menu.
9. **A redesign carries its old addresses.** List the current site's URLs and where each one
   will point, so search ranking and shared links survive.
10. **The footer is the full map.** Everything that did not fit in the menu lives there in
    labelled groups.

## Section rules

1. **Each section answers one question the visitor has,** and sections come in the order the
   questions are asked. Write the question as the section's `job`. A section whose question
   you cannot write is decoration: cut it.
2. **The first screen does three things:** says what this is and who it is for, in the
   visitor's words; offers the one action; shows one focal picture that belongs to this brand.
   Nothing else. No label pill above the headline, no second and third decorative layer.
3. **Proof sits beside the claim it supports.** A number, a named client, a quote, a real
   screenshot. If there is no real proof, the section does not exist yet.
4. **The action returns** after proof, after pricing, and at the end. Same label each time.
5. **One signature moment per page.** One scroll scene or interaction people remember; the
   sections around it stay quiet.
6. **Vary the rhythm.** A dense section, then a calm one. Never two sections of the same
   layout in a row.
7. **About ten sections is a long page.** Past that, merge or cut the weakest.
8. **Plan the phone at the same time.** For every section note what changes on a phone: order,
   what collapses, where the button sits.
9. **Content shows without being asked for.** Prefer scroll and reveal to tabs and carousels
   that hide content behind a click.

## The visitor's question sequence

The default order for a page that must persuade. Adapt it; do not paste it.

| Order | Visitor asks | Section | Drawing type |
|---|---|---|---|
| 1 | What is this, and is it for me? | First screen | `hero`, `hero-center`, `hero-media` |
| 2 | Who else trusts it? | Proof strip (only real) | `logos`, `stats` |
| 3 | Do you understand my problem? | The problem | `problem`, `text` |
| 4 | What do you do about it? | The answer, how it works | `steps`, `split`, `scene` |
| 5 | What exactly do I get? | Services, features | `features`, `split` |
| 6 | Has it worked for someone like me? | Work, case, story | `showcase`, `testimonial` |
| 7 | What does it cost, what is the catch? | Offer, pricing | `pricing`, `comparison` |
| 8 | What about my last doubt? | Questions | `faq` |
| 9 | What do I do now? | Closing action | `cta`, `form` |
| 10 | Where is everything else? | Footer | `footer` |

Other drawing types: `team`, `articles`, `video`, `map`, `generic`.

## Playbooks by purpose

Starting points. The research and the owner's material adjust them.

### Bring enquiries: agency, consultancy, B2B service
- **Action:** start a project / request a quote. One form for the whole site; a selection
  made on a page travels into the form.
- **Pages:** Home · Services (one page per service group) · Work (list, then one page per
  client or case) · About (company, team) · Insights or resources (phase 2 if empty) ·
  Start a project.
- **Home order:** first screen · client logos (real) · where the visitor's problem is ·
  services · method · selected work · a quote with the work it refers to · closing form or
  action.
- **Proof that matters:** real work pieces, named clients, figures that come from a document
  the owner can show.
- **Typical mistakes:** unverified "150+ clients" figures; case studies with demo text; a
  menu that lists every service.

### Bring enquiries: local business, clinic, restaurant, shop
- **Action:** book, call or WhatsApp. Phone number and opening hours visible everywhere.
- **Pages:** Home · Services or menu (one page per service if search matters) · Team or about
  · First visit / how it works · Contact with map. Prices on the site if the business allows.
- **Home order:** first screen naming the service and the place · what we treat / offer ·
  how a visit works · the people · one real story · prices · questions · booking form with
  map and hours.
- **Proof:** real photos of the place and the people, named reviews with consent.
- **Typical mistakes:** stock photos; a contact form with ten fields; no address in text
  (search engines and maps need it).

### Sell a product or subscription: SaaS, app, tool
- **Action:** start free or book a demo. One primary, one quiet secondary.
- **Pages (landing first):** one page with anchors for features, how it works and pricing.
  Later: pricing page, one page per use case or audience, docs or help, partner page.
- **Home order:** first screen showing the product doing its job · where it works (channels,
  integrations) · proof it does the job (a real conversation, a real screen) · how to start
  in three steps · pricing · questions · closing action.
- **Proof:** the product itself in motion, real numbers only, logos only of real customers.
- **Typical mistakes:** the purple gradient and glass card look that every AI product has;
  abstract illustrations instead of the product; invented statistics.

### Sell goods: online shop, brand store
- **Action:** add to cart, then checkout. The shop must be one tap from the first screen.
- **Pages:** Home · Category · Product · Cart · Checkout · Account · About the brand ·
  Delivery and returns · Contact.
- **Home order:** first screen with the hero product or collection · categories · best
  sellers · the brand's story in one section · reviews · delivery and returns in brief.
- **Proof:** product photography, reviews tied to real orders, clear delivery cost and time.
- **Typical mistakes:** a cinematic intro in front of the products; hiding delivery cost
  until checkout. Follow Baymard for product and checkout pages.

### Sell by message: orders through WhatsApp or Instagram, no cart
- **Action:** order on WhatsApp (or message on Instagram). The button opens a chat with a
  message already written, and stays in reach on a phone.
- **Pages:** one page is usually enough: the products, where they come from, who makes them,
  how ordering and delivery work, questions. A real shop with a cart is phase 2, once orders
  justify it.
- **Home order:** first screen naming the product and its origin · the products with sizes
  and prices · the story of the place or the making · the people · how to order in three
  steps (message, confirm, delivery) · questions on delivery, payment and reply time ·
  closing order button.
- **Proof:** real photos of the product, the place and the people; facts the maker can
  document (origin, season, method, test results); when messages are answered.
- **Typical mistakes:** no prices, so every visitor has to ask; a chat button with no word
  on delivery area, payment or reply time; shop features (cart, account) nobody needs yet.

### Show work and build a name: portfolio, personal site, expert, speaker
- **Action:** send a message or book the person.
- **Pages:** Home · Work (list, then one page per project) · About · Notes or articles
  (only when some exist) · Contact. For an academic or speaker: Talks, Publications, Clients.
- **Home order:** first screen where the person is the focal idea · what they do in one
  sentence · selected work with real images · proof of standing (roles, clients, talks) ·
  closing contact.
- **Proof:** real project images and results, real roles. Order the proof by what the owner
  wants to be known for first.
- **Typical mistakes:** skills as progress bars; AI art instead of project screenshots; a
  timeline of dates the owner would rather not show.

### Inform people: organisation, community, event, non-profit
- **Action:** join, register, donate or attend.
- **Pages:** Home · About and mission · Programmes or activities · News or stories · Events ·
  Get involved · Contact.
- **Home order:** first screen saying who this is for and the next date or action · what is
  happening now · what the organisation does · stories with photos · how to take part.
- **Proof:** photos of real activity, partners, numbers the organisation can document.
- **Typical mistakes:** the mission statement as the first screen; news that stopped a year
  ago still on the home page.

## Common structural mistakes

- The menu mirrors the company's departments instead of the visitor's questions.
- Two different primary actions compete ("Contact us" in the menu, "Get a quote" in the hero).
- Proof sections planned before anyone checked that the proof exists.
- The same scroll scene reused on two pages: each page gets its own treatment.
- A page-wide wordmark or animation in the footer that pulls attention from the last action.
- Sections that need a click to reveal their content.
- A landing page that tries to serve three audiences: split it or choose.
