# Dashboard look-and-feel audit, 2026-11-11

The dashboard was checked against the Vercel Web Interface Guidelines and against the feel of polished work tools such as Notion and ClickUp. It was run in a real browser at desktop and phone widths, in both themes, with a scratch copy of Catervas holding three stopped agents and one stand-in agent that asked a question. The brand kit and section 9 of the page "Plan" set the limits: the monochrome chrome, the colours, the four layers and the button ladder were kept, and only the details inside them were changed.

## What was fixed

| Where | What was wrong | What changed |
|---|---|---|
| `App.tsx` | The page was blank while Catervas loaded. | The logo mark appears, softly pulsing, if loading takes longer than about half a second. |
| `App.tsx` | The browser tab always said "Catervas", so a question waiting in another tab went unseen. | The tab names the open page or agent and leads with the number of questions waiting, for example "(2) lively-otter · Catervas". |
| `App.tsx`, `Home.tsx`, `Settings.tsx` | The harness's internal id ("claude-code") was shown in the agent's header, the Home table and two section titles. | The harness's own name ("Claude Code") is shown instead. |
| `App.tsx` | The Chat, Settings and Terminal tabs could not be moved between with the arrow keys and had no panel tied to them. | The arrow keys move between tabs, and screen readers are told which panel each tab opens. |
| `ui.tsx` | Status pills were shouted in capitals ("WAITING FOR YOU"). | They are in ordinary sentence case ("Waiting for you"), still a word on a soft tint. |
| `ui.tsx`, `Library.tsx`, `Settings.tsx`, `Discord.tsx` | Removing a connector or skill, forgetting a saved account, removing a key, disconnecting GitHub and disconnecting the Discord bot all happened on the first click. | The first click asks; a red button does it and Cancel backs out. The question goes away by itself after eight seconds or on Escape. |
| `Welcome.tsx`, `Rail.tsx` | Once "Start an agent" was pressed, the "where should it run" and "bring over your setup" questions had no way back. | Both have Cancel or Back. |
| `Welcome.tsx` | "It has settings, 1 skill." read like a machine list. | "We found your settings and 1 skill." |
| `Rail.tsx` | The New agent menu in the sidebar was squeezed to the sidebar's width, so its text wrapped every few words. | The menu is wider and starts with "Choose a harness". |
| `Inbox.tsx` | A question could be answered, but there was no way to see the conversation it came from. | Each question has "Open the conversation". The empty Inbox now says what will appear there. |
| `Chat.tsx` | A new conversation showed one grey sentence in a box. | It shows the agent's seal, "Start a conversation with …", and how Enter and Shift+Enter work. |
| `Chat.tsx` | A stopped agent's message box said "… is not running" and the New button was greyed out with no reason. | The box says "Start … to send a message", and New explains itself when pointed at. |
| `Home.tsx` | "One is waiting" spelled the number out, and an empty connector count showed "0". | Numerals are used throughout, and no connectors reads "None". Counts use evenly spaced digits. |
| `Library.tsx`, `Groups.tsx`, `Discord.tsx` | With no agents there is no sidebar, and these pages hugged the left edge of a wide window. | They sit in the middle of the window when there is no sidebar. |
| `Discord.tsx`, `Catalog.tsx`, `Groups.tsx` | "Connecting" and the placeholders had no "…"; the token box placeholder was in the code typeface. | "Connecting…", "Search 96 services…", "Paste the bot token…", "Name the group…". |
| `styles.css` | Menus, questions and confirmations popped in with no motion. | They arrive with a 140ms fade and lift, and with none for people whose computer asks for less motion. |
| `styles.css` | Scroll bars were the browser's bright default in the dark theme. Phones flashed a grey box on every tap. | Scroll bars are thin and in the theme's greys; the tap flash is off. |
| `index.html`, `theme.ts` | The phone browser's bar stayed dark in the light theme. | It follows the chosen theme. |
| `Chat.tsx` | Two decorative icons were read aloud by screen readers. | They are hidden from screen readers. |

## What was looked at and left as it is

- **Title Case on headings and buttons.** The guidelines ask for it, but Catervas uses sentence case everywhere on purpose. The first brand kit had one Title Case line, its tagline; brand kit v2 (2026-11-14) uses sentence case for its own headline and tagline too.
- **Pages in the address bar.** The open page, agent and tab are not in the address, so a reload goes back to Home and a page cannot be bookmarked. The address already carries the sign-in secret, so this needs its own careful change.
- **Settings is one long column of fifteen panels.** A side list of sections would make it easier to scan. That is a layout change the plan does not describe yet, so it is left for a decision.
- **A "skip to content" link** for keyboard users is not there yet.

## What was tried and what was not

Everything above was looked at in Chromium at 1440 and 390 pixels wide, in the dark and light themes, against a scratch daemon with the stand-in harness. The confirmation buttons were checked by reading the code and by the type check, not by clicking each one in a browser. No real Claude Code, Codex or Hermes conversation was run, because nothing about how agents are started or talked to changed.
